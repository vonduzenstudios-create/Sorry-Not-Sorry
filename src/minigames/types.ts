import * as THREE from 'three';
import type { Character } from '../characters/character';
import type { Game } from '../core/game';
import type { Controller } from '../input/input';
import type { Song } from '../audio/sequencer';

export type MinigameKind = 'ffa' | '2v2' | '1v3';
/** Why a minigame is being played: end of round, a battle space or a duel. */
export type MinigameMode = 'round' | 'battle' | 'duel';

export interface MinigamePlayer {
  /** Seat index on the board, used to report winners back. */
  seat: number;
  character: Character;
  controller: Controller | null;
  /** 2v2: 0 or 1. 1v3: the solo player is team 0. FFA: own index. */
  team: number;
  alive: boolean;
  /** Free slot for per-game state (velocity, score...). */
  data: Record<string, unknown>;
}

export interface MinigameDef {
  id: string;
  name: string;
  kind: MinigameKind;
  rules: string;
  controls: string;
  /** FFA game that also works one on one, so it can host duels. */
  duel?: boolean;
  /** Its own theme; games without one share the FFA or team theme. */
  song?: Song;
  create(): Minigame;
}

/** How a minigame ended: who won, and everyone's finishing place. */
export interface MinigameResult {
  /** Seats that take the reward. In team games, the whole winning team. */
  winners: number[];
  /** Seats grouped by place, best first; players in one group tied. */
  placement: number[][];
}

/**
 * Base for every minigame. Subclasses build their arena in `setup`, run the
 * game in `play`, and call `finish(winners)` when it's decided. If time runs
 * out first, `timeout()` picks the winners.
 */
export abstract class Minigame {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(40, 1, 0.1, 500);
  game!: Game;
  players: MinigamePlayer[] = [];
  /** Seconds of play allowed; the runner shows the countdown clock. */
  abstract readonly timeLimit: number;
  t = 0;
  winners: number[] | null = null;
  /** HTML layer for minigame-specific HUD (scores, callouts). */
  overlay!: HTMLDivElement;
  /** When each knocked-out player went down, for survival order. */
  private outAt = new Map<MinigamePlayer, number>();

  init(game: Game, players: MinigamePlayer[], overlay: HTMLDivElement): void {
    this.game = game;
    this.players = players;
    this.overlay = overlay;
    for (const p of players) this.scene.add(p.character);
    this.setup();
  }

  protected abstract setup(): void;
  /** One frame of gameplay. */
  abstract play(dt: number): void;
  /** Winners (seat numbers) when the clock hits zero. */
  abstract timeout(): number[];

  /**
   * How well a player did, beyond winning: higher is better, and arrays
   * compare entry by entry. Games with points, laps or health override it;
   * elimination games can leave it and rank by who survived longest.
   */
  protected standing(_p: MinigamePlayer): number | number[] {
    return 0;
  }

  /** Notes who just got knocked out. The runner calls it every play frame. */
  trackOuts(): void {
    for (const p of this.players) {
      if (p.alive) this.outAt.delete(p);
      else if (!this.outAt.has(p)) this.outAt.set(p, this.t);
    }
  }

  /** Full finishing order: winners, then standing, then who lasted longest. */
  placement(winners: number[]): number[][] {
    this.trackOuts();
    const key = (p: MinigamePlayer): number[] => [
      winners.includes(p.seat) ? 1 : 0,
      ...[this.standing(p)].flat(),
      this.outAt.get(p) ?? Infinity,
    ];
    const cmp = (a: number[], b: number[]): number => {
      for (let i = 0; i < Math.max(a.length, b.length); i++) {
        const d = (b[i] ?? 0) - (a[i] ?? 0);
        if (d !== 0 && !Number.isNaN(d)) return d;
      }
      return 0;
    };
    const ranked = this.players.map((p) => ({ seat: p.seat, key: key(p) })).sort((a, b) => cmp(a.key, b.key));
    const groups: number[][] = [];
    ranked.forEach((r, i) => {
      if (i > 0 && cmp(ranked[i - 1].key, r.key) === 0) groups[groups.length - 1].push(r.seat);
      else groups.push([r.seat]);
    });
    return groups;
  }

  /** Runs every frame, before and after play too: animation only. */
  animate(dt: number): void {
    this.t += dt;
    for (const p of this.players) p.character.update(dt);
  }

  protected finish(winners: MinigamePlayer[]): void {
    if (this.winners) return;
    this.winners = winners.map((p) => p.seat);
  }

  get alive(): MinigamePlayer[] {
    return this.players.filter((p) => p.alive);
  }

  /**
   * Online desync check: where everyone stands and who is still in. Peers
   * that drift apart mid-game show it here, long before the host's winners
   * would quietly overrule what a guest saw.
   */
  digest(): number {
    let h = Math.round(this.t * 60) ^ ((this.winners?.length ?? -1) << 20);
    const mix = (n: number) => (h = Math.imul(h ^ n, 16777619));
    for (const p of this.players) {
      const at = p.character.position;
      mix(Math.round(at.x * 100));
      mix(Math.round(at.z * 100));
      mix(+p.alive);
    }
    return h >>> 0;
  }
}
