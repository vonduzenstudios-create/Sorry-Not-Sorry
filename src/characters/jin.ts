import * as THREE from 'three';
import { blend, block, carve, overlap, ringY } from '../render/sculpt';
import { between, buildHumanRig, rib, scalp, strand, TORSO_BOX, trunk } from './anatomy';
import type { CharacterDef } from './roster';

const COBALT = 0x2f63e8;
const COBALT_DARK = 0x1f3f9e;
const TANGERINE = 0xff8a2a;
const HAIR = 0x1d1826;
const PHONES = 0x2b2838;

/** Jin: swept-up quiff, round glasses, cobalt bomber, headphones round his neck. */
export const JIN: CharacterDef = {
  id: 'jin',
  name: 'Jin',
  tagline: 'Speedruns everything.',
  colors: { accent: 0x5b8cf0, skin: 0xf7d2a8, top: COBALT, bottom: 0x3a3848, shoes: 0xffffff },
  face: { style: 'human', eyeColor: '#6a3d24', browColor: '#1d1826', lidColor: '#e8bd90' },
  build: (_def, face) =>
    buildHumanRig(
      {
        id: 'jin',
        skin: 0xf7d2a8,
        flush: 0xf79878,
        hair(m) {
          const locks = [];
          // Quiff: rows of locks rising off the hairline and rolling back.
          for (let i = 0; i < 7; i++) {
            const az = -0.72 + i * 0.24;
            const lift = 1.34 - Math.abs(i - 4) * 0.035 + (i % 2) * 0.07;
            locks.push(strand([[az, 0.52, 1.05], [az * 1.05 + 0.05, 0.68, lift - 0.06], [az * 1.2, 0.95, lift], [az * 1.7, 1.3, lift - 0.06], [az * 2.6 + 0.2, 1.32, lift - 0.2]], 0.07, 0.02, 9));
          }
          for (let i = 0; i < 5; i++) {
            const az = -0.6 + i * 0.3;
            locks.push(strand([[az, 1.05, 1.1], [az * 2, 1.35, 1.27], [Math.PI - az, 1.05, 1.24], [Math.PI - az * 1.2, 0.68, 1.22 + (i % 2) * 0.06]], 0.075, 0.02, 8));
          }
          m.sculpt(blend(0.018, scalp(0.045, 0.27), ...locks), HAIR, { cell: 0.017, min: [-0.6, 0.03, -0.6], max: [0.6, 1.14, 0.58], finish: 'fur', roughness: 0.42, paint: (c, _x, y) => void c.lerp(new THREE.Color(0x4a4d78), THREE.MathUtils.smoothstep(y, 0.75, 1.05) * 0.4) });
          // Glasses.
          for (const s of [-1, 1]) {
            m.add(new THREE.TorusGeometry(0.094, 0.0115, 12, 40), PHONES, { at: [s * 0.122, 0.372, 0.415], rot: [0, s * 0.26, 0], roughness: 0.25 });
            const temple = new THREE.CatmullRomCurve3([[0.208, 0.385, 0.385], [0.33, 0.39, 0.29], [0.408, 0.39, 0.13], [0.428, 0.375, 0.0]].map(([x, y, z]) => new THREE.Vector3(s * x, y, z)));
            m.add(new THREE.TubeGeometry(temple, 16, 0.009, 10), PHONES, { roughness: 0.25 });
          }
          m.add(new THREE.TorusGeometry(0.032, 0.0095, 10, 20, Math.PI), PHONES, { at: [0, 0.378, 0.444], roughness: 0.25 });
        },
        torso(m) {
          const tee = trunk(0, -0.02);
          m.sculpt(between(tee, 0, 0.6), 0xf6f7fb, { cell: 0.022, ...TORSO_BOX, finish: 'fabric' });
          m.sculpt(ringY([0, 0.585, 0], 0.13, 0.02), 0xdfe3ee, { cell: 0.015, ...TORSO_BOX, finish: 'fabric' });
          const gap = overlap(0.03, block([0, 0.45, 0.3], [0.08, 0.32, 0.24], 0.04), (x, y) => Math.abs(x) - 0.004 - Math.max(0, y - 0.36) * 0.28);
          m.sculpt(carve(0.018, between(trunk(0.038, 0), 0, 0.63), gap), COBALT, { cell: 0.021, ...TORSO_BOX, finish: 'fabric', roughness: 0.55 });
          m.sculpt(rib(-0.005, 0.232, 0.19, 0.036), TANGERINE, { cell: 0.017, ...TORSO_BOX, finish: 'fabric' });
          m.sculpt(carve(0.02, ringY([0, 0.61, -0.015], 0.155, 0.036, 1.02), block([0, 0.61, 0.2], [0.045, 0.2, 0.1], 0.02)), TANGERINE, { cell: 0.017, ...TORSO_BOX, finish: 'fabric' });
          m.add(new THREE.CapsuleGeometry(0.0095, 0.32, 4, 10), 0xffc48a, { at: [0, 0.185, 0.243], rot: [0.02, 0, 0], finish: 'metal' });
          m.add(new THREE.CapsuleGeometry(0.012, 0.03, 4, 10), 0xf0f0f6, { at: [0, 0.325, 0.255], finish: 'metal' });
          for (const s of [-1, 1]) m.add(new THREE.CapsuleGeometry(0.01, 0.09, 4, 10), COBALT_DARK, { at: [s * 0.2, 0.15, 0.177], rot: [0, 0, s * 0.45], finish: 'fabric' });
          // Headphones resting on the collarbones.
          m.add(new THREE.TorusGeometry(0.205, 0.024, 14, 48, Math.PI * 1.25), PHONES, { at: [0, 0.655, -0.01], rot: [Math.PI / 2 + 0.16, 0, Math.PI * 0.875], roughness: 0.35 });
          for (const s of [-1, 1]) {
            const rot = [1.12, 0, s * -0.5] as const;
            m.add(new THREE.CylinderGeometry(0.082, 0.09, 0.055, 32), PHONES, { at: [s * 0.168, 0.592, 0.17], rot, roughness: 0.35 });
            m.add(new THREE.TorusGeometry(0.066, 0.013, 12, 32), TANGERINE, { at: [s * 0.18, 0.605, 0.197], rot: [1.12 - Math.PI / 2, s * 0.5, 0], roughness: 0.3 });
            m.add(new THREE.CylinderGeometry(0.05, 0.05, 0.02, 32), 0x7fb0ff, { at: [s * 0.18, 0.605, 0.196], rot, finish: 'metal', glow: 0.35 });
          }
        },
        sleeve: { color: COBALT, cuff: TANGERINE, loose: 0.016 },
        pants: { color: 0x3a3848, loose: -0.006 },
        shoes: { upper: 0xfafafa, sole: 0xffffff, accent: COBALT, laces: TANGERINE },
      },
      face,
    ),
};
