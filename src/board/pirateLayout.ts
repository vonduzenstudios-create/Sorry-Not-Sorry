import * as THREE from 'three';
import { BoardBuilder } from './graph';
import type { Space } from './types';

/*
 * The Cove is an archipelago, not a ring: five islands, each with its own
 * little circuit, joined by crossings that depend on the tide.
 *
 *   Low tide   three sandbars rise out of the sea; the moored barges sink
 *              too low to step onto, so the jetties are cut off.
 *   High tide  the sandbars drown; the barges float level with the jetties.
 *
 * Rope bridges and the treasure pier are always open. Every junction keeps a
 * way forward at either tide, and every crossing leads ashore once you are on
 * it, so nobody can be stranded.
 */

export type Tide = 'low' | 'high';

/** Ground level of a sandbar: awash at high tide, dry at low. */
export const BAR_Y = -0.6;

export interface Crossing {
  name: string;
  tide: Tide;
  /** Junction it leaves from, the spaces along it, and where it lands. */
  from: number;
  ids: number[];
  to: number;
}

export interface CoveLayout {
  spaces: Space[];
  startId: number;
  crossings: Crossing[];
  /** Spaces lying on sand below the high-water mark. */
  bars: Set<number>;
  /** Spaces carried by jetties, piers and bridges rather than land. */
  decks: Map<number, 'jetty' | 'rope' | 'ghost'>;
}

export function coveLayout(): CoveLayout {
  const b = new BoardBuilder();
  // Port Gull, the home island in the south-west.
  b.node('port', [-18.5, 13.6], 'S')
    .node('portEast', [-11.2, 8.4], 'B')
    .node('portNorth', [-17, 2.4], 'B')
    .node('portWest', [-25.8, 7.4], 'B');
  // Treasure atoll in the middle of the lagoon.
  // No star on the atoll: at high tide nobody can get onto it.
  b.node('atollNorth', [-0.8, 0.2], 'I').node('atollWest', [-1.6, 4], 'B').node('atollEast', [4.8, 4.2], 'H');
  // Cannon Key in the east, built around the fort.
  b.node('keyWest', [12.2, 3.2], 'B').node('keySouth', [13, 9.8], 'B').node('keyEast', [25.4, 7.4], 'B').node('keyNorth', [24, -1.6], 'B');
  // Skull Island across the north: a low shore road and a climb over the top.
  b.node('skullEast', [10.4, -11.4], 'B').node('skullShore', [-1, -9.6], 'B').node('skullWest', [-13, -11], 'B');
  // The keeper's rock.
  b.node('rockNorth', [-23, -9.4], 'H').node('rockSouth', [-26.4, -4], 'B*');

  b.link('port', 'portEast', [[-13.6, 12.4]], 'B R');
  b.link('portEast', 'portNorth', [[-12, 4]], 'P I');
  b.link('portNorth', 'portWest', [[-23, 3.4]], 'B* R');
  b.link('portWest', 'port', [[-23.6, 12.2]], 'H B');

  b.link('atollNorth', 'atollWest', [[-2, 2]], '');
  b.link('atollWest', 'atollEast', [[1.4, 6.6]], 'V');
  const pier: number[] = [];
  b.link('atollEast', 'keyWest', [[8.5, 4]], 'B R', { ids: pier });

  b.link('keyWest', 'keySouth', [[11.6, 6.6]], 'I');
  b.link('keySouth', 'keyEast', [[19, 12.4]], 'B R B* H');
  b.link('keyEast', 'keyNorth', [[26, 2.6]], 'T B');
  b.link('keyNorth', 'keyWest', [[19.4, -4.1], [14.6, -2.9]], 'R B* H B');
  // Through the fort's own courtyard, for anyone holding a key.
  b.link('keyEast', 'keyWest', [[22.6, 4.9], [18.8, 4.6], [15, 4.2]], 'I B I B', { gate: true });

  b.link('skullEast', 'skullShore', [[5, -11.6]], 'R H B');
  b.link('skullShore', 'skullWest', [[-7, -11.4]], 'P B* R');
  b.link('skullWest', 'skullEast', [[-15.6, -15.6, 1.1], [-9.5, -19, 2.3], [-2, -19.6, 2.5], [5, -18.8, 2.2], [10.2, -15.4, 0.9]], 'B T B V B* I B R');
  const ropes: number[] = [];
  b.link('skullWest', 'rockNorth', [[-18, -11]], 'B R', { ids: ropes });
  b.link('rockNorth', 'rockSouth', [[-26, -7.6]], 'I');
  b.link('rockSouth', 'portWest', [[-27, 2]], 'B H B', { ids: ropes });

  const crossings: Crossing[] = [];
  const cross = (name: string, tide: Tide, a: string, z: string, via: [number, number, number?][], types: string) => {
    const ids: number[] = [];
    b.link(a, z, via, types, { ids });
    if (tide === 'high') spread(b.spaces, b.id(a), ids, b.id(z), via);
    crossings.push({ name, tide, from: b.id(a), ids, to: b.id(z) });
  };
  cross('Gull Bar', 'low', 'portEast', 'atollWest', [[-6.4, 7, BAR_Y]], 'B R B');
  cross('Skull Bar', 'low', 'skullShore', 'atollNorth', [[-2.2, -5, BAR_Y]], 'B H');
  cross('Long Bar', 'low', 'keyNorth', 'skullEast', [[25, -8, BAR_Y], [18, -14.8, BAR_Y]], 'B R I B B');
  cross('Long Pier', 'high', 'portEast', 'keySouth', [[-6, 12.4], [3, 13.4]], 'B B R H B B');
  cross('Skull Jetty', 'high', 'portNorth', 'skullWest', [[-13.6, -3.6]], 'B I R');
  cross('Wreck Walk', 'high', 'keyNorth', 'skullEast', [[20.6, -6.2], [15, -8.2]], 'H R B H');

  const bars = new Set<number>();
  const decks: CoveLayout['decks'] = new Map();
  for (const c of crossings) {
    for (const id of c.ids) {
      if (c.tide === 'low') {
        bars.add(id);
        b.spaces[id].pos.y = BAR_Y;
      } else decks.set(id, c.name === 'Wreck Walk' ? 'ghost' : 'jetty');
    }
  }
  for (const id of pier) decks.set(id, 'jetty');
  for (const id of ropes) decks.set(id, 'rope');
  return { spaces: b.spaces, startId: b.id('port'), crossings, bars, decks };
}

/** Water left clear between the shore and a jetty for its barge. */
export const BARGE_GAP = 5.6;

/** Slides a jetty's spaces along so the first stands off from the shore by the barge's gap. */
function spread(spaces: Space[], from: number, ids: number[], to: number, via: [number, number, number?][]): void {
  const curve = new THREE.CatmullRomCurve3([spaces[from].pos, ...via.map(([x, z]) => new THREE.Vector3(x, 0, z)), spaces[to].pos], false, 'centripetal');
  const g = BARGE_GAP / curve.getLength();
  ids.forEach((id, i) => curve.getPointAt(g + ((1 - g) * i) / ids.length, spaces[id].pos));
}

/** Opens the crossings that suit the tide and shuts the rest. */
export function setCrossings(spaces: Space[], crossings: Crossing[], tide: Tide): void {
  for (const c of crossings) {
    const next = spaces[c.from].next;
    const at = next.indexOf(c.ids[0]);
    if (c.tide === tide && at < 0) next.push(c.ids[0]);
    if (c.tide !== tide && at >= 0) next.splice(at, 1);
  }
  // Same order on every peer whichever tide came first.
  for (const c of crossings) spaces[c.from].next.sort((a, b) => a - b);
}
