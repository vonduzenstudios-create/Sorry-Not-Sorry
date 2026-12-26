import * as THREE from 'three';
import { css } from '../render/palette';
import { starShape } from '../render/props';
import { blend, ellipsoid, ripple, type V3 } from '../render/sculpt';
import { toonMesh } from '../render/toon';
import { face, moveAnim, separate, stick } from './common';
import { brass, buildSet, bulbs, bumps, Bursts, dice, iron, lantern, light, Motes, pine, rich, scatter, terrain, type Stage } from './stagecraft';
import { Minigame, type MinigameDef, type MinigamePlayer } from './types';

const HALF_X = 9;
const HALF_Z = 5.5;
const GOAL = 1.8;
const PLAYER_R = 0.5;
const PUCK_R = 0.38;
const ACCEL = 18;
const DRAG = 1.6;
const MAX = 7;
const WIN_SCORE = 3;
/** Seconds at the end of a goal pause spent skating back to the face-off. */
const REGROUP = 0.9;

const rinks = new Map<string, THREE.CanvasTexture>();

/** Rink paint seen through the ice: lines, creases in team colors, a snow-star crest and skate marks. */
function iceArt(left: number, right: number): THREE.CanvasTexture {
  const key = `${left}:${right}`;
  const done = rinks.get(key);
  if (done) return done;
  const S = 100;
  const [w, h] = [(HALF_X * 2 + 0.2) * S, (HALF_Z * 2 + 0.2) * S];
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const g = canvas.getContext('2d')!;
  const X = (x: number) => w / 2 + x * S;
  const Y = (z: number) => h / 2 + z * S;
  const r = dice(8);
  const base = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w * 0.6);
  base.addColorStop(0, '#c4e6f8');
  base.addColorStop(1, '#8cc4ea');
  g.fillStyle = base;
  g.fillRect(0, 0, w, h);
  // Cloudy depths.
  for (let i = 0; i < 70; i++) {
    const [x, y, q] = [r(0, w), r(0, h), r(60, 240)];
    const f = g.createRadialGradient(x, y, 0, x, y, q);
    const c = i % 2 ? '255,255,255' : '70,140,210';
    f.addColorStop(0, `rgba(${c},.13)`);
    f.addColorStop(1, `rgba(${c},0)`);
    g.fillStyle = f;
    g.fillRect(x - q, y - q, q * 2, q * 2);
  }
  const stroke = (color: string, width: number, draw: () => void) => {
    g.strokeStyle = color;
    g.lineWidth = width * S;
    g.beginPath();
    draw();
    g.stroke();
  };
  const line = (x: number, color: string, width: number) => stroke(color, width, () => {
    g.moveTo(X(x), 0);
    g.lineTo(X(x), h);
  });
  line(-3.6, '#2f6fd0', 0.2);
  line(3.6, '#2f6fd0', 0.2);
  line(0, '#d8344e', 0.2);
  // Goal creases.
  for (const [s, c] of [[-1, left], [1, right]]) {
    g.beginPath();
    g.ellipse(X(s * HALF_X), Y(0), 1.75 * S, (GOAL + 0.35) * S, 0, 0, Math.PI * 2);
    g.fillStyle = `${css(c)}88`;
    g.fill();
    stroke('#ffffff', 0.08, () => g.ellipse(X(s * HALF_X), Y(0), 1.75 * S, (GOAL + 0.35) * S, 0, 0, Math.PI * 2));
    line(s * (HALF_X - 0.08), '#d8344e', 0.12);
    for (const z of [-3.2, 3.2]) {
      stroke(css(c), 0.08, () => g.arc(X(s * 6.1), Y(z), 0.95 * S, 0, Math.PI * 2));
      g.fillStyle = css(c);
      g.beginPath();
      g.arc(X(s * 6.1), Y(z), 0.17 * S, 0, Math.PI * 2);
      g.fill();
    }
  }
  // Center crest: a six-armed snow star.
  g.fillStyle = '#eaf7ff';
  g.beginPath();
  g.arc(X(0), Y(0), 1.5 * S, 0, Math.PI * 2);
  g.fill();
  stroke('#d8344e', 0.13, () => g.arc(X(0), Y(0), 1.5 * S, 0, Math.PI * 2));
  g.lineCap = 'round';
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + Math.PI / 6;
    const at = (d: number, side = 0): [number, number] => [X(Math.cos(a) * d - Math.sin(a) * side), Y(Math.sin(a) * d + Math.cos(a) * side)];
    stroke('#2f6fd0', 0.13, () => {
      g.moveTo(X(0), Y(0));
      g.lineTo(...at(1.15));
      for (const d of [0.55, 0.85]) for (const k of [-1, 1]) {
        g.moveTo(...at(d));
        g.lineTo(...at(d + 0.2, k * 0.22));
      }
    });
  }
  // Skate marks.
  for (let i = 0; i < 260; i++) {
    const [x, y, a, q] = [r(0, w), r(0, h), r(0, 6.28), r(60, 420)];
    stroke(`rgba(255,255,255,${r(0.12, 0.42).toFixed(2)})`, r(0.008, 0.022), () => g.arc(x, y, q, a, a + r(0.15, 0.9)));
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  rinks.set(key, tex);
  return tex;
}

/** Rink boards: white panels, a kick strip and cap rail in the team color on each half. */
function boardsSet(m: Stage, left: number, right: number): void {
  const panel = (x: number, z: number, len: number, turn: number, color: number) =>
    m.put([x, 0, z], turn, 1, () => {
      m.add(new THREE.BoxGeometry(len - 0.03, 0.56, 0.24), 0xf1f0ee, { at: [0, 0.3, 0], roughness: 0.22 });
      m.add(new THREE.BoxGeometry(len - 0.02, 0.14, 0.29), 0xf5b61c, { at: [0, 0.08, 0], roughness: 0.3 });
      m.add(new THREE.BoxGeometry(len, 0.12, 0.36), color, { at: [0, 0.62, 0], roughness: 0.16 });
      // Painted panels: stripes, dots and stars.
      const k = Math.round(Math.abs(x * 3 + z * 5)) % 3;
      for (const s of [-1, 1]) {
        if (k === 0) for (let i = -3; i <= 3; i++) m.rough(new THREE.BoxGeometry(0.1, 0.3, 0.012), color, { at: [i * 0.2, 0.36, s * 0.122], rot: [0, 0, -0.5], roughness: 0.2 });
        if (k === 1) for (let i = -2; i <= 2; i++) m.rough(new THREE.CylinderGeometry(0.1, 0.1, 0.012, 24), i % 2 ? 0x2f6fd0 : color, { at: [i * 0.3, 0.36, s * 0.122], rot: [Math.PI / 2, 0, 0], roughness: 0.2 });
        if (k === 2) for (let i = -1; i <= 1; i++) m.rough(new THREE.ExtrudeGeometry(starShape(0.15), { depth: 0.012, bevelEnabled: false }), i ? color : 0xf5b61c, { at: [i * 0.45, 0.36, s * 0.122 - 0.006], roughness: 0.2 });
      }
    });
  for (let i = 0; i < 10; i++) {
    const x = -HALF_X + ((i + 0.5) * HALF_X * 2) / 10;
    for (const s of [-1, 1]) panel(x, s * (HALF_Z + 0.15), (HALF_X * 2) / 10, 0, x < 0 ? left : right);
  }
  const side = HALF_Z - GOAL;
  for (const s of [-1, 1]) {
    for (const q of [-1, 1]) {
      for (const k of [0.25, 0.75]) panel(s * (HALF_X + 0.15), q * (GOAL + side * k), side / 2, Math.PI / 2, s < 0 ? left : right);
      m.add(new THREE.CylinderGeometry(0.24, 0.26, 0.82, 28), 0xf1f0ee, { at: [s * (HALF_X + 0.15), 0.4, q * (HALF_Z + 0.15)], roughness: 0.2 });
      m.add(new THREE.SphereGeometry(0.22, 24, 16), s < 0 ? left : right, { at: [s * (HALF_X + 0.15), 0.88, q * (HALF_Z + 0.15)], roughness: 0.14 });
    }
  }
}

/** Goal opening toward -x at the origin: padded posts, a curved back frame and a knotted net. */
function goalModel(m: Stage, color: number): void {
  const H = 1.25;
  const D = 1.15;
  for (const s of [-1, 1]) {
    m.add(new THREE.CylinderGeometry(0.1, 0.1, H, 24), color, { at: [0, H / 2, s * GOAL], roughness: 0.18 });
    m.add(new THREE.SphereGeometry(0.105, 22, 16), color, { at: [0, H, s * GOAL], roughness: 0.18 });
    m.tube([[0, H, s * GOAL], [0.5, H, s * GOAL], [D * 0.9, H * 0.55, s * GOAL], [D, 0.06, s * GOAL], [0.5, 0.06, s * GOAL], [0, 0.06, s * GOAL]], 0.05, color, { roughness: 0.18 }, 12, 48);
  }
  m.add(new THREE.CylinderGeometry(0.1, 0.1, GOAL * 2, 24), color, { at: [0, H, 0], rot: [Math.PI / 2, 0, 0], roughness: 0.18 });
  m.add(new THREE.CylinderGeometry(0.05, 0.05, GOAL * 2, 18), color, { at: [D, 0.06, 0], rot: [Math.PI / 2, 0, 0], roughness: 0.18 });
  // Netting over the sloped back and the two ends.
  const back = (t: number): [number, number] => {
    const p = new THREE.QuadraticBezierCurve(new THREE.Vector2(0, H), new THREE.Vector2(D * 1.05, H * 1.02), new THREE.Vector2(D, 0.06)).getPoint(t);
    return [p.x, p.y];
  };
  const cord = 0xf6f8ff;
  for (let i = 0; i <= 24; i++) {
    const z = -GOAL + (i / 24) * GOAL * 2;
    m.tube(Array.from({ length: 7 }, (_, k): V3 => [...back(k / 6), z]), 0.013, cord, {}, 5, 14);
  }
  for (let k = 1; k < 12; k++) {
    const [x, y] = back(k / 12);
    m.rough(new THREE.CylinderGeometry(0.013, 0.013, GOAL * 2, 5), cord, { at: [x, y, 0], rot: [Math.PI / 2, 0, 0] });
    for (const s of [-1, 1]) m.rough(new THREE.CylinderGeometry(0.012, 0.012, y, 5), cord, { at: [x, y / 2, s * GOAL] });
  }
  // Snowy ground sheet inside, so the mouth reads as a pocket.
  m.rough(new THREE.BoxGeometry(D, 0.03, GOAL * 2), 0x9cc4e4, { at: [D / 2, 0.0, 0], roughness: 0.3 });
}

/** Rubber puck with a gold star, sized to its collision circle. */
function puckModel(m: Stage): void {
  m.add(new THREE.CylinderGeometry(PUCK_R, PUCK_R, 0.2, 48), 0x1c1a2a, { roughness: 0.35 });
  for (const y of [-0.05, 0, 0.05]) m.rough(new THREE.TorusGeometry(PUCK_R - 0.004, 0.014, 6, 48), 0x3a3650, { at: [0, y, 0], rot: [Math.PI / 2, 0, 0] });
  m.rough(new THREE.TorusGeometry(PUCK_R - 0.07, 0.022, 8, 48), 0xff4f3a, { at: [0, 0.1, 0], rot: [Math.PI / 2, 0, 0], glow: 0.9 });
  m.rough(new THREE.ExtrudeGeometry(starShape(0.21), { depth: 0.02, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.012, bevelSegments: 2 }), 0xffc62e, { at: [0, 0.1, 0], rot: [-Math.PI / 2, 0, 0], glow: 0.6, roughness: 0.2 });
}

/** Hockey stick held across the body, blade on the ice in front. */
function stickModel(m: Stage, color: number): void {
  const [a, b] = [new THREE.Vector3(-0.2, 0.95, 0.24), new THREE.Vector3(0.12, 0.09, 0.62)];
  const d = b.clone().sub(a);
  const e = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, -1, 0), d.clone().normalize()));
  const at = a.clone().add(b).multiplyScalar(0.5).toArray() as V3;
  m.add(new THREE.BoxGeometry(0.06, d.length(), 0.045), 0xd9a35c, { at, rot: [e.x, e.y, e.z], finish: 'wood' });
  m.add(new THREE.CapsuleGeometry(0.042, 0.2, 6, 14), color, { at: a.clone().addScaledVector(d, 0.08).toArray() as V3, rot: [e.x, e.y, e.z], roughness: 0.7 });
  m.add(new THREE.BoxGeometry(0.42, 0.13, 0.05), color, { at: [0.29, 0.085, 0.66], rot: [0, -0.22, 0.05], roughness: 0.25 });
  for (let i = 0; i < 3; i++) m.rough(new THREE.BoxGeometry(0.03, 0.135, 0.054), 0xfff6e6, { at: [0.22 + i * 0.07, 0.085, 0.645 + i * 0.015], rot: [0, -0.22, 0.05] });
}

/** A round snow critter in a bobble hat and scarf. Origin under its feet, 0.95 tall. */
function fanModel(m: Stage, color: number): void {
  const blue = new THREE.Color(0xb8d4f4);
  m.sculpt(blend(0.1, ellipsoid([0, 0.36, 0], [0.36, 0.36, 0.33]), ellipsoid([-0.36, 0.42, 0.06], [0.1, 0.13, 0.09]), ellipsoid([0.36, 0.42, 0.06], [0.1, 0.13, 0.09])), 0xf8fbff, { cell: 0.05, min: [-0.5, -0.04, -0.38], max: [0.5, 0.76, 0.38], finish: 'fur', paint: (c, _x, y) => void c.lerp(blue, 1 - THREE.MathUtils.smoothstep(y, 0, 0.32)) });
  for (const s of [-1, 1]) {
    m.rough(new THREE.SphereGeometry(0.052, 14, 10), 0x1a1630, { at: [s * 0.12, 0.47, 0.295], scale: [1, 1.25, 0.5], roughness: 0.06 });
    m.rough(new THREE.SphereGeometry(0.05, 12, 8), 0xff9cb4, { at: [s * 0.215, 0.38, 0.275], scale: [1, 0.6, 0.35] });
    m.rough(new THREE.SphereGeometry(0.1, 14, 10), 0xf0902a, { at: [s * 0.15, 0.03, 0.14], scale: [1, 0.4, 1.4] });
  }
  m.rough(new THREE.SphereGeometry(0.055, 14, 10), 0x3a2440, { at: [0, 0.375, 0.32], scale: [1.1, 0.8, 0.3] });
  m.rough(new THREE.TorusGeometry(0.31, 0.065, 10, 28), color, { at: [0, 0.24, 0.01], rot: [Math.PI / 2, 0, 0], finish: 'fabric' });
  m.rough(new THREE.BoxGeometry(0.12, 0.27, 0.05), color, { at: [0.17, 0.12, 0.32], rot: [0.1, 0.3, 0.12], finish: 'fabric' });
  m.rough(new THREE.SphereGeometry(0.3, 26, 14, 0, Math.PI * 2, 0, Math.PI / 2), color, { at: [0, 0.56, -0.01], scale: [1, 1.05, 0.95], rot: [-0.12, 0, 0], finish: 'fabric' });
  m.rough(new THREE.TorusGeometry(0.29, 0.055, 10, 28), 0xfff4e0, { at: [0, 0.57, -0.01], rot: [Math.PI / 2 - 0.12, 0, 0], scale: [1, 0.95, 1], finish: 'fur' });
  m.rough(new THREE.SphereGeometry(0.09, 14, 10), 0xfff4e0, { at: [0, 0.9, -0.05], finish: 'fur' });
}

/** Snowy park at dusk: banks, pines, a grandstand and two cocoa stalls under strings of bulbs. */
function parkSet(m: Stage): void {
  const rink = (x: number, z: number) => Math.max(Math.abs(x) - HALF_X - 1.6, Math.abs(z) - HALF_Z - 0.5);
  const shade = new THREE.Color(0x9db8e8);
  m.rough(terrain(56, 40, 0.28, (x, z) => {
    const d = rink(x, z);
    if (d < 0) return -0.06;
    const far = Math.min(1, d / 2.4);
    // Keep the stand, stalls and near edge easy to see over.
    return Math.min(1, d * 1.6) * 0.14 + far * (0.12 + bumps(x * 0.8, z * 0.8) * 0.16) + Math.max(0, d - 5) ** 1.2 * 0.12;
  }), 0xf0f5ff, { finish: 'plaster', roughness: 0.75, paint: (c, x, y, z) => void c.lerp(shade, 0.35 * THREE.MathUtils.smoothstep(bumps(x * 0.8 + 1, z * 0.8) - y * 0.3, -0.2, 0.7)) });
  // Shoveled heaps along the boards.
  const r = dice(3);
  for (const [x, z, s] of [[-11.8, 5.2, 0.95], [11.9, 5, 0.9], [-11.6, -4.6, 0.85], [11.7, -4.3, 0.9], [-4.4, 7.3, 0.6], [5.2, 7.4, 0.65]]) m.sculpt(ripple(ellipsoid([0, 0, 0], [s * 1.35, s * 0.75, s]), (a, b, c) => bumps(a * 3 + x, c * 3 + b * 2) * 0.07), 0xf8fbff, { cell: 0.1, min: [-s * 1.5, -0.2, -s * 1.2], max: [s * 1.5, s, s * 1.2], at: [x, 0, z], finish: 'plaster', roughness: 0.75 });

  // Two-step grandstand behind the back boards.
  for (let step = 0; step < 2; step++) {
    const [y, z] = [0.62 + step * 0.58, -6.75 - step];
    for (let k = 0; k < 3; k++) m.add(new THREE.BoxGeometry(18, 0.12, 0.3), [0xa9683a, 0xb87644, 0x9c5e33][k], { at: [0, y - 0.07, z - 0.32 + k * 0.32], finish: 'wood' });
    m.add(new THREE.BoxGeometry(18, y - 0.1, 0.1), 0x2c4a9a, { at: [0, (y - 0.1) / 2, z + 0.47], finish: 'wood', roughness: 0.4 });
    for (let i = 0; i < 9; i++) m.rough(new THREE.ExtrudeGeometry(starShape(0.14), { depth: 0.02, bevelEnabled: false }), 0xf5c83a, { at: [-8 + i * 2, (y - 0.1) / 2, z + 0.53], roughness: 0.3 });
  }
  for (const x of [-9.4, 9.4]) m.put([x, 0, -7.3], 0, 1.15, () => {
    m.add(new THREE.BoxGeometry(0.4, 1.5, 0.4), 0x7a4a2c, { at: [0, 0.75, 0], finish: 'wood' });
    m.put([0, 1.5, 0], 0.3, 1, () => lantern(m, 0xffa940));
  });

  // Cocoa stalls with striped awnings.
  for (const [x, c, turn] of [[-12.6, 0xe0403e, 0.55], [12.6, 0x2f9a6a, -0.55]]) m.put([x, 0.2, -7.6], turn, 1, () => stall(m, c));

  // Pines all around, frosted.
  const trees: [number, number, number][] = [[-15.2, -4.2, 1.1], [-15, 0.6, 1.2], [-13.6, 3, 0.9], [15.2, -4, 1.15], [15, 0.8, 1.05], [13.8, 3.2, 0.95], [-9.8, -10.6, 1.3], [-6.4, -11, 1.1], [-2.8, -10.7, 1.35], [0.8, -11.2, 1.15], [4.4, -10.7, 1.3], [8, -11, 1.15], [11.2, -10.8, 1.3], [-16.6, -8.6, 1.4], [16.6, -8.8, 1.4]];
  trees.forEach(([x, z, s], i) => {
    m.put([x, 0.15, z], i * 1.3, s * 1.1, () => {
      pine(m, i, 0x1f6a5c, true);
      for (let k = 0; k < 14; k++) {
        const t = k / 14;
        const a = k * 1.9;
        const R = 0.95 * (1 - t) + 0.1;
        m.rough(new THREE.SphereGeometry(0.055, 10, 8), [0xffd23f, 0xff5a5a, 0x5ac8ff, 0x7af08a][k % 4], { at: [Math.cos(a) * R, 0.85 + t * 2.1, Math.sin(a) * R], glow: 1.9 });
      }
    });
  });
  // Bulb strings on tall poles across the back and down the sides.
  const poles: V3[] = [[-10.6, 3.5, 5.6], [-10.9, 3.9, -1.2], [-8.4, 4.1, -8.9], [0, 4.3, -9.1], [8.4, 4.1, -8.9], [10.9, 3.9, -1.2], [10.6, 3.5, 5.6]];
  poles.forEach(([x, y, z], i) => {
    m.add(new THREE.CylinderGeometry(0.05, 0.075, y, 16), 0x3a3f5a, { at: [x, y / 2, z], ...iron });
    m.add(new THREE.SphereGeometry(0.12, 20, 14), 0xf0b040, { at: [x, y + 0.06, z], ...brass });
    if (i) bulbs(m, poles[i - 1], poles[i], 0.7, 11, [0xffc85a, 0xff6a6a, 0x6ad0ff, 0x8af09a], 0.1);
  });
  // A sled and stacked logs by the near corners.
  m.put([-9.2, 0.22, 7.2], 0.3, 1, () => {
    for (const s of [-1, 1]) m.tube([[-0.8, 0.05, s * 0.3], [0.6, 0.05, s * 0.3], [0.95, 0.2, s * 0.3], [0.9, 0.42, s * 0.3]], 0.04, 0xd8362e, { roughness: 0.2 });
    for (let i = 0; i < 4; i++) m.add(new THREE.BoxGeometry(1.45, 0.05, 0.17), 0xc98a4a, { at: [0, 0.24, -0.29 + i * 0.193], finish: 'wood' });
  });
  for (let i = 0; i < 6; i++) m.add(new THREE.CylinderGeometry(0.17, 0.17, 1.3, 22), [0x7a4e30, 0x86583a][i % 2], { at: [9.1 + (i % 3) * 0.35 + (i > 2 ? 0.17 : 0), 0.36 + (i > 2 ? 0.3 : 0), 7.1 + r(-0.06, 0.06)], rot: [Math.PI / 2, 0, 0], finish: 'wood' });
}

function stall(m: Stage, color: number): void {
  for (let i = 0; i < 8; i++) m.add(new THREE.BoxGeometry(0.31, 1.0, 0.09), i % 2 ? 0x9a6238 : 0x8a5530, { at: [-1.1 + i * 0.315, 0.5, 0.75], finish: 'wood' });
  m.add(new THREE.BoxGeometry(2.8, 0.1, 0.6), 0xc48a50, { at: [0, 1.03, 0.8], finish: 'wood' });
  m.add(new THREE.BoxGeometry(2.5, 2.3, 0.1), 0x7a4a2c, { at: [0, 1.15, -0.8], finish: 'wood' });
  for (const s of [-1, 1]) {
    m.add(new THREE.BoxGeometry(0.1, 2.2, 1.6), 0x7a4a2c, { at: [s * 1.25, 1.1, 0], finish: 'wood' });
    m.add(new THREE.BoxGeometry(0.14, 2.5, 0.14), 0x5a3520, { at: [s * 1.25, 1.25, 0.8], finish: 'wood' });
  }
  m.rough(new THREE.BoxGeometry(2.3, 1, 0.04), 0xffb45a, { at: [0, 1.65, -0.72], glow: 1.1 });
  // Awning: scalloped stripes, with a drift of snow on top.
  for (let i = 0; i < 9; i++) {
    const x = -1.4 + i * 0.35;
    const c = i % 2 ? 0xfaf2e4 : color;
    m.add(new THREE.BoxGeometry(0.35, 0.06, 2.3), c, { at: [x, 2.52, 0.2], rot: [0.32, 0, 0], finish: 'fabric' });
    m.add(new THREE.CylinderGeometry(0.175, 0.175, 0.05, 24), c, { at: [x, 2.13, 1.3], rot: [Math.PI / 2, 0, 0], finish: 'fabric' });
  }
  m.sculpt(ripple(ellipsoid([0, 0, 0], [1.5, 0.2, 0.75]), (a, _b, c) => bumps(a * 3, c * 3) * 0.05), 0xf8fbff, { cell: 0.08, min: [-1.6, -0.25, -0.85], max: [1.6, 0.35, 0.85], at: [0, 2.75, -0.35], rot: [0.32, 0, 0], finish: 'plaster' });
  for (let i = 0; i < 4; i++) m.put([-0.9 + i * 0.6, 1.08, 0.85], i * 2, 1, () => {
    m.add(new THREE.CylinderGeometry(0.13, 0.11, 0.24, 24), [0xe0403e, 0x2f6fd0, 0xf5b61c, 0x2f9a6a][i], { at: [0, 0.12, 0], roughness: 0.15 });
    m.add(new THREE.TorusGeometry(0.075, 0.022, 8, 20), 0xffffff, { at: [0.15, 0.12, 0], roughness: 0.2 });
    m.add(new THREE.SphereGeometry(0.1, 16, 10), 0xfff6ea, { at: [0, 0.25, 0], scale: [1, 0.5, 1] });
  });
}

/** 2v2 ice hockey. Team 0 shoots right (+X), team 1 shoots left. */
class PuckRush extends Minigame {
  readonly timeLimit = 60;
  private puck!: THREE.Mesh;
  private puckVel = new THREE.Vector3();
  private score = [0, 0];
  private pause = 0;
  private stall = 0;
  /** Seconds the puck slips past sticks after being spat out of a corner. */
  private loose = 0;
  private lastPuck = new THREE.Vector3();
  private board!: HTMLDivElement;
  private teamColors: number[] = [];
  private snow!: Motes;
  private bits!: Bursts;
  private fans: { mesh: THREE.InstancedMesh; spots: THREE.Vector3[] }[] = [];
  /** Seconds of celebration left for each team's fans. */
  private joy = [0, 0];
  private sticks = new Map<MinigamePlayer, THREE.Mesh>();

  protected setup(): void {
    light(this.scene, { sky: [0x1a2f78, 0xf0a0a8], clouds: 0.7, sun: 0xffe2c4, sunPower: 2.7, from: [-7, 13, 6], fill: [0xa8c4ff, 0x8a90d0, 0.75], reach: 17 });
    // Each team takes the accent color of its first player.
    this.teamColors = [0, 1].map((t) => this.players.find((p) => p.team === t)!.character.def.colors.accent);
    const [left, right] = this.teamColors.map(rich);

    const ice = new THREE.PlaneGeometry(HALF_X * 2 + 0.2, HALF_Z * 2 + 0.2);
    ice.rotateX(-Math.PI / 2);
    this.scene.add(toonMesh(ice, 0xffffff, { map: iceArt(left, right), raw: true, roughness: 0.09 }));
    this.scene.add(buildSet('puck:park', parkSet), buildSet(`puck:boards:${left}:${right}`, (m) => boardsSet(m, left, right)));
    [left, right].forEach((color, i) => {
      // Goal at x = side * HALF_X belongs to (defended by) team i.
      const side = i ? 1 : -1;
      const net = buildSet(`puck:goal:${color}`, (m) => goalModel(m, color));
      net.position.set(side * (HALF_X + 0.12), 0, 0);
      net.rotation.y = i ? 0 : Math.PI;
      this.scene.add(net);
      this.fans.push(this.crowd(color, side));
    });

    this.puck = buildSet('puck:puck', puckModel);
    this.scene.add(this.puck);
    this.snow = new Motes(this.scene, 130, 0xffffff, { min: [-13, 0, -11], max: [13, 9, 8] }, -0.55, 0.045, false);
    this.bits = new Bursts(this.scene, 200);
    for (const p of this.players) {
      const stickMesh = buildSet(`puck:stick:${this.teamColors[p.team]}`, (m) => stickModel(m, rich(this.teamColors[p.team])));
      p.character.add(stickMesh);
      this.sticks.set(p, stickMesh);
    }
    this.resetPositions();

    this.camera.position.set(0, 15, 12);
    this.camera.lookAt(0, 0, 0.8);
    this.board = document.createElement('div');
    this.board.className = 'mg-score panel';
    this.overlay.appendChild(this.board);
    this.renderScore();
  }

  /** Two rows of snowball fans in team scarves on their side of the stand. */
  private crowd(color: number, side: number): { mesh: THREE.InstancedMesh; spots: THREE.Vector3[] } {
    const spots = Array.from({ length: 16 }, (_, i) => new THREE.Vector3(side * (0.75 + (i % 8) * 1.02 + (i > 7 ? 0.45 : 0)), i > 7 ? 1.2 : 0.62, i > 7 ? -7.75 : -6.75));
    const r = dice(side + 4);
    const mesh = scatter(`puck:fan:${color}`, (m) => fanModel(m, color), spots.map((s) => ({ at: s.toArray() as unknown as V3, turn: r(-0.35, 0.35), scale: r(0.85, 1.1) })));
    this.scene.add(mesh);
    return { mesh, spots };
  }

  animate(dt: number): void {
    super.animate(dt);
    this.snow.update(dt);
    this.bits.update(dt);
    const o = new THREE.Object3D();
    this.fans.forEach(({ mesh, spots }, t) => {
      this.joy[t] = Math.max(0, this.joy[t] - dt);
      const wild = Math.min(1, this.joy[t] * 2);
      spots.forEach((s, i) => {
        const k = this.t * (3 + wild * 9) + i * 1.7;
        const hop = Math.abs(Math.sin(k)) * (0.06 + wild * 0.5);
        o.position.set(s.x, s.y + hop, s.z);
        // Everybody watches the puck.
        o.rotation.set(0, THREE.MathUtils.clamp((this.puck.position.x - s.x) * 0.09, -0.7, 0.7) + Math.sin(k * 0.5) * 0.08, Math.sin(k * 0.5) * 0.06);
        const squash = 1 - Math.max(0, 0.12 - hop) * 0.7;
        o.scale.set(1 + (1 - squash) * 0.6, squash, 1 + (1 - squash) * 0.6).multiplyScalar(0.9 + ((i * 7) % 5) * 0.045);
        o.updateMatrix();
        mesh.setMatrixAt(i, o.matrix);
      });
      mesh.instanceMatrix.needsUpdate = true;
    });
    this.puck.rotation.y += this.puckVel.length() * dt * 0.8;
    for (const [p, s] of this.sticks) {
      // Two hands on the stick, unless there is something to cheer or sulk about.
      const busy = p.character.pose === 'cheer' || p.character.pose === 'sulk';
      s.visible = !busy;
      if (busy) continue;
      p.character.rig.armR.rotation.set(-0.8, 0, -0.35);
      p.character.rig.armL.rotation.set(-0.95, 0, 0.45);
      s.rotation.y = Math.sin(this.t * 7 + p.seat) * 0.12 * Math.min(1, p.character.moveSpeed + 0.2);
    }
  }

  /** Where each player lines up for a face-off. */
  private spot(p: MinigamePlayer): THREE.Vector3 {
    const side = p.team === 0 ? -1 : 1;
    const i = this.players.filter((o) => o.team === p.team).indexOf(p);
    return new THREE.Vector3(side * (3 + i * 3), 0, i === 0 ? 0 : i % 2 ? 2 : -2);
  }

  private resetPositions(): void {
    this.stall = 0;
    this.puck.position.set(0, 0.11, 0);
    this.lastPuck.copy(this.puck.position);
    this.puckVel.set(0, 0, 0);
    for (const p of this.players) {
      p.character.position.copy(this.spot(p));
      p.character.rotation.y = p.team === 0 ? Math.PI / 2 : -Math.PI / 2;
      p.data.vel = new THREE.Vector3();
      p.data.dash = 0;
    }
  }

  /**
   * After a goal: a beat to celebrate, then everyone skates back to the
   * face-off and the puck drops in, instead of all of it jumping into place.
   */
  private regroup(dt: number): void {
    if (this.pause > REGROUP) return;
    const k = Math.min(1, dt * 7);
    for (const p of this.players) {
      const c = p.character;
      const to = this.spot(p).sub(c.position).setY(0);
      c.position.addScaledVector(to, k);
      if (to.length() > 0.2) face(p, to, dt);
      else c.rotation.y += ((p.team === 0 ? Math.PI / 2 : -Math.PI / 2) - c.rotation.y) * k;
      moveAnim(p, Math.min(1, to.length() / 2));
    }
    const drop = Math.max(0, this.pause / REGROUP);
    this.puck.position.set(0, 0.11 + drop * drop * 4, 0);
  }

  private renderScore(): void {
    this.board.innerHTML = [0, 1]
      .map((t) => `<span style="color:${css(this.teamColors[t])};-webkit-text-stroke:1px #2b2440">${this.score[t]}</span>`)
      .join('<span>–</span>');
  }

  /** CPU: first teammate attacks the puck from behind, the other guards the goal. */
  private cpuIntent(p: MinigamePlayer): { dir: THREE.Vector3; dash: boolean } {
    const pos = p.character.position;
    const attackX = p.team === 0 ? HALF_X : -HALF_X;
    const mates = this.players.filter((o) => o.team === p.team);
    const attacker = mates.length === 1 || mates[0] === p || this.puck.position.distanceTo(pos) < this.puck.position.distanceTo(mates[0].character.position) - 2;
    if (attacker) {
      // Two attackers leaning on a puck pinned to the boards can shove forever:
      // when it has been stuck a moment, dig it out toward open ice instead.
      const toGoal = this.stall > 1.2
        ? new THREE.Vector3(-this.puck.position.x * 0.3 + (p.team === 0 ? 1 : -1), 0, -this.puck.position.z).normalize()
        : new THREE.Vector3(attackX, 0, 0).sub(this.puck.position).setY(0).normalize();
      const behind = this.puck.position.clone().addScaledVector(toGoal, -0.9).setY(0);
      const v = behind.sub(pos).setY(0);
      const close = v.length() < 0.6;
      const dir = close ? toGoal : v.normalize();
      return { dir, dash: close && this.game.rng.next() < 0.04 };
    }
    const ownX = -attackX;
    const guard = new THREE.Vector3(ownX * 0.7, 0, THREE.MathUtils.clamp(this.puck.position.z, -GOAL, GOAL));
    const v = guard.sub(pos).setY(0);
    return { dir: v.length() > 0.3 ? v.normalize().multiplyScalar(0.8) : new THREE.Vector3(), dash: false };
  }

  play(dt: number): void {
    if (this.pause > 0) {
      this.pause -= dt;
      if (this.pause <= 0) this.resetPositions();
      else this.regroup(dt);
      return;
    }

    const hit = new THREE.Vector3();
    let hits = 0;
    for (const p of this.players) {
      const vel = p.data.vel as THREE.Vector3;
      let dir: THREE.Vector3;
      let dash: boolean;
      if (p.controller) {
        dir = stick(p);
        dash = p.controller.pressed('a');
      } else {
        ({ dir, dash } = this.cpuIntent(p));
      }
      p.data.dash = Math.max(0, (p.data.dash as number) - dt);
      if (dash && (p.data.dash as number) <= 0 && dir.lengthSq() > 0.01) {
        vel.addScaledVector(dir.clone().normalize(), 7);
        p.data.dash = 1;
        this.bits.fire(p.character.position.clone().setY(0.08), [0xffffff, 0xd4f0ff], 14, 2.6, 0.06);
        this.game.audio.play('jump');
      }
      vel.addScaledVector(dir, ACCEL * dt);
      vel.multiplyScalar(Math.exp(-DRAG * dt));
      const max = (p.data.dash as number) > 0.7 ? MAX * 1.8 : MAX;
      if (vel.length() > max) vel.setLength(max);
      const pos = p.character.position;
      pos.addScaledVector(vel, dt);
      pos.x = THREE.MathUtils.clamp(pos.x, -HALF_X + PLAYER_R, HALF_X - PLAYER_R);
      pos.z = THREE.MathUtils.clamp(pos.z, -HALF_Z + PLAYER_R, HALF_Z - PLAYER_R);
      face(p, vel, dt);
      moveAnim(p, vel.length() / MAX);

      // Hit the puck.
      const n = this.puck.position.clone().sub(pos).setY(0);
      const d = n.length();
      if (d > 0 && d < PLAYER_R + PUCK_R && this.loose <= 0) {
        n.divideScalar(d);
        this.puck.position.copy(pos).addScaledVector(n, PLAYER_R + PUCK_R).setY(0.11);
        const push = Math.max(4, vel.dot(n) * 1.6 + 3);
        hit.addScaledVector(n, push).addScaledVector(vel, 0.3);
        hits++;
      }
    }
    // Every stick touching the puck this frame counts, not just whoever moved last:
    // otherwise the later team in the update order wins every scramble.
    if (hits) {
      this.puckVel.copy(hit);
      if (this.puckVel.length() < 4) this.puckVel.setLength(4);
      this.game.audio.play('select');
    }
    separate(this.players, PLAYER_R);

    // Puck physics: slides, bounces off walls, scores through goal mouths.
    this.puckVel.multiplyScalar(Math.exp(-0.5 * dt));
    // How long the puck has gone nowhere; see cpuIntent.
    // (Measured from an anchor: a pinned puck jitters every frame but goes nowhere.)
    if (this.puck.position.distanceTo(this.lastPuck) > 0.8) {
      this.lastPuck.copy(this.puck.position);
      this.stall = 0;
    } else this.stall += dt;
    this.loose = Math.max(0, this.loose - dt);
    // Still jammed in a corner after all that: the boards spit it back out to open ice.
    if (this.stall > 2.2) {
      this.stall = 0;
      this.loose = 0.35;
      this.puckVel.set(-this.puck.position.x, 0, -this.puck.position.z).setLength(9);
      this.bits.fire(this.puck.position.clone().setY(0.2), [0xffffff, 0xd4f0ff], 18, 3, 0.07);
      this.game.audio.play('select');
    }
    if (this.puckVel.length() > 16) this.puckVel.setLength(16);
    const pp = this.puck.position;
    pp.addScaledVector(this.puckVel, dt);
    if (Math.abs(pp.z) > HALF_Z - PUCK_R) {
      pp.z = Math.sign(pp.z) * (HALF_Z - PUCK_R);
      this.puckVel.z *= -0.9;
    }
    if (Math.abs(pp.x) > HALF_X - PUCK_R) {
      if (Math.abs(pp.z) < GOAL) {
        if (Math.abs(pp.x) > HALF_X + 0.4) this.goal(pp.x > 0 ? 0 : 1);
      } else {
        pp.x = Math.sign(pp.x) * (HALF_X - PUCK_R);
        this.puckVel.x *= -0.9;
      }
    }
  }

  private goal(team: number): void {
    this.score[team]++;
    this.renderScore();
    this.game.audio.play('star');
    this.joy[team] = 2.4;
    this.bits.fire(this.puck.position.clone().setY(0.6), [rich(this.teamColors[team]), 0xffd23f, 0xffffff], 70, 7, 0.1);
    for (const p of this.players) {
      p.character.pose = p.team === team ? 'cheer' : 'sulk';
      p.character.setExpression(p.team === team ? 'happy' : 'sad');
    }
    if (this.score[team] >= WIN_SCORE) {
      this.finish(this.players.filter((p) => p.team === team));
      return;
    }
    this.puckVel.set(0, 0, 0);
    this.puck.position.set(0, -10, 0);
    this.pause = 1.9;
  }

  protected standing(p: MinigamePlayer): number | number[] {
    return this.score[p.team];
  }

  timeout(): number[] {
    if (this.score[0] === this.score[1]) return [];
    const team = this.score[0] > this.score[1] ? 0 : 1;
    return this.players.filter((p) => p.team === team).map((p) => p.seat);
  }
}

export const puckRush: MinigameDef = {
  id: 'puckrush',
  name: 'Puck Rush',
  kind: '2v2',
  rules: 'Ice hockey! Shove the puck into the other team’s goal. First to 3 wins.',
  controls: 'Stick: skate · A: dash',
  create: () => new PuckRush(),
};
