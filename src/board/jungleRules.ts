import * as THREE from 'three';
import { linear } from '../core/tasks';
import type { BoardPlayer } from '../scenes/board';
import { makePile } from './combat';
import { HOLDS, type RopeBridge } from './jungleBridge';
import type { JungleMap } from './jungleLayout';
import { riverAt, riverCurve, WATER_Y } from './jungleTerrain';
import type { BoardContext, BoardRules } from './types';

/** Rounds a fallen bridge stays down. */
const REGROW = 2;
const OFFERING = 3;

interface State {
  bridges: { /** Crossings so far. */ wear: number; /** Rounds until it grows back; 0 = standing. */ down: number }[];
  /** Coins waiting at the altar. */
  offering: number;
}

/**
 * Bridges snap after two crossings and take whoever is on them downstream;
 * vines rebuild them two rounds later. Green spaces wake the Keeper, who
 * swaps every bridge at once. The altar collects coins until someone climbs up.
 */
export function jungleRules(ctx: BoardContext, map: JungleMap, bridges: RopeBridge[], slide: THREE.Curve<THREE.Vector3>, pileAt: THREE.Object3D): BoardRules {
  // Two bridges start in the river, so the first laps already differ.
  let s: State = { bridges: map.bridges.map((_, i) => ({ wear: 0, down: i === 2 ? 1 : i === 3 ? 2 : 0 })), offering: 6 };

  /** Opens and closes paths to match the state. */
  const wire = () => {
    map.bridges.forEach((b, i) => {
      const up = s.bridges[i].down === 0;
      // The bridge always comes last, so every peer lists a junction's exits in the same order.
      const trails = ctx.spaces[b.from].next.filter((n) => n !== b.mid);
      ctx.spaces[b.from].next = up ? [...trails, b.mid] : trails;
      ctx.spaces[b.mid].next = up ? [b.to] : [];
    });
    ctx.pathsChanged();
  };
  const show = () => s.bridges.forEach((b, i) => bridges[i].pose(b.down ? 0 : 1, b.wear));
  const showOffering = () => {
    pileAt.clear();
    // Heaps of up to fifteen coins, side by side.
    for (let left = s.offering, i = 0; left > 0 && i < 4; left -= 15, i++) {
      const heap = makePile(left);
      heap.position.set((i % 2) * 0.5 - 0.25, 0, Math.floor(i / 2) * 0.45);
      pileAt.add(heap);
    }
  };
  const reset = () => {
    wire();
    show();
    showOffering();
  };
  reset();

  const middle = (ids: number[]) => ids.reduce((v, i) => v.add(ctx.spaces[map.bridges[i].mid].pos), new THREE.Vector3()).divideScalar(ids.length);

  /** The river takes a player down to the beach by the camp. */
  const washAway = async (p: BoardPlayer) => {
    const from = p.character.position.clone();
    const start = riverAt(from.x, from.z);
    const end = riverAt(ctx.spaces[map.beach].pos.x, ctx.spaces[map.beach].pos.z);
    const n = Math.max(2, Math.round((end - start) * 24));
    const via = [from.clone().setY(WATER_Y - 0.5)];
    for (let i = 1; i <= n; i++) via.push(riverCurve.getPointAt(Math.min(1, start + ((end - start) * i) / n)).setY(WATER_Y - 0.45));
    p.character.setExpression('surprised');
    await ctx.carry(p, map.beach, via, 1.2 + (end - start) * 3.5, 'jump');
  };

  /** Drops and regrows bridges together, then washes away anyone who was aboard. */
  const change = async (fall: number[], grow: number[]) => {
    const aboard = ctx.players.filter((p) => fall.some((i) => map.bridges[i].mid === p.spaceId));
    const worn = fall.map((i) => s.bridges[i].wear);
    for (const i of fall) s.bridges[i] = { wear: 0, down: REGROW };
    for (const i of grow) s.bridges[i] = { wear: 0, down: 0 };
    wire();
    ctx.sound(fall.length ? 'boom' : 'join');
    for (const p of aboard) p.character.setExpression('surprised');
    await ctx.tween(
      1.1,
      (k) => {
        fall.forEach((i, j) => bridges[i].pose(1 - k, worn[j]));
        for (const i of grow) bridges[i].pose(k, 0, true);
      },
      linear,
    );
    show();
    if (!aboard.length) return;
    await Promise.all(aboard.map(washAway));
    ctx.settle();
    for (const p of aboard) {
      ctx.focus(p.character.position);
      await ctx.say(`Splash! ${p.character.def.name} washes up on the beach.`, 1.1);
      await ctx.hurt(p, 2);
    }
  };

  return {
    save: () => structuredClone(s),
    load(state) {
      s = structuredClone(state as State);
      reset();
    },

    async roundStart(turn) {
      if (turn === 1) return;
      s.offering += OFFERING;
      showOffering();
      const back: number[] = [];
      s.bridges.forEach((b, i) => {
        if (b.down > 0 && --b.down === 0) back.push(i);
      });
      if (!back.length) return;
      ctx.focus(middle(back));
      ctx.zoom(back.length > 1 ? 1.9 : 1.3);
      await ctx.sleep(0.6);
      const said = ctx.say(back.length > 1 ? 'The vines have rebuilt some bridges!' : `The vines have rebuilt the ${map.bridges[back[0]].name}!`, 1.8);
      await change([], back);
      await said;
      ctx.zoom(1);
    },

    async step(p, from) {
      // Whoever makes the last crossing gets off just in time.
      const left = map.bridges.findIndex((b) => b.mid === from);
      if (left >= 0 && s.bridges[left].down === 0 && s.bridges[left].wear >= HOLDS) {
        void ctx.say(`Snap! The ${map.bridges[left].name} is gone!`, 1);
        await change([left], []);
        ctx.focus(p.character.position);
      }
      const on = map.bridges.findIndex((b) => b.mid === p.spaceId);
      if (on >= 0) {
        const b = s.bridges[on];
        b.wear++;
        if (b.wear > HOLDS) {
          await ctx.say(`The ${map.bridges[on].name} can't take any more!`, 1);
          await change([on], []);
          return 'stop';
        }
        bridges[on].pose(1, b.wear);
        if (b.wear === HOLDS) ctx.sound('pop');
      }
      if (p.spaceId === map.tunnel) {
        await ctx.say('Down into the dark, and up inside the temple!', 1.2);
        await ctx.warp(p, map.altar);
      }
      if (p.spaceId === map.altar && s.offering > 0) {
        const take = s.offering;
        s.offering = 0;
        showOffering();
        ctx.sound('star');
        await ctx.say(`${p.character.def.name} reaches the altar and claims the Keeper's ${take} coins!`, 1.6);
        await ctx.coins(p, take);
      }
      if (p.spaceId === map.slide) {
        ctx.sound('jump');
        const via = Array.from({ length: 13 }, (_, i) => slide.getPointAt(i / 12).add(new THREE.Vector3(0, -0.3, 0)));
        p.character.setExpression('happy');
        await ctx.carry(p, map.slideEnd, via, 2.2, 'cheer');
        p.character.setExpression('determined');
      }
    },

    async happening() {
      ctx.zoom(2.3);
      ctx.focus(new THREE.Vector3(0, 0, 1));
      await ctx.sleep(0.7);
      const fall: number[] = [];
      const grow: number[] = [];
      s.bridges.forEach((b, i) => (b.down ? grow : fall).push(i));
      await change(fall, grow);
      ctx.zoom(1);
      await ctx.sleep(0.5);
    },

    update(t) {
      for (const b of bridges) b.sway(t);
    },
  };
}
