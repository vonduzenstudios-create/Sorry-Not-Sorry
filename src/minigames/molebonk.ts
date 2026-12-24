import * as THREE from 'three';
import { moleTheme } from '../audio/songs/skyMoleThemes';
import { css } from '../render/palette';
import { ball, blend, block, carve, ellipsoid, limb, ringY, ripple, type V3 } from '../render/sculpt';
import { face, moveAnim, scorePanel, separate, stick, topScorers } from './common';
import { boulder, brass, BRASS, buildSet, bumps, Bursts, bush, crate, dice, flower, grass, iron, IRON, light, Motes, scatter, terrain, type Spot, type Stage } from './stagecraft';
import { Minigame, type MinigameDef, type MinigamePlayer } from './types';

const COLS = 4;
const ROWS = 3;
const GAP = 2.6;
const HALF_W = 6.4;
const HALF_D = 4.6;
const SPEED = 5.5;
/** How far in front of a player the mallet lands. */
const REACH = 0.95;
const HIT = 0.85;
const COOLDOWN = 0.35;
/** Popped-up height and hidden depth of whatever is in a hole. */
const UP_Y = 0.15;
const DOWN_Y = -1.1;

type Popper = 'mole' | 'gold' | 'bomb';

interface Hole {
  pos: THREE.Vector3;
  mole: THREE.Group;
  gold: THREE.Group;
  bomb: THREE.Group;
  kind: Popper | null;
  /** Seconds left before it ducks back down. */
  up: number;
  /** 0 hidden .. 1 fully up (animation only reads it). */
  rise: number;
  /** Seconds since it popped up, so CPUs don't react instantly. */
  age: number;
  /** Squash after a bonk. */
  squash: number;
}

/** Where the burrows are, for cutting them out of the lawn. */
const BURROWS: [number, number][] = Array.from({ length: COLS * ROWS }, (_, i) => [((i % COLS) - (COLS - 1) / 2) * GAP, (Math.floor(i / COLS) - (ROWS - 1) / 2) * GAP]);

const holder = (mesh: THREE.Mesh): THREE.Group => new THREE.Group().add(mesh);

/** Heap of loose soil around a real pit. */
function burrow(m: Stage): void {
  const r = dice(3);
  const heap = blend(0.12, ripple(ringY([0, 0.02, 0], 0.72, 0.17), (x, _y, z) => Math.sin(Math.atan2(z, x) * 7) * 0.03 + bumps(x * 6, z * 6) * 0.025), ...Array.from({ length: 9 }, (_, i) => ball(Math.cos(i * 0.7) * r(0.7, 0.86), r(0.06, 0.14), Math.sin(i * 0.7) * r(0.7, 0.86), r(0.1, 0.17))));
  const dry = new THREE.Color(0xa8713f);
  m.sculpt(heap, 0x6a3f22, { cell: 0.055, min: [-1.1, -0.2, -1.1], max: [1.1, 0.36, 1.1], finish: 'earth', paint: (c, _x, y) => void c.lerp(dry, THREE.MathUtils.smoothstep(y, 0.08, 0.28)) });
  const dark = new THREE.Color(0x120a08);
  m.rough(new THREE.LatheGeometry([[0.01, -1.9], [0.5, -1.8], [0.56, -0.9], [0.62, 0.02], [0.75, 0.06]].map(([x, y]) => new THREE.Vector2(x, y)).reverse(), 32), 0x5a3520, { finish: 'earth', paint: (c, _x, y) => void c.lerp(dark, THREE.MathUtils.smoothstep(-y, 0.05, 0.75)) });
  for (let i = 0; i < 12; i++) {
    const a = r(0, 6.28);
    const d = r(0.92, 1.25);
    m.rough(new THREE.IcosahedronGeometry(r(0.03, 0.07), 1), i % 3 ? 0x7a4a28 : 0x9a9088, { at: [Math.cos(a) * d, 0.03, Math.sin(a) * d], finish: 'earth' });
  }
  for (let i = 0; i < 6; i++) m.put([Math.cos(i * 1.1) * 0.98, 0, Math.sin(i * 1.1) * 0.98], i, 1, () => grass(m, 0.2));
}

/** A round star-nosed digger in a miner's helmet; the prize one is solid gold. */
function moleModel(m: Stage, gold: boolean): void {
  const fur = gold ? 0xffb81e : 0x6e4428;
  const coat = gold ? ({ metalness: 0.75, roughness: 0.2, glow: 0.22 } as const) : ({ finish: 'fur' } as const);
  const belly = new THREE.Color(gold ? 0xffe08a : 0xb98a5c);
  const body = blend(0.14, ellipsoid([0, 0.2, 0], [0.46, 0.55, 0.42]), ellipsoid([0, 0.74, 0.03], [0.38, 0.35, 0.36]), ellipsoid([0, 0.66, 0.34], [0.19, 0.15, 0.2]));
  m.sculpt(body, fur, { cell: 0.035, min: [-0.5, -0.36, -0.46], max: [0.5, 1.12, 0.58], ...coat, paint: (c, x, y, z) => void c.lerp(belly, THREE.MathUtils.smoothstep(z - Math.abs(x) * 0.6 - Math.abs(y - 0.25) * 0.35, 0.12, 0.26) * (y < 0.56 ? 1 : 0)) });
  // Fleshy star around the nose.
  const pink = gold ? 0xff9a2a : 0xf0708c;
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2;
    m.add(new THREE.CapsuleGeometry(0.03, 0.09, 5, 12), pink, { at: [Math.cos(a) * 0.09, 0.68 + Math.sin(a) * 0.09, 0.545], rot: [0.25 * Math.sin(a), -0.25 * Math.cos(a), a - Math.PI / 2], roughness: 0.3 });
  }
  m.add(new THREE.SphereGeometry(0.066, 18, 14), gold ? 0xd9541c : 0xd4405f, { at: [0, 0.68, 0.565], roughness: 0.12 });
  // Buck teeth and beady, eager eyes.
  for (const s of [-1, 1]) {
    m.add(new THREE.BoxGeometry(0.058, 0.09, 0.03), 0xfff8e8, { at: [s * 0.031, 0.52, 0.47], roughness: 0.2 });
    m.add(new THREE.SphereGeometry(0.085, 22, 16), 0xffffff, { at: [s * 0.155, 0.865, 0.3], scale: [1, 1.15, 0.7], roughness: 0.1 });
    m.add(new THREE.SphereGeometry(0.05, 18, 14), 0x1c1422, { at: [s * 0.145, 0.865, 0.352], scale: [1, 1.15, 0.6], roughness: 0.05 });
    m.add(new THREE.SphereGeometry(0.016, 10, 8), 0xffffff, { at: [s * 0.13, 0.893, 0.383], glow: 0.6 });
    // Spade paws resting on the rim, with ivory claws.
    const paw = blend(0.05, limb([s * 0.36, 0.42, 0.12], [s * 0.42, 0.24, 0.36], 0.11, 0.1), ellipsoid([s * 0.42, 0.18, 0.44], [0.15, 0.075, 0.13]));
    m.sculpt(paw, pink, { cell: 0.03, min: [s * 0.4 - 0.24, 0.04, 0], max: [s * 0.4 + 0.24, 0.56, 0.62], roughness: 0.4 });
    for (let i = 0; i < 4; i++) m.add(new THREE.ConeGeometry(0.028, 0.13, 10), 0xf4e6c8, { at: [s * 0.42 + (i - 1.5) * 0.068, 0.165, 0.59], rot: [Math.PI / 2 + 0.25, 0, 0], roughness: 0.25 });
  }
  // Helmet with a head lamp.
  const shell = gold ? 0xe03a4a : 0xe8a01c;
  m.add(new THREE.SphereGeometry(0.4, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2), shell, { at: [0, 0.94, -0.02], rot: [-0.12, 0, 0], scale: [1, 0.72, 1], roughness: 0.18 });
  m.add(new THREE.CylinderGeometry(0.47, 0.48, 0.045, 36), shell, { at: [0, 0.95, 0], rot: [-0.12, 0, 0], roughness: 0.18 });
  m.add(new THREE.BoxGeometry(0.09, 0.06, 0.62), new THREE.Color(shell).multiplyScalar(0.7).getHex(), { at: [0, 1.215, -0.03], rot: [-0.12, 0, 0], roughness: 0.2 });
  m.add(new THREE.CylinderGeometry(0.11, 0.09, 0.09, 24), 0x4a4d5a, { at: [0, 1.1, 0.35], rot: [Math.PI / 2 - 0.2, 0, 0], ...iron });
  m.add(new THREE.SphereGeometry(0.085, 20, 14), 0xfff0b0, { at: [0, 1.105, 0.385], scale: [1, 1, 0.5], glow: 1.8 });
}

/** Leaning back out of the hole, so the high camera sees its face. */
const tilted = (m: Stage, gold: boolean) => m.put([0, 0.02, -0.02], [-0.62, 0, 0], 1.08, () => moleModel(m, gold));

function makeBomb(): THREE.Group {
  const g = holder(
    buildSet('mole:bomb', (m) => {
      m.add(new THREE.SphereGeometry(0.48, 40, 28), 0x20222e, { at: [0, 0.5, 0], metalness: 0.35, roughness: 0.22 });
      const red = new THREE.Color(0xe02c2c);
      m.rough(new THREE.CylinderGeometry(0.487, 0.487, 0.17, 48, 1, true), 0xffd23f, { at: [0, 0.5, 0], roughness: 0.35, paint: (c, x, y, z) => void (Math.sin(Math.atan2(z, x) * 9 + y * 6) > 0 && c.copy(red)) });
      for (const y of [-0.1, 0.1]) m.add(new THREE.TorusGeometry(0.478, 0.02, 8, 40), BRASS, { at: [0, 0.5 + y, 0], rot: [Math.PI / 2, 0, 0], ...brass });
      m.add(new THREE.CylinderGeometry(0.15, 0.18, 0.15, 24), BRASS, { at: [0, 1.0, 0], ...brass });
      m.tube([[0, 1.05, 0], [0.02, 1.18, 0.02], [0.1, 1.26, 0.03], [0.12, 1.34, 0]], 0.032, 0xd8bf8a, { finish: 'fabric' });
    }),
  );
  const spark = buildSet('mole:spark', (m) => {
    m.rough(new THREE.IcosahedronGeometry(0.07, 1), 0xfff0a0, { glow: 3 });
    for (let i = 0; i < 9; i++) m.rough(new THREE.ConeGeometry(0.03, 0.18, 5), i % 2 ? 0xff7a1c : 0xffc62e, { at: [Math.cos(i * 2.4) * 0.09, Math.sin(i * 1.7) * 0.09, Math.sin(i * 2.4) * 0.09], rot: [i * 1.3, 0, i * 2.4], glow: 2.4 });
  });
  spark.castShadow = false;
  spark.position.set(0.12, 1.37, 0);
  spark.name = 'spark';
  g.add(spark);
  return g;
}

/** A turned oak mallet in the right hand; its head sits at the end of the arm. */
function makeMallet(color: number): THREE.Group {
  return holder(
    buildSet(`mole:mallet:${color}`, (m) => {
      m.add(new THREE.CylinderGeometry(0.042, 0.055, 0.85, 16), 0xb97a44, { at: [0, -0.42, 0.4], rot: [Math.PI / 2, 0, 0], finish: 'wood' });
      m.add(new THREE.CylinderGeometry(0.062, 0.062, 0.24, 18), new THREE.Color(color).multiplyScalar(0.6).getHex(), { at: [0, -0.42, 0.1], rot: [Math.PI / 2, 0, 0], finish: 'fabric' });
      m.add(new THREE.CylinderGeometry(0.21, 0.21, 0.36, 32), 0x9a5c30, { at: [0, -0.42, 0.85], rot: [0, 0, Math.PI / 2], finish: 'wood' });
      for (const s of [-1, 1]) {
        m.add(new THREE.CylinderGeometry(0.245, 0.235, 0.14, 32), color, { at: [s * 0.22, -0.42, 0.85], rot: [0, 0, -s * (Math.PI / 2)], roughness: 0.22 });
        m.add(new THREE.TorusGeometry(0.218, 0.025, 10, 36), BRASS, { at: [s * 0.13, -0.42, 0.85], rot: [0, Math.PI / 2, 0], ...brass });
      }
    }),
  );
}

/** Lawn with mown stripes and holes cut for the burrows, soil beds beyond the fence. */
function lawn(m: Stage): void {
  const inBed = (x: number, z: number) => Math.max(...BEDS.map(([bx, bz, w, d]) => Math.min(w / 2 - Math.abs(x - bx), d / 2 - Math.abs(z - bz)))) + bumps(x * 2, z * 2) * 0.12;
  const height = (x: number, z: number) => {
    const out = Math.max(Math.abs(x) - HALF_W - 0.6, Math.abs(z) - HALF_D - 0.6, 0);
    const bed = inBed(x, z);
    return bumps(x * 0.6, z * 0.6) * Math.min(0.3, out * 0.08) + (bed > 0 ? Math.min(0.16, bed * 0.5) + Math.cos(x * 7) * 0.05 * Math.min(1, bed * 2) : 0);
  };
  const geo = terrain(50, 32, 0.24, height);
  const idx = geo.index!;
  const pos = geo.getAttribute('position');
  const keep: number[] = [];
  for (let i = 0; i < idx.count; i += 3) {
    const t = [idx.getX(i), idx.getX(i + 1), idx.getX(i + 2)];
    const cx = t.reduce((s, v) => s + pos.getX(v), 0) / 3;
    const cz = t.reduce((s, v) => s + pos.getZ(v), 0) / 3;
    if (!BURROWS.some(([x, z]) => Math.hypot(x - cx, z - cz) < 0.7)) keep.push(...t);
  }
  geo.setIndex(keep);
  const soil = new THREE.Color(0x5a3620);
  const dry = new THREE.Color(0x98a044);
  const lush = new THREE.Color(0x3f7d34);
  m.rough(geo, 0x5c9640, {
    finish: 'foliage',
    paint: (c, x, _y, z) => {
      const inside = Math.abs(x) < HALF_W + 0.55 && Math.abs(z) < HALF_D + 0.55;
      if (inside) c.lerp(Math.sin((x + z * 0.25) * 2.4) > 0 ? lush : c, 0.5);
      else c.lerp(bumps(x * 0.7, z * 0.7) > 0 ? lush : dry, Math.abs(bumps(x * 0.7, z * 0.7)) * 0.5);
      c.lerp(soil, THREE.MathUtils.smoothstep(inBed(x, z), -0.1, 0.1));
      // Trampled earth around each burrow.
      const near = Math.min(...BURROWS.map(([bx, bz]) => Math.hypot(x - bx, z - bz)));
      c.lerp(soil, (1 - THREE.MathUtils.smoothstep(near + bumps(x * 4, z * 4) * 0.12, 0.85, 1.2)) * 0.7);
    },
  });
}

/** Vegetable beds: center x, z, width, depth. */
const BEDS: [number, number, number, number][] = [
  [-10.6, -1.6, 4.6, 5.4],
  [10.6, -1.6, 4.6, 5.4],
  [0.4, -7.9, 9.6, 2.6],
];

function gardenSet(m: Stage): void {
  lawn(m);
  // Picket fence on three sides, with turned posts.
  const picket = (x: number, z: number, turn: number, i: number) => {
    const s = new THREE.Shape();
    s.moveTo(-0.13, 0);
    s.lineTo(0.13, 0);
    s.lineTo(0.13, 0.78);
    s.quadraticCurveTo(0.13, 0.92, 0, 1.02);
    s.quadraticCurveTo(-0.13, 0.92, -0.13, 0.78);
    const geo = new THREE.ExtrudeGeometry(s, { depth: 0.05, bevelEnabled: true, bevelSize: 0.015, bevelThickness: 0.015, bevelSegments: 2, curveSegments: 6 });
    m.rough(geo, i % 5 === 2 ? 0xe6d8bc : 0xf6ecd6, { at: [x, 0.02, z], rot: [Math.sin(i * 3.7) * 0.03, turn, Math.sin(i * 5.1) * 0.03], finish: 'wood', grain: 'y' });
  };
  const [fx, fz] = [HALF_W + 0.75, HALF_D + 0.7];
  for (let i = 0; i < 36; i++) picket(-fx + 0.25 + (i / 35) * (fx * 2 - 0.5), -fz, 0, i);
  for (const s of [-1, 1]) for (let i = 0; i < 24; i++) picket(s * fx, -fz + 0.25 + (i / 23) * (fz * 2 - 0.3), Math.PI / 2, i + s);
  for (const y of [0.32, 0.7]) {
    m.add(new THREE.BoxGeometry(fx * 2, 0.11, 0.06), 0xe9dcc0, { at: [0, y, -fz - 0.05], finish: 'wood' });
    for (const s of [-1, 1]) m.add(new THREE.BoxGeometry(0.06, 0.11, fz * 2), 0xe9dcc0, { at: [s * (fx + 0.05), y, 0], finish: 'wood' });
  }
  for (const [x, z] of [[-fx, -fz], [fx, -fz], [-fx, fz], [fx, fz]]) {
    m.add(new THREE.BoxGeometry(0.24, 1.2, 0.24), 0xf6ecd6, { at: [x, 0.6, z], finish: 'wood' });
    m.add(new THREE.SphereGeometry(0.17, 24, 16), 0xd9493a, { at: [x, 1.3, z], roughness: 0.25 });
  }

  m.put([-6.4, 0, -7.3], 0.2, 0.95, () => scarecrow(m));
  m.put([9.6, 0, -8.8], -0.35, 1, () => shed(m));
  m.put([-11.4, 0, 3.1], 0.7, 1, () => wheelbarrow(m));
  m.put([9.5, 0, 3.4], -0.6, 1.15, () => wateringCan(m));
  m.put([10.9, 0, 4.6], 0.4, 0.95, () => crate(m));
  for (let i = 0; i < 4; i++) m.put([-12.6 + i * 0.1, 0, -6.5 - i * 1.4], i * 1.7, 1, () => bush(m, 3 + (i % 2), 2 + (i % 3) * 0.4, 2.2, 0x2f7a35, i, 0.13));
  for (let i = 0; i < 9; i++) m.put([-14 + i * 3.5, 0, -11.6 - (i % 2) * 0.6], i, 1, () => bush(m, 4.2, 2.4 + (i % 3) * 0.5, 2.6, i % 2 ? 0x347f38 : 0x2a6f3c, i + 3, 0.15));
  m.put([-8.6, 0, 5.2], 0.4, 1, () => boulder(m, 0.5, 0xa39c94, 2, 0x5b9a3a));
  m.put([8.7, 0, 6], 1.4, 1, () => boulder(m, 0.36, 0x9a948e, 5));
}

function scarecrow(m: Stage): void {
  m.add(new THREE.CylinderGeometry(0.07, 0.08, 2.4, 14), 0x7a4e2c, { at: [0, 1.2, 0], finish: 'wood' });
  m.add(new THREE.CylinderGeometry(0.055, 0.055, 2.3, 14), 0x7a4e2c, { at: [0, 1.55, 0], rot: [0, 0, Math.PI / 2 + 0.06], finish: 'wood' });
  const shirt = blend(0.12, ellipsoid([0, 1.35, 0], [0.42, 0.5, 0.26]), limb([-0.25, 1.6, 0], [-0.9, 1.56, 0], 0.17, 0.2), limb([0.25, 1.6, 0], [0.9, 1.52, 0], 0.17, 0.2));
  const line = new THREE.Color(0xf4e2b8);
  m.sculpt(shirt, 0xc43c34, { cell: 0.05, min: [-1.12, 0.8, -0.32], max: [1.12, 1.9, 0.32], finish: 'fabric', paint: (c, x, y) => void ((Math.sin(x * 21) > 0.82 || Math.sin(y * 21) > 0.82) && c.lerp(line, 0.75)) });
  m.add(new THREE.SphereGeometry(0.34, 30, 22), 0xe2bb78, { at: [0, 2.12, 0], scale: [1, 1.05, 0.95], finish: 'fabric' });
  for (const s of [-1, 1]) {
    m.add(new THREE.CylinderGeometry(0.06, 0.06, 0.03, 18), 0x2a2036, { at: [s * 0.12, 2.18, 0.3], rot: [Math.PI / 2, 0, 0], roughness: 0.2 });
    for (let i = 0; i < 9; i++) m.rough(new THREE.ConeGeometry(0.03, 0.4, 5), i % 2 ? 0xe9c052 : 0xd19f36, { at: [s * (1.12 + (i % 3) * 0.05), 1.55 + (i - 4) * 0.03, Math.sin(i * 2) * 0.1], rot: [0, 0, s * (-Math.PI / 2 + (i - 4) * 0.12)] });
  }
  m.tube([[-0.14, 1.99, 0.3], [0, 1.94, 0.33], [0.14, 1.99, 0.3]], 0.016, 0x5a3420);
  m.add(new THREE.ConeGeometry(0.05, 0.2, 14), 0xf0801c, { at: [0, 2.09, 0.42], rot: [Math.PI / 2, 0, 0] });
  m.add(new THREE.CylinderGeometry(0.62, 0.66, 0.05, 36), 0xd9ac4a, { at: [0, 2.36, 0], rot: [0.08, 0, 0.06], finish: 'fabric' });
  m.add(new THREE.CylinderGeometry(0.24, 0.35, 0.34, 28), 0xd9ac4a, { at: [0.01, 2.53, 0], rot: [0.08, 0, 0.06], finish: 'fabric' });
  m.add(new THREE.CylinderGeometry(0.352, 0.36, 0.09, 28), 0x3c5bb0, { at: [0, 2.42, 0], rot: [0.08, 0, 0.06], finish: 'fabric' });
}

/** Small glasshouse on a brick footing. */
function shed(m: Stage): void {
  for (let row = 0; row < 3; row++) for (let i = 0; i < 9; i++) for (const s of [-1, 1]) m.rough(new THREE.BoxGeometry(0.4, 0.17, 0.2), [0xb5583c, 0xa34a34, 0xc46a48][(i * 2 + row) % 3], { at: [-1.75 + i * 0.44 + (row % 2) * 0.1, 0.1 + row * 0.19, s * 1.3], finish: 'stone' });
  for (let row = 0; row < 3; row++) for (let i = 0; i < 6; i++) for (const s of [-1, 1]) m.rough(new THREE.BoxGeometry(0.2, 0.17, 0.4), [0xb5583c, 0xa34a34, 0xc46a48][(i + row) % 3], { at: [s * 1.95, 0.1 + row * 0.19, -1.1 + i * 0.44], finish: 'stone' });
  const frame = 0xf2f4ee;
  const bar = (a: V3, b: V3, t = 0.055) => {
    const [p, q] = [new THREE.Vector3(...a), new THREE.Vector3(...b)];
    const d = q.clone().sub(p);
    const e = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize()));
    m.rough(new THREE.BoxGeometry(t, d.length(), t), frame, { at: p.add(q).multiplyScalar(0.5).toArray() as V3, rot: [e.x, e.y, e.z], roughness: 0.3 });
  };
  const glass = { roughness: 0.04, metalness: 0.1 } as const;
  for (const s of [-1, 1]) {
    m.rough(new THREE.BoxGeometry(3.8, 1.3, 0.03), 0x9fd4d2, { at: [0, 1.25, s * 1.3], ...glass });
    m.rough(new THREE.BoxGeometry(0.03, 1.3, 2.5), 0x9fd4d2, { at: [s * 1.95, 1.25, 0], ...glass });
    m.rough(new THREE.BoxGeometry(3.95, 0.03, 1.72), 0xa9dcda, { at: [0, 2.38, s * 0.67], rot: [s * 0.7, 0, 0], ...glass });
    for (let i = 0; i <= 6; i++) {
      const x = -1.95 + i * 0.65;
      bar([x, 0.6, s * 1.32], [x, 1.9, s * 1.32]);
      bar([x, 1.88, s * 1.34], [x, 2.96, 0]);
    }
    for (let i = 0; i <= 4; i++) bar([s * 1.96, 0.6, -1.3 + i * 0.65], [s * 1.96, 1.9 + (1 - Math.abs(i - 2) / 2) * 1.02, -1.3 + i * 0.65]);
    for (const y of [0.62, 1.25, 1.88]) {
      bar([-1.97, y, s * 1.32], [1.97, y, s * 1.32]);
      bar([s * 1.96, y, -1.32], [s * 1.96, y, 1.32]);
    }
  }
  bar([-2.02, 2.97, 0], [2.02, 2.97, 0], 0.1);
}

function wheelbarrow(m: Stage): void {
  const tub = carve(0.05, block([0, 0.75, 0], [0.85, 0.34, 0.55], 0.12), block([0, 0.98, 0], [0.75, 0.42, 0.45], 0.1));
  m.sculpt(tub, 0x2f7d74, { cell: 0.05, min: [-0.9, 0.38, -0.6], max: [0.9, 1.12, 0.6], roughness: 0.35, metalness: 0.2 });
  const r = dice(6);
  for (let i = 0; i < 9; i++) m.add(new THREE.SphereGeometry(0.17, 20, 14), [0xd93a2c, 0xe8622a, 0xc92f3d][i % 3], { at: [r(-0.55, 0.55), r(0.98, 1.12), r(-0.28, 0.28)], roughness: 0.15 });
  for (const s of [-1, 1]) {
    m.add(new THREE.CylinderGeometry(0.045, 0.045, 2.5, 12), 0xa86b3c, { at: [0.35, 0.48, s * 0.42], rot: [0, s * 0.08, Math.PI / 2 - 0.1], finish: 'wood' });
    m.add(new THREE.CylinderGeometry(0.035, 0.035, 0.5, 12), IRON, { at: [0.6, 0.24, s * 0.42], ...iron });
  }
  m.add(new THREE.TorusGeometry(0.25, 0.075, 12, 30), 0x2a2a33, { at: [-1.05, 0.3, 0], roughness: 0.8 });
  m.add(new THREE.CylinderGeometry(0.18, 0.18, 0.06, 24), 0xd93a2c, { at: [-1.05, 0.3, 0], rot: [Math.PI / 2, 0, 0], roughness: 0.3 });
}

function wateringCan(m: Stage): void {
  const tin = { metalness: 0.35, roughness: 0.28 } as const;
  m.add(new THREE.CylinderGeometry(0.42, 0.5, 0.8, 36), 0x2e86c8, { at: [0, 0.4, 0], ...tin });
  for (const y of [0.12, 0.68]) m.add(new THREE.TorusGeometry(y < 0.4 ? 0.49 : 0.435, 0.025, 8, 36), 0x1f5f96, { at: [0, y, 0], rot: [Math.PI / 2, 0, 0], ...tin });
  m.tube([[0.4, 0.2, 0], [0.75, 0.42, 0], [1.05, 0.92, 0]], 0.075, 0x2e86c8, tin, 14);
  m.add(new THREE.CylinderGeometry(0.2, 0.08, 0.16, 26), BRASS, { at: [1.1, 0.99, 0], rot: [0, 0, -0.55], ...brass });
  m.tube([[-0.42, 0.25, 0], [-0.85, 0.5, 0], [-0.6, 0.98, 0], [-0.1, 1.12, 0], [0.32, 0.8, 0]], 0.045, 0x1f5f96, tin, 10);
}

function cabbage(m: Stage): void {
  m.add(new THREE.SphereGeometry(0.24, 24, 18), 0xa8d86a, { at: [0, 0.24, 0], finish: 'foliage' });
  for (let i = 0; i < 9; i++) {
    const a = i * 2.4;
    const out = 0.17 + (i / 9) * 0.17;
    m.rough(new THREE.SphereGeometry(0.24, 14, 10, 0, Math.PI), i % 2 ? 0x5fae48 : 0x7cc455, { at: [Math.cos(a) * out, 0.2 - i * 0.008, Math.sin(a) * out], rot: [0, Math.PI / 2 - a, 0], scale: [1, 0.95, 0.35], finish: 'foliage' });
  }
}

function carrot(m: Stage): void {
  m.add(new THREE.ConeGeometry(0.12, 0.4, 20), 0xf07a1c, { at: [0, 0, 0], rot: [Math.PI, 0, 0] });
  for (let i = 0; i < 7; i++) {
    const a = i * 2.4;
    m.rough(new THREE.ConeGeometry(0.045, 0.5, 5), i % 2 ? 0x4fa83c : 0x3a8c34, { at: [Math.cos(a) * 0.1, 0.38, Math.sin(a) * 0.1], rot: [Math.sin(a) * 0.42, 0, -Math.cos(a) * 0.42] });
  }
}

function sunflower(m: Stage): void {
  m.tube([[0, 0, 0], [0.04, 0.7, 0], [0, 1.45, 0.06]], 0.04, 0x4c9a36);
  for (const s of [-1, 1]) m.rough(new THREE.SphereGeometry(0.22, 12, 8), 0x4c9a36, { at: [s * 0.22, 0.65 + s * 0.12, 0], scale: [1, 0.12, 0.55], rot: [0, 0, s * 0.5], finish: 'foliage' });
  m.put([0, 1.5, 0.08], [0.35, 0, 0], 1, () => {
    for (let i = 0; i < 26; i++) {
      const a = (i / 13) * Math.PI * 2 + (i > 12 ? 0.24 : 0);
      m.rough(new THREE.SphereGeometry(0.12, 8, 6), i > 12 ? 0xffc21c : 0xf5a10f, { at: [Math.cos(a) * 0.27, Math.sin(a) * 0.27, i > 12 ? 0.03 : 0], scale: [1.25, 0.45, 0.16], rot: [0, 0, a] });
    }
    m.add(new THREE.SphereGeometry(0.19, 24, 16), 0x5a3018, { at: [0, 0, 0.03], scale: [1, 1, 0.4], finish: 'earth' });
  });
}

/** Everything that grows, as a few instanced draws. */
function gardenPlants(): THREE.InstancedMesh[] {
  const r = dice(21);
  const tufts: Spot[] = [];
  while (tufts.length < 230) {
    const [x, z] = [r(-16, 16), r(-10.5, 7)];
    const inside = Math.abs(x) < HALF_W + 0.5 && Math.abs(z) < HALF_D + 0.5;
    // Keep the lawn clear; let it grow long along the fence and outside.
    if (inside || BEDS.some(([bx, bz, w, d]) => Math.abs(x - bx) < w / 2 && Math.abs(z - bz) < d / 2)) continue;
    tufts.push({ at: [x, -0.02, z], turn: r(0, 6), scale: r(0.8, 1.7), tint: [0xffffff, 0xe6ffd0, 0xd0f0b0][tufts.length % 3] });
  }
  const blooms = (n: number, k: number): Spot[] =>
    Array.from({ length: n }, (_, i) => {
      const side = i % 3;
      const at: V3 = side === 0 ? [r(-7, 7), 0, -HALF_D - r(0.95, 1.4)] : [(side === 1 ? -1 : 1) * (HALF_W + r(1, 1.5)), 0, r(-5, 6)];
      return { at, turn: r(0, 6) + k, scale: r(1, 1.5) };
    });
  const row = (bx: number, bz: number, nx: number, nz: number, dx: number, dz: number, s: number): Spot[] => Array.from({ length: nx * nz }, (_, i) => ({ at: [bx + ((i % nx) - (nx - 1) / 2) * dx, 0.13, bz + (Math.floor(i / nx) - (nz - 1) / 2) * dz], turn: r(0, 6), scale: s * r(0.85, 1.15) }));
  return [
    scatter('mole:grass', (m) => grass(m, 0.26), tufts),
    ...[0xff5d8a, 0xffffff, 0x9a6cf5].map((c, k) => scatter(`mole:bloom:${c}`, (m) => flower(m, c), blooms(22, k))),
    scatter('mole:cabbage', cabbage, row(-10.6, -1.6, 4, 5, 1.1, 1.05, 1.15)),
    scatter('mole:carrot', carrot, row(10.6, -1.6, 6, 6, 0.75, 0.85, 1.1)),
    scatter('mole:sunflower', sunflower, row(0.4, -7.9, 10, 2, 0.95, 1.1, 1)),
  ];
}

/**
 * Moles pop out of the lawn: bonk them with your mallet. Brown is 1 point,
 * golden is 3. Bonk a bomb and you lose 2 and get blown back. Bonking a rival
 * dizzies them. Most points wins.
 */
class MoleBonk extends Minigame {
  readonly timeLimit = 30;
  private holes: Hole[] = [];
  private spawn = 0.4;
  private motes!: Motes;
  private bits!: Bursts;
  private board!: HTMLDivElement;
  private mallets = new Map<MinigamePlayer, THREE.Group>();

  protected setup(): void {
    light(this.scene, { sky: [0x4f9fe8, 0xffe2b0], sun: 0xffe0a8, sunPower: 3.2, from: [9, 12, 5], fill: [0xcfe6ff, 0x7a9a4a, 0.5], reach: 17, fog: [0xd8e8c0, 34, 70] });
    this.scene.add(buildSet('mole:garden', gardenSet), ...gardenPlants());
    this.motes = new Motes(this.scene, 26, 0xfff2b0, { min: [-9, 0.4, -7], max: [9, 3.4, 6] }, 0.1, 0.035);
    this.bits = new Bursts(this.scene);

    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        const pos = new THREE.Vector3((c - (COLS - 1) / 2) * GAP, 0, (r - (ROWS - 1) / 2) * GAP);
        const dirt = buildSet('mole:burrow', burrow);
        dirt.position.copy(pos);
        dirt.rotation.y = r * 1.7 + c * 2.3;
        const mole = holder(buildSet('mole:brown', (m) => tilted(m, false)));
        const gold = holder(buildSet('mole:gold', (m) => tilted(m, true)));
        const bomb = makeBomb();
        for (const m of [mole, gold, bomb]) {
          m.position.set(pos.x, DOWN_Y, pos.z);
          m.visible = false;
        }
        this.scene.add(dirt, mole, gold, bomb);
        this.holes.push({ pos, mole, gold, bomb, kind: null, up: 0, rise: 0, age: 0, squash: 0 });
      }
    }

    const n = this.players.length;
    this.players.forEach((p, i) => {
      p.character.position.set((i - (n - 1) / 2) * GAP, 0, HALF_D - 0.3);
      p.character.rotation.y = Math.PI;
      p.data.score = 0;
      p.data.stun = 0;
      p.data.cool = 0;
      p.data.swing = 0;
      p.data.react = 0.25 + this.game.rng.next() * 0.2;
      const mallet = makeMallet(p.character.def.colors.accent);
      const { handR, armR } = p.character.rig;
      (handR ?? armR).add(mallet);
      if (handR) mallet.position.y = 0.36;
      this.mallets.set(p, mallet);
    });

    this.camera.position.set(0, 14, 11.5);
    this.camera.lookAt(0, 0, 0.5);
    this.board = scorePanel(this.overlay);
    this.renderScore();
  }

  private renderScore(): void {
    this.board.innerHTML = this.players
      .map((p) => `<span style="color:${css(p.character.def.colors.accent)}">✦ ${p.data.score as number}</span>`)
      .join('');
  }

  private forward(p: MinigamePlayer): THREE.Vector3 {
    const r = p.character.rotation.y;
    return new THREE.Vector3(Math.sin(r), 0, Math.cos(r));
  }

  private hitPoint(p: MinigamePlayer): THREE.Vector3 {
    return p.character.position.clone().addScaledVector(this.forward(p), REACH);
  }

  /** The hole a swing right now would land on, if anything is up in it. */
  private target(at: THREE.Vector3): Hole | null {
    for (const h of this.holes) {
      if (!h.kind || h.up <= 0 || h.rise < 0.5) continue;
      if (Math.hypot(h.pos.x - at.x, h.pos.z - at.z) < HIT) return h;
    }
    return null;
  }

  private popUp(): void {
    const rng = this.game.rng;
    const free = this.holes.filter((h) => !h.kind);
    if (!free.length) return;
    const h = free[Math.floor(rng.next() * free.length)];
    const r = rng.next();
    h.kind = r < 0.2 ? 'bomb' : r < 0.32 ? 'gold' : 'mole';
    h.up = h.kind === 'gold' ? 0.9 : 1.3 + rng.next() * 0.5;
    h.age = 0;
    h.squash = 0;
    h.mole.visible = h.kind === 'mole';
    h.gold.visible = h.kind === 'gold';
    h.bomb.visible = h.kind === 'bomb';
  }

  private swing(p: MinigamePlayer): void {
    p.data.cool = COOLDOWN;
    p.data.swing = 1;
    const at = this.hitPoint(p);
    // Rivals in the way get dizzy.
    for (const o of this.players) {
      if (o === p || (o.data.stun as number) > 0) continue;
      if (Math.hypot(o.character.position.x - at.x, o.character.position.z - at.z) < 0.6) {
        o.data.stun = 0.8;
        o.character.setExpression('surprised');
        this.game.audio.play('pop');
      }
    }
    const h = this.target(at);
    if (!h) {
      this.game.audio.note('triangle', 'G3', 0.04, 0.08);
      return;
    }
    if (h.kind === 'bomb') {
      p.data.score = (p.data.score as number) - 2;
      p.data.stun = 1.3;
      p.data.knock = this.forward(p).multiplyScalar(-7);
      p.character.setExpression('sad');
      this.game.audio.play('boom');
    } else {
      p.data.score = (p.data.score as number) + (h.kind === 'gold' ? 3 : 1);
      p.character.setExpression('happy');
      this.game.audio.play(h.kind === 'gold' ? 'star' : 'coin');
    }
    this.bits.fire(h.pos.clone().setY(0.7), h.kind === 'bomb' ? [0xff7a1c, 0xffd23f, 0x3a3440] : h.kind === 'gold' ? [0xffd23f, 0xfff2b0] : [0x7a4a28, 0x9a6438, 0x5fae3a], h.kind === 'bomb' ? 34 : 14, h.kind === 'bomb' ? 6 : 3.6, h.kind === 'bomb' ? 0.13 : 0.08);
    h.up = 0;
    h.squash = 1;
    this.renderScore();
  }

  /** CPUs walk up to the best mole, face it and swing. Bombs are left alone. */
  private cpu(p: MinigamePlayer): { move: THREE.Vector3; look: THREE.Vector3 | null; bonk: boolean } {
    const pos = p.character.position;
    let best: Hole | null = null;
    let score = -Infinity;
    for (const h of this.holes) {
      if (!h.kind || h.kind === 'bomb' || h.up <= 0.15 || h.age < (p.data.react as number)) continue;
      const dist = Math.hypot(h.pos.x - pos.x, h.pos.z - pos.z);
      if (dist / SPEED > h.up + 0.2) continue;
      const rival = this.players.some((o) => o !== p && Math.hypot(h.pos.x - o.character.position.x, h.pos.z - o.character.position.z) < dist - 0.8);
      const s = (h.kind === 'gold' ? 6 : 2) - dist - (rival ? 3 : 0) + Math.sin(p.seat * 1.9 + h.pos.x) * 0.5;
      if (s > score) {
        score = s;
        best = h;
      }
    }
    if (!best) {
      // Drift back toward the middle of the lawn.
      const home = new THREE.Vector3(-pos.x * 0.3, 0, -pos.z * 0.3);
      return { move: home.lengthSq() > 0.3 ? home.normalize().multiplyScalar(0.5) : new THREE.Vector3(), look: null, bonk: false };
    }
    const to = new THREE.Vector3(best.pos.x - pos.x, 0, best.pos.z - pos.z);
    const dist = to.length();
    const dir = to.clone().normalize();
    const move = dist > REACH + 0.1 ? dir.clone().multiplyScalar(0.9) : new THREE.Vector3();
    // Only swing once lined up, and never into a bomb.
    const lined = this.forward(p).dot(dir) > 0.94 && Math.abs(dist - REACH) < 0.45;
    const t = lined ? this.target(this.hitPoint(p)) : null;
    return { move, look: dir, bonk: !!t && t.kind !== 'bomb' };
  }

  play(dt: number): void {
    this.spawn -= dt;
    const upCount = this.holes.filter((h) => h.kind && h.up > 0).length;
    if (this.spawn <= 0 && upCount < 6) {
      this.popUp();
      this.spawn = 0.28 + this.game.rng.next() * 0.25;
    }
    for (const h of this.holes) {
      if (!h.kind) continue;
      h.age += dt;
      h.up -= dt;
      // Fully back down: the hole is free again.
      if (h.up <= 0 && h.rise <= 0.02) {
        h.kind = null;
        h.mole.visible = h.gold.visible = h.bomb.visible = false;
      }
    }

    for (const p of this.players) {
      const c = p.character;
      p.data.cool = Math.max(0, (p.data.cool as number) - dt);
      const stun = p.data.stun as number;
      if (stun > 0) {
        p.data.stun = stun - dt;
        const knock = p.data.knock as THREE.Vector3 | undefined;
        if (knock) {
          c.position.addScaledVector(knock, dt);
          knock.multiplyScalar(Math.max(0, 1 - dt * 5));
        }
        c.rotation.y += dt * 10;
        c.pose = 'sulk';
        if ((p.data.stun as number) <= 0) {
          p.data.knock = undefined;
          c.setExpression('determined');
        }
      } else {
        let move: THREE.Vector3;
        let look: THREE.Vector3 | null = null;
        let bonk: boolean;
        if (p.controller) {
          move = stick(p);
          bonk = p.controller.pressed('a');
        } else {
          ({ move, look, bonk } = this.cpu(p));
        }
        c.position.addScaledVector(move, SPEED * dt);
        if (look && move.lengthSq() < 0.01) {
          // Turn fast on the spot to line up a bonk.
          face(p, look, dt * 2);
        } else face(p, move, dt);
        moveAnim(p, move.length());
        if (bonk && (p.data.cool as number) <= 0) this.swing(p);
      }
      c.position.x = THREE.MathUtils.clamp(c.position.x, -HALF_W, HALF_W);
      c.position.z = THREE.MathUtils.clamp(c.position.z, -HALF_D, HALF_D);
    }
    separate(this.players, 0.45);
  }

  animate(dt: number): void {
    super.animate(dt);
    this.motes.update(dt);
    this.bits.update(dt);
    for (const h of this.holes) {
      const want = h.kind && h.up > 0 ? 1 : 0;
      h.rise = THREE.MathUtils.clamp(h.rise + (want ? dt * 7 : -dt * 5), 0, 1);
      h.squash = Math.max(0, h.squash - dt * 4);
      const y = DOWN_Y + (UP_Y - DOWN_Y) * h.rise;
      for (const m of [h.mole, h.gold, h.bomb]) {
        m.position.y = y;
        m.scale.set(1 + h.squash * 0.4, 1 - h.squash * 0.5, 1 + h.squash * 0.4);
        m.rotation.y = Math.sin(this.t * 3 + h.pos.x) * 0.3;
      }
      const spark = h.bomb.getObjectByName('spark');
      if (spark) spark.scale.setScalar(0.8 + Math.abs(Math.sin(this.t * 20)) * 0.6);
    }
    for (const [p, mallet] of this.mallets) {
      const s = Math.max(0, (p.data.swing as number) - dt * 5);
      p.data.swing = s;
      // Raised overhead, then slammed down to the ground in front.
      const raise = s > 0.6 ? (1 - s) / 0.4 : s / 0.6;
      p.character.rig.armR.rotation.x = -0.6 - raise * 2.2;
      mallet.rotation.x = s > 0 ? 0.9 - raise * 0.4 : 0.9;
    }
  }

  protected standing(p: MinigamePlayer): number | number[] {
    return p.data.score as number;
  }

  timeout(): number[] {
    return topScorers(this.players, (p) => p.data.score as number, 0);
  }
}

export const moleBonk: MinigameDef = {
  id: 'molebonk',
  name: 'Mole Bonk',
  kind: 'ffa',
  duel: true,
  song: moleTheme,
  rules: 'Bonk the moles as they pop up! Brown is 1 point, gold is 3. Bonk a bomb and you lose 2. Bonking a rival makes them dizzy. Most points wins!',
  controls: 'Stick: run · A: bonk',
  create: () => new MoleBonk(),
};
