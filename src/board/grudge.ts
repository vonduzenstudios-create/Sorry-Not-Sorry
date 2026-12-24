import * as THREE from 'three';
import { cachedModel, Model } from '../render/model';
import { bevelCylinder } from '../render/refine';
import { ball, blend, carve, ellipsoid, limb, lock, mirror, taper, type Sdf } from '../render/sculpt';

const FUR = 0x9c2f58;
const FUR_DARK = 0x4a1436;
const HORN = 0xffdf9e;

/**
 * The Grudge: the board villain. A shaggy, sulking heap of mulberry fur with
 * curled horns, one snaggle-toothed underbite and a crown two sizes too small.
 */
export function makeGrudge(): THREE.Group {
  const g = new THREE.Group();
  g.add(
    cachedModel('grudge', () => {
      const m = new Model();
      const dark = new THREE.Color(FUR_DARK);
      const belly = new THREE.Color(0xf0a07a);
      const gullet = new THREE.Color(0x2a0f2e);
      const mix = THREE.MathUtils.smoothstep;
      // Heavy brow, sagging belly, no neck.
      const heap = blend(0.35, ellipsoid([0, 0.78, 0], [1.08, 0.74, 0.92]), ellipsoid([0, 1.42, 0.02], [0.82, 0.68, 0.74]));
      const brow = mirror(limb([0.08, 1.56, 0.76], [0.55, 1.78, 0.56], 0.13, 0.1));
      const mouth = ellipsoid([0, 1.02, 0.98], [0.44, 0.13, 0.32]);
      const shag: Sdf[] = [];
      for (let ring = 0; ring < 3; ring++) {
        const n = 15 - ring * 2;
        for (let i = 0; i < n; i++) {
          const a = ((i + ring * 0.5) / n) * Math.PI * 2;
          const front = Math.sin(a);
          if (front > 0.4) continue;
          const y = 0.55 + ring * 0.5;
          const r = [1.02, 0.98, 0.8][ring];
          const at = (k: number, yy: number): [number, number, number] => [Math.cos(a) * r * k, yy, Math.sin(a) * r * 0.86 * k];
          shag.push(lock([at(0.92, y + 0.2), at(1.03, y - 0.06), at(1.1, y - 0.33 + (i % 3) * 0.04)], taper(0.19, 0.02), 6));
        }
      }
      const form = carve(0.06, blend(0.07, heap, brow, ...shag), mouth, mirror(ball(0.31, 1.44, 0.84, 0.17)));
      m.sculpt(form, FUR, {
        cell: 0.046,
        min: [-1.45, -0.02, -1.3],
        max: [1.45, 2.25, 1.25],
        finish: 'fur',
        paint: (c, x, y, z) => {
          c.lerp(dark, 1 - mix(y, 0.05, 0.95));
          c.lerp(belly, z > 0.4 ? mix(1 - Math.hypot(x / 0.62, (y - 0.58) / 0.42), 0, 0.4) : 0);
          c.lerp(gullet, 1 - mix(mouth(x, y, z), 0.0, 0.05));
        },
      });
      // Eyes set deep under the brow.
      for (const s of [-1, 1]) {
        m.add(new THREE.SphereGeometry(0.165, 32, 24), 0xfff3c2, { at: [s * 0.31, 1.44, 0.7], roughness: 0.1 });
        m.add(new THREE.SphereGeometry(0.085, 28, 20), 0xff5a2a, { at: [s * 0.285, 1.43, 0.81], scale: [1, 1, 0.55], roughness: 0.1, glow: 0.7 });
        m.add(new THREE.SphereGeometry(0.044, 20, 14), 0x1a0b20, { at: [s * 0.278, 1.43, 0.853], scale: [1, 1.2, 0.5], roughness: 0.1 });
        // Ram's horns.
        const curl = lock([[s * 0.5, 1.84, 0.05], [s * 0.86, 2.14, -0.02], [s * 1.16, 1.98, 0.08], [s * 1.12, 1.68, 0.22], [s * 0.96, 1.66, 0.32]], (t) => 0.165 * (1 - t * 0.82) * (1 + Math.sin(t * 60) * 0.045), 26);
        m.sculpt(curl, HORN, { cell: 0.032, min: [s > 0 ? 0.25 : -1.4, 1.4, -0.25], max: [s > 0 ? 1.4 : -0.25, 2.4, 0.5], roughness: 0.4, paint: (c, x) => void c.lerp(new THREE.Color(0x8a4f3a), 1 - mix(Math.abs(x), 0.5, 0.85)) });
        // Big folded arms and clawed feet.
        const arm = blend(0.08, limb([s * 0.9, 1.12, 0.1], [s * 1.08, 0.72, 0.42], 0.25, 0.22), limb([s * 1.08, 0.72, 0.42], [s * 0.62, 0.66, 0.88], 0.2, 0.19), ellipsoid([s * 0.5, 0.66, 0.94], [0.21, 0.18, 0.16]));
        m.sculpt(arm, FUR, { cell: 0.044, min: [s > 0 ? 0.2 : -1.42, 0.38, -0.25], max: [s > 0 ? 1.42 : -0.2, 1.45, 1.2], finish: 'fur' });
        const foot = carve(0.03, ellipsoid([s * 0.48, 0.13, 0.62], [0.3, 0.2, 0.36]), (_x, y) => y);
        m.sculpt(foot, FUR_DARK, { cell: 0.045, min: [s > 0 ? 0.1 : -0.85, -0.05, 0.2], max: [s > 0 ? 0.85 : -0.1, 0.4, 1.05], finish: 'fur' });
        for (let i = -1; i <= 1; i++) {
          m.add(new THREE.ConeGeometry(0.052, 0.17, 18), HORN, { at: [s * 0.48 + i * 0.15, 0.07, 0.97 - Math.abs(i) * 0.05], rot: [1.45, 0, 0], roughness: 0.3 });
          m.add(new THREE.ConeGeometry(0.036, 0.13, 18), HORN, { at: [s * 0.34, 0.66 + i * 0.09, 1.02], rot: [1.3, 0, s * 1.1], roughness: 0.3 });
        }
        // Underbite fangs, one longer than the other.
        m.add(new THREE.ConeGeometry(0.068, s > 0 ? 0.27 : 0.18, 22), 0xfff6de, { at: [s * 0.22, 1.04, 0.8], rot: [0.1, 0, s * -0.12], roughness: 0.2 });
      }
      m.add(new THREE.SphereGeometry(0.1, 28, 20), 0x2a1238, { at: [0, 1.26, 0.77], scale: [1.35, 0.85, 0.8], roughness: 0.15 });
      // The stolen crown, worn at an angle.
      const [cx, cy, cz] = [0.1, 2.14, 0.06];
      m.add(bevelCylinder(0.27, 0.25, 0.13, 40, 0.03, 3), 0xffc02e, { at: [cx, cy, cz], rot: [0.05, 0, -0.18], metalness: 0.8, roughness: 0.25, glow: 0.12 });
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        const [px, pz] = [Math.sin(a) * 0.245, Math.cos(a) * 0.245];
        m.add(new THREE.ConeGeometry(0.075, 0.2, 18), 0xffc02e, { at: [cx + px + 0.03, cy + 0.14 - px * 0.18, cz + pz], rot: [0.05, 0, -0.18], metalness: 0.8, roughness: 0.25, glow: 0.12 });
        m.add(new THREE.SphereGeometry(0.036, 16, 12), i % 2 ? 0xff4d6a : 0x54e0ff, { at: [cx + px + 0.05, cy + 0.255 - px * 0.18, cz + pz], roughness: 0.1, glow: 0.5 });
      }
      return m;
    }),
  );
  return g;
}
