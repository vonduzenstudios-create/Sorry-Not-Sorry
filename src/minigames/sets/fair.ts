import * as THREE from 'three';
import { cachedModel, Model } from '../../render/model';
import { starShape } from '../../render/props';
import { ball, blend, ellipsoid, limb } from '../../render/sculpt';
import { toon } from '../../render/toon';
import { band, BRASS, bulbs, bunting, Crowd, cutout, GOLD, hash, land, lathe, leafy, rolling, scatter, smooth, stage, TAU, toward, tube, tuft, type Spot } from '../scenic';

/** Archer Alley: a clockwork puppet theatre at the harvest fair, golden hour. */

const RED = 0xc42a34;
const CREAM = 0xfdeccb;

/** Painted scenery flat: a smooth outline with a darker rim behind it. */
function flat(m: Model, pts: [number, number][], z: number, color: number, rim: number, light: number): void {
  const g = cutout(pts, 0.05, 0.015, true);
  m.add(g, rim, { at: [0, 0.07, z - 0.05], finish: 'wood' });
  m.add(g, color, { at: [0, 0, z], finish: 'wood', grain: 'x', paint: (c, x, y) => toward(c, light, smooth(y + Math.sin(x * 1.7) * 0.25, pts[1][1] - 1.1, pts[1][1] + 0.5) * 0.6) });
}

const skyline = (n: number, w: number, y: number, amp: number, seed: number, base: number): [number, number][] => [
  [w, base],
  ...Array.from({ length: n }, (_, i): [number, number] => [w - (i / (n - 1)) * w * 2, y + (i % 2 ? amp : -amp) * (0.6 + hash(i + seed) * 0.5)]),
  [-w, base],
];

function theatre(z: number): THREE.Group {
  const g = new THREE.Group();
  g.add(
    cachedModel('fair-theatre', () => {
      const m = new Model();
      // Backdrop: painted dusk with broad sunbeams.
      const back = new THREE.PlaneGeometry(24.4, 8.2, 260, 90);
      m.add(back, 0x2a3f8c, {
        at: [0, 4, z - 1.25],
        finish: 'fabric',
        paint: (c, x, y) => {
          toward(c, 0xf08a5a, smooth(-y, -2.6, 2.4) * 0.95);
          toward(c, 0xffd890, smooth(-y, 0.4, 4));
          const a = Math.atan2(y + 1.6, x);
          toward(c, 0xffe9b8, smooth(Math.sin(a * 22), -0.6, 0.6) * 0.24 * smooth(y, -2, 1));
        },
      });
      for (let i = 0; i < 26; i++) {
        const s = 0.07 + hash(i) * 0.09;
        m.add(new THREE.ShapeGeometry(starShape(s, 0.45)), 0xffe9a8, { at: [(hash(i * 3) - 0.5) * 21, 5.6 + hash(i * 7) * 2, z - 1.2], glow: 0.8 });
      }
      // Proscenium: carved posts, gilded capitals and a crested header.
      for (const s of [-1, 1]) {
        const x = s * 12.3;
        m.add(new THREE.BoxGeometry(1.1, 8.4, 1), 0x7a1f2c, { at: [x, 4.2, z + 0.1], finish: 'wood' });
        m.add(new THREE.BoxGeometry(0.62, 6.6, 0.16), 0x9a2c38, { at: [x, 4.1, z + 0.62], finish: 'wood' });
        for (const [y, w] of [[0.3, 1.45], [7.8, 1.45], [8.15, 1.65]]) m.add(new THREE.BoxGeometry(w, 0.32, 1.35), BRASS, { ...GOLD, at: [x, y, z + 0.1] });
        for (let i = 0; i < 5; i++) m.add(cutout([[0, 0.42], [0.2, 0], [0, -0.42], [-0.2, 0]], 0.06, 0.03), BRASS, { ...GOLD, at: [x, 1.6 + i * 1.25, z + 0.74] });
        m.add(new THREE.SphereGeometry(0.5, 32, 22), BRASS, { ...GOLD, at: [x, 8.75, z + 0.1] });
      }
      const crest: [number, number][] = [[-12.6, 7.55], [12.6, 7.55], [12.6, 8.35], [8, 8.5], [5.2, 9.1], [2.6, 9.3], [0, 10.1], [-2.6, 9.3], [-5.2, 9.1], [-8, 8.5], [-12.6, 8.35]];
      m.add(cutout(crest, 0.5, 0.06), RED, { at: [0, 0, z + 0.2], finish: 'wood', grain: 'x', roughness: 0.4 });
      m.add(tube(crest.slice(2).map(([x, y]) => [x, y, z + 0.5] as const), 0.11, 160, 10), BRASS, GOLD);
      m.add(new THREE.BoxGeometry(25, 0.16, 0.2), BRASS, { ...GOLD, at: [0, 7.6, z + 0.5] });
      for (let i = 0; i < 40; i++) m.add(new THREE.SphereGeometry(0.1, 12, 8), 0xffd27a, { at: [-11.9 + i * 0.61, 7.78, z + 0.54], glow: 2.6 });
      m.add(new THREE.ExtrudeGeometry(starShape(0.72, 0.5), { depth: 0.12, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.06, bevelSegments: 3 }), 0xffc53d, { ...GOLD, at: [0, 8.8, z + 0.48] });
      for (const s of [-1, 1]) for (let i = 0; i < 3; i++) m.add(tube([[s * (1.3 + i * 1.5), 8.5, z + 0.5], [s * (1.8 + i * 1.5), 8.95 - i * 0.12, z + 0.52], [s * (2.4 + i * 1.5), 8.45, z + 0.5], [s * (2.1 + i * 1.5), 8.2, z + 0.5], [s * (1.95 + i * 1.5), 8.42, z + 0.5]], 0.055, 30, 8), BRASS, GOLD);
      // Valance: a row of tasselled scallops.
      for (let i = 0; i < 16; i++) {
        const x = -11.25 + i * 1.5;
        m.add(new THREE.CylinderGeometry(0.74, 0.74, 0.14, 40, 1, false, -Math.PI / 2, Math.PI), i % 2 ? CREAM : RED, { at: [x, 7.56, z + 0.36], rot: [Math.PI / 2, 0, 0], finish: 'fabric' });
        m.add(new THREE.SphereGeometry(0.09, 12, 8), BRASS, { ...GOLD, at: [x, 6.78, z + 0.38] });
      }
      // Velvet curtains hide where the targets leave and return.
      for (const s of [-1, 1]) {
        const c = new THREE.PlaneGeometry(2.5, 7.8, 60, 26);
        const p = c.getAttribute('position');
        for (let i = 0; i < p.count; i++) {
          const [x, y] = [p.getX(i), p.getY(i)];
          // Gathered by a tie a third of the way up.
          const pinch = 0.32 * Math.exp(-(((y + 1.3) / 0.85) ** 2));
          p.setXYZ(i, x * (1 - pinch) + s * pinch * 1.1, y, Math.sin((x / 2.5) * 34) * 0.13 * (1 - pinch) + 0.1);
        }
        c.computeVertexNormals();
        m.add(c, 0xb01e30, { at: [s * 11.15, 3.8, z + 0.62], finish: 'fabric', paint: (col, x) => toward(col, 0x5a0f22, smooth(-Math.sin((x / 2.5) * 34), -0.2, 1) * 0.7) });
        m.add(tube([[s * 10.35, 2.45, z + 0.85], [s * 11.4, 2.3, z + 1.0], [s * 12.4, 2.7, z + 0.8]], 0.08, 24, 8), BRASS, GOLD);
      }
      // Stage lip with footlights in shells.
      m.add(new THREE.BoxGeometry(25.4, 0.34, 1.5), 0x7a1f2c, { at: [0, 0.05, z + 0.55], finish: 'wood', grain: 'x' });
      m.add(new THREE.BoxGeometry(25.4, 0.08, 0.14), BRASS, { ...GOLD, at: [0, 0.2, z + 1.26] });
      for (let i = 0; i < 13; i++) {
        const x = -10.8 + i * 1.8;
        m.add(new THREE.SphereGeometry(0.26, 24, 12, 0, TAU, 0, Math.PI / 2), BRASS, { ...GOLD, at: [x, 0.16, z + 1.15], rot: [-0.5, 0, 0], scale: [1.2, 0.8, 0.7] });
        m.add(new THREE.SphereGeometry(0.12, 14, 10), 0xffe0a0, { at: [x, 0.3, z + 0.98], glow: 2.4 });
      }
      return m;
    }),
  );
  return g;
}

/** The three rows of moving scenery the targets ride behind and between. */
function flats(z: number): THREE.Mesh[] {
  return [
    cachedModel('fair-flat-0', () => {
      const m = new Model();
      flat(m, skyline(25, 11.9, 0.75, 0.16, 1, -0.4), z - 0.42, 0x2f8f58, 0x14503c, 0x9ad85a);
      for (let i = 0; i < 18; i++) {
        const x = -10.8 + i * 1.27;
        for (let k = 0; k < 6; k++) m.add(new THREE.CircleGeometry(0.075, 14), [0xff6a7a, 0xffd04a, 0xffffff][i % 3], { at: [x + Math.cos(k * 1.05) * 0.1, 0.42 + hash(i) * 0.25 + Math.sin(k * 1.05) * 0.1, z - 0.36] });
        m.add(new THREE.CircleGeometry(0.06, 14), 0xf28a1e, { at: [x, 0.42 + hash(i) * 0.25, z - 0.355] });
      }
      return m;
    }),
    cachedModel('fair-flat-1', () => {
      const m = new Model();
      flat(m, skyline(13, 11.9, 2.35, 0.42, 4, 0), z - 0.66, 0x3a6fa8, 0x1f3f70, 0x7fc4d0);
      // Little painted farmhouses and cypress trees on the hills.
      for (let i = 0; i < 9; i++) {
        const x = -9.6 + i * 2.4;
        if (i % 2) for (const d of [-0.18, 0.18]) m.add(cutout([[0, 0.7], [0.12, 0.2], [0, 0], [-0.12, 0.2]], 0.03, 0.01), 0x1f5a50, { at: [x + d, 1.45, z - 0.58] });
        else {
          m.add(new THREE.BoxGeometry(0.42, 0.3, 0.04), CREAM, { at: [x, 1.55, z - 0.58] });
          m.add(cutout([[-0.3, 0], [0.3, 0], [0, 0.26]], 0.03, 0.01), RED, { at: [x, 1.7, z - 0.58] });
          m.add(new THREE.BoxGeometry(0.1, 0.12, 0.05), 0xffc860, { at: [x, 1.55, z - 0.57], glow: 1.4 });
        }
      }
      return m;
    }),
    cachedModel('fair-flat-2', () => {
      const m = new Model();
      for (let i = 0; i < 5; i++) {
        const x = -9 + i * 4.5;
        const puff: [number, number][] = Array.from({ length: 16 }, (_, k) => {
          const a = (k / 16) * TAU;
          const r = k % 2 ? 1 : 0.8;
          return [x + Math.cos(a) * 1.75 * r, 4.25 + Math.max(-0.35, Math.sin(a) * 0.62 * r)];
        });
        flat(m, puff, z - 0.95, i % 2 ? 0xfff0e0 : 0xffd8d0, 0xd8708a, 0xffffff);
      }
      return m;
    }),
  ];
}

function tentModel(kind: number): THREE.Mesh {
  return cachedModel(`fair-tent:${kind}`, () => {
    const m = new Model();
    const [a, b] = [[RED, CREAM], [0x1f6fa8, 0xffd060], [0x5a3aa8, 0xffb8c8]][kind];
    const n = 16;
    const stripes = (c: THREE.Color, x: number, z: number) => toward(c, b, Math.sin(Math.atan2(z, x) * (n / 2)) > 1e-3 ? 1 : 0);
    const wall = new THREE.CylinderGeometry(3, 3.1, 2.8, n * 8, 1, true);
    m.add(wall, a, { at: [0, 1.4, 0], finish: 'fabric', paint: (c, x, _y, z) => stripes(c, x, z) });
    const pts: [number, number][] = Array.from({ length: 12 }, (_, i) => {
      const k = i / 11;
      return [3.5 * (1 - k) ** 1.5 + 0.06, 2.7 + k * 3.2];
    });
    m.add(new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), n * 8), a, { finish: 'fabric', paint: (c, x, _y, z) => stripes(c, x, z) });
    for (let i = 0; i < n; i++) {
      const t = ((i + 0.5) / n) * TAU;
      m.add(new THREE.SphereGeometry(0.36, 16, 10), i % 2 ? a : b, { at: [Math.cos(t) * 3.45, 2.6, Math.sin(t) * 3.45], rot: [0, -t, 0], scale: [0.14, 1, 1.75], finish: 'fabric' });
    }
    m.add(new THREE.SphereGeometry(0.2, 18, 12), BRASS, { ...GOLD, at: [0, 6, 0] });
    m.add(new THREE.CylinderGeometry(0.03, 0.03, 1.2, 8), BRASS, { ...GOLD, at: [0, 6.5, 0] });
    return m.add(cutout([[0, 0.3], [1.1, 0.08], [0, -0.22]], 0.03, 0.01), b, { at: [0.02, 6.8, 0], finish: 'fabric' });
  });
}

function wheel(): { group: THREE.Group; spin: THREE.Group; cars: THREE.Mesh[] } {
  const group = new THREE.Group();
  const R = 6.5;
  group.add(
    cachedModel('fair-wheel-legs', () => {
      const m = new Model();
      for (const z of [-0.9, 0.9]) for (const s of [-1, 1]) m.add(tube([[s * 3.4, 0, z * 1.6], [0, 8.2, z]], 0.17, 4, 12), CREAM, { roughness: 0.4 });
      return m.add(new THREE.CylinderGeometry(0.4, 0.4, 2.4, 24), BRASS, { ...GOLD, at: [0, 8.2, 0], rot: [Math.PI / 2, 0, 0] });
    }),
  );
  const spin = new THREE.Group();
  spin.position.y = 8.2;
  spin.add(
    cachedModel('fair-wheel', () => {
      const m = new Model();
      for (const z of [-0.6, 0.6]) {
        for (const r of [R, R * 0.62]) m.add(new THREE.TorusGeometry(r, 0.09, 10, 96), RED, { at: [0, 0, z], roughness: 0.35 });
        for (let i = 0; i < 12; i++) {
          const a = (i / 12) * TAU;
          m.add(new THREE.CylinderGeometry(0.05, 0.05, R, 8), CREAM, { at: [(Math.cos(a) * R) / 2, (Math.sin(a) * R) / 2, z], rot: [0, 0, a - Math.PI / 2] });
        }
        for (let i = 0; i < 48; i++) m.add(new THREE.SphereGeometry(0.1, 8, 6), i % 2 ? 0xffd27a : 0xff9a7a, { at: [Math.cos((i / 48) * TAU) * R, Math.sin((i / 48) * TAU) * R, z * 1.18], glow: 2.6 });
      }
      return m;
    }),
  );
  const cars = Array.from({ length: 12 }, (_, i) => {
    const car = cachedModel(`fair-car:${i % 4}`, () => {
      const m = new Model();
      const c = [RED, 0x1f6fa8, 0xf0a020, 0x2f9a60][i % 4];
      m.add(lathe([[0, -1.25], [0.45, -1.2], [0.66, -0.8], [0.68, -0.6], [0.6, -0.6], [0, -0.9]], 28), c, { roughness: 0.3 });
      m.add(new THREE.ConeGeometry(0.8, 0.45, 28), CREAM, { at: [0, 0.12, 0], finish: 'fabric' });
      for (let k = 0; k < 4; k++) m.add(new THREE.CylinderGeometry(0.03, 0.03, 0.75, 6), BRASS, { ...GOLD, at: [Math.cos(k * 1.57) * 0.58, -0.3, Math.sin(k * 1.57) * 0.58] });
      return m;
    });
    const a = (i / 12) * TAU;
    car.position.set(Math.cos(a) * R, Math.sin(a) * R, 0);
    spin.add(car);
    return car;
  });
  group.add(spin);
  return { group, spin, cars };
}

function pumpkin(): THREE.Mesh {
  return cachedModel('fair-pumpkin', () => {
    const g = new THREE.SphereGeometry(0.45, 80, 40);
    const p = g.getAttribute('position');
    for (let i = 0; i < p.count; i++) {
      const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)];
      const k = 1 - 0.14 * (1 - Math.abs(Math.sin(Math.atan2(z, x) * 5))) ** 2;
      p.setXYZ(i, x * k, y * 0.78 - 0.12 * Math.exp(-(x * x + z * z) * 40) * Math.sign(y), z * k);
    }
    g.computeVertexNormals();
    return new Model()
      .add(g, 0xe8701a, { at: [0, 0.33, 0], roughness: 0.4, paint: (c, x, _y, z) => toward(c, 0xa83c10, (1 - Math.abs(Math.sin(Math.atan2(z, x) * 5))) ** 2 * 0.7) })
      .add(tube([[0, 0.6, 0], [0.02, 0.75, 0], [0.12, 0.84, 0.03]], 0.05, 12, 8), 0x5a7a3a, { finish: 'wood' });
  });
}

function hay(): THREE.Mesh {
  return cachedModel('fair-hay', () => {
    const m = new Model().add(new THREE.BoxGeometry(1.4, 0.75, 0.85), 0xe0b048, { at: [0, 0.38, 0], finish: 'fur' });
    for (const x of [-0.38, 0.38]) m.add(new THREE.BoxGeometry(0.05, 0.79, 0.89), 0x9a5a2a, { at: [x, 0.38, 0], finish: 'fabric' });
    return m;
  });
}

export function buildFair(scene: THREE.Scene, wallZ: number): (t: number) => void {
  stage(scene, { sky: [0x3f7fd0, 0xffc890], clouds: 1, sun: [-10, 11, 13], sunColor: 0xffd8a0, sunPower: 3.1, fog: [0xf2c49c, 34, 120], shadow: 19 });
  scene.add(
    cachedModel('fair-ground', () => {
      const m = new Model();
      m.add(land(130, 100, 120, (x, z) => -0.03 + smooth(Math.hypot(x, z + 2), 24, 60) * (2 + rolling(x * 0.07, z * 0.07) * 9), [0, -34]), 0x5a9a3c, {
        finish: 'foliage',
        paint: (c, x, _y, z) => {
          toward(c, 0x9ac04a, rolling(x * 0.35, z * 0.35, 1) * 0.6);
          // Trodden earth down the alley.
          const worn = 1 - smooth(Math.abs(x) + rolling(x, z, 4) * 2.4, 8, 10.5);
          toward(c, 0xc89a62, z > wallZ - 1 && z < 6 ? worn * 0.92 : 0);
        },
      });
      // Shooting deck and the rail in front of it.
      for (let i = 0; i < 9; i++) m.add(new THREE.BoxGeometry(14.4, 0.1, 0.44), i % 3 ? 0xb07a48 : 0x966238, { at: [0, 0, 2.2 + i * 0.46], finish: 'wood', grain: 'x' });
      m.add(new THREE.BoxGeometry(14.4, 0.12, 0.42), 0x9a5a30, { at: [0, 0.78, 2.1], finish: 'wood', grain: 'x' });
      m.add(new THREE.BoxGeometry(14.4, 0.06, 0.06), BRASS, { ...GOLD, at: [0, 0.8, 1.88] });
      for (let i = 0; i < 9; i++) m.add(lathe([[0.1, 0], [0.12, 0.1], [0.07, 0.25], [0.11, 0.5], [0.1, 0.75]], 16), CREAM, { at: [-7 + i * 1.75, 0, 2.1], roughness: 0.4 });
      // Poles, pennants and bulbs strung to the theatre.
      for (const s of [-1, 1]) {
        const pole: [number, number, number] = [s * 14.5, 7, -2];
        m.add(new THREE.CylinderGeometry(0.1, 0.14, 7.4, 14), CREAM, { at: [pole[0], 3.6, pole[2]], paint: (c, x, y, z) => toward(c, RED, Math.sin(y * 4 + Math.atan2(z, x)) > 0 ? 1 : 0) });
        m.add(new THREE.SphereGeometry(0.24, 18, 12), BRASS, { ...GOLD, at: [pole[0], 7.4, pole[2]] });
        bunting(m, [s * 12.5, 8.5, wallZ + 0.6], pole, 1.1, [RED, 0xffc02e, 0x1f6fa8, CREAM, 0x2f9a60], 0.5);
        bulbs(m, [s * 12.5, 7.6, wallZ + 0.8], [pole[0], 6.4, pole[2]], 1.3, 12, [0xffd27a]);
      }
      return m;
    }),
    theatre(wallZ),
  );
  const rows = flats(wallZ);
  scene.add(...rows);

  const tents: Spot[][] = [[], [], []];
  [[-18.5, -13, 1.1], [18.5, -14, 1.15], [-26, -20, 1.3], [27, -21, 1.35], [22, -34, 1.5], [-10, -34, 1.5], [6, -40, 1.7]].forEach(([x, z, s], i) => tents[i % 3].push({ at: [x, 0, z], s }));
  tents.forEach((t, k) => scene.add(scatter(tentModel(k), t)));
  const big = wheel();
  big.group.position.set(-17.5, 0, -30);
  big.group.rotation.y = 0.25;
  scene.add(big.group);

  const trees: Spot[] = [];
  for (let i = 0; i < 46; i++) {
    const x = -52 + (i % 23) * 4.7 + hash(i) * 2.5;
    trees.push({ at: [x, 0.4, -46 - Math.floor(i / 23) * 7 - hash(i * 3) * 4], s: 1.6 + hash(i * 5) * 1.2, ry: i });
  }
  scene.add(scatter(leafy(2, 0xc8641e, 0xffb83a), trees.filter((_, i) => i % 3 === 0)), scatter(leafy(4, 0x4f8f38, 0xb8d850), trees.filter((_, i) => i % 3 !== 0)));

  const tufts: Spot[] = [];
  for (let i = 0; i < 420; i++) {
    const s = i % 2 ? 1 : -1;
    tufts.push({ at: [s * (8.8 + hash(i) * 10), -0.03, 7 - hash(i * 3) * 17], s: 0.7 + hash(i * 7) * 0.6, ry: i });
  }
  scene.add(scatter(tuft(0x5a9a3c, 0xc8d860, 0.4), tufts, false));
  scene.add(scatter(hay(), [{ at: [-8.4, 0, 3.6], ry: 0.2 }, { at: [8.4, 0, 3.6], ry: -0.2 }, { at: [-8.5, 0, 1.6], ry: -0.4 }, { at: [8.6, 0, 1.7], ry: 0.5 }, { at: [-8.4, 0.75, 2.7], ry: 0.7 }, { at: [8.5, 0.75, 2.7], ry: -0.6 }]));
  scene.add(scatter(pumpkin(), [{ at: [-7.4, 0, 1], s: 1.2 }, { at: [-8.2, 0, 0.3], s: 0.85 }, { at: [7.4, 0, 0.9], s: 1.15 }, { at: [8.3, 0, 0.4], s: 0.9 }, { at: [-10.7, 0, -8.3], s: 1.4 }, { at: [10.8, 0, -8.2], s: 1.3 }, { at: [9.9, 0, -7.6], s: 0.8 }]));
  const crowd = new Crowd(
    Array.from({ length: 36 }, (_, i) => {
      const s = i % 2 ? 1 : -1;
      const row = Math.floor(i / 2) % 3;
      return { at: [s * (9.3 + row * 1.15 + hash(i) * 0.4), 0, -6.6 + Math.floor(i / 6) * 1.35 + hash(i * 3) * 0.5] as const, s: 1.25 + hash(i * 5) * 0.2, ry: -s * 1.3 };
    }),
  );
  scene.add(crowd.group);
  return (t) => {
    crowd.update(t, 0.35);
    rows.forEach((r, i) => r.position.set(Math.sin(t * (0.7 + i * 0.15) + i * 2) * [0.16, 0.1, 0.3][i], Math.sin(t * (1.1 - i * 0.2) + i) * 0.05, 0));
    big.spin.rotation.z = t * 0.12;
    for (const c of big.cars) c.rotation.z = -t * 0.12;
  };
}

/** Painted wooden medallion, one design per lane. Its rim is the hit circle. */
export function medallion(lane: number, r: number): THREE.Mesh {
  return cachedModel(`medallion:${lane}`, () => {
    const m = new Model();
    const disc = (radius: number, z: number, color: number, o = {}) => {
      const g = lathe([[radius, -0.03], [radius, 0.02], [radius - 0.03 * r, 0.04], [0, 0.04]], 56);
      g.rotateX(Math.PI / 2);
      m.add(g, color, { at: [0, 0, z], roughness: 0.35, ...o });
    };
    const ring = (a: number, b: number, z: number, color: number, o = {}) => m.add(band(a, b, 0, 56), color, { at: [0, 0, z], rot: [Math.PI / 2, 0, 0], roughness: 0.35, ...o });
    if (lane === 0) {
      // Sunflower.
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * TAU;
        m.add(new THREE.SphereGeometry(1, 20, 12), i % 2 ? 0xffc21f : 0xf09a10, { at: [Math.cos(a) * r * 0.73, Math.sin(a) * r * 0.73, i % 2 ? 0.02 : -0.03], rot: [0, 0, a], scale: [r * 0.27, r * 0.15, 0.06] });
      }
      disc(r * 0.62, 0.02, 0x7a3f1a);
      for (let i = 0; i < 46; i++) m.add(new THREE.SphereGeometry(r * 0.035, 8, 6), 0x4a2410, { at: [Math.cos(i * 2.4) * r * 0.082 * Math.sqrt(i), Math.sin(i * 2.4) * r * 0.082 * Math.sqrt(i), 0.06] });
    } else if (lane === 1) {
      // Night plate with a cream star.
      disc(r, -0.02, 0x1f4f9a);
      ring(r * 0.86, r * 0.97, 0.03, BRASS, GOLD);
      m.add(new THREE.ExtrudeGeometry(starShape(r * 0.78, 0.55), { depth: 0.04, bevelEnabled: true, bevelSize: 0.02, bevelThickness: 0.02, bevelSegments: 2 }), CREAM, { at: [0, 0, 0.02], roughness: 0.35 });
    } else {
      // Ruby with a gilded sunburst rim.
      for (let i = 0; i < 12; i++) m.add(cutout([[-r * 0.16, r * 0.68], [r * 0.16, r * 0.68], [0, r]], 0.05, 0.012), BRASS, { ...GOLD, rot: [0, 0, (i / 12) * TAU] });
      disc(r * 0.78, 0.02, 0xc81f3a, { roughness: 0.15 });
      ring(r * 0.6, r * 0.68, 0.07, BRASS, GOLD);
    }
    // The heart carries one gold pip per point.
    disc(r * 0.34, 0.07, lane === 2 ? CREAM : RED);
    for (let i = 0; i <= lane; i++) {
      const a = (i / (lane + 1)) * TAU + Math.PI / 2;
      const d = lane ? r * 0.16 : 0;
      m.add(new THREE.SphereGeometry(r * 0.085, 16, 10), BRASS, { ...GOLD, at: [Math.cos(a) * d, Math.sin(a) * d, 0.115] });
    }
    m.add(new THREE.CylinderGeometry(0.05, 0.05, 0.34, 12), BRASS, { ...GOLD, at: [0, -r - 0.08, -0.04] });
    return m.add(new THREE.BoxGeometry(0.34, 0.12, 0.2), 0x5a2a1c, { at: [0, -r - 0.17, -0.04], finish: 'wood' });
  });
}

/** Clockwork songbird, facing +x. Wings are separate so they can flap. */
export function goldenBird(r: number): THREE.Group {
  const g = new THREE.Group();
  g.add(
    cachedModel('golden-bird', () => {
      const m = new Model();
      const body = blend(0.12, ellipsoid([0, 0, 0], [r * 0.95, r * 0.72, r * 0.66]), ball(r * 0.68, r * 0.45, 0, r * 0.48), limb([-r * 0.7, 0, 0], [-r * 1.6, r * 0.25, 0], r * 0.3, r * 0.1));
      m.sculpt(body, 0xffc53d, { cell: 0.035, min: [-r * 1.9, -r, -r], max: [r * 1.4, r * 1.2, r], ...GOLD, paint: (c, x, y) => toward(c, 0xff8a2a, smooth(-y - x * 0.4, -0.1, 0.4) * 0.6) });
      m.add(new THREE.ConeGeometry(0.1, 0.32, 16), 0xf2582a, { at: [r * 1.28, r * 0.42, 0], rot: [0, 0, -Math.PI / 2], roughness: 0.3 });
      for (const z of [-1, 1]) {
        m.add(new THREE.SphereGeometry(0.085, 16, 12), 0xffffff, { at: [r * 0.88, r * 0.56, z * r * 0.38], roughness: 0.1 });
        m.add(new THREE.SphereGeometry(0.05, 12, 10), 0x1a1220, { at: [r * 0.94, r * 0.57, z * r * 0.48], roughness: 0.05 });
      }
      for (let i = 0; i < 3; i++) m.add(new THREE.SphereGeometry(0.1, 14, 10), 0xe83a4a, { at: [r * (0.62 - i * 0.16), r * (0.98 - i * 0.03), 0], scale: [0.5, 1.6, 0.4], rot: [0, 0, 0.5 + i * 0.35], roughness: 0.25 });
      return m;
    }),
  );
  for (const s of [-1, 1]) {
    const wing = cachedModel(`golden-wing:${s}`, () => {
      const m = new Model();
      for (let i = 0; i < 6; i++) m.add(new THREE.SphereGeometry(1, 20, 12), i % 2 ? 0xffe08a : 0xffb52a, { ...GOLD, at: [0.12 - i * 0.1, 0, s * (0.26 + (i < 3 ? i * 0.09 : 0.24 - (i - 3) * 0.05))], rot: [0, s * (0.15 + i * 0.13), 0], scale: [0.11, 0.03, 0.4 - Math.abs(i - 2) * 0.03] });
      return m;
    });
    wing.position.set(-0.05, 0.1, s * r * 0.55);
    wing.name = 'wing';
    wing.userData.side = s;
    g.add(wing);
  }
  return g;
}

export interface Bow {
  group: THREE.Group;
  /** Pulls the string back by `d` and shows a nocked arrow when loaded. */
  draw(d: number, loaded: boolean): void;
}

/** Recurve bow standing in the YZ plane, firing toward +z. */
export function recurve(color: number): Bow {
  const group = new THREE.Group();
  group.add(
    cachedModel(`recurve:${color}`, () => {
      const m = new Model();
      for (const s of [-1, 1]) {
        m.add(tube([[0, 0, 0.42], [0, 0.2 * s, 0.42], [0, 0.42 * s, 0.26], [0, 0.6 * s, 0.02], [0, 0.72 * s, 0.03], [0, 0.78 * s, 0.13]], 0.042, 40, 10), 0x8a4a22, { finish: 'wood' });
        for (const [y, z] of [[0.2, 0.42], [0.5, 0.17]]) m.add(new THREE.TorusGeometry(0.047, 0.018, 8, 20), BRASS, { ...GOLD, at: [0, y * s, z], rot: [Math.PI / 2 + 0.3 * s, 0, 0] });
        m.add(new THREE.SphereGeometry(0.05, 14, 10), BRASS, { ...GOLD, at: [0, 0.79 * s, 0.15] });
      }
      return m.add(new THREE.CapsuleGeometry(0.06, 0.2, 6, 16), color, { at: [0, 0, 0.42], finish: 'fabric' });
    }),
  );
  const cord = toon(0xfff4dc);
  const halves = [1, -1].map((s) => {
    const h = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 1, 6), cord);
    group.add(h);
    return { h, s };
  });
  const nocked = arrow(color);
  nocked.rotation.y = Math.PI;
  group.add(nocked);
  const [tip, nock, mid] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  return {
    group,
    draw(d, loaded) {
      nock.set(0, 0, 0.02 - d);
      for (const { h, s } of halves) {
        tip.set(0, 0.7 * s, 0.03);
        h.position.copy(mid.addVectors(tip, nock).multiplyScalar(0.5));
        h.scale.y = tip.distanceTo(nock);
        h.quaternion.setFromUnitVectors(THREE.Object3D.DEFAULT_UP, tip.clone().sub(nock).normalize());
      }
      nocked.visible = loaded;
      nocked.position.set(0, 0, nock.z + 0.46);
    },
  };
}

/** Arrow about 0.9 long with its tip toward -z and fletching in the archer's color. */
export function arrow(color: number): THREE.Mesh {
  return cachedModel(`arrow:${color}`, () => {
    const m = new Model();
    m.add(new THREE.CylinderGeometry(0.022, 0.022, 0.9, 10), 0xd8a868, { rot: [Math.PI / 2, 0, 0], finish: 'wood' });
    m.add(new THREE.ConeGeometry(0.06, 0.2, 4), 0xc8d0e4, { at: [0, 0, -0.52], rot: [-Math.PI / 2, 0, 0], finish: 'metal' });
    for (let i = 0; i < 3; i++) m.add(cutout([[0.02, -0.12], [0.13, -0.16], [0.13, 0.02], [0.02, 0.12]], 0.008, 0.004), color, { at: [0, 0, 0.34], rot: [Math.PI / 2, (i / 3) * TAU, 0], roughness: 0.6 });
    return m.add(new THREE.TorusGeometry(0.026, 0.012, 6, 14), BRASS, { ...GOLD, at: [0, 0, 0.2] });
  });
}
