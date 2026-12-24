import * as THREE from 'three';
import type { BoardPlayer } from '../scenes/board';
import { setCrossings, type CoveLayout, type Tide } from './pirateLayout';
import type { BoardContext, BoardRules } from './types';

/** Rounds between turns of the tide. */
export const TIDE_ROUNDS = 2;
/** Coins in each piece of flotsam. */
const FLOTSAM = 5;

/** What the scenery shows for the rules. */
export interface TideView {
  /** 0 = low water, 1 = high water. */
  setLevel(k: number): void;
  setFlotsam(ids: number[]): void;
}

interface State {
  tide: Tide;
  /** Sandbar spaces with washed-up coins still on them. */
  flotsam: number[];
}

/**
 * The tide turns every two rounds. Low water bares the sandbars and strews
 * them with coins; high water drowns them, washes anyone still out there
 * ashore, and floats the barges that reach the jetties.
 */
export function coveRules(ctx: BoardContext, layout: CoveLayout, view: TideView): BoardRules {
  const state: State = { tide: 'low', flotsam: [] };
  const middle = new THREE.Vector3(0, 0, 1);

  const show = () => {
    setCrossings(ctx.spaces, layout.crossings, state.tide);
    view.setLevel(state.tide === 'high' ? 1 : 0);
    view.setFlotsam(state.flotsam);
  };
  show();
  ctx.pathsChanged();

  /** One find on each sandbar. */
  const strew = () => {
    state.flotsam = layout.crossings.filter((c) => c.tide === 'low').map((c) => ctx.rng.pick(c.ids));
    view.setFlotsam(state.flotsam);
  };

  const washAshore = async (p: BoardPlayer, to: number) => {
    const at = p.character.position;
    const land = ctx.spaces[to].pos;
    ctx.focus(at);
    p.character.setExpression('surprised');
    ctx.sound('pop');
    await ctx.carry(p, to, [at.clone().lerp(land, 0.33).setY(0.1), at.clone().lerp(land, 0.7).setY(0.15)], 1.5, 'jump');
    p.character.setExpression('neutral');
  };

  const turnTide = async () => {
    const rising = state.tide === 'low';
    ctx.focus(middle);
    ctx.zoom(2.5);
    await ctx.say(rising ? 'The tide is coming in! The sandbars are going under!' : 'The tide is going out! The sandbars are rising!', 1.6);
    ctx.sound('boom');
    state.tide = rising ? 'high' : 'low';
    if (rising) state.flotsam = [];
    view.setFlotsam(state.flotsam);
    await ctx.tween(2.6, (k) => {
      const e = k * k * (3 - 2 * k);
      view.setLevel(rising ? e : 1 - e);
    });
    if (!rising) strew();
    show();
    ctx.pathsChanged();
    await ctx.say(rising ? 'The barges are afloat. Take a jetty from any blue pennant!' : 'Barges aground! Cross the sand from any yellow pennant, and grab the coins washed up there.', 2);
    ctx.zoom(1);
    if (!rising) return;
    for (const c of layout.crossings) {
      if (c.tide !== 'low') continue;
      for (const p of ctx.players) {
        if (!c.ids.includes(p.spaceId)) continue;
        await washAshore(p, c.to);
        await ctx.say(`${p.character.def.name} is washed ashore!`, 1.2);
        await ctx.offerStar(p);
      }
    }
    ctx.settle();
  };

  return {
    save: () => ({ tide: state.tide, flotsam: [...state.flotsam] }),
    load: (s) => {
      const saved = s as State;
      state.tide = saved.tide;
      state.flotsam = [...saved.flotsam];
      show();
    },
    roundStart: async (turn) => {
      if (turn === 1) strew();
      else if ((turn - 1) % TIDE_ROUNDS === 0) await turnTide();
      else if (turn % TIDE_ROUNDS === 0) await ctx.say(state.tide === 'low' ? 'High tide next round. Get off the sandbars!' : 'Low tide next round. The barges will be stranded!', 1.6);
    },
    step: async (p) => {
      const at = state.flotsam.indexOf(p.spaceId);
      if (at < 0) return;
      state.flotsam.splice(at, 1);
      view.setFlotsam(state.flotsam);
      await ctx.coins(p, FLOTSAM);
    },
    // Blasted off to dry land, never onto a drowned sandbar.
    happening: async (p) => {
      const from = ctx.spaces[p.spaceId].pos;
      const shut = new Set(layout.crossings.filter((c) => c.tide !== state.tide).flatMap((c) => c.ids));
      const dest = ctx.rng.pick(ctx.spaces.filter((s) => s.type === 'blue' && !shut.has(s.id) && s.pos.distanceTo(from) > 12));
      ctx.sound('boom');
      const at = p.character.position;
      const [a, b] = [0.25, 0.75].map((k) => at.clone().lerp(dest.pos, k).setY(9));
      await ctx.carry(p, dest.id, [a, at.clone().lerp(dest.pos, 0.5).setY(12), b], 1.7, 'jump');
      ctx.sound('boom');
      await ctx.sleep(0.4);
      await ctx.offerStar(p);
    },
  };
}
