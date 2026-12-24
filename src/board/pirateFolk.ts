import * as THREE from 'three';
import { Model } from '../render/model';
import { ball, blend, block, carve, ellipsoid, limb, overlap, type Sdf } from '../render/sculpt';
import { bead, bx, cloth, gold, GOLD, Paint, prop } from './pirateKit';

/** The cove's townsfolk and their parrot, sculpted. */

export interface Npc {
  group: THREE.Group;
  arm: THREE.Object3D;
  phase: number;
}

export interface FolkOptions {
  shirt: number;
  skin: number;
  hat?: 'tricorn' | 'bandana' | 'straw' | 'none';
  hatColor?: number;
  beard?: number;
  hair?: number;
  pants?: number;
  apron?: number;
  phase?: number;
}

/** Stocky little islanders. One arm is free to wave or work. */
export function pirateNpc(o: FolkOptions): Npc {
  const hat = o.hat ?? 'none';
  const hatColor = o.hatColor ?? (hat === 'tricorn' ? 0x2a2436 : hat === 'straw' ? 0xe0b45c : Paint.crimson);
  const hair = o.hair ?? o.beard ?? 0x3a2418;
  const pants = o.pants ?? Paint.navy;
  const group = prop(`folk:${[o.shirt, o.skin, hat, hatColor, o.beard, hair, pants, o.apron].join()}`, () => {
    const m = new Model();
    const cell = 0.032;
    m.sculpt(blend(0.06, ...[-1, 1].map((s) => limb([s * 0.09, 0.3, 0], [s * 0.11, 0.09, 0.01], 0.095, 0.085))), pants, { cell, min: [-0.24, -0.02, -0.14], max: [0.24, 0.42, 0.16], ...cloth });
    m.sculpt(blend(0.03, ...[-1, 1].map((s) => ellipsoid([s * 0.115, 0.05, 0.04], [0.085, 0.06, 0.135]))), 0x3b2217, { cell, min: [-0.22, -0.02, -0.12], max: [0.22, 0.14, 0.2], roughness: 0.4 });
    const torso = blend(0.08, ellipsoid([0, 0.5, 0], [0.205, 0.22, 0.17]), ellipsoid([0, 0.36, 0.01], [0.215, 0.13, 0.18]), limb([-0.17, 0.62, 0], [-0.29, 0.4, 0.03], 0.075, 0.062));
    m.sculpt(torso, o.shirt, { cell, min: [-0.38, 0.2, -0.22], max: [0.24, 0.74, 0.24], ...cloth });
    if (o.apron !== undefined) m.sculpt(overlap(0.02, ellipsoid([0, 0.44, 0.012], [0.225, 0.26, 0.195]), (_x, y) => y - 0.6, (_x, _y, z) => 0.06 - z), o.apron, { cell: 0.026, min: [-0.24, 0.16, 0], max: [0.24, 0.66, 0.24], ...cloth });
    m.add(new THREE.TorusGeometry(0.195, 0.028, 8, 28), 0x3b2217, { at: [0, 0.38, 0.005], rot: [Math.PI / 2, 0, 0], scale: [1.06, 0.92, 1] });
    m.add(bx(0.08, 0.07, 0.03, 0.01), GOLD, { ...gold, at: [0, 0.38, 0.195] });
    m.add(new THREE.SphereGeometry(0.058, 14, 10), o.skin, { at: [-0.31, 0.36, 0.04], finish: 'skin' });
    // Head: round cheeks, a strong nose and proper ears.
    m.sculpt(blend(0.05, ellipsoid([0, 0.93, 0], [0.215, 0.205, 0.195]), ellipsoid([0, 0.85, 0.03], [0.17, 0.12, 0.165]), ball(0, 0.9, 0.205, 0.042), ball(-0.21, 0.92, 0, 0.045), ball(0.21, 0.92, 0, 0.045)), o.skin, { cell, min: [-0.28, 0.68, -0.22], max: [0.28, 1.16, 0.27], finish: 'skin' });
    for (const s of [-1, 1]) {
      m.add(bead(0.043), 0xfffaf2, { at: [s * 0.082, 0.955, 0.17], scale: [0.85, 1.1, 0.6], roughness: 0.2 });
      m.add(bead(0.027), 0x20141c, { at: [s * 0.078, 0.955, 0.192], scale: [0.9, 1.15, 0.6], roughness: 0.08 });
      m.add(new THREE.CapsuleGeometry(0.013, 0.06, 4, 8), hair, { at: [s * 0.085, 1.025, 0.18], rot: [0, 0, Math.PI / 2 + s * 0.2] });
    }
    if (o.beard !== undefined) {
      m.sculpt(carve(0.02, blend(0.05, ellipsoid([0, 0.8, 0.07], [0.19, 0.15, 0.15]), limb([0, 0.74, 0.12], [0, 0.6, 0.14], 0.1, 0.035)), ellipsoid([0, 0.88, 0.2], [0.075, 0.02, 0.08])), o.beard, { cell: 0.028, min: [-0.22, 0.52, -0.1], max: [0.22, 0.98, 0.28], finish: 'fur' });
      m.pair(new THREE.CapsuleGeometry(0.024, 0.09, 5, 10), o.beard, { at: [0.055, 0.862, 0.215], rot: [0, 0, 1.25], finish: 'fur' });
    } else m.add(new THREE.TorusGeometry(0.045, 0.01, 4, 14, Math.PI), 0x6a2a24, { at: [0, 0.855, 0.193], rot: [-0.15, 0, Math.PI] });
    const cap = (up: number): Sdf => overlap(0.02, ellipsoid([0, 0.94, -0.012], [0.232, 0.225, 0.215]), (_x, y, z) => up - y + z * 0.35);
    if (hat !== 'bandana') m.sculpt(cap(0.98), hair, { cell: 0.028, min: [-0.26, 0.82, -0.25], max: [0.26, 1.2, 0.24], finish: 'fur' });
    if (hat === 'bandana') {
      m.sculpt(blend(0.03, cap(1.0), ball(-0.12, 0.98, -0.2, 0.05), limb([-0.13, 0.97, -0.21], [-0.2, 0.8, -0.27], 0.04, 0.02), limb([-0.11, 0.97, -0.22], [-0.07, 0.78, -0.28], 0.04, 0.02)), hatColor, { cell: 0.028, min: [-0.27, 0.72, -0.33], max: [0.27, 1.2, 0.25], ...cloth });
      for (let i = 0; i < 9; i++) m.add(bead(0.018), Paint.cream, { at: [Math.cos(i * 2.4) * 0.17, 1.11 - (i % 3) * 0.02 + 0.015, Math.sin(i * 2.4) * 0.14], scale: [1, 0.5, 1] });
    } else if (hat === 'tricorn') {
      // Brim pinned up on three sides.
      const brim: Sdf = (x, y, z) => {
        const a = Math.atan2(x, z);
        const r = Math.hypot(x, z);
        const lift = 0.19 * Math.max(0, (r - 0.17) / 0.15) * (0.5 - 0.5 * Math.cos(a * 3)) ;
        const R = 0.33 + 0.05 * Math.cos(a * 3);
        return Math.max(Math.abs(y - 1.1 - lift) - 0.026, r - R) * 0.6;
      };
      m.sculpt(blend(0.03, brim, ellipsoid([0, 1.12, 0], [0.18, 0.15, 0.17])), hatColor, { cell: 0.026, min: [-0.42, 1.02, -0.42], max: [0.42, 1.38, 0.42], ...cloth });
      m.add(bead(0.045), Paint.cream, { at: [0, 1.17, 0.18], scale: [1, 1, 0.5] });
      m.add(new THREE.CapsuleGeometry(0.03, 0.24, 5, 10), Paint.crimson, { at: [-0.2, 1.33, -0.03], rot: [0.3, 0, 0.7], finish: 'fur' });
    } else if (hat === 'straw') {
      m.sculpt(blend(0.03, (x, y, z) => Math.max(Math.abs(y - 1.08 + Math.hypot(x, z) * 0.1) - 0.028, Math.hypot(x, z) - 0.37) * 0.8, block([0, 1.17, 0], [0.16, 0.09, 0.155], 0.08)), hatColor, { cell: 0.028, min: [-0.42, 0.98, -0.42], max: [0.42, 1.3, 0.42], ...cloth });
      m.add(new THREE.TorusGeometry(0.165, 0.022, 4, 24), Paint.teal, { at: [0, 1.12, 0], rot: [Math.PI / 2, 0, 0] });
    }
    return m;
  });
  const arm = prop(`arm:${o.shirt}:${o.skin}`, () =>
    new Model()
      .add(new THREE.CapsuleGeometry(0.066, 0.2, 6, 14), o.shirt, { ...cloth, at: [0, -0.12, 0] })
      .add(new THREE.TorusGeometry(0.062, 0.018, 4, 16), Paint.cream, { ...cloth, at: [0, -0.24, 0], rot: [Math.PI / 2, 0, 0] })
      .add(new THREE.SphereGeometry(0.06, 14, 10), o.skin, { at: [0, -0.3, 0], finish: 'skin' })
      .add(bead(0.022), o.skin, { at: [-0.05, -0.29, 0.02], finish: 'skin' }),
  );
  arm.position.set(0.2, 0.62, 0);
  arm.rotation.z = 0.2;
  group.add(arm);
  return { group, arm, phase: o.phase ?? 0 };
}

/** Scarlet, gold and blue macaw. */
export function parrot(): THREE.Group {
  return prop('parrot', () => {
    const m = new Model();
    const blue = new THREE.Color(0x1f6fd0);
    const yellow = new THREE.Color(0xffc21f);
    m.sculpt(blend(0.07, ellipsoid([0, 0.3, 0], [0.14, 0.21, 0.13]), ball(0, 0.56, 0.05, 0.125)), 0xd4232c, { cell: 0.024, min: [-0.2, 0.05, -0.2], max: [0.2, 0.72, 0.22], finish: 'fur' });
    for (const s of [-1, 1]) {
      m.add(new THREE.SphereGeometry(0.14, 16, 12), 0xd4232c, { at: [s * 0.125, 0.3, -0.04], scale: [0.38, 1.35, 0.85], rot: [0.25, 0, s * 0.12], finish: 'fur', paint: (c, _x, y) => void c.lerp(y > -0.02 ? yellow : blue, y > 0.06 ? 0 : 1) });
      m.add(new THREE.SphereGeometry(0.052, 14, 10), 0xfff4e4, { at: [s * 0.085, 0.585, 0.11], scale: [0.6, 1, 0.8] });
      m.add(bead(0.022), 0x14101a, { at: [s * 0.112, 0.595, 0.125], roughness: 0.08 });
      m.add(new THREE.CapsuleGeometry(0.018, 0.08, 4, 8), 0x4a4048, { at: [s * 0.05, 0.07, 0.03] });
    }
    m.sculpt(limb([0, 0.57, 0.16], [0, 0.49, 0.235], 0.05, 0.012), 0x2a2228, { cell: 0.016, min: [-0.07, 0.45, 0.08], max: [0.07, 0.64, 0.27], roughness: 0.3 });
    for (let i = -1; i <= 1; i++) m.add(new THREE.CapsuleGeometry(0.03, 0.34, 4, 8), i ? 0x1f6fd0 : 0xd4232c, { at: [i * 0.035, 0.02, -0.2], rot: [0.55, 0, i * 0.12], scale: [1, 1, 0.4], finish: 'fur' });
    return m;
  });
}
