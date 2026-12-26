import * as THREE from 'three';
import { face, fall, knockOut, ring, stick } from './common';
import { buildClockTower, marble } from './sets/clocktower';
import { Bits } from './scenic';
import { Minigame, type MinigameDef, type MinigamePlayer } from './types';

const RADIUS = 8;
const BALL = 0.9;
const ACCEL = 14;
const DRAG = 0.6;

interface Ball {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
}

/** Ride a giant ball and bump everyone else off the platform. */
class BumperBrawl extends Minigame {
  readonly timeLimit = 45;
  private balls = new Map<MinigamePlayer, Ball>();
  private scenery!: (t: number) => void;
  private sparks!: Bits;

  protected setup(): void {
    this.scenery = buildClockTower(this.scene, RADIUS);
    this.sparks = new Bits(this.scene, 90, { glow: 3, gravity: 9 });

    ring(this.players, 5);
    for (const p of this.players) {
      const mesh = marble(BALL, p.character.def.colors.accent);
      mesh.position.copy(p.character.position).setY(BALL);
      this.scene.add(mesh);
      this.balls.set(p, { mesh, vel: new THREE.Vector3() });
      p.character.position.y = BALL * 2 - 0.15;
      p.character.scale.setScalar(0.8);
      const rng = this.game.rng;
      p.data.margin = 1.8 + rng.next() * 1.2;
      p.data.aggro = 0.72 + rng.next() * 0.28;
      p.data.phase = rng.next() * 6.28;
      p.data.retarget = 0;
    }
    // Framed a little toward the far rim, so riders up there stay clear of the clock.
    this.camera.position.set(0, 17.5, 14.6);
    this.camera.lookAt(0, 0, -0.8);
  }

  /**
   * CPUs each have their own nerve: how close to the rim they dare roll, how
   * hard they charge, and who they pick on. They come at a rival from the
   * middle side so the hit sends them toward the rim.
   */
  private intent(p: MinigamePlayer, ball: Ball, dt: number): THREE.Vector3 {
    if (p.controller) return stick(p);
    const rng = this.game.rng;
    const pos = ball.mesh.position;
    const flat = Math.hypot(pos.x, pos.z);
    const margin = p.data.margin as number;
    // Near the edge, or sliding toward it: get back to the middle.
    const outward = flat > 0.01 ? (pos.x * ball.vel.x + pos.z * ball.vel.z) / flat : 0;
    if (flat > RADIUS - margin || (flat > RADIUS - margin - 2 && outward > 5)) return new THREE.Vector3(-pos.x, 0, -pos.z).normalize();
    p.data.retarget = (p.data.retarget as number) - dt;
    let target = p.data.target as MinigamePlayer | undefined;
    if (!target || !target.alive || (p.data.retarget as number) <= 0) {
      p.data.retarget = 0.8 + rng.next() * 1.6;
      // Mostly whoever is nearest or closest to falling off, sometimes anyone.
      const rivals = this.alive.filter((o) => o !== p);
      const score = (o: MinigamePlayer) => {
        const q = this.balls.get(o)!.mesh.position;
        return q.distanceTo(pos) - Math.hypot(q.x, q.z) * 0.6 + rng.next() * 4;
      };
      target = rivals.length ? rivals.reduce((a, b) => (score(b) < score(a) ? b : a)) : undefined;
      p.data.target = target;
    }
    if (!target) return new THREE.Vector3();
    const q = this.balls.get(target)!.mesh.position;
    const qFlat = Math.max(0.01, Math.hypot(q.x, q.z));
    // Line up on the inside of them first, then charge through.
    const behind = new THREE.Vector3(q.x - (q.x / qFlat) * 1.6, 0, q.z - (q.z / qFlat) * 1.6);
    const lined = behind.distanceTo(pos) < 1.2 || q.distanceTo(pos) < BALL * 2.6;
    const goal = lined ? q : behind;
    const dir = goal.clone().sub(pos).setY(0).normalize();
    dir.applyAxisAngle(new THREE.Vector3(0, 1, 0), Math.sin(this.t * 2 + (p.data.phase as number)) * 0.35);
    return dir.multiplyScalar(p.data.aggro as number);
  }

  play(dt: number): void {
    const before = this.alive;
    for (const p of this.alive) {
      const ball = this.balls.get(p)!;
      const dir = this.intent(p, ball, dt);
      ball.vel.addScaledVector(dir, ACCEL * dt);
      ball.vel.multiplyScalar(Math.exp(-DRAG * dt));
    }

    // Ball-vs-ball bounces with a little extra kick so hits feel punchy.
    const live = this.alive;
    for (let i = 0; i < live.length; i++) {
      for (let j = i + 1; j < live.length; j++) {
        const a = this.balls.get(live[i])!;
        const b = this.balls.get(live[j])!;
        const n = b.mesh.position.clone().sub(a.mesh.position).setY(0);
        const d = n.length();
        if (d === 0 || d > BALL * 2) continue;
        n.divideScalar(d);
        const overlap = BALL * 2 - d;
        a.mesh.position.addScaledVector(n, -overlap / 2);
        b.mesh.position.addScaledVector(n, overlap / 2);
        const rel = a.vel.clone().sub(b.vel).dot(n);
        if (rel > 0) {
          const impulse = rel * 1.35 + 1.5;
          a.vel.addScaledVector(n, -impulse);
          b.vel.addScaledVector(n, impulse);
          this.sparks.burst(a.mesh.position.clone().addScaledVector(n, BALL), [0xffd98a, 0xffffff, 0xffa94d], 14, { speed: 5, up: 4, life: 0.5, size: 0.07 });
          this.game.audio.play('jump');
        }
      }
    }

    for (const p of this.players) {
      const ball = this.balls.get(p)!;
      if (p.alive) {
        ball.mesh.position.addScaledVector(ball.vel, dt);
        const pos = ball.mesh.position;
        if (Math.hypot(pos.x, pos.z) > RADIUS + 0.2) {
          knockOut(p, ball.vel.clone().multiplyScalar(0.5));
          ball.vel.y = 0;
          this.game.audio.play('back');
        }
        // Roll the ball and keep the rider on top, facing travel.
        const axis = new THREE.Vector3(ball.vel.z, 0, -ball.vel.x);
        const speed = axis.length();
        if (speed > 0.001) ball.mesh.rotateOnWorldAxis(axis.normalize(), (speed * dt) / BALL);
        p.character.position.set(pos.x, BALL * 2 - 0.15, pos.z);
        face(p, ball.vel, dt);
        p.character.pose = 'idle';
      } else {
        // Ball drops with its rider.
        ball.vel.y -= 25 * dt;
        ball.mesh.position.addScaledVector(ball.vel, dt);
        fall(p, dt);
      }
    }

    // The last riders going over on the same frame share the win.
    if (this.alive.length <= 1) this.finish(this.alive.length ? this.alive : before);
  }

  animate(dt: number): void {
    super.animate(dt);
    this.scenery(this.t);
    this.sparks.update(dt);
  }

  timeout(): number[] {
    return this.alive.map((p) => p.seat);
  }
}

export const bumperBrawl: MinigameDef = {
  id: 'bumper',
  name: 'Bumper Brawl',
  kind: 'ffa',
  duel: true,
  rules: 'Bump everyone off the platform. Last one riding wins!',
  controls: 'Stick: roll',
  create: () => new BumperBrawl(),
};
