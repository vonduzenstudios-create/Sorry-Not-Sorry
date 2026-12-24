import * as THREE from 'three';
import type { Space, SpaceType } from './types';

/*
 * Star Station's map. A fixed hub ring sits in the middle of four round
 * modules. Each module is a switch: two ways in, two ways out, and a pair of
 * curved lanes joining them. A quarter turn joins every way in to the other
 * way out, so a module either swaps you between the hub and the outer lanes
 * or keeps you where you came from.
 *
 *   way 0: in from the previous module   way 1: out to the next module
 *   way 2: in from the hub               way 3: out to the hub
 */

/** Module centres, clockwise on screen from the top right. */
export const MODULES: readonly [x: number, z: number][] = [
  [14, -9.5],
  [14, 9.5],
  [-14, 9.5],
  [-14, -9.5],
];
export const MODULE_R = 6;
export const HUB_R = 8.6;
const RING = 6.4;
const LANE_END = 4.4;
const LANE_MID = 2.7;
/** Quarter turns each module starts with; neighbors always differ. */
export const FIRST_TURNS = [0, 1, 0, 1];

/** Angle of a module's way 0; the others follow at quarter turns. */
export function dockAngle(module: number): number {
  const [x, z] = MODULES[module];
  return Math.atan2(-z, -x) + (Math.PI * 3) / 4;
}

export interface Layout {
  spaces: Space[];
  startId: number;
  /** Space ids riding on each module: two lanes of three. */
  lanes: number[][][];
  /** Where each module's ways lead: ways in list the space before, ways out the space after. */
  ways: number[][];
}

const TYPES: Record<string, SpaceType> = { S: 'start', B: 'blue', R: 'red', H: 'happening', I: 'item', T: 'battle', V: 'villain', P: 'shop' };

export function layout(): Layout {
  const spaces: Space[] = [];
  const add = (x: number, z: number, code: string): number => {
    const id = spaces.length;
    spaces.push({ id, type: TYPES[code[0]], pos: new THREE.Vector3(x, 0, z), next: [], starCandidate: code[1] === '*' });
    return id;
  };
  const codes = (s: string) => s.split(' ');
  const link = (ids: number[]) => ids.slice(1).forEach((id, i) => spaces[ids[i]].next.push(id));
  /** Evenly spaced tiles along a curve that starts and ends on existing spots. */
  const lane = (from: [number, number], via: [number, number][], to: [number, number], types: string): number[] => {
    const list = codes(types);
    const curve = new THREE.CatmullRomCurve3([from, ...via, to].map(([x, z]) => new THREE.Vector3(x, 0, z)), false, 'centripetal');
    const ids = curve.getSpacedPoints(list.length + 1).slice(1, -1).map((p, i) => add(p.x, p.z, list[i]));
    link(ids);
    return ids;
  };

  // The hub ring, clockwise from just south of east.
  const ring = codes('B B* I H R B* B H B B* R B').map((code, i) => {
    const a = ((15 + i * 30) * Math.PI) / 180;
    const id = add(Math.cos(a) * RING, Math.sin(a) * RING, code);
    spaces[id].tag = 'hub';
    return id;
  });
  link([...ring, ring[0]]);

  // Two lanes on every module, listed as they lie at zero turns.
  const laneTypes = [['B R B', 'B I B'], ['R B H', 'B B B'], ['B B I', 'B V B'], ['H B R', 'B B B']];
  const lanes = MODULES.map(([cx, cz], m) =>
    laneTypes[m].map((types, j) =>
      codes(types).map((code, i) => {
        const a = dockAngle(m) + (j * 2 + i / 2) * (Math.PI / 2);
        const r = i === 1 ? LANE_MID : LANE_END;
        return add(cx + Math.cos(a) * r, cz + Math.sin(a) * r, code);
      }),
    ),
  );

  const wayPoint = (m: number, way: number): [number, number] => {
    const a = dockAngle(m) + way * (Math.PI / 2);
    return [MODULES[m][0] + Math.cos(a) * LANE_END, MODULES[m][1] + Math.sin(a) * LANE_END];
  };
  const ways = MODULES.map(() => [-1, -1, -1, -1]);

  // Short bridges between the hub ring and each module.
  const bridges = ['B', 'R', 'B', 'B', 'B', 'R', 'B', 'B'];
  MODULES.forEach((_, m) => {
    const near = (x: number, z: number) => ring.reduce((a, b) => (Math.hypot(spaces[a].pos.x - x, spaces[a].pos.z - z) < Math.hypot(spaces[b].pos.x - x, spaces[b].pos.z - z) ? a : b));
    for (const way of [3, 2]) {
      const [x, z] = wayPoint(m, way);
      const port = near(x, z);
      const p = spaces[port].pos;
      const id = add((x + p.x) / 2, (z + p.z) / 2, bridges[m * 2 + way - 2]);
      if (way === 3) spaces[id].next.push(port);
      else spaces[port].next.push(id);
      ways[m][way] = id;
    }
  });

  // Outer lanes from each module to the next, over open space.
  const outer: [via: [number, number][], types: string][] = [
    [[[21.6, -5], [22.6, 0], [21.6, 5]], 'B T B* P H'],
    [[[11.6, 17.2], [6, 16.6], [0, 14.6], [-6, 16.6], [-11.6, 17.2]], 'B R B B B R B* I'],
    [[[-21.6, 5], [-22.6, 0], [-21.6, -5]], 'B P B* H B'],
    [[[-11.6, -17.2], [-6, -16.2], [0, -14], [6, -16.2], [11.6, -17.2]], 'I B T V B B* R H'],
  ];
  const outerIds = outer.map(([via, types], m) => {
    const n = (m + 1) % 4;
    const ids = lane(wayPoint(m, 1), via, wayPoint(n, 0), types);
    ways[m][1] = ids[0];
    ways[n][0] = ids[ids.length - 1];
    return ids;
  });

  // The arrivals pier: where everyone starts, reached again from the south lane.
  const start = add(0, 10.6, 'S');
  const south = outerIds[1][3];
  spaces[south].next.push(start);
  spaces[start].next.push(ring[3]);
  // A locked airlock from the launch lane straight down to the hub.
  const lock = add(0, -10.4, 'I');
  const north = outerIds[3][3];
  spaces[north].next.push(lock);
  spaces[lock].next.push(ring[9]);
  spaces[lock].gate = true;

  const out: Layout = { spaces, startId: start, lanes, ways };
  setModules(out, FIRST_TURNS);
  return out;
}

/**
 * Turns the modules to `turns` quarter turns each (fractions while they are
 * moving): spaces ride along, and whole turns rejoin the lanes.
 */
export function setModules({ spaces, lanes, ways }: Layout, turns: readonly number[]): void {
  MODULES.forEach(([cx, cz], m) => {
    lanes[m].forEach((ids, j) => {
      ids.forEach((id, i) => {
        const a = dockAngle(m) + (j * 2 + i / 2 + turns[m]) * (Math.PI / 2);
        const r = i === 1 ? LANE_MID : LANE_END;
        spaces[id].pos.set(cx + Math.cos(a) * r, 0, cz + Math.sin(a) * r);
      });
      if (!Number.isInteger(turns[m])) return;
      // The lane now joins ways `w` and `w + 1`; the even one is always the way in.
      const w = (j * 2 + turns[m]) % 4;
      const run = w % 2 === 0 ? ids : [...ids].reverse();
      const [way, exit] = w % 2 === 0 ? [w, w + 1] : [(w + 1) % 4, w];
      spaces[run[0]].next = [run[1]];
      spaces[run[1]].next = [run[2]];
      spaces[run[2]].next = [ways[m][exit]];
      spaces[ways[m][way]].next = [run[0]];
    });
  });
}
