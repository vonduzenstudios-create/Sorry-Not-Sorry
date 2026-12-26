import * as THREE from 'three';
import type { Song } from '../audio/sequencer';
import type { Rng } from '../core/rng';
import { css } from '../render/palette';
import { bevelBox, bevelCylinder } from '../render/refine';
import type { V3 } from '../render/sculpt';
import { toon } from '../render/toon';
import { dirPressed, scorePanel, type Dir } from './common';
import { barrel, brass, BRASS, buildSet, crate, dice, glowLight, hoop, iron, IRON, light, Motes, rich, type Stage } from './stagecraft';
import { Minigame, type MinigameDef, type MinigamePlayer } from './types';

const ROWS = 5;
const COLS = 5;
const TILE = 1.1;
const GRID_X = 5;
const NEEDED = 3;
const FLOW_TIME = 0.9;
const COPPER = 0xd07a42;
const WATER = 0x18a0f4;

/** Openings as bits, clockwise from the top of the screen. */
const UP = 1;
const RIGHT = 2;
const DOWN = 4;
const LEFT = 8;
const STEP: Record<number, [number, number]> = { [UP]: [-1, 0], [RIGHT]: [0, 1], [DOWN]: [1, 0], [LEFT]: [0, -1] };
const BITS = [UP, RIGHT, DOWN, LEFT];
const DIR_BIT: Record<Dir, number> = { up: UP, right: RIGHT, down: DOWN, left: LEFT };

/** Turns a pipe a quarter clockwise, `n` times. */
const rot = (m: number, n = 1): number => {
  for (let i = 0; i < ((n % 4) + 4) % 4; i++) m = ((m << 1) | (m >> 3)) & 15;
  return m;
};
const opposite = (b: number) => rot(b, 2);

const repeat = (bar: string, n: number) => Array(n).fill(bar).join(' ');

/** Pipe Puzzle: bubbly plumbing shuffle in C with bells and a walking bass. */
const pipeTheme: Song = {
  name: 'Pipe Puzzle',
  bpm: 124,
  stepsPerBeat: 4,
  tracks: [
    {
      instrument: 'bell',
      volume: 0.2,
      pattern: [
        'C5 . E5 G5 . . E5 . F5 . A5 . G5 . . .',
        'E5 . G5 C6 . . B5 . A5 . G5 . E5 . . .',
        'F5 . A5 C6 . . A5 . G5 . E5 . C5 . D5 .',
        'E5 . D5 . C5 . G4 . C5 - - - . . . .',
      ].join(' '),
    },
    {
      instrument: 'bass',
      volume: 0.4,
      pattern: [
        'C3 . E3 . G3 . E3 . F2 . A2 . C3 . A2 .',
        'C3 . E3 . G3 . E3 . A2 . C3 . E3 . C3 .',
        'F2 . A2 . C3 . A2 . G2 . B2 . D3 . B2 .',
        'C3 . G2 . A2 . B2 . C3 . . . G2 . . .',
      ].join(' '),
    },
    { instrument: 'pluck', volume: 0.14, pattern: repeat('. . G4 . . . G4 . . . A4 . . . A4 .', 2) + ' ' + repeat('. . A4 . . . A4 . . . B4 . . . G4 .', 2) },
    { instrument: 'kick', volume: 0.5, pattern: repeat('x . . . . . x . x . . . . . . .', 4) },
    { instrument: 'snare', volume: 0.18, pattern: repeat('. . . . x . . . . . . . x . . .', 4) },
    { instrument: 'hat', volume: 0.08, pattern: repeat('. . x . . . x . . . x . . . x x', 4) },
  ],
};

interface Puzzle {
  /** Starting openings per cell (scrambled). */
  start: number[][];
  /** The intended route and the openings each cell needs on it. */
  path: { r: number; c: number; mask: number }[];
}

interface Tile {
  group: THREE.Group;
  mat: THREE.MeshStandardMaterial;
  mask: number;
  turns: number;
}

interface Team {
  puzzle: number;
  solved: number;
  tiles: Tile[][];
  /** Seconds left of water rushing to the tank after a solve. */
  flowing: number;
  filled: number;
  water: THREE.Mesh;
  x: number;
}

interface Cursor {
  r: number;
  c: number;
  mesh: THREE.Group;
  /** CPU: seconds until its next move or turn. */
  wait: number;
}

/** A winding route from the top-left inlet to the bottom-right outlet. */
function makePath(rng: Rng): [number, number][] {
  let best: [number, number][] = [];
  for (let tries = 0; tries < 40; tries++) {
    const seen = new Set<number>();
    const path: [number, number][] = [];
    let budget = 3000;
    const dfs = (r: number, c: number): boolean => {
      if (--budget < 0) return false;
      seen.add(r * COLS + c);
      path.push([r, c]);
      if (r === ROWS - 1 && c === COLS - 1) return true;
      const order = [...BITS];
      for (let i = order.length - 1; i > 0; i--) {
        const j = rng.int(0, i);
        [order[i], order[j]] = [order[j], order[i]];
      }
      for (const b of order) {
        const [dr, dc] = STEP[b];
        const nr = r + dr;
        const nc = c + dc;
        if (nr < 0 || nc < 0 || nr >= ROWS || nc >= COLS || seen.has(nr * COLS + nc)) continue;
        if (dfs(nr, nc)) return true;
      }
      path.pop();
      return false;
    };
    if (!dfs(0, 0)) continue;
    best = path;
    if (path.length >= 9 && path.length <= 15) break;
  }
  return best;
}

function makePuzzle(rng: Rng): Puzzle {
  const route = makePath(rng);
  const toward = (a: [number, number], b: [number, number]) => BITS.find((bit) => a[0] + STEP[bit][0] === b[0] && a[1] + STEP[bit][1] === b[1])!;
  const path = route.map((cell, i) => {
    const into = i === 0 ? LEFT : toward(cell, route[i - 1]);
    const out = i === route.length - 1 ? RIGHT : toward(cell, route[i + 1]);
    return { r: cell[0], c: cell[1], mask: into | out };
  });
  const start: number[][] = [];
  for (let r = 0; r < ROWS; r++) {
    start.push([]);
    for (let c = 0; c < COLS; c++) start[r].push(rot(rng.next() < 0.6 ? UP | RIGHT : UP | DOWN, rng.int(0, 3)));
  }
  for (const p of path) start[p.r][p.c] = rot(p.mask, rng.int(0, 3));
  // Never hand out a puzzle that's already solved.
  if (flowFrom(start).done) start[0][0] = rot(start[0][0]);
  return { start, path };
}

/** Follows the water from the inlet: the cells it fills and whether it reaches the outlet. */
function flowFrom(masks: number[][]): { cells: [number, number][]; done: boolean } {
  const cells: [number, number][] = [];
  let r = 0;
  let c = 0;
  let from = LEFT;
  while (cells.length <= ROWS * COLS) {
    if (r < 0 || c < 0 || r >= ROWS || c >= COLS) return { cells, done: r === ROWS - 1 && c === COLS && from === LEFT };
    const m = masks[r][c];
    if (!(m & from)) break;
    cells.push([r, c]);
    const out = m & ~from;
    const [dr, dc] = STEP[out];
    r += dr;
    c += dc;
    from = opposite(out);
  }
  return { cells, done: false };
}

const copper = { metalness: 0.6, roughness: 0.28 } as const;

/** Copper when dry; when wet the whole pipe glows with water. */
function fillPipe(mat: THREE.MeshStandardMaterial, wet: boolean): void {
  mat.color.setHex(wet ? WATER : COPPER);
  mat.emissive.setHex(wet ? 0x0a5cc0 : 0x000000);
  mat.metalness = wet ? 0 : copper.metalness;
  mat.roughness = wet ? 0.08 : copper.roughness;
}

const PIPE_Y = 0.3;

/** The water-carrying part of a piece: up-down, or bending from up to right. */
function tubeModel(m: Stage, bend: boolean): void {
  if (bend) m.rough(new THREE.TorusGeometry(TILE / 2, 0.155, 18, 28, Math.PI / 2), 0xffffff, { at: [TILE / 2, PIPE_Y, -TILE / 2], rot: [Math.PI / 2, 0, Math.PI / 2], roughness: 0.2 });
  else m.rough(new THREE.CylinderGeometry(0.155, 0.155, TILE - 0.02, 28, 1), 0xffffff, { at: [0, PIPE_Y, 0], rot: [Math.PI / 2, 0, 0], roughness: 0.2 });
}

/** Enamel plate on a turntable, with the brass collars that hold the pipe. */
function plateModel(m: Stage, bend: boolean): void {
  m.add(new THREE.BoxGeometry(TILE * 0.95, 0.12, TILE * 0.95), 0x2a4a5e, { at: [0, 0.06, 0], roughness: 0.32 });
  m.add(new THREE.CylinderGeometry(0.42, 0.44, 0.05, 40), 0x3c6880, { at: [0, 0.125, 0], roughness: 0.28 });
  m.rough(new THREE.TorusGeometry(0.43, 0.018, 8, 40), BRASS, { at: [0, 0.145, 0], rot: [Math.PI / 2, 0, 0], ...brass });
  for (const x of [-1, 1]) for (const z of [-1, 1]) m.rough(new THREE.SphereGeometry(0.045, 12, 8), BRASS, { at: [x * 0.42, 0.125, z * 0.42], scale: [1, 0.5, 1], ...brass });
  const collar = (x: number, z: number, turn: number, w = 0.1, r = 0.205) => m.rough(bevelCylinder(r, r, w, 28, 0.02, 1), BRASS, { at: [x, PIPE_Y, z], rot: [Math.PI / 2, 0, turn], ...brass });
  collar(0, -TILE / 2 + 0.07, 0);
  if (bend) {
    collar(TILE / 2 - 0.07, 0, Math.PI / 2);
    const k = (TILE / 2) * (1 - Math.SQRT1_2);
    collar(k, -k, Math.PI / 4, 0.07, 0.185);
  } else {
    collar(0, TILE / 2 - 0.07, 0);
    collar(0, 0, 0, 0.16, 0.19);
  }
  // Saddle and wing nut.
  const [sx, sz] = bend ? [0.17, -0.17] : [0, 0];
  m.add(new THREE.BoxGeometry(0.2, 0.2, 0.2), IRON, { at: [sx, 0.19, sz], ...iron });
}

/** One team's bench: enamel tray, feed valve at the top left, tank stand at the bottom right. */
function trayModel(m: Stage, color: number): void {
  const [w, d] = [COLS * TILE, ROWS * TILE];
  m.add(new THREE.BoxGeometry(w + 0.1, 0.06, d + 0.1), 0x1a2a38, { at: [0, -0.01, 0], roughness: 0.5 });
  for (const s of [-1, 1]) {
    m.add(new THREE.BoxGeometry(w + 0.62, 0.26, 0.26), color, { at: [0, 0.1, s * (d / 2 + 0.18)], roughness: 0.18 });
    m.add(new THREE.BoxGeometry(0.26, 0.26, d + 0.62), color, { at: [s * (w / 2 + 0.18), 0.1, 0], roughness: 0.18 });
    for (const z of [-1, 1]) {
      m.add(new THREE.CylinderGeometry(0.25, 0.27, 0.36, 28), BRASS, { at: [s * (w / 2 + 0.18), 0.14, z * (d / 2 + 0.18)], ...brass });
      m.add(new THREE.SphereGeometry(0.12, 20, 14), color, { at: [s * (w / 2 + 0.18), 0.34, z * (d / 2 + 0.18)], roughness: 0.12 });
    }
    for (let i = 0; i < 7; i++) m.rough(new THREE.SphereGeometry(0.045, 12, 8), BRASS, { at: [((i + 0.5) / 7 - 0.5) * w, 0.235, s * (d / 2 + 0.18)], scale: [1, 0.6, 1], ...brass });
  }
  // Feed: a pillar valve with a spoked wheel, already full of water.
  const inZ = -((ROWS - 1) / 2) * TILE;
  const tapX = -(COLS / 2) * TILE - 0.85;
  m.add(new THREE.CylinderGeometry(0.34, 0.42, 0.14, 32), IRON, { at: [tapX, 0.07, inZ], ...iron });
  m.add(new THREE.CylinderGeometry(0.25, 0.29, 0.75, 32), color, { at: [tapX, 0.48, inZ], roughness: 0.18 });
  m.add(new THREE.SphereGeometry(0.265, 28, 18), color, { at: [tapX, 0.85, inZ], scale: [1, 0.6, 1], roughness: 0.18 });
  for (const y of [0.18, 0.8]) m.add(new THREE.TorusGeometry(0.275, 0.035, 10, 32), BRASS, { at: [tapX, y, inZ], rot: [Math.PI / 2, 0, 0], ...brass });
  m.add(new THREE.CylinderGeometry(0.05, 0.05, 0.25, 16), BRASS, { at: [tapX, 1.07, inZ], ...brass });
  m.add(new THREE.TorusGeometry(0.29, 0.045, 12, 36), 0xe03a34, { at: [tapX, 1.18, inZ], rot: [Math.PI / 2, 0, 0], roughness: 0.2 });
  for (let i = 0; i < 3; i++) m.add(new THREE.CylinderGeometry(0.026, 0.026, 0.56, 12), 0xe03a34, { at: [tapX, 1.18, inZ], rot: [Math.PI / 2, 0, (i * Math.PI) / 3], roughness: 0.2 });
  const joint = (x0: number, x1: number, z: number, c: number, wet: boolean) => {
    m.add(new THREE.CylinderGeometry(0.155, 0.155, x1 - x0, 28), c, { at: [(x0 + x1) / 2, PIPE_Y, z], rot: [0, 0, Math.PI / 2], ...(wet ? { roughness: 0.08, glow: 0.35 } : copper) });
    for (const x of [x0 + 0.05, x1 - 0.05]) m.add(new THREE.CylinderGeometry(0.215, 0.215, 0.1, 30), BRASS, { at: [x, PIPE_Y, z], rot: [0, 0, Math.PI / 2], ...brass });
  };
  joint(tapX + 0.2, -(COLS / 2) * TILE, inZ, WATER, true);
  // Tank stand, caps and fill marks: one per solved puzzle.
  const outZ = ((ROWS - 1) / 2) * TILE;
  const tankX = (COLS / 2) * TILE + 0.95;
  joint((COLS / 2) * TILE, tankX - 0.45, outZ, COPPER, false);
  m.put([tankX, 0, outZ - 0.3], 0, 1, () => {
    m.add(new THREE.CylinderGeometry(0.66, 0.74, 0.16, 40), color, { at: [0, 0.08, 0], roughness: 0.18 });
    m.add(new THREE.TorusGeometry(0.57, 0.06, 12, 44), BRASS, { at: [0, 0.18, 0], rot: [Math.PI / 2, 0, 0], ...brass });
    m.add(new THREE.TorusGeometry(0.56, 0.065, 12, 44), BRASS, { at: [0, 2.0, 0], rot: [Math.PI / 2, 0, 0], ...brass });
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + 0.78;
      m.add(new THREE.CylinderGeometry(0.035, 0.035, 1.85, 14), BRASS, { at: [Math.cos(a) * 0.59, 1.08, Math.sin(a) * 0.59], ...brass });
    }
    for (let i = 1; i <= NEEDED; i++) m.rough(new THREE.TorusGeometry(0.562, 0.018, 8, 40), i === NEEDED ? 0xffd23f : 0xffffff, { at: [0, 0.15 + (i / NEEDED) * 1.7, 0], rot: [Math.PI / 2, 0, 0], glow: 0.5 });
  });
}

/** Riveted boiler standing 3 units tall, with a firebox glowing at the bottom. */
function boiler(m: Stage, color: number): void {
  m.add(new THREE.CylinderGeometry(1.25, 1.25, 2.2, 56), color, { at: [0, 1.4, 0], ...copper });
  m.rough(new THREE.SphereGeometry(1.25, 56, 20, 0, Math.PI * 2, 0, Math.PI / 2), color, { at: [0, 2.5, 0], scale: [1, 0.55, 1], ...copper });
  m.add(new THREE.CylinderGeometry(1.36, 1.44, 0.35, 48), IRON, { at: [0, 0.17, 0], ...iron });
  for (const y of [0.5, 1.45, 2.42]) {
    m.add(new THREE.CylinderGeometry(1.29, 1.29, 0.16, 56), BRASS, { at: [0, y, 0], ...brass });
    for (let i = 0; i < 26; i++) m.rough(new THREE.SphereGeometry(0.04, 10, 8), 0xc88a2c, { at: [Math.cos(i * 0.2417) * 1.3, y, Math.sin(i * 0.2417) * 1.3], ...brass });
  }
  m.add(new THREE.CylinderGeometry(0.42, 0.42, 0.12, 36), IRON, { at: [0, 0.98, 1.25], rot: [Math.PI / 2, 0, 0], ...iron });
  m.rough(new THREE.CylinderGeometry(0.32, 0.32, 0.03, 32), 0xff7a1e, { at: [0, 0.98, 1.32], rot: [Math.PI / 2, 0, 0], glow: 2 });
  for (let i = -2; i <= 2; i++) m.add(new THREE.BoxGeometry(0.045, 0.62, 0.05), IRON, { at: [i * 0.13, 0.98, 1.35], ...iron });
  m.put([0, 1.95, 1.24], 0, 1, () => gauge(m, 0.7));
  m.add(new THREE.CylinderGeometry(0.2, 0.26, 0.5, 28), BRASS, { at: [0, 3.3, 0], ...brass });
  m.add(new THREE.SphereGeometry(0.17, 22, 16), 0xe03a34, { at: [0, 3.62, 0], roughness: 0.15 });
}

/** Round pressure dial facing +z, radius about 0.4. */
function gauge(m: Stage, needle: number): void {
  m.add(new THREE.CylinderGeometry(0.36, 0.36, 0.12, 40), BRASS, { at: [0, 0, 0.05], rot: [Math.PI / 2, 0, 0], ...brass });
  m.rough(new THREE.CylinderGeometry(0.3, 0.3, 0.02, 36), 0xfaf2e0, { at: [0, 0, 0.115], rot: [Math.PI / 2, 0, 0], roughness: 0.2 });
  for (let i = 0; i < 9; i++) {
    const a = -2.2 + (i / 8) * 4.4;
    m.rough(new THREE.BoxGeometry(0.02, 0.07, 0.01), i > 5 ? 0xe03a34 : 0x2a2a3a, { at: [Math.sin(a) * 0.24, Math.cos(a) * 0.24, 0.13], rot: [0, 0, -a] });
  }
  m.rough(new THREE.BoxGeometry(0.03, 0.24, 0.012), 0xe03a34, { at: [Math.sin(needle) * 0.09, Math.cos(needle) * 0.09, 0.14], rot: [0, 0, -needle] });
}

/** Waterworks yard: slate brick floor, boilers and a tangle of pipework along the back. */
function yardSet(m: Stage): void {
  // Herringbone brick, each one its own shade.
  m.rough(new THREE.BoxGeometry(44, 0.1, 30), 0x333a4c, { at: [0, -0.115, 0], finish: 'stone' });
  const r = dice(17);
  const tones = [0x5b6780, 0x525d75, 0x66728c, 0x4b556c, 0x5f6a7c];
  const along = bevelBox(0.85, 0.1, 0.41, 0.03, 1);
  const across = bevelBox(0.41, 0.1, 0.85, 0.03, 1);
  for (let i = -17; i <= 17; i++) {
    for (let j = -14; j <= 11; j++) {
      const flat = (((i + j) % 2) + 2) % 2 === 0;
      const x = i * 0.88;
      const z = j * 0.88;
      if (Math.abs(x) > 15.5 || z < -8.6 || z > 8) continue;
      for (const k of [-0.22, 0.22]) m.rough(flat ? along : across, tones[Math.floor(r() * 5)], { at: flat ? [x, -0.075 + r(0, 0.012), z + k] : [x + k, -0.075 + r(0, 0.012), z], finish: 'stone', roughness: 0.7 });
    }
  }
  for (const [x, z] of [[0, 1.3], [-10.8, -1.4], [10.9, 0.6]]) {
    m.add(new THREE.CylinderGeometry(0.5, 0.5, 0.07, 36), IRON, { at: [x, -0.02, z], ...iron });
    for (let i = -3; i <= 3; i++) m.rough(new THREE.BoxGeometry(0.05, 0.02, Math.sqrt(0.18 - (i * 0.115) ** 2 * 0.95) * 1.9), 0x14141c, { at: [x + i * 0.115, 0.02, z] });
  }
  for (const [x, c] of [[-6.8, 0xc4693a], [6.8, 0xc4693a], [-11.6, 0x3a7f86], [11.6, 0x3a7f86]]) m.put([x, 0, -6.9], 0, 1, () => boiler(m, c));
  // Pipe runs linking them, with flanges and valves.
  const run = (pts: V3[], rad: number, c: number) => {
    for (let i = 1; i < pts.length; i++) {
      const [a, b] = [new THREE.Vector3(...pts[i - 1]), new THREE.Vector3(...pts[i])];
      const d = b.clone().sub(a);
      const e = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize()));
      const rot: V3 = [e.x, e.y, e.z];
      m.add(new THREE.CylinderGeometry(rad, rad, d.length(), 26), c, { at: a.clone().add(b).multiplyScalar(0.5).toArray() as V3, rot, ...copper });
      m.add(new THREE.SphereGeometry(rad * 1.12, 24, 16), c, { at: pts[i], ...copper });
      for (const t of [0.14, 0.86]) m.add(new THREE.CylinderGeometry(rad * 1.4, rad * 1.4, 0.1, 28), BRASS, { at: a.clone().lerp(b, t).toArray() as V3, rot, ...brass });
    }
  };
  run([[-5.5, 1.9, -7.2], [-2.6, 1.9, -7.2], [-2.6, 0.7, -7.2], [2.6, 0.7, -7.2], [2.6, 1.9, -7.2], [5.5, 1.9, -7.2]], 0.2, 0xd07a42);
  run([[-10.3, 1.1, -7], [-8, 1.1, -7]], 0.24, 0xb8c0cc);
  run([[10.3, 1.1, -7], [8, 1.1, -7]], 0.24, 0xb8c0cc);
  for (const x of [-15, 15]) run([[x, 0, -7.5], [x, 0.5, -7.5], [x, 0.5, 7.5]], 0.3, 0x3a8f96);
  m.put([0, 1.75, -7.2], 0, 1.6, () => {
    m.add(new THREE.CylinderGeometry(0.07, 0.09, 0.62, 18), BRASS, { at: [0, -0.35, 0], ...brass });
    gauge(m, -0.6);
  });
  for (const x of [-1.6, 1.6]) {
    m.add(new THREE.TorusGeometry(0.34, 0.05, 12, 36), 0xe03a34, { at: [x, 1.12, -7.1], rot: [Math.PI / 2 - 0.3, 0, 0], roughness: 0.18 });
    for (let i = 0; i < 3; i++) m.add(new THREE.CylinderGeometry(0.03, 0.03, 0.66, 12), 0xe03a34, { at: [x, 1.12, -7.1], rot: [Math.PI / 2 - 0.3, 0, (i * Math.PI) / 3], roughness: 0.18 });
    m.add(new THREE.CylinderGeometry(0.05, 0.05, 0.4, 14), BRASS, { at: [x, 0.95, -7.14], ...brass });
  }
  // Workshop clutter.
  for (let i = 0; i < 14; i++) m.add(new THREE.TorusGeometry(0.72 - (i % 4) * 0.13, 0.065, 10, 40), i % 2 ? 0x2f9a62 : 0x278553, { at: [4.6, 0.05 + Math.floor(i / 4) * 0.11, 5.3], rot: [Math.PI / 2, 0, i], roughness: 0.35 });
  m.tube([[5.3, 0.06, 5.3], [5.9, 0.06, 4.6], [6.4, 0.06, 4.9], [6.2, 0.06, 5.5]], 0.065, 0x2f9a62, { roughness: 0.35 }, 10, 40);
  m.add(new THREE.ConeGeometry(0.11, 0.4, 20), BRASS, { at: [6.12, 0.1, 5.75], rot: [Math.PI / 2 + 0.1, 0, 0.2], ...brass });
  m.put([-9.3, 0, 5.1], 0.3, 1.2, () => barrel(m));
  m.put([-8.1, 0, 5.6], 1.3, 1.1, () => barrel(m, [0x3a6f86, 0x356479]));
  m.put([9.4, 0, 5.2], -0.25, 1.25, () => crate(m));
  m.put([7.9, 0, 5.7], 0.35, 1.05, () => crate(m, 0x9a6a3c));
  m.put([-4.2, 0, 5.1], 0.25, 1, () => toolbox(m));
  m.put([0, 0, 3.4], 0, 1, () => {
    // Spare bends stacked between the benches.
    for (const [x, z, a] of [[-0.35, 0, 0.4], [0.4, 0.3, 2.1], [0.05, 0.75, 4]]) {
      m.rough(new THREE.TorusGeometry(0.42, 0.14, 16, 28, Math.PI / 2), COPPER, { at: [x, 0.12, z], rot: [Math.PI / 2, 0, a], ...copper });
      for (const e of [0, Math.PI / 2]) m.add(new THREE.CylinderGeometry(0.18, 0.18, 0.09, 26), BRASS, { at: [x + Math.cos(a + e) * 0.42, 0.12, z + Math.sin(a + e) * 0.42], rot: [Math.PI / 2, 0, a + e], ...brass });
    }
  });
}

function toolbox(m: Stage): void {
  m.add(new THREE.BoxGeometry(1.5, 0.55, 0.75), 0xd8362e, { at: [0, 0.28, 0], roughness: 0.2, metalness: 0.2 });
  m.add(new THREE.BoxGeometry(1.54, 0.1, 0.79), 0xa8241f, { at: [0, 0.58, 0], roughness: 0.2, metalness: 0.2 });
  m.tube([[-0.4, 0.6, 0], [-0.36, 0.86, 0], [0.36, 0.86, 0], [0.4, 0.6, 0]], 0.045, 0xd8dee8, { metalness: 0.8, roughness: 0.2 });
  // Wrench on the ground beside it.
  m.put([0.2, 0.05, 1], 0.5, 1, () => {
    m.add(new THREE.BoxGeometry(1.1, 0.09, 0.16), 0xc4ccd8, { finish: 'metal' });
    m.add(new THREE.TorusGeometry(0.17, 0.07, 10, 28, 4.6), 0xc4ccd8, { at: [0.68, 0, 0], rot: [Math.PI / 2, 0, 0.85], finish: 'metal' });
    m.add(new THREE.TorusGeometry(0.13, 0.06, 10, 28), 0xc4ccd8, { at: [-0.62, 0, 0], rot: [Math.PI / 2, 0, 0], finish: 'metal' });
  });
}

/**
 * 2 vs 2 plumbing race. Both teams get the same scrambled pipe grid: turn the
 * pieces to run water from the tap to your tank. Fill it three times first to win.
 */
class PipePuzzle extends Minigame {
  readonly timeLimit = 75;
  private puzzles: Puzzle[] = [];
  private teams: Team[] = [];
  /** Pieces of a solved board on their way out. */
  private leaving: THREE.Group[] = [];
  private cursors = new Map<MinigamePlayer, Cursor>();
  private teamColors: number[] = [];
  private bubbles: Motes[] = [];
  private board!: HTMLDivElement;

  private cellPos(team: Team, r: number, c: number): THREE.Vector3 {
    return new THREE.Vector3(team.x + (c - (COLS - 1) / 2) * TILE, 0, (r - (ROWS - 1) / 2) * TILE);
  }

  protected setup(): void {
    light(this.scene, { sky: [0x3a5a8c, 0xffd2a0], clouds: 0.6, sun: 0xffe0b4, sunPower: 3.1, from: [6, 13, 5], fill: [0xc8dcff, 0x8a7a90, 0.55], reach: 16 });
    this.scene.add(buildSet('pipe:yard', yardSet));
    glowLight(this.scene, [-7, 2.2, -5.6], 0xff8a3c, 14, 7);
    glowLight(this.scene, [7, 2.2, -5.6], 0xff8a3c, 14, 7);
    this.teamColors = [0, 1].map((t) => this.players.find((p) => p.team === t)!.character.def.colors.accent);

    for (const t of [0, 1]) {
      const x = (t === 0 ? -1 : 1) * GRID_X;
      const color = rich(this.teamColors[t]);
      const tray = buildSet(`pipe:tray:${color}`, (m) => trayModel(m, color));
      tray.position.x = x;
      // Glass storage tank at the bottom-right outlet.
      const at = new THREE.Vector3(x + (COLS / 2) * TILE + 0.95, 0, ((ROWS - 1) / 2) * TILE - 0.3);
      const glass = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 1.85, 48, 1, true), toon(0xd8f2ff, { transparent: true, opacity: 0.24, roughness: 0.04 }));
      glass.position.copy(at).setY(1.08);
      const water = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 1, 40), toon(WATER, { transparent: true, opacity: 0.88, roughness: 0.05, emissive: 0x0a4a90 }));
      water.position.copy(at).setY(0.15);
      water.scale.y = 0.001;
      this.scene.add(tray, water, glass);
      const bubbles = new Motes(this.scene, 12, 0xd8f6ff, { min: [at.x - 0.25, 0.2, at.z - 0.25], max: [at.x + 0.25, 1.9, at.z + 0.25] }, 0.5, 0.03, false);
      this.teams.push({ puzzle: 0, solved: 0, tiles: [], flowing: 0, filled: 0, water, x });
      this.bubbles.push(bubbles);
    }

    for (const t of [0, 1]) {
      const team = this.teams[t];
      this.loadPuzzle(team);
      this.players
        .filter((p) => p.team === t)
        .forEach((p, i) => {
          p.character.position.set(team.x + (i === 0 ? -1.2 : 1.2), 0, -((ROWS + 1) / 2) * TILE - 0.6);
          p.character.rotation.y = 0;
          const mesh = new THREE.Group();
          const s = TILE * (i === 0 ? 1.02 : 0.86);
          const accent = p.character.def.colors.accent;
          const mat = toon(accent, { roughness: 0.2 });
          mat.emissive.setHex(accent).multiplyScalar(0.55);
          const frame = new THREE.Mesh(hoop(s, s, 0.05), mat);
          frame.castShadow = true;
          frame.position.y = i === 0 ? 0.12 : 0.17;
          mesh.add(frame);
          this.scene.add(mesh);
          const cur: Cursor = { r: i === 0 ? 0 : ROWS - 1, c: i === 0 ? 0 : COLS - 1, mesh, wait: 0.4 };
          this.cursors.set(p, cur);
          this.placeCursor(p, cur);
        });
    }

    this.camera.position.set(0, 15, 8.5);
    this.camera.lookAt(0, 0, 0.4);
    this.board = scorePanel(this.overlay);
    this.renderScore();
  }

  private puzzleFor(k: number): Puzzle {
    while (this.puzzles.length <= k) this.puzzles.push(makePuzzle(this.game.rng));
    return this.puzzles[k];
  }

  private loadPuzzle(team: Team): void {
    // The solved board's pieces shrink away and the new ones pop up in a wave from the tap.
    const fresh = team.tiles.length > 0;
    for (const row of team.tiles) for (const tile of row) this.leaving.push(tile.group);
    const pz = this.puzzleFor(team.puzzle);
    team.tiles = pz.start.map((row, r) =>
      row.map((mask, c) => {
        const group = new THREE.Group();
        // Every piece is either a straight (up-down) or a bend (up-right), turned to match.
        const bend = mask !== (UP | DOWN) && mask !== (LEFT | RIGHT);
        const shape = bend ? UP | RIGHT : UP | DOWN;
        const inner = new THREE.Group();
        inner.rotation.y = -[0, 1, 2, 3].find((n) => rot(shape, n) === mask)! * (Math.PI / 2);
        const mat = toon(COPPER, { metalness: 0.6, roughness: 0.28 });
        const pipe = new THREE.Mesh(buildSet(`pipe:tube:${bend}`, (m) => tubeModel(m, bend)).geometry, mat);
        pipe.castShadow = pipe.receiveShadow = true;
        inner.add(buildSet(`pipe:plate:${bend}`, (m) => plateModel(m, bend)), pipe);
        group.add(inner);
        group.position.copy(this.cellPos(team, r, c));
        if (fresh) {
          group.scale.setScalar(0.001);
          group.userData.wait = 0.15 + (r + c) * 0.045;
        }
        this.scene.add(group);
        return { group, mat, mask, turns: 0 };
      }),
    );
    this.refreshFlow(team);
  }

  private masks(team: Team): number[][] {
    return team.tiles.map((row) => row.map((t) => t.mask));
  }

  /** Recolors the pipes the water reaches; starts the rush to the tank once it gets there. */
  private refreshFlow(team: Team): void {
    const { cells, done } = flowFrom(this.masks(team));
    const wet = new Set(cells.map(([r, c]) => r * COLS + c));
    team.tiles.forEach((row, r) => row.forEach((t, c) => fillPipe(t.mat, wet.has(r * COLS + c))));
    team.filled = cells.length;
    if (done && team.flowing <= 0) {
      team.flowing = FLOW_TIME;
      this.game.audio.play('coin');
    }
  }

  private placeCursor(p: MinigamePlayer, cur: Cursor): void {
    const team = this.teams[p.team];
    cur.mesh.position.copy(this.cellPos(team, cur.r, cur.c)).setY(0.2);
  }

  private renderScore(): void {
    this.board.innerHTML = [0, 1]
      .map((t) => `<span style="color:${css(this.teamColors[t])}">● ${'■'.repeat(this.teams[t].solved)}${'□'.repeat(NEEDED - this.teams[t].solved)}</span>`)
      .join('');
  }

  private turn(p: MinigamePlayer, cur: Cursor, n: number): void {
    const team = this.teams[p.team];
    const tile = team.tiles[cur.r][cur.c];
    tile.mask = rot(tile.mask, n);
    tile.turns += n;
    p.character.pose = 'jump';
    p.data.hop = 0.18;
    this.game.audio.note('pluck', n > 0 ? 'E5' : 'C5', 0.07, 0.22);
    this.refreshFlow(team);
  }

  private move(p: MinigamePlayer, cur: Cursor, d: Dir): void {
    const [dr, dc] = STEP[DIR_BIT[d]];
    cur.r = THREE.MathUtils.clamp(cur.r + dr, 0, ROWS - 1);
    cur.c = THREE.MathUtils.clamp(cur.c + dc, 0, COLS - 1);
    this.placeCursor(p, cur);
  }

  /** CPU: one teammate fixes the route from the tap, the other from the tank. */
  private cpu(p: MinigamePlayer, cur: Cursor, team: Team, dt: number): void {
    cur.wait -= dt;
    if (cur.wait > 0) return;
    const rng = this.game.rng;
    cur.wait = rng.range(0.24, 0.4);
    const wrong = this.puzzleFor(team.puzzle).path.filter((s) => team.tiles[s.r][s.c].mask !== s.mask);
    if (!wrong.length) return;
    const fromEnd = this.players.filter((o) => o.team === p.team).indexOf(p) === 1;
    const target = fromEnd ? wrong[wrong.length - 1] : wrong[0];
    if (cur.r !== target.r) this.move(p, cur, target.r < cur.r ? 'up' : 'down');
    else if (cur.c !== target.c) this.move(p, cur, target.c < cur.c ? 'left' : 'right');
    else {
      // Spot the shortest way round, most of the time.
      const tile = team.tiles[target.r][target.c];
      const ccw = rot(tile.mask, 3) === target.mask && rng.next() < 0.8;
      this.turn(p, cur, ccw ? -1 : 1);
      cur.wait += rng.range(0.05, 0.25);
    }
    if (cur.r === target.r && cur.c === target.c) cur.wait += 0.15;
  }

  play(dt: number): void {
    for (const p of this.players) {
      const team = this.teams[p.team];
      const cur = this.cursors.get(p)!;
      if (team.flowing > 0) continue;
      if (p.controller) {
        const d = dirPressed(p);
        if (d) this.move(p, cur, d);
        if (p.controller.pressed('a')) this.turn(p, cur, 1);
        if (p.controller.pressed('b')) this.turn(p, cur, -1);
      } else this.cpu(p, cur, team, dt);
    }
    for (const team of this.teams) {
      if (team.flowing <= 0) continue;
      team.flowing -= dt;
      if (team.flowing > 0) continue;
      team.solved++;
      this.game.audio.play('star');
      this.renderScore();
      const t = this.teams.indexOf(team);
      for (const p of this.players.filter((o) => o.team === t)) p.character.setExpression('happy');
      if (team.solved >= NEEDED) return this.finish(this.players.filter((o) => o.team === t));
      team.puzzle++;
      this.loadPuzzle(team);
    }
  }

  animate(dt: number): void {
    super.animate(dt);
    this.bubbles.forEach((b, i) => {
      // Bubbles only show once the tank is nearly full of water to rise through.
      b.mesh.visible = this.teams[i].flowing > 0 || this.teams[i].solved >= NEEDED;
      b.update(dt);
    });
    for (const team of this.teams) {
      for (const row of team.tiles) {
        for (const tile of row) {
          const g = tile.group;
          if (g.scale.x < 1) {
            g.userData.wait = ((g.userData.wait as number | undefined) ?? 0) - dt;
            if ((g.userData.wait as number) <= 0) g.scale.setScalar(Math.min(1, g.scale.x + dt * 6));
          }
          const target = -tile.turns * (Math.PI / 2);
          tile.group.rotation.y += (target - tile.group.rotation.y) * Math.min(1, dt * 18);
        }
      }
      const level = (team.solved + (team.flowing > 0 ? 1 - team.flowing / FLOW_TIME : 0)) / NEEDED;
      const h = Math.max(0.001, level * 1.7);
      team.water.scale.y += (h - team.water.scale.y) * Math.min(1, dt * 8);
      team.water.position.y = 0.15 + team.water.scale.y / 2;
    }
    this.leaving = this.leaving.filter((g) => {
      g.scale.setScalar(Math.max(0, g.scale.x - dt * 7));
      if (g.scale.x > 0) return true;
      this.scene.remove(g);
      return false;
    });
    for (const p of this.players) {
      const hop = (p.data.hop as number | undefined) ?? 0;
      if (hop > 0) {
        p.data.hop = hop - dt;
        if (hop - dt <= 0) p.character.pose = 'idle';
      }
    }
  }

  protected standing(p: MinigamePlayer): number | number[] {
    const t = this.teams[p.team];
    return [t.solved, t.filled];
  }

  timeout(): number[] {
    const [a, b] = this.teams;
    const diff = a.solved - b.solved || a.filled - b.filled;
    if (diff === 0) return [];
    const team = diff > 0 ? 0 : 1;
    return this.players.filter((p) => p.team === team).map((p) => p.seat);
  }
}

export const pipePuzzle: MinigameDef = {
  id: 'pipepuzzle',
  name: 'Pipe Puzzle',
  kind: '2v2',
  song: pipeTheme,
  rules: 'Turn the pipe pieces to run water from the tap to your tank. Both teams get the same puzzles. Fill your tank three times first to win!',
  controls: 'Stick: move cursor · A: turn right · B: turn left',
  create: () => new PipePuzzle(),
};
