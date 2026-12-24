import * as THREE from 'three';
import { blend, carve, ellipsoid, inflate, overlap, ringY, block } from '../render/sculpt';
import { between, buildHumanRig, rib, scalp, strand, TORSO_BOX, trunk } from './anatomy';
import type { CharacterDef } from './roster';

const RED = 0xf0483e;
const RED_DARK = 0xc8322f;
const HAIR = 0x7a4322;

/** Rex: windswept hair, a big racing-red hoodie and joggers. */
export const REX: CharacterDef = {
  id: 'rex',
  name: 'Rex',
  tagline: 'All gas, no brakes.',
  colors: { accent: 0xff6b5e, skin: 0xffd6b8, top: RED, bottom: 0x3b3f4c, shoes: 0xffffff },
  face: { style: 'human', eyeColor: '#3a86d8', browColor: '#6b3a1e', lidColor: '#f2bd9b' },
  build: (_def, face) => {
    const rig = buildHumanRig(
      {
        id: 'rex',
        skin: 0xffd6b8,
        flush: 0xff8f7a,
        hair(m) {
          const locks = [
            // Fringe: parted on the left, thrown across the forehead in points.
            strand([[-0.45, 1.2, 1.06], [0.05, 0.98, 1.3], [0.55, 0.66, 1.3], [0.98, 0.22, 1.14]], 0.082, 0.02),
            strand([[-0.5, 1.15, 1.06], [-0.05, 0.92, 1.3], [0.42, 0.58, 1.29], [0.72, 0.2, 1.17]], 0.08, 0.02),
            strand([[-0.55, 1.1, 1.06], [-0.18, 0.86, 1.28], [0.2, 0.55, 1.27], [0.44, 0.22, 1.18]], 0.078, 0.02),
            strand([[-0.6, 1.05, 1.06], [-0.35, 0.8, 1.24], [-0.06, 0.54, 1.23], [0.14, 0.27, 1.18]], 0.072, 0.02),
            strand([[-0.7, 1.0, 1.06], [-0.62, 0.74, 1.18], [-0.42, 0.5, 1.19], [-0.26, 0.3, 1.17]], 0.066, 0.02),
            strand([[-0.75, 0.95, 1.05], [-0.86, 0.68, 1.16], [-0.86, 0.42, 1.17], [-0.74, 0.18, 1.15]], 0.066, 0.02),
            // Sides and sideburns.
            ...[-1, 1].flatMap((s) => [
              strand([[s * 1.0, 0.85, 1.06], [s * 1.12, 0.5, 1.17], [s * 1.12, 0.1, 1.12], [s * 1.05, -0.2, 1.06]], 0.07, 0.02),
              strand([[s * 1.3, 0.8, 1.06], [s * 1.45, 0.45, 1.17], [s * 1.5, 0.12, 1.15], [s * 1.42, -0.05, 1.14]], 0.075, 0.02),
              strand([[s * 1.6, 0.85, 1.05], [s * 1.85, 0.45, 1.17], [s * 1.95, 0.0, 1.18], [s * 1.85, -0.3, 1.2]], 0.08, 0.02),
              strand([[s * 2.1, 0.8, 1.05], [s * 2.3, 0.35, 1.17], [s * 2.35, -0.1, 1.17], [s * 2.25, -0.45, 1.22]], 0.08, 0.02),
              strand([[s * 2.7, 0.8, 1.05], [s * 2.8, 0.3, 1.17], [s * 2.78, -0.15, 1.18], [s * 2.66, -0.5, 1.24]], 0.08, 0.02),
            ]),
            strand([[3.14, 0.8, 1.05], [3.14, 0.3, 1.18], [3.14, -0.15, 1.18], [3.1, -0.55, 1.26]], 0.082, 0.02),
            // Crown, kicked up by the wind.
            strand([[-0.4, 1.35, 1.03], [0.7, 1.3, 1.18], [1.25, 0.95, 1.28]], 0.085, 0.02),
            strand([[-1.4, 1.35, 1.03], [2.0, 1.35, 1.17], [1.9, 0.9, 1.28]], 0.085, 0.02),
            strand([[-1.6, 1.2, 1.05], [-2.4, 1.3, 1.2], [3.0, 0.95, 1.28]], 0.085, 0.02),
            strand([[-1.1, 1.15, 1.05], [-1.8, 1.1, 1.18], [-2.3, 0.72, 1.26]], 0.08, 0.02),
          ];
          m.sculpt(blend(0.018, scalp(0.035), ...locks), HAIR, {
            cell: 0.02,
            min: [-0.62, 0.02, -0.62],
            max: [0.62, 1.02, 0.6],
            finish: 'fur',
            roughness: 0.55,
            paint: (c, _x, y) => void c.lerp(new THREE.Color(0xb06a34), THREE.MathUtils.smoothstep(y, 0.45, 0.95) * 0.6),
          });
        },
        torso(m) {
          const top = trunk(0.035, 0.02);
          m.sculpt(between(top, -0.05, 0.64), RED, { cell: 0.021, ...TORSO_BOX, finish: 'fabric' });
          m.sculpt(rib(-0.045, 0.225, 0.185, 0.032), RED_DARK, { cell: 0.018, ...TORSO_BOX, finish: 'fabric' });
          // Kangaroo pocket: a slab of the same trunk, pushed out.
          m.sculpt(overlap(0.02, inflate(top, 0.014), carve(0.015, block([0, 0.105, 0.25], [0.15, 0.075, 0.16], 0.03), ellipsoid([0.185, 0.15, 0.25], [0.06, 0.075, 0.2]), ellipsoid([-0.185, 0.15, 0.25], [0.06, 0.075, 0.2]))), RED_DARK, { cell: 0.016, ...TORSO_BOX, finish: 'fabric' });
          // Hood slumped over the shoulders.
          const hood = blend(0.09, ringY([0, 0.6, -0.02], 0.175, 0.062, 1.02), ellipsoid([0, 0.56, -0.2], [0.18, 0.13, 0.105]));
          m.sculpt(hood, RED, { cell: 0.02, ...TORSO_BOX, finish: 'fabric' });
          m.sculpt(ringY([0, 0.625, 0.0], 0.14, 0.03), RED_DARK, { cell: 0.016, ...TORSO_BOX, finish: 'fabric' });
          for (const s of [-1, 1]) {
            m.add(new THREE.CapsuleGeometry(0.013, 0.15, 6, 12), 0xfff4e4, { at: [s * 0.065, 0.475, 0.247], rot: [-0.13, 0, s * 0.08], finish: 'fabric' });
            m.add(new THREE.CapsuleGeometry(0.016, 0.028, 6, 12), 0xd8dbe6, { at: [s * 0.058, 0.375, 0.256], finish: 'metal' });
          }
          // Lightning flash on the chest.
          const bolt = new THREE.Shape([[0.02, 0.07], [-0.045, -0.008], [-0.008, -0.008], [-0.022, -0.07], [0.045, 0.014], [0.008, 0.014]].map(([x, y]) => new THREE.Vector2(x, y)));
          m.add(new THREE.ExtrudeGeometry(bolt, { depth: 0.012, bevelSize: 0.004, bevelThickness: 0.004, bevelSegments: 2 }), 0xffd24a, { at: [0, 0.27, 0.232], rot: [0.02, 0, 0], roughness: 0.4 });
        },
        sleeve: { color: RED, cuff: RED_DARK, loose: 0.012 },
        pants: { color: 0x3b3f4c, loose: 0.008, cuff: 0x2c2f3a },
        shoes: { upper: 0xfafafa, sole: 0xffffff, accent: RED, laces: 0xffd24a },
      },
      face,
    );
    return rig;
  },
};
