import * as THREE from 'three';
import { rocketTheme } from '../audio/songs/rocketLavaThemes';
import { toon } from '../render/toon';
import { fall, knockOut, ring, stick } from './common';
import { boulder, Burst, daylight, dice, Drift, glow, scatter, type Spot } from './landscape';
import { makeCorral, makeFlame, makeMoon, makePlanet, makePlanetRings, makeRocket } from './rocketrodeoProps';
import { Minigame, type MinigameDef, type MinigamePlayer } from './types';

const RADIUS = 9;
const MIN_RADIUS = 5.5;
const SHRINK_FROM = 12;
const HIT = 1;
const THRUST = 9;
const BOOST = 15;
const BOOST_TIME = 0.45;
const BOOST_COOLDOWN = 2.2;
const TURN = 2.3;
const DRAG = 1.1;
/** Sideways grip: low, so rockets drift through turns. */
const GRIP = 1.6;
const RIDE_Y = 0.75;

interface Rocket {
  mesh: THREE.Group;
  flame: THREE.Mesh;
  heading: number;
  vel: THREE.Vector3;
  boost: number;
  cooldown: number;
}

/** Where the plume leaves the nozzle. */
const FLAME_Z = -1.06;

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

/**
 * Everyone rides a rocket that never stops pushing forward and turns like a
 * shopping cart. Steer into rivals (A for a burst) to knock them off the
 * floating arena, which shrinks as the clock runs. Last rider left wins.
 */
class RocketRodeo extends Minigame {
  readonly timeLimit = 50;
  private rockets = new Map<MinigamePlayer, Rocket>();
  private clock = 0;
  private radius = RADIUS;
  private deck!: THREE.Group;
  private planet = makePlanet();
  private belts: THREE.InstancedMesh[] = [];
  private smoke!: Burst;
  private puff = 0;

  protected setup(): void {
    daylight(this.scene, { top: 0x0b0a2c, bottom: 0x24123f, clouds: 0, sun: [9, 13, 4], sunColor: 0xfff0dc, intensity: 3, reach: 13, fill: [0xa9b4ff, 0xd9568a, 0.7] });
    this.buildSky();
    this.deck = new THREE.Group();
    this.deck.add(makeCorral(RADIUS));
    this.scene.add(this.deck);
    this.smoke = new Burst(new THREE.IcosahedronGeometry(1, 1), toon(0xffffff, { roughness: 1 }), 170, -0.6, -Infinity, 2.2);
    this.smoke.mesh.castShadow = false;
    this.scene.add(this.smoke.mesh);

    ring(this.players, 5.5);
    for (const p of this.players) {
      const pos = p.character.position;
      // Roughly at the middle, not dead on it: a perfect four-way crash would be
      // settled by whoever the collision loop happens to handle first.
      const heading = Math.atan2(-pos.x, -pos.z) + this.game.rng.range(-0.3, 0.3);
      const { mesh, flame } = this.buildRocket(p.character.def.colors.accent);
      mesh.position.set(pos.x, RIDE_Y, pos.z);
      mesh.rotation.y = heading;
      p.character.position.y = RIDE_Y + 0.25;
      this.scene.add(mesh);
      this.rockets.set(p, { mesh, flame, heading, vel: new THREE.Vector3(), boost: 0, cooldown: 0.5 + this.game.rng.next() * 0.6 });
      p.character.scale.setScalar(0.75);
      p.data.react = 0;
      // How long a CPU lines up a rival before it boosts in: every rider gets a fair draw.
      p.data.patience = 9 + this.game.rng.next() * 6;
      p.data.wobble = this.game.rng.next() * Math.PI * 2;
    }
    this.camera.position.set(0, 19, 16);
    this.camera.lookAt(0, 0, 0.5);
  }

  private buildRocket(color: number): { mesh: THREE.Group; flame: THREE.Mesh } {
    const mesh = new THREE.Group();
    const flame = makeFlame();
    flame.rotation.x = -Math.PI / 2;
    flame.position.z = FLAME_Z;
    mesh.add(makeRocket(color), flame);
    return { mesh, flame };
  }

  /** Stars, nebula haze, the ringed giant with its moon, and a slow asteroid belt. */
  private buildSky(): void {
    const stars = [new Drift(420, [-70, -75, -75], [70, 14, -18], [0, 0, 0], { color: 0xffffff, size: 0.34, sway: 0 }), new Drift(130, [-60, -65, -65], [60, 10, -14], [0, 0, 0], { color: 0xffd9a0, size: 0.75, glow: true, sway: 0 })];
    for (const s of stars) this.scene.add(s.points);
    ([[-34, -30, -40, 62, 0x7a2fb8], [30, -42, -34, 70, 0x1f58c8], [8, -30, -60, 50, 0xc83a7a], [-10, -55, -20, 60, 0x2a8fae]] as const).forEach(([x, y, z, size, color]) => {
      const haze = glow(color, size, 0.3);
      haze.position.set(x, y, z);
      haze.renderOrder = -0.5;
      this.scene.add(haze);
    });
    this.planet.scale.setScalar(17);
    this.planet.position.set(-25, -36, -24);
    this.planet.rotation.set(0.35, 0, 0.3);
    const rings = makePlanetRings();
    rings.scale.setScalar(17);
    rings.position.copy(this.planet.position);
    rings.rotation.set(0.35, 0, 0.3);
    const moon = makeMoon();
    moon.scale.setScalar(4);
    moon.position.set(21, -17, -17);
    this.scene.add(this.planet, rings, moon);
    for (const o of [this.planet, moon]) o.castShadow = o.receiveShadow = false;
    const r = dice(88);
    [boulder(4, 0x6f6a9a), boulder(6, 0x86709c), boulder(9, 0x5f6a94)].forEach((rock, k) => {
      const belt: Spot[] = Array.from({ length: 16 }, () => {
        const a = r(0, Math.PI * 2);
        const d = r(15, 25);
        return { at: [Math.cos(a) * d, r(-14, -5), Math.sin(a) * d], ry: r(0, 6), tilt: [r(0, 6), r(0, 6)], s: r(0.3, 1.5) };
      });
      const m = scatter(rock, belt, false);
      m.userData.speed = 0.018 + k * 0.009;
      this.belts.push(m);
      this.scene.add(m);
    });
  }

  /** CPU: steer for a rival, but bail toward the middle when the edge looms. */
  private cpu(p: MinigamePlayer, r: Rocket): { dir: THREE.Vector3; boost: boolean } {
    const pos = r.mesh.position;
    const ahead = pos.clone().addScaledVector(r.vel, 0.7);
    const forward = new THREE.Vector3(Math.sin(r.heading), 0, Math.cos(r.heading));
    if (Math.hypot(ahead.x, ahead.z) > this.radius - 1.8) {
      return { dir: new THREE.Vector3(-pos.x, 0, -pos.z).normalize(), boost: false };
    }
    let target: THREE.Vector3 | null = null;
    let best = Infinity;
    for (const o of this.alive) {
      if (o === p) continue;
      const op = this.rockets.get(o)!.mesh.position;
      // Rivals near the edge are juicier targets.
      const d = op.distanceTo(pos) - Math.hypot(op.x, op.z) * 0.4;
      if (d < best) {
        best = d;
        target = op;
      }
    }
    if (!target) return { dir: new THREE.Vector3(-pos.x, 0, -pos.z), boost: false };
    const to = target.clone().sub(pos).setY(0);
    const dist = to.length();
    to.normalize();
    // A slow per-seat wobble so CPUs miss now and then.
    to.applyAxisAngle(new THREE.Vector3(0, 1, 0), Math.sin(this.clock * 1.3 + (p.data.wobble as number)) * 0.35);
    const aligned = to.dot(forward) > 0.93;
    let boost = false;
    if (aligned && dist < 5 && r.cooldown <= 0) {
      p.data.react = (p.data.react as number) + 1;
      boost = (p.data.react as number) > (p.data.patience as number) && this.game.rng.next() < 0.5;
      if (boost) p.data.react = 0;
    }
    return { dir: to, boost };
  }

  play(dt: number): void {
    this.clock += dt;
    if (this.clock > SHRINK_FROM) {
      const before = this.radius;
      this.radius = Math.max(MIN_RADIUS, this.radius - 0.12 * dt);
      if (before > MIN_RADIUS && this.radius === MIN_RADIUS) this.game.audio.play('boom');
      const s = this.radius / RADIUS;
      this.deck.scale.set(s, 1, s);
    }

    for (const p of this.alive) {
      const r = this.rockets.get(p)!;
      let dir: THREE.Vector3;
      let boost: boolean;
      if (p.controller) {
        dir = stick(p);
        boost = p.controller.pressed('a');
      } else ({ dir, boost } = this.cpu(p, r));
      // Turn toward the stick at a fixed, sluggish rate.
      if (dir.lengthSq() > 0.04) {
        const diff = wrap(Math.atan2(dir.x, dir.z) - r.heading);
        r.heading += THREE.MathUtils.clamp(diff, -TURN * dt, TURN * dt);
      }
      r.cooldown -= dt;
      if (boost && r.cooldown <= 0) {
        r.boost = BOOST_TIME;
        r.cooldown = BOOST_COOLDOWN;
        this.game.audio.play('dice');
      }
      r.boost = Math.max(0, r.boost - dt);
      const forward = new THREE.Vector3(Math.sin(r.heading), 0, Math.cos(r.heading));
      r.vel.addScaledVector(forward, (r.boost > 0 ? BOOST : THRUST) * dt);
      // Bleed off sideways speed slowly (drift), forward speed via drag.
      const fwd = r.vel.dot(forward);
      const side = r.vel.clone().addScaledVector(forward, -fwd);
      r.vel.addScaledVector(side, -Math.min(1, GRIP * dt));
      r.vel.multiplyScalar(Math.exp(-DRAG * dt));
    }

    // Rocket-vs-rocket: bounce, with the faster (or boosting) one hitting harder.
    const live = this.alive;
    for (let i = 0; i < live.length; i++) {
      for (let j = i + 1; j < live.length; j++) {
        const a = this.rockets.get(live[i])!;
        const b = this.rockets.get(live[j])!;
        const n = b.mesh.position.clone().sub(a.mesh.position).setY(0);
        const d = n.length();
        if (d === 0 || d > HIT * 2) continue;
        n.divideScalar(d);
        const overlap = HIT * 2 - d;
        a.mesh.position.addScaledVector(n, -overlap / 2);
        b.mesh.position.addScaledVector(n, overlap / 2);
        const rel = a.vel.clone().sub(b.vel).dot(n);
        if (rel > 0) {
          const impulse = rel * 1.2 + 2;
          const aHits = a.vel.dot(n) * (a.boost > 0 ? 1.6 : 1);
          const bHits = -b.vel.dot(n) * (b.boost > 0 ? 1.6 : 1);
          // The harder hitter keeps more of its line.
          const share = THREE.MathUtils.clamp(0.5 + (aHits - bHits) * 0.06, 0.2, 0.8);
          a.vel.addScaledVector(n, -impulse * (1 - share) * 2);
          b.vel.addScaledVector(n, impulse * share * 2);
          this.game.audio.play('jump');
          this.smoke.emit(a.mesh.position.clone().lerp(b.mesh.position, 0.5), 16, { color: [0xffe07a, 0xff9a3a, 0xffffff], speed: 6, size: 0.1, life: 0.45 });
        }
      }
    }

    for (const p of this.players) {
      const r = this.rockets.get(p)!;
      const m = r.mesh;
      if (p.alive) {
        m.position.addScaledVector(r.vel, dt);
        if (Math.hypot(m.position.x, m.position.z) > this.radius + 0.3) {
          knockOut(p, r.vel.clone().multiplyScalar(0.6));
          r.vel.y = 2;
          this.game.audio.play('back');
        }
        m.rotation.set(0, r.heading, 0);
        // Lean into turns.
        const side = new THREE.Vector3(Math.cos(r.heading), 0, -Math.sin(r.heading));
        m.rotateZ(THREE.MathUtils.clamp(r.vel.dot(side) * 0.08, -0.4, 0.4));
        p.character.position.set(m.position.x, RIDE_Y + 0.25, m.position.z);
        p.character.rotation.y = r.heading;
        p.character.pose = 'idle';
      } else {
        r.vel.y -= 25 * dt;
        m.position.addScaledVector(r.vel, dt);
        m.rotation.x += dt * 3;
        fall(p, dt);
      }
    }

    if (this.alive.length <= 1) this.finish(this.alive);
  }

  animate(dt: number): void {
    super.animate(dt);
    this.puff += dt;
    const trail = this.puff > 0.05;
    if (trail) this.puff = 0;
    for (const p of this.players) {
      const r = this.rockets.get(p)!;
      const size = (r.boost > 0 ? 1.8 : 1) * (0.85 + Math.sin(this.t * 40 + p.seat) * 0.15);
      r.flame.scale.set(1, size, 1);
      r.flame.visible = p.alive;
      if (!p.alive) continue;
      r.mesh.position.y = RIDE_Y + Math.sin(this.t * 6 + p.seat) * 0.06;
      if (p.character.pose === 'idle') this.sit(p, r);
      if (trail && r.vel.lengthSq() > 1) {
        const back = new THREE.Vector3(0, 0, FLAME_Z - size).applyQuaternion(r.mesh.quaternion).add(r.mesh.position);
        this.smoke.emit(back, r.boost > 0 ? 3 : 1, { color: r.boost > 0 ? [0xffd9a0, 0xff9a5a, 0xffffff] : [0xd8d4ee, 0xb9b4d6], speed: 0.6, size: 0.17, life: 0.8, spread: 0.1 });
      }
    }
    this.planet.rotation.y += dt * 0.03;
    for (const b of this.belts) b.rotation.y += dt * (b.userData.speed as number);
    this.smoke.update(dt);
  }

  /** Astride the saddle: knees out, one hand on the horn, the other waving for balance. */
  private sit(p: MinigamePlayer, r: Rocket): void {
    const { rig } = p.character;
    p.character.position.y = r.mesh.position.y + 0.2;
    rig.legL.rotation.set(-0.45, 0, -0.75);
    rig.legR.rotation.set(-0.45, 0, 0.75);
    if (rig.kneeL) rig.kneeL.rotation.x = 0.7;
    if (rig.kneeR) rig.kneeR.rotation.x = 0.7;
    rig.armL.rotation.set(-0.95, 0, 0.15);
    rig.armR.rotation.set(0, 0, 2.1 + Math.sin(this.t * 7 + p.seat) * 0.35);
  }

  timeout(): number[] {
    return this.alive.map((p) => p.seat);
  }
}

export const rocketRodeo: MinigameDef = {
  id: 'rocketrodeo',
  name: 'Rocket Rodeo',
  kind: 'ffa',
  duel: true,
  song: rocketTheme,
  rules: 'Your rocket never stops and turns wide! Ram rivals off the floating arena (A for a burst) before it shrinks. Last rider left wins!',
  controls: 'Stick: steer · A: burst',
  create: () => new RocketRodeo(),
};
