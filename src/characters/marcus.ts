import * as THREE from 'three';
import { ball, blend, block, carve, overlap, ringY, type Sdf } from '../render/sculpt';
import { between, buildHumanRig, onHead, rib, scalp, TORSO_BOX, trunk } from './anatomy';
import type { CharacterDef } from './roster';

const GREEN = 0x1fa566;
const GREEN_DARK = 0x137a49;
const CREAM = 0xfff0d6;
const HAIR = 0x2a1812;

/** Marcus: a full head of curls, a letterman jacket and rolled jeans. */
export const MARCUS: CharacterDef = {
  id: 'marcus',
  name: 'Marcus',
  tagline: 'Smooth moves, big heart.',
  colors: { accent: 0x5fd39a, skin: 0x8e5532, top: GREEN, bottom: 0x35538f, shoes: 0xffffff },
  face: { style: 'human', eyeColor: '#7a4620', browColor: '#1f110c', lidColor: '#7c4829', blush: 'rgba(255, 70, 50, 0.24)' },
  build: (_def, face) =>
    buildHumanRig(
      {
        id: 'marcus',
        skin: 0x8e5532,
        flush: 0xb5563a,
        hair(m) {
          // Curls packed over the crown, each its own soft ball, faded at the sides.
          const curls: Sdf[] = [];
          const golden = Math.PI * (3 - Math.sqrt(5));
          for (let i = 0; i < 64; i++) {
            const el = Math.asin(1 - (i / 63) * 0.72);
            const az = i * golden;
            const front = Math.cos(az);
            if (el < 0.52 + front * 0.16) continue;
            const p = onHead(az, el, 1.15 + ((i * 37) % 10) * 0.007);
            curls.push(ball(p[0], p[1], p[2], 0.062 + ((i * 53) % 7) * 0.0025));
          }
          const near = curls;
          const field: Sdf = (x, y, z) => {
            let d = Infinity;
            for (const c of near) d = Math.min(d, c(x, y, z));
            return d;
          };
          m.sculpt(blend(0.02, scalp(0.045, 0.29), field), HAIR, { cell: 0.02, min: [-0.6, 0.05, -0.58], max: [0.6, 1.02, 0.56], finish: 'fur', roughness: 0.75, paint: (c, _x, y) => void c.lerp(new THREE.Color(0x5a3524), THREE.MathUtils.smoothstep(y, 0.6, 1.0) * 0.5) });
        },
        torso(m) {
          const tee = trunk(0, -0.02);
          m.sculpt(between(tee, 0, 0.6), 0xf6f7fb, { cell: 0.022, ...TORSO_BOX, finish: 'fabric' });
          m.sculpt(ringY([0, 0.585, 0], 0.13, 0.02), 0xdfe3ee, { cell: 0.015, ...TORSO_BOX, finish: 'fabric' });
          const gap = overlap(0.03, block([0, 0.42, 0.3], [0.09, 0.34, 0.24], 0.04), (x, y) => Math.abs(x) - 0.012 - Math.max(0, y - 0.28) * 0.22);
          const jacket = carve(0.018, between(trunk(0.034, 0.0), 0.0, 0.63), gap);
          m.sculpt(jacket, GREEN, { cell: 0.021, ...TORSO_BOX, finish: 'fabric' });
          // Striped rib knit at the hem and collar.
          m.sculpt(rib(-0.005, 0.23, 0.19, 0.036), CREAM, { cell: 0.017, ...TORSO_BOX, finish: 'fabric' });
          m.sculpt(rib(-0.005, 0.242, 0.2, 0.028), GREEN_DARK, { cell: 0.013, min: [-0.36, -0.03, -0.32], max: [0.36, 0.02, 0.32], finish: 'fabric' });
          m.sculpt(carve(0.02, ringY([0, 0.61, -0.015], 0.155, 0.04, 1.02), block([0, 0.61, 0.2], [0.05, 0.2, 0.1], 0.02)), CREAM, { cell: 0.017, ...TORSO_BOX, finish: 'fabric' });
          for (let i = 0; i < 4; i++) m.add(new THREE.CylinderGeometry(0.014, 0.014, 0.012, 20), 0xffe2a0, { at: [0.032, 0.075 + i * 0.07, 0.236 + [0, 0.006, 0.006, 0][i]], rot: [Math.PI / 2, 0, 0], finish: 'metal' });
          // Chenille letter patch: a heart, for the big one.
          const h = new THREE.Shape();
          h.moveTo(0, -0.055);
          h.bezierCurveTo(-0.09, 0.0, -0.05, 0.07, 0, 0.03);
          h.bezierCurveTo(0.05, 0.07, 0.09, 0.0, 0, -0.055);
          m.add(new THREE.ExtrudeGeometry(h, { depth: 0.012, bevelSize: 0.008, bevelThickness: 0.006, bevelSegments: 3, curveSegments: 16 }), CREAM, { at: [0.148, 0.39, 0.208], rot: [-0.06, 0.52, 0], finish: 'fabric' });
          m.add(new THREE.ExtrudeGeometry(h, { depth: 0.012, bevelSize: 0.002, bevelThickness: 0.004, bevelSegments: 2, curveSegments: 16 }), 0xf0483e, { at: [0.151, 0.39, 0.214], rot: [-0.06, 0.52, 0], scale: [0.78, 0.78, 1], finish: 'fabric' });
          for (const s of [-1, 1]) m.add(new THREE.CapsuleGeometry(0.01, 0.09, 4, 10), CREAM, { at: [s * 0.2, 0.15, 0.172], rot: [0, 0, s * 0.45], finish: 'fabric' });
        },
        sleeve: { color: CREAM, cuff: GREEN, loose: 0.012, band: GREEN_DARK },
        pants: { color: 0x35538f, loose: 0.004, cuff: 0x7f9ccc },
        shoes: { upper: 0xf7f7fa, sole: 0xffffff, accent: GREEN, high: true },
      },
      face,
    ),
};
