import * as THREE from 'three';
import { Model, type PartOptions } from '../render/model';
import { ball, blend, carve, ellipsoid, limb, lock, sculpt, taper, type Sdf } from '../render/sculpt';
import { glowSprite, seeded, textTexture, type Bird } from './decor';
import { bx } from './manorHouse';
import { clock, cut, fuse, jitter, kitMesh, mothShape, once, Scraps, slates, Tone, tube, turned, V } from './manorKit';

/*
 * Things out in the grounds of Hollow Hill Manor, and the residents: ghosts,
 * bats and a cat. Everything is built at the origin facing +z.
 */

const IRON: PartOptions = { finish: 'metal', roughness: 0.45 };
const GOLD: PartOptions = { metalness: 0.7, roughness: 0.25, glow: 0.12 };
const STONE: PartOptions = { finish: 'stone' };

/** Moss gathers on whatever faces the sky. */
const mossy = (amount = 0.7) => {
  const moss = new THREE.Color(Tone.moss);
  return (c: THREE.Color, x: number, y: number, z: number) => void c.lerp(moss, amount * Math.max(0, Math.sin(x * 7 + z * 5 + y * 3) * 0.5 + 0.2));
};

// ------------------------------------------------------------------ pumpkins

function pumpkinForm(ribs: number, squash: number): Sdf {
  return (x, y, z) => {
    const a = Math.atan2(z, x);
    const r = Math.hypot(x, z);
    const groove = 0.045 * Math.abs(Math.sin((a * ribs) / 2)) ** 0.6;
    const dip = 0.16 * Math.exp(-((r / 0.13) ** 2));
    return (Math.hypot(x, (y - 0.42 * squash) / squash, z) - 0.46 - groove + dip * (y > 0 ? 1 : 0.3)) * 0.75;
  };
}

/** Ribbed pumpkin; carved ones are hollow with a candle inside. `face` 0 = whole. */
export function pumpkinGeo(face: 0 | 1 | 2, color: number = Tone.pumpkin): THREE.BufferGeometry {
  return once(`manor:pumpkin:${face}:${color}`, () => {
    const m = new Model();
    const squash = face === 2 ? 1.02 : 0.84;
    const whole = pumpkinForm(9, squash);
    let form = whole;
    if (face) {
      const y0 = 0.42 * squash;
      const tri = (cx: number, cy: number, w: number, h: number, up: number): Sdf => (x, y) => {
        const q = ((y - cy) * up) / h + 0.5;
        return Math.max(Math.abs(x - cx) - w * (1 - q), Math.abs(y - cy) - h / 2) * 0.8;
      };
      const grin: Sdf = (x, y) => {
        const line = y0 - 0.17 + x * x * 1.1;
        const teeth = 0.03 * Math.sign(Math.sin(x * 26));
        return Math.max(Math.abs(x) - 0.3, Math.abs(y - line) - 0.065 - teeth * 0.6);
      };
      const front = (s: Sdf): Sdf => (x, y, z) => Math.max(s(x, y, z), 0.12 - z);
      form = carve(0.02, whole, (x, y, z) => whole(x, y, z) + 0.1, front(tri(-0.17, y0 + 0.1, 0.11, 0.17, face === 1 ? 1 : -1)), front(tri(0.17, y0 + 0.1, 0.11, 0.17, 1)), front(tri(0, y0 - 0.01, 0.05, 0.08, 1)), front(grin));
      m.add(new THREE.SphereGeometry(0.34, 18, 12), 0xffb02e, { at: [0, y0, 0], scale: [1, squash, 1], glow: 5 });
    }
    const deep = new THREE.Color(color).multiplyScalar(0.62);
    m.sculpt(form, color, { cell: face ? 0.045 : 0.07, min: [-0.6, -0.1, -0.6], max: [0.6, 1.05, 0.6], roughness: 0.38, paint: (c, x, _y, z) => void c.lerp(deep, 0.55 * (1 - Math.abs(Math.sin((Math.atan2(z, x) * 9) / 2)) ** 0.5)) });
    m.add(tube([[0, 0.68 * squash, 0], [0.02, 0.86 * squash, 0], [0.12, 0.98 * squash, 0.03]], 0.05, 8, 6), 0x5d7a35, { finish: 'wood' });
    return m.geometry();
  });
}

/** Leafy trailing vine. */
export function vineGeo(seed: number): THREE.BufferGeometry {
  return once(`manor:vine:${seed}`, () => {
    const r = seeded(seed + 40);
    const s = new Scraps('foliage', { roughness: 0.9 });
    const pts = Array.from({ length: 6 }, (_, i): [number, number, number] => [i * 0.5 - 1.25, 0.06 + (i % 2) * 0.05, Math.sin(i * 1.9 + seed) * 0.4]);
    const m = new Model().add(tube(pts, 0.03, 24, 5), 0x567a35);
    const curve = new THREE.CatmullRomCurve3(pts.map((p) => V(...p)));
    for (let i = 0; i < 26; i++) s.leaf(curve.getPoint(r()).add(V((r() - 0.5) * 0.4, 0.1 + r() * 0.14, (r() - 0.5) * 0.4)), V(0, 1, 0), 0.34 + r() * 0.16, jitter(0x4b7a34, r, 0.25), r);
    return fuse(m, s);
  });
}

// ------------------------------------------------------------------ graveyard

/** Six kinds of grave marker, each chipped and leaning into its own mound. */
export function graveGeo(kind: number): THREE.BufferGeometry {
  return once(`manor:grave:${kind}`, () => {
    const m = new Model();
    const c = [0x9a94a8, 0x8a8a92, 0xa89c94][kind % 3];
    const o: PartOptions = { ...STONE, paint: mossy() };
    const mound: Sdf = (x, y, z) => (Math.hypot(x / 0.55, y / 0.24, (z - 0.85) / 0.95) - 1) * 0.22;
    m.sculpt(mound, 0x5a4232, { cell: 0.09, min: [-0.7, -0.05, -0.2], max: [0.7, 0.35, 1.95], finish: 'earth', paint: mossy(0.9) });
    m.add(bx(1.0, 0.16, 0.42), c, { ...o, at: [0, 0.1, 0] });
    const slab = (shape: THREE.Shape, d = 0.2) => cut(shape, d, 0.025);
    const s = new THREE.Shape();
    if (kind % 6 === 0) {
      s.moveTo(-0.38, 0); s.lineTo(0.38, 0); s.lineTo(0.38, 0.75); s.absarc(0, 0.75, 0.38, 0, Math.PI, false);
      m.add(slab(s), c, { ...o, at: [0, 0.15, 0] }).add(cut(mothShape(0.2), 0.03), 0x5a5468, { at: [0, 0.98, 0.12] });
      for (const y of [0.42, 0.55, 0.68]) m.add(bx(0.4, 0.035, 0.02), 0x5a5468, { at: [0, y, 0.125] });
    } else if (kind % 6 === 1) {
      m.add(turned([[0, 0], [0.24, 0], [0.2, 0.2], [0.13, 0.3], [0.11, 1.0], [0.2, 1.1], [0.22, 1.35], [0.12, 1.45], [0.1, 1.55], [0, 1.62]], 14), c, { ...o, at: [0, 0.16, 0] });
    } else if (kind % 6 === 2) {
      m.add(new THREE.CylinderGeometry(0.13, 0.27, 1.5, 4), c, { ...o, at: [0, 0.9, 0], rot: [0, Math.PI / 4, 0] }).add(new THREE.ConeGeometry(0.19, 0.24, 4), c, { ...o, at: [0, 1.76, 0], rot: [0, Math.PI / 4, 0] });
    } else if (kind % 6 === 3) {
      // Snapped clean across, the top half resting against the stump.
      s.moveTo(-0.42, 0); s.lineTo(0.42, 0); s.lineTo(0.42, 0.3); s.lineTo(0.1, 0.5); s.lineTo(-0.12, 0.38); s.lineTo(-0.42, 0.62);
      m.add(slab(s), c, { ...o, at: [0, 0.15, 0] }).add(bx(0.8, 0.55, 0.18), c, { ...o, at: [0.2, 0.32, 0.42], rot: [-1.0, 0.2, 0.15] });
    } else if (kind % 6 === 4) {
      // Hooded watcher holding a light.
      m.sculpt(blend(0.1, limb([0, 0.1, 0], [0, 0.95, 0], 0.34, 0.2), ball(0, 1.18, 0.02, 0.2), limb([-0.18, 0.85, 0], [-0.05, 0.72, 0.27], 0.09, 0.07), limb([0.18, 0.85, 0], [0.05, 0.72, 0.27], 0.09, 0.07)), c, { ...o, cell: 0.05, min: [-0.45, 0, -0.42], max: [0.45, 1.5, 0.45], at: [0, 0.14, 0] });
      m.add(new THREE.SphereGeometry(0.13, 14, 10), 0x2a2436, { at: [0, 1.31, 0.12], scale: [1, 1.15, 0.7] }).add(new THREE.SphereGeometry(0.1, 14, 10), Tone.wisp, { at: [0, 0.94, 0.33], glow: 2.6 });
    } else {
      s.moveTo(-0.36, 0); s.lineTo(0.36, 0); s.lineTo(0.42, 0.9); s.quadraticCurveTo(0.2, 0.85, 0, 1.15); s.quadraticCurveTo(-0.2, 0.85, -0.42, 0.9);
      m.add(slab(s), c, { ...o, at: [0, 0.15, 0], rot: [-0.08, 0, 0] });
      for (const y of [0.4, 0.54, 0.68]) m.add(bx(0.42, 0.035, 0.02), 0x5a5468, { at: [0, y, 0.12] });
    }
    // Something someone left.
    if (kind % 2) for (let i = 0; i < 5; i++) m.add(new THREE.SphereGeometry(0.06, 9, 7), [0xc22d4a, 0xe8d8f0, 0x8a3fae][i % 3], { at: [0.25 + Math.cos(i * 1.26) * 0.07, 0.3, 0.4 + Math.sin(i * 1.26) * 0.07] });
    else m.add(new THREE.CylinderGeometry(0.05, 0.055, 0.16, 10), 0xfff0d2, { at: [-0.32, 0.27, 0.3], glow: 0.4 }).add(new THREE.SphereGeometry(0.045, 9, 7), 0xffc05a, { at: [-0.32, 0.41, 0.3], scale: [0.7, 1.7, 0.7], glow: 5 });
    return m.geometry();
  });
}

/** Family crypt: coursed stone, moth pediment, a door ajar on green light. */
export function crypt(): { group: THREE.Group; door: THREE.Object3D; glow: THREE.Sprite } {
  const group = new THREE.Group();
  group.add(
    kitMesh('crypt', () => {
      const r = seeded(5150);
      const m = new Model();
      for (let i = 0; i < 3; i++) m.add(bx(4.4 - i * 0.3, 0.16, 3.7 - i * 0.3), jitter(Tone.stone, r), { ...STONE, at: [0, 0.08 + i * 0.16, 0.1] });
      for (let row = 0; row < 7; row++) {
        for (const [len, ox, oz, ry] of [[3.2, 0, -1.25, 0], [2.5, -1.6, 0, 1], [2.5, 1.6, 0, 1], [3.2, 0, 1.2, 0]]) {
          for (let x = -len / 2, i = 0; x < len / 2 - 0.05; i++) {
            const l = Math.min(0.5 + ((i + row) % 2) * 0.25, len / 2 - x);
            const c = x + l / 2;
            x += l;
            if (oz > 1 && Math.abs(c) < 0.75 && row < 6) continue;
            m.add(bx(Math.round(l * 20) / 20 - 0.02, 0.33, 0.34), jitter(0x9088a0, r, 0.18), { ...STONE, paint: mossy(0.5), at: [ox + (ry ? 0 : c), 0.66 + row * 0.35, oz + (ry ? c : 0)], rot: [0, ry ? Math.PI / 2 : 0, 0] });
          }
        }
      }
      m.add(bx(1.5, 2.1, 0.05), 0x2aff9a, { at: [0, 1.5, 0.98], glow: 1.3 });
      for (const x of [-1.45, -0.85, 0.85, 1.45]) m.add(turned([[0, 0], [0.24, 0], [0.24, 0.12], [0.17, 0.2], [0.145, 2.1], [0.2, 2.2], [0.25, 2.3], [0, 2.3]], 18), 0xb8b0c0, { ...STONE, at: [x, 0.48, 1.62] });
      m.add(bx(3.9, 0.3, 3.6), 0xa098ac, { ...STONE, at: [0, 2.95, 0.15] });
      m.add(cut(new THREE.Shape([new THREE.Vector2(-1.95, 0), new THREE.Vector2(1.95, 0), new THREE.Vector2(0, 1.15)]), 3.3, 0.02), 0x9088a0, { ...STONE, at: [0, 3.08, 0.15] });
      m.add(cut(mothShape(0.42), 0.08), 0x5fc0a0, { at: [0, 3.5, 1.86], glow: 0.5 });
      const s = new Scraps('stone', { roughness: 0.5 });
      const u = new Scraps('plain');
      for (const f of [-1, 1]) {
        const [e0, e1, t0, t1] = [V(f * 2.25, 2.95, 2.05), V(f * 2.25, 2.95, -1.75), V(0, 4.35, 2.05), V(0, 4.35, -1.75)];
        slates(s, u, r, f > 0 ? [e0, e1, t0, t1] : [e1, e0, t1, t0], { size: 0.32 });
      }
      for (const x of [-1.9, 1.9]) m.add(turned([[0, 0], [0.16, 0], [0.07, 0.1], [0.26, 0.4], [0.2, 0.46], [0, 0.42]], 14), 0xb8b0c0, { ...STONE, at: [x, 0.5, 2.0] }).add(new THREE.SphereGeometry(0.15, 12, 9), 0x4dffc8, { at: [x, 1.05, 2.0], scale: [0.8, 1.5, 0.8], glow: 2.8 });
      return fuse(m, s, u);
    }),
  );
  const door = new THREE.Group();
  door.position.set(-0.72, 0.5, 1.12);
  door.add(
    kitMesh('cryptdoor', () => {
      const m = new Model().add(bx(1.42, 2.1, 0.12), 0x4a3a5a, { at: [0.71, 1.05, 0], finish: 'wood' });
      for (const y of [0.4, 1.05, 1.7]) m.add(bx(1.3, 0.1, 0.16), Tone.iron, { ...IRON, at: [0.71, y, 0] });
      return m.add(new THREE.TorusGeometry(0.1, 0.025, 7, 18), 0xffc53d, { ...GOLD, at: [1.2, 1.05, 0.1] }).geometry();
    }),
  );
  const glow = glowSprite(Tone.wisp, 3, 0.4);
  glow.position.set(0, 1.5, 1.9);
  group.add(door, glow);
  return { group, door, glow };
}

// ------------------------------------------------------------------ ironwork

/** Wrought fence along x: spears, scrolls and stone posts. */
export const fence = (len: number, h = 1.15) =>
  kitMesh(`fence:${len}:${h}`, () => {
    const m = new Model();
    for (const y of [0.22, h - 0.25]) m.add(bx(len, 0.05, 0.05), Tone.iron, { ...IRON, at: [0, y, 0] });
    const n = Math.round(len / 0.3);
    for (let i = 1; i < n; i++) {
      const x = -len / 2 + (i / n) * len;
      m.add(new THREE.CylinderGeometry(0.02, 0.02, h, 6), Tone.iron, { ...IRON, at: [x, h / 2, 0] }).add(new THREE.ConeGeometry(0.05, 0.17, 6), Tone.iron, { ...IRON, at: [x, h + 0.06, 0] });
      if (i % 2) m.add(new THREE.TorusGeometry(0.075, 0.013, 5, 12), Tone.iron, { ...IRON, at: [x + 0.15, h - 0.12, 0] });
    }
    for (const x of [-len / 2, len / 2]) {
      for (let i = 0; i < 4; i++) m.add(bx(0.44, (h + 0.2) / 4 - 0.02, 0.44), Tone.stone, { ...STONE, at: [x, ((i + 0.5) * (h + 0.2)) / 4, 0], rot: [0, (i % 2) * 0.05, 0], paint: mossy(0.5) });
      m.add(bx(0.58, 0.1, 0.58), 0xa098ac, { ...STONE, at: [x, h + 0.24, 0] }).add(turned([[0, 0], [0.1, 0], [0.06, 0.06], [0.17, 0.2], [0.12, 0.34], [0, 0.4]], 14), 0xa098ac, { ...STONE, at: [x, h + 0.28, 0] });
    }
    return m.geometry();
  });

/** The front gates, standing open under the family moth. */
export function gates(): THREE.Group {
  const g = new THREE.Group();
  g.add(
    kitMesh('gates', () => {
      const r = seeded(808);
      const m = new Model();
      for (const s of [-1, 1]) {
        for (let i = 0; i < 8; i++) m.add(bx(0.8 - (i > 6 ? -0.08 : 0), 0.31, 0.8), jitter(Tone.stone, r, 0.16), { ...STONE, at: [s * 2.1, 0.16 + i * 0.325, 0], rot: [0, (r() - 0.5) * 0.06, 0], paint: mossy(0.5) });
        m.add(bx(1.05, 0.14, 1.05), 0xa098ac, { ...STONE, at: [s * 2.1, 2.7, 0] });
        // Lantern on the pier.
        m.add(new THREE.CylinderGeometry(0.2, 0.14, 0.42, 6), 0xffb350, { at: [s * 2.1, 3.06, 0], glow: 2.8 }).add(new THREE.ConeGeometry(0.32, 0.26, 6), Tone.iron, { ...IRON, at: [s * 2.1, 3.4, 0] });
        for (let i = 0; i < 6; i++) m.add(new THREE.CylinderGeometry(0.018, 0.018, 0.46, 5), Tone.iron, { ...IRON, at: [s * 2.1 + Math.sin(i * 1.047 + 0.52) * 0.19, 3.06, Math.cos(i * 1.047 + 0.52) * 0.19] });
        // Gate leaf, swung inward.
        for (let i = 0; i < 6; i++) {
          const z = -0.35 - i * 0.28;
          const h = 1.5 + Math.sin((i / 5) * 1.57) * 0.55;
          m.add(new THREE.CylinderGeometry(0.024, 0.024, h, 6), Tone.iron, { ...IRON, at: [s * (1.7 - i * 0.05), h / 2 + 0.08, z] }).add(new THREE.ConeGeometry(0.055, 0.18, 6), Tone.iron, { ...IRON, at: [s * (1.7 - i * 0.05), h + 0.15, z] });
        }
        for (const y of [0.35, 1.25]) m.add(bx(0.05, 0.06, 1.55), Tone.iron, { ...IRON, at: [s * 1.58, y, -1.05], rot: [0, s * 0.18, 0] });
        m.add(tube([[s * 1.75, 2.7, 0], [s * 1.4, 3.3, 0], [s * 0.7, 3.65, 0], [0, 3.75, 0]], 0.05, 24, 7), Tone.iron, IRON).add(tube([[s * 1.75, 2.45, 0], [s * 1.3, 3.0, 0], [s * 0.7, 3.32, 0], [0, 3.42, 0]], 0.035, 24, 6), Tone.iron, IRON);
      }
      m.add(cut(mothShape(0.55), 0.07), 0xffc53d, { ...GOLD, at: [0, 4.15, 0] });
      return m.geometry();
    }),
  );
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 0.42), new THREE.MeshBasicMaterial({ map: textTexture('HOLLOW HILL', 'rgba(0,0,0,0)', '#ffd98a', 416, 68, '700 52px Georgia, serif'), transparent: true, side: THREE.DoubleSide }));
  sign.position.set(0, 3.12, 0.06);
  g.add(sign);
  return g;
}

export const lampPost = () =>
  kitMesh('lamppost', () => {
    const m = new Model();
    m.add(turned([[0, 0], [0.24, 0], [0.22, 0.12], [0.1, 0.24], [0.12, 0.42], [0.055, 0.55], [0.045, 1.9], [0.09, 1.98], [0.04, 2.06], [0, 2.1]], 14), Tone.iron, IRON);
    m.add(new THREE.CylinderGeometry(0.19, 0.12, 0.38, 6), 0xffb350, { at: [0, 2.3, 0], glow: 3 }).add(new THREE.ConeGeometry(0.29, 0.26, 6), Tone.iron, { ...IRON, at: [0, 2.6, 0] }).add(new THREE.SphereGeometry(0.05, 9, 7), 0xffc53d, { ...GOLD, at: [0, 2.76, 0] });
    for (let i = 0; i < 6; i++) m.add(new THREE.CylinderGeometry(0.014, 0.014, 0.42, 5), Tone.iron, { ...IRON, at: [Math.sin(i * 1.047 + 0.52) * 0.18, 2.3, Math.cos(i * 1.047 + 0.52) * 0.18] });
    return m.geometry();
  });

// ------------------------------------------------------------------ set pieces

/** Scarecrow in a patched coat; the pumpkin head is separate so it can turn. */
export function scarecrow(): { group: THREE.Group; head: THREE.Group } {
  const group = new THREE.Group();
  group.add(
    kitMesh('scarecrow', () => {
      const r = seeded(66);
      const m = new Model();
      m.add(new THREE.CylinderGeometry(0.07, 0.09, 2, 9), Tone.wood, { at: [0, 1, 0], finish: 'wood' }).add(new THREE.CylinderGeometry(0.05, 0.05, 2.3, 9), Tone.wood, { at: [0, 1.72, -0.04], rot: [0, 0, Math.PI / 2 + 0.06], finish: 'wood' });
      const coat = blend(0.12, limb([0, 1.65, 0], [0, 0.85, 0], 0.27, 0.4), limb([-0.2, 1.72, 0], [-0.95, 1.7, 0.03], 0.15, 0.14), limb([0.2, 1.72, 0], [0.95, 1.66, 0.03], 0.15, 0.14));
      m.sculpt((x, y, z) => Math.max(coat(x, y, z) - 0.02 * Math.sin(Math.atan2(z, x) * 7) * Math.max(0, 1.5 - y), 0.62 + 0.07 * Math.sin(x * 13) - y), 0x34507a, { cell: 0.055, min: [-1.2, 0.45, -0.5], max: [1.2, 2.05, 0.5], finish: 'fabric' });
      for (const [x, y, c] of [[-0.14, 1.15, 0xc22d4a], [0.17, 0.98, 0xe0a23c], [0.05, 1.45, 0x3f9c68]]) m.add(bx(0.22, 0.22, 0.04), c, { at: [x, y, 0.33], rot: [-0.1, 0, x], finish: 'fabric' });
      for (const s of [-1, 1]) for (let i = 0; i < 9; i++) m.add(new THREE.ConeGeometry(0.022, 0.4, 5), 0xe0b048, { at: [s * (1.12 + r() * 0.06), 1.68 + (r() - 0.5) * 0.2, 0.03 + (r() - 0.5) * 0.2], rot: [(r() - 0.5) * 0.8, 0, -s * (1.5 + (r() - 0.5) * 0.7)] });
      m.add(new THREE.TorusGeometry(0.23, 0.08, 9, 20), 0xc22d4a, { at: [0, 1.88, 0], rot: [Math.PI / 2, 0, 0], finish: 'fabric' });
      return m.geometry();
    }),
  );
  const head = new THREE.Group();
  head.position.y = 1.86;
  const face = new THREE.Mesh(pumpkinGeo(1), undefined);
  face.material = kitMesh('scarecrow', () => new THREE.BufferGeometry()).material;
  face.castShadow = true;
  head.add(
    face,
    kitMesh('crowhat', () =>
      new Model()
        .add(turned([[0, 0.12], [0.32, 0.1], [0.72, 0], [0.74, 0.03], [0.34, 0.16], [0.3, 0.3], [0.2, 0.62], [0.05, 1.0], [0, 1.02]], 22), 0x4a2f66, { at: [0, 0.68, 0], rot: [0.08, 0, 0.14], finish: 'fabric' })
        .add(new THREE.TorusGeometry(0.33, 0.045, 8, 24), 0xe0a23c, { at: [-0.03, 0.88, 0], rot: [Math.PI / 2 + 0.08, 0.14, 0] })
        .geometry(),
    ),
  );
  group.add(head);
  return { group, head };
}

export const well = () =>
  kitMesh('well', () => {
    const r = seeded(303);
    const m = new Model();
    const [s, u] = [new Scraps('stone', { roughness: 0.45 }), new Scraps('plain')];
    for (let row = 0; row < 3; row++) for (let i = 0; i < 14; i++) {
      const a = ((i + row * 0.5) / 14) * Math.PI * 2;
      m.add(bx(0.44, 0.28, 0.3), jitter(Tone.stone, r, 0.2), { ...STONE, at: [Math.sin(a) * 0.98, 0.15 + row * 0.29, Math.cos(a) * 0.98], rot: [0, a, 0], paint: mossy(0.6) });
    }
    m.add(new THREE.CircleGeometry(0.9, 26), 0x30e0a0, { at: [0, 0.62, 0], rot: [-Math.PI / 2, 0, 0], glow: 0.9 });
    for (const x of [-0.95, 0.95]) m.add(bx(0.16, 1.9, 0.16), Tone.wood, { at: [x, 1.7, 0], finish: 'wood' });
    m.add(new THREE.CylinderGeometry(0.08, 0.08, 1.9, 10), Tone.woodDark, { at: [0, 2.05, 0], rot: [0, 0, Math.PI / 2], finish: 'wood' }).add(new THREE.CylinderGeometry(0.014, 0.014, 0.7, 5), 0xe8d8b0, { at: [0.15, 1.7, 0] }).add(turned([[0, 0], [0.14, 0], [0.19, 0.28], [0.16, 0.28], [0, 0.05]], 14), Tone.wood, { at: [0.15, 1.1, 0], finish: 'wood' });
    for (const f of [-1, 1]) {
      const [e0, e1, t0, t1] = [V(1.35, 2.35, f * 0.95), V(-1.35, 2.35, f * 0.95), V(1.35, 3.25, 0), V(-1.35, 3.25, 0)];
      slates(s, u, r, f > 0 ? [e1, e0, t1, t0] : [e0, e1, t0, t1], { size: 0.25 });
    }
    return fuse(m, s, u);
  });

export const rowboat = () =>
  kitMesh('rowboat', () => {
    const m = new Model();
    const hull: Sdf = (x, y, z) => {
      const k = Math.min(1, Math.abs(z) / 1.35);
      const w = 0.55 * Math.sqrt(Math.max(0.0001, 1 - k * k * k));
      return Math.max(Math.hypot(x / Math.max(0.15, w), (y - 0.5) / 0.5) - 1, y - 0.42 - k * k * 0.16, Math.abs(z) - 1.35) * 0.42;
    };
    m.sculpt(carve(0.03, hull, (x, y, z) => hull(x, y, z) + 0.055), 0x9a3a3a, { cell: 0.06, min: [-0.7, -0.05, -1.45], max: [0.7, 0.7, 1.45], finish: 'wood', grain: 'z' });
    for (const z of [-0.6, 0.35]) m.add(bx(0.95, 0.06, 0.24), Tone.wood, { at: [0, 0.34, z], finish: 'wood', grain: 'x' });
    for (const s of [-1, 1]) m.add(new THREE.CylinderGeometry(0.03, 0.03, 1.8, 7), Tone.wood, { at: [s * 0.85, 0.4, 0], rot: [0.2, 0, s * 1.15], finish: 'wood' }).add(bx(0.2, 0.42, 0.04), Tone.wood, { at: [s * 1.65, 0.05, 0.05], rot: [0, 0, s * 1.15], finish: 'wood' });
    m.add(tube([[0, 0.5, 1.2], [0, 1.35, 1.25], [0, 1.5, 1.5]], 0.028, 10, 6), Tone.iron, IRON).add(new THREE.SphereGeometry(0.13, 14, 10), 0xffb350, { at: [0, 1.32, 1.52], glow: 3.2 });
    return m.geometry();
  });

/** Lily pads, some in flower. */
export function lilyGeo(flower: boolean): THREE.BufferGeometry {
  return once(`manor:lily:${flower}`, () => {
    const m = new Model().add(new THREE.CylinderGeometry(0.42, 0.38, 0.035, 22, 1, false, 0.25, 5.8), 0x3f8a4a, { roughness: 0.3 });
    if (flower) for (let ring = 0; ring < 2; ring++) for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2 + ring * 0.45;
      m.add(new THREE.SphereGeometry(0.13, 9, 7), ring ? 0xffd0ec : 0xff7ac0, { at: [Math.cos(a) * (0.13 - ring * 0.05), 0.09 + ring * 0.05, Math.sin(a) * (0.13 - ring * 0.05)], rot: [0, -a, 0.6 + ring * 0.4], scale: [1, 0.3, 0.5], glow: 0.5 });
    }
    if (flower) m.add(new THREE.SphereGeometry(0.05, 9, 7), 0xffe07a, { at: [0, 0.18, 0], glow: 2.5 });
    return m.geometry();
  });
}

/** Three tiers of stone and a drowsy stone fish. The water is the board's. */
export const fountain = () =>
  kitMesh('fountain', () => {
    const m = new Model();
    m.add(turned([[1.55, 0.1], [1.85, 0.1], [1.75, 0.2], [1.8, 0.45], [1.95, 0.55], [1.9, 0.66], [1.62, 0.66], [1.55, 0.3]], 44), 0xa098ac, { ...STONE, paint: mossy(0.35) });
    m.add(turned([[0, 0.1], [0.5, 0.1], [0.42, 0.3], [0.2, 0.5], [0.17, 0.95], [0.3, 1.1], [0.85, 1.28], [0.9, 1.38], [0.8, 1.38], [0.3, 1.24], [0.14, 1.3], [0.12, 1.65], [0.2, 1.75], [0, 1.78]], 32), 0xa098ac, { ...STONE, paint: mossy(0.35) });
    m.sculpt(blend(0.08, ellipsoid([0, 2.05, 0.02], [0.2, 0.26, 0.24]), limb([0, 1.85, 0.05], [0, 1.72, 0.2], 0.12, 0.09), lock([[0, 2.2, -0.08], [0, 2.45, -0.22], [0.12, 2.65, -0.1], [0.24, 2.72, 0.02]], taper(0.12, 0.5)), limb([-0.15, 2.05, 0], [-0.36, 2.0, -0.1], 0.06, 0.02), limb([0.15, 2.05, 0], [0.36, 2.0, -0.1], 0.06, 0.02)), 0xb0a8bc, { ...STONE, cell: 0.04, min: [-0.45, 1.55, -0.45], max: [0.45, 2.9, 0.4] });
    return m.geometry();
  });

export function signpost(labels: [string, number][]): THREE.Group {
  const g = new THREE.Group();
  g.add(kitMesh('signpost', () => new Model().add(new THREE.CylinderGeometry(0.08, 0.11, 2.5, 9), Tone.wood, { at: [0, 1.25, 0], rot: [0, 0, 0.05], finish: 'wood' }).add(new THREE.ConeGeometry(0.16, 0.2, 9), Tone.woodDark, { at: [-0.06, 2.58, 0] }).geometry()));
  labels.forEach(([text, ry], i) => {
    const arm = new THREE.Group();
    arm.position.set(-0.03, 2.2 - i * 0.42, 0);
    arm.rotation.y = ry;
    arm.add(kitMesh('signarm', () => new Model().add(cut(new THREE.Shape([[-0.15, -0.17], [1.2, -0.17], [1.45, 0], [1.2, 0.17], [-0.15, 0.17]].map(([x, y]) => new THREE.Vector2(x, y))), 0.07), 0x9a6a42, { finish: 'wood', grain: 'x' }).geometry()));
    for (const s of [0, Math.PI]) {
      const t = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 0.28), new THREE.MeshBasicMaterial({ map: textTexture(text, 'rgba(0,0,0,0)', '#ffe9b8', 256, 60, '700 40px Georgia, serif'), transparent: true }));
      t.position.set(0.55, 0, s ? -0.052 : 0.052);
      t.rotation.y = s;
      arm.add(t);
    }
    g.add(arm);
  });
  return g;
}

// ------------------------------------------------------------------ residents

/** See-through, brightest at the edges, dissolving into nothing at the tail. */
function ghostMaterial(tint: number): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { uTime: clock, uTint: { value: new THREE.Color(tint) } },
    vertexShader: /* glsl */ `
      uniform float uTime;
      varying vec3 vN, vV;
      varying float vY;
      void main() {
        vec3 p = position;
        float loose = smoothstep(1.0, 0.0, p.y);
        p.x += sin(uTime * 2.2 + p.y * 4.0) * 0.09 * loose;
        p.z += cos(uTime * 1.7 + p.y * 3.0) * 0.07 * loose;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        vN = normalize(normalMatrix * normal);
        vV = normalize(-mv.xyz);
        vY = position.y;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uTint;
      varying vec3 vN, vV;
      varying float vY;
      void main() {
        float edge = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 1.7);
        float top = max(normalize(vN).y, 0.0);
        vec3 col = uTint * (0.42 + top * 0.3) + mix(uTint, vec3(1.0), 0.5) * edge * 1.15;
        gl_FragColor = vec4(col, (0.62 + edge * 0.38) * smoothstep(-0.15, 0.75, vY));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    transparent: true,
  });
}

export type Resident = 'butler' | 'dame' | 'cook' | 'child' | 'lodger';
const TINTS: Record<Resident, number> = { butler: 0x8fc8ff, dame: 0xd8a8ff, cook: 0xa8ffd0, child: 0xffe0a0, lodger: 0x5dffc0 };

/**
 * A resident ghost: a long, drowsy teardrop of mist with small hands, dressed
 * for whatever they were doing at the time. userData.arms holds the arms.
 */
export function resident(who: Resident, scale = 1): THREE.Group {
  const g = new THREE.Group();
  const mat = ghostMaterial(TINTS[who]);
  const wide = who === 'cook' ? 1.25 : who === 'lodger' ? 1.15 : 1;
  const body = new THREE.Mesh(
    once(`manor:ghost:${who}`, () => {
      const parts = [ellipsoid([0, 1.62, 0], [0.36, 0.38, 0.34]), limb([0, 1.35, 0], [0, 0.8, 0], 0.27 * wide, 0.34 * wide), lock([[0, 0.8, 0], [0.05, 0.4, -0.1], [-0.12, 0.1, -0.32], [0.08, -0.05, -0.62]], (t) => (0.33 - t * 0.27) * wide)];
      if (who === 'dame') parts.push(limb([0, 0.85, 0], [0, 0.6, 0], 0.4, 0.46));
      return sculpt(blend(0.16, ...parts), { cell: 0.05, min: [-0.75, -0.35, -0.85], max: [0.75, 2.15, 0.75] });
    }),
    mat,
  );
  body.renderOrder = 6;
  g.add(body);
  const arms: THREE.Object3D[] = [];
  for (const side of [-1, 1]) {
    const arm = new THREE.Mesh(once('manor:ghostarm', () => sculpt(blend(0.05, limb([0, 0, 0], [0.24, -0.1, 0.1], 0.1, 0.075), ball(0.32, -0.1, 0.16, 0.1), limb([0.32, -0.04, 0.16], [0.3, 0.06, 0.22], 0.045, 0.035)), { cell: 0.035, min: [-0.15, -0.28, -0.15], max: [0.5, 0.2, 0.35] }).translate(0, 1, 0)), mat);
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.26 * wide, 1.22, 0.04);
    pivot.scale.x = side;
    arm.position.y = -1;
    arm.renderOrder = 6;
    pivot.add(arm);
    pivot.userData.side = side;
    g.add(pivot);
    arms.push(pivot);
  }
  const face = kitMesh(`ghostface:${who}`, () => {
    const m = new Model();
    const ink = 0x1c2140;
    for (const s of [-1, 1]) {
      m.add(new THREE.SphereGeometry(0.075, 14, 10), who === 'lodger' ? 0xe8ff9a : ink, { at: [s * 0.135, 1.64, 0.31], scale: [0.85, 1.25, 0.5], roughness: 0.1, glow: who === 'lodger' ? 3 : 0 });
      if (who !== 'lodger') m.add(new THREE.SphereGeometry(0.022, 8, 6), 0xffffff, { at: [s * 0.135 + 0.02, 1.685, 0.35], glow: 1 }).add(new THREE.CapsuleGeometry(0.013, 0.09, 3, 7), ink, { at: [s * 0.14, 1.78, 0.29], rot: [0, 0, Math.PI / 2 + s * 0.35] });
    }
    m.add(new THREE.SphereGeometry(0.05, 12, 9), ink, { at: [0, 1.47, 0.325], scale: [who === 'lodger' ? 2.4 : 1.1, who === 'lodger' ? 0.7 : 1.2, 0.5] });
    if (who === 'butler') {
      m.add(new THREE.SphereGeometry(0.3, 22, 14, 0, 6.3, 0, 1.57), 0x232a4a, { at: [0, 1.9, 0], rot: [0, 0, -0.1], finish: 'fabric' }).add(new THREE.CylinderGeometry(0.44, 0.44, 0.04, 26), 0x232a4a, { at: [0, 1.9, 0], rot: [0, 0, -0.1] }).add(new THREE.TorusGeometry(0.3, 0.03, 7, 24), 0xc22d4a, { at: [0, 1.95, 0], rot: [Math.PI / 2, 0.1, 0] });
      for (const s of [-1, 1]) m.add(new THREE.ConeGeometry(0.075, 0.17, 4), 0xc22d4a, { at: [s * 0.08, 1.27, 0.3], rot: [0, 0, s * 1.57] }).add(new THREE.CapsuleGeometry(0.03, 0.12, 4, 8), 0xe8f0ff, { at: [s * 0.08, 1.54, 0.33], rot: [0, 0, s * 1.25] });
    } else if (who === 'dame') {
      m.add(turned([[0, 0], [0.55, 0], [0.58, 0.03], [0.26, 0.08], [0.24, 0.24], [0, 0.27]], 26), 0x7a2f8c, { at: [0, 1.86, -0.03], rot: [-0.12, 0, 0.12], finish: 'fabric' });
      for (let i = 0; i < 3; i++) m.add(new THREE.CapsuleGeometry(0.05, 0.3, 4, 9), [0xffc53d, 0xff7ac0, 0xffffff][i], { at: [0.2 + i * 0.05, 2.18, -0.1], rot: [0.3, 0, -0.5 - i * 0.25], finish: 'fur' });
      for (let i = 0; i < 9; i++) m.add(new THREE.SphereGeometry(0.035, 9, 7), 0xfff4e0, { at: [Math.sin((i - 4) * 0.35) * 0.29, 1.27 - Math.cos((i - 4) * 0.35) * 0.05, Math.cos((i - 4) * 0.35) * 0.3], glow: 0.6 });
    } else if (who === 'cook') {
      m.add(new THREE.CylinderGeometry(0.25, 0.23, 0.22, 20), 0xffffff, { at: [0, 1.98, 0], finish: 'fabric' });
      for (let i = 0; i < 6; i++) m.add(new THREE.SphereGeometry(0.17, 12, 9), 0xffffff, { at: [Math.cos(i * 1.05) * 0.16, 2.18, Math.sin(i * 1.05) * 0.16], finish: 'fabric' });
      m.add(new THREE.CylinderGeometry(0.02, 0.02, 0.6, 7), Tone.wood, { at: [0.6, 1.25, 0.3], rot: [0.4, 0, -0.4] }).add(new THREE.SphereGeometry(0.09, 12, 9), Tone.wood, { at: [0.71, 1.52, 0.42], scale: [1, 1.2, 0.5] });
    } else if (who === 'child') {
      m.add(new THREE.ConeGeometry(0.2, 0.5, 18), 0xc22d4a, { at: [0.02, 2.13, 0], rot: [0, 0, -0.12] }).add(new THREE.SphereGeometry(0.075, 12, 9), 0xffe07a, { at: [0.06, 2.4, 0], glow: 1 }).add(new THREE.CylinderGeometry(0.006, 0.006, 1.3, 4), 0xffffff, { at: [0.5, 1.8, 0.2], rot: [0, 0, -0.15] }).add(new THREE.SphereGeometry(0.26, 18, 14), 0xff5a4a, { at: [0.6, 2.65, 0.2], scale: [1, 1.15, 1], roughness: 0.12, glow: 0.35 });
    } else {
      // The Lodger: tall collar, a crown of candles, keys on a chain.
      for (const s of [-1, 1]) m.add(new THREE.SphereGeometry(0.36, 16, 12, 0, 3.14), 0x2a1f4a, { at: [s * 0.2, 1.35, -0.1], rot: [0, s * 0.8, s * -0.35], scale: [0.6, 1.1, 0.25], finish: 'fabric' });
      m.add(new THREE.TorusGeometry(0.27, 0.05, 8, 26), 0xffc53d, { ...GOLD, at: [0, 1.93, 0], rot: [Math.PI / 2, 0, 0] });
      for (let i = 0; i < 6; i++) m.add(new THREE.CylinderGeometry(0.03, 0.035, 0.2, 8), 0xfff0d2, { at: [Math.cos(i * 1.05) * 0.26, 2.05, Math.sin(i * 1.05) * 0.26], glow: 0.4 }).add(new THREE.SphereGeometry(0.045, 9, 7), 0x7affd0, { at: [Math.cos(i * 1.05) * 0.26, 2.22, Math.sin(i * 1.05) * 0.26], scale: [0.7, 1.9, 0.7], glow: 5 });
      for (let i = 0; i < 3; i++) m.add(new THREE.TorusGeometry(0.06, 0.016, 6, 14), 0xffc53d, { ...GOLD, at: [-0.12 + i * 0.12, 1.02, 0.36] }).add(bx(0.03, 0.18, 0.03), 0xffc53d, { ...GOLD, at: [-0.12 + i * 0.12, 0.88, 0.36] });
    }
    return m.geometry();
  });
  face.castShadow = false;
  g.add(face);
  const halo = glowSprite(TINTS[who], 3.2, 0.2);
  halo.position.y = 1.2;
  g.add(halo);
  g.userData.arms = arms;
  g.scale.setScalar(scale);
  return g;
}

/** Bat with ribbed, scalloped wings; flies with the shared bird routine. */
export function bat(): Bird {
  const group = new THREE.Group();
  group.add(
    kitMesh('bat', () => {
      const m = new Model();
      m.sculpt(blend(0.06, ellipsoid([0, 0, 0], [0.15, 0.15, 0.25]), ball(0, 0.08, 0.27, 0.14), limb([-0.07, 0.17, 0.25], [-0.13, 0.36, 0.22], 0.06, 0.012), limb([0.07, 0.17, 0.25], [0.13, 0.36, 0.22], 0.06, 0.012)), 0x5a4270, { cell: 0.035, min: [-0.25, -0.2, -0.32], max: [0.25, 0.42, 0.45], finish: 'fur' });
      return m.pair(new THREE.SphereGeometry(0.03, 9, 7), 0xffd24a, { at: [0.055, 0.12, 0.385], glow: 3 }).geometry();
    }),
  );
  const wings: THREE.Object3D[] = [];
  for (const side of [-1, 1]) {
    const pivot = new THREE.Group();
    pivot.position.x = side * 0.1;
    const wing = kitMesh(`batwing:${side}`, () => {
      const s = new THREE.Shape();
      s.moveTo(0, 0.12);
      s.quadraticCurveTo(0.4, 0.42, 0.95, 0.1);
      s.quadraticCurveTo(0.8, 0.02, 0.76, -0.22);
      s.quadraticCurveTo(0.6, -0.08, 0.48, -0.32);
      s.quadraticCurveTo(0.3, -0.12, 0.16, -0.28);
      s.quadraticCurveTo(0.08, -0.15, 0, -0.16);
      const m = new Model().add(cut(s, 0.012, 0).rotateX(-Math.PI / 2).rotateY(0), 0x43305a, { scale: [side, 1, 1], roughness: 0.7 });
      for (const [x, z] of [[0.95, -0.1], [0.76, 0.22], [0.48, 0.32]]) m.add(tube([[0.02, 0.01, -0.1], [side * x * 0.5, 0.03, z * 0.4 - 0.1], [side * x, 0.01, z]], 0.014, 8, 5), 0x6a5084);
      return m.geometry();
    });
    (wing.material as THREE.Material).side = THREE.DoubleSide;
    pivot.add(wing);
    pivot.userData.side = side;
    group.add(pivot);
    wings.push(pivot);
  }
  return { group, wings };
}

/** The cat who actually runs the place. userData.tail swishes. */
export function cat(): THREE.Group {
  const g = new THREE.Group();
  g.add(
    kitMesh('cat', () => {
      const m = new Model();
      const fur = 0x2c2438;
      m.sculpt(blend(0.09, ellipsoid([0, 0.3, 0], [0.22, 0.32, 0.26]), ball(0, 0.72, 0.1, 0.2), limb([-0.1, 0.84, 0.08], [-0.15, 1.02, 0.06], 0.07, 0.015), limb([0.1, 0.84, 0.08], [0.15, 1.02, 0.06], 0.07, 0.015), limb([-0.09, 0.4, 0.16], [-0.09, 0.05, 0.24], 0.07, 0.06), limb([0.09, 0.4, 0.16], [0.09, 0.05, 0.24], 0.07, 0.06), ball(0, 0.67, 0.25, 0.08)), fur, { cell: 0.035, min: [-0.32, -0.03, -0.32], max: [0.32, 1.1, 0.4], finish: 'fur' });
      return m.pair(new THREE.SphereGeometry(0.045, 12, 9), 0xc8ff5a, { at: [0.08, 0.76, 0.26], scale: [1, 1.1, 0.6], glow: 1.8 }).add(new THREE.SphereGeometry(0.022, 8, 6), 0xff8aa8, { at: [0, 0.69, 0.33] }).add(new THREE.TorusGeometry(0.15, 0.025, 7, 20), 0xc22d4a, { at: [0, 0.56, 0.06], rot: [Math.PI / 2 - 0.2, 0, 0] }).geometry();
    }),
  );
  const tail = new THREE.Group();
  tail.position.set(0, 0.1, -0.22);
  tail.add(kitMesh('cattail', () => new Model().sculpt(lock([[0, 0, 0], [0.05, 0.12, -0.2], [0, 0.4, -0.28], [0.08, 0.6, -0.2]], () => 0.05), 0x2c2438, { cell: 0.03, min: [-0.12, -0.08, -0.4], max: [0.2, 0.72, 0.1], finish: 'fur' }).geometry()));
  g.add(tail);
  g.userData.tail = tail;
  return g;
}
