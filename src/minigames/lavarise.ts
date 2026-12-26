import * as THREE from 'three';
import { lavaTheme } from '../audio/songs/rocketLavaThemes';
import { face, knockOut, moveAnim, ring, separate, stick } from './common';
import { Sparks } from './sets/stagecraft';
import { buildFloor, buildLedges, buildVolcano, type Volcano } from './sets/volcano';
import { Minigame, type MinigameDef, type MinigamePlayer } from './types';

const LEVELS = 44;
const STEP = 1.15;
const PER_LEVEL = 3;
const FLOOR = 6;
const SPEED = 4.6;
const JUMP_V = 9.2;
const GRAVITY = 24;
const BODY = 0.4;

interface Ledge {
  x: number;
  z: number;
  y: number;
  r: number;
  level: number;
}

/**
 * Lava floods a volcano shaft. Hop up the stone ledges (A to jump) faster
 * than it rises, and shove rivals off on the way. Touch the lava and you're out.
 */
class LavaRise extends Minigame {
  readonly timeLimit = 50;
  private ledges: Ledge[] = [];
  private set!: Volcano;
  private sparks = new Sparks(300);
  private hype = 0.25;
  private lavaY = -1.2;
  private clock = 0;
  private camY = 0;
  private camBack = 1;
  private bubbles: THREE.Mesh[] = [];

  protected setup(): void {
    this.set = buildVolcano(this.scene);
    this.scene.add(this.sparks, buildFloor(FLOOR));
    this.ledges.push({ x: 0, z: 0, y: 0, r: FLOOR, level: 0 });

    // Three ledges per level, rotating around the shaft so every level has
    // a reachable ledge next to one on the level below.
    const rng = this.game.rng;
    const art: (Ledge & { tint: number })[] = [];
    for (let level = 1; level <= LEVELS; level++) {
      for (let k = 0; k < PER_LEVEL; k++) {
        const a = (k / PER_LEVEL) * Math.PI * 2 + level * 0.55 + rng.range(-0.15, 0.15);
        const dist = rng.range(2.4, 4.2);
        const r = Math.max(0.9, rng.range(1.15, 1.6) - level * 0.008);
        const ledge = { x: Math.cos(a) * dist, z: Math.sin(a) * dist, y: level * STEP, r, level };
        this.ledges.push(ledge);
        art.push({ ...ledge, tint: (level + k) % 3 });
      }
    }
    this.scene.add(buildLedges(art));

    for (let i = 0; i < 14; i++) {
      const b = this.set.bubble();
      this.bubbles.push(b);
      this.set.lava.add(b);
    }

    ring(this.players, 3.2);
    for (const p of this.players) {
      p.data.vy = 0;
      p.data.on = this.ledges[0];
      p.data.speed = 0.85 + ((p.seat * 37) % 10) / 100;
    }
    this.placeLava();
    this.placeCamera(1);
  }

  /** Lava speeds up as time goes on. */
  private lavaSpeed(): number {
    return Math.min(1.1, 0.35 + this.clock * 0.028);
  }

  private placeLava(): void {
    this.set.lava.position.y = this.lavaY;
  }

  /**
   * Keeps every climber in shot: frames from the lowest one (or the lava, when
   * it's close behind them) to the highest, pulling back as they spread out.
   */
  private placeCamera(blend: number): void {
    const live = this.alive;
    const ys = live.map((p) => p.character.position.y);
    const top = ys.length ? Math.max(...ys) : this.lavaY;
    const low = ys.length ? Math.min(...ys) : this.lavaY;
    const lo = Math.max(this.lavaY, low - 1.5);
    const hi = Math.max(top + 2.8, lo + 7);
    const want = (lo + hi) / 2;
    const back = THREE.MathUtils.clamp((hi - lo) / 11, 1, 1.7);
    this.camY += (want - this.camY) * blend;
    this.camBack += (back - this.camBack) * blend;
    this.camera.position.set(0, this.camY + 9 * this.camBack, 17 * this.camBack);
    this.camera.lookAt(0, this.camY + 0.5, 0);
  }

  /** The ledge whose top a body at `pos` (feet) stands on, if any. */
  private ledgeUnder(pos: THREE.Vector3, prevY: number): Ledge | null {
    let found: Ledge | null = null;
    for (const l of this.ledges) {
      if (prevY < l.y - 0.01 || pos.y > l.y) continue;
      if (Math.hypot(pos.x - l.x, pos.z - l.z) > l.r + 0.1) continue;
      if (!found || l.y > found.y) found = l;
    }
    return found;
  }

  /** CPU: pick a ledge a level or two up, walk to its edge, jump on. */
  private cpu(p: MinigamePlayer): { move: THREE.Vector3; jump: boolean } {
    const c = p.character.position;
    const on = p.data.on as Ledge | null;
    let goal = p.data.goal as Ledge | undefined;
    if (on && (!goal || goal.y <= on.y || goal.y - on.y > STEP * 1.5)) {
      // Rest a beat on each ledge when the lava's far below.
      const calm = c.y - this.lavaY > 6;
      p.data.wait = calm ? this.game.rng.range(0.1, 0.6) : this.game.rng.range(0, 0.15);
      let best: Ledge | undefined;
      let bestScore = Infinity;
      for (const l of this.ledges) {
        const up = l.y - on.y;
        if (up < STEP * 0.5 || up > STEP * 1.5) continue;
        const gap = Math.hypot(l.x - c.x, l.z - c.z) - l.r;
        const crowd = this.alive.filter((o) => o !== p && o.data.goal === l).length;
        const score = gap + crowd * 1.2 + this.game.rng.next() * 0.6;
        if (score < bestScore) {
          bestScore = score;
          best = l;
        }
      }
      goal = best;
      p.data.goal = goal;
    }
    if (!goal) return { move: new THREE.Vector3(-c.x, 0, -c.z).multiplyScalar(0.1), jump: false };
    const to = new THREE.Vector3(goal.x - c.x, 0, goal.z - c.z);
    const dist = to.length();
    if (on && (p.data.wait as number) > 0) return { move: new THREE.Vector3(), jump: false };
    const move = dist > 0.2 ? to.normalize().multiplyScalar(p.data.speed as number) : new THREE.Vector3();
    // Stay on the current ledge until close enough to make the hop.
    const jump = !!on && dist < goal.r + 2.1;
    if (on && !jump) {
      const next = c.clone().addScaledVector(move, SPEED * 0.15);
      if (Math.hypot(next.x - on.x, next.z - on.z) > on.r - 0.2) move.set(0, 0, 0);
    }
    return { move, jump };
  }

  play(dt: number): void {
    this.clock += dt;
    this.lavaY += this.lavaSpeed() * dt;
    this.placeLava();
    const before = this.alive;

    for (const p of this.alive) {
      const c = p.character;
      let move: THREE.Vector3;
      let jump: boolean;
      if (p.controller) {
        move = stick(p);
        jump = p.controller.pressed('a');
      } else {
        p.data.wait = Math.max(0, ((p.data.wait as number | undefined) ?? 0) - dt);
        ({ move, jump } = this.cpu(p));
      }
      const on = p.data.on as Ledge | null;
      if (jump && on) {
        p.data.vy = JUMP_V;
        p.data.on = null;
        c.pose = 'jump';
        this.game.audio.play('jump');
      }
      c.position.addScaledVector(move, SPEED * dt);
      face(p, move, dt);
      if (p.data.on) moveAnim(p, move.length());
    }
    separate(this.alive, BODY);

    for (const p of this.alive) {
      const c = p.character;
      const on = p.data.on as Ledge | null;
      // Walked (or got shoved) off the ledge.
      if (on && Math.hypot(c.position.x - on.x, c.position.z - on.z) > on.r + 0.1) p.data.on = null;
      if (!p.data.on) {
        const prevY = c.position.y;
        p.data.vy = (p.data.vy as number) - GRAVITY * dt;
        c.position.y += (p.data.vy as number) * dt;
        if ((p.data.vy as number) <= 0) {
          const l = this.ledgeUnder(c.position, prevY);
          if (l) {
            c.position.y = l.y;
            p.data.vy = 0;
            p.data.on = l;
            c.land();
            c.pose = 'idle';
          }
        }
      }
      if (c.position.y < this.lavaY + 0.1) {
        knockOut(p, new THREE.Vector3(0, 8, 0));
        c.setExpression('surprised');
        this.hype = 1;
        this.sparks.burst(c.position, { count: 60, colors: [0xff5a14, 0xffa032, 0xffe07a], speed: 5, up: 7, life: 1.1, size: 0.17, gravity: 15, glow: 2.2 });
        this.game.audio.play('boom');
      }
    }

    // Everyone left went in on the same frame: they share the win.
    if (this.alive.length === 0) this.finish(before);
    else if (this.alive.length === 1 && this.players.length > 1) this.finish(this.alive);
  }

  animate(dt: number): void {
    super.animate(dt);
    this.placeCamera(Math.min(1, dt * 3));
    this.hype += (0.25 - this.hype) * Math.min(1, dt);
    this.set.tick(this.t, this.camY, this.lavaY, this.hype);
    this.sparks.tick(dt);
    this.bubbles.forEach((b, i) => {
      const phase = (this.t * (0.6 + (i % 4) * 0.15) + i * 0.37) % 1;
      const a = i * 2.1;
      const r = 2 + (i % 5) * 2;
      b.position.set(Math.cos(a) * r, -0.1 + phase * 0.12, Math.sin(a) * r);
      // Swell slowly, then burst.
      const size = (0.35 + (i % 3) * 0.2) * Math.min(1, phase * 1.6) * (phase > 0.92 ? Math.max(0.01, (1 - phase) * 12) : 1) + 0.001;
      b.scale.set(size, size * 0.75, size);
    });
    for (const p of this.players) {
      if (p.alive) continue;
      // Scorched: pop up, then sink out of sight.
      const f = p.data.fall as { vel: THREE.Vector3 } | undefined;
      if (!f) continue;
      f.vel.y -= 18 * dt;
      p.character.position.addScaledVector(f.vel, dt);
      p.character.rotation.x += dt * 5;
      if (p.character.position.y < this.lavaY - 2) p.character.visible = false;
    }
  }

  timeout(): number[] {
    return this.alive.map((p) => p.seat);
  }
}

export const lavaRise: MinigameDef = {
  id: 'lavarise',
  name: 'Lava Rise',
  kind: 'ffa',
  duel: true,
  song: lavaTheme,
  rules: 'The lava is rising! Jump up the ledges with A and shove rivals off. Touch the lava and you are out. Last one above it wins!',
  controls: 'Stick: move · A: jump',
  create: () => new LavaRise(),
};
