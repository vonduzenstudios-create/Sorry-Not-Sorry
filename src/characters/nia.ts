import * as THREE from 'three';
import { ball, blend, block, carve, ellipsoid, overlap, place, ringY, ripple, type Sdf } from '../render/sculpt';
import { between, buildHumanRig, rib, scalp, TORSO_BOX, trunk } from './anatomy';
import type { CharacterDef } from './roster';

const TEAL = 0x12aeb0;
const TEAL_DARK = 0x0b7f86;
const CORAL = 0xff5f57;
const BUTTER = 0xffd766;
const HAIR = 0x1f120d;
const GOLD = 0xffc648;

/** Nia: a crown of afro curls, coral head wrap, gold hoops, pleated skirt. */
export const NIA: CharacterDef = {
  id: 'nia',
  name: 'Nia',
  tagline: 'Never misses a beat.',
  colors: { accent: 0x3fc9c9, skin: 0x65391f, top: TEAL, bottom: 0x5a3a84, shoes: 0xffffff },
  face: { style: 'human', eyeColor: '#6b3a1c', lashes: true, browColor: '#160b07', lidColor: '#55301a', blush: 'rgba(255, 60, 60, 0.2)' },
  build: (_def, face) =>
    buildHumanRig(
      {
        id: 'nia',
        skin: 0x65391f,
        flush: 0x93402c,
        hair(m) {
          const curls: Sdf[] = [];
          const golden = Math.PI * (3 - Math.sqrt(5));
          for (let i = 0; i < 90; i++) {
            const y = 1 - (i / 89) * 1.75;
            const r = Math.sqrt(1 - y * y);
            const a = i * golden;
            const k = 0.99 + ((i * 31) % 9) * 0.008;
            curls.push(ball(Math.cos(a) * r * 0.335 * k, 0.885 + y * 0.265 * k, -0.115 + Math.sin(a) * r * 0.31 * k, 0.057 + ((i * 47) % 6) * 0.0028));
          }
          const puff: Sdf = (x, y, z) => {
            // The curls only matter near the puff's skin.
            let d = Math.sqrt((x / 1.12) ** 2 + ((y - 0.885) / 0.88) ** 2 + ((z + 0.115) / 1.03) ** 2) - 0.3;
            if (Math.abs(d) > 0.16) return d * 0.88;
            for (const c of curls) d = Math.min(d, c(x, y, z));
            return d;
          };
          m.sculpt(puff, HAIR, { cell: 0.02, min: [-0.45, 0.5, -0.52], max: [0.45, 1.25, 0.3], finish: 'fur', roughness: 0.8, paint: (c, _x, y) => void c.lerp(new THREE.Color(0x57301f), THREE.MathUtils.smoothstep(y, 0.8, 1.2) * 0.55) });
          m.sculpt(scalp(0.026, 0.245), HAIR, { cell: 0.02, min: [-0.5, 0, -0.5], max: [0.5, 0.9, 0.5], finish: 'fur', roughness: 0.75 });
          // Head wrap with twisted folds and a knotted bow.
          const wrap = place(ripple(ringY([0, 0, 0], 0.405, 0.052, 0.98), (x, y, z) => Math.sin(Math.atan2(z, x) * 7 + y * 75) * 0.006), [0, 0.54, -0.03], [-0.46, 0, 0]);
          m.sculpt(wrap, CORAL, { cell: 0.021, min: [-0.52, 0.2, -0.52], max: [0.52, 0.9, 0.5], finish: 'fabric' });
          const bow = blend(
            0.03,
            ball(0, 0, 0, 0.042),
            // Two plump knots of cloth, pinched at the middle.
            ...[-1, 1].map((s) => ripple(place(ellipsoid([0, 0, 0], [0.092, 0.07, 0.048]), [s * 0.1, 0.025, 0], [0, 0, s * 0.4]), (x, y) => Math.sin(y * 95 + s * x * 20) * 0.004)),
          );
          m.sculpt(place(bow, [0.27, 0.735, 0.255], [-0.35, 0.75, -0.3]), CORAL, { cell: 0.017, min: [0.02, 0.5, 0.05], max: [0.5, 0.95, 0.5], finish: 'fabric' });
          for (const s of [-1, 1]) {
            m.add(new THREE.TorusGeometry(0.082, 0.014, 14, 40), GOLD, { at: [s * 0.425, 0.165, 0.0], rot: [0, Math.PI / 2 - s * 0.25, 0], finish: 'metal', roughness: 0.18 });
            m.add(new THREE.SphereGeometry(0.02, 18, 12), GOLD, { at: [s * 0.428, 0.255, -0.004], finish: 'metal', roughness: 0.18 });
          }
        },
        torso(m) {
          const top = trunk(-0.004, -0.03);
          m.sculpt(between(top, 0.02, 0.6), 0xfff3e0, { cell: 0.022, ...TORSO_BOX, finish: 'fabric' });
          const gap = overlap(0.03, block([0, 0.42, 0.3], [0.1, 0.4, 0.24], 0.05), (x, y) => Math.abs(x) - 0.065 - Math.max(0, y - 0.2) * 0.12);
          m.sculpt(carve(0.018, between(trunk(0.028, -0.06), 0.155, 0.625), gap), TEAL, { cell: 0.021, ...TORSO_BOX, finish: 'fabric' });
          m.sculpt(carve(0.015, rib(0.155, 0.225, 0.186, 0.028), gap), TEAL_DARK, { cell: 0.016, ...TORSO_BOX, finish: 'fabric' });
          m.sculpt(carve(0.02, ringY([0, 0.605, -0.015], 0.152, 0.036, 1.02), block([0, 0.61, 0.2], [0.08, 0.2, 0.1], 0.02)), TEAL_DARK, { cell: 0.016, ...TORSO_BOX, finish: 'fabric' });
          // Pleated skirt.
          const skirt: Sdf = (x, y, z) => {
            const k = THREE.MathUtils.clamp((0.09 - y) / 0.27, 0, 1);
            const a = Math.atan2(z, x);
            const pleat = (Math.abs(((((a / Math.PI) * 11) % 1) + 1) % 1 - 0.5) - 0.25) * 0.075 * k;
            const R = 0.212 + 0.185 * k ** 0.85 + pleat;
            const d = Math.hypot(x, z / (0.86 + 0.08 * k)) - R;
            return Math.max(d * 0.72, y - 0.09, -0.18 - y);
          };
          m.sculpt(skirt, BUTTER, { cell: 0.019, ...TORSO_BOX, finish: 'fabric' });
          m.sculpt(ringY([0, 0.092, 0], 0.205, 0.03, 0.84), CORAL, { cell: 0.021, ...TORSO_BOX, finish: 'fabric' });
          // Beaded necklace.
          for (let i = 0; i < 11; i++) {
            const a = ((i - 5) / 5) * 1.05;
            m.add(new THREE.SphereGeometry(i === 5 ? 0.024 : 0.0155, 18, 12), i % 2 ? CORAL : GOLD, { at: [Math.sin(a) * 0.15, 0.535 - Math.cos(a) * 0.055, 0.065 + Math.cos(a) * 0.135], roughness: 0.25 });
          }
        },
        sleeve: { color: TEAL, cuff: BUTTER, loose: 0.008 },
        pants: { color: 0x5a3a84, loose: -0.016, finish: 'plain' },
        shoes: { upper: 0xfffaf0, sole: 0xffffff, accent: CORAL, laces: BUTTER, high: true },
      },
      face,
    ),
};
