import * as THREE from 'three';
import { fbm, noise, smooth } from './reefKit';
import type { Space, SpaceType } from './types';

/*
 * The lie of the land on Bubble Reef: three terraces stepping down toward
 * the camera, the path that zigzags between them, and the currents that
 * short-circuit it.
 *
 *   Sunlit Shelf    y = 5    runs west to east along the back
 *   Reef Terrace    y = 0    runs east to west through the middle
 *   Twilight Deep   y = -6   runs west to east along the front, with a
 *                            canyon biting back to the sunken castle
 */

export const SHELF = 5;
export const TERRACE = 0;
export const DEEP = -6;

type Node = [name: string, x: number, z: number, y: number, code: string];

/** One letter per space type; '*' marks a star candidate. */
const NODES: Node[] = [
  // Sunlit Shelf
  ['a1', -23.5, -8, SHELF, 'B'], ['a2', -20.5, -11, SHELF, 'R'], ['a3', -17, -12, SHELF, 'I'], ['a4', -13.5, -11, SHELF, 'B'],
  ['a5', -10, -13, SHELF, 'B*'], ['up1', -10, -9.2, SHELF, 'H'], ['a6', -6.5, -11.2, SHELF, 'B'], ['a7', -3, -11.5, SHELF, 'B'],
  ['a8', 0.5, -12.6, SHELF, 'P'], ['a9', 4, -11.2, SHELF, 'B'], ['a10', 7.5, -10.4, SHELF, 'T*'], ['a11', 11, -11.3, SHELF, 'B'],
  ['a12', 14.5, -12.5, SHELF, 'I'], ['a13', 18, -11, SHELF, 'B'], ['a14', 21.3, -12.8, SHELF, 'R'], ['up3', 20.8, -8.8, SHELF, 'H'], ['a15', 24.4, -10.4, SHELF, 'B*'],
  // Down the east steps
  ['r1', 26.4, -7, 4.2, 'B'], ['r2', 26.6, -3.3, 2, 'B'],
  // Reef Terrace
  ['m1', 23.4, -0.6, TERRACE, 'B'], ['m2', 19.4, -1.2, TERRACE, 'V'], ['m3', 15.7, -2.6, TERRACE, 'B'], ['m4', 12.1, -3.6, TERRACE, 'B'],
  ['m5', 8.3, -5.3, TERRACE, 'I*'], ['up2', 8.3, -2.2, TERRACE, 'H'], ['m6', 4.6, -3.8, TERRACE, 'R'], ['m7', 1, -2.3, TERRACE, 'B'],
  ['start', -2.6, -0.2, TERRACE, 'S'], ['m8', -6.2, 1.2, TERRACE, 'B'], ['m9', -9.8, 2.4, TERRACE, 'T'], ['m10', -13.4, 1.8, TERRACE, 'B'],
  // Middle stair, shelf to start
  ['t1', -3.7, -7.6, 3.4, 'R'], ['t2', -3.2, -4.1, 1.2, 'B'],
  // West: up to the shelf...
  ['p1', -16.8, -0.4, 0.6, 'B'], ['p2', -20.1, -2.4, 2.4, 'H'], ['p3', -22.9, -4.9, 4.2, 'B'],
  // ...or down to the deep.
  ['d1', -16.8, 4, -0.8, 'B'], ['d2', -20, 6.4, -2.8, 'R'], ['d3', -22.6, 9.3, -4.8, 'B'],
  // Twilight Deep
  ['b1', -22.4, 13, DEEP, 'B'], ['b2', -19, 14.8, DEEP, 'V'], ['b3', -15.5, 14.2, DEEP, 'B'], ['b4', -12, 16, DEEP, 'R'], ['low1', -12, 12.2, DEEP, 'H'],
  ['b5', -8.5, 14.2, DEEP, 'B*'], ['clam', -5, 15.2, DEEP, 'I'], ['b6', -1.5, 14.6, DEEP, 'B'], ['b7', 2, 16.4, DEEP, 'R'], ['low2', 2, 12.7, DEEP, 'H'],
  ['b8', 5.5, 14.7, DEEP, 'B'], ['b9', 9.1, 16.1, DEEP, 'B'], ['b10', 12.7, 15.7, DEEP, 'V'], ['b11', 16, 14.1, DEEP, 'B'], ['b12', 19.4, 15.6, DEEP, 'T'],
  ['low3', 19.6, 11.8, DEEP, 'H'], ['b13', 22.9, 13.7, DEEP, 'B*'],
  // The castle courtyard, behind a lock (no star here: without a key it could sit out of reach for good)
  ['q1', 6.3, 11.2, DEEP, 'I'], ['q2', 9.7, 10.1, DEEP, 'B'], ['q3', 13.1, 11, DEEP, 'B'],
  // Up the east climb to the terrace
  ['e1', 25.7, 11.2, -5, 'R'], ['e2', 26.5, 7.6, -3, 'B'], ['e3', 25.8, 3.4, -1.2, 'B'],
];

const PATHS = [
  'a1 a2 a3 a4 a5 a6 a7 a8 a9 a10 a11 a12 a13 a14 a15 r1 r2 m1 m2 m3 m4 m5 m6 m7 start m8 m9 m10 p1 p2 p3 a1',
  'a4 up1 a6', 'a13 up3 a15', 'm4 up2 m6',
  'a7 t1 t2 start',
  'm10 d1 d2 d3 b1 b2 b3 b4 b5 clam b6 b7 b8 b9 b10 b11 b12 b13 e1 e2 e3 m1',
  'b3 low1 b5', 'b6 low2 b8', 'b11 low3 b13',
  'b8 q1 q2 q3 b11',
];

const TYPES: Record<string, SpaceType> = { S: 'start', B: 'blue', R: 'red', H: 'happening', I: 'item', T: 'battle', V: 'villain', P: 'shop' };

export const idOf = Object.fromEntries(NODES.map(([name], i) => [name, i])) as Record<string, number>;

export function buildSpaces(): Space[] {
  const spaces = NODES.map(([, x, z, y, code], id): Space => ({ id, type: TYPES[code[0]], pos: new THREE.Vector3(x, y, z), next: [], starCandidate: code.includes('*') }));
  for (const line of PATHS) {
    const ids = line.split(' ').map((n) => idOf[n]);
    for (let i = 1; i < ids.length; i++) spaces[ids[i - 1]].next.push(ids[i]);
  }
  spaces[idOf.q1].gate = true;
  return spaces;
}

/** A current joins an upper and a lower mouth; `via` bends it clear of the terraces. */
export interface Current {
  name: string;
  top: number;
  bottom: number;
  curve: THREE.CatmullRomCurve3;
}

const current = (name: string, top: string, bottom: string, via: [number, number, number][]): Current => {
  const at = (n: string) => {
    const [, x, z, y] = NODES[idOf[n]];
    return new THREE.Vector3(x, y + 0.7, z);
  };
  const [a, b] = [at(top), at(bottom)];
  const rise = new THREE.Vector3(0, 1.6, 0);
  return { name, top: idOf[top], bottom: idOf[bottom], curve: new THREE.CatmullRomCurve3([a, a.clone().add(rise), ...via.map((v) => new THREE.Vector3(...v)), b.clone().add(rise), b], false, 'centripetal') };
};

export const CURRENTS: Current[] = [
  current('Kelp Chute', 'up1', 'low1', [[-10.8, 6.6, -5], [-11.6, 3.6, 2.2], [-11.9, 0.2, 8]]),
  current('Castle Swirl', 'up2', 'low2', [[7, 1.9, 0.4], [3.6, 0.6, 3.6], [1.8, -2, 8.4]]),
  current('Sun Slide', 'up3', 'low3', [[21.2, 6.4, -4.8], [21.5, 3.4, 1.4], [20.6, -0.6, 7.6]]),
];

// ------------------------------------------------------------------ ground

const segments = PATHS.flatMap((line) => {
  const ids = line.split(' ').map((n) => NODES[idOf[n]]);
  return ids.slice(1).map((b, i) => ({ a: ids[i], b }));
});

/** Nearest distance to the path, and the path's height there (blended where paths meet). */
export function pathAt(x: number, z: number): { d: number; y: number } {
  let best = Infinity;
  let sum = 0;
  let weight = 0;
  for (const { a, b } of segments) {
    const dx = b[1] - a[1];
    const dz = b[2] - a[2];
    const k = Math.max(0, Math.min(1, ((x - a[1]) * dx + (z - a[2]) * dz) / (dx * dx + dz * dz)));
    const d2 = (a[1] + dx * k - x) ** 2 + (a[2] + dz * k - z) ** 2;
    const w = 1 / (d2 + 0.02) ** 2;
    best = Math.min(best, d2);
    // Tiles are level, so the ground is too for a tile's width at each end.
    sum += (a[3] + (b[3] - a[3]) * smooth(0.25, 0.75, k)) * w;
    weight += w;
  }
  return { d: Math.sqrt(best), y: sum / weight };
}

/** z of the drop from shelf to terrace, and from terrace to deep. */
export function shelfEdge(x: number): number {
  return -6.6 - 0.9 * smooth(3, 12, x) + 0.9 * Math.sin(x * 0.42 + 1) * 0.6 + noise(x * 0.35, 4) * 0.7 + 2.2 * smooth(-15, -24, x) + 0.6 * smooth(17, 24, x);
}

export function deepEdge(x: number): number {
  const canyon = smooth(2.2, 5, x) * (1 - smooth(14.2, 17.5, x));
  return 7 + noise(x * 0.3, 9) * 1.1 + Math.sin(x * 0.5) * 0.4 - canyon * 6.6 - 2.2 * smooth(17, 22, x) + smooth(-3, -9, x) * 0.6;
}

/** Terrain without the path: terraces with ragged cliffs, dunes on the flats, and a rim of reef. */
function wild(x: number, z: number): number {
  const wob = fbm(x * 0.8, z * 0.8) * 0.45;
  const down1 = smooth(-0.75, 0.75, z - shelfEdge(x) + wob);
  const down2 = smooth(-0.85, 0.85, z - deepEdge(x) + wob);
  const dune = fbm(x * 0.13, z * 0.13 + 5) * 0.55 + fbm(x * 0.4, z * 0.4) * 0.12;
  let y = SHELF + (TERRACE - SHELF) * down1 + (DEEP - TERRACE) * down2 + 0.25 + dune;
  // Open sea floor rises into reef walls at the back and sides.
  y += smooth(-18, -27, z) * (6 + fbm(x * 0.15, z * 0.15) * 4);
  y += smooth(29, 40, Math.abs(x)) * (5.5 + fbm(x * 0.2, z * 0.2) * 4);
  y -= smooth(20, 30, z) * 5;
  return y;
}

export function groundAt(x: number, z: number, p = pathAt(x, z)): number {
  return p.y - 0.05 + (wild(x, z) - p.y + 0.05) * smooth(1.45, 3.1, p.d);
}

/**
 * The tallest thing that can stand at (x, z), base at height `y`, without
 * hiding a space from the board camera, which looks north and down.
 */
export function headroom(x: number, z: number, y: number, width: number): number {
  let room = Infinity;
  for (const [, sx, sz, sy] of NODES) {
    const dz = z - sz;
    if (dz <= 0 || dz > 14 || Math.abs(sx - x) > width + 1.1) continue;
    // Sight line from the camera to the tile's near edge, plus a little of the player on it.
    room = Math.min(room, sy + Math.max(0, dz - 0.9 - width * 0.4) * 1.14 - y);
  }
  return Math.max(0, room);
}
