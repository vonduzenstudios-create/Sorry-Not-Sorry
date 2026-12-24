import * as THREE from 'three';
import { cachedModel, Model, type PartOptions } from '../render/model';
import { keep } from '../render/release';
import { ball, blend, block, carve, ellipsoid, inflate, limb, lock, mirror, overlap, plane, project, ringY, ripple, taper, type Sdf, type V3 } from '../render/sculpt';
import { toon } from '../render/toon';
import type { Rig } from './character';
import type { Face } from './face';

/*
 * The shared human body: a sculpted head, jointed limbs, real hands and
 * sneakers. Each character supplies hair, clothes and accessories on top.
 * Every bone is one mesh, however many parts are modeled into it.
 */

export const HIP_Y = 0.55;
export const HEAD_Y = 0.38;
const ELBOW = -0.2;
const KNEE = -0.21;

// ------------------------------------------------------------------ head

const SKULL = blend(0.16, ellipsoid([0, 0.435, -0.02], [0.4, 0.375, 0.385]), ellipsoid([0, 0.27, 0.05], [0.325, 0.235, 0.3]));

const FACE_FORM = blend(0.05, blend(0.12, SKULL, mirror(ball(0.185, 0.235, 0.205, 0.11))), ellipsoid([0, 0.272, 0.375], [0.034, 0.028, 0.045]));

const EAR = mirror(carve(0.025, ellipsoid([0.405, 0.335, -0.02], [0.05, 0.095, 0.068]), ellipsoid([0.455, 0.34, 0.012], [0.035, 0.058, 0.036])));

const NECK = limb([0, -0.12, -0.015], [0, 0.12, -0.01], 0.118);

export const HEAD_FORM = blend(0.045, blend(0.06, FACE_FORM, NECK), EAR);

/** A point on (or `r` times out from) the head, by angle: `az` turns from the nose toward +x, `el` tilts up. */
export function onHead(az: number, el: number, r = 1): V3 {
  const R = 0.405 * r;
  return [Math.sin(az) * Math.cos(el) * R, 0.42 + Math.sin(el) * R * 0.96, Math.cos(az) * Math.cos(el) * R - 0.015];
}

/** A lock of hair lying along the head through (az, el, distance) stops. */
export function strand(stops: [number, number, number][], radius: number, tip = 0.12, steps = 7): Sdf {
  return lock(stops.map((s) => onHead(...s)), taper(radius, tip), steps);
}

/** Close-cropped base layer behind a hairline; `line` raises it, `thick` puffs it out. */
export function scalp(thick = 0.03, line = 0.26, soft = 0.03): Sdf {
  return overlap(soft, inflate(SKULL, thick), plane([0, -0.75, 0.66], -line));
}

export function skinPaint(blush: number, amount = 0.5): NonNullable<PartOptions['paint']> {
  const tint = new THREE.Color(blush);
  return (c, x, y, z) => {
    // Warm the nose, ears and cheeks the way real skin does.
    const nose = Math.exp(-((x / 0.05) ** 2 + ((y - 0.272) / 0.045) ** 2)) * (z > 0.3 ? 1 : 0);
    const cheek = Math.exp(-(((Math.abs(x) - 0.23) / 0.1) ** 2 + ((y - 0.24) / 0.075) ** 2)) * (z > 0 ? 1 : 0);
    const ear = Math.abs(x) > 0.41 ? 0.8 : 0;
    c.lerp(tint, Math.min(1, nose * 0.8 + cheek * 0.6 + ear) * amount);
  };
}

const decals = new Map<string, THREE.BufferGeometry>();

/** The painted face, shrink-wrapped onto a sculpted head so it follows the nose and cheeks. */
export function faceDecal(key: string, form: Sdf, face: Face, center: V3, spanX = 1.7, spanY = 1.5, roughness = 0.32): THREE.Mesh {
  let geo = decals.get(key);
  if (!geo) {
    const n = 36;
    geo = new THREE.PlaneGeometry(1, 1, n, n);
    const pos = geo.getAttribute('position');
    const uv = geo.getAttribute('uv');
    const from = new THREE.Vector3(...center);
    const dir = new THREE.Vector3();
    for (let i = 0; i < pos.count; i++) {
      const a = (uv.getX(i) - 0.5) * spanX;
      const b = (uv.getY(i) - 0.5) * spanY;
      dir.set(Math.sin(a) * Math.cos(b), Math.sin(b), Math.cos(a) * Math.cos(b));
      const t = project(form, from, dir, 0.95) + 0.004;
      pos.setXYZ(i, from.x + dir.x * t, from.y + dir.y * t, from.z + dir.z * t);
    }
    geo.computeVertexNormals();
    decals.set(key, keep(geo));
  }
  const mat = toon(0xffffff, { map: face.texture, transparent: true, roughness });
  mat.depthWrite = false;
  mat.polygonOffset = true;
  mat.polygonOffsetFactor = -1;
  const mesh = new THREE.Mesh(geo, mat);
  mesh.receiveShadow = true;
  return mesh;
}

// ------------------------------------------------------------------ hands and feet

/** Chunky four-fingered hand hanging from the wrist at the origin; `side` is -1 for the left. */
function hand(side: number): Sdf {
  const s = -side;
  const parts: Sdf[] = [ellipsoid([0, -0.045, 0], [0.038, 0.06, 0.054])];
  for (const [z, len] of [
    [0.034, 0.045],
    [0, 0.054],
    [-0.034, 0.042],
  ]) {
    parts.push(limb([0, -0.075, z], [s * 0.012, -0.085 - len * 0.45, z * 1.08], 0.0225, 0.022));
    parts.push(limb([s * 0.012, -0.085 - len * 0.45, z * 1.08], [s * 0.032, -0.082 - len, z * 1.05], 0.022, 0.018));
  }
  parts.push(limb([s * 0.006, -0.03, 0.035], [s * 0.02, -0.07, 0.078], 0.023, 0.02));
  return blend(0.014, ...parts);
}

export interface ShoeSpec {
  upper: number;
  sole: number;
  accent: number;
  laces?: number;
  /** Collar rises over the ankle. */
  high?: boolean;
}

function shoe(m: Model, s: ShoeSpec, y: number): void {
  const at = (dy: number) => y + dy;
  // Upper: toe box and heel flowing into the ankle.
  const upper = carve(
    0.02,
    blend(0.07, ellipsoid([0, at(0.068), 0.105], [0.082, 0.066, 0.1]), ellipsoid([0, at(0.085), -0.04], [0.08, 0.085, 0.085]), limb([0, at(0.09), -0.03], [0, at(s.high ? 0.19 : 0.15), -0.035], 0.082, 0.08)),
    (_x, yy) => yy - at(0.03),
  );
  const min: V3 = [-0.13, at(-0.01), -0.17];
  const max: V3 = [0.13, at(0.3), 0.24];
  m.sculpt(upper, s.upper, { cell: 0.02, min, max, finish: 'fabric', roughness: 0.7 });
  const outline = blend(0.09, ellipsoid([0, at(0.022), 0.1], [0.098, 0.2, 0.118]), ellipsoid([0, at(0.022), -0.045], [0.09, 0.2, 0.095]));
  const sole = ripple(overlap(0.018, outline, (_x, yy) => Math.abs(yy - at(0.022)) - 0.024), (_x, yy, z) => (yy < at(0.012) ? Math.sin(z * 130) * 0.0025 : 0));
  m.sculpt(sole, s.sole, { cell: 0.0185, min, max: [0.13, at(0.08), 0.26], roughness: 0.6 });
  m.sculpt(overlap(0.01, inflate(ellipsoid([0, at(0.06), 0.125], [0.082, 0.058, 0.092]), 0.006), (_x, _y, z) => 0.13 - z), s.accent, { cell: 0.016, min, max: [0.13, at(0.14), 0.26], roughness: 0.5 });
  for (let i = 0; i < 3; i++) {
    const k = i / 2;
    m.add(new THREE.CapsuleGeometry(0.0085, 0.062 - k * 0.008, 4, 10), s.laces ?? 0xffffff, { at: [0, at(0.127 + k * 0.034), 0.108 - k * 0.045], rot: [0, 0.12 * (i % 2 ? 1 : -1), Math.PI / 2], finish: 'fabric' });
  }
  m.pair(new THREE.CapsuleGeometry(0.009, 0.075, 4, 10), s.accent, { at: [0.083, at(0.085), -0.005], rot: [1.0, 0, 0], roughness: 0.5 });
  if (s.high) m.add(new THREE.TorusGeometry(0.076, 0.017, 10, 24), s.accent, { at: [0, at(0.2), -0.035], rot: [Math.PI / 2, 0, 0], finish: 'fabric' });
}

// ------------------------------------------------------------------ body

export interface HumanSpec {
  id: string;
  skin: number;
  /** Warm tone mixed into cheeks, nose, ears and knuckles. */
  flush: number;
  hair: (m: Model) => void;
  /** Shirt, jacket and anything else that moves with the chest. */
  torso: (m: Model) => void;
  sleeve: { color: number; cuff: number; loose?: number; band?: number };
  pants: { color: number; loose?: number; cuff?: number; finish?: 'fabric' | 'plain' };
  shoes: ShoeSpec;
}

/** Shirt-shaped trunk; `puff` loosens it, `length` drops the hem. */
export function trunk(puff = 0, length = 0): Sdf {
  const form = blend(0.13, ellipsoid([0, 0.06 - length * 0.5, 0], [0.235 + puff, 0.15 + length, 0.185 + puff]), ellipsoid([0, 0.33, 0.005], [0.255 + puff, 0.22, 0.2 + puff]), limb([-0.17, 0.485, -0.01], [0.17, 0.485, -0.01], 0.108 + puff * 0.5));
  // Cloth gathers above the hem and pulls from the underarms.
  return ripple(form, (x, y, z) => {
    const waist = Math.exp(-(((y - 0.13 + length) / 0.085) ** 2));
    const pull = Math.exp(-(((Math.abs(x) - 0.21) / 0.08) ** 2 + ((y - 0.36) / 0.09) ** 2));
    return Math.sin(y * 62 + Math.sin(x * 9 + z * 4) * 1.7) * 0.0065 * waist + Math.sin((y + Math.abs(x) * 0.9) * 58) * 0.005 * pull;
  });
}

/** Region that holds any torso garment. */
export const TORSO_BOX = { min: [-0.42, -0.2, -0.38], max: [0.42, 0.74, 0.42] } as const;

/** Keeps the band of a garment between two heights. */
export function between(s: Sdf, lo: number, hi: number, soft = 0.02): Sdf {
  return overlap(soft, s, (_x, y) => Math.max(lo - y, y - hi));
}

export function buildHumanRig(spec: HumanSpec, face: Face): Rig {
  const group = (parent: THREE.Object3D, x = 0, y = 0, z = 0) => {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    parent.add(g);
    return g;
  };
  const part = (name: string, parent: THREE.Object3D, build: (m: Model) => void) =>
    parent.add(
      cachedModel(`${spec.id}:${name}`, () => {
        const m = new Model();
        build(m);
        return m;
      }),
    );

  const body = new THREE.Group();
  const hips = group(body, 0, HIP_Y);
  const torso = group(hips);
  part('torso', torso, spec.torso);

  const pants = spec.pants;
  const loose = pants.loose ?? 0;
  const cloth = pants.finish ?? 'fabric';
  part('hips', hips, (m) =>
    m.sculpt(blend(0.1, ellipsoid([0, 0.015, 0], [0.215 + loose * 0.4, 0.13, 0.17 + loose * 0.4]), mirror(limb([0.11, -0.02, 0], [0.13, -0.1, 0], 0.112 + loose))), pants.color, { cell: 0.028, min: [-0.32, -0.28, -0.27], max: [0.32, 0.2, 0.27], finish: cloth }),
  );

  const legs = [-1, 1].map((side) => {
    const leg = group(hips, side * 0.13);
    part('thigh', leg, (m) => m.sculpt(limb([0, -0.05, 0], [0, KNEE, 0.004], 0.112 + loose, 0.096 + loose), pants.color, { cell: 0.026, min: [-0.18, -0.36, -0.18], max: [0.18, 0.12, 0.18], finish: cloth }));
    const knee = group(leg, 0, KNEE, 0.004);
    part('shin', knee, (m) => {
      const fold = ripple(limb([0, 0, 0], [0, -0.17, -0.012], 0.097 + loose, 0.086 + loose * 1.15), (x, y, z) => Math.sin(y * 90 + x * 14 + z * 9) * 0.006 * Math.exp(-(((y + 0.15) / 0.05) ** 2)));
      m.sculpt(fold, pants.color, { cell: 0.022, min: [-0.17, -0.3, -0.17], max: [0.17, 0.12, 0.17], finish: cloth });
      if (pants.cuff !== undefined) m.sculpt(ringY([0, -0.215, -0.012], 0.072 + loose, 0.027), pants.cuff, { cell: 0.016, min: [-0.17, -0.27, -0.17], max: [0.17, -0.16, 0.17], finish: cloth });
      shoe(m, spec.shoes, -0.345);
    });
    return { leg, knee };
  });

  const sleeve = spec.sleeve;
  const wide = sleeve.loose ?? 0;
  const arms = [-1, 1].map((side) => {
    const arm = group(torso, side * 0.285, 0.485, -0.005);
    // Shoulders lean out a little so the arms clear the jacket.
    part(`upper${side}`, arm, (m) => {
      const s = ripple(limb([-side * 0.02, -0.015, 0], [side * 0.035, ELBOW, 0], 0.098 + wide * 0.6, 0.08 + wide), (x, y, z) => Math.sin(y * 84 + x * 11 - z * 13) * 0.0045 * Math.exp(-(((y + 0.17) / 0.06) ** 2)));
      m.sculpt(s, sleeve.color, { cell: 0.022, min: [-0.18, -0.36, -0.17], max: [0.18, 0.13, 0.17], finish: 'fabric' });
    });
    const elbow = group(arm, side * 0.035, ELBOW, 0);
    part(`fore${side}`, elbow, (m) => {
      const s = ripple(limb([0, 0, 0], [0, -0.115, 0], 0.081 + wide, 0.07 + wide * 1.25), (x, y, z) => Math.sin(y * 96 + x * 15 + z * 12) * 0.005 * Math.exp(-(((y + 0.1) / 0.05) ** 2)));
      m.sculpt(overlap(0.015, s, (_x, y) => -0.148 - y), sleeve.color, { cell: 0.02, min: [-0.15, -0.24, -0.15], max: [0.15, 0.12, 0.15], finish: 'fabric' });
      // Ribbed cuff.
      const cuff = ripple(ringY([0, -0.158, 0], 0.045 + wide * 0.4, 0.024), (x, _y, z) => Math.sin(Math.atan2(z, x) * 18) * 0.002);
      m.sculpt(cuff, sleeve.cuff, { cell: 0.0155, min: [-0.1, -0.2, -0.1], max: [0.1, -0.11, 0.1], finish: 'fabric' });
      if (sleeve.band !== undefined) m.sculpt(ringY([0, -0.095, 0], 0.062 + wide * 1.2, 0.021), sleeve.band, { cell: 0.018, min: [-0.13, -0.16, -0.13], max: [0.13, -0.07, 0.13], finish: 'fabric' });
    });
    const wrist = group(elbow, 0, -0.165, 0);
    part(`hand${side}`, wrist, (m) =>
      m.sculpt(blend(0.02, hand(side), limb([0, 0.04, 0], [0, -0.03, 0], 0.036)), spec.skin, {
        cell: 0.0145,
        min: [-0.09, -0.17, -0.09],
        max: [0.09, 0.07, 0.12],
        finish: 'skin',
        paint: (c, _x, y) => void c.lerp(new THREE.Color(spec.flush), 0.35 * THREE.MathUtils.smoothstep(-y, 0.08, 0.14)),
      }),
    );
    return { arm, elbow, wrist };
  });

  const head = group(torso, 0, 0.635);
  part('head', head, (m) => m.sculpt(HEAD_FORM, spec.skin, { cell: 0.025, min: [-0.5, -0.24, -0.45], max: [0.5, 0.86, 0.48], finish: 'skin', paint: skinPaint(spec.flush) }));
  part('hair', head, spec.hair);
  head.add(faceDecal('human', HEAD_FORM, face, [0, HEAD_Y, 0]));

  return {
    body, hips, torso, head,
    armL: arms[0].arm, armR: arms[1].arm, legL: legs[0].leg, legR: legs[1].leg,
    elbowL: arms[0].elbow, elbowR: arms[1].elbow, kneeL: legs[0].knee, kneeR: legs[1].knee,
    handL: arms[0].wrist, handR: arms[1].wrist,
  };
}

/** Ribbed band around a garment: hems, waistbands. */
export function rib(y: number, rx: number, rz: number, r: number): Sdf {
  return ripple(ringY([0, y, 0], rx, r, rz / rx), (x, _y, z) => Math.sin(Math.atan2(z, x) * 40) * 0.0022);
}

export { block };
