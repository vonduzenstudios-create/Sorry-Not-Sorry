import * as THREE from 'three';
import { cachedModel, Model } from '../render/model';
import { bevelBox, bevelCylinder } from '../render/refine';
import { ball, blend, carve, ellipsoid, limb, lock, ripple, type V3 } from '../render/sculpt';
import { toon } from '../render/toon';
import { addCrate, beam, boulder, broadleaf, cord, dice, fbm2, flowers, grassTuft, ground, noise2, scatter, sheet, smooth, type Spot } from './landscape';

/*
 * Snack Attack's picnic: a gingham blanket in an orchard clearing at the foot
 * of a hollow old fruit tree, with lunch laid out around the edges.
 */

export type FruitKind = 'apple' | 'orange' | 'banana' | 'grapes' | 'golden' | 'rotten';

/** Main juice color of each fruit, for splats and spray. */
export const JUICE: Record<FruitKind, number> = { apple: 0xe8322f, orange: 0xff8a1e, banana: 0xffd52e, grapes: 0x7a35d8, golden: 0xffb81e, rotten: 0x5f6a22 };

const LEAF = 0x3f9a3a;

function leaf(m: Model, at: V3, rot: V3, s: number, color = LEAF): void {
  m.add(
    sheet(8, 10, (u, v) => {
      const w = Math.sin(Math.PI * v ** 0.8) * 0.32;
      return [(u - 0.5) * w * 2, Math.abs(u - 0.5) * 0.18 + Math.sin(v * 2.6) * 0.14, -v];
    }),
    color,
    { at, rot, scale: s, finish: 'foliage', paint: (c, x) => void (Math.abs(x) < 0.03 && c.lerp(new THREE.Color(0xd8f08a), 0.6)) },
  );
  m.add(sheet(8, 10, (u, v) => [(0.5 - u) * Math.sin(Math.PI * v ** 0.8) * 0.64, Math.abs(u - 0.5) * 0.18 + Math.sin(v * 2.6) * 0.14 - 0.012, -v]), color, { at, rot, scale: s, finish: 'foliage' });
}

/** Fruit about 0.35 in radius, centered on the origin. */
export function makeFruit(kind: FruitKind): THREE.Mesh {
  return cachedModel(`snack:${kind}`, () => {
    const m = new Model();
    const stalk = (pts: V3[], r = 0.022) => cord(m, pts, r, 0x6b4526, 'wood');
    switch (kind) {
      case 'apple': {
        const pts = Array.from({ length: 41 }, (_, i) => {
          const a = (i / 40) * Math.PI;
          const r = 0.36 * (1 - 0.13 * Math.cos(a)) * (0.86 + 0.14 * Math.sin(a));
          return new THREE.Vector2(Math.max(0.0001, Math.sin(a) * r), -Math.cos(a) * 0.32 * (1 - 0.42 * Math.exp(-((Math.sin(a) / 0.34) ** 2))));
        });
        const streak = new THREE.Color(0xffc24a);
        m.add(new THREE.LatheGeometry(pts, 48), 0xe0222a, { roughness: 0.14, paint: (c, x, y, z) => void c.lerp(streak, 0.75 * smooth(noise2(Math.atan2(z, x) * 7, y * 3, 2) + y * 0.9, 0.6, 0.95)) });
        stalk([[0, 0.14, 0], [0.01, 0.28, 0], [0.05, 0.4, 0.01]]);
        leaf(m, [0.03, 0.32, 0], [0.25, -1.2, 0], 0.32);
        break;
      }
      case 'orange':
        m.sculpt(ripple(ellipsoid([0, 0, 0], [0.35, 0.335, 0.35]), (x, y, z) => -0.006 * (0.5 + 0.5 * Math.sin(x * 70) * Math.sin(y * 70) * Math.sin(z * 70))), 0xff8a1a, { cell: 0.03, min: [-0.4, -0.4, -0.4], max: [0.4, 0.4, 0.4], roughness: 0.38 });
        m.add(new THREE.CylinderGeometry(0.035, 0.05, 0.05, 10), 0x4f7d2f, { at: [0, 0.34, 0] });
        leaf(m, [0, 0.35, 0], [0.2, 0.6, 0], 0.3);
        leaf(m, [0, 0.35, 0], [0.2, 2.9, 0], 0.26, 0x57b043);
        break;
      case 'banana': {
        const tip = new THREE.Color(0x5a3c1e);
        const green = new THREE.Color(0xa8c83a);
        for (const s of [-1, 0, 1]) {
          const z = s * 0.13;
          const body = lock([[-0.03, 0.34, z * 0.3], [-0.2, 0.18, z * 0.9], [-0.22, -0.06, z * 1.25], [-0.06, -0.28, z * 1.3], [0.2, -0.36, z * 1.2]], (t) => 0.035 + 0.075 * Math.sin(Math.PI * Math.min(1, t * 0.86 + 0.1)) ** 0.6, 12);
          m.sculpt(body, 0xffd21e, { cell: 0.022, min: [-0.45, -0.52, -0.4], max: [0.4, 0.46, 0.4], roughness: 0.32, paint: (c, x, y) => void c.lerp(green, 0.6 * smooth(y, 0.1, 0.3)).lerp(tip, Math.max(smooth(x, 0.16, 0.22), smooth(y, 0.3, 0.37))) });
        }
        m.add(new THREE.CylinderGeometry(0.05, 0.07, 0.12, 12), 0x5a3c1e, { at: [-0.02, 0.38, 0] });
        break;
      }
      case 'grapes': {
        const pale = new THREE.Color(0xb98aff);
        const rows: [number, number, number][] = [[0.18, 0.17, 6], [0.05, 0.2, 7], [-0.08, 0.16, 6], [-0.2, 0.1, 4], [-0.32, 0, 1], [0.12, 0, 1], [-0.1, 0, 1]];
        rows.forEach(([y, r, n], k) => {
          for (let i = 0; i < n; i++) {
            const a = (i / n) * Math.PI * 2 + k * 0.5;
            m.add(new THREE.SphereGeometry(0.112, 20, 14), k % 2 ? 0x6a25c8 : 0x7d33dc, { at: [Math.cos(a) * r, y, Math.sin(a) * r], roughness: 0.16, paint: (c, _x, py) => void c.lerp(pale, smooth(py, 0.02, 0.11) * 0.5) });
          }
        });
        stalk([[0, 0.2, 0], [0, 0.34, 0], [0.07, 0.44, 0]], 0.026);
        leaf(m, [0, 0.33, 0], [0.1, 1.9, 0], 0.36);
        break;
      }
      case 'golden': {
        const gold = { finish: 'metal', roughness: 0.2, metalness: 0.75, glow: 0.22 } as const;
        const body = new THREE.SphereGeometry(1, 32, 24);
        m.add(body, 0xe88a12, { scale: [0.31, 0.41, 0.31], ...gold });
        for (let j = 0; j < 9; j++) {
          const v = -0.86 + (j / 8) * 1.72;
          const r = Math.sqrt(1 - v * v);
          const n = Math.max(5, Math.round(11 * r));
          for (let i = 0; i < n; i++) {
            const a = ((i + (j % 2) / 2) / n) * Math.PI * 2;
            m.add(new THREE.OctahedronGeometry(0.085, 0), 0xffc832, { at: [Math.cos(a) * r * 0.31, v * 0.41, Math.sin(a) * r * 0.31], rot: [0, -a, v * 0.9], scale: [0.55, 1, 1], ...gold });
          }
        }
        for (let ringNo = 0; ringNo < 3; ringNo++) {
          for (let i = 0; i < 6; i++) {
            const a = (i / 6) * Math.PI * 2 + ringNo * 0.5;
            leaf(m, [0, 0.36 + ringNo * 0.05, 0], [1.25 - ringNo * -0.12, a, 0], 0.34 - ringNo * 0.03, [0x2f8a3c, 0x46a844, 0x74c050][ringNo]);
          }
        }
        break;
      }
      case 'rotten': {
        const mold = new THREE.Color(0xb9c98a);
        const pit = new THREE.Color(0x35230f);
        const body = carve(0.05, ripple(ellipsoid([0, -0.02, 0], [0.39, 0.31, 0.36]), (x, y, z) => Math.sin(x * 11 + 1) * Math.sin(z * 9) * 0.022 + Math.sin(y * 13 + x * 5) * 0.012), ball(0.3, 0.16, 0.2, 0.13), ball(-0.3, 0.05, 0.27, 0.085), ball(-0.05, 0.34, -0.1, 0.1));
        m.sculpt(body, 0x6f7a2a, {
          cell: 0.03,
          min: [-0.46, -0.42, -0.44],
          max: [0.46, 0.38, 0.44],
          roughness: 0.55,
          paint: (c, x, y, z) => {
            const near = Math.min(Math.hypot(x - 0.3, y - 0.16, z - 0.2) - 0.13, Math.hypot(x + 0.3, y - 0.05, z - 0.27) - 0.085, Math.hypot(x + 0.05, y - 0.34, z + 0.1) - 0.1);
            c.lerp(mold, smooth(fbm2(x * 7 + 4, z * 7 + y * 5, 4), 0.55, 0.68) * 0.8).lerp(pit, 1 - smooth(near, 0.01, 0.07));
          },
        });
        stalk([[0, 0.2, 0.02], [-0.04, 0.34, 0.02], [-0.12, 0.42, 0.03]]);
        // A worm who likes it here.
        m.sculpt(lock([[0.25, 0.12, 0.16], [0.36, 0.22, 0.24], [0.4, 0.34, 0.25], [0.35, 0.43, 0.28]], () => 0.042, 8), 0xf08a9a, { cell: 0.02, min: [0.15, 0.02, 0.08], max: [0.5, 0.52, 0.4], roughness: 0.4 });
        for (const s of [-1, 1]) m.add(new THREE.SphereGeometry(0.013, 8, 6), 0x1c1420, { at: [0.355 + s * 0.017, 0.445, 0.318] });
        break;
      }
    }
    return m;
  });
}

/** Three flies on an invisible carousel. */
export function makeFlies(): THREE.Mesh {
  const mesh = cachedModel('snack:flies', () => {
    const m = new Model();
    for (let i = 0; i < 3; i++) {
      const [x, y, z] = [Math.cos(i * 2.1) * 0.56, 0.25 + i * 0.1, Math.sin(i * 2.1) * 0.56];
      m.add(new THREE.SphereGeometry(0.045, 12, 8), 0x2a2036, { at: [x, y, z], scale: [1, 0.85, 1.4], roughness: 0.2 });
      for (const s of [-1, 1]) m.add(new THREE.SphereGeometry(0.05, 10, 6), 0xdfe8ff, { at: [x + s * 0.045, y + 0.04, z], rot: [0, s * 0.5, s * 0.5], scale: [1, 0.12, 0.6], roughness: 0.1, glow: 0.2 });
    }
    return m;
  });
  mesh.castShadow = false;
  return mesh;
}

/** Woven willow basket with a ribbon in the player's color. Rim at y = 0.2, 0.55 in radius. */
export function makeBasket(color: number): THREE.Mesh {
  return cachedModel(`snack:basket:${color}`, () => {
    const m = new Model();
    const willow = [0xc98a48, 0xb27336, 0xdba05c];
    m.add(new THREE.LatheGeometry([[0, -0.17], [0.36, -0.17], [0.5, 0.18], [0.53, 0.18], [0.39, -0.2], [0, -0.2]].map(([x, y]) => new THREE.Vector2(x, y)).reverse(), 48), 0x7d4c26, { finish: 'fabric' });
    const stakes = 22;
    for (let j = 0; j < 7; j++) {
      const y = -0.17 + j * 0.055;
      const R = 0.395 + ((y + 0.2) / 0.4) * 0.15;
      const loop = new THREE.CatmullRomCurve3(Array.from({ length: stakes * 2 }, (_, i) => {
        const a = (i / (stakes * 2)) * Math.PI * 2;
        const r = R + Math.sin((i * Math.PI) / 2 + j * Math.PI) * 0.024;
        return new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r);
      }), true);
      m.add(new THREE.TubeGeometry(loop, 132, 0.03, 7, true), willow[j % 3], { finish: 'wood', grain: 'x' });
    }
    for (const s of [0, 1]) {
      const braid = new THREE.CatmullRomCurve3(Array.from({ length: 48 }, (_, i) => {
        const a = (i / 48) * Math.PI * 2;
        const b = a * 12 + s * Math.PI;
        return new THREE.Vector3(Math.cos(a) * (0.55 + Math.cos(b) * 0.026), 0.21 + Math.sin(b) * 0.026, Math.sin(a) * (0.55 + Math.cos(b) * 0.026));
      }), true);
      m.add(new THREE.TubeGeometry(braid, 160, 0.036, 8, true), s ? color : willow[2], { finish: 'wood', grain: 'x' });
    }
    m.add(new THREE.CylinderGeometry(0.6, 0.555, 0.15, 56, 1, true), color, { at: [0, 0.05, 0], finish: 'fabric' });
    for (const s of [-1, 1]) {
      m.add(new THREE.TorusGeometry(0.085, 0.032, 10, 24), color, { at: [s * 0.085, 0.07, 0.6], rot: [0, s * 0.3, 0], scale: [1.15, 0.72, 1], finish: 'fabric' });
      m.add(bevelBox(0.055, 0.2, 0.02, 0.008), color, { at: [s * 0.06, -0.05, 0.585], rot: [0.32, 0, s * 0.3], finish: 'fabric' });
    }
    m.add(new THREE.SphereGeometry(0.045, 16, 10), color, { at: [0, 0.07, 0.615], finish: 'fabric' });
    return m;
  });
}

let gingham: THREE.CanvasTexture | null = null;

function ginghamTexture(tiles: number): THREE.CanvasTexture {
  if (gingham) return gingham;
  const px = 1024;
  const c = document.createElement('canvas');
  c.width = c.height = px;
  const g = c.getContext('2d')!;
  g.fillStyle = '#fbf1dd';
  g.fillRect(0, 0, px, px);
  const s = px / tiles / 2;
  g.fillStyle = 'rgba(30, 92, 178, 0.55)';
  for (let i = 0; i < tiles * 2; i += 2) {
    g.fillRect(i * s + s / 2, 0, s, px);
    g.fillRect(0, i * s + s / 2, px, s);
  }
  // Whip-stitched hem.
  g.strokeStyle = '#1b4f9c';
  g.lineWidth = 16;
  g.strokeRect(8, 8, px - 16, px - 16);
  g.strokeStyle = '#ffd98a';
  g.lineWidth = 4;
  g.setLineDash([12, 9]);
  g.strokeRect(10, 10, px - 20, px - 20);
  gingham = new THREE.CanvasTexture(c);
  gingham.colorSpace = THREE.SRGBColorSpace;
  gingham.anisotropy = 8;
  return gingham;
}

/** The blanket: soft wrinkles, turned-up corners and a tasselled hem. Lies within 4 cm of y = 0. */
export function makeBlanket(half: number): THREE.Group {
  const g = new THREE.Group();
  const y = (x: number, z: number) => {
    const edge = Math.max(Math.abs(x), Math.abs(z)) / half;
    const corner = smooth(Math.min(Math.abs(x), Math.abs(z)) / half, 0.86, 1);
    return 0.008 + 0.03 * smooth(Math.sin(x * 1.1 + z * 0.6 + noise2(x * 0.4, z * 0.4, 1) * 6), 0.72, 1) + edge ** 12 * 0.02 * Math.sin(x * 4 + z * 4) + corner * 0.12;
  };
  const cloth = new THREE.Mesh(sheet(150, 150, (u, v) => { const [x, z] = [(u * 2 - 1) * half, (1 - v * 2) * half]; return [x, y(x, z), z]; }), toon(0xffffff, { map: ginghamTexture(8), finish: 'fabric' }));
  cloth.receiveShadow = true;
  g.add(
    cloth,
    cachedModel(`snack:tassels:${half}`, () => {
      const m = new Model();
      for (let i = 0; i < 56; i++) {
        const t = ((i + 0.5) / 56) * 2 - 1;
        for (const s of [-1, 1]) {
          m.add(new THREE.CapsuleGeometry(0.035, 0.17, 4, 8), i % 2 ? 0x1f5cb0 : 0xffd98a, { at: [t * half, 0.03, s * (half + 0.1)], rot: [Math.PI / 2, 0, 0], finish: 'fabric' });
          m.add(new THREE.CapsuleGeometry(0.035, 0.17, 4, 8), i % 2 ? 0x1f5cb0 : 0xffd98a, { at: [s * (half + 0.1), 0.03, t * half], rot: [0, 0, Math.PI / 2], finish: 'fabric' });
        }
      }
      return m;
    }),
  );
  return g;
}

const lawnY = (half: number, x: number, z: number): number => {
  const d = Math.max(Math.abs(x), Math.abs(z)) - half;
  return -0.03 + smooth(d, 0.4, 4) * (fbm2(x * 0.22, z * 0.22, 2) - 0.35) * 0.9 + smooth(d, 6, 22) * fbm2(x * 0.08, z * 0.08, 7) * 4;
};

/** Meadow, the old tree and the orchard around it. */
export function makeOrchard(half: number): THREE.Group {
  const g = new THREE.Group();
  const lush = new THREE.Color(0x2f7d33);
  const sunny = new THREE.Color(0x9ac23e);
  const soil = new THREE.Color(0x8a5c36);
  g.add(
    ground('snackattack', {
      x: [-34, 34],
      z: [-38, 16],
      cells: [190, 160],
      height: (x, z) => lawnY(half, x, z),
      color: 0x5aa63a,
      finish: 'foliage',
      paint: (c, x, z) => {
        const n = fbm2(x * 0.35, z * 0.35, 6);
        c.lerp(lush, smooth(n, 0.5, 0.3)).lerp(sunny, smooth(n, 0.5, 0.75) * 0.7);
        c.lerp(soil, 0.8 * (1 - smooth(Math.hypot(x, z + half + 3) + (n - 0.5) * 2, 1.8, 3.6)));
      },
    }),
    cachedModel('snack:tree', () => {
      const m = new Model();
      const at: V3 = [0, 0, -half - 3];
      const roots = Array.from({ length: 8 }, (_, i) => {
        const a = (i / 8) * Math.PI * 2 + 0.25;
        const l = 2.7 + (i % 3) * 0.5;
        return lock([[Math.cos(a) * 0.7, 1.1, Math.sin(a) * 0.7], [Math.cos(a) * 1.6, 0.35, Math.sin(a) * 1.6], [Math.cos(a + 0.15) * l, -0.12, Math.sin(a + 0.15) * l]], (t) => 0.5 - t * 0.36, 7);
      });
      const trunk = blend(0.3, limb([0, 0, 0], [0.15, 7.5, 0], 1.45, 1.05), ...roots);
      const bark = ripple(carve(0.2, trunk, ellipsoid([0, 2.1, 1.35], [0.55, 0.72, 0.7])), (x, y, z) => Math.sin(Math.atan2(z, x) * 15 + Math.sin(y * 1.3) * 1.2) * 0.05);
      const dark = new THREE.Color(0x3f2517);
      const moss = new THREE.Color(0x5f8a35);
      m.sculpt(bark, 0x8f6040, { cell: 0.11, min: [-3.6, -0.3, -3.6], max: [3.6, 7.6, 3.6], at, finish: 'wood', paint: (c, x, y, z) => void c.lerp(dark, 1 - smooth(Math.hypot(x, (y - 2.1) * 0.8, z - 1.25), 0.3, 0.75)).lerp(moss, smooth(fbm2(x * 1.4, z * 1.4 + y * 0.6, 3), 0.55, 0.7) * 0.7) });
      // Somebody lives in the hollow.
      m.add(new THREE.SphereGeometry(0.17, 20, 14), 0xffd070, { at: [0, 2.05, at[2] + 1.0], glow: 2 });
      cord(m, [[0, 2.8, at[2] + 1.05], [0, 2.4, at[2] + 1.0], [0, 2.2, at[2] + 1.0]], 0.02, 0x3a2a22);
      // Orchard ladder.
      for (const s of [-1, 1]) m.add(new THREE.CylinderGeometry(0.055, 0.065, 5.4, 12), 0xc08a50, { at: [2.15 + s * 0.3, 2.5, at[2] + 1.7], rot: [-0.32, 0, 0.12], finish: 'wood' });
      for (let i = 0; i < 9; i++) beam(m, [0.62, 0.06, 0.07], 0xa8703c, [2.42 - i * 0.07, 0.35 + i * 0.56, at[2] + 2.4 - i * 0.185]);
      return m;
    }),
  );
  const d = dice(909);
  const around = (n: number, from: number, to: number, s: [number, number], sink = 0.03): Spot[] => {
    const out: Spot[] = [];
    while (out.length < n) {
      const [x, z] = [d(-20, 20), d(-24, 11)];
      const r = Math.max(Math.abs(x), Math.abs(z)) - half;
      if (r < from || r > to || (Math.abs(x) < 4 && z < 0)) continue;
      out.push({ at: [x, lawnY(half, x, z) - sink, z], ry: d(0, 6.28), s: d(...s) });
    }
    return out;
  };
  const trees = around(20, 7.5, 16, [1.2, 1.7], 0.1);
  g.add(
    scatter(broadleaf(1, 0x58a838, undefined, 0.14), trees.slice(0, 10)),
    scatter(broadleaf(3, 0x86b83a, undefined, 0.14), trees.slice(10)),
    scatter(grassTuft(0x3f8a32, 0xb4dc58), around(260, 0.5, 10, [0.7, 1.5]), false),
    scatter(flowers(0xffffff), around(44, 0.9, 9, [1, 1.7]), false),
    scatter(flowers(0xff7fa8, 0xfff0a0), around(32, 0.9, 9, [1, 1.6]), false),
    scatter(boulder(5, 0x9a94a0, 0x5f8a35, 0.13), around(14, 1.5, 9, [0.2, 0.5])),
  );
  return g;
}

/** Lunch around the edge: hamper, lemonade, cake, preserves, cushions, apple crates and toadstools. */
export function makePicnic(half: number): THREE.Mesh {
  return cachedModel('snack:picnic', () => {
    const m = new Model();
    const e = half + 1.6;
    // Hamper with its lid propped open.
    const hx = -e - 0.2;
    for (let j = 0; j < 8; j++) for (const s of [-1, 1]) {
      const c = [0xc98a48, 0xb27336][(j + (s > 0 ? 1 : 0)) % 2];
      m.add(new THREE.CapsuleGeometry(0.07, 1.7, 4, 10), c, { at: [hx + s * 0.62, 0.12 + j * 0.115, -3.6], rot: [Math.PI / 2, 0, 0], finish: 'fabric' });
      m.add(new THREE.CapsuleGeometry(0.07, 1.2, 4, 10), c, { at: [hx, 0.12 + j * 0.115, -3.6 + s * 0.88], rot: [0, 0, Math.PI / 2], finish: 'fabric' });
    }
    m.add(new THREE.BoxGeometry(1.24, 0.75, 1.74), 0x7a4a26, { at: [hx, 0.42, -3.6], finish: 'fabric' });
    m.add(bevelBox(0.09, 1.25, 1.85, 0.04), 0xc98a48, { at: [hx - 0.92, 1.42, -3.6], rot: [0, 0, 0.35], finish: 'fabric' });
    m.sculpt(ripple(ellipsoid([hx, 0.86, -3.6], [0.56, 0.16, 0.78]), (x, _y, z) => Math.sin(x * 9) * Math.sin(z * 7) * 0.04), 0xe04a4a, { cell: 0.05, min: [hx - 0.7, 0.6, -4.5], max: [hx + 0.7, 1.15, -2.7], finish: 'fabric' });
    m.add(new THREE.CapsuleGeometry(0.13, 0.95, 8, 18), 0xd9924a, { at: [hx + 0.1, 1.16, -3.35], rot: [0.9, 0, 0.5], finish: 'plaster' });
    // Lemonade pitcher and tumblers on a tray.
    const lx = -e;
    m.add(bevelCylinder(0.85, 0.8, 0.09, 56, 0.03), 0xa8683a, { at: [lx, 0.12, 1.2], finish: 'wood' });
    m.add(new THREE.LatheGeometry([[0, 0], [0.33, 0], [0.38, 0.1], [0.36, 0.55], [0.27, 0.78], [0.3, 0.92], [0.27, 0.92], [0, 0.8]].map(([x, y]) => new THREE.Vector2(x, y)), 44), 0xffe062, { at: [lx - 0.15, 0.17, 1], roughness: 0.05, glow: 0.12 });
    cord(m, [[lx - 0.45, 0.95, 1], [lx - 0.78, 0.86, 1], [lx - 0.76, 0.5, 1], [lx - 0.5, 0.36, 1]], 0.045, 0xe8f4ff, 'plain');
    m.add(bevelCylinder(0.13, 0.13, 0.035, 24), 0xfff2a0, { at: [lx - 0.02, 1.03, 1.05], rot: [0.5, 0, 0.6], roughness: 0.3 });
    for (const [dx, dz] of [[0.42, 0.95], [0.3, 1.62]]) {
      m.add(new THREE.CylinderGeometry(0.15, 0.12, 0.34, 26), 0xffe88a, { at: [lx + dx, 0.34, dz], roughness: 0.05, glow: 0.1 });
      m.add(new THREE.CylinderGeometry(0.018, 0.018, 0.5, 8), 0xe8403a, { at: [lx + dx + 0.05, 0.56, dz], rot: [0, 0, -0.25] });
    }
    // Layer cake on a stand.
    const cz = -1.2;
    m.add(new THREE.LatheGeometry([[0, 0], [0.34, 0], [0.12, 0.08], [0.09, 0.32], [0.2, 0.4], [0.72, 0.43], [0.74, 0.48], [0, 0.48]].map(([x, y]) => new THREE.Vector2(x, y)), 56), 0xf4f0ff, { at: [e, 0.05, cz], roughness: 0.15 });
    [[0.54, 0xf8c0cc], [0.52, 0xfff1d6], [0.54, 0xf8c0cc]].forEach(([r, c], i) => m.add(bevelCylinder(r, r, 0.17, 52, 0.04), c, { at: [e, 0.62 + i * 0.165, cz], roughness: 0.5 }));
    m.sculpt(ripple(ellipsoid([e, 1.02, cz], [0.56, 0.09, 0.56]), (x, _y, z) => 0.03 * Math.sin(Math.atan2(z - cz, x - e) * 9)), 0xfffaf0, { cell: 0.045, min: [e - 0.7, 0.85, cz - 0.7], max: [e + 0.7, 1.2, cz + 0.7], roughness: 0.35 });
    for (let i = 0; i < 7; i++) m.add(new THREE.SphereGeometry(0.075, 16, 10), 0xe0222a, { at: [e + Math.cos(i * 0.9) * 0.4, 1.14, cz + Math.sin(i * 0.9) * 0.4], roughness: 0.12 });
    // Jars of preserves.
    [[0xc8283a, 0.7, 1.5], [0xf08a1e, 0.05, 1.95], [0x6a2a9a, 0.75, 2.4]].forEach(([c, dx, z]) => {
      m.add(new THREE.LatheGeometry([[0, 0], [0.21, 0], [0.24, 0.05], [0.24, 0.36], [0.18, 0.43], [0, 0.43]].map(([x, y]) => new THREE.Vector2(x, y)), 36), c, { at: [e + dx - 0.3, 0.06, z], roughness: 0.06, glow: 0.12 });
      m.add(bevelCylinder(0.2, 0.2, 0.1, 32, 0.03), 0xf4e4c0, { at: [e + dx - 0.3, 0.54, z], finish: 'fabric' });
    });
    // Cushions.
    for (const [x, z, c, r] of [[-e - 0.4, 4.2, 0xf0a030, 0.4], [e + 0.3, 5, 0xd8446a, -0.5]]) {
      m.sculpt((px, py, pz) => { const [ax, az] = [Math.abs(px), Math.abs(pz)]; const k = Math.max(ax, az) / 0.72; return Math.max(Math.hypot(Math.max(ax - 0.55, 0), Math.max(az - 0.55, 0)) - 0.17, Math.abs(py) - 0.22 * Math.sqrt(Math.max(0, 1 - k ** 3)) - 0.02) * 0.6; }, c, { cell: 0.04, min: [-0.8, -0.3, -0.8], max: [0.8, 0.3, 0.8], at: [x, 0.24, z], rot: [0.05, r, 0], finish: 'fabric', paint: (col, px, _y, pz) => void (Math.abs((((px + pz) * 3) % 1 + 1) % 1 - 0.5) < 0.12 && col.lerp(new THREE.Color(0xfff1d6), 0.7)) });
    }
    // Picked apples.
    for (const [x, z] of [[4.6, -half - 1.7], [-4.9, -half - 1.9]]) {
      addCrate(m, [x, -0.03, z], [1.35, 0.6, 0.95]);
      const r = dice(Math.round(x * 10));
      for (let i = 0; i < 17; i++) m.add(new THREE.SphereGeometry(0.17, 20, 14), i % 4 ? 0xd8262c : 0x9ac23e, { at: [x + r(-0.48, 0.48), 0.63 + r(0, 0.13), z + r(-0.3, 0.3)], roughness: 0.16 });
    }
    // Toadstools by the roots.
    const r = dice(3);
    for (let i = 0; i < 11; i++) {
      const a = 0.2 + (i / 11) * 2.8;
      const [x, z, s] = [Math.cos(a) * r(2.6, 3.8), -half - 3 + Math.sin(a) * r(2, 2.6) * 0.75, r(0.6, 1.2)];
      m.add(new THREE.CylinderGeometry(0.06, 0.09, 0.36, 14), 0xfbf0dc, { at: [x, 0.15 * s, z], scale: s });
      m.add(new THREE.SphereGeometry(0.22, 24, 12, 0, Math.PI * 2, 0, 1.7), i % 2 ? 0xf08a2e : 0xb84ad0, { at: [x, 0.3 * s, z], scale: [s, s * 0.75, s], roughness: 0.3 });
      for (let k = 0; k < 4; k++) m.add(new THREE.SphereGeometry(0.035, 10, 6), 0xfff6e0, { at: [x + Math.cos(k * 1.57) * 0.12 * s, (0.3 + 0.14) * s, z + Math.sin(k * 1.57) * 0.12 * s], scale: [s, s * 0.5, s] });
    }
    return m;
  });
}
