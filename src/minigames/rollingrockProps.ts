import * as THREE from 'three';
import { cachedModel, Model } from '../render/model';
import { bevelBox, bevelCylinder } from '../render/refine';
import { addBarrel, addCrate, beam, boulder, boulderSdf, broadleaf, conifer, cord, dice, fbm2, flowers, grassTuft, ground, lettering, noise2, scatter, smooth, type Spot } from './landscape';

/*
 * Rolling Rock's crystal quarry: a churned haul road between stepped rock
 * walls veined with amethyst, and a tipper cart on rails at the top.
 */

const IRON = 0x47434f;
const GEM = 0x9b4dff;

export interface Quarry {
  /** Half-width of the road, top and bottom z, and the road's own height. */
  half: number;
  top: number;
  bottom: number;
  lanes: number[];
  road: (z: number) => number;
}

export function quarryY(q: Quarry, x: number, z: number): number {
  const a = Math.abs(x);
  const base = q.road(Math.max(q.top, z));
  const ragged = (noise2(z * 0.5, x > 0 ? 3 : 8, 2) - 0.5) * 0.7 + (noise2(z * 1.7, x > 0 ? 5 : 1, 3) - 0.5) * 0.3;
  let y = base;
  // Quarry steps up both sides, then rolling hilltops.
  y += smooth(a, q.half + 0.35 + ragged * 0.4, q.half + 0.95 + ragged * 0.6) * 1.5;
  y += smooth(a, q.half + 2.3 + ragged, q.half + 2.9 + ragged) * 1.7;
  y += smooth(a, q.half + 4.8 + ragged * 2, q.half + 5.7 + ragged * 2) * 1.6;
  y += smooth(a, 13, 34) * fbm2(x * 0.07, z * 0.07, 6) * 7;
  const back = q.top - 2.6 - z;
  if (back > -1) y = Math.max(y, q.road(q.top) + smooth(back + ragged, 0, 0.9) * 2 + smooth(back + ragged, 3, 4.2) * 1.8 + smooth(back, 6, 40) * fbm2(x * 0.06, z * 0.06, 9) * 14);
  if (a < q.half && z > q.top) {
    // Troughs worn by a hundred years of boulders.
    const slope = 1 - smooth(z, 2, 5);
    for (const lane of q.lanes) y -= 0.16 * slope * Math.exp(-(((x - lane + (noise2(z * 0.4, lane, 5) - 0.5) * 0.18) / 0.48) ** 2));
  }
  return y + (fbm2(x * 0.9, z * 0.9, 4) - 0.5) * 0.12 - smooth(z, q.bottom + 0.3, q.bottom + 1.3) * 6;
}

export function makeQuarry(q: Quarry): THREE.Mesh {
  const turf = new THREE.Color(0x5f9a3c);
  const lush = new THREE.Color(0x3f7d38);
  const rock = [0x9a7f86, 0x7d6678, 0xb0938c].map((c) => new THREE.Color(c));
  const trough = new THREE.Color(0x8a5a38);
  return ground('rollingrock', {
    x: [-48, 48],
    z: [-62, q.bottom + 2],
    cells: [300, 250],
    dense: [1.7, 1],
    height: (x, z) => quarryY(q, x, z),
    color: 0xc99258,
    paint: (c, x, z, y, steep) => {
      const n = fbm2(x * 0.5, z * 0.5, 7);
      const a = Math.abs(x);
      const off = Math.max(smooth(a, q.half - 0.5 + (n - 0.5) * 1.6, q.half + 0.1 + (n - 0.5) * 1.6), smooth(q.top - 2.4 - z, 0, 0.6));
      let worn = 0;
      for (const lane of q.lanes) worn = Math.max(worn, Math.exp(-(((x - lane) / 0.5) ** 2)));
      c.multiplyScalar(0.85 + n * 0.35).lerp(trough, worn * (1 - smooth(z, 2, 6)) * 0.75 + 0.2 * smooth(n, 0.55, 0.7));
      c.lerp(tone.copy(turf).lerp(lush, smooth(n, 0.4, 0.65)), off);
      const layer = Math.floor((y + noise2(x * 0.6, z * 0.6, 3) * 0.7) * 2.6 + 40) % 3;
      c.lerp(rock[layer], smooth(steep, 0.12, 0.3));
    },
  });
}

const tone = new THREE.Color();

/** A cluster of six-sided crystals about one unit tall. */
function addCrystals(m: Model, n: number, seed: number, color: number, at: [number, number, number], lean: [number, number, number], s: number, glowing = 0.35): void {
  const r = dice(seed);
  const pale = new THREE.Color(color).lerp(new THREE.Color(0xffffff), 0.55);
  for (let i = 0; i < n; i++) {
    const h = (i ? r(0.45, 0.9) : 1.15) * s;
    const w = h * r(0.15, 0.22);
    const geo = new THREE.LatheGeometry([[0, 0], [w * 0.85, 0], [w, h * 0.72], [0.001, h]].map(([x, y]) => new THREE.Vector2(x, y)), 6).toNonIndexed();
    geo.computeVertexNormals();
    const [dx, dz] = i ? [r(-0.65, 0.65), r(-0.65, 0.65)] : [0, 0];
    m.add(geo, color, { at: [at[0] + dx * s * 0.25, at[1], at[2] + dz * s * 0.25], rot: [lean[0] + dz, r(0, 3), lean[2] - dx], roughness: 0.08, glow: glowing, paint: (c, _x, y) => void c.lerp(pale, smooth(y / h, 0.35, 1)) });
  }
}

/** The boulder that does the flattening, radius 1: split open here and there on a crystal heart. */
export function makeGeode(kind: number): THREE.Mesh {
  return cachedModel(`rolling:geode:${kind}`, () => {
    const m = new Model();
    const dark = new THREE.Color(0x5b4b63);
    m.sculpt(boulderSdf(20 + kind, 16), 0x9b8590, {
      cell: 0.05,
      min: [-1.15, -1.15, -1.15],
      max: [1.15, 1.15, 1.15],
      finish: 'stone',
      paint: (c, x, y, z) => void c.lerp(dark, smooth(fbm2(x * 2 + kind * 5, z * 2 + y * 1.7, 3), 0.42, 0.66)),
    });
    const r = dice(60 + kind);
    for (let i = 0; i < 6; i++) {
      const v = new THREE.Vector3(r(-1, 1), r(-1, 1), r(-1, 1)).normalize();
      const e = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), v));
      for (let k = 0; k < 4; k++) {
        const w = r(0.07, 0.12);
        const geo = new THREE.LatheGeometry([[w * 0.8, 0], [w, 0.34], [0.001, 0.46]].map(([x, y]) => new THREE.Vector2(x, y)), 6).toNonIndexed();
        geo.computeVertexNormals();
        const p = v.clone().multiplyScalar(0.62).add(new THREE.Vector3(r(-0.14, 0.14), r(-0.14, 0.14), r(-0.14, 0.14)));
        m.add(geo, k % 2 ? GEM : 0xc98aff, { at: [p.x, p.y, p.z], rot: [e.x + r(-0.25, 0.25), e.y, e.z + r(-0.25, 0.25)], roughness: 0.08, glow: 0.4 });
      }
    }
    return m;
  });
}

/** Timber-sided tipper on iron wheels, heaped with rubble. Wheels touch y = 0. */
export function makeCart(): THREE.Mesh {
  return cachedModel('rolling:cart', () => {
    const m = new Model();
    const wood = [0x9c6238, 0x8a5430, 0xa86c40];
    for (let i = 0; i < 3; i++) {
      for (const s of [-1, 1]) {
        beam(m, [2, 0.25, 0.09], wood[i], [0, 0.5 + i * 0.25, s * (0.56 + i * 0.05)], [s * 0.18, 0, 0]);
        beam(m, [0.09, 0.25, 1.16 + i * 0.1], wood[(i + 1) % 3], [s * (0.94 + i * 0.02), 0.5 + i * 0.25, 0]);
      }
    }
    m.add(bevelBox(1.9, 0.1, 1.1, 0.03), 0x6d4630, { at: [0, 0.4, 0], finish: 'wood', grain: 'x' });
    for (const x of [-0.62, 0.62]) for (const s of [-1, 1]) m.add(bevelBox(0.13, 0.86, 0.05, 0.02), IRON, { at: [x, 0.74, s * 0.665], rot: [s * 0.18, 0, 0], finish: 'metal' });
    for (const x of [-1, 1]) for (const s of [-1, 1]) m.add(bevelBox(0.14, 0.84, 0.14, 0.03), IRON, { at: [x * 0.97, 0.74, s * 0.64], finish: 'metal' });
    // Axles run front to back: the cart shuttles sideways.
    for (const x of [-0.58, 0.58]) {
      for (const s of [-1, 1]) {
        m.add(new THREE.TorusGeometry(0.21, 0.05, 10, 36), IRON, { at: [x, 0.24, s * 0.5], finish: 'metal' });
        for (let k = 0; k < 3; k++) m.add(bevelBox(0.38, 0.05, 0.04, 0.01), 0x5d5868, { at: [x, 0.24, s * 0.5], rot: [0, 0, (k * Math.PI) / 3], finish: 'metal' });
        m.add(bevelCylinder(0.07, 0.07, 0.14, 18), 0xd9a03c, { at: [x, 0.24, s * 0.5], rot: [Math.PI / 2, 0, 0], finish: 'metal' });
      }
    }
    // Pusher's platform at the back.
    beam(m, [1.5, 0.1, 0.8], 0x99663f, [0, 0.88, -1.12]);
    for (const x of [-0.62, 0.62]) for (const z of [-1.42, -0.85]) beam(m, [0.12, 0.8, 0.12], 0x7a5036, [x, 0.46, z]);
    beam(m, [1.36, 0.1, 0.1], 0x7a5036, [0, 0.4, -1.42]);
    const r = dice(5);
    for (let i = 0; i < 9; i++) {
      const s = r(0.24, 0.4);
      m.sculpt((x, y, z) => boulderSdf(30 + (i % 4))(x / s, y / s, z / s) * s, [0x9b8590, 0x86707e, 0xac979c][i % 3], { cell: 0.05, min: [-s * 1.1, -s * 1.1, -s * 1.1], max: [s * 1.1, s * 1.1, s * 1.1], at: [r(-0.65, 0.65), 0.98 + r(0, 0.12), r(-0.3, 0.3)], finish: 'stone' });
    }
    addCrystals(m, 4, 9, GEM, [0.35, 1.2, 0.2], [0.4, 0, -0.3], 0.42);
    addCrystals(m, 3, 12, 0x36c9c0, [-0.45, 1.2, 0.15], [0.3, 0, 0.5], 0.36);
    return m;
  });
}

/** Cart rails, fences, hoist, warning boards and the lamps that light the works. */
export function makeWorks(q: Quarry): THREE.Group {
  const g = new THREE.Group();
  const railZ = q.top - 0.5;
  const topY = q.road(q.top);
  g.add(
    cachedModel('rolling:works', () => {
      const m = new Model();
      for (let i = 0; i < 17; i++) beam(m, [0.26, 0.1, 1.55], [0x6d4630, 0x7a5036][i % 2], [-5.6 + i * 0.7, topY + 0.02, railZ]);
      for (const s of [-1, 1]) m.add(bevelBox(12, 0.1, 0.1, 0.025), 0x8d8a9a, { at: [0, topY + 0.1, railZ + s * 0.5], finish: 'metal' });
      // Post and rail fences down both sides of the road.
      for (const s of [-1, 1]) {
        const x = s * (q.half + 0.12);
        const n = 13;
        for (let i = 0; i <= n; i++) {
          const z = q.top + 0.6 + (i / n) * (q.bottom - q.top - 1.2);
          const y = q.road(z);
          m.add(new THREE.CylinderGeometry(0.085, 0.105, 1.25, 12), 0x7d5036, { at: [x, y + 0.5, z], rot: [0, i, (i % 3) * 0.03], finish: 'wood' });
          m.add(new THREE.SphereGeometry(0.09, 14, 8), 0xb98a5c, { at: [x, y + 1.12, z], scale: [1, 0.4, 1], finish: 'wood' });
          if (i === n) break;
          const z2 = q.top + 0.6 + ((i + 1) / n) * (q.bottom - q.top - 1.2);
          const y2 = q.road(z2);
          for (const h of [0.45, 0.88]) m.add(new THREE.CylinderGeometry(0.05, 0.06, Math.hypot(z2 - z, y2 - y) + 0.16, 10), 0x99663f, { at: [x, (y + y2) / 2 + h, (z + z2) / 2], rot: [Math.PI / 2 + Math.atan2(y - y2, z2 - z), 0, 0], finish: 'wood' });
        }
      }
      // Hoist: an A-frame with a pulley, rope and swinging bucket.
      const hx = -8.6;
      const hz = q.top + 1.5;
      const hy = quarryY(q, hx, hz) - 0.2;
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) m.add(new THREE.CylinderGeometry(0.09, 0.12, 4.3, 12), 0x8a5636, { at: [hx + sx * 0.55, hy + 2, hz + sz * 0.6], rot: [-sz * 0.24, 0, sx * 0.2], finish: 'wood' });
      beam(m, [4.2, 0.2, 0.2], 0x99663f, [hx + 0.9, hy + 4.05, hz]);
      m.add(new THREE.TorusGeometry(0.28, 0.07, 10, 32), IRON, { at: [hx + 2.7, hy + 3.75, hz], finish: 'metal' });
      cord(m, [[hx + 2.98, hy + 3.7, hz], [hx + 2.98, hy + 2.6, hz], [hx + 2.98, hy + 1.6, hz]], 0.03, 0xd9b77a);
      m.add(new THREE.LatheGeometry([[0, 0], [0.24, 0], [0.33, 0.45], [0.29, 0.45], [0.22, 0.06], [0, 0.06]].map(([a, b]) => new THREE.Vector2(a, b)), 30), IRON, { at: [hx + 2.98, hy + 0.95, hz], finish: 'metal' });
      addCrystals(m, 5, 31, GEM, [hx + 2.98, hy + 1.2, hz], [0, 0, 0], 0.5);
      // Supplies on the ledges.
      const put = (x: number, z: number): [number, number, number] => [x, quarryY(q, x, z) - 0.05, z];
      addBarrel(m, put(7.9, 6.2), 0.36, 0.92);
      addBarrel(m, put(8.5, 5.3), 0.34, 0.86, 0x8a5230);
      addCrate(m, put(-7.9, 6.8), [0.95, 0.8, 0.85]);
      addCrate(m, put(8.2, -11), [1, 0.85, 0.9]);
      // Crystal outcrops along the walls.
      const r = dice(77);
      for (let i = 0; i < 26; i++) {
        const s = i % 2 ? 1 : -1;
        const z = q.top - 2 + ((i + r()) / 26) * (q.bottom - q.top);
        const x = s * (q.half + r(0.6, 1) + (i % 3) * 2.2);
        addCrystals(m, 5, i + 100, [GEM, 0x36c9c0, 0xff6fae][i % 3], [x, quarryY(q, x, z) - 0.1, z], [0.25, 0, s * 0.5], r(0.55, 1.15), 0.5);
      }
      return m;
    }),
  );
  for (const s of [-1, 1]) {
    const x = s * 7.6;
    const z = 3.2;
    const y = quarryY(q, x, z);
    const sign = lettering(s < 0 ? 'LOOK UP!' : 'MIND THE ROCKS', 1.9, 0.62, { bg: '#ffcf4a', fg: '#3a2436', edge: '#3a2436' });
    sign.position.set(x, y + 1.35, z + 0.08);
    sign.rotation.set(-0.25, -s * 0.2, 0);
    const post = cachedModel(`rolling:signpost`, () => {
      const m = new Model();
      m.add(bevelBox(2.06, 0.76, 0.09, 0.03), 0x8a5636, { at: [0, 1.35, 0], rot: [-0.25, 0, 0], finish: 'wood', grain: 'x' });
      m.add(new THREE.CylinderGeometry(0.07, 0.09, 1.7, 12), 0x6d4630, { at: [0, 0.6, -0.1], finish: 'wood' });
      return m;
    });
    post.position.set(x, y, z);
    post.rotation.y = -s * 0.2;
    g.add(sign, post);
  }
  return g;
}

export function makeQuarryWoods(q: Quarry): THREE.Group {
  const g = new THREE.Group();
  const d = dice(515);
  const spots = (n: number, from: number, to: number, s: [number, number], sink = 0.1): Spot[] =>
    Array.from({ length: n }, (_, i): Spot => {
      const x = (i % 2 ? 1 : -1) * (from + d() ** 1.4 * (to - from));
      const z = d(-34, q.bottom - 2);
      return { at: [x, quarryY(q, x, z) - sink, z], ry: d(0, 6.28), s: d(...s) };
    });
  const back = (n: number, s: [number, number]): Spot[] =>
    Array.from({ length: n }, (_, i): Spot => {
      const x = -26 + (52 * (i + d())) / n;
      const z = d(-48, -21);
      return { at: [x, quarryY(q, x, z) - 0.1, z], ry: d(0, 6.28), s: d(...s) };
    });
  g.add(
    scatter(conifer(0, 0x2c6b45, false, 0.16), [...spots(22, 12.5, 30, [1, 1.7]), ...back(20, [1.1, 1.9])]),
    scatter(conifer(2, 0x3a7d42, false, 0.16), [...spots(18, 12.5, 32, [1, 1.6]), ...back(16, [1, 1.8])]),
    scatter(broadleaf(4, 0x6fae3a, undefined, 0.15), [...spots(12, 12.2, 24, [0.9, 1.4]), ...back(8, [1, 1.5])]),
    scatter(boulder(7, 0x93808a, 0x5f8a3c, 0.11), spots(34, 6.9, 14, [0.2, 0.65], 0.06)),
    scatter(grassTuft(0x4a8035, 0xb8d860), spots(170, 7, 15, [0.9, 1.8], 0.02), false),
    scatter(flowers(0xffe45a, 0xff9a2e), spots(36, 7.2, 14, [1.2, 1.8], 0.02), false),
  );
  return g;
}
