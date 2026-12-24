import * as THREE from 'three';
import { Model } from '../render/model';
import { ball, blend, ellipsoid, limb, type Sdf, type V3 } from '../render/sculpt';
import { seeded } from './decor';
import { aim, displace, fbm, noise, ReefMaterial, reefInstances, revolve, sheet, smooth, tube } from './reefKit';

/*
 * Everything that grows (or lies about) on Bubble Reef. Each kind is modeled
 * once or twice in near-white, shaded from dark roots to pale tips, then
 * instanced in whatever color the garden calls for.
 */

type Paint = (c: THREE.Color, x: number, y: number, z: number) => void;

/** Roots in shade, tips paler than the coral itself (values above 1 lighten the instance color). */
const growth = (height: number, tip = 1.5): Paint => (c, x, y, z) => {
  const k = y / height;
  c.multiplyScalar(0.42 + 0.58 * smooth(-0.05, 0.55, k) + (tip - 1) * smooth(0.7, 1, k) + noise(x * 5, y * 5, z * 5) * 0.06);
};

function staghorn(seed: number): Model {
  const rand = seeded(seed);
  const arms: Sdf[] = [];
  const grow = (from: V3, dir: THREE.Vector3, len: number, r: number, depth: number) => {
    const to: V3 = [from[0] + dir.x * len, from[1] + dir.y * len, from[2] + dir.z * len];
    arms.push(limb(from, to, r, r * 0.74));
    if (depth === 0) return;
    const n = depth === 2 ? 3 : 2;
    const spin = rand() * 6;
    for (let i = 0; i < n; i++) {
      const a = spin + (i / n) * Math.PI * 2;
      const d = dir.clone().multiplyScalar(0.9).add(new THREE.Vector3(Math.cos(a) * 0.75, 0.45, Math.sin(a) * 0.75)).normalize();
      grow(to, d, len * (0.72 + rand() * 0.25), r * 0.76, depth - 1);
    }
  };
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + rand();
    grow([0, 0, 0], new THREE.Vector3(Math.cos(a) * 0.65, 1, Math.sin(a) * 0.65).normalize(), 0.42, 0.13, 2);
  }
  return new Model().sculpt(blend(0.07, ...arms), 0xffffff, { cell: 0.085, min: [-1.3, -0.1, -1.3], max: [1.3, 1.6, 1.3], finish: 'earth', roughness: 0.62, paint: growth(1.25, 1.8) });
}

/** Stubby fingers crowding up from one foot. */
function fingers(seed: number): Model {
  const rand = seeded(seed);
  const parts: Sdf[] = [ellipsoid([0, 0.08, 0], [0.55, 0.2, 0.5])];
  for (let i = 0; i < 13; i++) {
    const a = i * 2.4;
    const r = 0.13 * Math.sqrt(i);
    const h = 0.95 - r * 1.1 + rand() * 0.3;
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r;
    parts.push(limb([x, 0, z], [x * 1.75, h, z * 1.75], 0.1, 0.125));
  }
  return new Model().sculpt(blend(0.06, ...parts), 0xffffff, { cell: 0.115, min: [-1.1, -0.1, -1.1], max: [1.1, 1.45, 1.1], finish: 'earth', roughness: 0.6, paint: growth(1.1, 1.55) });
}

/** Boulder of winding ridges. */
function brain(seed: number): Model {
  const m = new Model();
  const maze = (x: number, y: number, z: number) => {
    const w = 8.2;
    const [a, b, c] = [x * w + noise(x * 3, y * 3, z * 3 + seed) * 1.6, y * w + seed, z * w + noise(z * 3, x * 3, seed) * 1.6];
    return Math.sin(a) * Math.cos(b) + Math.sin(b) * Math.cos(c) + Math.sin(c) * Math.cos(a);
  };
  const ridge = (x: number, y: number, z: number) => 1 - smooth(0, 0.5, Math.abs(maze(x, y, z)));
  const geo = revolve(76, 25, (t, v) => {
    const p = v * Math.PI * 0.62;
    const [nx, ny, nz] = [Math.sin(p) * Math.sin(t), Math.cos(p), Math.sin(p) * Math.cos(t)];
    const r = 0.95 * (1 + fbm(nx * 1.4 + seed, ny * 1.4, nz * 1.4) * 0.14) - ridge(nx, ny, nz) * 0.055;
    return [Math.sin(p) * r, Math.cos(p) * r * 0.78 + 0.08];
  }, true);
  m.add(geo, 0xffffff, {
    roughness: 0.55,
    paint: (c, x, y, z) => {
      const l = Math.hypot(x, (y - 0.08) / 0.78, z) || 1;
      c.multiplyScalar((1.2 - ridge(x / l, (y - 0.08) / 0.78 / l, z / l) * 0.75) * (0.5 + 0.5 * smooth(-0.1, 0.5, y)));
    },
  });
  return m;
}

/** Tiers of broad flat plates, like a cake stand. */
function table(seed: number): Model {
  const m = new Model();
  const rand = seeded(seed);
  for (let i = 0; i < 3; i++) {
    const R = [1.15, 0.85, 0.55][i] * (0.9 + rand() * 0.2);
    const y = 0.42 + i * 0.36;
    const at: V3 = [(rand() - 0.5) * 0.5, y, (rand() - 0.5) * 0.5];
    const s = rand() * 9;
    const plate = revolve(36, 8, (t, v) => {
      // Down the underside and back over the top.
      const k = v < 0.5 ? v * 2 : 2 - v * 2;
      const edge = R * (1 + noise(Math.cos(t) * 2.2 + s, Math.sin(t) * 2.2, i) * 0.2 + Math.cos(t * 13) * 0.02);
      const lift = k * k * 0.13 + noise(Math.cos(t) * k * 6 + s, Math.sin(t) * k * 6, 3) * 0.025;
      return [edge * Math.max(k, 0.001), v < 0.5 ? lift - 0.12 * (1 - k) - 0.05 : lift];
    });
    m.add(plate, 0xffffff, { at, finish: 'earth', roughness: 0.65, paint: (c, x, py, z) => void c.multiplyScalar(0.7 + 0.85 * smooth(0.6, 1, Math.hypot(x, z) / R) + (py < -0.03 ? -0.3 : 0)) });
    m.add(tube([[at[0] * 0.3, -0.05, at[2] * 0.3], [at[0], y - 0.08, at[2]]], (t) => 0.2 - t * 0.06, 9, 4), 0x9a9a9a, { finish: 'earth' });
  }
  return m;
}

/** Sea fan: one flat, finely forked spray. */
function fan(seed: number): Model {
  const m = new Model();
  const rand = seeded(seed);
  const paint: Paint = (c, _x, y) => void c.multiplyScalar(0.55 + 0.75 * smooth(0, 1.7, y));
  const grow = (x: number, y: number, a: number, len: number, r: number, depth: number) => {
    const bend = (rand() - 0.5) * 0.3;
    const mx = x + Math.sin(a) * len * 0.5;
    const my = y + Math.cos(a) * len * 0.5;
    const nx = mx + Math.sin(a + bend) * len * 0.5;
    const ny = my + Math.cos(a + bend) * len * 0.5;
    const bow = (px: number, py: number) => (px * px + py * py * 0.3) * 0.1;
    m.add(tube([[x, y, bow(x, y)], [mx, my, bow(mx, my)], [nx, ny, bow(nx, ny)]], (t) => r * (1 - t * 0.25), 3, 2), 0xffffff, { roughness: 0.6, paint });
    if (depth === 0) return;
    const w = 0.24 + 0.05 * depth;
    grow(nx, ny, a + bend - w * (0.7 + rand() * 0.6), len * 0.84, r * 0.8, depth - 1);
    grow(nx, ny, a + bend + w * (0.7 + rand() * 0.6), len * 0.84, r * 0.8, depth - 1);
  };
  for (const a of [-0.62, 0, 0.62]) grow(0, 0, a, 0.42, 0.06, 4);
  return m;
}

/** Cluster of open pipes. */
function pipes(seed: number): Model {
  const m = new Model();
  const rand = seeded(seed);
  for (let i = 0; i < 7; i++) {
    const a = i * 2.4 + seed;
    const d = 0.17 * Math.sqrt(i) * 1.25;
    const h = 1.35 - d * 1.2 + rand() * 0.45;
    const R = 0.17 + rand() * 0.05;
    const s = rand() * 9;
    const pipe = revolve(14, 12, (t, v) => {
      const k = Math.min(1, v / 0.78);
      const wall = R * (0.72 + 0.34 * k + 0.05 * Math.sin(k * 17 + s) + noise(Math.cos(t) * 2 + s, k * 4, Math.sin(t) * 2) * 0.08);
      if (v <= 0.78) return [wall, k * h];
      const j = (v - 0.78) / 0.22;
      return [wall * (1 - 0.36 * smooth(0, 0.6, j)), h + Math.sin(Math.min(1, j * 2) * Math.PI) * 0.035 - Math.max(0, j - 0.4) * 0.5];
    });
    const at: V3 = [Math.cos(a) * d, 0, Math.sin(a) * d];
    const rot: V3 = [Math.sin(a) * d * 0.7, 0, -Math.cos(a) * d * 0.7];
    m.add(pipe, 0xffffff, { at, rot, finish: 'earth', roughness: 0.7, paint: (c, x, y, z) => void c.multiplyScalar(0.45 + 0.65 * smooth(0, h, y) + (y > h * 0.98 ? 0.4 : 0) - (Math.hypot(x, z) < R * 0.72 && y > h * 0.5 ? 0.55 : 0)) });
    const lean = new THREE.Vector3(0, h - 0.18, 0).applyEuler(new THREE.Euler(...rot));
    m.add(new THREE.CircleGeometry(R * 0.8, 14), 0x1c1020, { at: [at[0] + lean.x, lean.y, at[2] + lean.z], rot: [-Math.PI / 2, 0, 0], roughness: 1 });
  }
  return m;
}

/** Big ribbed barrel sponge. */
function barrel(): Model {
  const m = new Model();
  const f = (t: number, v: number): readonly [number, number] => {
    const k = Math.min(1, v / 0.72);
    const rib = 1 + 0.07 * Math.cos(t * 15 + Math.sin(k * 4)) * smooth(0, 0.2, k);
    const wall = (0.5 + 0.34 * Math.sin(k * 2.3)) * rib;
    if (v <= 0.72) return [wall, k * 1.35];
    const j = (v - 0.72) / 0.28;
    return [wall * (1 - 0.32 * smooth(0, 0.5, j)), 1.35 + Math.sin(Math.min(1, j * 1.6) * Math.PI) * 0.06 - Math.max(0, j - 0.4) * 1.1];
  };
  m.add(revolve(75, 16, f), 0xffffff, { finish: 'earth', roughness: 0.75, paint: (c, x, y, z) => void c.multiplyScalar(0.5 + 0.65 * smooth(0, 1.4, y) + 0.12 * Math.cos(Math.atan2(x, z) * 15 + Math.sin((y / 1.35) * 4)) - (Math.hypot(x, z) < 0.45 ? 0.6 : 0)) });
  m.add(new THREE.CircleGeometry(0.5, 24), 0x1c1020, { at: [0, 0.8, 0], rot: [-Math.PI / 2, 0, 0], roughness: 1 });
  return m;
}

/** Ruffled leaves wrapped round each other. */
function lettuce(seed: number): Model {
  const m = new Model();
  for (let i = 0; i < 4; i++) {
    const R = 0.35 + i * 0.24;
    const h = 0.85 - i * 0.14;
    const leaf = revolve(52, 5, (t, v) => {
      const ruffle = Math.sin(t * (7 + i * 2) + seed + i * 2) + 0.5 * Math.sin(t * (13 + i) + seed * 2);
      return [0.12 + (R + ruffle * 0.085 * v) * v ** 0.8, h * v ** 1.6 + ruffle * 0.05 * v * v];
    });
    m.add(leaf, 0xffffff, { finish: 'earth', roughness: 0.55, paint: (c, x, y, z) => void c.multiplyScalar(0.45 + 0.6 * smooth(0.1, h * 0.85, y) + 0.6 * smooth(R * 0.95, R * 1.2, Math.hypot(x, z))) });
  }
  return m;
}

/** Leather coral: a fluted cap on a thick stalk. */
function leather(): Model {
  const m = new Model();
  const cap = revolve(56, 14, (t, v) => {
    const wave = Math.sin(t * 7) * 0.6 + Math.sin(t * 11 + 1) * 0.4;
    if (v < 0.35) return [0.17 + 0.05 * (1 - v / 0.35), (v / 0.35) * 0.62];
    const j = (v - 0.35) / 0.65;
    if (j < 0.55) return [0.17 + 0.66 * (j / 0.55) * (1 + wave * 0.09 * (j / 0.55)), 0.62 + 0.18 * (j / 0.55) + wave * 0.11 * (j / 0.55) ** 2];
    const k = 1 - (j - 0.55) / 0.45;
    return [0.84 * k * (1 + wave * 0.09 * k), 0.8 + 0.09 * Math.sin((1 - k) * Math.PI) + wave * 0.11 * k * k];
  });
  m.add(cap, 0xffffff, { finish: 'fur', roughness: 0.7, paint: (c, x, y, z) => void c.multiplyScalar(y < 0.6 ? 0.65 : 0.85 + 0.5 * smooth(0.45, 0.85, Math.hypot(x, z))) });
  return m;
}

/** Sea anemone: a plump foot crowned with waving, bulb-tipped arms. */
function anemone(seed: number): Model {
  const m = new Model();
  const rand = seeded(seed);
  m.add(revolve(26, 10, (t, v) => [(0.4 - 0.1 * Math.sin(v * 3)) * (v > 0.85 ? 1 - (v - 0.85) * 5 : 1) * (1 + 0.03 * Math.cos(t * 12)), v * 0.42]), 0x9c7f90, { roughness: 0.4 });
  for (let i = 0; i < 30; i++) {
    const r = Math.sqrt((i + 0.5) / 30);
    const a = i * 2.39996;
    const lean = r * 0.95;
    const len = 0.5 + rand() * 0.2;
    const [cx, cz] = [Math.cos(a), Math.sin(a)];
    const p0: V3 = [cx * r * 0.29, 0.36, cz * r * 0.29];
    const p1: V3 = [p0[0] + cx * lean * len * 0.45, 0.36 + len * 0.55, p0[2] + cz * lean * len * 0.45];
    const p2: V3 = [p1[0] + cx * lean * len * 0.6, 0.36 + len * (1.1 - lean * 0.35), p1[2] + cz * lean * len * 0.6];
    m.add(tube([p0, p1, p2], (t) => 0.04 - 0.014 * Math.sin(t * 2.4) + (t > 0.85 ? 0.02 : 0), 4, 4), 0xffffff, { roughness: 0.3, glow: 0.12, paint: (c, _x, y) => void c.multiplyScalar(0.6 + 1.1 * smooth(0.4, 0.95, y)) });
  }
  return m;
}

function urchin(): Model {
  const m = new Model();
  m.add(new THREE.SphereGeometry(0.27, 24, 16), 0x3a1a5c, { at: [0, 0.2, 0], scale: [1, 0.8, 1], roughness: 0.4 });
  const n = new THREE.Vector3();
  for (let i = 0; i < 90; i++) {
    const y = 1 - (i / 89) * 1.35;
    const r = Math.sqrt(Math.max(0, 1 - y * y));
    n.set(Math.cos(i * 2.39996) * r, y, Math.sin(i * 2.39996) * r);
    const len = 0.34 + ((i * 7) % 5) * 0.045;
    const spine = new THREE.ConeGeometry(0.017, len, 5, 1, true);
    spine.translate(0, len / 2 + 0.2, 0);
    m.add(spine, 0x6b2fa8, { at: [0, 0.2, 0], rot: aim(n, [0, 1, 0]), roughness: 0.25, paint: (c, _x, py) => void c.multiplyScalar(0.7 + 1.5 * smooth(0.3, 0.6, py)) });
  }
  return m;
}

/** Tuft of eelgrass: curved, tapering blades. */
function eelgrass(seed: number): Model {
  const m = new Model();
  const rand = seeded(seed);
  for (let i = 0; i < 11; i++) {
    const a = i * 2.4 + rand();
    const r = 0.05 * Math.sqrt(i) * 1.6;
    const h = 0.6 + rand() * 0.6;
    const out = 0.12 + rand() * 0.25;
    const w = 0.042;
    const blade = sheet(2, 4, (u, v) => {
      const s = (u - 0.5) * 2 * w * (1 - v ** 3) * (0.8 + 0.4 * Math.sin(v * 3));
      const d = r + out * v * v;
      return [Math.cos(a) * d - Math.sin(a) * s, h * v, Math.sin(a) * d + Math.cos(a) * s];
    });
    m.add(blade, 0xffffff, { finish: 'plain', roughness: 0.45, glow: 0.06, paint: (c, _x, y) => void c.multiplyScalar(0.4 + 0.95 * smooth(0, 0.95, y)) });
  }
  return m;
}

/** Height a kelp plant is modeled at. */
export const KELP_HEIGHT = 6;

/** Giant kelp: a rope-like stem, float bladders and long rippled blades. */
function kelp(seed: number): Model {
  const m = new Model();
  const rand = seeded(seed);
  const H = KELP_HEIGHT;
  const stem = (y: number): V3 => [Math.sin(y * 0.9 + seed) * 0.16 * Math.min(1, y), y, Math.cos(y * 0.7 + seed * 2) * 0.16 * Math.min(1, y)];
  const pts = Array.from({ length: 9 }, (_, i) => stem((i / 8) * H));
  m.add(tube(pts, (t) => 0.065 - 0.04 * t, 5, 14), 0x5d7a1c, { roughness: 0.5 });
  // Holdfast: roots gripping the rock.
  for (let i = 0; i < 6; i++) {
    const a = i * 1.05 + rand();
    m.add(tube([[0, 0.25, 0], [Math.cos(a) * 0.16, 0.08, Math.sin(a) * 0.16], [Math.cos(a) * 0.36, -0.05, Math.sin(a) * 0.36]], () => 0.035, 5, 4), 0x5a5320, { finish: 'earth' });
  }
  const n = 21;
  for (let i = 0; i < n; i++) {
    const k = i / (n - 1);
    const y = 0.5 + k * (H - 0.55);
    const a = i * 2.4 + rand() * 0.6;
    const [sx, , sz] = stem(y);
    const len = (1.15 + rand() * 0.45) * (1 - 0.45 * k * k);
    const w = 0.15 + rand() * 0.04;
    const ph = rand() * 6;
    m.add(new THREE.OctahedronGeometry(1, 1), 0xc3b63a, { at: [sx + Math.cos(a) * 0.12, y, sz + Math.sin(a) * 0.12], scale: [0.06, 0.09, 0.06], roughness: 0.2 });
    const rise = 0.35 + rand() * 0.5;
    const blade = sheet(2, 7, (u, v) => {
      const s = (u - 0.5) * 2;
      const wide = w * Math.sin(Math.min(1, v * 1.1 + 0.12) * Math.PI * 0.92) ** 0.6 * (v > 0.98 ? 0.1 : 1);
      const d = 0.14 + len * v;
      const lift = rise * Math.sin(v * 2.2) * len * 0.6 + Math.sin(v * 13 + ph) * 0.045 * Math.abs(s) + s * s * 0.03;
      return [sx + Math.cos(a) * d - Math.sin(a) * s * wide, y + lift, sz + Math.sin(a) * d + Math.cos(a) * s * wide];
    });
    const base = 0x6f9a1e;
    m.add(blade, base, { finish: 'plain', roughness: 0.38, glow: 0.1, paint: (c, x, by, z) => void c.lerp(new THREE.Color(0xc2c63a), 0.15 + 0.6 * smooth(0.5, 1.5, Math.hypot(x - sx, z - sz))).multiplyScalar(0.55 + 0.5 * smooth(0, H * 0.7, by)) });
  }
  return m;
}

/** Whip coral: a spray of long thin wands. */
function whips(seed: number): Model {
  const m = new Model();
  const rand = seeded(seed);
  for (let i = 0; i < 12; i++) {
    const a = i * 2.4;
    const r = 0.06 * Math.sqrt(i);
    const h = 1.1 + rand() * 0.9;
    const o = 0.25 + rand() * 0.4;
    m.add(tube([[Math.cos(a) * r, 0, Math.sin(a) * r], [Math.cos(a) * (r + o * 0.3), h * 0.5, Math.sin(a) * (r + o * 0.3)], [Math.cos(a) * (r + o), h, Math.sin(a) * (r + o)]], (t) => 0.035 - 0.012 * t, 5, 7), 0xffffff, { roughness: 0.5, paint: growth(1.9, 1.5) });
  }
  return m;
}

/** Plump knobbly starfish. */
function starfish(): Model {
  const m = new Model();
  const arms = Array.from({ length: 5 }, (_, i) => {
    const a = (i / 5) * Math.PI * 2;
    return limb([0, 0.05, 0], [Math.cos(a) * 0.33, 0.035, Math.sin(a) * 0.33], 0.105, 0.045);
  });
  m.sculpt(blend(0.06, ...arms), 0xffffff, { cell: 0.062, min: [-0.45, -0.06, -0.45], max: [0.45, 0.2, 0.45], finish: 'earth', paint: (c, x, _y, z) => void c.multiplyScalar(1.1 - 0.4 * smooth(0.05, 0.4, Math.hypot(x, z))) });
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    for (let k = 0; k < 4; k++) {
      const d = 0.02 + k * 0.085;
      m.add(new THREE.IcosahedronGeometry(1, 0), 0xffffff, { at: [Math.cos(a) * d, 0.148 - k * 0.022, Math.sin(a) * d], scale: 0.024 - k * 0.003, paint: (c) => void c.multiplyScalar(1.9) });
    }
  }
  return m;
}

/** Ribbed scallop shell lying on the sand. */
function scallop(): Model {
  const m = new Model();
  const shell = sheet(33, 6, (u, v) => {
    const a = (u - 0.5) * 2.5;
    const rib = Math.cos(u * Math.PI * 22);
    const r = v * 0.34 * (1 + 0.035 * rib * v);
    return [Math.sin(a) * r, 0.02 + Math.sin(v * Math.PI * 0.86) * 0.11 * Math.cos(a * 0.55) + rib * 0.011 * v, Math.cos(a) * r - 0.15];
  });
  m.add(shell, 0xffffff, { roughness: 0.35, paint: (c, x, _y, z) => void c.multiplyScalar(1.15 - 0.35 * Math.abs(Math.sin(Math.hypot(x, z + 0.15) * 38))) });
  m.pair(new THREE.SphereGeometry(0.05, 12, 8), 0xdddddd, { at: [0.045, 0.025, -0.15], scale: [1, 0.5, 0.7], roughness: 0.35 });
  return m;
}

/** Small spiral shell. */
function whelk(): Model {
  const geo = revolve(16, 26, (t, v) => {
    const turn = v * 4.5 + t / (Math.PI * 2);
    const bulge = Math.sin((turn - Math.floor(turn)) * Math.PI) ** 0.5;
    return [0.17 * Math.max(0, v < 0.18 ? v / 0.18 : 1 - (v - 0.18) / 0.82) ** 0.85 * (0.72 + 0.36 * bulge) + 0.002, v * 0.55];
  });
  return new Model().add(geo, 0xffffff, { at: [0, 0.12, 0], rot: [1.35, 0, 0.3], roughness: 0.3, paint: (c, _x, y) => void c.multiplyScalar(0.8 + 0.5 * Math.abs(Math.sin(y * 30))) });
}

function pebble(seed: number): Model {
  const geo = new THREE.IcosahedronGeometry(1, 1);
  const pos = geo.getAttribute('position');
  for (let i = 0; i < pos.count; i++) {
    const k = 1 + noise(pos.getX(i) * 1.3 + seed, pos.getY(i) * 1.3, pos.getZ(i) * 1.3) * 0.24;
    pos.setXYZ(i, pos.getX(i) * k, pos.getY(i) * k * 0.62, pos.getZ(i) * k * 0.86);
  }
  geo.computeVertexNormals();
  return new Model().add(geo, 0xffffff, { finish: 'stone', roughness: 0.7 });
}

// ------------------------------------------------------------------ reef rock

/** Reef rock shapes, about 2 across and 1.6 tall, as fields so corals can be seated on them. */
export const ROCKS: Sdf[] = [
  blend(0.35, ellipsoid([0, 0.35, 0], [1.05, 0.95, 0.85]), ellipsoid([0.55, 0.15, 0.4], [0.6, 0.65, 0.6]), ellipsoid([-0.5, 0.75, -0.1], [0.5, 0.75, 0.5])),
  blend(0.3, ellipsoid([0, 0.2, 0], [1.2, 0.7, 0.9]), ellipsoid([-0.65, 0.35, 0.25], [0.5, 0.6, 0.55]), ellipsoid([0.5, 0.55, -0.25], [0.55, 0.6, 0.5])),
  blend(0.25, limb([0, -0.1, 0], [0.1, 1.15, 0], 0.72, 0.5), ellipsoid([0.1, 1.2, 0], [0.82, 0.32, 0.74]), ellipsoid([-0.5, 0.1, 0.4], [0.55, 0.5, 0.5])),
  blend(0.3, ball(-0.45, 0.2, 0, 0.72), ball(0.45, 0.3, -0.2, 0.7), ball(0.2, 0.05, 0.55, 0.5), ball(-0.1, 0.85, -0.2, 0.45)),
].map((s, i) => displace(s, (x, y, z) => fbm(x * 1.7 + i * 9, y * 2.6, z * 1.7) * 0.17 + noise(x * 5 + i, y * 7, z * 5) * 0.035));

function rock(i: number): Model {
  const moss = new THREE.Color(0xe0508c);
  const teal = new THREE.Color(0x2fb39a);
  const pale = new THREE.Color(0xd8cdf0);
  return new Model().sculpt(ROCKS[i], 0x7a6f96, {
    cell: 0.14, min: [-1.6, -0.55, -1.4], max: [1.6, 1.95, 1.4], finish: 'stone',
    paint: (c, x, y, z) => {
      // Living crust: coralline pinks and algae greens creeping over the tops.
      const p = fbm(x * 2.2 + i * 5, y * 2.2, z * 2.2);
      c.multiplyScalar(0.62 + 0.4 * smooth(-0.2, 1.1, y));
      c.lerp(moss, 0.75 * smooth(0.12, 0.38, p) * smooth(0, 0.6, y));
      c.lerp(teal, 0.7 * smooth(0.12, 0.36, -p) * smooth(0.1, 0.7, y));
      c.lerp(pale, 0.35 * smooth(0.4, 0.75, noise(x * 9, y * 9, z * 9)) * smooth(0.2, 0.9, y));
    },
  });
}

// ------------------------------------------------------------------ planting

export type PlantKind =
  | 'staghorn' | 'fingers' | 'brain' | 'table' | 'fan' | 'pipes' | 'barrel' | 'lettuce' | 'leather' | 'anemone' | 'urchin' | 'whips'
  | 'eelgrass' | 'kelp' | 'starfish' | 'scallop' | 'whelk' | 'pebble' | 'rock0' | 'rock1' | 'rock2' | 'rock3';

interface PlantSpec {
  build: (() => Model)[];
  /** Size at scale 1, for keeping the path in view and plants apart. */
  height: number;
  radius: number;
  sway?: [number, number];
  double?: boolean;
  shadow?: boolean;
}

export const PLANTS: Record<PlantKind, PlantSpec> = {
  staghorn: { build: [() => staghorn(3), () => staghorn(8)], height: 1.3, radius: 0.85 },
  fingers: { build: [() => fingers(5)], height: 1.2, radius: 0.7 },
  brain: { build: [() => brain(2)], height: 0.9, radius: 0.95 },
  table: { build: [() => table(4)], height: 1.35, radius: 1.1 },
  fan: { build: [() => fan(6), () => fan(15)], height: 2, radius: 0.7, sway: [2, 0.12] },
  pipes: { build: [() => pipes(3)], height: 1.7, radius: 0.6, double: true },
  barrel: { build: [barrel], height: 1.4, radius: 0.9, double: true },
  lettuce: { build: [() => lettuce(1)], height: 0.95, radius: 1, double: true },
  leather: { build: [leather], height: 0.95, radius: 0.8 },
  anemone: { build: [() => anemone(2)], height: 1, radius: 0.6, sway: [1, 0.14] },
  urchin: { build: [urchin], height: 0.8, radius: 0.55 },
  whips: { build: [() => whips(4)], height: 2, radius: 0.5, sway: [2, 0.3] },
  eelgrass: { build: [() => eelgrass(1), () => eelgrass(7)], height: 1.1, radius: 0.3, sway: [1.1, 0.2], double: true, shadow: false },
  kelp: { build: [() => kelp(1), () => kelp(4)], height: KELP_HEIGHT, radius: 1.3, sway: [KELP_HEIGHT, 0.95], double: true },
  starfish: { build: [starfish], height: 0.2, radius: 0.4, shadow: false },
  scallop: { build: [scallop], height: 0.15, radius: 0.35, double: true, shadow: false },
  whelk: { build: [whelk], height: 0.3, radius: 0.35 },
  pebble: { build: [() => pebble(1), () => pebble(6)], height: 0.6, radius: 1, shadow: false },
  rock0: { build: [() => rock(0)], height: 1.7, radius: 1.25 },
  rock1: { build: [() => rock(1)], height: 1.3, radius: 1.35 },
  rock2: { build: [() => rock(2)], height: 1.7, radius: 1.1 },
  rock3: { build: [() => rock(3)], height: 1.5, radius: 1.3 },
};

export interface Planted {
  x: number;
  y: number;
  z: number;
  s: number;
  ry: number;
  /** Squash or stretch upward. */
  sy?: number;
  color?: number;
  /** Direction to grow in; straight up if left out. */
  up?: THREE.Vector3;
}

/** Side of the squares instances are grouped into, so off-screen parts of the reef are skipped. */
const PATCH = 18;
const geometry = new Map<string, THREE.BufferGeometry>();

/** Collects plants, then draws each kind with one call per patch of sea floor. */
export class Planter {
  private beds = new Map<string, { kind: PlantKind; variant: number; items: Planted[] }>();
  private count = 0;

  add(kind: PlantKind, item: Planted): void {
    const variant = this.count++ % PLANTS[kind].build.length;
    const key = `${kind}:${variant}:${Math.round(item.x / PATCH)}:${Math.round(item.z / PATCH)}`;
    let bed = this.beds.get(key);
    if (!bed) this.beds.set(key, (bed = { kind, variant, items: [] }));
    bed.items.push(item);
  }

  build(): THREE.Group {
    const out = new THREE.Group();
    const mats = new Map<PlantKind, ReefMaterial>();
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const spin = new THREE.Quaternion();
    const y = new THREE.Vector3(0, 1, 0);
    const p = new THREE.Vector3();
    const sc = new THREE.Vector3();
    const col = new THREE.Color();
    for (const { kind, variant, items } of this.beds.values()) {
      const spec = PLANTS[kind];
      const id = `${kind}:${variant}`;
      let geo = geometry.get(id);
      if (!geo) geometry.set(id, (geo = spec.build[variant]().geometry()));
      let mat = mats.get(kind);
      if (!mat) mats.set(kind, (mat = new ReefMaterial({ kind: spec.sway ? 'sway' : 'still', move: spec.sway, side: spec.double ? THREE.DoubleSide : THREE.FrontSide })));
      const mesh = reefInstances(geo, mat, items.length, spec.shadow ?? true);
      items.forEach((it, i) => {
        q.setFromUnitVectors(y, it.up ?? y).multiply(spin.setFromAxisAngle(y, it.ry));
        mesh.setMatrixAt(i, m.compose(p.set(it.x, it.y, it.z), q, sc.set(it.s, it.s * (it.sy ?? 1), it.s)));
        mesh.setColorAt(i, col.set(it.color ?? 0xffffff));
      });
      out.add(mesh);
    }
    return out;
  }
}
