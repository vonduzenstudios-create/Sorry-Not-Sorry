import * as THREE from 'three';
import { cachedModel, Model } from '../render/model';
import { bevelBox, bevelCylinder } from '../render/refine';
import { ball, blend, block, carve, ellipsoid, limb, ripple, type Sdf } from '../render/sculpt';
import { toon } from '../render/toon';
import { beam, blobGeometry, cord, dice, fbm2, ground, lettering, smooth } from './landscape';

/*
 * Sniper Tower takes place on an artist's desk. The yard is a sheet of
 * sketching paper, the cover is stationery and the tower is a stack of
 * dripping paint tins.
 */

const TIN = { finish: 'metal', roughness: 0.28 } as const;
const BRASS = { finish: 'metal', roughness: 0.24, metalness: 0.75, glow: 0.05 } as const;
const COLORS = [0xe0403a, 0xf08a1e, 0xf6c42a, 0x3fa650, 0x1f9aa8, 0x2f62c8, 0x7a42c0, 0xe0559a];

interface Sheet {
  halfX: number;
  halfZ: number;
  start: number;
  goal: number;
}

function sketch(o: Sheet): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = Math.round((1024 * o.halfZ) / o.halfX);
  const g = c.getContext('2d')!;
  const k = c.width / (o.halfX * 2);
  const px = (x: number) => (x + o.halfX) * k;
  const pz = (z: number) => (z + o.halfZ) * k;
  const r = dice(64);
  g.fillStyle = '#f7eeda';
  g.fillRect(0, 0, c.width, c.height);
  // Old watercolor blooms.
  const blooms = ['64,150,190', '240,170,60', '220,90,110', '110,170,90', '140,100,190'];
  for (let i = 0; i < 11; i++) {
    const [x, y, s] = [r(60, c.width - 60), r(150, c.height - 100), r(60, 170)];
    const grad = g.createRadialGradient(x, y, 0, x, y, s);
    grad.addColorStop(0, `rgba(${blooms[i % 5]},0.16)`);
    grad.addColorStop(0.82, `rgba(${blooms[i % 5]},0.24)`);
    grad.addColorStop(0.93, `rgba(${blooms[i % 5]},0.34)`);
    grad.addColorStop(1, `rgba(${blooms[i % 5]},0)`);
    g.fillStyle = grad;
    g.beginPath();
    for (let a = 0; a <= 40; a++) {
      const t = (a / 40) * Math.PI * 2;
      const d = s * (0.9 + Math.sin(t * 3 + i) * 0.07 + Math.sin(t * 7 + i * 2) * 0.03);
      g.lineTo(x + Math.cos(t) * d, y + Math.sin(t) * d);
    }
    g.fill();
  }
  // Pencil doodles, drawn twice so they look sketched.
  g.lineCap = g.lineJoin = 'round';
  const wobble = (pts: [number, number][], color: string, w: number) => {
    for (let pass = 0; pass < 2; pass++) {
      g.strokeStyle = color;
      g.lineWidth = w;
      g.beginPath();
      for (const [x, y] of pts) g.lineTo(x + r(-2, 2), y + r(-2, 2));
      g.stroke();
    }
  };
  const lead = 'rgba(74,70,96,0.42)';
  for (const [x, z] of [[-3.4, 7.4], [0, 7.4], [3.4, 7.4], [-2, 3], [2.2, 3], [0.2, -0.2]]) {
    const [cx, cy] = [px(x), pz(z)];
    wobble([[cx, cy + 60], [cx, cy - 40]], lead, 5);
    wobble([[cx - 26, cy - 12], [cx, cy - 46], [cx + 26, cy - 12]], lead, 5);
  }
  for (const [x, z, s] of [[-5.4, 0.6, 34], [5.3, 2.4, 28], [-0.4, -3.9, 24], [5.2, -4.4, 26], [-5.3, 7.6, 24]]) {
    const star = Array.from({ length: 11 }, (_, i): [number, number] => {
      const a = (i / 5) * Math.PI - Math.PI / 2;
      const d = i % 2 ? s * 0.45 : s;
      return [px(x) + Math.cos(a) * d, pz(z) + Math.sin(a) * d];
    });
    wobble(star, lead, 4);
  }
  // Crayon start and goal lines.
  const line = (z: number, color: string, thick: number) => {
    for (let i = 0; i < 26; i++) wobble([[px(-o.halfX + 0.35), pz(z) + r(-thick, thick)], [px(0), pz(z) + r(-thick, thick)], [px(o.halfX - 0.35), pz(z) + r(-thick, thick)]], color, 5);
  };
  line(o.start, 'rgba(47,98,200,0.34)', 14);
  line(o.goal, 'rgba(38,150,74,0.42)', 18);
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  return map;
}

let paper: THREE.CanvasTexture | null = null;

/** Desk top, cutting mat and the paper yard (its face is at y = 0). */
export function makeDesk(o: Sheet): THREE.Group {
  const g = new THREE.Group();
  const page = new THREE.Mesh(new THREE.PlaneGeometry(o.halfX * 2, o.halfZ * 2).rotateX(-Math.PI / 2), toon(0xffffff, { map: (paper ??= sketch(o)), finish: 'plaster' }));
  page.receiveShadow = true;
  const pale = new THREE.Color(0x96592f);
  g.add(
    page,
    ground('sniper:desk', { x: [-32, 32], z: [-34, 22], cells: [64, 56], height: () => -0.26, color: 0x74401f, finish: 'wood', roughness: 0.4, paint: (c, x, z) => void c.lerp(pale, fbm2(x * 0.5, z * 0.09, 3)) }),
    cachedModel('sniper:desk', () => {
      const m = new Model();
      // Self-healing mat with a printed grid.
      const [w, d] = [o.halfX * 2 + 2.6, o.halfZ * 2 + 2.2];
      m.add(bevelBox(w, 0.2, d, 0.08), 0x1f6f63, { at: [0, -0.16, 0], roughness: 0.6 });
      for (let x = -Math.floor(w / 2); x <= w / 2; x++) m.add(new THREE.BoxGeometry(x % 5 ? 0.018 : 0.045, 0.004, d - 0.3), 0x9ad8c4, { at: [x, -0.058, 0] });
      for (let z = -Math.floor(d / 2); z <= d / 2; z++) m.add(new THREE.BoxGeometry(w - 0.3, 0.004, z % 5 ? 0.018 : 0.045), 0x9ad8c4, { at: [0, -0.058, z] });
      // The sheet has some thickness, and brass pins at its corners.
      m.add(bevelBox(o.halfX * 2, 0.05, o.halfZ * 2, 0.012), 0xf2e6cc, { at: [0, -0.027, 0], finish: 'plaster' });
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) m.add(new THREE.SphereGeometry(0.24, 28, 14, 0, Math.PI * 2, 0, Math.PI / 2), 0xffc53d, { at: [sx * (o.halfX - 0.38), 0, sz * (o.halfZ - 0.38)], scale: [1, 0.55, 1], ...BRASS });
      return m;
    }),
  );
  return g;
}

/** A paint tin standing on y = 0, with a paper label and rolled rims. */
function tin(m: Model, x: number, y: number, z: number, r: number, h: number, label: number, turn = 0): void {
  m.add(new THREE.CylinderGeometry(r * 0.97, r * 0.97, h, 56), 0xd6d8e2, { at: [x, y + h / 2, z], ...TIN });
  m.add(new THREE.CylinderGeometry(r * 0.985, r * 0.985, h * 0.62, 56, 1, true), label, { at: [x, y + h * 0.47, z], rot: [0, turn, 0], roughness: 0.55, paint: (c, _px, py) => void (Math.abs(Math.abs(py) - h * 0.26) < h * 0.03 && c.setHex(0xfff1d6)) });
  for (const k of [0.03, 0.97]) m.add(new THREE.TorusGeometry(r, r * 0.045, 12, 64), 0xb6b9c8, { at: [x, y + h * k, z], rot: [Math.PI / 2, 0, 0], ...TIN });
}

/** Paint running down the side of a cylinder of radius r. */
function drips(m: Model, x: number, z: number, top: number, r: number, color: number, seed: number, longest: number): void {
  const d = dice(seed);
  const parts: Sdf[] = [(px, py, pz) => Math.hypot(Math.hypot(px, pz) - r, py - top) - 0.13];
  for (let i = 0; i < 17; i++) {
    const a = (i / 17) * Math.PI * 2 + d(-0.1, 0.1);
    const l = d(0.12, 1) ** 1.6 * longest;
    const w = d(0.075, 0.13);
    const [cx, cz] = [Math.cos(a) * r, Math.sin(a) * r];
    parts.push(limb([cx, top, cz], [cx, top - l, cz], w, w * 1.25));
  }
  m.sculpt(blend(0.12, ...parts), color, { cell: 0.055, min: [-r - 0.3, top - longest - 0.3, -r - 0.3], max: [r + 0.3, top + 0.3, r + 0.3], at: [x, 0, z], roughness: 0.08 });
}

/** The tower: stacked paint tins, a ladder of matchsticks and a railed crow's nest whose floor is at y = 4.05. */
export function makeTower(z: number, paint: number): THREE.Group {
  const g = new THREE.Group();
  g.add(
    cachedModel(`sniper:tower:${paint}`, () => {
      const m = new Model();
      tin(m, 0, 0, z, 1.5, 1.9, 0x2f62c8);
      drips(m, 0, z, 1.86, 1.5, paint, 5, 1.35);
      tin(m, 0.06, 1.9, z, 1.27, 1.75, 0xf6c42a);
      drips(m, 0.06, z, 3.6, 1.27, paint, 9, 1.1);
      // Crow's nest: floorboards on a brass-bound ring, posts and a rope rail.
      m.add(bevelCylinder(1.72, 1.5, 0.3, 64, 0.06), 0x8a5230, { at: [0, 3.84, z], finish: 'wood' });
      m.add(new THREE.TorusGeometry(1.68, 0.06, 12, 72), 0xffc53d, { at: [0, 3.92, z], rot: [Math.PI / 2, 0, 0], ...BRASS });
      for (let i = 0; i < 8; i++) {
        const x = -1.4 + i * 0.4;
        beam(m, [0.38, 0.07, 2 * Math.sqrt(1.62 ** 2 - x * x)], [0xb57a42, 0xa66c38, 0xc48a50][i % 3], [x, 4.01, z]);
      }
      const posts = 9;
      for (let i = 0; i < posts; i++) {
        const a = Math.PI / 2 + 0.42 + (i / (posts - 1)) * (Math.PI * 2 - 0.84);
        const [x, pz] = [Math.cos(a) * 1.56, z + Math.sin(a) * 1.56];
        // Posts are crayons.
        m.add(new THREE.CylinderGeometry(0.075, 0.075, 0.62, 16), COLORS[i % 8], { at: [x, 4.32, pz], roughness: 0.5 });
        m.add(new THREE.ConeGeometry(0.066, 0.15, 16), COLORS[i % 8], { at: [x, 4.7, pz], roughness: 0.5 });
      }
      for (const y of [4.3, 4.56]) cord(m, Array.from({ length: 25 }, (_, i) => { const a = Math.PI / 2 + 0.42 + (i / 24) * (Math.PI * 2 - 0.84); return [Math.cos(a) * 1.57, y - 0.035 * Math.abs(Math.sin((i / 24) * (posts - 1) * Math.PI)), z + Math.sin(a) * 1.57] as [number, number, number]; }), 0.026, 0xf0d9a6);
      // Matchstick ladder.
      for (const s of [-1, 1]) {
        beam(m, [0.09, 4.05, 0.09], 0xe6bf86, [s * 0.32 - 1.2, 2, z + 1.42], [-0.05, 0, 0]);
        m.sculpt(ball(0, 0, 0, 0.09), 0xd0342c, { cell: 0.04, min: [-0.1, -0.1, -0.1], max: [0.1, 0.1, 0.1], at: [s * 0.32 - 1.2, 4.06, z + 1.32] });
      }
      for (let i = 0; i < 10; i++) beam(m, [0.62, 0.065, 0.065], 0xd9a868, [-1.2, 0.35 + i * 0.4, z + 1.5 - i * 0.02]);
      // A paintbrush for a flagpole.
      const [fx, fz] = [1.25, z - 0.85];
      m.add(new THREE.LatheGeometry([[0, 0], [0.05, 0], [0.075, 0.5], [0.06, 1.3], [0.09, 1.62], [0, 1.62]].map(([x, y]) => new THREE.Vector2(x, y)), 24), 0x2f62c8, { at: [fx, 3.95, fz], roughness: 0.25 });
      m.add(new THREE.CylinderGeometry(0.11, 0.09, 0.32, 24), 0xffc53d, { at: [fx, 5.7, fz], ...BRASS });
      const bristle = new THREE.Color(0x8a5a34);
      m.add(new THREE.LatheGeometry([[0, 0.62], [0.05, 0.5], [0.125, 0.22], [0.11, 0], [0, 0]].reverse().map(([x, y]) => new THREE.Vector2(x, y)), 28), paint, { at: [fx, 5.84, fz], roughness: 0.2, paint: (c, _x, y) => void c.lerp(bristle, 1 - smooth(y, 0.08, 0.2)) });
      return m;
    }),
  );
  const label = lettering('COLOR', 1.5, 0.52, { bg: '#fff1d6', fg: '#2f62c8', edge: '#e0403a' });
  label.position.set(0.25, 0.72, z + 1.52);
  g.add(label);
  return g;
}

/** One piece of cover, filling exactly w × h × d and standing on y = 0. */
export function makeCover(kind: number, w: number, h: number, d: number): THREE.Mesh {
  return cachedModel(`sniper:cover:${kind}:${w}`, () => {
    const m = new Model();
    if (kind % 4 === 0) {
      // Two-tone eraser in a paper sleeve.
      const blue = new THREE.Color(0x3f78c0);
      m.sculpt(ripple(block([0, h / 2, 0], [w / 2, h / 2, d / 2], 0.15), (x, y, z) => -0.012 * (1 + Math.sin(x * 6 + 1) * Math.sin(y * 7 + z * 5))), 0xf28aa0, { cell: 0.05, min: [-w / 2 - 0.05, -0.02, -d / 2 - 0.05], max: [w / 2 + 0.05, h + 0.05, d / 2 + 0.05], roughness: 0.8, paint: (c, x) => void (x > w * 0.26 && c.copy(blue)) });
      m.add(bevelBox(w * 0.5, h + 0.02, d + 0.02, 0.1), 0xfff1d6, { at: [-0.05 * w, h / 2, 0], finish: 'plaster' });
      for (const x of [-0.22, 0.12]) m.add(bevelBox(w * 0.05, h + 0.035, d + 0.035, 0.1), 0xe0403a, { at: [x * w, h / 2, 0], finish: 'plaster' });
    } else if (kind % 4 === 1) {
      // Crayons standing in their box.
      const n = Math.round(w / 0.36);
      for (let row = 0; row < 2; row++) {
        for (let i = 0; i < n; i++) {
          const color = COLORS[(i * 3 + row * 5) % 8];
          const x = -w / 2 + (w * (i + 0.5)) / n;
          const z = (row - 0.5) * 0.36;
          const top = h - ((i * 5 + row * 3) % 4) * 0.045;
          m.add(new THREE.CylinderGeometry(0.155, 0.155, top - 0.32, 22), color, { at: [x, (top - 0.32) / 2, z], finish: 'plaster' });
          m.add(bevelCylinder(0.075, 0.13, 0.32, 22, 0.03), color, { at: [x, top - 0.16, z], roughness: 0.4 });
          m.add(new THREE.CylinderGeometry(0.158, 0.158, 0.05, 22), 0x2b2440, { at: [x, top - 0.45, z] });
        }
      }
      for (const s of [-1, 1]) {
        m.add(bevelBox(w, h * 0.62, 0.05, 0.02), 0xf6b42a, { at: [0, h * 0.31, s * (d / 2 - 0.025)], finish: 'plaster' });
        m.add(bevelBox(0.05, h * 0.62, d, 0.02), 0xe89a1e, { at: [s * (w / 2 - 0.025), h * 0.31, 0], finish: 'plaster' });
        m.add(bevelBox(w * 0.7, h * 0.24, 0.02, 0.008), 0x2f8f5a, { at: [0, h * 0.34, s * (d / 2 + 0.002)], finish: 'plaster' });
      }
    } else if (kind % 4 === 2) {
      // Three fat pocket sketchbooks.
      const books = [0x9c2f45, 0x1f7f78, 0x4a3f9c];
      for (let i = 0; i < 3; i++) {
        const t = h / 3;
        const y = i * t;
        const bw = w - (i === 1 ? 0.12 : 0);
        m.add(new THREE.BoxGeometry(bw - 0.1, t - 0.12, d - 0.08), 0xf4e8cc, { at: [0.02, y + t / 2, 0], finish: 'wood', grain: 'x' });
        for (const s of [0.035, t - 0.035]) m.add(bevelBox(bw, 0.07, d, 0.025), books[i], { at: [0, y + s, 0], finish: 'fabric' });
        m.add(bevelBox(0.09, t, d, 0.04), books[i], { at: [-bw / 2 + 0.045, y + t / 2, 0], finish: 'fabric' });
        m.add(bevelBox(0.09, t + 0.012, d + 0.012, 0.02), 0xffc53d, { at: [bw * 0.3, y + t / 2, 0], roughness: 0.6 });
      }
    } else {
      // Slide-top pencil box with a ruled edge.
      m.add(bevelBox(w, h - 0.12, d - 0.04, 0.06), 0xc98a4e, { at: [0, (h - 0.12) / 2, 0], finish: 'wood', grain: 'x' });
      m.add(bevelBox(w - 0.1, 0.1, d, 0.03), 0x8a5230, { at: [0.05, h - 0.07, 0], finish: 'wood', grain: 'x' });
      m.add(bevelBox(0.3, 0.05, 0.36, 0.02), 0x5a321e, { at: [-w * 0.32, h - 0.025, 0], finish: 'wood' });
      for (const s of [-1, 1]) {
        for (let i = 0; i <= Math.round(w / 0.1); i++) m.add(new THREE.BoxGeometry(0.014, i % 5 ? 0.1 : 0.2, 0.01), 0x3a2418, { at: [-w / 2 + 0.05 + i * 0.099, i % 5 ? h - 0.24 : h - 0.29, s * (d / 2 - 0.018)] });
        m.add(bevelBox(w * 0.46, 0.5, 0.02, 0.01), 0xfff1d6, { at: [0, h * 0.42, s * (d / 2 - 0.015)], finish: 'plaster' });
        for (const x of [-1, 1]) for (const y of [0.12, h - 0.42]) m.add(new THREE.SphereGeometry(0.05, 14, 8), 0xffc53d, { at: [x * (w / 2 - 0.13), y, s * (d / 2 - 0.02)], scale: [1, 1, 0.5], ...BRASS });
      }
    }
    return m;
  });
}

function pencil(m: Model, x: number, y: number, z: number, len: number, color: number, rot: [number, number, number]): void {
  // Built along +Y from its flat end, then laid down by `rot`.
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot));
  const at = (h: number): [number, number, number] => { const v = new THREE.Vector3(0, h, 0).applyQuaternion(q); return [x + v.x, y + v.y, z + v.z]; };
  const hex = (r0: number, r1: number, h: number) => { const g = new THREE.CylinderGeometry(r0, r1, h, 6).toNonIndexed(); g.computeVertexNormals(); return g; };
  m.add(hex(0.34, 0.34, len), color, { at: at(len / 2), rot, roughness: 0.22 });
  m.add(new THREE.CylinderGeometry(0.1, 0.33, 0.85, 28), 0xe8bc82, { at: at(len + 0.42), rot, finish: 'wood' });
  m.add(new THREE.ConeGeometry(0.11, 0.3, 20), color, { at: at(len + 0.98), rot });
  m.add(new THREE.CylinderGeometry(0.35, 0.35, 0.34, 28), 0xd6d8e2, { at: at(-0.12), rot, ...TIN });
  m.add(new THREE.CapsuleGeometry(0.3, 0.22, 8, 24), 0xf28aa0, { at: at(-0.42), rot, roughness: 0.8 });
}

/** The rest of the desk: mug of pencils, palette, paint tubes, ruler, jar of brushes, sketchbook, clips and pins. */
export function makeClutter(): THREE.Mesh {
  return cachedModel('sniper:clutter', () => {
    const m = new Model();
    const top = -0.26;
    const lay = Math.PI / 2;
    // Loose pencils.
    pencil(m, -9.4, top + 0.32, 8.5, 7.5, 0xe0403a, [-lay, 0, 0.12]);
    pencil(m, 14.4, top + 0.32, 6.6, 6.5, 0x2f62c8, [-lay, 0, 0.55]);
    pencil(m, -12.4, top + 0.32, -12.8, 7, 0x3fa650, [lay, 0, 1.2]);
    // Mug bristling with pencils.
    const [mx, mz] = [11.8, -9.6];
    m.add(new THREE.LatheGeometry([[0, 0], [1.75, 0], [1.9, 0.15], [1.9, 3], [1.78, 3.1], [1.68, 3], [1.66, 2.6], [0, 2.6]].map(([a, b]) => new THREE.Vector2(a, b)), 72), 0x1f8f98, { at: [mx, top, mz], roughness: 0.14, paint: (c, _x, y) => void (y > 2 && y < 2.45 && c.setHex(0xfff1d6)) });
    m.add(new THREE.TorusGeometry(0.95, 0.22, 16, 48), 0x1f8f98, { at: [mx - 2.1, top + 1.55, mz + 0.3], scale: [0.85, 1, 1], roughness: 0.14 });
    [[0.5, 0.3, 0.2, 0xf6c42a], [-0.6, 0.4, -0.22, 0x7a42c0], [0.1, -0.6, 0.02, 0xe0559a], [0.9, -0.3, 0.3, 0xf08a1e]].forEach(([dx, dz, lean, c], i) => pencil(m, mx + dx, 1.2, mz + dz, 3.4 + (i % 2) * 0.5, c, [0.06 - i * 0.06, 0, -lean]));
    // Kidney palette with wet wells.
    const [px, pz] = [-12.6, -1.4];
    const board = carve(0.12, blend(0.8, ellipsoid([0, 0, 0], [3, 0.3, 3.6]), ellipsoid([0.9, 0, -1.6], [2.6, 0.3, 2.2])), (x, y, z) => Math.max(Math.hypot(x - 1.55, z - 1.5) - 0.52, Math.abs(y) - 1), (x, _y, z) => 0.0001 + Math.hypot(x - 3.1, z - 0.5) - 0.95);
    m.sculpt((x, y, z) => Math.max(board(x, y * 0.4, z), Math.abs(y) - 0.13) - 0.03, 0xc08a52, { cell: 0.09, min: [-3.3, -0.3, -4.2], max: [3.8, 0.3, 4], at: [px, top + 0.15, pz], finish: 'wood', grain: 'z', roughness: 0.35 });
    COLORS.forEach((c, i) => {
      const a = 1.9 + i * 0.5;
      m.sculpt(ripple(ellipsoid([0, 0, 0], [0.52, 0.2, 0.46]), (x, _y, z) => Math.sin(Math.atan2(z, x) * 3 + Math.hypot(x, z) * 9 + i) * 0.05), c, { cell: 0.05, min: [-0.65, -0.3, -0.6], max: [0.65, 0.3, 0.6], at: [px + Math.cos(a) * 2.05, top + 0.33, pz + Math.sin(a) * 2.7], roughness: 0.07 });
    });
    // Squeezed paint tubes.
    [[-10, -7.3, 0.5, 0xe0403a], [-12.2, 5.6, -0.6, 0x2f62c8], [11.2, -2.6, 2.4, 0xf6c42a], [12.4, 9.6, 2.9, 0x7a42c0]].forEach(([x, z, yaw, c]) => {
      const body: Sdf = (tx, ty, tz) => {
        const k = THREE.MathUtils.clamp((tz + 1.5) / 2.7, 0, 1);
        const hy = 0.05 + 0.42 * Math.sin(k * 1.55) ** 0.8;
        // Flat crimp at one end, round shoulder at the other.
        return Math.max((Math.hypot(tx / (0.62 - 0.12 * k), ty / hy) - 1) * hy * 0.8, Math.abs(tz + 0.15) - 1.35);
      };
      m.sculpt(ripple(body, (tx, _y, tz) => Math.sin(tz * 5 + tx * 3) * 0.018), 0xe4e6ee, { cell: 0.06, min: [-0.8, -0.6, -1.6], max: [0.8, 0.6, 1.3], at: [x, top + 0.48, z], rot: [0, yaw, 0], ...TIN, paint: (col, _x, _y, tz) => void (tz > -0.9 && tz < 0.75 && col.setHex(c)) });
      const f = (d: number): [number, number, number] => [x + Math.sin(yaw) * d, top + 0.48, z + Math.cos(yaw) * d];
      m.add(bevelCylinder(0.24, 0.28, 0.42, 28), 0x2b2440, { at: f(1.42), rot: [lay, 0, -yaw], roughness: 0.3 });
      m.add(blobGeometry(Math.round(x + 20), 0.22), c, { at: [f(2.5)[0], top + 0.04, f(2.5)[2]], scale: [0.75, 1, 0.75], roughness: 0.07 });
    });
    // Steel ruler along the right side of the mat.
    m.add(bevelBox(1.5, 0.12, 15, 0.04), 0xf2c86a, { at: [9.4, top + 0.08, 2.4], rot: [0, 0.03, 0], finish: 'wood', grain: 'z' });
    for (let i = 0; i <= 72; i++) m.add(new THREE.BoxGeometry(i % 5 ? 0.24 : 0.5, 0.01, 0.03), 0x4a2a1a, { at: [8.78 + (i % 5 ? 0.12 : 0.25) + (i * 0.2 - 7.2) * 0.03, top + 0.145, 2.4 + (i * 0.2 - 7.2)] });
    // Jar of rinse water and brushes.
    const [jx, jz] = [-9.4, -11.6];
    m.add(new THREE.LatheGeometry([[0, 0], [1.2, 0], [1.3, 0.12], [1.3, 1.7], [0, 1.7]].map(([a, b]) => new THREE.Vector2(a, b)), 60), 0x7ab8d8, { at: [jx, top, jz], roughness: 0.04, glow: 0.12 });
    for (const y of [0.1, 1.72]) m.add(new THREE.TorusGeometry(1.3, 0.06, 12, 60), 0xe6f4fa, { at: [jx, top + y, jz], rot: [lay, 0, 0], roughness: 0.05 });
    [[0.35, 0xe0403a, 0.24], [-0.4, 0x2b2440, -0.3], [0, 0x3fa650, 0.05]].forEach(([dx, c, lean], i) => {
      const at = (h: number): [number, number, number] => [jx + dx + Math.sin(lean) * h, top + 0.3 + Math.cos(lean) * h, jz + i * 0.3 - 0.3];
      m.add(new THREE.CylinderGeometry(0.1, 0.13, 3.6, 18), c, { at: at(1.8), rot: [0, 0, -lean], roughness: 0.2 });
      m.add(new THREE.CylinderGeometry(0.17, 0.12, 0.6, 20), 0xffc53d, { at: at(3.8), rot: [0, 0, -lean], ...BRASS });
      m.add(new THREE.LatheGeometry([[0, 0], [0.17, 0], [0.21, 0.35], [0.09, 0.85], [0.001, 1.05]].map(([a, b]) => new THREE.Vector2(a, b)), 24), COLORS[(i * 3 + 1) % 8], { at: at(4.05), rot: [0, 0, -lean], finish: 'fur' });
    });
    // Cookie break, crumbs included.
    m.add(new THREE.LatheGeometry([[0, 0], [1.5, 0], [2.1, 0.3], [2.05, 0.38], [1.4, 0.14], [0, 0.14]].map(([a, b]) => new THREE.Vector2(a, b)), 72), 0xf4f0ff, { at: [13.6, top, 1.6], roughness: 0.12, paint: (c, x, _y, z) => void (Math.hypot(x, z) > 1.88 && c.setHex(0x2f62c8)) });
    for (const [x, y, z, t] of [[13.1, 0.12, 1.3, 0], [14.1, 0.16, 2, 0.12]]) {
      m.sculpt(ripple(ellipsoid([0, 0, 0], [0.92, 0.22, 0.92]), (a, _b, c) => Math.sin(a * 7) * Math.sin(c * 6) * 0.03), 0xd0924a, { cell: 0.06, min: [-1, -0.3, -1], max: [1, 0.3, 1], at: [x, y, z], rot: [t, 0, t], finish: 'plaster' });
      for (let i = 0; i < 8; i++) m.add(new THREE.SphereGeometry(0.12, 12, 8), 0x4a2618, { at: [x + Math.cos(i * 2.4) * (0.2 + i * 0.07), y + 0.19, z + Math.sin(i * 2.4) * (0.2 + i * 0.07)], scale: [1, 0.6, 1], roughness: 0.3 });
    }
    // Paper clips and pushpins.
    for (const [x, z, a, c] of [[9.8, -5.8, 0.4, 0xe0403a], [-9.2, 3.2, 1.4, 0x2f62c8], [10.9, 11.4, 2.2, 0x3fa650], [-14.4, 9.6, 0.9, 0xf08a1e]]) {
      const pts = [[-0.25, -0.55], [-0.25, 0.6], [0, 0.85], [0.25, 0.6], [0.25, -0.7], [0, -0.95], [-0.38, -0.75], [-0.4, 0.3]].map(([u, v]): [number, number, number] => [x + Math.cos(a) * u - Math.sin(a) * v, top + 0.07, z + Math.sin(a) * u + Math.cos(a) * v]);
      cord(m, pts, 0.055, c, 'plain');
    }
    for (const [x, z, c] of [[-8.9, -4.8, 0xf6c42a], [15.6, -4.4, 0xe0403a], [-15, 3.8, 0x1f9aa8]]) {
      m.add(new THREE.LatheGeometry([[0, 0], [0.5, 0], [0.5, 0.1], [0.24, 0.2], [0.18, 0.62], [0.36, 0.76], [0.36, 0.86], [0, 0.9]].map(([a, b]) => new THREE.Vector2(a, b)), 36), c, { at: [x, top, z], roughness: 0.15 });
    }
    return m;
  });
}

/** Toy paint blaster with a jar of paint on top, pointing along +Z from the grip. */
export function makeBlaster(paint: number): THREE.Mesh {
  return cachedModel(`sniper:blaster:${paint}`, () => {
    const m = new Model();
    const ahead: [number, number, number] = [Math.PI / 2, 0, 0];
    m.add(bevelBox(0.15, 0.2, 0.46, 0.05), 0x34304a, { at: [0, 0.1, 0.1], roughness: 0.35 });
    m.add(new THREE.CylinderGeometry(0.055, 0.065, 0.42, 20), 0xffc53d, { at: [0, 0.13, 0.5], rot: ahead, ...BRASS });
    m.add(new THREE.TorusGeometry(0.075, 0.025, 10, 24), paint, { at: [0, 0.13, 0.72], roughness: 0.15 });
    m.add(new THREE.CapsuleGeometry(0.12, 0.14, 8, 22), paint, { at: [0, 0.34, 0.06], roughness: 0.06, glow: 0.2 });
    m.add(bevelCylinder(0.1, 0.1, 0.06, 22), 0xffc53d, { at: [0, 0.52, 0.06], ...BRASS });
    return m;
  });
}

/** A wobbling pellet of wet paint. */
export function makePellet(paint: number): THREE.Mesh {
  return cachedModel(`sniper:pellet:${paint}`, () => new Model().sculpt(blend(0.08, ball(0, 0, 0, 0.18), ball(0.09, 0.07, -0.05, 0.09), ball(-0.08, -0.05, -0.09, 0.08)), paint, { cell: 0.035, min: [-0.26, -0.26, -0.26], max: [0.26, 0.26, 0.26], roughness: 0.07, glow: 0.15 }));
}
