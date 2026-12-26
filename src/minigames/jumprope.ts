import * as THREE from 'three';
import { jumpRopeTheme } from '../audio/songs/ropeBalloonThemes';
import { css } from '../render/palette';
import { fall, knockOut, scorePanel } from './common';
import { braid, buildGreen, giant, type Giant, type Green } from './sets/green';
import { Sparks } from './sets/stagecraft';
import { Minigame, type MinigameDef, type MinigamePlayer } from './types';

/** Half the rope's span; the turners stand just past it. */
const HALF = 6.5;
/** How far the rope bows out from its axle line at the middle. */
const BOW = 2.6;
/** Axle height: the rope's lowest point skims the ground. */
const AXLE = BOW + 0.15;
const JUMP_V = 7.5;
const GRAVITY = 26;
/** Feet must be this high as the rope passes underneath, wherever you stand. */
const CLEAR = 0.3;
const TAU = Math.PI * 2;

/** Flat across the middle so every jumper faces the same rope height. */
const bow = (x: number) => BOW * (1 - (x / HALF) ** 4);
/** 0..TAU, how far the rope still has to turn before it hits the bottom. */
const toBottom = (a: number) => (((Math.PI - a) % TAU) + TAU) % TAU;

/**
 * Two giant turners swing a huge rope. Press A to jump it as it sweeps under
 * your feet. It speeds up and lurches without warning. Trip and you're out.
 */
class JumpRopeJam extends Minigame {
  readonly timeLimit = 40;
  private rope = new THREE.Group();
  private turners: Giant[] = [];
  private green!: Green;
  private dust = new Sparks(160);
  /** Rope angle around the axle; PI is the bottom of the swing. */
  private angle = 0;
  private omega = 3;
  /** Temporary tempo change: multiplier and seconds left. */
  private surge = { mult: 1, left: 0, next: 6 };
  private clock = 0;
  private jumps = 0;
  private board!: HTMLDivElement;

  protected setup(): void {
    this.green = buildGreen(this.scene);
    this.scene.add(this.dust);

    // The rope: a bowed tube spinning about the axle line between the turners.
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= 32; i++) {
      const x = -HALF + (i / 32) * HALF * 2;
      pts.push(new THREE.Vector3(x, bow(x), 0));
    }
    this.rope.add(braid(new THREE.CatmullRomCurve3(pts), 0.1));
    this.rope.position.y = AXLE;
    this.scene.add(this.rope);

    for (const side of [-1, 1]) this.turners.push(giant(this.scene, side, [side * (HALF + 0.05), AXLE, 0]));

    const n = this.players.length;
    const gap = n > 2 ? 2 : 2.4;
    this.players.forEach((p, i) => {
      p.character.position.set((i - (n - 1) / 2) * gap, 0, 0);
      p.character.rotation.y = 0;
      p.data.vy = 0;
      p.data.react = 0.2;
    });

    this.camera.position.set(0, 4.2, 15);
    this.camera.lookAt(0, 1.8, 0);
    this.board = scorePanel(this.overlay);
    this.renderScore();
  }

  private renderScore(): void {
    this.board.innerHTML =
      `<span>Jumps ${this.jumps}</span>` +
      this.players.map((p) => `<span style="color:${css(p.character.def.colors.accent)};opacity:${p.alive ? 1 : 0.35}">${p.alive ? '●' : '✕'}</span>`).join('');
  }

  /** CPUs hop when the rope is a reaction time away; sometimes way too early or late. */
  private cpuJump(p: MinigamePlayer): boolean {
    const c = p.character;
    if (c.position.y > 0 || (p.data.vy as number) !== 0) return false;
    const eta = toBottom(this.angle) / this.omega;
    if (eta > (p.data.react as number)) return false;
    const rng = this.game.rng;
    const flub = rng.next() < 0.03 + this.clock * 0.0035;
    p.data.react = flub ? (rng.next() < 0.5 ? 0.01 : 0.75) : 0.12 + rng.next() * 0.26;
    return true;
  }

  play(dt: number): void {
    this.clock += dt;
    // Tempo climbs, with sudden lurches faster (or a sneaky slowdown) now and then.
    const s = this.surge;
    s.next -= dt;
    if (s.left > 0) s.left -= dt;
    else s.mult = 1;
    if (s.next <= 0) {
      const rng = this.game.rng;
      s.mult = rng.next() < 0.7 ? 1.35 + rng.next() * 0.25 : 0.7;
      s.left = 1.2 + rng.next() * 1.2;
      s.next = 4 + rng.next() * 3;
    }
    const target = (3 + this.clock * 0.11) * s.mult;
    this.omega += (target - this.omega) * Math.min(1, dt * 3);
    const left = toBottom(this.angle);
    this.angle = (this.angle + this.omega * dt) % TAU;
    const swept = left < this.omega * dt + 1e-9;
    this.rope.rotation.x = this.angle;
    for (const t of this.turners) t.arm.rotation.x = this.angle;

    const before = this.alive;
    for (const p of before) {
      const c = p.character;
      const jump = p.controller ? p.controller.pressed('a') : this.cpuJump(p);
      if (jump && c.position.y === 0 && (p.data.vy as number) === 0) {
        p.data.vy = JUMP_V;
        c.pose = 'jump';
        this.game.audio.play('jump');
      }
      if (c.position.y > 0 || (p.data.vy as number) > 0) {
        p.data.vy = (p.data.vy as number) - GRAVITY * dt;
        c.position.y += (p.data.vy as number) * dt;
        if (c.position.y <= 0) {
          c.position.y = 0;
          p.data.vy = 0;
          c.land();
          c.pose = 'idle';
        }
      }
      c.setExpression(this.omega > 5.5 ? 'surprised' : 'determined');
    }

    // The rope just passed the bottom: anyone with feet down trips.
    if (swept) {
      // Grit kicked up where the rope brushes the court.
      for (const x of [-3, -1, 1, 3]) this.dust.burst(new THREE.Vector3(x, 0.08, 0), { count: 5, colors: [0xffe7c0, 0xe8b58a], speed: 1.6, up: 0.9, life: 0.45, size: 0.06, gravity: 5, flat: true });
      let tripped = false;
      for (const p of this.alive) {
        const c = p.character;
        if (c.position.y >= CLEAR) continue;
        // The rope sweeps toward -Z at the bottom, so it whips them that way.
        knockOut(p, new THREE.Vector3(Math.sign(c.position.x) * 1.5, 2, -5));
        tripped = true;
      }
      if (tripped) this.game.audio.play('boom');
      else this.game.audio.note('pluck', this.jumps % 2 ? 'G4' : 'D5', 0.08, 0.15);
      if (!tripped) this.jumps++;
      this.renderScore();
    }

    const now = this.alive;
    if (now.length <= 1) {
      // Everyone left tripped on the same swing: they share the win.
      const winners = now.length ? now : before;
      for (const p of winners) {
        p.character.pose = 'cheer';
        p.character.setExpression('happy');
      }
      this.finish(winners);
    }
  }

  animate(dt: number): void {
    super.animate(dt);
    // Turners rock with the swing.
    this.green.tick(this.t);
    this.dust.tick(dt);
    this.turners.forEach((t, i) => {
      t.body.position.y = Math.abs(Math.sin(this.angle)) * 0.1;
      t.body.rotation.z = Math.sin(this.angle + i) * 0.025;
    });
    for (const p of this.players) if (!p.alive) this.tumble(p, dt);
  }

  /** Tripped players are flung clear of the rope and sit out on the grass, dazed. */
  private tumble(p: MinigamePlayer, dt: number): void {
    const c = p.character;
    if (p.data.sat) return;
    fall(p, dt);
    if (c.position.y > 0) return;
    c.position.y = 0;
    c.rotation.set(0, 0, 0);
    c.land();
    c.pose = 'sulk';
    c.setExpression('sad');
    p.data.sat = true;
    this.dust.burst(c.position.clone().setY(0.1), { count: 12, colors: [0xffe7c0, 0xe8b58a], speed: 2, up: 1.2, life: 0.5, size: 0.08, gravity: 5 });
  }

  timeout(): number[] {
    return this.alive.map((p) => p.seat);
  }
}

export const jumpRopeJam: MinigameDef = {
  id: 'jumprope',
  name: 'Jump Rope Jam',
  kind: 'ffa',
  duel: true,
  song: jumpRopeTheme,
  rules: 'Two giants swing a huge rope! Press A to jump it as it sweeps under your feet. It speeds up and lurches without warning. Trip and you are out. Last one standing wins!',
  controls: 'A: jump',
  create: () => new JumpRopeJam(),
};
