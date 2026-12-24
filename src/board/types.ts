import type * as THREE from 'three';
import type { SfxName } from '../audio/sfx';
import type { Song } from '../audio/sequencer';
import type { Rng } from '../core/rng';
import type { BoardPlayer } from '../scenes/board';

export type SpaceType = 'start' | 'blue' | 'red' | 'happening' | 'item' | 'battle' | 'villain' | 'shop';

export interface Space {
  id: number;
  type: SpaceType;
  /** World position. y is the height of the ground the tile stands on (0 on flat boards). */
  pos: THREE.Vector3;
  /**
   * Ids of the spaces you can move to next. More than one = a junction.
   * A board's rules may rewrite this during play (see BoardRules), but every
   * space must always keep at least one exit and a route to every star.
   */
  next: number[];
  /** The star can appear here. */
  starCandidate: boolean;
  /** A locked gate stands at the entrance to this space; a Skeleton Key opens it. */
  gate?: boolean;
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
  /** Moving parts: paths that shift, rides, hazards. Leave out for a plain board. */
  rules?: BoardRules;
  /** Sky gradient (top, bottom). */
  sky: [number, number];
  happening: {
    title: string;
    description: string;
    /** How the player travels: flung through the air, or teleported. */
    style: 'launch' | 'warp';
  };
}

/**
 * What a board's rules can do to the game in progress. Everything is
 * deterministic: draw random numbers from `rng` only, and wait only with
 * these methods, so online players stay in step.
 */
export interface BoardApi {
  readonly rng: Rng;
  readonly spaces: Space[];
  readonly players: readonly BoardPlayer[];
  /** Round number, from 1. */
  readonly turn: number;
  /** Where the star is, or -1. */
  readonly starSpace: number;
  say(text: string, speaker?: string, auto?: number): Promise<void>;
  /** Asks a player to pick an option; CPUs take `cpuChoice`. */
  ask(p: BoardPlayer, prompt: string, options: string[], cpuChoice: number): Promise<number>;
  sleep(seconds: number): Promise<void>;
  /** Calls `fn` with eased progress 0..1 every frame. */
  tween(seconds: number, fn: (k: number) => void, ease?: (k: number) => number): Promise<void>;
  play(sound: SfxName): void;
  /** Points the camera at a spot; `zoom` above 1 pulls back (1 is normal play). */
  focus(at: THREE.Vector3, zoom?: number): void;
  changeCoins(p: BoardPlayer, amount: number): Promise<void>;
  /** Board damage. Resolves true if it knocked the player out. */
  hurt(p: BoardPlayer, damage: number): Promise<boolean>;
  /** Vanish here, pop up there. */
  warp(p: BoardPlayer, spaceId: number): Promise<void>;
  /** Records that a player now stands on `spaceId`, after the board moved the character itself. */
  setSpace(p: BoardPlayer, spaceId: number): void;
  /** Offers the star if it is where the player stands. */
  offerStar(p: BoardPlayer): Promise<void>;
  /** Call after changing any `next`, so attack ranges follow the new paths. */
  pathsChanged(): void;
}

/**
 * Optional game rules for one board. `state` is included in the online
 * snapshot: it must be plain JSON and hold everything that shapes play, and
 * `load` must put both the paths and the scenery into that state at once.
 */
export interface BoardRules {
  /**
   * Called once, after the scenery and tiles are built. Until then `next` can
   * list every link the board will ever have, so stepping stones and gates
   * get built for all of them. Set the opening paths here.
   */
  start?(api: BoardApi): void;
  state(): unknown;
  load(state: unknown): void;
  /** Before the first player's turn each round. */
  beforeRound?(api: BoardApi): Promise<void>;
  /** After each step of a move. The rest of the move goes on from wherever the player is now. */
  onPass?(api: BoardApi, p: BoardPlayer): Promise<void>;
  /** On stopping at a space. Return true to replace the space's usual effect. */
  onLand?(api: BoardApi, p: BoardPlayer): Promise<boolean>;
  /** Replaces the usual warp or launch on event spaces. */
  happening?(api: BoardApi, p: BoardPlayer): Promise<void>;
}
