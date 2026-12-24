import * as THREE from 'three';
import type { Song } from '../audio/sequencer';
import { css, Palette } from '../render/palette';
import { starShape } from '../render/props';
import { ball, blend, carve, ellipsoid, limb, plane, ripple, type Sdf } from '../render/sculpt';
import { toon } from '../render/toon';
import { dirPressed, scorePanel, topScorers } from './common';
import { arrowGeometry, boards, buildSet, dice, glowLight, hoop, light, Motes, type Stage } from './stagecraft';
import { Minigame, type MinigameDef, type MinigamePlayer } from './types';

const COLS = 4;
const ROWS = 4;
const DX = 1.62;
const DZ = 1.95;
const CARD_W = 1.3;
const CARD_D = 1.65;
const LINE_Z = 5.3;
/** Seconds a human may dawdle before the card under the cursor flips itself. */
const PICK_TIME = 6;
const SHOW_TIME = 1.1;
const CPU_STEP = 0.14;

interface Card {
  idx: number;
  symbol: number;
  col: number;
  row: number;
  pivot: THREE.Group;
  face: THREE.Object3D;
  /** 0 face down, 1 face up; eases toward `up`. */
  flip: number;
  up: boolean;
  matched: boolean;
  owner: MinigamePlayer | null;
  home: THREE.Vector3;
}

type Phase = 'pick' | 'show' | 'pause';

const repeat = (bar: string, n: number) => Array(n).fill(bar).join(' ');

/** Memory Match: tiptoeing music-box waltz in G. */
export const memoryTheme: Song = {
  name: 'Memory Match',
  bpm: 132,
  stepsPerBeat: 2,
  tracks: [
    {
      instrument: 'bell',
      volume: 0.2,
      pattern: [
        'D5 . B4 . G4 . A4 . B4 . C5 .',
        'D5 . G5 . F#5 . E5 - D5 . . .',
        'C5 . E5 . C5 . B4 . D5 . B4 .',
        'A4 . F#4 . A4 . G4 - - . . .',
      ].join(' '),
    },
    {
      instrument: 'bass',
      volume: 0.36,
      pattern: [
        'G2 . . . . . D2 . . . . .',
        'G2 . . . . . B1 . . . . .',
        'C2 . . . . . G2 . . . . .',
        'D2 . . . . . G2 . . . . .',
      ].join(' '),
    },
    {
      instrument: 'pluck',
      volume: 0.12,
      pattern: [
        '. . B3 . D4 . . . F#3 . A3 .',
        '. . B3 . D4 . . . D3 . G3 .',
        '. . E3 . G3 . . . B3 . D4 .',
        '. . F#3 . A3 . . . B3 . D4 .',
      ].join(' '),
    },
    { instrument: 'kick', volume: 0.4, pattern: repeat('x . . . . . x . . . . .', 4) },
    { instrument: 'hat', volume: 0.06, pattern: repeat('. . x . x . . . x . x .', 4) },
  ],
};

const SYMBOL_COLORS = [0xe0263a, 0x7a4cf0, 0x1fa85a, 0xf2ae1c, 0xf07018, 0xf0488e, 0x2474e8, 0x12a8a0];
const NOTES = ['C5', 'D5', 'E5', 'F5', 'G5', 'A5', 'B5', 'C6'];

const GOLD = 0xf0b040;
const gilt = { metalness: 0.75, roughness: 0.22, glow: 0.1 } as const;
const gloss = { roughness: 0.14 } as const;

/** The little treasures on the card faces, each about 0.7 across and centered. */
const TREASURES: ((m: Stage, color: number) => void)[] = [
  // Cherries
  (m, c) => {
    for (const s of [-1, 1]) {
      const fruit = carve(0.06, ball(s * 0.17, -0.13, 0, 0.18), ball(s * 0.17, 0.09, 0, 0.05));
      m.sculpt(fruit, c, { cell: 0.02, min: [s * 0.17 - 0.2, -0.33, -0.2], max: [s * 0.17 + 0.2, 0.08, 0.2], ...gloss });
      m.tube([[s * 0.17, 0.02, 0], [s * 0.12, 0.18, 0], [0.02, 0.34, 0]], 0.018, 0x5b8a2a);
    }
    m.add(new THREE.SphereGeometry(0.13, 20, 14), 0x3f9a3a, { at: [0.15, 0.3, 0], scale: [1.1, 0.35, 0.6], rot: [0, 0, 0.3], finish: 'foliage' });
  },
  // Crescent moon
  (m, c) => {
    const moon = carve(0.03, ball(0, 0, 0, 0.36), ball(0.2, 0.1, 0, 0.29), plane([0, 0, -1], -0.13), plane([0, 0, 1], -0.13));
    m.sculpt(moon, c, { cell: 0.02, min: [-0.38, -0.38, -0.16], max: [0.38, 0.38, 0.16], ...gloss });
    m.add(starSolid(0.12, 0.05), GOLD, { at: [0.17, 0.1, 0], ...gilt });
  },
  // Four-leaf clover
  (m, c) => {
    const leaves = [0, 1, 2, 3].map((i) => {
      const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
      const [x, y] = [Math.cos(a), Math.sin(a)];
      return blend(0.04, ellipsoid([x * 0.19 - y * 0.07, y * 0.19 + x * 0.07, 0], [0.12, 0.12, 0.07]), ellipsoid([x * 0.19 + y * 0.07, y * 0.19 - x * 0.07, 0], [0.12, 0.12, 0.07]), ball(x * 0.07, y * 0.07, 0, 0.06));
    });
    m.sculpt(blend(0.03, ...leaves), c, { cell: 0.02, min: [-0.36, -0.36, -0.1], max: [0.36, 0.36, 0.1], roughness: 0.3 });
    m.tube([[0, 0, 0], [0.04, -0.22, 0], [0.13, -0.38, 0]], 0.025, 0x2c8a3e);
  },
  // Crown
  (m, c) => {
    m.add(new THREE.CylinderGeometry(0.3, 0.27, 0.16, 32), c, { at: [0, -0.18, 0], ...gilt });
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      m.add(new THREE.ConeGeometry(0.11, 0.34, 20), c, { at: [Math.cos(a) * 0.24, 0.05, Math.sin(a) * 0.24], ...gilt });
      m.add(new THREE.SphereGeometry(0.055, 16, 12), i % 2 ? 0xe0263a : 0x2474e8, { at: [Math.cos(a) * 0.24, 0.24, Math.sin(a) * 0.24], roughness: 0.08, glow: 0.3 });
    }
    m.add(new THREE.TorusGeometry(0.29, 0.03, 10, 36), 0xc98a20, { at: [0, -0.25, 0], rot: [Math.PI / 2, 0, 0], ...gilt });
  },
  // Pumpkin
  (m, c) => {
    const body = ripple(ellipsoid([0, -0.05, 0], [0.34, 0.26, 0.34]), (x, _y, z) => Math.abs(Math.sin(Math.atan2(z, x) * 4)) * 0.045 - 0.03);
    m.sculpt(body, c, { cell: 0.022, min: [-0.38, -0.34, -0.38], max: [0.38, 0.25, 0.38], roughness: 0.32 });
    m.tube([[0, 0.14, 0], [0.01, 0.26, 0], [0.09, 0.34, 0]], 0.045, 0x5f7a2c, { finish: 'wood' });
  },
  // Heart
  (m, c) => {
    const half = limb([0.13, 0.12, 0], [0, -0.24, 0], 0.17, 0.04);
    const heart: Sdf = (x, y, z) => half(Math.abs(x), y, z * 1.25) * 0.85;
    m.sculpt(heart, c, { cell: 0.022, min: [-0.34, -0.32, -0.2], max: [0.34, 0.33, 0.2], roughness: 0.1 });
  },
  // Fish
  (m, c) => {
    const fish = blend(0.06, ellipsoid([0.05, 0, 0], [0.27, 0.19, 0.12]), limb([-0.18, 0, 0], [-0.34, 0.14, 0], 0.045, 0.06), limb([-0.18, 0, 0], [-0.34, -0.14, 0], 0.045, 0.06), limb([0.06, 0.14, 0], [-0.08, 0.27, 0], 0.05, 0.03));
    const belly = new THREE.Color(0xbfe6ff);
    m.sculpt(fish, c, { cell: 0.02, min: [-0.42, -0.24, -0.16], max: [0.36, 0.32, 0.16], roughness: 0.15, paint: (k, x, y) => void k.lerp(belly, THREE.MathUtils.smoothstep(-y + Math.sin(x * 40) * 0.015, 0.02, 0.12)) });
    for (const s of [-1, 1]) {
      m.add(new THREE.SphereGeometry(0.045, 16, 12), 0xffffff, { at: [0.19, 0.05, s * 0.085], ...gloss });
      m.add(new THREE.SphereGeometry(0.026, 14, 10), 0x1a1626, { at: [0.2, 0.05, s * 0.118], ...gloss });
    }
  },
  // Cut gem
  (m, c) => {
    m.rough(new THREE.CylinderGeometry(0.2, 0.34, 0.14, 8).toNonIndexed(), c, { at: [0, 0.13, 0], roughness: 0.05, glow: 0.25 });
    m.rough(new THREE.ConeGeometry(0.34, 0.4, 8).toNonIndexed(), c, { at: [0, -0.14, 0], rot: [Math.PI, 0, 0], roughness: 0.05, glow: 0.25 });
    m.add(new THREE.TorusGeometry(0.33, 0.022, 8, 8), GOLD, { at: [0, 0.06, 0], rot: [Math.PI / 2, 0, Math.PI / 8], ...gilt });
  },
];

function starSolid(size: number, depth: number): THREE.BufferGeometry {
  const geo = new THREE.ExtrudeGeometry(starShape(size, 0.48), { depth, bevelEnabled: true, bevelSize: size * 0.1, bevelThickness: size * 0.12, bevelSegments: 3 });
  geo.translate(0, 0, -depth / 2);
  return geo;
}

/** A thick playing card: gilded edge, inlaid lacquer back (down), ivory face (up). */
function cardBody(symbol: number): THREE.Mesh {
  return buildSet(`memory:card:${symbol}`, (m) => {
    m.add(new THREE.BoxGeometry(CARD_W, 0.07, CARD_D), GOLD, { ...gilt });
    m.add(new THREE.BoxGeometry(CARD_W - 0.07, 0.035, CARD_D - 0.07), 0xf3e4c4, { at: [0, 0.042, 0], roughness: 0.5 });
    m.add(new THREE.BoxGeometry(CARD_W - 0.07, 0.035, CARD_D - 0.07), 0x43208f, { at: [0, -0.042, 0], roughness: 0.18 });
    // Back: a gold frame, a compass star and corner dots.
    const y = -0.062;
    const frame = (w: number, d: number, t: number, at: number, color: number) => {
      for (const s of [-1, 1]) {
        m.rough(new THREE.BoxGeometry(w, 0.02, t), color, { at: [0, at, (s * d) / 2], ...gilt });
        m.rough(new THREE.BoxGeometry(t, 0.02, d + t), color, { at: [(s * w) / 2, at, 0], ...gilt });
      }
    };
    frame(CARD_W - 0.24, CARD_D - 0.24, 0.035, y, GOLD);
    m.rough(new THREE.TorusGeometry(0.36, 0.022, 8, 40), GOLD, { at: [0, y, 0], rot: [Math.PI / 2, 0, 0], ...gilt });
    m.add(starSolid(0.31, 0.02), 0xff8fc0, { at: [0, y, 0], rot: [Math.PI / 2, 0, 0], roughness: 0.15 });
    m.add(new THREE.SphereGeometry(0.075, 20, 14), GOLD, { at: [0, y - 0.02, 0], scale: [1, 0.6, 1], ...gilt });
    for (const x of [-1, 1]) for (const z of [-1, 1]) m.add(new THREE.SphereGeometry(0.05, 14, 10), GOLD, { at: [x * 0.4, y, z * 0.56], scale: [1, 0.5, 1], ...gilt });
    // Face: a disc in the treasure's color, so pairs also match by color at a glance.
    frame(CARD_W - 0.2, CARD_D - 0.2, 0.025, 0.06, SYMBOL_COLORS[symbol]);
    const pale = new THREE.Color(SYMBOL_COLORS[symbol]).lerp(new THREE.Color(0xffffff), 0.45).getHex();
    m.add(new THREE.CylinderGeometry(0.45, 0.45, 0.03, 40), pale, { at: [0, 0.062, 0], roughness: 0.35 });
    m.rough(new THREE.TorusGeometry(0.45, 0.022, 8, 40), SYMBOL_COLORS[symbol], { at: [0, 0.075, 0], rot: [Math.PI / 2, 0, 0], ...gloss });
  });
}

function symbolMesh(i: number): THREE.Mesh {
  const mesh = buildSet(`memory:symbol:${i}`, (m) => void m.put([0, 0, 0], [-0.95, 0, 0], 1.3, () => TREASURES[i](m, SYMBOL_COLORS[i])));
  mesh.position.y = 0.46;
  return mesh;
}

/** A hardback lying flat, spine toward +z; origin at the middle of its underside. */
function book(m: Stage, w: number, h: number, d: number, cover: number, trim = GOLD): void {
  for (const y of [0.05, h - 0.05]) m.add(new THREE.BoxGeometry(w, 0.1, d), cover, { at: [0, y, 0], finish: 'fabric', roughness: 0.6 });
  m.add(new THREE.CylinderGeometry(h / 2, h / 2, w, 24), cover, { at: [0, h / 2, d / 2 - 0.04], rot: [0, 0, Math.PI / 2], scale: [1, 1, 0.45], finish: 'fabric', roughness: 0.6 });
  const pages = Math.max(4, Math.round((h - 0.2) / 0.07));
  for (let i = 0; i < pages; i++) m.rough(new THREE.BoxGeometry(w - 0.16 - (i % 3) * 0.025, (h - 0.2) / pages - 0.008, d - 0.14 - (i % 2) * 0.02), i % 2 ? 0xe9dcb8 : 0xf5ead0, { at: [0, 0.1 + ((i + 0.5) * (h - 0.2)) / pages, 0.02] });
  for (const x of [-0.36, -0.3, 0.3, 0.36]) m.rough(new THREE.CylinderGeometry(h / 2 + 0.02, h / 2 + 0.02, 0.05, 24), trim, { at: [x * w, h / 2, d / 2 - 0.04], rot: [0, 0, Math.PI / 2], scale: [1, 1, 0.45], ...gilt });
  for (const x of [-1, 1]) for (const z of [-1, 1]) m.add(new THREE.SphereGeometry(0.16, 16, 10), trim, { at: [x * (w / 2 - 0.13), h, z * (d / 2 - 0.13)], scale: [1, 0.25, 1], ...gilt });
}

/** A pencil lying along x. */
function pencil(m: Stage, len: number, color: number): void {
  const r = 0.16;
  m.rough(new THREE.CylinderGeometry(r, r, len, 6).toNonIndexed(), color, { at: [0, r, 0], rot: [0, 0, Math.PI / 2], roughness: 0.25 });
  m.rough(new THREE.ConeGeometry(r, 0.5, 24), 0xe3b882, { at: [len / 2 + 0.25, r, 0], rot: [0, 0, -Math.PI / 2], finish: 'wood', grain: 'x' });
  m.rough(new THREE.ConeGeometry(r * 0.36, 0.18, 16), 0x2a2733, { at: [len / 2 + 0.415, r, 0], rot: [0, 0, -Math.PI / 2] });
  m.add(new THREE.CylinderGeometry(r * 1.08, r * 1.08, 0.28, 24), 0xcfd3de, { at: [-len / 2 - 0.12, r, 0], rot: [0, 0, Math.PI / 2], finish: 'metal' });
  m.add(new THREE.CapsuleGeometry(r * 0.95, 0.12, 6, 20), 0xe8637c, { at: [-len / 2 - 0.36, r, 0], rot: [0, 0, Math.PI / 2], roughness: 0.8 });
}

/** The desk everyone is standing on, seen from the size of a toy. y = 0 is the desk top. */
function deskSet(m: Stage): void {
  boards(m, { x: [-26, 26], z: [-22, 12], y: 0, along: 'x', width: 3.1, thick: 0.4, colors: [0x6b3a22, 0x74412a, 0x61331d], seed: 4 });
  // Leather blotter under the game box.
  m.add(new THREE.BoxGeometry(16.4, 0.12, 14.6), 0x1b2c5c, { at: [0, 0.03, -0.4], finish: 'plaster', roughness: 0.5 });
  m.add(new THREE.BoxGeometry(15.6, 0.03, 13.8), 0x22397a, { at: [0, 0.1, -0.4], finish: 'plaster', roughness: 0.55 });
  for (const [x0, z0, x1, z1] of [[-7.9, -7.3, 7.9, -7.3], [-7.9, 6.5, 7.9, 6.5], [-7.9, -7.3, -7.9, 6.5], [7.9, -7.3, 7.9, 6.5]]) {
    const n = Math.round(Math.hypot(x1 - x0, z1 - z0) / 0.34);
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / n;
      m.rough(new THREE.CapsuleGeometry(0.025, 0.16, 3, 6), 0xf0d9a0, { at: [x0 + (x1 - x0) * t, 0.1, z0 + (z1 - z0) * t], rot: x0 === x1 ? [Math.PI / 2, 0, 0] : [0, 0, Math.PI / 2] });
    }
  }
  for (const x of [-1, 1]) for (const z of [-1, 1]) m.add(new THREE.CylinderGeometry(0.95, 0.95, 0.09, 3), GOLD, { at: [x * 7.75, 0.1, z * 6.85 - 0.4], rot: [0, Math.atan2(x, z), 0], ...gilt });

  // Books, with a cup of tea on top.
  m.put([-11.2, 0, -5.2], 0.22, 1, () => {
    book(m, 6.2, 1.15, 4.4, 0x9c2436);
    m.put([0.2, 1.15, -0.1], -0.16, 1, () => book(m, 5.4, 0.85, 3.9, 0x23508f));
    m.put([-0.2, 2, 0.1], 0.3, 1, () => book(m, 4.7, 0.7, 3.4, 0xd08a1e, 0x7a3a18));
    m.put([0.1, 2.7, 0], -0.6, 1, () => teacup(m));
  });
  m.put([-10.3, 0, 1.6], -0.35, 1, () => {
    book(m, 4.6, 0.8, 3.4, 0x5a3494);
    m.put([0.1, 0.8, 0], 0.5, 1, () => spectacles(m));
  });
  // Pencils, an eraser and spare game pieces.
  m.put([9.9, 0, 2.7], 1.15, 1, () => pencil(m, 5.2, 0xe8a51c));
  m.put([11, 0, 1.7], 1.42, 1, () => pencil(m, 4.6, 0xc92f3d));
  m.put([-8.3, 0.1, 5.1], 0.5, 1, () => pencil(m, 2.6, 0x1f8f86));
  m.put([10.8, 0, -3.4], -0.4, 1, () => pocketWatch(m));
  m.put([6.3, 0, -9.2], 0, 1, () => inkwell(m));
  m.put([-3.6, 0, -9.6], 0, 1, () => {
    // A jar of marbles.
    const r = dice(9);
    const colors = [0xe0263a, 0x2474e8, 0x1fa85a, 0xf2ae1c, 0xb14cf0, 0x12a8a0];
    for (let i = 0; i < 9; i++) m.add(new THREE.SphereGeometry(0.38, 24, 16), colors[i % 6], { at: [r(-2.4, 2.6), 0.38, r(-1, 0.9)], roughness: 0.05, paint: (c, x, y, z) => void c.lerp(new THREE.Color(0xffffff), 0.75 * THREE.MathUtils.smoothstep(Math.sin((x + y * 1.4 + Math.sin(z * 9) * 0.1) * 9), 0.5, 0.8)) });
  });
  const face = new THREE.Color(0xffffff);
  for (const [x, z, a, c] of [[7.2, 4.9, 0.3, 0xc8233a], [6.9, -6.1, 0.9, 0x2358b8], [-7.1, -7.7, 0.4, 0x1c8a4e], [7.9, 4.2, 1.1, 0xf2ae1c]]) {
    // Casino-style counters.
    m.add(new THREE.CylinderGeometry(0.5, 0.5, 0.16, 32, 1), c, { at: [x, 0.2, z], rot: [0, a, 0], roughness: 0.35, paint: (k, px, _y, pz) => void (Math.hypot(px, pz) > 0.36 && Math.sin(Math.atan2(pz, px) * 6) > 0.2 && k.copy(face)) });
    m.rough(new THREE.TorusGeometry(0.3, 0.02, 8, 30), 0xffffff, { at: [x, 0.285, z], rot: [Math.PI / 2, 0, 0] });
  }
}

function teacup(m: Stage): void {
  const lathe = (pts: [number, number][]) => new THREE.LatheGeometry(new THREE.SplineCurve(pts.map(([x, y]) => new THREE.Vector2(x, y))).getPoints(36), 48);
  const band = new THREE.Color(0x2f6fc4);
  const china = (at: number) => (c: THREE.Color, x: number, y: number, z: number) => void (Math.abs(y - at + Math.sin(Math.atan2(z, x) * 10) * 0.04) < 0.05 && c.copy(band));
  m.rough(lathe([[0.01, 0.03], [0.9, 0.05], [1.45, 0.22], [1.52, 0.26], [1.4, 0.24], [0.9, 0.12], [0.01, 0.1]]), 0xf3efe6, { ...gloss, paint: (c, x, _y, z) => void (Math.abs(Math.hypot(x, z) - 1.28) < 0.05 && c.copy(band)) });
  m.rough(lathe([[0.01, 0.12], [0.42, 0.12], [0.45, 0.2], [0.8, 0.5], [0.98, 1.0], [1.03, 1.25], [0.98, 1.25], [0.9, 0.95], [0.7, 0.55], [0.01, 0.4]]), 0xf3efe6, { ...gloss, paint: china(0.85) });
  m.rough(new THREE.CylinderGeometry(0.93, 0.93, 0.02, 40), 0xa8521c, { at: [0, 1.06, 0], roughness: 0.05 });
  m.tube([[0.88, 1.02, 0], [1.35, 1.12, 0], [1.5, 0.8, 0], [1.2, 0.5, 0], [0.8, 0.5, 0]], 0.085, 0xf3efe6, gloss, 12, 30);
}

function spectacles(m: Stage): void {
  for (const s of [-1, 1]) {
    m.add(new THREE.TorusGeometry(0.62, 0.06, 12, 40), GOLD, { at: [s * 0.82, 0.12, 0.4], rot: [Math.PI / 2, 0, 0], ...gilt });
    m.rough(new THREE.CylinderGeometry(0.6, 0.6, 0.03, 36), 0xbfe0ea, { at: [s * 0.82, 0.12, 0.4], roughness: 0.03 });
    m.tube([[s * 1.42, 0.12, 0.35], [s * 1.46, 0.15, -0.8], [s * 1.1, 0.12, -1.35]], 0.05, GOLD, gilt);
  }
  m.tube([[-0.24, 0.14, 0.4], [0, 0.26, 0.3], [0.24, 0.14, 0.4]], 0.05, GOLD, gilt);
}

function pocketWatch(m: Stage): void {
  m.add(new THREE.CylinderGeometry(1.75, 1.6, 0.42, 48), GOLD, { at: [0, 0.21, 0], ...gilt });
  m.add(new THREE.TorusGeometry(1.62, 0.13, 14, 64), 0xd99224, { at: [0, 0.42, 0], rot: [Math.PI / 2, 0, 0], ...gilt });
  m.rough(new THREE.CylinderGeometry(1.52, 1.52, 0.04, 48), 0xf6edd8, { at: [0, 0.43, 0], roughness: 0.25 });
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    m.rough(new THREE.BoxGeometry(i % 3 ? 0.06 : 0.12, 0.03, i % 3 ? 0.2 : 0.34), 0x2a2140, { at: [Math.sin(a) * 1.25, 0.46, Math.cos(a) * 1.25], rot: [0, a, 0] });
  }
  for (const [a, len, w] of [[0.9, 0.75, 0.1], [2.75, 1.1, 0.07]]) m.rough(new THREE.BoxGeometry(w, 0.03, len), 0x23407a, { at: [Math.sin(a) * len * 0.42, 0.485, Math.cos(a) * len * 0.42], rot: [0, a, 0], ...gloss });
  m.add(new THREE.SphereGeometry(0.1, 16, 12), GOLD, { at: [0, 0.5, 0], ...gilt });
  m.add(new THREE.CylinderGeometry(0.22, 0.22, 0.4, 24), GOLD, { at: [0, 0.24, -1.88], rot: [Math.PI / 2, 0, 0], ...gilt });
  m.add(new THREE.TorusGeometry(0.36, 0.06, 10, 30), GOLD, { at: [0, 0.2, -2.35], rot: [Math.PI / 2, 0, 0], ...gilt });
  for (let i = 0; i < 16; i++) {
    const t = i / 15;
    m.rough(new THREE.TorusGeometry(0.17, 0.045, 8, 18), GOLD, { at: [t * 2.6 + Math.sin(t * 7) * 0.4, 0.14, -2.8 - Math.sin(t * 4.4) * 1.3], rot: [i % 2 ? Math.PI / 2 : 0.5, t * 5, 0], ...gilt });
  }
}

function inkwell(m: Stage): void {
  m.add(new THREE.CylinderGeometry(0.95, 1.15, 1.1, 40), 0x1c2f66, { at: [0, 0.55, 0], roughness: 0.06 });
  m.add(new THREE.CylinderGeometry(0.42, 0.5, 0.35, 32), 0x1c2f66, { at: [0, 1.25, 0], roughness: 0.06 });
  m.add(new THREE.TorusGeometry(0.45, 0.09, 12, 36), GOLD, { at: [0, 1.42, 0], rot: [Math.PI / 2, 0, 0], ...gilt });
  // Quill: a feather made of barbs along a curved shaft.
  const shaft: [number, number, number][] = [[0, 0.7, 0], [0.5, 2.4, -0.2], [1.6, 4.2, -0.5]];
  m.tube(shaft, 0.05, 0xf6efe0);
  const curve = new THREE.CatmullRomCurve3(shaft.map((p) => new THREE.Vector3(...p)));
  for (let i = 0; i < 34; i++) {
    const t = 0.4 + (i / 34) * 0.6;
    const p = curve.getPoint(t);
    const w = Math.sin(((t - 0.4) / 0.62) * Math.PI) * 0.55 + 0.12;
    for (const s of [-1, 1]) m.rough(new THREE.SphereGeometry(0.5, 8, 6), i % 9 === 4 ? 0x8fb6dc : 0xeef3fb, { at: [p.x + s * w * 0.42, p.y + 0.12, p.z], scale: [w, 0.05, 0.08], rot: [0, 0, s * 0.75 - 0.35] });
  }
}

/** The game box: walnut frame, brass corners, felt top at y = 0. */
function gameBox(m: Stage): void {
  const [w, d] = [COLS * DX, ROWS * DZ];
  m.add(new THREE.BoxGeometry(w + 0.7, 0.9, d + 0.7), 0x177048, { at: [0, -0.45, 0], finish: 'fabric' });
  for (const s of [-1, 1]) {
    m.add(new THREE.BoxGeometry(w + 1.4, 0.95, 0.36), 0x8a4a26, { at: [0, -0.45, s * (d / 2 + 0.52)], finish: 'wood', roughness: 0.35 });
    m.add(new THREE.BoxGeometry(0.36, 0.95, d + 1.4), 0x8a4a26, { at: [s * (w / 2 + 0.52), -0.45, 0], finish: 'wood', roughness: 0.35 });
    m.rough(new THREE.BoxGeometry(w + 0.9, 0.02, 0.05), GOLD, { at: [0, 0.028, s * (d / 2 + 0.52)], ...gilt });
    m.rough(new THREE.BoxGeometry(0.05, 0.02, d + 0.9), GOLD, { at: [s * (w / 2 + 0.52), 0.028, 0], ...gilt });
    for (const z of [-1, 1]) {
      m.add(new THREE.BoxGeometry(0.62, 1.0, 0.62), GOLD, { at: [s * (w / 2 + 0.46), -0.45, z * (d / 2 + 0.46)], ...gilt });
      m.add(new THREE.SphereGeometry(0.13, 20, 14), 0xe0263a, { at: [s * (w / 2 + 0.46), 0.05, z * (d / 2 + 0.46)], scale: [1, 0.6, 1], roughness: 0.05, glow: 0.3 });
    }
  }
  // Sunken places for the cards, stitched in a lighter thread.
  for (let c = 0; c < COLS; c++) for (let r = 0; r < ROWS; r++) m.rough(new THREE.BoxGeometry(CARD_W + 0.1, 0.012, CARD_D + 0.1), 0x0f5637, { at: [(c - (COLS - 1) / 2) * DX, 0.002, (r - (ROWS - 1) / 2) * DZ], finish: 'fabric' });
  // Front plaque.
  m.add(new THREE.BoxGeometry(1.5, 0.5, 0.06), GOLD, { at: [0, -0.45, d / 2 + 0.72], ...gilt });
  m.add(starSolid(0.17, 0.03), 0x43208f, { at: [0, -0.45, d / 2 + 0.76], ...gloss });
}

/**
 * Cards lie face down on the table. Take turns flipping two: a pair is yours
 * and you go again, a miss passes the turn. Most pairs when the table is clear wins.
 */
class MemoryMatch extends Minigame {
  readonly timeLimit = 90;
  private cards: Card[] = [];
  private phase: Phase = 'pick';
  private timer = 0;
  private turn = 0;
  private picks: Card[] = [];
  private cursor = { col: 1, row: 1 };
  private cursorMesh = new THREE.Group();
  private cursorMat!: THREE.MeshStandardMaterial;
  private motes!: Motes;
  private board!: HTMLDivElement;
  private callout!: HTMLDivElement;
  /** CPU's planned card and when it may next step the cursor. */
  private target: Card | null = null;
  private stepAt = 0;

  protected setup(): void {
    light(this.scene, { sky: [0x4a3350, 0xd89a68], clouds: 0, sun: 0xffdca8, sunPower: 3.1, from: [7, 12, 3], fill: [0xffe2c0, 0x7a4a38, 0.55], reach: 17 });
    const desk = buildSet('memory:desk', deskSet);
    desk.position.y = -1.1;
    this.scene.add(desk, buildSet('memory:box', gameBox));
    glowLight(this.scene, [-6, 6, -7], 0xffb468, 60, 20);
    this.motes = new Motes(this.scene, 40, 0xffdc9a, { min: [-11, 0, -9], max: [11, 7, 5] }, 0.12, 0.025);

    // Eight pairs, shuffled with the shared rng so every peer deals the same table.
    const deck: number[] = [];
    for (let i = 0; i < (COLS * ROWS) / 2; i++) deck.push(i, i);
    for (let i = deck.length - 1; i > 0; i--) {
      const j = this.game.rng.int(0, i);
      [deck[i], deck[j]] = [deck[j], deck[i]];
    }
    deck.forEach((symbol, idx) => {
      const col = idx % COLS;
      const row = Math.floor(idx / COLS);
      const pivot = new THREE.Group();
      const face = symbolMesh(symbol);
      pivot.add(cardBody(symbol));
      pivot.add(face);
      const home = new THREE.Vector3((col - (COLS - 1) / 2) * DX, 0.06, (row - (ROWS - 1) / 2) * DZ);
      pivot.position.copy(home);
      pivot.rotation.z = Math.PI;
      this.scene.add(pivot);
      this.cards.push({ idx, symbol, col, row, pivot, face, flip: 0, up: false, matched: false, owner: null, home });
    });

    this.cursorMat = toon(Palette.coral, { roughness: 0.2 });
    // A glowing frame hugging the card, with a bobbing pointer above it.
    const frame = new THREE.Mesh(hoop(CARD_W + 0.22, CARD_D + 0.22, 0.065), this.cursorMat);
    frame.position.y = 0.12;
    const pointer = new THREE.Mesh(arrowGeometry(0.34), this.cursorMat);
    pointer.rotation.set(-0.5, 0, Math.PI, 'YXZ');
    pointer.position.set(0, 1.35, 0.2);
    for (const c of [frame, pointer]) c.castShadow = true;
    this.cursorMesh.add(frame, pointer);
    this.scene.add(this.cursorMesh);

    const n = this.players.length;
    this.players.forEach((p, i) => {
      p.character.position.set((i - (n - 1) / 2) * 2.6, -1, LINE_Z);
      p.character.rotation.y = Math.PI;
      p.data.pairs = 0;
      p.data.mem = new Map<number, number>();
    });

    this.camera.position.set(0, 15, 10);
    this.camera.lookAt(0, 0, 0.7);
    this.board = scorePanel(this.overlay);
    this.callout = document.createElement('div');
    this.callout.className = 'mg-callout';
    this.overlay.appendChild(this.callout);
    this.turn = this.game.rng.int(0, n - 1);
    this.startTurn();
  }

  private get current(): MinigamePlayer {
    return this.players[this.turn];
  }

  private cardAt(col: number, row: number): Card {
    return this.cards[row * COLS + col];
  }

  private open(): Card[] {
    return this.cards.filter((c) => !c.matched && !c.up);
  }

  private startTurn(): void {
    this.phase = 'pick';
    this.timer = 0;
    this.picks = [];
    this.target = null;
    this.stepAt = 0.55;
    const p = this.current;
    this.cursorMat.color.setHex(p.character.def.colors.accent);
    this.cursorMat.emissive.setHex(p.character.def.colors.accent).multiplyScalar(0.55);
    for (const q of this.players) {
      q.character.pose = q === p ? 'wave' : 'idle';
      q.character.setExpression(q === p ? 'determined' : 'neutral');
    }
    this.callout.textContent = `${p.character.def.name}'s turn!`;
    this.renderScore();
  }

  private renderScore(): void {
    this.board.innerHTML = this.players
      .map((p) => {
        const c = css(p.character.def.colors.accent);
        const on = p === this.current ? 'text-decoration:underline;' : 'opacity:.75;';
        return `<span style="color:${c};${on}">${p.character.def.name} ${p.data.pairs as number}</span>`;
      })
      .join('');
  }

  /** CPUs glimpse every flipped card; some stick, and a few old ones fade. */
  private remember(card: Card): void {
    const rng = this.game.rng;
    for (const p of this.players) {
      if (p.controller) continue;
      const mem = p.data.mem as Map<number, number>;
      for (const k of [...mem.keys()]) if (rng.next() < 0.04) mem.delete(k);
      if (rng.next() < 0.5 + (p.seat % 2) * 0.15) mem.set(card.idx, card.symbol);
    }
  }

  /** What a CPU flips next, from what it remembers. */
  private choose(p: MinigamePlayer): Card {
    const rng = this.game.rng;
    const mem = p.data.mem as Map<number, number>;
    const open = this.open();
    const known = open.filter((c) => mem.get(c.idx) === c.symbol);
    const unknown = open.filter((c) => !mem.has(c.idx));
    const fresh = () => rng.pick(unknown.length ? unknown : open);
    if (rng.next() < 0.05) return rng.pick(open);
    if (this.picks.length === 0) {
      for (const a of known) {
        const b = known.find((c) => c !== a && c.symbol === a.symbol);
        if (b) return a;
      }
      return fresh();
    }
    const first = this.picks[0];
    return known.find((c) => c.symbol === first.symbol) ?? fresh();
  }

  private flip(card: Card): void {
    card.up = true;
    this.picks.push(card);
    this.game.audio.note('bell', NOTES[card.symbol], 0.25, 0.25);
    this.game.audio.play('select');
    this.remember(card);
    this.timer = 0;
    if (this.picks.length === 2) {
      this.phase = 'show';
      this.callout.textContent = this.picks[0].symbol === card.symbol ? 'A match!' : 'No match...';
    } else this.stepAt = this.timer + 0.4;
  }

  private tryFlip(): void {
    const card = this.cardAt(this.cursor.col, this.cursor.row);
    if (card.matched || card.up) {
      this.game.audio.play('back');
      return;
    }
    this.flip(card);
  }

  play(dt: number): void {
    this.timer += dt;
    const p = this.current;
    if (this.phase === 'pick') {
      if (p.controller) {
        const d = dirPressed(p);
        if (d) {
          if (d === 'left') this.cursor.col = Math.max(0, this.cursor.col - 1);
          if (d === 'right') this.cursor.col = Math.min(COLS - 1, this.cursor.col + 1);
          if (d === 'up') this.cursor.row = Math.max(0, this.cursor.row - 1);
          if (d === 'down') this.cursor.row = Math.min(ROWS - 1, this.cursor.row + 1);
          this.game.audio.note('pluck', 'G5', 0.05, 0.1);
        }
        if (p.controller.pressed('a')) this.tryFlip();
        else if (this.timer > PICK_TIME) {
          // Too slow: flip whatever is under the cursor, or the nearest open card.
          const here = this.cardAt(this.cursor.col, this.cursor.row);
          const open = this.open();
          const pick = !here.matched && !here.up ? here : open.reduce((a, b) => (dist(b, this.cursor) < dist(a, this.cursor) ? b : a));
          this.cursor = { col: pick.col, row: pick.row };
          this.flip(pick);
        }
      } else if (this.timer >= this.stepAt) {
        this.target ??= this.choose(p);
        const t = this.target;
        this.stepAt = this.timer + CPU_STEP;
        if (this.cursor.col !== t.col) this.cursor.col += Math.sign(t.col - this.cursor.col);
        else if (this.cursor.row !== t.row) this.cursor.row += Math.sign(t.row - this.cursor.row);
        else {
          this.target = null;
          this.flip(t);
          this.stepAt = this.timer + 0.45;
          return;
        }
        this.game.audio.note('pluck', 'G5', 0.05, 0.08);
      }
      return;
    }

    if (this.phase === 'show') {
      if (this.timer < SHOW_TIME) return;
      const [a, b] = this.picks;
      if (a.symbol === b.symbol) {
        for (const c of this.picks) {
          c.matched = true;
          c.owner = p;
        }
        p.data.pairs = (p.data.pairs as number) + 1;
        p.character.pose = 'cheer';
        p.character.setExpression('happy');
        this.game.audio.play('coin');
        // Everybody now knows those two are gone.
        for (const q of this.players) for (const c of this.picks) (q.data.mem as Map<number, number>).delete(c.idx);
      } else {
        for (const c of this.picks) c.up = false;
        p.character.pose = 'sulk';
        p.character.setExpression('sad');
        this.game.audio.play('back');
      }
      this.phase = 'pause';
      this.timer = 0;
      this.renderScore();
      return;
    }

    if (this.timer < 0.6) return;
    if (this.cards.every((c) => c.matched)) {
      this.finish(this.players.filter((q) => topScorers(this.players, (x) => x.data.pairs as number, 0).includes(q.seat)));
      return;
    }
    // A pair earns another go; a miss passes the turn.
    const [a, b] = this.picks;
    if (a.symbol !== b.symbol) this.turn = (this.turn + 1) % this.players.length;
    this.startTurn();
  }

  animate(dt: number): void {
    super.animate(dt);
    this.motes.update(dt);
    const k = Math.min(1, dt * 9);
    for (const c of this.cards) {
      c.flip += ((c.up || c.matched ? 1 : 0) - c.flip) * k;
      c.pivot.rotation.z = (1 - c.flip) * Math.PI;
      c.face.rotation.y = c.flip > 0.95 ? c.face.rotation.y + dt * 1.5 : 0;
      if (c.matched && c.owner && this.phase !== 'show') {
        // Won pairs fly off to their owner and shrink away.
        const to = c.owner.character.position.clone().add(new THREE.Vector3(0, 1.6, 0));
        c.pivot.position.lerp(to, Math.min(1, dt * 4));
        c.pivot.scale.multiplyScalar(Math.max(0, 1 - dt * 3));
        if (c.pivot.scale.x < 0.05) c.pivot.visible = false;
      } else {
        c.pivot.position.y = c.home.y + Math.sin(c.flip * Math.PI) * 0.7;
      }
    }
    const card = this.cardAt(this.cursor.col, this.cursor.row);
    const want = new THREE.Vector3(card.home.x, 0.1 + Math.abs(Math.sin(this.t * 4)) * 0.08, card.home.z);
    this.cursorMesh.position.lerp(want, Math.min(1, dt * 18));
    this.cursorMesh.visible = this.phase === 'pick' && !this.winners;
    // The player whose turn it is steps up to the table.
    for (const p of this.players) {
      const z = p === this.current && !this.winners ? LINE_Z - 0.6 : LINE_Z;
      p.character.position.z += (z - p.character.position.z) * Math.min(1, dt * 6);
    }
  }

  protected finish(winners: MinigamePlayer[]): void {
    this.callout.textContent = '';
    super.finish(winners);
  }

  protected standing(p: MinigamePlayer): number | number[] {
    return p.data.pairs as number;
  }

  timeout(): number[] {
    this.callout.textContent = '';
    return topScorers(this.players, (p) => p.data.pairs as number, 0);
  }
}

function dist(c: Card, at: { col: number; row: number }): number {
  return Math.abs(c.col - at.col) + Math.abs(c.row - at.row);
}

export const memoryMatch: MinigameDef = {
  id: 'memorymatch',
  name: 'Memory Match',
  kind: 'ffa',
  duel: true,
  song: memoryTheme,
  rules: 'Take turns flipping two cards. Find a pair and it is yours, and you go again! Miss, and the next player is up. Most pairs when the table is clear wins!',
  controls: 'Stick / d-pad: move the cursor · A: flip a card',
  create: () => new MemoryMatch(),
};
