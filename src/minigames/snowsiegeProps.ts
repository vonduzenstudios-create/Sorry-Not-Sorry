import * as THREE from 'three';
import { cachedModel, Model } from '../render/model';
import { bevelBox, bevelCylinder } from '../render/refine';
import { ball, blend, ellipsoid, limb, lock, ripple, type V3 } from '../render/sculpt';
import { beam, boulder, bunting, conifer, cord, dice, fbm2, ground, noise2, scatter, sheet, smooth, type Spot } from './landscape';

/*
 * Snowball Siege is fought in a mountain clearing at dusk: lamplight on blue
 * snow, a cabin with its stove lit, a frozen pond and a fort of ice bricks.
 */

const SNOW = 0xd3e1f6;
const DEEP = 0x8fb0e4;
const LAMP = 0xffc45e;
const IRON = 0x3f3c4c;
const POND = { x: -11.6, z: 2.6, rx: 3.3, rz: 4.2 };

interface Field {
  halfX: number;
  start: number;
  goal: number;
}

function snowY(f: Field, x: number, z: number): number {
  const out = Math.max(Math.abs(x) - f.halfX - 0.6, f.start - 2.4 - z);
  const pond = 1 - smooth(Math.hypot((x - POND.x) / POND.rx, (z - POND.z) / POND.rz), 0.92, 1.18);
  const bank = smooth(out, 0, 1.6) * (0.55 + noise2(x * 0.45, z * 0.45, 2) * 0.55);
  const hills = smooth(out, 4, 22) * fbm2(x * 0.09, z * 0.09, 5) * 7;
  const trod = (fbm2(x * 1.3, z * 1.3, 9) - 0.5) * 0.07;
  return (bank + hills) * (1 - pond) - pond * 0.12 + trod * (1 - pond) - 0.02;
}

export function makeSnowfield(f: Field): THREE.Group {
  const g = new THREE.Group();
  const deep = new THREE.Color(DEEP);
  const pink = new THREE.Color(0xf6d9e2);
  const ice = new THREE.Color(0x2f7fb8);
  const r = dice(12);
  // Lines of old footprints wandering across the clearing.
  const prints: [number, number][] = [];
  for (let t = 0; t < 7; t++) {
    let x = r(-5, 5);
    for (let z = f.start; z < f.goal + 1; z += 0.62) {
      x += Math.sin(z * 0.8 + t * 2) * 0.16;
      prints.push([x + (Math.round(z / 0.62) % 2 ? 0.13 : -0.13), z]);
    }
  }
  const printed = (x: number, z: number): number => {
    let d = 0;
    if (Math.abs(x) > f.halfX + 1) return 0;
    for (const [px, pz] of prints) if (Math.abs(pz - z) < 0.3 && Math.abs(px - x) < 0.2) d = Math.max(d, 1 - smooth(Math.hypot((x - px) / 0.12, (z - pz) / 0.2), 0.6, 1.15));
    return d;
  };
  g.add(
    ground('snowsiege', {
      x: [-34, 34],
      z: [-38, 13],
      cells: [300, 240],
      dense: [1.5, 1],
      height: (x, z) => snowY(f, x, z) - printed(x, z) * 0.06,
      color: SNOW,
      finish: 'plaster',
      roughness: 0.7,
      paint: (c, x, z, _y, steep) => {
        const n = fbm2(x * 0.4, z * 0.4, 8);
        c.lerp(deep, smooth(n, 0.55, 0.3) * 0.4 + smooth(steep, 0.02, 0.2) * 0.45 + printed(x, z) * 0.55).lerp(pink, smooth(n, 0.55, 0.75) * 0.4);
        const p = Math.hypot((x - POND.x) / POND.rx, (z - POND.z) / POND.rz);
        c.lerp(ice, 1 - smooth(p, 0.9, 1.02));
      },
    }),
    // The pond's glassy face, scored by skates.
    cachedModel('snow:pond', () => {
      const m = new Model();
      const at: V3 = [POND.x, -0.075, POND.z];
      m.add(new THREE.CircleGeometry(1, 96).rotateX(-Math.PI / 2), 0x5fb0dc, { at, scale: [POND.rx, 1, POND.rz], roughness: 0.06, paint: (c, x, _y, z) => void c.multiplyScalar(0.6 + 0.5 * Math.hypot(x, z)) });
      const s = dice(5);
      for (let i = 0; i < 9; i++) {
        const R = s(0.7, 2.6);
        m.add(new THREE.TorusGeometry(R, 0.018, 4, 60, s(1.2, 3.6)), 0xdff2ff, { at: [POND.x + s(-0.6, 0.6), -0.068, POND.z + s(-0.8, 0.8)], rot: [Math.PI / 2, 0, s(0, 6)], scale: [1, 1.15, 0.2] });
      }
      return m;
    }),
  );
  return g;
}

/** Lines across the field: a red runner to dash for, slalom poles, and pennants over the start. */
export function makeLines(f: Field): THREE.Group {
  const g = new THREE.Group();
  g.add(
    cachedModel('snow:lines', () => {
      const m = new Model();
      m.add(
        sheet(120, 6, (u, v) => [(u * 2 - 1) * f.halfX, 0.045 + Math.sin(u * 60) * 0.008 + noise2(u * 20, v * 3, 4) * 0.02, f.goal + 0.3 - v * 0.6]),
        0xd8283c,
        { finish: 'fabric', paint: (c, x, _y, z) => void ((Math.abs(z - f.goal) > 0.2 || Math.abs((((x * 1.25) % 1) + 1) % 1 - 0.5) + Math.abs(z - f.goal) * 2 < 0.24) && c.setHex(0xfff0d6)) },
      );
      for (const s of [-1, 1]) {
        const x = s * (f.halfX + 0.15);
        for (let i = 0; i < 6; i++) m.add(new THREE.CylinderGeometry(0.075, 0.075, 0.42, 18), i % 2 ? 0xfff0d6 : 0xd8283c, { at: [x, 0.2 + i * 0.42, f.goal], roughness: 0.3 });
        m.add(new THREE.SphereGeometry(0.13, 22, 14), 0xffc53d, { at: [x, 2.62, f.goal], finish: 'metal' });
        // Swallowtail flag curling inward.
        for (const side of [1, -1]) {
          m.add(
            sheet(22, 8, (a, v) => {
              const u = side > 0 ? a : 1 - a;
              const cut = 0.22 * smooth(u, 0.6, 1) * (1 - Math.abs(v - 0.5) * 2);
              return [x - s * (0.06 + (u - cut) * 0.95), 1.75 + v * 0.62 - u * 0.05, f.goal + Math.sin(u * 6) * 0.09 * u + side * s * -0.008];
            }),
            0xd8283c,
            { finish: 'fabric', paint: (c, _x, y) => void (Math.abs(y - 2.03) < 0.08 && c.setHex(0xfff0d6)) },
          );
        }
        // Heaped snow at the foot of each pole.
        m.add(new THREE.SphereGeometry(0.36, 28, 16), 0xe6effc, { at: [x, 0, f.goal], scale: [1, 0.55, 1], finish: 'plaster' });
        // Start posts.
        m.add(new THREE.CylinderGeometry(0.1, 0.13, 2.7, 16), 0x7a4c34, { at: [x, 1.2, f.start - 0.9], finish: 'wood' });
        m.add(new THREE.SphereGeometry(0.2, 24, 14), 0xeaf2ff, { at: [x, 2.55, f.start - 0.9], scale: [1, 0.7, 1], finish: 'plaster' });
      }
      return m;
    }),
  );
  const flags = bunting('snow', [-f.halfX - 0.15, 2.4, 0], [f.halfX + 0.15, 2.4, 0], 17, [0xd8283c, 0xf4b32c, 0x2f8fa8, 0xfff0d6], 0.6, 0.42);
  flags.position.z = f.start - 0.9;
  g.add(flags);
  return g;
}

/** Fort of packed-snow and ice bricks. Its floor is at y = 1.4, centered on (0, 0, z). */
export function makeFort(z: number, color: number): THREE.Mesh {
  return cachedModel(`snow:fort:${color}`, () => {
    const m = new Model();
    const r = dice(44);
    const brick = (x: number, y: number, bz: number, w: number, d: number, yaw = 0) => {
      const icy = r() < 0.24;
      m.add(bevelBox(w - 0.03, 0.44, d, 0.09, 3), icy ? 0x6fc4ec : [0xe2ecfa, 0xd2e0f4, 0xecf3fd][Math.floor(r(0, 3))], { at: [x, y, bz + r(-0.02, 0.02)], rot: [0, yaw, 0], ...(icy ? { roughness: 0.05, glow: 0.18 } : { finish: 'plaster' as const }) });
    };
    for (let row = 0; row < 3; row++) {
      const y = 0.23 + row * 0.45;
      for (const s of [-1, 1]) for (let i = 0; i < 6; i++) brick(-1.75 + i * 0.7 + (row % 2) * 0.12, y, z + s * 0.66, 0.7, 0.36);
      for (const s of [-1, 1]) for (let i = 0; i < 2; i++) brick(s * 1.86, y, z - 0.3 + i * 0.62, 0.36, 0.62);
    }
    m.add(bevelBox(3.6, 1.36, 1.2, 0.05), 0xcfdff5, { at: [0, 0.7, z], finish: 'plaster' });
    for (let i = 0; i < 9; i++) beam(m, [0.42, 0.06, 1.1], [0x8a5a3c, 0x9b6846, 0x7c5034][i % 3], [-1.7 + i * 0.425, 1.38, z]);
    // Merlons facing the field, low ones at the back so the thrower stays in view.
    for (let i = 0; i < 5; i++) brick(-1.8 + i * 0.9, 1.62, z - 0.68, 0.52, 0.34);
    for (const x of [-1.8, 1.8]) brick(x, 1.62, z + 0.62, 0.52, 0.34);
    // Round corner towers with conical caps and lanterns.
    for (const s of [-1, 1]) {
      const x = s * 2.35;
      for (let row = 0; row < 5; row++) for (let i = 0; i < 7; i++) {
        const a = ((i + (row % 2) * 0.5) / 7) * Math.PI * 2;
        brick(x + Math.cos(a) * 0.42, 0.23 + row * 0.45, z - 0.35 + Math.sin(a) * 0.42, 0.44, 0.26, -a + Math.PI / 2);
      }
      m.add(new THREE.CylinderGeometry(0.42, 0.42, 2.2, 24), 0xc2d6f2, { at: [x, 1.1, z - 0.35], finish: 'plaster' });
      m.add(bevelCylinder(0.62, 0.62, 0.12, 40, 0.05), 0xe8f0fc, { at: [x, 2.3, z - 0.35], finish: 'plaster' });
      m.add(new THREE.ConeGeometry(0.64, 0.8, 40), color, { at: [x, 2.72, z - 0.35], finish: 'fabric', paint: (c, px, y, pz) => void (Math.floor((Math.atan2(pz, px) / Math.PI / 2 + 1) * 10 + 0.05) % 2 && y < 0.36 && c.setHex(0xfff0d6)) });
      m.add(new THREE.SphereGeometry(0.09, 18, 12), 0xffc53d, { at: [x, 3.14, z - 0.35], finish: 'metal' });
      addLantern(m, [s * 1.36, 2.05, z - 0.66]);
    }
    // Ammunition.
    for (const [x, y, dz, R] of [[-1.35, 1.55, 0.2, 0.17], [-1.05, 1.55, 0.25, 0.16], [-1.2, 1.55, -0.08, 0.17], [-1.2, 1.78, 0.12, 0.15], [1.3, 1.55, 0.2, 0.17], [1.02, 1.55, 0.05, 0.15]]) m.add(new THREE.SphereGeometry(R, 20, 14), 0xf2f7ff, { at: [x, y, z + dz], finish: 'plaster' });
    return m;
  });
}

/** Turns a brick to face outward at angle `b` around a dome and `a` up it. */
function brickTurn(b: number, a: number): V3 {
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(-a, Math.PI / 2 - b, 0, 'YXZ'));
  const e = new THREE.Euler().setFromQuaternion(q);
  return [e.x, e.y, e.z];
}

function addLantern(m: Model, at: V3): void {
  const [x, y, z] = at;
  m.add(bevelCylinder(0.13, 0.15, 0.05, 24, 0.015), IRON, { at: [x, y - 0.17, z], finish: 'metal' });
  m.add(new THREE.CylinderGeometry(0.09, 0.1, 0.26, 20), LAMP, { at: [x, y, z], glow: 2.2 });
  for (let i = 0; i < 4; i++) m.add(new THREE.CylinderGeometry(0.011, 0.011, 0.28, 6), IRON, { at: [x + Math.cos(i * 1.57 + 0.8) * 0.115, y, z + Math.sin(i * 1.57 + 0.8) * 0.115], finish: 'metal' });
  m.add(new THREE.ConeGeometry(0.17, 0.15, 24), IRON, { at: [x, y + 0.21, z], finish: 'metal' });
  m.add(new THREE.TorusGeometry(0.045, 0.012, 8, 18), IRON, { at: [x, y + 0.31, z], finish: 'metal' });
}

/** Five snowmen, no two dressed alike. Facing +Z. */
export function makeSnowman(kind: number): THREE.Mesh {
  return cachedModel(`snow:man:${kind}`, () => {
    const m = new Model();
    const shade = new THREE.Color(0x9dbae8);
    const lean = [0.04, -0.05, 0, 0.06, -0.03][kind];
    const hy = 1.34;
    const body = blend(0.1, ellipsoid([0, 0.46, 0], [0.62, 0.53, 0.6]), ball(lean, hy, 0, 0.41), ripple(ellipsoid([0, -0.02, 0], [0.8, 0.14, 0.78]), (x, _y, z) => Math.sin(Math.atan2(z, x) * 5) * 0.04));
    m.sculpt(ripple(body, (x, y, z) => (noise2(x * 5 + y * 3, z * 5 + kind, 3) - 0.5) * 0.035), 0xe6effc, { cell: 0.045, min: [-0.9, -0.12, -0.9], max: [0.9, 1.85, 0.9], finish: 'plaster', paint: (c, _x, y) => void c.lerp(shade, 0.55 * (1 - smooth(y, 0, 0.55))) });
    const coal = 0x231f2e;
    for (const s of [-1, 1]) m.add(new THREE.SphereGeometry(0.052, 14, 10), coal, { at: [lean + s * 0.14, hy + 0.08, 0.37], roughness: 0.25 });
    for (let i = 0; i < 5; i++) m.add(new THREE.SphereGeometry(0.026, 10, 8), coal, { at: [lean + (i - 2) * 0.07, hy - 0.15 + Math.abs(i - 2) ** 2 * (kind === 1 ? -0.012 : 0.015), 0.37] });
    for (let i = 0; i < 3; i++) m.add(new THREE.SphereGeometry(0.055, 14, 10), kind % 2 ? 0xd8283c : coal, { at: [0, 0.78 - i * 0.2, 0.54 + i * 0.035 - (i === 0 ? 0.06 : 0)], roughness: 0.25 });
    m.add(new THREE.ConeGeometry(0.075, 0.42, 16), 0xf0781e, { at: [lean, hy - 0.01, 0.56], rot: [Math.PI / 2, 0, 0], roughness: 0.55, paint: (c, _x, y) => void c.multiplyScalar(0.82 + 0.18 * Math.abs(Math.sin(y * 50))) });
    for (const s of [-1, 1]) {
      const up = [0.35, -0.1, 0.5, 0.15, 0.4][(kind + (s > 0 ? 2 : 0)) % 5];
      const hand: V3 = [s * 0.98, 0.9 + up, 0.1];
      cord(m, [[s * 0.45, 0.78, 0], [s * 0.72, 0.86 + up * 0.4, 0.03], hand], 0.032, 0x5d3a26, 'wood');
      for (const k of [-0.5, 0.35]) cord(m, [hand, [s * 1.08, 0.98 + up + k * 0.16, 0.1 + k * 0.12]], 0.02, 0x5d3a26, 'wood');
    }
    const scarf = [0xd8283c, 0x2f8fa8, 0x3f9a4c, 0x8a4fd0, 0xf0a02c][kind];
    const stripe = new THREE.Color(0xfff0d6);
    const band = (c: THREE.Color, x: number, _y: number, z: number) => void (Math.floor((Math.atan2(z, x) + 4) * 4) % 2 === 0 && c.copy(stripe));
    m.add(new THREE.TorusGeometry(0.35, 0.095, 14, 48), scarf, { at: [lean * 0.6, 0.99, 0], rot: [Math.PI / 2, 0, 0], scale: [1, 1, 0.85], finish: 'fabric', paint: (c, x, y) => band(c, x, 0, y) });
    m.sculpt(lock([[0.2, 0.98, 0.33], [0.27, 0.78, 0.5], [0.24, 0.5, 0.62]], () => 0.085, 6), scarf, { cell: 0.035, min: [0.05, 0.35, 0.15], max: [0.45, 1.1, 0.8], finish: 'fabric', paint: (c, _x, y) => void (Math.floor(y * 9) % 2 === 0 && c.copy(stripe)) });
    const ty = hy + 0.32;
    if (kind === 0) {
      m.add(bevelCylinder(0.42, 0.42, 0.05, 44, 0.02), 0x2a2638, { at: [lean, ty, 0], rot: [0, 0, -0.1], finish: 'fabric' });
      m.add(bevelCylinder(0.29, 0.26, 0.44, 40, 0.03), 0x2a2638, { at: [lean + 0.02, ty + 0.23, 0], rot: [0, 0, -0.1], finish: 'fabric' });
      m.add(new THREE.CylinderGeometry(0.272, 0.268, 0.1, 40, 1, true), scarf, { at: [lean + 0.005, ty + 0.08, 0], rot: [0, 0, -0.1], scale: 1.03, finish: 'fabric' });
    } else if (kind === 1) {
      m.sculpt(ripple(ellipsoid([lean, ty - 0.04, 0], [0.4, 0.34, 0.4]), (x, _y, z) => Math.sin(Math.atan2(z, x - lean) * 16) * 0.012), scarf, { cell: 0.035, min: [-0.5, ty - 0.06, -0.5], max: [0.5, ty + 0.4, 0.5], finish: 'fabric' });
      m.add(new THREE.TorusGeometry(0.38, 0.07, 12, 44), 0xfff0d6, { at: [lean, ty - 0.02, 0], rot: [Math.PI / 2, 0, 0], finish: 'fur' });
      m.add(new THREE.SphereGeometry(0.13, 24, 16), 0xfff0d6, { at: [lean, ty + 0.38, 0], finish: 'fur' });
    } else if (kind === 2) {
      m.add(new THREE.LatheGeometry([[0, 0.42], [0.24, 0.42], [0.36, 0], [0.39, 0], [0.39, -0.03], [0.33, -0.03]].reverse().map(([x, y]) => new THREE.Vector2(x, y)), 44), 0x8fa6b8, { at: [lean, ty - 0.02, 0], rot: [0.08, 0, 0.12], finish: 'metal' });
      cord(m, [[lean - 0.38, ty, 0], [lean - 0.3, ty - 0.1, 0.32], [lean + 0.3, ty - 0.05, 0.36], [lean + 0.38, ty + 0.06, 0]], 0.016, IRON, 'metal');
    } else if (kind === 3) {
      for (const s of [-1, 1]) m.add(new THREE.SphereGeometry(0.16, 24, 16), scarf, { at: [lean + s * 0.42, hy + 0.02, 0], scale: [0.6, 1, 1], finish: 'fur' });
      m.add(new THREE.TorusGeometry(0.42, 0.035, 10, 36, Math.PI), IRON, { at: [lean, hy + 0.02, 0], finish: 'metal' });
      for (let i = 0; i < 3; i++) m.sculpt(limb([0, 0, 0], [(i - 1) * 0.13, 0.26 - Math.abs(i - 1) * 0.05, 0], 0.035, 0.015), 0x5d3a26, { cell: 0.02, min: [-0.2, -0.05, -0.05], max: [0.2, 0.32, 0.05], at: [lean, ty + 0.02, 0], finish: 'wood' });
    } else {
      // Paper crown.
      m.add(new THREE.CylinderGeometry(0.31, 0.29, 0.16, 40, 1, true), 0xffc53d, { at: [lean, ty + 0.03, 0], finish: 'metal' });
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        m.add(new THREE.ConeGeometry(0.1, 0.22, 4), 0xffc53d, { at: [lean + Math.cos(a) * 0.3, ty + 0.2, Math.sin(a) * 0.3], rot: [0, -a, 0], scale: [0.4, 1, 1], finish: 'metal' });
        m.add(new THREE.SphereGeometry(0.035, 12, 8), i % 2 ? 0xd8283c : 0x2f8fa8, { at: [lean + Math.cos(a) * 0.31, ty + 0.32, Math.sin(a) * 0.31], glow: 0.3 });
      }
    }
    return m;
  });
}

/** Cabin, lamp posts, woodpile, sled and an igloo around the clearing. */
export function makeHamlet(f: Field): THREE.Mesh {
  return cachedModel('snow:hamlet', () => {
    const m = new Model();
    const cap = { finish: 'plaster' } as const;
    // Log cabin.
    const [cx, cz] = [-12.6, -8.2];
    const cy = snowY(f, cx + 2, cz + 1) - 0.1;
    for (let i = 0; i < 8; i++) {
      const c = [0x8a5636, 0x9b6340, 0x7c4c30][i % 3];
      for (const s of [-1, 1]) {
        m.add(new THREE.CylinderGeometry(0.17, 0.17, 4.5, 16), c, { at: [cx, cy + 0.16 + i * 0.3, cz + s * 1.65], rot: [0, 0, Math.PI / 2], finish: 'wood', grain: 'x' });
        m.add(new THREE.CylinderGeometry(0.17, 0.17, 3.8, 16), c, { at: [cx + s * 1.95, cy + 0.3 + i * 0.3, cz], rot: [Math.PI / 2, 0, 0], finish: 'wood', grain: 'z' });
      }
    }
    m.add(new THREE.BoxGeometry(3.7, 2.5, 3.1), 0x5d3a28, { at: [cx, cy + 1.25, cz], finish: 'wood', grain: 'x' });
    for (const s of [-1, 1]) {
      m.add(bevelBox(5, 0.14, 2.75, 0.04), 0x6d3a34, { at: [cx, cy + 3.05, cz + s * 1.12], rot: [s * 0.72, 0, 0], finish: 'wood', grain: 'x' });
      m.sculpt(ripple((x, y, z) => { const q = [Math.abs(x) - 2.45, Math.abs(y) - 0.05, Math.abs(z) - 1.22]; return Math.hypot(Math.max(q[0], 0), Math.max(q[1], 0), Math.max(q[2], 0)) - 0.14; }, (x, _y, z) => Math.sin(x * 2.3 + s) * Math.sin(z * 3) * 0.05), 0xe8f0fc, { cell: 0.08, min: [-2.7, -0.3, -1.5], max: [2.7, 0.3, 1.5], at: [cx, cy + 3.22, cz + s * 1.08], rot: [s * 0.72, 0, 0], ...cap });
      const gable = new THREE.Shape([new THREE.Vector2(-1.7, 0), new THREE.Vector2(1.7, 0), new THREE.Vector2(0, 1.5)]);
      m.add(new THREE.ExtrudeGeometry(gable, { depth: 0.12, bevelEnabled: false }), 0x8a5636, { at: [cx + s * 1.9 - 0.06, cy + 2.45, cz], rot: [0, Math.PI / 2, 0], finish: 'wood', grain: 'z' });
    }
    for (const dx of [-1.15, 1.15]) {
      m.add(bevelBox(0.95, 0.95, 0.12, 0.03), 0xf0dcb8, { at: [cx + dx, cy + 1.45, cz + 1.8], finish: 'wood' });
      m.add(new THREE.BoxGeometry(0.75, 0.75, 0.14), LAMP, { at: [cx + dx, cy + 1.45, cz + 1.81], glow: 1.5 });
      beam(m, [0.05, 0.75, 0.05], 0xf0dcb8, [cx + dx, cy + 1.45, cz + 1.89]);
      beam(m, [0.75, 0.05, 0.05], 0xf0dcb8, [cx + dx, cy + 1.45, cz + 1.89]);
    }
    m.add(bevelBox(0.95, 1.7, 0.12, 0.04), 0x2f8fa8, { at: [cx, cy + 0.95, cz + 1.8], finish: 'wood' });
    m.add(new THREE.TorusGeometry(0.22, 0.07, 10, 30), 0x2f7d4a, { at: [cx, cy + 1.35, cz + 1.9], finish: 'foliage' });
    m.add(bevelBox(0.65, 1.7, 0.65, 0.06), 0x8a8294, { at: [cx - 1.2, cy + 4.1, cz - 0.4], finish: 'stone' });
    m.add(bevelBox(0.78, 0.2, 0.78, 0.08), 0xeaf2ff, { at: [cx - 1.2, cy + 5, cz - 0.4], ...cap });
    // Igloo.
    const [ix, iz] = [11.8, -5.6];
    const iy = snowY(f, ix, iz) - 0.15;
    const r = dice(8);
    for (let row = 0; row < 7; row++) {
      const a = (row / 7) * (Math.PI / 2) + 0.1;
      const n = Math.max(3, Math.round(15 * Math.cos(a)));
      for (let i = 0; i < n; i++) {
        const b = ((i + (row % 2) / 2) / n) * Math.PI * 2;
        const R = 1.95 * Math.cos(a);
        m.add(bevelBox((2 * Math.PI * R) / n + 0.02, 0.48, 0.34, 0.09, 3), r() < 0.2 ? 0x7fcaf0 : [0xe2ecfa, 0xd2e0f4][i % 2], { at: [ix + Math.cos(b) * R, iy + Math.sin(a) * 1.95, iz + Math.sin(b) * R], rot: brickTurn(b, a), ...cap });
      }
    }
    m.add(new THREE.SphereGeometry(1.86, 48, 24, 0, Math.PI * 2, 0, Math.PI / 2), 0xb9d0f0, { at: [ix, iy, iz], ...cap });
    m.add(new THREE.TorusGeometry(0.68, 0.2, 14, 36, Math.PI), 0xe2ecfa, { at: [ix - 0.55, iy, iz + 2.1], rot: [0, -0.26, 0], ...cap });
    m.add(new THREE.SphereGeometry(0.62, 28, 16, 0, Math.PI * 2, 0, Math.PI / 2), 0xffb04a, { at: [ix - 0.52, iy, iz + 1.95], scale: [1, 1, 0.3], glow: 0.7 });
    // Lamp posts along the field.
    for (const [x, z] of LAMPS) {
      const y = snowY(f, x, z);
      m.add(new THREE.CylinderGeometry(0.06, 0.09, 2.5, 16), IRON, { at: [x, y + 1.2, z], finish: 'metal' });
      m.add(new THREE.SphereGeometry(0.34, 24, 14), 0xeaf2ff, { at: [x, y + 0.02, z], scale: [1, 0.6, 1], ...cap });
      const s = -Math.sign(x);
      cord(m, [[x, y + 2.4, z], [x + s * 0.18, y + 2.66, z], [x + s * 0.42, y + 2.5, z]], 0.03, IRON, 'metal');
      addLantern(m, [x + s * 0.42, y + 2.18, z]);
    }
    // Woodpile and a sled.
    const [wx, wz] = [-9.6, -5.2];
    const wy = snowY(f, wx, wz);
    for (let j = 0; j < 3; j++) for (let i = 0; i < 5 - j; i++) {
      const at: V3 = [wx + 0.05, wy + 0.13 + j * 0.24, wz + (i + j / 2) * 0.28];
      m.add(new THREE.CylinderGeometry(0.135, 0.135, 1.1, 16), 0x7c4c30, { at, rot: [0, 0, Math.PI / 2], finish: 'wood', grain: 'x' });
      for (const s of [-1, 1]) m.add(bevelCylinder(0.115, 0.115, 0.03, 18), 0xe0b47c, { at: [at[0] + s * 0.55, at[1], at[2]], rot: [0, 0, Math.PI / 2], finish: 'wood' });
    }
    const [sx, sz] = [9.4, 3.4];
    const sy = snowY(f, sx, sz) + 0.05;
    const turn = 0.5;
    const on = (x: number, y: number, z: number): V3 => [sx + Math.cos(turn) * x + Math.sin(turn) * z, sy + y, sz - Math.sin(turn) * x + Math.cos(turn) * z];
    for (const s of [-1, 1]) cord(m, [on(s * 0.38, 0.04, -1), on(s * 0.38, 0.03, 0.6), on(s * 0.38, 0.12, 1.05), on(s * 0.38, 0.42, 1.22), on(s * 0.34, 0.52, 1.02)], 0.04, 0xd8283c, 'plain');
    for (let i = 0; i < 4; i++) m.add(bevelBox(0.21, 0.05, 1.8, 0.02), 0xb87a48, { at: on(-0.36 + i * 0.24, 0.32, 0), rot: [0, turn, 0], finish: 'wood', grain: 'z' });
    for (const z of [-0.6, 0.5]) for (const s of [-1, 1]) m.add(new THREE.CylinderGeometry(0.03, 0.03, 0.3, 10), IRON, { at: on(s * 0.38, 0.17, z), finish: 'metal' });
    return m;
  });
}

export const LAMPS: [number, number][] = [[-7.6, -7], [7.6, -7], [-7.6, 0.2], [7.6, 0.2]];

/** Where the lantern on each lamp post hangs. */
export function lampLights(f: Field): THREE.Vector3[] {
  return LAMPS.map(([x, z]) => new THREE.Vector3(x - Math.sign(x) * 0.42, snowY(f, x, z) + 2.18, z));
}

export function makeSnowWoods(f: Field): THREE.Group {
  const g = new THREE.Group();
  const d = dice(717);
  const spots: Spot[] = [];
  while (spots.length < 62) {
    const [x, z] = [d(-26, 26), d(-32, 9)];
    const out = Math.max(Math.abs(x) - f.halfX, f.start - 2 - z);
    if (out < 3.2) continue;
    if (Math.hypot(x + 12.6, z + 8.2) < 4.6 || Math.hypot(x - 11.8, z + 5.6) < 3.6 || Math.hypot((x - POND.x) / 1.35, (z - POND.z) / 1.35) < 3.6 || Math.hypot(x - 9.4, z - 3.4) < 1.8) continue;
    spots.push({ at: [x, snowY(f, x, z) - 0.12, z], ry: d(0, 6.28), s: d(0.95, 1.7) });
  }
  const rocks = spots.slice(0, 16).map((s, i): Spot => ({ at: [s.at[0] + d(-1.4, 1.4), s.at[1] + 0.05, s.at[2] + 1.2], ry: i, s: d(0.25, 0.6) }));
  g.add(
    scatter(conifer(0, 0x2a6a58, true, 0.17), spots.filter((_, i) => i % 3 === 0)),
    scatter(conifer(1, 0x347a5a, true, 0.17), spots.filter((_, i) => i % 3 === 1)),
    scatter(conifer(2, 0x24605a, true, 0.17), spots.filter((_, i) => i % 3 === 2)),
    scatter(boulder(6, 0x8a8aa4, 0xe6effc, 0.12), rocks),
  );
  return g;
}

/** Hand-packed snowball, radius about 0.28. */
export function makeSnowball(): THREE.Mesh {
  return cachedModel('snow:ball', () => new Model().sculpt(ripple(ball(0, 0, 0, 0.27), (x, y, z) => Math.sin(x * 22) * Math.sin(y * 19 + 1) * Math.sin(z * 21) * 0.02), 0xf0f6ff, { cell: 0.035, min: [-0.32, -0.32, -0.32], max: [0.32, 0.32, 0.32], finish: 'plaster' }));
}
