import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { Model, modelMesh, type PartOptions } from '../render/model';
import { bevelBox, bevelCylinder } from '../render/refine';
import { blend, ellipsoid, ripple, type Sdf } from '../render/sculpt';
import { toon } from '../render/toon';
import { textTexture } from './decor';

/*
 * Building blocks shared by everything on Frostbite Peak: snow that settles
 * on things, logs, shingles, icicles, lit windows and carved signs.
 */

export const C = {
  snow: 0xe9eff9,
  snowShade: 0xa9bfe8,
  ice: 0xa8e0f5,
  iceDeep: 0x2f9fd0,
  log: 0x98602f,
  logDark: 0x643c28,
  logEnd: 0xe0ab6e,
  timber: 0x54301f,
  stone: 0x8d86a4,
  stoneDark: 0x5c5678,
  iron: 0x34344a,
  cream: 0xfff0d6,
  warm: 0xffb648,
  gold: 0xffc23a,
  red: 0xd22f3a,
  blue: 0x2766c9,
  green: 0x1f8a57,
  plum: 0x7a3aa6,
  teal: 0x169aa0,
  orange: 0xf47b20,
  rope: 0xc79a62,
} as const;

export const SNOWY = { roughness: 0.82, finish: 'plaster' } as const;
export const WOODY = { finish: 'wood' } as const;
export const IRONY = { finish: 'metal', roughness: 0.48 } as const;

const smooth = THREE.MathUtils.smoothstep;
const cache = new Map<string, THREE.BufferGeometry>();

/** Merges finished sub-models into one mesh, each with its own placement. */
export class Assembly {
  private parts: THREE.BufferGeometry[] = [];

  add(m: Model, at: [number, number, number] = [0, 0, 0], rot: [number, number, number] = [0, 0, 0], scale = 1): this {
    const g = m.geometry();
    g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(...at), new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)), new THREE.Vector3(scale, scale, scale)));
    this.parts.push(g);
    return this;
  }

  geometry(): THREE.BufferGeometry {
    const g = mergeGeometries(this.parts);
    for (const p of this.parts) p.dispose();
    this.parts = [];
    return g;
  }
}

/** Geometry built once per key and shared from then on. */
export function shared(key: string, build: () => Assembly | Model): THREE.BufferGeometry {
  let g = cache.get(key);
  if (!g) cache.set(key, (g = build().geometry()));
  g.name = key;
  return g;
}

export function model(key: string, build: () => Assembly | Model): THREE.Mesh {
  return modelMesh(shared(`frost:${key}`, build));
}

type Spot = { x: number; y: number; z: number; s: number; ry: number };

/** Copies of one model in a single draw. */
export function copies(geo: THREE.BufferGeometry, items: Spot[], shadow = true): THREE.InstancedMesh {
  const mesh = new THREE.InstancedMesh(geo, modelMesh(geo).material, items.length);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  items.forEach((it, i) => mesh.setMatrixAt(i, m.compose(new THREE.Vector3(it.x, it.y, it.z), q.setFromAxisAngle(up, it.ry), new THREE.Vector3(it.s, it.s, it.s))));
  mesh.castShadow = shadow;
  mesh.receiveShadow = true;
  return mesh;
}

/** Copies spread over the whole map, split into patches so off-screen ones cost nothing. */
export function forest(geo: THREE.BufferGeometry, items: Spot[], shadow = true, patch = 18): THREE.Group {
  const g = new THREE.Group();
  const cells = new Map<string, Spot[]>();
  for (const it of items) {
    const key = `${Math.round(it.x / patch)},${Math.round(it.z / patch)}`;
    cells.set(key, [...(cells.get(key) ?? []), it]);
  }
  for (const list of cells.values()) g.add(copies(geo, list, shadow));
  return g;
}

/** A small smooth ball for far fewer triangles than a sphere of the same finish. */
export const bead = (r: number, detail: 1 | 2 = 1) => new THREE.IcosahedronGeometry(r, detail);

/** Repeatable jitter in 0..1. */
export const jitter = (n: number) => {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
};

/** Lumpy settled snow: broad swells, never sharp. */
export const lumps = (amount: number, seed = 0) => (x: number, y: number, z: number) =>
  (Math.sin(x * 3.1 + seed) * Math.sin(z * 2.7 + seed * 1.7) + 0.5 * Math.sin(x * 6.3 + z * 5.1 + y * 3 + seed * 2)) * amount;

/** Snow goes a little blue where it curls under. */
export const snowPaint = (low: number, high: number) => (c: THREE.Color, _x: number, y: number) => void c.lerp(new THREE.Color(C.snowShade), (1 - smooth(y, low, high)) * 0.55);

/** A soft pillow of snow, for the tops of posts, rocks and shelves. */
export function pillow(m: Model, at: [number, number, number], r: [number, number, number], seed = 0, cell?: number): Model {
  const s = ripple(blend(r[1] * 0.8, ellipsoid([0, 0, 0], r), ellipsoid([r[0] * 0.35, r[1] * 0.25, r[2] * 0.1], [r[0] * 0.55, r[1] * 0.9, r[2] * 0.6])), lumps(r[1] * 0.12, seed));
  const cut: Sdf = (x, y, z) => Math.max(s(x, y, z), -r[1] * 0.45 - y);
  const size = Math.max(r[0], r[2]);
  return m.sculpt(cut, C.snow, { ...SNOWY, at, cell: cell ?? Math.max(0.03, size / 7.5), min: [-r[0] * 1.2, -r[1] * 0.6, -r[2] * 1.2], max: [r[0] * 1.2, r[1] * 1.6, r[2] * 1.2], paint: snowPaint(-r[1] * 0.5, r[1] * 0.3) });
}

/** A log with pale sawn ends, lying along x, y or z. */
export function log(m: Model, at: [number, number, number], len: number, r: number, axis: 'x' | 'y' | 'z', color: number = C.log, seg = 8): Model {
  const end = new THREE.Color(C.logEnd);
  const tone = 0.86 + jitter(at[0] * 3 + at[1] * 7 + at[2] * 5) * 0.28;
  return m.add(bevelCylinder(r, r, len, seg, r * 0.16, 1), color, {
    ...WOODY,
    at,
    rot: axis === 'x' ? [0, 0, Math.PI / 2] : axis === 'z' ? [Math.PI / 2, 0, 0] : [0, 0, 0],
    paint: (c, x, y, z) => {
      c.multiplyScalar(tone);
      if (Math.abs(y) > len / 2 - 0.004) c.copy(end).multiplyScalar(0.8 + 0.2 * Math.cos((Math.hypot(x, z) / r) * 16));
    },
  });
}

/** Four walls of stacked logs, notched and crossing at the corners. */
export function logWalls(m: Model, w: number, d: number, y0: number, h: number, color: number, r = 0.15): Model {
  const step = r * 1.78;
  const n = Math.round(h / step);
  for (let i = 0; i < n; i++) {
    const y = y0 + r * 0.9 + i * step;
    const over = 0.2 + jitter(i * 3.7) * 0.07;
    for (const s of [-1, 1]) {
      log(m, [0, y, (s * d) / 2], w + over * 2, r, 'x', color);
      if (i < n - 1 || h > 0) log(m, [(s * w) / 2, y + step * 0.5, 0], d + over * 2, r, 'z', color);
    }
  }
  // Chinking behind the logs so no light shows through.
  return m.add(new THREE.BoxGeometry(w - 0.02, h, d - 0.02), C.timber, { at: [0, y0 + h / 2, 0] });
}

/** Field of rounded shingles on a slope that starts at the origin and runs down +x, facing +y. */
function shingles(m: Model, len: number, depth: number, color: number, at: [number, number, number], rot: [number, number, number]): Model {
  const rows = Math.max(3, Math.round(len / 0.27));
  const cols = Math.round(depth / 0.25);
  const pos: number[] = [];
  const idx: number[] = [];
  const pitch = len / rows;
  const cw = depth / cols;
  for (let r = 0; r < rows; r++) {
    for (let c = -1; c < cols; c++) {
      const off = r % 2 ? 0.5 : 0;
      const z0 = Math.max(-depth / 2, -depth / 2 + (c + off) * cw + 0.008);
      const z1 = Math.min(depth / 2, -depth / 2 + (c + off + 1) * cw - 0.008);
      if (z1 - z0 < 0.03) continue;
      const lift = 0.05 + jitter(r * 13 + c) * 0.02;
      const x0 = r * pitch - 0.02;
      const x1 = (r + 1) * pitch + 0.055 + jitter(r * 7 + c * 3) * 0.02;
      const base = pos.length / 3;
      const zm = (z0 + z1) / 2;
      // Outline of the scalloped tail, top then bottom.
      const edge: [number, number][] = [[x0, z0], [x1 - cw * 0.3, z0], [x1 - cw * 0.08, z0 + (zm - z0) * 0.45], [x1, zm], [x1 - cw * 0.08, z1 - (z1 - zm) * 0.45], [x1 - cw * 0.3, z1], [x0, z1]];
      for (const dy of [lift, lift - 0.045]) for (const [x, z] of edge) pos.push(x, (dy * (x - x0)) / (x1 - x0) + 0.012 + (dy === lift ? 0.03 : 0), z);
      for (let k = 1; k < 6; k++) idx.push(base, base + k + 1, base + k);
      for (let k = 0; k < 6; k++) idx.push(base + k, base + k + 1, base + k + 7, base + k + 1, base + k + 8, base + k + 7);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  const flat = g.toNonIndexed();
  flat.computeVertexNormals();
  return m.add(flat, color, { ...WOODY, grain: 'x', at, rot, roughness: 0.6, paint: (c, x, _y, z) => void c.multiplyScalar(0.72 + 0.5 * jitter(Math.floor(x / pitch + 0.02) * 17 + Math.floor((z + depth / 2) / cw) * 5)) });
}

interface RoofSpec {
  w: number;
  d: number;
  /** Eave height, and how much higher the ridge is. */
  y: number;
  pitch: number;
  color: number;
  over?: number;
  /** How much of each slope still wears its snow, from the ridge down: [left, right]. */
  cover?: [number, number];
  seed?: number;
  cell?: number;
}

/** Pitched roof along z: rafters, shingles, bargeboards, a heavy snow blanket and icicles. */
export function snowyRoof(o: RoofSpec): Model {
  const m = new Model();
  const { w, d, y, pitch, color } = o;
  const over = o.over ?? 0.38;
  const cover = o.cover ?? [0.74, 0.8];
  const seed = o.seed ?? 1;
  const ang = Math.atan2(pitch, w / 2);
  const len = (w / 2 + over) / Math.cos(ang);
  const depth = d + 0.7;
  const ridge = y + pitch + 0.06;
  const trim = new THREE.Color(color).multiplyScalar(0.55).getHex();
  for (const s of [-1, 1]) {
    // Slope frame: origin at the ridge, +x running down toward the eave.
    const along = (k: number, up: number): [number, number] => [s * (Math.cos(ang) * k + Math.sin(ang) * up), ridge - Math.sin(ang) * k + Math.cos(ang) * up];
    const [bx, by] = along(len / 2, -0.06);
    m.add(bevelBox(len, 0.12, depth, 0.03, 1), C.logDark, { ...WOODY, grain: 'z', at: [bx, by, 0], rot: [0, 0, -s * ang] });
    const e = new THREE.Euler().setFromRotationMatrix(new THREE.Matrix4().makeRotationZ(-s * ang).multiply(new THREE.Matrix4().makeRotationY(s < 0 ? Math.PI : 0)));
    shingles(m, len, depth, color, [0, ridge, 0], [e.x, e.y, e.z]);
    // Bargeboards front and back, and exposed rafter tails.
    for (const z of [-1, 1]) {
      const [tx, ty] = along(len / 2 + 0.02, 0.02);
      m.add(bevelBox(len + 0.1, 0.24, 0.09, 0.025, 1), trim, { ...WOODY, grain: 'x', at: [tx, ty, (z * depth) / 2], rot: [0, 0, -s * ang] });
    }
    const [ex, ey] = along(len, -0.08);
    for (let z = -d / 2 + 0.15; z <= d / 2; z += 0.55) m.add(bevelBox(0.34, 0.11, 0.1, 0.02, 1), C.timber, { ...WOODY, at: [ex - s * 0.12, ey - 0.03, z], rot: [0, 0, -s * ang] });
    // Icicles hang wherever meltwater reaches the edge.
    const n = Math.round(depth * 4.2);
    for (let i = 0; i < n; i++) {
      const j = jitter(i * 5.3 + s * 9 + seed);
      if (j < 0.25) continue;
      icicle(m, [ex + s * 0.02, ey + 0.05, -depth / 2 + ((i + 0.5) / n) * depth], 0.1 + j * j * 0.42);
    }
  }
  // Snow: two sagging slabs that run together over the ridge.
  const th = 0.15;
  const slabs = ([-1, 1] as const).map((s, i): Sdf => {
    const reach = len * cover[i];
    const c = Math.cos(ang);
    const n = Math.sin(ang);
    return (x, yy, z) => {
      const px = x * s;
      const py = yy - ridge;
      const a = px * c - py * n;
      const b = px * n + py * c;
      // A slumped, scalloped lower edge.
      const lip = reach + Math.sin(z * 3.3 + seed + s) * 0.13 + Math.sin(z * 7.1 + seed * 2) * 0.05;
      const fat = th * (0.8 + 0.55 * smooth(a, reach * 0.4, reach)) + (Math.sin(a * 3 + seed) * Math.sin(z * 2.3 + s) + 0.6 * Math.sin(a * 5.3 + z * 4.1)) * 0.022;
      const qx = Math.max(a - lip + fat * 0.9, -a - 0.2);
      const qz = Math.abs(z) - depth / 2 - 0.03 + fat * 0.7;
      const qy = Math.abs(b - 0.1) - fat * 0.15;
      return Math.hypot(Math.max(qx, 0), Math.max(qy, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qy, qz), 0) - fat * 0.8;
    };
  });
  const hw = w / 2 + over + 0.35;
  m.sculpt(blend(0.22, ...slabs), C.snow, { ...SNOWY, cell: o.cell ?? 0.09, min: [-hw, y - 0.75, -depth / 2 - 0.25], max: [hw, ridge + 0.5, depth / 2 + 0.25] });
  return m;
}

export function icicle(m: Model, at: [number, number, number], h: number, r = 0.028 + h * 0.07): Model {
  return m.add(new THREE.ConeGeometry(r, h, 6), C.ice, { at: [at[0], at[1] - h / 2, at[2]], rot: [Math.PI, at[2] * 9, 0], roughness: 0.06, glow: 0.12 });
}

/** Triangular gable end of upright boards, facing +z. */
export function gableEnd(m: Model, w: number, pitch: number, y: number, z: number, color: number): Model {
  const n = Math.max(7, Math.round(w / 0.26) | 1);
  const bw = w / n;
  for (let i = 0; i < n; i++) {
    const x = -w / 2 + (i + 0.5) * bw;
    const h = pitch * (1 - Math.abs(x) / (w / 2));
    if (h < 0.05) continue;
    m.add(bevelBox(bw - 0.012, h, 0.13, 0.02, 1), color, { ...WOODY, at: [x, y + h / 2, z], paint: (c) => void c.multiplyScalar(0.85 + jitter(i * 3.1 + w) * 0.3) });
  }
  return m;
}

/** Framed window glowing from inside. `at` is the centre of the pane; faces +z. */
export function litWindow(m: Model, at: [number, number, number], w: number, h: number, o: { frame?: number; shutters?: number; box?: number; sill?: boolean } = {}): Model {
  const [x, y, z] = at;
  const frame = o.frame ?? C.cream;
  const ember = new THREE.Color(0xff7a22);
  m.add(new THREE.PlaneGeometry(w, h, 6, 6), 0xffc861, { at: [x, y, z + 0.02], glow: 1.15, roughness: 0.2, paint: (c, px, py) => void c.lerp(ember, 0.55 * smooth(Math.hypot(px / w, (py / h) * 0.8 - 0.1), 0.12, 0.6)) });
  // Curtains gathered to the sides.
  for (const s of [-1, 1]) for (let i = 0; i < 2; i++) m.add(new THREE.CapsuleGeometry(w * 0.045, h * 0.74, 3, 8), 0xe8643a, { at: [x + s * (w * 0.43 - i * w * 0.08), y, z + 0.025], glow: 0.35, finish: 'fabric' });
  const t = 0.075;
  for (const s of [-1, 1]) {
    m.add(bevelBox(t, h + t * 2, 0.12, 0.018, 1), frame, { ...WOODY, at: [x + s * (w / 2 + t / 2), y, z + 0.05] });
    m.add(bevelBox(w, t, 0.12, 0.018, 1), frame, { ...WOODY, grain: 'x', at: [x, y + s * (h / 2 + t / 2), z + 0.05] });
  }
  m.add(bevelBox(0.035, h, 0.07, 0.01, 1), frame, { at: [x, y, z + 0.05] });
  m.add(bevelBox(w, 0.035, 0.07, 0.01, 1), frame, { at: [x, y + h * 0.08, z + 0.05] });
  if (o.shutters !== undefined) {
    const sw = w * 0.36;
    for (const s of [-1, 1]) {
      const sx = x + s * (w / 2 + t + sw / 2 + 0.03);
      m.add(bevelBox(sw, h + 0.12, 0.06, 0.018, 1), o.shutters, { ...WOODY, at: [sx, y, z + 0.05] });
      for (const dy of [-0.28, 0.28]) m.add(bevelBox(sw * 0.86, 0.06, 0.035, 0.012, 1), frame, { ...WOODY, grain: 'x', at: [sx, y + dy * h, z + 0.085] });
    }
  }
  if (o.sill !== false) {
    m.add(bevelBox(w + 0.3, 0.07, 0.2, 0.02, 1), frame, { ...WOODY, grain: 'x', at: [x, y - h / 2 - t, z + 0.1] });
    pillow(m, [x, y - h / 2 - t + 0.07, z + 0.12], [w * 0.52, 0.055, 0.09], x + y, 0.04);
  }
  if (o.box !== undefined) {
    m.add(bevelBox(w * 0.9, 0.17, 0.17, 0.03, 1), C.logDark, { ...WOODY, grain: 'x', at: [x, y - h / 2 - 0.22, z + 0.15] });
    for (let i = 0; i < 5; i++) m.add(bead(0.06, 1), i % 2 ? o.box : C.green, { at: [x + (i - 2) * w * 0.18, y - h / 2 - 0.1, z + 0.17], finish: 'foliage' });
  }
  return m;
}

/** Plank door with iron straps, a wreath and a snowy canopy. `at` is the foot of the door; faces +z. */
export function door(m: Model, at: [number, number, number], w: number, h: number, color: number, canopy?: number): Model {
  const [x, y, z] = at;
  const n = 5;
  for (let i = 0; i < n; i++) m.add(bevelBox(w / n - 0.012, h, 0.09, 0.02, 1), color, { ...WOODY, at: [x + ((i + 0.5) / n - 0.5) * w, y + h / 2, z + 0.03], paint: (c) => void c.multiplyScalar(0.86 + jitter(i + w) * 0.26) });
  for (const s of [-1, 1]) m.add(bevelBox(0.12, h + 0.12, 0.17, 0.03, 1), C.timber, { ...WOODY, at: [x + s * (w / 2 + 0.06), y + h / 2 + 0.03, z + 0.04] });
  m.add(bevelBox(w + 0.36, 0.14, 0.19, 0.03, 1), C.timber, { ...WOODY, grain: 'x', at: [x, y + h + 0.07, z + 0.04] });
  for (const k of [0.2, 0.8]) m.add(bevelBox(w * 0.7, 0.06, 0.03, 0.012, 1), C.iron, { ...IRONY, at: [x - w * 0.12, y + h * k, z + 0.09] });
  m.add(bead(0.045, 1), C.gold, { at: [x + w * 0.36, y + h * 0.46, z + 0.11], finish: 'metal', roughness: 0.25 });
  // Pine wreath with berries.
  const wy = y + h * 0.62;
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    m.add(new THREE.ConeGeometry(0.05, 0.15, 6), i % 2 ? 0x1c7a4a : 0x2a9a5c, { at: [x + Math.cos(a) * 0.17, wy + Math.sin(a) * 0.17, z + 0.12], rot: [0.5, 0, a + (i % 3) * 0.4], finish: 'foliage' });
    if (i % 4 === 0) m.add(bead(0.028, 1), C.red, { at: [x + Math.cos(a + 0.2) * 0.17, wy + Math.sin(a + 0.2) * 0.17, z + 0.17], roughness: 0.2 });
  }
  if (canopy !== undefined) {
    const cy = y + h + 0.34;
    m.add(bevelBox(w + 0.62, 0.08, 0.78, 0.025, 1), canopy, { ...WOODY, grain: 'x', at: [x, cy, z + 0.36], rot: [0.3, 0, 0] });
    for (const s of [-1, 1]) m.add(new THREE.CapsuleGeometry(0.035, 0.52, 4, 10), C.timber, { ...WOODY, at: [x + s * (w / 2 + 0.16), cy - 0.24, z + 0.3], rot: [0.8, 0, 0] });
    pillow(m, [x, cy + 0.09, z + 0.36], [w / 2 + 0.3, 0.11, 0.38], x + 3, 0.06);
    for (let i = 0; i < 6; i++) icicle(m, [x + (i / 5 - 0.5) * (w + 0.5), cy - 0.12, z + 0.72], 0.08 + jitter(i + x) * 0.16);
  }
  return m;
}

/** Stone chimney with a snowy cap. Returns nothing: smoke rises from its top at `y1`. */
export function chimney(m: Model, x: number, z: number, y0: number, y1: number, w = 0.6): Model {
  const rows = Math.round((y1 - y0) / 0.24);
  const rh = (y1 - y0) / rows;
  m.add(new THREE.BoxGeometry(w * 0.86, y1 - y0, w * 0.86, 2, 1, 1), C.stoneDark, { at: [x, (y0 + y1) / 2, z] });
  for (let r = 0; r < rows; r++) {
    for (let side = 0; side < 4; side++) {
      const a = (side * Math.PI) / 2;
      const split = 0.35 + jitter(r * 5 + side) * 0.3;
      for (const [c, len] of [[split / 2 - 0.5, split], [split / 2, 1 - split]]) {
        const j = jitter(r * 3 + side * 7 + len * 11);
        m.add(bevelBox(w * len - 0.02, rh - 0.02, 0.13, 0.035, 1), j > 0.7 ? 0xa7917f : C.stone, {
          finish: 'stone',
          at: [x + Math.cos(a) * c * w + Math.sin(a) * w * 0.44, y0 + (r + 0.5) * rh, z - Math.sin(a) * c * w + Math.cos(a) * w * 0.44],
          rot: [0, a, 0],
          paint: (k) => void k.multiplyScalar(0.75 + j * 0.4),
        });
      }
    }
  }
  m.add(bevelBox(w * 1.24, 0.12, w * 1.24, 0.035, 1), C.stoneDark, { finish: 'stone', at: [x, y1 + 0.04, z] });
  pillow(m, [x, y1 + 0.16, z], [w * 0.62, 0.14, w * 0.62], x, 0.06);
  return m.add(bevelCylinder(w * 0.2, w * 0.24, 0.3, 20), 0xa04a35, { at: [x, y1 + 0.32, z] });
}

/** Rounded fieldstone footing around a rectangular building. */
export function footing(m: Model, w: number, d: number, h: number): Model {
  m.add(new THREE.BoxGeometry(w, h + 0.7, d, 2, 1, 1), C.stoneDark, { finish: 'stone', at: [0, h / 2 - 0.35, 0] });
  const ring = (len: number, a: number, off: number) => {
    const n = Math.round(len / 0.42);
    for (let i = 0; i < n; i++) {
      const j = jitter(i * 7.7 + a * 3 + len);
      const u = ((i + 0.5) / n - 0.5) * len;
      m.add(bead(0.5, 1), j > 0.75 ? 0xa3897c : C.stone, {
        finish: 'stone',
        at: [Math.cos(a) * u + Math.sin(a) * off, h * 0.42, -Math.sin(a) * u + Math.cos(a) * off],
        rot: [0, a, 0],
        scale: [(len / n) * (1.02 + j * 0.16), h * (0.95 + j * 0.3), 0.3 + j * 0.12],
        paint: (c) => void c.multiplyScalar(0.7 + j * 0.45),
      });
    }
  };
  for (const s of [0, Math.PI]) ring(w, s, d / 2);
  for (const s of [1, -1]) ring(d, (s * Math.PI) / 2, w / 2);
  return m;
}

/** Snow heaped against a wall: a row of soft mounds along x. */
export function drift(m: Model, at: [number, number, number], len: number, h: number, seed: number): Model {
  const parts: Sdf[] = [];
  const n = Math.max(2, Math.round(len / 0.55));
  for (let i = 0; i < n; i++) {
    const j = jitter(i * 3.3 + seed);
    parts.push(ellipsoid([((i + 0.5) / n - 0.5) * len, 0, j * 0.1], [(len / n) * 1.05, h * (0.6 + j * 0.6), 0.32 + j * 0.16]));
  }
  const s = blend(0.2, ...parts);
  return m.sculpt((x, y, z) => Math.max(s(x, y, z), -0.12 - y), C.snow, { ...SNOWY, at, cell: 0.1, min: [-len / 2 - 0.5, -0.16, -0.6], max: [len / 2 + 0.5, h * 1.5, 0.75], paint: snowPaint(-0.1, 0.12) });
}

/** Carved board with a painted face. The text plane is a separate textured mesh. */
export function signBoard(text: string, w: number, h: number, o: { board?: number; bg?: string; fg?: string; px?: number; snow?: boolean; back?: boolean } = {}): THREE.Group {
  const g = new THREE.Group();
  g.add(
    model(`sign:${w}:${h}:${o.board}:${o.snow}`, () => {
      const m = new Model();
      m.add(bevelBox(w + 0.16, h + 0.16, 0.12, 0.04, 2), o.board ?? C.timber, { ...WOODY, grain: 'x' });
      for (const s of [-1, 1]) for (const v of [-1, 1]) m.add(bead(0.03, 1), C.gold, { at: [s * (w / 2 + 0.02), v * (h / 2 + 0.02), 0.06], finish: 'metal' });
      if (o.snow !== false) pillow(m, [0, h / 2 + 0.12, 0], [w / 2 + 0.05, 0.08, 0.1], w, 0.04);
      return m;
    }),
  );
  const pw = 512;
  const ph = Math.round((pw * h) / w);
  const face = new THREE.Mesh(new THREE.PlaneGeometry(w, h), toon(0xffffff, { map: textTexture(text, o.bg ?? '#3a2036', o.fg ?? '#ffe3a6', pw, ph, `900 ${o.px ?? 80}px system-ui, sans-serif`), roughness: 0.6 }));
  (face.material as THREE.MeshStandardMaterial).map!.anisotropy = 8;
  face.position.z = 0.066;
  face.receiveShadow = true;
  g.add(face);
  if (o.back) {
    const b = face.clone();
    b.rotation.y = Math.PI;
    b.position.z = -0.066;
    g.add(b);
  }
  return g;
}

/** String of lights sagging from a to b, with a cable. */
export function lightString(m: Model, a: [number, number, number], b: [number, number, number], sag: number, n: number, colors: readonly number[]): Model {
  const p = (u: number) => new THREE.Vector3(a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u - Math.sin(u * Math.PI) * sag, a[2] + (b[2] - a[2]) * u);
  m.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(Array.from({ length: 9 }, (_, i) => p(i / 8))), 24, 0.013, 5), C.iron);
  for (let i = 0; i < n; i++) {
    const v = p((i + 0.5) / n);
    m.add(bead(0.055, 1), colors[i % colors.length], { at: [v.x, v.y - 0.07, v.z], scale: [1, 1.25, 1], glow: 1.5 });
    m.add(new THREE.CylinderGeometry(0.022, 0.026, 0.05, 6), C.iron, { at: [v.x, v.y - 0.005, v.z] });
  }
  return m;
}

/** Points a part along the segment a→b. */
export function strut(m: Model, a: [number, number, number], b: [number, number, number], r: number, color: number, o: PartOptions = {}): Model {
  const va = new THREE.Vector3(...a);
  const vb = new THREE.Vector3(...b);
  const e = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), vb.clone().sub(va).normalize()));
  const mid = va.clone().add(vb).multiplyScalar(0.5);
  return m.add(new THREE.CapsuleGeometry(r, va.distanceTo(vb), 4, 10), color, { ...o, at: [mid.x, mid.y, mid.z], rot: [e.x, e.y, e.z] });
}
