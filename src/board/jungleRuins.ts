import * as THREE from 'three';
import { Model } from '../render/model';
import { bevelBox, bevelCylinder } from '../render/refine';
import { ball, blend, block, carve, ellipsoid, limb, lock, mirror, place, taper, type Sdf, type V3 } from '../render/sculpt';
import { seeded } from './decor';
import { sweep } from './jungleFlora';
import { TERRACE_H } from './jungleLayout';

/*
 * The temple and its ruins. Everything is laid block by block, so walls have
 * real joints, chipped courses and missing stones. Two carved figures run
 * through the whole site and belong to this game alone: the Keeper, a
 * wide-mouthed owl-frog spirit with a crest of leaves, and the river wyrms
 * that guard its stairs.
 */

const LIME = [0xb79d6c, 0xa68c5e, 0xc4ad7f, 0x967e57, 0xb09468];
const DEEP = 0x5b4a35;
const CLAY = 0xb4542f;
export const JADE = 0x14946c;
const JADE_DEEP = new THREE.Color(0x064f45);
const GOLD = { metalness: 0.75, roughness: 0.22, glow: 0.12 } as const;
const STONE = { finish: 'stone' } as const;
/** Polished jade, darkening into its hollows. */
const POLISHED = { roughness: 0.16, glow: 0.05 } as const;

type Side = 'front' | 'left' | 'right' | 'back';

interface Course {
  /** Middle of the footprint. */
  at?: V3;
  /** Outer footprint. */
  w: number;
  d: number;
  /** Underside of the course and its height. */
  y: number;
  h: number;
  size?: number;
  depth?: number;
  colors?: number[];
  /** Chance that a stone has fallen out. */
  gone?: number;
  sides?: Side[];
  bevel?: number;
}

/** One ring of cut stones round a rectangle. The board camera never sees the back, so it is left out unless asked for. */
function course(m: Model, rand: () => number, o: Course): void {
  const [ox, , oz] = o.at ?? [0, 0, 0];
  const { w, d, y, h, size = 0.95, depth = 0.5, colors = LIME, gone = 0.03, sides = ['front', 'left', 'right'], bevel = 0.04 } = o;
  for (const side of sides) {
    const len = side === 'front' || side === 'back' ? w : d;
    const n = Math.max(1, Math.round(len / size));
    // Uneven joints that still add up to the full run.
    const cuts = Array.from({ length: n + 1 }, (_, i) => (i === 0 ? 0 : i === n ? len : ((i + (rand() - 0.5) * 0.4) / n) * len));
    for (let i = 0; i < n; i++) {
      const drop = rand() < gone;
      const l = cuts[i + 1] - cuts[i] - 0.025;
      const mid = (cuts[i] + cuts[i + 1]) / 2 - len / 2;
      const out = drop ? -0.16 : (rand() - 0.4) * 0.035;
      const geo = bevelBox(l, h - 0.025, depth, bevel, 1);
      const yaw = side === 'left' ? -Math.PI / 2 : side === 'right' ? Math.PI / 2 : side === 'back' ? Math.PI : 0;
      const at: V3 = side === 'front' ? [mid, y + h / 2, d / 2 - depth / 2 + out] : side === 'back' ? [mid, y + h / 2, -d / 2 + depth / 2 - out] : [(side === 'left' ? -1 : 1) * (w / 2 - depth / 2 + out), y + h / 2, mid];
      m.add(geo, colors[Math.floor(rand() * colors.length)], { ...STONE, at: [at[0] + ox, at[1], at[2] + oz], rot: [(rand() - 0.5) * 0.015, yaw, (rand() - 0.5) * 0.015] });
    }
  }
}

/** A stepped-key carving, the site's running ornament, `s` units tall and facing +z. */
function keyMotif(m: Model, at: V3, s: number, color: number, yaw = 0, flip = 1): void {
  const bars: [number, number, number, number][] = [
    [-0.32, 0, 0.14, 1], [-0.02, 0.43, 0.6, 0.14], [0.24, 0.12, 0.14, 0.62], [0.06, -0.14, 0.32, 0.14], [-0.03, 0.06, 0.13, 0.34],
  ];
  const [c, k] = [Math.cos(yaw), Math.sin(yaw)];
  for (const [x, y, w, h] of bars) {
    const px = x * s * flip;
    m.add(bevelBox(w * s, h * s, 0.07, 0.015, 1), color, { finish: color === JADE ? 'plain' : 'stone', roughness: color === JADE ? 0.2 : 0.85, at: [at[0] + px * c, at[1] + y * s, at[2] - px * k], rot: [0, yaw, 0] });
  }
}

// ------------------------------------------------------------------ carved figures

/** The Keeper's head: about 2.1 wide, centred on the origin, facing +z. */
function keeperHead(): Sdf {
  const skull = blend(0.3, ellipsoid([0, 0.05, 0], [1.05, 0.82, 0.78]), ellipsoid([0, -0.36, 0.14], [0.98, 0.48, 0.74]));
  const features = blend(
    0.09,
    skull,
    mirror(ball(0.47, 0.24, 0.6, 0.32)),
    // Heavy brows sweeping up and out to a point.
    mirror(lock([[0.05, 0.36, 0.9], [0.45, 0.62, 0.86], [0.85, 0.66, 0.55], [1.18, 0.86, 0.2]], taper(0.13, 0.3))),
    ellipsoid([0, 0.05, 0.86], [0.17, 0.2, 0.17]),
    mirror(ball(0.8, -0.24, 0.5, 0.2)),
    lock([[-0.8, -0.62, 0.52], [0, -0.78, 0.82], [0.8, -0.62, 0.52]], () => 0.1),
  );
  const mouth = lock([[-0.92, -0.2, 0.5], [-0.45, -0.44, 0.84], [0, -0.48, 0.96], [0.45, -0.44, 0.84], [0.92, -0.2, 0.5]], () => 0.06, 12);
  const nostril = mirror(ball(0.07, 0.03, 1.02, 0.035));
  // Curls cut into the cheeks.
  const curl = mirror((x, y, z) => Math.hypot(Math.hypot(x - 0.8, y + 0.24) - 0.1, (z - 0.69) * 0.7) - 0.03);
  return carve(0.03, features, mouth, nostril, curl);
}

/** Crest of three broad leaves with a raised spine. */
function leafCrest(at: V3, s: number): Sdf {
  const leaf = (x: number, tilt: number, h: number): Sdf => {
    const body = place(blend(0.05, ellipsoid([0, h, 0], [0.3 * h * 1.3, h, 0.1]), limb([0, 0, 0.06], [0, h * 1.8, 0.05], 0.045, 0.02)), [x, 0, 0], [0, 0, tilt]);
    return body;
  };
  return place(blend(0.05, leaf(0, 0, 0.55), mirror(leaf(0.24, -0.62, 0.45)), mirror(leaf(0.42, -1.15, 0.36))), at, [-0.25, 0, 0], s);
}

const intoJade = (depth: number) => (c: THREE.Color, _x: number, y: number) => void c.lerp(JADE_DEEP, THREE.MathUtils.clamp((depth - y) * 0.5, 0, 0.6));

/** The jade idol in the shrine: the Keeper seated, cradling a glowing seed. About 1.5 tall. */
export function idol(): Model {
  const m = new Model();
  const head = place(blend(0.05, keeperHead(), leafCrest([0, 0.72, 0.1], 0.75)), [0, 0.92, 0.05], [0, 0, 0], 0.42);
  const body = blend(
    0.08,
    ellipsoid([0, 0.38, 0], [0.4, 0.36, 0.32]),
    mirror(limb([0.32, 0.52, 0.05], [0.42, 0.28, 0.2], 0.1, 0.085)),
    mirror(limb([0.42, 0.28, 0.2], [0.16, 0.24, 0.38], 0.085, 0.075)),
    mirror(ellipsoid([0.27, 0.12, 0.2], [0.2, 0.13, 0.26])),
  );
  m.sculpt(blend(0.05, body, head), JADE, { cell: 0.028, min: [-0.62, -0.02, -0.4], max: [0.62, 1.75, 0.62], ...POLISHED, glow: 0.22, paint: intoJade(0.6) });
  m.add(new THREE.SphereGeometry(0.135, 28, 20), 0xffd873, { at: [0, 0.34, 0.42], glow: 2.2 });
  for (const s of [-1, 1]) m.add(new THREE.SphereGeometry(0.075, 20, 14), 0xffe59a, { at: [s * 0.2, 1.03, 0.34], scale: [1, 0.75, 0.7], glow: 1.4 });
  m.add(new THREE.TorusGeometry(0.34, 0.03, 10, 36), 0xffc53d, { ...GOLD, at: [0, 0.68, 0.03], rot: [Math.PI / 2, 0, 0], scale: [1, 0.85, 1] });
  m.add(bevelCylinder(0.52, 0.6, 0.16, 36, 0.04), LIME[1], { ...STONE, at: [0, -0.06, 0.05] });
  return m;
}

/** The great head by the sealed path: the Keeper in weathered limestone, sunk to its chin. */
export function keeperStatue(): Model {
  const m = new Model();
  const s = 1.55;
  const head = place(keeperHead(), [0, 1.35, 0], [-0.3, 0, 0], s);
  const crest = place(leafCrest([0, 0.78, 0.05], 1), [0, 1.35, 0], [-0.3, 0, 0], s);
  m.sculpt(blend(0.1, head, crest), 0xa8916a, { cell: 0.075, min: [-2.3, 0, -1.7], max: [2.3, 4.5, 2.1], finish: 'stone', shade: head });
  const turn = new THREE.Euler(-0.3, 0, 0);
  const on = (x: number, y: number, z: number): V3 => {
    const v = new THREE.Vector3(x, y, z).multiplyScalar(s).applyEuler(turn);
    return [v.x, v.y + 1.35, v.z];
  };
  // Jade eyes under stone lids.
  m.pair(new THREE.SphereGeometry(0.4, 36, 24), JADE, { at: on(0.48, 0.21, 0.72), scale: [1, 0.8, 0.75], roughness: 0.1, glow: 0.18 });
  m.pair(new THREE.SphereGeometry(0.17, 24, 16), 0x0c2a26, { at: on(0.48, 0.2, 0.885), scale: [0.55, 1.05, 0.5], roughness: 0.08 });
  m.pair(new THREE.TorusGeometry(0.42, 0.055, 12, 40), 0xc49f57, { ...GOLD, roughness: 0.4, glow: 0, at: on(0.48, 0.21, 0.72), rot: [-0.3, 0.12, 0] });
  // Ear drums with a gold boss.
  m.pair(bevelCylinder(0.46, 0.46, 0.3, 36, 0.07), JADE, { ...POLISHED, at: on(1.02, 0, 0.12), rot: [0, 0, Math.PI / 2] });
  m.pair(new THREE.SphereGeometry(0.17, 20, 14), 0xffc53d, { ...GOLD, at: on(1.13, 0, 0.12) });
  const rand = seeded(0x4ead);
  course(m, rand, { w: 4.1, d: 3.2, y: -0.1, h: 0.42, size: 0.9, depth: 0.6 });
  m.add(bevelBox(3.7, 0.4, 2.9, 0.05, 1), LIME[3], { ...STONE, at: [0, 0.08, 0] });
  // An offering bowl left at its chin.
  m.add(new THREE.LatheGeometry([[0, 0.04], [0.2, 0.05], [0.33, 0.2], [0.36, 0.2], [0.24, 0], [0, 0]].reverse().map(([x, y]) => new THREE.Vector2(x, y)), 32), CLAY, { at: [0.95, 0.3, 1.85] });
  for (const [x, z, c] of [[0.9, 1.8, 0xf08a2c], [1.05, 1.86, 0xe2453a], [0.95, 1.95, 0xf5c02c]]) m.add(new THREE.SphereGeometry(0.1, 18, 12), c, { at: [x, 0.48, z], roughness: 0.35 });
  return m;
}

/** A wyrm's head, about one unit long, facing +z. */
function wyrmHead(m: Model, at: V3, yaw: number, pitch: number, s: number): void {
  const skull = blend(0.16, ellipsoid([0, 0.1, -0.1], [0.36, 0.3, 0.42]), ellipsoid([0, 0.04, 0.38], [0.27, 0.19, 0.4]), mirror(ball(0.12, 0.17, 0.68, 0.075)));
  const brows = mirror(lock([[0.14, 0.3, 0.32], [0.3, 0.38, 0.05], [0.4, 0.5, -0.38]], taper(0.085, 0.25)));
  // A ruff of leaves behind the jaw.
  const ruff: Sdf[] = [];
  for (let i = 0; i < 7; i++) {
    const a = -0.35 + (i / 6) * (Math.PI + 0.7);
    ruff.push(place(blend(0.03, ellipsoid([0, 0.36, 0], [0.15, 0.34, 0.05]), limb([0, 0, 0.03], [0, 0.6, 0.02], 0.03, 0.015)), [0, 0.08, -0.36], [-0.5, 0, a - Math.PI / 2]));
  }
  const cut = block([0, -0.045, 0.55], [0.6, 0.02, 0.5], 0.015);
  const form = place(blend(0.03, carve(0.02, blend(0.05, skull, brows), cut), ...ruff), at, [pitch, yaw, 0], s);
  const r = 1.05 * s;
  m.sculpt(form, JADE, { cell: 0.036 * s, min: [at[0] - r, at[1] - r, at[2] - r], max: [at[0] + r, at[1] + r, at[2] + r], ...POLISHED, paint: intoJade(at[1]) });
  const turn = new THREE.Euler(pitch, yaw, 0);
  for (const e of [-1, 1]) {
    const p = new THREE.Vector3(e * 0.25, 0.23, 0.24).multiplyScalar(s).applyEuler(turn);
    m.add(new THREE.SphereGeometry(0.085 * s, 20, 14), 0xffc23a, { at: [at[0] + p.x, at[1] + p.y, at[2] + p.z], glow: 1.1, roughness: 0.12 });
    const f = new THREE.Vector3(e * 0.14, -0.1, 0.68).multiplyScalar(s).applyEuler(turn);
    m.add(new THREE.ConeGeometry(0.035 * s, 0.16 * s, 12), 0xfff0d0, { at: [at[0] + f.x, at[1] + f.y, at[2] + f.z], rot: [Math.PI + pitch, yaw, 0], roughness: 0.25 });
  }
}

/** A coiled wyrm keeping watch from a plinth. */
export function wyrmStatue(): Model {
  const m = new Model();
  const rand = seeded(0x5e4);
  for (const [w, y, h] of [[1.75, -0.08, 0.36], [1.4, 0.28, 0.26]]) {
    course(m, rand, { w, d: w, y, h, size: 0.62, depth: 0.4 });
    m.add(bevelBox(w - 0.2, h, w - 0.2, 0.03, 1), LIME[3], { ...STONE, at: [0, y + h / 2 - 0.02, 0] });
  }
  const pts: V3[] = [];
  for (let i = 0; i <= 26; i++) {
    const k = i / 26;
    const a = k * Math.PI * 5 + 0.2;
    const r = 0.52 * (1 - k * 0.72);
    pts.push([Math.sin(a) * r, 0.68 + k * k * 0.75 + k * 0.5, Math.cos(a) * r]);
  }
  pts.push([0, 2.05, 0.02], [0, 2.3, 0.12]);
  m.add(sweep(pts, (t) => 0.05 + 0.145 * Math.sin(Math.min(1, t * 1.5) * Math.PI * 0.5), 110, 14), JADE, { ...POLISHED, paint: (c, x, y, z) => void c.multiplyScalar(0.72 + 0.4 * Math.abs(Math.sin(Math.atan2(z, x) * 5 + y * 16))) });
  wyrmHead(m, [0, 2.42, 0.22], 0, 0.22, 0.62);
  return m;
}

// ------------------------------------------------------------------ the temple

/*
 * The temple is measured from the foot of its stairs, going back along -z.
 * Three broad terraces, deep enough in front to walk on, each reached by a
 * flight of steps; the shrine stands on the third.
 */
const H = TERRACE_H;
export const TIERS: { w: number; front: number }[] = [
  { w: 17.5, front: -1.6 },
  { w: 12.4, front: -5.25 },
  { w: 8.6, front: -8.9 },
];
const BACK = -14.9;
const STAIR_W = 2.7;
export const TEMPLE_TOP = H * 3;

/** Stone parts of the temple, ground level at y = 0, stairs toward +z. */
export function temple(): Model {
  const m = new Model();
  const rand = seeded(0x7e4b);
  TIERS.forEach(({ w, front }, i) => {
    const d = front - BACK;
    const y = i * H;
    const at: V3 = [0, 0, (front + BACK) / 2];
    // Battered base, two courses of ashlar, a recessed frieze, a shadow line, then an overhanging cornice.
    m.add(bevelBox(w - 0.4, H - 0.05, d - 0.4, 0.03, 1), DEEP, { ...STONE, at: [0, y + H / 2 - 0.04, at[2]] });
    const sides: Side[] = ['front', 'left', 'right'];
    course(m, rand, { at, w: w + 0.16, d: d + 0.16, y: y - (i ? 0 : 0.12), h: 0.36 + (i ? 0 : 0.12), size: 1.25, gone: 0, sides });
    course(m, rand, { at, w, d, y: y + 0.36, h: 0.4, gone: 0.03, sides });
    course(m, rand, { at, w: w - 0.03, d: d - 0.03, y: y + 0.76, h: 0.36, size: 0.8, gone: 0.05, sides });
    course(m, rand, { at, w: w - 0.24, d: d - 0.24, y: y + 1.12, h: 0.5, size: 1.4, gone: 0, colors: [0x7c6544, 0x6f5a3c], sides });
    course(m, rand, { at, w: w + 0.06, d: d + 0.06, y: y + 1.62, h: 0.16, size: 1.1, colors: [CLAY, 0xa24a2a], gone: 0, sides });
    course(m, rand, { at, w: w + 0.26, d: d + 0.26, y: y + H - 0.32, h: 0.32, size: 1.05, depth: 1, gone: 0, bevel: 0.055, sides });
    // Paving on the terrace itself.
    const deep = i < 2 ? front - TIERS[i + 1].front : d;
    const cols = Math.round((w - 1.4) / 1.05);
    for (let r = 0; r < Math.ceil((deep - 0.8) / 0.95); r++) for (let c = 0; c < cols; c++) {
      const s = (w - 1.4) / cols;
      m.add(bevelBox(s - 0.03, 0.2, 0.92, 0.035, 1), LIME[Math.floor(rand() * 5)], { ...STONE, at: [(c + 0.5 - cols / 2) * s, y + H - 0.1 - rand() * 0.02, front - 1.2 - r * 0.95], rot: [(rand() - 0.5) * 0.02, 0, (rand() - 0.5) * 0.02] });
    }
    const fy = y + 1.37;
    const n = Math.round(w / 0.95);
    for (let k = 0; k < n; k++) {
      const x = ((k + 0.5) / n - 0.5) * (w - 0.7);
      if (Math.abs(x) < STAIR_W / 2 + 0.75 || rand() < 0.1) continue;
      keyMotif(m, [x, fy, front - 0.09], 0.42, (k + i) % 2 ? CLAY : JADE, 0, x < 0 ? 1 : -1);
    }
    const nd = Math.round(d / 1.1);
    for (const side of [-1, 1]) for (let k = 0; k < nd; k++) {
      if (rand() < 0.15) continue;
      keyMotif(m, [side * (w / 2 - 0.09), fy, at[2] + ((k + 0.5) / nd - 0.5) * (d - 0.8)], 0.42, (k + i) % 2 ? CLAY : JADE, (side * Math.PI) / 2);
    }
    // Corner posts, each with a gilded boss.
    for (const side of [-1, 1]) {
      const x = side * (w / 2 - 0.1);
      if (i === 0 && side < 0) continue;
      m.add(bevelBox(0.62, 0.6, 0.62, 0.07, 2), LIME[2], { ...STONE, at: [x, y + H + 0.25, front - 0.25] });
      m.add(new THREE.SphereGeometry(0.24, 28, 20), JADE, { ...POLISHED, at: [x, y + H + 0.7, front - 0.25] });
      m.add(new THREE.TorusGeometry(0.17, 0.04, 10, 28), 0xffc53d, { ...GOLD, at: [x, y + H + 0.56, front - 0.25], rot: [Math.PI / 2, 0, 0] });
      m.add(bevelCylinder(0.24, 0.24, 0.12, 28, 0.03), JADE, { ...POLISHED, at: [side * (w / 2 - 0.45), y + 0.62, front + 0.05], rot: [Math.PI / 2, 0, 0] });
      m.add(new THREE.SphereGeometry(0.11, 20, 14), 0xffc53d, { ...GOLD, at: [side * (w / 2 - 0.45), y + 0.62, front + 0.12], scale: [1, 1, 0.6] });
    }
    // The next flight, from this terrace's floor to the one above.
    flight(m, rand, i, front + 1.6);
  });
  sideSteps(m, rand);
  shrine(m, rand);
  return m;
}

/** One flight of worn steps with a wyrm lying along each balustrade. */
function flight(m: Model, rand: () => number, i: number, foot: number): void {
  const steps = 7;
  const run = 1.6;
  const y0 = i * H;
  for (let k = 0; k < steps; k++) {
    const y = y0 + ((k + 1) / steps) * H;
    const z = foot - (k + 0.5) * (run / steps);
    const cut = [-STAIR_W / 2, -STAIR_W / 6 + (rand() - 0.5) * 0.5, STAIR_W / 6 + (rand() - 0.5) * 0.5, STAIR_W / 2];
    for (let j = 0; j < 3; j++) {
      const l = cut[j + 1] - cut[j];
      m.add(bevelBox(l - 0.02, 0.36, run / steps + 0.16, 0.035, 1), LIME[Math.floor(rand() * 5)], { ...STONE, at: [cut[j] + l / 2, y - 0.19 - rand() * 0.015, z - 0.06], rot: [(rand() - 0.5) * 0.02, 0, (rand() - 0.5) * 0.015] });
    }
    m.add(bevelBox(STAIR_W, y - y0, run / steps, 0.01, 1), DEEP, { ...STONE, at: [0, (y + y0) / 2 - 0.1, z - 0.06] });
  }
  const slope = Math.atan2(H, run);
  for (const side of [-1, 1]) {
    const x = side * (STAIR_W / 2 + 0.24);
    for (let k = 0; k < 4; k++) {
      const t = (k + 0.5) / 4;
      m.add(bevelBox(0.46, 0.62, Math.hypot(H, run) / 4 - 0.02, 0.06, 1), LIME[(k + i) % 5], { ...STONE, at: [x, y0 + H * t - 0.02, foot - run * t], rot: [slope, 0, 0] });
    }
    // Bodies ripple down the rail; heads rest at the bottom.
    const pts: V3[] = [];
    for (let k = 0; k <= 9; k++) {
      const t = 1 - k / 9;
      const lift = 0.36 + Math.sin(k * 1.5) * 0.06;
      pts.push([x + Math.sin(k * 1.4) * 0.05, y0 + H * t + Math.cos(slope) * lift, foot - run * t + Math.sin(slope) * lift]);
    }
    pts.push([x, y0 + 0.36, foot + 0.55]);
    const s = i ? 0.5 : 0.66;
    m.add(sweep(pts, (t) => (0.05 + 0.13 * Math.min(1, t * 2.4)) * (i ? 0.85 : 1), 60, 12), JADE, { ...POLISHED, paint: (c, _x, y, z) => void c.multiplyScalar(0.7 + 0.42 * Math.abs(Math.sin((y - z) * 8))) });
    wyrmHead(m, [x, y0 + 0.44, foot + 0.72], 0, 0.05, s);
    m.add(bevelBox(0.62, 0.26, 0.95, 0.05, 2), LIME[2], { ...STONE, at: [x, y0 + 0.1, foot + 0.5] });
  }
}

/** Mossy steps up the temple's west flank to the first terrace. */
function sideSteps(m: Model, rand: () => number): void {
  const steps = 7;
  const edge = -TIERS[0].w / 2;
  for (let k = 0; k < steps; k++) {
    const y = ((k + 1) / steps) * H;
    const x = edge - 1.75 + (k + 0.5) * 0.25;
    m.add(bevelBox(0.42, y + 0.1, 2.1, 0.04, 1), LIME[Math.floor(rand() * 5)], { ...STONE, at: [x + 0.06, y / 2 - 0.05, -2.65], rot: [0, (rand() - 0.5) * 0.03, 0] });
  }
  for (const z of [-1.45, -3.85]) for (let k = 0; k < 3; k++) m.add(bevelBox(0.62, 0.5 + k * 0.7, 0.34, 0.06, 2), LIME[(k + 1) % 5], { ...STONE, at: [edge - 1.55 + k * 0.6, 0.2 + k * 0.35, z] });
}

/** Where the shrine's doorway is, relative to the temple. */
export const SHRINE_DOOR: V3 = [0, TEMPLE_TOP, -11.9];

function shrine(m: Model, rand: () => number): void {
  const y = TEMPLE_TOP;
  const zc = -13.2;
  const w = 4.1;
  const d = 2.6;
  // Walls in courses, leaving the doorway open.
  for (let i = 0; i < 4; i++) {
    const h = 0.5;
    course(m, rand, { at: [0, 0, zc], w, d, y: y + i * h, h, size: 0.8, depth: 0.45, sides: ['left', 'right', 'back'], gone: 0.02 });
    for (const side of [-1, 1]) for (let k = 0; k < 2; k++) {
      const l = 0.62;
      m.add(bevelBox(l - 0.02, h - 0.02, 0.45, 0.04, 1), LIME[Math.floor(rand() * 5)], { ...STONE, at: [side * (0.82 + (k + 0.5) * l), y + (i + 0.5) * h, zc + d / 2 - 0.22] });
    }
  }
  m.add(bevelBox(w - 0.5, 0.1, d - 0.4, 0.02, 1), 0x2f2a26, { ...STONE, at: [0, y + 0.02, zc] });
  m.add(bevelBox(1.75, 2, 0.1, 0.02, 1), 0x17322c, { at: [0, y + 1, zc - 0.55], roughness: 0.9 });
  // Jambs and lintel round the door, carved and gilded.
  for (const side of [-1, 1]) {
    m.add(bevelBox(0.34, 1.85, 0.5, 0.05, 2), CLAY, { ...STONE, at: [side * 0.86, y + 0.92, zc + d / 2 + 0.04] });
    for (let k = 0; k < 4; k++) m.add(bevelCylinder(0.09, 0.09, 0.08, 20, 0.02), k % 2 ? 0xffc53d : JADE, { ...(k % 2 ? GOLD : POLISHED), at: [side * 0.86, y + 0.3 + k * 0.42, zc + d / 2 + 0.3], rot: [Math.PI / 2, 0, 0] });
  }
  m.add(bevelBox(2.4, 0.42, 0.62, 0.06, 2), LIME[2], { ...STONE, at: [0, y + 2.02, zc + d / 2 + 0.05] });
  // Roof: cornice, a sloping frieze and a pierced comb.
  course(m, rand, { at: [0, 0, zc], w: w + 0.5, d: d + 0.5, y: y + 2, h: 0.3, size: 0.9, depth: 1.2, gone: 0, sides: ['front', 'left', 'right', 'back'] });
  for (let i = 0; i < 2; i++) course(m, rand, { at: [0, 0, zc], w: w - 0.1 - i * 0.7, d: d - 0.1 - i * 0.7, y: y + 2.3 + i * 0.34, h: 0.34, size: 0.75, depth: 0.9, colors: i ? LIME : [CLAY, 0xa24a2a, 0xc0623a], gone: 0.04, sides: ['front', 'left', 'right', 'back'] });
  m.add(bevelBox(w - 1.6, 0.2, d - 1.4, 0.04, 1), LIME[2], { ...STONE, at: [0, y + 2.95, zc] });
  const comb = y + 3;
  for (let i = 0; i < 7; i++) {
    const x = (i - 3) * 0.44;
    const h = 1.35 - Math.abs(i - 3) * 0.24;
    if (i === 5) {
      m.add(bevelBox(0.4, 0.4, 0.36, 0.05, 1), LIME[1], { ...STONE, at: [x, comb + 0.2, zc], rot: [0, 0, 0.06] });
      continue;
    }
    m.add(bevelBox(0.41, h, 0.36, 0.05, 1), LIME[i % 5], { ...STONE, at: [x, comb + h / 2, zc] });
    m.add(new THREE.ConeGeometry(0.19, 0.3, 20), JADE, { ...POLISHED, at: [x, comb + h + 0.13, zc] });
  }
  // The Keeper's face looks out from the comb.
  m.sculpt(place(blend(0.05, keeperHead(), leafCrest([0, 0.75, 0.05], 0.8)), [0, comb + 0.45, zc + 0.28], [-0.2, 0, 0], 0.5), 0xffc23c, {
    cell: 0.036, min: [-0.85, comb - 0.25, zc - 0.25], max: [0.85, comb + 1.55, zc + 1.05], metalness: 0.65, roughness: 0.28, glow: 0.1,
  });
  m.pair(new THREE.SphereGeometry(0.14, 24, 16), JADE, { ...POLISHED, glow: 0.7, at: [0.235, comb + 0.62, zc + 0.6] });
}

/** Stone lip of the plaza pools, `w` by `d`. */
export function basin(w: number, d: number): Model {
  const m = new Model();
  const rand = seeded(0xba5);
  course(m, rand, { w: w + 0.6, d: d + 0.6, y: -0.15, h: 0.5, size: 0.7, depth: 0.32, gone: 0, sides: ['front', 'left', 'right', 'back'], bevel: 0.05 });
  m.add(new THREE.BoxGeometry(w, 0.05, d), 0x1c6a5c, { at: [0, -0.02, 0], roughness: 0.4 });
  for (const x of [-1, 1]) for (const z of [-1, 1]) m.add(new THREE.SphereGeometry(0.15, 22, 16), JADE, { ...POLISHED, at: [x * (w / 2 + 0.15), 0.44, z * (d / 2 + 0.15)] });
  return m;
}

/** Middle of the great fig that grips the temple's east shoulder, in temple space. */
export const FIG: V3 = [5, H * 2, -9.6];

/** Trunk and roots of the fig: they pour over each terrace and down its face. */
export function figRoots(): Model {
  const rand = seeded(0xf16);
  const m = new Model();
  const [fx, fy, fz] = FIG;
  for (let i = 0; i < 11; i++) {
    const a = -0.15 + i * 0.19 + (rand() - 0.5) * 0.08;
    const [dx, dz] = [Math.cos(a), Math.sin(a)];
    const pts: V3[] = [[fx + dx * 0.15, fy + 0.7, fz + dz * 0.15], [fx + dx * 0.55, fy + 0.12, fz + dz * 0.55]];
    let [x, z] = [fx + dx * 0.55, fz + dz * 0.55];
    for (let t = 1; t >= (i % 3 === 1 ? 1 : 0); t--) {
      // Walk outward to the terrace's edge, then hang down its face.
      let k = 0;
      while (x + dx * k < TIERS[t].w / 2 + 0.2 && z + dz * k < TIERS[t].front + 0.2 && k < 9) k += 0.05;
      const [mx, mz] = [x + dx * k * 0.5 + dz * (rand() - 0.5) * 0.7, z + dz * k * 0.5 - dx * (rand() - 0.5) * 0.7];
      [x, z] = [x + dx * k, z + dz * k];
      if (k > 0.4) pts.push([mx, (t + 1) * H + 0.07, mz]);
      pts.push([x, (t + 1) * H - 0.02, z], [x + dx * 0.05, t * H + 0.9, z + dz * 0.05]);
      [x, z] = [x + dx * 0.12, z + dz * 0.12];
    }
    const last = pts[pts.length - 1];
    pts.push([last[0] + dx * 0.3, Math.max(0.02, last[1] - 0.85), last[2] + dz * 0.3]);
    const r = 0.13 + rand() * 0.1;
    m.add(sweep(pts, (t) => r * (1 - t * 0.6) + 0.015, 60, 9), i % 2 ? 0x8d6c4b : 0x7b5c40, { finish: 'wood' });
  }
  const trunk = blend(
    0.25,
    limb([fx, fy - 0.1, fz], [fx + 0.1, fy + 1.9, fz - 0.05], 0.46, 0.28),
    ...[0, 1, 2, 3, 4].map((i) => limb([fx + Math.cos(i * 1.257) * 0.65, fy - 0.1, fz + Math.sin(i * 1.257) * 0.6], [fx, fy + 0.95, fz], 0.13, 0.16)),
    ...[0.4, 2.3, 4.2].map((a) => limb([fx + 0.08, fy + 1.5, fz], [fx + Math.cos(a) * 0.95, fy + 2.4, fz + Math.sin(a) * 0.8], 0.16, 0.09)),
  );
  m.sculpt(trunk, 0x856547, { cell: 0.075, min: [fx - 1.2, fy - 0.25, fz - 1.1], max: [fx + 1.3, fy + 2.6, fz + 1.1], finish: 'wood' });
  return m;
}

/** The jade slide's supports and channel, in world space, following `path`. */
export function slide(path: THREE.Curve<THREE.Vector3>): Model {
  const m = new Model();
  const n = 72;
  const R = 0.62;
  const pos: number[] = [];
  const idx: number[] = [];
  const p = new THREE.Vector3();
  const t = new THREE.Vector3();
  const side = new THREE.Vector3();
  const lift = new THREE.Vector3();
  // Half-pipe cross-section: inner bowl, lip, outer shell.
  const ring: [number, number][] = [];
  for (let k = 0; k <= 10; k++) ring.push([-Math.cos((k / 10) * Math.PI) * R, -Math.sin((k / 10) * Math.PI) * R * 0.72]);
  for (let k = 10; k >= 0; k--) ring.push([-Math.cos((k / 10) * Math.PI) * (R + 0.17), 0.03 - Math.sin((k / 10) * Math.PI) * (R + 0.1)]);
  for (let i = 0; i <= n; i++) {
    path.getPointAt(i / n, p);
    path.getTangentAt(i / n, t);
    side.set(t.z, 0, -t.x).normalize();
    lift.crossVectors(t, side).normalize();
    for (const [x, y] of ring) pos.push(p.x + side.x * x + lift.x * y, p.y + y * lift.y, p.z + side.z * x + lift.z * y);
    if (i < n) for (let k = 0; k < ring.length; k++) {
      const a = i * ring.length + k;
      const b = i * ring.length + ((k + 1) % ring.length);
      idx.push(a, b, a + ring.length, b, b + ring.length, a + ring.length);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  m.add(geo, JADE, { ...POLISHED, paint: (c, x, y, z) => void c.multiplyScalar(0.78 + 0.3 * Math.abs(Math.sin((x + y + z) * 2.2))) });
  // Gold bands, and arched piers down to the ground.
  const rand = seeded(0x51d);
  for (let i = 0; i <= 6; i++) {
    const u = 0.06 + (i / 6) * 0.88;
    path.getPointAt(u, p);
    path.getTangentAt(u, t);
    const yaw = Math.atan2(t.x, t.z);
    m.add(new THREE.TorusGeometry(R + 0.15, 0.06, 10, 28, Math.PI), 0xffc53d, { ...GOLD, at: [p.x, p.y, p.z], rot: [0, yaw, Math.PI] });
    const h = p.y - 0.75;
    if (h < 0.5 || i === 0) continue;
    const rows = Math.max(1, Math.round(h / 0.5));
    for (let k = 0; k < rows; k++) m.add(bevelBox(0.72 - (k % 2) * 0.05, h / rows + 0.02, 0.6, 0.06, 1), LIME[Math.floor(rand() * 5)], { ...STONE, at: [p.x, -0.9 + ((k + 0.5) / rows) * (h + 0.95), p.z], rot: [0, yaw, 0], scale: [1, (h + 0.95) / h, 1] });
    m.add(bevelBox(1.45, 0.24, 0.72, 0.06, 2), LIME[2], { ...STONE, at: [p.x, p.y - 0.78, p.z], rot: [0, yaw, 0] });
  }
  return m;
}

/** Mouth of the sealed tunnel: the Keeper's gaping jaws set in a mossy mound, facing +z. */
export function tunnelMouth(): Model {
  const m = new Model();
  const rand = seeded(0x7a1);
  const mound = blend(0.35, ellipsoid([0, 0.2, -1], [1.9, 1.75, 1.5]), ball(-1.35, 0.2, -0.3, 0.75), ball(1.4, 0.1, -0.4, 0.8));
  const face = place(blend(0.05, keeperHead(), leafCrest([0, 0.7, 0.1], 0.7)), [0, 1.7, 0.05], [-0.25, 0, 0], 1);
  const throat = blend(0.1, block([0, 0.45, 0.4], [0.72, 0.95, 1.5], 0.35));
  m.sculpt(carve(0.08, blend(0.15, mound, face), throat), 0xa08a64, { cell: 0.07, min: [-2.4, -0.1, -2.6], max: [2.4, 3.6, 1.3], finish: 'stone' });
  m.add(bevelBox(1.5, 1.5, 0.1, 0.02, 1), 0x0d1a16, { at: [0, 0.65, -0.9], roughness: 1 });
  m.pair(new THREE.SphereGeometry(0.26, 28, 20), JADE, { ...POLISHED, glow: 0.8, at: [0.46, 2.12, 0.65] });
  for (let i = 0; i < 6; i++) m.add(new THREE.ConeGeometry(0.1, 0.28, 16), 0xf0dfb8, { at: [(i - 2.5) * 0.22, 1.26 - Math.abs(i - 2.5) * 0.03, 0.72], rot: [Math.PI, 0, 0], roughness: 0.4 });
  for (let i = 0; i < 3; i++) m.add(bevelBox(1.9 - i * 0.12, 0.14, 0.5, 0.04, 1), LIME[i], { ...STONE, at: [0, 0.02 - i * 0.03, 0.6 + i * 0.45], rot: [0, (rand() - 0.5) * 0.06, 0] });
  return m;
}

// ------------------------------------------------------------------ ruins

/** Round shaft with flutes cut into it. */
function flutedDrum(r0: number, r1: number, h: number): THREE.BufferGeometry {
  const geo = bevelCylinder(r1, r0, h, 60, 0.035, 2);
  const pos = geo.getAttribute('position');
  for (let i = 0; i < pos.count; i++) {
    const [x, z] = [pos.getX(i), pos.getZ(i)];
    const r = Math.hypot(x, z);
    if (r < r1 * 0.85) continue;
    const k = 1 - 0.07 * Math.max(0, Math.cos(Math.atan2(z, x) * 12)) ** 0.7;
    pos.setX(i, x * k);
    pos.setZ(i, z * k);
  }
  geo.computeVertexNormals();
  return geo;
}

/** Fluted column; kinds 0-1 stand whole, 2-3 are snapped off. */
export function column(kind: number): Model {
  const m = new Model();
  const rand = seeded(0xc01 + kind);
  m.add(bevelBox(1.05, 0.3, 1.05, 0.06, 2), LIME[3], { ...STONE, at: [0, 0.08, 0] });
  m.add(bevelCylinder(0.46, 0.5, 0.18, 40, 0.06), LIME[0], { ...STONE, at: [0, 0.3, 0] });
  const drums = [4, 4, 2, 3][kind];
  for (let i = 0; i < drums; i++) {
    m.add(flutedDrum(0.4 - i * 0.012, 0.388 - i * 0.012, 0.72), LIME[(i + kind) % 5], { ...STONE, at: [(rand() - 0.5) * 0.05, 0.76 + i * 0.73, (rand() - 0.5) * 0.05], rot: [0, rand(), 0] });
    if (i === 1) m.add(new THREE.TorusGeometry(0.385, 0.045, 12, 40), JADE, { ...POLISHED, at: [0, 0.76 + i * 0.73 + 0.36, 0], rot: [Math.PI / 2, 0, 0] });
  }
  const top = 0.4 + drums * 0.73;
  if (kind < 2) {
    m.add(bevelCylinder(0.58, 0.38, 0.26, 40, 0.05), LIME[2], { ...STONE, at: [0, top + 0.12, 0] });
    m.add(bevelBox(1.12, 0.26, 1.12, 0.06, 2), LIME[0], { ...STONE, at: [0, top + 0.37, 0] });
    for (const a of [0, 1, 2, 3]) m.add(bevelCylinder(0.13, 0.13, 0.08, 24, 0.02), CLAY, { ...STONE, at: [Math.sin((a * Math.PI) / 2) * 0.57, top + 0.37, Math.cos((a * Math.PI) / 2) * 0.57], rot: [Math.PI / 2, 0, (-a * Math.PI) / 2] });
  } else {
    // A jagged stump.
    const cut = (x: number, z: number) => top + 0.22 + x * 0.55 + Math.sin(x * 11) * 0.06 + Math.sin(z * 13 + 1) * 0.07;
    m.sculpt((x, y, z) => Math.max(Math.hypot(x, z) - 0.36, (y - cut(x, z)) * 0.7, top - 0.1 - y), LIME[1], { cell: 0.05, min: [-0.4, top - 0.12, -0.4], max: [0.4, top + 0.6, 0.4], finish: 'stone' });
  }
  return m;
}

/** A toppled column lying along x, broken into drums. */
export function fallenColumn(): Model {
  const m = new Model();
  let x = -1.5;
  for (const [l, z, yaw, tilt] of [[0.74, 0, 0.05, 0], [0.74, 0.06, -0.04, 0], [0.74, -0.05, 0.16, 0.03], [0.6, 0.22, -0.4, 0.06]]) {
    m.add(flutedDrum(0.38, 0.375, l), LIME[Math.floor(Math.abs(x * 7)) % 5], { ...STONE, at: [x, 0.3, z], rot: [x * 3, yaw, Math.PI / 2 + tilt] });
    x += l + (l < 0.7 ? 0 : 0.03) + 0.12 * Math.abs(yaw) * 3;
  }
  m.add(bevelBox(0.95, 0.26, 0.95, 0.06, 2), LIME[2], { ...STONE, at: [x + 0.25, 0.32, 0.1], rot: [0.2, 0.5, 1.15] });
  return m;
}

/** Tumbled masonry; three arrangements. */
export function rubble(kind: number): Model {
  const m = new Model();
  const rand = seeded(0x4bb + kind * 5);
  for (let i = 0; i < 7; i++) {
    const s = 0.32 + rand() * 0.42;
    const a = i * 2.4;
    const d = 0.25 + Math.sqrt(i) * 0.42;
    m.add(bevelBox(s * 1.45, s, s * 1.05, 0.06, 2), LIME[Math.floor(rand() * 5)], { ...STONE, at: [Math.cos(a) * d * 1.2, s * 0.36 + (i < 2 ? 0.28 : 0), Math.sin(a) * d], rot: [(rand() - 0.5) * 0.5, rand() * 3, (rand() - 0.5) * 0.5] });
  }
  for (let i = 0; i < 9; i++) m.add(new THREE.DodecahedronGeometry(0.07 + rand() * 0.09, 0), LIME[i % 5], { ...STONE, at: [(rand() - 0.5) * 2.7, 0.04, (rand() - 0.5) * 2.1], rot: [rand() * 3, rand() * 3, 0] });
  // A fallen carving among them.
  keyMotif(m, [0.35, 0.3, 0.92], 0.4, kind % 2 ? JADE : CLAY, 0.3);
  return m;
}

/** Gateway of two pillars and a carved lintel. `w` and `h` measure the opening. */
export function gateway(w: number, h: number, face: boolean): Model {
  const m = new Model();
  const rand = seeded(0x6a7e + Math.round(w * 10));
  for (const side of [-1, 1]) {
    const x = side * (w / 2 + 0.1);
    m.add(bevelBox(1.15, 0.36, 1.15, 0.06, 2), LIME[3], { ...STONE, at: [x, 0.1, 0] });
    const n = Math.round(h / 0.52);
    for (let i = 0; i < n; i++) m.add(bevelBox(0.84 + (i % 2) * 0.06, h / n - 0.02, 0.84 + ((i + 1) % 2) * 0.06, 0.06, 2), LIME[Math.floor(rand() * 5)], { ...STONE, at: [x + (rand() - 0.5) * 0.04, 0.28 + (i + 0.5) * (h / n), (rand() - 0.5) * 0.04], rot: [0, (rand() - 0.5) * 0.05, 0] });
    keyMotif(m, [x, h * 0.62, 0.46], 0.5, JADE, 0, side);
  }
  const y = 0.28 + h;
  const span = w + 1.5;
  for (let i = 0; i < 3; i++) m.add(bevelBox(span / 3 - 0.02, 0.72, 1.05, 0.08, 2), LIME[(i * 2) % 5], { ...STONE, at: [(i - 1) * (span / 3), y + 0.36, 0], rot: [0, 0, i === 2 ? -0.012 : 0] });
  m.add(bevelBox(span + 0.35, 0.2, 1.3, 0.06, 2), CLAY, { ...STONE, at: [0, y + 0.8, 0] });
  for (let i = 0; i < 5; i++) if (i !== 3 || face) m.add(bevelBox(span / 5 - 0.1, 0.3, 0.8, 0.06, 2), LIME[(i + 1) % 5], { ...STONE, at: [(i - 2) * (span / 5), y + 1.03, 0], rot: [0, (rand() - 0.5) * 0.08, 0] });
  if (face) {
    m.sculpt(place(blend(0.05, keeperHead(), leafCrest([0, 0.75, 0.05], 0.85)), [0, y + 1.5, 0.25], [-0.45, 0, 0], 0.62), JADE, { cell: 0.044, min: [-1.05, y + 0.85, -0.75], max: [1.05, y + 2.7, 1.2], ...POLISHED, paint: intoJade(y + 1.6) });
    const turn = new THREE.Vector3(0.48, 0.21, 0.8).multiplyScalar(0.62).applyEuler(new THREE.Euler(-0.45, 0, 0));
    m.pair(new THREE.SphereGeometry(0.15, 24, 16), 0xffd257, { at: [turn.x, y + 1.5 + turn.y, 0.25 + turn.z], glow: 0.9, scale: [1, 0.8, 0.8] });
  }
  return m;
}

/** Crumbling watchtower: three storeys, the top one half gone. */
export function watchtower(): Model {
  const m = new Model();
  const rand = seeded(0x70e4);
  let y = -0.1;
  for (const [w, rows, core] of [[3.9, 4, 0x6a563c], [3.3, 4, DEEP], [2.8, 3, 0x6a563c]]) {
    m.add(bevelBox(w - 0.4, rows * 0.48, w - 0.4, 0.03, 1), core, { ...STONE, at: [0, y + rows * 0.24, 0] });
    for (let i = 0; i < rows; i++) course(m, rand, { w: w - i * 0.03, d: w - i * 0.03, y: y + i * 0.48, h: 0.48, size: 0.85, gone: 0.07 });
    y += rows * 0.48;
    course(m, rand, { w: w + 0.24, d: w + 0.24, y: y - 0.02, h: 0.24, size: 1, depth: 0.9, gone: 0.05, colors: [CLAY, 0xa24a2a, LIME[0]] });
    y += 0.2;
  }
  // Ragged battlements.
  for (const [x, z, h] of [[-1.1, 1.1, 0.8], [-0.45, 1.15, 0.45], [1.1, 1.1, 0.35], [-1.1, 0.4, 0.5], [-1.15, -0.4, 0.9], [1.15, -0.6, 0.6]]) m.add(bevelBox(0.52, h, 0.48, 0.05, 2), LIME[Math.floor(rand() * 5)], { ...STONE, at: [x, y + h / 2 - 0.05, z], rot: [0, 0, (rand() - 0.5) * 0.08] });
  // Doorway and windows, dark inside with carved frames.
  const opening = (x: number, yy: number, z: number, w: number, h: number) => {
    m.add(bevelBox(w, h, 0.12, 0.02, 1), 0x15201c, { at: [x, yy, z], roughness: 1 });
    for (const s of [-1, 1]) m.add(bevelBox(0.16, h + 0.1, 0.26, 0.04, 2), LIME[2], { ...STONE, at: [x + s * (w / 2 + 0.07), yy, z + 0.03] });
    m.add(bevelBox(w + 0.5, 0.2, 0.32, 0.05, 2), CLAY, { ...STONE, at: [x, yy + h / 2 + 0.12, z + 0.04] });
  };
  opening(0, 0.75, 1.95, 0.85, 1.35);
  opening(0, 3.1, 1.66, 0.5, 0.75);
  opening(0.5, 5, 1.41, 0.4, 0.55);
  return m;
}
export const TOWER_TOP = 5.7;

/** Brazier: a carved bowl on a stone post. The flame is added separately. */
export function brazier(): Model {
  const m = new Model();
  m.add(bevelBox(0.62, 0.22, 0.62, 0.05, 2), LIME[3], { ...STONE, at: [0, 0.06, 0] });
  m.add(bevelBox(0.42, 0.72, 0.42, 0.05, 2), LIME[0], { ...STONE, at: [0, 0.48, 0] });
  keyMotif(m, [0, 0.48, 0.21], 0.32, JADE);
  const bowl = [[0.02, 0.1], [0.3, 0.12], [0.41, 0.3], [0.46, 0.32], [0.47, 0.26], [0.36, 0.06], [0.2, -0.04], [0.02, -0.04]].map(([r, y]) => new THREE.Vector2(r, y));
  m.add(new THREE.LatheGeometry(bowl.reverse(), 40), 0xd9973a, { at: [0, 0.88, 0], metalness: 0.75, roughness: 0.34 });
  for (let i = 0; i < 9; i++) m.add(new THREE.DodecahedronGeometry(0.09, 0), i % 2 ? 0x3a2620 : 0xff6a22, { at: [Math.cos(i * 2.4) * 0.07 * Math.sqrt(i), 1.04, Math.sin(i * 2.4) * 0.07 * Math.sqrt(i)], glow: i % 2 ? 0 : 1.6, rot: [i, i * 2, 0] });
  return m;
}

/** The old stone bridge that never falls: three low arches, `len` long, deck level with the path, running along z. */
export function stoneBridge(len: number): Model {
  const rand = seeded(0x57b);
  const m = new Model();
  const W = 2.9;
  const n = 3;
  const bay = len / n;
  // Side walls with arches cut through, in dressed stone.
  const side = new THREE.Shape();
  side.moveTo(-len / 2, -1.3);
  for (let i = 0; i < n; i++) {
    const c = -len / 2 + (i + 0.5) * bay;
    const r = bay * 0.36;
    side.lineTo(c - r, -1.3);
    side.lineTo(c - r, -0.75);
    side.absellipse(c, -0.75, r, 0.5, Math.PI, 0, true, 0);
    side.lineTo(c + r, -1.3);
  }
  side.lineTo(len / 2, -1.3);
  side.lineTo(len / 2, -0.06);
  side.lineTo(-len / 2, -0.06);
  const body = new THREE.ExtrudeGeometry(side, { depth: W - 0.3, bevelEnabled: false, curveSegments: 20 });
  m.add(body, LIME[1], { ...STONE, at: [-(W - 0.3) / 2, 0, 0], rot: [0, Math.PI / 2, 0] });
  // Deck slabs.
  const rows = Math.round(len / 0.72);
  for (let i = 0; i < rows; i++) {
    const z = ((i + 0.5) / rows - 0.5) * len;
    const cut = -0.35 + rand() * 0.7;
    for (const [a, b] of [[-W / 2 + 0.16, cut], [cut, W / 2 - 0.16]]) {
      m.add(bevelBox(b - a - 0.03, 0.16, len / rows - 0.03, 0.035, 2), LIME[Math.floor(rand() * 5)], { ...STONE, at: [(a + b) / 2, -0.05 + rand() * 0.015, z], rot: [0, 0, (rand() - 0.5) * 0.01] });
    }
  }
  for (const s of [-1, 1]) {
    // Voussoirs round each arch.
    for (let i = 0; i < n; i++) {
      const c = -len / 2 + (i + 0.5) * bay;
      for (let k = 0; k < 9; k++) {
        const a = Math.PI * ((k + 0.5) / 9);
        m.add(bevelBox(0.14, 0.24, (Math.PI * bay * 0.3) / 9, 0.025, 1), LIME[(k + i) % 5], { ...STONE, at: [s * (W / 2 - 0.11), -0.75 + Math.sin(a) * 0.62, c - Math.cos(a) * bay * 0.4], rot: [Math.PI / 2 - a, 0, 0] });
      }
    }
    // Low kerb, with a stone or two missing, and jade-capped posts.
    for (let i = 0; i < rows; i++) {
      if (rand() < 0.12) continue;
      m.add(bevelBox(0.26, 0.24, len / rows - 0.03, 0.045, 2), LIME[Math.floor(rand() * 5)], { ...STONE, at: [s * (W / 2 - 0.05), 0.08, ((i + 0.5) / rows - 0.5) * len], rot: [0, (rand() - 0.5) * 0.06, 0] });
    }
    for (const e of [-1, 1]) {
      const at = e * (len / 2 - 0.1);
      m.add(bevelBox(0.5, 1.7, 0.5, 0.06, 2), LIME[2], { ...STONE, at: [s * (W / 2 + 0.05), 0, at] });
      m.add(bevelBox(0.64, 0.16, 0.64, 0.05, 2), LIME[3], { ...STONE, at: [s * (W / 2 + 0.05), 0.9, at] });
      m.add(new THREE.SphereGeometry(0.21, 28, 20), JADE, { ...POLISHED, at: [s * (W / 2 + 0.05), 1.13, at] });
      if (e > 0) keyMotif(m, [s * (W / 2 + 0.05), 0.42, at + 0.26], 0.36, JADE, 0, s);
    }
  }
  return m;
}

/** Shallow gold dish by the altar, where the offering piles up. */
export function offeringDish(): Model {
  const m = new Model();
  m.add(bevelBox(1.35, 0.16, 1.15, 0.05, 2), LIME[2], { ...STONE, at: [0, -0.02, 0] });
  const rim = [[0.02, 0.07], [0.44, 0.07], [0.56, 0.17], [0.6, 0.17], [0.52, 0.04], [0.02, 0.03]].map(([r, y]) => new THREE.Vector2(r, y));
  m.add(new THREE.LatheGeometry(rim.reverse(), 48), 0xffc53d, { ...GOLD, scale: [1.05, 1, 0.85] });
  return m;
}
