import * as THREE from 'three';
import type { BoardPlayer } from '../../scenes/board';
import type { BoardContext, BoardRules } from '../types';
import { distance } from '../graph';
import { CROSSINGS, STATIONS, trackPoint, trackYaw, wrap, type Trail } from './layout';
import { TRAIN_NOSE, type Train } from './railway';

/*
 * The Gulch Express. It waits at one of four stations and runs to the next at
 * the start of every round, scooping up anyone standing on a level crossing
 * along the way. Walk past while it's in and you can buy a ride; land on a
 * lever space and you decide where it runs.
 */

export const FARE = 5;
const TOLL = 3;
/** Spaces a ticket has to save before a CPU buys one. */
const WORTH_IT = 4;

/** What the rules move about on the board. */
export interface Stage {
  train: Train;
  /** Red lamps by crossing index. */
  lamps: { at: number; sprite: THREE.Sprite }[];
  /** Signals by the lever space they stand beside. */
  signals: Map<number, { arm: THREE.Object3D; lever: THREE.Object3D }>;
}

export function expressRules(ctx: BoardContext, trail: Trail, stage: Stage): BoardRules {
  /** Station the train is standing at. The only thing that affects play. */
  let stop = 1;
  let at = STATIONS[stop].s;
  let running = false;
  stage.train.place(at);

  const spaceOf = (i: number) => trail.id[STATIONS[i].node];
  const others = () => STATIONS.map((_, i) => (stop + 1 + i) % STATIONS.length).slice(0, -1);

  /** Players the train would catch on the way to station `to`, with how far it runs before it does. */
  const inTheWay = (to: number, riding?: BoardPlayer): { p: BoardPlayer; after: number }[] => {
    const far = wrap(STATIONS[to].s - STATIONS[stop].s);
    const hits = new Map<BoardPlayer, number>();
    for (const c of CROSSINGS) {
      const after = wrap(c.s - STATIONS[stop].s - TRAIN_NOSE);
      if (after > far) continue;
      for (const p of ctx.players) if (p !== riding && p.spaceId === trail.id[c.node]) hits.set(p, Math.min(after, hits.get(p) ?? Infinity));
    }
    return [...hits].map(([p, after]) => ({ p, after }));
  };

  const run = async (to: number, rider?: BoardPlayer): Promise<void> => {
    const from = STATIONS[stop].s;
    const far = wrap(STATIONS[to].s - from);
    const hits = inTheWay(to, rider);
    const swept = new Set<BoardPlayer>();
    const p0 = new THREE.Vector3();
    running = true;
    ctx.sound('whistle');
    ctx.zoom(1.45);
    await ctx.tween(1.4 + far / 13, (k) => {
      at = from + far * k;
      stage.train.place(at);
      if (rider) {
        rider.character.position.copy(stage.train.seat);
        rider.character.rotation.y = trackYaw(at - 2) + Math.PI / 2;
      }
      for (const [i, { p, after }] of hits.entries()) {
        if (far * k < after) continue;
        if (!swept.has(p)) {
          swept.add(p);
          delete p.character.userData.slide;
          p.character.pose = 'jump';
          p.character.setExpression('surprised');
          ctx.sound('boom');
        }
        // Perched on the cowcatcher for the rest of the trip.
        const s = at + TRAIN_NOSE - 0.35 + i * 0.25;
        trackPoint(s, p.character.position).setY(1 + i * 0.5);
        p.character.rotation.y = trackYaw(s) + Math.PI / 2;
      }
      ctx.focus(trackPoint(at + 1.5, p0));
    });
    stop = to;
    at = STATIONS[to].s;
    running = false;
    ctx.sound('pop');
    ctx.zoom(1);
    if (rider) await ctx.carry(rider, spaceOf(to), [], 0.45, 'jump');
    for (const { p } of hits) {
      const mid = p.character.position.clone().lerp(ctx.spaces[spaceOf(to)].pos, 0.5).setY(3);
      await ctx.carry(p, spaceOf(to), [mid], 0.7, 'jump');
      p.character.setExpression('sad');
    }
    ctx.settle();
    if (hits.length) {
      const names = hits.map(({ p }) => p.character.def.name).join(' and ');
      await ctx.say(`The Express scooped ${names} off the tracks and dropped them at ${STATIONS[to].name}!`, 1.6);
      await Promise.all(hits.map(({ p }) => ctx.coins(p, -TOLL)));
      for (const { p } of hits) p.character.setExpression('neutral');
    }
  };

  /** Best station for a CPU to ride to, or null if its own feet will do. */
  const cpuTicket = (p: BoardPlayer): number | null => {
    const star = ctx.starSpace();
    if (star < 0) return null;
    const toStar = (from: number) => distance(ctx.spaces, from, star, p.item === 'key');
    const best = others().reduce((a, b) => (toStar(spaceOf(b)) < toStar(spaceOf(a)) ? b : a));
    const saved = toStar(p.spaceId) - toStar(spaceOf(best));
    // Not worth a ticket if it leaves too little for the star it's chasing.
    const keen = p.coins - FARE >= 20 ? WORTH_IT : WORTH_IT * 2;
    return saved >= keen ? best : null;
  };

  return {
    save: () => ({ stop }),
    load(state) {
      stop = (state as { stop: number }).stop;
      at = STATIONS[stop].s;
      running = false;
      stage.train.place(at);
    },

    async roundStart(turn) {
      if (turn === 1) return;
      const to = (stop + 1) % STATIONS.length;
      ctx.focus(trackPoint(at));
      await ctx.say(`All aboard! The Gulch Express departs for ${STATIONS[to].name}.`, 1.3);
      await run(to);
      await ctx.sleep(0.3);
    },

    async step(p) {
      if (p.spaceId !== spaceOf(stop) || p.coins < FARE) return;
      const choices = others();
      const cpu = p.seat.controller ? null : cpuTicket(p);
      if (!p.seat.controller && cpu === null) return;
      const pick = await ctx.ask(p, `The Express is in! Ride for ${FARE} coins?`, [...choices.map((i) => STATIONS[i].name), 'Keep walking'], cpu === null ? choices.length : choices.indexOf(cpu));
      if (pick >= choices.length) return;
      await ctx.coins(p, -FARE);
      const ch = p.character;
      const from = ch.position.clone();
      ch.pose = 'jump';
      ctx.sound('jump');
      await ctx.tween(0.4, (k) => {
        ch.position.lerpVectors(from, stage.train.seat, k);
        ch.position.y += Math.sin(k * Math.PI) * 0.9;
      });
      ch.pose = 'cheer';
      ch.setExpression('happy');
      await run(choices[pick], p);
      ch.setExpression('determined');
    },

    async happening(p) {
      const choices = others();
      // CPUs send it wherever it will sweep up the most rivals.
      const caught = choices.map((i) => inTheWay(i).length);
      const cpu = caught.indexOf(Math.max(...caught));
      const pick = choices[await ctx.ask(p, 'Throw the signal! Where should the Express run?', choices.map((i) => STATIONS[i].name), cpu)];
      const signal = stage.signals.get(p.spaceId);
      ctx.sound('confirm');
      if (signal) {
        await ctx.tween(0.45, (k) => {
          signal.lever.rotation.x = -0.4 + k * 0.8;
          signal.arm.rotation.z = -k * 0.75;
        });
      }
      ctx.focus(trackPoint(at));
      await ctx.sleep(0.5);
      await run(pick);
      if (signal) {
        void ctx.tween(0.6, (k) => {
          signal.lever.rotation.x = 0.4 - k * 0.8;
          signal.arm.rotation.z = (k - 1) * 0.75;
        });
      }
    },

    update(t) {
      stage.train.update(t);
      for (const { at: i, sprite } of stage.lamps) {
        // Lamps flash from just before the train arrives until its tail clears.
        const gap = wrap(CROSSINGS[i].s - at + 7);
        const twin = CROSSINGS.find((c, j) => j !== i && c.node === CROSSINGS[i].node);
        const near = running && (gap < 22 || (twin !== undefined && wrap(twin.s - at + 7) < 22));
        sprite.material.opacity = near && Math.sin(t * 13) * (sprite.userData.side as number) > 0 ? 0.95 : 0;
      }
    },
  };
}
