import * as THREE from 'three';
import { parrotTheme } from '../audio/songs/minigameThemes';
import { css } from '../render/palette';
import { blend, ellipsoid, lock, ripple, taper, type V3 } from '../render/sculpt';
import { DIRS, dirPressed, fall, knockOut, scorePanel, type Dir } from './common';
import { arrowSign, barrel, boards, boulder, brass, BRASS, buildSet, bumps, crate, dice, flipped, glowLight, iron, IRON, lantern, light, palm, tintArrow, water, type ArrowSign, type Stage, type Water } from './stagecraft';
import { Minigame, type MinigameDef, type MinigamePlayer } from './types';

const START_LEN = 3;
const SHOW_STEP = 0.62;
const NOTES: Record<Dir, string> = { up: 'C6', right: 'E5', down: 'G4', left: 'A5' };
const COLORS: Record<Dir, number> = { up: 0x22b866, right: 0xf0403f, down: 0x7a4cf0, left: 0xffb81c };
/** Height of the parrot's middle when it sits on its perch. */
const PERCH = 4.12;
/** Arrow rotation (in the screen plane) and which way a character turns. */
const ROT: Record<Dir, number> = { up: 0, right: -Math.PI / 2, down: Math.PI, left: Math.PI / 2 };
const FACE: Record<Dir, number> = { up: Math.PI, right: Math.PI / 2, down: 0, left: -Math.PI / 2 };

type Phase = 'show' | 'input' | 'judge';

interface Plan {
  at: number;
  dir: Dir;
}

/** Overlapping feathers in a fan, hanging down from the origin; `side` picks which way it curves. */
function wingModel(m: Stage, side: number): void {
  m.sculpt(blend(0.08, ellipsoid([side * 0.03, -0.12, 0], [0.13, 0.26, 0.25]), ellipsoid([0, 0, 0], [0.14, 0.15, 0.16])), 0xd92b4b, { cell: 0.03, min: [-0.2, -0.42, -0.28], max: [0.2, 0.18, 0.28], finish: 'fur' });
  const row = (n: number, y: number, len: number, w: number, color: number, tip: number, out: number) => {
    const end = new THREE.Color(tip);
    for (let i = 0; i < n; i++) {
      const t = i / (n - 1) - 0.5;
      const l = len * (1 - Math.abs(t) * 0.35);
      m.rough(new THREE.SphereGeometry(1, 14, 12), color, { at: [side * out, y - l * 0.42, t * 0.38 - 0.03], scale: [0.035, l * 0.5, w], rot: [-t * 0.75, 0, side * 0.08], finish: 'fur', roughness: 0.5, paint: (c, _x, fy) => void c.lerp(end, THREE.MathUtils.smoothstep(-fy, 0.35, 0.8)) });
    }
  };
  row(6, -0.22, 0.86, 0.075, 0x1f6fd6, 0x173a8c, 0.02);
  row(5, -0.16, 0.56, 0.08, 0x2fb5a0, 0x1d8f8a, 0.075);
  row(4, -0.06, 0.36, 0.085, 0xf7b52a, 0xf08a1c, 0.115);
}

/** The bosun: a round, bossy macaw with a curled crest, brow plumes and a brass whistle. */
function parrotModel(m: Stage): void {
  const body = blend(0.16, ellipsoid([0, 0, 0], [0.41, 0.54, 0.4]), ellipsoid([0, 0.63, 0.03], [0.34, 0.32, 0.33]));
  const breast = new THREE.Color(0xffb52e);
  const dark = new THREE.Color(0xa3163c);
  m.sculpt(body, 0xe23350, {
    cell: 0.032, min: [-0.46, -0.6, -0.46], max: [0.46, 1.0, 0.46], finish: 'fur',
    paint: (c, x, y, z) => {
      c.lerp(dark, THREE.MathUtils.smoothstep(-z, 0.05, 0.4) * 0.6);
      c.lerp(breast, THREE.MathUtils.smoothstep(z - Math.abs(x) * 0.8 - Math.max(0, y - 0.15) * 1.6 + Math.sin(x * 34) * Math.sin(y * 26) * 0.03, 0.1, 0.2));
    },
  });
  // Pale cheeks, wide eyes and stern brow feathers.
  for (const s of [-1, 1]) {
    m.add(new THREE.SphereGeometry(0.15, 26, 18), 0xfff1dc, { at: [s * 0.17, 0.66, 0.235], scale: [0.95, 1, 0.55], finish: 'fur' });
    m.add(new THREE.SphereGeometry(0.088, 24, 18), 0xffffff, { at: [s * 0.155, 0.71, 0.3], scale: [1, 1.1, 0.6], roughness: 0.08 });
    m.add(new THREE.SphereGeometry(0.047, 18, 14), 0x1a1226, { at: [s * 0.14, 0.71, 0.347], scale: [1, 1.1, 0.5], roughness: 0.04 });
    m.add(new THREE.SphereGeometry(0.015, 10, 8), 0xffffff, { at: [s * 0.125, 0.735, 0.372], glow: 0.6 });
    m.sculpt(lock([[s * 0.04, 0.8, 0.31], [s * 0.18, 0.86, 0.27], [s * 0.34, 0.95, 0.12]], taper(0.045)), 0x1f6fd6, { cell: 0.022, min: [s * 0.2 - 0.24, 0.72, 0], max: [s * 0.2 + 0.24, 1.04, 0.4], finish: 'fur' });
  }
  // Hooked beak.
  const upper = lock([[0, 0.68, 0.3], [0, 0.66, 0.46], [0, 0.54, 0.53], [0, 0.46, 0.49]], (t) => 0.115 * (1 - t * 0.8));
  m.sculpt(upper, 0x2b2838, { cell: 0.022, min: [-0.15, 0.4, 0.15], max: [0.15, 0.82, 0.62], roughness: 0.15 });
  m.sculpt(lock([[0, 0.55, 0.3], [0, 0.5, 0.4], [0, 0.49, 0.44]], (t) => 0.075 * (1 - t * 0.6)), 0x3a3648, { cell: 0.022, min: [-0.12, 0.38, 0.2], max: [0.12, 0.66, 0.52], roughness: 0.2 });
  // Curled crest.
  [[0xf7b52a, 0.36, 0.1], [0xe23350, 0.46, -0.03], [0x1f6fd6, 0.42, -0.16]].forEach(([c, h, z]) => m.sculpt(lock([[0, 0.86, z], [0, 0.95 + h * 0.6, z - 0.02], [0, 0.95 + h, z - 0.16], [0, 0.9 + h, z - 0.27]], taper(0.07, 0.4)), c, { cell: 0.026, min: [-0.1, 0.8, z - 0.38], max: [0.1, 1.55, z + 0.14], finish: 'fur' }));
  // Long tail and grippy feet.
  for (let i = 0; i < 5; i++) m.rough(new THREE.SphereGeometry(1, 14, 12), [0x1f6fd6, 0xe23350, 0xf7b52a, 0xe23350, 0x1f6fd6][i], { at: [(i - 2) * 0.075, -0.82 - (i === 2 ? 0.12 : 0), -0.4], scale: [0.065, 0.5 + (i === 2 ? 0.12 : 0), 0.03], rot: [0.32, 0, (i - 2) * 0.1], finish: 'fur' });
  for (const s of [-1, 1]) for (let i = 0; i < 3; i++) m.add(new THREE.CapsuleGeometry(0.032, 0.12, 5, 12), 0x5a5468, { at: [s * 0.15 + (i - 1) * 0.06, -0.53, 0.1], rot: [0.9, 0, 0], roughness: 0.4 });
  // Bosun's whistle on a cord.
  m.tube([[-0.27, 0.36, 0.2], [-0.12, 0.2, 0.39], [0, 0.14, 0.44], [0.12, 0.2, 0.39], [0.27, 0.36, 0.2]], 0.016, 0xf5ead0, {}, 6, 24);
  m.add(new THREE.CapsuleGeometry(0.035, 0.13, 6, 16), BRASS, { at: [0, 0.09, 0.46], rot: [0, 0, 1.2], ...brass });
  m.add(new THREE.SphereGeometry(0.052, 18, 14), BRASS, { at: [-0.07, 0.07, 0.465], ...brass });
}

const TEAK = [0xb06c38, 0xa66332, 0xbb7840, 0x9d5c2e];

/** The training ship: deck, bulwarks, mast and rigging, with the front rail left open. */
function shipSet(m: Stage): void {
  boards(m, { x: [-7, 7], z: [-3.5, 3.5], y: 0.01, along: 'x', width: 0.5, thick: 0.2, colors: TEAK, seed: 3, nails: 0x4a3020 });
  // Hull: painted strakes bowing outward toward the keel.
  const paint = [0xf2e2c0, 0x1f5d78, 0x1f5d78, 0x246a88, 0x8a2f34, 0x7c282e];
  paint.forEach((c, i) => {
    const y = -0.3 - i * 0.42;
    const grow = Math.sin(i * 0.5) * 0.14;
    for (const s of [-1, 1]) {
      m.add(new THREE.BoxGeometry(14.5 + grow, 0.4, 0.3), c, { at: [0, y, s * (3.5 + grow)], finish: 'wood', roughness: 0.45 });
      m.add(new THREE.BoxGeometry(0.3, 0.4, 7.2 + grow), c, { at: [s * (7.1 + grow), y, 0], finish: 'wood', roughness: 0.45 });
    }
  });
  m.add(new THREE.BoxGeometry(14.7, 0.17, 0.4), 0x7a3f22, { at: [0, -0.04, 3.6], finish: 'wood', roughness: 0.3 });
  // Portholes along the visible side.
  for (let i = 0; i < 6; i++) {
    const x = -5.75 + i * 2.3;
    m.add(new THREE.TorusGeometry(0.26, 0.055, 12, 36), BRASS, { at: [x, -0.95, 3.82], ...brass });
    m.rough(new THREE.CylinderGeometry(0.25, 0.25, 0.05, 32), 0xffd98a, { at: [x, -0.95, 3.8], rot: [Math.PI / 2, 0, 0], roughness: 0.05, glow: 0.7 });
    for (let k = 0; k < 6; k++) m.rough(new THREE.SphereGeometry(0.022, 8, 6), 0x7a5418, { at: [x + Math.cos(k * 1.047) * 0.26, -0.95 + Math.sin(k * 1.047) * 0.26, 3.875] });
  }
  // Turned balusters under a handrail, back and sides.
  const baluster = new THREE.LatheGeometry([[0.001, 0], [0.09, 0], [0.09, 0.06], [0.045, 0.12], [0.085, 0.3], [0.04, 0.52], [0.07, 0.64], [0.07, 0.7], [0.001, 0.7]].map(([x, y]) => new THREE.Vector2(x, y)), 14);
  const post = (x: number, z: number) => m.rough(baluster, 0xf0dfba, { at: [x, 0, z], finish: 'wood', roughness: 0.4 });
  for (let i = 0; i < 27; i++) post(-6.5 + i * 0.5, -3.3);
  for (const s of [-1, 1]) for (let i = 0; i < 10; i++) post(s * 6.8, -2.8 + i * 0.5);
  m.add(new THREE.BoxGeometry(14.1, 0.13, 0.28), 0x7a3f22, { at: [0, 0.76, -3.3], finish: 'wood', roughness: 0.3 });
  for (const s of [-1, 1]) {
    m.add(new THREE.BoxGeometry(0.28, 0.13, 5.3), 0x7a3f22, { at: [s * 6.8, 0.76, -0.75], finish: 'wood', roughness: 0.3 });
    for (const z of [-3.3, 1.95]) {
      m.add(new THREE.BoxGeometry(0.36, 1.15, 0.36), 0x7a3f22, { at: [s * 6.8, 0.57, z], finish: 'wood', roughness: 0.35 });
      m.put([s * 6.8, 1.15, z], 0, 1.05, () => lantern(m, 0xffb54a, BRASS));
    }
  }
  // Mast, yard and perch.
  m.add(new THREE.CylinderGeometry(0.2, 0.3, 12, 32), 0x8f5a30, { at: [0, 6, -2.85], finish: 'wood' });
  for (const y of [0.25, 0.9, 2.4, 4.4]) m.add(new THREE.TorusGeometry(0.3 - y * 0.009, 0.05, 10, 32), IRON, { at: [0, y, -2.85], rot: [Math.PI / 2, 0, 0], ...iron });
  for (let i = 0; i < 6; i++) m.add(new THREE.TorusGeometry(0.315 - i * 0.001, 0.035, 8, 30), 0xd8bd86, { at: [0, 1.25 + i * 0.068, -2.85], rot: [Math.PI / 2, 0.05, 0], finish: 'fabric' });
  m.add(new THREE.CylinderGeometry(0.075, 0.075, 2.7, 20), 0xc98a4a, { at: [0, 3.35, -2.25], rot: [0, 0, Math.PI / 2], finish: 'wood' });
  for (const s of [-1, 1]) {
    m.add(new THREE.SphereGeometry(0.125, 24, 16), BRASS, { at: [s * 1.38, 3.35, -2.25], ...brass });
    m.tube([[s * 0.95, 3.3, -2.25], [s * 0.6, 2.95, -2.45], [0, 2.7, -2.6]], 0.045, 0x8f5a30, { finish: 'wood' });
    // Shrouds with ratlines, from the rail up to the mast.
    const foot = (k: number): V3 => [s * (6.7 - k * 0.75), 0.8, -3.35];
    const head: V3 = [s * 0.25, 9.6, -2.9];
    const along = (k: number, t: number): V3 => {
      const f = foot(k);
      return [f[0] + (head[0] - f[0]) * t, f[1] + (head[1] - f[1]) * t, f[2] + (head[2] - f[2]) * t];
    };
    for (let k = 0; k < 4; k++) m.tube([along(k, 0), along(k, 0.5), along(k, 1)], 0.032, 0x5a4634, { finish: 'fabric' }, 6, 8);
    for (let i = 1; i < 17; i++) m.tube([along(0, i / 20), along(1.5, i / 20 - 0.004), along(3, i / 20)], 0.02, 0xc9ae7c, { finish: 'fabric' }, 5, 6);
    for (let k = 0; k < 4; k++) m.add(new THREE.SphereGeometry(0.09, 16, 12), 0x3a2618, { at: foot(k), scale: [1, 1.1, 0.7] });
  }
  // Striped sail, bellied out by the wind.
  const sail = new THREE.PlaneGeometry(8.4, 4.8, 190, 16);
  const p = sail.getAttribute('position');
  for (let i = 0; i < p.count; i++) {
    const [u, v] = [p.getX(i) / 4.2, p.getY(i) / 2.4];
    const foot = v < 0 ? (1 - u * u) * 0.45 * v * v : 0;
    p.setXYZ(i, p.getX(i) * (1 - Math.max(0, -v) * 0.05), p.getY(i) + foot, (1 - u * u) * (1 - v * v * 0.6) * 1.0 + Math.sin(u * 9) * 0.03);
  }
  sail.computeVertexNormals();
  const stripe = new THREE.Color(0xd23a45);
  for (const s of [0, 1]) {
    const geo = s ? flipped(sail) : sail;
    m.rough(geo, 0xf4e6c6, {
      at: [0, 7.5, -2.75 - s * 0.03], finish: 'fabric',
      paint: (c, x, y) => void ((Math.sin(x * 2.25 + Math.PI / 2) < -0.05 || y < -2.18 + (1 - (x / 4.2) ** 2) * 0.45) && c.copy(stripe)),
    });
  }
  // Cargo in the back corners.
  m.put([-5.8, 0, -2.45], 0.4, 1.05, () => barrel(m));
  m.put([-4.75, 0, -2.6], 1.2, 0.95, () => barrel(m, [0x7a4a2a, 0x85522e]));
  m.put([-5.7, 0, -1.25], 0.2, 0.85, () => crate(m));
  m.put([5.6, 0, -2.45], -0.15, 1.15, () => crate(m, 0xa56a38));
  m.put([5.65, 1.15, -2.5], 0.35, 0.75, () => crate(m, 0xc08848));
  m.put([4.45, 0, -2.55], 0.8, 0.9, () => barrel(m));
  for (const [x, z, r] of [[5.8, -1.1, 0.42], [-3.6, -2.7, 0.36]]) for (let i = 0; i < 9; i++) m.add(new THREE.TorusGeometry(r - (i % 3) * 0.085, 0.045, 8, 32), i % 2 ? 0xd8bd86 : 0xc9ab70, { at: [x, 0.05 + Math.floor(i / 3) * 0.08, z], rot: [Math.PI / 2, 0, i], finish: 'fabric' });
}

/** Palm islets and sea stacks along the horizon. */
function isletSet(m: Stage): void {
  const isle = (x: number, z: number, r: number, seed: number) =>
    m.put([x, -2.3, z], seed, 1, () => {
      const sand = new THREE.Color(0xf0d596);
      m.sculpt(ripple(ellipsoid([0, -0.2, 0], [r, r * 0.34, r * 0.8]), (a, b, c) => bumps(a * 0.9 + seed, c * 0.9) * 0.14 + Math.sin(b * 9) * 0.04), 0x4f9e42, { cell: r * 0.045, min: [-r * 1.15, -0.5, -r], max: [r * 1.15, r * 0.4, r], finish: 'foliage', paint: (c, _x, y) => void c.lerp(sand, 1 - THREE.MathUtils.smoothstep(y / r, 0.05, 0.13)) });
      const d = dice(seed);
      for (let i = 0; i < 4; i++) palm(m, d(-r * 0.45, r * 0.45), r * 0.24, d(-r * 0.25, r * 0.25), d(2.6, 4), d(-1, 1));
      m.put([r * 0.72, 0, r * 0.32], 0, 1, () => boulder(m, r * 0.17, 0xa58f84, seed));
    });
  isle(-19, -26, 6.5, 2);
  isle(22, -33, 8, 5);
  isle(4, -58, 12, 9);
  for (const [x, z, h, s] of [[-34, -44, 9, 1], [-29, -48, 6, 2], [38, -52, 11, 3]]) {
    const stack = ripple((a, y, c) => Math.max((Math.hypot(a, c * 1.2) - (2.6 - y * 0.09)) * 0.8, y - h, -y - 3), (a, y, c) => Math.sin(y * 2.2 + Math.sin(a * 1.4 + s) * 1.2) * 0.12 + bumps(a + s, c + y * 0.4) * 0.2);
    const turf = new THREE.Color(0x5aa648);
    m.sculpt(stack, 0xb8806a, { cell: 0.32, min: [-4, -3, -4], max: [4, h + 0.4, 4], at: [x, -2, z], finish: 'stone', paint: (c, _x, y) => void c.lerp(turf, THREE.MathUtils.smoothstep(y, h - 0.6, h - 0.2)) });
  }
}

/**
 * The parrot squawks a sequence of directions. Repeat it back with the stick!
 * One slip and you're overboard. The tune gets longer every round.
 */
class ParrotSays extends Minigame {
  readonly timeLimit = 75;
  private phase: Phase = 'show';
  private timer = 0;
  private seq: Dir[] = [];
  private shown = -1;
  private parrot = new THREE.Group();
  private wingL!: THREE.Group;
  private wingR!: THREE.Group;
  private bigArrow!: ArrowSign;
  private arrows = new Map<MinigamePlayer, ArrowSign>();
  private ship = new THREE.Group();
  private sea!: Water;
  private gulls: THREE.Group[] = [];
  private board!: HTMLDivElement;
  private callout!: HTMLDivElement;

  protected setup(): void {
    light(this.scene, { sky: [0x2478d6, 0xc4e8ff], clouds: 1, sun: 0xffdca8, sunPower: 3.1, from: [7, 10, 9], fill: [0xcfe4ff, 0x5a9ab0, 0.55], reach: 13, fog: [0xc4e4f6, 60, 180] });
    this.sea = water(this.scene, { y: -2.3, color: 0x2fb3c4, deep: 0x0f5f94, size: 260, swell: 0.22, around: [-6, -3, 0, 3, 6].map((x): V3 => [x, 2, 2.2]) });
    this.ship.add(buildSet('parrot:ship', shipSet));
    this.scene.add(this.ship, buildSet('parrot:isles', isletSet));
    for (const x of [-6.8, 6.8]) glowLight(this.scene, [x, 1.6, 2], 0xffb054, 5, 5);

    this.parrot.add(buildSet('parrot:bird', parrotModel));
    this.wingL = this.makeWing(-1);
    this.wingR = this.makeWing(1);
    this.parrot.scale.setScalar(1.25);
    this.parrot.position.set(0, PERCH, -2.2);
    this.scene.add(this.parrot);
    // Gulls wheeling behind the ship.
    for (let i = 0; i < 5; i++) {
      const g = new THREE.Group();
      for (const s of [-1, 1]) {
        const wing = buildSet(`parrot:gull:${s}`, (m) => {
          m.rough(new THREE.SphereGeometry(1, 14, 8), 0xf6f8fc, { at: [s * 0.42, 0, 0], scale: [0.45, 0.025, 0.13] });
          m.rough(new THREE.SphereGeometry(1, 12, 8), 0x5a6274, { at: [s * 0.85, 0, -0.04], scale: [0.17, 0.02, 0.07] });
          m.rough(new THREE.SphereGeometry(1, 14, 10), 0xffffff, { scale: [0.1, 0.09, 0.28] });
          m.rough(new THREE.ConeGeometry(0.035, 0.14, 8), 0xf5a02a, { at: [0, 0, 0.32], rot: [Math.PI / 2, 0, 0] });
        });
        g.add(wing);
      }
      this.gulls.push(g);
      this.scene.add(g);
    }
    this.bigArrow = arrowSign(0.8);
    this.bigArrow.position.set(2.2, 4.6, -2.1);
    this.bigArrow.visible = false;
    this.scene.add(this.bigArrow);

    const n = this.players.length;
    this.players.forEach((p, i) => {
      p.character.position.set((i - (n - 1) / 2) * 2.8, 0, 1.6);
      p.character.rotation.y = 0;
      const a = arrowSign(0.32);
      a.position.set(p.character.position.x, 2.4, 1.6);
      a.visible = false;
      this.scene.add(a);
      this.arrows.set(p, a);
    });

    this.camera.position.set(0, 4.2, 12);
    this.camera.lookAt(0, 2.2, 0);
    this.board = scorePanel(this.overlay);
    this.callout = document.createElement('div');
    this.callout.className = 'mg-callout';
    this.overlay.appendChild(this.callout);
    for (let i = 0; i < START_LEN - 1; i++) this.seq.push(this.game.rng.pick(DIRS));
    this.nextRound();
  }

  private makeWing(side: number): THREE.Group {
    const g = new THREE.Group();
    g.add(buildSet(`parrot:wing:${side}`, (m) => wingModel(m, side)));
    g.position.set(side * 0.37, 0.3, -0.02);
    this.parrot.add(g);
    return g;
  }

  private say(text: string): void {
    this.callout.textContent = text;
  }

  private nextRound(): void {
    this.seq.push(this.game.rng.pick(DIRS));
    this.phase = 'show';
    this.timer = -0.5;
    this.shown = -1;
    for (const p of this.alive) {
      p.data.idx = 0;
      p.data.failed = false;
      p.character.pose = 'idle';
      p.character.rotation.y = 0;
      p.character.setExpression('determined');
    }
    this.say('');
    this.renderScore();
  }

  private startInput(): void {
    this.phase = 'input';
    this.timer = 0;
    this.bigArrow.visible = false;
    this.say('Your turn!');
    // CPUs plan their whole answer now, slips included.
    for (const p of this.alive) {
      if (p.controller) continue;
      const plan: Plan[] = [];
      let at = 0.35;
      // Steady early on, shakier as the call gets long, so rounds build to a showdown.
      const slip = 0.01 + this.seq.length * 0.009;
      for (const d of this.seq) {
        at += 0.28 + this.game.rng.next() * 0.25;
        const wrong = this.game.rng.next() < slip;
        plan.push({ at, dir: wrong ? DIRS[(DIRS.indexOf(d) + 1 + this.game.rng.int(0, 2)) % 4] : d });
      }
      p.data.plan = plan;
    }
  }

  private get window(): number {
    return 1.6 + this.seq.length * 0.62;
  }

  private renderScore(): void {
    const len = this.seq.length;
    this.board.innerHTML = this.players
      .map((p) => {
        const c = css(p.character.def.colors.accent);
        if (!p.alive) return `<span style="color:${c};opacity:.4">✕</span>`;
        const idx = this.phase === 'input' || this.phase === 'judge' ? (p.data.idx as number) : 0;
        const dots = p.data.failed ? '✕' : '●'.repeat(idx) + '○'.repeat(Math.max(0, len - idx));
        return `<span style="color:${c};font-size:18px">${dots}</span>`;
      })
      .join('');
  }

  private enter(p: MinigamePlayer, d: Dir): void {
    const idx = p.data.idx as number;
    const ok = this.seq[idx] === d;
    const arrow = this.arrows.get(p)!;
    arrow.visible = true;
    arrow.rotation.z = ROT[d];
    tintArrow(arrow, ok ? COLORS[d] : 0x4a4652);
    arrow.userData.life = 0.35;
    p.character.rotation.y = FACE[d];
    if (!ok) {
      p.data.failed = true;
      p.character.pose = 'sulk';
      p.character.setExpression('sad');
      this.game.audio.play('back');
    } else {
      p.data.idx = idx + 1;
      this.game.audio.note('square', NOTES[d], 0.08, 0.12);
      if (idx + 1 === this.seq.length) {
        p.character.pose = 'cheer';
        p.character.setExpression('happy');
        p.character.rotation.y = 0;
      }
    }
  }

  play(dt: number): void {
    this.timer += dt;
    if (this.phase === 'show') {
      const step = Math.floor(this.timer / SHOW_STEP);
      if (step >= this.seq.length) return this.startInput();
      if (step >= 0 && step !== this.shown) {
        this.shown = step;
        if (step === 0) this.say('Watch the parrot!');
        const d = this.seq[step];
        this.bigArrow.visible = true;
        this.bigArrow.rotation.z = ROT[d];
        tintArrow(this.bigArrow, COLORS[d]);
        this.bigArrow.scale.setScalar(1.3);
        this.game.audio.note('pulse', NOTES[d], 0.18, 0.22);
      }
      // Blank the arrow between steps so repeats read as two.
      if (step >= 0) this.bigArrow.visible = this.timer - step * SHOW_STEP < SHOW_STEP * 0.75;
      return;
    }

    if (this.phase === 'input') {
      const len = this.seq.length;
      for (const p of this.alive) {
        if (p.data.failed || (p.data.idx as number) >= len) continue;
        let d: Dir | null = null;
        if (p.controller) d = dirPressed(p);
        else {
          const next = (p.data.plan as Plan[])[p.data.idx as number];
          if (this.timer >= next.at) d = next.dir;
        }
        if (d) this.enter(p, d);
      }
      this.renderScore();
      const done = this.alive.every((p) => p.data.failed || (p.data.idx as number) >= len);
      if (done || this.timer >= this.window) this.judge();
      return;
    }

    if (this.timer > 1.6) {
      if (this.alive.length <= 1 || this.seq.length >= 12) this.finish(this.alive);
      else this.nextRound();
    }
  }

  private judge(): void {
    this.phase = 'judge';
    this.timer = 0;
    const len = this.seq.length;
    const losers = this.alive.filter((p) => p.data.failed || (p.data.idx as number) < len);
    if (losers.length === this.alive.length) {
      this.say('Everybody slipped! Again!');
      return;
    }
    if (losers.length === 0) this.say('Squawk! Not bad!');
    else this.say(`${losers.map((p) => p.character.def.name).join(' & ')} overboard!`);
    for (const p of losers) {
      // Over the nearest rail and out of sight, rather than down through the deck.
      const side = p.character.position.x < 0 || (p.character.position.x === 0 && p.seat % 2 === 0) ? -1 : 1;
      knockOut(p, new THREE.Vector3(side * 7, 3, 1));
      this.arrows.get(p)!.visible = false;
    }
    if (losers.length) this.game.audio.play('boom');
    this.renderScore();
  }

  animate(dt: number): void {
    super.animate(dt);
    for (const p of this.players) if (!p.alive) fall(p, dt, -8);
    for (const a of this.arrows.values()) {
      a.userData.life = ((a.userData.life as number | undefined) ?? 0) - dt;
      if ((a.userData.life as number) < 0) a.visible = false;
    }
    this.bigArrow.scale.lerp(new THREE.Vector3(1, 1, 1), Math.min(1, dt * 10));
    // Flap toward the direction being called.
    const d = this.phase === 'show' && this.shown >= 0 ? this.seq[this.shown] : null;
    const flap = Math.sin(this.t * 20) * 0.2;
    this.wingL.rotation.z = d === 'left' || d === 'up' ? -2.4 + flap : -0.1;
    this.wingR.rotation.z = d === 'right' || d === 'up' ? 2.4 - flap : 0.1;
    this.parrot.rotation.x = d === 'down' ? 0.4 : 0;
    this.parrot.position.y = PERCH + Math.abs(Math.sin(this.t * 3)) * 0.05;
    this.sea.update(dt);
    this.gulls.forEach((g, i) => {
      const a = this.t * (0.16 + i * 0.02) + i * 1.4;
      g.position.set(Math.cos(a) * (9 + i * 2), 6.2 + i * 0.7 + Math.sin(this.t * 0.8 + i) * 0.3, -16 + Math.sin(a) * 6);
      g.rotation.y = -a;
      g.children.forEach((w, k) => (w.rotation.z = (k ? 1 : -1) * (0.15 + Math.sin(this.t * 5 + i * 2) * 0.4)));
    });
  }

  protected finish(winners: MinigamePlayer[]): void {
    this.callout.textContent = '';
    super.finish(winners);
  }

  timeout(): number[] {
    this.callout.textContent = '';
    return this.alive.map((p) => p.seat);
  }
}

export const parrotSays: MinigameDef = {
  id: 'parrotsays',
  name: 'Parrot Says',
  kind: 'ffa',
  duel: true,
  song: parrotTheme,
  rules: 'Watch the parrot point out a sequence, then repeat it with the stick. One slip and you walk the plank! Last one standing wins.',
  controls: 'Stick / d-pad: repeat the arrows',
  create: () => new ParrotSays(),
};
