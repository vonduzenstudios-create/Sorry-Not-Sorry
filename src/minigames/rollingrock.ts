import * as THREE from 'three';
import { toon } from '../render/toon';
import { face, fall, knockOut, moveAnim, separate } from './common';
import { Burst, daylight } from './landscape';
import { makeCart, makeGeode, makeQuarry, makeQuarryWoods, makeWorks, type Quarry } from './rollingrockProps';
import { Minigame, type MinigameDef, type MinigamePlayer } from './types';

const LANES = [-4, -2, 0, 2, 4];
const TOP_Z = -14;
const SLOPE_END_Z = 4;
const BOTTOM_Z = 12;
const ROCK_R = 0.85;
const ROCK_SPEED = 10;
const RUNNER_SPEED = 5.5;
const RUNNER_Z = 8;
/** Runners can't hide past the outer lanes: a boulder there still reaches the fence. */
const RUN_X = 5;
/** Chance a CPU runner notices a boulder late. */
const LATE = 0.12;

/** Height of the ground at z: a ramp down to a flat run-out. */
function groundY(z: number): number {
  if (z >= SLOPE_END_Z) return 0;
  return ((SLOPE_END_Z - z) / (SLOPE_END_Z - TOP_Z)) * 7;
}

interface Rock {
  mesh: THREE.Mesh;
  lane: number;
  /** Per runner seat: how far down the slope a CPU runner first sees this rock. */
  notice: Map<number, number>;
}

/**
 * 1 vs 3. The solo player (team 0) rolls boulders down the hill from the top;
 * the three runners at the bottom dodge left and right.
 */
class RollingRock extends Minigame {
  readonly timeLimit = 30;
  private rocks: Rock[] = [];
  private lane = 2;
  private cooldown = 1;
  private cart!: THREE.Mesh;
  private dust!: Burst;
  private chips!: Burst;
  private made = 0;
  private puff = 0;
  private latch = 0;
  /** Seconds of play; boulders roll faster as it goes. */
  private clock = 0;
  private speed = ROCK_SPEED;

  private get solo(): MinigamePlayer {
    return this.players.find((p) => p.team === 0)!;
  }

  private get runners(): MinigamePlayer[] {
    return this.players.filter((p) => p.team === 1);
  }

  protected setup(): void {
    daylight(this.scene, { top: 0x4f9fe6, bottom: 0xdcecf6, clouds: 1, sun: [9, 12, 7], sunColor: 0xfff0cf, intensity: 3, reach: 19, center: [0, 3, -2], haze: [48, 110], fill: [0xcfe4ff, 0xb08a5c, 0.6] });
    const quarry: Quarry = { half: 6, top: TOP_Z, bottom: BOTTOM_Z, lanes: LANES, road: groundY };
    this.scene.add(makeQuarry(quarry), makeWorks(quarry), makeQuarryWoods(quarry));
    this.dust = new Burst(new THREE.IcosahedronGeometry(1, 1), toon(0xffffff, { roughness: 1 }), 150, 1.2, -Infinity, 2.4);
    this.dust.mesh.castShadow = false;
    this.chips = new Burst(new THREE.TetrahedronGeometry(1), toon(0xffffff, { roughness: 0.3 }), 90, 16, 0.05);
    this.scene.add(this.dust.mesh, this.chips.mesh);

    // The solo player's rock cart at the top.
    this.cart = makeCart();
    this.cart.position.set(LANES[this.lane], groundY(TOP_Z) + 0.15, TOP_Z - 0.5);
    this.scene.add(this.cart);

    const solo = this.solo;
    solo.character.position.set(LANES[this.lane], groundY(TOP_Z) + 1.08, TOP_Z - 1.6);
    solo.character.rotation.y = 0;
    this.runners.forEach((p, i) => {
      p.character.position.set((i - 1) * 3, 0, RUNNER_Z);
      p.character.rotation.y = Math.PI;
    });

    this.camera.position.set(0, 15, 25);
    this.camera.lookAt(0, 2.2, -2.5);
  }

  private dropRock(): void {
    const mesh = makeGeode(this.made++ % 3);
    mesh.scale.setScalar(ROCK_R);
    mesh.position.set(LANES[this.lane], groundY(TOP_Z + 0.5) + ROCK_R, TOP_Z + 0.5);
    this.scene.add(mesh);
    // CPU runners usually spot a boulder halfway down, but now and then far too late.
    const rng = this.game.rng;
    const notice = new Map<number, number>();
    for (const p of this.runners) notice.set(p.seat, rng.next() < LATE ? RUNNER_Z - 4.4 + rng.next() * 1.6 : -4 - (p.seat % 3) * 2);
    this.rocks.push({ mesh, lane: this.lane, notice });
    this.cooldown = 0.85;
    this.game.audio.play('boom');
  }

  private soloControl(dt: number): void {
    const p = this.solo;
    this.cooldown -= dt;
    let move = 0;
    let drop = false;
    if (p.controller) {
      const x = p.controller.stickX;
      if (Math.abs(x) > 0.5 && this.latch === 0) move = Math.sign(x);
      this.latch = Math.abs(x) > 0.5 ? Math.sign(x) : 0;
      drop = p.controller.pressed('a');
    } else {
      // Aim at a runner's lane, leading slightly toward where they're heading.
      const alive = this.runners.filter((r) => r.alive);
      if (alive.length) {
        if (p.data.targetTimer === undefined || (p.data.targetTimer as number) <= 0) {
          p.data.target = this.game.rng.pick(alive);
          p.data.targetTimer = 1.2;
        }
        p.data.targetTimer = (p.data.targetTimer as number) - dt;
        const target = p.data.target as MinigamePlayer;
        const x = target.character.position.x;
        let want = 0;
        LANES.forEach((lx, i) => {
          if (Math.abs(lx - x) < Math.abs(LANES[want] - x)) want = i;
        });
        p.data.stepTimer = ((p.data.stepTimer as number) ?? 0) - dt;
        if (want !== this.lane && (p.data.stepTimer as number) <= 0) {
          move = Math.sign(want - this.lane);
          p.data.stepTimer = 0.18;
        }
        drop = want === this.lane && this.cooldown < -0.25;
      }
    }
    if (move) {
      this.lane = THREE.MathUtils.clamp(this.lane + move, 0, LANES.length - 1);
      this.game.audio.play('select');
    }
    if (drop && this.cooldown <= 0) this.dropRock();
    const tx = LANES[this.lane];
    this.cart.position.x += (tx - this.cart.position.x) * Math.min(1, dt * 14);
    p.character.position.x = this.cart.position.x;
    p.character.pose = this.cooldown > 0.6 ? 'cheer' : 'idle';
  }

  /**
   * CPU runners: of the spots along the run-out, head for the nearest one that no
   * boulder they've noticed will roll over, and that they can reach without
   * crossing a boulder's path just as it arrives.
   */
  private runnerIntent(p: MinigamePlayer): number {
    if (p.controller) return p.controller.stickX;
    const x = p.character.position.x;
    const reach = ROCK_R + 0.6;
    const seen = this.rocks.filter((r) => r.mesh.position.z > r.notice.get(p.seat)! && r.mesh.position.z < RUNNER_Z + 1);
    if (!seen.some((r) => Math.abs(r.mesh.position.x - x) < reach + 1)) return Math.sin(this.t * 0.7 + p.seat) * 0.3;
    let best = x;
    let cost = Infinity;
    for (let c = -RUN_X; c <= RUN_X + 0.01; c += 0.25) {
      const lo = Math.min(x, c);
      const hi = Math.max(x, c);
      const safe = seen.every((r) => {
        const rx = r.mesh.position.x;
        if (Math.abs(c - rx) < reach) return false;
        if (hi < rx - reach || lo > rx + reach) return true;
        // Crossing its path: only if we'd be clear of it before it gets here.
        const eta = (RUNNER_Z - ROCK_R - 0.45 - r.mesh.position.z) / this.speed;
        const far = c > rx ? rx + reach : rx - reach;
        return Math.abs(far - x) / RUNNER_SPEED < eta - 0.05;
      });
      // Don't pile onto a spot a teammate already stands on.
      const crowd = this.runners.some((o) => o !== p && o.alive && Math.abs(o.character.position.x - c) < 0.95) ? 2.5 : 0;
      if (safe && Math.abs(c - x) + crowd < cost) {
        cost = Math.abs(c - x) + crowd;
        best = c;
      }
    }
    if (cost === Infinity) {
      // Nowhere safe: just get as far from the nearest boulder as possible.
      const near = seen.reduce((a, r) => (Math.abs(r.mesh.position.x - x) < Math.abs(a.mesh.position.x - x) ? r : a));
      return x >= near.mesh.position.x ? 1 : -1;
    }
    return THREE.MathUtils.clamp((best - x) * 4, -1, 1);
  }

  play(dt: number): void {
    this.clock += dt;
    this.soloControl(dt);

    for (const p of this.runners) {
      if (!p.alive) {
        fall(p, dt);
        continue;
      }
      const x = THREE.MathUtils.clamp(this.runnerIntent(p), -1, 1);
      p.character.position.x = THREE.MathUtils.clamp(p.character.position.x + x * RUNNER_SPEED * dt, -RUN_X, RUN_X);
      face(p, new THREE.Vector3(x, 0, Math.abs(x) < 0.1 ? -1 : 0), dt);
      moveAnim(p, Math.abs(x));
    }
    separate(this.runners.filter((r) => r.alive), 0.45);
    for (const p of this.runners) if (p.alive) p.character.position.x = THREE.MathUtils.clamp(p.character.position.x, -RUN_X, RUN_X);

    const speed = (this.speed = ROCK_SPEED + this.clock * 0.08);
    for (const r of [...this.rocks]) {
      const m = r.mesh;
      m.position.z += speed * dt;
      m.position.y = groundY(m.position.z) + ROCK_R;
      m.rotation.x += (speed / ROCK_R) * dt;
      for (const p of this.runners) {
        if (p.alive && m.position.distanceTo(p.character.position.clone().setY(ROCK_R)) < ROCK_R + 0.45) {
          knockOut(p, new THREE.Vector3(0, 2, 9));
          this.game.audio.play('back');
          this.chips.emit(m.position, 34, { color: [0x9b8590, 0x9b4dff, 0xc98aff], speed: 5, up: 4, size: 0.12, life: 1, spread: 0.4 });
        }
      }
      if (m.position.z > BOTTOM_Z + 3) {
        this.scene.remove(m);
        this.rocks.splice(this.rocks.indexOf(r), 1);
      }
    }

    if (this.runners.every((p) => !p.alive)) this.finish([this.solo]);
  }

  animate(dt: number): void {
    super.animate(dt);
    this.puff += dt;
    if (this.puff > 0.04) {
      this.puff = 0;
      for (const { mesh } of this.rocks) {
        const at = mesh.position.clone();
        at.y -= ROCK_R * 0.85;
        at.z -= 0.4;
        this.dust.emit(at, 2, { color: [0xd9b384, 0xb88a5c, 0xecd2a8], speed: 0.8, up: 0.9, size: 0.15, life: 0.75, spread: 0.35 });
      }
    }
    this.dust.update(dt);
    this.chips.update(dt);
  }

  timeout(): number[] {
    return this.runners.map((p) => p.seat);
  }
}

export const rollingRock: MinigameDef = {
  id: 'rollingrock',
  name: 'Rolling Rock',
  kind: '1v3',
  rules: 'Solo: roll boulders and flatten all three runners! Runners: dodge until time runs out.',
  controls: 'Solo: Left/Right + A to drop · Runners: Left/Right to dodge',
  create: () => new RollingRock(),
};
