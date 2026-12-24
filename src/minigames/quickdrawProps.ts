import * as THREE from 'three';
import { cachedModel, Model } from '../render/model';
import { bevelBox, bevelCylinder } from '../render/refine';
import { ball, blend, limb, ripple } from '../render/sculpt';
import { addBarrel, addCrate, beam, cord, dice, fbm2, ground, lettering, noise2, smooth } from './landscape';

/*
 * Quick Draw's main street at sundown: five false-fronted shops, a wind pump
 * turning against the mesas, and a signal board strung between two posts.
 */

const IRON = 0x45404e;
const LAMP = 0xffc766;

/** Packed dirt with wagon ruts, rising into scrub behind the shops. */
export function makeStreet(): THREE.Mesh {
  const rut = (x: number, z: number) => {
    const wander = (noise2(x * 0.12, 4, 2) - 0.5) * 0.7;
    return Math.exp(-(((z + wander + 0.75) / 0.17) ** 2)) + Math.exp(-(((z + wander - 2.6) / 0.17) ** 2));
  };
  const pale = new THREE.Color(0xecc895);
  const dark = new THREE.Color(0x8a4e2c);
  const sage = new THREE.Color(0x8d8a4a);
  return ground('quickdraw', {
    x: [-46, 46],
    z: [-62, 12],
    cells: [260, 240],
    dense: 1.5,
    height: (x, z) => {
      const back = smooth(-z, 7, 24);
      return -0.09 * rut(x, z) + (fbm2(x * 0.8, z * 0.8, 5) - 0.5) * 0.09 + back * (fbm2(x * 0.09, z * 0.09, 8) * 2.6 - 0.8) - 0.03;
    },
    color: 0xcf9b68,
    paint: (c, x, z) => {
      const n = fbm2(x * 0.45, z * 0.7, 12);
      c.lerp(pale, smooth(n, 0.42, 0.72) * 0.7).lerp(dark, 0.45 * rut(x, z) + 0.35 * smooth(n, 0.42, 0.25));
      c.lerp(sage, smooth(-z, 8, 20) * smooth(fbm2(x * 0.3, z * 0.3, 3), 0.45, 0.6) * 0.7);
    },
  });
}

/** Banded buttes on the horizon. */
export function makeMesas(): THREE.Mesh {
  return cachedModel('quickdraw:mesas', () => {
    const m = new Model();
    const bands = [0xc9775a, 0xa8564c, 0xd99a72, 0x96495a, 0xc06a55].map((c) => new THREE.Color(c));
    const spots: [number, number, number, number, number][] = [[-22, -46, 7.5, 12, 1], [-9, -54, 5, 15.5, 2], [2.5, -50, 3.2, 11, 3], [15, -56, 7, 14, 4], [29, -48, 8, 10.5, 5], [-36, -50, 7, 9, 6]];
    for (const [x, z, r, h, seed] of spots) {
      const nu = 90;
      const geo = new THREE.CylinderGeometry(r * 0.86, r * 1.5, h, nu, 40);
      const pos = geo.getAttribute('position');
      for (let i = 0; i < pos.count; i++) {
        const [px, py, pz] = [pos.getX(i), pos.getY(i), pos.getZ(i)];
        const a = Math.atan2(pz, px);
        const k = py / h + 0.5;
        const d = Math.hypot(px, pz);
        if (d < 0.01) continue;
        // Cliffs drop sheer to a talus skirt; vertical gullies run through both.
        const gully = noise2(Math.cos(a) * 5 + seed * 9, Math.sin(a) * 5, seed) * 0.24 + noise2(Math.cos(a) * 14, Math.sin(a) * 14 + seed, seed) * 0.1;
        const wall = 0.9 + 0.75 * (1 - smooth(k, 0.05, 0.45)) + 0.035 * Math.round(Math.sin(k * 22));
        const s = (Math.min(d, r * wall) / d) * (1 - gully * 0.8);
        pos.setXYZ(i, px * s, py, pz * s);
      }
      geo.computeVertexNormals();
      m.add(geo, 0xffffff, { at: [x, h / 2 - 1, z], finish: 'stone', paint: (c, px, y, pz) => void c.copy(bands[Math.floor((y + 20 + noise2(px * 0.4, pz * 0.4, seed)) * 0.95) % 5]) });
    }
    return m;
  });
}

interface Shop {
  x: number;
  w: number;
  h: number;
  wall: number;
  trim: number;
  /** Outline of the false front above the eaves. */
  top: 'step' | 'arch' | 'peak' | 'flat';
  sign: [text: string, bg: string, fg: string];
  door: 'swing' | 'panel' | 'bars';
  awning?: [number, number];
}

const SHOPS: Shop[] = [
  { x: -9.6, w: 3.7, h: 4.2, wall: 0x9c4f3c, trim: 0xf0d9ae, top: 'peak', sign: ['LIVERY', '#3c2430', '#ffd98a'], door: 'panel' },
  { x: -5.5, w: 4, h: 4.7, wall: 0x2f7d7c, trim: 0xf6e4bd, top: 'arch', sign: ['BEANS & BOOTS', '#f3dfb0', '#7a2f24'], door: 'panel', awning: [0xd9503c, 0xf8ead0] },
  { x: 0, w: 6.2, h: 5.1, wall: 0xb8743a, trim: 0x5b2b27, top: 'step', sign: ['THE THIRSTY MULE', '#5b2230', '#ffd98a'], door: 'swing' },
  { x: 5.5, w: 4, h: 4.6, wall: 0x7a5a9c, trim: 0xf4dcb4, top: 'flat', sign: ['BANK', '#f4e3bc', '#33284a'], door: 'panel', awning: [0x3f8f6a, 0xf8ead0] },
  { x: 9.7, w: 3.8, h: 4.1, wall: 0x6d7f8c, trim: 0xe9d6b2, top: 'step', sign: ['JAIL', '#2e3440', '#f6e9c8'], door: 'bars' },
];
const FRONT = -5.2;

function addShop(m: Model, s: Shop, seed: number): void {
  const { x, w, h } = s;
  const r = dice(seed + 40);
  const crest = (px: number): number => {
    const u = Math.abs(px) / (w / 2);
    if (s.top === 'step') return u < 0.52 ? 1.05 : 0.45;
    if (s.top === 'arch') return 0.35 + 0.95 * Math.sqrt(Math.max(0, 1 - u * u));
    if (s.top === 'peak') return 1.35 * (1 - u) + 0.15;
    return 0.6;
  };
  m.add(new THREE.BoxGeometry(w - 0.1, h - 0.4, 3), s.wall, { at: [x, h / 2 - 0.2, FRONT - 1.62], finish: 'wood', grain: 'x' });
  // Clapboards, trimmed to follow the crest.
  const tint = new THREE.Color(s.wall);
  for (let y = 0.35; y < h + 1.35; y += 0.26) {
    let half = w / 2;
    if (y > h) {
      while (half > 0.1 && crest(half) + h < y + 0.2) half -= 0.05;
      if (half <= 0.12) break;
    }
    m.add(bevelBox(half * 2, 0.29, 0.11, 0.02), tint.clone().multiplyScalar(r(0.8, 1.12)).getHex(), { at: [x, y, FRONT + r(0, 0.012)], rot: [-0.09, 0, 0], finish: 'wood', grain: 'x' });
  }
  // Cornice following the crest.
  const steps = 26;
  for (let i = 0; i < steps; i++) {
    const a = -w / 2 + (i / steps) * w;
    const b = a + w / steps;
    const [ya, yb] = [h + crest(a + 1e-3), h + crest(b - 1e-3)];
    m.add(bevelBox(Math.hypot(b - a, yb - ya) + 0.06, 0.2, 0.32, 0.04), s.trim, { at: [x + (a + b) / 2, (ya + yb) / 2, FRONT + 0.08], rot: [0, 0, Math.atan2(yb - ya, b - a)], finish: 'wood', grain: 'x' });
  }
  for (const k of [-1, 1]) beam(m, [0.2, h + 0.5, 0.24], s.trim, [x + k * (w / 2 - 0.08), h / 2 + 0.25, FRONT + 0.06]);
  // Boardwalk and porch.
  for (let i = 0; i < Math.round(w / 0.36); i++) beam(m, [0.33, 0.12, 1.75], [0x8c5a36, 0x7b4c2c, 0x9a653e][(i * 5) % 3], [x - w / 2 + 0.2 + i * 0.36, 0.2, FRONT + 0.92]);
  beam(m, [w, 0.22, 0.12], 0x64402a, [x, 0.12, FRONT + 1.76]);
  const eave = 2.78;
  const posts = w > 5 ? [-0.48, -0.17, 0.17, 0.48] : [-0.47, 0.47];
  for (const k of posts) {
    m.add(new THREE.LatheGeometry([[0, 0], [0.1, 0], [0.1, 0.3], [0.065, 0.36], [0.075, 0.9], [0.055, 1.9], [0.08, 1.98], [0.08, 2.06], [0.06, 2.12], [0.09, 2.5], [0, 2.5]].map(([a, b]) => new THREE.Vector2(a, b)), 20), s.trim, { at: [x + k * w, 0.26, FRONT + 1.6], finish: 'wood' });
    for (const q of [-1, 1]) if (Math.abs(k + q * 0.1) < 0.5) beam(m, [0.4, 0.07, 0.07], s.trim, [x + k * w + q * 0.18, eave - 0.24, FRONT + 1.6], [0, 0, q * 0.8]);
  }
  if (s.awning) {
    const n = Math.round(w / 0.36);
    for (let i = 0; i < n; i++) {
      const c = s.awning[i % 2];
      const px = x - w / 2 + ((i + 0.5) * w) / n;
      m.add(bevelBox(w / n + 0.005, 0.06, 2, 0.02), c, { at: [px, eave + 0.2, FRONT + 0.96], rot: [0.24, 0, 0], finish: 'fabric' });
      m.add(new THREE.CapsuleGeometry(w / n / 2, 0.14, 5, 12), c, { at: [px, eave - 0.1, FRONT + 1.93], scale: [1, 1, 0.22], finish: 'fabric' });
    }
  } else {
    for (let i = 0; i < 7; i++) beam(m, [w + 0.16, 0.07, 0.34], [0x7d4e34, 0x6c4230, 0x8b5a3a][i % 3], [x, eave + 0.44 - i * 0.075, FRONT + 0.12 + i * 0.29], [0.26, 0, 0]);
  }
  // Openings.
  const doorX = s.door === 'swing' || w < 3.9 ? x : x - w * 0.22;
  m.add(bevelBox(1.12, 2.1, 0.12, 0.03), s.trim, { at: [doorX, 1.28, FRONT + 0.08], finish: 'wood' });
  m.add(new THREE.BoxGeometry(0.92, 1.96, 0.13), s.door === 'panel' ? 0x5a3324 : 0x2a1620, { at: [doorX, 1.22, FRONT + 0.1], finish: 'wood', glow: s.door === 'panel' ? 0 : 0.2 });
  if (s.door === 'swing') {
    for (const k of [-1, 1]) {
      for (let i = 0; i < 5; i++) beam(m, [0.36, 0.1, 0.05], 0xb5683a, [doorX + k * 0.22, 0.88 + i * 0.17, FRONT + 0.24], [0.5, k * 0.18, 0]);
      for (const q of [0.03, 0.41]) beam(m, [0.06, 0.98, 0.07], 0x8a4a2a, [doorX + k * q, 1.22, FRONT + 0.24]);
    }
  } else if (s.door === 'bars') {
    for (let i = 0; i < 5; i++) m.add(new THREE.CylinderGeometry(0.028, 0.028, 1.94, 12), IRON, { at: [doorX - 0.36 + i * 0.18, 1.22, FRONT + 0.2], finish: 'metal' });
    for (const y of [0.55, 1.35, 2]) m.add(bevelBox(0.92, 0.07, 0.05, 0.01), IRON, { at: [doorX, y, FRONT + 0.2], finish: 'metal' });
  } else {
    for (const y of [0.75, 1.65]) m.add(bevelBox(0.64, 0.62, 0.06, 0.03), 0x74452f, { at: [doorX, y, FRONT + 0.17], finish: 'wood' });
    m.add(new THREE.SphereGeometry(0.05, 14, 10), 0xe2a23c, { at: [doorX + 0.36, 1.2, FRONT + 0.22], finish: 'metal' });
  }
  const panes = s.door === 'swing' ? [-0.32, 0.32] : w < 3.9 ? [-0.33, 0.33] : [0.2];
  for (const k of panes) {
    const ww = w < 3.9 ? 0.72 : 1.3;
    const px = x + k * w;
    m.add(bevelBox(ww + 0.22, 1.32, 0.12, 0.03), s.trim, { at: [px, 1.5, FRONT + 0.08], finish: 'wood' });
    m.add(new THREE.BoxGeometry(ww, 1.1, 0.13), LAMP, { at: [px, 1.5, FRONT + 0.09], roughness: 0.12, glow: 0.75, paint: (c, qx, qy) => void c.multiplyScalar(0.55 + 0.55 * smooth(1 - Math.hypot(qx * 0.8, qy + 0.2), 0.1, 0.9)) });
    for (const q of [-0.5, 0, 0.5]) beam(m, [0.045, 1.1, 0.05], s.trim, [px + q * ww * 0.66, 1.5, FRONT + 0.17]);
    beam(m, [ww, 0.045, 0.05], s.trim, [px, 1.6, FRONT + 0.17]);
    beam(m, [ww + 0.34, 0.08, 0.24], s.trim, [px, 0.84, FRONT + 0.15]);
  }
}

export function makeTown(): THREE.Group {
  const g = new THREE.Group();
  g.add(
    cachedModel('quickdraw:shops', () => {
      const m = new Model();
      SHOPS.forEach((s, i) => addShop(m, s, i));
      return m;
    }),
    cachedModel('quickdraw:street', () => {
      const m = new Model();
      const z = FRONT + 1.15;
      addBarrel(m, [-7.35, 0.26, z], 0.3, 0.78);
      addBarrel(m, [-3.75, 0.26, z - 0.1], 0.32, 0.82, 0x8a5230);
      addBarrel(m, [3.45, 0.02, FRONT + 2.35], 0.36, 0.92);
      addBarrel(m, [4.15, 0.02, FRONT + 2.5], 0.34, 0.86, 0x7e4c30);
      addCrate(m, [7.4, 0.26, z], [0.8, 0.66, 0.7]);
      addCrate(m, [-8.4, 0.02, FRONT + 2.6], [0.95, 0.74, 0.8]);
      m.add(new THREE.SphereGeometry(0.2, 20, 12), 0xd8402f, { at: [7.35, 1, z], roughness: 0.3 });
      // Hitching rails and a water trough.
      for (const x of [-5.4, 1.9]) {
        for (const k of [-0.9, 0.9]) m.add(new THREE.CylinderGeometry(0.075, 0.09, 1, 14), 0x6d4630, { at: [x + k, 0.46, FRONT + 2.45], finish: 'wood' });
        m.add(new THREE.CylinderGeometry(0.06, 0.06, 2.3, 14), 0x8a5a38, { at: [x, 0.86, FRONT + 2.45], rot: [0, 0, Math.PI / 2], finish: 'wood', grain: 'x' });
        cord(m, [[x - 0.2, 0.93, FRONT + 2.45], [x - 0.15, 0.7, FRONT + 2.55], [x + 0.1, 0.55, FRONT + 2.55], [x + 0.22, 0.75, FRONT + 2.53], [x + 0.18, 0.93, FRONT + 2.44]], 0.022, 0xd9b77a);
      }
      const tx = -2.35;
      for (const k of [-1, 1]) {
        beam(m, [1.7, 0.42, 0.07], 0x7d5236, [tx, 0.3, FRONT + 2.5 + k * 0.29], [k * 0.12, 0, 0]);
        beam(m, [0.07, 0.42, 0.6], 0x6c4430, [tx + k * 0.82, 0.3, FRONT + 2.5]);
      }
      m.add(new THREE.BoxGeometry(1.58, 0.03, 0.56), 0x3f8fa8, { at: [tx, 0.42, FRONT + 2.5], roughness: 0.06 });
      // A spare wheel leaning on the store.
      const wx = 9.7;
      const wz = FRONT + 2.35;
      m.add(new THREE.TorusGeometry(0.55, 0.06, 12, 48), 0x7d4a2c, { at: [wx, 0.58, wz], rot: [-0.25, 0.35, 0], finish: 'wood' });
      m.add(bevelCylinder(0.12, 0.12, 0.22, 24), IRON, { at: [wx, 0.58, wz], rot: [Math.PI / 2 - 0.25, 0, -0.35], finish: 'metal' });
      for (let i = 0; i < 6; i++) m.add(new THREE.CylinderGeometry(0.03, 0.036, 1.06, 10), 0x94603a, { at: [wx, 0.58, wz], rot: [-0.25, 0.35, (i / 6) * Math.PI], finish: 'wood' });
      return m;
    }),
  );
  for (const s of SHOPS) {
    const w = s.w * (s.w > 5 ? 0.66 : 0.78);
    const y = s.h - 0.24;
    const board = lettering(s.sign[0], w, 0.62, { bg: s.sign[1], fg: s.sign[2], edge: s.sign[2] });
    board.position.set(s.x, y, FRONT + 0.2);
    g.add(board);
    g.add(cachedModel(`quickdraw:signframe:${s.x}`, () => new Model().add(bevelBox(w + 0.14, 0.76, 0.12, 0.03), s.trim, { at: [s.x, y, FRONT + 0.12], finish: 'wood', grain: 'x' })));
  }
  return g;
}

/** Posts, yoke, lanterns and bell of the signal board. The board itself hangs in the gap. */
export function makeSignal(): THREE.Mesh {
  return cachedModel('quickdraw:signal', () => {
    const m = new Model();
    for (const s of [-1, 1]) {
      m.add(new THREE.CylinderGeometry(0.13, 0.17, 4.1, 18), 0x80502f, { at: [s * 2.08, 2.0, -2.3], finish: 'wood' });
      for (const y of [0.5, 3.2]) m.add(new THREE.TorusGeometry(0.155, 0.03, 8, 24), 0xcfa66a, { at: [s * 2.08, y, -2.3], rot: [Math.PI / 2, 0, 0], finish: 'fabric' });
      beam(m, [0.75, 0.1, 0.1], 0x6d4028, [s * 1.78, 3.52, -2.3], [0, 0, -s * 0.75]);
      m.add(bevelCylinder(0.3, 0.42, 0.2, 9, 0.05), 0x94623e, { at: [s * 2.08, 0.06, -2.3], finish: 'stone' });
      for (const k of [-1.1, 1.1]) if (k * s > 0) m.add(new THREE.CylinderGeometry(0.022, 0.022, 0.42, 8), IRON, { at: [k, 3.62, -2.25], finish: 'metal' });
      // Lantern on an iron bracket.
      cord(m, [[s * 2.1, 3.1, -2.2], [s * 2.3, 3.25, -2.05], [s * 2.52, 3.12, -2]], 0.022, IRON, 'metal');
      m.add(new THREE.ConeGeometry(0.17, 0.14, 20), IRON, { at: [s * 2.52, 3.02, -2], finish: 'metal' });
      m.add(new THREE.CylinderGeometry(0.1, 0.1, 0.22, 20), LAMP, { at: [s * 2.52, 2.84, -2], glow: 2 });
      m.add(bevelCylinder(0.14, 0.14, 0.05, 20), IRON, { at: [s * 2.52, 2.71, -2], finish: 'metal' });
      for (let i = 0; i < 4; i++) m.add(new THREE.CylinderGeometry(0.012, 0.012, 0.26, 6), IRON, { at: [s * 2.52 + Math.cos(i * 1.57 + 0.78) * 0.115, 2.84, -2 + Math.sin(i * 1.57 + 0.78) * 0.115], finish: 'metal' });
    }
    m.add(new THREE.CylinderGeometry(0.13, 0.13, 5.1, 18), 0x8e5a36, { at: [0, 3.88, -2.3], rot: [0, 0, Math.PI / 2], finish: 'wood', grain: 'x' });
    return m;
  });
}

/** Board behind the painted sign; its face sits at z = 0.07. */
export function makeSignalBoard(): THREE.Mesh {
  return cachedModel('quickdraw:board', () => {
    const m = new Model();
    for (let i = 0; i < 4; i++) beam(m, [3.5, 0.46, 0.1], [0x9c6238, 0x8a5430][i % 2], [0, -0.68 + i * 0.455, 0]);
    for (const y of [-0.88, 0.88]) beam(m, [3.62, 0.13, 0.2], 0x6d3c28, [0, y, 0.03]);
    for (const x of [-1.72, 1.72]) beam(m, [0.15, 1.88, 0.2], 0x6d3c28, [x, 0, 0.03]);
    for (const x of [-1.72, 1.72]) for (const y of [-0.88, 0.88]) m.add(new THREE.SphereGeometry(0.075, 16, 10), 0xe2a23c, { at: [x, y, 0.13], scale: [1, 1, 0.6], finish: 'metal' });
    return m;
  });
}

/** Wind pump tower; the wheel is separate so it can turn. */
export function makeWindTower(): THREE.Mesh {
  return cachedModel('quickdraw:tower', () => {
    const m = new Model();
    const H = 9;
    for (const [a, b] of [[-1, -1], [-1, 1], [1, -1], [1, 1]]) {
      const lean = Math.atan2(0.85, H);
      m.add(new THREE.CylinderGeometry(0.06, 0.09, H * 1.01, 10), 0x6f4a36, { at: [a * 0.68, H / 2, b * 0.68], rot: [-b * lean, 0, a * lean], finish: 'wood' });
    }
    for (let i = 1; i < 6; i++) {
      const y = i * 1.55;
      const half = 1.1 - (y / H) * 0.85;
      for (const s of [-1, 1]) {
        beam(m, [half * 2, 0.08, 0.07], 0x7d543c, [0, y, s * half]);
        beam(m, [0.07, 0.08, half * 2], 0x7d543c, [s * half, y, 0]);
        beam(m, [Math.hypot(half * 2, 1.4), 0.05, 0.05], 0x8a6248, [0, y - 0.7, s * (half + 0.06)], [0, 0, s * Math.atan2(1.4, half * 2)]);
      }
    }
    m.add(bevelBox(0.5, 0.4, 0.8, 0.08), 0x8c3a30, { at: [0, H + 0.1, 0], finish: 'metal', roughness: 0.5 });
    beam(m, [0.06, 0.06, 1.6], 0x6f4a36, [0, H + 0.1, -1]);
    m.add(bevelBox(0.05, 0.9, 1.1, 0.02), 0xc94a36, { at: [0, H + 0.15, -2.1], finish: 'metal', roughness: 0.5 });
    return m;
  });
}

export function makeWindWheel(): THREE.Mesh {
  return cachedModel('quickdraw:wheel', () => {
    const m = new Model();
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * Math.PI * 2;
      m.add(bevelBox(0.34, 1.05, 0.03, 0.01), i % 3 ? 0xd8d3cc : 0xc94a36, { at: [-Math.sin(a) * 1.15, Math.cos(a) * 1.15, 0], rot: [0, 0.5, a], finish: 'metal', roughness: 0.5 });
    }
    for (const r of [0.72, 1.5]) m.add(new THREE.TorusGeometry(r, 0.025, 8, 60), IRON, { finish: 'metal' });
    m.add(bevelCylinder(0.16, 0.16, 0.24, 24), 0x8c3a30, { rot: [Math.PI / 2, 0, 0], finish: 'metal' });
    return m;
  });
}

/** Ribbed cactus with arms and a crown of blossoms. */
export function makeCactus(kind: 0 | 1): THREE.Mesh {
  return cachedModel(`quickdraw:cactus:${kind}`, () => {
    const m = new Model();
    const arms = kind
      ? [limb([0, 0.9, 0], [0.62, 1.05, 0], 0.16), limb([0.62, 1.05, 0], [0.66, 1.75, 0], 0.17, 0.14), limb([0, 1.3, 0], [-0.55, 1.42, 0.05], 0.14), limb([-0.55, 1.42, 0.05], [-0.58, 2, 0.05], 0.15, 0.12)]
      : [limb([0, 1, 0], [-0.5, 1.12, 0], 0.15), limb([-0.5, 1.12, 0], [-0.54, 1.6, 0], 0.16, 0.13)];
    const tall = kind ? 2.6 : 2;
    const body = blend(0.12, limb([0, 0, 0], [0, tall, 0], 0.27, 0.23), ...arms);
    const axis = (x: number) => (Math.abs(x) > 0.42 ? Math.sign(x) * 0.6 : 0);
    const rib = (x: number, z: number) => Math.cos(Math.atan2(z, x - axis(x)) * 11);
    const dark = new THREE.Color(0x1f5a3c);
    m.sculpt(ripple(body, (x, _y, z) => rib(x, z) * 0.028), 0x4a9a54, { cell: 0.036, min: [-0.95, -0.1, -0.4], max: [0.95, tall + 0.4, 0.4], roughness: 0.7, paint: (c, x, _y, z) => void c.lerp(dark, 0.5 - 0.5 * rib(x, z)) });
    for (let i = 0; i < 5; i++) m.add(new THREE.SphereGeometry(0.075, 12, 8), 0xff5f8a, { at: [Math.cos(i * 1.257) * 0.1, tall + 0.24, Math.sin(i * 1.257) * 0.1], scale: [1, 0.7, 1] });
    return m;
  });
}

export function makeTumbleweed(): THREE.Mesh {
  return cachedModel('quickdraw:tumbleweed', () => {
    const m = new Model();
    const r = dice(7);
    for (let i = 0; i < 26; i++) {
      const R = r(0.3, 0.44);
      m.add(new THREE.TorusGeometry(R, 0.013, 5, 26, r(3, 5.8)), [0xb98a4e, 0x96683a, 0xd0a565][i % 3], { rot: [r(0, 6), r(0, 6), r(0, 6)] });
    }
    m.sculpt(ball(0, 0, 0, 0.12), 0x7d5630, { cell: 0.05, min: [-0.15, -0.15, -0.15], max: [0.15, 0.15, 0.15] });
    return m;
  });
}
