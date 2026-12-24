import * as THREE from 'three';
import type { Space, SpaceType } from './types';

/*
 * The floor plan of Hollow Hill Manor: nine rooms, the walls between them,
 * and one-way paths through the lot. Three sets of secret doors take turns
 * standing open; the great clock in the hall says which.
 */

export type Hue = 0 | 1 | 2;
export const HUES = [
  { name: 'sapphire', color: 0x2fa4ff },
  { name: 'jade', color: 0x1fe0a0 },
  { name: 'violet', color: 0xb45cff },
] as const;

export interface Room {
  id: string;
  name: string;
  /** x0, z0, x1, z1 */
  box: [number, number, number, number];
}

export const ROOMS: Room[] = [
  { id: 'foyer', name: 'Foyer', box: [-10, 7, 9, 16.5] },
  { id: 'hall', name: 'Great Hall', box: [-10, -8, 9, 7] },
  { id: 'dining', name: 'Dining Room', box: [-27, 6, -10, 16.5] },
  { id: 'music', name: 'Music Room', box: [-27, -4, -10, 6] },
  { id: 'glass', name: 'Glasshouse', box: [-27, -16.5, -10, -4] },
  { id: 'kitchen', name: 'Kitchen', box: [-10, -16.5, 9, -8] },
  { id: 'library', name: 'Library', box: [9, -16.5, 27, -5] },
  { id: 'lab', name: 'Laboratory', box: [9, -5, 27, 4.5] },
  { id: 'ball', name: 'Ballroom', box: [9, 4.5, 27, 16.5] },
];

/** Name: x, z, type letter ('*' = the star can appear), then where it leads. */
type Node = [x: number, z: number, code: string, ...next: string[]];

const PLAN: Record<string, Node> = {
  // Foyer
  f0: [0, 13.6, 'S', 'f1', 'f5'],
  f1: [-3, 11.2, 'B', 'h0', 'f3'],
  f3: [-6.6, 11.3, 'B', 'd0'],
  f5: [3.6, 14, 'I', 'f6'],
  f6: [6.8, 13.4, 'B', 'b0'],
  f8: [-6.8, 14.8, 'B', 'f9'],
  f9: [-3.4, 14.7, 'R', 'f0'],
  fA: [2.5, 10.2, 'B', 'f0'],
  fB: [6.2, 9.6, 'B', 'fA'],
  // Great Hall: a promenade round the clock
  h0: [-3, 4.4, 'B', 'h8'],
  h8: [-6.8, 3, 'H', 'h10'],
  h10: [-7, -1.2, 'B*', 'h14'],
  h14: [-7.2, -5.4, 'R', 'h6'],
  h6: [-4, -5.7, 'B', 'h5'],
  h5: [-0.6, -5.4, 'I', 'h15'],
  h15: [2.8, -5.7, 'B', 'h7'],
  h7: [6.1, -5.5, 'B*', 'h11'],
  h11: [6.3, -1.9, 'T', 'h9'],
  h9: [6.3, 1.7, 'B', 'h12'],
  h12: [3.7, 4.4, 'R', 'h16', 'fA'],
  h16: [0.3, 4.8, 'B', 'h0'],
  // Dining Room: both ways round the table
  d0: [-12.6, 11.2, 'B', 'd1', 'd3'],
  d1: [-14.6, 8.5, 'R', 'd2'],
  d2: [-17.9, 8.5, 'B', 'd8'],
  d3: [-13.4, 14.4, 'B', 'd4'],
  d4: [-17, 14.6, 'I', 'd5'],
  d5: [-20.6, 14.6, 'B*', 'd6'],
  d6: [-24, 13, 'V', 'd7'],
  d7: [-24.2, 9.6, 'B', 'd8'],
  d8: [-21.2, 8.5, 'B', 'm0'],
  // Music Room
  m0: [-21.2, 3.2, 'B', 'm1', 'm8'],
  m1: [-17.8, 3.5, 'H', 'm2'],
  m2: [-14.3, 3.4, 'B*', 'm5'],
  m5: [-12.8, -0.7, 'B', 'm6'],
  m6: [-15.9, -1.7, 'R', 'm9'],
  m9: [-19.2, -1.7, 'B', 'm7'],
  m8: [-24.2, 0.9, 'T', 'm7'],
  m7: [-22.6, -1.9, 'B', 'c0'],
  // Glasshouse
  c0: [-22.4, -6.8, 'B', 'c1', 'c6'],
  c1: [-24.4, -9.8, 'I', 'c2'],
  c2: [-23.2, -13, 'B', 'c3'],
  c3: [-19.8, -14, 'B*', 'c4', 'g0'],
  c4: [-16.4, -13.8, 'H', 'c5'],
  c5: [-13.2, -12.4, 'B', 'k0'],
  c6: [-19.1, -6.8, 'R', 'c7'],
  c7: [-15.9, -6.6, 'B', 'c8'],
  c8: [-12.8, -6.35, 'V', 'c9'],
  c9: [-12.7, -9.37, 'B', 'c5'],
  // Kitchen
  k0: [-7.4, -12.3, 'B', 'k1'],
  k1: [-4.1, -12.5, 'P', 'k2', 'k7'],
  k2: [-0.5, -10.6, 'B', 'h5'],
  k7: [-0.9, -13.75, 'B*', 'k8'],
  k8: [2.8, -14, 'R', 'k9'],
  k9: [6.4, -14.5, 'B', 'l6'],
  k5: [6.4, -11.2, 'B', 'k4'],
  k4: [2.9, -10.9, 'H', 'k2'],
  // Library
  l0: [22, -7.4, 'B', 'l3'],
  l3: [18.6, -7.5, 'I', 'l4'],
  l4: [15.2, -7.5, 'B', 'l5'],
  l5: [11.9, -7.4, 'R', 'l11'],
  l11: [11.9, -11, 'B', 'k5'],
  l6: [11.9, -14.5, 'H', 'l7'],
  l7: [15.3, -14.1, 'B', 'l8'],
  l8: [18.8, -14.3, 'B*', 'l9'],
  l9: [22.2, -14, 'R', 'l10'],
  l10: [24.5, -10.9, 'B', 'l0'],
  // Laboratory
  a0: [18, 2, 'B', 'a1', 'a4'],
  a1: [21.3, 1.6, 'H', 'a2'],
  a2: [24.3, -0.4, 'B*', 'a3'],
  a3: [22, -2.8, 'B', 'l0'],
  a4: [14.8, 2.3, 'R', 'a5'],
  a5: [11.8, 1.9, 'B', 'a6'],
  a6: [11.9, -1.7, 'B', 'a7'],
  a7: [15.2, -2.5, 'V', 'a8'],
  a8: [18.6, -2.7, 'B', 'a3'],
  // Ballroom
  b0: [11.8, 13.3, 'B', 'b1', 'b10'],
  b1: [14.8, 14.5, 'B', 'b2'],
  b2: [18.2, 14.7, 'H', 'b3'],
  b3: [21.6, 14.4, 'B', 'b4'],
  b4: [24.4, 12.2, 'P', 'b5'],
  b5: [24.4, 8.8, 'B*', 'b6'],
  b6: [21.4, 7.1, 'R', 'b7'],
  b7: [18, 7, 'B', 'a0'],
  b9: [14.7, 7.2, 'I', 'b7'],
  b10: [11.8, 9, 'B', 'b9'],
  // The graveyard walk, behind the locked garden door
  g0: [-17, -19.6, 'B', 'g1'],
  g1: [-9.8, -20.3, 'I', 'g2'],
  g2: [-2.6, -19.7, 'B', 'g3'],
  g3: [4.6, -20.3, 'I', 'g4'],
  g4: [11.8, -19.5, 'B', 'l7'],
};

/** An opening in a wall. `along` is the direction the wall runs. */
export interface Door {
  x: number;
  z: number;
  along: 'x' | 'z';
  from: string;
  to: string;
  /** Secret doors belong to one of the three sets; ordinary ones are always open. */
  hue?: Hue;
  /** What a secret door pretends to be. */
  guise?: 'books' | 'portrait' | 'hearth' | 'clock';
}

export const DOORS: Door[] = [
  { x: -3, z: 7, along: 'x', from: 'f1', to: 'h0' },
  { x: -10, z: 11.25, along: 'z', from: 'f3', to: 'd0' },
  { x: 9, z: 13.35, along: 'z', from: 'f6', to: 'b0' },
  { x: 3.1, z: 7, along: 'x', from: 'h12', to: 'fA' },
  { x: -21.2, z: 6, along: 'x', from: 'd8', to: 'm0' },
  { x: 18, z: 4.5, along: 'x', from: 'b7', to: 'a0' },
  { x: -22.5, z: -4, along: 'x', from: 'm7', to: 'c0' },
  { x: 22, z: -5, along: 'x', from: 'a3', to: 'l0' },
  { x: -10, z: -12.35, along: 'z', from: 'c5', to: 'k0' },
  { x: 9, z: -14.55, along: 'z', from: 'k9', to: 'l6' },
  { x: 9, z: -11.1, along: 'z', from: 'l11', to: 'k5' },
  { x: -0.55, z: -8, along: 'x', from: 'k2', to: 'h5' },
  { x: -18.2, z: -16.5, along: 'x', from: 'c3', to: 'g0' },
  { x: 13.6, z: -16.5, along: 'x', from: 'g4', to: 'l7' },
  // Sapphire
  { x: -10, z: -0.95, along: 'z', from: 'h10', to: 'm5', hue: 0, guise: 'portrait' },
  { x: 15.2, z: -5, along: 'x', from: 'l4', to: 'a7', hue: 0, guise: 'hearth' },
  { x: 9, z: 1.8, along: 'z', from: 'a5', to: 'h9', hue: 0, guise: 'books' },
  // Jade
  { x: 9, z: -1.8, along: 'z', from: 'h11', to: 'a6', hue: 1, guise: 'portrait' },
  { x: -10, z: -6, along: 'z', from: 'c8', to: 'h14', hue: 1, guise: 'clock' },
  { x: 9, z: 9.3, along: 'z', from: 'b10', to: 'fB', hue: 1, guise: 'portrait' },
  // Violet
  { x: 6.2, z: 7, along: 'x', from: 'h9', to: 'fB', hue: 2, guise: 'clock' },
  { x: 9, z: -6.5, along: 'z', from: 'l5', to: 'h7', hue: 2, guise: 'books' },
  { x: -10, z: 3.2, along: 'z', from: 'm2', to: 'h8', hue: 2, guise: 'books' },
  { x: -10, z: 14.7, along: 'z', from: 'd3', to: 'f8', hue: 2, guise: 'hearth' },
];

const CODES: Record<string, SpaceType> = { S: 'start', B: 'blue', R: 'red', H: 'happening', I: 'item', T: 'battle', V: 'villain', P: 'shop' };

const NAMES = Object.keys(PLAN);
export const spaceId = (name: string) => NAMES.indexOf(name);

/** Every space, with links for every door the house has, open or not. */
export function planSpaces(): Space[] {
  const spaces = NAMES.map((name, id): Space => {
    const [x, z, code, ...next] = PLAN[name];
    return { id, type: CODES[code[0]], pos: new THREE.Vector3(x, 0, z), next: next.map(spaceId), starCandidate: code.includes('*'), ...(name === 'g0' ? { gate: true } : {}) };
  });
  for (const d of DOORS) if (d.hue !== undefined) spaces[spaceId(d.from)].next.push(spaceId(d.to));
  return spaces;
}

/** Points every space's exits at the doors that are open under `hue`. */
export function setDoors(spaces: Space[], hue: Hue): void {
  for (const name of NAMES) {
    const [, , , ...next] = PLAN[name];
    const s = spaces[spaceId(name)];
    s.next = next.map(spaceId);
    for (const d of DOORS) if (d.hue === hue && d.from === name) s.next.push(spaceId(d.to));
  }
}

/** Which room a space is in, or -1 out in the graveyard. */
export function roomOf(p: { x: number; z: number }): number {
  return ROOMS.findIndex(({ box: [x0, z0, x1, z1] }) => p.x > x0 && p.x < x1 && p.z > z0 && p.z < z1);
}
