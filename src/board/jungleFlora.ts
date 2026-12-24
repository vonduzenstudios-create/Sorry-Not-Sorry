import * as THREE from 'three';
import { Model } from '../render/model';
import { ball, blend, limb, type Sdf, type V3 } from '../render/sculpt';
import { seeded } from './decor';

/*
 * Jungle plants. Every builder returns a `Model` standing at the origin, to be
 * built once and planted many times. Leaves are real geometry: thin folded
 * blades whose normals are bent toward the plant's overall shape, so a crown
 * made of hundreds of them still shades like one soft mass.
 */

const LEAFY = { finish: 'foliage' } as const;
const up = new THREE.Vector3(0, 1, 0);

// ------------------------------------------------------------------ building blocks

/** Tube through `pts` with a radius that changes along the way; closed at both ends. */
export function sweep(pts: V3[], radius: (t: number) => number, steps = 16, sides = 8): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)));
  const frames = curve.computeFrenetFrames(steps, false);
  const pos: number[] = [];
  const nor: number[] = [];
  const idx: number[] = [];
  const n = new THREE.Vector3();
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const p = curve.getPointAt(t);
    const r = radius(t);
    for (let j = 0; j < sides; j++) {
      const a = (j / sides) * Math.PI * 2;
      n.copy(frames.normals[i]).multiplyScalar(Math.cos(a)).addScaledVector(frames.binormals[i], Math.sin(a));
      pos.push(p.x + n.x * r, p.y + n.y * r, p.z + n.z * r);
      nor.push(n.x, n.y, n.z);
      if (i < steps) {
        const [a0, a1] = [i * sides + j, i * sides + ((j + 1) % sides)];
        idx.push(a0, a1, a0 + sides, a1, a1 + sides, a0 + sides);
      }
    }
  }
  for (const end of [0, 1]) {
    const p = curve.getPointAt(end);
    const t = curve.getTangentAt(end).multiplyScalar(end ? 1 : -1);
    const c = pos.length / 3;
    pos.push(p.x + t.x * radius(end) * 0.6, p.y + t.y * radius(end) * 0.6, p.z + t.z * radius(end) * 0.6);
    nor.push(t.x, t.y, t.z);
    const ring = end ? steps * sides : 0;
    for (let j = 0; j < sides; j++) {
      const [a, b] = [ring + j, ring + ((j + 1) % sides)];
      idx.push(...(end ? [a, b, c] : [b, a, c]));
    }
  }
  return raw(pos, nor, idx);
}

function raw(pos: number[], nor: number[] | null, idx: number[]): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  if (nor) g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setIndex(idx);
  if (!nor) g.computeVertexNormals();
  return g;
}

export interface BladeSpec {
  len: number;
  /** Half-width along the leaf, t = 0 at the stem. */
  width: (t: number) => number;
  /** How far the tip arches down, as an angle. */
  droop?: number;
  /** Starting angle above the horizontal. */
  rise?: number;
  /** V-fold along the midrib. */
  fold?: number;
  steps?: number;
  across?: number;
  /** Wavy margins. */
  wave?: number;
}

/** One broad leaf growing out of the origin along +z. */
export function blade(o: BladeSpec): THREE.BufferGeometry {
  const steps = o.steps ?? 8;
  const across = o.across ?? 2;
  const pos: number[] = [];
  const idx: number[] = [];
  let y = 0;
  let z = 0;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const a = (o.rise ?? 0.6) - (o.droop ?? 1) * t;
    if (i) {
      y += (Math.sin(a) * o.len) / steps;
      z += (Math.cos(a) * o.len) / steps;
    }
    // Outlines raised to a fraction turn NaN a hair below zero at the tip.
    const w = o.width(t) || 0;
    for (let j = 0; j <= across; j++) {
      const k = (j / across) * 2 - 1;
      const lift = Math.abs(k) * w * (o.fold ?? 0.35) + Math.sin(t * 22 + k * 2) * (o.wave ?? 0) * Math.abs(k);
      pos.push(k * w, y + lift * Math.cos(a), z - lift * Math.sin(a));
      if (i < steps && j < across) {
        const p = i * (across + 1) + j;
        idx.push(p, p + across + 1, p + 1, p + 1, p + across + 1, p + across + 2);
      }
    }
  }
  return raw(pos, null, idx);
}

/** A feathered frond: a stem with paired leaflets, growing along +z. */
export function frond(len: number, pairs: number, leaflet: number, rise: number, droop: number, thick = 0.02): THREE.BufferGeometry {
  const pos: number[] = [];
  const nor: number[] = [];
  const idx: number[] = [];
  let y = 0;
  let z = 0;
  const n = new THREE.Vector3();
  const tri = (a: number[], b: number[], c: number[], d: number[], nx: number, ny: number, nz: number) => {
    const o = pos.length / 3;
    pos.push(...a, ...b, ...c, ...d);
    n.set(nx, ny, nz).normalize();
    for (let i = 0; i < 4; i++) nor.push(n.x, n.y, n.z);
    idx.push(o, o + 1, o + 2, o, o + 2, o + 3);
  };
  for (let i = 0; i <= pairs; i++) {
    const t = i / pairs;
    const a = rise - droop * t;
    const [y0, z0] = [y, z];
    const h = len / pairs;
    y += Math.sin(a) * h;
    z += Math.cos(a) * h;
    const w = thick * (1 - t * 0.8);
    tri([-w, y0, z0], [w, y0, z0], [w * 0.9, y, z], [-w * 0.9, y, z], 0, Math.cos(a), -Math.sin(a));
    // Leaflets are longest a third of the way along and sweep toward the tip.
    const l = leaflet * Math.sin(Math.min(1, 0.18 + t * 0.95) * Math.PI) ** 0.7 + leaflet * 0.12;
    const lw = h * 0.46;
    for (const s of [-1, 1]) {
      const tip = [s * l * 0.92, y - l * 0.32, z + l * 0.42 * Math.cos(a)];
      const mid = [s * l * 0.5, y - l * 0.05 + 0.01, z + l * 0.16];
      tri([0, y, z - lw * 0.4], [mid[0], mid[1], mid[2] - lw], tip, [mid[0], mid[1], mid[2] + lw], s * 0.35, 0.9, 0.12);
    }
  }
  return raw(pos, nor, idx);
}

interface Puff {
  c: V3;
  r: number;
  /** Height as a fraction of the radius. */
  flat?: number;
}

/** Hundreds of small pointed leaves shingled over a set of rounded masses. */
function leafCloud(puffs: Puff[], count: number, size: number, rand: () => number): THREE.BufferGeometry {
  const pos: number[] = [];
  const nor: number[] = [];
  const idx: number[] = [];
  const total = puffs.reduce((n, p) => n + p.r * p.r, 0);
  const dir = new THREE.Vector3();
  const side = new THREE.Vector3();
  const out = new THREE.Vector3();
  const lay = new THREE.Vector3();
  for (const p of puffs) {
    const flat = p.flat ?? 0.75;
    for (let i = 0; i < (count * p.r * p.r) / total; i++) {
      // Even spread over the sphere, skipping the underside nobody sees.
      const y = 1 - rand() * 1.45;
      const a = rand() * Math.PI * 2;
      const q = Math.sqrt(Math.max(0, 1 - y * y));
      dir.set(Math.cos(a) * q, y, Math.sin(a) * q);
      const at = [p.c[0] + dir.x * p.r, p.c[1] + dir.y * p.r * flat, p.c[2] + dir.z * p.r];
      // Leaves hang outward and down from the crown.
      out.copy(dir).setY(0).normalize().multiplyScalar(0.75);
      out.y = -0.35 - rand() * 0.45 + dir.y * 0.2;
      out.x += (rand() - 0.5) * 0.9;
      out.z += (rand() - 0.5) * 0.9;
      out.normalize();
      side.crossVectors(out, dir).normalize();
      lay.crossVectors(side, out).normalize();
      const s = size * (0.7 + rand() * 0.6);
      const o = pos.length / 3;
      const put = (l: number, w: number, h: number) => {
        pos.push(at[0] + out.x * l + side.x * w + lay.x * h, at[1] + out.y * l + side.y * w + lay.y * h, at[2] + out.z * l + side.z * w + lay.z * h);
        nor.push(dir.x * 0.7 + lay.x * 0.35 + side.x * w * 0.8, dir.y * 0.7 + 0.25 + lay.y * 0.35, dir.z * 0.7 + lay.z * 0.35 + side.z * w * 0.8);
      };
      put(-s * 0.3, 0, 0);
      put(s * 0.2, -s * 0.26, -s * 0.06);
      put(s * 0.2, s * 0.26, -s * 0.06);
      put(s * 0.75, 0, -s * 0.14);
      put(s * 0.22, 0, s * 0.05);
      idx.push(o, o + 1, o + 4, o, o + 4, o + 2, o + 1, o + 3, o + 4, o + 4, o + 3, o + 2);
    }
  }
  const g = raw(pos, nor, idx);
  g.normalizeNormals();
  return g;
}

/** Several tints of the same foliage, for a crown with depth. */
function crown(m: Model, puffs: Puff[], count: number, size: number, tints: number[], rand: () => number): void {
  const dark = new THREE.Color(tints[0]).multiplyScalar(0.4).getHex();
  for (const p of puffs) m.add(new THREE.IcosahedronGeometry(p.r * 0.93, 2), dark, { ...LEAFY, at: p.c, scale: [1, p.flat ?? 0.75, 1] });
  const base = Math.min(...puffs.map((p) => p.c[1] - p.r * 0.6));
  const top = Math.max(...puffs.map((p) => p.c[1] + p.r * 0.7));
  const share = [0.42, 0.36, 0.22];
  tints.forEach((tint, i) =>
    m.add(leafCloud(puffs, count * share[i], size, rand), tint, {
      ...LEAFY,
      // Sunlit on top, deep in shade below.
      paint: (c, _x, y) => void c.multiplyScalar(0.55 + 0.6 * THREE.MathUtils.smoothstep(y, base, top)),
    }),
  );
}

const TINTS: [number, number, number][] = [
  [0x2c7a30, 0x4a9c34, 0x7fc041],
  [0x1f6d42, 0x35905a, 0x5fb866],
  [0x3f7f22, 0x67a02c, 0xa3c43c],
];

// ------------------------------------------------------------------ trees

/** Rainforest giant with buttress roots and a layered crown; three kinds. */
export function canopyTree(kind: number): Model {
  const rand = seeded(0x7ee + kind * 97);
  const m = new Model();
  const h = 3.5 + kind * 0.3;
  const puffs: Puff[] = [{ c: [0, h + 0.75, 0], r: 1.25 }];
  const n = 5 + (kind % 2);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + rand();
    const d = 1.1 + rand() * 0.35;
    puffs.push({ c: [Math.cos(a) * d, h + (rand() - 0.35) * 0.7, Math.sin(a) * d], r: 0.78 + rand() * 0.28 });
  }
  const parts: Sdf[] = [limb([0, -0.3, 0], [0.08, h * 0.55, 0.05], 0.36, 0.22), limb([0.08, h * 0.55, 0.05], [0, h + 0.3, 0], 0.22, 0.13)];
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + rand() * 0.5;
    const r = 0.85 + rand() * 0.45;
    parts.push(limb([Math.cos(a) * 0.12, 1.15 + rand() * 0.3, Math.sin(a) * 0.12], [Math.cos(a) * r, -0.1, Math.sin(a) * r], 0.13, 0.085));
  }
  for (const p of puffs.slice(1)) parts.push(limb([0.06, h * 0.62, 0.03], [p.c[0] * 0.8, p.c[1] - 0.1, p.c[2] * 0.8], 0.12, 0.05));
  const moss = new THREE.Color(0x4d7a2a);
  m.sculpt(blend(0.22, ...parts), [0x8a6242, 0x7a6350, 0x94694a][kind], {
    cell: 0.095, min: [-1.5, -0.2, -1.5], max: [1.5, h + 0.5, 1.5], finish: 'wood',
    paint: (c, x, y, z) => void c.lerp(moss, THREE.MathUtils.clamp(0.75 - y * 0.55 + Math.sin(x * 9 + z * 7) * 0.2, 0, 0.75)),
  });
  crown(m, puffs, 640, 0.44, TINTS[kind], rand);
  // Lianas trailing from the crown.
  for (let i = 0; i < 3; i++) {
    const p = puffs[1 + ((i * 2) % n)];
    liana(m, [p.c[0] * 1.15, p.c[1] - 0.35, p.c[2] * 1.15], 1.1 + rand() * 1.1, rand);
  }
  return m;
}

/** The strangler fig's crown, for the trunk that stands on the temple. */
export function figCrown(): Model {
  const rand = seeded(0xf1c);
  const m = new Model();
  const puffs: Puff[] = [
    { c: [0, 0.55, -0.2], r: 1.15 }, { c: [1.15, 0.1, 0.35], r: 0.9 }, { c: [-0.95, 0.15, 0.3], r: 0.85 },
    { c: [0.2, 0, 0.95], r: 0.8 }, { c: [0.75, 0.25, -0.85], r: 0.85 }, { c: [-0.7, 0.35, -0.8], r: 0.8 },
  ];
  crown(m, puffs, 700, 0.4, TINTS[1], rand);
  for (const p of puffs.slice(1, 4)) liana(m, [p.c[0] * 1.15, p.c[1] - 0.35, p.c[2] * 1.15], 1 + rand() * 0.8, rand);
  return m;
}

/** A hanging vine with paired leaves, starting at `at`. */
export function liana(m: Model, at: V3, len: number, rand: () => number, tint = 0x4c9434): void {
  const pts: V3[] = [];
  const n = 5;
  const lean = rand() * 6;
  for (let i = 0; i <= n; i++) pts.push([at[0] + Math.sin(i * 1.4 + lean) * 0.07, at[1] - (i / n) * len, at[2] + Math.cos(i * 1.7 + lean) * 0.07]);
  m.add(sweep(pts, (t) => 0.026 - t * 0.012, 10, 5), 0x5d6b30, LEAFY);
  const g = blade({ len: 0.24, width: (t) => 0.075 * Math.sin(Math.min(1, t * 1.05 + 0.04) * Math.PI) ** 0.7, steps: 4, rise: -0.4, droop: 0.7 });
  for (let i = 0; i < len * 7; i++) {
    const t = i / (len * 7);
    m.add(g, i % 3 ? tint : 0x79b83e, { ...LEAFY, at: [at[0] + Math.sin(t * n * 1.4 + lean) * 0.07, at[1] - t * len, at[2] + Math.cos(t * n * 1.7 + lean) * 0.07], rot: [0, i * 2.4, 0], scale: 0.75 + rand() * 0.5 });
  }
}

/** A free-hanging curtain of vines, dropping from y = 0. */
export function vineCurtain(kind: number): Model {
  const rand = seeded(0x1a0 + kind);
  const m = new Model();
  for (let i = 0; i < 4; i++) liana(m, [(i - 1.5) * 0.24 + (rand() - 0.5) * 0.15, 0.05, rand() * 0.08], 0.7 + rand() * 1.1, rand, [0x4c9434, 0x3b8a45, 0x639c2f][kind % 3]);
  return m;
}

/** Leaning palm with ringed bark and long feathered fronds. */
export function palm(kind: number): Model {
  const rand = seeded(0xba1 + kind * 31);
  const m = new Model();
  const h = 3.1 + kind * 0.8;
  const lean = 0.55 + kind * 0.25;
  const at = (t: number): V3 => [lean * t * t, h * t - 0.15, 0.12 * Math.sin(t * 3)];
  m.add(sweep([0, 0.25, 0.5, 0.75, 1].map(at), (t) => 0.15 + 0.13 * (1 - t) ** 5 - 0.045 * t, 26, 12), 0xa07c52, { finish: 'wood', paint: (c, _x, y) => void c.multiplyScalar(0.72 + 0.36 * Math.abs(Math.sin(y * 13))) });
  for (let i = 1; i < 15; i++) {
    const t = i / 15;
    m.add(new THREE.TorusGeometry(0.128 + 0.13 * (1 - t) ** 5 - 0.035 * t, 0.024, 5, 10), 0x7d5d3a, { at: at(t), rot: [Math.PI / 2, lean * t * 0.35, 0], finish: 'wood' });
  }
  const [hx, hy, hz] = at(1);
  const n = 11;
  for (let i = 0; i < n; i++) {
    const inner = i % 3 === 0;
    const g = frond(inner ? 1.55 : 1.95 + rand() * 0.25, 13, 0.58, inner ? 1.15 : 0.55 + rand() * 0.25, inner ? 1.5 : 1.75, 0.028);
    m.add(g, [0x2f8f3c, 0x55a838, 0x3f9d46][i % 3], { ...LEAFY, at: [hx, hy, hz], rot: [0, (i / n) * Math.PI * 2 + rand() * 0.25, 0], paint: (c, x, _y, z) => void c.multiplyScalar(0.62 + 0.4 * Math.min(1, Math.abs(x) * 1.6 + z * 0.25)) });
  }
  for (let i = 0; i < 4; i++) m.add(new THREE.SphereGeometry(0.12, 12, 8), 0x9c5a2c, { at: [hx + Math.cos(i * 1.7) * 0.15, hy - 0.12, hz + Math.sin(i * 1.7) * 0.15], finish: 'wood' });
  return m;
}

/** A thicket of bamboo. */
export function bamboo(): Model {
  const rand = seeded(0xbab);
  const m = new Model();
  const leaf = blade({ len: 0.5, width: (t) => 0.05 * Math.sin(Math.min(1, t + 0.08) * Math.PI) ** 0.6, steps: 3, rise: 0.1, droop: 1.2 });
  for (let i = 0; i < 9; i++) {
    const a = i * 2.4;
    const d = 0.13 * Math.sqrt(i) * 1.5;
    const [x, z] = [Math.cos(a) * d, Math.sin(a) * d];
    const h = 2.6 + rand() * 1.5;
    const r = 0.055 + rand() * 0.025;
    const [tx, tz] = [Math.cos(a) * 0.08, Math.sin(a) * 0.08];
    const joints = Math.round(h / 0.45);
    for (let j = 0; j < joints; j++) {
      const y = (j + 0.5) * 0.45;
      const at: V3 = [x + tx * y * 0.8, y, z + tz * y * 0.8];
      m.add(new THREE.CylinderGeometry(r * 0.94, r, 0.44, 8, 1, true), [0x7fa638, 0x96b045, 0x6b9636][i % 3], { at, rot: [tz * 0.8, 0, -tx * 0.8], roughness: 0.35 });
      if (j > joints * 0.4) for (let k = 0; k < 3; k++) m.add(leaf, k % 2 ? 0x5fa338 : 0x84bb42, { ...LEAFY, at: [at[0], y + 0.2, at[2]], rot: [0, rand() * 6, 0], scale: 0.8 + rand() * 0.6 });
    }
  }
  return m;
}

// ------------------------------------------------------------------ undergrowth

/** Banana plant: a stout stem and huge torn paddles. */
export function banana(kind: number): Model {
  const rand = seeded(0xbaa + kind * 7);
  const m = new Model();
  m.add(sweep([[0, -0.1, 0], [0.03, 0.4, 0], [0, 0.95, 0.02]], (t) => 0.13 - t * 0.06, 8, 10), 0x8ba545, { ...LEAFY, roughness: 0.6 });
  const n = 7;
  for (let i = 0; i < n; i++) {
    const inner = i > 4;
    const tear = rand() * 9;
    const g = blade({
      len: (inner ? 1.15 : 1.45) * (0.85 + rand() * 0.3), rise: inner ? 1.35 : 1.02, droop: inner ? 0.9 : 1.75, fold: 0.22, steps: 16, across: 4, wave: 0.015,
      width: (t) => 0.27 * Math.sin(Math.min(1, t * 0.93 + 0.07) * Math.PI) ** 0.5 * (1 - 0.3 * Math.max(0, Math.sin(t * 26 + tear)) ** 6),
    });
    m.add(g, [0x3a9a3f, 0x58ae3a, 0x7cc046][i % 3], {
      ...LEAFY, at: [0, 0.82, 0], rot: [0, (i / n) * Math.PI * 2 * 1.6 + rand() * 0.3, 0],
      paint: (c, x, _y, z) => {
        // Pale midrib, darker toward the stem.
        if (Math.abs(x) < 0.02) c.lerp(new THREE.Color(0xc5dc7a), 0.6);
        c.multiplyScalar(0.68 + 0.4 * Math.min(1, z));
      },
    });
  }
  return m;
}

/** Heart-shaped elephant ears on tall stems. */
export function elephantEar(): Model {
  const rand = seeded(0xe1e);
  const m = new Model();
  const heart = blade({ len: 0.82, rise: -0.25, droop: 0.75, fold: 0.16, steps: 9, across: 4, wave: 0.02, width: (t) => 0.4 * Math.sqrt(Math.max(0, 1 - (t * 1.02 - 0.02) ** 1.5)) * smoothIn(t) });
  for (let i = 0; i < 8; i++) {
    const a = i * 2.4 + rand() * 0.4;
    const r = 0.22 + (i / 8) * 0.42;
    const h = 0.95 - (i / 8) * 0.55 + rand() * 0.12;
    const [x, z] = [Math.sin(a) * r, Math.cos(a) * r];
    m.add(sweep([[0, 0, 0], [x * 0.45, h * 0.65, z * 0.45], [x, h, z]], (t) => 0.024 - t * 0.008, 7, 6), 0x6f8f3a, LEAFY);
    m.add(heart, [0x2f8a4c, 0x3f9c46, 0x68b044][i % 3], { ...LEAFY, at: [x * 0.8, h + 0.03, z * 0.8], rot: [0, a, 0], scale: 0.75 + rand() * 0.35, paint: (c, px, _y, pz) => void (Math.abs(px) < 0.02 ? c.lerp(new THREE.Color(0xc8e08a), 0.55) : c.multiplyScalar(0.72 + pz * 0.4)) });
  }
  return m;
}
const smoothIn = (t: number) => 0.55 + 0.45 * Math.min(1, t * 6);

/** Arching fern. */
export function fern(): Model {
  const rand = seeded(0xfe4);
  const m = new Model();
  for (let i = 0; i < 11; i++) {
    const g = frond(0.72 + rand() * 0.22, 11, 0.2, i < 4 ? 1.25 : 0.85, i < 4 ? 1.5 : 1.55, 0.012);
    m.add(g, [0x3c9a3a, 0x5fb23e, 0x2f8748][i % 3], { ...LEAFY, at: [0, 0.03, 0], rot: [0, i * 2.4, 0], paint: (c, _x, _y, z) => void c.multiplyScalar(0.55 + z * 0.8) });
  }
  return m;
}

/** Broad flowering bush. */
export function flowerBush(petal: number, heart: number): Model {
  const rand = seeded(petal & 0xffff);
  const m = new Model();
  const puffs: Puff[] = [{ c: [0, 0.34, 0], r: 0.42 }, { c: [0.32, 0.24, 0.12], r: 0.3 }, { c: [-0.3, 0.24, 0.1], r: 0.31 }, { c: [0.02, 0.22, -0.3], r: 0.3 }];
  crown(m, puffs, 190, 0.21, TINTS[1], rand);
  const leaf = blade({ len: 0.13, width: (t) => 0.055 * Math.sin(Math.min(1, t * 0.86 + 0.14) * Math.PI) ** 0.5, rise: 0.55, droop: 0.7, steps: 4 });
  for (let i = 0; i < 9; i++) {
    const p = puffs[i % 4];
    const a = i * 2.4;
    const q = 0.45 + rand() * 0.4;
    const n = new THREE.Vector3(Math.cos(a) * q, 0.85, Math.sin(a) * q + 0.15).normalize();
    const at = new THREE.Vector3(...p.c).addScaledVector(n, p.r * 0.95);
    const turn = new THREE.Quaternion().setFromUnitVectors(up, n);
    for (let k = 0; k < 5; k++) {
      const e = new THREE.Euler().setFromQuaternion(turn.clone().multiply(new THREE.Quaternion().setFromAxisAngle(up, k * 1.2566 + a)));
      m.add(leaf, petal, { at: [at.x, at.y, at.z], rot: [e.x, e.y, e.z], roughness: 0.6, paint: (c, _x, _y, z) => void c.lerp(new THREE.Color(heart), 0.7 * Math.max(0, 1 - z * 14)) });
    }
    at.addScaledVector(n, 0.045);
    m.add(new THREE.CapsuleGeometry(0.014, 0.06, 3, 7), 0xffd35a, { at: [at.x, at.y, at.z], glow: 0.15 });
  }
  return m;
}

/** Heliconia: lobster-claw blooms over paddle leaves. */
export function heliconia(): Model {
  const rand = seeded(0x4e1);
  const m = new Model();
  for (let i = 0; i < 6; i++) {
    const g = blade({ len: 0.85 + rand() * 0.25, rise: 1.3, droop: 0.95, fold: 0.3, steps: 8, across: 2, width: (t) => 0.13 * Math.sin(Math.min(1, t * 0.85 + 0.15) * Math.PI) ** 0.7 });
    m.add(g, i % 2 ? 0x2f8f45 : 0x4ea53c, { ...LEAFY, rot: [0, i * 1.05 + 0.3, 0], paint: (c, _x, y) => void c.multiplyScalar(0.6 + y * 0.5) });
  }
  const claw = blade({ len: 0.2, rise: 0.75, droop: -0.5, fold: 1.1, steps: 4, width: (t) => 0.042 * (1 - t) ** 0.6 });
  for (const [x, z, h] of [[0.08, 0.1, 0.95], [-0.12, 0.02, 0.78]]) {
    m.add(sweep([[0, 0, 0], [x * 0.7, h * 0.5, z * 0.7], [x, h, z]], () => 0.014, 6, 6), 0x7a9a3a, LEAFY);
    for (let k = 0; k < 7; k++) m.add(claw, 0xf0452a, { at: [x * (0.62 + k * 0.06), h * (0.6 + k * 0.066), z * (0.62 + k * 0.06)], rot: [0, k % 2 ? 1.2 : -1.9, 0], roughness: 0.4, scale: 1.15 - k * 0.08, paint: (c, _x, _y, pz) => void c.lerp(new THREE.Color(0xffd23c), THREE.MathUtils.smoothstep(pz, 0.08, 0.16) * 0.9) });
  }
  return m;
}

/** Bromeliad: a rosette of stiff leaves blushing to pink at its heart. */
export function bromeliad(): Model {
  const m = new Model();
  const blush = new THREE.Color(0xf0386e);
  for (let i = 0; i < 16; i++) {
    const k = i / 16;
    const g = blade({ len: 0.42 - k * 0.2, rise: 0.45 + k * 0.85, droop: 0.9, fold: 0.5, steps: 5, width: (t) => 0.045 * (1 - t ** 2.5) + 0.004 });
    m.add(g, 0x4d9a3f, { ...LEAFY, at: [0, 0.03 + k * 0.04, 0], rot: [0, i * 2.4, 0], paint: (c, _x, _y, z) => void c.lerp(blush, THREE.MathUtils.smoothstep(k, 0.35, 0.8) * (1 - z)) });
  }
  return m;
}

/** A tuft of grass blades. */
export function grassTuft(kind: number): Model {
  const rand = seeded(0x6a5 + kind);
  const m = new Model();
  const root = new THREE.Color(0x1c4a1c);
  for (let i = 0; i < 7; i++) {
    const a = i * 2.4;
    const g = blade({ len: 0.22 + rand() * 0.2, rise: 1.45 - rand() * 0.35, droop: 0.7 + rand() * 0.5, across: 1, steps: 3, fold: 0, width: (t) => 0.017 * (1 - t ** 2) + 0.002 });
    // Upward normals keep tufts the same brightness as the turf they stand in.
    const n = g.getAttribute('normal');
    for (let k = 0; k < n.count; k++) n.setXYZ(k, 0, 1, 0);
    m.add(g, [0x4f9a34, 0x6fb03a, 0x3c8a3c][(i + kind) % 3], { ...LEAFY, at: [Math.sin(a) * 0.05, -0.02, Math.cos(a) * 0.05], rot: [0, a, 0], paint: (c, _x, y) => void c.lerp(root, 1 - THREE.MathUtils.smoothstep(y, 0, 0.2)) });
  }
  return m;
}

/** Small round-leaved ground cover with starry blossoms. */
export function groundCover(petal: number): Model {
  const rand = seeded(petal & 0xfff);
  const m = new Model();
  const leaf = blade({ len: 0.1, rise: 0.4, droop: 0.6, fold: 0.2, steps: 3, width: (t) => 0.042 * Math.sin(Math.min(1, t * 0.9 + 0.1) * Math.PI) ** 0.5 });
  for (let i = 0; i < 20; i++) {
    const a = i * 2.4;
    const d = Math.sqrt(i / 20) * 0.26;
    m.add(leaf, [0x3f8f3c, 0x5fa83e, 0x2f7d48][i % 3], { ...LEAFY, at: [Math.sin(a) * d, 0.05 + rand() * 0.05, Math.cos(a) * d], rot: [0, a + rand(), 0] });
  }
  const p = blade({ len: 0.055, rise: 0.4, droop: 0.5, fold: 0.1, steps: 2, width: (t) => 0.02 * Math.sin(Math.min(1, t * 0.85 + 0.15) * Math.PI) });
  for (let i = 0; i < 5; i++) {
    const a = i * 2.4 + 1;
    const d = 0.08 + rand() * 0.16;
    const at: V3 = [Math.sin(a) * d, 0.15 + rand() * 0.05, Math.cos(a) * d];
    for (let k = 0; k < 5; k++) m.add(p, petal, { at, rot: [0, k * 1.2566, 0], roughness: 0.6 });
    m.add(new THREE.OctahedronGeometry(0.014, 1), 0xffcf4a, { at: [at[0], at[1] + 0.012, at[2]] });
  }
  return m;
}

/** Bank-side reeds with velvety heads. */
export function reeds(): Model {
  const rand = seeded(0x4ee);
  const m = new Model();
  for (let i = 0; i < 10; i++) {
    const a = i * 2.4;
    const d = 0.05 + rand() * 0.2;
    const [x, z] = [Math.sin(a) * d, Math.cos(a) * d];
    m.add(blade({ len: 0.8 + rand() * 0.5, rise: 1.5, droop: 0.4 + rand() * 0.6, across: 2, steps: 5, fold: 0.6, width: (t) => 0.028 * (1 - t ** 3) }), i % 2 ? 0x5e9a3a : 0x86ad48, { ...LEAFY, at: [x, 0, z], rot: [0, a, 0], paint: (c, _x, y) => void c.multiplyScalar(0.55 + y * 0.5) });
    if (i % 3 === 0) {
      const h = 0.95 + rand() * 0.35;
      m.add(new THREE.CylinderGeometry(0.01, 0.014, h, 6), 0x8a9a4a, { at: [x, h / 2, z], ...LEAFY });
      m.add(new THREE.CapsuleGeometry(0.038, 0.2, 2, 7), 0x7a4524, { at: [x, h + 0.05, z], finish: 'fur' });
    }
  }
  return m;
}

/** Lotus: notched pads with veins, one or two in bloom. */
export function lotus(kind: number): Model {
  const rand = seeded(0x107 + kind);
  const m = new Model();
  const pad = (x: number, z: number, r: number, turn: number) => {
    const pos: number[] = [0, 0.012, 0];
    const idx: number[] = [];
    const n = 26;
    for (let ring = 1; ring <= 3; ring++) for (let i = 0; i <= n; i++) {
      const a = 0.17 + (i / n) * (Math.PI * 2 - 0.34);
      const q = (ring / 3) * r * (1 + (ring === 3 ? Math.sin(i * 1.3) * 0.025 : 0));
      pos.push(Math.cos(a) * q, 0.012 + (ring === 3 ? 0.035 : ring === 2 ? 0.004 : 0), Math.sin(a) * q);
    }
    for (let i = 0; i < n; i++) {
      idx.push(0, i + 2, i + 1);
      for (let ring = 0; ring < 2; ring++) {
        const a = 1 + ring * (n + 1) + i;
        idx.push(a, a + 1, a + n + 1, a + 1, a + n + 2, a + n + 1);
      }
    }
    m.add(raw(pos, null, idx), rand() < 0.5 ? 0x3f9a4a : 0x5aa83e, { ...LEAFY, at: [x, 0, z], rot: [0, turn, 0], roughness: 0.45, paint: (c, px, _y, pz) => void c.multiplyScalar(0.72 + 0.45 * Math.abs(Math.cos(Math.atan2(pz, px) * 6)) * (Math.hypot(px, pz) / r)) });
  };
  pad(0, 0, 0.38, rand() * 6);
  pad(0.52, 0.22, 0.25, rand() * 6);
  if (kind) pad(-0.3, 0.45, 0.2, rand() * 6);
  if (kind < 2) {
    const petal = blade({ len: 0.24, rise: 1.25, droop: 0.2, fold: 0.7, steps: 5, width: (t) => 0.066 * Math.sin(Math.min(1, t * 0.88 + 0.12) * Math.PI) ** 0.8 });
    const pink = new THREE.Color(kind ? 0xf2558f : 0xffd9ec);
    for (const [n, tilt, s] of [[9, 0.75, 1.05], [8, 0.35, 0.95], [5, 0.05, 0.8]]) {
      for (let i = 0; i < n; i++) {
        const e = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromAxisAngle(up, (i / n) * Math.PI * 2 + tilt).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), tilt)));
        m.add(petal, kind ? 0xffe3ee : 0xffffff, { at: [0.06, 0.05, -0.04], rot: [e.x, e.y, e.z], scale: s, roughness: 0.5, paint: (c, _x, y) => void c.lerp(pink, THREE.MathUtils.smoothstep(y, 0.05, 0.22) * 0.9) });
      }
    }
    m.add(new THREE.CylinderGeometry(0.045, 0.03, 0.06, 16), 0xffc93f, { at: [0.06, 0.12, -0.04], glow: 0.2 });
  }
  return m;
}

/** Glowing-capped mushrooms in a little family. */
export function mushrooms(cap: number, glow: number): Model {
  const m = new Model();
  for (const [x, z, s, lean] of [[0, 0, 1, 0.08], [0.17, 0.08, 0.62, -0.25], [-0.13, 0.13, 0.48, 0.3], [0.05, -0.15, 0.4, -0.1]]) {
    m.add(sweep([[x, 0, z], [x + lean * 0.03, 0.14 * s, z], [x + lean * 0.12, 0.27 * s, z]], (t) => (0.045 - t * 0.014) * s, 6, 10), 0xf3e4cc);
    const pts = [[0.01, 0.13], [0.07, 0.122], [0.13, 0.09], [0.168, 0.035], [0.172, 0.0], [0.15, -0.012], [0.08, 0.004], [0.02, 0.012]].map(([r, y]) => new THREE.Vector2(r * s, y * s));
    m.add(new THREE.LatheGeometry(pts.reverse(), 24), cap, { at: [x + lean * 0.12, 0.26 * s, z], rot: [0, 0, -lean], roughness: 0.32, glow, paint: (c, px, _y, pz) => void c.lerp(new THREE.Color(0xfff2d8), Math.hypot(px, pz) > 0.13 * s ? 0.25 : 0) });
    for (let i = 0; i < 6; i++) {
      const a = i * 2.4;
      const r = (0.035 + i * 0.017) * s;
      m.add(new THREE.SphereGeometry(0.014 * s * (1.4 - i * 0.1), 8, 6), 0xfff4dc, { at: [x + lean * 0.12 + Math.cos(a) * r, (0.26 + 0.128 - (r / s) ** 2 * 3.4) * s, z + Math.sin(a) * r], scale: [1, 0.5, 1] });
    }
  }
  return m;
}

/** Hollow fallen trunk, half gone to moss and ferns. */
export function fallenLog(): Model {
  const rand = seeded(0x106);
  const m = new Model();
  const moss = new THREE.Color(0x4f8427);
  const body = blend(0.12, limb([-1.25, 0.26, 0], [1.15, 0.3, 0.08], 0.34, 0.29), limb([0.35, 0.4, 0], [0.62, 0.95, 0.25], 0.1, 0.07), limb([-0.9, 0.3, 0], [-1.45, 0.08, 0.45], 0.14, 0.07), limb([-0.9, 0.3, 0], [-1.5, 0.12, -0.4], 0.14, 0.06));
  const hollow: Sdf = (x, y, z) => Math.max(body(x, y, z), -limb([0.75, 0.3, 0.07], [1.6, 0.31, 0.09], 0.17, 0.22)(x, y, z));
  m.sculpt(hollow, 0x7d5636, { cell: 0.055, min: [-1.8, -0.1, -0.6], max: [1.6, 1.1, 0.65], finish: 'wood', grain: 'x', paint: (c, x, y, z) => void c.lerp(moss, THREE.MathUtils.clamp((y - 0.38 + Math.sin(x * 6 + z * 4) * 0.08) * 5, 0, 0.9)) });
  const shelf = new THREE.SphereGeometry(0.14, 18, 8, 0, Math.PI, 0, Math.PI / 2);
  for (let i = 0; i < 5; i++) m.add(shelf, i % 2 ? 0xe8904a : 0xf4b765, { at: [-0.7 + i * 0.24, 0.3 + rand() * 0.12, 0.31], scale: [1, 0.35, 0.9], roughness: 0.6 });
  for (let i = 0; i < 6; i++) m.add(frond(0.34, 8, 0.1, 1.1, 1.5, 0.008), 0x55a63c, { ...LEAFY, at: [-0.45, 0.55, 0], rot: [0, i * 1.05, 0] });
  return m;
}

// ------------------------------------------------------------------ rocks

/** River-worn boulder; four shapes. */
export function boulder(kind: number): Model {
  const rand = seeded(0xb0d + kind * 13);
  const lumps: Sdf[] = [];
  for (let i = 0; i < 4; i++) lumps.push(ball((rand() - 0.5) * 0.55, 0.12 + rand() * 0.18, (rand() - 0.5) * 0.45, 0.28 + rand() * 0.16));
  const cuts = Array.from({ length: 7 }, () => {
    const n = new THREE.Vector3(rand() - 0.5, rand() * 0.7, rand() - 0.5).normalize();
    return [n, 0.36 + rand() * 0.1] as const;
  });
  const base = blend(0.2, ...lumps);
  // Flat facets knocked off a rounded mass.
  const rock: Sdf = (x, y, z) => {
    let d = base(x, y, z);
    for (const [n, h] of cuts) {
      const e = x * n.x + (y - 0.15) * n.y + z * n.z - h;
      const k = Math.max(0.05 - Math.abs(d - e), 0) / 0.05;
      d = Math.max(d, e) + k * k * 0.0125;
    }
    return d;
  };
  return new Model().sculpt(rock, [0x8c857a, 0x7c7a72, 0x9a8c78, 0x736f6c][kind], { cell: 0.06, min: [-0.8, -0.15, -0.8], max: [0.8, 0.8, 0.8], finish: 'stone' });
}

/** Towering limestone karst for the horizon, crowned with trees. */
export function karst(kind: number): Model {
  const rand = seeded(0xca5 + kind);
  const m = new Model();
  const h = 14;
  const r = (y: number, a: number) => (3.2 - y * 0.09 + Math.sin(y * 0.9 + kind) * 0.25) * (1 + Math.sin(a * 5 + y * 0.4) * 0.07 + Math.sin(a * 9 + kind) * 0.05) * Math.sqrt(Math.max(0.001, 1 - Math.max(0, (y - h + 2.5) / 2.5) ** 2));
  const green = new THREE.Color(0x4f8a45);
  m.sculpt((x, y, z) => Math.max((Math.hypot(x, z) - r(y, Math.atan2(z, x))) * 0.6, y - h), 0xa9a08c, { cell: 0.5, min: [-4.4, -0.5, -4.4], max: [4.4, h + 0.2, 4.4], finish: 'stone', paint: (c, x, y, z) => void c.lerp(green, THREE.MathUtils.clamp(Math.sin(y * 1.3 + x) * 0.5 + Math.sin(z * 1.4) * 0.3 + (y / h) * 0.45, 0, 0.85)) });
  const puffs: Puff[] = Array.from({ length: 7 }, (_, i) => ({ c: [Math.cos(i * 2.4) * 0.55 * Math.sqrt(i) * 1.2, h + 0.1 - i * 0.12, Math.sin(i * 2.4) * 0.55 * Math.sqrt(i) * 1.2] as V3, r: 1.35 - i * 0.05 }));
  crown(m, puffs, 260, 0.9, TINTS[kind % 3], rand);
  return m;
}
