import * as THREE from 'three';
import { chompTheme } from '../audio/songs/chompWallThemes';
import { cachedModel, Model } from '../render/model';
import { bevelCylinder } from '../render/refine';
import { ball, blend, carve, ellipsoid, limb, lock, overlap, plane, ripple, ringY, type V3 } from '../render/sculpt';
import { face, fall, knockOut, moveAnim, separate, stick } from './common';
import {
  bead, boulder, Bursts, copies, fbm2, fling, flowers, grass, landscape, leafTree, lightShafts, motes, noise2, type Placement, scatterRing, sceneryClock, setMood, smooth, tint, waterSheet,
} from './scenery';
import { Minigame, type MinigameDef, type MinigamePlayer } from './types';

const ARENA_R = 8.5;
const PILLARS: [number, number][] = [
  [0, 0],
  [-4.6, -3],
  [4.6, -3],
  [-3.4, 4.2],
  [3.4, 4.2],
];
const PILLAR_R = 0.7;
const MONSTER_R = 1.05;
const RUNNER_R = 0.35;
const MONSTER_SPEED = 4.3;
const RUNNER_SPEED = 5.1;
const LUNGE_SPEED = 13;
const LUNGE_TIME = 0.38;
const LUNGE_COOL = 1.75;
/** Chance a CPU runner sidesteps a lunge instead of freezing. */
const JUKE = 0.45;
/** Stuck in place for a moment after a lunge: the runners' chance to slip by. */
const RECOVER = 0.32;

const WATER_Y = -0.5;
/** Where the rider stands, and where the gulper's upper jaw is hinged. */
const SADDLE_Y = 1.62;
const HINGE = new THREE.Vector3(0, 0.98, -0.12);
const FEET: [number, number][] = [[-0.66, 0.42], [0.66, 0.42], [-0.7, -0.85], [0.7, -0.85]];
const HIDE = 0x2b5fc0;

/** Keeps a point inside the arena and outside the pillars. */
function confine(pos: THREE.Vector3, r: number): void {
  const d = Math.hypot(pos.x, pos.z);
  if (d > ARENA_R - r) pos.multiplyScalar((ARENA_R - r) / d);
  for (const [x, z] of PILLARS) {
    const dx = pos.x - x;
    const dz = pos.z - z;
    const len = Math.hypot(dx, dz);
    const min = PILLAR_R + r;
    if (len > 0 && len < min) {
      pos.x = x + (dx / len) * min;
      pos.z = z + (dz / len) * min;
    }
  }
}

/** Hide coloring: dark back, blotches, warm belly. */
function hide(c: THREE.Color, x: number, y: number, z: number, belly: number): void {
  tint(c, 0x17306e, smooth(y, 1.15, 1.75) * 0.75);
  const spot = noise2(x * 3.4 + 11, z * 3.4 + y * 2.2);
  tint(c, 0x101c44, smooth(spot, 0.66, 0.72) * smooth(y, 0.6, 1) * 0.9);
  tint(c, 0xf2a05e, smooth(belly - y + Math.sin(x * 9) * 0.02, 0, 0.16));
}

/** Lower jaw, barrel body, tail, mane and basket. */
function gulperBody(): THREE.Mesh {
  return cachedModel('gulper-body', () => {
    const m = new Model();
    const trunk = blend(0.3, ellipsoid([0, 0.92, -0.55], [0.98, 0.76, 0.98]), ellipsoid([0, 0.66, 0.4], [0.94, 0.4, 0.92]), lock([[0, 0.9, -1.3], [0, 0.85, -1.75], [0, 1.15, -2.05]], (t) => 0.26 - t * 0.17));
    // Scoop out the mouth, leaving a thick lip.
    const mouth = overlap(0.05, ellipsoid([0, 0.98, 0.45], [0.78, 0.3, 0.76]), (_x, _y, z) => -0.25 - z);
    const lid = overlap(0.02, blend(0.01, ellipsoid([0, 1.5, 0.75], [1.4, 0.56, 1.05])), (_x, _y, z) => -0.08 - z);
    const shape = ripple(carve(0.07, trunk, mouth, lid), (x, y, z) => Math.sin(x * 21) * Math.sin(y * 19) * Math.sin(z * 20) * 0.007);
    m.sculpt(shape, HIDE, {
      cell: 0.05,
      min: [-1.1, 0.1, -2.3],
      max: [1.1, 1.85, 1.5],
      roughness: 0.34,
      paint: (c, x, y, z) => {
        hide(c, x, y, z, 0.62);
        if (z > -0.3 && y > 0.66 && Math.hypot(x / 0.8, (z - 0.45) / 0.78) < 0.98) c.setHex(0xa8243f);
      },
    });
    m.sculpt(ripple(ellipsoid([0, 0.78, 0.52], [0.46, 0.13, 0.66]), (x) => -0.03 * Math.exp(-((x / 0.05) ** 2))), 0xf0688a, { cell: 0.035, min: [-0.5, 0.6, -0.2], max: [0.5, 0.95, 1.25], roughness: 0.22 });
    // Tusks up front, stubby molars behind.
    for (const s of [-1, 1]) {
      m.sculpt(lock([[s * 0.5, 0.82, 1.06], [s * 0.6, 1.1, 1.2], [s * 0.56, 1.42, 1.16]], (t) => 0.115 * (1 - t) + 0.018), 0xf6e7c0, { cell: 0.028, min: [s > 0 ? 0.36 : -0.76, 0.7, 0.9], max: [s > 0 ? 0.76 : -0.36, 1.5, 1.4], roughness: 0.25, paint: (c, _x, y) => tint(c, 0xb98a4a, 1 - smooth(y, 0.85, 1.1)) });
    }
    for (let i = 0; i < 9; i++) {
      const a = -1.25 + (i / 8) * 2.5;
      if (Math.abs(Math.abs(a) - 0.5) < 0.16) continue;
      m.add(new THREE.ConeGeometry(0.075, 0.2, 14), 0xfaf0d2, { at: [Math.sin(a) * 0.84, 0.98, 0.42 + Math.cos(a) * 0.83], roughness: 0.25 });
    }
    // Moss mane and ferny tail.
    for (let i = 0; i < 74; i++) {
      const t = (i % 37) / 36;
      const a = -1.45 + t * 2.9;
      const back = i < 37 ? 0 : 0.16;
      m.add(new THREE.ConeGeometry(0.085, 0.42, 7), i % 3 ? 0x5f9a2f : 0xa3c53d, {
        at: [Math.sin(a) * 0.93, 0.98 + Math.cos(a) * 0.72, -0.2 - back],
        rot: [-0.9 - back + Math.sin(i * 5) * 0.3, 0, -a + Math.sin(i * 7) * 0.2],
        finish: 'foliage',
        scale: [1, 1 + Math.sin(i * 3.3) * 0.25, 0.45],
      });
    }
    for (let i = 0; i < 12; i++) m.add(new THREE.ConeGeometry(0.07, 0.5, 7), i % 2 ? 0x5f9a2f : 0xa3c53d, { at: [Math.sin(i * 2.4) * 0.09, 1.28, -2.1 + Math.cos(i * 2.4) * 0.08], rot: [Math.cos(i * 2.4) * 0.7 - 0.4, 0, -Math.sin(i * 2.4) * 0.7], finish: 'foliage', scale: [1, 1, 0.4] });
    // Glowing fungi on the rump.
    for (const [x, y, z, r] of [[0.62, 1.32, -1.05, 0.12], [0.74, 1.12, -0.86, 0.08], [-0.66, 1.26, -1.08, 0.1], [-0.5, 1.42, -1.14, 0.07]]) {
      m.add(new THREE.CylinderGeometry(r * 0.3, r * 0.42, r * 1.8, 12), 0xf3e6c8, { at: [x, y, z], rot: [-0.5, 0, -Math.sign(x) * 0.6] });
      m.add(new THREE.SphereGeometry(r, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.55), 0xff8a3a, { at: [x + Math.sign(x) * r * 0.75, y + r * 0.8, z - r * 0.6], rot: [-0.5, 0, -Math.sign(x) * 0.6], roughness: 0.25, glow: 0.35 });
    }
    // Woven basket with a leather rim and girth strap.
    const woven = (c: THREE.Color, x: number, y: number, z: number) => void c.multiplyScalar(0.72 + 0.4 * (0.5 + 0.5 * Math.sin(Math.atan2(z, x) * 22) * Math.sin(y * 64)));
    m.add(new THREE.CylinderGeometry(0.47, 0.4, 0.42, 48, 10, true), 0xc58a45, { at: [0, 1.78, -0.62], paint: woven, roughness: 0.8 });
    m.add(new THREE.CylinderGeometry(0.4, 0.46, 0.42, 48, 10, true), 0x8a5a2a, { at: [0, 1.78, -0.62], rot: [Math.PI, 0, 0], scale: [0.92, 1, 0.92], paint: woven });
    m.add(new THREE.TorusGeometry(0.47, 0.05, 12, 48), 0x8f3f24, { at: [0, 1.99, -0.62], rot: [Math.PI / 2, 0, 0], roughness: 0.4 });
    m.add(bevelCylinder(0.4, 0.4, 0.05, 32), 0x7a4e26, { at: [0, SADDLE_Y - 0.03, -0.62], finish: 'wood' });
    m.add(new THREE.TorusGeometry(0.985, 0.05, 10, 64), 0x8f3f24, { at: [0, 0.92, -0.62], scale: [1, 0.79, 1.4], roughness: 0.45 });
    return m;
  });
}

/** Upper jaw with the eyes, nostrils and twig horns; origin at the hinge. */
function gulperSnout(): THREE.Mesh {
  return cachedModel('gulper-snout', () => {
    const m = new Model();
    const [hy, hz] = [HINGE.y, HINGE.z];
    const snout = blend(0.16, ellipsoid([0, 0.02, 0.58], [0.97, 0.56, 0.94]), ball(-0.44, 0.5, 0.42, 0.27), ball(0.44, 0.5, 0.42, 0.27), ball(-0.26, 0.34, 1.26, 0.14), ball(0.26, 0.34, 1.26, 0.14));
    const roof = ellipsoid([0, -0.02, 0.58], [0.8, 0.3, 0.78]);
    const shape = ripple(carve(0.05, snout, plane([0, 1, 0], 0.0), roof, ball(-0.25, 0.38, 1.4, 0.055), ball(0.25, 0.38, 1.4, 0.055), ball(-0.46, 0.55, 0.62, 0.21), ball(0.46, 0.55, 0.62, 0.21)), (x, y, z) => Math.sin(x * 21) * Math.sin(y * 19) * Math.sin(z * 20) * 0.006);
    m.sculpt(shape, HIDE, {
      cell: 0.042,
      min: [-1.05, -0.08, -0.4],
      max: [1.05, 0.85, 1.6],
      roughness: 0.32,
      paint: (c, x, y, z) => {
        hide(c, x, y + hy, z + hz, 1.06);
        if (y < 0.27 && Math.hypot(x / 0.8, (z - 0.58) / 0.78) < 0.97) c.setHex(0x8f1c38);
      },
    });
    for (const s of [-1, 1]) {
      m.add(new THREE.SphereGeometry(0.205, 32, 22), 0xffc83a, {
        at: [s * 0.46, 0.55, 0.61],
        roughness: 0.07,
        paint: (c, x, y, z) => {
          const slit = Math.hypot((x + s * 0.02) / 0.1, y / 0.045);
          if (z > 0) {
            tint(c, 0xff7a1a, 1 - smooth(Math.hypot(x, y), 0.03, 0.17));
            tint(c, 0x0c0a14, 1 - smooth(slit, 0.8, 1.05));
          }
        },
      });
      m.add(new THREE.SphereGeometry(0.035, 14, 10), 0xffffff, { at: [s * 0.46 - 0.06, 0.65, 0.775], glow: 0.7 });
      // Heavy lid.
      m.sculpt(overlap(0.03, ball(s * 0.46, 0.55, 0.61, 0.25), (_x, y, z) => 0.6 - y + (z - 0.6) * 0.2), 0x2350a6, { cell: 0.028, min: [s * 0.46 - 0.28, 0.5, 0.3], max: [s * 0.46 + 0.28, 0.85, 0.9], roughness: 0.32 });
      const twig: V3[] = [[s * 0.62, 0.55, 0.2], [s * 0.86, 0.86, 0.06], [s * 0.88, 1.22, 0.12]];
      m.sculpt(blend(0.04, lock(twig, (t) => 0.085 - t * 0.05), limb([s * 0.85, 0.88, 0.07], [s * 1.12, 1.08, 0.02], 0.05, 0.02), limb([s * 0.88, 1.05, 0.09], [s * 0.7, 1.26, 0.18], 0.04, 0.018)), 0x7a5230, { cell: 0.03, min: [s > 0 ? 0.5 : -1.2, 0.4, -0.1], max: [s > 0 ? 1.2 : -0.5, 1.32, 0.32], finish: 'wood' });
      for (const [x, y, z] of [[1.13, 1.12, 0.02], [0.68, 1.3, 0.2], [0.89, 1.28, 0.13]]) m.add(new THREE.SphereGeometry(0.075, 12, 8), 0x9cc63c, { at: [s * x, y, z], scale: [1.3, 0.35, 0.8], rot: [0.3, x * 5, s * 0.5], finish: 'foliage' });
    }
    for (let i = 0; i < 10; i++) {
      const a = -1.3 + (i / 9) * 2.6;
      m.add(new THREE.ConeGeometry(0.07, 0.22, 14), 0xfaf0d2, { at: [Math.sin(a) * 0.86, -0.06, 0.55 + Math.cos(a) * 0.84], rot: [Math.PI, 0, 0], roughness: 0.25 });
    }
    return m;
  });
}

function gulperFoot(): THREE.Mesh {
  return cachedModel('gulper-foot', () => {
    const m = new Model();
    m.sculpt(blend(0.1, limb([0, 0.55, 0], [0, 0.16, 0.04], 0.26, 0.2), ellipsoid([0, 0.1, 0.12], [0.27, 0.12, 0.3])), HIDE, { cell: 0.035, min: [-0.32, -0.03, -0.32], max: [0.32, 0.85, 0.5], roughness: 0.36, paint: (c, x, y, z) => hide(c, x + 2, y + 0.55, z, 0.6) });
    for (const x of [-0.15, 0, 0.15]) m.add(new THREE.SphereGeometry(0.065, 16, 12), 0xf6e7c0, { at: [x, 0.07, 0.4 - Math.abs(x) * 0.3], scale: [0.8, 0.8, 1.3], roughness: 0.25 });
    return m;
  });
}

/** Sawn stump with flaring roots, growth rings, moss and bracket fungus. */
function stump(kind: number): THREE.Mesh {
  return cachedModel(`glade-stump:${kind}`, () => {
    const m = new Model();
    const roots = Array.from({ length: 6 }, (_, i) => {
      const a = i * 1.047 + kind * 0.7 + Math.sin(i * 4 + kind) * 0.25;
      const r = 0.98 + Math.sin(i * 7 + kind) * 0.12;
      return limb([Math.cos(a) * 0.46, 0.5, Math.sin(a) * 0.46], [Math.cos(a) * r, -0.05, Math.sin(a) * r], 0.21, 0.08);
    });
    const shape = ripple(overlap(0.05, blend(0.16, limb([0, -0.3, 0], [0, 2, 0], 0.68, 0.62), ...roots), plane([0.05 * kind, 1, 0.06], 1.38)), (x, y, z) => {
      const a = Math.atan2(z, x);
      return y > 1.33 ? 0 : Math.sin(a * 15 + Math.sin(y * 4 + kind) * 1.2) * 0.022;
    });
    m.sculpt(shape, 0x6e472c, {
      cell: 0.05,
      min: [-1.25, -0.05, -1.25],
      max: [1.25, 1.5, 1.25],
      finish: 'wood',
      paint: (c, x, y, z) => {
        const r = Math.hypot(x, z);
        if (y > 1.31 && r < 0.6) c.setHex(0xe0b373).multiplyScalar(0.86 + 0.16 * Math.sin(r * 62 + noise2(x * 3, z * 3) * 3));
        else {
          c.multiplyScalar(0.7 + 0.4 * smooth(y, 0, 1));
          tint(c, 0x6f9a34, smooth(noise2(x * 3 + kind * 5, z * 3) + (z < 0 ? 0.2 : 0) - y * 0.12, 0.62, 0.82));
        }
      },
    });
    for (let i = 0; i < 4; i++) {
      const a = kind * 2 + 0.9 + i * 0.35;
      m.add(new THREE.SphereGeometry(0.2 - i * 0.025, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2), i % 2 ? 0xe88a3c : 0xf2b35a, { at: [Math.cos(a) * 0.66, 0.5 + i * 0.17, Math.sin(a) * 0.66], scale: [1, 0.35, 1], roughness: 0.4 });
    }
    return m;
  });
}

function lilyPad(): THREE.Mesh {
  return cachedModel('glade-lily', () => {
    const m = new Model();
    const pad = new THREE.CircleGeometry(1, 30, 0.25, Math.PI * 2 - 0.5).rotateX(-Math.PI / 2);
    m.add(pad, 0x3f9a4a, { roughness: 0.35, paint: (c, x, _y, z) => { const r = Math.hypot(x, z); tint(c, 0x8fcf5a, smooth(Math.abs(Math.sin(Math.atan2(z, x) * 7)), 0.9, 1) * 0.6); tint(c, 0x2a6b38, smooth(r, 0.8, 1)); } });
    for (let i = 0; i < 9; i++) {
      const a = i * 0.698;
      m.add(bead(0.17), i % 2 ? 0xffd3e2 : 0xff8fb8, { at: [0.3 + Math.cos(a) * 0.16, 0.13, Math.sin(a) * 0.16], scale: [1.2, 0.3, 0.55], rot: [0, -a, 0.75], roughness: 0.4 });
    }
    return m.add(bead(0.09), 0xffc83a, { at: [0.3, 0.16, 0] });
  });
}

function toadstool(): THREE.Mesh {
  return cachedModel('glade-toadstool', () => {
    const m = new Model();
    m.sculpt(blend(0.08, limb([0, 0, 0], [0.06, 0.95, 0], 0.17, 0.11), ringY([0.05, 0.68, 0], 0.13, 0.035)), 0xf0e2c4, { cell: 0.035, min: [-0.3, -0.05, -0.3], max: [0.35, 1.1, 0.3], finish: 'plaster' });
    const cap = overlap(0.06, ellipsoid([0.06, 0.92, 0], [0.62, 0.42, 0.62]), (_x, y) => 0.9 - y);
    m.sculpt(cap, 0xe07a2c, { cell: 0.036, min: [-0.6, 0.8, -0.65], max: [0.72, 1.4, 0.65], roughness: 0.3, paint: (c, x, y, z) => { tint(c, 0xf6cf7a, 1 - smooth(Math.hypot(x - 0.06, z), 0.05, 0.6)); if (y < 0.93) c.setHex(0xf3d9b0).multiplyScalar(0.8 + 0.2 * Math.sin(Math.atan2(z, x - 0.06) * 40)); } });
    return m;
  });
}

/**
 * 1 vs 3. The solo player rides a big chomping monster around a ring of
 * pillars and lunges at the runners. Eat all three to win; anyone still
 * running when the clock hits zero wins for the runners.
 */
class ChompChase extends Minigame {
  readonly timeLimit = 30;
  private monster = new THREE.Group();
  private jaw = new THREE.Group();
  private head = new THREE.Group();
  private feet: THREE.Object3D[] = [];
  private drops = new Bursts(120, 'soft');
  private dust = new Bursts(90, 'soft');
  private vel = new THREE.Vector3();
  private heading = new THREE.Vector3(0, 0, 1);
  private lunge = 0;
  private recover = 0;
  private cool = 0;
  private chomp = 0;
  private target: MinigamePlayer | null = null;

  private get solo(): MinigamePlayer {
    return this.players.find((p) => p.team === 0)!;
  }

  private get runners(): MinigamePlayer[] {
    return this.players.filter((p) => p.team === 1);
  }

  protected setup(): void {
    this.buildGlade();
    this.buildMonster();

    const solo = this.solo;
    this.monster.position.set(0, 0, -6);
    this.monster.add(solo.character);
    solo.character.position.set(0, SADDLE_Y, -0.62);
    solo.character.scale.setScalar(0.8);
    this.scene.add(this.monster);
    this.runners.forEach((p, i) => {
      const a = Math.PI / 2 + (i - 1) * 0.9;
      p.character.position.set(Math.cos(a) * 6, 0, Math.sin(a) * 6);
      p.character.rotation.y = Math.PI;
      p.data.juke = 0;
    });

    this.camera.position.set(0, 14.6, 16.6);
    this.camera.lookAt(0, 0, 0.5);
  }

  /** A sunlit clearing on an island in a forest pond. */
  private buildGlade(): void {
    setMood(this.scene, {
      sky: [0x5fa8d8, 0xffe2b0],
      sun: [-9, 13, 5],
      sunColor: 0xffdc9e,
      sunPower: 3.1,
      fill: [0xbfe0e8, 0x7a8a4a, 0.55],
      fog: [0xa9c9a0, 26, 78],
      reach: 17,
    });
    const shore = (x: number, z: number) => Math.hypot(x, z) + (noise2(x * 0.5 + 3, z * 0.5) - 0.5) * 0.9;
    const height = (x: number, z: number) => {
      const r = shore(x, z);
      const bank = -1.7 * smooth(r, 9, 10.6);
      const far = (2.1 + fbm2(x * 0.13, z * 0.13) * 2.2) * smooth(r, 13.4, 19);
      return bank + far + (r > 8.9 ? (fbm2(x * 0.8, z * 0.8) - 0.5) * 0.25 : 0);
    };
    this.scene.add(
      landscape({
        half: 60,
        height,
        color: 0x4b7f30,
        finish: 'foliage',
        roughness: 0.95,
        paint: (c, x, y, z) => {
          const r = Math.hypot(x, z);
          const n = fbm2(x * 0.42 + 8, z * 0.42);
          tint(c, 0x2f6a2a, smooth(n, 0.45, 0.7) * 0.8);
          tint(c, 0x7ba03c, smooth(n, 0.42, 0.25) * 0.55);
          // Bare earth where everyone has been running.
          tint(c, 0x9a7a4c, smooth(noise2(x * 0.7, z * 0.7) + (1 - Math.abs(r - 5) / 4) * 0.4, 0.86, 1.12) * 0.8);
          tint(c, 0x6b5638, smooth(-y, 0.1, 0.5));
          tint(c, 0x2f5a2c, smooth(r, 15, 24) * 0.7);
        },
      }),
      waterSheet({ half: 24, y: WATER_Y, deep: 0x0f5a5e, shallow: 0x3a8a72, shore: (x, z) => Math.max(1 - (shore(x, z) - 9.1) / 1.4, 1 - (14.6 - shore(x, z)) / 1.3), choppy: 0.55, surf: 0 }),
    );

    for (const [i, [x, z]] of PILLARS.entries()) {
      const s = stump(i % 3);
      s.position.set(x, 0, z);
      s.rotation.y = i * 1.9;
      this.scene.add(s);
    }

    // Forest wall behind the pond, thinning out toward the camera.
    const trees: Placement[][] = [[], [], []];
    for (const [x, z, r] of scatterRing(4, 22, 16, 28, (x, z) => z < 3 && z > -28 && (Math.abs(x) > 14 || z < -14))) {
      trees[Math.floor(r() * 3)].push({ at: [x, height(x, z) - 0.1, z], scale: 1.15 + r() * 0.8, turn: r() * 6.3 });
    }
    const pal: [number, number, number][] = [[0x1b4f2a, 0x38802f, 0x9cc63c], [0x1f5634, 0x2f7a3e, 0x74b545], [0x3a5a20, 0x6a8f2a, 0xc9cf4a]];
    trees.forEach((t, k) => this.scene.add(copies(leafTree({ kind: k, leaves: pal[k] }), t)));

    // Pebble rim, boulders, reeds and flowers.
    const rim: Placement[] = [];
    for (let i = 0; i < 60; i++) {
      const a = (i / 60) * Math.PI * 2;
      const r = ARENA_R + 0.2 + noise2(i * 1.7, 2) * 0.35;
      rim.push({ at: [Math.cos(a) * r, -0.08, Math.sin(a) * r], scale: 0.15 + noise2(i * 3.1, 9) * 0.17, turn: i * 2.1 });
    }
    const edging = copies(boulder(0, 0x9a948c, 0x5f8f38), rim);
    edging.castShadow = false;
    this.scene.add(edging);
    const rocks: Placement[] = scatterRing(9, 34, 9.6, 17, (x, z) => z < 9 || Math.abs(x) > 6).map(([x, z, r]) => ({ at: [x, height(x, z) - 0.25, z], scale: 0.35 + r() * 0.75, turn: r() * 6 }));
    this.scene.add(copies(boulder(1, 0x837f86, 0x4f8433), rocks));

    const clear = (x: number, z: number) => PILLARS.every(([px, pz]) => Math.hypot(x - px, z - pz) > 0.95);
    const tufts: Placement[] = scatterRing(12, 900, 2, 8.9, (x, z) => clear(x, z) && noise2(x * 0.7, z * 0.7) < 0.5 + (Math.hypot(x, z) - 6.5) * 0.18).map(([x, z, r]) => ({ at: [x, -0.02, z], scale: 0.35 + r() * 0.45, turn: r() * 6 }));
    for (const [x, z, r] of scatterRing(13, 900, 13.6, 25, (_x, z) => z < 12)) tufts.push({ at: [x, height(x, z) - 0.04, z], scale: 0.9 + r() * 1.1, turn: r() * 6 });
    this.scene.add(grass(tufts, 0x2f6a24, 0x8fb83e));
    const reeds: Placement[] = [...scatterRing(15, 240, 9.3, 10.1), ...scatterRing(16, 260, 13, 14.4)].map(([x, z, r]) => ({ at: [x, height(x, z) - 0.05, z], scale: [1.3, 2.2 + r() * 1.6, 1.3], turn: r() * 6 }));
    this.scene.add(grass(reeds, 0x2f6a35, 0xb9c65a));
    const petals = [0xffffff, 0xffd84d, 0xff8fb0, 0xb79cff];
    this.scene.add(flowers(scatterRing(18, 170, 6.6, 8.6, clear).map(([x, z, r]) => ({ at: [x, 0, z], scale: 0.55 + r() * 0.4, turn: r() * 6, tint: petals[Math.floor(r() * 4)] }))));
    this.scene.add(copies(lilyPad(), scatterRing(20, 46, 10.6, 13.2).map(([x, z, r]) => ({ at: [x, WATER_Y + 0.03, z], scale: 0.35 + r() * 0.4, turn: r() * 6 }))));
    for (const [x, z, r] of [[-9.3, -2.6, 0.5], [8.6, 4.4, 2.2], [-7.2, 6.3, 4], [9.4, -1.7, 1.2], [3.6, -8.6, 3]]) {
      const cap = toadstool();
      cap.position.set(x, -0.1, z);
      cap.rotation.y = r;
      cap.scale.setScalar(0.8 + (r % 1) * 0.7);
      this.scene.add(cap);
    }
    this.scene.add(
      motes({ count: 170, color: 0xffeeb0, size: 0.07, box: [14, 4, 12], at: [0, 4, -2], drift: [0.25, 0.08, 0.1], glow: 1.4, blink: 0.6 }),
      lightShafts(0xffe6a6, [-9, 13, 5], 15, [
        { at: [-6, 0, -5], width: 2.6, power: 0.2 },
        { at: [-1, 0, -9], width: 3.4, power: 0.16 },
        { at: [6, 0, -7], width: 2.2, power: 0.2 },
        { at: [2.5, 0, -1], width: 1.6, power: 0.1 },
      ]),
      this.drops.mesh,
      this.dust.mesh,
    );
  }

  /** The bog gulper: a broad blue swamp beast with a moss mane, tusks and a saddle basket. */
  private buildMonster(): void {
    this.head.add(gulperBody());
    this.jaw.position.copy(HINGE);
    this.jaw.add(gulperSnout());
    this.head.add(this.jaw);
    this.monster.add(this.head);
    for (const [i, [x, z]] of FEET.entries()) {
      const foot = gulperFoot();
      foot.position.set(x, 0, z);
      this.monster.add(foot);
      this.feet[i] = foot;
    }
  }

  /** CPU monster: stalk the closest runner, lunge when lined up and close. */
  private cpuMonster(): { dir: THREE.Vector3; lunge: boolean } {
    const pos = this.monster.position;
    const alive = this.runners.filter((r) => r.alive);
    const dist = (r: MinigamePlayer) => r.character.position.distanceTo(pos);
    // Stick with the current prey unless another one is much closer.
    const best = alive.reduce<MinigamePlayer | null>((b, r) => (!b || dist(r) < dist(b) ? r : b), null);
    if (!this.target?.alive || (best && dist(best) < dist(this.target) - 2)) this.target = best;
    const t = this.target;
    if (!t) return { dir: new THREE.Vector3(), lunge: false };
    const lead = t.character.position.clone().addScaledVector((t.data.vel as THREE.Vector3 | undefined) ?? new THREE.Vector3(), 0.35);
    const dir = lead.sub(pos).setY(0);
    const d = dir.length();
    dir.normalize();
    // Steer around pillars in the way.
    for (const [x, z] of PILLARS) {
      const away = new THREE.Vector3(pos.x - x, 0, pos.z - z);
      const len = away.length();
      if (len < PILLAR_R + MONSTER_R + 0.6) dir.addScaledVector(away.normalize(), 0.8);
    }
    const lined = this.heading.dot(dir.clone().normalize()) > 0.93;
    const lunge = lined && d < 4.6 && d > 1.4 && this.game.rng.next() < 0.18;
    return { dir: dir.normalize(), lunge };
  }

  /** CPU runner: keep away from the monster, off the edge, and dodge sideways when it lunges. */
  private cpuRun(p: MinigamePlayer): THREE.Vector3 {
    const pos = p.character.position;
    const m = this.monster.position;
    const away = pos.clone().sub(m).setY(0);
    const d = Math.max(0.1, away.length());
    away.normalize();
    const dir = away.clone().multiplyScalar(Math.min(2.5, 7 / d));
    // Circle around the arena rather than running straight into the wall.
    const side = p.seat % 2 === 0 ? 1 : -1;
    dir.add(new THREE.Vector3(-away.z * side, 0, away.x * side).multiplyScalar(0.7));
    const r = Math.hypot(pos.x, pos.z);
    if (r > ARENA_R - 2.2) dir.addScaledVector(new THREE.Vector3(-pos.x / r, 0, -pos.z / r), (r - (ARENA_R - 2.2)) * 1.6);
    for (const [x, z] of PILLARS) {
      const off = new THREE.Vector3(pos.x - x, 0, pos.z - z);
      const len = off.length();
      if (len < 1.5) dir.addScaledVector(off.normalize(), 1.5 - len);
    }
    for (const o of this.runners) {
      if (o === p || !o.alive) continue;
      const off = pos.clone().sub(o.character.position).setY(0);
      const len = off.length();
      if (len > 0 && len < 1.6) dir.addScaledVector(off.normalize(), (1.6 - len) * 0.8);
    }
    // A lunge is coming: step out of its line, decided once per lunge.
    let juke = p.data.juke as number;
    if (this.lunge > 0 && d < 5) {
      // Sidestep toward whichever side of its line they already stand on.
      const onLeft = this.heading.x * (pos.z - m.z) - this.heading.z * (pos.x - m.x) < 0 ? -1 : 1;
      if (juke === 0) juke = this.game.rng.next() < JUKE ? onLeft : 2;
      if (juke !== 2) dir.add(new THREE.Vector3(-this.heading.z * juke, 0, this.heading.x * juke).multiplyScalar(3));
    } else juke = 0;
    p.data.juke = juke;
    dir.x += Math.sin(this.t * 1.3 + p.seat * 1.9) * 0.3;
    return dir.lengthSq() > 0.01 ? dir.normalize() : dir;
  }

  play(dt: number): void {
    const solo = this.solo;
    const m = this.monster.position;
    this.cool = Math.max(0, this.cool - dt);
    let dir: THREE.Vector3;
    let wantLunge: boolean;
    if (solo.controller) {
      dir = stick(solo);
      wantLunge = solo.controller.pressed('a');
    } else ({ dir, lunge: wantLunge } = this.cpuMonster());

    if (this.lunge > 0) {
      this.lunge -= dt;
      this.vel.copy(this.heading).multiplyScalar(LUNGE_SPEED);
      if (this.lunge <= 0) this.recover = RECOVER;
    } else if (this.recover > 0) {
      this.recover -= dt;
      this.vel.set(0, 0, 0);
    } else {
      if (dir.lengthSq() > 0.01) {
        // Turn the heading toward the stick at a monster-ish rate.
        const want = Math.atan2(dir.x, dir.z);
        const cur = Math.atan2(this.heading.x, this.heading.z);
        let diff = Math.atan2(Math.sin(want - cur), Math.cos(want - cur));
        diff = THREE.MathUtils.clamp(diff, -dt * 7, dt * 7);
        this.heading.set(Math.sin(cur + diff), 0, Math.cos(cur + diff));
      }
      this.vel.copy(this.heading).multiplyScalar(MONSTER_SPEED * Math.min(1, dir.length()));
      if (wantLunge && this.cool <= 0) {
        this.lunge = LUNGE_TIME;
        this.cool = LUNGE_COOL;
        this.dust.emit([m.x, 0.15, m.z], { count: 16, color: [0xb89a68, 0xd8c49a], size: 0.5, speed: 3.4, lift: 1.4, gravity: 0, spread: 0.8, life: 0.6 });
        this.game.audio.play('jump');
      }
    }
    m.addScaledVector(this.vel, dt);
    confine(m, MONSTER_R);
    this.monster.rotation.y = Math.atan2(this.heading.x, this.heading.z);

    for (const r of this.runners) {
      if (!r.alive) continue;
      const c = r.character;
      const move = r.controller ? stick(r) : this.cpuRun(r);
      r.data.vel = move.clone().multiplyScalar(RUNNER_SPEED);
      c.position.addScaledVector(move, RUNNER_SPEED * dt);
      confine(c.position, RUNNER_R);
      face(r, move, dt);
      moveAnim(r, move.length());
      const d = Math.hypot(c.position.x - m.x, c.position.z - m.z);
      c.setExpression(d < 3 ? 'surprised' : 'determined');
      if (d < MONSTER_R + RUNNER_R) {
        // Chomped: flung out of the arena.
        const push = new THREE.Vector3(c.position.x - m.x, 0, c.position.z - m.z).normalize().multiplyScalar(7);
        knockOut(r, push);
        fling(r, push, 11.6);
        this.chomp = 0.3;
        this.game.audio.play('pop');
        solo.character.setExpression('happy');
      }
    }
    separate(this.runners.filter((r) => r.alive), RUNNER_R + 0.05);
    solo.character.pose = this.lunge > 0 ? 'jump' : 'idle';
    if (this.chomp <= 0) solo.character.setExpression('determined');
    if (this.runners.every((r) => !r.alive)) this.finish([solo]);
  }

  animate(dt: number): void {
    super.animate(dt);
    sceneryClock.value = this.t;
    this.drops.update(dt);
    this.dust.update(dt);
    for (const r of this.runners) {
      if (r.alive) continue;
      const pos = r.character.position;
      const was = pos.y;
      fall(r, dt);
      if (was > WATER_Y && pos.y <= WATER_Y) this.drops.emit(pos, { count: 34, color: [0xd8f6f0, 0x8fd8c8], size: 0.4, speed: 3.2, lift: 9, gravity: 13, life: 0.9, spread: 0.5 });
    }
    this.chomp = Math.max(0, this.chomp - dt);
    // Jaw: wide open while lunging, snaps shut on a bite, idle chomping otherwise.
    const idle = (Math.sin(this.t * 9) * 0.5 + 0.5) * 0.22 + 0.04;
    const open = this.lunge > 0 ? 0.8 : this.chomp > 0 ? 0 : idle;
    this.jaw.rotation.x += (-open - this.jaw.rotation.x) * Math.min(1, dt * 20);
    const gait = Math.min(1, this.vel.length() / MONSTER_SPEED);
    const bob = Math.abs(Math.sin(this.t * 10)) * 0.09 * gait + Math.sin(this.t * 2.4) * 0.015;
    this.head.position.y = bob;
    this.head.rotation.z = Math.sin(this.t * 10) * 0.035 * gait;
    this.solo.character.position.y = SADDLE_Y + bob;
    this.feet.forEach((foot, i) => {
      // Diagonal pairs step together.
      const ph = this.t * 10 + (i === 0 || i === 3 ? 0 : Math.PI);
      foot.position.z = FEET[i][1] + Math.sin(ph) * 0.24 * gait;
      foot.position.y = Math.max(0, Math.cos(ph)) * 0.16 * gait;
    });
  }

  timeout(): number[] {
    return this.runners.filter((r) => r.alive).map((r) => r.seat);
  }
}

export const chompChase: MinigameDef = {
  id: 'chompchase',
  name: 'Chomp Chase',
  kind: '1v3',
  song: chompTheme,
  rules: 'Monster rider: steer the chomper and lunge to gobble all three runners! Runners: dodge around the stumps until time runs out.',
  controls: 'Rider: stick to steer, A to lunge · Runners: stick to run',
  create: () => new ChompChase(),
};
