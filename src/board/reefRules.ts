import * as THREE from 'three';
import type { BoardPlayer } from '../scenes/board';
import { bubbleMaterial, type CurrentsView } from './reefCurrents';
import { CURRENTS, idOf } from './reefLayout';
import type { ReefLife } from './reefScenery';
import type { BoardContext, BoardRules } from './types';

const PEARL_COINS = 10;

interface TideState {
  /** Currents carry players from the shelves down to the deep; otherwise back up. */
  sinking: boolean;
  /** The giant clam has a pearl to give away. */
  pearl: boolean;
}

/**
 * The tide. Three currents join the reef's levels. Stepping on the mouth a
 * current flows into sweeps the player to its far end for free; the far
 * mouth is an ordinary space. Every round the tide turns, the flow reverses,
 * and anyone resting on a mouth that starts to pull is swept away.
 */
export function tideRules(ctx: BoardContext, life: ReefLife, view: CurrentsView): BoardRules {
  let state: TideState = { sinking: true, pearl: true };
  const onward = new Map(CURRENTS.flatMap((c) => [c.top, c.bottom]).map((id) => [id, [...ctx.spaces[id].next]]));
  const center = new THREE.Vector3(0, 0, 2);
  const bubbles = new Map<BoardPlayer, THREE.Mesh>();
  const bubbleGeo = new THREE.SphereGeometry(1.25, 40, 28);
  const bubbleMat = bubbleMaterial();

  /** Points every path at what the current tide does with it. */
  const rewire = () => {
    for (const c of CURRENTS) {
      const [mouth, exit] = state.sinking ? [c.top, c.bottom] : [c.bottom, c.top];
      ctx.spaces[mouth].next = [exit];
      ctx.spaces[exit].next = [...onward.get(exit)!];
    }
    ctx.pathsChanged();
  };

  /** Where a player on `id` would be swept to, if anywhere. */
  const pull = (id: number) => {
    const c = CURRENTS.find((k) => (state.sinking ? k.top : k.bottom) === id);
    return c && { current: c, to: state.sinking ? c.bottom : c.top };
  };

  const ride = async (p: BoardPlayer) => {
    const hit = pull(p.spaceId);
    if (!hit) return;
    const length = hit.current.curve.getLength();
    const via = [0.12, 0.25, 0.4, 0.55, 0.7, 0.85].map((k) => hit.current.curve.getPointAt(state.sinking ? k : 1 - k).setY(hit.current.curve.getPointAt(state.sinking ? k : 1 - k).y - 0.7));
    const bubble = new THREE.Mesh(bubbleGeo, bubbleMat);
    bubble.renderOrder = 5;
    ctx.scene.add(bubble);
    bubbles.set(p, bubble);
    p.character.setExpression('surprised');
    ctx.sound('jump');
    await ctx.carry(p, hit.to, via, length / 11, 'jump');
    ctx.sound('pop');
    ctx.scene.remove(bubble);
    bubbles.delete(p);
    p.character.setExpression('neutral');
  };

  rewire();
  view.turn(state.sinking, true);

  return {
    save: () => ({ ...state }),
    load(saved) {
      state = { ...(saved as TideState) };
      rewire();
      view.turn(state.sinking, true);
      life.clamOpen = state.pearl ? 1 : 0;
    },
    async roundStart(turn) {
      if (turn === 1) return life.survey(false);
      life.survey(true);
      state.sinking = !state.sinking;
      // A fresh pearl comes in with every rising tide.
      const fresh = !state.sinking && !state.pearl;
      if (fresh) state.pearl = true;
      rewire();
      ctx.focus(center);
      ctx.zoom(2.5);
      await ctx.sleep(0.6);
      view.turn(state.sinking);
      life.clamOpen = state.pearl ? 1 : 0;
      ctx.sound('join');
      const news = state.sinking ? 'The tide turns! The currents now pull down into the deep.' : 'The tide turns! The currents now rise to the shelves.';
      await ctx.say(fresh ? `${news} The clam has a new pearl!` : news, 1.8);
      const swept = ctx.players.filter((p) => pull(p.spaceId));
      if (swept.length) {
        await Promise.all(swept.map(ride));
        ctx.settle();
      }
      ctx.zoom(1);
      void ctx.sleep(1.5).then(() => life.survey(false));
    },
    async step(p) {
      if (pull(p.spaceId)) await ride(p);
      if (p.spaceId === idOf.clam && state.pearl) {
        state.pearl = false;
        await ctx.say(`${p.character.def.name} snatches the clam's pearl!`, 1.2);
        life.clamOpen = 0;
        await ctx.coins(p, PEARL_COINS);
      }
    },
    update() {
      for (const [p, bubble] of bubbles) {
        bubble.position.copy(p.character.position).y += 0.85;
      }
    },
  };
}
