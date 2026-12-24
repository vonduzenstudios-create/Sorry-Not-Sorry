import * as THREE from 'three';
import { cachedModel, Model } from '../render/model';
import { bevelBox, bevelCylinder } from '../render/refine';

const TIMBER = 0x9a5f38;
const TIMBER_LIGHT = 0xc98a55;
const IRON = 0x4b4a60;
const BRASS = 0xffbf45;

/**
 * A timber portcullis with a padlock that blocks a shortcut. `open(k)` slides
 * the bars down into the ground (0 = shut, 1 = open).
 */
export function makeGate(): THREE.Group & { open(k: number): void } {
  const g = new THREE.Group() as THREE.Group & { open(k: number): void };
  g.add(
    cachedModel('gate:frame', () => {
      const m = new Model();
      const wood = { finish: 'wood' } as const;
      const iron = { finish: 'metal', roughness: 0.5 } as const;
      for (const s of [-1, 1]) {
        const x = s * 1.1;
        m.add(bevelBox(0.52, 0.26, 0.52, 0.06, 3), 0xb9b0c0, { at: [x, 0.13, 0], finish: 'stone' });
        m.add(bevelBox(0.3, 2.1, 0.3, 0.05, 3), TIMBER, { ...wood, at: [x, 1.25, 0] });
        for (const y of [0.42, 1.7]) {
          m.add(bevelBox(0.345, 0.11, 0.345, 0.025, 2), IRON, { ...iron, at: [x, y, 0] });
          for (const d of [-0.09, 0.09]) m.add(new THREE.SphereGeometry(0.022, 14, 10), BRASS, { at: [x + d, y, 0.175], finish: 'metal' });
        }
        // Lantern on each post.
        m.add(bevelCylinder(0.13, 0.16, 0.06, 28, 0.02), IRON, { ...iron, at: [x, 2.33, 0] });
        m.add(new THREE.SphereGeometry(0.115, 28, 20), 0xffc76b, { at: [x, 2.46, 0], glow: 1.7 });
        for (let i = 0; i < 4; i++) m.add(new THREE.CapsuleGeometry(0.011, 0.2, 4, 8), IRON, { ...iron, at: [x + Math.cos(i * 1.571 + 0.785) * 0.125, 2.46, Math.sin(i * 1.571 + 0.785) * 0.125] });
        m.add(bevelCylinder(0.03, 0.17, 0.12, 28, 0.02), IRON, { ...iron, at: [x, 2.63, 0] });
        m.add(bevelBox(0.13, 0.62, 0.13, 0.03, 2), TIMBER_LIGHT, { ...wood, at: [s * 0.82, 1.83, 0], rot: [0, 0, s * 0.8] });
      }
      m.add(bevelBox(2.75, 0.27, 0.34, 0.05, 3), TIMBER, { ...wood, grain: 'x', at: [0, 2.08, 0] });
      m.add(bevelBox(0.62, 0.44, 0.1, 0.04, 3), TIMBER_LIGHT, { ...wood, grain: 'x', at: [0, 2.1, 0.2] });
      m.add(new THREE.TorusGeometry(0.075, 0.024, 12, 28), BRASS, { at: [0, 2.16, 0.26], finish: 'metal' });
      m.add(new THREE.CapsuleGeometry(0.022, 0.13, 6, 12), BRASS, { at: [0, 2.03, 0.26], finish: 'metal' });
      m.add(new THREE.CapsuleGeometry(0.016, 0.05, 6, 12), BRASS, { at: [0.035, 1.99, 0.26], rot: [0, 0, Math.PI / 2], finish: 'metal' });
      return m;
    }),
  );
  const bars = cachedModel('gate:bars', () => {
    const m = new Model();
    for (let i = 0; i < 5; i++) {
      const x = -0.76 + i * 0.38;
      m.add(bevelBox(0.15, 1.6, 0.13, 0.03, 2), TIMBER_LIGHT, { at: [x, 0.98, 0], finish: 'wood' });
      m.add(new THREE.ConeGeometry(0.085, 0.2, 20), IRON, { at: [x, 0.12, 0], rot: [Math.PI, 0, 0], finish: 'metal', roughness: 0.45 });
    }
    for (const y of [0.6, 1.4]) {
      m.add(bevelBox(1.85, 0.13, 0.19, 0.03, 2), IRON, { at: [0, y, 0], finish: 'metal', roughness: 0.5 });
      for (let i = 0; i < 5; i++) m.add(new THREE.SphereGeometry(0.03, 14, 10), BRASS, { at: [-0.76 + i * 0.38, y, 0.1], finish: 'metal' });
    }
    m.add(new THREE.TorusGeometry(0.13, 0.037, 14, 32, Math.PI), 0xd5d8e4, { at: [0, 1.16, 0.19], finish: 'metal' });
    m.add(bevelBox(0.46, 0.38, 0.17, 0.07, 4), BRASS, { at: [0, 0.98, 0.19], finish: 'metal', roughness: 0.25 });
    m.add(new THREE.CylinderGeometry(0.048, 0.048, 0.02, 24), 0x2b2036, { at: [0, 1.01, 0.277], rot: [Math.PI / 2, 0, 0] });
    m.add(bevelBox(0.036, 0.12, 0.02, 0.008, 2), 0x2b2036, { at: [0, 0.94, 0.277] });
    return m;
  });
  g.add(bars);
  g.open = (k: number) => {
    bars.position.y = -1.95 * k;
    bars.visible = k < 0.99;
  };
  return g;
}
