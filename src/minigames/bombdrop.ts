import * as THREE from 'three';
import { face, fall, knockOut, moveAnim, ring, separate, stick } from './common';
import { blastFx, buildBarge, dangerMark, fireworkShell, SHELL_COLORS } from './sets/barge';
import { Bits } from './scenic';
import { Minigame, type MinigameDef, type MinigamePlayer } from './types';

const RADIUS = 6.5;
const SPEED = 5;
const BLAST = 1.7;
const DROP_HEIGHT = 14;
const FALL_TIME = 1.3;

interface Bomb {
  group: THREE.Group;
  mark: ReturnType<typeof dangerMark>;
  color: number;
  target: THREE.Vector3;
  t: number;
  /** Per seat: how late into the fall a CPU notices this shell. */
  notice: number[];
}

interface Blast {
  fx: ReturnType<typeof blastFx>;
  t: number;
}

/** Firework shells rain onto a barge. Watch the red markers and survive. */
class BombDrop extends Minigame {
  private lastStanding: MinigamePlayer[] = [];
  readonly timeLimit = 30;
  private bombs: Bomb[] = [];
  private blasts: Blast[] = [];
  private spawnTimer = 0.6;
  private dropped = 0;
  private scenery!: (t: number) => void;
  private sparks!: Bits;
  private smoke!: Bits;

  protected setup(): void {
    this.scenery = buildBarge(this.scene, RADIUS);
    this.sparks = new Bits(this.scene, 420, { glow: 3.2, gravity: 7, drag: 1.6 });
    this.smoke = new Bits(this.scene, 60, { geo: new THREE.IcosahedronGeometry(1, 2), smoke: true, gravity: -1.5, drag: 1.2 });
    ring(this.players, 3);
    this.camera.position.set(0, 15, 13);
    this.camera.lookAt(0, 0, 0.6);
  }

  private spawn(): void {
    // Half the bombs aim near a random survivor so nobody can just stand still.
    const alive = this.alive;
    const target = new THREE.Vector3();
    if (alive.length && this.game.rng.next() < 0.5 + (this.t / this.timeLimit) * 0.25) {
      target.copy(this.game.rng.pick(alive).character.position);
      target.x += this.game.rng.range(-1.2, 1.2);
      target.z += this.game.rng.range(-1.2, 1.2);
    } else {
      const r = Math.sqrt(this.game.rng.next()) * (RADIUS - 0.5);
      const a = this.game.rng.range(0, Math.PI * 2);
      target.set(Math.cos(a) * r, 0, Math.sin(a) * r);
    }
    target.y = 0;
    const color = SHELL_COLORS[this.dropped++ % SHELL_COLORS.length];
    const group = fireworkShell(color);
    group.position.copy(target).setY(DROP_HEIGHT);
    const mark = dangerMark(BLAST);
    mark.group.position.copy(target).setY(0.05 + (this.dropped % 8) * 0.003);
    this.scene.add(group, mark.group);
    this.bombs.push({ group, mark, color, target, t: 0, notice: this.players.map(() => 0.15 + this.game.rng.next() ** 1.5 * 0.72) });
  }

  private explode(b: Bomb): void {
    this.scene.remove(b.group, b.mark.group);
    const fx = blastFx(BLAST, b.color);
    fx.group.position.copy(b.target);
    fx.set(0);
    this.scene.add(fx.group);
    this.blasts.push({ fx, t: 0 });
    const at = b.target.clone().setY(0.4);
    this.sparks.burst(at, [b.color, b.color, 0xfff0c0], 46, { speed: 9, sphere: true, life: 0.9, size: 0.075 });
    this.smoke.burst(at, [0xc8b8d8, 0x8f80a8], 5, { speed: 1.6, up: 1.5, life: 0.9, size: 0.7, spread: 0.8 });
    this.game.audio.play('boom');
    for (const p of this.alive) {
      const d = p.character.position.clone().setY(0).sub(b.target);
      if (d.length() < BLAST) knockOut(p, d.setY(0).normalize().multiplyScalar(8));
    }
  }

  private cpuIntent(p: MinigamePlayer): THREE.Vector3 {
    const pos = p.character.position;
    const away = new THREE.Vector3();
    for (const b of this.bombs) {
      const d = pos.clone().setY(0).sub(b.target);
      const len = d.length();
      // Reaction gets sharper as the bomb gets lower, with a little per-CPU slack.
      if (len < BLAST + 1 && b.t > b.notice[this.players.indexOf(p)]) away.addScaledVector(d.normalize(), (BLAST + 1 - len) * 2);
    }
    const flat = Math.hypot(pos.x, pos.z);
    if (flat > RADIUS - 1.6) away.add(new THREE.Vector3(-pos.x, 0, -pos.z).normalize().multiplyScalar(1.5));
    return away.lengthSq() > 1 ? away.normalize() : away;
  }

  play(dt: number): void {
    // Whoever was still in at the top of the frame: if they all go down together, they share the win.
    this.lastStanding = this.alive;
    const progress = this.t / this.timeLimit;
    this.spawnTimer -= dt;
    if (this.spawnTimer <= 0) {
      this.spawn();
      // The barrage thickens toward the end, and the finale drops pairs.
      if (progress > 0.6 && this.game.rng.next() < (progress - 0.6) * 1.5) this.spawn();
      this.spawnTimer = Math.max(0.3, 0.75 - progress * 0.5);
    }

    for (const b of [...this.bombs]) {
      b.t += dt / FALL_TIME;
      b.group.position.y = DROP_HEIGHT * (1 - b.t * b.t);
      b.group.rotation.z = b.t * 3;
      b.mark.set(Math.min(1, b.t));
      if (b.t >= 1) {
        this.bombs.splice(this.bombs.indexOf(b), 1);
        this.explode(b);
      }
    }
    for (const bl of [...this.blasts]) {
      bl.t += dt * 3;
      bl.fx.set(Math.min(1, bl.t));
      if (bl.t >= 1) {
        this.blasts.splice(this.blasts.indexOf(bl), 1);
        this.scene.remove(bl.fx.group);
      }
    }

    for (const p of this.alive) {
      const dir = p.controller ? stick(p) : this.cpuIntent(p);
      const pos = p.character.position;
      pos.addScaledVector(dir, SPEED * dt);
      // The island edge is a wall: no falling off by accident.
      const flat = Math.hypot(pos.x, pos.z);
      if (flat > RADIUS - 0.5) pos.multiplyScalar((RADIUS - 0.5) / flat);
      pos.y = 0;
      face(p, dir, dt);
      moveAnim(p, dir.length());
    }
    separate(this.alive, 0.4);
    for (const p of this.players) if (!p.alive) fall(p, dt);

    if (this.alive.length <= 1) this.finish(this.alive.length ? this.alive : this.lastStanding);
  }

  animate(dt: number): void {
    super.animate(dt);
    // Once it's decided, shells still in the air fizzle out in a puff instead of hanging there.
    if (this.winners && this.bombs.length) {
      for (const b of this.bombs) {
        this.smoke.burst(b.group.position, [0xc8b8d8, 0xffffff], 4, { speed: 1.2, up: 1, life: 0.7, size: 0.5, spread: 0.4 });
        this.scene.remove(b.group, b.mark.group);
      }
      this.bombs = [];
    }
    this.scenery(this.t);
    this.sparks.update(dt);
    this.smoke.update(dt);
  }

  timeout(): number[] {
    return this.alive.map((p) => p.seat);
  }
}

export const bombDrop: MinigameDef = {
  id: 'bombdrop',
  name: 'Bomb Drop',
  kind: 'ffa',
  duel: true,
  rules: 'Bombs are raining down! Watch the shadows and be the last one standing.',
  controls: 'Stick: run',
  create: () => new BombDrop(),
};
