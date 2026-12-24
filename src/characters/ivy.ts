import * as THREE from 'three';
import { modelMesh, Model } from '../render/model';
import { keep } from '../render/release';
import { blend, block, carve, lock, overlap, ringY, taper } from '../render/sculpt';
import { between, buildHumanRig, rib, scalp, strand, TORSO_BOX, trunk } from './anatomy';
import type { CharacterDef } from './roster';

const VIOLET = 0x8a63f2;
const VIOLET_DARK = 0x6641cc;
const CREAM = 0xfff1dc;
const HAIR = 0xe9a93a;
const HAIR_TIP = 0xffdc82;
const ROSE = 0xff7fa8;

let tailGeo: THREE.BufferGeometry | null = null;

/** Swinging half of the ponytail, hung from the hair tie at the origin. */
function tail(): THREE.BufferGeometry {
  if (tailGeo) return tailGeo;
  const lick = (x: number, z: number, len: number, r: number) =>
    lock([[x * 0.2, 0.02, z * 0.2], [x * 0.9, -0.02, -0.11 + z], [x * 1.4, -0.2 * len, -0.17 + z], [x * 0.9, -0.42 * len, -0.09 + z * 0.6], [x * 0.3, -0.56 * len, -0.15]], taper(r, 0.02), 9);
  const model = new Model()
    .sculpt(blend(0.018, lick(0, 0, 1.05, 0.1), lick(-0.08, 0.02, 0.92, 0.075), lick(0.08, 0.02, 0.88, 0.075), lick(0.04, -0.05, 1, 0.075), lick(-0.05, -0.05, 0.8, 0.07)), HAIR, {
      cell: 0.021,
      min: [-0.28, -0.72, -0.42],
      max: [0.28, 0.16, 0.16],
      finish: 'fur',
      roughness: 0.5,
      paint: (c, _x, y) => void c.lerp(new THREE.Color(HAIR_TIP), THREE.MathUtils.smoothstep(-y, 0.1, 0.5) * 0.7),
    });
  return (tailGeo = keep(model.geometry()));
}

/** Ivy: high ponytail, cropped violet bomber over a cream tee, and boots. */
export const IVY: CharacterDef = {
  id: 'ivy',
  name: 'Ivy',
  tagline: 'Plans three moves ahead.',
  colors: { accent: 0xa98bff, skin: 0xffdfc8, top: VIOLET, bottom: 0x3d3566, shoes: CREAM },
  face: { style: 'human', eyeColor: '#2f9e62', lashes: true, browColor: '#b0742a', lidColor: '#f6cdb4', blush: 'rgba(255, 90, 130, 0.42)' },
  build: (_def, face) => {
    const rig = buildHumanRig(
      {
        id: 'ivy',
        skin: 0xffdfc8,
        flush: 0xff94a0,
        hair(m) {
          const locks = [
            // Side-swept fringe.
            strand([[0.5, 1.2, 1.05], [0.15, 0.95, 1.24], [-0.4, 0.62, 1.25], [-0.86, 0.18, 1.15]], 0.085, 0.02),
            strand([[0.5, 1.15, 1.05], [0.25, 0.9, 1.23], [-0.18, 0.58, 1.23], [-0.5, 0.24, 1.17]], 0.08, 0.02),
            strand([[0.5, 1.1, 1.05], [0.38, 0.86, 1.2], [0.08, 0.58, 1.21], [-0.16, 0.32, 1.17]], 0.07, 0.02),
            strand([[0.55, 1.1, 1.05], [0.62, 0.84, 1.19], [0.72, 0.5, 1.2], [0.78, 0.16, 1.15]], 0.08, 0.02),
            // Long face-framing pieces.
            ...[-1, 1].map((s) => strand([[s * 0.95, 0.75, 1.06], [s * 1.2, 0.35, 1.14], [s * 1.28, -0.1, 1.15], [s * 1.2, -0.5, 1.16], [s * 1.02, -0.85, 1.14]], 0.05, 0.02, 10)),
            // Pulled back tight toward the tie.
            ...[-1, 1].flatMap((s) => [
              strand([[s * 1.25, 0.75, 1.05], [s * 1.75, 0.65, 1.1], [s * 2.5, 0.62, 1.1], [3.14 * s, 0.6, 1.12]], 0.07, 0.4),
              strand([[s * 1.4, 0.35, 1.05], [s * 1.9, 0.38, 1.09], [s * 2.6, 0.5, 1.1], [3.14 * s, 0.58, 1.12]], 0.07, 0.4),
              strand([[s * 1.7, -0.05, 1.05], [s * 2.2, 0.08, 1.08], [s * 2.8, 0.4, 1.1], [3.14 * s, 0.55, 1.12]], 0.065, 0.4),
            ]),
          ];
          m.sculpt(blend(0.018, scalp(0.03, 0.25), ...locks), HAIR, {
            cell: 0.02,
            min: [-0.6, -0.06, -0.62],
            max: [0.6, 0.98, 0.58],
            finish: 'fur',
            roughness: 0.5,
            paint: (c, _x, y, z) => void c.lerp(new THREE.Color(HAIR_TIP), (z > 0.1 ? THREE.MathUtils.smoothstep(-y, -0.5, 0.05) : 0) * 0.7),
          });
          m.add(new THREE.TorusGeometry(0.075, 0.034, 14, 28), ROSE, { at: [0, 0.665, -0.45], rot: [0.5, 0, 0], finish: 'fabric' });
          // Star clip.
          const star = new THREE.Shape(Array.from({ length: 10 }, (_, i) => new THREE.Vector2(Math.sin((i * Math.PI) / 5), Math.cos((i * Math.PI) / 5)).multiplyScalar(i % 2 ? 0.026 : 0.052)));
          m.add(new THREE.ExtrudeGeometry(star, { depth: 0.012, bevelSize: 0.006, bevelThickness: 0.008, bevelSegments: 3 }), 0xffd24a, { at: [0.39, 0.58, 0.275], rot: [-0.25, 0.85, 0.2], finish: 'metal', roughness: 0.25 });
        },
        torso(m) {
          const tee = trunk(0, -0.02);
          m.sculpt(between(tee, -0.02, 0.6), CREAM, { cell: 0.021, ...TORSO_BOX, finish: 'fabric' });
          m.sculpt(ringY([0, 0.585, 0], 0.128, 0.02), 0xf2d9bd, { cell: 0.015, ...TORSO_BOX, finish: 'fabric' });
          // Open jacket: a looser trunk with a wedge cut down the front.
          const opening = overlap(0.03, block([0, 0.3, 0.3], [0.1, 0.5, 0.24], 0.05), (x, y) => Math.abs(x) - 0.05 - Math.max(0, y - 0.1) * 0.1);
          const jacket = carve(0.02, between(trunk(0.034, -0.05), 0.09, 0.63), opening);
          m.sculpt(jacket, VIOLET, { cell: 0.021, ...TORSO_BOX, finish: 'fabric', roughness: 0.6 });
          m.sculpt(carve(0.015, rib(0.085, 0.225, 0.185, 0.033), opening), VIOLET_DARK, { cell: 0.017, ...TORSO_BOX, finish: 'fabric' });
          m.sculpt(carve(0.02, ringY([0, 0.61, -0.02], 0.158, 0.043, 1.02), block([0, 0.61, 0.2], [0.075, 0.2, 0.12], 0.03)), VIOLET_DARK, { cell: 0.017, ...TORSO_BOX, finish: 'fabric' });
          for (const s of [-1, 1]) m.add(new THREE.CapsuleGeometry(0.009, 0.34, 4, 10), 0xe6e3f2, { at: [s * 0.085, 0.33, 0.238], rot: [-0.06, 0, s * -0.06], finish: 'metal' });
          // Chevron badge.
          m.add(new THREE.CylinderGeometry(0.036, 0.036, 0.014, 24), ROSE, { at: [0.17, 0.41, 0.2], rot: [1.42, 0, -0.62], roughness: 0.35 });
          m.add(new THREE.CylinderGeometry(0.02, 0.02, 0.018, 24), CREAM, { at: [0.171, 0.411, 0.203], rot: [1.42, 0, -0.62], roughness: 0.35 });
          m.sculpt(ringY([0, 0.0, 0], 0.212, 0.026, 0.82), 0x2c2548, { cell: 0.021, ...TORSO_BOX, roughness: 0.45 });
          m.add(new THREE.TorusGeometry(0.03, 0.009, 10, 24), 0xffd24a, { at: [0, 0.0, 0.2], scale: [1.2, 0.9, 1], finish: 'metal' });
        },
        sleeve: { color: VIOLET, cuff: VIOLET_DARK, loose: 0.014, band: CREAM },
        pants: { color: 0x40386e, loose: -0.012 },
        shoes: { upper: CREAM, sole: 0xffffff, accent: VIOLET, laces: ROSE, high: true },
      },
      face,
    );
    const hang = new THREE.Group();
    hang.position.set(0, 0.665, -0.45);
    hang.add(modelMesh(tail()));
    rig.head.add(hang);
    let t = Math.random() * 9;
    let swing = 0;
    let vel = 0;
    let lastY = 0;
    rig.tick = (dt, c) => {
      t += dt;
      // A damped spring kicked by the body's bounce.
      const y = rig.body.position.y;
      vel += ((lastY - y) * 160 - swing * 60 - vel * 6) * Math.min(dt, 0.05);
      lastY = y;
      swing = THREE.MathUtils.clamp(swing + vel * dt, -0.7, 0.7);
      hang.rotation.x = -swing - (c.pose === 'walk' ? 0.35 * c.moveSpeed : 0) - Math.sin(t * 2) * 0.03;
      hang.rotation.z = Math.sin(t * (c.pose === 'walk' ? 9 : 1.6)) * (c.pose === 'walk' ? 0.16 : 0.05);
    };
    return rig;
  },
};
