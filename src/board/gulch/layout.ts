import * as THREE from 'three';
import { BoardBuilder } from '../graph';
import type { Space } from '../types';

/*
 * The map of Dusty Gulch. One railroad folded into a figure eight crosses
 * itself at the Diamond in the middle of town. The trail is a net laid over
 * it: a bow tie of short, dangerous paths that cut across the rails, two long
 * safe rides round the outside, and a dash straight through the Diamond.
 */

// ------------------------------------------------------------------ railroad

const [RX, RZ] = [25, 10.5];
const at = (a: number, out: THREE.Vector3): THREE.Vector3 => out.set(Math.sin(a) * RX, 0, Math.sin(a * 2) * RZ);

const SAMPLES = 1440;
const lengths = (() => {
  const out = new Float32Array(SAMPLES + 1);
  const a = at(0, new THREE.Vector3());
  const b = new THREE.Vector3();
  for (let i = 1; i <= SAMPLES; i++) {
    out[i] = out[i - 1] + at((i / SAMPLES) * Math.PI * 2, b).distanceTo(a);
    a.copy(b);
  }
  return out;
})();

/** Once round the whole figure eight. */
export const TRACK_LENGTH = lengths[SAMPLES];

export const wrap = (s: number): number => ((s % TRACK_LENGTH) + TRACK_LENGTH) % TRACK_LENGTH;

/** Point on the track `s` units along from the Diamond, heading south-east. */
export function trackPoint(s: number, out = new THREE.Vector3()): THREE.Vector3 {
  const d = wrap(s);
  let [lo, hi] = [0, SAMPLES];
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (lengths[mid] <= d) lo = mid;
    else hi = mid;
  }
  const f = (d - lengths[lo]) / (lengths[hi] - lengths[lo]);
  return at(((lo + f) / SAMPLES) * Math.PI * 2, out);
}

/** Heading of a car facing +x when it sits at `s`. */
export function trackYaw(s: number): number {
  const a = trackPoint(s - 0.05);
  const b = trackPoint(s + 0.05);
  return -Math.atan2(b.z - a.z, b.x - a.x);
}

/** Distance along the track of the point nearest to (x, z), searching from `from` to `to` (fractions of a lap). */
function along(x: number, z: number, from = 0, to = 1): number {
  let best = Infinity;
  let s = 0;
  const p = new THREE.Vector3();
  for (let i = Math.floor(from * SAMPLES); i < to * SAMPLES; i++) {
    const d = Math.hypot(at((i / SAMPLES) * Math.PI * 2, p).x - x, p.z - z);
    if (d < best) {
      best = d;
      s = lengths[i];
    }
  }
  return s;
}

const outline = Array.from({ length: 360 }, (_, i) => trackPoint((i / 360) * TRACK_LENGTH));

export function trackDistance(x: number, z: number): number {
  let best = Infinity;
  for (const p of outline) best = Math.min(best, (p.x - x) ** 2 + (p.z - z) ** 2);
  return Math.sqrt(best);
}

// ------------------------------------------------------------------ trail

type XZ = readonly [number, number];

/** Named spaces: junctions, stations and every place the trail meets the rails. A '*' lets the star appear there. */
const NODES = {
  start: [[0, 16.5], 'S'],
  southWest: [[-5, 14.6], 'B'],
  southEast: [[5, 14.6], 'B'],
  crossSW: [[-8.6, 6.8], 'B'],
  crossNW: [[-8.6, -6.8], 'B'],
  crossNE: [[8.6, -6.8], 'B'],
  crossSE: [[8.6, 6.8], 'B'],
  diamond: [[0, 0], 'B*'],
  westLobe: [[-14.4, 0], 'I'],
  eastLobe: [[14.4, 0], 'I'],
  streetWest: [[-5, -7.7], 'B'],
  street: [[0, -7.4], 'P'],
  streetEast: [[5, -7.7], 'R'],
  camp: [[-14.5, 13.9], 'B'],
  mine: [[-28.6, -6], 'B'],
  depot: [[14.5, -13.9], 'B'],
  ranch: [[28.6, 6], 'B'],
  gateWest: [[-29, 0], 'B'],
  crossW: [[-25, 0], 'B'],
  joinEast: [[29, 0], 'I'],
  crossE: [[25, 0], 'B'],
} as const satisfies Record<string, readonly [XZ, string]>;

export type NodeName = keyof typeof NODES;

/** One-way paths: from, to, bends, and the spaces strewn between. */
const LINKS: [NodeName, NodeName, XZ[], string][] = [
  // Out of the start: cut across the rails, or ride round by the camp.
  ['start', 'southWest', [], 'B'],
  ['southWest', 'crossSW', [[-7.4, 10.8]], 'R B'],
  ['southWest', 'camp', [[-9.6, 15.1]], 'B I B'],
  // Western lobe, past the hoodoos and the mine.
  ['crossSW', 'westLobe', [[-12.5, 4.4]], 'B H*'],
  ['westLobe', 'crossNW', [[-12.5, -4.4]], 'R B'],
  ['crossNW', 'streetWest', [], ''],
  // Main Street, and the dash back through the Diamond.
  ['streetWest', 'street', [], 'H'],
  ['street', 'streetEast', [], 'B*'],
  ['street', 'diamond', [], 'R B'],
  ['diamond', 'start', [], 'V B I B'],
  // Eastern lobe, round the barn.
  ['streetEast', 'crossNE', [], ''],
  ['crossNE', 'eastLobe', [[12.5, -4.4]], 'B* R'],
  ['eastLobe', 'crossSE', [[12.5, 4.4]], 'B T'],
  ['crossSE', 'southEast', [[7.4, 10.8]], 'B R'],
  ['southEast', 'start', [], 'B'],
  ['eastLobe', 'crossE', [], 'H B*'],
  ['crossE', 'joinEast', [], ''],
  // The long way round, by way of the depot and the ranch.
  ['streetEast', 'depot', [[8.7, -10.6], [11, -13.4]], 'B H B'],
  ['depot', 'joinEast', [[21, -13.8], [27.4, -8]], 'R B* B H B'],
  ['joinEast', 'ranch', [], 'B'],
  ['ranch', 'southEast', [[26.4, 10.4], [20.5, 14.3], [12, 15.1]], 'B R I* B P B T B'],
  // And its western twin, by way of the camp and the mine.
  ['camp', 'gateWest', [[-20.5, 14.3], [-27, 8.6]], 'R B* H B B'],
  ['gateWest', 'mine', [], 'R'],
  ['mine', 'streetWest', [[-26.4, -10.4], [-20.5, -14.1], [-14, -13.8], [-9, -10.9]], 'B* I B V B* H R B'],
  // Locked: under the crossing gate and in through the mine yard.
  ['gateWest', 'crossW', [], ''],
  // No star back here: only a key gets in, so most players could never reach it.
  ['crossW', 'westLobe', [], 'B R'],
];

const LOCKED: NodeName = 'crossW';

export interface Trail {
  spaces: Space[];
  id: Record<NodeName, number>;
}

export function layTrail(): Trail {
  const b = new BoardBuilder();
  const names = Object.keys(NODES) as NodeName[];
  for (const name of names) b.node(name, [...NODES[name][0]], NODES[name][1]);
  for (const [from, to, via, codes] of LINKS) b.link(from, to, via.map(([x, z]) => [x, z]), codes, { gate: to === LOCKED });
  return { spaces: b.spaces, id: Object.fromEntries(names.map((n) => [n, b.id(n)])) as Record<NodeName, number> };
}

// ------------------------------------------------------------------ where they meet

export interface Station {
  node: NodeName;
  name: string;
  /** Where the middle of the train comes to rest. */
  s: number;
  /** Middle of the platform, between the rails and the trail. */
  x: number;
  z: number;
  yaw: number;
}

/** In the order the Express calls at them. */
export const STATIONS: Station[] = (
  [
    ['ranch', 'Ranch Halt', 24, 6.2, 0, 0.25],
    ['depot', 'Town Depot', 14.5, -9.9, 0.25, 0.5],
    ['camp', 'Prospect Camp', -14.5, 9.9, 0.5, 0.75],
    ['mine', 'Mine Halt', -24, -6.2, 0.75, 1],
  ] as const
).map(([node, name, x, z, from, to]) => {
  const s = along(x, z, from, to);
  const p = trackPoint(s);
  const [tx, tz] = NODES[node][0];
  const d = Math.hypot(tx - p.x, tz - p.z);
  // Just clear of the coach, on the trail's side of the rails.
  const k = 1.75 / d;
  return { node, name, s, x: p.x + (tx - p.x) * k, z: p.z + (tz - p.z) * k, yaw: Math.atan2(p.x - tx, p.z - tz) };
});

export interface Crossing {
  node: NodeName;
  s: number;
}

/** Every place a train can catch someone, in track order. The Diamond is met twice a lap. */
export const CROSSINGS: Crossing[] = (
  [
    ['diamond', 0, 0.02],
    ['crossSE', 0, 0.25],
    ['crossE', 0.1, 0.4],
    ['crossNE', 0.25, 0.5],
    ['diamond', 0.45, 0.55],
    ['crossSW', 0.5, 0.75],
    ['crossW', 0.6, 0.9],
    ['crossNW', 0.75, 1],
  ] as const
).map(([node, from, to]) => ({ node, s: along(...(NODES[node][0] as [number, number]), from, to) }));

export const nodeAt = (name: NodeName): XZ => NODES[name][0];
