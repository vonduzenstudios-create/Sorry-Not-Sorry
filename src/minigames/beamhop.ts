import * as THREE from 'three';
import { beamHopTheme } from '../audio/songs/beamFuseThemes';
import { face, fall, knockOut, moveAnim, ring, separate, stick } from './common';
import { buildObservatory, laser, type Observatory } from './sets/observatory';
import { Bits } from './scenic';
import { Minigame, type MinigameDef, type MinigamePlayer } from './types';

const RADIUS = 7.5;
const INNER = 1.5;
const SPEED = 4;
const DUCK_SPEED = 1.6;
const JUMP_V = 8.5;
const GRAVITY = 26;
/** Feet above this clear a low beam. */
const CLEAR = 0.6;
const LOW_Y = 0.35;
const HIGH_Y = 1.05;
/** Squashed below this height scale, a high beam passes overhead. */
const DUCKED = 0.7;
/** Seconds a beam blinks before it swaps height. */
const WARN = 1.1;
const LOW_COLOR = 0xff2f4a;
const HIGH_COLOR = 0x2f9cff;
const TAU = Math.PI * 2;

interface Beam {
  pivot: THREE.Group;
  aura: THREE.ShaderMaterial;
  /** Light on the floor under the beam: tight when it's low, wide when it's high. */
  streak: THREE.Mesh;
  angle: number;
  high: boolean;
  on: boolean;
  /** Game clock when it switches on. */
  onAt: number;
  /** Game clock of its next height swap. */
  flipAt: number;
}

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

/**
 * Laser beams sweep around a lab platform, some at ankle height, some at head
 * height. Jump the low red ones with A, hold B to duck under the high blue
 * ones. Beams blink before they swap height. Last one standing wins.
 */
class BeamHop extends Minigame {
  private lastStanding: MinigamePlayer[] = [];
  readonly timeLimit = 50;
  private beams: Beam[] = [];
  private set!: Observatory;
  private sparks!: Bits;
  private speed = 1.4;
  private clock = 0;

  protected setup(): void {
    this.set = buildObservatory(this.scene, RADIUS);
    this.sparks = new Bits(this.scene, 80, { glow: 3, gravity: 10 });

    // Three spokes on one rotor, so beams never cross: one from the start, a high one soon after, a third later.
    const rng = this.game.rng;
    const specs = [
      { high: false, onAt: 0, angle: Math.PI / 4 },
      { high: true, onAt: 8, angle: Math.PI / 4 + TAU / 3 },
      { high: rng.next() < 0.5, onAt: 20, angle: Math.PI / 4 + (TAU * 2) / 3 },
    ];
    for (const s of specs) {
      const { pivot, aura, streak } = laser(INNER - 0.6, RADIUS - INNER + 0.6, s.high ? HIGH_COLOR : LOW_COLOR);
      pivot.position.y = s.high ? HIGH_Y : LOW_Y;
      pivot.visible = false;
      this.scene.add(pivot);
      this.beams.push({ pivot, aura, streak, angle: s.angle, high: s.high, on: false, onAt: s.onAt, flipAt: 14 + rng.next() * 6 });
    }

    ring(this.players, 4.2);
    for (const p of this.players) {
      p.data.vy = 0;
      p.data.react = 0.25;
      p.data.duckUntil = 0;
    }
    this.camera.position.set(0, 15, 14);
    this.camera.lookAt(0, 0, 0.5);
  }

  /** Seconds until a beam sweeps into this spot. */
  private eta(b: Beam, pos: THREE.Vector3): number {
    const phi = Math.atan2(pos.z, pos.x);
    const r = Math.max(INNER, Math.hypot(pos.x, pos.z));
    const w = Math.asin(Math.min(1, 0.5 / r));
    const ahead = phi - w - b.angle;
    return (((ahead % TAU) + TAU) % TAU) / this.speed;
  }

  /** Whether a beam will be high when it gets here, counting a pending swap. */
  private highAt(b: Beam, eta: number): boolean {
    return this.clock + eta >= b.flipAt ? !b.high : b.high;
  }

  /** CPUs jump or duck at a reaction time drawn per dodge; now and then they flub it. */
  private cpu(p: MinigamePlayer): { move: THREE.Vector3; jump: boolean; duck: boolean } {
    const pos = p.character.position;
    const r = Math.hypot(pos.x, pos.z);
    const want = 4 + (p.seat % 2) * 0.8;
    const move = new THREE.Vector3(pos.x, 0, pos.z).normalize().multiplyScalar(THREE.MathUtils.clamp((want - r) * 0.4, -0.5, 0.5));
    let next: Beam | null = null;
    let soon = Infinity;
    for (const b of this.beams) {
      if (!b.on) continue;
      const e = this.eta(b, pos);
      if (e < soon) {
        soon = e;
        next = b;
      }
    }
    let jump = false;
    if (next && soon < (p.data.react as number) && pos.y === 0 && (p.data.duckUntil as number) <= this.clock) {
      const rng = this.game.rng;
      let high = this.highAt(next, soon);
      // A flub: misread the beam's height, or react far too early or late.
      const flub = rng.next() < 0.01 + this.clock * 0.001;
      if (flub && rng.next() < 0.3) high = !high;
      if (high) p.data.duckUntil = this.clock + soon + 0.3;
      else jump = true;
      p.data.react = flub ? (rng.next() < 0.5 ? 0.02 : 0.8) : 0.14 + rng.next() * 0.18;
    }
    return { move, jump, duck: (p.data.duckUntil as number) > this.clock };
  }

  play(dt: number): void {
    // Whoever was still in at the top of the frame: if they all go down together, they share the win.
    this.lastStanding = this.alive;
    this.clock += dt;
    this.speed = Math.min(2.9, 1.4 + this.clock * 0.045);
    const prev = this.beams.map((b) => b.angle);
    for (const b of this.beams) {
      if (!b.on && this.clock >= b.onAt) {
        b.on = true;
        b.pivot.visible = true;
        this.game.audio.play('boom');
      }
      // Every spoke turns, lit or not, so the spacing stays even.
      b.angle = wrap(b.angle + this.speed * dt);
      if (!b.on) continue;
      if (this.clock >= b.flipAt) {
        b.high = !b.high;
        b.flipAt = this.clock + 4 + this.game.rng.next() * 4;
        this.game.audio.play('select');
      }
    }

    for (const p of this.alive) {
      const c = p.character;
      let move: THREE.Vector3;
      let jump: boolean;
      let duck: boolean;
      if (p.controller) {
        move = stick(p);
        jump = p.controller.pressed('a');
        duck = p.controller.down('b');
      } else {
        ({ move, jump, duck } = this.cpu(p));
      }
      const grounded = c.position.y === 0;
      duck = duck && grounded;
      if (jump && grounded && !duck) {
        p.data.vy = JUMP_V;
        c.pose = 'jump';
        this.game.audio.play('jump');
      }
      const sy = c.scale.y + ((duck ? 0.5 : 1) - c.scale.y) * Math.min(1, dt * 20);
      c.scale.set(1 + (1 - sy) * 0.4, sy, 1 + (1 - sy) * 0.4);
      c.position.addScaledVector(move, (duck ? DUCK_SPEED : SPEED) * dt);
      const r = Math.hypot(c.position.x, c.position.z);
      if (r > RADIUS - 0.5) c.position.multiplyScalar((RADIUS - 0.5) / r);
      if (r < INNER) c.position.multiplyScalar(INNER / Math.max(0.01, r));
      face(p, move, dt);
      if (!grounded || (p.data.vy as number) > 0) {
        p.data.vy = (p.data.vy as number) - GRAVITY * dt;
        c.position.y += (p.data.vy as number) * dt;
        if (c.position.y <= 0) {
          c.position.y = 0;
          p.data.vy = 0;
          c.land();
        }
      } else moveAnim(p, duck ? move.length() * 0.4 : move.length());
    }
    separate(this.alive, 0.45);

    // Did a beam sweep through anyone at its height? Checked in substeps so fast beams can't skip over.
    for (const p of this.alive) {
      const c = p.character;
      const phi = Math.atan2(c.position.z, c.position.x);
      const r = Math.hypot(c.position.x, c.position.z);
      const w = Math.asin(Math.min(1, 0.45 / r));
      const ducked = c.position.y === 0 && c.scale.y < DUCKED;
      this.beams.forEach((b, i) => {
        if (!b.on || !p.alive) return;
        if (b.high ? ducked : c.position.y > CLEAR) return;
        const step = wrap(b.angle - prev[i]);
        for (let s = 1; s <= 4; s++) {
          if (Math.abs(wrap(phi - (prev[i] + (step * s) / 4))) < w) {
            const tangent = new THREE.Vector3(-Math.sin(phi), 0, Math.cos(phi)).multiplyScalar(9);
            c.scale.set(1, 1, 1);
            this.sparks.burst(c.position.clone().setY(0.9), [b.high ? HIGH_COLOR : LOW_COLOR, 0xffffff], 26, { speed: 6, up: 6, life: 0.7, size: 0.09 });
            knockOut(p, tangent.add(new THREE.Vector3(Math.cos(phi), 0, Math.sin(phi)).multiplyScalar(3)));
            this.game.audio.play('boom');
            return;
          }
        }
      });
    }
    for (const p of this.alive) if (p.character.pose === 'jump' && p.character.position.y === 0) p.character.pose = 'idle';

    if (this.alive.length <= 1) this.finish(this.alive.length ? this.alive : this.lastStanding);
  }

  animate(dt: number): void {
    super.animate(dt);
    for (const p of this.players) if (!p.alive) fall(p, dt);
    this.set.update(this.t, this.beams[0].angle);
    this.sparks.update(dt);
    for (const b of this.beams) {
      b.pivot.rotation.y = -b.angle;
      const y = b.high ? HIGH_Y : LOW_Y;
      b.pivot.position.y += (y - b.pivot.position.y) * Math.min(1, dt * 14);
      // Blink between both colors while a height swap is coming.
      const warn = b.on && b.flipAt - this.clock < WARN && Math.sin(this.t * 30) > 0;
      (b.aura.uniforms.color.value as THREE.Color).setHex(b.high !== warn ? HIGH_COLOR : LOW_COLOR);
      b.aura.uniforms.power.value = 1.7 + Math.sin(this.t * 14) * 0.25;
      b.streak.position.y = 0.035 - b.pivot.position.y;
      b.streak.scale.z = 0.7 + b.pivot.position.y * 1.1;
    }
  }

  timeout(): number[] {
    return this.alive.map((p) => p.seat);
  }
}

export const beamHop: MinigameDef = {
  id: 'beamhop',
  name: 'Beam Hop',
  kind: 'ffa',
  duel: true,
  song: beamHopTheme,
  rules: 'Laser beams sweep the lab! Jump the low red beams with A and hold B to duck under the high blue ones. Beams blink before they swap height. Last one standing wins!',
  controls: 'Stick: move · A: jump · B (hold): duck',
  create: () => new BeamHop(),
};
