import * as THREE from 'three';
import { Model, modelMesh } from '../render/model';
import { ball, blend, carve, ellipsoid, limb, mirror, ripple } from '../render/sculpt';
import { bead, chance, prop, surface, type P3 } from './pirateKit';

/** Sharks, dolphins, turtles, reef fish, coral, and the thing in the deep. */

/** A whole shark, since the water is clear enough to see it. Swims toward +z. */
export function shark(): THREE.Group {
  return prop('shark', () => {
    const m = new Model();
    const belly = new THREE.Color(0xe6eef2);
    const body = blend(0.12, ellipsoid([0, 0, 0.1], [0.34, 0.32, 0.95]), limb([0, 0, -0.5], [0, 0.03, -1.35], 0.2, 0.06), ellipsoid([0, 0.03, 0.85], [0.21, 0.16, 0.36]));
    const fins = blend(0.05, body, limb([0, 0.25, 0.05], [0, 0.78, -0.3], 0.1, 0.025), limb([0, 0.02, -1.3], [0, 0.55, -1.72], 0.07, 0.02), limb([0, 0.02, -1.3], [0, -0.32, -1.55], 0.06, 0.02), mirror(limb([0.24, -0.1, 0.3], [0.85, -0.22, -0.15], 0.1, 0.025)));
    m.sculpt(fins, 0x5a7890, { cell: 0.055, min: [-0.95, -0.42, -1.85], max: [0.95, 0.9, 1.3], roughness: 0.35, paint: (c, _x, y) => void c.lerp(belly, THREE.MathUtils.smoothstep(-y, 0.02, 0.16)) });
    m.pair(bead(0.045), 0x101018, { at: [0.17, 0.06, 0.95], roughness: 0.08 });
    for (let i = 0; i < 3; i++) m.pair(new THREE.CapsuleGeometry(0.01, 0.16, 3, 6), 0x3a4f60, { at: [0.325 - i * 0.004, 0, 0.5 - i * 0.1], rot: [0.2, 0, 0] });
    return m;
  });
}

export function dolphin(): THREE.Group {
  return prop('dolphin', () => {
    const m = new Model();
    const belly = new THREE.Color(0xf2f6fa);
    const f = blend(0.09, ellipsoid([0, 0, 0.1], [0.3, 0.3, 0.82]), limb([0, 0, -0.45], [0, 0.04, -1.15], 0.18, 0.055), ball(0, 0.05, 0.7, 0.235), limb([0, -0.03, 0.88], [0, -0.06, 1.2], 0.08, 0.05), limb([0, 0.24, 0], [0, 0.56, -0.26], 0.09, 0.025), mirror(limb([0, 0.04, -1.1], [0.36, 0.05, -1.36], 0.06, 0.03)), mirror(limb([0.22, -0.12, 0.35], [0.48, -0.36, 0.08], 0.08, 0.03)));
    m.sculpt(f, 0x3f6f9e, { cell: 0.05, min: [-0.56, -0.46, -1.45], max: [0.56, 0.68, 1.3], roughness: 0.18, paint: (c, _x, y, z) => void c.lerp(belly, THREE.MathUtils.smoothstep(-y - z * 0.04, 0.03, 0.17)) });
    m.pair(bead(0.036), 0x101018, { at: [0.205, 0.06, 0.78], roughness: 0.05 });
    return m;
  });
}

export function turtle(): { group: THREE.Group; flippers: THREE.Object3D[] } {
  const g = prop('turtle', () => {
    const m = new Model();
    const dark = new THREE.Color(0x4c3a16);
    // Scutes: hexes swell out of the shell with dark seams between them.
    const seam = (x: number, z: number) => Math.min(Math.abs(Math.sin(x * 7.5)), Math.abs(Math.sin(x * 3.75 + z * 6.5)), Math.abs(Math.sin(x * 3.75 - z * 6.5)));
    m.sculpt(carve(0.03, ripple(ellipsoid([0, 0, 0], [0.6, 0.33, 0.7]), (x, y, z) => (y > 0.02 ? Math.min(0.03, seam(x, z) * 0.07) : 0)), (_x, y) => y + 0.03), 0x9a7a2c, { cell: 0.04, min: [-0.68, -0.06, -0.78], max: [0.68, 0.42, 0.78], roughness: 0.4, paint: (c, x, _y, z) => void c.lerp(dark, 1 - THREE.MathUtils.smoothstep(seam(x, z), 0.05, 0.3)) });
    m.add(new THREE.SphereGeometry(0.62, 28, 12), 0xe8d59a, { scale: [0.98, 0.16, 1.12], at: [0, -0.04, 0] });
    m.sculpt(blend(0.05, ellipsoid([0, 0.05, 0.86], [0.15, 0.14, 0.19]), limb([0, 0, 0.55], [0, 0.03, 0.8], 0.12, 0.1), limb([0, -0.02, -0.65], [0, -0.04, -0.85], 0.06, 0.02)), 0x4f9a62, { cell: 0.035, min: [-0.2, -0.14, -0.9], max: [0.2, 0.24, 1.08], roughness: 0.6 });
    m.pair(bead(0.03), 0x101018, { at: [0.115, 0.1, 0.93], roughness: 0.05 });
    return m;
  });
  const flippers: THREE.Object3D[] = [];
  for (const [x, z, len] of [[-0.48, 0.42, 0.75], [0.48, 0.42, 0.75], [-0.42, -0.5, 0.4], [0.42, -0.5, 0.4]] as const) {
    const s = Math.sign(x);
    const f = prop(`flipper:${s}:${len}`, () => new Model().sculpt(limb([0, 0, 0], [s * len * 0.85, 0, -len * 0.55], 0.11, 0.07), 0x4f9a62, { cell: 0.035, min: [Math.min(0, s * len) - 0.12, -0.12, -len * 0.7], max: [Math.max(0, s * len) + 0.12, 0.12, 0.12], scale: [1, 0.4, 1.15], roughness: 0.6 }));
    f.position.set(x, 0, z);
    f.userData.side = s;
    g.add(f);
    flippers.push(f);
  }
  return { group: g, flippers };
}

/** Finger-length reef fish; `tint` on the crowd recolors it. */
export const fishModel = (): Model => {
  const m = new Model();
  m.add(new THREE.SphereGeometry(0.1, 10, 8), 0xffffff, { scale: [0.45, 1, 1.7], roughness: 0.25, paint: (c, _x, _y, z) => void (Math.abs(z - 0.03) < 0.02 && c.setHex(0x202030)) });
  m.add(new THREE.ConeGeometry(0.09, 0.14, 4), 0xffffff, { at: [0, 0, -0.21], rot: [Math.PI / 2, 0, 0], scale: [0.3, 1, 1] });
  return m;
};

/** Branching and brain corals for the shallows. */
export function coralModel(kind: number): Model {
  const m = new Model();
  if (kind === 0) {
    for (let i = 0; i < 9; i++) {
      const a = i * 2.4;
      const r = 0.1 + chance(i) * 0.16;
      const h = 0.35 + chance(i, 3) * 0.35;
      const tip: P3 = [Math.cos(a) * (r + 0.18), h, Math.sin(a) * (r + 0.18)];
      m.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new THREE.Vector3(0, 0, 0), new THREE.Vector3(Math.cos(a) * r, h * 0.5, Math.sin(a) * r), new THREE.Vector3(...tip)]), 5, 0.045, 5), 0xffffff, { roughness: 0.8 });
      m.add(bead(0.058), 0xffffff, { at: tip, glow: 0.15 });
    }
  } else m.sculpt(ripple(ellipsoid([0, 0.05, 0], [0.42, 0.32, 0.38]), (x, y, z) => Math.sin(x * 19 + Math.sin(z * 14) * 1.8) * Math.sin(y * 9 + z * 6) * 0.022), 0xffffff, { cell: 0.065, min: [-0.48, -0.05, -0.44], max: [0.48, 0.44, 0.44], roughness: 0.85 });
  return m;
}

// ------------------------------------------------------------------ the deep

export interface Kraken {
  group: THREE.Group;
  /** Poses every arm for clock time t. */
  update(t: number): void;
}

const RINGS = 22;
const SIDES = 12;

/** Grumpy old kraken with a barnacled brow and arms that really bend. */
export function kraken(): Kraken {
  const group = new THREE.Group();
  const skin = 0x7a3fa0;
  const pale = new THREE.Color(0xf0a8b8);
  group.add(prop('kraken', () => {
    const m = new Model();
    const deep = new THREE.Color(0x3a1d66);
    const head = blend(0.45, ellipsoid([0, 1.7, -0.35], [1.75, 2.1, 1.65]), ellipsoid([0, 0.5, 0.4], [1.75, 1.0, 1.45]), mirror(ellipsoid([0.85, 1.25, 1.15], [0.62, 0.42, 0.5])));
    const sockets = carve(0.12, ripple(head, (x, y, z) => Math.max(0, Math.sin(x * 4.1 + y) * Math.sin(y * 3.3 - z * 2) - 0.72) * 0.22), mirror(ball(0.82, 0.98, 1.75, 0.42)));
    m.sculpt(sockets, skin, { cell: 0.13, min: [-2.4, -0.7, -2.2], max: [2.4, 4, 2.3], roughness: 0.28, paint: (c, x, y, z) => void c.lerp(deep, THREE.MathUtils.smoothstep(Math.sin(x * 2.3 + z) * Math.sin(y * 2.1 + x) + y * 0.12, 0.35, 0.9) * 0.8) });
    for (const s of [-1, 1]) {
      m.add(new THREE.SphereGeometry(0.44, 24, 18), 0xffd84a, { at: [s * 0.82, 0.95, 1.52], roughness: 0.08, glow: 0.35 });
      m.add(new THREE.SphereGeometry(0.3, 18, 12), 0x140a1c, { at: [s * 0.8, 0.93, 1.74], scale: [1.05, 0.4, 0.82], roughness: 0.05 });
      m.add(new THREE.SphereGeometry(0.06, 10, 8), 0xffffff, { at: [s * 0.8 + 0.12, 1.08, 1.93], glow: 0.6 });
      for (let i = 0; i < 4; i++) m.add(new THREE.ConeGeometry(0.12 + chance(i, s + 2) * 0.08, 0.2, 8), 0xe0d4c0, { at: [s * (0.7 + chance(i, 4) * 0.8), 2.5 + chance(i, 5) * 0.8, 0.75 + chance(i, 6) * 0.2], rot: [0.9, 0, -s * 0.4], finish: 'stone' });
    }
    return m;
  }));

  const spots: [number, number, number, number][] = [[-3.2, 1.1, 0.5, 0.42], [3.1, 0.7, -0.5, 0.4], [-1.7, 2.9, 0.2, 0.34], [2.1, 3, -0.2, 0.34], [-3.4, -1.6, 0.7, 0.4], [3.5, -1.7, -0.7, 0.38]];
  const ring = new THREE.Vector3();
  const p = new THREE.Vector3();
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  const arms = spots.map(([x, z, lean, r], k) => {
    const geo = surface(() => [0, 0, 0], SIDES, RINGS);
    const col = new Float32Array((SIDES + 1) * (RINGS + 1) * 3);
    const base = new THREE.Color(skin);
    const c = new THREE.Color();
    for (let j = 0; j <= RINGS; j++) for (let i = 0; i <= SIDES; i++) {
      const a = (i / SIDES) * Math.PI * 2;
      c.copy(base).lerp(pale, THREE.MathUtils.smoothstep(Math.cos(a), 0.45, 0.85));
      c.toArray(col, (j * (SIDES + 1) + i) * 3);
    }
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    geo.setAttribute('surf', new THREE.BufferAttribute(new Float32Array((SIDES + 1) * (RINGS + 1) * 4).map((_, i) => [0, 0.28, 0, 0][i % 4]), 4));
    const mesh = modelMesh(geo);
    mesh.frustumCulled = false;
    mesh.position.set(x, -0.6, z);
    group.add(mesh);
    return { mesh, lean, r, phase: k * 1.4, turn: Math.atan2(-x, 6) };
  });

  const update = (t: number) => {
    for (const arm of arms) {
      const pos = arm.mesh.geometry.getAttribute('position') as THREE.BufferAttribute;
      p.set(0, 0, 0);
      q.identity();
      const step = 5.4 / RINGS;
      for (let j = 0; j <= RINGS; j++) {
        const k = j / RINGS;
        const curl = k * k * 0.34;
        q.multiply(new THREE.Quaternion().setFromEuler(e.set(Math.sin(t * 1.5 + arm.phase - k * 4) * 0.09 + curl, 0, Math.cos(t * 1.1 + arm.phase - k * 3) * 0.06 - arm.lean * 0.06)));
        // Suckers bulge along the pale side.
        const thick = arm.r * (1 - k * 0.88);
        for (let i = 0; i <= SIDES; i++) {
          const a = (i / SIDES) * Math.PI * 2;
          const bump = Math.cos(a) > 0.75 && j % 2 ? 1.22 : 1;
          ring.set(Math.sin(a) * thick, 0, Math.cos(a) * thick * bump).applyQuaternion(q).add(p);
          pos.setXYZ(j * (SIDES + 1) + i, ring.x, ring.y, ring.z);
        }
        p.add(ring.set(0, step, 0).applyQuaternion(q));
      }
      pos.needsUpdate = true;
      arm.mesh.geometry.computeVertexNormals();
      arm.mesh.rotation.y = arm.turn;
    }
  };
  update(0);
  return { group, update };
}
