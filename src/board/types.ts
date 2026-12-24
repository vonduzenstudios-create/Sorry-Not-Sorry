import type * as THREE from 'three';
import type { SfxName } from '../audio/sfx';
import type { Song } from '../audio/sequencer';
import type { Pose } from '../characters/character';
import type { Rng } from '../core/rng';
import type { BoardPlayer } from '../scenes/board';
import type { makeGate } from './gate';

export type SpaceType = 'start' | 'blue' | 'red' | 'happening' | 'item' | 'battle' | 'villain' | 'shop';

export interface Space {
  id: number;
  type: SpaceType;
  /** World position of the tile's base. Spaces may sit at any height. */
  pos: THREE.Vector3;
  /** Ids of the spaces you can move to next. More than one = a junction. */
  next: number[];
  /** The star can appear here. */
  starCandidate: boolean;
  /** A locked gate stands at the entrance to this space; a Skeleton Key opens it. */
  gate?: boolean;
  /** Free for a board's own rules: which room, island or level this belongs to. */
  tag?: string;
}

/** A board's data plus the board-specific pieces (scenery, music, happening event). */
export interface BoardDef {
  id: string;
  name: string;
  spaces: Space[];
  startId: number;
  song: Song;
  /** Adds water, islands, props... to the scene. */
  buildScenery(scene: THREE.Scene, spaces: Space[]): void;
  /** Animated scenery bits (waves, flags). */
  updateScenery?(t: number): void;
  /** Sky gradient (top, bottom). */
  sky: [number, number];
  happening: {
    title: string;
    description: string;
    /** How the player travels: flung through the air, or teleported. */
    style: 'launch' | 'warp';
  };
  /** One line on how this board works, shown after the welcome. */
  intro?: string;
  /** What the opening shot looks at, and from how far (2.6 by default). */
  overview?: { at: THREE.Vector3; zoom: number };
  /** The board draws its own tiles in `buildScenery`. */
  ownTiles?: boolean;
  /** A gate in the board's own style. */
  makeGate?: typeof makeGate;
  /** Mechanics of this board alone: tides, trains, falling bridges... */
  rules?(ctx: BoardContext): BoardRules;
}

/**
 * A board's own mechanics. Hooks run inside the turn flow on every online
 * peer at once, so they must draw randomness from `ctx.rng` only and keep
 * everything that affects play in the state `save` returns.
 *
 * Rules may rewrite `next` and `pos` on any space at any time, as long as they
 * call `ctx.pathsChanged()` afterwards. Tiles and stepping stones are built
 * before `rules` runs, so a layout should list every path that can ever open
 * and let the rules close the ones that start shut.
 */
export interface BoardRules {
  /** Everything needed to rebuild the current state, as plain JSON. */
  save(): unknown;
  /** Jumps straight to a saved state: paths, props and all. Must not animate. */
  load(state: unknown): void;
  /** Before the first turn of every round, round 1 included. */
  roundStart?(turn: number): Promise<void>;
  /** At the top of a player's turn, before items and the dice. */
  turnStart?(p: BoardPlayer): Promise<void>;
  /**
   * The player just walked onto `p.spaceId`, coming from space `from`.
   * 'stop' ends the walk here and the space takes effect; 'out' ends the
   * turn at once, with no space effect. A knockout through `ctx.hurt` counts
   * as 'out'. If the player was moved, the walk goes on from the new space.
   */
  step?(p: BoardPlayer, from: number): Promise<'stop' | 'out' | void>;
  /** The player ended a walk here. Return true to replace the space's usual effect. */
  land?(p: BoardPlayer): Promise<boolean | void>;
  /** Replaces the board's launch or warp when a player lands on a green space. */
  happening?(p: BoardPlayer): Promise<void>;
  /** After each player's turn. */
  turnEnd?(p: BoardPlayer): Promise<void>;
  /** Every frame. Looks only: never change play from here. */
  update?(t: number, dt: number): void;
}

/** The parts of the board scene that rules can drive. */
export interface BoardContext {
  readonly spaces: Space[];
  readonly scene: THREE.Scene;
  readonly players: readonly BoardPlayer[];
  readonly rng: Rng;
  /** Shows a line until someone presses A or `auto` seconds pass. */
  say(text: string, auto?: number, speaker?: string): Promise<void>;
  /** Asks a player to choose; a CPU picks `cpu`. Resolves to the option's index. */
  ask(p: BoardPlayer, prompt: string, options: string[], cpu: number): Promise<number>;
  focus(at: THREE.Vector3): void;
  /** Camera distance: 1 is normal play, about 2.6 shows the whole board. */
  zoom(k: number): void;
  tween(seconds: number, step: (k: number) => void, ease?: (k: number) => number): Promise<void>;
  sleep(seconds: number): Promise<void>;
  sound(name: SfxName): void;
  /** Pays (or, below zero, charges) coins with the usual fanfare. */
  coins(p: BoardPlayer, amount: number): Promise<void>;
  /** Board damage. Resolves true if it knocked the player out and sent them to the start. */
  hurt(p: BoardPlayer, damage: number): Promise<boolean>;
  /** One ordinary step to a neighboring space, without its effects. */
  walk(p: BoardPlayer, to: number): Promise<void>;
  /** Moves a player along a curve through `via` to a space: rides, slides, currents. */
  carry(p: BoardPlayer, to: number, via: THREE.Vector3[], seconds: number, pose?: Pose): Promise<void>;
  /** Shrinks away and pops up again elsewhere. */
  warp(p: BoardPlayer, to: number): Promise<void>;
  /** Puts a player on a space without ceremony, sliding into place; for rides you animate yourself. */
  place(p: BoardPlayer, to: number): void;
  /** Steps along open paths, or Infinity. */
  distance(from: number, to: number): number;
  /** Offers the star if the player stands on its space. Walking does this by itself; use it after moving a player outside a walk. */
  offerStar(p: BoardPlayer): Promise<void>;
  /** Where the star is now; -1 before the first one appears. */
  starSpace(): number;
  /** Call after editing any space's `next` or `pos`. Whatever stands on a moved space goes along; cheap enough for every frame. */
  pathsChanged(): void;
  /** Lets players who share a space shuffle apart. */
  settle(): void;
}
