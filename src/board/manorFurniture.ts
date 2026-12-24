import * as THREE from 'three';
import type { Finish } from '../render/detail';
import { Model, type PartOptions } from '../render/model';
import { ball, blend, carve, ellipsoid, limb, ripple, type Sdf, type V3 } from '../render/sculpt';
import { seeded } from './decor';
import { bx } from './manorHouse';
import { archPath, cut, fuse, jitter, kitMesh, mothShape, once, plain, Scraps, Tone, tube, turned, V, type Rand } from './manorKit';

/*
 * Everything standing about inside the manor. Each piece is built at the
 * origin on the floor facing +z, cached, and reused.
 */

export const Wood = { red: 0x7d3522, dark: 0x4a2a1e, warm: 0x9a5c32, pale: 0xc08a52, black: 0x2a1d1d } as const;
const GOLD = { metalness: 0.7, roughness: 0.25, glow: 0.12 } as const;
const IRON = { finish: 'metal', roughness: 0.45 } as const;

class Kit extends Model {
  b(w: number, h: number, d: number, x: number, y: number, z: number, color: number, o: PartOptions | Finish = 'wood'): this {
    const opt = typeof o === 'string' ? { finish: o } : o;
    return this.add(bx(w, h, d), color, { grain: w > h && w > d ? 'x' : d > h ? 'z' : 'y', ...opt, at: [x, y, z] });
  }
  c(rt: number, rb: number, h: number, x: number, y: number, z: number, color: number, o: PartOptions = {}, seg = 16): this {
    return this.add(h > 0.1 && Math.max(rt, rb) > 0.12 ? new THREE.CylinderGeometry(rt, rb, h, seg, 1) : plain(new THREE.CylinderGeometry(rt, rb, h, seg, 1)), color, { ...o, at: [x, y, z] });
  }
  s(r: number, x: number, y: number, z: number, color: number, o: PartOptions = {}): this {
    return this.add(plain(new THREE.SphereGeometry(r, r > 0.15 ? 24 : 12, r > 0.15 ? 16 : 8)), color, { ...o, at: [x, y, z] });
  }
  /** Wax candle with a lit flame, standing at y. */
  candle(x: number, y: number, z: number, h = 0.2, r = 0.032): this {
    this.c(r, r * 1.1, h, x, y + h / 2, z, 0xfff0d2, { glow: 0.35 }, 10);
    return this.s(r * 1.15, x, y + h + r * 1.7, z, 0xffc05a, { scale: [0.75, 1.9, 0.75], glow: 6 });
  }
}

const kit = (key: string, build: (k: Kit, rand: Rand) => void): THREE.Mesh =>
  kitMesh(key, () => {
    const k = new Kit();
    build(k, seeded(key.length * 977 + key.charCodeAt(key.length - 1)));
    return k.geometry();
  });

const leafy = (m: THREE.Mesh): THREE.Mesh => {
  (m.material as THREE.Material).side = THREE.DoubleSide;
  return m;
};

const leg = (h: number, r = 0.06) => turned([[0, 0], [r * 0.7, 0], [r, h * 0.12], [r * 0.55, h * 0.3], [r * 1.05, h * 0.62], [r * 0.7, h * 0.72], [r, h * 0.8], [r, h], [0, h]], 10);

export const chair = (cloth = 0x8f2436) =>
  kit(`chair:${cloth}`, (k) => {
    for (const x of [-0.24, 0.24]) for (const z of [-0.22, 0.24]) k.add(leg(0.48, 0.045), Wood.dark, { at: [x, 0, z] });
    k.b(0.6, 0.09, 0.6, 0, 0.5, 0, Wood.dark).b(0.52, 0.1, 0.5, 0, 0.58, 0.01, cloth, { finish: 'fabric' });
    for (const x of [-0.26, 0.26]) {
      k.b(0.07, 0.95, 0.07, x, 1.0, -0.27, Wood.dark, { rot: [-0.08, 0, 0], finish: 'wood' });
      k.s(0.05, x, 1.5, -0.31, 0xffc53d, GOLD);
    }
    k.b(0.46, 0.62, 0.06, 0, 1.08, -0.27, cloth, { rot: [-0.08, 0, 0], finish: 'fabric' }).b(0.6, 0.12, 0.07, 0, 1.43, -0.31, Wood.dark);
  });

/** The long table, laid for a dinner that never ends. */
export const banquet = () =>
  kit('banquet', (k, r) => {
    const L = 6.2;
    k.b(L, 0.12, 1.9, 0, 0.84, 0, Wood.red);
    k.b(L + 0.1, 0.05, 1.1, 0, 0.92, 0, 0xc9b594, { finish: 'fabric' });
    for (const s of [-1, 1]) k.b(0.03, 0.34, 1.1, s * (L / 2 + 0.05), 0.77, 0, 0xc9b594, { finish: 'fabric' });
    for (const x of [-2.7, 0, 2.7]) for (const z of [-0.7, 0.7]) k.add(leg(0.8, 0.11), Wood.dark, { at: [x, 0, z] });
    for (let i = 0; i < 5; i++) {
      for (const s of [-1, 1]) {
        const x = -2.4 + i * 1.2;
        k.c(0.21, 0.15, 0.03, x, 0.97, s * 0.66, 0xf6f0ff, { roughness: 0.15 }).c(0.14, 0.12, 0.034, x, 0.975, s * 0.66, 0x3f5fa8, { roughness: 0.15 });
        k.b(0.02, 0.015, 0.22, x - 0.27, 0.96, s * 0.66, 0xdfe4f0, IRON).b(0.02, 0.015, 0.22, x + 0.27, 0.96, s * 0.66, 0xdfe4f0, IRON);
        k.add(turned([[0, 0], [0.06, 0], [0.012, 0.03], [0.012, 0.13], [0.06, 0.2], [0.055, 0.29], [0, 0.18]], 12), 0xd06a7a, { at: [x + 0.3, 0.945, s * 0.4], roughness: 0.08, glow: 0.2 });
      }
    }
    for (const x of [-1.8, 0.6, 2.4]) {
      k.c(0.05, 0.14, 0.1, x, 1.0, 0, 0xffc53d, GOLD).c(0.025, 0.03, 0.4, x, 1.2, 0, 0xffc53d, GOLD);
      for (const s of [-1, 0, 1]) {
        k.add(new THREE.TorusGeometry(0.12, 0.016, 6, 12, Math.PI), 0xffc53d, { ...GOLD, at: [x + s * 0.12, 1.38, 0], rot: [Math.PI, 0, 0] });
        k.candle(x + s * 0.24, s ? 1.38 : 1.42, 0, 0.2);
      }
    }
    // Roast, a tower of tarts, a wobbling jelly.
    k.c(0.44, 0.36, 0.04, -0.6, 0.98, 0, 0xdfe4f0, IRON);
    k.sculpt(blend(0.09, ellipsoid([0, 0.2, 0], [0.32, 0.21, 0.22]), limb([0.2, 0.2, 0.14], [0.4, 0.32, 0.2], 0.09, 0.05), limb([0.2, 0.2, -0.14], [0.4, 0.32, -0.2], 0.09, 0.05)), 0xa85a24, { cell: 0.035, min: [-0.5, -0.05, -0.4], max: [0.55, 0.5, 0.4], at: [-0.6, 0.98, 0], roughness: 0.25 });
    for (let t = 0; t < 3; t++) {
      k.c(0.32 - t * 0.09, 0.32 - t * 0.09, 0.025, 1.5, 1.0 + t * 0.2, 0, 0xf6f0ff, { roughness: 0.15 });
      for (let i = 0; i < 7 - t * 2; i++) k.s(0.055, 1.5 + Math.cos(i * 0.9 + t) * (0.25 - t * 0.08), 1.05 + t * 0.2, Math.sin(i * 0.9 + t) * (0.25 - t * 0.08), jitter([0xc22d4a, 0xf0a030, 0x7a3fae][(i + t) % 3], r), { roughness: 0.2 });
    }
    k.c(0.01, 0.01, 0.6, 1.5, 1.2, 0, 0xffc53d, GOLD);
    k.add(turned([[0, 0], [0.28, 0], [0.24, 0.1], [0.2, 0.12], [0.16, 0.24], [0.1, 0.27], [0, 0.29]], 9), 0x46c04a, { at: [-2.4, 0.96, 0], roughness: 0.06, glow: 0.35 });
  });

/** Bookcase, packed. `back` puts books on the far side too. */
export const bookcase = (w: number, h = 2.1, both = false) =>
  kit(`books:${w}:${h}:${both}`, (k, r) => {
    const D = both ? 0.72 : 0.46;
    k.b(w, 0.16, D + 0.1, 0, 0.08, 0, Wood.dark).b(w + 0.1, 0.13, D + 0.14, 0, h, 0, Wood.red);
    for (const s of [-1, 1]) k.b(0.1, h, D, s * (w / 2 - 0.05), h / 2, 0, Wood.red);
    k.b(w - 0.1, h - 0.1, 0.05, 0, h / 2, both ? 0 : -D / 2 + 0.03, Wood.black);
    const rows = Math.floor((h - 0.2) / 0.46);
    const pal = [0x8c2734, 0x2f5a8c, 0x2f7050, 0xb8862e, 0x5a3a7a, 0x9a4a24, 0xd8c8a0];
    for (let q = 0; q < rows; q++) {
      const y = 0.16 + q * ((h - 0.2) / rows);
      if (q) k.b(w - 0.1, 0.05, D - 0.02, 0, y, 0, Wood.red);
      for (const side of both ? [-1, 1] : [1]) {
        let x = -w / 2 + 0.13;
        while (x < w / 2 - 0.16) {
          if (r() < 0.07) {
            x += 0.16;
            continue;
          }
          const t = 0.05 + r() * 0.055;
          const bh = 0.25 + r() * 0.12;
          const lean = r() < 0.12 ? 0.22 : 0;
          const z = side * (both ? 0.21 : 0.03);
          k.add(new THREE.BoxGeometry(t, bh, 0.26, 1, 1, 1).toNonIndexed(), jitter(pal[Math.floor(r() * 7)], r, 0.2), { at: [x + t / 2, y + 0.03 + bh / 2, z], rot: [0, 0, lean], roughness: 0.6 });
          if (r() < 0.4) k.add(new THREE.PlaneGeometry(t * 0.9, 0.03), 0xffc53d, { at: [x + t / 2, y + bh * 0.75, z + side * 0.133], rot: [0, side < 0 ? Math.PI : 0, lean], ...GOLD });
          x += t + 0.006 + lean * 0.4;
        }
      }
    }
  });

export const armchair = (cloth = 0x2f6b58) =>
  kit(`armchair:${cloth}`, (k) => {
    const f = { finish: 'fabric' } as const;
    k.add(new THREE.CapsuleGeometry(0.16, 0.62, 6, 14), cloth, { ...f, at: [-0.5, 0.56, 0.02], rot: [Math.PI / 2, 0, 0] });
    k.add(new THREE.CapsuleGeometry(0.16, 0.62, 6, 14), cloth, { ...f, at: [0.5, 0.56, 0.02], rot: [Math.PI / 2, 0, 0] });
    k.b(0.95, 0.42, 0.86, 0, 0.34, 0, cloth, f).b(0.72, 0.18, 0.72, 0, 0.6, 0.06, cloth, f);
    k.sculpt(ripple((x, y, z) => Math.hypot(Math.max(Math.abs(x) - 0.3, 0), Math.max(Math.abs(y - 1) - 0.42, 0), z * 0.9) - 0.16, (x, y) => -0.03 * Math.max(0, Math.cos(x * 16) * Math.cos(y * 16))), cloth, { cell: 0.05, min: [-0.6, 0.3, -0.25], max: [0.6, 1.7, 0.25], at: [0, 0.04, -0.4], rot: [-0.14, 0, 0], finish: 'fabric' });
    for (const x of [-0.42, 0.42]) for (const z of [-0.36, 0.36]) k.s(0.07, x, 0.07, z, Wood.dark);
  });

export const sofa = (cloth = 0x7a2f5c) =>
  kit(`sofa:${cloth}`, (k) => {
    const f = { finish: 'fabric' } as const;
    k.b(2.2, 0.4, 0.86, 0, 0.36, 0, cloth, f);
    for (const x of [-0.52, 0.52]) k.b(1, 0.2, 0.74, x, 0.62, 0.05, cloth, f);
    k.add(new THREE.CapsuleGeometry(0.19, 1.9, 6, 14), cloth, { ...f, at: [0, 1.1, -0.36], rot: [0, 0, Math.PI / 2] }).b(2.1, 0.6, 0.26, 0, 0.85, -0.34, cloth, f);
    for (const s of [-1, 1]) {
      k.add(new THREE.CapsuleGeometry(0.17, 0.6, 6, 14), cloth, { ...f, at: [s * 1.08, 0.66, 0], rot: [Math.PI / 2, 0, 0] });
      k.s(0.08, s * 0.95, 0.08, 0.34, 0xffc53d, GOLD).s(0.08, s * 0.95, 0.08, -0.34, 0xffc53d, GOLD);
      k.b(0.38, 0.38, 0.14, s * 0.72, 0.86, -0.1, s > 0 ? 0xe0a23c : 0x3f8f9c, { finish: 'fabric', rot: [-0.3, s * 0.2, s * 0.4] });
    }
  });

/** Fireplace, fire lit. Stands against a wall, opening to +z. */
export const hearth = () =>
  kit('hearth', (k, r) => {
    const st = { finish: 'stone' } as const;
    for (const s of [-1, 1]) for (let i = 0; i < 5; i++) k.b(0.44, 0.3, 0.6, s * 0.92, 0.16 + i * 0.31, 0, jitter(0x9a8fa0, r, 0.15), st);
    k.b(2.5, 0.3, 0.7, 0, 1.6, 0, 0xb0a4b4, st).b(2.8, 0.13, 0.86, 0, 1.82, 0, Wood.dark);
    k.b(1.5, 1.5, 0.1, 0, 0.75, -0.24, 0x241a1c, st).b(2.6, 0.08, 1, 0, 0.04, 0.2, 0x6a6070, st);
    for (let i = 0; i < 4; i++) k.add(new THREE.CylinderGeometry(0.08, 0.09, 1, 9), Wood.dark, { at: [(i - 1.5) * 0.1, 0.16 + (i % 2) * 0.13, 0.04], rot: [0.1, i * 0.7, Math.PI / 2], finish: 'wood' });
    for (let i = 0; i < 9; i++) {
      const h = 0.35 + r() * 0.5;
      k.add(new THREE.ConeGeometry(0.1 + r() * 0.05, h, 8), i % 3 ? 0xff7a1e : 0xffc84a, { at: [(r() - 0.5) * 0.8, 0.22 + h / 2, (r() - 0.5) * 0.2], rot: [0, 0, (r() - 0.5) * 0.4], glow: 3.5 });
    }
    k.candle(-1.1, 1.88, 0.1).candle(-0.9, 1.88, 0.05, 0.13).candle(1.1, 1.88, 0.1, 0.25);
    k.add(cut(mothShape(0.24), 0.06), 0xffc53d, { ...GOLD, at: [0, 1.62, 0.37] });
  });

/** Grand piano, lid up, keys toward +z. */
export const piano = () =>
  kit('piano', (k) => {
    const body = new THREE.Shape();
    body.moveTo(-0.95, 0.9);
    body.lineTo(0.95, 0.9);
    body.lineTo(0.95, 0.1);
    body.bezierCurveTo(0.95, -0.7, 0.35, -0.5, 0.2, -1.25);
    body.bezierCurveTo(0.05, -1.75, -0.95, -1.7, -0.95, -1.1);
    body.closePath();
    const lac = { roughness: 0.12 } as const;
    const slab = (d: number) => cut(body, d, 0.02);
    // Shapes are drawn y-toward-player, then laid flat.
    k.add(slab(0.34), 0x1d1622, { ...lac, at: [0, 0.86, 0], rot: [Math.PI / 2, 0, 0] });
    k.add(slab(0.02), 0xc8923a, { ...GOLD, at: [0, 1.045, -0.02], rot: [Math.PI / 2, 0, 0], scale: [0.92, 0.92, 1] });
    k.add(slab(0.04), 0x1d1622, { ...lac, at: [-0.42, 1.62, -0.05], rot: [Math.PI / 2, 0.62, 0] });
    k.add(tube([[0.7, 1.02, 0.2], [0.45, 1.75, 0.15]], 0.02, 4, 6), 0xffc53d, GOLD);
    k.b(1.7, 0.05, 0.3, 0, 0.98, 0.98, 0xf8f2e4, { roughness: 0.15 });
    for (let i = 0; i < 24; i++) if (![2, 6].includes(i % 7)) k.b(0.035, 0.04, 0.17, -0.81 + i * 0.071, 1.02, 0.93, 0x17131c, { roughness: 0.15 });
    k.b(1.9, 0.16, 0.42, 0, 0.88, 1, 0x1d1622, lac).b(0.8, 0.32, 0.03, 0, 1.25, 0.72, 0x1d1622, { ...lac, rot: [-0.25, 0, 0] });
    for (const x of [-0.19, 0.19]) k.b(0.34, 0.28, 0.015, x, 1.27, 0.745, 0xfff4dc, { rot: [-0.25, 0, 0] });
    for (const [x, z] of [[-0.75, 0.8], [0.75, 0.8], [-0.3, -1.1]]) k.add(leg(0.7, 0.1), 0x1d1622, { ...lac, at: [x, 0, z] });
    k.b(0.9, 0.12, 0.4, 0, 0.55, 1.65, 0x8f2436, 'fabric');
    for (const x of [-0.38, 0.38]) k.add(leg(0.5, 0.05), 0x1d1622, { at: [x, 0, 1.65] });
  });

export const harp = () =>
  kit('harp', (k) => {
    k.add(tube([[-0.45, 0.15, 0], [-0.5, 1.1, 0], [-0.55, 1.95, 0], [-0.3, 2.1, 0], [0.05, 1.75, 0], [0.4, 1.8, 0], [0.5, 1.6, 0]], 0.06, 40, 8), 0xffc53d, GOLD);
    k.add(tube([[0.5, 1.6, 0], [0.1, 0.8, 0], [-0.4, 0.15, 0]], 0.09, 20, 8), 0xc8872a, { ...GOLD, scale: [1, 1, 1.4] });
    for (let i = 0; i < 12; i++) {
      const t = i / 12;
      const y0 = 0.25 + t * 1.3;
      const y1 = 1.98 - t * 0.2;
      k.c(0.006, 0.006, y1 - y0, -0.36 + t * 0.78, (y0 + y1) / 2, 0, 0xfff4dc, { glow: 0.5 }, 4);
    }
    k.b(0.75, 0.14, 0.5, -0.2, 0.07, 0, 0xc8872a, GOLD);
  });

export const gramophone = () =>
  kit('gramophone', (k) => {
    k.b(0.8, 0.75, 0.7, 0, 0.375, 0, Wood.red).b(0.88, 0.07, 0.78, 0, 0.77, 0, Wood.dark).c(0.3, 0.3, 0.03, 0, 0.82, 0.02, 0x16121a, { roughness: 0.2 }, 28).c(0.09, 0.09, 0.035, 0, 0.822, 0.02, 0xc22d4a, {}, 18);
    k.add(turned([[0.03, 0], [0.05, 0.3], [0.12, 0.55], [0.3, 0.75], [0.5, 0.82]], 9), 0xffb93a, { ...GOLD, at: [0.1, 1.02, -0.2], rot: [0.95, 0, -0.35] }).add(tube([[0.2, 0.84, -0.2], [0.3, 1.0, -0.3], [0.1, 1.05, -0.2]], 0.03, 10, 6), 0xffc53d, GOLD);
  });

/** Kitchen range with a cauldron on the boil. */
export const range = () =>
  kit('range', (k) => {
    k.b(3, 0.95, 0.9, 0, 0.475, 0, 0x34303e, IRON).b(3.1, 0.08, 1, 0, 0.98, 0, 0x4a4556, IRON);
    for (const x of [-1, 0, 1]) {
      k.b(0.82, 0.55, 0.05, x, 0.5, 0.46, 0x26232e, IRON).b(0.5, 0.05, 0.06, x, 0.72, 0.52, 0xffc53d, GOLD);
      if (x) k.b(0.5, 0.2, 0.03, x, 0.42, 0.49, 0xff6a1e, { glow: 3 });
    }
    k.sculpt(carve(0.03, ellipsoid([0, 0.38, 0], [0.5, 0.42, 0.5]), (x, y, z) => Math.max(Math.hypot(x, z) - 0.38, 0.35 - y)), 0x24222c, { cell: 0.05, min: [-0.6, -0.1, -0.6], max: [0.6, 0.85, 0.6], at: [-0.75, 1.02, 0], ...IRON });
    k.add(new THREE.TorusGeometry(0.41, 0.045, 8, 26), 0x34303e, { ...IRON, at: [-0.75, 1.72, 0], rot: [Math.PI / 2, 0, 0] });
    k.c(0.38, 0.38, 0.04, -0.75, 1.68, 0, 0x5dff5a, { glow: 1.6 }, 24);
    for (const [x, z, r] of [[-0.85, 0.1, 0.09], [-0.6, -0.08, 0.07], [-0.72, 0.2, 0.05]]) k.s(r, x, 1.72, z, 0xa8ff7a, { glow: 1.8 });
    k.c(0.26, 0.26, 0.3, 0.35, 1.17, 0.05, 0xc8703a, { finish: 'metal' }, 22).b(0.6, 0.04, 0.08, 0.75, 1.27, 0.05, Wood.dark);
    k.add(turned([[0, 0], [0.24, 0], [0.27, 0.12], [0.16, 0.32], [0.07, 0.36], [0, 0.42]], 20), 0x3f7fa8, { at: [1.1, 1.02, 0], roughness: 0.15 }).add(tube([[1.3, 1.12, 0], [1.45, 1.25, 0], [1.5, 1.38, 0]], 0.035, 8, 7), 0x3f7fa8, {});
    k.c(0.2, 0.24, 1.2, 1.2, 1.6, -0.4, 0x34303e, IRON);
  });

/** Work table heaped with vegetables and pie. */
export const larder = () =>
  kit('larder', (k, r) => {
    k.b(2.6, 0.13, 1.15, 0, 0.86, 0, Wood.pale).b(2.3, 0.06, 0.9, 0, 0.25, 0, Wood.warm);
    for (const x of [-1.15, 1.15]) for (const z of [-0.45, 0.45]) k.b(0.14, 0.82, 0.14, x, 0.41, z, Wood.warm);
    k.c(0.3, 0.26, 0.09, -0.8, 0.97, 0.1, 0xd9dce8, IRON, 24).c(0.29, 0.29, 0.06, -0.8, 1.03, 0.1, 0xd98a34, { finish: 'earth' }, 24);
    for (let i = 0; i < 10; i++) k.s(0.045, -0.8 + Math.cos(i * 0.628) * 0.29, 1.05, 0.1 + Math.sin(i * 0.628) * 0.29, 0xe8a850);
    for (let i = 0; i < 6; i++) k.add(new THREE.ConeGeometry(0.05, 0.34, 9), 0xf07a1e, { at: [0.1 + i * 0.09, 0.97, 0.3 + (i % 2) * 0.05], rot: [Math.PI / 2, 0, r() - 0.5] });
    for (let i = 0; i < 5; i++) k.s(0.13, 0.65 + (i % 3) * 0.23, 1.03 + (i > 2 ? 0.17 : 0), -0.1 + (i % 2) * 0.12, [0x8f3f9c, 0xc22d3a, 0x6fae3a][i % 3], { roughness: 0.2, scale: [1, 0.9, 1] });
    k.b(0.6, 0.05, 0.4, 0, 0.95, -0.25, Wood.warm).b(0.35, 0.18, 0.02, 0.05, 1.05, -0.25, 0xdfe4f0, { ...IRON, rot: [0, 0.2, 0] }).b(0.2, 0.05, 0.05, -0.2, 1.0, -0.2, Wood.dark);
    for (const x of [-0.7, 0.1, 0.8]) k.c(0.2, 0.17, 0.38, x, 0.48, 0, jitter(0xb0683a, r), { finish: 'plaster' }, 18).c(0.21, 0.21, 0.04, x, 0.68, 0, Wood.pale, { finish: 'wood' }, 18);
  });

export const barrel = () =>
  kit('barrel', (k) => {
    k.add(turned([[0, 0], [0.32, 0], [0.4, 0.28], [0.42, 0.48], [0.4, 0.68], [0.32, 0.96], [0.28, 0.96], [0.28, 0.9], [0, 0.9]], 20), Wood.warm, { finish: 'wood' });
    for (const [y, r] of [[0.12, 0.365], [0.32, 0.41], [0.66, 0.41], [0.85, 0.365]]) k.add(new THREE.TorusGeometry(r, 0.022, 6, 24), 0x4a4556, { ...IRON, at: [0, y, 0], rot: [Math.PI / 2, 0, 0], scale: [1, 1, 2] });
  });

/** Low shelf of crockery and jars. */
export const dresser = () =>
  kit('dresser', (k, r) => {
    k.b(2.4, 0.9, 0.6, 0, 0.45, 0, 0x4f7f86).b(2.5, 0.08, 0.7, 0, 0.93, 0, Wood.pale).b(2.4, 1.1, 0.06, 0, 1.5, -0.25, 0x3f6a70);
    for (const x of [-0.6, 0.6]) k.b(1.05, 0.7, 0.04, x, 0.45, 0.31, 0x5f949a).s(0.045, x * 0.3, 0.5, 0.35, 0xffc53d, GOLD);
    for (const y of [1.45, 1.95]) k.b(2.4, 0.05, 0.36, 0, y, -0.1, Wood.pale);
    for (let i = 0; i < 6; i++) k.c(0.19, 0.19, 0.03, -0.95 + i * 0.38, 1.66, -0.14, [0xf6f0ff, 0x4f7fd0][i % 2], { rot: [Math.PI / 2 - 0.15, 0, 0], roughness: 0.12 }, 20);
    for (let i = 0; i < 7; i++) k.c(0.1, 0.1, 0.24, -0.95 + i * 0.31, 1.1, 0.05, jitter([0xc22d4a, 0xe0a23c, 0x5fae4a, 0x7a4fc0][i % 4], r), { roughness: 0.1, glow: 0.25 }, 12).c(0.105, 0.105, 0.05, -0.95 + i * 0.31, 1.245, 0.05, Wood.pale, {}, 12);
  });

export const globe = () =>
  kit('globe', (k) => {
    k.add(new THREE.SphereGeometry(0.48, 32, 22), 0x2f7fae, { at: [0, 1.0, 0], roughness: 0.25, paint: (c, x, y, z) => void (Math.sin(x * 9 + Math.sin(y * 7) * 2) + Math.sin(z * 8 + y * 5) > 0.45 && c.setHex(y > 0.3 || y < -0.36 ? 0xf0ead8 : 0xb8943f)) });
    k.add(new THREE.TorusGeometry(0.56, 0.03, 8, 36), 0xffc53d, { ...GOLD, at: [0, 1.0, 0], rot: [0, 0.3, 0.4] }).add(new THREE.TorusGeometry(0.6, 0.05, 6, 36), Wood.red, { at: [0, 0.98, 0], rot: [Math.PI / 2, 0, 0], finish: 'wood' });
    for (let i = 0; i < 4; i++) k.add(leg(0.95, 0.05), Wood.dark, { at: [Math.cos(i * 1.57 + 0.78) * 0.58, 0, Math.sin(i * 1.57 + 0.78) * 0.58] });
  });

export const desk = () =>
  kit('desk', (k, r) => {
    k.b(2.1, 0.1, 1, 0, 0.86, 0, Wood.red).b(1.9, 0.03, 0.8, 0, 0.92, 0, 0x2f5a42, 'fabric');
    for (const s of [-1, 1]) {
      k.b(0.55, 0.8, 0.85, s * 0.72, 0.41, 0, Wood.red);
      for (let i = 0; i < 3; i++) k.b(0.44, 0.2, 0.03, s * 0.72, 0.2 + i * 0.24, 0.44, Wood.warm).s(0.03, s * 0.72, 0.2 + i * 0.24, 0.47, 0xffc53d, GOLD);
    }
    // Banker's lamp, open book, ink, a tottering pile.
    k.c(0.03, 0.12, 0.05, -0.7, 0.96, -0.1, 0xffc53d, GOLD).c(0.018, 0.018, 0.35, -0.7, 1.12, -0.1, 0xffc53d, GOLD).add(new THREE.CapsuleGeometry(0.12, 0.26, 6, 14), 0x1f9a5c, { at: [-0.7, 1.32, -0.06], rot: [0, 0, Math.PI / 2], glow: 1.5, roughness: 0.1 });
    for (const s of [-1, 1]) k.b(0.3, 0.04, 0.42, s * 0.15, 0.97, 0.1, 0xfff4dc, { rot: [0, 0, s * 0.12] });
    for (let i = 0; i < 5; i++) k.b(0.36, 0.07, 0.28, 0.7, 0.98 + i * 0.073, -0.1, jitter([0x8c2734, 0x2f5a8c, 0xb8862e][i % 3], r), { rot: [0, r() - 0.5, 0] });
  });

/** Bubbling tank of something green. */
export const vat = (color = 0x4dff6a) =>
  kit(`vat:${color}`, (k) => {
    k.add(turned([[0, 0], [0.6, 0], [0.62, 0.16], [0.5, 0.26], [0, 0.26]], 24), 0x4a4556, IRON).c(0.44, 0.44, 1.35, 0, 0.93, 0, color, { glow: 1.1, roughness: 0.06, paint: (c, _x, y) => void c.multiplyScalar(0.5 + 0.5 * (y + 0.7)) }, 28);
    for (let i = 0; i < 9; i++) k.s(0.045 + (i % 3) * 0.02, Math.sin(i * 2.4) * 0.42, 0.4 + i * 0.13, Math.cos(i * 2.4) * 0.42, 0xe8ffd0, { glow: 1.8 });
    for (const y of [0.32, 0.95, 1.6]) k.add(new THREE.TorusGeometry(0.47, 0.035, 8, 28), 0xc8923a, { ...GOLD, at: [0, y, 0], rot: [Math.PI / 2, 0, 0] });
    k.add(turned([[0.52, 0], [0.5, 0.1], [0.2, 0.3], [0.1, 0.34], [0, 0.36]], 24), 0x4a4556, { ...IRON, at: [0, 1.6, 0] });
    k.add(tube([[0, 1.9, 0], [0.1, 2.1, 0], [0.5, 2.05, 0], [0.62, 1.6, 0], [0.62, 0.2, 0]], 0.05, 24, 8), 0xc8923a, GOLD);
  });

/** Twin-coil spark machine. The arcs are drawn by the board. */
export const coils = () =>
  kit('coils', (k) => {
    k.b(2.4, 0.4, 1, 0, 0.2, 0, 0x4a4556, IRON);
    for (const s of [-1, 1]) {
      k.c(0.14, 0.2, 1.2, s * 0.8, 1, 0, 0x3a2a30, IRON);
      for (let i = 0; i < 10; i++) k.add(new THREE.TorusGeometry(0.24 - i * 0.008, 0.035, 7, 20), 0xc8703a, { finish: 'metal', at: [s * 0.8, 0.5 + i * 0.1, 0], rot: [Math.PI / 2, 0, 0] });
      k.add(new THREE.TorusGeometry(0.2, 0.09, 10, 24), 0xdfe4f0, { ...IRON, at: [s * 0.8, 1.68, 0], rot: [Math.PI / 2, 0, 0] }).s(0.15, s * 0.8, 1.8, 0, 0x9fd8ff, { glow: 1.6 });
    }
    for (let i = 0; i < 3; i++) k.c(0.12, 0.12, 0.04, -0.4 + i * 0.4, 0.3, 0.51, [0xfff0c0, 0xffc53d, 0xfff0c0][i], { rot: [Math.PI / 2, 0, 0], glow: 0.7 }, 18);
  });

/** Alchemist's bench: flasks, tubes and a very patient skull. */
export const bench = () =>
  kit('bench', (k) => {
    k.b(2.6, 0.12, 0.9, 0, 0.9, 0, Wood.warm);
    for (const x of [-1.15, 1.15]) k.b(0.16, 0.85, 0.75, x, 0.43, 0, Wood.dark);
    const flask = (x: number, z: number, r: number, c: number) => {
      k.s(r, x, 0.97 + r * 0.9, z, c, { glow: 1.1, roughness: 0.05 }).c(r * 0.28, r * 0.28, r * 1.3, x, 0.97 + r * 2.2, z, 0xd8f0ff, { roughness: 0.05, glow: 0.2 }, 10).c(r * 0.38, r * 0.38, r * 0.2, x, 0.97 + r * 2.85, z, Wood.pale, {}, 10);
    };
    flask(-0.9, 0.1, 0.2, 0xff4fa0);
    flask(-0.45, -0.1, 0.14, 0x4fc8ff);
    flask(0.85, -0.1, 0.23, 0x8aff4a);
    k.add(tube([[-0.9, 1.6, 0.1], [-0.6, 1.8, 0], [-0.2, 1.6, 0], [0.1, 1.75, 0], [0.4, 1.6, -0.1], [0.85, 1.65, -0.1]], 0.025, 40, 7), 0xb0f0d8, { glow: 0.5, roughness: 0.05 });
    k.sculpt(carve(0.03, blend(0.06, ellipsoid([0, 0.17, 0], [0.16, 0.16, 0.18]), ellipsoid([0, 0.05, 0.07], [0.1, 0.07, 0.1])), ball(-0.065, 0.16, 0.17, 0.045), ball(0.065, 0.16, 0.17, 0.045)), Tone.bone, { cell: 0.022, min: [-0.2, -0.04, -0.2], max: [0.2, 0.36, 0.22], at: [0.3, 0.97, 0.12] }).candle(0.3, 1.28, 0.1, 0.12);
    for (let i = 0; i < 4; i++) k.c(0.035, 0.035, 0.22, 0.02 + i * 0.09 - 0.35, 1.08, 0.32, [0xff5a4a, 0xffc53d, 0x4fc8ff, 0xb45cff][i], { glow: 1, roughness: 0.05 }, 9);
  });

/** Brass telescope, aimed through a hole in the roof that isn't there. */
export const telescope = () =>
  kit('telescope', (k) => {
    for (let i = 0; i < 3; i++) k.add(tube([[0, 0.95, 0], [Math.cos(i * 2.1) * 0.5, 0, Math.sin(i * 2.1) * 0.5]], 0.04, 4, 7), Wood.dark, { finish: 'wood' });
    const a: V3 = [0.75, 0, 0];
    k.add(new THREE.CylinderGeometry(0.15, 0.13, 0.9, 20), 0xc8923a, { ...GOLD, at: [0, 1.35, -0.25], rot: a.map((n) => -n) as unknown as V3 }).add(new THREE.CylinderGeometry(0.1, 0.09, 0.7, 20), 0x7a2f3a, { at: [0, 0.98, 0.2], rot: [-0.75, 0, 0] }).add(new THREE.CylinderGeometry(0.17, 0.17, 0.08, 20), 0xffc53d, { ...GOLD, at: [0, 1.68, -0.55], rot: [-0.75, 0, 0] });
  });

/** Suit of armour with something looking out of it. */
export const armour = () =>
  kit('armour', (k) => {
    const st = { finish: 'metal', roughness: 0.28 } as const;
    const C = 0x9aa4bc;
    k.b(0.95, 0.22, 0.75, 0, 0.11, 0, 0x6a6070, 'stone');
    for (const s of [-1, 1]) {
      k.add(new THREE.CapsuleGeometry(0.11, 0.5, 5, 14), C, { ...st, at: [s * 0.15, 0.62, 0] }).b(0.18, 0.12, 0.36, s * 0.15, 0.28, 0.06, C, st);
      k.s(0.19, s * 0.36, 1.52, 0, C, { ...st, scale: [1, 0.8, 1] }).add(new THREE.CapsuleGeometry(0.085, 0.42, 5, 12), C, { ...st, at: [s * 0.41, 1.22, 0.05], rot: [-0.15, 0, s * 0.1] }).s(0.1, s * 0.43, 0.92, 0.12, C, st);
      k.s(0.03, s * 0.065, 1.84, 0.185, 0x4dffc8, { glow: 4 });
    }
    k.sculpt(blend(0.08, ellipsoid([0, 1.35, 0], [0.31, 0.34, 0.23]), ellipsoid([0, 1.0, 0], [0.24, 0.16, 0.19])), C, { ...st, cell: 0.04, min: [-0.4, 0.75, -0.35], max: [0.4, 1.75, 0.35] });
    k.s(0.2, 0, 1.83, 0, C, { ...st, scale: [0.95, 1.1, 1] }).b(0.3, 0.045, 0.05, 0, 1.84, 0.17, 0x120e18).add(new THREE.CapsuleGeometry(0.06, 0.28, 5, 10), 0xc22d4a, { at: [0, 2.12, -0.08], rot: [0.7, 0, 0], finish: 'fur' });
    k.c(0.025, 0.025, 2.2, 0.55, 1.2, 0.14, Wood.dark, {}, 8).add(cut(new THREE.Shape([new THREE.Vector2(0, 0), new THREE.Vector2(0.34, 0.16), new THREE.Vector2(0.38, -0.2), new THREE.Vector2(0, -0.12)]), 0.03), C, { ...st, at: [0.55, 2.1, 0.14] }).add(new THREE.ConeGeometry(0.05, 0.3, 8), C, { ...st, at: [0.55, 2.4, 0.14] });
  });

export const candelabra = () =>
  kit('candelabra', (k) => {
    k.add(turned([[0, 0], [0.26, 0], [0.24, 0.06], [0.07, 0.14], [0.04, 0.3], [0.08, 0.5], [0.035, 0.62], [0.035, 1.3], [0.08, 1.38], [0.03, 1.48], [0, 1.5]], 16), 0xffb93a, GOLD);
    k.candle(0, 1.52, 0, 0.22, 0.04);
    for (let i = 0; i < 4; i++) {
      const [c, s] = [Math.cos(i * 1.57 + 0.4), Math.sin(i * 1.57 + 0.4)];
      k.add(tube([[c * 0.04, 1.2, s * 0.04], [c * 0.2, 1.1, s * 0.2], [c * 0.34, 1.22, s * 0.34], [c * 0.34, 1.36, s * 0.34]], 0.02, 12, 6), 0xffb93a, GOLD).c(0.07, 0.03, 0.04, c * 0.34, 1.37, s * 0.34, 0xffb93a, GOLD, 10).candle(c * 0.34, 1.39, s * 0.34, 0.18);
    }
  });

/** Broad-leaved plant in a glazed pot. */
export const palm = (pot = 0x2f6f8c) =>
  leafy(
    kitMesh(`palm:${pot}`, () => {
      const r = seeded(pot);
      const k = new Kit();
      k.add(turned([[0, 0], [0.24, 0], [0.36, 0.3], [0.33, 0.46], [0.39, 0.52], [0.33, 0.55], [0.3, 0.46], [0, 0.45]], 22), pot, { roughness: 0.15 }).c(0.3, 0.3, 0.05, 0, 0.45, 0, 0x3a2a20, { finish: 'earth' });
      const s = new Scraps('foliage', { roughness: 0.6 });
      for (let i = 0; i < 13; i++) {
        const a = i * 2.4;
        const out = 0.55 + r() * 0.5;
        const up = 0.7 + r() * 0.8;
        const at = (t: number) => V(Math.cos(a) * out * t, 0.5 + up * Math.sin(t * 2.3), Math.sin(a) * out * t);
        const side = V(-Math.sin(a), 0, Math.cos(a));
        const col = jitter([0x2f7a3c, 0x4a9a44, 0x256a44][i % 3], r, 0.2);
        for (let q = 0; q < 7; q++) {
          const [t0, t1] = [q / 7, (q + 1) / 7];
          const w = (t: number) => 0.13 * Math.sin(Math.min(1, t * 1.05) * Math.PI) ** 0.7 + 0.008;
          const n = side.clone().cross(at(t1).sub(at(t0))).normalize();
          if (n.y < 0) n.negate();
          for (const f of [-1, 1]) {
            const e0 = at(t0).addScaledVector(side, f * w(t0)).add(V(0, 0.05 * w(t0) * 8, 0));
            const e1 = at(t1).addScaledVector(side, f * w(t1)).add(V(0, 0.05 * w(t1) * 8, 0));
            s.quad(at(t0), e0, e1, at(t1), col, n.clone().addScaledVector(side, -f * 0.35).normalize());
          }
        }
      }
      return fuse(k, s);
    }),
  );

/** Raised bed of night flowers that glow. */
export const flowerbed = (w: number, d: number, petal: number) =>
  leafy(
    kitMesh(`bed:${w}:${d}:${petal}`, () => {
      const r = seeded(petal + w * 10);
      const k = new Kit();
      for (const s of [-1, 1]) k.b(w, 0.34, 0.14, 0, 0.17, (s * d) / 2, 0xb0a4b4, 'stone').b(0.14, 0.34, d, (s * w) / 2, 0.17, 0, 0xb0a4b4, 'stone');
      k.b(w - 0.1, 0.24, d - 0.1, 0, 0.12, 0, 0x3a2a20, 'earth');
      const s = new Scraps('foliage', { roughness: 0.92 });
      for (let i = 0; i < w * d * 60; i++) s.leaf(V((r() - 0.5) * (w - 0.1), 0.25 + r() * 0.3, (r() - 0.5) * (d - 0.1)), V(0, 1, 0.2), 0.2 + r() * 0.12, jitter([0x2f7a3c, 0x4a9a44, 0x256a44][i % 3], r, 0.25), r);
      const petalGeo = plain(new THREE.SphereGeometry(0.08, 8, 6));
      for (let i = 0; i < w * d * 5; i++) {
        const [x, y, z] = [(r() - 0.5) * (w - 0.3), 0.5 + r() * 0.35, (r() - 0.5) * (d - 0.3)];
        k.c(0.012, 0.016, y, x, y / 2, z, 0x4a8a44, {}, 5);
        for (let p = 0; p < 5; p++) k.add(petalGeo, petal, { at: [x + Math.cos(p * 1.257) * 0.08, y, z + Math.sin(p * 1.257) * 0.08], rot: [0, -p * 1.257, 0.5], scale: [1, 0.35, 0.65], glow: 0.7 });
        k.s(0.045, x, y + 0.03, z, 0xffe07a, { glow: 2 });
      }
      return fuse(k, s);
    }),
  );

/** Round stone planter for the great glasshouse tree. */
export const planter = (R: number) =>
  kit(`planter:${R}`, (k, r) => {
    const n = Math.round(R * 9);
    for (let row = 0; row < 2; row++) for (let i = 0; i < n; i++) {
      const a = ((i + row * 0.5) / n) * Math.PI * 2;
      k.add(bx(Math.round(((Math.PI * 2 * R) / n) * 100) / 100 - 0.02, 0.24, 0.26), jitter(0xa89cb0, r, 0.16), { at: [Math.cos(a) * R, 0.12 + row * 0.25, Math.sin(a) * R], rot: [0, -a + Math.PI / 2, 0], finish: 'stone' });
    }
    k.c(R, R, 0.4, 0, 0.2, 0, 0x3f5a2c, { finish: 'foliage' }, 32);
  });

/** Snapping flytrap; the jaws are separate so the board can move them. */
export const trapStalk = () =>
  kit('trapstalk', (k) => {
    k.add(turned([[0, 0], [0.34, 0], [0.5, 0.42], [0.55, 0.55], [0.46, 0.56], [0, 0.5]], 20), 0xb0603a, { finish: 'plaster' });
    k.add(tube([[0, 0.45, 0], [0.25, 0.85, 0], [0.15, 1.35, 0.05], [0, 1.65, 0.12]], 0.09, 20, 9), 0x4a9a3c);
    for (let i = 0; i < 6; i++) k.add(new THREE.SphereGeometry(0.42, 14, 8), jitter(0x3a8a3a, () => i / 6), { at: [Math.cos(i * 1.05) * 0.42, 0.62, Math.sin(i * 1.05) * 0.42], rot: [0, -i * 1.05, 0.35], scale: [1, 0.1, 0.42], finish: 'foliage' });
  });

export const trapJaw = () =>
  kit('trapjaw', (k) => {
    const form: Sdf = (x, y, z) => Math.max(Math.abs(Math.hypot(x, y * 1.25, z) - 0.42) - 0.055, -y);
    k.sculpt(form, 0x5fbf3f, { cell: 0.045, min: [-0.55, -0.03, -0.55], max: [0.55, 0.5, 0.55], paint: (c, x, y, z) => void (Math.hypot(x, y * 1.25, z) < 0.41 && c.setHex(0xe0406a)) });
    for (let i = 0; i < 13; i++) {
      const a = (i / 12) * Math.PI;
      k.add(new THREE.ConeGeometry(0.035, 0.2, 7), 0xfff4d0, { at: [Math.cos(a) * 0.42, -0.06, Math.sin(a) * 0.42], rot: [Math.PI, 0, 0] });
    }
  });

/** The house keeper of time: tells which secret doors stand open. Gems and hands are the board's. */
export const greatClock = () =>
  kit('greatclock', (k) => {
    const st = { finish: 'stone' } as const;
    for (let i = 0; i < 3; i++) k.add(new THREE.CylinderGeometry(1.9 - i * 0.34, 2.0 - i * 0.34, 0.2, 40), [0x7a7088, 0x9a8fa8, 0xb8acc4][i], { ...st, at: [0, 0.1 + i * 0.2, 0] });
    for (let i = 0; i < 24; i++) k.b(0.1, 0.03, 0.2, Math.sin(i * 0.2618) * 1.78, 0.21, Math.cos(i * 0.2618) * 1.78, 0xffc53d, { ...GOLD, rot: [0, i * 0.2618, 0] });
    k.b(1.25, 1.3, 1.05, 0, 1.2, 0, Wood.red).b(1.42, 0.14, 1.22, 0, 0.66, 0, Wood.dark).b(1.42, 0.14, 1.22, 0, 1.86, 0, Wood.dark);
    k.b(0.72, 0.86, 0.04, 0, 1.24, 0.53, 0xffa030, { glow: 0.7 });
    for (const x of [-0.42, 0.42]) k.b(0.12, 1.1, 0.1, x, 1.25, 0.53, 0xffc53d, GOLD);
    for (const s of [-1, 1]) for (const z of [-1, 1]) k.add(leg(1.2, 0.09), 0xffc53d, { ...GOLD, at: [s * 0.62, 0.7, z * 0.52] });
    // Face tipped back so it reads from above.
    k.add(new THREE.CylinderGeometry(0.98, 0.98, 0.34, 44), Wood.red, { at: [0, 2.55, 0.12], rot: [Math.PI / 2 - 0.6, 0, 0], finish: 'wood' });
    k.add(new THREE.TorusGeometry(0.93, 0.09, 12, 48), 0xffc53d, { ...GOLD, at: [0, 2.65, 0.27], rot: [-0.6, 0, 0] });
    k.add(new THREE.CircleGeometry(0.88, 48), 0xfff0cf, { at: [0, 2.655, 0.275], rot: [-0.6, 0, 0], glow: 0.12, roughness: 0.2 });
    for (const s of [-1, 1]) k.add(tube([[s * 0.7, 1.95, 0], [s * 1.1, 2.1, 0], [s * 1.15, 2.6, -0.1], [s * 0.95, 2.9, -0.15], [s * 1.2, 3.1, -0.2]], 0.07, 24, 8), 0xffc53d, GOLD);
    k.add(cut(mothShape(0.62), 0.1, 0.02), 0xffc53d, { ...GOLD, at: [0, 3.5, -0.35], rot: [-0.45, 0, 0] });
  });

export const grandfather = () =>
  kit('grandfather', (k) => {
    k.b(0.8, 0.5, 0.5, 0, 0.25, 0, Wood.red).b(0.6, 1.1, 0.4, 0, 1.0, 0, Wood.red).b(0.8, 0.7, 0.5, 0, 1.85, 0, Wood.red).b(0.9, 0.1, 0.58, 0, 2.23, 0, Wood.dark);
    k.b(0.36, 0.86, 0.03, 0, 1.02, 0.2, 0xffb04a, { glow: 0.9 }).c(0.09, 0.09, 0.03, 0.05, 0.8, 0.23, 0xffc53d, { ...GOLD, rot: [Math.PI / 2, 0, 0] });
    k.add(new THREE.CircleGeometry(0.26, 28), 0xfff0cf, { at: [0, 1.87, 0.26], glow: 0.6 }).add(new THREE.TorusGeometry(0.27, 0.03, 8, 28), 0xffc53d, { ...GOLD, at: [0, 1.87, 0.26] }).b(0.025, 0.2, 0.02, 0, 1.94, 0.275, Wood.black).b(0.15, 0.025, 0.02, 0.06, 1.87, 0.275, Wood.black);
  });

/** Ballroom column, cut off level with the walls, with a fern on top. */
export const column = () =>
  kit('column', (k) => {
    const flute = turned([[0.3, 0], [0.27, 1.25]], 40);
    const p = flute.getAttribute('position');
    for (let i = 0; i < p.count; i++) {
      const a = Math.atan2(p.getZ(i), p.getX(i));
      const f = 1 - 0.07 * Math.abs(Math.sin(a * 8));
      p.setXYZ(i, p.getX(i) * f, p.getY(i), p.getZ(i) * f);
    }
    flute.computeVertexNormals();
    k.b(0.85, 0.16, 0.85, 0, 0.08, 0, 0xe8dcc8, 'stone').add(new THREE.TorusGeometry(0.3, 0.07, 10, 28), 0xffc53d, { ...GOLD, at: [0, 0.22, 0], rot: [Math.PI / 2, 0, 0] }).add(flute, 0xf0e6d6, { at: [0, 0.2, 0], roughness: 0.3 }).add(turned([[0.27, 0], [0.42, 0.18], [0.46, 0.2], [0, 0.2]], 28), 0xffc53d, { ...GOLD, at: [0, 1.42, 0] }).b(0.9, 0.12, 0.9, 0, 1.68, 0, 0xe8dcc8, 'stone');
  });

export const console_ = () =>
  kit('console', (k, r) => {
    k.b(1.8, 0.09, 0.55, 0, 0.86, 0, Wood.red).b(1.7, 0.16, 0.45, 0, 0.75, 0, Wood.dark);
    for (const x of [-0.78, 0.78]) for (const z of [-0.18, 0.18]) k.add(leg(0.7, 0.05), Wood.dark, { at: [x, 0, z] });
    k.add(turned([[0, 0], [0.1, 0], [0.18, 0.18], [0.08, 0.36], [0.12, 0.42]], 18), 0x3f5fa8, { at: [0, 0.9, 0], roughness: 0.12 });
    for (let i = 0; i < 9; i++) {
      const [x, y, z] = [(r() - 0.5) * 0.5, 1.45 + r() * 0.3, (r() - 0.5) * 0.3];
      k.add(tube([[0, 1.3, 0], [x * 0.7, 1.4, z * 0.7], [x, y, z]], 0.012, 6, 5), 0x4a8a44).s(0.075, x, y, z, [0xc22d4a, 0x7a2f8c, 0xe8d8f0][i % 3], { scale: [1, 0.8, 1] });
    }
    k.candle(-0.65, 0.91, 0, 0.26).candle(0.65, 0.91, 0, 0.18);
  });

/** Framed ancestor for a wall panel. Faces +z, centred on its middle. */
export function portrait(who: number, w = 0.9, h = 1.1): THREE.Mesh {
  return kit(`portrait:${who}:${w}`, (k) => {
    k.b(w + 0.2, h + 0.2, 0.1, 0, 0, 0, 0xc8872a, GOLD).b(w, h, 0.05, 0, 0, 0.05, [0x2a3f5a, 0x4a2a3a, 0x2f4a3a, 0x3a2f5a][who % 4], { roughness: 0.4 });
    const f = h / 0.95;
    const coat = [0x8c2734, 0x2f6b58, 0x5a3a7a, 0xb8862e][who % 4];
    const skin = [0xe8c0a0, 0x8a5a3c, 0xd0a078, 0xc8e8d8][who % 4];
    k.add(new THREE.SphereGeometry(0.3, 18, 12), coat, { at: [0, -0.35 * f, 0.07], scale: [f, 0.62 * f, 0.12] }).add(new THREE.SphereGeometry(0.17, 18, 14), skin, { at: [0, 0.08 * f, 0.075], scale: [f, 1.2 * f, 0.2] });
    k.add(new THREE.SphereGeometry(0.2, 16, 10), [0x2a1d1d, 0xd8d0e0, 0x8a3a1e, 0x1d1622][who % 4], { at: [0, 0.22 * f, 0.07], scale: [f, 0.7 * f, 0.18] });
    for (const s of [-1, 1]) k.s(0.022, s * 0.065 * f, 0.1 * f, 0.112, 0xffe07a, { glow: 2.5 });
  });
}

/** Oak door leaf standing open against its frame. */
export const doorFrame = (hue: number | null) =>
  kit(`doorframe:${hue}`, (k) => {
    const c = hue === null ? Wood.dark : Wood.red;
    for (const s of [-1, 1]) {
      k.b(0.26, 1.95, 0.74, s * 1.36, 0.975, 0, c).b(0.36, 0.2, 0.84, s * 1.36, 0.1, 0, Wood.black);
      k.b(0.38, 0.12, 0.86, s * 1.36, 1.98, 0, 0xc8872a, GOLD);
      if (hue === null) k.add(turned([[0, 0], [0.1, 0], [0.05, 0.08], [0.14, 0.2], [0, 0.34]], 12), 0xc8872a, { ...GOLD, at: [s * 1.36, 2.04, 0] });
      else k.add(new THREE.OctahedronGeometry(0.01, 0), 0xffffff, { at: [s * 1.36, 2.04, 0] });
    }
    k.b(2.5, 0.05, 0.72, 0, 0.0, 0, 0x5a4a58, 'stone');
  });

/** Coloured gem that sits on a secret door's posts; lit while the door stands open. */
export const doorGem = (color: number) => kit(`gem:${color}`, (k) => void k.add(new THREE.OctahedronGeometry(0.2, 0), color, { scale: [0.8, 1.25, 0.8], glow: 2.2, roughness: 0.05 }).add(new THREE.OctahedronGeometry(0.1, 0), 0xffffff, { glow: 2, scale: [0.8, 1.25, 0.8] }));

/** What fills a secret doorway while it is shut. 2.5 wide, faces both ways. */
export function falseWall(guise: 'books' | 'portrait' | 'hearth' | 'clock'): THREE.Mesh {
  if (guise === 'books') return bookcase(2.46, 1.86, true);
  return kit(`false:${guise}`, (k) => {
    k.b(2.46, 1.8, 0.5, 0, 0.9, 0, 0x5a3560).b(2.5, 0.14, 0.62, 0, 1.82, 0, Wood.dark).b(2.5, 0.4, 0.58, 0, 0.2, 0, Wood.red);
    for (const f of [-1, 1]) {
      const rot: V3 = [0, f < 0 ? Math.PI : 0, 0];
      const z = f * 0.29;
      if (guise === 'portrait') {
        k.b(1.5, 1.14, 0.1, 0, 1.08, z, 0xc8872a, GOLD).b(1.3, 0.94, 0.06, 0, 1.08, z + f * 0.04, 0x26384f);
        k.add(new THREE.SphereGeometry(0.4, 18, 12), 0x8c2734, { at: [0, 0.76, z + f * 0.07], scale: [1, 0.55, 0.1], rot }).s(0.2, 0, 1.18, z + f * 0.07, 0xd0a078, { scale: [1, 1.2, 0.2] }).s(0.23, 0, 1.34, z + f * 0.065, 0xd8d0e0, { scale: [1, 0.65, 0.2] });
        for (const s of [-1, 1]) k.s(0.028, s * 0.075, 1.2, z + f * 0.115, 0xffe07a, { glow: 3 });
      } else if (guise === 'hearth') {
        for (const s of [-1, 1]) k.b(0.34, 1.3, 0.16, s * 0.72, 0.65, z, 0x9a8fa0, 'stone');
        k.b(1.9, 0.26, 0.2, 0, 1.4, z, 0xb0a4b4, 'stone').b(1.1, 1.1, 0.05, 0, 0.62, z, 0x1d1418);
        for (let i = 0; i < 5; i++) k.add(new THREE.ConeGeometry(0.12, 0.4 + (i % 3) * 0.18, 8), i % 2 ? 0xff7a1e : 0xffc84a, { at: [(i - 2) * 0.17, 0.32 + (i % 3) * 0.09, z + f * 0.06], glow: 3.2 });
      } else {
        k.add(new THREE.CylinderGeometry(0.5, 0.5, 0.1, 32), 0xc8872a, { ...GOLD, at: [0, 1.15, z], rot: [Math.PI / 2, 0, 0] }).add(new THREE.CircleGeometry(0.42, 32), 0xfff0cf, { at: [0, 1.15, z + f * 0.055], rot, glow: 0.7 });
        for (let i = 0; i < 12; i++) k.b(0.03, 0.08, 0.02, Math.sin(i * 0.5236) * 0.35, 1.15 + Math.cos(i * 0.5236) * 0.35, z + f * 0.06, Wood.black, { rot: [0, 0, -i * 0.5236] });
        k.b(0.035, 0.28, 0.02, 0, 1.28, z + f * 0.07, Wood.black).b(0.22, 0.035, 0.02, 0.1, 1.15, z + f * 0.07, Wood.black);
        for (const s of [-1, 1]) k.b(0.5, 1.0, 0.06, s * 0.9, 1.1, z, 0x7a4a80);
      }
    }
  });
}

/** Low outer frame of the glasshouse, `w` long: iron ribs over a stone sill. */
export const glazing = (w: number) =>
  kit(`glazing:${w}`, (k) => {
    k.b(w, 0.5, 0.42, 0, 0.25, 0, 0xa89cb0, 'stone').b(w, 0.09, 0.5, 0, 0.53, 0, 0x3f9c88, { ...IRON, metalness: 0.4 });
    const n = Math.round(w / 1.25);
    for (let i = 0; i <= n; i++) k.b(0.07, 1.7, 0.07, -w / 2 + (i / n) * w, 1.35, 0, 0x3f9c88, { ...IRON, metalness: 0.4 });
    for (let i = 0; i < n; i++) k.add(new THREE.TorusGeometry(w / n / 2, 0.03, 6, 14, Math.PI), 0x3f9c88, { ...IRON, metalness: 0.4, at: [-w / 2 + ((i + 0.5) / n) * w, 1.6, 0], scale: [1, 0.9, 1] });
    k.b(w, 0.08, 0.1, 0, 2.2, 0, 0x3f9c88, { ...IRON, metalness: 0.4 }).b(w, 0.045, 0.05, 0, 1.15, 0, 0x3f9c88, { ...IRON, metalness: 0.4 });
  });

/** Tall arched window pane set in a low outer wall. */
export const wallWindow = () =>
  kit('wallwindow', (k) => {
    const ring = archPath(new THREE.Shape(), 1.1, 1.25);
    ring.holes.push(archPath(new THREE.Path(), 0.9, 1.1));
    k.add(cut(ring, 0.5, 0.02), Tone.trim, { finish: 'wood' }).add(new THREE.ShapeGeometry(archPath(new THREE.Shape(), 0.92, 1.12), 8), 0x4f7fd0, { glow: 0.9, at: [0, 0, 0.02] }).b(0.04, 1.05, 0.08, 0, 0.52, 0.02, Tone.trim).b(0.9, 0.04, 0.08, 0, 0.5, 0.02, Tone.trim);
  });

export { once };
