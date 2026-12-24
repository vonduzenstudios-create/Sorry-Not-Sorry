import * as THREE from 'three';
import { cachedModel, Model } from '../render/model';
import { ball, blend, carve, ellipsoid, limb, lock, mirror, overlap, place, ripple, ringY, taper, type Sdf } from '../render/sculpt';
import { faceDecal } from './anatomy';
import type { Character, Rig } from './character';
import type { Expression, Face } from './face';
import type { CharacterDef } from './roster';

/**
 * Zuzu, a cat-like alien. Unlike the humans she is all head and tail: a wide
 * fluffy skull with tall ears and glowing antennae, a little bean body on
 * stubby legs, and a long curling tail that swishes on its own.
 */

const FUR = 0x6fd9c8;
const FUR_DARK = 0x2f9f9c;
const CREAM = 0xfff0dc;
const PINK = 0xff9fba;
const GLOW = 0xc77dff;
const ACCENT = 0x3fc4d8;
const COLLAR = 0x5b3fc4;
const EYE = '#ffb92e';

const HIP_Y = 0.4;
const HEAD_Y = 0.4;
const TAIL_SEGMENTS = 10;
const SEG = 0.1;

export const ZUZU: CharacterDef = {
  id: 'zuzu',
  name: 'Zuzu',
  tagline: 'Came in peace. Stayed for coins.',
  colors: { accent: ACCENT, skin: FUR, top: FUR, bottom: FUR_DARK, shoes: CREAM },
  face: { style: 'human', eyeColor: EYE, draw: drawCatFace },
  build: buildZuzu,
};

const dark = new THREE.Color(FUR_DARK);
const cream = new THREE.Color(CREAM);
const mix = THREE.MathUtils.smoothstep;

const HEAD: Sdf = blend(
  0.1,
  ellipsoid([0, HEAD_Y + 0.02, 0], [0.53, 0.44, 0.47]),
  mirror(ball(0.27, HEAD_Y - 0.14, 0.19, 0.17)),
  // Soft two-lobed muzzle.
  mirror(ellipsoid([0.055, HEAD_Y - 0.115, 0.42], [0.085, 0.065, 0.07])),
);

/** Tufts of fluff sweeping back off the cheeks. */
const RUFF: Sdf = mirror(
  blend(
    0.03,
    ...[0, 1, 2, 3].map((i) => {
      const y = HEAD_Y + 0.02 - i * 0.095;
      return lock([[0.4, y + 0.04, 0.06], [0.52, y - 0.01, -0.01], [0.635 - Math.abs(i - 1.3) * 0.035, y - 0.075, -0.09]], taper(0.095, 0.02), 6);
    }),
  ),
);

function buildZuzu(_def: CharacterDef, face: Face): Rig {
  const group = (parent: THREE.Object3D, x = 0, y = 0, z = 0) => {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    parent.add(g);
    return g;
  };
  const part = (name: string, parent: THREE.Object3D, build: (m: Model) => void) =>
    parent.add(
      cachedModel(`zuzu:${name}`, () => {
        const m = new Model();
        build(m);
        return m;
      }),
    );
  const body = new THREE.Group();
  const hips = group(body, 0, HIP_Y);

  // Round haunches running into big soft paws with toes and beans.
  const [legL, legR] = [-1, 1].map((side) => {
    const leg = group(hips, side * 0.15);
    part('leg', leg, (m) => {
      const paw = carve(0.02, blend(0.05, ellipsoid([0, -0.315, 0.055], [0.12, 0.078, 0.15]), ...[-0.062, 0, 0.062].map((x) => ball(x, -0.325, 0.165, 0.05))), (_x, y) => y + 0.385);
      m.sculpt(blend(0.07, ellipsoid([0, -0.1, -0.02], [0.145, 0.17, 0.165]), limb([0, -0.14, -0.01], [0, -0.28, 0.01], 0.105, 0.095), paw), FUR, {
        cell: 0.022,
        min: [-0.2, -0.41, -0.22],
        max: [0.2, 0.12, 0.28],
        finish: 'fur',
        paint: (c, _x, y, z) => void c.lerp(cream, mix(-y + z * 0.35, 0.22, 0.29)),
      });
    });
    return leg;
  });

  const torso = group(hips);
  part('torso', torso, (m) => {
    m.sculpt(blend(0.14, ellipsoid([0, 0.17, 0], [0.3, 0.28, 0.275]), ellipsoid([0, 0.4, 0.0], [0.215, 0.17, 0.2])), FUR, {
      cell: 0.024,
      min: [-0.36, -0.16, -0.34],
      max: [0.36, 0.62, 0.34],
      finish: 'fur',
      paint: (c, x, y, z) => {
        if (z > 0) c.lerp(cream, mix(1 - Math.hypot(x / 0.2, (y - 0.17) / 0.25), 0, 0.28));
        else c.lerp(dark, mix(Math.sin(y * 26) * (0.24 - Math.abs(x)) * 5, 0.25, 0.55) * 0.85);
      },
    });
    // Fluffy bib.
    const bib = blend(0.02, ...[-2, -1, 0, 1, 2].map((i) => lock([[i * 0.05, 0.45, 0.15], [i * 0.062, 0.37, 0.235], [i * 0.05, 0.27 + Math.abs(i) * 0.035, 0.262 - Math.abs(i) * 0.014]], taper(0.056, 0.02), 6)));
    m.sculpt(bib, CREAM, { cell: 0.018, min: [-0.22, 0.2, 0.05], max: [0.22, 0.55, 0.33], finish: 'fur' });
    // Star-traveler's collar with a glowing crystal.
    m.sculpt(ringY([0, 0.505, 0], 0.19, 0.042, 0.95), COLLAR, { cell: 0.019, min: [-0.27, 0.43, -0.27], max: [0.27, 0.58, 0.27], roughness: 0.35 });
    m.add(new THREE.TorusGeometry(0.052, 0.013, 12, 32), 0xffd27a, { at: [0, 0.475, 0.222], rot: [-0.25, 0, 0], finish: 'metal' });
    m.add(new THREE.OctahedronGeometry(0.046), 0xffe45c, { at: [0, 0.475, 0.228], scale: [1, 1.15, 0.6], glow: 1.4, roughness: 0.1 });
    m.pair(new THREE.SphereGeometry(0.014, 16, 12), 0x8ff6ff, { at: [0.115, 0.51, 0.195], glow: 1.6 });
  });

  const [armL, armR] = [-1, 1].map((side) => {
    const arm = group(torso, side * 0.24, 0.4, 0.02);
    part(`arm${side}`, arm, (m) =>
      m.sculpt(blend(0.03, limb([-side * 0.03, 0, 0], [side * 0.03, -0.24, 0.02], 0.085, 0.072), ellipsoid([side * 0.03, -0.29, 0.025], [0.078, 0.082, 0.085]), ...[-0.045, 0, 0.045].map((z) => ball(side * 0.03, -0.345, 0.03 + z, 0.034))), FUR, {
        cell: 0.02,
        min: [-0.15, -0.41, -0.12],
        max: [0.15, 0.11, 0.17],
        finish: 'fur',
        paint: (c, _x, y) => void c.lerp(cream, mix(-y, 0.2, 0.25)),
      }),
    );
    const hand = group(arm, side * 0.03, -0.27, 0.025);
    return Object.assign(arm, { hand });
  });

  const head = group(torso, 0, 0.5);
  part('head', head, (m) => {
    m.sculpt(blend(0.05, HEAD, RUFF), FUR, {
      cell: 0.0245,
      min: [-0.7, -0.12, -0.52],
      max: [0.7, 0.92, 0.54],
      finish: 'fur',
      paint: (c, x, y, z) => {
        const ax = Math.abs(x);
        // Pale muzzle and ruff tips, dark tiger stripes over the crown.
        c.lerp(cream, z > 0.25 ? mix(1 - Math.hypot(x / 0.17, (y - (HEAD_Y - 0.13)) / 0.1), 0, 0.25) : 0);
        c.lerp(cream, mix(ax, 0.55, 0.63) * 0.9);
        const crown = mix(y, HEAD_Y + 0.2, HEAD_Y + 0.3);
        const stripe = Math.max(mix(0.03 - ax, 0, 0.012), mix(0.028 - Math.abs(ax - 0.13 - (y - 0.8) * -0.25), 0, 0.012));
        c.lerp(dark, crown * stripe * mix(z, -0.32, -0.2));
      },
    });
    // Crest of fluff between the ears.
    const crest = blend(0.02, ...[[-0.07, 0.95, 0.14], [0, 1.0, 0.2], [0.075, 0.94, 0.12]].map(([x, y, z]) => lock([[x * 0.6, 0.78, 0.05], [x, 0.88, 0.12], [x * 1.5, y, z]], taper(0.062, 0.02), 6)));
    m.sculpt(crest, FUR, { cell: 0.018, min: [-0.22, 0.7, -0.06], max: [0.22, 1.05, 0.3], finish: 'fur' });
    m.add(new THREE.SphereGeometry(0.03, 24, 16), 0xff7f9f, { at: [0, HEAD_Y - 0.06, 0.482], scale: [1.25, 0.8, 0.8], roughness: 0.18 });
    for (const s of [-1, 1]) {
      for (let i = -1; i <= 1; i++) {
        const w = new THREE.CatmullRomCurve3([[0.1, -0.11 + i * 0.022, 0.465], [0.27, -0.095 + i * 0.05, 0.47], [0.46, -0.13 + i * 0.085, 0.38]].map(([x, y, z]) => new THREE.Vector3(s * x, HEAD_Y + y, z)));
        m.add(new THREE.TubeGeometry(w, 14, 0.0042, 6), 0xffffff, { roughness: 0.3 });
      }
    }
  });
  head.add(faceDecal('zuzu', HEAD, face, [0, HEAD_Y, 0], 1.7, 1.6, 0.25));

  // Tall ears, cupped, pink and tufted inside.
  const ears = [-1, 1].map((side) => {
    const ear = group(head, side * 0.29, HEAD_Y + 0.33, -0.02);
    part('ear', ear, (m) => {
      const cone = place(limb([0, 0, 0], [0, 0.36, 0], 0.17, 0.028), [0, 0, 0]);
      const outer: Sdf = (x, y, z) => cone(x, y, z / 0.5) * 0.62;
      const cup: Sdf = (x, y, z) => limb([0, 0.02, 0], [0, 0.31, 0], 0.125, 0.012)(x, y, (z - 0.085) / 0.55) * 0.62;
      m.sculpt(carve(0.02, outer, cup), FUR, { cell: 0.02, min: [-0.2, -0.16, -0.12], max: [0.2, 0.42, 0.13], finish: 'fur', paint: (c, x, y, z) => void (z > 0.012 && cup(x, y, z) < 0.012 ? c.set(PINK) : c.lerp(dark, mix(y, 0.2, 0.34))) });
      const tuft = blend(0.015, ...[-0.045, 0.0, 0.045].map((x, i) => lock([[x, -0.02, 0.045], [x * 1.1, 0.07, 0.085], [x * 0.7, 0.15 + (i % 2) * 0.04, 0.075]], taper(0.034, 0.02), 5)));
      m.sculpt(tuft, CREAM, { cell: 0.0165, min: [-0.1, -0.07, 0], max: [0.1, 0.23, 0.14], finish: 'fur' });
    });
    return ear;
  });

  // Curly antennae with glowing bulbs.
  const antennae = [-1, 1].map((side) => {
    const ant = group(head, side * 0.1, HEAD_Y + 0.42, 0.02);
    part(`antenna${side}`, ant, (m) => {
      const curve = new THREE.CatmullRomCurve3([[0, -0.03, 0], [0.04, 0.17, 0.05], [0.14, 0.31, 0.06], [0.25, 0.32, 0.03], [0.26, 0.25, 0.02]].map(([x, y, z]) => new THREE.Vector3(side * x, y, z)));
      m.add(new THREE.TubeGeometry(curve, 28, 0.0165, 12), FUR_DARK, { roughness: 0.45 });
      m.add(new THREE.SphereGeometry(0.06, 28, 20), GLOW, { at: [side * 0.262, 0.215, 0.02], glow: 1.5, roughness: 0.15 });
      m.add(new THREE.TorusGeometry(0.03, 0.01, 10, 24), 0xffd27a, { at: [side * 0.262, 0.262, 0.02], rot: [Math.PI / 2, 0, 0], finish: 'metal' });
    });
    return ant;
  });

  // The tail is a chain of overlapping tapered segments, each its own pivot,
  // so the swish ripples from base to tip.
  const tail = group(torso, 0, 0.06, -0.22);
  const joints: THREE.Group[] = [];
  let parent: THREE.Object3D = tail;
  const girth = (i: number) => 0.062 + Math.sin((i / TAIL_SEGMENTS) * Math.PI * 0.8) * 0.024;
  for (let i = 0; i < TAIL_SEGMENTS; i++) {
    const joint = group(parent, 0, i > 0 ? SEG : 0, 0);
    part(`tail${i}`, joint, (m) => {
      const s = ripple(limb([0, 0, 0], [0, SEG, 0], girth(i), girth(i + 1)), (x, y, z) => Math.sin(y * 80 + Math.atan2(z, x) * 3) * 0.0025);
      m.sculpt(s, i % 3 === 2 ? FUR_DARK : FUR, { cell: 0.024, min: [-0.12, -0.1, -0.12], max: [0.12, 0.21, 0.12], finish: 'fur' });
    });
    joints.push(joint);
    parent = joint;
  }
  part('tip', parent, (m) => {
    const flame = overlap(0.01, blend(0.03, ...[0, 1, 2, 3, 4].map((i) => {
      const a = (i / 5) * Math.PI * 2;
      return lock([[0, SEG, 0], [Math.cos(a) * 0.075, SEG + 0.09, Math.sin(a) * 0.075], [Math.cos(a + 0.6) * 0.03, SEG + 0.23, Math.sin(a + 0.6) * 0.03]], taper(0.065, 0.02), 6);
    })), (_x, y) => SEG - 0.05 - y);
    m.sculpt(flame, GLOW, { cell: 0.021, min: [-0.17, 0.02, -0.17], max: [0.17, 0.4, 0.17], finish: 'fur', glow: 0.55 });
  });

  let t = Math.random() * 10;
  const tick = (dt: number, character: Character): void => {
    t += dt;
    const excited = character.pose === 'cheer' || character.pose === 'jump';
    const droop = character.pose === 'sulk';
    const speed = excited ? 9 : character.pose === 'walk' ? 6 : 2.4;
    const amp = excited ? 0.3 : droop ? 0.05 : 0.17;
    // Base sweeps back and up, then the tail curls forward over the top.
    tail.rotation.x = droop ? -2.3 : -1.95;
    joints.forEach((j, i) => {
      const k = i / TAIL_SEGMENTS;
      j.rotation.z = Math.sin(t * speed - i * 0.55) * amp * (0.4 + k);
      j.rotation.x = i === 0 ? 0 : droop ? 0.06 : 0.1 + k * 0.3;
    });
    antennae.forEach((a, i) => {
      a.rotation.z = Math.sin(t * (excited ? 12 : 3) + i * 1.7) * (excited ? 0.25 : 0.08);
      a.rotation.x = droop ? 0.5 : Math.sin(t * 2.1 + i) * 0.06;
    });
    ears.forEach((e, i) => {
      const side = i === 0 ? -1 : 1;
      const twitch = Math.max(0, Math.sin(t * 1.3 + i * 2.4) - 0.92) * 6;
      e.rotation.z = -side * (droop ? 0.95 : 0.36 + twitch * 0.25);
      e.rotation.x = droop ? 0.35 : -0.1;
      e.rotation.y = side * 0.25;
    });
  };

  return { body, hips, torso, head, armL, armR, legL, legR, handL: armL.hand, handR: armR.hand, tick };
}

/** Big alien cat eyes with slit pupils and an expressive little mouth. */
function drawCatFace(g: CanvasRenderingContext2D, e: Expression, blinking: boolean): void {
  const ink = '#1d2436';
  const eyeY = 112;
  g.lineCap = 'round';
  g.lineJoin = 'round';

  for (const side of [-1, 1]) {
    const x = 128 + side * 53;
    const blush = g.createRadialGradient(128 + side * 88, 162, 2, 128 + side * 88, 162, 24);
    blush.addColorStop(0, 'rgba(255, 90, 140, 0.45)');
    blush.addColorStop(1, 'rgba(255, 90, 140, 0)');
    g.fillStyle = blush;
    g.fillRect(100 + side * 88, 134, 56, 56);

    if (blinking || e === 'happy') {
      g.strokeStyle = ink;
      g.lineWidth = 8.5;
      g.beginPath();
      if (e === 'happy') g.arc(x, eyeY + 14, 24, Math.PI * 1.14, Math.PI * 1.86);
      else g.arc(x, eyeY - 8, 25, Math.PI * 0.14, Math.PI * 0.86);
      g.stroke();
      continue;
    }
    const h = e === 'surprised' ? 37 : 33;
    g.save();
    g.translate(x, eyeY);
    g.rotate(side * -0.2);
    g.beginPath();
    g.ellipse(0, 0, 30, h, 0, 0, Math.PI * 2);
    g.save();
    g.clip();
    const iris = g.createRadialGradient(0, 16, 3, 0, 2, 38);
    iris.addColorStop(0, '#fff6a8');
    iris.addColorStop(0.5, EYE);
    iris.addColorStop(0.85, '#e0660f');
    iris.addColorStop(1, '#8a2d12');
    g.fillStyle = iris;
    g.fillRect(-32, -40, 64, 80);
    // Fine radial flecks.
    g.strokeStyle = 'rgba(255, 240, 170, 0.35)';
    g.lineWidth = 1.4;
    for (let i = 0; i < 26; i++) {
      const a = (i / 26) * Math.PI * 2;
      g.beginPath();
      g.moveTo(Math.cos(a) * 12, Math.sin(a) * 15);
      g.lineTo(Math.cos(a) * 24, Math.sin(a) * 27);
      g.stroke();
    }
    g.fillStyle = '#0f0b18';
    g.beginPath();
    g.ellipse(0, 1, e === 'surprised' ? 17 : 9, h - 8, 0, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#ffffff';
    g.beginPath();
    g.ellipse(-10, -13, 7.5, 9.5, 0, 0, Math.PI * 2);
    g.fill();
    g.globalAlpha = 0.7;
    g.beginPath();
    g.arc(10, 14, 3.6, 0, Math.PI * 2);
    g.fill();
    g.globalAlpha = 1;
    if (e === 'sad' || e === 'determined') {
      const [inner, outer] = e === 'determined' ? [-6, -24] : [-26, -8];
      g.fillStyle = '#5cc6b8';
      g.strokeStyle = ink;
      g.lineWidth = 6;
      g.beginPath();
      g.moveTo(-side * 44, inner);
      g.lineTo(side * 44, outer);
      g.lineTo(side * 44, -60);
      g.lineTo(-side * 44, -60);
      g.closePath();
      g.fill();
      g.stroke();
    }
    g.restore();
    g.strokeStyle = ink;
    g.lineWidth = 5;
    g.stroke();
    // Swept outer corner.
    g.fillStyle = ink;
    g.beginPath();
    g.moveTo(side * 16, -h + 3);
    g.quadraticCurveTo(side * 34, -h + 8, side * 41, -17);
    g.quadraticCurveTo(side * 31, -12, side * 26, -14);
    g.closePath();
    g.fill();
    g.restore();
  }

  g.strokeStyle = ink;
  g.lineWidth = 5;
  g.fillStyle = '#6d1f33';
  const my = 184;
  g.beginPath();
  switch (e) {
    case 'happy':
      g.moveTo(106, my - 2);
      g.quadraticCurveTo(117, my + 7, 128, my - 3);
      g.quadraticCurveTo(139, my + 7, 150, my - 2);
      g.bezierCurveTo(148, my + 32, 108, my + 32, 106, my - 2);
      g.fill();
      g.stroke();
      g.fillStyle = '#ff7d8c';
      g.beginPath();
      g.ellipse(128, my + 16, 11, 6, 0, 0, Math.PI * 2);
      g.fill();
      break;
    case 'sad':
      g.moveTo(113, my + 12);
      g.quadraticCurveTo(128, my, 143, my + 12);
      g.stroke();
      break;
    case 'surprised':
      g.ellipse(128, my + 10, 9, 12, 0, 0, Math.PI * 2);
      g.fill();
      g.stroke();
      break;
    case 'determined':
      g.moveTo(112, my + 5);
      g.quadraticCurveTo(132, my + 9, 146, my - 1);
      g.stroke();
      break;
    default:
      g.moveTo(109, my - 1);
      g.quadraticCurveTo(118, my + 10, 128, my - 3);
      g.quadraticCurveTo(138, my + 10, 147, my - 1);
      g.stroke();
  }
}
