import * as THREE from 'three';
import type { BoardPlayer } from '../scenes/board';
import type { Face, MountainLayout, Ride } from './mountainLayout';
import type { BoardContext, BoardRules } from './types';

/*
 * How Frostbite Peak plays. You climb: first to the top plants a flag and
 * empties the summit chest, then takes the toboggan home. Green spaces are
 * ladders up or ice slides down, the chairlift skips two terraces for a fee,
 * and every third round an avalanche clears one face of the mountain.
 */

const LIFT_FARE = 5;
const CHEST_START = 8;
const CHEST_GROWTH = 2;
const AVALANCHE_TOLL = 3;

/** The moving scenery the rules drive. Looks only. */
export interface MountainStage {
  /** Shows the red flags on a face, or none. */
  warn(face: Face | null): void;
  /** Colors the summit banner for whoever planted it last. */
  flag(color: number | null): void;
  /** Avalanche on a face, k from 0 (cornice breaks) to 1 (settled), or null for none. */
  slide(face: Face, k: number | null): void;
  /** Seats a character on the lift or the toboggan, or clears it. */
  mount(kind: 'chair' | 'sled', rider: THREE.Object3D | null): void;
}

interface State {
  chest: number;
  /** Seat index of whoever planted the last flag. */
  flag: number | null;
  warned: Face | null;
}

const FACE_NAME: Record<Face, string> = { west: 'west', east: 'east' };

export function mountainRules(ctx: BoardContext, map: MountainLayout, stage: MountainStage): BoardRules {
  const s: State = { chest: CHEST_START, flag: null, warned: null };
  // The toboggan has no stepping stones, so its link is only added now that the tiles are built.
  ctx.spaces[map.toboggan.from].next = [map.toboggan.to];
  ctx.pathsChanged();

  const name = (p: BoardPlayer) => p.character.def.name;
  const show = () => {
    stage.warn(s.warned);
    stage.flag(s.flag === null ? null : ctx.players[s.flag].character.def.colors.accent);
  };

  /** Who is on the toboggan, and where they were last frame, so the camera can look ahead of them. */
  let sledder: BoardPlayer | null = null;
  const last = new THREE.Vector3();

  const ride = async (p: BoardPlayer, r: Ride, seconds: number, mount?: 'chair' | 'sled') => {
    if (mount) stage.mount(mount, p.character);
    await ctx.carry(p, r.to, r.via.map((v) => v.clone()), seconds, mount === 'chair' ? 'idle' : 'jump');
    if (mount) stage.mount(mount, null);
  };

  const toboggan = async (p: BoardPlayer) => {
    p.character.setExpression('happy');
    ctx.sound('jump');
    ctx.zoom(1.45);
    sledder = p;
    await ride(p, map.toboggan, 5, 'sled');
    sledder = null;
    ctx.zoom(1);
    ctx.sound('pop');
  };

  const chairlift = async (p: BoardPlayer) => {
    if (p.coins < LIFT_FARE) return;
    const star = ctx.starSpace();
    const [walk, lift] = [ctx.distance(map.lift.from, star), ctx.distance(map.lift.to, star)];
    const wants = p.coins >= LIFT_FARE + 3 && (lift + 3 < walk || (s.chest >= 14 && lift <= walk));
    const pick = await ctx.ask(p, `Ride the chairlift to the ridge for ${LIFT_FARE} coins?`, ['Ride the lift', 'Keep walking'], wants ? 0 : 1);
    if (pick !== 0) return;
    await ctx.coins(p, -LIFT_FARE);
    await ride(p, map.lift, 4.2, 'chair');
  };

  const summit = async (p: BoardPlayer) => {
    ctx.sound('star');
    s.flag = ctx.players.indexOf(p);
    show();
    p.character.setExpression('happy');
    p.character.pose = 'cheer';
    await ctx.say(`${name(p)} plants a flag on the summit and opens the climbers' chest: ${s.chest} coins!`, 2.4);
    await ctx.coins(p, s.chest);
    s.chest = CHEST_START;
    p.character.pose = 'idle';
  };

  const avalanche = async (face: Face) => {
    const drop = map.faces[face];
    ctx.focus(drop.centre);
    ctx.zoom(1.9);
    ctx.sound('boom');
    await ctx.say(`Avalanche on the ${FACE_NAME[face]} face!`, 1.2);
    const caught = ctx.players.filter((p) => drop.spaces.has(p.spaceId));
    const roll = ctx.tween(3.2, (k) => stage.slide(face, k));
    await ctx.sleep(1.1);
    ctx.sound('boom');
    await Promise.all(
      caught.map(async (p, i) => {
        p.character.setExpression('sad');
        // Bounce down ahead of the snow, a little apart from each other.
        const from = p.character.position.clone();
        const end = ctx.spaces[drop.to].pos;
        const via = [0.33, 0.66].map((k) => {
          const v = from.clone().lerp(end, k);
          v.x += (face === 'west' ? -1 : 1) * (1.5 + i) * (1 - k);
          v.y = map.height(v.x, v.z) + 1.4;
          return v;
        });
        await ctx.carry(p, drop.to, via, 1.9, 'jump');
      }),
    );
    await roll;
    stage.slide(face, null);
    ctx.settle();
    if (!caught.length) await ctx.say('Nobody was on it. The snow settles.', 1.4);
    else {
      await ctx.say(`${caught.map(name).join(' and ')} ${caught.length > 1 ? 'are' : 'is'} swept to the bottom!`, 1.8);
      for (const p of caught) if (p.coins > 0) await ctx.coins(p, -Math.min(AVALANCHE_TOLL, p.coins));
    }
    ctx.zoom(1);
  };

  return {
    save: () => ({ ...s }),
    load(state) {
      Object.assign(s, state as State);
      show();
    },

    update(_t, dt) {
      if (!sledder || dt <= 0) return;
      const at = sledder.character.position;
      const ahead = at.clone().sub(last).multiplyScalar(0.33 / dt);
      if (ahead.length() < 12) ctx.focus(ahead.add(at));
      last.copy(at);
    },

    async roundStart(turn) {
      if (turn > 1) s.chest += CHEST_GROWTH;
      if (s.warned) {
        const face = s.warned;
        s.warned = null;
        await avalanche(face);
        show();
      } else if (turn % 3 === 2) {
        s.warned = ctx.rng.next() < 0.5 ? 'west' : 'east';
        show();
        ctx.focus(map.faces[s.warned].centre);
        ctx.zoom(1.9);
        ctx.sound('boom');
        await ctx.say(`The snow is cracking above the ${FACE_NAME[s.warned]} face! Be off the flagged spaces by next round.`, 3);
        ctx.zoom(1);
      }
    },

    async turnStart(p) {
      // Only a swap or a warp can leave someone waiting at the top of the run.
      if (p.spaceId === map.toboggan.from) await toboggan(p);
    },

    async step(p) {
      if (p.spaceId === map.lift.from) await chairlift(p);
      else if (p.spaceId === map.summit) await summit(p);
      else if (p.spaceId === map.toboggan.from) await toboggan(p);
    },

    async happening(p) {
      const r = map.rides.get(p.spaceId);
      if (!r) return;
      const up = r.kind === 'ladder';
      await ctx.say(up ? 'A ladder! Up you go.' : 'The ice gives way! Down you slide.', 1.3);
      ctx.sound('jump');
      p.character.setExpression(up ? 'happy' : 'sad');
      await ride(p, r, up ? 2 : 1.7);
      ctx.settle();
      await ctx.offerStar(p);
    },
  };
}
