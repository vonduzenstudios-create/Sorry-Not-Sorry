import * as THREE from 'three';
import { cachedModel, Model } from '../render/model';
import { blend, block, ellipsoid, limb, lock, place, ripple, taper, type Sdf } from '../render/sculpt';
import { toon } from '../render/toon';
import { faceDecal } from './anatomy';
import type { Character, Rig } from './character';
import type { Expression, Face } from './face';
import type { CharacterDef } from './roster';

/**
 * Wisp: a little bedsheet ghost. No legs, so the body floats and bobs, the
 * draped folds ripple, and two stubby sheet "arms" still give poses and
 * minigame props (mallets, paddles...) something to hang from.
 */

const SHEET = 0xf4f0ff;
const PINK = 0xff5fa8;
const HIP_Y = 0.55;
const R = 0.52;
const HOVER = 0.14;
const SCALLOPS = 9;

/** Sheet radius at height y (torso space): a soft bell from the shoulders down. */
function bell(y: number): number {
  const k = THREE.MathUtils.clamp((0.45 - y) / 0.9, 0, 1);
  return R * (1 - 0.05 * Math.sin(k * Math.PI) + 0.24 * k ** 1.8);
}

/** The whole draped sheet as one skin: smooth dome, then folds that deepen toward a scalloped hem. */
const RINGS = 56;
const AROUND = 96;
function drape(geo: THREE.BufferGeometry, t: number, wind: number): void {
  const pos = geo.getAttribute('position') as THREE.BufferAttribute;
  const col = geo.getAttribute('color') as THREE.BufferAttribute;
  const deep = 0.62;
  for (let i = 0; i <= RINGS; i++) {
    const k = i / RINGS;
    for (let j = 0; j <= AROUND; j++) {
      const o = i * (AROUND + 1) + j;
      const a = (j / AROUND) * Math.PI * 2;
      let r: number;
      let y: number;
      if (k < 0.36) {
        // Dome, very slightly pointed so it reads as cloth over a head.
        const lat = (1 - k / 0.36) * (Math.PI / 2);
        r = Math.cos(lat) * R;
        y = 0.45 + Math.sin(lat) * R * 1.03;
      } else {
        const d = (k - 0.36) / 0.64;
        y = 0.45 - d * 0.9;
        r = bell(y);
        const fall = d * d;
        const drift = Math.sin(a * 2 + t * 1.7) * 0.5 + Math.sin(a * 3 - t * 1.1) * 0.35;
        const fold = Math.cos(a * SCALLOPS + drift);
        // The face stays smooth; folds gather at the sides and back.
        const calm = 1 - 0.75 * Math.max(0, Math.sin(a)) ** 3 * (1 - d);
        r += (Math.sign(fold) * Math.abs(fold) ** 0.8 * 0.052 + Math.sin(a * 17 + t) * 0.006) * fall * calm * (1 + wind * 0.4);
        y += (fold * 0.5 + 0.5) * 0.085 * fall + Math.sin(a * 2 - t * 2.6) * 0.02 * fall * (1 + wind);
        const shade = 1 - (0.5 - fold * 0.5) * (1 - deep) * fall * calm;
        col.setXYZ(o, shade * 0.97, shade * 0.96, Math.min(1, shade * 1.04));
      }
      pos.setXYZ(o, Math.cos(a) * r, y, Math.sin(a) * r - wind * 0.12 * Math.max(0, 0.3 - y) ** 1.5);
    }
  }
  pos.needsUpdate = true;
  col.needsUpdate = true;
  geo.computeVertexNormals();
  // Weld the shading across the seam where the sheet meets itself.
  const nor = geo.getAttribute('normal') as THREE.BufferAttribute;
  const n = new THREE.Vector3();
  for (let i = 0; i <= RINGS; i++) {
    const p = i * (AROUND + 1);
    const q = p + AROUND;
    n.set(nor.getX(p) + nor.getX(q), nor.getY(p) + nor.getY(q), nor.getZ(p) + nor.getZ(q)).normalize();
    if (i === 0) n.set(0, 1, 0);
    for (const o of i === 0 ? Array.from({ length: AROUND + 1 }, (_, j) => j) : [p, q]) nor.setXYZ(o, n.x, n.y, n.z);
  }
}

function sheetGeometry(): THREE.BufferGeometry {
  const geo = new THREE.BufferGeometry();
  const count = (RINGS + 1) * (AROUND + 1);
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 3), 3));
  geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(count * 3).fill(0.97), 3));
  const index: number[] = [];
  for (let i = 0; i < RINGS; i++) {
    for (let j = 0; j < AROUND; j++) {
      const a = i * (AROUND + 1) + j;
      const b = a + AROUND + 1;
      if (i > 0) index.push(a, a + 1, b);
      index.push(a + 1, b + 1, b);
    }
  }
  geo.setIndex(index);
  drape(geo, 0, 0);
  return geo;
}

/** The still form the painted face is wrapped onto. */
const FORM: Sdf = (x, y, z) => (y > 0.45 ? Math.hypot(x, (y - 0.45) / 1.03, z) - R : (Math.hypot(x, z) - bell(y)) * 0.9);

function drawFace(g: CanvasRenderingContext2D, e: Expression, blinking: boolean): void {
  const ink = '#2b2440';
  const eyeY = 112;
  g.lineCap = 'round';
  g.lineJoin = 'round';
  for (const side of [-1, 1]) {
    const x = 128 + side * 42;
    g.strokeStyle = ink;
    g.fillStyle = ink;
    if (blinking || e === 'happy') {
      g.lineWidth = 10;
      g.beginPath();
      if (e === 'happy') g.arc(x, eyeY + 10, 18, Math.PI * 1.15, Math.PI * 1.85);
      else g.arc(x, eyeY - 2, 18, Math.PI * 0.15, Math.PI * 0.85);
      g.stroke();
    } else {
      // Big glossy bean eyes, the whole personality of a sheet ghost.
      const h = e === 'surprised' ? 34 : e === 'determined' ? 20 : 28;
      g.beginPath();
      g.ellipse(x, eyeY, 19, h, 0, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = '#ffffff';
      g.beginPath();
      g.ellipse(x - 6, eyeY - h * 0.4, 7, 9, -0.3, 0, Math.PI * 2);
      g.fill();
      g.beginPath();
      g.arc(x + 7, eyeY + h * 0.35, 3.5, 0, Math.PI * 2);
      g.fill();
      if (e === 'determined') {
        // Furrowed lid cuts across the top of each eye.
        g.strokeStyle = ink;
        g.lineWidth = 9;
        g.beginPath();
        g.moveTo(x - side * 22, eyeY - 30);
        g.lineTo(x + side * 20, eyeY - 18);
        g.stroke();
      }
    }
    if (e === 'sad') {
      g.strokeStyle = ink;
      g.lineWidth = 7;
      g.beginPath();
      g.moveTo(x - side * 18, eyeY - 34);
      g.lineTo(x + side * 14, eyeY - 44);
      g.stroke();
    }
  }

  g.fillStyle = 'rgba(255, 130, 170, 0.45)';
  for (const side of [-1, 1]) {
    g.beginPath();
    g.ellipse(128 + side * 74, 158, 17, 10, 0, 0, Math.PI * 2);
    g.fill();
  }

  g.strokeStyle = ink;
  g.fillStyle = '#5a2340';
  g.lineWidth = 7;
  const my = 170;
  g.beginPath();
  switch (e) {
    case 'happy':
      // Wide "boo!" grin with a little tongue.
      g.moveTo(102, my - 4);
      g.quadraticCurveTo(128, my + 40, 154, my - 4);
      g.closePath();
      g.fill();
      g.stroke();
      g.fillStyle = '#ff8fb0';
      g.beginPath();
      g.ellipse(128, my + 14, 11, 7, 0, 0, Math.PI * 2);
      g.fill();
      break;
    case 'surprised':
      g.ellipse(128, my + 6, 13, 18, 0, 0, Math.PI * 2);
      g.fill();
      g.stroke();
      break;
    case 'sad':
      g.moveTo(112, my + 12);
      g.quadraticCurveTo(128, my - 2, 144, my + 12);
      g.stroke();
      break;
    case 'determined':
      g.moveTo(112, my + 4);
      g.lineTo(128, my - 2);
      g.lineTo(144, my + 4);
      g.stroke();
      break;
    default:
      // Small "w" cat-mouth smile.
      g.moveTo(110, my);
      g.quadraticCurveTo(119, my + 10, 128, my);
      g.quadraticCurveTo(137, my + 10, 146, my);
      g.stroke();
  }
}

function buildGhost(_def: CharacterDef, face: Face): Rig {
  const body = new THREE.Group();
  const hips = new THREE.Group();
  hips.position.y = HIP_Y + HOVER;
  body.add(hips);

  // No legs: empty pivots keep the stock walk cycle harmless.
  const legL = new THREE.Group();
  const legR = new THREE.Group();
  hips.add(legL, legR);

  const torso = new THREE.Group();
  hips.add(torso);
  const geo = sheetGeometry();
  const cloth = toon(SHEET, { finish: 'plain', roughness: 0.7, emissive: 0x2a2450 });
  cloth.vertexColors = true;
  cloth.side = THREE.DoubleSide;
  const sheet = new THREE.Mesh(geo, cloth);
  sheet.castShadow = sheet.receiveShadow = true;
  torso.add(sheet);
  // A cool light glows from inside the sheet.
  const core = cachedModel('wisp:core', () => new Model().add(new THREE.SphereGeometry(0.2, 24, 16), 0xb9a8ff, { at: [0, 0.02, 0], scale: [1.2, 0.8, 1.2], glow: 1.6 }));
  core.castShadow = false;
  torso.add(core);

  const arms = [-1, 1].map((side) => {
    const pivot = new THREE.Group();
    pivot.position.set(side * (R - 0.05), 0.14, 0.04);
    pivot.add(
      cachedModel(`wisp:arm${side}`, () =>
        new Model().sculpt(blend(0.05, limb([-side * 0.05, 0.02, 0], [side * 0.075, -0.17, 0.02], 0.085, 0.072), ellipsoid([side * 0.085, -0.215, 0.03], [0.066, 0.07, 0.068])), SHEET, {
          cell: 0.021, min: [-0.2, -0.32, -0.13], max: [0.2, 0.14, 0.15], finish: 'plain', roughness: 0.7,
        }),
      ),
    );
    return pivot;
  });
  torso.add(...arms);

  // The head pivot sits at the dome's centre and carries the curl and bow.
  const head = new THREE.Group();
  head.position.y = 0.45;
  torso.add(head);
  // The face hangs off the torso, so nods don't peel it off the sheet.
  torso.add(faceDecal('wisp', FORM, face, [0, 0.36, 0], 1.7, 1.5, 0.2));
  head.add(
    cachedModel('wisp:trim', () => {
      const m = new Model();
      // A twist of cloth on top.
      m.sculpt(blend(0.06, ellipsoid([0, R * 0.98, -0.01], [0.13, 0.05, 0.13]), lock([[0, R, -0.01], [0.01, R + 0.11, -0.03], [0.09, R + 0.18, -0.03], [0.15, R + 0.13, -0.01]], taper(0.062, 0.1), 9)), SHEET, {
        cell: 0.018, min: [-0.2, R - 0.09, -0.2], max: [0.25, R + 0.28, 0.2], finish: 'plain', roughness: 0.7,
      });
      // Satin bow.
      const bow = blend(
        0.025,
        ellipsoid([0, 0, 0.01], [0.042, 0.046, 0.038]),
        ...[-1, 1].map((q) => ripple(place(ellipsoid([0, 0, 0], [0.1, 0.075, 0.045]), [q * 0.105, 0.018, 0], [0, 0, q * 0.3]), (x, y) => Math.sin(y * 90 - q * x * 24) * 0.004)),
        ...[-1, 1].map((q) => place(block([0, 0, 0], [0.03, 0.065, 0.013], 0.012), [q * 0.06, -0.095, 0], [0, 0, q * 0.45])),
      );
      return m.sculpt(place(bow, [-0.3, 0.42, 0.2], [-0.5, -0.45, 0.55]), PINK, { cell: 0.017, min: [-0.58, 0.18, -0.05], max: [-0.03, 0.68, 0.45], roughness: 0.3 });
    }),
  );

  let t = Math.random() * 10;
  let wind = 0;
  const tick = (dt: number, c: Character): void => {
    t += dt;
    const moving = c.pose === 'walk';
    const rate = moving ? 5 : 2.4;
    // Hover and bob instead of stepping while the cloth ripples.
    hips.position.y = HIP_Y + HOVER + Math.sin(t * rate) * (moving ? 0.05 : 0.07);
    wind += ((moving ? 1 : 0) - wind) * Math.min(1, dt * 5);
    drape(geo, t, wind);
    torso.rotation.z = Math.sin(t * rate * 0.5) * (moving ? 0.06 : 0.03);
  };

  return { body, hips, torso, head, armL: arms[0], armR: arms[1], legL, legR, tick };
}

export const GHOST: CharacterDef = {
  id: 'wisp',
  name: 'Wisp',
  tagline: 'Boo! ...sorry, was that too much?',
  colors: {
    accent: PINK,
    skin: SHEET,
    top: SHEET,
    bottom: SHEET,
    shoes: SHEET,
  },
  face: { style: 'human', eyeColor: '#2b2440', draw: drawFace },
  build: buildGhost,
};
