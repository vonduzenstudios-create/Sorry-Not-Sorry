import * as THREE from 'three';
import { ball, blend, carve, ellipsoid, limb, lock, place, ripple, type Sdf, type V3 } from '../../render/sculpt';
import { prop, put, shade, smooth, type Kit } from './kit';
import { noise } from './terrain';

/* Everything in the gulch that grows, grazes, pecks or digs. Animals face +x. */

// ------------------------------------------------------------------ plants

const CACTUS = 0x3f7d44;
const CACTUS_PALE = new THREE.Color(0x8dbb5e);

/** Ribbed column: ribs follow the angle round the stem. */
function ribbed(k: Kit, a: V3, b: V3, r: number, ribs: number): void {
  const len = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
  k.strutted(a, b, () => {
    const seg = ribs * 4;
    const pts: [number, number][] = [];
    for (let i = 0; i <= 3; i++) pts.push([r * (0.9 + 0.1 * Math.sin((i / 3) * Math.PI)), (i / 3) * len]);
    for (let i = 1; i <= 5; i++) pts.push([Math.max(0.001, Math.cos((i / 5) * Math.PI * 0.5) * r * 0.9), len + Math.sin((i / 5) * Math.PI * 0.5) * r]);
    const geo = new THREE.LatheGeometry([new THREE.Vector2(0.001, 0), ...pts.map(([x, y]) => new THREE.Vector2(x, y))], seg);
    const p = geo.getAttribute('position');
    for (let i = 0; i < p.count; i++) {
      const [x, z] = [p.getX(i), p.getZ(i)];
      const rho = Math.hypot(x, z);
      const f = 1 + 0.13 * Math.cos(Math.atan2(z, x) * ribs) * smooth(rho, 0, r * 0.7);
      p.setX(i, x * f);
      p.setZ(i, z * f);
    }
    geo.computeVertexNormals();
    // Crests bleach in the sun, valleys stay deep green.
    k.add(geo, CACTUS, { finish: 'foliage', roughness: 0.6, paint: (c, x, y, z) => void c.lerp(CACTUS_PALE, smooth(Math.hypot(x, z) / r, 0.92, 1.12) * 0.65).multiplyScalar(0.8 + 0.25 * Math.min(1, y / 1.5)) });
  });
}

function bloom(k: Kit, at: V3, r: number, color: number): void {
  k.within(at, [0, 0, 0], () => {
    for (let i = 0; i < 7; i++) k.add(new THREE.OctahedronGeometry(r * 0.55, 1), i % 2 ? color : shade(color, 1.15), { at: [Math.cos(i * 0.898) * r * 0.62, r * 0.3, Math.sin(i * 0.898) * r * 0.62], scale: [1, 0.55, 1], roughness: 0.4 });
    k.add(new THREE.OctahedronGeometry(r * 0.45, 1), 0xffcf3a, { at: [0, r * 0.45, 0] });
  });
}

export const saguaro = (kind: number) => (k: Kit): void => {
  const h = [3.1, 2.5, 3.7][kind];
  ribbed(k, [0, -0.1, 0], [0, h, 0], 0.34, 12);
  const arms: [number, number, number, number][] = [
    [[0.2, 1.1, 0.85, 1.5], [3.3, 1.55, 0.8, 1]],
    [[2.8, 0.95, 0.78, 1.1]],
    [[0, 1.3, 0.9, 1.7], [2.9, 1.8, 0.82, 1.3], [4.9, 2.1, 0.66, 0.8]],
  ][kind] as [number, number, number, number][];
  for (const [a, y, out, up] of arms) {
    const [cx, cz] = [Math.cos(a), Math.sin(a)];
    k.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[0.1, y - 0.05], [out * 0.62, y], [out * 0.98, y + 0.16], [out, y + 0.44]].map(([r, yy]) => new THREE.Vector3(cx * r, yy, cz * r))), 9, 0.205, 14), shade(CACTUS, 0.92), { finish: 'foliage', roughness: 0.6 });
    ribbed(k, [cx * out, y + 0.36, cz * out], [cx * out, y + up, cz * out], 0.22, 9);
    bloom(k, [cx * out, y + up + 0.18, cz * out], 0.13, 0xf3557f);
  }
  bloom(k, [0, h + 0.29, 0], 0.18, kind === 1 ? 0xffa02e : 0xf3557f);
};

/** Heap of flat paddles edged with fruit. */
export const pricklyPear = (k: Kit): void => {
  const pads: [V3, V3, number][] = [
    [[0, 0.36, 0], [0, 0.2, 0], 0.4], [[-0.36, 0.72, 0.05], [0.1, 0.5, 0.55], 0.33], [[0.36, 0.78, -0.04], [0, -0.3, -0.5], 0.35],
    [[0.02, 1.02, 0.03], [0.1, 0.1, 0.05], 0.31], [[-0.66, 1.08, 0.12], [0, 0.7, 0.5], 0.24], [[0.6, 1.2, -0.1], [0, -0.5, -0.4], 0.25], [[0.18, 0.34, 0.36], [0.5, -0.6, -0.1], 0.3], [[-0.3, 0.3, -0.3], [-0.4, 0.8, 0.2], 0.28],
  ];
  pads.forEach(([at, rot, r], i) => {
    k.within(at, rot, () => {
      k.add(new THREE.SphereGeometry(r, 18, 10), i % 2 ? 0x558f4a : 0x68a052, { scale: [0.82, 1.08, 0.24], finish: 'foliage', roughness: 0.6, paint: (c, x, y) => void c.lerp(CACTUS_PALE, smooth(Math.hypot(x, y) / r, 0.8, 1) * 0.5) });
      for (let j = 0; j < 8; j++) {
        const [a, d] = [j * 2.4, Math.sqrt((j + 0.5) / 8) * r * 0.72];
        for (const s of [-1, 1]) k.add(new THREE.ConeGeometry(0.011, 0.07, 3, 1, true), 0xf4e6bc, { at: [Math.cos(a) * d * 0.82, Math.sin(a) * d, s * (r * 0.24 * Math.sqrt(1 - (d / r) ** 2) + 0.025)], rot: [(s * Math.PI) / 2, 0, 0] });
      }
      if (i > 0 && i < 6) for (let j = -1; j <= 1; j++) k.add(new THREE.OctahedronGeometry(0.07, 1), j ? 0xd92f5e : 0xf06a3a, { at: [Math.sin(j * 0.5) * r * 0.82, Math.cos(j * 0.5) * r * 1.12, 0], scale: [0.85, 1.25, 0.85], roughness: 0.3 });
    });
  });
};

/** Squat ribbed barrel with a crown of flowers and pale spines. */
export const barrelCactus = (k: Kit): void => {
  const ribs = 14;
  const geo = new THREE.SphereGeometry(0.44, ribs * 4, 10);
  const p = geo.getAttribute('position');
  for (let i = 0; i < p.count; i++) {
    const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)];
    const f = 1 + 0.11 * Math.cos(Math.atan2(z, x) * ribs) * smooth(Math.hypot(x, z), 0.05, 0.3);
    p.setXYZ(i, x * f, y * 1.06, z * f);
  }
  geo.computeVertexNormals();
  k.add(geo, 0x4a8a46, { at: [0, 0.36, 0], finish: 'foliage', roughness: 0.6, paint: (c, x, _y, z) => void c.lerp(CACTUS_PALE, smooth(Math.hypot(x, z), 0.38, 0.5) * 0.7) });
  for (let r = 0; r < ribs; r++) for (let j = 0; j < 4; j++) {
    const a = (r / ribs) * Math.PI * 2;
    const e = -0.2 + j * 0.32;
    k.add(new THREE.ConeGeometry(0.013, 0.12, 3, 1, true), 0xf4e2b0, { at: [Math.cos(a) * Math.cos(e) * 0.51, 0.36 + Math.sin(e) * 0.49, Math.sin(a) * Math.cos(e) * 0.51], rot: [0, -a, e - Math.PI / 2] });
  }
  for (let i = 0; i < 6; i++) bloom(k, [Math.cos(i * 1.047) * 0.16, 0.79, Math.sin(i * 1.047) * 0.16], 0.075, i % 2 ? 0xffb02e : 0xff7a2e);
};

/** Rosette of stiff, curved blades. */
export const agave = (k: Kit): void => {
  const n = 22;
  for (let i = 0; i < n; i++) {
    const a = i * 2.399;
    const t = i / n;
    const lift = 0.35 + t * 1.05;
    const len = 0.85 - t * 0.35;
    const shape = new THREE.ConeGeometry(0.1, len, 5, 1);
    shape.translate(0, len / 2, 0);
    shape.scale(1, 1, 0.35);
    k.add(shape, t > 0.6 ? 0x7fa88a : 0x5d8c78, { at: [Math.cos(a) * 0.06, 0.05, Math.sin(a) * 0.06], rot: [0, -a + Math.PI / 2, 0], finish: 'foliage', roughness: 0.55 });
    // Second, tipped copy gives the blade its lean.
    k.within([Math.cos(a) * 0.05, 0.04, Math.sin(a) * 0.05], [0, -a - Math.PI / 2, 0], () => void k.add(shape, t > 0.6 ? 0x8bb596 : 0x68987f, { rot: [-(Math.PI / 2 - lift), 0, 0], finish: 'foliage', roughness: 0.55 }));
  }
};

/** Silvery bush made of many tiny clumps. */
export const sagebrush = (k: Kit): void => {
  for (let i = 0; i < 19; i++) {
    const a = i * 2.399;
    const d = Math.sqrt(i / 19) * 0.42;
    const c = [0x8fa27a, 0x7a9068, 0xa5b388][i % 3];
    k.add(new THREE.IcosahedronGeometry(0.15 + k.roll() * 0.06, 1), c, { at: [Math.cos(a) * d, 0.12 + (0.42 - d) * 0.75 + k.jitter(0.05), Math.sin(a) * d], scale: [1, 0.85, 1], finish: 'foliage', paint: (col, _x, y) => void col.multiplyScalar(0.72 + smooth(y, -0.12, 0.14) * 0.45) });
    if (i % 5 === 0) k.add(new THREE.OctahedronGeometry(0.035, 0), 0xb39be0, { at: [Math.cos(a) * d, 0.3 + (0.42 - d) * 0.75, Math.sin(a) * d] });
  }
};

/** Dry bunchgrass. */
export const bunchgrass = (k: Kit): void => {
  for (let i = 0; i < 14; i++) {
    const a = i * 2.399;
    const lean = 0.15 + (i / 14) * 0.65;
    const h = 0.55 - (i / 14) * 0.2 + k.jitter(0.06);
    const g = new THREE.ConeGeometry(0.024, h, 3, 1, true);
    g.translate(0, h / 2, 0);
    k.within([Math.cos(a) * 0.05, 0, Math.sin(a) * 0.05], [0, -a - Math.PI / 2, 0], () => void k.add(g, i % 3 ? 0xd9b04c : 0xb58f3a, { rot: [-lean, 0, 0], finish: 'foliage' }));
  }
};

export const wildflower = (color: number) => (k: Kit): void => {
  for (let i = 0; i < 5; i++) {
    const a = i * 2.4;
    const [x, z, h] = [Math.cos(a) * 0.13, Math.sin(a) * 0.13, 0.22 + (i % 3) * 0.06];
    k.strut([x * 0.5, 0, z * 0.5], [x, h, z], 0.011, 0x5f8f3a, { finish: 'foliage', seg: 4 });
    for (let p = 0; p < 5; p++) k.add(new THREE.OctahedronGeometry(0.05, 0), color, { at: [x + Math.cos(p * 1.257) * 0.045, h, z + Math.sin(p * 1.257) * 0.045], scale: [1, 0.45, 1] });
    k.add(new THREE.OctahedronGeometry(0.03, 0), 0xffd24a, { at: [x, h + 0.015, z] });
  }
};

/** Twisted juniper snag. */
export const snag = (): THREE.Mesh =>
  prop('gulch:snag', (k) => {
    const wood: Sdf = blend(
      0.16,
      lock([[0, -0.2, 0], [0.12, 0.8, 0.05], [-0.1, 1.6, -0.05], [0.12, 2.6, 0]], (t) => 0.26 - t * 0.16),
      lock([[0.03, 1.1, 0], [0.55, 1.6, 0.15], [0.75, 2.2, 0.1], [1.25, 2.5, 0.25]], (t) => 0.13 - t * 0.1),
      lock([[-0.05, 1.5, 0], [-0.55, 1.85, -0.15], [-0.7, 2.4, -0.1], [-1.1, 2.7, -0.3]], (t) => 0.12 - t * 0.09),
      lock([[0.02, 1.9, 0], [0.1, 2.3, 0.4], [0.35, 2.8, 0.55]], (t) => 0.09 - t * 0.065),
      limb([0, 0.05, 0], [0.5, -0.1, 0.25], 0.14, 0.05), limb([0, 0.05, 0], [-0.45, -0.1, 0.2], 0.14, 0.05), limb([0, 0.05, 0], [0, -0.1, -0.5], 0.14, 0.05),
    );
    k.sculpt(ripple(wood, (x, y, z) => Math.sin(Math.atan2(z, x) * 7 + y * 4) * 0.014), 0x9a7f6c, { cell: 0.045, min: [-1.3, -0.15, -0.65], max: [1.45, 3, 0.75], finish: 'wood', grain: 'y' });
  });

/** Loose ball of dead twigs. */
export const tumbleweed = (k: Kit): void => {
  for (let i = 0; i < 34; i++) {
    const [u, v, w] = [k.roll() * 6.28, k.roll() * 6.28, k.roll() * 6.28];
    const e = new THREE.Euler(u, v, w);
    const pts = [0, 0.7, 1.4, 2.1, 2.8].map((a): V3 => {
      const p = new THREE.Vector3(Math.cos(a) * (0.44 + k.jitter(0.05)), Math.sin(a) * (0.44 + k.jitter(0.05)), k.jitter(0.1)).applyEuler(e);
      return [p.x, p.y, p.z];
    });
    k.tube(pts, 0.013, i % 3 ? 0xb98a4e : 0x8f6636, { finish: 'wood', seg: 9, sides: 4 });
  }
};

// ------------------------------------------------------------------ animals

function eyes(k: Kit, at: V3, r = 0.045): void {
  for (const s of [-1, 1]) {
    k.add(new THREE.SphereGeometry(r, 18, 14), 0x1d1418, { at: [at[0], at[1], s * at[2]], roughness: 0.06 });
    k.add(new THREE.SphereGeometry(r * 0.32, 10, 8), 0xffffff, { at: [at[0] + r * 0.45, at[1] + r * 0.5, s * (at[2] + r * 0.62)], glow: 0.5 });
  }
}

export interface Animal {
  group: THREE.Group;
  /** Pivots by name; `leg0`..`leg3` run back-left, back-right, front-left, front-right. */
  parts: Record<string, THREE.Object3D>;
}

function assemble(key: string, body: (k: Kit) => void, parts: Record<string, [V3, (k: Kit) => void]>): Animal {
  const group = new THREE.Group();
  group.add(prop(`gulch:${key}`, body));
  const out: Record<string, THREE.Object3D> = {};
  for (const [name, [at, build]] of Object.entries(parts)) out[name] = put(group, prop(`gulch:${key}:${name}`, build), ...(at as [number, number, number]));
  return { group, parts: out };
}

export function horse(coat: number, mane: number, saddle: boolean): Animal {
  const key = `horse:${coat}:${saddle}`;
  const dark = new THREE.Color(coat).multiplyScalar(0.45);
  const leg = (front: boolean) => (k: Kit): void => {
    const s = blend(0.07, limb([0, 0.08, 0], [front ? 0.03 : -0.06, -0.36, 0], front ? 0.15 : 0.19, 0.085), limb([front ? 0.03 : -0.06, -0.36, 0], [0, -0.74, 0], 0.08, 0.065));
    k.sculpt(s, coat, { cell: 0.034, min: [-0.3, -0.85, -0.22], max: [0.25, 0.3, 0.22], finish: 'fur', paint: (c, _x, y) => void c.lerp(dark, smooth(-y, 0.4, 0.72)) });
    k.pole(0.085, 0.11, 0.14, 0x2e2424, [0.015, -0.84, 0], [0, 0, 0], { finish: 'plain', roughness: 0.35 });
  };
  return assemble(
    key,
    (k) => {
      const trunk = blend(0.2, ellipsoid([0, 1.24, 0], [0.74, 0.4, 0.36]), ellipsoid([-0.5, 1.32, 0], [0.4, 0.39, 0.35]), ellipsoid([0.5, 1.28, 0], [0.34, 0.39, 0.31]), limb([0.55, 1.42, 0], [0.86, 1.72, 0], 0.27, 0.2));
      k.sculpt(trunk, coat, { cell: 0.045, min: [-0.98, 0.76, -0.42], max: [1.12, 1.98, 0.42], finish: 'fur', paint: (c, _x, y) => void c.multiplyScalar(0.8 + 0.25 * smooth(y, 0.85, 1.4)) });
      if (!saddle) return;
      k.sculpt(carve(0.03, ellipsoid([0, 1.32, 0], [0.4, 0.42, 0.45]), ellipsoid([0, 1.2, 0], [0.76, 0.42, 0.38]), (_x, y) => y - 1.18), 0xb8322a, { cell: 0.04, min: [-0.45, 1.1, -0.5], max: [0.45, 1.8, 0.5], finish: 'fabric' });
      k.sculpt(blend(0.1, ellipsoid([0, 1.72, 0], [0.33, 0.09, 0.22]), limb([0.24, 1.72, 0], [0.3, 1.92, 0], 0.06, 0.05), ellipsoid([-0.27, 1.8, 0], [0.08, 0.14, 0.2])), 0x7a3f20, { cell: 0.034, min: [-0.4, 1.6, -0.3], max: [0.42, 2, 0.3], roughness: 0.35 });
      for (const s of [-1, 1]) {
        k.strut([0, 1.66, s * 0.3], [0.02, 1, s * 0.46], 0.03, 0x5a2f1a, { finish: 'plain' });
        k.metal(new THREE.TorusGeometry(0.09, 0.02, 8, 18), 0xd8d2dc, { at: [0.02, 0.92, s * 0.47] });
      }
    },
    {
      neck: [[0.78, 1.6, 0], (k) => {
        const face = blend(0.12, limb([0, -0.05, 0], [0.28, 0.5, 0], 0.22, 0.145), ellipsoid([0.36, 0.58, 0], [0.2, 0.17, 0.145]), limb([0.38, 0.55, 0], [0.76, 0.33, 0], 0.13, 0.1), ball(0.78, 0.31, 0, 0.112));
        k.sculpt(face, coat, { cell: 0.036, min: [-0.26, -0.3, -0.26], max: [0.95, 0.8, 0.26], finish: 'fur', paint: (c, x) => void c.lerp(dark, smooth(x, 0.68, 0.86) * 0.7) });
        for (const s of [-1, 1]) {
          k.sculpt(place(limb([0, 0, 0], [0, 0.18, 0], 0.05, 0.015), [0.27, 0.72, s * 0.085], [s * 0.2, 0, 0.1]), coat, { cell: 0.026, min: [0.17, 0.62, s > 0 ? 0 : -0.24], max: [0.38, 0.98, s > 0 ? 0.24 : 0], finish: 'fur' });
          k.add(new THREE.SphereGeometry(0.022, 10, 8), 0x2a1a1c, { at: [0.86, 0.35, s * 0.05] });
        }
        eyes(k, [0.46, 0.63, 0.125], 0.044);
        for (let i = 0; i < 8; i++) {
          const t = i / 7;
          const [x, y] = [-0.16 + t * 0.4, 0.12 + t * 0.62];
          k.add(new THREE.SphereGeometry(0.1, 14, 10), mane, { at: [x, y, i % 2 ? 0.045 : -0.03], scale: [0.75, 1.35, 0.75], rot: [0, 0, 0.6], finish: 'fur' });
        }
        k.add(new THREE.SphereGeometry(0.08, 14, 10), mane, { at: [0.42, 0.75, 0], scale: [1.4, 0.7, 0.9], rot: [0, 0, -0.5], finish: 'fur' });
        // Bridle.
        k.add(new THREE.TorusGeometry(0.125, 0.014, 6, 22), 0x5a2f1a, { at: [0.62, 0.43, 0], rot: [0, Math.PI / 2, 0], scale: [1, 1.05, 1] });
      }],
      tail: [[-0.86, 1.5, 0], (k) => void k.sculpt(ripple(lock([[0, 0, 0], [-0.17, -0.1, 0], [-0.25, -0.45, 0], [-0.2, -0.85, 0]], (t) => 0.06 + Math.sin(t * Math.PI * 0.85) * 0.075), (x, y, z) => Math.sin(Math.atan2(z, x + 0.2) * 6 + y * 3) * 0.012), mane, { cell: 0.034, min: [-0.42, -1, -0.18], max: [0.1, 0.1, 0.18], finish: 'fur' })],
      leg0: [[-0.52, 0.92, -0.2], leg(false)],
      leg1: [[-0.52, 0.92, 0.2], leg(false)],
      leg2: [[0.5, 0.92, -0.19], leg(true)],
      leg3: [[0.5, 0.92, 0.19], leg(true)],
    },
  );
}

/** Longhorn: blocky, patched, magnificent horns. */
export function longhorn(coat: number, seed: number): Animal {
  const cream = new THREE.Color(0xf4e6cc);
  const patch = (c: THREE.Color, x: number, y: number, z: number) => void c.lerp(cream, smooth(noise(x * 1.9 + seed, y * 1.9, z * 1.9 + seed), 0.5, 0.56));
  return assemble(
    `cow:${seed}`,
    (k) => {
      const trunk = blend(0.2, ellipsoid([0, 1.06, 0], [0.82, 0.44, 0.42]), ellipsoid([0.55, 1.18, 0], [0.38, 0.42, 0.38]), ellipsoid([-0.6, 1.14, 0], [0.34, 0.4, 0.37]));
      k.sculpt(trunk, coat, { cell: 0.05, min: [-1.02, 0.55, -0.5], max: [1.02, 1.7, 0.5], finish: 'fur', paint: patch });
      for (const [x, z] of [[-0.6, -0.24], [-0.6, 0.24], [0.56, -0.24], [0.56, 0.24]]) {
        k.sculpt(limb([x, 0.85, z], [x, 0.18, z], 0.16, 0.09), coat, { cell: 0.045, min: [x - 0.22, 0.05, z - 0.22], max: [x + 0.22, 1.05, z + 0.22], finish: 'fur', paint: (c, _x, y) => void c.lerp(cream, 1 - smooth(y, 0.3, 0.55)) });
        k.pole(0.1, 0.12, 0.14, 0x33262a, [x, 0.07, z], [0, 0, 0], { finish: 'plain', roughness: 0.4 });
      }
    },
    {
      head: [[0.92, 1.3, 0], (k) => {
        const s = blend(0.12, limb([-0.12, -0.05, 0], [0.2, 0.05, 0], 0.27, 0.22), limb([0.2, 0.04, 0], [0.52, -0.14, 0], 0.2, 0.15));
        k.sculpt(s, coat, { cell: 0.038, min: [-0.42, -0.36, -0.32], max: [0.62, 0.34, 0.32], finish: 'fur', paint: (c, x, y, z) => { if (Math.abs(z) < 0.07 && y > 0) c.copy(cream); else patch(c, x + 3, y, z); } });
        k.add(new THREE.SphereGeometry(0.17, 22, 16), 0xe0a08c, { at: [0.56, -0.17, 0], scale: [0.75, 0.75, 1.05], finish: 'skin' });
        for (const z of [-1, 1]) {
          k.add(new THREE.SphereGeometry(0.028, 10, 8), 0x5a2a2c, { at: [0.67, -0.14, z * 0.075] });
          k.sculpt(lock([[0.1, 0.2, z * 0.14], [0.06, 0.24, z * 0.52], [0.12, 0.34, z * 0.86], [0.2, 0.66, z * 1.02]], (t) => 0.072 - t * 0.055), 0xf0dcb0, { cell: 0.032, min: [-0.05, 0.08, z > 0 ? 0.05 : -1.12], max: [0.32, 0.76, z > 0 ? 1.12 : -0.05], roughness: 0.3, paint: (c, _x, y) => void c.multiplyScalar(1 - smooth(y, 0.45, 0.68) * 0.6) });
          k.add(new THREE.SphereGeometry(0.13, 16, 12), coat, { at: [0.02, 0.08, z * 0.34], scale: [0.55, 0.45, 1.1], rot: [z * 0.3, 0, 0], finish: 'fur' });
        }
        eyes(k, [0.28, 0.1, 0.19], 0.046);
        for (let i = 0; i < 5; i++) k.add(new THREE.SphereGeometry(0.075, 12, 10), 0xd98a4a, { at: [0.08 + (i % 2) * 0.07, 0.25, -0.12 + i * 0.06], finish: 'fur' });
      }],
      tail: [[-0.95, 1.36, 0], (k) => {
        k.tube([[0, 0, 0], [-0.1, -0.15, 0], [-0.1, -0.7, 0]], 0.028, coat, { finish: 'fur' });
        k.add(new THREE.SphereGeometry(0.09, 14, 10), 0x4a2c22, { at: [-0.1, -0.78, 0], scale: [0.8, 1.6, 0.8], finish: 'fur' });
      }],
    },
  );
}

export function hen(color: number): Animal {
  const wing = new THREE.Color(color).multiplyScalar(0.72);
  return assemble(
    `hen:${color}`,
    (k) => {
      const body = blend(0.08, ellipsoid([0, 0.27, 0], [0.24, 0.18, 0.17]), ...[-1, 0, 1].map((i) => limb([-0.16, 0.32, i * 0.03], [-0.36, 0.5 - Math.abs(i) * 0.05, i * 0.07], 0.07, 0.04)));
      k.sculpt(body, color, { cell: 0.024, min: [-0.46, 0.05, -0.22], max: [0.28, 0.6, 0.22], finish: 'fur', paint: (c, x) => void c.lerp(wing, smooth(-x, 0.22, 0.36)) });
      for (const s of [-1, 1]) {
        k.add(new THREE.SphereGeometry(0.13, 18, 12), wing.getHex(), { at: [-0.03, 0.29, s * 0.15], scale: [1.25, 0.8, 0.4], rot: [0, 0, 0.2], finish: 'fur' });
        k.pole(0.014, 0.014, 0.13, 0xe89a2e, [0.01, 0.06, s * 0.07], [0, 0, 0], { finish: 'plain', seg: 6 });
        for (const a of [-0.5, 0, 0.5]) k.pole(0.01, 0.012, 0.08, 0xe89a2e, [0.04, 0.01, s * 0.07 + a * 0.05], [0, -a, Math.PI / 2], { finish: 'plain', seg: 5 });
      }
    },
    {
      head: [[0.17, 0.38, 0], (k) => {
        k.sculpt(blend(0.05, limb([-0.03, -0.05, 0], [0.04, 0.1, 0], 0.09, 0.075), ball(0.06, 0.15, 0, 0.082)), color, { cell: 0.022, min: [-0.16, -0.18, -0.13], max: [0.18, 0.27, 0.13], finish: 'fur' });
        k.add(new THREE.ConeGeometry(0.032, 0.09, 12), 0xf0a02e, { at: [0.17, 0.14, 0], rot: [0, 0, -Math.PI / 2] });
        for (let i = 0; i < 3; i++) k.add(new THREE.SphereGeometry(0.034, 12, 9), 0xd9281e, { at: [0.09 - i * 0.045, 0.245 - Math.abs(i - 0.7) * 0.012, 0], scale: [0.8, 1.2, 0.5] });
        k.add(new THREE.SphereGeometry(0.026, 12, 9), 0xd9281e, { at: [0.13, 0.075, 0], scale: [0.7, 1.4, 0.6] });
        eyes(k, [0.095, 0.17, 0.066], 0.017);
      }],
    },
  );
}

/** Prairie dog and the burrow it bobs out of. */
export function prairieDog(): { group: THREE.Group; body: THREE.Object3D } {
  const group = new THREE.Group();
  const fur = 0xc08a50;
  group.add(
    prop('gulch:burrow', (k) => {
      k.sculpt(carve(0.08, ellipsoid([0, 0, 0], [0.55, 0.24, 0.55]), ellipsoid([0, 0.28, 0], [0.2, 0.24, 0.2])), 0xc78a50, { cell: 0.045, min: [-0.6, -0.02, -0.6], max: [0.6, 0.28, 0.6], finish: 'earth' });
      k.pole(0.17, 0.17, 0.02, 0x2a1712, [0, 0.07, 0], [0, 0, 0], { finish: 'plain' });
    }),
  );
  const body = prop('gulch:pdog', (k) => {
    const pale = new THREE.Color(0xf0d4a4);
    const s = blend(0.07, ellipsoid([0, 0.2, 0], [0.155, 0.24, 0.145]), ellipsoid([0, 0.5, 0.02], [0.115, 0.115, 0.125]), limb([0, 0.47, 0.08], [0, 0.46, 0.155], 0.07, 0.045), ball(-0.09, 0.6, -0.01, 0.034), ball(0.09, 0.6, -0.01, 0.034), limb([-0.11, 0.31, 0.06], [-0.045, 0.28, 0.16], 0.04, 0.03), limb([0.11, 0.31, 0.06], [0.045, 0.28, 0.16], 0.04, 0.03));
    k.sculpt(s, fur, { cell: 0.024, min: [-0.2, -0.06, -0.2], max: [0.2, 0.68, 0.24], finish: 'fur', paint: (c, x, y, z) => void c.lerp(pale, smooth(z, 0.06, 0.13) * smooth(0.1 - Math.abs(x), 0, 0.05) * (y < 0.44 ? 0.85 : 0.4)) });
    k.add(new THREE.SphereGeometry(0.026, 12, 9), 0x3a2222, { at: [0, 0.487, 0.2], roughness: 0.2 });
    for (const x of [-1, 1]) {
      k.add(new THREE.SphereGeometry(0.024, 14, 10), 0x1d1418, { at: [x * 0.055, 0.54, 0.118], roughness: 0.06 });
      k.add(new THREE.SphereGeometry(0.008, 8, 6), 0xffffff, { at: [x * 0.055 + 0.008, 0.55, 0.138], glow: 0.5 });
      k.plank([0.025, 0.04, 0.015], 0xfff6e0, [x * 0.014, 0.43, 0.192], [0, 0, 0], { finish: 'plain', bevel: 0.004 });
    }
  });
  put(group, body);
  return { group, body };
}

export function roadrunner(): Animal {
  const blue = 0x3f6a8c;
  const pale = new THREE.Color(0xe8d2a4);
  const leg = (k: Kit): void => {
    k.strut([0, 0, 0], [0.04, -0.24, 0], 0.03, 0xd08a34, { finish: 'plain', rEnd: 0.018, seg: 8 });
    k.strut([0.04, -0.24, 0], [0, -0.46, 0], 0.018, 0xd08a34, { finish: 'plain', seg: 8 });
    for (const a of [-0.4, 0, 0.4]) k.strut([0, -0.46, 0], [0.13, -0.47, a * 0.14], 0.013, 0xd08a34, { finish: 'plain', seg: 6 });
  };
  return assemble(
    'roadrunner',
    (k) => {
      const s = blend(0.09, ellipsoid([0, 0.6, 0], [0.32, 0.17, 0.155]), limb([0.2, 0.66, 0], [0.38, 0.92, 0], 0.11, 0.075), ellipsoid([0.42, 0.97, 0], [0.125, 0.095, 0.085]));
      k.sculpt(s, blue, { cell: 0.028, min: [-0.38, 0.38, -0.2], max: [0.6, 1.1, 0.2], finish: 'fur', paint: (c, _x, y) => void c.lerp(pale, (1 - smooth(y, 0.45, 0.6)) * 0.9) });
      for (let i = -2; i <= 2; i++) k.add(new THREE.SphereGeometry(0.3, 14, 8), shade(blue, 0.62 + Math.abs(i) * 0.12), { at: [-0.5, 0.72 - Math.abs(i) * 0.02, i * 0.045], scale: [1.05, 0.07, 0.17], rot: [0, i * 0.1, -0.35], finish: 'fur' });
      for (let i = 0; i < 4; i++) k.add(new THREE.ConeGeometry(0.03, 0.22, 8), shade(blue, 0.6), { at: [0.34 - i * 0.035, 1.09 - i * 0.025, 0], rot: [0, 0, 0.6 + i * 0.25], finish: 'fur' });
      k.add(new THREE.ConeGeometry(0.036, 0.27, 14), 0x3a3440, { at: [0.65, 0.95, 0], rot: [0, 0, -Math.PI / 2 - 0.05] });
      for (const z of [-1, 1]) {
        k.add(new THREE.SphereGeometry(0.17, 18, 12), shade(blue, 0.78), { at: [-0.05, 0.63, z * 0.14], scale: [1.4, 0.7, 0.3], finish: 'fur' });
        k.add(new THREE.SphereGeometry(0.046, 14, 10), 0xe05a2a, { at: [0.42, 0.985, z * 0.066], scale: [1.5, 0.7, 0.6] });
      }
      eyes(k, [0.45, 0.99, 0.082], 0.026);
    },
    { leg0: [[0, 0.47, -0.07], leg], leg1: [[0, 0.47, 0.07], leg] },
  );
}

