import * as THREE from 'three';
import { Model } from '../render/model';
import { blend, block, carve, ellipsoid, limb, mirror, ripple, type Sdf } from '../render/sculpt';
import { glowSprite } from './decor';
import { cannonParts } from './pirateCargo';
import { bead, boards, bx, chance, cloth, cyl, gold, GOLD, iron, IRON, LAMP, lantern, lettered, Paint, prop, rod, ROPE, slack, solid, STONE, STONE_DARK, stone, surface, tinted, Wood, wood, type P3 } from './pirateKit';
import { flag } from './pirateShips';

/** Port Gull, the fort, the light and everything else built by hand. */

/**
 * One slope of clay barrel tiles: rows of half-round tiles stepping down from
 * the ridge. The slope rises from (x, 0, d) to (x, h, 0) before `place`.
 */
function tiles(m: Model, w: number, d: number, h: number, color: number, at: P3, ry: number): void {
  const cols = Math.max(4, Math.round(w / 0.24));
  const rows = Math.max(3, Math.round(Math.hypot(d, h) / 0.34));
  const n = new THREE.Vector3(0, d, h).normalize();
  const geo = surface((u, v) => {
    const row = v * rows;
    const step = (row - Math.floor(Math.min(row, rows - 1e-4))) * 0.07;
    const lift = 0.05 + Math.abs(Math.sin(u * cols * Math.PI)) * 0.065 + (0.07 - step);
    return [(u - 0.5) * w, h * v + n.y * lift, d * (1 - v) + n.z * lift];
  }, cols * 4, rows * 3);
  m.add(geo, color, { at, rot: [0, ry, 0], roughness: 0.82, finish: 'plaster', paint: (c, x, y) => void c.multiplyScalar(0.74 + chance(Math.floor((x / w + 0.5) * cols), Math.floor((y / h) * rows)) * 0.5) });
}

export interface HouseOptions {
  w: number;
  d: number;
  h: number;
  wall: number;
  roof?: number;
  shutter?: number;
  chimney?: boolean;
  balcony?: boolean;
  awning?: number;
  /** Raised on posts over the water. */
  stilts?: boolean;
}

function windowUnit(m: Model, x: number, y: number, z: number, ry: number, shutter: number, box: boolean): void {
  const c = Math.cos(ry);
  const s = Math.sin(ry);
  const at = (dx: number, dy: number, dz: number): P3 => [x + dx * c + dz * s, y + dy, z - dx * s + dz * c];
  const rot: P3 = [0, ry, 0];
  m.add(bx(0.5, 0.62, 0.08, 0.02), Wood.dark, { ...wood, at: at(0, 0, 0.02), rot });
  m.add(bx(0.38, 0.5, 0.1, 0.015), LAMP, { at: at(0, 0, 0.025), rot, glow: 0.75, roughness: 0.15 });
  m.add(bx(0.035, 0.5, 0.125, 0.008), Wood.dark, { at: at(0, 0, 0.025), rot });
  m.add(bx(0.38, 0.035, 0.125, 0.008), Wood.dark, { at: at(0, 0.05, 0.025), rot });
  for (const k of [-1, 1]) {
    m.add(bx(0.24, 0.6, 0.05, 0.015), shutter, { ...wood, at: at(k * 0.38, 0, 0.05), rot: [0, ry - k * 0.18, 0] });
    for (let i = -2; i <= 2; i++) m.add(bx(0.18, 0.05, 0.03, 0.008), shutter, { ...wood, at: at(k * 0.385, i * 0.1, 0.085), rot: [0, ry - k * 0.18, 0], paint: tinted(1.25) });
  }
  if (!box) return;
  m.add(bx(0.56, 0.14, 0.2, 0.025), Wood.warm, { ...wood, at: at(0, -0.4, 0.13), rot });
  const petals = [0xff4f6a, 0xffc53d, 0xff8ad0, 0xffffff];
  for (let i = 0; i < 7; i++) {
    m.add(new THREE.SphereGeometry(0.06, 8, 6), 0x3f8f34, { at: at(-0.21 + i * 0.07, -0.32, 0.13 + (i % 2) * 0.05), rot, finish: 'foliage' });
    m.add(bead(0.045), petals[(i + Math.round(x * 3)) & 3], { at: at(-0.21 + i * 0.07, -0.265 + (i % 2) * 0.03, 0.15), rot });
  }
}

/** Sun-washed harbor house: stone footing, limewash, shutters, clay tiles. The door faces +z. */
export function house(o: HouseOptions): { group: THREE.Group; chimneyTop: THREE.Vector3 | null } {
  const roof = o.roof ?? Paint.terracotta;
  const shutter = o.shutter ?? Paint.teal;
  const rise = Math.min(o.w, o.d) * 0.36;
  const base = o.stilts ? 0.12 : 0;
  const group = prop(`house:${JSON.stringify(o)}`, () => {
    const m = new Model();
    const { w, d, h } = o;
    const grime = new THREE.Color(o.wall).multiplyScalar(0.72);
    if (o.stilts) {
      for (const x of [-1, 0, 1]) for (const z of [-1, 1]) m.add(cyl(0.11, 0.14, 3.2, 10), Wood.dark, { ...wood, at: [x * w * 0.45, -1.5, z * d * 0.45] });
      boards(m, [0, 0.05, 0.35], w + 0.9, d + 1.4, Wood.mid, { rot: [-Math.PI / 2, 0, 0], depth: 0.1 });
      for (const x of [-1, 1]) for (const z of [0.55, 1]) rod(m, [x * (w / 2 + 0.36), 0, z * (d / 2 + 0.95)], [x * (w / 2 + 0.36), 0.8, z * (d / 2 + 0.95)], 0.05, Wood.dark, { finish: 'wood' });
      for (const x of [-1, 1]) slack(m, [x * (w / 2 + 0.36), 0.75, 0.55 * (d / 2 + 0.95)], [x * (w / 2 + 0.36), 0.75, d / 2 + 0.95], 0.1, 0.03);
    } else {
      // Footing of separate, uneven stones.
      const n = Math.round((w + d) * 2.4);
      for (let i = 0; i < n; i++) {
        const t = (i / n) * 2 * (w + d);
        const [x, z] = t < w ? [t - w / 2, d / 2] : t < w + d ? [w / 2, d / 2 - (t - w)] : t < 2 * w + d ? [w / 2 - (t - w - d), -d / 2] : [-w / 2, -d / 2 + (t - 2 * w - d)];
        m.add(bx(0.44, 0.34 + chance(i, 61) * 0.14, 0.42, 0.06), STONE_DARK, { ...stone, at: [x, 0.12, z], rot: [0, chance(i, 62) * 0.3, 0], paint: tinted(0.8 + chance(i, 63) * 0.4) });
      }
    }
    m.add(bx(w, h, d, 0.05), o.wall, { at: [0, base + h / 2, 0], finish: 'plaster', paint: (c, _x, y) => void c.lerp(grime, 1 - THREE.MathUtils.smoothstep(y, -h * 0.5, -h * 0.1)) });
    // Gable ends close the space under the roof.
    for (const s of [-1, 1]) {
      const tri = new THREE.Shape([new THREE.Vector2(-d / 2, 0), new THREE.Vector2(d / 2, 0), new THREE.Vector2(0, rise)]);
      m.add(new THREE.ExtrudeGeometry(tri, { depth: 0.06, bevelEnabled: false }), o.wall, { at: [s * (w / 2 - 0.03) - (s > 0 ? 0.03 : 0.03), base + h, 0], rot: [0, Math.PI / 2, 0], finish: 'plaster' });
      m.add(cyl(0.16, 0.16, 0.08, 18).rotateZ(Math.PI / 2), Wood.dark, { ...wood, at: [s * (w / 2 + 0.02), base + h + rise * 0.36, 0] });
      m.add(cyl(0.11, 0.11, 0.1, 16).rotateZ(Math.PI / 2), LAMP, { at: [s * (w / 2 + 0.02), base + h + rise * 0.36, 0], glow: 0.7 });
    }
    for (const x of [-1, 1]) for (const z of [-1, 1]) m.add(bx(0.17, h, 0.17, 0.03), Wood.dark, { ...wood, at: [x * w * 0.495, base + h / 2, z * d * 0.495] });
    for (const z of [-1, 1]) m.add(bx(w + 0.1, 0.15, 0.15, 0.03), Wood.dark, { ...wood, grain: 'x', at: [0, base + h - 0.06, z * d * 0.5] });
    for (let i = 0; i < Math.round(w / 0.5); i++) for (const z of [-1, 1]) m.add(bx(0.09, 0.09, 0.5, 0.015), Wood.dark, { ...wood, at: [(i + 0.5) * (w / Math.round(w / 0.5)) - w / 2, base + h - 0.02, z * (d / 2 + 0.12)] });
    const over = 0.3;
    const run = d / 2 + over;
    const up = rise * (run / (d / 2));
    for (const ry of [0, Math.PI]) tiles(m, w + over * 2, run, up, roof, [0, base + h + rise - up, 0], ry);
    for (let i = 0; i < Math.round(w / 0.3) + 2; i++) m.add(new THREE.CylinderGeometry(0.1, 0.12, 0.34, 10, 1, false, 0, Math.PI), roof, { at: [(i + 0.5) * 0.3 - (Math.round(w / 0.3) + 2) * 0.15, base + h + rise + 0.1, 0], rot: [0, 0, Math.PI / 2], roughness: 0.8, paint: tinted(0.8 + chance(i, 71) * 0.35) });
    // Arched plank door with strap hinges and a step.
    const dz = d / 2 + 0.03;
    m.add(bx(0.82, 1.2, 0.09, 0.03), STONE, { ...stone, at: [0, base + 0.6, dz - 0.02] });
    m.add(cyl(0.41, 0.41, 0.09, 24).rotateX(Math.PI / 2), STONE, { ...stone, at: [0, base + 1.16, dz - 0.02] });
    boards(m, [0, base + 0.58, dz + 0.03], 0.6, 1.1, shutter, { n: 4 });
    m.add(cyl(0.3, 0.3, 0.06, 20).rotateX(Math.PI / 2), shutter, { ...wood, at: [0, base + 1.13, dz + 0.03] });
    for (const y of [0.3, 0.95]) m.add(bx(0.5, 0.06, 0.03, 0.01), IRON, { ...iron, at: [-0.03, base + y, dz + 0.075] });
    m.add(new THREE.TorusGeometry(0.05, 0.015, 4, 14), GOLD, { ...gold, at: [0.19, base + 0.62, dz + 0.09] });
    if (!o.stilts) m.add(bx(1, 0.14, 0.4, 0.04), STONE, { ...stone, at: [0, 0.07, d / 2 + 0.25] });
    lantern(m, [0.6, base + 1.45, d / 2 + 0.2], 0.75);
    rod(m, [0.6, base + 1.66, d / 2 - 0.02], [0.6, base + 1.66, d / 2 + 0.22], 0.018, IRON, { finish: 'metal' });
    const wy = base + Math.min(h * 0.55, 1.05);
    const off = w * 0.33;
    if (w > 2.1) for (const s of [-1, 1]) windowUnit(m, s * off, wy, d / 2, 0, shutter, true);
    if (h > 2.4) for (const s of [-1, 0, 1]) windowUnit(m, s * off, base + h - 0.6, d / 2, 0, shutter, !o.balcony && s !== 0);
    for (const s of [-1, 1]) windowUnit(m, (s * w) / 2, wy, -d * 0.12, (s * Math.PI) / 2, shutter, false);
    if (o.balcony) {
      const by = base + h - 1.02;
      boards(m, [0, by, d / 2 + 0.36], w * 0.94, 0.7, Wood.mid, { rot: [-Math.PI / 2, 0, 0], depth: 0.07 });
      for (let i = 0; i <= 10; i++) rod(m, [(i / 10 - 0.5) * w * 0.9, by, d / 2 + 0.66], [(i / 10 - 0.5) * w * 0.9, by + 0.44, d / 2 + 0.66], 0.024, Wood.light, { finish: 'wood' });
      m.add(bx(w * 0.94, 0.06, 0.08, 0.02), Wood.dark, { ...wood, at: [0, by + 0.46, d / 2 + 0.66] });
      for (const s of [-1, 1]) m.add(bx(0.09, 0.6, 0.09), Wood.dark, { ...wood, at: [s * w * 0.4, by - 0.24, d / 2 + 0.26], rot: [0.75, 0, 0] });
    }
    if (o.awning !== undefined) awning(m, 0, base + 1.62, d / 2 + 0.02, w * 0.62, 0.75, o.awning);
    if (o.chimney) {
      const cy = base + h + rise * 0.7;
      for (let r = 0; r < 6; r++) for (let i = 0; i < 4; i++) {
        const a = i * 1.571 + (r % 2) * 0.785;
        m.add(bx(0.26, 0.17, 0.2, 0.03), 0xa86a4c, { ...stone, at: [w * 0.27 + Math.cos(a) * 0.12, cy - 0.3 + r * 0.17, -d * 0.2 + Math.sin(a) * 0.12], rot: [0, -a, 0], paint: tinted(0.75 + chance(r, i) * 0.5) });
      }
      m.add(bx(0.56, 0.1, 0.56, 0.03), STONE_DARK, { ...stone, at: [w * 0.27, cy + 0.74, -d * 0.2] });
      m.add(cyl(0.1, 0.13, 0.22, 12), roof, { at: [w * 0.27, cy + 0.88, -d * 0.2] });
    }
    return m;
  }, true);
  return { group, chimneyTop: o.chimney ? new THREE.Vector3(o.w * 0.27, base + o.h + rise * 0.7 + 1, -o.d * 0.2) : null };
}

/** Striped canvas on two poles, scalloped at the hem. */
function awning(m: Model, x: number, y: number, z: number, w: number, d: number, color: number): void {
  const n = Math.max(4, Math.round(w / 0.28)) | 1;
  for (let i = 0; i < n; i++) {
    const at = (u: number) => x + ((i + u) / n - 0.5) * w;
    m.add(surface((u, v) => [at(u), y - v * 0.42 - Math.sin(v * Math.PI) * 0.05, z + v * d], 2, 6), i % 2 ? Paint.cream : color, cloth);
    m.add(surface((u, v) => [at(u), y - 0.42 - v * (0.1 + Math.sin(u * Math.PI) * 0.09), z + d + 0.005], 6, 1), i % 2 ? Paint.cream : color, cloth);
  }
}

/** Shop sign swinging from an iron bracket. */
export function hangingSign(text: string, w = 1.9): THREE.Group {
  const g = new THREE.Group();
  const m = new Model();
  rod(m, [0, 0, 0], [0, 0, w + 0.35], 0.032, IRON, { finish: 'metal' });
  m.add(new THREE.TorusGeometry(0.2, 0.02, 4, 18, Math.PI / 2), IRON, { ...iron, at: [0, -0.2, 0.02], rot: [0, -Math.PI / 2, 0] });
  for (const z of [0.35, w + 0.1]) rod(m, [0, 0, z], [0, -0.2, z], 0.015, IRON, { finish: 'metal' });
  const b = lettered(text, w, w * 0.3);
  b.rotation.y = Math.PI / 2;
  b.position.set(0, -0.2 - w * 0.15, w / 2 + 0.22);
  g.add(solid(m), b);
  return g;
}

export type Goods = 'fruit' | 'fish' | 'loot';

/** Market stall heaped with produce, today's catch or suspicious antiques. */
export function stall(stripe: number, goods: Goods): THREE.Group {
  return prop(`stall:${stripe}:${goods}`, () => {
    const m = new Model();
    for (const x of [-1, 1]) {
      rod(m, [x, 0, -0.5], [x, 2.15, -0.5], 0.05, Wood.dark, { finish: 'wood', seg: 8 });
      rod(m, [x, 0, 0.62], [x, 1.72, 0.62], 0.05, Wood.dark, { finish: 'wood', seg: 8 });
    }
    boards(m, [0, 0.4, 0.5], 1.94, 0.72, Wood.mid, { across: true, n: 4 });
    for (const s of [-1, 1]) boards(m, [s * 0.95, 0.4, 0], 0.96, 0.72, Wood.mid, { across: true, n: 4, rot: [0, (s * Math.PI) / 2, 0] });
    m.add(bx(2.1, 0.08, 1.16, 0.025), Wood.light, { ...wood, grain: 'x', at: [0, 0.8, 0] });
    awning(m, 0, 2.18, -0.56, 2.3, 1.25, stripe);
    for (let k = 0; k < 3; k++) {
      const x = (k - 1) * 0.64;
      m.add(bx(0.56, 0.12, 0.9, 0.02), Wood.dark, { ...wood, at: [x, 0.9, 0.05], rot: [0.12, 0, 0] });
      for (let i = 0; i < 13; i++) {
        const px = x + ((i % 3) - 1) * 0.16 + (Math.floor(i / 3) % 2) * 0.04;
        const pz = -0.24 + Math.floor(i / 3) * 0.15;
        const py = 0.99 - pz * 0.12 + (i > 11 ? 0.1 : 0);
        if (goods === 'fruit') m.add(new THREE.SphereGeometry(0.085, 12, 9), [0xf08a1c, 0xd8262e, 0x7fb52a][k], { at: [px, py, pz], scale: k === 2 ? [0.8, 1, 1.3] : [1, 0.95, 1], roughness: 0.35 });
        else if (goods === 'fish') {
          if (i % 2) continue;
          m.add(new THREE.SphereGeometry(0.09, 12, 8), [0x8fb0c8, 0xe07a5a, 0xc8ccd8][k], { at: [px, py, pz], scale: [0.55, 0.6, 1.9], rot: [0, chance(i, k) - 0.5, 0], roughness: 0.2, metalness: 0.25 });
          m.add(new THREE.ConeGeometry(0.07, 0.1, 4), [0x6f90a8, 0xb85a3a, 0xa8acb8][k], { at: [px, py, pz - 0.2], rot: [Math.PI / 2, 0, 0], scale: [1, 1, 0.3] });
        } else m.add(k === 0 ? cyl(0.055, 0.075, 0.2, 12) : k === 1 ? new THREE.TorusGeometry(0.07, 0.022, 4, 16) : new THREE.OctahedronGeometry(0.075), [GOLD, 0xe8ecf4, [0xff2d55, 0x2fd0ff, 0x34e07a][i % 3]][k], { at: [px, py + (k === 0 ? 0.06 : 0), pz], ...(k < 2 ? gold : { roughness: 0.06, glow: 0.25 }) });
      }
    }
    lantern(m, [0.85, 1.5, 0.62], 0.7);
    return m;
  }, true);
}

/** Bracketed street lamp. */
export function lampPost(): { group: THREE.Group; glow: THREE.Sprite } {
  const g = prop('lamp', () => {
    const m = new Model();
    m.add(cyl(0.16, 0.2, 0.22, 14), STONE_DARK, { ...stone, at: [0, 0.1, 0] });
    m.add(cyl(0.055, 0.085, 2.3, 12), Wood.dark, { ...wood, at: [0, 1.3, 0] });
    m.add(new THREE.TorusGeometry(0.24, 0.026, 8, 18, Math.PI * 0.9), IRON, { ...iron, at: [0.24, 2.36, 0] });
    rod(m, [0, 1.95, 0], [0.32, 2.5, 0], 0.02, IRON, { finish: 'metal' });
    lantern(m, [0.47, 2.06, 0], 1.25);
    return m;
  });
  const glow = glowSprite(0xffb050, 1.3, 0.4);
  glow.position.set(0.47, 2.06, 0);
  g.add(glow);
  return { group: g, glow };
}

/** Teardrop of layered flame; the board flickers its scale. */
const flameModel = (): Model => {
  const m = new Model();
  const drop = (r: number, h: number) => new THREE.LatheGeometry(Array.from({ length: 12 }, (_, i) => new THREE.Vector2(Math.max(0.001, Math.sin((i / 11) ** 0.62 * Math.PI) * r * (1 - i / 14)), (i / 11) * h)), 14);
  m.add(drop(0.16, 0.58), 0xff7410, { glow: 0.35 });
  m.add(drop(0.1, 0.42), 0xffb410, { glow: 0.7, at: [0, 0.01, 0.045] });
  return m;
};

/** Iron-basket torch on a bamboo pole. */
export function torch(): { group: THREE.Group; flame: THREE.Object3D; glow: THREE.Sprite } {
  const g = prop('torch', () => {
    const m = new Model();
    for (let i = 0; i < 4; i++) m.add(cyl(0.05, 0.056, 0.4, 10), i % 2 ? 0xa88a4a : 0x94763a, { ...wood, at: [0, 0.2 + i * 0.4, 0] });
    for (let i = 0; i < 3; i++) m.add(new THREE.TorusGeometry(0.058, 0.014, 4, 14), 0x6e5426, { at: [0, 0.4 + i * 0.4, 0], rot: [Math.PI / 2, 0, 0] });
    m.add(cyl(0.15, 0.07, 0.2, 14), 0x2a1a12, { ...wood, at: [0, 1.68, 0] });
    for (let i = 0; i < 6; i++) {
      const a = i * 1.047;
      rod(m, [Math.cos(a) * 0.07, 1.54, Math.sin(a) * 0.07], [Math.cos(a) * 0.2, 1.9, Math.sin(a) * 0.2], 0.014, IRON, { finish: 'metal', seg: 5 });
    }
    m.add(new THREE.TorusGeometry(0.185, 0.016, 4, 18), IRON, { ...iron, at: [0, 1.84, 0], rot: [Math.PI / 2, 0, 0] });
    return m;
  });
  const flame = prop('flame', flameModel);
  (flame.children[0] as THREE.Mesh).castShadow = false;
  flame.position.y = 1.74;
  const glow = glowSprite(0xff8a30, 1.5, 0.5);
  glow.position.y = 2;
  g.add(flame, glow);
  return { group: g, flame, glow };
}

export function well(): THREE.Group {
  return prop('well', () => {
    const m = new Model();
    for (let r = 0; r < 4; r++) for (let i = 0; i < 12; i++) {
      const a = ((i + (r % 2) * 0.5) / 12) * Math.PI * 2;
      m.add(bx(0.37, 0.2, 0.22, 0.045), STONE, { ...stone, at: [Math.sin(a) * 0.68, 0.1 + r * 0.19, Math.cos(a) * 0.68], rot: [0, a, 0], paint: tinted(0.72 + chance(r, i) * 0.45) });
    }
    m.add(new THREE.CircleGeometry(0.62, 24), 0x0e4a5a, { at: [0, 0.5, 0], rot: [-Math.PI / 2, 0, 0], roughness: 0.05 });
    for (const x of [-1, 1]) m.add(bx(0.13, 1.5, 0.13), Wood.dark, { ...wood, at: [x * 0.72, 1.3, 0] });
    m.add(cyl(0.07, 0.07, 1.5, 12).rotateZ(Math.PI / 2), Wood.warm, { ...wood, grain: 'x', at: [0, 1.55, 0] });
    rod(m, [0, 1.5, 0.05], [0, 1.08, 0.05], 0.015, ROPE);
    m.add(cyl(0.15, 0.11, 0.24, 14), Wood.mid, { ...wood, at: [0, 0.96, 0.05] });
    for (const ry of [0, Math.PI]) tiles(m, 1.9, 0.8, 0.5, Paint.terracotta, [0, 1.95, 0], ry);
    return m;
  });
}

/** Pennants on a slack line between two points. */
export function bunting(m: Model, a: P3, b: P3, colors: number[]): void {
  const n = Math.max(4, Math.round(Math.hypot(b[0] - a[0], b[2] - a[2]) / 0.42));
  const pt = (t: number): P3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - Math.sin(t * Math.PI) * 0.45, a[2] + (b[2] - a[2]) * t];
  slack(m, a, b, 0.45, 0.014, ROPE, 14);
  for (let i = 0; i < n; i++) {
    const p = pt((i + 0.15) / n);
    const q = pt((i + 0.85) / n);
    const swell = (chance(i, 81) - 0.5) * 0.14;
    m.add(surface((u, v) => {
      const k = 0.5 + (u - 0.5) * (1 - v);
      return [p[0] + (q[0] - p[0]) * k + swell * v, p[1] + (q[1] - p[1]) * k - v * 0.36, p[2] + (q[2] - p[2]) * k + swell * v];
    }, 2, 4), colors[i % colors.length], cloth);
  }
}

/** Driftwood fingerpost. Each arm is [label, direction]. */
export function signpost(labels: [string, number][]): THREE.Group {
  const g = prop('fingerpost', () => {
    const m = new Model();
    m.add(cyl(0.075, 0.1, 2.3, 12), Wood.warm, { ...wood, at: [0, 1.15, 0] });
    m.add(new THREE.SphereGeometry(0.11, 14, 10), GOLD, { ...gold, at: [0, 2.36, 0] });
    for (let i = 0; i < 4; i++) m.add(bx(0.28, 0.16, 0.24, 0.05), STONE_DARK, { ...stone, at: [Math.cos(i * 1.6) * 0.17, 0.06, Math.sin(i * 1.6) * 0.17], rot: [0, i, 0] });
    return m;
  });
  labels.forEach(([text, dir], i) => {
    const arm = lettered(text, 1.35, 0.32, ['#a5252e', '#12707a', '#b57a14'][i % 3], '#fff3d6');
    arm.position.set(Math.cos(dir) * 0.52, 2.02 - i * 0.38, -Math.sin(dir) * 0.52);
    arm.rotation.set(0, dir, 0);
    if (Math.cos(dir) < -0.2) arm.rotation.y += Math.PI;
    g.add(arm);
  });
  return g;
}

// ------------------------------------------------------------------ the fort

export const FORT_HALF = 3.25;

/**
 * Cannon Key's fort: sloped walls of dressed coral stone, four round
 * bastions, and wide arches east and west so the path can cross the yard.
 */
export function fort(): { group: THREE.Group; flag: THREE.Mesh; guns: { at: THREE.Vector3; yaw: number }[] } {
  const S = FORT_HALF;
  const H = 1.5;
  const m = new Model();
  /** A course of blocks from a to b, leaning in as it rises. */
  const wall = (ax: number, az: number, bxx: number, bz: number) => {
    const len = Math.hypot(bxx - ax, bz - az);
    const ry = Math.atan2(-(bz - az), bxx - ax);
    const n = Math.max(1, Math.round(len / 0.62));
    for (let r = 0; r < 5; r++) {
      const off = r % 2 ? 0.5 : 0;
      for (let i = 0; i < n + (off ? 1 : 0); i++) {
        const a = Math.max(0, i - off) / n;
        const b = Math.min(n, i + 1 - off) / n;
        const t = (a + b) / 2;
        const id = Math.round((ax + bxx * 3 + az * 7 + bz) * 10) + i;
        m.add(bx(len * (b - a) * 0.985, H / 5 - 0.012, 0.86 - r * 0.045, 0.035), STONE, { ...stone, at: [ax + (bxx - ax) * t, (r + 0.5) * (H / 5), az + (bz - az) * t], rot: [0, ry, 0], paint: tinted(0.78 + chance(id, r) * 0.38) });
      }
    }
    m.add(bx(len, 0.12, 0.86, 0.03), STONE_DARK, { ...stone, at: [(ax + bxx) / 2, H + 0.05, (az + bz) / 2], rot: [0, ry, 0] });
    const c = Math.max(2, Math.round(len / 0.85));
    for (let i = 0; i < c; i++) for (const o of [-1, 1]) {
      const t = (i + 0.5) / c;
      m.add(bx(0.46, 0.34, 0.2, 0.04), STONE, { ...stone, at: [ax + (bxx - ax) * t + Math.sin(ry) * o * 0.31, H + 0.26, az + (bz - az) * t + Math.cos(ry) * o * 0.31], rot: [0, ry, 0], paint: tinted(0.85 + chance(i, o + 4) * 0.3) });
    }
  };
  const G = 1.32;
  wall(-S, -S, S, -S);
  wall(-S, S, S, S);
  for (const x of [-S, S]) {
    wall(x, -S, x, -G);
    wall(x, G, x, S);
    // Arch over the road, one wedge at a time.
    for (let i = 0; i < 11; i++) {
      const a = ((i + 0.5) / 11) * Math.PI;
      m.add(bx(0.95, 0.4, 0.46, 0.05), i === 5 ? Paint.mustard : STONE_DARK, { ...stone, at: [x, 1.42 + Math.sin(a) * 1.18, Math.cos(a) * 1.5], rot: [-a + Math.PI / 2, 0, 0], paint: tinted(0.85 + chance(i, 91) * 0.3) });
    }
    for (const s of [-1, 1]) {
      m.add(bx(1, 1.6, 0.5, 0.06), STONE_DARK, { ...stone, at: [x, 0.8, s * 1.55] });
      lantern(m, [x + Math.sign(x) * 0.62, 1.55, s * 1.62], 1);
    }
    for (let i = -3; i <= 3; i++) m.add(new THREE.ConeGeometry(0.045, 0.26, 6), IRON, { ...iron, at: [x, 2.12 - Math.abs(i) * 0.12, i * 0.3], rot: [Math.PI, 0, 0] });
  }
  // Bastions: coursed drums with corbelled tops and peaked tile caps on the landward pair.
  for (const x of [-S, S]) for (const z of [-S, S]) {
    for (let r = 0; r < 8; r++) for (let i = 0; i < 12; i++) {
      const a = ((i + (r % 2) * 0.5) / 12) * Math.PI * 2;
      const R = 1.02 - r * 0.018;
      m.add(bx(0.55, 0.28, 0.4, 0.04), STONE, { ...stone, at: [x + Math.sin(a) * R, 0.14 + r * 0.29, z + Math.cos(a) * R], rot: [0, a, 0], paint: tinted(0.72 + chance(r * 12 + i, x + z) * 0.42) });
    }
    m.add(cyl(1.25, 1.08, 0.22, 28), STONE_DARK, { ...stone, at: [x, 2.42, z] });
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2;
      m.add(bx(0.48, 0.4, 0.24, 0.04), STONE, { ...stone, at: [x + Math.sin(a) * 1.1, 2.7, z + Math.cos(a) * 1.1], rot: [0, a, 0], paint: tinted(0.85 + chance(i, 95) * 0.3) });
    }
    m.add(cyl(1, 1, 0.06, 24), Wood.mid, { ...wood, grain: 'x', at: [x, 2.55, z] });
    m.add(bx(0.12, 0.5, 0.1, 0.02), 0x120c12, { at: [x, 1.5, z + Math.sign(z) * 1.13] });
    if (z < 0) {
      for (let i = 0; i < 4; i++) rod(m, [x + Math.cos(i * 1.57 + 0.78) * 0.85, 2.5, z + Math.sin(i * 1.57 + 0.78) * 0.85], [x + Math.cos(i * 1.57 + 0.78) * 0.85, 3.6, z + Math.sin(i * 1.57 + 0.78) * 0.85], 0.06, Wood.dark, { finish: 'wood', seg: 7 });
      const cone = surface((u, v) => {
        const row = v * 6;
        const R = 1.35 * (1 - v) + (1 - (row - Math.floor(Math.min(row, 5.999)))) * 0.06 + Math.abs(Math.sin(u * 42)) * 0.05 * (1 - v);
        const a = -u * Math.PI * 2;
        return [Math.cos(a) * R, v * 1.25, Math.sin(a) * R];
      }, 96, 18);
      m.add(cone, Paint.terracotta, { at: [x, 3.5, z], finish: 'plaster', roughness: 0.8, paint: (c, px, y, pz) => void c.multiplyScalar(0.75 + chance(Math.floor(Math.atan2(pz, px) * 6.7), Math.floor(y * 4.8)) * 0.45) });
      m.add(new THREE.SphereGeometry(0.13, 14, 10), GOLD, { ...gold, at: [x, 4.82, z] });
    }
  }
  const guns: { at: THREE.Vector3; yaw: number }[] = [];
  const gun = (x: number, y: number, z: number, ry: number) => {
    cannonParts(m, [x, y, z], ry);
    guns.push({ at: new THREE.Vector3(x + Math.sin(ry) * 1.3, y + 0.6, z + Math.cos(ry) * 1.3), yaw: ry - Math.PI / 2 });
  };
  gun(S, 2.58, S, Math.PI / 4);
  gun(-S, 2.58, S, -Math.PI / 4);
  for (const x of [-1.15, 1.15]) gun(x, H + 0.1, S - 0.1, 0);
  // Yard: powder tent, shot, spare timber along the back wall, clear of the road.
  boards(m, [0, 0.05, -2.45], 4.2, 0.9, Wood.mid, { rot: [-Math.PI / 2, 0, 0], depth: 0.08 });
  awning(m, 0, 1.65, -2.9, 4.2, 1.0, Paint.navy);
  for (const x of [-2, 2]) rod(m, [x, 0, -1.92], [x, 1.25, -1.92], 0.05, Wood.dark, { finish: 'wood', seg: 8 });
  for (let i = 0; i < 5; i++) {
    m.add(cyl(0.2, 0.2, 0.5, 14), Wood.warm, { ...wood, at: [-1.6 + i * 0.5, 0.34, -2.5] });
    for (const y of [0.2, 0.48]) m.add(new THREE.TorusGeometry(0.2, 0.02, 4, 16), IRON, { ...iron, at: [-1.6 + i * 0.5, y, -2.5], rot: [Math.PI / 2, 0, 0] });
  }
  const group = solid(m, true);
  const pole = new Model();
  pole.add(cyl(0.05, 0.09, 4.4, 12), Wood.dark, { ...wood, at: [-S, 4.6, S - 0.2] });
  pole.add(new THREE.SphereGeometry(0.12, 14, 10), GOLD, { ...gold, at: [-S, 6.85, S - 0.2] });
  group.add(solid(pole));
  const f = flag(1.7, 1.15);
  f.position.set(-S, 6.1, S - 0.2);
  group.add(f);
  return { group, flag: f, guns };
}

// ------------------------------------------------------------------ the light

/** Banded lighthouse with a railed gallery and a glowing lens; returns the beam pivot to spin. */
export function lighthouse(): { group: THREE.Group; beam: THREE.Object3D } {
  const l = prop('lighthouse', () => {
    const m = new Model();
    const H = 5.6;
    const r = (y: number) => 1.12 - 0.46 * (y / H) ** 0.8;
    m.add(cyl(1.42, 1.6, 0.5, 40), STONE_DARK, { ...stone, at: [0, 0.2, 0] });
    for (let i = 0; i < 16; i++) m.add(bx(0.56, 0.32, 0.35, 0.06), STONE, { ...stone, at: [Math.sin(i * 0.3927) * 1.36, 0.42, Math.cos(i * 0.3927) * 1.36], rot: [0, i * 0.3927, 0], paint: tinted(0.75 + chance(i, 101) * 0.4) });
    // Paint spirals up the tower.
    for (let k = 0; k < 2; k++) m.add(surface((u, v) => {
      const y = v * H;
      const a = (u + k) * Math.PI + v * Math.PI * 2.6;
      return [Math.sin(a) * r(y), 0.4 + y, Math.cos(a) * r(y)];
    }, 20, 40), k ? Paint.crimson : 0xfaf0dc, { finish: 'plaster', roughness: 0.6, paint: (c, _x, y) => void c.multiplyScalar(0.82 + 0.18 * THREE.MathUtils.smoothstep(y, 0.4, 1.6)) });
    for (const [a, y] of [[0.25, 2.3], [-0.5, 3.6], [0.4, 4.7]]) {
      const R = r(y - 0.4) + 0.01;
      m.add(bx(0.34, 0.5, 0.12, 0.04), Wood.dark, { ...wood, at: [Math.sin(a) * R, y, Math.cos(a) * R], rot: [0, a, 0] });
      m.add(bx(0.22, 0.36, 0.15, 0.03), LAMP, { at: [Math.sin(a) * R, y, Math.cos(a) * R], rot: [0, a, 0], glow: 1 });
    }
    boards(m, [0, 0.98, 1.12], 0.62, 1.05, Paint.teal, { n: 4 });
    m.add(bx(0.86, 0.14, 0.24, 0.04), STONE, { ...stone, at: [0, 1.58, 1.12] });
    // Gallery.
    const T = H + 0.4;
    m.add(cyl(1.05, 0.72, 0.26, 36), STONE, { ...stone, at: [0, T + 0.05, 0] });
    for (let i = 0; i < 18; i++) {
      const a = i * 0.34907;
      rod(m, [Math.cos(a) * 0.98, T + 0.15, Math.sin(a) * 0.98], [Math.cos(a) * 0.98, T + 0.58, Math.sin(a) * 0.98], 0.018, IRON, { finish: 'metal', seg: 5 });
    }
    for (const y of [0.38, 0.58]) m.add(new THREE.TorusGeometry(0.98, 0.026, 8, 40), IRON, { ...iron, at: [0, T + y, 0], rot: [Math.PI / 2, 0, 0] });
    // Lantern room: ribbed lens behind glazing bars under a copper dome.
    for (let i = 0; i < 7; i++) m.add(new THREE.TorusGeometry(0.3 * Math.sin(((i + 1.3) / 8.6) * Math.PI) + 0.06, 0.06, 10, 28), 0xffdf8a, { at: [0, T + 0.32 + i * 0.115, 0], rot: [Math.PI / 2, 0, 0], glow: 2.4, roughness: 0.05 });
    for (let i = 0; i < 8; i++) {
      const a = i * 0.7854;
      rod(m, [Math.cos(a) * 0.56, T + 0.15, Math.sin(a) * 0.56], [Math.cos(a) * 0.56, T + 1.2, Math.sin(a) * 0.56], 0.028, Paint.crimson, { finish: 'metal' });
    }
    m.add(new THREE.LatheGeometry([[0.78, 0], [0.74, 0.08], [0.62, 0.3], [0.38, 0.5], [0.12, 0.6], [0.09, 0.76], [0.001, 0.8]].map(([x, y]) => new THREE.Vector2(x, y)), 36), 0x3f9a86, { at: [0, T + 1.2, 0], metalness: 0.5, roughness: 0.35 });
    m.add(new THREE.SphereGeometry(0.1, 14, 10), GOLD, { ...gold, at: [0, T + 2.05, 0] });
    return m;
  }, true);
  const top = 6.68;
  const glow = glowSprite(0xffe2a0, 3.6, 0.6);
  glow.position.y = top;
  l.add(glow);
  const pivot = new THREE.Group();
  pivot.position.y = top;
  // A beam that fades out along its length and toward its edges.
  const geo = new THREE.CylinderGeometry(0.12, 1.5, 13, 24, 1, true).translate(0, -6.5, 0).rotateZ(Math.PI / 2);
  const shaft = new THREE.Mesh(
    geo,
    new THREE.ShaderMaterial({
      vertexShader: 'varying float vK; varying vec3 vN; varying vec3 vP; void main() { vK = uv.y; vN = normalMatrix * normal; vec4 p = modelViewMatrix * vec4(position, 1.0); vP = p.xyz; gl_Position = projectionMatrix * p; }',
      fragmentShader: 'varying float vK; varying vec3 vN; varying vec3 vP; void main() { float soft = abs(dot(normalize(vN), normalize(vP))); gl_FragColor = vec4(vec3(1.0, 0.88, 0.6), vK * vK * soft * soft * 0.2); }',
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    }),
  );
  shaft.rotation.z = -0.1;
  pivot.add(shaft);
  l.add(pivot);
  return { group: l, beam: pivot };
}

// ------------------------------------------------------------------ carved stone

/** The skull Skull Island is named for: worn sea-cliff bone with a cave for a mouth, facing +z. */
export function skullRock(): THREE.Group {
  return prop('skull', () => {
    const m = new Model();
    const dome = blend(0.7, ellipsoid([0, 2.3, -0.6], [2.75, 2.15, 2.5]), ellipsoid([0, 0.9, 0.1], [1.75, 1.35, 1.9]), mirror(ellipsoid([1.6, 1.25, 0.75], [0.75, 0.48, 0.75])), mirror(limb([0.35, 2.5, 1.55], [1.85, 2.45, 1.05], 0.38, 0.32)));
    const cut = carve(0.22, dome, mirror(ellipsoid([0.95, 1.75, 1.75], [0.62, 0.56, 1.0])), limb([0, 1.35, 1.7], [0, 0.98, 2.3], 0.12, 0.3), block([0, -0.02, 1.3], [1.08, 0.5, 1.4], 0.35), limb([0.6, 4.6, 0.6], [1.5, 3.6, 1.3], 0.05, 0.09), limb([1.5, 3.6, 1.3], [1.3, 3.1, 1.75], 0.09, 0.05));
    const worn: Sdf = ripple(cut, (x, y, z) => (Math.sin(y * 7 + Math.sin(x * 1.7) * 1.2 + z * 0.8) * 0.5 + Math.sin(x * 3.1 + y) * Math.sin(z * 2.7) * 0.5) * 0.045);
    const moss = new THREE.Color(0x4f8a34);
    const damp = new THREE.Color(0x7a6a58);
    m.sculpt(worn, 0xe2cfab, { cell: 0.1, min: [-3, -0.7, -3.3], max: [3, 4.6, 2.5], finish: 'stone', paint: (c, x, y, z) => {
      c.lerp(damp, 1 - THREE.MathUtils.smoothstep(y, -0.3, 0.7));
      c.lerp(moss, THREE.MathUtils.smoothstep(y + Math.sin(x * 2.2 + z) * 0.35, 3.6, 4.2) * 0.9);
    } });
    for (let i = -3; i <= 3; i++) m.add(bx(0.27, 0.44, 0.3, 0.08), 0xf4e8cc, { ...stone, at: [i * 0.29, 0.5 - Math.abs(i) * 0.03, 1.98 - Math.abs(i) * 0.07], rot: [0.06, i * 0.09, chance(i + 5) * 0.1], paint: tinted(0.85 + chance(i + 9) * 0.2) });
    // Someone has lit a fire behind the eyes.
    for (const s of [-1, 1]) m.add(new THREE.SphereGeometry(0.24, 18, 12), 0xff8a24, { at: [s * 0.95, 1.7, 1.15], glow: 3 });
    m.add(new THREE.SphereGeometry(0.5, 18, 12), 0xff6a14, { at: [0, 0.15, 0.2], glow: 1.4, scale: [1.6, 0.6, 0.6] });
    return m;
  });
}

/** Mossy stone guardian of the climb; two moods. */
export function guardian(kind: number): THREE.Group {
  return prop(`guardian:${kind}`, () => {
    const m = new Model();
    const face = blend(0.12, block([0, 0.95, 0], [0.5, 0.95, 0.42], 0.2), block([0, 1.42, 0.38], [0.52, 0.12, 0.16], 0.08), limb([0, 1.32, 0.46], [0, 0.98, 0.62], 0.09, 0.15), mirror(block([0.56, 1.1, -0.02], [0.1, 0.36, 0.16], 0.08)), block([0, 0.42, 0.34], [0.36, 0.16, 0.16], 0.1));
    const cut = carve(0.05, face, mirror(ellipsoid([0.24, 1.2, 0.46], [0.13, 0.08, 0.12])), kind ? ellipsoid([0, 0.68, 0.5], [0.26, 0.11, 0.16]) : block([0, 0.66, 0.5], [0.28, 0.035, 0.14], 0.03));
    const moss = new THREE.Color(0x5a8a30);
    m.sculpt(ripple(cut, (x, y, z) => Math.sin(x * 9 + y * 5) * Math.sin(z * 8 - y * 7) * 0.012), 0x94836f, { cell: 0.055, min: [-0.75, -0.05, -0.5], max: [0.75, 2, 0.85], finish: 'stone', paint: (c, x, y, z) => void c.lerp(moss, THREE.MathUtils.smoothstep(y + Math.sin(x * 6 + z * 5) * 0.12, 1.62, 1.86)) });
    for (const s of [-1, 1]) m.add(new THREE.SphereGeometry(0.06, 14, 10), 0x4affc8, { at: [s * 0.24, 1.2, 0.4], glow: 1.8 });
    m.add(cyl(0.72, 0.8, 0.22, 7), 0x7a6b58, { ...stone, at: [0, 0.06, 0.05] });
    for (let i = 0; i < 7; i++) m.add(new THREE.ConeGeometry(0.1, 0.42, 4), [Paint.crimson, Paint.mustard, Paint.teal][i % 3], { at: [(i - 3) * 0.13, 2.02 - Math.abs(i - 3) * 0.04, -0.05], rot: [0, 0, -(i - 3) * 0.13], scale: [1, 1, 0.3], finish: 'fur' });
    return m;
  });
}

/** Signal mast at a tidal crossing. `set(k)` hoists the pennant: 1 open, 0 shut. */
export function tideMast(tide: 'low' | 'high'): THREE.Group & { set(k: number): void } {
  const g = prop('tidemast', () => {
    const m = new Model();
    m.add(cyl(0.05, 0.075, 2.9, 12), Paint.cream, { ...wood, at: [0, 1.45, 0], paint: (c, _x, y) => void (Math.floor((y + 1.45) / 0.36) % 2 && c.setHex(Paint.crimson)) });
    m.add(new THREE.SphereGeometry(0.09, 14, 10), GOLD, { ...gold, at: [0, 2.95, 0] });
    for (let i = 0; i < 5; i++) m.add(bx(0.3, 0.2, 0.26, 0.06), STONE_DARK, { ...stone, at: [Math.cos(i * 1.257) * 0.2, 0.07, Math.sin(i * 1.257) * 0.2], rot: [0, i, 0] });
    return m;
  }) as unknown as THREE.Group & { set(k: number): void };
  const color = tide === 'low' ? Paint.mustard : 0x1f7fd0;
  const pennant = prop(`pennant:${tide}`, () => {
    const m = new Model();
    m.add(surface((u, v) => [0.05 + u * 0.95, (v - 0.5) * 0.5 * (1 - u * 0.75), Math.sin(u * 5) * 0.06], 12, 3), color, { ...cloth, glow: 0.12 });
    m.add(surface((u, v) => [0.05 + u * 0.2, (v - 0.5) * 0.51 * (1 - u * 0.16), Math.sin(u * 1.05) * 0.06 + 0.006], 3, 3), Paint.cream, cloth);
    return m;
  }, true);
  g.add(pennant);
  g.set = (k) => {
    pennant.position.y = 0.75 + k * 1.85;
    pennant.scale.set(1, 1, 1).multiplyScalar(0.72 + k * 0.38);
    pennant.rotation.z = (1 - k) * -1.05;
  };
  g.set(0);
  return g;
}
