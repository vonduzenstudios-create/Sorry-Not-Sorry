import * as THREE from 'three';
import { Model } from '../render/model';
import { ellipsoid, limb, blend, ripple } from '../render/sculpt';
import { bead, chance, leafCluster, prop, rod, wood, type P3 } from './pirateKit';

/** Palms, jungle trees and undergrowth. */

/** One arching frond: a stout rib with rows of folded leaflets drooping off both sides. */
function frond(m: Model, root: THREE.Vector3, yaw: number, len: number, lift: number, shade: number, n = 17): void {
  const dir = new THREE.Vector3(Math.cos(yaw), 0, Math.sin(yaw));
  const side = new THREE.Vector3(-dir.z, 0, dir.x);
  const at = (t: number) => root.clone().addScaledVector(dir, len * (t - t * t * 0.16)).setY(root.y + lift * Math.sin(t * 2.1) * len * 0.42 - t * t * len * 0.52);
  const pos: number[] = [];
  for (let i = 1; i <= n; i++) {
    const t = i / n;
    const a = at(t - 0.03);
    const along = at(Math.min(1, t + 0.05)).sub(a).normalize();
    const L = len * (n < 12 ? 0.4 : 0.34) * Math.sin(Math.min(1, t * 0.86 + 0.16) * Math.PI) ** 0.7 + 0.05;
    for (const s of [-1, 1]) {
      const droop = 0.34 + chance(i, s + shade * 7) * 0.25;
      const tip = a.clone().addScaledVector(side, s * L * 0.88).addScaledVector(along, L * 0.6);
      tip.y -= L * droop;
      const mid = a.clone().lerp(tip, 0.45).addScaledVector(along, len * 0.034);
      mid.y += L * 0.13;
      const b = at(Math.min(1, t + 0.012));
      const tri = s > 0 ? [a, tip, mid, a, mid, b] : [a, mid, tip, a, b, mid];
      for (const v of tri) pos.push(v.x, v.y, v.z);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
  g.computeVertexNormals();
  // Lean every normal skyward so the crown lights as one soft mass.
  const nor = g.getAttribute('normal');
  for (let i = 0; i < nor.count; i++) nor.setXYZ(i, nor.getX(i) * 0.5 + dir.x * 0.25, Math.abs(nor.getY(i)) * 0.5 + 0.7, nor.getZ(i) * 0.5 + dir.z * 0.25);
  g.normalizeNormals();
  const tipColor = new THREE.Color(0xa8c23a);
  m.add(g, 0x2f8a2c, { finish: 'foliage', roughness: 0.5, paint: (c, x, _y, z) => void c.lerp(tipColor, THREE.MathUtils.smoothstep(Math.hypot(x - root.x, z - root.z) / len, 0.35, 1.05) * 0.75).multiplyScalar(0.8 + shade * 0.4) });
  const rib = new THREE.CatmullRomCurve3([0, 0.33, 0.66, 1].map(at));
  m.add(new THREE.TubeGeometry(rib, 9, len * 0.013, 4), 0x9aa83c, {});
}

/**
 * Coconut palm. Three characters of trunk are shared by every palm on the
 * board and scaled to the height asked for.
 */
export function palmTree(height = 3): THREE.Group {
  const kind = Math.abs(Math.round(height * 10)) % 3;
  const H = 3;
  const g = prop(`palm:${kind}`, () => {
    const m = new Model();
    const lean = 0.5 + kind * 0.32;
    const curve = (t: number) => new THREE.Vector3(lean * t * t, H * t, Math.sin(t * 3 + kind) * 0.08);
    const rings = 17;
    for (let i = 0; i < rings; i++) {
      const a = curve(i / rings);
      const b = curve((i + 1.12) / rings);
      const r = 0.105 + 0.1 * (1 - i / rings) ** 2.4 + (i === 0 ? 0.03 : 0);
      rod(m, [a.x, a.y, a.z], [b.x, b.y, b.z], r * 0.9, i % 2 ? 0x9a7650 : 0x866240, { finish: 'wood', seg: 11, r2: r * 1.16 });
    }
    const top = curve(1);
    for (let i = 0; i < 11; i++) frond(m, top, i * 2.39996 + kind, 1.5 + chance(i, kind) * 0.45, i < 4 ? 1.15 : 0.35 + chance(i, kind + 4) * 0.3, chance(i, kind + 9));
    // Dead frond skirts and nuts.
    for (let i = 0; i < 5; i++) {
      const a = i * 1.257 + kind;
      m.add(new THREE.ConeGeometry(0.05, 0.42, 5), 0x9c7a3e, { ...wood, at: [top.x + Math.cos(a) * 0.13, top.y - 0.18, top.z + Math.sin(a) * 0.13], rot: [Math.sin(a) * 0.5, 0, -Math.cos(a) * 0.5 + Math.PI] });
    }
    for (let i = 0; i < 4; i++) m.add(new THREE.SphereGeometry(0.115, 16, 12), i % 2 ? 0x6a4422 : 0x7f9a34, { at: [top.x + Math.cos(i * 1.7) * 0.19, top.y - 0.17, top.z + Math.sin(i * 1.7) * 0.19], scale: [1, 1.15, 1], finish: 'fur' });
    return m;
  }, true);
  g.children[0].scale.setScalar(height / H);
  return g;
}

/** Broadleaf giants for the jungle: buttressed trunk, layered crown, hanging vines. */
export function jungleTreeModel(kind: number): Model {
  const m = new Model();
  const h = 1.7 + kind * 0.3;
  const roots = Array.from({ length: 5 }, (_, i) => {
    const a = i * 1.257 + kind;
    return limb([Math.cos(a) * 0.08, 0.5, Math.sin(a) * 0.08], [Math.cos(a) * 0.46, -0.05, Math.sin(a) * 0.46], 0.13, 0.06);
  });
  m.sculpt(ripple(blend(0.12, limb([0, 0, 0], [0.08, h, 0], 0.2, 0.13), limb([0.05, h * 0.62, 0], [0.55, h + 0.15, 0.2], 0.09, 0.06), limb([0.05, h * 0.7, 0], [-0.5, h + 0.2, -0.15], 0.09, 0.06), ...roots), (x, y, z) => Math.sin(Math.atan2(z, x) * 7 + y * 1.5) * 0.012), 0x6f4a2c, { cell: 0.11, min: [-0.6, -0.1, -0.6], max: [0.7, h + 0.3, 0.6], finish: 'wood' });
  const crowns = [
    [[0, 1.0, 0, 0.92], [0.72, 0.62, 0.25, 0.64], [-0.7, 0.68, -0.15, 0.66], [0.1, 0.6, 0.72, 0.56], [0, 0.65, -0.7, 0.55]],
    [[0, 0.75, 0, 0.8], [0.65, 0.45, -0.35, 0.6], [-0.62, 0.4, 0.3, 0.62], [0.12, 1.35, 0.1, 0.6]],
    [[-0.3, 0.7, 0.1, 0.78], [0.55, 0.95, 0, 0.75], [0.15, 0.45, 0.68, 0.52], [-0.05, 0.5, -0.66, 0.54]],
  ][kind % 3];
  const [low, high] = [[0x1f6a26, 0x6fb53a], [0x2a7a3a, 0x93c447], [0x17603a, 0x4fa85a]][kind % 3];
  leafCluster(m, crowns.map(([x, y, z, r]) => ({ at: [x, h + y - 0.3, z] as P3, r, flat: 0.82 })), 0.31, 25, low, high);
  for (let i = 0; i < 4; i++) {
    const a = i * 1.7 + kind;
    const x = Math.cos(a) * 0.65;
    const z = Math.sin(a) * 0.65;
    m.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new THREE.Vector3(x, h + 0.2, z), new THREE.Vector3(x * 1.1, h - 0.4, z * 1.1), new THREE.Vector3(x * 0.95, h - 0.9 - chance(i, kind) * 0.4, z)]), 5, 0.02, 4), 0x4f8a34, {});
  }
  return m;
}

/** Leafy shrub, some with blossoms (`flower` = 0 for none). */
export function bushModel(flower: number): Model {
  const m = new Model();
  leafCluster(m, [{ at: [0, 0.24, 0], r: 0.36, flat: 0.85 }, { at: [0.3, 0.17, 0.08], r: 0.25, flat: 0.85 }, { at: [-0.26, 0.18, 0.12], r: 0.26, flat: 0.85 }, { at: [0.02, 0.18, -0.28], r: 0.24, flat: 0.85 }], 0.15, 80, 0x226e28, 0x74b83c);
  if (!flower) return m;
  for (let i = 0; i < 9; i++) {
    const a = i * 2.4;
    const r = 0.14 + (i % 3) * 0.12;
    const at: P3 = [Math.cos(a) * r, 0.53 - r * 0.62, Math.sin(a) * r];
    for (let p = 0; p < 5; p++) m.add(bead(0.042), flower, { at: [at[0] + Math.cos(p * 1.257) * 0.045, at[1], at[2] + Math.sin(p * 1.257) * 0.045], scale: [1, 0.45, 1] });
    m.add(bead(0.024), 0xffd23f, { at: [at[0], at[1] + 0.02, at[2]] });
  }
  return m;
}

/** A clump of curved grass blades. */
export function tuftModel(): Model {
  const m = new Model();
  const pos: number[] = [];
  const nor: number[] = [];
  for (let i = 0; i < 9; i++) {
    const a = i * 2.39996;
    const r = 0.03 + chance(i, 31) * 0.13;
    const h = 0.17 + chance(i, 32) * 0.17;
    const [x, z] = [Math.cos(a) * r, Math.sin(a) * r];
    const [dx, dz] = [Math.cos(a), Math.sin(a)];
    const w = 0.02;
    const bend = 0.06 + chance(i, 33) * 0.09;
    const p = (s: number, t: number) => [x + dx * bend * t * t - dz * w * s * (1 - t * 0.9), h * t, z + dz * bend * t * t + dx * w * s * (1 - t * 0.9)];
    for (const v of [p(-1, 0), p(1, 0), p(1, 0.55), p(-1, 0), p(1, 0.55), p(-1, 0.55), p(-1, 0.55), p(1, 0.55), p(0, 1)]) {
      pos.push(...v);
      nor.push(dx * 0.25, 1, dz * 0.25);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(nor), 3));
  g.normalizeNormals();
  const tip = new THREE.Color(0xa6cf4a);
  return m.add(g, 0x3f8f28, { roughness: 0.75, paint: (c, _x, y) => void c.lerp(tip, THREE.MathUtils.smoothstep(y, 0.04, 0.32)) });
}

/** Low rosette of broad, ribbed leaves. */
export function fernModel(): Model {
  const m = new Model();
  for (let i = 0; i < 8; i++) frond(m, new THREE.Vector3(0, 0.05, 0), i * 2.39996, 0.62 + chance(i, 41) * 0.2, 1.3, 0.3 + chance(i, 42) * 0.5, 10);
  return m;
}

/** Wildflowers on stalks. */
export function flowerModel(color: number): Model {
  const m = new Model();
  for (let i = 0; i < 4; i++) {
    const a = i * 2.4;
    const [x, z, h] = [Math.cos(a) * 0.1, Math.sin(a) * 0.1, 0.16 + chance(i, 51) * 0.14];
    rod(m, [x * 0.6, 0, z * 0.6], [x, h, z], 0.009, 0x3f8f28, { finish: 'plain', seg: 3 });
    for (let p = 0; p < 5; p++) m.add(bead(0.03), color, { at: [x + Math.cos(p * 1.257) * 0.034, h, z + Math.sin(p * 1.257) * 0.034], scale: [1, 0.5, 1] });
    m.add(bead(0.02), 0xffc62e, { at: [x, h + 0.012, z] });
  }
  return m;
}

/** Weathered boulder; three shapes. */
export function rockModel(kind: number): Model {
  const m = new Model();
  const s = kind * 5.3;
  const low = new THREE.Color(0x4a5a34);
  m.sculpt(
    // Planes sliced off a lumpy ball give flat, chipped faces.
    (x, y, z) => {
      let d = ellipsoid([0, 0.1, 0], [1, 0.8, 0.9])(x, y, z);
      for (let i = 0; i < 9; i++) {
        const a = i * 2.4 + s;
        const e = -0.5 + chance(i, kind) * 1.3;
        const c = Math.cos(e);
        d = Math.max(d, x * Math.cos(a) * c + y * Math.sin(e) + z * Math.sin(a) * c - 0.66 - chance(i, kind + 3) * 0.16);
      }
      return d + Math.sin(x * 7 + s) * Math.sin(y * 6) * Math.sin(z * 7) * 0.02;
    },
    0xa08a78,
    { cell: 0.12, min: [-1.1, -0.8, -1.1], max: [1.1, 1, 1.1], finish: 'stone', paint: (c, _x, y) => void c.lerp(low, 1 - THREE.MathUtils.smoothstep(y, -0.35, 0.05)).multiplyScalar(0.9 + y * 0.15) },
  );
  return m;
}
