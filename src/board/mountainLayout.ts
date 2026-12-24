import * as THREE from 'three';
import { BoardBuilder } from './graph';
import { TIER, terrace, type Cut, type P3 } from './mountainTerrain';
import type { Space } from './types';

/*
 * The climb: four terraces joined by switchback ramps, with two ways along
 * the village and the tarn, a locked stair, and a long piste back down.
 */

export type Face = 'west' | 'east';

/** A one-way trip off the ordinary path. */
export interface Ride {
  kind: 'ladder' | 'chute' | 'toboggan' | 'lift';
  from: number;
  to: number;
  /** Where the rider passes on the way. */
  via: THREE.Vector3[];
}

export interface MountainLayout {
  spaces: Space[];
  startId: number;
  summit: number;
  lift: Ride;
  toboggan: Ride;
  /** Green spaces: where each one takes you. */
  rides: Map<number, Ride>;
  faces: Record<Face, { spaces: Set<number>; to: number; centre: THREE.Vector3 }>;
  /** Everything to cut into the snow. */
  cuts: Cut[];
  /** Slides, for drawing: centre lines in world space. */
  runs: { pts: P3[]; half: number }[];
  /** Ladders, for drawing: foot and top. */
  ladders: [P3, P3][];
  /** Steep links that get log steps. */
  stairs: [P3, P3][];
  /** Feet of the frozen waterfalls. */
  icefalls: P3[];
  /** Ground height, before drifts. */
  height(x: number, z: number): number;
}

/** Chairlift: bullwheel centres, and how far each cable sits from the middle. */
export const LIFT = {
  base: new THREE.Vector3(25, 3.3, 18.6),
  top: new THREE.Vector3(23.6, TIER[3] + 3.1, -13.4),
  gauge: 1.25,
  /** Cable grip down to the seat. */
  drop: 1.55,
};

const RUN_HALF = 0.78;

export function layout(): MountainLayout {
  const [, T1, T2, T3, T4] = TIER;
  const g: Record<string, number[]> = { square: [], street: [], toLift: [], ramp1: [], shore: [], ice: [], ramp2: [], cave: [], gallery: [], stair: [], ramp3: [], ridge: [], summitTrail: [], bypass: [], descent: [], piste: [], shoulder: [] };
  const b = new BoardBuilder()
    // Village.
    .node('start', [-18, 21], 'S')
    .node('west', [-10, 23.4], 'B')
    .node('east', [9, 23.6], 'B')
    .node('lift', [18, 21.4], 'B')
    // Tarn terrace.
    .node('tarnE', [16.8, 7.4, T1], 'B')
    .node('tarnW', [-16.8, 6.6, T1], 'R')
    // Cave terrace.
    .node('caveW', [-16.6, -3.7, T2], 'B')
    .node('fork', [-4, -4, T2], 'B')
    .node('caveE', [16.6, -4.3, T2], 'B')
    // Ridge and summit.
    .node('ridgeE', [16.6, -12.8, T3], 'B')
    .node('ridge', [-4, -12.9, T3], 'B')
    .node('ridgeW', [-13.8, -13.8, T3], 'B')
    .node('summit', [-2, -20.6, T4], 'B')
    .node('toboggan', [5.6, -21.3, T4 - 0.2], 'H')

    .link('start', 'west', [[-14, 22.6]], 'B B', { ids: g.shoulder })
    .link('west', 'east', [[-5, 20.2], [4, 20.2]], 'H P B* I B', { ids: g.square })
    .link('west', 'east', [[0, 25.4]], 'B R T B B', { ids: g.street })
    .link('east', 'lift', [[13.6, 23.4]], 'B R', { ids: g.toLift })
    .link('lift', 'tarnE', [[20.4, 17, 0.5], [20.6, 12, 1.9]], 'B I B*', { ids: g.ramp1 })
    .link('tarnE', 'tarnW', [[11, 8.9, T1], [0, 9.1, T1], [-11, 8.8, T1]], 'H B R I T B', { ids: g.shore })
    .link('tarnE', 'tarnW', [[9, 5.4, T1], [-2, 4.8, T1], [-11, 5, T1]], 'B R H B* B R', { ids: g.ice })
    .link('tarnW', 'caveW', [[-21, 3.6, 4.2], [-21.2, -0.6, 5.7]], 'B R B', { ids: g.ramp2 })
    .link('caveW', 'fork', [[-10, -3.5, T2]], 'H B I', { ids: g.cave })
    .link('fork', 'caveE', [[6, -4.3, T2]], 'B V B* B R', { ids: g.gallery })
    .link('fork', 'ridge', [], 'B I', { gate: true, ids: g.stair })
    .link('caveE', 'ridgeE', [[20.8, -8.4, 8.3]], 'B R', { ids: g.ramp3 })
    .link('ridgeE', 'ridge', [[6, -13.1, T3]], 'B I T H B', { ids: g.ridge })
    .link('ridge', 'summit', [[-3.6, -16.8, 11.9]], 'B B', { ids: g.summitTrail })
    .link('ridge', 'ridgeW', [[-9, -13.1, T3]], 'R B*', { ids: g.bypass })
    .link('summit', 'ridgeW', [[-9.4, -19.4, 12.4]], 'B* I', { ids: g.descent })
    .link('summit', 'toboggan', [], 'B')
    .link('ridgeW', 'start', [[-21, -10.6, 8.6], [-25.6, -3, 6.3], [-26, 6, 3.7], [-24.8, 15.6, 0.9]], 'B B I B R B* B T B', { ids: g.piste });

  const { spaces } = b;
  const at = (id: number) => spaces[id].pos;
  const p3 = (v: THREE.Vector3): P3 => [v.x, v.y, v.z];
  const rides = new Map<number, Ride>();
  const cuts: Cut[] = [];
  const runs: MountainLayout['runs'] = [];
  const ladders: [P3, P3][] = [];

  for (const s of spaces) for (const n of s.next) cuts.push({ pts: [p3(s.pos), p3(at(n))], w: 1.25, kind: 'trail' });

  /** Lays an ice run through `pts` and returns where a rider sits along it. */
  const run = (pts: THREE.Vector3[]): THREE.Vector3[] => {
    const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal');
    const len = curve.getLength();
    // Keep the pipe clear of the tiles at both ends.
    const trim = 1.15 / len;
    const n = Math.ceil(len / 0.7);
    const line = Array.from({ length: n + 1 }, (_, i) => curve.getPointAt(trim + (i / n) * (1 - trim * 2)));
    // The snow lies a little below the ice so it never pokes through.
    cuts.push({ pts: line.map((v): P3 => [v.x, v.y - 0.16, v.z]), w: RUN_HALF + 0.2, kind: 'run' });
    runs.push({ pts: line.map(p3), half: RUN_HALF });
    return line.filter((_, i) => i % 2 === 0).map((v) => v.clone().setY(v.y + 0.12));
  };
  const chute = (from: number, to: number, bend: number) => {
    const [a, c] = [at(from), at(to)];
    const pts = Array.from({ length: 7 }, (_, i) => {
      const k = i / 6;
      const v = a.clone().lerp(c, k);
      v.x += Math.sin(k * Math.PI) * bend;
      v.y = a.y + (c.y - a.y) * THREE.MathUtils.smoothstep(k, 0.12, 0.88);
      return v;
    });
    rides.set(from, { kind: 'chute', from, to, via: run(pts) });
  };
  /** A ladder up the cliff between a space and one on the terrace above. */
  const ladder = (from: number, to: number, x: number) => {
    const [a, c] = [at(from), at(to)];
    let foot = a.z;
    while (terrace(x, foot) < a.y + 0.35 && foot > c.z) foot -= 0.05;
    let top = foot;
    while (terrace(x, top) < c.y - 0.25 && top > c.z) top -= 0.05;
    const lo: P3 = [x, a.y + 0.1, foot + 0.4];
    const hi: P3 = [x, c.y + 0.15, top + 0.12];
    ladders.push([lo, hi]);
    cuts.push({ pts: [[a.x, a.y, a.z], [x, a.y, foot + 0.5]], w: 0.7, kind: 'lane' }, { pts: [[x, c.y, top - 0.3], [c.x, c.y, c.z]], w: 0.7, kind: 'lane' });
    rides.set(from, {
      kind: 'ladder', from, to,
      via: [new THREE.Vector3(lo[0], lo[1], lo[2] + 0.45), new THREE.Vector3(...hi).add(new THREE.Vector3(0, 0.2, 0.35)), new THREE.Vector3(hi[0], hi[1] + 0.1, hi[2] - 0.6)],
    });
  };
  chute(g.shore[0], g.toLift[0], 0.5);
  chute(g.cave[0], b.id('tarnW'), 0.8);
  chute(g.ridge[3], g.gallery[1], -0.3);
  ladder(g.square[0], g.shore[4], -7);
  ladder(g.ice[2], g.gallery[2], 5.2);

  /** Foot of the cliff above a terrace of height `y`, at `x`. */
  const cliffFoot = (x: number, z: number, y: number): P3 => {
    while (terrace(x, z) < y + 0.3) z -= 0.05;
    return [x, y, z];
  };
  const icefalls = [cliffFoot(-1.6, 3, T1), cliffFoot(15.6, 13, 0), cliffFoot(-10.4, -5, T2), cliffFoot(-14.2, 13, 0), cliffFoot(8.4, 3, T1)];

  const top = b.id('toboggan');
  const toboggan: Ride = {
    kind: 'toboggan', from: top, to: b.id('east'),
    via: run([
      at(top).clone(), ...([[11.5, 12.5, -23], [19, 11.4, -22.2], [26.4, 10, -17.6], [28.6, 7.9, -9.6], [27.6, 5.8, -1.6], [29.2, 3.7, 6.4], [28.6, 1.7, 14.4], [29, 0.5, 21], [25.4, 0.12, 25.8], [17.5, 0.08, 27.6], [11, 0.05, 27]] as P3[]).map((p) => new THREE.Vector3(...p)),
      at(b.id('east')).clone(),
    ]),
  };
  const side = new THREE.Vector3(LIFT.gauge, 0, 0);
  const seat = new THREE.Vector3(0, -LIFT.drop + 0.12, 0.05);
  const lift: Ride = {
    kind: 'lift', from: b.id('lift'), to: b.id('ridgeE'),
    via: [LIFT.base.clone().sub(side).add(seat).add(new THREE.Vector3(0, -0.4, 1.4)), ...[0.04, 0.35, 0.65, 0.95].map((k) => LIFT.base.clone().lerp(LIFT.top, k).sub(side).add(seat)), new THREE.Vector3(20, TIER[3] + 0.9, -13.4)],
  };

  const exposed = (s: Space, sign: number) => s.pos.y > 2.4 && s.pos.x * sign > 7.4 && s.id !== top;
  const face = (sign: number, to: string, centre: P3) => ({ spaces: new Set(spaces.filter((s) => exposed(s, sign)).map((s) => s.id)), to: b.id(to), centre: new THREE.Vector3(...centre) });
  const stairs = [[b.id('fork'), ...g.stair, b.id('ridge')], [b.id('ridge'), ...g.summitTrail, b.id('summit')], [b.id('lift'), ...g.ramp1, b.id('tarnE')], [b.id('tarnW'), ...g.ramp2, b.id('caveW')], [b.id('caveE'), ...g.ramp3, b.id('ridgeE')]]
    .flatMap((ids) => ids.slice(1).map((id, i): [P3, P3] => [p3(at(ids[i])), p3(at(id))]))
    .filter(([a, c]) => Math.abs(c[1] - a[1]) > 0.5);

  return {
    spaces, startId: b.id('start'), summit: b.id('summit'), lift, toboggan, rides, cuts, runs, ladders, stairs, icefalls,
    faces: { west: face(-1, 'start', [-15, 5, 0]), east: face(1, 'east', [15, 5, 0]) },
    height: terrace,
  };
}
