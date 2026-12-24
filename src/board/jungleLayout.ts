import { BoardBuilder } from './graph';
import type { Space } from './types';

/*
 * The paths of the Jade Temple. The river winds through in an S, cutting the
 * jungle in two: the outer bank (camp, east shore, temple terrace) and the
 * inner one (the middle strip and the west). Six rope bridges cut straight
 * across; with all of them down there is still one long way round:
 *
 *   camp -> east shore -> terrace -> up the temple -> jade slide -> west
 *        -> old stone bridge -> camp
 *
 *            falls   [ TEMPLE ]
 *      west ~~~~ nw -- p -- n2 ----- ne
 *       |      b3|   b1|   b2|        |
 *      w1 --- mw --- mc -- me -- mx ==c== e2
 *       |  ~~~~~~~~~~~a1~~~~~~a2~~~~~~|
 *      wb == beach -- S -- ja ---- se-+
 */

export const TERRACE_H = 2.1;
/** Front of the temple stairs on the ground. Everything on the temple is measured back from here. */
export const TEMPLE: [number, number] = [0, -6.2];

export interface BridgeSpot {
  name: string;
  /** Junction it leaves from, the space in the middle, and the far side. */
  from: number;
  mid: number;
  to: number;
}

export interface JungleMap {
  spaces: Space[];
  startId: number;
  bridges: BridgeSpot[];
  /** The altar at the top of the temple. */
  altar: number;
  /** Top of the slide, and where it comes out. */
  slide: number;
  slideEnd: number;
  /** The sealed tunnel, which comes out at the altar. */
  tunnel: number;
  /** Where the river washes people up. */
  beach: number;
}

export function jungleMap(): JungleMap {
  const [tx, tz] = TEMPLE;
  const b = new BoardBuilder()
    // Camp and south bank.
    .node('start', [-1, 15.8], 'S')
    .node('ja', [3.4, 12.9], 'B')
    .node('t', [8, 13.6], 'B')
    .node('se', [12.6, 12.8], 'H')
    // East shore.
    .node('e2', [25.6, 2.8], 'B')
    // Temple terrace.
    .node('n2', [12.2, -6.2], 'I')
    .node('p', [tx, tz + 1.4], 'B')
    .node('nw', [-8.2, -5.2], 'B')
    // On the temple.
    .node('t1', [tx, tz - 2.65, TERRACE_H], 'B')
    .node('t2', [tx, tz - 6.3, TERRACE_H * 2], 'I*')
    .node('altar', [tx, tz - 10, TERRACE_H * 3], 'B')
    .node('slide', [tx - 2.95, tz - 10.2, TERRACE_H * 3], 'B')
    .node('l1', [tx - 3.7, tz - 2.65, TERRACE_H], 'I')
    .node('l2', [tx - 7.2, tz - 2.65, TERRACE_H], 'B')
    // Middle strip.
    .node('mx', [16.4, 3.2], 'B')
    .node('me', [11.6, 3.5], 'B')
    .node('ma', [3.4, 3.7], 'B')
    .node('mc', [0, 3], 'H')
    .node('mw', [-8.2, 3.4], 'B')
    // West.
    .node('w1', [-14.6, 1.6], 'B')
    .node('wb', [-17.4, 7.2], 'R')
    .node('beach', [-16, 14.6], 'B')
    .node('tunnel', [8.9, 18.4], 'B')
    // The long way round.
    .link('start', 'ja', [], 'B')
    .link('ja', 't', [], 'I')
    .link('t', 'se', [], 'R')
    .link('se', 'e2', [[17.5, 13.2], [22.5, 11.4], [25.4, 7.6]], 'B V B* R B H')
    .link('e2', 'n2', [[25.6, -1.6], [22.6, -5.6], [17.5, -7]], 'B B* P B R')
    .link('n2', 'p', [], 'B* H B')
    .link('p', 't1', [], '')
    .link('t1', 't2', [], '')
    .link('t2', 'altar', [], '')
    .link('altar', 'slide', [], '')
    .link('slide', 'w1', [], '')
    // Round the west shore: short, or past the great stone Keeper.
    .link('w1', 'wb', [], 'B')
    .link('w1', 'wb', [[-18.4, -1.6], [-23, -2.8], [-27, 0.6], [-26.6, 5], [-22.4, 7.4]], 'I B H B* T B B* B')
    .link('wb', 'beach', [], 'B B')
    .link('beach', 'start', [[-11.6, 17], [-6, 17.2]], 'P B B* R B H')
    // Along the terrace and up the ledge.
    .link('p', 'nw', [], 'R B')
    .link('nw', 'l2', [[-11.4, -7.4], [-10.8, -8.85, 0.6]], 'H')
    .link('l2', 'l1', [], '')
    .link('l1', 't1', [], '')
    // Middle strip, flowing west.
    .link('mx', 'me', [], 'I')
    .link('me', 'ma', [], 'B V')
    .link('ma', 'mc', [], '')
    .link('mc', 'mw', [], 'R B')
    .link('mw', 'w1', [], 'H');

  const bridges: BridgeSpot[] = [];
  const bridge = (name: string, from: string, to: string, code: string) => {
    const ids: number[] = [];
    b.link(from, to, [], code, { ids });
    bridges.push({ name, from: b.id(from), mid: ids[0], to: b.id(to) });
  };
  bridge('Parrot Bridge', 'ja', 'ma', 'B');
  bridge('Fern Bridge', 'se', 'me', 'I');
  bridge('Sunrise Bridge', 'e2', 'mx', 'B');
  bridge('Keeper Bridge', 'mc', 'p', 'B');
  bridge('Lotus Bridge', 'me', 'n2', 'R');
  bridge('Mist Bridge', 'nw', 'mw', 'I');

  // The sealed tunnel: only a Skeleton Key opens it.
  b.link('t', 'tunnel', [], '', { gate: true }).link('tunnel', 'altar', [], '');
  return {
    spaces: b.spaces,
    startId: b.id('start'),
    bridges,
    altar: b.id('altar'),
    slide: b.id('slide'),
    slideEnd: b.id('w1'),
    tunnel: b.id('tunnel'),
    beach: b.id('beach'),
  };
}
