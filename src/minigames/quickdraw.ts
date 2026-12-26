import * as THREE from 'three';
import { css } from '../render/palette';
import { toon } from '../render/toon';
import { boulder, Burst, daylight, dice, Drift, glow, grassTuft, scatter, type Spot } from './landscape';
import { makeCactus, makeMesas, makeSignal, makeSignalBoard, makeStreet, makeTown, makeTumbleweed, makeWindTower, makeWindWheel } from './quickdrawProps';
import { Minigame, type MinigameDef, type MinigamePlayer } from './types';

const WINS_NEEDED = 3;

const DRY_GRASS: Spot[] = (() => {
  const r = dice(21);
  return Array.from({ length: 46 }, (_, i): Spot => {
    const side = i % 2 ? 1 : -1;
    // Along the boardwalk, at the ends of the street and by the camera.
    const at: [number, number] = i < 20 ? [r(-11, 11), r(-3.2, -2.9)] : i < 34 ? [side * r(8.6, 12), r(-2.5, 4)] : [side * r(3, 8), r(4.2, 5.4)];
    return { at: [at[0], -0.02, at[1]], ry: r(0, 6), s: r(0.6, 1.2) };
  });
})();

type Phase = 'wait' | 'draw' | 'result';

/**
 * Western showdown. Wait for the sign to flip to DRAW!, then press A first.
 * Pressing early fouls you out of that round. First to three rounds wins.
 */
class QuickDraw extends Minigame {
  readonly timeLimit = 60;
  private phase: Phase = 'wait';
  private timer = 0;
  private drawAt = 0;
  private sign = new THREE.Group();
  /** Swing of the signal board, kicked whenever it changes. */
  private swing = 0;
  private wheel = makeWindWheel();
  private weed = makeTumbleweed();
  private dust = new Drift(70, [-10, 0.1, -4], [10, 4, 5], [0.5, 0.05, 0.1], { color: 0xffd9a0, size: 0.06, opacity: 0.55 });
  private confetti!: Burst;
  private signCtx!: CanvasRenderingContext2D;
  private signTex!: THREE.CanvasTexture;
  private board!: HTMLDivElement;
  private fouled = new Set<MinigamePlayer>();

  protected setup(): void {
    daylight(this.scene, { top: 0x4a6fc4, bottom: 0xffc9a0, clouds: 0.8, sun: [9, 9, 9], sunColor: 0xffe0b8, intensity: 3.1, reach: 15, haze: [34, 105], fill: [0xc9d4ff, 0xc99878, 0.65] });
    this.scene.add(makeStreet(), makeMesas(), makeTown(), makeSignal());
    const tower = makeWindTower();
    tower.position.set(7.7, 0, -12.5);
    this.wheel.position.set(7.7, 9.1, -11.85);
    this.scene.add(tower, this.wheel);
    this.scene.add(
      scatter(makeCactus(1), [{ at: [-11, 0, -2.6], ry: 0.4 }, { at: [-13, 0.4, -14], ry: 2, s: 1.4 }, { at: [12.6, 0.4, -13], ry: 1, s: 1.5 }]),
      scatter(makeCactus(0), [{ at: [11, 0, -2.3], ry: 2.8 }, { at: [2.7, 0.2, -13], s: 1.3 }]),
      scatter(boulder(3, 0xb5633f), [{ at: [-10.4, 0, -1.7], s: 0.4 }, { at: [-9.9, 0, -2.3], s: 0.26, ry: 2 }, { at: [10.6, 0, -1.4], s: 0.36, ry: 1 }, { at: [8.2, 0, 4.6], s: 0.3, ry: 4 }, { at: [-8, 0, 4.4], s: 0.24, ry: 5 }]),
      scatter(grassTuft(0x9a7a34, 0xe8c670), DRY_GRASS),
    );
    for (const x of [-2.52, 2.52]) {
      const halo = glow(0xffa844, 1.5, 0.5);
      halo.position.set(x, 2.84, -1.95);
      this.scene.add(halo);
    }
    this.scene.add(this.weed, this.dust.points);
    this.confetti = new Burst(new THREE.BoxGeometry(1, 0.06, 0.6), toon(0xffffff, { roughness: 0.4 }), 120, 6, 0.03, 1.4);
    this.scene.add(this.confetti.mesh);

    // The signal board swings from the yoke in the middle of the street.
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 256;
    this.signCtx = c.getContext('2d')!;
    this.signTex = new THREE.CanvasTexture(c);
    this.signTex.colorSpace = THREE.SRGBColorSpace;
    this.signTex.anisotropy = 8;
    const face = new THREE.Mesh(new THREE.PlaneGeometry(3.3, 1.64), toon(0xffffff, { map: this.signTex, roughness: 0.7 }));
    face.receiveShadow = true;
    face.position.set(0, -0.92, 0.075);
    const board = makeSignalBoard();
    board.position.y = -0.92;
    this.sign.add(board, face);
    this.sign.position.set(0, 3.5, -2.25);
    this.scene.add(this.sign);

    const n = this.players.length;
    this.players.forEach((p, i) => {
      p.character.position.set((i - (n - 1) / 2) * 2.6, 0, 1);
      p.character.rotation.y = 0;
      p.data.wins = 0;
    });

    this.camera.position.set(0, 5.5, 11);
    this.camera.lookAt(0, 2.4, 0);
    this.board = document.createElement('div');
    this.board.className = 'mg-score panel';
    this.overlay.appendChild(this.board);
    this.paintSign('WAIT...', 0xf6e2b4, 0x4a2a22);
    this.newRound();
  }

  private paintSign(text: string, bg: number, fg: number): void {
    const g = this.signCtx;
    g.fillStyle = css(bg);
    g.fillRect(0, 0, 512, 256);
    g.strokeStyle = css(fg);
    g.lineWidth = 7;
    g.strokeRect(18, 18, 476, 220);
    g.lineWidth = 3;
    g.strokeRect(30, 30, 452, 196);
    g.fillStyle = css(fg);
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.font = '900 130px Georgia, serif';
    const px = Math.min(130, (130 * 410) / g.measureText(text).width);
    g.font = `900 ${px}px Georgia, serif`;
    g.fillText(text, 256, 136);
    this.signTex.needsUpdate = true;
    this.swing = 1;
  }

  private newRound(): void {
    this.phase = 'wait';
    this.timer = 0;
    this.drawAt = 1.5 + this.game.rng.next() * 2.5;
    this.fouled.clear();
    for (const p of this.players) {
      p.character.pose = 'idle';
      p.character.setExpression('determined');
      // CPUs pick their reaction time (and sometimes jump the gun) up front.
      p.data.react = 0.22 + this.game.rng.next() * 0.35;
      p.data.jumpGun = this.game.rng.next() < 0.08 ? this.drawAt * this.game.rng.next() : -1;
    }
    this.paintSign('WAIT...', 0xf6e2b4, 0x4a2a22);
    this.renderScore();
  }

  private renderScore(): void {
    this.board.innerHTML = this.players
      .map((p) => `<span style="color:${css(p.character.def.colors.accent)}">${p.character.def.name} ${'★'.repeat(p.data.wins as number)}${'☆'.repeat(WINS_NEEDED - (p.data.wins as number))}</span>`)
      .join('');
  }

  /** How fast a press this frame really was: a human's press counts as on the frame itself. */
  private reaction(p: MinigamePlayer): number {
    return p.controller ? -1 : (p.data.react as number);
  }

  private pressed(p: MinigamePlayer): boolean {
    if (p.controller) return p.controller.pressed('a');
    if (this.phase === 'wait') return (p.data.jumpGun as number) > 0 && this.timer >= (p.data.jumpGun as number);
    return this.timer - this.drawAt >= (p.data.react as number);
  }

  play(dt: number): void {
    this.timer += dt;
    if (this.phase === 'result') {
      if (this.timer > 1.6) {
        const champ = this.players.find((p) => (p.data.wins as number) >= WINS_NEEDED);
        if (champ) this.finish([champ]);
        else this.newRound();
      }
      return;
    }

    if (this.phase === 'wait' && this.timer >= this.drawAt) {
      this.phase = 'draw';
      this.paintSign('DRAW!', 0xd9281e, 0xfff3d0);
      this.game.audio.play('boom');
    }

    const drew: MinigamePlayer[] = [];
    for (const p of this.players) {
      if (this.fouled.has(p) || !this.pressed(p)) continue;
      if (this.phase === 'wait') {
        // Too early: out for this round.
        this.fouled.add(p);
        p.character.pose = 'sulk';
        p.character.setExpression('sad');
        this.game.audio.play('back');
        if (this.fouled.size === this.players.length) return this.endRound(null);
      } else drew.push(p);
    }
    // Several on the same frame: the quickest hand takes it, not the lowest seat.
    if (drew.length) this.endRound(drew.reduce((a, b) => (this.reaction(b) < this.reaction(a) ? b : a)));
  }

  private endRound(winner: MinigamePlayer | null): void {
    this.phase = 'result';
    this.timer = 0;
    if (!winner) {
      this.paintSign('FOUL!', 0x6a5a8c, 0xfff3d0);
      return;
    }
    winner.data.wins = (winner.data.wins as number) + 1;
    this.paintSign(winner.character.def.name.toUpperCase(), 0xffc23a, 0x4a2a22);
    this.game.audio.play('star');
    this.confetti.emit(winner.character.position.clone().setY(2.1), 60, { color: [0xffd25a, 0xd9281e, 0x2f9c94, 0xfff3d0, winner.character.def.colors.accent], speed: 4, up: 6, size: 0.12, life: 2.4 });
    for (const p of this.players) {
      p.character.pose = p === winner ? 'cheer' : 'sulk';
      p.character.setExpression(p === winner ? 'happy' : 'sad');
    }
    this.renderScore();
  }

  animate(dt: number): void {
    super.animate(dt);
    this.swing *= Math.exp(-dt * 2.2);
    this.sign.rotation.x = Math.sin(this.t * 9) * 0.22 * this.swing + Math.sin(this.t * 1.1) * 0.015;
    this.wheel.rotation.z += dt * 0.7;
    // A tumbleweed bounces down the street behind the shooters.
    const run = ((this.t * 2.1 + 4) % 34) - 17;
    this.weed.position.set(run, 0.42 + Math.abs(Math.sin(run * 1.1)) * 0.45, -1.15 + Math.sin(run * 0.4) * 0.3);
    this.weed.rotation.z = -run * 1.9;
    this.dust.update(dt);
    this.confetti.update(dt);
  }

  protected standing(p: MinigamePlayer): number | number[] {
    return p.data.wins as number;
  }

  timeout(): number[] {
    const best = Math.max(...this.players.map((p) => p.data.wins as number));
    if (best === 0) return [];
    return this.players.filter((p) => p.data.wins === best).map((p) => p.seat);
  }
}

export const quickDraw: MinigameDef = {
  id: 'quickdraw',
  name: 'Quick Draw',
  kind: 'ffa',
  duel: true,
  rules: 'Wait for the sign to say DRAW!, then press A first. Too early and you sit out the round. First to 3 wins!',
  controls: 'A: draw',
  create: () => new QuickDraw(),
};
