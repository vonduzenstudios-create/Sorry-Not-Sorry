import * as THREE from 'three';
import { distance } from '../board/graph';
import { makeGrudge } from '../board/grudge';
import {
  animateStatus,
  makeAnvil,
  makeBeam,
  makeBee,
  makeBomb,
  makeHeart,
  makeHive,
  makeHook,
  makeLantern,
  makeMine,
  makeNet,
  makePie,
  makePrism,
  makeRope,
  makeSplat,
  makeSpores,
  makeStatusView,
  makeTonic,
  type StatusView,
} from '../board/arsenal';
import {
  behind,
  freshStatus,
  KO_DROP,
  makeBoulder,
  makeCork,
  makePile,
  makeShockwave,
  makeStorm,
  makeTrap,
  MAX_HP,
  neighbors,
  pathAhead,
  SCATTER_RANGE,
  trapDamage,
  within,
  type CoinPile,
  type Status,
  type Trap,
} from '../board/combat';
import { Hud, rank } from '../board/hud';
import { DiceBlock } from '../board/dice';
import { makeGate } from '../board/gate';
import { ITEM_IDS, ITEMS, rollItem, type ItemId } from '../board/items';
import { BOARDS } from '../board';
import type { BoardContext, BoardDef, BoardRules, Space } from '../board/types';
import { buildSpaces, SPACE_TOP } from '../board/view';
import { Character } from '../characters/character';
import { ROSTER } from '../characters/roster';
import type { Game } from '../core/game';
import type { Scene } from '../core/scene';
import type { Seat } from '../core/session';
import { easeIn, easeOut, easeOutBack, linear, Tasks } from '../core/tasks';
import type { Controller } from '../input/input';
import { MINIGAMES } from '../minigames';
import { makeMinigamePlayers } from '../minigames/players';
import { spinRoulette } from '../minigames/roulette';
import { MinigameRunner } from '../minigames/runner';
import type { MinigameDef, MinigameKind, MinigameMode, MinigamePlayer, MinigameResult } from '../minigames/types';
import { addLights, skyDome } from '../render/environment';
import { css, PlayerColors } from '../render/palette';
import { makeCoin, makeStar } from '../render/props';
import { cachedModel, Model } from '../render/model';
import { glowSprite } from '../board/decor';
import { EndingScene, type FinalPlayer } from './ending';

const STAR_COST = 20;
/** Combat item props are modelled life size; this makes them read from the board camera. */
const PROP_SCALE = 1.6;
const ROULETTE_LABEL: Record<MinigameKind, string> = { ffa: '4-Player', '2v2': '2 vs 2', '1v3': '1 vs 3' };
const START_COINS = 10;
const CAMERA_OFFSET = new THREE.Vector3(0, 16, 14);
const SUN_OFFSET = new THREE.Vector3(8, 14, 6);

export interface BoardPlayer {
  seat: Seat;
  character: Character;
  spaceId: number;
  coins: number;
  stars: number;
  /** Held item; MP2 rules, one at a time. */
  item: ItemId | null;
  /** Board health; 0 means knocked out (drop coins, respawn at the start). */
  hp: number;
  /** Shields, poison and the like from combat items. */
  status: Status;
  /** Stats for end-of-game bonus stars and the results card. */
  stats: PlayerStats;
}

/** Everything the turn flow depends on; online, guests adopt the host's at checkpoints. */
interface BoardSnapshot {
  rng: number;
  starSpace: number;
  roundColors: ('blue' | 'red')[];
  /** Minigames played so far this game, oldest first. */
  played: string[];
  lastFive: boolean;
  players: { spaceId: number; coins: number; stars: number; item: ItemId | null; hp: number; status: Status; stats: PlayerStats }[];
  piles: CoinPile[];
  traps: Trap[];
  /** Whatever the board's own rules need to pick up where they left off. */
  rules: unknown;
}

export interface PlayerStats {
  minigameCoins: number;
  minigamesWon: number;
  maxCoins: number;
  happenings: number;
  itemsUsed: number;
}

/**
 * The board game itself. Turn flow is written as async code driven by
 * `Tasks`, so each step reads top to bottom: roll, move, land, minigame.
 */
export class BoardScene implements Scene {
  private game!: Game;
  private board!: BoardDef;
  private spaces!: Space[];
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(30, 1, 0.1, 800);
  private camTarget = new THREE.Vector3();
  private camFocus = new THREE.Vector3();
  /** Camera distance multiplier; >1 pulls back for overviews. */
  private zoom = 2.6;
  private zoomTarget = 2.6;
  private tasks = new Tasks();
  private hud!: Hud;
  private players: BoardPlayer[] = [];
  private active = -1;
  /** Seats in the order they take their turns; reset by each round's minigame. */
  private turnOrder: number[] = [];
  private turn = 1;
  private dice = new DiceBlock();
  private star!: THREE.Mesh;
  private starSpace = -1;
  private grudge = makeGrudge();
  private arrows: THREE.Group[] = [];
  private t = 0;
  private sun!: THREE.DirectionalLight;
  private alive = true;
  private runner!: MinigameRunner;
  /** Color each player landed on this round; decides the minigame type. */
  private roundColors: ('blue' | 'red')[] = [];
  private played: string[] = [];
  /** Last-5-turns event fired: blue and red spaces count double. */
  private lastFive = false;
  private gates = new Map<number, ReturnType<typeof makeGate>>();
  /** Undirected space graph, for attack ranges and coin scatter. */
  private adj: number[][] = [];
  /** Coins spilled by knocked-out players, waiting to be scooped up. */
  private piles: CoinPile[] = [];
  private pileViews: { mesh: THREE.Group; label: HTMLDivElement; move: (by: THREE.Vector3) => void; remove: () => void }[] = [];
  /** Snap Traps waiting on spaces. */
  private traps: Trap[] = [];
  private trapViews: THREE.Group[] = [];
  /** Bubble, mirror tiles, spores and so on that hang around each player. */
  private statusViews: StatusView[] = [];
  /** Health the last `hurt` actually took, after shields and mirrors. */
  private lastDealt = 0;
  /** The board's own mechanics, if it has any. */
  private rules: BoardRules | null = null;
  /** Where every space was last time anyone looked, to carry things along when rules move one. */
  private spaceAt: THREE.Vector3[] = [];
  /** Who was knocked out while the rules were running. */
  private floored: BoardPlayer | null = null;

  enter(game: Game): void {
    this.game = game;
    this.board = (BOARDS[game.session.boardId] ?? BOARDS.pirate)();
    // A whole board takes seconds to build: say so before the page stalls.
    game.net?.busy();
    this.curtain = game.ui.add(
      'mg-overlay mg-curtain board-curtain',
      `<div class="mgc-stripes"></div>
       <div class="mgc-card">
         <div class="mgc-kind">${game.session.turns} turns</div>
         <div class="mgc-name">${this.board.name}</div>
         <div class="mgc-loading">Setting up the board<span class="mgc-dots"><i></i><i></i><i></i></span></div>
       </div>`,
    );
  }

  /** Covers the screen while the board is built; null once it has lifted. */
  private curtain: HTMLDivElement | null = null;
  /** Seconds the curtain has been up before the build starts. */
  private curtainUp = 0;
  private built = false;
  /** Built, waiting for the board's shaders before anything moves. */
  private preparing = false;

  /**
   * Builds the board once the curtain is on screen. Runs inside a game step,
   * so online every peer builds on the same frame; steps then hold (as for a
   * minigame) until this peer's shaders are ready.
   */
  private build(): void {
    const game = this.game;
    this.spaces = this.board.spaces;
    this.adj = neighbors(this.spaces);

    this.scene.add(skyDome(...this.board.sky));
    this.sun = addLights(this.scene);
    // The sun's shadow box is small, so it follows the camera round the board.
    this.scene.add(this.sun.target);
    this.board.buildScenery(this.scene, this.spaces);
    // Rules are created later, so tiles and stepping stones cover every path a board can ever open.
    if (!this.board.ownTiles) this.scene.add(buildSpaces(this.spaces));
    this.buildGates();

    this.star = makeStar(0.7);
    this.star.visible = false;
    this.scene.add(this.star);
    this.dice.visible = false;
    this.scene.add(this.dice);
    this.grudge.visible = false;
    this.scene.add(this.grudge);

    for (const seat of game.session.seats) {
      const def = ROSTER.find((d) => d.id === seat.characterId)!;
      const character = new Character(def);
      this.scene.add(character);
      this.players.push({
        seat,
        character,
        spaceId: this.board.startId,
        coins: START_COINS,
        stars: 0,
        item: null,
        hp: MAX_HP,
        status: freshStatus(),
        stats: { minigameCoins: 0, minigamesWon: 0, maxCoins: START_COINS, happenings: 0, itemsUsed: 0 },
      });
    }
    for (const _ of this.players) {
      const v = makeStatusView();
      this.scene.add(v.root);
      this.statusViews.push(v);
    }
    this.spreadPlayers(true);
    this.spaceAt = this.spaces.map((s) => s.pos.clone());
    this.rules = this.board.rules?.(this.context()) ?? null;

    this.runner = new MinigameRunner(game);
    this.hud = new Hud(game.ui, this.camera);
    this.refreshHud();
    this.hud.setTurn(1, game.session.turns);

    // Open on an overview of the whole board.
    const view = this.board.overview;
    this.camTarget.copy(view?.at ?? new THREE.Vector3(0, 0, 2));
    this.zoom = this.zoomTarget = view?.zoom ?? 2.6;
    this.camFocus.copy(this.camTarget);
    game.audio.playSong(this.board.song);

    void this.run().catch((e) => {
      if (this.alive) throw e;
    });

    game.holdSteps(true);
    this.preparing = true;
    void game.renderer
      .prepare(this.scene, this.camera)
      .catch(() => {})
      .then(() => {
        if (!this.alive) return;
        // Shown only now: drawing it earlier would compile every shader at once and stall.
        game.renderer.setView(this.scene, this.camera);
        this.preparing = false;
        game.holdSteps(false);
        const curtain = this.curtain;
        this.curtain = null;
        if (!curtain) return;
        curtain.classList.add('lifting');
        curtain.style.opacity = '0';
        window.setTimeout(() => curtain.remove(), 400);
      });
  }

  exit(): void {
    if (this.alive && this.curtain) this.game.holdSteps(false);
    this.alive = false;
    this.tasks.clear();
    this.game.audio.stopSong();
  }

  // ---------------------------------------------------------------- flow

  private async run(): Promise<void> {
    const turns = this.game.session.turns;
    await this.say(`Welcome to ${this.board.name}! Buy stars for ${STAR_COST} coins. Most stars after ${turns} turns wins!`, undefined, 3);
    if (this.board.intro) await this.say(this.board.intro, undefined, 4);
    this.zoomTarget = 1;
    await this.moveStar(true);

    for (this.turn = 1; this.turn <= turns; this.turn++) {
      this.hud.setTurn(this.turn, turns);
      if (turns >= 10 && this.turn === turns - 4) await this.lastFiveEvent();
      if (this.turnOrder.length !== this.players.length) this.turnOrder = this.players.map((_, i) => i);
      if (this.rules?.roundStart) {
        await this.checkpoint(`turn${this.turn}-rules`);
        await this.rules.roundStart(this.turn);
      }
      for (const [n, i] of [...this.turnOrder].entries()) {
        await this.checkpoint(`turn${this.turn}-p${n}`);
        this.active = i;
        this.refreshHud();
        await this.playerTurn(this.players[i]);
        await this.rules?.turnEnd?.(this.players[i]);
      }
      this.active = -1;
      this.refreshHud();
      await this.checkpoint(`turn${this.turn}-minigame`);
      await this.minigame();
    }
    await this.checkpoint('results');
    await this.results();
  }

  private async playerTurn(p: BoardPlayer): Promise<void> {
    this.focus(p.character.position);
    await this.say(`${p.character.def.name}'s turn!`, undefined, 1.0);
    await this.rules?.turnStart?.(p);
    if (!(await this.statusPhase(p))) {
      p.character.pose = 'idle';
      p.character.setExpression('neutral');
      return;
    }

    const dice = await this.itemPhase(p);
    let roll = 0;
    for (let i = 0; i < dice; i++) roll += await this.rollDice(p, dice > 1 ? `Die ${i + 1} of ${dice}` : undefined);
    if (p.status.dizzy) {
      p.status.dizzy = false;
      this.refreshHud();
    }
    if (dice > 1) await this.say(`${roll} spaces in total!`, undefined, 1.0);
    let steps = roll;
    const counter = this.hud.label('steps-label', String(steps), () =>
      p.character.position.clone().add(new THREE.Vector3(0, 2.6, 0)),
    );
    p.character.setExpression('determined');

    let knockedOut = false;
    while (steps > 0) {
      const here = this.spaces[p.spaceId];
      // A board's rules can leave a space with nowhere to go.
      if (!here.next.length) break;
      const nextId = here.next.length > 1 ? await this.chooseBranch(p, here) : here.next[0];
      await this.hop(p, this.spaces[nextId].pos);
      p.spaceId = nextId;
      steps--;
      counter.el.textContent = String(steps);
      // Out of steps: the counter goes, so a "0" doesn't hang over shops and stars.
      if (steps === 0) counter.el.style.visibility = 'hidden';
      this.game.audio.play('step');
      // Spilled coins and traps work on every space you pass, not just where you stop.
      if (await this.stepOn(p, counter.el)) {
        knockedOut = true;
        break;
      }
      this.floored = null;
      const stop = await this.rules?.step?.(p, here.id);
      if (stop === 'stop') steps = 0;
      if (stop === 'out' || this.floored === p) {
        knockedOut = true;
        break;
      }
      // Rules may have carried the player somewhere else.
      const at = p.spaceId;
      if (at === this.starSpace) await this.offerStar(p);
      if (this.spaces[at].type === 'shop') await this.shop(p);
    }
    counter.remove();
    if (!knockedOut) await this.land(p);
    p.character.pose = 'idle';
    p.character.setExpression('neutral');
    this.spreadPlayers(false);
  }

  private async rollDice(p: BoardPlayer, which?: string): Promise<number> {
    const ch = p.character;
    this.dice.position.copy(ch.position).add(new THREE.Vector3(0, 3, 0));
    this.dice.scale.setScalar(0.01);
    this.dice.visible = true;
    this.dice.rolling = true;
    await this.tasks.tween(0.25, (k) => this.dice.scale.setScalar(Math.max(0.01, k)), easeOutBack);
    const prompt = (p.seat.controller ? 'Press A to hit the dice block!' : `${ch.def.name} is rolling...`) + (p.status.dizzy ? ' (Dizzy: 1 to 5 only!)' : '');
    this.hud.say(which ? `${which}: ${prompt}` : prompt);
    await this.waitPress(p.seat.controller, 0.7 + this.game.rng.next() * 0.6);
    this.hud.hideDialog();

    // Jump up and bonk the block.
    const base = ch.position.y;
    ch.pose = 'jump';
    this.game.audio.play('jump');
    await this.tasks.tween(0.18, (k) => (ch.position.y = base + k * 1.1), easeOut);
    this.dice.rolling = false;
    // Cream Pie in the eyes: the block only shows 1 to 5.
    const value = this.game.rng.int(1, p.status.dizzy ? 5 : 10);
    this.dice.show(value);
    this.game.audio.play('dice');
    await this.tasks.tween(0.18, (k) => (ch.position.y = base + (1 - k) * 1.1), linear);
    ch.position.y = base;
    ch.land();
    ch.pose = 'idle';
    await this.tasks.sleep(0.5);
    await this.tasks.tween(0.2, (k) => this.dice.scale.setScalar(Math.max(0.01, 1 - k)));
    this.dice.visible = false;
    return value;
  }

  private async hop(p: BoardPlayer, to: THREE.Vector3): Promise<void> {
    const ch = p.character;
    delete ch.userData.slide;
    const from = ch.position.clone();
    const target = to.clone().setY(to.y + SPACE_TOP);
    ch.faceToward(target.x, target.z);
    ch.pose = 'walk';
    ch.moveSpeed = 1;
    this.focus(target);
    await this.tasks.tween(
      0.3,
      (k) => {
        ch.position.lerpVectors(from, target, k);
        ch.position.y += Math.sin(k * Math.PI) * 0.6;
      },
      linear,
    );
    ch.land();
  }

  private async chooseBranch(p: BoardPlayer, here: Space): Promise<number> {
    const hasKey = p.item === 'key';
    const options = here.next.filter((id) => !this.spaces[id].gate || hasKey);
    if (options.length === 1) {
      if (p.seat.controller) await this.say('The shortcut gate is locked. A Skeleton Key would open it!', undefined, 1.4);
      return options[0];
    }
    // Arrows pointing down each path.
    for (const id of options) {
      const dir = this.spaces[id].pos.clone().sub(here.pos).setY(0).normalize();
      const arrow = new THREE.Group();
      const body = makeBranchArrow();
      // Lies along the path, tipped up toward the camera so it reads from above.
      body.rotation.x = -Math.PI / 2 + 0.55;
      arrow.add(body);
      arrow.rotation.y = Math.atan2(dir.x, dir.z);
      arrow.position.copy(here.pos).addScaledVector(dir, 1.7).setY(here.pos.y + SPACE_TOP + 0.45);
      arrow.userData.base = arrow.position.clone();
      arrow.userData.dir = dir;
      this.scene.add(arrow);
      this.arrows.push(arrow);
    }

    let pick = 0;
    const c = p.seat.controller;
    if (c) {
      this.hud.say('Which way? Point with the stick and press A.');
      await this.tasks.until(() => {
        const stick = new THREE.Vector3(c.stickX, 0, -c.stickY);
        if (stick.lengthSq() > 0.25) {
          let best = -Infinity;
          options.forEach((_, i) => {
            const d = stick.dot(this.arrows[i].userData.dir as THREE.Vector3);
            if (d > best) {
              best = d;
              pick = i;
            }
          });
        }
        this.arrows.forEach((a, i) => pulseArrow(a, i === pick, this.t));
        return c.pressed('a');
      });
    } else {
      // CPUs head for the star when one path is clearly closer.
      const d = options.map((id) => (this.starSpace >= 0 ? distance(this.spaces, id, this.starSpace, hasKey) : 0));
      const min = Math.min(...d);
      const best = options.map((_, i) => i).filter((i) => d[i] === min);
      pick = this.game.rng.pick(best);
      let cpuWait = 0;
      await this.tasks.until((dt) => {
        this.arrows.forEach((a, i) => pulseArrow(a, i === pick, this.t));
        return (cpuWait += dt) > 0.7;
      });
    }
    this.game.audio.play('confirm');
    this.hud.hideDialog();
    for (const a of this.arrows) this.scene.remove(a);
    this.arrows = [];
    const chosen = options[pick];
    if (this.spaces[chosen].gate) await this.unlockGate(p, chosen);
    return chosen;
  }

  private buildGates(): void {
    for (const s of this.spaces) {
      if (!s.gate) continue;
      const from = this.spaces.find((o) => o.next.includes(s.id))!;
      const gate = (this.board.makeGate ?? makeGate)();
      gate.position.lerpVectors(from.pos, s.pos, 0.55);
      gate.rotation.y = Math.atan2(s.pos.x - from.pos.x, s.pos.z - from.pos.z);
      this.scene.add(gate);
      this.gates.set(s.id, gate);
    }
  }

  /** Uses up the key and swings the gate open; it shuts again behind the player. */
  private async unlockGate(p: BoardPlayer, id: number): Promise<void> {
    const gate = this.gates.get(id)!;
    p.item = null;
    p.stats.itemsUsed++;
    this.refreshHud();
    this.focus(gate.position);
    this.game.audio.play('join');
    await this.say(`${p.character.def.name} opens the gate with the Skeleton Key!`, undefined, 1.2);
    await this.tasks.tween(0.5, (k) => gate.open(k), easeOut);
    this.focus(p.character.position);
    // Shut again a moment after the player walks through.
    void this.tasks.sleep(1.2).then(() => this.tasks.tween(0.5, (k) => gate.open(1 - k), easeOut));
  }

  // ---------------------------------------------------------------- spaces

  private async land(p: BoardPlayer): Promise<void> {
    const space = this.spaces[p.spaceId];
    const bonus = this.lastFive ? 2 : 1;
    // Blue and red count as themselves; event spaces count as a random color.
    const seat = this.players.indexOf(p);
    this.roundColors[seat] =
      space.type === 'blue' || space.type === 'start'
        ? 'blue'
        : space.type === 'red' || space.type === 'villain'
          ? 'red'
          : this.game.rng.pick(['blue', 'red'] as const);
    if (space.type === 'happening') p.stats.happenings++;
    if (await this.rules?.land?.(p)) return;
    switch (space.type) {
      case 'blue':
      case 'start':
        await this.changeCoins(p, 3 * bonus);
        break;
      case 'red':
        await this.changeCoins(p, -3 * bonus);
        break;
      case 'happening':
        await this.happening(p);
        break;
      case 'villain':
        await this.villain(p);
        break;
      case 'item':
        await this.itemSpace(p);
        break;
      case 'battle':
        await this.battle(p);
        break;
    }
  }

  private async changeCoins(p: BoardPlayer, amount: number): Promise<void> {
    const real = amount < 0 ? -Math.min(p.coins, -amount) : amount;
    p.coins += real;
    p.stats.maxCoins = Math.max(p.stats.maxCoins, p.coins);
    const head = p.character.position.clone().add(new THREE.Vector3(0, 2.2, 0));
    this.hud.popup(`${amount >= 0 ? '+' : ''}${real}`, head, amount >= 0);
    this.game.audio.play(amount >= 0 ? 'coin' : 'lose');
    p.character.pose = amount >= 0 ? 'cheer' : 'sulk';
    p.character.setExpression(amount >= 0 ? 'happy' : 'sad');
    this.refreshHud();
    await this.tasks.sleep(0.9);
    p.character.pose = 'idle';
  }

  private async happening(p: BoardPlayer): Promise<void> {
    p.character.setExpression('surprised');
    await this.say(`${this.board.happening.title} ${this.board.happening.description}`, undefined, 1.6);
    if (this.rules?.happening) {
      await this.rules.happening(p);
      this.focus(p.character.position);
      return;
    }
    const choices = this.spaces.filter((s) => s.type === 'blue' && s.pos.distanceTo(this.spaces[p.spaceId].pos) > 12);
    const dest = this.game.rng.pick(choices);
    if (this.board.happening.style === 'warp') {
      await this.warp(p, dest.id);
      this.focus(p.character.position);
      await this.tasks.sleep(0.4);
      if (dest.id === this.starSpace) await this.offerStar(p);
      return;
    }
    this.game.audio.play('boom');
    const ch = p.character;
    const from = ch.position.clone();
    const to = dest.pos.clone().setY(dest.pos.y + SPACE_TOP);
    ch.pose = 'jump';
    await this.tasks.tween(
      1.6,
      (k) => {
        ch.position.lerpVectors(from, to, k);
        ch.position.y += Math.sin(k * Math.PI) * 12;
        ch.rotation.x = k * Math.PI * 4;
        this.focus(ch.position);
      },
      linear,
    );
    ch.rotation.x = 0;
    ch.land();
    p.spaceId = dest.id;
    this.game.audio.play('boom');
    await this.tasks.sleep(0.4);
    if (dest.id === this.starSpace) await this.offerStar(p);
  }

  private async grudgeIn(near: THREE.Vector3): Promise<void> {
    const g = this.grudge;
    g.position.copy(near).add(new THREE.Vector3(-2.2, 0, -0.6));
    g.rotation.y = 0.6;
    g.scale.setScalar(0.01);
    g.visible = true;
    this.game.audio.play('boom');
    await this.tasks.tween(0.4, (k) => g.scale.setScalar(Math.max(0.01, k)), easeOutBack);
  }

  private async grudgeOut(): Promise<void> {
    const g = this.grudge;
    await this.tasks.tween(0.3, (k) => g.scale.setScalar(Math.max(0.01, 1 - k)));
    g.visible = false;
  }

  private async villain(p: BoardPlayer): Promise<void> {
    const ch = p.character;
    await this.grudgeIn(ch.position);
    ch.setExpression('surprised');
    await this.say('Bwahaha! Sorry... not sorry!', 'The Grudge', 1.6);

    if (p.stars > 0 && this.game.rng.next() < 0.25) {
      p.stars--;
      ch.pose = 'sulk';
      ch.setExpression('sad');
      this.refreshHud();
      await this.say(`The Grudge swipes one of ${ch.def.name}'s stars!`, 'The Grudge', 1.6);
    } else {
      const take = Math.min(p.coins, this.game.rng.pick([5, 10, 15]));
      await this.say(`The Grudge takes ${take} coins!`, 'The Grudge', 1.2);
      await this.changeCoins(p, -take);
    }
    await this.grudgeOut();
    ch.pose = 'idle';
  }

  // ---------------------------------------------------------------- star

  /** Puts the star on a new candidate space and shows it. */
  private async moveStar(first: boolean): Promise<void> {
    const candidates = this.spaces.filter((s) => s.starCandidate && s.id !== this.starSpace);
    const dest = this.game.rng.pick(candidates);
    this.starSpace = dest.id;
    const back = this.camFocus.clone();
    // The old star twirls away, then the new one drops in once the camera is there.
    if (this.star.visible) await this.hideStar();
    this.focus(dest.pos);
    await this.tasks.sleep(first ? 0.2 : 0.6);
    const rest = dest.pos.y + 2.2;
    this.star.position.copy(dest.pos).setY(rest + 2.5);
    this.star.scale.setScalar(0.01);
    this.star.visible = true;
    this.game.audio.play('star');
    void this.tasks.tween(
      0.6,
      (k) => {
        this.star.scale.setScalar(Math.max(0.01, k));
        this.star.position.y = rest + (1 - k) * 2.5;
      },
      easeOutBack,
    );
    await this.say(first ? 'The first star appears here!' : 'The star moved here!', undefined, 1.6);
    this.focus(back);
    await this.tasks.sleep(0.4);
  }

  private async hideStar(): Promise<void> {
    const from = this.star.position.clone();
    await this.tasks.tween(
      0.35,
      (k) => {
        this.star.scale.setScalar(Math.max(0.01, 1 - k));
        this.star.position.y = from.y + k * 0.8;
      },
      easeIn,
    );
    this.star.visible = false;
    this.star.scale.setScalar(1);
  }

  private async offerStar(p: BoardPlayer): Promise<void> {
    const ch = p.character;
    if (p.coins < STAR_COST) {
      ch.setExpression('sad');
      await this.say(`A star costs ${STAR_COST} coins. ${ch.def.name} can't afford it!`, undefined, 1.5);
      ch.setExpression('determined');
      return;
    }
    const buy = await this.ask(p, `Buy a star for ${STAR_COST} coins?`, ['Yes', 'No'], 0);
    if (buy !== 0) return;

    p.coins -= STAR_COST;
    p.stars++;
    this.refreshHud();
    const from = this.star.position.clone();
    const to = ch.position.clone().add(new THREE.Vector3(0, 2.5, 0));
    this.game.audio.play('star');
    await this.tasks.tween(0.6, (k) => this.star.position.lerpVectors(from, to, k));
    ch.pose = 'cheer';
    ch.setExpression('happy');
    await this.say(`${ch.def.name} got a star!`, undefined, 1.6);
    ch.pose = 'idle';
    await this.moveStar(false);
    this.focus(ch.position);
  }

  // ---------------------------------------------------------------- items

  /** Offers the held item before the roll. Returns how many dice to roll. */
  private async itemPhase(p: BoardPlayer): Promise<number> {
    if (!p.item || ITEMS[p.item].passive) return 1;
    const it = ITEMS[p.item];
    const name = p.character.def.name;
    const rivals = this.players.filter((o) => o !== p);
    // Items that need a target are only offered when one exists.
    if (!this.usable(p, p.item)) return 1;

    let use: boolean;
    if (p.seat.controller) {
      use = (await this.ask(p, `Use your ${it.name}? ${it.description}`, ['Use it', 'Save it'], 0)) === 0;
    } else {
      use = this.cpuWantsItem(p);
    }
    if (!use) return 1;

    const id = p.item;
    p.item = null;
    p.stats.itemsUsed++;
    this.refreshHud();
    this.game.audio.play('join');
    p.character.pose = 'cheer';
    await this.say(`${name} uses the ${it.name}!`, undefined, 1.2);
    p.character.pose = 'idle';
    switch (id) {
      case 'turbo':
        return 2;
      case 'gold':
        return 3;
      case 'swap':
        await this.swapPlaces(p, this.game.rng.pick(rivals));
        break;
      case 'glove':
        await this.duel(p);
        break;
      case 'chest':
        await this.pickpocket(p);
        break;
      case 'lamp':
        await this.warp(p, this.starSpace);
        await this.offerStar(p);
        break;
      case 'cork':
        await this.corkCannon(p);
        break;
      case 'storm':
        await this.stormJar(p);
        break;
      case 'trap':
        await this.setTrap(p);
        break;
      case 'quake':
        await this.quakeDrum(p);
        break;
      case 'boulder':
        await this.bowlingBoulder(p);
        break;
      case 'bomb':
        await this.fizzBomb(p);
        break;
      case 'anvil':
        await this.skyAnvil(p);
        break;
      case 'prism':
        await this.sunbeamPrism(p);
        break;
      case 'mines':
        await this.jellyMines(p);
        break;
      case 'leech':
        await this.leechLantern(p);
        break;
      case 'pie':
        await this.creamPie(p);
        break;
      case 'spores':
        await this.gloomSpores(p);
        break;
      case 'hook':
        await this.grappleHook(p);
        break;
      case 'net':
        await this.snareNet(p);
        break;
      case 'hive':
        await this.hornetHive(p);
        break;
      case 'tonic':
        await this.berryTonic(p);
        break;
      case 'bubble':
        await this.bubbleShield(p);
        break;
      case 'mirror':
        await this.mirrorShell(p);
        break;
    }
    this.focus(p.character.position);
    return 1;
  }

  /** Whether the item would do anything right now. */
  private usable(p: BoardPlayer, id: ItemId): boolean {
    switch (id) {
      case 'chest':
        return this.players.some((o) => o !== p && o.item);
      case 'trap':
        return !this.traps.some((t) => t.spaceId === p.spaceId);
      case 'mines':
        return this.mineSpots(p).length > 0;
      case 'tonic':
        return p.hp < MAX_HP;
      case 'bubble':
        return !p.status.shield;
      case 'mirror':
        return !p.status.mirror;
      default:
        return ITEMS[id].attack ? this.attackTargets(p, id).length > 0 : true;
    }
  }

  /** Poison ticks and nets hold. Returns false if the player loses this turn's move. */
  private async statusPhase(p: BoardPlayer): Promise<boolean> {
    const name = p.character.def.name;
    if (p.status.poison > 0) {
      p.status.poison--;
      this.refreshHud();
      p.character.setExpression('sad');
      await this.say(`The Gloom Spores sting! ${name} feels queasy${p.status.poison ? ` (${p.status.poison} more turn${p.status.poison === 1 ? '' : 's'})` : ' one last time'}.`, undefined, 1.4);
      // Poison works from inside: shields don't stop it.
      if (await this.hurt(p, 1, undefined, true)) return true;
    }
    if (p.status.stun) {
      this.focus(p.character.position);
      p.character.pose = 'sulk';
      p.character.setExpression('sad');
      await this.say(`${name} is tangled in a Snare Net and can't move this turn!`, undefined, 1.6);
      this.game.audio.play('back');
      p.status.stun = false;
      this.refreshHud();
      await this.tasks.sleep(0.3);
      return false;
    }
    return true;
  }

  private cpuWantsItem(p: BoardPlayer): boolean {
    const rivals = this.players.filter((o) => o !== p);
    switch (p.item) {
      case 'turbo':
      case 'gold':
        return true;
      case 'swap':
        return rank(this.players)[this.players.indexOf(p)] >= 3 && this.game.rng.next() < 0.6;
      case 'glove':
        return p.coins >= 5 && rivals.some((o) => o.coins >= 10);
      case 'chest':
        return rivals.some((o) => o.item);
      case 'lamp':
        return p.coins >= STAR_COST;
      case 'trap':
      case 'mines':
      case 'bubble':
      case 'mirror':
        return true;
      case 'tonic':
        return p.hp <= MAX_HP - 4;
      default:
        return !!p.item && !!ITEMS[p.item].attack && this.attackTargets(p, p.item).length > 0;
    }
  }

  /** Gives an item; if the player already holds one they choose which to keep. */
  private async giveItem(p: BoardPlayer, id: ItemId): Promise<void> {
    const held = p.item;
    if (held && held !== id) {
      const keep = ITEMS[held];
      const take = ITEMS[id];
      // CPUs keep whichever is worth more.
      const swap = await this.ask(p, `You can only carry one item. Keep the ${keep.name} or take the ${take.name}?`, [`Keep ${keep.name}`, `Take ${take.name}`], take.price > keep.price ? 1 : 0);
      if (swap !== 1) return;
    }
    p.item = id;
    this.refreshHud();
  }

  private async itemSpace(p: BoardPlayer): Promise<void> {
    const ch = p.character;
    ch.setExpression('surprised');
    // Roulette: flick through item names, slowing down.
    const final = rollItem(this.game.rng.next());
    let delay = 0.05;
    for (let i = 0; i < 12; i++) {
      const id = i === 11 ? final : ITEM_IDS[(i * 3 + this.game.rng.int(0, 6)) % ITEM_IDS.length];
      this.hud.say(`Item roulette... <b>${ITEMS[id].name}</b>`);
      this.game.audio.play('select');
      await this.tasks.sleep(delay);
      delay *= 1.25;
    }
    const it = ITEMS[final];
    this.game.audio.play('coin');
    ch.pose = 'cheer';
    ch.setExpression('happy');
    await this.say(`${ch.def.name} got a ${it.name}! ${it.description}`, undefined, 1.8);
    ch.pose = 'idle';
    await this.giveItem(p, final);
  }

  /** Passing or landing on the shop. One item at a time, MP2 style. */
  private async shop(p: BoardPlayer): Promise<void> {
    const human = !!p.seat.controller;
    const cheapest = Math.min(...ITEM_IDS.map((id) => ITEMS[id].price));
    if (p.item) {
      if (human) await this.say(`The shop! But ${p.character.def.name} already carries an item.`, 'Shopkeeper', 1.2);
      return;
    }
    if (p.coins < cheapest) {
      if (human) await this.say('Come back when you have some coins!', 'Shopkeeper', 1.2);
      return;
    }
    // Three random items on the shelf today, cheapest first.
    const stock = [...ITEM_IDS].sort(() => this.game.rng.next() - 0.5).slice(0, 3).sort((a, b) => ITEMS[a].price - ITEMS[b].price);
    // CPUs buy the priciest thing that still leaves 10 coins toward a star.
    const affordable = stock.map((id, i) => ({ id, i })).filter(({ id }) => p.coins - ITEMS[id].price >= 10);
    const cpuPick = affordable.length ? affordable[affordable.length - 1].i : stock.length;
    if (!human && cpuPick === stock.length) return;

    this.focus(p.character.position);
    const options = [...stock.map((id) => `${ITEMS[id].name} ●${ITEMS[id].price}`), 'Leave'];
    const describe = (sel: number) =>
      sel < stock.length ? `<b>Welcome to the shop!</b> ${ITEMS[stock[sel]].description}` : '<b>Welcome to the shop!</b> Just looking?';
    const pick = await this.ask(p, describe, options, cpuPick);
    if (pick >= stock.length) return;
    const it = ITEMS[stock[pick]];
    if (p.coins < it.price) {
      await this.say(`You need ${it.price} coins for that!`, 'Shopkeeper', 1.2);
      return;
    }
    await this.changeCoins(p, -it.price);
    p.item = it.id;
    this.refreshHud();
    await this.say(`${p.character.def.name} bought a ${it.name}!`, 'Shopkeeper', 1.2);
  }

  /** Shrink, move, pop back up. */
  private async warp(p: BoardPlayer, spaceId: number): Promise<void> {
    const ch = p.character;
    this.game.audio.play('jump');
    await this.tasks.tween(0.3, (k) => ch.scale.setScalar(Math.max(0.01, 1 - k)));
    p.spaceId = spaceId;
    ch.position.copy(this.topOf(spaceId));
    this.focus(ch.position);
    await this.tasks.sleep(0.4);
    this.game.audio.play('star');
    await this.tasks.tween(0.35, (k) => ch.scale.setScalar(Math.max(0.01, k)), easeOutBack);
    ch.land();
    this.spreadPlayers(false);
  }

  private async swapPlaces(p: BoardPlayer, other: BoardPlayer): Promise<void> {
    const a = p.spaceId;
    const b = other.spaceId;
    await this.say(`${p.character.def.name} swaps places with ${other.character.def.name}!`, undefined, 1.2);
    await Promise.all([this.warp(p, b), this.warp(other, a)]);
    other.character.setExpression('sad');
    this.focus(p.character.position);
    await this.tasks.sleep(0.6);
    other.character.setExpression('neutral');
  }

  private async pickpocket(p: BoardPlayer): Promise<void> {
    const marks = this.players.filter((o) => o !== p && o.item);
    let victim = this.game.rng.pick(marks);
    if (p.seat.controller && marks.length > 1) {
      victim = marks[await this.ask(p, 'Whose item will you pinch?', marks.map((m) => `${m.character.def.name} (${ITEMS[m.item!].name})`), 0)];
    }
    const id = victim.item!;
    victim.item = null;
    p.item = id;
    this.refreshHud();
    this.focus(victim.character.position);
    victim.character.setExpression('sad');
    victim.character.pose = 'sulk';
    this.game.audio.play('coin');
    await this.say(`${p.character.def.name} pinched ${victim.character.def.name}'s ${ITEMS[id].name}! Sorry, not sorry.`, undefined, 1.8);
    victim.character.pose = 'idle';
    victim.character.setExpression('neutral');
  }

  /** Duel Glove: pick a rival and a wager, then play a 1-on-1 minigame. */
  private async duel(p: BoardPlayer): Promise<void> {
    const rivals = this.players.filter((o) => o !== p);
    let foe: BoardPlayer;
    let wager: number;
    if (p.seat.controller) {
      foe = rivals[await this.ask(p, 'Who will you challenge?', rivals.map((r) => `${r.character.def.name} ●${r.coins}`), 0)];
      wager = [5, 10, 20][await this.ask(p, 'How many coins are on the line?', ['5', '10', '20'], 1)];
    } else {
      foe = rivals.reduce((a, b) => (b.coins > a.coins ? b : a));
      wager = 10;
    }
    const stake = Math.min(wager, p.coins, foe.coins);
    this.focus(foe.character.position);
    foe.character.setExpression('determined');
    await this.say(
      stake > 0
        ? `${p.character.def.name} challenges ${foe.character.def.name} to a duel for ${stake} coins!`
        : `${p.character.def.name} challenges ${foe.character.def.name} to a duel for bragging rights!`,
      undefined,
      1.8,
    );
    const seats = [this.players.indexOf(p), this.players.indexOf(foe)];
    const options = MINIGAMES.filter((m) => m.duel);
    const def = this.game.rng.pick(options);
    const teams = this.players.map((_, i) => (i === seats[0] ? 0 : 1));
    const { winners } = await this.playMinigame(def, makeMinigamePlayers(this.game.session.seats, teams, seats), 'duel');

    if (winners.length === 1) {
      const winner = this.players[winners[0]];
      const loser = winner === p ? foe : p;
      winner.stats.minigamesWon++;
      winner.stats.minigameCoins += stake;
      this.focus(winner.character.position);
      await this.say(`${winner.character.def.name} wins the duel${stake ? ` and takes ${stake} coins` : ''}!`, undefined, 1.4);
      if (stake) {
        void this.changeCoins(loser, -stake);
        await this.changeCoins(winner, stake);
      }
    } else {
      await this.say("It's a draw! Everyone keeps their coins.", undefined, 1.4);
    }
  }


  // ---------------------------------------------------------------- combat

  /** Rivals an attack item can hit right now, in seat order. */
  private attackTargets(p: BoardPlayer, id: ItemId): BoardPlayer[] {
    const rivals = this.players.filter((o) => o !== p);
    switch (id) {
      case 'cork': {
        const near = within(this.adj, p.spaceId, 5);
        return rivals.filter((o) => near.has(o.spaceId));
      }
      case 'quake': {
        const near = within(this.adj, p.spaceId, 3);
        return rivals.filter((o) => near.has(o.spaceId));
      }
      case 'boulder': {
        const path = pathAhead(this.spaces, p.spaceId, 10);
        return rivals.filter((o) => path.includes(o.spaceId));
      }
      case 'storm':
      case 'hive':
        return rivals;
      case 'spores':
        return rivals.filter((o) => o.status.poison === 0);
      case 'bomb':
        return this.inRange(p, rivals, 6);
      case 'leech':
        return this.inRange(p, rivals, 4);
      case 'pie':
        return this.inRange(p, rivals, 3);
      case 'net':
        return this.inRange(p, rivals, 5).filter((o) => !o.status.stun);
      case 'hook':
        return this.inRange(p, rivals, 7).filter((o) => o.spaceId !== p.spaceId);
      case 'prism': {
        const back = behind(this.spaces, p.spaceId, 8);
        return rivals.filter((o) => back.has(o.spaceId));
      }
      case 'anvil': {
        const ranks = rank(this.players);
        const best = Math.min(...rivals.map((o) => ranks[this.players.indexOf(o)]));
        return rivals.filter((o) => ranks[this.players.indexOf(o)] === best);
      }
      default:
        return [];
    }
  }

  private inRange(p: BoardPlayer, list: BoardPlayer[], range: number): BoardPlayer[] {
    const near = within(this.adj, p.spaceId, range);
    return list.filter((o) => near.has(o.spaceId));
  }

  /** Humans choose; CPUs go for whoever is closest to a knockout, then the richest. */
  private async pickTarget(p: BoardPlayer, targets: BoardPlayer[], prompt: string): Promise<BoardPlayer> {
    if (targets.length === 1) return targets[0];
    const cpu = targets.reduce((best, o, i) => {
      const b = targets[best];
      return o.hp < b.hp || (o.hp === b.hp && o.coins > b.coins) ? i : best;
    }, 0);
    return targets[await this.ask(p, prompt, targets.map((t) => `${t.character.def.name} ♥${t.hp}`), cpu)];
  }

  /** Cork Cannon: an arcing shot at one rival within 5 spaces. */
  private async corkCannon(p: BoardPlayer): Promise<void> {
    const foe = await this.pickTarget(p, this.attackTargets(p, 'cork'), 'Who will you blast?');
    const ch = p.character;
    ch.faceToward(foe.character.position.x, foe.character.position.z);
    const cork = makeCork();
    const from = ch.position.clone().add(new THREE.Vector3(0, 1.6, 0));
    const to = foe.character.position.clone().add(new THREE.Vector3(0, 1.2, 0));
    const height = 2 + from.distanceTo(to) * 0.25;
    this.scene.add(cork);
    this.game.audio.play('pop');
    await this.tasks.tween(
      0.8,
      (k) => {
        cork.position.lerpVectors(from, to, k);
        cork.position.y += Math.sin(k * Math.PI) * height;
        cork.rotation.x = k * Math.PI * 6;
        this.focus(cork.position);
      },
      linear,
    );
    this.scene.remove(cork);
    await this.hurt(foe, 4, p);
  }

  /** Storm Jar: a thundercloud finds any rival on the board. */
  private async stormJar(p: BoardPlayer): Promise<void> {
    const foe = await this.pickTarget(p, this.attackTargets(p, 'storm'), 'Who gets the storm?');
    const storm = makeStorm();
    storm.position.copy(foe.character.position).setY(foe.character.position.y + 5);
    storm.scale.setScalar(0.01);
    this.scene.add(storm);
    this.focus(foe.character.position);
    await this.tasks.tween(0.5, (k) => storm.scale.setScalar(Math.max(0.01, k)), easeOutBack);
    foe.character.setExpression('surprised');
    await this.tasks.sleep(0.5);
    for (let i = 0; i < 2; i++) {
      storm.bolt.visible = true;
      this.game.audio.play('boom');
      await this.tasks.sleep(0.12);
      storm.bolt.visible = false;
      await this.tasks.sleep(0.08);
    }
    storm.bolt.visible = true;
    const hit = this.hurt(foe, 3, p);
    await this.tasks.sleep(0.3);
    storm.bolt.visible = false;
    void this.tasks.tween(0.4, (k) => storm.scale.setScalar(Math.max(0.01, 1 - k))).then(() => this.scene.remove(storm));
    await hit;
  }

  /** Snap Trap: hidden on the user's own space until a rival steps on it. */
  private async setTrap(p: BoardPlayer): Promise<void> {
    this.traps.push({ spaceId: p.spaceId, owner: this.players.indexOf(p) });
    this.renderTraps();
    const view = this.trapViews[this.trapViews.length - 1];
    view.scale.setScalar(0.01);
    this.focus(p.character.position);
    this.game.audio.play('pop');
    await this.tasks.tween(0.35, (k) => view.scale.setScalar(Math.max(0.01, k)), easeOutBack);
    await this.say(`${p.character.def.name} hides a Snap Trap here. Watch your step!`, undefined, 1.4);
  }

  /** Quake Drum: a shockwave that hits every rival within 3 spaces. */
  private async quakeDrum(p: BoardPlayer): Promise<void> {
    const victims = this.attackTargets(p, 'quake');
    const ch = p.character;
    const base = ch.position.y;
    this.focus(ch.position);
    this.zoomTarget = 1.5;
    ch.pose = 'jump';
    this.game.audio.play('jump');
    await this.tasks.tween(0.3, (k) => (ch.position.y = base + Math.sin(k * Math.PI) * 1.8), linear);
    ch.position.y = base;
    ch.land();
    ch.pose = 'idle';
    this.game.audio.play('boom');
    const ring = makeShockwave();
    ring.position.copy(ch.position).setY(base + 0.05);
    this.scene.add(ring);
    const mat = ring.material as THREE.MeshBasicMaterial;
    await this.tasks.tween(
      0.7,
      (k) => {
        ring.scale.setScalar(1 + k * 11);
        mat.opacity = 0.85 * (1 - k);
      },
      easeOut,
    );
    this.scene.remove(ring);
    for (const v of victims) {
      this.focus(v.character.position);
      await this.hurt(v, 3, p);
    }
    this.zoomTarget = 1;
  }

  /** Bowling Boulder: rolls 10 spaces down the path, flattening rivals as it goes. */
  private async bowlingBoulder(p: BoardPlayer): Promise<void> {
    const path = pathAhead(this.spaces, p.spaceId, 10);
    const rock = makeBoulder();
    const startPos = this.topOf(p.spaceId, 0.9);
    rock.position.copy(startPos).setY(startPos.y + 6);
    this.scene.add(rock);
    this.focus(startPos);
    this.game.audio.play('boom');
    await this.tasks.tween(0.4, (k) => rock.position.lerpVectors(startPos.clone().setY(startPos.y + 6), startPos, k), easeOut);
    const hit = new Set<BoardPlayer>();
    for (const id of path) {
      const from = rock.position.clone();
      const to = this.topOf(id, 0.9);
      const dir = to.clone().sub(from);
      const axis = new THREE.Vector3(dir.z, 0, -dir.x).normalize();
      const spin = dir.length() / 0.9;
      await this.tasks.tween(
        0.22,
        (k) => {
          rock.position.lerpVectors(from, to, k);
          this.focus(rock.position);
        },
        linear,
      );
      rock.rotateOnWorldAxis(axis, spin);
      this.game.audio.play('dice');
      for (const o of this.players) {
        if (o === p || hit.has(o) || o.spaceId !== id) continue;
        hit.add(o);
        await this.hurt(o, 4, p);
      }
    }
    await this.tasks.tween(0.3, (k) => rock.scale.setScalar(Math.max(0.01, 1 - k)));
    this.scene.remove(rock);
  }

  /** Where Jelly Mines can go: free spaces up to 4 steps away, nearest first. */
  private mineSpots(p: BoardPlayer): number[] {
    const near = within(this.adj, p.spaceId, 4);
    return [...near.entries()]
      .filter(([id, d]) => d > 0 && id !== this.board.startId && !this.traps.some((t) => t.spaceId === id))
      .map(([id]) => id);
  }

  /** Throws `obj` from `a` to `b` on an arc. */
  private async lob(obj: THREE.Object3D, a: THREE.Vector3, b: THREE.Vector3, seconds: number, height: number, spin = 0): Promise<void> {
    if (obj.scale.x === 1) obj.scale.setScalar(PROP_SCALE);
    this.scene.add(obj);
    await this.tasks.tween(
      seconds,
      (k) => {
        obj.position.lerpVectors(a, b, k);
        obj.position.y += Math.sin(k * Math.PI) * height;
        obj.rotation.x = k * spin;
        this.focus(obj.position);
      },
      linear,
    );
  }

  private face(p: BoardPlayer, at: THREE.Vector3): void {
    p.character.faceToward(at.x, at.z);
  }

  /** Puts a prop over the user's head with a pop. */
  private async raise(p: BoardPlayer, obj: THREE.Object3D, lift = 2.6): Promise<void> {
    obj.position.copy(p.character.position).add(new THREE.Vector3(0, lift, 0));
    obj.scale.setScalar(0.01);
    this.scene.add(obj);
    this.focus(p.character.position);
    p.character.pose = 'cheer';
    this.game.audio.play('pop');
    await this.tasks.tween(0.35, (k) => obj.scale.setScalar(Math.max(0.01, k * PROP_SCALE)), easeOutBack);
  }

  private async lower(obj: THREE.Object3D): Promise<void> {
    const from = obj.scale.x;
    await this.tasks.tween(0.25, (k) => obj.scale.setScalar(Math.max(0.01, (1 - k) * from)));
    this.scene.remove(obj);
  }

  /** Gives health back, up to the cap. */
  private async heal(p: BoardPlayer, amount: number): Promise<void> {
    const gain = Math.min(amount, MAX_HP - p.hp);
    if (gain <= 0) return;
    p.hp += gain;
    this.refreshHud();
    const ch = p.character;
    this.hud.popup(`+${gain} ♥`, ch.position.clone().add(new THREE.Vector3(0, 2.4, 0)), true);
    this.game.audio.play('heal');
    ch.setExpression('happy');
    const heart = makeHeart();
    const base = ch.position.clone().add(new THREE.Vector3(0, 1.4, 0));
    this.scene.add(heart);
    await this.tasks.tween(
      0.8,
      (k) => {
        heart.position.copy(base).setY(base.y + k * 1.6);
        heart.rotation.y = k * Math.PI * 2;
        heart.scale.setScalar(Math.sin(Math.min(1, k * 1.4) * Math.PI) * 0.9 + 0.1);
      },
      linear,
    );
    this.scene.remove(heart);
    ch.setExpression('neutral');
  }

  /** Fizz Bomb: lobbed at one rival, the blast catches everyone next to them too. */
  private async fizzBomb(p: BoardPlayer): Promise<void> {
    const foe = await this.pickTarget(p, this.attackTargets(p, 'bomb'), 'Where will you lob the bomb?');
    const blast = within(this.adj, foe.spaceId, 1);
    const victims = this.players.filter((o) => o !== p && blast.has(o.spaceId));
    this.face(p, foe.character.position);
    const bomb = makeBomb();
    const from = p.character.position.clone().add(new THREE.Vector3(0, 1.8, 0));
    const to = this.topOf(foe.spaceId, 0.4);
    this.game.audio.play('jump');
    p.character.pose = 'cheer';
    const fizz = this.tasks.tween(1.3, (k) => bomb.spark.scale.setScalar(0.4 + Math.abs(Math.sin(k * 40)) * 0.4), linear);
    await this.lob(bomb, from, to, 0.9, 3 + from.distanceTo(to) * 0.2, Math.PI * 3);
    p.character.pose = 'idle';
    for (const v of victims) v.character.setExpression('surprised');
    await fizz;
    this.scene.remove(bomb);
    this.game.audio.play('boom');
    const ring = makeShockwave();
    (ring.material as THREE.MeshBasicMaterial).color.setHex(0xff8f6b);
    ring.position.copy(to).setY(to.y - 0.3);
    this.scene.add(ring);
    const flash = glowFlash(0xffb347);
    flash.position.copy(to);
    this.scene.add(flash);
    await this.tasks.tween(
      0.5,
      (k) => {
        ring.scale.setScalar(0.5 + k * 4);
        (ring.material as THREE.MeshBasicMaterial).opacity = 0.85 * (1 - k);
        flash.scale.setScalar(1 + k * 6);
        flash.material.opacity = 1 - k;
      },
      easeOut,
    );
    this.scene.remove(ring, flash);
    for (const v of victims) {
      this.focus(v.character.position);
      await this.hurt(v, 3, p);
    }
  }

  /** Sky Anvil: falls out of the clouds onto whoever is winning. */
  private async skyAnvil(p: BoardPlayer): Promise<void> {
    const foe = await this.pickTarget(p, this.attackTargets(p, 'anvil'), 'Who is getting too far ahead?');
    const anvil = makeAnvil();
    const ground = foe.character.position.clone();
    const top = ground.clone().setY(ground.y + 9);
    anvil.position.copy(top);
    this.scene.add(anvil);
    this.focus(ground);
    this.zoomTarget = 1.3;
    await this.say(`Something is whistling down toward ${foe.character.def.name}...`, undefined, 1);
    this.game.audio.play('whistle');
    foe.character.setExpression('surprised');
    foe.character.turnTo(0);
    const shadow = new THREE.Mesh(new THREE.CircleGeometry(0.8, 32), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0, depthWrite: false }));
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.copy(ground).setY(ground.y + 0.04);
    this.scene.add(shadow);
    await this.tasks.tween(
      1.1,
      (k) => {
        anvil.position.lerpVectors(top, ground, k * k);
        anvil.scale.setScalar(1.8);
        anvil.rotation.y = k * 0.6;
        (shadow.material as THREE.MeshBasicMaterial).opacity = k * 0.45;
        shadow.scale.setScalar(0.4 + k * 0.6);
      },
      linear,
    );
    this.game.audio.play('boom');
    const ch = foe.character;
    const squash = this.tasks.tween(0.5, (k) => ch.scale.set(1 + (1 - k) * 0.5, Math.max(0.3, 1 - (1 - k) * 0.7), 1 + (1 - k) * 0.5), easeOut);
    const hit = this.hurt(foe, 6, p);
    await squash;
    ch.scale.setScalar(1);
    await this.tasks.tween(0.3, (k) => anvil.position.lerpVectors(ground, ground.clone().add(new THREE.Vector3(1.4, 0, 0.6)), k), easeOut);
    void this.lower(anvil);
    const shade = shadow.material as THREE.MeshBasicMaterial;
    void this.tasks.tween(0.25, (k) => (shade.opacity = 0.45 * (1 - k))).then(() => this.scene.remove(shadow));
    await hit;
    this.zoomTarget = 1;
  }

  /** Sunbeam Prism: one beam for every rival on the paths behind you. */
  private async sunbeamPrism(p: BoardPlayer): Promise<void> {
    const victims = this.attackTargets(p, 'prism');
    const prism = makePrism();
    await this.raise(p, prism, 3);
    this.zoomTarget = 1.6;
    for (const v of victims) {
      const from = prism.position.clone();
      const to = v.character.position.clone().add(new THREE.Vector3(0, 1, 0));
      const beam = makeBeam();
      beam.position.copy(from);
      beam.lookAt(to);
      beam.scale.set(1, 1, 0.01);
      this.scene.add(beam);
      this.game.audio.play('star');
      const len = from.distanceTo(to);
      await this.tasks.tween(
        0.35,
        (k) => {
          beam.scale.z = Math.max(0.01, len * k);
          prism.rotation.y += 0.3;
        },
        linear,
      );
      this.focus(v.character.position);
      const hit = this.hurt(v, 3, p);
      await this.tasks.tween(0.4, (k) => ((beam.material as THREE.MeshBasicMaterial).opacity = 0.85 * (1 - k)), linear);
      this.scene.remove(beam);
      await hit;
      this.focus(p.character.position);
    }
    p.character.pose = 'idle';
    await this.lower(prism);
    this.zoomTarget = 1;
  }

  /** Jelly Mines: up to three hazards dotted around the spaces near you. */
  private async jellyMines(p: BoardPlayer): Promise<void> {
    const spots = this.mineSpots(p);
    for (let i = spots.length - 1; i > 0; i--) {
      const j = this.game.rng.int(0, i);
      [spots[i], spots[j]] = [spots[j], spots[i]];
    }
    const owner = this.players.indexOf(p);
    const from = p.character.position.clone().add(new THREE.Vector3(0, 1.6, 0));
    this.zoomTarget = 1.5;
    this.focus(p.character.position);
    p.character.pose = 'cheer';
    await Promise.all(
      spots.slice(0, 3).map(async (id, i) => {
        await this.tasks.sleep(i * 0.2);
        const mine = makeMine(PlayerColors[owner % PlayerColors.length]);
        const to = this.topOf(id).add(new THREE.Vector3(0.6, 0, 0));
        this.game.audio.play('pop');
        this.scene.add(mine);
        await this.tasks.tween(
          0.7,
          (k) => {
            mine.position.lerpVectors(from, to, k);
            mine.position.y += Math.sin(k * Math.PI) * 2.5;
            mine.scale.setScalar(0.9);
          },
          linear,
        );
        this.scene.remove(mine);
        this.traps.push({ spaceId: id, owner, kind: 'mine' });
        this.renderTraps();
      }),
    );
    p.character.pose = 'idle';
    this.zoomTarget = 1;
    await this.say(`${p.character.def.name} scattered Jelly Mines nearby. Tread carefully!`, undefined, 1.4);
  }

  /** Leech Lantern: health flows out of a rival and into you. */
  private async leechLantern(p: BoardPlayer): Promise<void> {
    const foe = await this.pickTarget(p, this.attackTargets(p, 'leech'), 'Whose health will you drain?');
    const lantern = makeLantern();
    await this.raise(p, lantern, 2.8);
    this.focus(foe.character.position.clone().lerp(p.character.position, 0.5));
    this.zoomTarget = 1.4;
    const motes = Array.from({ length: 6 }, () => glowFlash(0x7be0a6));
    const a = foe.character.position.clone().add(new THREE.Vector3(0, 1.2, 0));
    const b = lantern.position.clone();
    for (const m of motes) {
      m.scale.setScalar(1);
      this.scene.add(m);
    }
    foe.character.setExpression('surprised');
    this.game.audio.play('whistle');
    await this.tasks.tween(
      1.1,
      (k) => {
        motes.forEach((m, i) => {
          const t = Math.min(1, Math.max(0, k * 1.6 - i * 0.12));
          m.position.lerpVectors(a, b, t);
          m.position.y += Math.sin(t * Math.PI) * 1.2;
          m.material.opacity = Math.sin(t * Math.PI) ** 0.5 * 0.9;
        });
      },
      linear,
    );
    for (const m of motes) this.scene.remove(m);
    await this.hurt(foe, 3, p);
    const gained = this.lastDealt;
    p.character.pose = 'idle';
    void this.lower(lantern);
    this.focus(p.character.position);
    if (gained > 0) await this.heal(p, gained);
    this.zoomTarget = 1;
  }

  /** Cream Pie: splat! A little damage and a dizzy next roll. */
  private async creamPie(p: BoardPlayer): Promise<void> {
    const foe = await this.pickTarget(p, this.attackTargets(p, 'pie'), 'Who gets a pie in the face?');
    this.face(p, foe.character.position);
    const pie = makePie();
    const from = p.character.position.clone().add(new THREE.Vector3(0, 1.6, 0));
    const to = foe.character.position.clone().add(new THREE.Vector3(0, 1.5, 0));
    p.character.pose = 'cheer';
    this.game.audio.play('jump');
    await this.lob(pie, from, to, 0.7, 1.5, Math.PI * 4);
    this.scene.remove(pie);
    p.character.pose = 'idle';
    this.game.audio.play('pop');
    const guardHeld = foe.status.shield || foe.status.mirror;
    let splat: THREE.Object3D | null = null;
    if (!guardHeld) {
      splat = makeSplat();
      splat.position.copy(to).add(new THREE.Vector3(0, 0, 0.4));
      splat.lookAt(this.camera.position);
      this.scene.add(splat);
    }
    const out = await this.hurt(foe, 2, p);
    if (!out && this.lastDealt > 0) {
      foe.status.dizzy = true;
      this.refreshHud();
      await this.say(`${foe.character.def.name} can't see straight! Their next roll only goes up to 5.`, undefined, 1.4);
    }
    if (splat) {
      const s0 = splat;
      const y0 = s0.position.y;
      await this.tasks.tween(0.4, (k) => {
        s0.position.y = y0 - k * 0.5;
        s0.scale.set(Math.max(0.01, 1 - k * 0.6), Math.max(0.01, 1 - k), 1);
      }, easeIn);
      this.scene.remove(s0);
    }
  }

  /** Gloom Spores: a cloud settles on a rival and poisons them for 3 turns. */
  private async gloomSpores(p: BoardPlayer): Promise<void> {
    const foe = await this.pickTarget(p, this.attackTargets(p, 'spores'), 'Who will you poison?');
    const cloud = makeSpores();
    const top = foe.character.position.clone().add(new THREE.Vector3(0, 6, 0));
    const low = foe.character.position.clone().add(new THREE.Vector3(0, 2.3, 0));
    cloud.position.copy(top);
    this.scene.add(cloud);
    this.focus(foe.character.position);
    this.game.audio.play('whistle');
    await this.tasks.tween(0.9, (k) => {
      cloud.position.lerpVectors(top, low, k);
      cloud.rotation.y = k * 2;
    }, easeOut);
    const g = await this.guard(foe, p);
    void this.lower(cloud);
    const victim = g === 'hit' ? foe : g === 'bounced' ? p : null;
    if (!victim) return;
    victim.status.poison = 3;
    this.refreshHud();
    victim.character.setExpression('sad');
    victim.character.pose = 'sulk';
    this.game.audio.play('back');
    await this.say(`${victim.character.def.name} is poisoned! 1 damage at the start of each of their next 3 turns.`, undefined, 1.6);
    victim.character.pose = 'idle';
  }

  /** Grapple Hook: drag a rival over to you, then bonk. */
  private async grappleHook(p: BoardPlayer): Promise<void> {
    const foe = await this.pickTarget(p, this.attackTargets(p, 'hook'), 'Who will you reel in?');
    this.face(p, foe.character.position);
    const hook = makeHook();
    hook.scale.setScalar(PROP_SCALE);
    const rope = makeRope();
    const hand = p.character.position.clone().add(new THREE.Vector3(0, 1.4, 0));
    const target = foe.character.position.clone().add(new THREE.Vector3(0, 1.2, 0));
    this.scene.add(hook, rope);
    this.zoomTarget = 1.5;
    this.game.audio.play('jump');
    await this.tasks.tween(
      0.6,
      (k) => {
        hook.position.lerpVectors(hand, target, k);
        hook.position.y += Math.sin(k * Math.PI) * 1.5;
        hook.rotation.z = k * 6;
        rope.stretch(hand, hook.position);
        this.focus(hook.position);
      },
      linear,
    );
    this.game.audio.play('pop');
    foe.character.setExpression('surprised');
    // Reel them in.
    const fch = foe.character;
    const start = fch.position.clone();
    const dest = this.topOf(p.spaceId).add(new THREE.Vector3(0.7, 0, 0.3));
    fch.pose = 'jump';
    delete fch.userData.slide;
    await this.tasks.tween(
      0.8,
      (k) => {
        fch.position.lerpVectors(start, dest, k);
        fch.position.y += Math.sin(k * Math.PI) * 2.5;
        hook.position.copy(fch.position).add(new THREE.Vector3(0, 1.2, 0));
        rope.stretch(hand, hook.position);
        this.focus(fch.position);
      },
      easeOut,
    );
    this.scene.remove(hook, rope);
    fch.land();
    fch.pose = 'idle';
    foe.spaceId = p.spaceId;
    this.spreadPlayers(false);
    await this.say(`${p.character.def.name} reels in ${foe.character.def.name}!`, undefined, 1);
    await this.hurt(foe, 2, p);
    this.zoomTarget = 1;
  }

  /** Snare Net: a rival loses their next move. */
  private async snareNet(p: BoardPlayer): Promise<void> {
    const foe = await this.pickTarget(p, this.attackTargets(p, 'net'), 'Who will you catch?');
    this.face(p, foe.character.position);
    const net = makeNet();
    const from = p.character.position.clone().add(new THREE.Vector3(0, 1.8, 0));
    const to = foe.character.position.clone();
    net.scale.setScalar(0.5);
    p.character.pose = 'cheer';
    this.game.audio.play('jump');
    await this.lob(net, from, to, 0.8, 2.5);
    net.rotation.x = 0;
    await this.tasks.tween(0.25, (k) => net.scale.setScalar(0.5 + k * 0.5), easeOutBack);
    this.scene.remove(net);
    p.character.pose = 'idle';
    const out = await this.hurt(foe, 1, p);
    if (!out && this.lastDealt > 0) {
      foe.status.stun = true;
      this.refreshHud();
      foe.character.setExpression('sad');
      await this.say(`${foe.character.def.name} is caught in the Snare Net and will skip their next move!`, undefined, 1.6);
    }
  }

  /** Hornet Hive: a swarm splits up and stings every rival on the board. */
  private async hornetHive(p: BoardPlayer): Promise<void> {
    const victims = this.attackTargets(p, 'hive');
    const hive = makeHive();
    await this.raise(p, hive, 2.6);
    this.game.audio.play('whistle');
    await this.say('Bzzzz! The hornets are angry!', undefined, 0.9);
    const from = hive.position.clone();
    const swarm = victims.flatMap((v, vi) =>
      [0, 1, 2].map((i) => {
        const bee = makeBee();
        bee.scale.setScalar(2.2);
        this.scene.add(bee);
        return { bee, v, phase: vi * 1.7 + i * 2.1 };
      }),
    );
    this.focus(this.centroid());
    this.zoomTarget = 2;
    await this.tasks.tween(
      1.6,
      (k) => {
        for (const { bee, v, phase } of swarm) {
          const to = v.character.position.clone().add(new THREE.Vector3(0, 1.4, 0));
          const prev = bee.position.clone();
          bee.position.lerpVectors(from, to, k);
          bee.position.y += Math.sin(k * Math.PI) * 3;
          bee.position.x += Math.sin(k * 14 + phase) * 0.35 * (1 - k * 0.6);
          bee.position.z += Math.cos(k * 12 + phase) * 0.35 * (1 - k * 0.6);
          // They crawl out of the hive rather than appearing full size.
          bee.scale.setScalar(Math.max(0.01, 2.2 * Math.min(1, k * 6)));
          bee.lookAt(bee.position.clone().multiplyScalar(2).sub(prev));
        }
      },
      linear,
    );
    // The swarm scatters and shrinks off into the sky rather than vanishing on the spot.
    const away = swarm.map(({ bee, phase }) => ({ bee, from: bee.position.clone(), dir: new THREE.Vector3(Math.cos(phase * 2.3), 1.2, Math.sin(phase * 2.3)).normalize().multiplyScalar(5) }));
    void this.tasks
      .tween(
        0.9,
        (k) => {
          for (const { bee, from, dir } of away) {
            const prev = bee.position.clone();
            bee.position.copy(from).addScaledVector(dir, k);
            bee.position.y += Math.sin(k * 20) * 0.15;
            bee.scale.setScalar(Math.max(0.01, 2.2 * (1 - k)));
            bee.lookAt(bee.position.clone().multiplyScalar(2).sub(prev));
          }
        },
        easeIn,
      )
      .then(() => {
        for (const { bee } of swarm) this.scene.remove(bee);
      });
    p.character.pose = 'idle';
    void this.lower(hive);
    for (const v of victims) {
      this.focus(v.character.position);
      await this.hurt(v, 2, p);
    }
    this.zoomTarget = 1;
  }

  /** Berry Tonic: drink, glow, heal. */
  private async berryTonic(p: BoardPlayer): Promise<void> {
    const bottle = makeTonic();
    await this.raise(p, bottle, 2.4);
    await this.tasks.tween(0.5, (k) => (bottle.rotation.z = k * 2.2), easeOut);
    void this.lower(bottle);
    p.character.pose = 'idle';
    await this.heal(p, 5);
  }

  private async bubbleShield(p: BoardPlayer): Promise<void> {
    p.status.shield = true;
    this.focus(p.character.position);
    this.game.audio.play('pop');
    await this.tasks.sleep(0.4);
    this.refreshHud();
    await this.say(`${p.character.def.name} is wrapped in a Bubble Shield. The next hit won't hurt!`, undefined, 1.4);
  }

  private async mirrorShell(p: BoardPlayer): Promise<void> {
    p.status.mirror = true;
    this.focus(p.character.position);
    this.game.audio.play('star');
    await this.tasks.sleep(0.5);
    this.refreshHud();
    await this.say(`${p.character.def.name}'s Mirror Shell gleams. The next attack aimed at them bounces back!`, undefined, 1.5);
  }

  /**
   * A Bubble Shield or Mirror Shell gets the first say on any hit. Resolves
   * 'hit' if the attack gets through. A mirror only turns attacks that a
   * rival aimed (`from`); traps and board hazards just pass it by.
   */
  private async guard(v: BoardPlayer, from?: BoardPlayer): Promise<'hit' | 'blocked' | 'bounced'> {
    const ch = v.character;
    const view = this.statusViews[this.players.indexOf(v)];
    const head = ch.position.clone().add(new THREE.Vector3(0, 2.4, 0));
    if (v.status.shield) {
      this.focus(ch.position);
      this.game.audio.play('pop');
      await this.tasks.tween(0.3, (k) => (view.bubble.userData.boost = 1 + k * 0.35), easeOut);
      v.status.shield = false;
      view.bubble.userData.boost = 1;
      this.refreshHud();
      this.hud.popup('Blocked!', head, true);
      await this.say(`${ch.def.name}'s Bubble Shield soaks up the hit!`, undefined, 1.2);
      return 'blocked';
    }
    if (v.status.mirror && from && from !== v) {
      this.focus(ch.position);
      this.game.audio.play('star');
      await this.tasks.tween(0.4, (k) => (view.mirror.userData.boost = 1 + Math.sin(k * Math.PI) * 0.3), linear);
      view.mirror.userData.boost = 1;
      v.status.mirror = false;
      this.refreshHud();
      this.hud.popup('Reflected!', head, true);
      await this.say(`The Mirror Shell bounces it straight back at ${from.character.def.name}!`, undefined, 1.3);
      return 'bounced';
    }
    return 'hit';
  }

  /**
   * Deals board damage. `from` is the rival who aimed it, for Mirror Shells;
   * `pierce` skips shields entirely. Resolves true if it knocked `v` out.
   */
  private async hurt(v: BoardPlayer, dmg: number, from?: BoardPlayer, pierce = false): Promise<boolean> {
    if (!pierce) {
      const g = await this.guard(v, from);
      if (g !== 'hit') {
        this.lastDealt = 0;
        if (g === 'bounced' && from) {
          await this.hurt(from, dmg);
          this.lastDealt = 0;
        }
        return false;
      }
    }
    const ch = v.character;
    this.lastDealt = Math.min(v.hp, dmg);
    v.hp = Math.max(0, v.hp - dmg);
    this.refreshHud();
    this.hud.popup(`-${dmg} ♥`, ch.position.clone().add(new THREE.Vector3(0, 2.4, 0)), false);
    this.game.audio.play('hurt');
    ch.pose = 'sulk';
    ch.setExpression('sad');
    const base = ch.position.y;
    await this.tasks.tween(
      0.45,
      (k) => {
        ch.position.y = base + Math.sin(k * Math.PI) * 0.7;
        ch.rotation.z = Math.sin(k * Math.PI * 3) * 0.35 * (1 - k);
      },
      linear,
    );
    ch.position.y = base;
    ch.rotation.z = 0;
    await this.tasks.sleep(0.35);
    if (v.hp > 0) {
      ch.pose = 'idle';
      ch.setExpression('neutral');
      return false;
    }
    await this.knockOut(v);
    return true;
  }

  /** Out of health: spill coins around this spot, then respawn at the start with full HP. */
  private async knockOut(p: BoardPlayer): Promise<void> {
    const ch = p.character;
    const name = ch.def.name;
    this.focus(ch.position);
    this.hud.banner('K.O.!', 1600);
    this.game.audio.play('back');
    await this.tasks.tween(0.4, (k) => (ch.rotation.z = (k * Math.PI) / 2), easeOut);
    const drop = Math.ceil(p.coins * KO_DROP);
    await this.say(`${name} is knocked out!`, undefined, 1.2);
    if (drop > 0) {
      p.coins -= drop;
      this.refreshHud();
      await this.scatterCoins(p, drop);
      await this.say(`${drop} coin${drop === 1 ? '' : 's'} spill across the board! Anyone else can grab them by walking past.`, undefined, 2);
    }
    await this.tasks.tween(0.25, (k) => (ch.rotation.z = ((1 - k) * Math.PI) / 2));
    ch.rotation.z = 0;
    await this.warp(p, this.board.startId);
    p.hp = MAX_HP;
    p.status = freshStatus();
    this.refreshHud();
    this.hud.popup(`♥ ${MAX_HP}`, ch.position.clone().add(new THREE.Vector3(0, 2.4, 0)), true);
    await this.say(`${name} is back at the start with full health.`, undefined, 1.4);
    ch.pose = 'idle';
    ch.setExpression('neutral');
  }

  /** Splits `amount` into piles on random spaces near the player and flings coins to them. */
  private async scatterCoins(p: BoardPlayer, amount: number): Promise<void> {
    const near = [...within(this.adj, p.spaceId, SCATTER_RANGE).keys()];
    for (let i = near.length - 1; i > 0; i--) {
      const j = this.game.rng.int(0, i);
      [near[i], near[j]] = [near[j], near[i]];
    }
    const n = Math.min(near.length, Math.max(1, Math.ceil(amount / 3)));
    const owner = this.players.indexOf(p);
    const from = p.character.position.clone().add(new THREE.Vector3(0, 1, 0));
    this.focus(from);
    this.zoomTarget = 1.4;
    this.game.audio.play('coin');
    await Promise.all(
      near.slice(0, n).map(async (spaceId, i) => {
        const share = Math.floor(amount / n) + (i < amount % n ? 1 : 0);
        const coin = makeCoin(0.3);
        const to = this.topOf(spaceId, 0.2);
        this.scene.add(coin);
        await this.tasks.tween(
          0.8,
          (k) => {
            coin.position.lerpVectors(from, to, k);
            coin.position.y += Math.sin(k * Math.PI) * 3;
            coin.rotation.y = k * Math.PI * 6;
          },
          linear,
        );
        this.scene.remove(coin);
        const pile = this.piles.find((o) => o.spaceId === spaceId && o.owner === owner);
        if (pile) pile.amount += share;
        else this.piles.push({ spaceId, owner, amount: share });
        this.renderPiles();
      }),
    );
    this.zoomTarget = 1;
  }

  /** Passing a space: scoop up rivals' spilled coins, then spring any rival's trap. True if knocked out. */
  private async stepOn(p: BoardPlayer, counter: HTMLElement): Promise<boolean> {
    const seat = this.players.indexOf(p);
    const loot = this.piles.filter((o) => o.spaceId === p.spaceId && o.owner !== seat);
    if (loot.length) {
      const total = loot.reduce((n, o) => n + o.amount, 0);
      // The coins hop up into the player's hands instead of vanishing off the space.
      const flying = loot.map((o) => this.pileViews[this.piles.indexOf(o)]);
      this.pileViews = this.pileViews.filter((v) => !flying.includes(v));
      this.piles = this.piles.filter((o) => !loot.includes(o));
      for (const v of flying) v.label.remove();
      const starts = flying.map((v) => v.mesh.position.clone());
      const hands = p.character.position.clone().add(new THREE.Vector3(0, 1.3, 0));
      this.game.audio.play('coin');
      await this.tasks.tween(
        0.35,
        (k) =>
          flying.forEach((v, i) => {
            v.mesh.position.lerpVectors(starts[i], hands, k);
            v.mesh.position.y += Math.sin(k * Math.PI) * 1.2;
            v.mesh.scale.setScalar(Math.max(0.01, 1 - k * 0.7));
          }),
        easeIn,
      );
      for (const v of flying) v.remove();
      await this.changeCoins(p, total);
      p.character.pose = 'walk';
    }
    const trap = this.traps.find((t) => t.spaceId === p.spaceId && t.owner !== seat);
    if (!trap) return false;
    this.traps = this.traps.filter((t) => t !== trap);
    this.renderTraps();
    counter.style.visibility = 'hidden';
    const color = PlayerColors[trap.owner % PlayerColors.length];
    const jaws = trap.kind === 'mine' ? makeMine(color) : makeTrap(color);
    jaws.position.copy(this.topOf(p.spaceId));
    this.scene.add(jaws);
    this.game.audio.play('pop');
    await this.tasks.tween(0.25, (k) => jaws.scale.set(1 + k * 0.4, 1 + Math.sin(k * Math.PI) * 2, 1 + k * 0.4), easeOut);
    this.scene.remove(jaws);
    p.character.setExpression('surprised');
    const owner = this.players[trap.owner].character.def.name;
    if (trap.kind === 'mine') {
      this.game.audio.play('boom');
      await this.say(`SPLOOSH! ${p.character.def.name} set off one of ${owner}'s Jelly Mines!`, undefined, 1.2);
    } else {
      await this.say(`SNAP! ${p.character.def.name} stepped on ${owner}'s Snap Trap!`, undefined, 1.2);
    }
    const out = await this.hurt(p, trapDamage(trap));
    if (counter.textContent !== '0') counter.style.visibility = '';
    p.character.pose = 'walk';
    return out;
  }

  private renderPiles(): void {
    for (const v of this.pileViews) v.remove();
    this.pileViews = this.piles.map((pile) => {
      const others = this.piles.filter((o) => o.spaceId === pile.spaceId);
      const slot = others.indexOf(pile);
      const mesh = makePile(pile.amount);
      const angle = slot * 2.1 + 0.6;
      mesh.position.copy(this.topOf(pile.spaceId));
      mesh.position.x += Math.cos(angle) * 0.75;
      mesh.position.z += Math.sin(angle) * 0.75;
      this.scene.add(mesh);
      const color = css(PlayerColors[pile.owner % PlayerColors.length]);
      const at = mesh.position.clone().add(new THREE.Vector3(0, 0.9, 0));
      const label = this.hud.label('pile-label', `● ${pile.amount}`, () => at);
      label.el.style.borderColor = color;
      label.el.title = `${this.players[pile.owner].character.def.name}'s spilled coins`;
      return {
        mesh,
        label: label.el,
        move: (by) => {
          mesh.position.add(by);
          at.add(by);
        },
        remove: () => {
          this.scene.remove(mesh);
          label.remove();
        },
      };
    });
  }

  private renderTraps(): void {
    for (const v of this.trapViews) this.scene.remove(v);
    this.trapViews = this.traps.map((t) => {
      const color = PlayerColors[t.owner % PlayerColors.length];
      const mesh = t.kind === 'mine' ? makeMine(color) : makeTrap(color);
      mesh.position.copy(this.topOf(t.spaceId));
      mesh.position.x -= t.kind === 'mine' ? -0.6 : 0.6;
      mesh.scale.setScalar(t.kind === 'mine' ? 0.9 : 0.7);
      this.scene.add(mesh);
      return mesh;
    });
  }

  // ---------------------------------------------------------------- events

  /** Everyone chips into a pot; the battle minigame's winners split it. */
  private async battle(p: BoardPlayer): Promise<void> {
    p.character.setExpression('surprised');
    this.game.audio.play('boom');
    this.hud.banner('BATTLE!');
    const stake = this.game.rng.pick([5, 10, 20]);
    await this.say(`A battle minigame! Everyone puts ${stake} coins into the pot!`, undefined, 1.8);
    let pot = 0;
    for (const o of this.players) {
      const take = Math.min(o.coins, stake);
      pot += take;
      if (take) void this.changeCoins(o, -take);
    }
    this.focus(this.centroid());
    await this.tasks.sleep(1.1);
    if (pot === 0) {
      await this.say('Nobody has any coins! The battle is called off.', undefined, 1.4);
      return;
    }
    const def = this.pickMinigame('ffa');
    const { winners } = await this.playMinigame(def, makeMinigamePlayers(this.game.session.seats, [0, 1, 2, 3]), 'battle');
    if (winners.length === 0) {
      await this.say(`No winner... the Grudge pockets all ${pot} coins!`, 'The Grudge', 1.6);
      return;
    }
    const share = Math.floor(pot / winners.length);
    await this.say(`${this.names(winners)} win${winners.length === 1 ? 's' : ''} the pot: ${share} coins${winners.length > 1 ? ' each' : ''}!`, undefined, 1.6);
    for (const seat of winners) {
      const w = this.players[seat];
      w.stats.minigamesWon++;
      w.stats.minigameCoins += share;
      void this.changeCoins(w, share);
    }
    await this.tasks.sleep(1);
  }

  /** The Grudge shakes things up for the final stretch. */
  private async lastFiveEvent(): Promise<void> {
    this.lastFive = true;
    const ranks = rank(this.players);
    const worst = Math.max(...ranks);
    const losers = this.players.filter((_, i) => ranks[i] === worst);
    this.focus(losers[0].character.position);
    this.hud.banner('Last 5 turns!', 2600);
    await this.grudgeIn(losers[0].character.position);
    await this.say("Bwahaha! It's the last 5 turns! Time to stir things up!", 'The Grudge', 2);
    await this.say(`${losers.map((l) => l.character.def.name).join(' and ')} in last place get${losers.length === 1 ? 's' : ''} 10 coins. Sorry, not sorry, everyone else!`, 'The Grudge', 2);
    for (const l of losers) void this.changeCoins(l, 10);
    await this.tasks.sleep(1);
    await this.say('And from now on, blue and red spaces are worth double!', 'The Grudge', 2);
    await this.grudgeOut();
  }

  // ---------------------------------------------------------------- minigame + results

  private pickMinigame(kind: MinigameKind): MinigameDef {
    // Deal like a deck: nothing comes up twice until every game of this kind has had its turn,
    // and never the same game two rounds running.
    const options = MINIGAMES.filter((m) => m.kind === kind);
    const last = this.played[this.played.length - 1];
    const ids = new Set(options.map((m) => m.id));
    const sinceReshuffle = this.played.filter((id) => ids.has(id));
    const dealt = new Set(sinceReshuffle.slice(sinceReshuffle.length - (sinceReshuffle.length % options.length)));
    let fresh = options.filter((m) => !dealt.has(m.id) && m.id !== last);
    if (!fresh.length) fresh = options.filter((m) => m.id !== last);
    const def = this.game.rng.pick(fresh.length ? fresh : options);
    this.played.push(def.id);
    return def;
  }

  /** Plays a minigame and returns to the board view and music. */
  private async playMinigame(def: MinigameDef, players: MinigamePlayer[], mode: MinigameMode): Promise<MinigameResult> {
    // The roulette shows every game that could have come up; the pick is already made.
    const pool = mode === 'duel' ? MINIGAMES.filter((m) => m.duel) : MINIGAMES.filter((m) => m.kind === def.kind);
    const label = mode === 'duel' ? 'Duel' : mode === 'battle' ? 'Battle' : ROULETTE_LABEL[def.kind];
    const wheel = await spinRoulette(this.game, this.tasks, label, pool, def);
    this.game.audio.stopSong();
    // The wheel stays under the loading curtain, then hides with the rest of the HUD.
    const result = await this.runner.run(def, players, mode);
    wheel.remove();
    this.game.renderer.setView(this.scene, this.camera);
    this.game.audio.playSong(this.board.song);
    for (const p of this.players) {
      p.character.pose = 'idle';
      p.character.setExpression('neutral');
    }
    return result;
  }

  private async minigame(): Promise<void> {
    this.focus(this.centroid());
    const blues = this.players.map((_, i) => this.roundColors[i] ?? 'blue');
    const nBlue = blues.filter((c) => c === 'blue').length;
    const kind: MinigameKind = nBlue === 0 || nBlue === 4 ? 'ffa' : nBlue === 2 ? '2v2' : '1v3';
    // 2v2: blue team vs red team. 1v3: the odd color out goes solo (team 0).
    const soloColor = nBlue === 1 ? 'blue' : 'red';
    const teams = blues.map((c, i) => (kind === 'ffa' ? i : kind === '2v2' ? (c === 'blue' ? 0 : 1) : c === soloColor ? 0 : 1));
    const label = kind === 'ffa' ? 'a 4-player' : kind === '2v2' ? 'a 2 vs 2' : 'a 1 vs 3';
    await this.say(`Minigame time! It's ${label} minigame!`, undefined, 1.6);

    const def = this.pickMinigame(kind);
    const played = await this.playMinigame(def, makeMinigamePlayers(this.game.session.seats, teams), 'round');
    // Online, the host's result is the one that counts.
    const { winners, placement } = await this.sync(`turn${this.turn}-winners`, played);
    this.roundColors = [];

    for (const seat of winners) {
      const p = this.players[seat];
      p.stats.minigameCoins += 10;
      p.stats.minigamesWon++;
      void this.changeCoins(p, 10);
    }
    if (winners.length) {
      await this.say(`${this.names(winners)} win${winners.length === 1 ? 's' : ''} 10 coins!`, undefined, 1.6);
    }
    await this.reorderTurns(placement);
    for (const p of this.players) {
      p.character.pose = 'idle';
      p.character.setExpression('neutral');
    }
  }

  /** Minigame places set the next turn order: 1st goes first. Ties keep their old order. */
  private async reorderTurns(placement: number[][]): Promise<void> {
    if (this.turn >= this.game.session.turns) return;
    const old = this.turnOrder.length === this.players.length ? this.turnOrder : this.players.map((_, i) => i);
    const order = placement.flatMap((group) => [...group].sort((a, b) => old.indexOf(a) - old.indexOf(b)));
    for (const seat of old) if (!order.includes(seat)) order.push(seat);
    const changed = order.some((s, i) => s !== old[i]);
    this.turnOrder = order;
    if (changed) await this.say(`New turn order: ${order.map((s) => this.players[s].character.def.name).join(', ')}.`, undefined, 1.8);
  }

  private async results(): Promise<void> {
    if (this.star.visible) void this.hideStar();
    this.focus(this.centroid());
    this.zoomTarget = 1.6;
    this.game.audio.play('boom');
    this.hud.banner('GAME OVER!', 2400);
    for (const p of this.players) p.character.pose = 'wave';
    await this.say("That's the final turn! Let's head to the results!", undefined, 2.4);
    const final: FinalPlayer[] = this.players.map((p) => ({
      characterId: p.seat.characterId,
      cpu: !p.seat.controller,
      stars: p.stars,
      coins: p.coins,
      stats: { ...p.stats },
    }));
    this.game.scenes.go(new EndingScene(final));
  }

  // ---------------------------------------------------------------- online

  /**
   * Online: waits until every peer reaches `key`, then everyone continues on
   * the same frame with the host's `data`. Offline it returns `data` at once.
   */
  private async sync<T>(key: string, data: T): Promise<T> {
    const net = this.game.net;
    if (!net) return data;
    net.barrier(key, data);
    await this.tasks.until(() => net.isReleased(key));
    return net.released(key) as T;
  }

  /** A turn boundary: everyone lines up and takes the host's board state. */
  private async checkpoint(key: string): Promise<void> {
    if (!this.game.net) return;
    this.restore(await this.sync(key, this.snapshot()));
  }

  private snapshot(): BoardSnapshot {
    return {
      rng: this.game.rng.seed,
      starSpace: this.starSpace,
      roundColors: [...this.roundColors],
      played: [...this.played],
      lastFive: this.lastFive,
      players: this.players.map((p) => ({ spaceId: p.spaceId, coins: p.coins, stars: p.stars, item: p.item, hp: p.hp, status: { ...p.status }, stats: { ...p.stats } })),
      piles: this.piles.map((o) => ({ ...o })),
      traps: this.traps.map((t) => ({ ...t })),
      rules: this.rules?.save() ?? null,
    };
  }

  private restore(s: BoardSnapshot): void {
    this.game.rng.reset(s.rng);
    // First, since everything below is placed on spaces the rules may move.
    if (this.rules && JSON.stringify(s.rules) !== JSON.stringify(this.rules.save())) {
      this.rules.load(s.rules);
      this.pathsChanged();
    }
    if (s.starSpace !== this.starSpace && s.starSpace >= 0) {
      this.star.visible = true;
      this.star.position.copy(this.spaces[s.starSpace].pos);
      this.star.position.y += 2.2;
    }
    this.starSpace = s.starSpace;
    this.roundColors = [...s.roundColors];
    this.played = [...s.played];
    this.lastFive = s.lastFive;
    let moved = false;
    s.players.forEach((d, i) => {
      const p = this.players[i];
      moved ||= p.spaceId !== d.spaceId;
      Object.assign(p, { spaceId: d.spaceId, coins: d.coins, stars: d.stars, item: d.item, hp: d.hp, status: { ...d.status }, stats: { ...d.stats } });
    });
    if (JSON.stringify(s.piles) !== JSON.stringify(this.piles)) {
      this.piles = s.piles.map((o) => ({ ...o }));
      this.renderPiles();
    }
    if (JSON.stringify(s.traps) !== JSON.stringify(this.traps)) {
      this.traps = s.traps.map((t) => ({ ...t }));
      this.renderTraps();
    }
    if (moved) this.spreadPlayers(true);
    this.refreshHud();
  }

  digest(): number {
    let h = this.turn * 31 + this.active + this.starSpace * 7 + (this.runner?.active ? 1000 : 0);
    if (this.runner?.active) h = Math.imul(h, 16777619) ^ this.runner.digest();
    for (const p of this.players) {
      const st = p.status;
      h = Math.imul(h, 16777619) ^ (p.spaceId * 997 + p.coins * 31 + p.stars + p.hp * 7919);
      h = Math.imul(h, 16777619) ^ (+st.shield + 2 * +st.mirror + 4 * +st.stun + 8 * +st.dizzy + 16 * st.poison);
    }
    h = Math.imul(h, 16777619) ^ (this.piles.length * 131 + this.traps.length);
    if (this.rules) for (const ch of JSON.stringify([this.rules.save(), this.spaces.map((s) => s.next)])) h = Math.imul(h, 16777619) ^ ch.charCodeAt(0);
    return h >>> 0;
  }

  // ---------------------------------------------------------------- helpers

  /** Shows a dialog line; continues on A (any human) or after `auto` seconds. */
  private async say(text: string, speaker?: string, auto = 2.2): Promise<void> {
    this.hud.say(text, speaker);
    let t = 0;
    await this.tasks.until((dt) => {
      t += dt;
      const skip = t > 0.25 && this.game.session.humans.some((s) => s.controller!.pressed('a'));
      return skip || t >= auto;
    });
    this.hud.hideDialog();
  }

  /**
   * Human picks with left/right + A; CPUs answer `cpuChoice` after a beat.
   * `text` can depend on the highlighted option (shop descriptions).
   */
  private async ask(p: BoardPlayer, prompt: string | ((sel: number) => string), options: string[], cpuChoice: number): Promise<number> {
    const c = p.seat.controller;
    const text = (i: number) => (typeof prompt === 'string' ? prompt : prompt(i));
    let sel = 0;
    this.hud.choices(text(sel), options, sel);
    if (!c) {
      await this.tasks.sleep(0.8);
      sel = cpuChoice;
      this.hud.choices(text(sel), options, sel);
      await this.tasks.sleep(0.5);
    } else {
      let latch = false;
      await this.tasks.until(() => {
        const x = c.stickX;
        if (Math.abs(x) > 0.5 && !latch) {
          sel = (sel + (x > 0 ? 1 : options.length - 1)) % options.length;
          this.game.audio.play('select');
          this.hud.choices(text(sel), options, sel);
        }
        latch = Math.abs(x) > 0.5;
        if (c.pressed('b')) sel = options.length - 1;
        return c.pressed('a') || c.pressed('b');
      });
    }
    this.game.audio.play('confirm');
    this.hud.hideDialog();
    return sel;
  }

  /** Waits for A from a human, or `cpuDelay` seconds for a CPU. */
  private waitPress(c: Controller | null, cpuDelay: number): Promise<void> {
    if (!c) return this.tasks.sleep(cpuDelay);
    return this.tasks.until(() => c.pressed('a'));
  }

  private names(seats: number[]): string {
    return seats.map((s) => this.players[s].character.def.name).join(' & ');
  }

  private focus(p: THREE.Vector3): void {
    // Follow the ground, not the jump: the height comes from the closest space.
    let near = Infinity;
    let y = 0;
    for (const s of this.spaces) {
      const d = s.pos.distanceToSquared(p);
      if (d < near) {
        near = d;
        y = s.pos.y;
      }
    }
    this.camTarget.copy(p).setY(y);
  }

  /** A space's walking surface, or a point `lift` above it. */
  private topOf(id: number, lift = 0): THREE.Vector3 {
    const { x, y, z } = this.spaces[id].pos;
    return new THREE.Vector3(x, y + SPACE_TOP + lift, z);
  }

  /** Paths were rewired or spaces moved: whatever stands on a space goes along with it. */
  private pathsChanged(): void {
    this.adj = neighbors(this.spaces);
    const by = new THREE.Vector3();
    for (const s of this.spaces) {
      by.subVectors(s.pos, this.spaceAt[s.id]);
      if (by.lengthSq() < 1e-12) continue;
      this.spaceAt[s.id].copy(s.pos);
      for (const p of this.players) {
        if (p.spaceId !== s.id) continue;
        p.character.position.add(by);
        (p.character.userData.slide as THREE.Vector3 | undefined)?.add(by);
      }
      this.piles.forEach((o, i) => o.spaceId === s.id && this.pileViews[i].move(by));
      this.traps.forEach((o, i) => o.spaceId === s.id && this.trapViews[i].position.add(by));
      if (this.starSpace === s.id) this.star.position.add(by);
    }
  }

  /** What a board's own rules get to work with. */
  private context(): BoardContext {
    return {
      spaces: this.spaces,
      scene: this.scene,
      players: this.players,
      rng: this.game.rng,
      say: (text, auto, speaker) => this.say(text, speaker, auto),
      ask: (p, prompt, options, cpu) => this.ask(p, prompt, options, cpu),
      focus: (at) => this.focus(at),
      zoom: (k) => (this.zoomTarget = k),
      tween: (s, step, ease) => this.tasks.tween(s, step, ease),
      sleep: (s) => this.tasks.sleep(s),
      sound: (name) => this.game.audio.play(name),
      coins: (p, n) => this.changeCoins(p, n),
      hurt: async (p, dmg) => {
        const out = await this.hurt(p, dmg);
        if (out) this.floored = p;
        return out;
      },
      walk: async (p, id) => {
        await this.hop(p, this.spaces[id].pos);
        p.spaceId = id;
        p.character.pose = 'idle';
      },
      carry: async (p, id, via, seconds, pose = 'idle') => {
        const ch = p.character;
        const curve = new THREE.CatmullRomCurve3([ch.position.clone(), ...via, this.topOf(id)], false, 'centripetal');
        delete ch.userData.slide;
        ch.pose = pose;
        const next = new THREE.Vector3();
        await this.tasks.tween(
          seconds,
          (k) => {
            curve.getPointAt(k, ch.position);
            curve.getTangentAt(Math.min(k, 0.999), next);
            if (Math.hypot(next.x, next.z) > 0.05) ch.rotation.y = Math.atan2(next.x, next.z);
            if (this.players[this.active] === p || this.active < 0) this.focus(ch.position);
          },
          linear,
        );
        p.spaceId = id;
        ch.land();
        ch.pose = 'idle';
      },
      warp: (p, id) => this.warp(p, id),
      place: (p, id) => {
        p.spaceId = id;
        this.spreadPlayers(false);
      },
      distance: (from, to) => distance(this.spaces, from, to),
      offerStar: async (p) => {
        if (p.spaceId === this.starSpace) await this.offerStar(p);
      },
      starSpace: () => this.starSpace,
      pathsChanged: () => this.pathsChanged(),
      settle: () => this.spreadPlayers(false),
    };
  }

  private centroid(): THREE.Vector3 {
    const c = new THREE.Vector3();
    for (const p of this.players) c.add(p.character.position);
    return c.divideScalar(this.players.length);
  }

  /** Players sharing a space stand in a little cluster instead of overlapping. */
  private spreadPlayers(instant: boolean): void {
    const groups = new Map<number, BoardPlayer[]>();
    for (const p of this.players) {
      const list = groups.get(p.spaceId) ?? [];
      list.push(p);
      groups.set(p.spaceId, list);
    }
    for (const [id, list] of groups) {
      const base = this.spaces[id].pos;
      list.forEach((p, i) => {
        const offset =
          list.length === 1 ? new THREE.Vector3() : new THREE.Vector3(Math.cos((i / list.length) * Math.PI * 2) * 0.55, 0, Math.sin((i / list.length) * Math.PI * 2) * 0.55);
        const target = base.clone().add(offset).setY(base.y + SPACE_TOP);
        if (instant) p.character.position.copy(target);
        else p.character.userData.slide = target;
      });
    }
  }

  private refreshHud(): void {
    this.hud.setPlayers(
      this.players.map((p) => ({ character: p.character, coins: p.coins, stars: p.stars, cpu: !p.seat.controller, item: p.item, hp: p.hp, maxHp: MAX_HP, status: statusTags(p.status) })),
      this.active,
    );
  }

  update(dt: number): void {
    if (!this.built) {
      this.curtainUp += Math.max(0, dt);
      if (this.curtain) this.curtain.style.opacity = String(Math.min(1, this.curtainUp / 0.2));
      // Long enough for the cover to be painted before the build blocks the page.
      if (this.curtainUp < 0.3) return;
      this.built = true;
      this.build();
    }
    // Offline nothing holds the steps, so the turn flow waits here instead.
    if (this.preparing) return;
    if (this.runner.active) {
      this.runner.update(dt);
      return;
    }
    this.t += dt;
    this.tasks.update(dt);
    this.board.updateScenery?.(this.t);
    this.rules?.update?.(this.t, dt);

    for (const [i, p] of this.players.entries()) {
      const slide = p.character.userData.slide as THREE.Vector3 | undefined;
      if (slide) {
        p.character.position.lerp(slide, Math.min(1, dt * 8));
        if (p.character.position.distanceTo(slide) < 0.01) delete p.character.userData.slide;
      }
      // Idle players turn back toward the camera.
      if (i !== this.active && p.character.pose === 'idle') {
        const r = p.character.rotation;
        r.y = Math.atan2(Math.sin(r.y), Math.cos(r.y));
        r.y += (0 - r.y) * Math.min(1, dt * 4);
      }
      p.character.update(dt);
    }

    this.dice.update(dt, this.t);
    if (this.star.visible) {
      this.star.rotation.y = this.t * 2;
    }
    for (const v of this.pileViews) v.mesh.rotation.y = this.t * 1.5;
    for (const v of this.trapViews) {
      const bulb = (v as THREE.Group & { bulb?: THREE.Sprite }).bulb;
      if (bulb) bulb.material.opacity = 0.4 + 0.5 * (Math.sin(this.t * 6) > 0 ? 1 : 0);
    }
    this.players.forEach((p, i) => {
      const v = this.statusViews[i];
      const st = p.status;
      v.root.position.copy(p.character.position);
      v.root.scale.copy(p.character.scale);
      animateStatus(v, this.t + i, dt, { bubble: st.shield, mirror: st.mirror, spores: st.poison > 0, net: st.stun, dizzy: st.dizzy });
    });

    // Smooth follow camera.
    this.camFocus.lerp(this.camTarget, Math.min(1, dt * 3));
    this.zoom += (this.zoomTarget - this.zoom) * Math.min(1, dt * 2);
    this.camera.position.copy(this.camFocus).addScaledVector(CAMERA_OFFSET, this.zoom);
    this.camera.lookAt(this.camFocus.x, this.camFocus.y + 0.5, this.camFocus.z);
    this.sun.target.position.copy(this.camFocus);
    this.sun.position.copy(this.sun.target.position).add(SUN_OFFSET);
    this.hud.update();
  }
}

/** A fat glowing arrow for picking a path at a fork; one model, shared. */
function makeBranchArrow(): THREE.Mesh {
  return cachedModel('board:branch-arrow', () => {
    const shape = (s: number) => {
      const p = new THREE.Shape();
      p.moveTo(0, 0.62 * s);
      p.lineTo(0.5 * s, 0.08 * s);
      p.lineTo(0.2 * s, 0.08 * s);
      p.lineTo(0.2 * s, -0.5 * s);
      p.lineTo(-0.2 * s, -0.5 * s);
      p.lineTo(-0.2 * s, 0.08 * s);
      p.lineTo(-0.5 * s, 0.08 * s);
      p.closePath();
      return p;
    };
    const ext = (s: number, depth: number) => new THREE.ExtrudeGeometry(shape(s), { depth, bevelEnabled: true, bevelSize: 0.04, bevelThickness: 0.04, bevelSegments: 3 });
    return new Model()
      .add(ext(1.18, 0.06), 0x2b2440, { at: [0, 0, -0.06], roughness: 0.6 })
      .add(ext(1, 0.12), 0xffd23f, { roughness: 0.25, glow: 0.55 });
  });
}

/** The highlighted arrow swells and nudges down its path; the others sit small and still. */
function pulseArrow(a: THREE.Group, on: boolean, t: number): void {
  const target = on ? 1.25 + Math.sin(t * 8) * 0.08 : 0.75;
  a.scale.setScalar(a.scale.x + (target - a.scale.x) * 0.25);
  const base = a.userData.base as THREE.Vector3;
  const push = on ? (Math.sin(t * 8) * 0.5 + 0.5) * 0.25 : 0;
  a.position.set(base.x + Math.sin(a.rotation.y) * push, base.y, base.z + Math.cos(a.rotation.y) * push);
}

/** Little HUD badges for whatever is affecting a player. */
/** A soft additive flash, for blasts and drifting motes. */
function glowFlash(color: number): THREE.Sprite {
  return glowSprite(color, 1, 1);
}

function statusTags(st: Status): string {
  const tag = (glyph: string, title: string, color: string) => `<span class="status-chip" style="background:${color}" title="${title}">${glyph}</span>`;
  return [
    st.shield ? tag('◯', 'Bubble Shield: blocks the next hit', '#9fe6ff') : '',
    st.mirror ? tag('◈', 'Mirror Shell: reflects the next attack', '#d9e4ff') : '',
    st.poison ? tag(`☠${st.poison}`, `Poisoned: ${st.poison} more turn${st.poison === 1 ? '' : 's'}`, '#b38bff') : '',
    st.stun ? tag('#', 'Netted: skips the next move', '#9fd4c9') : '',
    st.dizzy ? tag('✦', 'Dizzy: next roll only goes up to 5', '#fff3d6') : '',
  ].join('');
}
