import * as THREE from 'three';
import { blend, ellipsoid, ripple, type V3 } from '../../render/sculpt';
import { C, shade, type Kit } from './kit';

/*
 * Small stock props, drawn into whatever model is being built. Each stands
 * on y = 0.
 */

export function barrel(k: Kit, color = 0x9c5a2e, scale = 1): void {
  k.within([0, 0, 0], [0, 0, 0], () => {
    const r = (y: number) => 0.26 + 0.075 * Math.sin(y * Math.PI);
    const staves = 14;
    // Staves catch the light one by one.
    for (let i = 0; i < staves; i++) {
      const a = (i / staves) * Math.PI * 2;
      const pts: V3[] = [0, 0.25, 0.5, 0.75, 1].map((t) => [Math.cos(a) * r(t) * 0.94, 0.03 + t * 0.76, Math.sin(a) * r(t) * 0.94]);
      k.tube(pts, 0.066, shade(color, 0.82 + k.roll() * 0.34), { finish: 'wood', grain: 'y', seg: 6, sides: 6 });
    }
    for (const y of [0.1, 0.27, 0.55, 0.72]) k.metal(new THREE.TorusGeometry(r(y / 0.82) + 0.045, 0.022, 6, 28), C.iron, { at: [0, y, 0], rot: [Math.PI / 2, 0, 0], scale: [1, 1, 1.8] });
    k.pole(0.24, 0.24, 0.04, shade(color, 0.85), [0, 0.77, 0], [0, 0, 0], { grain: 'x', seg: 20 });
  }, scale);
}

export function crate(k: Kit, s = 0.7, color = 0xb0763c): void {
  const t = s * 0.1;
  k.plank([s * 0.92, s * 0.92, s * 0.92], shade(color, 0.55), [0, s / 2, 0]);
  for (let f = 0; f < 4; f++) {
    k.within([0, 0, 0], [0, (f * Math.PI) / 2, 0], () => {
      k.slabs(Array.from({ length: 4 }, (_, i) => ({ size: [s * 0.94, s * 0.215, t * 0.5] as V3, at: [0, s * (0.14 + i * 0.24), s * 0.47] as V3, tint: 0.8 + k.roll() * 0.4 })), color, { finish: 'wood', grain: f % 2 ? 'z' : 'x' });
      for (const x of [-1, 1]) k.plank([s * 0.15, s, t * 0.8], shade(color, 1.12), [x * s * 0.43, s / 2, s * 0.49]);
      k.plank([s * 0.98, s * 0.13, t * 0.7], shade(color, 1.12), [0, s / 2, s * 0.49], [0, 0, 0.72]);
    });
  }
  k.slabs(Array.from({ length: 4 }, (_, i) => ({ size: [s, t * 0.6, s * 0.235] as V3, at: [0, s * 0.98, s * (-0.375 + i * 0.25)] as V3, tint: 0.85 + k.roll() * 0.3 })), color, { finish: 'wood', grain: 'x' });
}

export function sack(k: Kit): void {
  const body = ripple(blend(0.12, ellipsoid([0, 0.24, 0], [0.27, 0.27, 0.21]), ellipsoid([0, 0.5, 0], [0.09, 0.12, 0.08])), (x, y, z) => Math.sin(Math.atan2(z, x) * 9 + y * 5) * 0.012);
  k.sculpt(body, 0xcfae78, { cell: 0.036, min: [-0.32, -0.05, -0.27], max: [0.32, 0.68, 0.27], finish: 'fabric' });
  k.add(new THREE.TorusGeometry(0.085, 0.022, 8, 18), C.rope, { at: [0, 0.5, 0], rot: [Math.PI / 2, 0, 0], finish: 'fabric' });
}

/** Square bale with loose straws and twine. */
export function hayBale(k: Kit): void {
  k.plank([1, 0.54, 0.62], C.hay, [0, 0.28, 0], [0, 0, 0], { finish: 'foliage', bevel: 0.07 });
  k.slabs(
    Array.from({ length: 56 }, () => {
      const [x, y, z] = [k.jitter(0.5), 0.28 + k.jitter(0.27), k.jitter(0.31)];
      const side = Math.floor(k.roll() * 3);
      return { size: [0.24, 0.014, 0.014] as V3, at: [side === 0 ? Math.sign(x) * 0.5 : x, side === 1 ? 0.55 : y, side === 2 ? Math.sign(z) * 0.31 : z] as V3, rot: [k.jitter(1), k.jitter(1.2), k.jitter(0.6)] as V3, tint: 0.8 + k.roll() * 0.5 };
    }),
    0xf0c458,
    {},
  );
  for (const x of [-0.24, 0.24]) k.plank([0.03, 0.57, 0.65], 0x8a6434, [x, 0.28, 0], [0, 0, 0], { finish: 'fabric', bevel: 0.012 });
}

/** Hanging storm lantern, `at` its middle. */
export function lantern(k: Kit, at: V3, scale = 1): void {
  k.within(at, [0, 0, 0], () => {
    const iron = { finish: 'metal', roughness: 0.5 } as const;
    k.pole(0.12, 0.14, 0.05, C.iron, [0, -0.16, 0], [0, 0, 0], iron);
    k.add(new THREE.SphereGeometry(0.105, 20, 16), C.lamplight, { scale: [1, 1.25, 1], glow: 2 });
    for (let i = 0; i < 4; i++) k.pole(0.011, 0.011, 0.3, C.iron, [Math.cos(i * 1.571 + 0.785) * 0.12, 0, Math.sin(i * 1.571 + 0.785) * 0.12], [0, 0, 0], { ...iron, seg: 6 });
    k.pole(0.04, 0.16, 0.1, C.iron, [0, 0.19, 0], [0, 0, 0], iron);
    k.metal(new THREE.TorusGeometry(0.06, 0.012, 6, 16), C.iron, { at: [0, 0.29, 0] });
  }, scale);
}

/** Spoked wheel standing in XY, centred on the origin. */
export function wagonWheel(k: Kit, r = 0.6, color = 0x9c5a2e): void {
  k.add(new THREE.TorusGeometry(r, r * 0.075, 10, 40), color, { finish: 'wood', scale: [1, 1, 1.35] });
  k.metal(new THREE.TorusGeometry(r * 1.07, r * 0.03, 8, 40), 0x57525e, { scale: [1, 1, 3] });
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    k.strut([Math.cos(a) * r * 0.12, Math.sin(a) * r * 0.12, 0], [Math.cos(a) * r * 0.96, Math.sin(a) * r * 0.96, 0], r * 0.055, shade(color, 1.15), { rEnd: r * 0.042, seg: 8 });
  }
  k.pole(r * 0.17, r * 0.17, r * 0.42, color, [0, 0, 0], [Math.PI / 2, 0, 0], { seg: 20 });
  for (const z of [-1, 1]) k.pole(r * 0.12, r * 0.12, r * 0.1, C.iron, [0, 0, z * r * 0.23], [Math.PI / 2, 0, 0], { finish: 'metal' });
}
