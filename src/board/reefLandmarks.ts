import * as THREE from 'three';
import { cachedModel, Model } from '../render/model';
import { bevelBox, bevelCylinder } from '../render/refine';
import { blend, block, carve, ellipsoid, limb, ringY, type Sdf, type V3 } from '../render/sculpt';
import { toon } from '../render/toon';
import { glowSprite, textTexture } from './decor';
import { aim, bead, displace, fbm, noise, ReefMaterial, reefMesh, revolve, sheet, smooth, tube } from './reefKit';

/*
 * Bubble Reef's buildings and big set pieces. Static ones come back as a
 * single mesh; anything that moves hands back the parts to animate.
 */

const SHELL = 0xffe9d6;
const GOLD = { metalness: 0.75, roughness: 0.22, glow: 0.08 } as const;
const GOLD_COLOR = 0xffb52e;
const WINDOW = 0xffc255;
const WOOD = 0x9a5a34;

const cached = (key: string, build: () => Model, mat?: ReefMaterial) => reefMesh(cachedModel(`reef:${key}`, build).geometry, mat);

// ------------------------------------------------------------------ building parts

/** Turns a point given in a doorway's own space (z out of the wall) into the building's. */
function frame(at: V3, ry: number): (x: number, y: number, z: number) => V3 {
  return (x, y, z) => [at[0] + Math.cos(ry) * x + Math.sin(ry) * z, at[1] + y, at[2] - Math.sin(ry) * x + Math.cos(ry) * z];
}

/** Round-topped plank door in a shell surround, with a step and a lantern. */
function entry(m: Model, at: V3, ry: number, s = 1): void {
  const f = frame(at, ry);
  const rot: V3 = [0, ry, 0];
  const w = 0.42 * s;
  const h = 0.72 * s;
  const arch = new THREE.Shape();
  arch.moveTo(-w, 0);
  arch.lineTo(-w, h);
  arch.absarc(0, h, w, Math.PI, 0, true);
  arch.lineTo(w, 0);
  arch.closePath();
  m.add(new THREE.ExtrudeGeometry(arch, { depth: 0.1 * s, bevelEnabled: true, bevelSize: 0.02 * s, bevelThickness: 0.02 * s, bevelSegments: 2, curveSegments: 18 }), WOOD, { at: f(0, 0, 0), rot, finish: 'wood' });
  // Surround: a row of plump voussoirs.
  for (let i = 0; i <= 12; i++) {
    const a = (i / 12) * Math.PI;
    m.add(bead(2), i % 2 ? 0xffb7a0 : SHELL, { at: f(-Math.cos(a) * (w + 0.06 * s), h + Math.sin(a) * (w + 0.06 * s), 0.08 * s), scale: 0.105 * s, rot, roughness: 0.35 });
  }
  for (const side of [-1, 1]) {
    m.add(new THREE.CapsuleGeometry(0.085 * s, h * 0.8, 6, 16), SHELL, { at: f(side * (w + 0.07 * s), h * 0.48, 0.08 * s), rot, roughness: 0.35 });
    for (const y of [0.22, 0.62]) m.add(bevelBox(w * 0.75, 0.05 * s, 0.02, 0.008), GOLD_COLOR, { at: f(side * w * 0.5, h * y * 1.4, 0.13 * s), rot, ...GOLD });
  }
  m.add(new THREE.SphereGeometry(0.05 * s, 16, 12), GOLD_COLOR, { at: f(w * 0.35, h * 0.62, 0.16 * s), ...GOLD });
  m.add(bevelBox(0.02 * s, (h + w) * 0.9, 0.012, 0.004), 0x4a2a1c, { at: f(0, (h + w) * 0.48, 0.125 * s), rot });
  m.add(bevelCylinder(0.62 * s, 0.7 * s, 0.5 * s, 32, 0.04 * s), 0xcfc3dc, { at: f(0, -0.14 * s, 0.24 * s), finish: 'stone' });
  // Hanging lantern: a glowing bubble in a gold cage.
  const l = f(w + 0.3 * s, h + 0.2 * s, 0.3 * s);
  m.add(tube([f(w + 0.2 * s, h + 0.3 * s, 0), f(w + 0.28 * s, h + 0.5 * s, 0.2 * s), [l[0], l[1] + 0.16 * s, l[2]]], () => 0.022 * s, 6, 8), GOLD_COLOR, GOLD);
  m.add(new THREE.SphereGeometry(0.1 * s, 20, 14), 0xffd98a, { at: l, glow: 2 });
  m.add(new THREE.TorusGeometry(0.105 * s, 0.014 * s, 8, 24), GOLD_COLOR, { at: l, rot: [Math.PI / 2, 0, 0], ...GOLD });
}

/** Round lit window with a gold rim and crossed bars. */
function porthole(m: Model, at: V3, n: THREE.Vector3, r: number): void {
  const rot = aim(n);
  m.add(new THREE.TorusGeometry(r, r * 0.2, 8, 28), GOLD_COLOR, { at, rot, ...GOLD });
  m.add(bead(2), WINDOW, { at, rot, scale: [r, r, 0.3 * r], glow: 1.15, roughness: 0.1, paint: (c, x, y) => void c.multiplyScalar(1.15 - 0.55 * smooth(0, 1, Math.hypot(x, y))) });
  const bars = new THREE.Euler(...rot);
  for (const turn of [0, Math.PI / 2]) {
    const e = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromEuler(bars).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), turn)));
    const out = n.clone().normalize().multiplyScalar(r * 0.32);
    m.add(new THREE.CapsuleGeometry(r * 0.07, r * 1.7, 4, 8), GOLD_COLOR, { at: [at[0] + out.x, at[1] + out.y, at[2] + out.z], rot: [e.x, e.y, e.z], ...GOLD });
  }
}

/** Spiral seashell of revolution: `R` wide at its shoulder, `H` tall, winding `turns` times. */
function spiral(R: number, H: number, turns: number, shoulder: number, nu = 52, nv = 76): THREE.BufferGeometry {
  return revolve(nu, nv, (t, v) => {
    const turn = v * turns + t / (Math.PI * 2);
    const bulge = Math.sin((turn - Math.floor(turn)) * Math.PI) ** 0.55;
    const body = v < shoulder ? 0.82 + 0.18 * Math.sin((v / shoulder) * Math.PI * 0.5) : Math.max(0, 1 - (v - shoulder) / (1 - shoulder)) ** 0.9;
    return [R * body * (0.84 + 0.16 * bulge) + 0.001, v * H];
  });
}

/** Colors a spiral shell: dark in the seam between whorls, banded across them. */
const whorls = (H: number, turns: number, a: number, b: number) => {
  const [ca, cb] = [new THREE.Color(a), new THREE.Color(b)];
  return (c: THREE.Color, x: number, y: number, z: number) => {
    const turn = (y / H) * turns + Math.atan2(x, z) / (Math.PI * 2) + 1;
    const k = turn - Math.floor(turn);
    c.copy(ca).lerp(cb, smooth(0.45, 0.8, k) * 0.85).multiplyScalar(0.62 + 0.38 * Math.sin(k * Math.PI) ** 0.4);
  };
};

// ------------------------------------------------------------------ the castle

/** Skips the work of a field anywhere clearly outside a ball around it. */
function within(c: V3, r: number, s: Sdf): Sdf {
  return (x, y, z) => {
    const far = Math.sqrt((x - c[0]) ** 2 + (y - c[1]) ** 2 + (z - c[2]) ** 2) - r;
    return far > 0.6 ? far : s(x, y, z);
  };
}

/** Tower: x, z, foot radius, wall height, roof height. */
const TOWERS: [number, number, number, number, number][] = [
  [0, 0, 1.55, 5.3, 3.3],
  [-2.55, 0.5, 1.02, 3.5, 2.4],
  [2.6, 0.2, 1.1, 4.1, 2.6],
  [0.9, -2.1, 0.92, 6.1, 2.4],
  [-1.75, 2.15, 0.66, 1.9, 1.5],
  [1.8, 2.2, 0.66, 2.3, 1.5],
];

/** Anemone Keep: a castle the reef grew by itself, towers fluted like sponge and roofed with spiral shells. */
export function coralCastle(): THREE.Mesh {
  return cached('castle', () => {
    const m = new Model();
    const tower = ([x, z, r, h]: (typeof TOWERS)[number]): Sdf => {
      const wall = blend(0.35, limb([x, 0, z], [x, h - 0.1, z], r, r * 0.8), ringY([x, h * 0.98, z], r * 0.78, 0.17), ringY([x, h * 0.55, z], r * 0.87, 0.1));
      return within([x, h / 2, z], h / 2 + r * 1.4, (px, py, pz) => wall(px, py, pz) - 0.035 * Math.cos(Math.atan2(px - x, pz - z) * Math.round(r * 11)) * smooth(0.2, 0.7, Math.hypot(px - x, pz - z)));
    };
    // Roots that brace the towers against the current.
    const roots = Array.from({ length: 11 }, (_, i): Sdf => {
      const a = 0.62 + (i / 11) * (Math.PI * 2 - 1.05) + Math.PI / 2 - 0.1;
      const [c, s] = [Math.cos(a), Math.sin(a)];
      return within([c * 3.3, 0.8, s * 2.8], 2, blend(0.2, limb([c * 2.1, 1.7, s * 1.8], [c * 3.6, 0.55, s * 3.1], 0.34, 0.26), limb([c * 3.6, 0.55, s * 3.1], [c * 4.6, -0.1, s * 4], 0.26, 0.2)));
    });
    let body = blend(
      0.45,
      ellipsoid([0, -0.1, 0], [3.9, 0.95, 3.3]),
      ...TOWERS.map(tower),
      ...roots,
      block([-1.7, 1.1, 1.3], [0.9, 1.0, 0.35], 0.3),
      block([1.75, 1.1, 1.25], [0.9, 1.1, 0.35], 0.3),
      block([-1.3, 1.6, 0.1], [1.4, 1.4, 0.5], 0.4),
      block([1.4, 1.8, 0], [1.4, 1.6, 0.5], 0.4),
    );
    body = displace(body, (x, y, z) => fbm(x * 1.2, y * 1.2, z * 1.2) * 0.05);
    const windows: [V3, number, number][] = [];
    for (const [x, z, r, h] of TOWERS) {
      const n = Math.max(1, Math.floor(h / 1.55));
      for (let i = 0; i < n; i++) {
        const y = h - 0.75 - i * 1.4;
        if (x === 0 && y < 2.9) continue;
        const a = x === 0 ? (i % 2 ? 0.55 : 0) : Math.sign(x) * (0.15 + (i % 2) * 0.35);
        windows.push([[x + Math.sin(a) * r * 0.84, y, z + Math.cos(a) * r * 0.84], a, r > 1 ? 0.27 : 0.19]);
      }
    }
    const holes = windows.map(([[x, y, z], a, r]) => limb([x - Math.sin(a) * 0.12, y, z - Math.cos(a) * 0.12], [x + Math.sin(a) * 0.6, y, z + Math.cos(a) * 0.6], r * 0.95));
    body = carve(0.08, body, ...holes.map((h, i) => within(windows[i][0], 1, h)), blend(0.1, limb([0, 0.6, 1.25], [0, 1.55, 1.25], 0.72), limb([0, 0.6, 2.6], [0, 1.55, 2.6], 0.72)));
    const [low, mid, high] = [new THREE.Color(0xb32a6e), new THREE.Color(0xf2557e), new THREE.Color(0xff9a7a)];
    m.sculpt(body, 0xf2557e, {
      cell: 0.16, min: [-5.3, -0.6, -4.8], max: [5.3, 6.8, 4.8], finish: 'earth', roughness: 0.62,
      paint: (c, x, y, z) => {
        c.copy(low).lerp(mid, smooth(-0.2, 1.9, y)).lerp(high, smooth(2.2, 5.8, y));
        c.multiplyScalar(0.95 + fbm(x * 2.4, y * 2.4, z * 2.4) * 0.22);
      },
    });
    for (const [[x, y, z], a, r] of windows) {
      const n = new THREE.Vector3(Math.sin(a), 0, Math.cos(a));
      porthole(m, [x + n.x * 0.09, y, z + n.z * 0.09], n, r);
    }
    // Great door at the back of its porch.
    entry(m, [0, 0.5, 1.36], 0, 1.5);
    m.add(new THREE.SphereGeometry(0.17, 24, 16), 0x9ff5e4, { at: [0, 2.62, 1.95], glow: 1.3, roughness: 0.1 });
    m.add(new THREE.TorusGeometry(0.2, 0.05, 12, 28), GOLD_COLOR, { at: [0, 2.62, 1.92], ...GOLD });
    for (let i = 0; i < 5; i++) m.add(bevelCylinder(2.0 - i * 0.18, 2.06 - i * 0.18, 0.15, 56, 0.045, 3), i % 2 ? 0xe9dcf2 : 0xcdbfe0, { at: [0, 0.02 + i * 0.12, 2.5 - i * 0.12], scale: [1, 1, 0.72], finish: 'stone' });

    // Balcony round the great tower.
    m.add(revolve(72, 8, (t, v) => [1.2 + v * 0.62, 3.82 + v * 0.2 + Math.cos(t * 16) * 0.035 * v]), SHELL, { roughness: 0.4 });
    m.add(bevelCylinder(1.82, 1.78, 0.09, 64, 0.04), 0xe9dcf2, { at: [0, 4.03, 0], finish: 'stone' });
    for (let i = 0; i < 26; i++) {
      const a = (i / 26) * Math.PI * 2;
      m.add(new THREE.CapsuleGeometry(0.042, 0.2, 4, 8), SHELL, { at: [Math.sin(a) * 1.68, 4.22, Math.cos(a) * 1.68], roughness: 0.35 });
    }
    m.add(new THREE.TorusGeometry(1.68, 0.055, 10, 64), GOLD_COLOR, { at: [0, 4.38, 0], rot: [Math.PI / 2, 0, 0], ...GOLD });

    // Spiral-shell roofs over scalloped eaves.
    const roofs: [number, number][] = [[0xfff0dc, 0x8f6bf0], [0xfff0dc, 0x2fb7c9], [0xfff0dc, 0xff8a3d], [0xfff0dc, 0x3f86f2], [0xfff0dc, 0xffb52e], [0xfff0dc, 0x2fb7c9]];
    TOWERS.forEach(([x, z, r, h, H], i) => {
      const R = r * 1.12;
      const petals = Math.round(r * 9);
      m.add(revolve(petals * 8, 8, (t, v) => [R * (0.7 + 0.42 * v), h + 0.2 - v * 0.26 - Math.abs(Math.sin((t * petals) / 2)) * 0.13 * v]), roofs[i][1], { at: [x, 0.06, z], roughness: 0.35, paint: (c, px, _y, pz) => void c.multiplyScalar(0.55 + 0.6 * smooth(R * 0.8, R * 1.1, Math.hypot(px, pz))) });
      m.add(spiral(R, H, 5, 0.1, 32, 50), 0xffffff, { at: [x, h + 0.1, z], roughness: 0.28, paint: whorls(H, 5, roofs[i][0], roofs[i][1]) });
      m.add(new THREE.SphereGeometry(r * 0.13, 24, 16), GOLD_COLOR, { at: [x, h + H + r * 0.12, z], ...GOLD });
      m.add(new THREE.ConeGeometry(r * 0.045, r * 0.5, 14), GOLD_COLOR, { at: [x, h + H + r * 0.42, z], ...GOLD });
    });
    return m;
  });
}

// ------------------------------------------------------------------ the village

/** Cottage in a turban shell. */
export function whelkCottage(color: number, band: number): THREE.Mesh {
  return cached(`whelk:${color}:${band}`, () => {
    const m = new Model();
    const [R, H, T] = [1.62, 3.5, 4.2];
    m.add(spiral(R, H, T, 0.3), color, { rot: [0.05, 0, -0.1], roughness: 0.32, paint: whorls(H, T, color, band) });
    m.add(new THREE.SphereGeometry(0.09, 18, 12), GOLD_COLOR, { at: [0.36, H + 0.03, 0.17], ...GOLD });
    entry(m, [0, 0.02, R * 0.98], 0, 1.05);
    porthole(m, [1.12, 1.15, 0.95], new THREE.Vector3(1, 0.15, 0.85), 0.24);
    porthole(m, [-1.16, 1.0, 0.9], new THREE.Vector3(-1, 0.1, 0.8), 0.2);
    porthole(m, [0.18, 2.22, 0.98], new THREE.Vector3(0.1, 0.4, 1), 0.17);
    return m;
  });
}

/** Cottage in an old sea-urchin shell: ribs, rows of beads and a crooked chimney. */
export function urchinCottage(color: number, dots: number): THREE.Mesh {
  return cached(`urchin:${color}:${dots}`, () => {
    const m = new Model();
    const at = (t: number, p: number, lift = 0): V3 => {
      const r = 1.6 * (1 + 0.045 * Math.cos(t * 10)) + lift;
      return [Math.sin(t) * Math.sin(p) * r, Math.cos(p) * r * 0.92 + 0.35, Math.cos(t) * Math.sin(p) * r];
    };
    const base = new THREE.Color(color);
    m.add(sheet(90, 30, (u, v) => at(u * Math.PI * 2, Math.max(0.001, v * Math.PI * 0.66)), true), color, {
      finish: 'plaster', roughness: 0.42,
      paint: (c, x, y, z) => void c.copy(base).multiplyScalar(0.72 + 0.3 * smooth(-0.4, 0.8, Math.cos(Math.atan2(x, z) * 10)) + 0.2 * smooth(0.8, 1.8, y)),
    });
    for (let i = 0; i < 20; i++) {
      const t = (i / 20) * Math.PI * 2;
      for (let k = 0; k < 8; k++) {
        const p = 0.32 + k * 0.2;
        if (Math.cos(t) > 0.85 && p > 0.9) continue;
        m.add(bead(), dots, { at: at(t, p, 0.015), scale: (i % 2 ? 0.045 : 0.075) * (0.7 + 0.5 * Math.sin(p)), roughness: 0.3 });
      }
    }
    entry(m, [0, 0.02, 1.6], 0, 1.05);
    porthole(m, at(0.95, 1.12, 0.02), new THREE.Vector3(1, 0.4, 0.75), 0.25);
    porthole(m, at(-0.95, 1.12, 0.02), new THREE.Vector3(-1, 0.4, 0.75), 0.25);
    // Pipe-sponge chimney.
    m.add(tube([[-0.45, 1.5, -0.4], [-0.55, 2.1, -0.45], [-0.75, 2.5, -0.45]], (t) => 0.2 + 0.05 * Math.sin(t * 9), 14, 12), 0xffb52e, { finish: 'earth' });
    m.add(new THREE.TorusGeometry(0.15, 0.06, 10, 22), 0xffd27a, { at: [-0.8, 2.62, -0.45], rot: [Math.PI / 2 - 0.1, 0.45, 0] });
    return m;
  });
}

/** Round plaster cottage under a fluted scallop roof. */
export function scallopCottage(wall: number, roof: number): THREE.Mesh {
  return cached(`scallop:${wall}:${roof}`, () => {
    const m = new Model();
    m.add(revolve(56, 14, (t, v) => [1.28 - 0.12 * Math.sin(v * Math.PI) + noise(Math.cos(t) * 2, v * 3, Math.sin(t) * 2) * 0.04, v * 2.15]), wall, { finish: 'plaster', paint: (c, _x, y) => void c.multiplyScalar(0.7 + 0.35 * smooth(0, 0.8, y)) });
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      if (Math.cos(a) > 0.88) continue;
      m.add(new THREE.IcosahedronGeometry(0.26, 1), 0xa99bc4, { at: [Math.sin(a) * 1.28, 0.12, Math.cos(a) * 1.28], scale: [1, 0.75, 0.8], rot: [0, a, 0], finish: 'stone' });
    }
    const ribs = 18;
    const H = 1.9;
    // Eaves tuck under so the roof has a visible thickness.
    m.add(revolve(ribs * 8, 26, (t, v) => {
      const k = v < 0.18 ? 0.86 + (v / 0.18) * 0.14 : Math.max(0, 1 - (v - 0.18) / 0.82);
      const rib = Math.abs(Math.cos((t * ribs) / 2));
      return [2.0 * k ** 0.8 * (1 + 0.05 * rib * k), 1.88 + (v < 0.18 ? 0 : H * (1 - k ** 1.5)) + (rib * 0.12 - 0.12) * k ** 3];
    }), roof, { roughness: 0.3, paint: (c, x, y, z) => void c.multiplyScalar((0.6 + 0.5 * Math.abs(Math.cos((Math.atan2(x, z) * ribs) / 2)) ** 0.7) * (0.92 + 0.14 * Math.sin(Math.hypot(x, z) * 11)) + 0.25 * smooth(2.8, 3.7, y)) });
    m.add(new THREE.SphereGeometry(0.17, 24, 16), GOLD_COLOR, { at: [0, 1.88 + H + 0.08, 0], ...GOLD });
    entry(m, [0, 0.02, 1.14], 0, 1.05);
    porthole(m, [0.86, 0.98, 0.84], new THREE.Vector3(1, 0, 0.95), 0.2);
    porthole(m, [-0.86, 0.98, 0.84], new THREE.Vector3(-1, 0, 0.95), 0.2);
    return m;
  });
}

/** Lamp post: a coral stem holding up a glowing bubble. */
export function lampPost(): THREE.Mesh {
  return cached('lamp', () => {
    const m = new Model();
    m.add(bevelCylinder(0.16, 0.24, 0.18, 24, 0.05), 0xa99bc4, { at: [0, 0.07, 0], finish: 'stone' });
    m.add(tube([[0, 0, 0], [0.03, 0.8, 0], [-0.03, 1.5, 0.02], [0.05, 1.95, 0], [0.32, 2.12, 0], [0.42, 1.95, 0]], (t) => 0.075 - 0.035 * t, 9, 24), 0xf2557e, { finish: 'earth' });
    m.add(tube([[-0.02, 1.3, 0], [-0.22, 1.55, 0.05], [-0.25, 1.78, 0.05]], (t) => 0.045 - 0.02 * t, 7, 8), 0xf2557e, { finish: 'earth' });
    m.add(new THREE.SphereGeometry(0.17, 24, 16), 0xffdf9a, { at: [0.42, 1.72, 0], glow: 2 });
    m.add(bevelCylinder(0.06, 0.13, 0.08, 20, 0.02), GOLD_COLOR, { at: [0.42, 1.9, 0], ...GOLD });
    return m;
  });
}

/** Welcome arch over the avenue: driftwood on two coral pillars. */
export function reefSign(): THREE.Group {
  const g = new THREE.Group();
  g.add(
    cached('sign', () => {
      const m = new Model();
      for (const s of [-1, 1]) {
        const x = s * 2.55;
        const pillar = displace(blend(0.2, limb([x, 0, 0], [x - s * 0.12, 2.7, 0], 0.36, 0.22), ellipsoid([x, 0, 0], [0.62, 0.4, 0.55]), limb([x, 1.3, 0], [x + s * 0.5, 1.9, 0.1], 0.14, 0.09), limb([x, 0.9, 0.1], [x - s * 0.02, 1.5, 0.45], 0.13, 0.08)), (px, py, pz) => fbm(px * 2.4, py * 2.4, pz * 2.4) * 0.07);
        m.sculpt(pillar, 0xff6a3d, { cell: 0.08, min: [x - 0.95, -0.2, -0.75], max: [x + 0.95, 3.2, 0.8], finish: 'earth', paint: (c, _x, y) => void c.multiplyScalar(0.55 + 0.6 * smooth(0, 1.6, y)) });
        m.add(new THREE.SphereGeometry(0.24, 24, 16), 0xfff2e4, { at: [x - s * 0.12, 3.05, 0], roughness: 0.12, glow: 0.35 });
        m.add(new THREE.TorusGeometry(0.2, 0.06, 12, 28), GOLD_COLOR, { at: [x - s * 0.12, 2.86, 0], rot: [Math.PI / 2, 0, 0], ...GOLD });
        // Rope lashings.
        for (let i = 0; i < 3; i++) m.add(new THREE.TorusGeometry(0.3, 0.045, 8, 24), 0xd9b779, { at: [x - s * 0.1, 2.25 + i * 0.085, 0], rot: [Math.PI / 2, 0.1 * s, 0], finish: 'fabric' });
      }
      for (const [y, h, tilt] of [[2.62, 0.4, 0.012], [2.18, 0.42, -0.015]] as const) m.add(bevelBox(5.5, h, 0.2, 0.06, 3), 0xb4794a, { at: [0, y, 0.1], rot: [0, 0, tilt], finish: 'wood', grain: 'x' });
      return m;
    }),
  );
  const board = new THREE.Mesh(new THREE.PlaneGeometry(4.3, 0.74), toon(0xffffff, { map: textTexture('BUBBLE REEF', '#3b1d5e', '#ffe9b8', 1024, 176, '900 122px system-ui, sans-serif'), roughness: 0.6 }));
  board.position.set(0, 2.4, 0.235);
  const rim = cached('signRim', () => new Model().add(bevelBox(4.5, 0.92, 0.06, 0.03, 3), GOLD_COLOR, { at: [0, 2.4, 0.2], ...GOLD }));
  g.add(board, rim);
  return g;
}

// ------------------------------------------------------------------ giant clam

const CLAM_R = 2.7;

/** One valve, hinged at the back (-z). `up` = 1 for the lid. */
function valve(up: 1 | -1): THREE.BufferGeometry {
  return revolve(
    108,
    32,
    (t, v) => {
      // Out along the outer face, over the lip, back along the inside.
      const inside = v > 0.6;
      const k = inside ? 1 - (v - 0.6) / 0.4 : v / 0.6;
      const front = smooth(-0.75, 0.35, Math.cos(t));
      const fold = Math.cos(t * 9);
      const scutes = inside ? 0 : Math.abs(Math.sin(k * 15)) * 0.035 * front;
      const oval = 1 - 0.14 * Math.cos(t) ** 2;
      const r = CLAM_R * Math.sin(k * Math.PI * 0.5) ** 0.85 * oval * (1 + 0.085 * fold * front * k + scutes) * (inside ? 0.94 : 1);
      const y = Math.cos(k * Math.PI * 0.5) * (inside ? 1.18 : 1.38) * up - fold * front * 0.34 * k ** 4 * 1;
      return [r + 0.001, y];
    },
    up > 0,
  );
}

export interface Clam {
  group: THREE.Group;
  lid: THREE.Object3D;
  pearl: THREE.Object3D;
  glow: THREE.Sprite;
}

/** Giant clam with a pearl the size of a player. */
export function giantClam(): Clam {
  const group = new THREE.Group();
  const shell = (up: 1 | -1) =>
    cached(`clam:${up}`, () => {
      const [ivory, deep, lilac] = [new THREE.Color(0xffecd8), new THREE.Color(0x7a4fd0), new THREE.Color(0xd9b8ff)];
      return new Model().add(valve(up), 0xffffff, {
        finish: 'plaster', roughness: 0.4,
        paint: (c, x, y, z) => {
          const k = Math.hypot(x, z) / CLAM_R;
          const fold = Math.cos(Math.atan2(x, z) * 9);
          c.copy(deep).lerp(lilac, smooth(0.25, 0.75, k)).lerp(ivory, smooth(0.78, 1, k));
          c.multiplyScalar(0.8 + 0.22 * fold * smooth(0.2, 0.7, k) + 0.1 * Math.sin(k * 40) + noise(x * 2, y * 2, z * 2) * 0.08);
        },
      });
    });
  const bottom = shell(-1);
  bottom.position.y = 1.35;
  const mantle = cached('clamMantle', () => {
    const m = new Model();
    const [teal, blue, gold] = [new THREE.Color(0x12c9b4), new THREE.Color(0x1b4fd6), new THREE.Color(0xffd84a)];
    m.add(revolve(200, 16, (t, v) => {
      const front = smooth(-0.8, 0.2, Math.cos(t));
      const fold = Math.cos(t * 9);
      const r = CLAM_R * (0.3 + 0.68 * v) * (1 - 0.14 * Math.cos(t) ** 2) * (1 + 0.07 * fold * front * v);
      return [r, 0.12 + 0.12 * Math.sin(v * 3) - fold * front * 0.32 * v ** 4 + Math.sin(t * 34) * 0.07 * v * v * front];
    }, true), 0x12c9b4, {
      roughness: 0.22, glow: 0.22,
      paint: (c, x, _y, z) => {
        const k = Math.hypot(x, z) / CLAM_R;
        c.copy(teal).lerp(blue, smooth(0.62, 0.9, k));
        c.lerp(gold, smooth(0.42, 0.6, noise(x * 5, z * 5)) * 0.9);
        c.multiplyScalar(0.7 + 0.5 * smooth(0.3, 0.8, k));
      },
    });
    m.add(new THREE.SphereGeometry(0.95, 32, 12), 0xff8fb8, { at: [0, 0.08, 0], scale: [1, 0.32, 0.9], roughness: 0.3 });
    return m;
  });
  mantle.position.y = 1.3;
  const lid = new THREE.Group();
  lid.position.set(0, 1.35, -CLAM_R * 0.84);
  const top = shell(1);
  top.position.z = CLAM_R * 0.84;
  lid.add(top);
  const pearl = new THREE.Group();
  pearl.add(
    cached('pearl', () => {
      const [rose, mint] = [new THREE.Color(0xffc4e4), new THREE.Color(0xc0f4ff)];
      return new Model().add(new THREE.SphereGeometry(0.62, 44, 26), 0xffffff, { roughness: 0.1, metalness: 0.15, glow: 0.3, paint: (c, x, y, z) => void c.lerp(rose, smooth(0, 0.6, x + noise(x * 2, y * 2, z * 2) * 0.3) * 0.7).lerp(mint, smooth(0, 0.6, y - x * 0.4) * 0.6) });
    }),
  );
  const glow = glowSprite(0xffe6f4, 3.6, 0.5);
  pearl.add(glow);
  pearl.position.set(0, 1.95, 0.25);
  group.add(bottom, mantle, lid, pearl);
  return { group, lid, pearl, glow };
}

// ------------------------------------------------------------------ vents and grotto

/** Mineral chimney with molten cracks; its mouth is at `height`. */
export function ventChimney(height: number, seed: number): THREE.Mesh {
  return cached(`vent:${height}:${seed}`, () => {
    const m = new Model();
    const crack = (x: number, y: number, z: number) => Math.abs(noise(x * 1.5 + seed * 7, y * 0.95, z * 1.5));
    const lean = (y: number) => Math.sin(y * 0.8 + seed) * 0.18;
    const shape = displace(
      carve(
        0.12,
        blend(
          0.35,
          limb([0, 0, 0], [lean(height), height, 0], 1.0, 0.42),
          ringY([lean(height), height - 0.05, 0], 0.4, 0.17),
          ellipsoid([0, 0, 0], [1.7, 0.6, 1.6]),
          limb([0.75, 0, 0.35], [1.05, height * 0.42, 0.45], 0.42, 0.24),
          limb([-0.7, 0, 0.45], [-0.95, height * 0.3, 0.6], 0.4, 0.22),
        ),
        limb([lean(height), height - 0.35, 0], [lean(height), height + 0.6, 0], 0.27),
      ),
      (x, y, z) => fbm(x * 1.5 + seed, y * 2.6, z * 1.5) * 0.2 - 0.08 * (1 - smooth(0, 0.09, crack(x, y, z))),
    );
    const hot = new THREE.Color(0xff7a1c);
    const rust = new THREE.Color(0xb5532e);
    m.sculpt(shape, 0x3a3048, {
      cell: 0.1, min: [-2, -0.3, -1.9], max: [2, height + 0.35, 1.9], finish: 'stone', glow: 0.9,
      paint: (c, x, y, z) => {
        // Glow is per part, so the cooled rock is painted dark enough not to show it.
        c.lerp(rust, 0.55 * smooth(0.1, 0.5, fbm(x * 1.3, y * 1.3 + seed, z * 1.3)));
        c.lerp(hot, (1 - smooth(0.02, 0.085, crack(x, y, z))) * smooth(height * 1.05, height * 0.3, y));
        c.lerp(hot, smooth(0.34, 0.2, Math.hypot(x - lean(height), z)) * smooth(height - 0.5, height - 0.2, y));
      },
    });
    return m;
  });
}

/** Rock arch for the grotto path to run under; spans its local x axis, `clear` high inside. */
export function rockArch(span: number, clear: number, seed: number): THREE.Mesh {
  return cached(`arch:${span}:${clear}:${seed}`, () => {
    const m = new Model();
    const half = span / 2 + 0.45;
    const legs: Sdf[] = [];
    const n = 9;
    const at = (i: number): V3 => {
      const a = (i / n) * Math.PI;
      return [-Math.cos(a) * half, Math.sin(a) ** 0.75 * (clear + 0.5) - 0.1, Math.sin(a * 2 + seed) * 0.12];
    };
    for (let i = 0; i < n; i++) legs.push(limb(at(i), at(i + 1), 0.62 - 0.22 * Math.sin((i / n) * Math.PI), 0.62 - 0.22 * Math.sin(((i + 1) / n) * Math.PI)));
    const shape = displace(blend(0.2, ...legs, ellipsoid([-half, 0, 0], [0.95, 0.75, 0.95]), ellipsoid([half, 0, 0.1], [0.9, 0.9, 0.9])), (x, y, z) => fbm(x * 1.4 + seed * 5, y * 2.2, z * 1.4) * 0.16);
    const [crust, algae] = [new THREE.Color(0xd8457f), new THREE.Color(0x2aa58f)];
    m.sculpt(shape, 0x6f6694, {
      cell: 0.115, min: [-half - 1.3, -0.3, -1.3], max: [half + 1.3, clear + 1.4, 1.4], finish: 'stone',
      paint: (c, x, y, z) => {
        const p = fbm(x * 1.8, y * 1.8 + seed, z * 1.8);
        c.multiplyScalar(0.65 + 0.4 * smooth(0, 2, y));
        c.lerp(crust, 0.75 * smooth(0.1, 0.35, p)).lerp(algae, 0.7 * smooth(0.12, 0.36, -p));
      },
    });
    crystals(m, [-half - 0.35, 0.1, 0.85], 0.9, 0x35e0ff, seed);
    crystals(m, [half + 0.3, 0.1, 0.8], 0.75, 0xb06bff, seed + 3);
    // Weed fringe hanging from the crown.
    for (let i = 0; i < 9; i++) {
      const a = Math.PI * (0.28 + (i / 8) * 0.44);
      const x = -Math.cos(a) * half;
      const y = Math.sin(a) ** 0.75 * (clear + 0.5) - 0.42;
      const len = 0.35 + ((i * 5) % 4) * 0.12;
      m.add(tube([[x, y, 0.2], [x + 0.03, y - len * 0.5, 0.26], [x - 0.02, y - len, 0.22]], (t) => 0.05 * (1 - t * 0.7), 6, 6), 0x3fae5a, { finish: 'foliage' });
    }
    return m;
  });
}

function crystals(m: Model, at: V3, s: number, color: number, seed: number): void {
  for (let i = 0; i < 6; i++) {
    const a = i * 2.4 + seed;
    const r = i === 0 ? 0 : 0.18 * s;
    const h = (i === 0 ? 1.05 : 0.45 + ((i * 3) % 4) * 0.12) * s;
    const geo = new THREE.CylinderGeometry(0.02 * s, 0.13 * s, h, 6, 1).toNonIndexed();
    geo.translate(0, h / 2, 0);
    geo.computeVertexNormals();
    m.add(geo, color, { at: [at[0] + Math.cos(a) * r, at[1], at[2] + Math.sin(a) * r], rot: [Math.sin(a) * r * 2.4, a, -Math.cos(a) * r * 2.4], roughness: 0.12, glow: 0.75, paint: (c, _x, y) => void c.multiplyScalar(0.45 + 0.9 * (y / h)) });
  }
}

/** Free-standing crystal cluster for the grotto floor. */
export function crystalCluster(color: number, seed: number): THREE.Mesh {
  return cached(`crystal:${color}:${seed}`, () => {
    const m = new Model();
    crystals(m, [0, -0.1, 0], 1.25, color, seed);
    return m;
  });
}

/** Old anchor half sunk in the sand, with a few links of chain. */
export function anchor(): THREE.Mesh {
  return cached('anchor', () => {
    const m = new Model();
    const iron = 0x4c5a6e;
    const rust = new THREE.Color(0xb4623a);
    const paint = (c: THREE.Color, x: number, y: number, z: number) => void c.lerp(rust, smooth(0, 0.45, fbm(x * 2.5, y * 2.5, z * 2.5)) * 0.8);
    const shape = blend(0.08, limb([0, 0, 0], [0, 2.6, 0], 0.15, 0.13), ...[-1, 1].flatMap((s) => [limb([0, 0, 0], [s * 0.75, 0.25, 0], 0.17, 0.15), limb([s * 0.75, 0.25, 0], [s * 1.15, 0.85, 0], 0.15, 0.11), limb([s * 1.15, 0.85, 0], [s * 0.85, 0.72, 0], 0.13, 0.05), limb([s * 1.15, 0.85, 0], [s * 1.25, 1.2, 0], 0.13, 0.03)]), limb([-0.7, 2.15, 0], [0.7, 2.15, 0], 0.09, 0.09));
    m.sculpt(shape, iron, { cell: 0.055, min: [-1.45, -0.3, -0.3], max: [1.45, 2.85, 0.3], finish: 'stone', roughness: 0.6, paint });
    m.add(new THREE.TorusGeometry(0.24, 0.06, 12, 28), iron, { at: [0, 2.95, 0], rot: [0, 0.5, 0], finish: 'stone', paint });
    return m;
  });
}
