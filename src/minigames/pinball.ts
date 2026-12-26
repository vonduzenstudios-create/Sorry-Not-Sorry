import * as THREE from 'three';
import { pinballTheme } from '../audio/songs/pinballMagnetThemes';
import { css } from '../render/palette';
import { starShape } from '../render/props';
import { ellipsoid, limb, type Sdf, type V3 } from '../render/sculpt';
import { mixedSurface, toon, toonMesh } from '../render/toon';
import { face, scorePanel, stick, topScorers } from './common';
import { brass, BRASS, buildSet, Bursts, dice, glowLight, light, rich, type Stage } from './stagecraft';
import { Minigame, type MinigameDef, type MinigamePlayer } from './types';

const HW = 6; // half width of the table (x)
const HL = 9; // half length (z); the drain is at +z, nearest the camera
const BALL = 0.5;
const SLOPE = 8; // the table's tilt pulls every ball toward the drain
const ACCEL = 10.5;
const DRAG = 0.35;
const MAX_SPEED = 20;
const DASH = 9;
const DASH_COOLDOWN = 1.5;
const BUMPER = 0.75;
const BUMPER_KICK = 9;
const POINTS = 10;
const GOLD_POINTS = 30;
const GOLD_EVERY = 6;
const DRAIN_PENALTY = 20;
const RESPAWN = 1.2;
const FLIP_LEN = 2;
const FLIP_REST = 0.45;
const FLIP_UP = -0.5;
const FLIP_KICK = 15;
const SUBSTEPS = 3;

const BUMPERS: [number, number][] = [
  [0, -6.2],
  [-3, -4],
  [3, -4],
  [0, -1.6],
  [-3.6, 1.4],
  [3.6, 1.4],
];
const BUMPER_NOTES = ['E6', 'C#6', 'B5', 'A5', 'F#5', 'G#5'];

interface Seg {
  a: THREE.Vector3;
  b: THREE.Vector3;
  bounce: number;
}

interface Flipper {
  pivot: THREE.Vector3;
  /** +1 left flipper (points right), -1 right flipper. */
  side: number;
  angle: number;
  hold: number;
  cool: number;
  mesh: THREE.Group;
}

interface Ball {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  cool: number;
  /** Seconds until a drained ball comes back; 0 while in play. */
  out: number;
}

const v = (x: number, z: number) => new THREE.Vector3(x, 0, z);

/** Pushes a ball out of a segment and bounces it. Returns the contact normal, or null. */
function hitSegment(pos: THREE.Vector3, vel: THREE.Vector3, a: THREE.Vector3, b: THREE.Vector3, bounce: number): THREE.Vector3 | null {
  const ab = b.clone().sub(a);
  const t = THREE.MathUtils.clamp(pos.clone().sub(a).dot(ab) / ab.lengthSq(), 0, 1);
  const closest = a.clone().addScaledVector(ab, t);
  const n = pos.clone().sub(closest).setY(0);
  const d = n.length();
  if (d >= BALL || d === 0) return null;
  n.divideScalar(d);
  pos.addScaledVector(n, BALL - d);
  const vn = vel.dot(n);
  if (vn < 0) vel.addScaledVector(n, -(1 + bounce) * vn);
  return n;
}

/**
 * Like hitSegment, but one-sided: the table's middle is always inside, so a
 * ball knocked fully past a rail still gets pushed back instead of escaping.
 */
function hitWall(pos: THREE.Vector3, vel: THREE.Vector3, a: THREE.Vector3, b: THREE.Vector3, bounce: number): void {
  const ab = b.clone().sub(a);
  const t = pos.clone().sub(a).dot(ab) / ab.lengthSq();
  if (t < 0 || t > 1) {
    hitSegment(pos, vel, a, b, bounce);
    return;
  }
  const n = v(-ab.z, ab.x).normalize();
  if (n.dot(a) > 0) n.negate();
  const d = pos.clone().sub(a).dot(n);
  if (d >= BALL) return;
  pos.addScaledVector(n, BALL - d);
  const vn = vel.dot(n);
  if (vn < 0) vel.addScaledVector(n, -(1 + bounce) * vn);
}

const tint = new THREE.Color();
const chrome = { metalness: 0.85, roughness: 0.16 } as const;

let art: THREE.CanvasTexture | null = null;

/** Silkscreened playfield: a comet carnival among ringed planets. Painted once. */
function playfieldArt(): THREE.CanvasTexture {
  if (art) return art;
  const S = 96; // pixels per world unit
  const [W, H] = [HW * 2 * S, (HL * 2 + 1.2) * S];
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const g = canvas.getContext('2d')!;
  const r = dice(77);
  const X = (x: number) => (x + HW) * S;
  const Y = (z: number) => (z + HL) * S;
  const disc = (x: number, z: number, rad: number, fill: string | CanvasGradient) => {
    g.fillStyle = fill;
    g.beginPath();
    g.arc(X(x), Y(z), rad * S, 0, Math.PI * 2);
    g.fill();
  };
  const sky = g.createLinearGradient(0, 0, W * 0.4, H);
  sky.addColorStop(0, '#2a1470');
  sky.addColorStop(0.45, '#141a62');
  sky.addColorStop(1, '#3a0f5c');
  g.fillStyle = sky;
  g.fillRect(0, 0, W, H);
  // Nebula clouds.
  for (let i = 0; i < 46; i++) {
    const [x, z, q] = [r(-6, 6), r(-9, 9), r(1, 3.2)];
    const c = ['255,70,170', '60,150,255', '150,80,255', '40,210,220'][i % 4];
    const n = g.createRadialGradient(X(x), Y(z), 0, X(x), Y(z), q * S);
    n.addColorStop(0, `rgba(${c},.16)`);
    n.addColorStop(1, `rgba(${c},0)`);
    disc(x, z, q, n);
  }
  for (let i = 0; i < 420; i++) disc(r(-6, 6), r(-9, 10), r(0.008, 0.035), `rgba(255,255,255,${r(0.3, 0.95).toFixed(2)})`);
  // The comet, sweeping its rainbow tail down the table.
  ['#ff4f7e', '#ff9a2e', '#ffd84a', '#4be0a0', '#38b4ff'].forEach((c, i) => {
    g.strokeStyle = c;
    g.lineCap = 'round';
    g.lineWidth = S * 0.2;
    g.globalAlpha = 0.9;
    g.beginPath();
    const k = i * 0.2 - 0.4;
    g.moveTo(X(-1.4 + k * 0.6), Y(3.6 + k * 0.7));
    g.bezierCurveTo(X(-4.6 + k), Y(1.6), X(-5.4 + k * 0.6), Y(-3 + k), X(-1 + k * 0.4), Y(-8.4 + k * 1.2));
    g.stroke();
  });
  g.globalAlpha = 1;
  const head = g.createRadialGradient(X(-1.15), Y(3.75), 0, X(-1.15), Y(3.75), S * 0.95);
  head.addColorStop(0, '#ffffff');
  head.addColorStop(0.55, '#fff0a8');
  head.addColorStop(1, '#ffb52e');
  disc(-1.15, 3.75, 0.85, head);
  // Planets with rings and bands.
  const planet = (x: number, z: number, q: number, a: string, b: string, ringed: boolean) => {
    const f = g.createRadialGradient(X(x - q * 0.35), Y(z - q * 0.35), 0, X(x), Y(z), q * 1.1 * S);
    f.addColorStop(0, a);
    f.addColorStop(1, b);
    disc(x, z, q, f);
    g.save();
    g.beginPath();
    g.arc(X(x), Y(z), q * S, 0, Math.PI * 2);
    g.clip();
    g.fillStyle = 'rgba(255,255,255,.2)';
    for (let i = -2; i < 3; i++) g.fillRect(X(x - q), Y(z + i * q * 0.42), q * 2 * S, q * 0.14 * S);
    g.restore();
    if (!ringed) return;
    g.strokeStyle = '#ffe9a8';
    g.lineWidth = S * 0.09;
    g.beginPath();
    g.ellipse(X(x), Y(z), q * 1.65 * S, q * 0.42 * S, -0.35, -0.25, Math.PI + 0.25);
    g.stroke();
  };
  planet(3.9, -1.3, 1.15, '#ffd08a', '#e0502e', true);
  planet(-4.6, -7.1, 0.7, '#a8f0ff', '#1f7fd0', false);
  planet(1.7, 1.5, 0.5, '#d8ffb8', '#2fa860', false);
  planet(4.7, 6.7, 1, '#ffb8e0', '#a02a9a', true);
  planet(-4.9, 6.9, 0.8, '#ffe9a0', '#e08a1a', false);
  // Halos under the bumpers.
  for (const [x, z] of BUMPERS) {
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      g.fillStyle = i % 2 ? '#ffd84a' : '#ff5ab8';
      g.beginPath();
      g.moveTo(X(x + Math.cos(a - 0.13) * 0.95), Y(z + Math.sin(a - 0.13) * 0.95));
      g.lineTo(X(x + Math.cos(a) * 1.32), Y(z + Math.sin(a) * 1.32));
      g.lineTo(X(x + Math.cos(a + 0.13) * 0.95), Y(z + Math.sin(a + 0.13) * 0.95));
      g.fill();
    }
    g.strokeStyle = '#fff4d0';
    g.lineWidth = S * 0.05;
    g.beginPath();
    g.arc(X(x), Y(z), 0.94 * S, 0, Math.PI * 2);
    g.stroke();
  }
  // Lit arrows pointing back up the table, away from the drain.
  for (const x of [-1.2, 0, 1.2]) {
    for (let i = 0; i < 3; i++) {
      g.fillStyle = ['#ffd84a', '#ff9a2e', '#ff4f7e'][i];
      g.beginPath();
      const z = 5.2 + i * 0.5;
      g.moveTo(X(x), Y(z - 0.34));
      g.lineTo(X(x + 0.36), Y(z + 0.08));
      g.lineTo(X(x), Y(z - 0.08));
      g.lineTo(X(x - 0.36), Y(z + 0.08));
      g.fill();
    }
  }
  // Warning chevrons, then the dark drain.
  for (let i = -6; i <= 6; i++) {
    g.fillStyle = i % 2 ? '#ffc62e' : '#1a1230';
    g.beginPath();
    g.moveTo(X(i * 0.4 - 0.2), Y(8.15));
    g.lineTo(X(i * 0.4 + 0.2), Y(8.15));
    g.lineTo(X(i * 0.4 + 0.4), Y(8.5));
    g.lineTo(X(i * 0.4), Y(8.5));
    g.fill();
  }
  const hole = g.createLinearGradient(0, Y(8.45), 0, Y(9.4));
  hole.addColorStop(0, '#0a0618');
  hole.addColorStop(1, '#000000');
  g.fillStyle = hole;
  g.fillRect(X(-2.8), Y(8.5), 5.6 * S, 2 * S);
  art = new THREE.CanvasTexture(canvas);
  art.colorSpace = THREE.SRGBColorSpace;
  art.anisotropy = 8;
  return art;
}

/** Chrome-topped rail with a rubber lip, `len` long along x. */
function railModel(m: Stage, len: number): void {
  m.add(new THREE.BoxGeometry(len + 0.3, 0.55, 0.3), 0x5a2fc0, { at: [0, 0.27, 0], roughness: 0.2 });
  m.add(new THREE.BoxGeometry(len + 0.26, 0.13, 0.36), 0xff4f8e, { at: [0, 0.4, 0], roughness: 0.55 });
  m.add(new THREE.CapsuleGeometry(0.1, len + 0.14, 8, 20), 0xdfe6f4, { at: [0, 0.66, 0], rot: [0, 0, Math.PI / 2], ...chrome });
  for (const s of [-1, 1]) {
    m.add(new THREE.CylinderGeometry(0.21, 0.21, 0.74, 28), 0xdfe6f4, { at: [(s * len) / 2, 0.37, 0], ...chrome });
    m.add(new THREE.SphereGeometry(0.15, 24, 16), 0xffc02e, { at: [(s * len) / 2, 0.78, 0], scale: [1, 0.6, 1], ...brass });
  }
}

/** Bat along +x from its pivot, `FLIP_LEN` long, with a rubber band around it. */
function flipperModel(m: Stage): void {
  const bat = (grow: number, h: number): Sdf => {
    const l = limb([0, 0, 0], [FLIP_LEN - 0.17, 0, 0], 0.3 + grow, 0.17 + grow);
    return (x, y, z) => Math.max(l(x, 0, z), Math.abs(y) - h);
  };
  m.sculpt(bat(-0.02, 0.21), 0xfff2dc, { cell: 0.035, min: [-0.4, -0.25, -0.4], max: [2.1, 0.25, 0.4], roughness: 0.2 });
  m.sculpt(bat(0.02, 0.1), 0xf0303e, { cell: 0.035, min: [-0.4, -0.15, -0.4], max: [2.1, 0.15, 0.4], roughness: 0.5 });
  m.add(new THREE.CylinderGeometry(0.2, 0.2, 0.12, 32), BRASS, { at: [0, 0.26, 0], ...brass });
  m.add(new THREE.SphereGeometry(0.09, 20, 14), 0x36c8ff, { at: [0, 0.32, 0], scale: [1, 0.7, 1], roughness: 0.08, glow: 0.8 });
  const bolt = new THREE.Shape([[0.55, 0.06], [1.05, 0.1], [1, 0.02], [1.55, 0], [0.95, -0.11], [1, -0.03]].map(([x, y]) => new THREE.Vector2(x, y)));
  m.rough(new THREE.ExtrudeGeometry(bolt, { depth: 0.012, bevelEnabled: false }), 0xf0303e, { at: [0, 0.21, 0], rot: [-Math.PI / 2, 0, 0], roughness: 0.3 });
}

/** Pop bumper: chrome skirt and stem under a dome cap. */
function bumperModel(m: Stage): void {
  m.add(new THREE.CylinderGeometry(BUMPER * 0.98, BUMPER * 1.05, 0.12, 48), 0xdfe6f4, { at: [0, 0.06, 0], ...chrome });
  m.add(new THREE.CylinderGeometry(BUMPER * 0.74, BUMPER * 0.82, 0.5, 44), 0x3a1f8c, { at: [0, 0.36, 0], roughness: 0.2 });
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    m.add(new THREE.CapsuleGeometry(0.03, 0.24, 5, 12), 0xffd84a, { at: [Math.cos(a) * BUMPER * 0.8, 0.28, Math.sin(a) * BUMPER * 0.8], glow: 0.9 });
  }
}

/** Star-topped dome in neutral shades; the material's color tints it. */
function capModel(m: Stage): void {
  const wedge = new THREE.Color(0xffffff);
  m.rough(new THREE.SphereGeometry(BUMPER * 1.02, 72, 24, 0, Math.PI * 2, 0, Math.PI / 2), 0xb8a8b0, { at: [0, 0.6, 0], scale: [1, 0.42, 1], roughness: 0.12, paint: (c, x, _y, z) => void (Math.sin(Math.atan2(z, x) * 5) > 0.1 && c.copy(wedge)) });
  m.add(new THREE.CylinderGeometry(BUMPER * 1.03, BUMPER * 0.95, 0.08, 48), 0xffffff, { at: [0, 0.59, 0], roughness: 0.2 });
  const star = new THREE.ExtrudeGeometry(starShape(0.3, 0.48), { depth: 0.05, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 3 });
  m.add(star, 0xffffff, { at: [0, 0.89, 0], rot: [-Math.PI / 2, 0, 0], roughness: 0.15, glow: 0.7 });
}

/** Glass marble with a swirl and a pearl band, so its spin reads. */
function ballModel(m: Stage, color: number): void {
  const pearl = new THREE.Color(0xfff8ec);
  const deep = new THREE.Color(color).multiplyScalar(0.45);
  m.rough(new THREE.SphereGeometry(BALL, 72, 48), color, {
    roughness: 0.06, metalness: 0.15,
    paint: (c, x, y, z) => {
      const lat = y / BALL + Math.sin(Math.atan2(z, x) * 3) * 0.12;
      c.lerp(deep, THREE.MathUtils.smoothstep(Math.sin(lat * 7 + Math.atan2(z, x)), 0.2, 0.7) * 0.6);
      if (Math.abs(lat) < 0.15) c.copy(pearl);
    },
  });
}

/** The machine itself: cabinet, apron, plastics on the dead corners, and the backbox. */
function cabinetSet(m: Stage): void {
  const [ox, top, foot] = [HW + 0.62, -HL - 0.62, HL + 1.45];
  const len = foot - top;
  const mid = (foot + top) / 2;
  m.add(new THREE.BoxGeometry(ox * 2, 1.9, len), 0x1f1440, { at: [0, -0.98, mid], roughness: 0.3 });
  for (const s of [-1, 1]) {
    m.add(new THREE.BoxGeometry(0.62, 2.7, len + 0.3), 0x4a1f9c, { at: [s * (ox + 0.05), -0.55, mid], roughness: 0.18 });
    m.add(new THREE.BoxGeometry(0.7, 0.08, len + 0.36), 0x6a35d8, { at: [s * (ox + 0.05), 0.82, mid], roughness: 0.14 });
    for (const e of [-0.33, 0.33]) m.add(new THREE.BoxGeometry(0.07, 0.12, len + 0.4), BRASS, { at: [s * (ox + 0.05) + e, 0.83, mid], ...brass });
    // Lightning stripes down the sides.
    for (let i = 0; i < 6; i++) m.rough(new THREE.BoxGeometry(0.03, 0.34, 2.5), i % 2 ? 0xff5ab8 : 0xffc62e, { at: [s * (ox + 0.38), -0.5 + (i % 2) * 0.35, top + 2.2 + i * 3.1], rot: [0.35 * (i % 2 ? 1 : -1), 0, 0], roughness: 0.2, glow: 0.3 });
    for (const z of [top + 0.4, foot - 0.4]) {
      m.add(new THREE.CylinderGeometry(0.22, 0.14, 4.4, 24), 0xdfe6f4, { at: [s * ox, -3.6, z], ...chrome });
      m.add(new THREE.SphereGeometry(0.3, 24, 16), 0xdfe6f4, { at: [s * ox, -5.8, z], scale: [1, 0.5, 1], ...chrome });
    }
    // Apron either side of the drain.
    const apron = new THREE.Shape([[0, 0], [2.85, 0], [2.85, 0.9], [0, 2.4]].map(([x, y]) => new THREE.Vector2(x, y)));
    const wedge = new THREE.ExtrudeGeometry(apron, { depth: 0.3, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.06, bevelSegments: 3 });
    m.rough(s < 0 ? wedge : wedge.clone().applyMatrix4(new THREE.Matrix4().makeScale(-1, 1, -1).multiply(new THREE.Matrix4().makeTranslation(0, 0, -0.3))), 0x2e1a78, { at: [s * (HW - 0.1), 0.05, HL + 0.75], rot: [-Math.PI / 2, 0, 0], roughness: 0.2 });
    m.put([s * 4.55, 0.42, 8.1], s * 0.5, 1, () => rocket(m, s < 0 ? 0xff4f6e : 0x2fb8ff));
    // Little ringed worlds in the upper corners.
    m.put([s * 5.1, 0.1, -8.2], 0, 1, () => {
      m.add(new THREE.CylinderGeometry(0.06, 0.1, 0.5, 18), 0xdfe6f4, { at: [0, 0.2, 0], ...chrome });
      const stripe = new THREE.Color(s < 0 ? 0xffe08a : 0xb8f4ff);
      m.rough(new THREE.SphereGeometry(0.44, 40, 28), s < 0 ? 0xf0742a : 0x2a8fe0, { at: [0, 0.78, 0], rot: [0.4, 0, s * 0.35], roughness: 0.15, paint: (c, _x, y) => void c.lerp(stripe, 0.7 * THREE.MathUtils.smoothstep(Math.sin(y * 24), 0.2, 0.7)) });
      m.rough(new THREE.TorusGeometry(0.66, 0.07, 10, 56), 0xffd84a, { at: [0, 0.78, 0], rot: [Math.PI / 2 + 0.4, s * 0.35, 0], scale: [1, 1, 0.3], ...brass });
    });
  }
  m.add(new THREE.BoxGeometry(ox * 2 + 0.6, 1.5, 0.5), 0x4a1f9c, { at: [0, -0.35, foot], roughness: 0.18 });
  m.add(new THREE.BoxGeometry(ox * 2 + 0.7, 0.12, 0.6), 0x6a35d8, { at: [0, 0.42, foot], roughness: 0.14 });
  m.add(new THREE.BoxGeometry(ox * 2 + 0.7, 0.14, 0.08), BRASS, { at: [0, 0.43, foot - 0.3], ...brass });
  m.add(new THREE.BoxGeometry(ox * 2, 1.5, 0.4), 0x4a1f9c, { at: [0, 0.02, top], roughness: 0.18 });
  // Backbox with a lit marquee, tipped back so it faces the players.
  m.put([0, 0.7, top - 1.2], [-0.62, 0, 0], 1, () => {
    m.add(new THREE.BoxGeometry(ox * 2 + 0.6, 4.6, 0.9), 0x3a1788, { at: [0, 2.3, -0.5], roughness: 0.18 });
    m.add(new THREE.BoxGeometry(ox * 2 - 0.5, 3.7, 0.1), 0x1a0f4c, { at: [0, 2.3, -0.02], roughness: 0.1, glow: 0.4 });
    const r = dice(5);
    for (let i = 0; i < 46; i++) m.rough(new THREE.SphereGeometry(r(0.02, 0.05), 8, 6), 0xffffff, { at: [r(-5.6, 5.6), r(0.7, 3.9), 0.05], glow: 1.6 });
    [0xff4f7e, 0xff9a2e, 0xffd84a, 0x4be0a0, 0x38b4ff].forEach((c, i) => m.tube([[-5.4, 0.9 + i * 0.17, 0.06], [-2, 2.9 + i * 0.15, 0.1], [1.7, 2.75 + i * 0.12, 0.12]], 0.09, c, { glow: 0.9 }, 10, 40));
    const star = new THREE.ExtrudeGeometry(starShape(0.95, 0.5), { depth: 0.14, bevelEnabled: true, bevelSize: 0.08, bevelThickness: 0.08, bevelSegments: 4 });
    m.add(star, 0xffe27a, { at: [2.3, 3, 0.08], rot: [0, 0, -0.3], glow: 1.1 });
    m.add(new THREE.SphereGeometry(0.75, 40, 28), 0xf0508a, { at: [4.6, 1.5, 0], scale: [1, 1, 0.4], glow: 0.7 });
    m.rough(new THREE.TorusGeometry(1.15, 0.09, 10, 56), 0x8ff0ff, { at: [4.6, 1.5, 0.14], rot: [1.2, 0.35, 0], glow: 0.9 });
    for (let i = 0; i < 24; i++) for (const y of [0.22, 4.38]) m.rough(new THREE.SphereGeometry(0.1, 14, 10), [0xffc85a, 0xff6ac0, 0x6ae0ff][i % 3], { at: [-ox + 0.3 + i * ((ox * 2 - 0.6) / 23), y, 0], glow: 1.7 });
  });
}

function rocket(m: Stage, color: number): void {
  m.put([0, 0.2, 0], [Math.PI / 2, 0, Math.PI], 1, () => {
    m.sculpt(ellipsoid([0, 0.1, 0], [0.24, 0.72, 0.24]), 0xf6f2ff, { cell: 0.035, min: [-0.3, -0.7, -0.3], max: [0.3, 0.9, 0.3], roughness: 0.12, paint: (c, _x, y) => void ((y > 0.45 || Math.abs(y + 0.25) < 0.06) && c.setHex(color)) });
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2 + Math.PI / 2;
      m.add(new THREE.BoxGeometry(0.34, 0.44, 0.06), color, { at: [Math.cos(a) * 0.27, -0.42, Math.sin(a) * 0.27], rot: [0, -a, -0.3], roughness: 0.15 });
    }
    m.add(new THREE.SphereGeometry(0.1, 22, 16), 0x54e0ff, { at: [0, 0.22, -0.2], roughness: 0.05, glow: 0.6 });
    m.add(new THREE.ConeGeometry(0.15, 0.5, 24), 0xffb52e, { at: [0, -0.82, 0], rot: [Math.PI, 0, 0], glow: 1.6 });
  });
}

/** Bumpers and rails for the unused machines next door. */
function neighborToys(x: number): THREE.Mesh {
  const toys = buildSet('pinball:neighbor', (m) => {
    for (const [bx, bz] of BUMPERS) m.put([bx, 0, bz], 0, 1, () => {
      bumperModel(m);
      m.add(new THREE.SphereGeometry(BUMPER, 36, 20, 0, Math.PI * 2, 0, Math.PI / 2), 0x3a6ad8, { at: [0, 0.6, 0], scale: [1, 0.42, 1], roughness: 0.15 });
    });
    for (const s of [-1, 1]) m.put([s * HW, 0, -2.2], Math.PI / 2, 1, () => railModel(m, 13.6));
    m.put([0, 0, -HL], 0, 1, () => railModel(m, HW * 2));
  });
  toys.position.x = x;
  return toys;
}

/** Arcade floor: dark carpet scattered with bright shapes. */
function roomSet(m: Stage): void {
  const y = -6;
  m.rough(new THREE.BoxGeometry(90, 0.2, 70), 0x1a1444, { at: [0, y - 0.1, 0], finish: 'fabric' });
  const r = dice(31);
  const colors = [0xff4f9a, 0x36c8ff, 0xffc62e, 0x5ae08a, 0x9a5cff];
  for (let i = 0; i < 260; i++) {
    const at: V3 = [r(-32, 32), y + 0.012, r(-24, 18)];
    const c = colors[i % 5];
    const rot: V3 = [-Math.PI / 2, 0, r(0, 6)];
    const s = r(0.35, 0.8);
    const flat = { finish: 'fabric', glow: 0.25 } as const;
    if (i % 4 === 0) m.rough(new THREE.RingGeometry(s * 0.55, s, 28), c, { at, rot, ...flat });
    else if (i % 4 === 1) m.rough(new THREE.ShapeGeometry(starShape(s, 0.45)), c, { at, rot, ...flat });
    else if (i % 4 === 2) m.rough(new THREE.CircleGeometry(s * 0.8, 3), c, { at, rot, ...flat });
    else {
      const w = new THREE.CatmullRomCurve3(Array.from({ length: 6 }, (_, k) => new THREE.Vector3(k * 0.4 - 1, (k % 2) * 0.35, 0)));
      m.rough(new THREE.TubeGeometry(w, 24, 0.07, 5), c, { at, rot, ...flat });
    }
  }
}

/**
 * Everyone is a ball on a tilted pinball table. Nudge yourself into the pop
 * bumpers for points (the gold one pays triple) and don't fall down the drain.
 */
class PinballPanic extends Minigame {
  readonly timeLimit = 40;
  private balls: Ball[] = [];
  private score: number[] = [];
  private walls: Seg[] = [];
  private flippers: Flipper[] = [];
  private bumpers: THREE.Group[] = [];
  private flash: number[] = BUMPERS.map(() => 0);
  private gold = 0;
  private goldT = GOLD_EVERY;
  private lights!: THREE.InstancedMesh;
  private sparks!: Bursts;
  private board!: HTMLDivElement;

  protected setup(): void {
    light(this.scene, { sky: [0x1c1440, 0x6a3f9a], clouds: 0, sun: 0xffe4c8, sunPower: 2.5, from: [6, 14, 7], fill: [0xb8b4ff, 0x5a3a88, 0.7], reach: 17 });
    this.scene.add(buildSet('pinball:room', roomSet));
    const field = new THREE.PlaneGeometry(HW * 2, HL * 2 + 1.2);
    field.rotateX(-Math.PI / 2);
    // Our machine, and its dimmer neighbors down the row.
    for (const x of [0, -17.6, 17.6]) {
      const cabinet = buildSet('pinball:cabinet', cabinetSet);
      const art = toonMesh(field, x ? 0x8a80b0 : 0xffffff, { map: playfieldArt(), raw: true, roughness: 0.16 });
      cabinet.position.x = x;
      art.position.set(x, 0.01, 0.6);
      this.scene.add(cabinet, art);
      if (x) this.scene.add(neighborToys(x));
    }
    glowLight(this.scene, [-4, 3, -7.5], 0x54d8ff, 14, 11);
    glowLight(this.scene, [4, 3, -7.5], 0xff5ab8, 14, 11);

    // Chasing marquee bulbs around the rail.
    const loop: [number, number][] = [];
    for (let i = 0; i < 21; i++) loop.push([-HW - 0.62, HL - i * 0.9]);
    for (let i = 1; i < 14; i++) loop.push([-HW - 0.62 + (i / 14) * (HW * 2 + 1.24), -HL - 0.62]);
    for (let i = 20; i >= 0; i--) loop.push([HW + 0.62, HL - i * 0.9]);
    this.lights = new THREE.InstancedMesh(new THREE.SphereGeometry(0.13, 16, 12), new THREE.MeshBasicMaterial(), loop.length);
    const o = new THREE.Object3D();
    loop.forEach(([x, z], i) => {
      o.position.set(x, 0.92, z);
      o.updateMatrix();
      this.lights.setMatrixAt(i, o.matrix);
      this.lights.setColorAt(i, tint.setHex(0xffffff));
    });
    this.scene.add(this.lights);
    this.sparks = new Bursts(this.scene, 160, true);

    // Walls: rails, angled top corners and the funnel down to the flippers.
    const pivotL = v(-2.9, 7.2);
    const pivotR = v(2.9, 7.2);
    const segs: [THREE.Vector3, THREE.Vector3, number][] = [
      [v(-HW, -HL), v(HW, -HL), 0.5],
      [v(-HW, -HL), v(-HW, 4.6), 0.5],
      [v(HW, -HL), v(HW, 4.6), 0.5],
      [v(-HW, -6.6), v(-3.6, -HL), 0.6],
      [v(HW, -6.6), v(3.6, -HL), 0.6],
      [v(-HW, 4.6), pivotL, 0.7],
      [v(HW, 4.6), pivotR, 0.7],
    ];
    for (const [a, b, bounce] of segs) {
      this.walls.push({ a, b, bounce });
      const len = a.distanceTo(b);
      const rail = buildSet(`pinball:rail:${len.toFixed(2)}`, (m) => railModel(m, len));
      rail.position.set((a.x + b.x) / 2, 0, (a.z + b.z) / 2);
      rail.rotation.y = Math.atan2(-(b.z - a.z), b.x - a.x);
      this.scene.add(rail);
    }

    for (const [pivot, side] of [[pivotL, 1], [pivotR, -1]] as const) {
      const mesh = new THREE.Group();
      mesh.position.copy(pivot).setY(0.3);
      mesh.add(buildSet('pinball:flipper', flipperModel));
      this.scene.add(mesh);
      this.flippers.push({ pivot, side, angle: FLIP_REST, hold: 0, cool: 0, mesh });
    }

    for (const [x, z] of BUMPERS) {
      const g = new THREE.Group();
      g.position.set(x, 0, z);
      const cap = new THREE.Mesh(buildSet('pinball:cap', capModel).geometry, mixedSurface());
      cap.castShadow = cap.receiveShadow = true;
      const ring = new THREE.Mesh(new THREE.TorusGeometry(BUMPER * 0.93, 0.1, 14, 48), toon(0xff5ab8, { roughness: 0.2 }));
      ring.rotation.x = Math.PI / 2;
      ring.position.y = 0.46;
      g.add(buildSet('pinball:bumper', bumperModel), cap, ring);
      g.userData.cap = cap;
      g.userData.ring = ring;
      this.scene.add(g);
      this.bumpers.push(g);
    }
    this.gold = this.game.rng.int(0, BUMPERS.length - 1);
    this.paintBumpers();

    this.players.forEach((p, i) => {
      const color = rich(p.character.def.colors.accent);
      const mesh = buildSet(`pinball:ball:${color}`, (m) => ballModel(m, color));
      this.scene.add(mesh);
      const ball: Ball = { mesh, vel: new THREE.Vector3(), cool: 0, out: 0 };
      this.balls.push(ball);
      this.score.push(0);
      this.launch(i);
      p.character.scale.setScalar(0.5);
    });
    this.camera.position.set(0, 26, 15);
    this.camera.lookAt(0, 0, -0.2);
    this.board = scorePanel(this.overlay);
    this.renderScore();
  }

  /** Puts a ball back in play along the top rail. */
  private launch(i: number, fanfare = false): void {
    const ball = this.balls[i];
    const n = this.players.length;
    ball.mesh.position.set(-3 + (6 * (i + 0.5)) / n, BALL, -HL + 1.2);
    ball.vel.set(i % 2 ? 2 : -2, 0, 1);
    ball.out = 0;
    ball.mesh.visible = true;
    this.players[i].character.visible = true;
    // A drained ball comes back with a flash, not out of thin air.
    if (fanfare) {
      this.sparks.fire(ball.mesh.position.clone().setY(0.5), [this.players[i].character.def.colors.accent, 0xffffff, 0xfff4c0], 16, 3, 0.06);
      this.game.audio.play('pop');
    }
  }

  private paintBumpers(): void {
    this.bumpers.forEach((g, i) => {
      const mat = (g.userData.cap as THREE.Mesh).material as THREE.MeshStandardMaterial;
      // The cap's own colors are neutral, so the tint alone says which one is gold.
      mat.color.setHex(i === this.gold ? 0xffb81c : 0xe8307e);
      const ring = (g.userData.ring as THREE.Mesh).material as THREE.MeshStandardMaterial;
      ring.color.setHex(i === this.gold ? 0xffd84a : 0x36c8ff);
    });
  }

  private renderScore(): void {
    this.board.innerHTML = this.players
      .map((p, i) => `<span style="color:${css(p.character.def.colors.accent)}">● ${this.score[i]}</span>`)
      .join('');
  }

  private flipperTip(f: Flipper): THREE.Vector3 {
    return f.pivot.clone().add(v(f.side * Math.cos(f.angle) * FLIP_LEN, Math.sin(f.angle) * FLIP_LEN));
  }

  /** CPUs steer for the gold bumper (or a much closer one) and fight the drain. */
  private cpu(p: MinigamePlayer, i: number): { dir: THREE.Vector3; dash: boolean } {
    const ball = this.balls[i];
    const pos = ball.mesh.position;
    if (pos.z > 3.8 && ball.vel.z > -2) {
      const dir = v(-pos.x * 0.15, -1).normalize();
      return { dir, dash: pos.z > 5.2 };
    }
    let target = this.gold;
    let best = Infinity;
    BUMPERS.forEach(([x, z], b) => {
      const d = Math.hypot(x - pos.x, z - pos.z) + (b === this.gold ? -3.5 : 0) + (((b + p.seat) % 3) * 0.6);
      if (d < best) {
        best = d;
        target = b;
      }
    });
    const [tx, tz] = BUMPERS[target];
    const dir = v(tx - pos.x, tz - pos.z);
    const d = dir.length();
    dir.normalize().applyAxisAngle(new THREE.Vector3(0, 1, 0), Math.sin(this.t * 1.7 + p.seat * 2) * 0.35);
    return { dir: dir.multiplyScalar(0.92), dash: d > 6 && Math.sin(this.t * 0.9 + p.seat) > 0.6 };
  }

  play(dt: number): void {
    this.goldT -= dt;
    if (this.goldT <= 0) {
      this.goldT = GOLD_EVERY;
      this.gold = (this.gold + this.game.rng.int(1, BUMPERS.length - 1)) % BUMPERS.length;
      this.paintBumpers();
    }

    // Flippers fire on their own whenever a ball rolls over them.
    for (const f of this.flippers) {
      f.cool = Math.max(0, f.cool - dt);
      f.hold = Math.max(0, f.hold - dt);
      if (f.hold <= 0 && f.cool <= 0) {
        const mid = f.pivot.clone().add(v(f.side * FLIP_LEN * 0.5, 0.2));
        const near = this.balls.some((b) => b.out <= 0 && b.mesh.position.distanceTo(mid) < 1.7 && b.mesh.position.z < f.pivot.z + 1);
        if (near) {
          f.hold = 0.22;
          f.cool = 0.5;
          this.game.audio.play('jump');
        }
      }
    }

    this.players.forEach((p, i) => {
      const ball = this.balls[i];
      if (ball.out > 0) {
        ball.out -= dt;
        if (ball.out <= 0) this.launch(i, true);
        return;
      }
      ball.cool = Math.max(0, ball.cool - dt);
      let dir: THREE.Vector3;
      let dash: boolean;
      if (p.controller) {
        dir = stick(p);
        dash = p.controller.pressed('a');
      } else {
        ({ dir, dash } = this.cpu(p, i));
      }
      ball.vel.addScaledVector(dir, ACCEL * dt);
      ball.vel.z += SLOPE * dt;
      if (dash && ball.cool <= 0) {
        ball.cool = DASH_COOLDOWN;
        ball.vel.addScaledVector(dir.lengthSq() > 0.01 ? dir.clone().normalize() : v(0, -1), DASH);
        this.game.audio.play('jump');
      }
      ball.vel.multiplyScalar(Math.exp(-DRAG * dt));
    });

    const h = dt / SUBSTEPS;
    let scored = false;
    for (let s = 0; s < SUBSTEPS; s++) {
      for (const f of this.flippers) {
        const target = f.hold > 0 ? FLIP_UP : FLIP_REST;
        const rate = f.hold > 0 ? 20 : 8;
        f.angle += THREE.MathUtils.clamp(target - f.angle, -rate * h, rate * h);
      }
      this.balls.forEach((ball, i) => {
        if (ball.out > 0) return;
        if (ball.vel.length() > MAX_SPEED) ball.vel.setLength(MAX_SPEED);
        const pos = ball.mesh.position;
        pos.addScaledVector(ball.vel, h);
        for (const w of this.walls) hitWall(pos, ball.vel, w.a, w.b, w.bounce);
        for (const f of this.flippers) {
          const n = hitSegment(pos, ball.vel, f.pivot, this.flipperTip(f), 0.3);
          // A rising flipper bats the ball up the table, harder near the tip.
          if (n && f.hold > 0 && f.angle > FLIP_UP + 0.05) {
            const along = THREE.MathUtils.clamp(Math.abs(pos.x - f.pivot.x) / FLIP_LEN, 0.3, 1);
            ball.vel.addScaledVector(n, FLIP_KICK * along);
          }
        }
        BUMPERS.forEach(([x, z], b) => {
          const n = v(pos.x - x, pos.z - z);
          const d = n.length();
          if (d >= BUMPER + BALL || d === 0) return;
          n.divideScalar(d);
          pos.x = x + n.x * (BUMPER + BALL);
          pos.z = z + n.z * (BUMPER + BALL);
          const vn = ball.vel.dot(n);
          if (vn < 0) ball.vel.addScaledVector(n, -vn);
          ball.vel.addScaledVector(n, BUMPER_KICK);
          this.score[i] += b === this.gold ? GOLD_POINTS : POINTS;
          this.flash[b] = 1;
          this.sparks.fire(new THREE.Vector3(x + n.x * BUMPER, 0.6, z + n.z * BUMPER), b === this.gold ? [0xffd84a, 0xfff4c0] : [0x54e0ff, 0xff7ac8, 0xffffff], b === this.gold ? 20 : 9, 3.5, 0.06);
          scored = true;
          this.game.audio.note('bell', BUMPER_NOTES[b], 0.18, b === this.gold ? 0.35 : 0.22);
          if (b === this.gold) this.game.audio.play('coin');
        });
        if (pos.z > HL + 0.6) {
          ball.out = RESPAWN;
          ball.mesh.visible = false;
          this.players[i].character.visible = false;
          this.score[i] = Math.max(0, this.score[i] - DRAIN_PENALTY);
          scored = true;
          this.game.audio.play('back');
        }
      });

      // Balls clack off each other.
      for (let i = 0; i < this.balls.length; i++) {
        for (let j = i + 1; j < this.balls.length; j++) {
          const a = this.balls[i];
          const b = this.balls[j];
          if (a.out > 0 || b.out > 0) continue;
          const n = b.mesh.position.clone().sub(a.mesh.position).setY(0);
          const d = n.length();
          if (d === 0 || d >= BALL * 2) continue;
          n.divideScalar(d);
          const overlap = BALL * 2 - d;
          a.mesh.position.addScaledVector(n, -overlap / 2);
          b.mesh.position.addScaledVector(n, overlap / 2);
          const rel = a.vel.clone().sub(b.vel).dot(n);
          if (rel > 0) {
            const impulse = rel * 1.1 + 1;
            a.vel.addScaledVector(n, -impulse);
            b.vel.addScaledVector(n, impulse);
          }
        }
      }
    }
    if (scored) this.renderScore();

    this.players.forEach((p, i) => {
      const ball = this.balls[i];
      if (ball.out > 0) return;
      const pos = ball.mesh.position;
      const axis = new THREE.Vector3(ball.vel.z, 0, -ball.vel.x);
      const speed = axis.length();
      if (speed > 0.001) ball.mesh.rotateOnWorldAxis(axis.normalize(), (speed * dt) / BALL);
      p.character.position.set(pos.x, BALL * 2 - 0.08, pos.z);
      face(p, ball.vel, dt);
      p.character.pose = 'idle';
    });
  }

  animate(dt: number): void {
    super.animate(dt);
    for (const f of this.flippers) f.mesh.rotation.y = Math.atan2(-Math.sin(f.angle), f.side * Math.cos(f.angle));
    this.sparks.update(dt);
    for (let i = 0; i < this.lights.count; i++) {
      const on = Math.max(0.16, Math.sin(this.t * 5 - i * 0.7)) ** 2;
      tint.setHex([0xffb84a, 0xff5ab8, 0x54d8ff][i % 3]).multiplyScalar(0.25 + on * 2);
      this.lights.setColorAt(i, tint);
    }
    this.lights.instanceColor!.needsUpdate = true;
    this.bumpers.forEach((g, i) => {
      this.flash[i] = Math.max(0, this.flash[i] - dt * 5);
      const pulse = i === this.gold ? 1 + Math.sin(this.t * 8) * 0.05 : 1;
      const ring = (g.userData.ring as THREE.Mesh).material as THREE.MeshStandardMaterial;
      ring.emissive.copy(ring.color).multiplyScalar(0.5 + this.flash[i] * 3 + (i === this.gold ? 0.35 + Math.sin(this.t * 8) * 0.35 : 0));
      g.scale.set(pulse + this.flash[i] * 0.25, 1 - this.flash[i] * 0.2, pulse + this.flash[i] * 0.25);
    });
  }

  protected standing(p: MinigamePlayer): number | number[] {
    return this.score[this.players.indexOf(p)];
  }

  timeout(): number[] {
    return topScorers(this.players, (p) => this.score[this.players.indexOf(p)], 0);
  }
}

export const pinballPanic: MinigameDef = {
  id: 'pinball',
  name: 'Pinball Panic',
  kind: 'ffa',
  duel: true,
  song: pinballTheme,
  rules: 'You are the pinball! Roll into bumpers for points; the gold one pays triple. Drain and you lose points!',
  controls: 'Stick: nudge · A: boost',
  create: () => new PinballPanic(),
};
