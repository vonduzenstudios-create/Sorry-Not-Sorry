import { chaseTheme, tenseTheme } from '../audio/songs/minigame';
import { ORIGINAL_THEMES } from '../audio/songs/originalThemes';
import { Character } from '../characters/character';
import type { Game } from '../core/game';
import { Tasks } from '../core/tasks';
import { css } from '../render/palette';
import { releaseScene } from '../render/release';
import { MinigamePreview } from './preview';
import type { Minigame, MinigameDef, MinigameMode, MinigamePlayer, MinigameResult } from './types';

/**
 * Plays one minigame inside whatever scene hosts it (the board, or the
 * minigame test screen): preview (with optional practice rounds), 3-2-1,
 * play with a clock, finish, results.
 * The host forwards `update(dt)` while `active`.
 */
export class MinigameRunner {
  private tasks = new Tasks();
  private mg: Minigame | null = null;
  private playing = false;
  private preview: MinigamePreview | null = null;
  private clock: HTMLDivElement | null = null;
  private remaining = 0;
  /** Building a minigame behind the curtain; nothing else moves meanwhile. */
  private loading = false;

  constructor(private game: Game) {}

  get active(): boolean {
    return this.mg !== null || this.loading;
  }

  /** Online desync check for the minigame being played, if any. */
  digest(): number {
    return this.playing && this.mg ? this.mg.digest() : 0;
  }

  update(dt: number): void {
    this.tasks.update(dt);
    if (this.loading) return;
    this.preview?.update(dt);
    const mg = this.mg;
    if (!mg) return;
    if (this.playing) {
      // A decided game stops simulating while the runner wraps it up.
      if (!mg.winners) {
        mg.play(dt);
        mg.trackOuts();
      }
      this.remaining -= dt;
      if (this.clock) this.clock.textContent = String(Math.max(0, Math.ceil(this.remaining)));
    }
    mg.animate(dt);
  }

  /** Returns the winners (possibly none) and everyone's finishing place. */
  async run(def: MinigameDef, players: MinigamePlayer[], mode: MinigameMode = 'round'): Promise<MinigameResult> {
    const game = this.game;
    const curtain = await this.raiseCurtain(def, mode, false);
    game.ui.root.classList.add('in-minigame');
    const overlay = game.ui.add('mg-overlay');
    overlay.style.visibility = 'hidden';
    const mg = await this.load(def, players, overlay);
    // Preview: rules, controls and practice pads. Practice rounds loop back here.
    // Built behind the curtain too: its pads are a little scene of their own.
    const preview = new MinigamePreview(game, def, players, mode, overlay);
    await game.renderer.prepare(preview.scene, preview.camera);
    this.loaded();
    this.mg = mg;
    this.preview = preview;
    overlay.style.visibility = '';
    await this.lowerCurtain(curtain);
    let t = 0;
    for (;;) {
      t = 0;
      await this.tasks.until((dt) => {
        t += dt;
        if (!preview.hasHumans) return t > 3;
        return t > 0.4 && preview.decided() !== null;
      });
      if (!preview.hasHumans || preview.decided() === 'play') break;
      preview.visible = false;
      overlay.style.display = 'none';
      await this.practice(def, players, mg);
      overlay.style.display = '';
      preview.visible = true;
      preview.reset();
    }
    await this.tasks.sleep(0.3);
    preview.dispose();
    this.preview = null;

    const raw = await this.round(def, mg, overlay, false);
    const winners = teamWinners(def, players, raw);
    const placement = mg.placement(winners);
    const big = overlay.querySelector('.mg-big') as HTMLDivElement;

    for (const p of players) {
      const won = winners.includes(p.seat);
      if (p.alive || won) {
        p.character.visible = true;
        p.character.pose = won ? 'cheer' : 'sulk';
        p.character.setExpression(won ? 'happy' : 'sad');
      }
    }
    const names = players.filter((p) => winners.includes(p.seat)).map((p) => p.character.def.name);
    big.textContent = '';
    const result = document.createElement('div');
    result.className = 'mg-result panel';
    result.innerHTML =
      (names.length ? `${names.join(' & ')} win${names.length === 1 ? 's' : ''}!` : 'Nobody wins!') + placesHtml(players, placement);
    overlay.appendChild(result);
    game.audio.play(names.length ? 'star' : 'back');
    await this.tasks.sleep(2.6);

    overlay.remove();
    game.ui.root.classList.remove('in-minigame');
    this.clock = null;
    this.mg = null;
    // Arenas run to a million triangles or more; let the GPU have them back.
    releaseScene(game.renderer.three, mg.scene, { keepMaterials: true });
    return { winners, placement };
  }

  /**
   * Covers the screen before the heavy lifting starts, and waits until the
   * cover has really been painted. Its animation runs on the compositor, so
   * it keeps moving while the page is busy building the arena.
   */
  private async raiseCurtain(def: MinigameDef, mode: MinigameMode, practice: boolean): Promise<HTMLDivElement> {
    const kind = practice ? 'Practice round' : mode === 'duel' ? 'Duel' : mode === 'battle' ? 'Battle minigame' : KIND_LABEL[def.kind];
    // The build stalls the page next; warn the other players while messages still go out.
    this.game.net?.busy();
    const curtain = this.game.ui.add(
      'mg-overlay mg-curtain',
      `<div class="mgc-stripes"></div>
       <div class="mgc-card">
         <div class="mgc-kind">${kind}</div>
         <div class="mgc-name">${def.name}</div>
         <div class="mgc-loading">Get ready<span class="mgc-dots"><i></i><i></i><i></i></span></div>
       </div>`,
    );
    this.loading = true;
    await this.tasks.tween(0.28, (k) => (curtain.style.opacity = String(k)));
    // Two more frames, so the opaque cover is on screen before the page stalls.
    let frames = 0;
    await this.tasks.until(() => ++frames > 2);
    return curtain;
  }

  private async lowerCurtain(curtain: HTMLDivElement): Promise<void> {
    curtain.classList.add('lifting');
    await this.tasks.tween(0.35, (k) => (curtain.style.opacity = String(1 - k)));
    curtain.remove();
  }

  /**
   * Builds the minigame behind the curtain: the arena, its shaders (compiled
   * in the background where the browser allows), one warm-up frame for the
   * uploads. The game state stays frozen until `loaded`; online, no steps
   * run at all until then.
   */
  private async load(def: MinigameDef, players: MinigamePlayer[], overlay: HTMLDivElement): Promise<Minigame> {
    const game = this.game;
    this.loading = true;
    // Online, the frame stops here until this peer has loaded (see Game.holdSteps).
    game.holdSteps(true);
    const mg = def.create();
    mg.init(game, players, overlay);
    await game.renderer.prepare(mg.scene, mg.camera);
    game.renderer.setView(mg.scene, mg.camera);
    game.renderer.render();
    return mg;
  }

  /** Loading is over: the game state moves again (online, steps resume on the frame they stopped). */
  private loaded(): void {
    this.loading = false;
    this.game.holdSteps(false);
  }

  /**
   * 3-2-1, play until decided or out of time, FINISH. Returns the raw winners.
   * Any human can end a practice round early with START.
   */
  private async round(def: MinigameDef, mg: Minigame, overlay: HTMLDivElement, practice: boolean): Promise<number[]> {
    const game = this.game;
    const big = document.createElement('div');
    big.className = 'mg-big';
    overlay.appendChild(big);
    const pop = (text: string) => {
      big.textContent = text;
      big.classList.remove('pop');
      void big.offsetWidth;
      big.classList.add('pop');
    };
    for (const n of ['3', '2', '1']) {
      pop(n);
      game.audio.play('select');
      await this.tasks.sleep(0.6);
    }
    big.textContent = 'GO!';
    game.audio.play('confirm');
    game.audio.playSong(def.song ?? ORIGINAL_THEMES[def.id] ?? (def.kind === 'ffa' ? chaseTheme : tenseTheme));

    this.clock = document.createElement('div');
    this.clock.className = 'mg-clock panel';
    // Filled in now, so it doesn't show as an empty pill for its first frame.
    this.clock.textContent = String(Math.ceil(mg.timeLimit));
    overlay.appendChild(this.clock);
    if (practice) {
      const tag = document.createElement('div');
      tag.className = 'mg-practice panel';
      tag.textContent = 'PRACTICE · START: stop';
      overlay.appendChild(tag);
    }
    this.remaining = mg.timeLimit;
    this.playing = true;
    window.setTimeout(() => big.textContent === 'GO!' && (big.textContent = ''), 600);

    let quit = false;
    await this.tasks.until(() => {
      if (practice && mg.players.some((p) => p.controller && !p.controller.gone && p.controller.pressed('start'))) quit = true;
      return quit || mg.winners !== null || this.remaining <= 0;
    });
    this.playing = false;
    const raw = mg.winners ?? (quit ? [] : mg.timeout());
    game.audio.stopSong();
    pop(practice ? 'PRACTICE OVER!' : 'FINISH!');
    game.audio.play(practice ? 'back' : 'boom');
    await this.tasks.sleep(practice ? 1.4 : 1.2);
    return raw;
  }

  /**
   * A throwaway round of the same game with stand-in characters, so the real
   * game's arena and players stay exactly as they were set up.
   */
  private async practice(def: MinigameDef, players: MinigamePlayer[], real: Minigame): Promise<void> {
    const game = this.game;
    const overlay = game.ui.add('mg-overlay');
    const stand = players.map((p) => ({ ...p, character: new Character(p.character.def), alive: true, data: {} }));
    this.mg = null;
    const curtain = await this.raiseCurtain(def, 'round', true);
    overlay.style.visibility = 'hidden';
    const mg = await this.load(def, stand, overlay);
    this.loaded();
    this.mg = mg;
    overlay.style.visibility = '';
    await this.lowerCurtain(curtain);
    await this.round(def, mg, overlay, true);
    overlay.remove();
    this.clock = null;
    this.mg = real;
    game.renderer.setView(real.scene, real.camera);
    releaseScene(game.renderer.three, mg.scene);
  }
}

/** In team games the whole side shares the win, even teammates who got knocked out. */
function teamWinners(def: MinigameDef, players: MinigamePlayer[], winners: number[]): number[] {
  if (def.kind === 'ffa') return winners;
  const teams = new Set(players.filter((p) => winners.includes(p.seat)).map((p) => p.team));
  return players.filter((p) => teams.has(p.team)).map((p) => p.seat);
}

const PLACE = ['1st', '2nd', '3rd', '4th'];

const KIND_LABEL: Record<MinigameDef['kind'], string> = { ffa: '4-player minigame', '2v2': '2 vs 2 minigame', '1v3': '1 vs 3 minigame' };

function placesHtml(players: MinigamePlayer[], placement: number[][]): string {
  let place = 0;
  const rows = placement.map((group) => {
    const names = group.map((seat) => {
      const p = players.find((q) => q.seat === seat)!;
      return `<span style="color:${css(p.character.def.colors.accent)}">${p.character.def.name}</span>`;
    });
    const row = `<div><b>${PLACE[place]}</b> ${names.join(' & ')}</div>`;
    place += group.length;
    return row;
  });
  return `<div class="mg-places">${rows.join('')}</div>`;
}
