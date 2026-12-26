import * as THREE from 'three';
import { graveTheme } from '../audio/songs/graveSwordThemes';
import { glowSprite, seeded } from '../board/decor';
import { cachedModel, Model } from '../render/model';
import { css } from '../render/palette';
import { bevelBox, bevelCylinder } from '../render/refine';
import { ball, blend, block, carve, ellipsoid, limb, lock, overlap, plane, ripple, type Sdf, type V3 } from '../render/sculpt';
import { face, fall, knockOut, moveAnim, scorePanel, separate, stick } from './common';
import { bead, boulder, Bursts, copies, fbm2, gable, grass, lamp, landscape, mist, motes, noise2, type Placement, scatterRing, sceneryClock, setMood, smooth, strut, tint, weather } from './scenery';
import { Minigame, type MinigameDef, type MinigamePlayer } from './types';

const HALF_X = 8;
const HALF_Z = 5.5;
const SPEED = 4.4;
const SHOT_SPEED = 15;
const SHOT_LIFE = 0.45;
const COOLDOWN = 0.32;
const STUN = 0.7;
/** A zombie this close catches you. */
const CATCH = 0.62;
const ZOMBIE_SKIN = 0x86c462;
const SHIRTS = [0x7a4fc0, 0xe0702c, 0x2f86c8, 0xc93a66];
const STONES = [0x8f8ba6, 0x7d8a96, 0x9a8f9a];
const IRON = { finish: 'metal', roughness: 0.5, metalness: 0.4 } as const;
/** The fence line. */
const FENCE_X = HALF_X + 2.9;
const FENCE_Z = HALF_Z + 2.7;

interface Zombie {
  mesh: THREE.Group;
  hp: number;
  speed: number;
  size: number;
  /** 0..1 while climbing out of the ground. */
  rise: number;
  /** Seconds left of a stagger after being hit. */
  stagger: number;
  push: THREE.Vector3;
}

interface Shot {
  mesh: THREE.Object3D;
  vel: THREE.Vector3;
  life: number;
  owner: MinigamePlayer;
}

/** Everything but the arms of a chubby, wide-eyed zombie in a torn sweater. */
function zombieBody(shirt: number): THREE.Mesh {
  return cachedModel(`grave-zombie:${shirt}`, () => {
    const m = new Model();
    // Odd shoes: one boot, one sock with a toe poking out.
    m.sculpt(blend(0.05, ellipsoid([-0.15, 0.08, 0.05], [0.12, 0.09, 0.18]), limb([-0.15, 0.1, 0], [-0.15, 0.24, 0], 0.095)), 0x5a3426, { cell: 0.035, min: [-0.32, 0, -0.18], max: [0, 0.36, 0.28], roughness: 0.4 });
    m.sculpt(blend(0.05, ellipsoid([0.15, 0.075, 0.04], [0.105, 0.08, 0.16]), limb([0.15, 0.1, 0], [0.15, 0.24, 0], 0.085)), 0xe8dcc4, { cell: 0.035, min: [0.02, 0, -0.16], max: [0.3, 0.36, 0.24], finish: 'fabric', paint: (c, _x, y) => { tint(c, 0xc8433a, smooth(Math.sin(y * 44), -0.5, 0.5)); } });
    m.add(bead(0.045, 2), ZOMBIE_SKIN, { at: [0.12, 0.07, 0.19] });
    m.sculpt(blend(0.07, limb([-0.15, 0.27, 0], [-0.13, 0.45, 0], 0.125, 0.16), limb([0.15, 0.25, 0], [0.13, 0.45, 0], 0.125, 0.16), ellipsoid([0, 0.48, 0], [0.29, 0.15, 0.25])), 0x4a5578, { cell: 0.042, min: [-0.36, 0.1, -0.3], max: [0.36, 0.66, 0.3], finish: 'fabric' });
    // Sweater with a ragged hem and a stripe, and stubs of sleeve.
    const hem = (x: number, y: number, z: number) => y - 0.44 - 0.045 * Math.abs((((Math.atan2(z, x) * 7) / Math.PI + 20) % 2) - 1);
    const knit = blend(0.06, ellipsoid([0, 0.66, 0], [0.33, 0.3, 0.29]), limb([-0.25, 0.8, 0.02], [-0.36, 0.76, 0.14], 0.12, 0.125), limb([0.25, 0.8, 0.02], [0.36, 0.76, 0.14], 0.12, 0.125));
    m.sculpt(overlap(0.01, knit, (x, y, z) => -hem(x, y, z)), shirt, {
      cell: 0.036,
      min: [-0.52, 0.36, -0.34],
      max: [0.52, 1, 0.34],
      finish: 'fabric',
      paint: (c, x, y) => {
        tint(c, 0xf2e2c0, (1 - smooth(Math.abs(y - 0.65), 0.03, 0.065)) * (1 - smooth(Math.abs(x), 0.26, 0.33)));
      },
    });
    m.add(bevelBox(0.13, 0.12, 0.02, 0.008), 0xe8c05a, { at: [0.12, 0.52, 0.268], rot: [0.32, 0.35, 0.2], finish: 'fabric' });
    // A pear of a head: heavy jaw, big ears, one bite missing.
    const skull = blend(0.09, ellipsoid([0, 1.24, 0], [0.36, 0.33, 0.33]), ellipsoid([0, 1.06, 0.07], [0.3, 0.17, 0.27]), ball(0, 1.17, 0.36, 0.03));
    const ears = blend(0.03, skull, ellipsoid([-0.38, 1.2, -0.02], [0.05, 0.1, 0.08]), ellipsoid([0.38, 1.2, -0.02], [0.05, 0.1, 0.08]));
    const grin = blend(0.02, limb([-0.13, 1.045, 0.36], [0, 1.02, 0.4], 0.028), limb([0, 1.02, 0.4], [0.15, 1.065, 0.35], 0.032));
    const bite = blend(0.01, ball(0.45, 1.27, -0.02, 0.055), ball(0.45, 1.19, -0.02, 0.04));
    m.sculpt(carve(0.015, ears, grin, bite), ZOMBIE_SKIN, {
      cell: 0.034,
      min: [-0.5, 0.86, -0.4],
      max: [0.5, 1.62, 0.44],
      finish: 'skin',
      paint: (c, x, y, z) => {
        tint(c, 0x3f7a4c, smooth(noise2(x * 7 + 3, y * 7 + z * 4), 0.6, 0.75) * 0.6);
        tint(c, 0xc96a86, (1 - smooth(Math.hypot(Math.abs(x) - 0.24, y - 1.1, z - 0.27), 0.03, 0.11)) * 0.4);
        if (grin(x, y, z) < 0.012) c.setHex(0x3a1426);
      },
    });
    m.add(bevelBox(0.05, 0.06, 0.03, 0.01), 0xf6ecd0, { at: [-0.055, 1.05, 0.352] });
    m.add(bevelBox(0.045, 0.05, 0.03, 0.01), 0xf6ecd0, { at: [0.085, 1.063, 0.345], rot: [0, 0, 0.15] });
    // Mismatched eyes and sleepy lids keep it silly, not scary.
    for (const [x, r] of [[-0.145, 0.115], [0.145, 0.088]]) {
      m.add(bead(r, 3), 0xfff6d8, { at: [x, 1.27, 0.262], glow: 0.35, roughness: 0.2 });
      m.add(bead(r * 0.42, 3), 0x1a1020, { at: [x * 0.86, 1.255, 0.262 + r * 0.72], roughness: 0.15 });
      m.add(new THREE.SphereGeometry(r * 1.12, 20, 10, 0, Math.PI * 2, 0, Math.PI * 0.4), 0x4f8a48, { at: [x, 1.275, 0.258], rot: [x < 0 ? -0.15 : 0.15, 0, x < 0 ? 0.14 : -0.2] });
    }
    // Stitches across the brow and a cowlick with a leaf in it.
    strut(m, [0.05, 1.47, 0.255], [0.27, 1.45, 0.17], 0.009, 0x3a2030, {}, 6);
    for (let i = 0; i < 4; i++) strut(m, [0.08 + i * 0.05, 1.5 - i * 0.008, 0.24 - i * 0.02], [0.09 + i * 0.05, 1.435 - i * 0.008, 0.262 - i * 0.02], 0.008, 0x3a2030, {}, 6);
    m.sculpt(blend(0.03, lock([[-0.1, 1.5, 0], [-0.16, 1.66, 0.03], [-0.04, 1.74, 0.12]], (t) => 0.085 * (1 - t) + 0.012), lock([[0.02, 1.53, -0.03], [0.04, 1.7, -0.06], [0.18, 1.73, -0.02]], (t) => 0.08 * (1 - t) + 0.012), lock([[-0.03, 1.5, -0.12], [-0.12, 1.62, -0.22], [-0.05, 1.68, -0.32]], (t) => 0.09 * (1 - t) + 0.012)), 0x4a3560, { cell: 0.032, min: [-0.3, 1.38, -0.4], max: [0.26, 1.8, 0.2], roughness: 0.6 });
    return m.add(bead(0.07, 2), 0xd8882a, { at: [0.13, 1.6, 0.06], scale: [1, 0.12, 0.6], rot: [0.4, 0.5, 0.4], finish: 'foliage' });
  });
}

/** One outstretched arm, shoulder at the origin, reaching along +Z. */
function zombieArm(side: number): THREE.Mesh {
  return cachedModel(`grave-arm:${side}`, () => {
    const fingers = [-0.055, 0, 0.055].map((x) => limb([x, 0.01, 0.42], [x * 1.5, -0.06, 0.53], 0.034, 0.03));
    const arm = blend(0.03, limb([0, 0, 0], [0, 0.02, 0.36], 0.085, 0.07), ellipsoid([0, 0.02, 0.41], [0.095, 0.06, 0.09]), limb([side * -0.07, 0.02, 0.38], [side * -0.13, 0.02, 0.46], 0.033), ...fingers);
    const m = new Model().sculpt(arm, ZOMBIE_SKIN, { cell: 0.03, min: [-0.2, -0.14, -0.1], max: [0.2, 0.14, 0.6], finish: 'skin', paint: (c, x, y, z) => tint(c, 0x3f7a4c, smooth(noise2(x * 9 + side, z * 9 + y), 0.6, 0.75) * 0.6) });
    if (side > 0) for (let i = 0; i < 4; i++) m.add(new THREE.TorusGeometry(0.083 - i * 0.002, 0.016, 8, 20), 0xeadfc8, { at: [0, 0.012, 0.18 + i * 0.03], rot: [i % 2 ? 0.12 : -0.1, 0, 0], finish: 'fabric' });
    return m;
  });
}

/** A chubby cartoon zombie with its arms out for a hug. */
function makeZombie(shirt: number, size: number): THREE.Group {
  const g = new THREE.Group();
  const body = new THREE.Group();
  const arms = [-1, 1].map((s) => {
    const arm = zombieArm(s);
    arm.position.set(s * 0.33, 0.77, 0.12);
    return arm;
  });
  body.add(zombieBody(shirt), ...arms);
  g.add(body);
  g.scale.setScalar(size);
  g.userData.body = body;
  g.userData.arms = arms;
  return g;
}

/** Boiled sweet in a twist of striped foil, about 0.3 across the ball. */
function candy(accent: number): THREE.Mesh {
  return cachedModel(`grave-candy:${accent}`, () => {
    const m = new Model();
    m.add(new THREE.SphereGeometry(0.15, 32, 24), accent, { roughness: 0.15, glow: 0.5, paint: (c, x, y, z) => { if (Math.sin(Math.atan2(z, y) * 5 + x * 14) > 0.25) c.setHex(0xfff4e4); } });
    for (const s of [-1, 1]) {
      const fan = new THREE.ConeGeometry(0.12, 0.15, 28, 3, true);
      const pos = fan.getAttribute('position');
      for (let i = 0; i < pos.count; i++) {
        const [x, y, z] = [pos.getX(i), pos.getY(i), pos.getZ(i)];
        const k = 1 + 0.3 * Math.sin(Math.atan2(z, x) * 7) * (0.5 - y / 0.15);
        pos.setXYZ(i, x * k, y, z * k);
      }
      fan.computeVertexNormals();
      for (const flip of [1, 0.96]) m.add(flip === 1 ? fan : fan.clone().scale(-0.96, 1, 0.96), accent, { at: [s * 0.2, 0, 0], rot: [0, 0, (s * Math.PI) / 2], roughness: 0.2, glow: 0.4 });
    }
    return m;
  });
}

/** Pail of sweets in the owner's color. */
function pail(accent: number): THREE.Mesh {
  return cachedModel(`grave-pail:${accent}`, () => {
    const m = new Model();
    m.add(new THREE.CylinderGeometry(0.15, 0.11, 0.21, 32, 1, true), accent, { roughness: 0.3 });
    m.add(new THREE.CylinderGeometry(0.11, 0.11, 0.02, 28), accent, { at: [0, -0.1, 0] });
    m.add(new THREE.CylinderGeometry(0.135, 0.135, 0.02, 28), 0x2a1a30, { at: [0, 0.055, 0] });
    for (const [y, r] of [[0.105, 0.152], [-0.095, 0.113]]) m.add(new THREE.TorusGeometry(r, 0.012, 8, 36), 0xf4ead4, { at: [0, y, 0], rot: [Math.PI / 2, 0, 0] });
    m.add(new THREE.TorusGeometry(0.145, 0.01, 8, 24, Math.PI), 0xd8d0e0, { at: [0, 0.1, 0], finish: 'metal' });
    const sweets = [0xe8433a, 0xf6b93a, 0x35b0d8, 0x8ad04a, 0xe86ab0];
    for (let i = 0; i < 9; i++) {
      const a = i * 2.4;
      m.add(bead(0.042, 2), sweets[i % 5], { at: [Math.cos(a) * 0.032 * Math.sqrt(i), 0.1 + (i < 3 ? 0.03 : 0), Math.sin(a) * 0.032 * Math.sqrt(i)], roughness: 0.15 });
    }
    return m;
  });
}

/** Weathered marker, facing +Z, about 1.1 tall. */
function headstone(kind: number, color: number, cell = 0.045): THREE.Mesh {
  return cachedModel(`grave-stone:${kind}:${color}:${cell}`, () => {
    const m = new Model();
    const rand = seeded(kind * 13 + 7);
    let form: Sdf;
    if (kind === 0) form = overlap(0.02, blend(0.02, block([0, 0.4, 0], [0.4, 0.42, 0.13], 0.03), limb([0, 0.78, -0.05], [0, 0.78, 0.05], 0.4)), block([0, 0.6, 0], [0.42, 0.75, 0.13], 0.03));
    else if (kind === 1) form = carve(0.03, blend(0.02, block([0, 0.55, 0], [0.38, 0.55, 0.12], 0.03), block([0, 1.08, 0], [0.45, 0.06, 0.17], 0.025)), ball(0.5, 1.2, 0.05, 0.22));
    else if (kind === 2) form = blend(0.015, overlap(0.02, block([0, 0.75, 0], [0.24, 0.8, 0.24], 0.02), plane([0.97, 0.22, 0], 0.37), plane([-0.97, 0.22, 0], 0.37), plane([0, 0.22, 0.97], 0.37), plane([0, 0.22, -0.97], 0.37), plane([0.6, 0.8, 0], 1.18), plane([-0.6, 0.8, 0], 1.18), plane([0, 0.8, 0.6], 1.18), plane([0, 0.8, -0.6], 1.18)), block([0, 0.12, 0], [0.34, 0.12, 0.34], 0.03));
    else form = blend(0.02, block([0, 0.4, 0], [0.34, 0.42, 0.13], 0.03), ball(-0.19, 0.86, 0, 0.2), ball(0.19, 0.86, 0, 0.2), limb([0, 0.7, 0], [0, 0.95, 0], 0.16));
    const chips = Array.from({ length: 5 }, () => ball((rand() < 0.5 ? -1 : 1) * (0.4 + rand() * 0.06), 0.25 + rand() * 0.8, 0.16, 0.06 + rand() * 0.05));
    // Crescent moon, star or zigzag cut into the face.
    const front = kind === 2 ? 0.27 : 0.135;
    const cut: Sdf = kind === 0 ? carve(0.005, limb([0, 0.82, front - 0.02], [0, 0.82, 1], 0.14), limb([0.075, 0.86, 0], [0.075, 0.86, 1], 0.12)) : kind === 1 ? blend(0.01, ...[-0.16, 0, 0.16].map((x) => limb([x - 0.05, 0.72 + x * 0.3, front], [x + 0.05, 0.8 + x * 0.3, front], 0.025))) : limb([0, 0.62, front], [0, 0.82, front - 0.04], 0.035);
    const lines = [0.36, 0.47].map((y) => limb([-0.2, y, front + 0.01], [0.2, y, front + 0.01], 0.02));
    m.sculpt(ripple(carve(0.012, form, cut, ...lines, ...chips), (x, y, z) => (fbm2(x * 4 + z * 3, y * 4) - 0.5) * 0.03), color, {
      cell,
      min: [-0.55, -0.02, -0.4],
      max: [0.55, 1.65, 0.4],
      finish: 'stone',
      paint: (c, x, y, z) => {
        c.multiplyScalar(0.75 + fbm2(x * 3, y * 3 + z) * 0.5);
        tint(c, 0x4f7a3a, smooth(fbm2(x * 4 + 9, z * 4 + y * 1.5), 0.45, 0.62) * (1 - smooth(y, 0.1, 0.9)) * 0.9);
        if (cut(x, y, z) < 0.02) c.multiplyScalar(0.4);
      },
    });
    return m.add(bevelBox(1.05, 0.16, 0.6, 0.04), color, { at: [0, 0.04, 0], finish: 'stone', paint: weather(0.2) });
  });
}

/** Turned earth with a hollow down the middle, where they climb out. */
function mound(): THREE.Mesh {
  return cachedModel('grave-mound', () => {
    const rand = seeded(4);
    const heap = carve(0.12, ellipsoid([0, -0.06, 0], [0.62, 0.3, 0.92]), ellipsoid([0, 0.24, 0], [0.27, 0.22, 0.52]));
    const m = new Model().sculpt(ripple(heap, (x, _y, z) => (fbm2(x * 6, z * 6) - 0.5) * 0.12), 0x5a3a2a, { cell: 0.055, min: [-0.72, -0.05, -1], max: [0.72, 0.34, 1], finish: 'earth', paint: (c, x, y, z) => { c.multiplyScalar(0.8 + noise2(x * 8, z * 8) * 0.4); tint(c, 0x1a0e14, (1 - smooth(Math.hypot(x / 0.3, z / 0.55), 0.5, 1)) * 0.75 * (1 - smooth(y, 0.1, 0.22))); } });
    m.add(new THREE.CircleGeometry(0.5, 24).rotateX(-Math.PI / 2), 0x120a10, { at: [0, 0.015, 0], scale: [0.7, 1, 1.2], finish: 'earth' });
    for (let i = 0; i < 14; i++) {
      const a = rand() * 6.3;
      const r = 0.8 + rand() * 0.3;
      m.add(new THREE.DodecahedronGeometry(0.03 + rand() * 0.05), i % 3 ? 0x6a4632 : 0x8f8ba6, { at: [Math.cos(a) * r * 0.65, 0.02, Math.sin(a) * r], rot: [rand() * 3, rand() * 3, 0], finish: 'earth' });
    }
    return m;
  });
}

/** Carved pumpkin with a candle inside, grinning along +Z. */
function jackLantern(kind: number): THREE.Mesh {
  return cachedModel(`grave-pumpkin:${kind}`, () => {
    const m = new Model();
    const wide = kind ? 0.44 : 0.52;
    const tall = kind ? 0.44 : 0.38;
    const rind = ripple(carve(0.05, ellipsoid([0, tall, 0], [wide, tall, wide]), ball(0, tall * 2.1, 0, 0.12)), (x, _y, z) => 0.035 * Math.abs(Math.sin(Math.atan2(z, x) * 5)) ** 0.6 - 0.02);
    const wedge = (x: number, y: number, w: number, h: number): Sdf => overlap(0.006, block([x, y, 0.5], [w, h, 0.45], 0.002), plane([0.8, 0.6, 0], x * 0.8 + (y + h * 0.85) * 0.6), plane([-0.8, 0.6, 0], -x * 0.8 + (y + h * 0.85) * 0.6));
    const tooth = (x: number, y: number) => block([x, y, 0.5], [0.045, 0.05, 1], 0.004);
    const smile = carve(0.004, overlap(0.006, limb([0, tall + 0.08, 0.05], [0, tall + 0.08, 1], 0.33), (_x, y) => y - tall + 0.03), tooth(-0.13, tall - 0.04), tooth(0.13, tall - 0.04), tooth(0, tall - 0.23));
    const cuts = [wedge(-0.18, tall + 0.17, 0.12, 0.1), wedge(0.18, tall + 0.17, 0.12, kind ? 0.13 : 0.1), smile];
    m.sculpt(carve(0.006, rind, ...cuts, ellipsoid([0, tall, 0], [wide - 0.13, tall - 0.12, wide - 0.13])), 0xd8560e, { cell: 0.025, min: [-0.6, 0, -0.6], max: [0.6, 0.95, 0.6], roughness: 0.35, paint: (c, x, y, z) => { tint(c, 0x8f2f10, 1 - Math.abs(Math.sin(Math.atan2(z, x) * 5)) ** 0.35); if (Math.min(...cuts.map((f) => f(x, y, z))) < 0.006) c.setHex(0xffa52a); } });
    m.add(new THREE.SphereGeometry(1, 24, 18), 0xffa028, { at: [0, tall, 0], scale: [wide - 0.14, tall - 0.13, wide - 0.14], glow: 2 });
    m.sculpt(lock([[0, tall * 1.8, 0], [0.03, tall * 2.05, 0], [0.14, tall * 2.3, 0.04]], (t) => 0.085 - t * 0.035), 0x5a7a34, { cell: 0.03, min: [-0.14, tall * 1.6, -0.14], max: [0.28, tall * 2.6, 0.18], finish: 'wood' });
    return m;
  });
}

/** A bare, crooked tree clutching at the moon. */
function deadTree(kind: number): THREE.Mesh {
  return cachedModel(`grave-tree:${kind}`, () => {
    const rand = seeded(kind * 41 + 11);
    const limbs: Sdf[] = [lock([[0, -0.2, 0], [0.15, 1.1, 0.05], [-0.2, 2.3, -0.1], [0.1, 3.5, 0.1]], (t) => 0.42 * (1 - t) ** 0.8 + 0.09, 12)];
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * 6.28 + rand();
      limbs.push(lock([[0, 0.35, 0], [Math.cos(a) * 0.5, 0.08, Math.sin(a) * 0.5], [Math.cos(a) * 0.95, -0.1, Math.sin(a) * 0.95]], (t) => 0.2 * (1 - t) + 0.05, 6));
    }
    for (let i = 0; i < 7; i++) {
      const a = i * 2.4 + rand();
      const y = 1.7 + i * 0.28;
      const r = 1.1 + rand() * 0.8;
      const bend = rand() - 0.5;
      const mid: V3 = [Math.cos(a) * r * 0.55, y + 0.35, Math.sin(a) * r * 0.55];
      const tip: V3 = [Math.cos(a + bend) * r, y + 0.75 + rand() * 0.6, Math.sin(a + bend) * r];
      limbs.push(lock([[0, y - 0.15, 0], mid, tip], (t) => 0.13 * (1 - t) + 0.035, 7));
      limbs.push(lock([mid, [mid[0] * 1.6, y + 0.3, mid[2] * 1.6 + 0.2], [mid[0] * 2.1, y + 0.75, mid[2] * 2 + 0.1]], (t) => 0.075 * (1 - t) + 0.03, 6));
    }
    const hollow = ellipsoid([0.05, 1.35, 0.42], [0.13, 0.2, 0.2]);
    return new Model().sculpt(ripple(carve(0.05, blend(0.12, ...limbs), hollow), (x, y, z) => Math.sin(Math.atan2(z, x) * 9 + y * 2.5) * 0.018), 0x4a3a52, { cell: 0.115, min: [-2.8, -0.2, -2.8], max: [2.8, 5.2, 2.8], finish: 'wood', paint: (c, x, y, z) => { c.multiplyScalar(0.75 + noise2(x * 4, y * 3 + z) * 0.5); if (hollow(x, y, z) < 0.05) c.multiplyScalar(0.3); } });
  });
}

/** Little family vault: columns, a stepped plinth and a glowing doorway. */
function crypt(): THREE.Mesh {
  return cachedModel('grave-crypt', () => {
    const m = new Model();
    const st = 0x8a84a2;
    const stone = { finish: 'stone', paint: weather(0.24) } as const;
    for (let i = 0; i < 3; i++) m.add(bevelBox(5 - i * 0.36, 0.18, 3.6 - i * 0.36, 0.04), st, { ...stone, at: [0, 0.09 + i * 0.18, 0] });
    m.add(bevelBox(3.8, 2.5, 2.3, 0.05), st, { ...stone, at: [0, 1.75, -0.25] });
    for (const x of [-1.7, -0.95, 0.95, 1.7]) {
      m.add(bevelCylinder(0.17, 0.2, 2.2, 28, 0.02), 0xa8a2c0, { ...stone, at: [x, 1.7, 1.15] });
      for (const y of [0.63, 2.83]) m.add(bevelBox(0.5, 0.17, 0.5, 0.03), 0xa8a2c0, { ...stone, at: [x, y, 1.15] });
    }
    m.add(bevelBox(4.5, 0.32, 3.1, 0.06), 0x9a94b2, { ...stone, at: [0, 3.05, 0] });
    m.add(gable(4.3, 1.1, 2.8), st, { ...stone, at: [0, 3.2, 0] });
    for (const s of [-1, 1]) m.add(bevelBox(2.65, 0.16, 3.2, 0.04), 0x4a4a72, { at: [s * 1.18, 3.83, 0], rot: [0, 0, -s * 0.472], finish: 'stone' });
    m.sculpt(carve(0.01, limb([0, 3.6, 1.38], [0, 3.6, 1.46], 0.24), limb([0.1, 3.66, 1], [0.1, 3.66, 2], 0.2)), 0xffe0a0, { cell: 0.04, min: [-0.3, 3.3, 1.2], max: [0.3, 3.9, 1.7], glow: 0.8 });
    // Doorway: green light behind iron bars.
    m.add(new THREE.PlaneGeometry(1.1, 1.9), 0x5af08a, { at: [0, 1.5, 0.92], glow: 1.1, paint: (c, x, y) => void c.multiplyScalar(0.35 + 0.75 * (1 - Math.min(1, Math.hypot(x * 1.2, y + 0.4)))) });
    for (const s of [-1, 1]) m.add(bevelBox(0.18, 2.1, 0.25, 0.03), 0xa8a2c0, { ...stone, at: [s * 0.64, 1.58, 0.98] });
    m.add(bevelBox(1.6, 0.26, 0.3, 0.04), 0xa8a2c0, { ...stone, at: [0, 2.6, 1] });
    for (let i = 0; i < 7; i++) strut(m, [-0.48 + i * 0.16, 0.55, 1.02], [-0.48 + i * 0.16, 2.48, 1.02], 0.025, 0x1c1828, IRON, 8);
    for (const y of [0.8, 1.9]) m.add(bevelBox(1.1, 0.07, 0.05, 0.01), 0x1c1828, { ...IRON, at: [0, y, 1.03] });
    return m;
  });
}

/** Iron lamp post with a warm glass head. */
function lampPost(): THREE.Mesh {
  return cachedModel('grave-lamp', () => {
    const m = new Model();
    const iron = 0x2a2438;
    m.add(bevelCylinder(0.17, 0.24, 0.35, 24, 0.03), iron, { ...IRON, at: [0, 0.17, 0] });
    m.add(new THREE.CylinderGeometry(0.05, 0.075, 2.1, 20), iron, { ...IRON, at: [0, 1.35, 0] });
    for (const y of [0.5, 1.95]) m.add(new THREE.TorusGeometry(0.085, 0.03, 10, 24), iron, { ...IRON, at: [0, y, 0], rot: [Math.PI / 2, 0, 0] });
    m.add(bevelCylinder(0.17, 0.09, 0.09, 24, 0.02), iron, { ...IRON, at: [0, 2.42, 0] });
    m.add(new THREE.CylinderGeometry(0.17, 0.12, 0.38, 24), 0xffc062, { at: [0, 2.65, 0], glow: 1.7 });
    for (let i = 0; i < 6; i++) strut(m, [Math.cos(i * 1.047) * 0.13, 2.45, Math.sin(i * 1.047) * 0.13], [Math.cos(i * 1.047) * 0.185, 2.85, Math.sin(i * 1.047) * 0.185], 0.012, iron, IRON, 6);
    m.add(new THREE.ConeGeometry(0.27, 0.2, 28), iron, { ...IRON, at: [0, 2.94, 0] });
    return m.add(new THREE.SphereGeometry(0.045, 16, 12), iron, { ...IRON, at: [0, 3.07, 0] });
  });
}

/** Wrought-iron run of fence, 1.45 long, with spear tips. */
function railing(): THREE.Mesh {
  return cachedModel('grave-railing', () => {
    const m = new Model();
    for (const y of [0.18, 0.78]) m.add(bevelBox(1.45, 0.05, 0.05, 0.01, 1), 0x2a2438, { ...IRON, at: [0, y, 0] });
    for (let i = 0; i < 5; i++) {
      const x = -0.58 + i * 0.29;
      const h = i % 2 ? 0.95 : 1.05;
      strut(m, [x, 0, 0], [x, h, 0], 0.022, 0x2a2438, IRON, 8);
      m.add(new THREE.ConeGeometry(0.05, 0.16, 8), 0x3a3248, { ...IRON, at: [x, h + 0.07, 0] });
    }
    return m;
  });
}

/** Stone gatepost with a ball on top. */
function gatePost(): THREE.Mesh {
  return cachedModel('grave-post', () => {
    const m = new Model();
    const o = { finish: 'stone', paint: weather(0.24) } as const;
    m.add(bevelBox(0.46, 1.25, 0.46, 0.04), 0x8a84a2, { ...o, at: [0, 0.62, 0] });
    m.add(bevelBox(0.62, 0.13, 0.62, 0.03), 0x9a94b2, { ...o, at: [0, 1.3, 0] });
    m.add(bevelBox(0.62, 0.22, 0.62, 0.04), 0x7a7492, { ...o, at: [0, 0.1, 0] });
    return m.add(new THREE.SphereGeometry(0.19, 24, 18), 0x9a94b2, { ...o, at: [0, 1.52, 0] });
  });
}

/**
 * Cartoon zombies climb out of the graves around the yard and shuffle after
 * whoever is closest. Fling candy with A to pop them; candy also stuns rivals.
 * Get hugged and you're out. Waves grow faster and thicker. Last one standing wins.
 */
class GraveyardShift extends Minigame {
  private lastStanding: MinigamePlayer[] = [];
  readonly timeLimit = 60;
  private zombies: Zombie[] = [];
  private shots: Shot[] = [];
  private smoke = new Bursts(130, 'soft');
  private soil = new Bursts(150, 'chip');
  private stars = new Bursts(130, 'glow');
  private pumpkinLights: THREE.PointLight[] = [];
  private graves: THREE.Vector3[] = [];
  private spawnIn = 1.2;
  private spawned = 0;
  private clock = 0;
  private popped: number[] = [];
  private board!: HTMLDivElement;

  protected setup(): void {
    this.buildYard();

    // Graves the zombies climb out of: around the edge of the yard.
    const spots: [number, number][] = [
      [-4, -HALF_Z - 1],
      [0, -HALF_Z - 1],
      [4, -HALF_Z - 1],
      [-4, HALF_Z + 1],
      [0, HALF_Z + 1],
      [4, HALF_Z + 1],
      [-HALF_X - 1, -2.5],
      [-HALF_X - 1, 2.5],
      [HALF_X + 1, -2.5],
      [HALF_X + 1, 2.5],
    ];
    spots.forEach(([x, z], i) => {
      const stone = headstone(i % 4, STONES[i % 3]);
      const back = z < -HALF_Z ? -1.05 : z > HALF_Z ? 0.95 : 0;
      const side = x < -HALF_X ? -1.05 : x > HALF_X ? 1.05 : 0;
      stone.position.set(x + side, 0, z + back);
      stone.rotation.set((noise2(i, 3) - 0.5) * 0.12, side ? -Math.sign(side) * (Math.PI / 2) : 0, (noise2(i, 8) - 0.5) * 0.16);
      if (z > HALF_Z) stone.scale.setScalar(0.85);
      const heap = mound();
      heap.position.set(x, 0, z);
      if (side) heap.rotation.y = Math.PI / 2;
      this.scene.add(stone, heap);
      this.graves.push(new THREE.Vector3(x, 0, z));
    });

    const starts: [number, number][] = [
      [-2, -1.5],
      [2, 1.5],
      [2, -1.5],
      [-2, 1.5],
    ];
    this.players.forEach((p, i) => {
      const [x, z] = starts[i];
      p.character.position.set(x, 0, z);
      p.character.rotation.y = Math.atan2(x, z);
      p.data.cool = 0;
      p.data.stun = 0;
      p.data.aim = new THREE.Vector3(Math.sin(p.character.rotation.y), 0, Math.cos(p.character.rotation.y));
      // CPUs differ a little in nerve and aim.
      p.data.nerve = 3.6 + this.game.rng.next() * 1.4;
      p.data.slack = 0.08 + this.game.rng.next() * 0.12;
      // A candy bucket so you can tell whose candy is whose.
      const bucket = pail(p.character.def.colors.accent);
      bucket.position.set(0.4, 0.46, 0.15);
      p.character.add(bucket);
      this.popped.push(0);
    });
    this.camera.position.set(0, 17, 12.5);
    this.camera.lookAt(0, 0, 0.6);
    this.board = scorePanel(this.overlay);
    this.renderScore();
  }

  /** A moonlit churchyard on a hilltop, fenced in iron and lit by pumpkins. */
  private buildYard(): void {
    setMood(this.scene, {
      sky: [0x101a4a, 0x7a5aa8],
      clouds: 0.7,
      sun: [-7, 13, 5],
      sunColor: 0xb4c8ff,
      sunPower: 2.3,
      fill: [0x6a80d8, 0x5a4068, 0.75],
      fog: [0x4a4088, 26, 74],
      reach: 14,
    });
    const flat = (x: number, z: number) => smooth(Math.max(Math.abs(x) - FENCE_X, Math.abs(z) - FENCE_Z), -0.6, 5);
    const height = (x: number, z: number) => flat(x, z) * ((fbm2(x * 0.16 + 5, z * 0.16) - 0.42) * 5 + smooth(-z, 18, 44) * 9);
    // Paths: one across, one down from the crypt.
    const path = (x: number, z: number) => Math.min(Math.abs(z - Math.sin(x * 0.45) * 0.55), Math.max(z, 0) * 3 + Math.abs(x - Math.sin(z * 0.6) * 0.4));
    this.scene.add(
      landscape({
        half: 52,
        height,
        color: 0x3f6b46,
        finish: 'foliage',
        roughness: 0.95,
        segments: 200,
        paint: (c, x, _y, z) => {
          tint(c, 0x2f5a48, smooth(fbm2(x * 0.5 + 3, z * 0.5), 0.3, 0.75) * 0.7);
          tint(c, 0x7f9a52, smooth(fbm2(x * 0.8, z * 0.8 + 21), 0.42, 0.78) * 0.6);
          tint(c, 0x8a6a58, (1 - smooth(path(x, z) + (fbm2(x * 1.6, z * 1.6) - 0.5) * 0.9, 0.45, 0.95)) * 0.92);
        },
      }),
    );
    // Flagstones sunk along the paths.
    const flags: Placement[] = [];
    const rand = seeded(61);
    for (let x = -10; x <= 10; x += 0.85) flags.push({ at: [x + rand() * 0.2, 0, Math.sin(x * 0.45) * 0.55 + (rand() - 0.5) * 0.5], scale: [0.75 + rand() * 0.4, 1, 0.75 + rand() * 0.4], turn: rand() * 6 });
    for (let z = -7.8; z <= -1; z += 0.85) flags.push({ at: [Math.sin(z * 0.6) * 0.4 + (rand() - 0.5) * 0.4, 0, z], scale: [0.75 + rand() * 0.4, 1, 0.75 + rand() * 0.4], turn: rand() * 6 });
    const flagstone = cachedModel('grave-flag', () => new Model().add(bevelCylinder(0.36, 0.38, 0.06, 7, 0.02), 0x8f86a0, { finish: 'stone', paint: weather(0.2, 3) }));
    this.scene.add(copies(flagstone, flags));

    // Fence: rails between stone posts, a gate gap at each end of the path.
    const rails: Placement[] = [];
    const posts: Placement[] = [];
    for (const s of [-1, 1]) {
      for (let k = 0; k < 14; k++) {
        const x = -FENCE_X + ((k + 0.5) * FENCE_X * 2) / 14;
        if (s > 0 || Math.abs(x) > 2.4) rails.push({ at: [x, 0, s * FENCE_Z], scale: [(FENCE_X * 2) / 14 / 1.45, s > 0 ? 0.7 : 1, 1] });
      }
      for (let k = 0; k < 10; k++) {
        const z = -FENCE_Z + ((k + 0.5) * FENCE_Z * 2) / 10;
        if (Math.abs(z) > 1.6) rails.push({ at: [s * FENCE_X, 0, z], turn: Math.PI / 2, scale: [(FENCE_Z * 2) / 10 / 1.45, 1, 1] });
      }
      for (const z of [-FENCE_Z, -1.66, 1.66, FENCE_Z]) posts.push({ at: [s * FENCE_X, 0, z] });
      posts.push({ at: [s * 5.6, 0, -FENCE_Z] }, { at: [s * 2.4, 0, -FENCE_Z] });
    }
    this.scene.add(copies(railing(), rails), copies(gatePost(), posts));

    const vault = crypt();
    vault.position.set(0, 0, -FENCE_Z - 2.1);
    this.scene.add(vault, lamp(0x5af08a, 5, 5, [0, 1.6, -FENCE_Z + 0.4]));

    // Older graves wander off into the dark.
    const old: Placement[][] = [[], [], [], []];
    const clear = (x: number, z: number) => (Math.abs(x) > FENCE_X + 1 || Math.abs(z) > FENCE_Z + 1) && !(Math.abs(x) < 3.6 && z < 0 && z > -14) && !(Math.abs(z) < 1.5);
    for (const [x, z, r] of scatterRing(23, 42, 11, 24, (x, z) => clear(x, z) && z < 10)) old[Math.floor(r() * 4)].push({ at: [x, height(x, z) - 0.1, z], scale: 0.9 + r() * 0.5, rot: [(r() - 0.5) * 0.3, (r() - 0.5) * 0.7, (r() - 0.5) * 0.3] });
    old.forEach((list, k) => this.scene.add(copies(headstone(k, STONES[k % 3], 0.07), list)));

    const trees: Placement[][] = [[], []];
    ([[-13.4, -7.6, 1.35, 0.4], [13.6, -8.2, 1.5, 2.6], [-14.8, 1.6, 1.2, 4], [15.2, 2.8, 1.2, 1.2], [-6.6, -13.6, 1.5, 3], [7.4, -14, 1.4, 5.2], [20, -16, 1.7, 0.6], [-21, -15, 1.8, 2]] as const).forEach(([x, z, s, turn], i) => trees[i % 2].push({ at: [x, height(x, z) - 0.1, z], scale: s, turn }));
    trees.forEach((list, k) => this.scene.add(copies(deadTree(k), list)));
    this.scene.add(copies(boulder(2, 0x7a7890, 0x4f7a4a), scatterRing(31, 26, 12.4, 26, clear).map(([x, z, r]) => ({ at: [x, height(x, z) - 0.2, z], scale: 0.4 + r() * 0.9, turn: r() * 6 }))));
    this.scene.add(grass(scatterRing(37, 1000, 1, 19, (x, z) => path(x, z) > 1.1 && z < 9.5).map(([x, z, r]) => ({ at: [x, height(x, z) - 0.03, z], scale: Math.abs(x) < HALF_X && Math.abs(z) < HALF_Z ? 0.45 + r() * 0.3 : 0.8 + r() * 0.8, turn: r() * 6 })), 0x24503f, 0x86b46a));

    // Jack-o'-lanterns in the corners, and lamps by the gates.
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const at: V3 = [sx * (HALF_X + 1.7), 0, sz * (HALF_Z + 1.5)];
        const big = jackLantern(sx * sz > 0 ? 0 : 1);
        big.position.set(...at);
        big.scale.setScalar(1.35);
        big.rotation.y = Math.atan2(-at[0], sz < 0 ? 5 : 4);
        const small = jackLantern(sx * sz > 0 ? 1 : 0);
        small.position.set(at[0] - sx * 1.05, 0, at[2] + sz * 0.15);
        small.scale.setScalar(0.75);
        small.rotation.y = big.rotation.y + sx * 0.5;
        const light = lamp(0xff8a2a, 6, 6.5, [at[0] - sx * 1.3, 1.1, at[2] - sz * 1.5]);
        this.pumpkinLights.push(light);
        this.scene.add(big, small, light);
      }
      const post = lampPost();
      post.position.set(sx * 2.4, 0, -FENCE_Z + 0.75);
      this.scene.add(post, glowSprite(0xffc062, 3, 0.4).translateX(sx * 2.4).translateY(2.65).translateZ(-FENCE_Z + 0.75), lamp(0xffb45a, 8, 8, [sx * 2.4, 2.4, -FENCE_Z + 1.2]));
    }

    this.scene.add(
      mist(34, 0.42, 0xa8b4f0, 0.5, 11),
      mist(34, 0.95, 0x8a94e0, 0.32, 13),
      motes({ count: 60, color: 0xb8ff6a, size: 0.09, box: [13, 1.4, 9], at: [0, 1.3, -1], drift: [0.15, 0.06, 0.1], glow: 2.4, blink: 1 }),
      this.smoke.mesh,
      this.soil.mesh,
      this.stars.mesh,
    );
  }

  private renderScore(): void {
    this.board.innerHTML = this.players
      .map((p, i) => `<span style="color:${css(p.character.def.colors.accent)};opacity:${p.alive ? 1 : 0.4}">🍬 ${this.popped[i]}</span>`)
      .join('');
  }

  private spawn(): void {
    const rng = this.game.rng;
    const grave = rng.pick(this.graves);
    const big = this.clock > 18 && this.spawned % 7 === 6;
    const size = big ? 1.45 : 0.95 + rng.next() * 0.15;
    const mesh = makeZombie(rng.pick(SHIRTS), size);
    mesh.position.copy(grave).setY(-1.4 * size);
    mesh.rotation.y = Math.atan2(-grave.x, -grave.z);
    this.scene.add(mesh);
    this.soil.emit([grave.x, 0.2, grave.z], { count: big ? 22 : 11, color: [0x6a4632, 0x4a3024, 0x7f9a52], size: 0.15, speed: 2.4, lift: 5, life: 0.8, spread: 0.4 });
    this.zombies.push({
      mesh,
      hp: big ? 5 : this.clock > 30 ? 2 : 1,
      speed: (1.5 + Math.min(this.clock, 50) * 0.04) * (big ? 0.7 : 1),
      size,
      rise: 0,
      stagger: 0,
      push: new THREE.Vector3(),
    });
    this.spawned++;
  }

  private nearestZombie(pos: THREE.Vector3, within: number): Zombie | null {
    let best: Zombie | null = null;
    let bd = within;
    for (const z of this.zombies) {
      if (z.rise < 1) continue;
      const d = z.mesh.position.distanceTo(pos);
      if (d < bd) {
        bd = d;
        best = z;
      }
    }
    return best;
  }

  /** CPUs back away from the crowd and the fence while flinging candy at the closest zombie. */
  private cpu(p: MinigamePlayer): { move: THREE.Vector3; aim: THREE.Vector3 | null; fire: boolean } {
    const pos = p.character.position;
    const nerve = p.data.nerve as number;
    const move = new THREE.Vector3();
    for (const z of this.zombies) {
      const d = new THREE.Vector3(pos.x - z.mesh.position.x, 0, pos.z - z.mesh.position.z);
      const len = d.length();
      if (len > nerve || len === 0) continue;
      move.addScaledVector(d, (z.size / (len * len)) * 2);
    }
    // Fence and center pull so they don't get cornered.
    const wall = (v: number, lim: number) => (Math.abs(v) > lim - 1.8 ? -Math.sign(v) * (Math.abs(v) - (lim - 1.8)) * 1.2 : 0);
    move.x += wall(pos.x, HALF_X) - pos.x * 0.04;
    move.z += wall(pos.z, HALF_Z) - pos.z * 0.04;
    if (move.length() > 1) move.normalize();
    else if (move.length() < 0.15) move.set(0, 0, 0);

    const target = this.nearestZombie(pos, 6);
    if (!target) return { move, aim: null, fire: false };
    const aim = target.mesh.position.clone().sub(pos).setY(0).normalize();
    aim.applyAxisAngle(new THREE.Vector3(0, 1, 0), Math.sin(this.clock * 3.1 + p.seat * 1.7) * (p.data.slack as number));
    return { move, aim, fire: true };
  }

  private fire(p: MinigamePlayer, dir: THREE.Vector3): void {
    p.data.cool = p.controller ? COOLDOWN : COOLDOWN + 0.18;
    const mesh = candy(p.character.def.colors.accent);
    mesh.position.copy(p.character.position).addScaledVector(dir, 0.5).setY(0.7);
    this.scene.add(mesh);
    this.shots.push({ mesh, vel: dir.clone().multiplyScalar(SHOT_SPEED), life: SHOT_LIFE, owner: p });
    this.game.audio.note('pluck', 'E6', 0.06, 0.18);
  }

  /** Popped: a puff of green smoke, sparks and the sweets it had been hoarding. */
  private poof(at: THREE.Vector3, size: number): void {
    const mid: V3 = [at.x, 0.7 * size, at.z];
    this.smoke.emit(mid, { count: Math.round(14 * size), color: [0xb8f0a0, 0xe8fbe0, 0x8ad08a], size: 1.05 * size, speed: 1.8, lift: 1.6, gravity: -1, life: 0.65, spread: 0.4 });
    this.stars.emit(mid, { count: Math.round(10 * size), color: [0xd8ff8a, 0xffe08a, 0xffffff], size: 0.13, speed: 5, lift: 5, life: 0.5 });
    this.soil.emit(mid, { count: Math.round(7 * size), color: [0xe8433a, 0xf6b93a, 0x35b0d8, 0xe86ab0], size: 0.15, speed: 3, lift: 6, life: 0.8 });
  }

  play(dt: number): void {
    // Whoever was still in at the top of the frame: if they all go down together, they share the win.
    this.lastStanding = this.alive;
    this.clock += dt;
    this.spawnIn -= dt;
    if (this.spawnIn <= 0) {
      this.spawn();
      // Ramps from a trickle to a horde; a second zombie per wave late on.
      this.spawnIn = Math.max(0.22, 1.0 - this.clock * 0.022);
      if (this.clock > 22 && this.spawned % 2 === 0) this.spawn();
    }

    for (const p of this.alive) {
      const c = p.character;
      p.data.cool = Math.max(0, (p.data.cool as number) - dt);
      if ((p.data.stun as number) > 0) {
        p.data.stun = (p.data.stun as number) - dt;
        c.rotation.y += dt * 12;
        c.pose = 'sulk';
        continue;
      }
      let move: THREE.Vector3;
      let aim: THREE.Vector3 | null;
      let fire: boolean;
      if (p.controller) {
        move = stick(p);
        aim = move.lengthSq() > 0.04 ? move.clone().normalize() : null;
        fire = p.controller.down('a');
      } else {
        ({ move, aim, fire } = this.cpu(p));
      }
      if (aim) (p.data.aim as THREE.Vector3).copy(aim);
      c.position.addScaledVector(move, SPEED * dt);
      c.position.x = THREE.MathUtils.clamp(c.position.x, -HALF_X, HALF_X);
      c.position.z = THREE.MathUtils.clamp(c.position.z, -HALF_Z, HALF_Z);
      face(p, p.data.aim as THREE.Vector3, dt);
      moveAnim(p, move.length());
      if (fire && (p.data.cool as number) <= 0) this.fire(p, p.data.aim as THREE.Vector3);
    }
    separate(this.alive, 0.4);

    // Candy flies, pops zombies and stuns rivals.
    for (let i = this.shots.length - 1; i >= 0; i--) {
      const s = this.shots[i];
      s.life -= dt;
      s.mesh.position.addScaledVector(s.vel, dt);
      s.mesh.rotation.y += dt * 20;
      // Spent candy shrinks away at the end of its throw instead of blinking out.
      s.mesh.scale.setScalar(Math.max(0.05, Math.min(1, s.life / 0.15)));
      let hit = s.life <= 0;
      for (const z of this.zombies) {
        if (hit) break;
        if (z.hp <= 0 || z.rise < 1) continue;
        if (Math.hypot(z.mesh.position.x - s.mesh.position.x, z.mesh.position.z - s.mesh.position.z) > 0.45 * z.size + 0.15) continue;
        hit = true;
        z.hp--;
        z.stagger = 0.25;
        z.push.copy(s.vel).setY(0).normalize().multiplyScalar(z.size > 1.2 ? 1.5 : 3);
        if (z.hp <= 0) {
          this.popped[this.players.indexOf(s.owner)]++;
          this.poof(z.mesh.position, z.size);
          this.game.audio.play('pop');
          this.renderScore();
        } else {
          this.game.audio.play('select');
          this.stars.emit(s.mesh.position, { count: 6, color: [0xffe08a, 0xffffff], size: 0.11, speed: 3.5, lift: 3, life: 0.35 });
        }
      }
      for (const o of this.alive) {
        if (hit) break;
        if (o === s.owner || (o.data.stun as number) > 0) continue;
        const op = o.character.position;
        if (Math.hypot(op.x - s.mesh.position.x, op.z - s.mesh.position.z) > 0.5) continue;
        hit = true;
        o.data.stun = STUN;
        o.character.setExpression('surprised');
        op.addScaledVector(s.vel.clone().setY(0).normalize(), 0.5);
        this.game.audio.play('jump');
        this.stars.emit(s.mesh.position, { count: 9, color: [0xffe08a, 0xffffff], size: 0.13, speed: 4, lift: 4, life: 0.45 });
      }
      if (hit) {
        this.scene.remove(s.mesh);
        this.shots.splice(i, 1);
      }
    }

    // Zombies rise, then shuffle after the nearest survivor.
    const caught: MinigamePlayer[] = [];
    for (let i = this.zombies.length - 1; i >= 0; i--) {
      const z = this.zombies[i];
      const m = z.mesh;
      if (z.hp <= 0) {
        this.scene.remove(m);
        this.zombies.splice(i, 1);
        continue;
      }
      if (z.rise < 1) {
        z.rise = Math.min(1, z.rise + dt);
        m.position.y = (z.rise - 1) * 1.4 * z.size;
        continue;
      }
      let target: MinigamePlayer | null = null;
      let best = Infinity;
      for (const p of this.alive) {
        const d = p.character.position.distanceTo(m.position);
        if (d < best) {
          best = d;
          target = p;
        }
      }
      if (z.stagger > 0) {
        z.stagger -= dt;
        m.position.addScaledVector(z.push, dt);
      } else if (target) {
        const dir = target.character.position.clone().sub(m.position).setY(0);
        if (dir.lengthSq() > 0.0001) dir.normalize();
        m.position.addScaledVector(dir, z.speed * dt);
        const want = Math.atan2(dir.x, dir.z);
        m.rotation.y += Math.atan2(Math.sin(want - m.rotation.y), Math.cos(want - m.rotation.y)) * Math.min(1, dt * 6);
        if (best < CATCH * z.size && !caught.includes(target)) caught.push(target);
      }
    }
    // Zombies shove each other apart so they come as a crowd, not a single blob.
    for (let i = 0; i < this.zombies.length; i++) {
      for (let j = i + 1; j < this.zombies.length; j++) {
        const a = this.zombies[i];
        const b = this.zombies[j];
        if (a.rise < 1 || b.rise < 1) continue;
        const r = 0.32 * (a.size + b.size);
        const dx = b.mesh.position.x - a.mesh.position.x;
        const dz = b.mesh.position.z - a.mesh.position.z;
        const len = Math.hypot(dx, dz);
        if (len === 0 || len >= r) continue;
        const k = (r - len) / len / 2;
        a.mesh.position.x -= dx * k;
        a.mesh.position.z -= dz * k;
        b.mesh.position.x += dx * k;
        b.mesh.position.z += dz * k;
      }
    }

    if (caught.length) {
      const before = this.alive;
      for (const p of caught) {
        knockOut(p, new THREE.Vector3(-p.character.position.x, 0, -p.character.position.z).normalize().multiplyScalar(2));
        this.game.audio.play('back');
      }
      this.renderScore();
      // Everyone left got caught at once: they share the win.
      if (this.alive.length === 0) this.finish(before);
    }
    for (const p of this.players) if (!p.alive) fall(p, dt);
    if (this.alive.length <= 1 && this.players.length > 1) this.finish(this.alive.length ? this.alive : this.lastStanding);
  }

  animate(dt: number): void {
    super.animate(dt);
    sceneryClock.value = this.t;
    this.smoke.update(dt);
    this.soil.update(dt);
    this.stars.update(dt);
    this.pumpkinLights.forEach((l, i) => (l.intensity = 5 + noise2(this.t * 7, i * 9) * 3));
    for (const z of this.zombies) {
      const body = z.mesh.userData.body as THREE.Group;
      const ph = this.t * 6 + z.mesh.id;
      body.rotation.z = Math.sin(ph) * 0.12;
      body.position.y = Math.abs(Math.sin(ph)) * 0.05;
      // Knocked back on its heels when hit; claws at the sky while climbing out.
      body.rotation.x = z.stagger > 0 ? -1.6 * z.stagger : 0.08;
      const reach = z.rise < 1 ? 1.35 * (1 - z.rise ** 3) : 0;
      (z.mesh.userData.arms as THREE.Object3D[]).forEach((arm, i) => arm.rotation.set(-reach + Math.sin(ph + i * 2.4) * (0.13 + reach * 0.3) - 0.08, i ? -0.12 : 0.12, 0));
    }
  }

  timeout(): number[] {
    return this.alive.map((p) => p.seat);
  }
}

export const graveyardShift: MinigameDef = {
  id: 'graveshift',
  name: 'Graveyard Shift',
  kind: 'ffa',
  duel: true,
  song: graveTheme,
  rules: 'Zombies climb out of the graves and want a hug! Fling candy to pop them (it stuns rivals too). Last one standing wins!',
  controls: 'Stick: run and aim · A: fling candy',
  create: () => new GraveyardShift(),
};
