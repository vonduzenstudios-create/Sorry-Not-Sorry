import * as THREE from 'three';
import { pirateTheme } from '../audio/songs/pirate';
import { Model } from '../render/model';
import { makeCloud } from '../render/props';
import { bird, crab, flyBird, glowSprite, seeded, Smoke, type Bird } from './decor';
import { anchor, barrel, cannon, cannonballs, chest, coil, crate, netRack } from './pirateCargo';
import { pirateNpc, type Npc } from './pirateFolk';
import { bx, chance, crowd, cyl, swarm, fuse, gold, GOLD, lantern, lettered, Paint, prop, rod, ROPE, slack, solid, tinted, wind, Wood, wood, type P3, type Spot } from './pirateKit';
import { BARGE_GAP, coveLayout, type CoveLayout } from './pirateLayout';
import { bushModel, fernModel, flowerModel, jungleTreeModel, palmTree, rockModel, tuftModel } from './piratePlants';
import { coralModel, dolphin, fishModel, kraken, shark, turtle, type Kraken } from './pirateSealife';
import { barge, buoy, ghostWreck, rowboat, ship, sloop, type Ship } from './pirateShips';
import { buildTerrain, fbm, FLOOR, SEA_HIGH, SEA_LOW, type Isle, type Patch, type Terrain } from './pirateTerrain';
import { coveRules } from './pirateTides';
import { bunting, fort, guardian, hangingSign, house, lampPost, lighthouse, signpost, skullRock, stall, tideMast, torch, well } from './pirateTown';
import { fallsMaterial, SeaMaterial } from './pirateWater';
import type { BoardDef, Space } from './types';
import { buildSpaces } from './view';

/**
 * Pirate Cove: an archipelago whose paths come and go with the tide. The
 * layout is in pirateLayout.ts, the tide in pirateTides.ts; this file lays
 * out the scenery and runs its animation.
 */

const ISLES: Isle[] = [
  // Port Gull, with the old town spilling off to the west.
  { x: -19, z: 8, rx: 8.6, rz: 7.2 },
  { x: -32, z: 8.5, rx: 6.6, rz: 8.2, hill: 0.5, hillR: 4 },
  // Treasure atoll.
  { x: 1.7, z: 3, rx: 4.4, rz: 3.9 },
  // Cannon Key.
  { x: 19, z: 4.4, rx: 8.8, rz: 8.2 },
  // Skull Island: shore, the bluff the climb crosses, and the wild interior.
  { x: -2, z: -17, rx: 16.5, rz: 7, grass: 0x3f8f30 },
  { x: -2.6, z: -18, rx: 11, rz: 3.9, top: 2.3, hill: 0.3, hillR: 2, cliff: 1.5, grass: 0x3f8f30 },
  { x: -3, z: -33, rx: 31, rz: 11, hill: 1.8, hillR: 6, grass: 0x35842c },
  { x: -5, z: -36, rx: 12.5, rz: 11, hill: 11, hillR: 8.5, cone: true },
  { x: 15, z: -37, rx: 9, rz: 8, hill: 4.5, hillR: 5, grass: 0x35842c },
  // The keeper's rock.
  { x: -27, z: -7.8, rx: 5.6, rz: 5.6, hill: 0.5, hillR: 3, grass: 0x5f9a3a },
  // Palm islets.
  { x: 34, z: 14.5, rx: 2.8, rz: 2.3 },
  { x: 33.5, z: -19, rx: 3.2, rz: 2.4 },
  { x: 4.5, z: 20.5, rx: 2.4, rz: 1.8 },
];

const TOWN = new THREE.Vector3(-18.5, 0, 8);
const FORT = new THREE.Vector3(18.8, 0, 4.6);
const TREASURE = new THREE.Vector3(1.7, 0, 2.5);
const SKULL = new THREE.Vector3(-4, 0, -15);
const LIGHT = new THREE.Vector3(-30.2, 0, -8.4);
const KRAKEN = new THREE.Vector3(33, 0, -8.5);
const SHIP = new THREE.Vector3(6.6, 0, -2.9);
const VOLCANO = new THREE.Vector3(-5, 0, -36);
const FALLS_X = 4.6;

const PAVING = 0xb8a488;
const PATCHES: Patch[] = [
  { ax: TOWN.x - 2.2, az: 9.2, bx: TOWN.x + 2.2, bz: 9.2, r: 2.7, color: PAVING, cobbles: true },
  { ax: -29, az: 5, bx: -29.5, bz: 12, r: 1.3, color: PAVING, cobbles: true },
  { ax: FORT.x - 1.6, az: FORT.z, bx: FORT.x + 1.6, bz: FORT.z, r: 2.6, color: 0xb59468 },
];

// ------------------------------------------------------------------ animated bits

interface Sway {
  obj: THREE.Object3D;
  phase: number;
}

const emptyAnim = () => ({
  clocks: [] as { value: number }[],
  terrain: null as Terrain | null,
  flags: [] as THREE.Mesh[],
  ship: null as Ship | null,
  beam: null as THREE.Object3D | null,
  shark: null as THREE.Object3D | null,
  palms: [] as Sway[],
  /** Things afloat: they ride the swell and the tide. */
  floats: [] as (Sway & { y: number; roll: number })[],
  barges: [] as { obj: THREE.Object3D; low: number; tilt: number }[],
  masts: [] as { mast: ReturnType<typeof tideMast>; tide: 'low' | 'high' }[],
  crabs: [] as (Sway & { x: number; z: number; y: number; dir: number })[],
  gulls: [] as (Bird & { r: number; y: number; speed: number; phase: number })[],
  wisps: [] as { obj: THREE.Sprite; phase: number; base: THREE.Vector3 }[],
  torches: [] as (Sway & { flame: THREE.Object3D; glow: THREE.Sprite })[],
  npcs: [] as (Npc & { y: number; ry: number; mode: 'wave' | 'work' | 'look' })[],
  smokes: [] as { smoke: Smoke; offset: number }[],
  kraken: null as Kraken | null,
  dolphins: [] as { obj: THREE.Object3D; splash: THREE.Mesh; offset: number }[],
  turtle: null as ReturnType<typeof turtle> | null,
  fish: null as { mesh: THREE.InstancedMesh; schools: { x: number; z: number; r: number; n: number; speed: number }[] } | null,
  sparkles: [] as { obj: THREE.Sprite; phase: number }[],
  guns: [] as { at: THREE.Vector3; yaw: number }[],
  gunSmoke: null as Smoke | null,
  flotsam: new Map<number, THREE.Object3D>(),
  /** 0 low water .. 1 high water. */
  level: 0,
});

let anim = emptyAnim();
let layout: CoveLayout;

/** Collects still props for merging, and knows the lie of the land. */
interface Site {
  scene: THREE.Scene;
  stat: THREE.Group;
  terrain: Terrain;
  spaces: Space[];
  rand: () => number;
}

function put<T extends THREE.Object3D>(s: Site, obj: T, x: number, z: number, ry = 0, scale = 1, y?: number): T {
  obj.position.set(x, y ?? s.terrain.heightAt(x, z), z);
  obj.rotation.y = ry;
  obj.scale.multiplyScalar(scale);
  s.stat.add(obj);
  return obj;
}

/** Would something `h` tall at (x, z) hide a space from the board camera, or crowd the path? */
function blocks(s: Site, x: number, z: number, h: number, wide = 1.4): boolean {
  if (s.terrain.pathAt(x, z) < 1.7) return true;
  const ground = s.terrain.heightAt(x, z);
  return s.spaces.some((o) => Math.abs(o.pos.x - x) < wide + 0.9 && z - o.pos.z > -1.6 && z - o.pos.z < (h + ground - o.pos.y) * 0.88 + 0.9);
}

function addTorch(s: Site, x: number, z: number, phase: number): void {
  if (anim.torches.some((t) => Math.hypot(t.obj.position.x - x, t.obj.position.z - z) < 4)) return;
  const t = torch();
  t.group.position.set(x, s.terrain.heightAt(x, z), z);
  s.scene.add(t.group);
  anim.torches.push({ obj: t.group, flame: t.flame, glow: t.glow, phase });
}

function addNpc(s: Site, npc: Npc, x: number, z: number, ry: number, mode: 'wave' | 'work' | 'look', y?: number): void {
  const gy = y ?? s.terrain.heightAt(x, z);
  npc.group.position.set(x, gy, z);
  s.scene.add(npc.group);
  anim.npcs.push({ ...npc, y: gy, ry, mode });
}

function addPalm(s: Site, x: number, z: number, h: number): void {
  const palm = palmTree(h);
  palm.position.set(x, s.terrain.heightAt(x, z) - 0.05, z);
  const lean = new THREE.Group();
  lean.position.copy(palm.position);
  palm.position.set(0, 0, 0);
  palm.rotation.y = chance(Math.round(x * 10), Math.round(z * 10)) * 6.28;
  lean.add(palm);
  s.scene.add(lean);
  anim.palms.push({ obj: lean, phase: x + z });
}

function afloat(s: Site, obj: THREE.Object3D, x: number, z: number, ry: number, y: number, roll = 1, foam = 0): void {
  obj.position.set(x, y, z);
  obj.rotation.set(0, ry, 0, 'YXZ');
  s.scene.add(obj);
  anim.floats.push({ obj, phase: x * 1.7 + z, y, roll });
  if (foam) s.terrain.addFoam(x, z, foam);
}

function chimneySmoke(s: Site, h: ReturnType<typeof house>, offset: number): void {
  if (!h.chimneyTop) return;
  const sm = new Smoke(5, 0.27, 2.2, 0.22, 0xf0ebe4, new THREE.Vector3(0.6, 0, -0.3));
  sm.group.position.copy(h.chimneyTop).applyAxisAngle(new THREE.Vector3(0, 1, 0), h.group.rotation.y).add(h.group.position);
  s.scene.add(sm.group);
  anim.smokes.push({ smoke: sm, offset });
}

// ------------------------------------------------------------------ crossings

/** Jetties, piers, rope bridges and the ghost walk: everything that carries spaces over water. */
function crossings(s: Site): void {
  const { decks } = layout;
  const entry = new Map(layout.crossings.filter((c) => c.tide === 'high').map((c) => [c.ids[0], c]));
  const styles = {
    jetty: { plank: Wood.light, post: Wood.dark, rope: ROPE },
    rope: { plank: Wood.mid, post: Wood.warm, rope: 0xb89058 },
    ghost: { plank: Wood.ghostLight, post: 0x4a4560, rope: 0x7f9a8c },
  };
  const post = (m: Model, x: number, z: number, top: number, color: number, r = 0.11) => {
    const y0 = Math.min(-0.5, s.terrain.heightAt(x, z)) - 0.3;
    m.add(cyl(r * 0.92, r * 1.12, top - y0, 10), color, { ...wood, at: [x, (top + y0) / 2, z], rot: [(chance(x * 9, z) - 0.5) * 0.05, 0, (chance(z * 9, x) - 0.5) * 0.05] });
    m.add(new THREE.TorusGeometry(r * 1.05, 0.026, 6, 12), ROPE, { at: [x, Math.max(y0 + 0.4, top - 0.24), z], rot: [Math.PI / 2, 0, 0], finish: 'fabric' });
    s.terrain.addFoam(x, z, 0.12);
  };

  for (const [id, kind] of decks) {
    const st = styles[kind];
    const p = s.spaces[id].pos;
    const n = s.spaces[s.spaces[id].next[0]].pos;
    const yaw = Math.atan2(n.x - p.x, n.z - p.z);
    const m = new Model();
    const c = Math.cos(yaw);
    const sn = Math.sin(yaw);
    const at = (x: number, y: number, z: number): P3 => [p.x + x * c + z * sn, y, p.z - x * sn + z * c];
    // Square landing with a frame, and a post at each corner.
    for (let i = 0; i < 9; i++) {
      if (kind === 'ghost' && chance(id, i + 40) < 0.1) continue;
      const z = (i / 8 - 0.5) * 2.28;
      m.add(bx(2.46 + (chance(id, i) - 0.5) * 0.18, 0.1, 0.265, 0.025), st.plank, { ...wood, grain: 'x', at: at(0, -0.055 + (chance(i, id) - 0.5) * 0.02, z), rot: [0, yaw + (chance(i, id + 3) - 0.5) * 0.04, 0], paint: tinted(0.78 + chance(id * 5, i) * 0.4) });
    }
    for (const x of [-0.95, 0.95]) m.add(bx(0.16, 0.16, 2.4, 0.03), st.post, { ...wood, at: at(x, -0.19, 0), rot: [0, yaw, 0] });
    for (const x of [-1, 1]) for (const z of [-1, 1]) {
      const q = at(x * 1.16, 0, z * 1.06);
      post(m, q[0], q[2], z * x > 0 ? 0.62 : 0.34, st.post);
      if (z * x > 0 && x > 0 && id % 2 === 0) lantern(m, [q[0], 0.82, q[2]], 0.95, kind === 'ghost' ? 0x58ffb0 : 0xffc05c);
    }
    s.stat.add(solid(m));
  }

  for (const a of s.spaces) {
    for (const nId of a.next) {
      const kind = decks.get(nId) ?? decks.get(a.id);
      if (!kind) continue;
      const b = s.spaces[nId];
      const dir = b.pos.clone().sub(a.pos);
      const len = dir.length();
      dir.divideScalar(len);
      const yaw = Math.atan2(dir.x, dir.z);
      const side = new THREE.Vector3(dir.z, 0, -dir.x);
      const tidal = entry.get(nId);
      if (tidal) {
        // The barge's berth: afloat it fills the gap; aground it lies far below.
        const L = BARGE_GAP - 2.75;
        const bg = barge(L);
        const mid = a.pos.clone().addScaledVector(dir, 1.35 + L / 2);
        bg.position.copy(mid);
        bg.rotation.set(0, yaw, 0, 'YXZ');
        s.scene.add(bg);
        anim.barges.push({ obj: bg, low: SEA_LOW - SEA_HIGH - 0.12, tilt: (chance(nId) - 0.5) * 0.24 });
        continue;
      }
      const st = styles[kind];
      const m = new Model();
      const wide = kind === 'jetty' ? 1.7 : 1.42;
      const from = decks.has(a.id) ? 1.2 : 1.0;
      const to = len - (decks.has(nId) ? 1.2 : 1.0);
      const sag = (d: number) => (kind === 'rope' ? -0.1 * Math.sin(((d - from) / (to - from)) * Math.PI) : 0);
      const n = Math.max(2, Math.round((to - from) / 0.27));
      for (let i = 0; i < n; i++) {
        if (kind === 'ghost' && chance(a.id * 3, i) < 0.12) continue;
        const d = from + ((i + 0.5) / n) * (to - from);
        const q = a.pos.clone().addScaledVector(dir, d);
        m.add(bx(wide + (chance(i, a.id) - 0.5) * 0.2, 0.09, ((to - from) / n) * 0.9, 0.022), st.plank, { ...wood, grain: 'x', at: [q.x, -0.06 + sag(d) + (chance(i, a.id + 1) - 0.5) * 0.025, q.z], rot: [0, yaw + (chance(i, a.id + 2) - 0.5) * 0.06, 0], paint: tinted(0.76 + chance(a.id * 7, i) * 0.42) });
      }
      for (const sd of [-1, 1]) {
        const e = (d: number, y: number): P3 => {
          const q = a.pos.clone().addScaledVector(dir, d).addScaledVector(side, sd * wide * 0.5);
          return [q.x, y, q.z];
        };
        const [p0, p1] = [e(from, 0), e(to, 0)];
        rod(m, [p0[0], -0.17, p0[2]], [p1[0], -0.17, p1[2]], 0.06, st.post, { finish: 'wood' });
        if (kind === 'jetty') continue;
        post(m, p0[0], p0[2], 0.78, st.post, 0.085);
        post(m, p1[0], p1[2], 0.78, st.post, 0.085);
        slack(m, [p0[0], 0.72, p0[2]], [p1[0], 0.72, p1[2]], 0.2, 0.034, st.rope);
        slack(m, [p0[0], 0.38, p0[2]], [p1[0], 0.38, p1[2]], 0.16, 0.024, st.rope);
        for (let i = 1; i < 6; i++) {
          const k = i / 6;
          const y = 0.72 - Math.sin(k * Math.PI) * 0.2;
          rod(m, e(from + (to - from) * k, y), e(from + (to - from) * k, -0.05), 0.015, st.rope, { seg: 4 });
        }
      }
      s.stat.add(solid(m));
      if (kind === 'ghost') {
        const glow = glowSprite(0x58ffb0, 1.3, 0.6);
        const base = a.pos.clone().lerp(b.pos, 0.5).setY(1);
        glow.position.copy(base);
        s.scene.add(glow);
        anim.wisps.push({ obj: glow, phase: a.id * 1.7, base });
      }
    }
  }

  // A signal mast where each tidal crossing leaves the shore.
  for (const c of layout.crossings) {
    const a = s.spaces[c.from].pos;
    const dir = s.spaces[c.ids[0]].pos.clone().sub(a).setY(0).normalize();
    const mast = tideMast(c.tide);
    // Beside the way out, off the trail, and preferably behind the space so it hides nothing.
    let best = a;
    let score = -Infinity;
    for (let i = 0; i < 24; i++) {
      const o = new THREE.Vector3(Math.cos(i * 0.262), 0, Math.sin(i * 0.262));
      const at = a.clone().addScaledVector(o, 1.75);
      const v = Math.min(1.5, s.terrain.pathAt(at.x, at.z)) * 4 - Math.max(0, o.z) * 1.5 + Math.min(0.8, o.dot(dir)) - (o.dot(dir) > 0.8 ? 3 : 0) - (s.terrain.heightAt(at.x, at.z) < -0.4 ? 4 : 0);
      if (v > score) [best, score] = [at, v];
    }
    mast.position.copy(best).setY(s.terrain.heightAt(best.x, best.z));
    s.scene.add(mast);
    anim.masts.push({ mast, tide: c.tide });
  }
}

// ------------------------------------------------------------------ islands

function portGull(s: Site): void {
  const T = TOWN;
  // The square inside the path: tavern, two shops, well and market.
  const tav = house({ w: 3.7, d: 2.1, h: 2.05, wall: 0xf0dcae, shutter: Paint.crimson, chimney: true, awning: Paint.crimson });
  put(s, tav.group, T.x - 0.1, 6.35);
  chimneySmoke(s, tav, 0);
  const sign = hangingSign('THE SALTY GULL', 1.7);
  sign.position.set(T.x + 1.85, 1.95, 7.4);
  sign.rotation.y = 0.35;
  s.stat.add(sign);
  put(s, house({ w: 2, d: 1.9, h: 1.65, wall: 0x3f9fae, shutter: Paint.cream }).group, T.x - 3.7, 7.3, 0.28);
  put(s, house({ w: 2, d: 1.9, h: 1.65, wall: 0xe88a5a, shutter: Paint.navy }).group, T.x + 3.5, 6.9, -0.3);
  put(s, well(), T.x, 9.7, 0.3, 0.85);
  put(s, stall(Paint.crimson, 'fruit'), T.x - 2.7, 10.35, 0.22, 0.86);
  put(s, stall(Paint.teal, 'fish'), T.x + 2.6, 10.25, -0.25, 0.86);
  // Old town on the western slope.
  const west: [number, number, number, Parameters<typeof house>[0]][] = [
    [-32.6, 3.8, Math.PI / 2 - 0.15, { w: 2.8, d: 2.4, h: 3, wall: 0xe9b24a, shutter: Paint.teal, balcony: true, chimney: true }],
    [-33.6, 7.6, Math.PI / 2, { w: 2.6, d: 2.5, h: 2.9, wall: 0xd9614a, shutter: Paint.cream, balcony: true }],
    [-32.8, 11.6, Math.PI / 2 + 0.2, { w: 2.8, d: 2.4, h: 2.7, wall: 0xf3e4c4, shutter: Paint.navy, chimney: true }],
    [-36.2, 5.4, Math.PI / 2, { w: 2.2, d: 2, h: 2, wall: 0x6fb39a, shutter: Paint.crimson }],
    [-36, 10, Math.PI / 2 + 0.1, { w: 2.3, d: 2, h: 2, wall: 0xe8a0a0, shutter: Paint.teal }],
  ];
  west.forEach(([x, z, ry, o], i) => {
    const h = house(o);
    put(s, h.group, x, z, ry);
    chimneySmoke(s, h, i * 0.37);
  });
  const stilt = house({ w: 2.2, d: 1.9, h: 1.7, wall: 0x4f8fc8, roof: 0x9a4a3a, shutter: Paint.mustard, stilts: true });
  put(s, stilt.group, -32, 19.2, 0.4, 1, 0);
  for (const [x, z] of [[-34, 18.5], [-31, 18.5], [-33, 20.4], [-30.6, 20]]) s.terrain.addFoam(x, z, 0.15);

  put(s, stall(Paint.mustard, 'loot'), -29.4, 9.6, -Math.PI / 2 + 0.2, 0.9);
  for (const [x, z, ry] of [[T.x - 4.5, 10.3, 0], [T.x + 4.4, 9.3, 3], [T.x + 1.7, 11.4, 2], [-29, 6.4, 3], [-30, 13.2, 0.6]]) {
    const l = lampPost();
    put(s, l.group, x, z, ry, 0.92);
  }
  const b = new Model();
  bunting(b, [T.x - 2, 2.35, 7.35], [T.x - 4.3, 2.0, 10.3], [Paint.crimson, Paint.mustard, Paint.teal, Paint.cream]);
  bunting(b, [T.x + 1.8, 2.35, 7.35], [T.x + 4.35, 2.0, 9.3], [Paint.teal, Paint.cream, Paint.crimson, Paint.mustard]);
  bunting(b, [-31.4, 2.5, 5], [-29, 2.2, 6.4], [Paint.crimson, Paint.cream]);
  bunting(b, [-32.2, 2.6, 8.6], [-29, 2.2, 6.4], [Paint.mustard, Paint.navy]);
  s.stat.add(solid(b, true));
  for (const [o, x, z, ry] of [
    [barrel(), T.x + 2.15, 7.75, 0], [barrel(), T.x + 2.7, 8.1, 1], [crate(0.6), T.x - 2.4, 7.95, 0.3], [crate(0.45), T.x - 2.05, 8.5, 0.9],
    [barrel(), -30.6, 14.6, 0], [crate(0.7), -29.8, 15.1, 0.5], [crate(0.5), -30.7, 15.4, 1], [netRack(), -26.4, 13.6, 0.5], [anchor(), -28.8, 14.2, 0.5], [coil(), -19.3, 15.7, 0], [cannon(), -13.6, 14.6, -0.5], [cannonballs(), -12.6, 14.2, 0],
  ] as const) put(s, o, x, z, ry);

  addNpc(s, pirateNpc({ shirt: Paint.cream, skin: 0xc58c64, hat: 'bandana', apron: Paint.teal }), T.x - 2.6, 9.75, 0.2, 'work');
  addNpc(s, pirateNpc({ shirt: Paint.mustard, skin: 0xf0c8a0, hat: 'tricorn', beard: 0xa8481c, phase: 1 }), T.x + 0.6, 8.0, 0.2, 'wave');
  addNpc(s, pirateNpc({ shirt: 0xd8507a, skin: 0x7a4a2e, hat: 'straw', pants: 0x5a3f8a, phase: 2 }), T.x + 1.2, 10.7, -1.2, 'look');
  addNpc(s, pirateNpc({ shirt: Paint.teal, skin: 0xe0a878, hat: 'straw', apron: Paint.cream, phase: 3 }), T.x + 2.7, 9.6, -0.2, 'work');
  addNpc(s, pirateNpc({ shirt: Paint.crimson, skin: 0x5e3a26, hat: 'none', phase: 1.4 }), -29.8, 11, 1.2, 'wave');

  // Harbor: the main pier with the sloop alongside.
  pier(s, -22.4, 15.6, 7.6);
  const sl = sloop();
  afloat(s, sl.group, -19.4, 20.6, Math.PI / 2 + 0.06, SEA_HIGH - 0.02, 0.35, 0);
  for (let i = -2; i <= 2; i++) s.terrain.addFoam(-19.4, 20.6 + i * 0.8, 0.55);
  anim.flags.push(sl.flag);
  afloat(s, rowboat(), -25.2, 20.4, 1.2, SEA_HIGH + 0.02, 1, 0.4);
  addNpc(s, pirateNpc({ shirt: 0x4f8fc8, skin: 0xe8b48a, hat: 'straw', phase: 3 }), -22.6, 21.8, Math.PI / 2, 'work', 0.06);
  const name = prop('cove-sign', () => {
    const m = new Model();
    for (const x of [-1.25, 1.25]) {
      m.add(cyl(0.09, 0.12, 2, 12), Wood.dark, { ...wood, at: [x, 1, 0] });
      m.add(new THREE.SphereGeometry(0.13, 14, 10), GOLD, { ...gold, at: [x, 2.06, 0] });
      for (let i = 0; i < 3; i++) m.add(new THREE.TorusGeometry(0.115, 0.024, 6, 14), ROPE, { at: [x, 1.42 + i * 0.05, 0], rot: [Math.PI / 2, 0, 0], finish: 'fabric' });
    }
    return m;
  });
  const board = lettered('PIRATE COVE', 2.75, 0.62);
  board.position.y = 1.5;
  name.add(board);
  put(s, name, -16.6, 15.8, -0.12);
  const post = signpost([['FORT', 0.25], ['SKULL ISLE', 1.1], ['OLD TOWN', Math.PI - 0.15]]);
  put(s, post, -20.7, 15.5);
}

/** A working pier running out along +z. */
function pier(s: Site, x: number, z: number, len: number): void {
  const m = new Model();
  for (let i = 0; i < Math.round(len / 0.3); i++) m.add(bx(1.8 + (chance(i, 111) - 0.5) * 0.16, 0.1, 0.27, 0.025), Wood.mid, { ...wood, grain: 'x', at: [x, 0.0, z + i * 0.3], rot: [0, (chance(i, 112) - 0.5) * 0.05, 0], paint: tinted(0.8 + chance(i, 113) * 0.4) });
  for (const sd of [-1, 1]) {
    m.add(bx(0.14, 0.18, len, 0.03), Wood.dark, { ...wood, at: [x + sd * 0.7, -0.13, z + len / 2] });
    for (let d = 0.6; d <= len; d += 1.7) {
      m.add(cyl(0.12, 0.15, 3, 12), Wood.dark, { ...wood, at: [x + sd * 0.98, -1, z + d] });
      m.add(new THREE.TorusGeometry(0.135, 0.03, 6, 14), ROPE, { at: [x + sd * 0.98, 0.25, z + d], rot: [Math.PI / 2, 0, 0], finish: 'fabric' });
      s.terrain.addFoam(x + sd * 0.98, z + d, 0.12);
    }
  }
  lantern(m, [x - 0.98, 0.72, z + 7.4], 1.1);
  s.stat.add(solid(m));
}

function cannonKey(s: Site): void {
  const f = fort();
  f.group.position.copy(FORT);
  anim.guns = f.guns.map((g) => ({ at: g.at.add(FORT), yaw: g.yaw }));
  anim.flags.push(f.flag);
  s.scene.add(f.flag);
  f.flag.position.add(FORT);
  s.stat.add(f.group);
  anim.gunSmoke = new Smoke(6, 0.42, 1.8, 0.9, 0xf4efe6, new THREE.Vector3(1.3, 0.3, 0));
  s.scene.add(anim.gunSmoke.group);
  addNpc(s, pirateNpc({ shirt: Paint.navy, skin: 0xffd0a8, hat: 'tricorn', hair: 0xd8a040, phase: 0.5 }), FORT.x + 1.6, FORT.z - 1.75, 0.4, 'look');
  addNpc(s, pirateNpc({ shirt: Paint.navy, skin: 0x8a5a3b, hat: 'bandana', phase: 2.5 }), FORT.x - 3.2, FORT.z + 2.5, 0, 'look', 2.58);
  addNpc(s, pirateNpc({ shirt: Paint.crimson, skin: 0xc58c64, hat: 'bandana', hatColor: Paint.mustard, phase: 1.1 }), FORT.x + 1.7, FORT.z + 1.9, -2.4, 'work');
  for (const [o, x, z, ry] of [
    [cannonballs(), 16.2, 10.1, 0], [cannon(), 24.6, 11.2, 0.5], [cannonballs(), 25.6, 10.9, 0], [barrel(), 13.7, 0.4, 0], [crate(0.6), 14.3, -0.3, 0.4], [barrel(), 26.6, 0.2, 0], [crate(0.7), 28.1, 6.6, 0.8], [chest(), 20.2, 9.0, -0.3],
  ] as const) put(s, o, x, z, ry);
}

function skullIsland(s: Site): void {
  const skull = skullRock();
  put(s, skull, SKULL.x, SKULL.z + 0.4, 0.04, 0.92, -0.15);
  // Leans back to stare up at whoever sails in.
  skull.rotation.set(-0.42, 0.04, 0, 'YXZ');
  put(s, guardian(0), -12.4, -13.4, 0.25);
  put(s, guardian(1), 9.6, -13.2, -0.2);
  put(s, guardian(0), -11, -21.4, 0.2, 0.9);
  put(s, guardian(1), 3.2, -21.6, -0.1, 0.9);
  for (const [x, z, p] of [[-7.4, -13.1, 0.7], [-0.9, -12.6, 1.5], [-12.2, -20.6, 2.1], [8, -20.2, 2.9]]) addTorch(s, x, z, p);
  addNpc(s, pirateNpc({ shirt: 0x7a4fa8, skin: 0x5e3a26, hat: 'bandana', hatColor: Paint.mustard, phase: 1.9 }), 1.8, -12.9, 0.3, 'wave');

  // The volcano: a glow in the crater and a tall, slow plume.
  const top = s.terrain.heightAt(VOLCANO.x, VOLCANO.z);
  const plume = new Smoke(9, 1.5, 8, 0.07, 0x9a8c94, new THREE.Vector3(0.7, 0, -0.1));
  plume.group.position.set(VOLCANO.x, top + 0.6, VOLCANO.z);
  s.scene.add(plume.group);
  anim.smokes.push({ smoke: plume, offset: 0 });
  const glow = glowSprite(0xff6a20, 9, 0.6);
  glow.position.set(VOLCANO.x, top + 1.4, VOLCANO.z);
  s.scene.add(glow);
  for (const [x, y, z, k] of [[-14, 9.5, -42, 1.7], [6, 11, -45, 2.1], [26, 8, -46, 1.5]]) {
    const c = makeCloud(k);
    c.position.set(x, y, z);
    s.scene.add(c);
  }

  // A waterfall off the bluff into a rock pool.
  let edge = -20;
  let foot = -12;
  for (let z = -19; z < -11; z += 0.05) {
    const h = s.terrain.heightAt(FALLS_X, z);
    if (h > 1.9) edge = z;
    if (h > 0.25) foot = z;
  }
  const w = 1.7;
  const crest = s.terrain.heightAt(FALLS_X, edge);
  const pts: [number, number][] = [[edge - 1.5, crest + 0.1], [edge - 0.1, crest + 0.12], [edge + 0.35, crest - 0.12], [(edge + foot) / 2 + 0.35, crest * 0.5], [foot + 0.12, 0.08]];
  const curve = new THREE.CatmullRomCurve3(pts.map(([z, y]) => new THREE.Vector3(FALLS_X, y, z)));
  const geo = new THREE.PlaneGeometry(1, 1, 8, 24);
  const pos = geo.getAttribute('position');
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    const across = pos.getX(i);
    curve.getPoint(0.5 - pos.getY(i), v);
    pos.setXYZ(i, FALLS_X + across * w * (1 + 0.2 * (0.5 - pos.getY(i))), v.y, v.z + (0.25 - across * across) * 0.3);
  }
  const clock = { value: 0 };
  anim.clocks.push(clock);
  s.scene.add(new THREE.Mesh(geo, fallsMaterial(clock)));
  const pool = prop('pool', () => {
    const m = new Model();
    m.add(new THREE.CircleGeometry(1.15, 36), 0x1a9aa8, { at: [0, 0.07, 0], rot: [-Math.PI / 2, 0, 0], scale: [1.15, 0.72, 1], roughness: 0.04 });
    return m;
  });
  put(s, pool, FALLS_X, foot + 0.35, 0, 1, 0);
  const rocks: Spot[] = [];
  for (let i = 0; i < 13; i++) {
    const a = (i / 13) * Math.PI * 2;
    rocks.push({ x: FALLS_X + Math.cos(a) * 1.4, y: 0, z: foot + 0.35 + Math.sin(a) * 0.9, s: 0.2 + chance(i, 121) * 0.16, ry: i * 2 });
  }
  for (const sd of [-1, 1]) rocks.push({ x: FALLS_X + sd * 1.15, y: crest - 0.1, z: edge, s: 0.45, ry: sd }, { x: FALLS_X + sd * 1.25, y: 0.5, z: foot - 0.3, s: 0.55, ry: sd * 2 });
  s.scene.add(crowd('rock:1', () => rockModel(1), rocks));
  const mist = new Smoke(6, 0.17, 0.5, 0.55, 0xffffff, new THREE.Vector3(0, 0, 0.4));
  mist.group.position.set(FALLS_X, 0.1, foot + 0.3);
  s.scene.add(mist.group);
  anim.smokes.push({ smoke: mist, offset: 0 });
}

function keepersRock(s: Site): void {
  const lh = lighthouse();
  lh.group.position.set(LIGHT.x, s.terrain.heightAt(LIGHT.x, LIGHT.z) - 0.1, LIGHT.z);
  s.scene.add(lh.group);
  anim.beam = lh.beam;
  const hut = house({ w: 2, d: 1.7, h: 1.5, wall: 0xf6ead0, shutter: Paint.navy, chimney: true });
  put(s, hut.group, -27.6, -11.6, 0.3);
  chimneySmoke(s, hut, 0.6);
  put(s, barrel(), -26, -11, 0);
  put(s, coil(), -29, -5.2, 0);
  put(s, anchor(), -30.6, -5, 0.6, 0.9);
  addNpc(s, pirateNpc({ shirt: Paint.navy, skin: 0xf0c8a0, hat: 'straw', hatColor: Paint.mustard, beard: 0xe8e4dc, phase: 0.8 }), -28.4, -6.4, 0.7, 'wave');
}

function treasureAtoll(s: Site): void {
  const T = TREASURE;
  put(s, chest(true), T.x, T.z, 0.2, 1.35);
  const coins: Spot[] = [];
  for (let i = 0; i < 90; i++) {
    const a = s.rand() * Math.PI * 2;
    const d = 0.55 + s.rand() ** 1.6 * 1.25;
    const x = T.x + Math.cos(a) * d;
    const z = T.z + 0.3 + Math.sin(a) * d * 0.75;
    coins.push({ x, y: s.terrain.heightAt(x, z) + 0.02 + Math.max(0, 1 - d) * 0.12, z, s: 0.8 + s.rand() * 0.4, ry: s.rand() * 6 });
  }
  s.scene.add(crowd('coin', () => new Model().add(cyl(0.11, 0.11, 0.035, 16), GOLD, { ...gold, rot: [0.12, 0, 0.1] }), coins));
  for (let i = 0; i < 6; i++) {
    const g = glowSprite(0xffe08a, 0.7, 0.9);
    g.position.set(T.x - 0.8 + i * 0.33, 0.7 + (i % 3) * 0.22, T.z + 0.3 + (i % 2) * 0.3);
    s.scene.add(g);
    anim.sparkles.push({ obj: g, phase: i * 1.7 });
  }
  // Spade, dug-out sand and a skull that never got to spend it.
  put(s, prop('dig', () => {
    const m = new Model();
    m.add(new THREE.SphereGeometry(0.6, 24, 12), 0xd9b26c, { at: [0, -0.02, 0], scale: [1.1, 0.42, 0.8], finish: 'earth' });
    rod(m, [0.1, 0.1, 0], [0.42, 1.25, 0.1], 0.035, Wood.warm, { finish: 'wood', seg: 8 });
    m.add(bx(0.24, 0.05, 0.06), Wood.dark, { ...wood, at: [0.42, 1.27, 0.1] });
    m.add(new THREE.SphereGeometry(0.15, 18, 14), 0xf4e8cc, { at: [-0.75, 0.13, 0.35], scale: [1, 0.95, 1.08] });
    m.add(bx(0.15, 0.08, 0.12, 0.03), 0xf4e8cc, { at: [-0.75, 0.03, 0.44] });
    for (const x of [-0.05, 0.05]) m.add(new THREE.SphereGeometry(0.04, 10, 8), 0x1a1218, { at: [-0.75 + x, 0.14, 0.485] });
    return m;
  }), T.x + 1.7, T.z - 1.2, -0.4);
  for (const [x, z, h] of [[4.2, 0.8, 2.9], [3.2, -0.2, 2.4]]) addPalm(s, x, z, h);
  addNpc(s, pirateNpc({ shirt: Paint.mustard, skin: 0xe8b48a, hat: 'bandana', phase: 1.5 }), T.x + 1.9, T.z - 0.4, -0.9, 'work');
}

// ------------------------------------------------------------------ planting and the sea

function planting(s: Site): void {
  const { terrain, rand } = s;
  const free = (x: number, z: number, r: number) => Math.hypot(x - SKULL.x, z - SKULL.z) > 3.2 + r && !(Math.abs(x - SKULL.x) < 3.6 && z > SKULL.z && z < -10) && !(Math.abs(x - FALLS_X) < 1.7 + r && z > -18 && z < -10) && Math.hypot(x - LIGHT.x, z - LIGHT.z) > 1.7 + r;
  const town = (x: number, z: number) => ((x - TOWN.x) / 5.4) ** 2 + ((z - 8.6) / 3.4) ** 2 < 1 || (x < -28 && x > -38 && z > 2 && z < 14.5);
  const castle = (x: number, z: number) => Math.abs(x - FORT.x) < 4.7 && Math.abs(z - FORT.z) < 4.7;

  // Jungle giants on the wild side of Skull Island.
  const trees: Spot[][] = [[], [], []];
  const taken: [number, number][] = [];
  for (let i = 0; i < 6000 && taken.length < 110; i++) {
    const x = -36 + rand() * 72;
    const z = -47 + rand() * 27;
    const h = terrain.heightAt(x, z);
    if (h < 0.15 || h > 4.2 || terrain.inlandAt(x, z) < 1.8 || !free(x, z, 0.6) || Math.hypot(x - VOLCANO.x, z - VOLCANO.z) < 8) continue;
    const k = 0.95 + rand() * 0.55;
    if (blocks(s, x, z, 3 * k, 1.5) || taken.some(([a, b]) => Math.hypot(a - x, b - z) < 2.1)) continue;
    taken.push([x, z]);
    trees[taken.length % 3].push({ x, y: h - 0.1, z, s: k, ry: rand() * 6.28, tint: new THREE.Color().setHSL(0, 0, 0.85 + rand() * 0.15).getHex() });
  }
  trees.forEach((t, k) => s.scene.add(crowd(`tree:${k}`, () => jungleTreeModel(k), t, { bend: 0.006 })));

  // Palms ring the beaches wherever they won't hide the path.
  let palms = 0;
  for (let i = 0; i < 5000 && palms < 44; i++) {
    const x = -42 + rand() * 80;
    const z = -26 + rand() * 48;
    const inl = terrain.inlandAt(x, z);
    const tall = 2.5 + rand() * 1.1;
    if (inl < 0.7 || inl > 2.6 || terrain.heightAt(x, z) < -0.12 || town(x, z) || castle(x, z) || !free(x, z, 0.5) || blocks(s, x, z, tall + 0.4, 1.6) || taken.some(([a, b]) => Math.hypot(a - x, b - z) < 2.5)) continue;
    taken.push([x, z]);
    addPalm(s, x, z, tall);
    palms++;
  }

  const tufts: Spot[] = [];
  const ferns: Spot[] = [];
  const blooms: Spot[][] = [[], [], []];
  const bushes: Spot[][] = [[], [], []];
  for (let i = 0; i < 26000; i++) {
    const x = -42 + rand() * 78;
    const z = -30 + rand() * 48;
    const h = terrain.heightAt(x, z);
    if (h < -0.05 || h > 3.4) continue;
    const inl = terrain.inlandAt(x, z);
    const path = terrain.pathAt(x, z);
    if (inl < 1.55 || path < 1.08 || !free(x, z, 0) || castle(x, z) || town(x, z)) continue;
    if (Math.abs(terrain.heightAt(x + 0.3, z) - h) + Math.abs(terrain.heightAt(x, z + 0.3) - h) > 0.3) continue;
    const n = fbm(x * 1.7, z * 1.7);
    const it: Spot = { x, y: h - 0.01, z, s: 0.8 + rand() * 0.65, ry: rand() * 6.28 };
    if (n > 0.16 && path > 1.75 && bushes[0].length + bushes[1].length + bushes[2].length < 190 && i % 9 === 0) bushes[i % 3].push(it);
    else if (n > 0.02 && path > 1.6 && ferns.length < 150 && i % 8 === 0) ferns.push(it);
    else if (n < -0.1 && i % 7 === 0) blooms[Math.floor(i / 7) % 3].push(it);
    else if (tufts.length < 6500) tufts.push(it);
  }
  s.scene.add(crowd('tuft', tuftModel, tufts, { bend: 0.35, shadow: false }));
  s.scene.add(crowd('fern', fernModel, ferns, { bend: 0.05, shadow: false, twoSided: true }));
  [0xffd23f, 0xff6a8a, 0xf6f0ff].forEach((c, i) => s.scene.add(crowd(`bloom:${i}`, () => flowerModel(c), blooms[i], { bend: 0.3, shadow: false })));
  [0, 0xff4f7a, 0xffa23a].forEach((c, i) => s.scene.add(crowd(`bush:${i}`, () => bushModel(c), bushes[i], { bend: 0.04, twoSided: true })));

  // Shells and starfish on the sand.
  const stars: Spot[] = [];
  const shells: Spot[] = [];
  for (let i = 0; i < 2600; i++) {
    const x = -40 + rand() * 76;
    const z = -24 + rand() * 46;
    const h = terrain.heightAt(x, z);
    if (h < -0.62 || h > -0.03 || terrain.pathAt(x, z) < 1.2) continue;
    (i % 3 ? shells : stars).push({ x, y: h + 0.01, z, s: 0.7 + rand() * 0.6, ry: rand() * 6 });
  }
  s.scene.add(crowd('starfish', () => {
    const m = new Model();
    for (let i = 0; i < 5; i++) m.add(new THREE.ConeGeometry(0.075, 0.3, 6), 0xe8602c, { at: [Math.cos(i * 1.257) * 0.13, 0.02, Math.sin(i * 1.257) * 0.13], rot: [0, -i * 1.257, -Math.PI / 2], scale: [0.5, 1, 1], finish: 'earth' });
    return m;
  }, stars.slice(0, 90), { shadow: false }));
  s.scene.add(crowd('shell', () => {
    const m = new Model();
    for (let i = -3; i <= 3; i++) m.add(new THREE.CapsuleGeometry(0.026, 0.15, 1, 5), i % 2 ? 0xffe6d8 : 0xf0a898, { at: [Math.sin(i * 0.26) * 0.08, 0.035, -Math.cos(i * 0.26) * 0.08], rot: [Math.PI / 2 + 0.25, 0, i * 0.26], roughness: 0.3 });
    return m;
  }, shells.slice(0, 170), { shadow: false }));
}

function theSea(s: Site): void {
  const { terrain, rand } = s;
  const sea = new SeaMaterial(terrain);
  anim.clocks.push(sea.clock, terrain.clock);
  const water = new THREE.Mesh(new THREE.PlaneGeometry(500, 500).rotateX(-Math.PI / 2), sea);
  water.receiveShadow = true;
  water.name = 'water';
  s.scene.add(water, terrain.mesh);
  const bed = new THREE.Mesh(new THREE.PlaneGeometry(500, 500).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x0a4a6a }));
  bed.position.y = FLOOR - 0.03;
  s.scene.add(bed);

  // Rocks awash, reef in the shallows.
  const rocks: Spot[][] = [[], [], []];
  for (let i = 0, n = 0; i < 4000 && n < 46; i++) {
    const x = -42 + rand() * 82;
    const z = -28 + rand() * 52;
    const h = terrain.heightAt(x, z);
    if (h > -0.9 || h < -2.55 || s.spaces.some((o) => Math.hypot(o.pos.x - x, o.pos.z - z) < 3.1) || Math.hypot(x - SHIP.x, z - SHIP.z) < 6.5 || Math.hypot(x - KRAKEN.x, z - KRAKEN.z) < 6 || (Math.abs(x + 21) < 5 && z > 14)) continue;
    const k = 0.6 + rand() * 0.75;
    rocks[n++ % 3].push({ x, y: -0.72 + k * 0.12, z, s: k, ry: rand() * 6, sy: 0.9 + rand() * 0.5 });
    terrain.addFoam(x, z, k * 0.7);
  }
  rocks.forEach((r, k) => s.scene.add(crowd(`rock:${k}`, () => rockModel(k), r)));
  const coral: Spot[][] = [[], []];
  const tints = [0xe8506a, 0xf08a3a, 0xc05ad0, 0xf0c84a, 0x4ac8b0];
  for (let i = 0; i < 9000 && coral[0].length + coral[1].length < 170; i++) {
    const x = -38 + rand() * 72;
    const z = -24 + rand() * 46;
    const h = terrain.heightAt(x, z);
    if (h > -1.25 || h < -2.4 || fbm(x * 1.3 + 9, z * 1.3) < 0.05) continue;
    coral[i % 2].push({ x, y: h, z, s: 0.8 + rand() * 0.8, ry: rand() * 6, tint: tints[Math.floor(rand() * 5)] });
  }
  coral.forEach((c, k) => s.scene.add(crowd(`coral:${k}`, () => coralModel(k), c, { shadow: false })));

  // The flagship at anchor.
  const fs = ship();
  fs.group.scale.setScalar(0.8);
  fs.group.position.set(SHIP.x, SEA_HIGH, SHIP.z);
  fs.group.rotation.set(0, 0.3, 0, 'YXZ');
  s.scene.add(fs.group);
  anim.ship = fs;
  anim.flags.push(...fs.flags);
  for (const c of fs.crew) anim.npcs.push({ ...c, y: c.group.position.y, ry: c.group.rotation.y, mode: c === fs.crew[2] ? 'work' : c === fs.crew[1] ? 'look' : 'wave' });
  for (let i = -8; i <= 8; i++) terrain.addFoam(SHIP.x + Math.cos(0.3) * i * 0.46, SHIP.z - Math.sin(0.3) * i * 0.46, 1.25 * (1 - (Math.max(0, i) / 9) ** 2) + 0.05);

  // The wreck lies broken between the ghost walk and the Long Bar.
  const wreck = ghostWreck();
  for (const [half, x, z, ry, roll, pitch] of [[wreck.bow, 16.6, -10.2, 0.16, -0.3, 0.1], [wreck.stern, 15.1, -10.5, -0.1, 0.24, 0.06]] as const) {
    half.position.set(x, -0.75, z);
    half.rotation.set(roll, ry, pitch, 'YXZ');
    half.scale.setScalar(0.78);
    s.stat.add(half);
  }
  for (let i = -5; i <= 5; i++) terrain.addFoam(15.8 + i * 0.85, -10.3, 0.35);
  for (let i = 0; i < 4; i++) {
    const w = glowSprite(0x58ffb0, 1.1, 0.9);
    const base = new THREE.Vector3(12.5 + i * 2.2, 1.8 + (i % 2) * 0.7, -10.2);
    s.scene.add(w);
    anim.wisps.push({ obj: w, phase: i * 2.2, base });
  }

  for (const [o, x, z, y, foam] of [
    [buoy(), 7.6, 16, SEA_HIGH, 0.4], [buoy(), -8.4, -3.5, SEA_HIGH, 0.4], [buoy(), 28.5, 13.4, SEA_HIGH, 0.4], [buoy(), 18, -20.5, SEA_HIGH, 0.4],
    [barrel(), -5, -2.4, SEA_HIGH - 0.5, 0.3], [crate(0.7), 9.2, 9.2, SEA_HIGH - 0.45, 0.35], [barrel(), -19.8, -3, SEA_HIGH - 0.5, 0.3], [rowboat(), 8.2, 6.6, SEA_HIGH, 0.4],
  ] as const) afloat(s, o, x, z, x, y, 1, foam);

  // Sea life.
  anim.shark = shark();
  anim.shark.scale.setScalar(1.15);
  s.scene.add(anim.shark);
  const splashGeo = new THREE.RingGeometry(0.4, 0.75, 28).rotateX(-Math.PI / 2);
  for (let i = 0; i < 2; i++) {
    const splash = new THREE.Mesh(splashGeo, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, depthWrite: false }));
    const d = dolphin();
    s.scene.add(d, splash);
    anim.dolphins.push({ obj: d, splash, offset: i * 0.32 });
  }
  anim.turtle = turtle();
  s.scene.add(anim.turtle.group);
  // Each loop stays over water deep enough to cover the fish at low tide.
  const schools = [[-7.5, -5, 1.6], [-3.5, 10.6, 1.3], [8.8, -1.9, 1.1], [-17.5, -4.5, 1.7], [7.9, 12.2, 1.5], [19.5, -8.6, 1.2]].map(([x, z, r], i) => ({ x, z, r, n: 9, speed: (i % 2 ? -1 : 1) * (0.5 + i * 0.05) }));
  const fish = swarm('fish', fishModel, schools.flatMap((sc, k) => Array.from({ length: sc.n }, () => ({ x: 0, y: 0, z: 0, s: 1, tint: [0xff8a1c, 0xffd23f, 0x3fb8ff][k % 3] }))), { shadow: false });
  fish.frustumCulled = false;
  s.scene.add(fish);
  anim.fish = { mesh: fish, schools };
  anim.kraken = kraken();
  anim.kraken.group.position.copy(KRAKEN);
  anim.kraken.group.rotation.y = -0.45;
  // Heaves its brow back to glare at the board.
  anim.kraken.group.children[0].rotation.x = -0.55;
  s.scene.add(anim.kraken.group);
  terrain.addFoam(KRAKEN.x, KRAKEN.z, 1.5);
}

function buildScenery(scene: THREE.Scene, spaces: Space[]): void {
  anim = emptyAnim();
  const berths = layout.crossings
    .filter((c) => c.tide === 'high')
    .map((c) => {
      const p = spaces[c.from].pos.clone().lerp(spaces[c.ids[0]].pos, 2.95 / BARGE_GAP);
      return { x: p.x, z: p.z, r: 1.95, y: -1.75 };
    });
  const terrain = buildTerrain({ spaces, overWater: layout.decks, bars: layout.bars, isles: ISLES, patches: PATCHES, berths });
  anim.terrain = terrain;
  const s: Site = { scene, stat: new THREE.Group(), terrain, spaces, rand: seeded(0x5ea) };

  crossings(s);
  portGull(s);
  cannonKey(s);
  skullIsland(s);
  keepersRock(s);
  treasureAtoll(s);
  planting(s);
  theSea(s);

  for (const [x, z] of [[33.8, 14.2], [34.6, 14.8], [33, -19.2], [34.4, -18.8], [4.4, 20.4]]) addPalm(s, x, z, 2.7);
  // Torches light the trail where there's room beside it.
  [1, 5, 8, 24, 33, 38, 52, 58].forEach((id, i) => {
    const p = spaces[id]?.pos;
    if (!p || p.y < -0.1 || layout.decks.has(id)) return;
    for (let k = 0; k < 8; k++) {
      const a = Math.PI + k * 0.785 + i;
      const [x, z] = [p.x + Math.cos(a) * 1.75, p.z + Math.sin(a) * 1.75];
      if (terrain.pathAt(x, z) < 1.45 || Math.abs(terrain.heightAt(x, z) - p.y) > 0.3 || z > p.z + 1.2) continue;
      addTorch(s, x, z, i * 0.9);
      break;
    }
  });
  [[-23.5, 16.2], [-9.4, 10.6], [0.4, 7], [27.6, 8.6], [-15, -9.4], [33, 15.6]].forEach(([x, z], i) => {
    const c = crab(i % 2 ? 0xe04a34 : 0xf07a2c);
    const y = terrain.heightAt(x, z) + 0.05;
    scene.add(c);
    anim.crabs.push({ obj: c, phase: i * 1.3, x, z, y, dir: i * 0.9 });
  });
  for (let i = 0; i < 6; i++) {
    const g = bird(0xffffff, 0xd8dfe8, 0xf0a020);
    g.group.scale.setScalar(0.8);
    scene.add(g.group);
    anim.gulls.push({ ...g, r: 27 + i * 2.4, y: 5.4 + i * 0.4, speed: i % 2 ? 0.12 : -0.1, phase: i * 1.6 });
  }
  scene.add(fuse(s.stat));

  // Stepping stones everywhere but across the barges' berths, which open and close.
  const entries = new Set(layout.crossings.filter((c) => c.tide === 'high').map((c) => c.ids[0]));
  scene.add(buildSpaces(spaces.map((o) => ({ ...o, next: o.next.filter((n) => !entries.has(n)) }))));
}

// ------------------------------------------------------------------ the tide, as seen

function setLevel(k: number): void {
  anim.level = k;
  if (anim.terrain) anim.terrain.sea.value = SEA_LOW + (SEA_HIGH - SEA_LOW) * k;
  for (const m of anim.masts) m.mast.set(m.tide === 'high' ? k : 1 - k);
}

function setFlotsam(scene: THREE.Scene, spaces: Space[], ids: number[]): void {
  for (const [id, obj] of anim.flotsam) {
    if (ids.includes(id)) continue;
    scene.remove(obj);
    anim.flotsam.delete(id);
  }
  for (const id of ids) {
    if (anim.flotsam.has(id)) continue;
    const g = new THREE.Group();
    const box = chest(true);
    box.scale.setScalar(0.62);
    g.add(box);
    const glow = glowSprite(0xffe08a, 1.6, 0.5);
    glow.position.y = 0.5;
    g.add(glow);
    g.position.copy(spaces[id].pos).add(new THREE.Vector3(0.05, 0.25, -0.1));
    g.rotation.y = 0.3;
    scene.add(g);
    anim.flotsam.set(id, g);
  }
}

// ------------------------------------------------------------------ animation

const fm = new THREE.Matrix4();
const fq = new THREE.Quaternion();
const fv = new THREE.Vector3();
const fs1 = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);

/** The dolphins' loop: an oval of open water, with a leap on each long side. */
const DOLPHIN = { x: 20, z: 20.6, rx: 6.5, rz: 1.3, speed: 0.5, depth: 0.8, peak: 2, window: 0.5, cross: 0 };
DOLPHIN.cross = Math.sqrt(1 - DOLPHIN.depth / (DOLPHIN.depth + DOLPHIN.peak));
const dv0 = new THREE.Vector3();
const dv1 = new THREE.Vector3();

function dolphinAt(t: number, offset: number, sea: number, out: THREE.Vector3): THREE.Vector3 {
  const D = DOLPHIN;
  const a = D.speed * t - offset;
  const r = 1 - offset * 0.06;
  // Distance into the nearest leap, -1 to 1 across it.
  const near = Math.round((a / Math.PI - 0.5)) * Math.PI + Math.PI / 2;
  const u = (a - near) / D.window;
  const leap = Math.abs(u) < 1 ? (D.depth + D.peak) * (1 - u * u) : 0;
  return out.set(D.x + Math.cos(a) * D.rx * r, sea - D.depth + leap + Math.sin(t * 1.3 + offset * 3) * 0.06, D.z + Math.sin(a) * D.rz * r);
}

function updateScenery(t: number): void {
  const sea = SEA_LOW + (SEA_HIGH - SEA_LOW) * anim.level;
  const drop = sea - SEA_HIGH;
  wind.value = t;
  for (const c of anim.clocks) c.value = t;
  const water = anim.terrain?.mesh.parent?.getObjectByName('water');
  if (water) water.position.y = sea;
  for (const f of anim.flags) {
    const pos = f.geometry.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      pos.setZ(i, (Math.sin(t * 6 - x * 4.4) * 0.12 + Math.sin(t * 3.7 - x * 2 + pos.getY(i) * 3) * 0.05) * Math.min(1, x * 1.4));
    }
    pos.needsUpdate = true;
    f.geometry.computeVertexNormals();
  }
  for (const b of anim.barges) {
    const k = Math.min(1, -drop / (SEA_HIGH - SEA_LOW));
    b.obj.position.y = b.low * k + (1 - k) * Math.sin(t * 1.3 + b.tilt * 40) * 0.02;
    b.obj.rotation.z = b.tilt * k;
    b.obj.rotation.x = -0.14 * k;
  }
  const s = anim.ship;
  if (s) {
    s.group.position.y = sea + Math.sin(t * 0.9) * 0.05;
    s.group.rotation.x = Math.sin(t * 0.9 + 1) * 0.022;
    s.group.rotation.z = Math.sin(t * 0.7) * 0.014;
    s.wheel.rotation.x = Math.sin(t * 0.5) * 0.8;
    // A volley every nine seconds; the smoke billows out and fades.
    s.smoke.group.visible = s.smoke.burst((t % 9) * 0.6);
    s.parrot.rotation.y = 0.6 + Math.sin(t * 0.8) * 0.5;
    for (const l of s.lanterns) l.material.opacity = 0.42 + Math.sin(t * 3 + l.position.z) * 0.08;
  }
  // The fort answers a few seconds later, from a different gun each time.
  if (anim.gunSmoke && anim.guns.length) {
    const gun = anim.guns[Math.floor((t + 4.5) / 9) % anim.guns.length];
    anim.gunSmoke.group.position.copy(gun.at);
    anim.gunSmoke.group.rotation.y = gun.yaw;
    anim.gunSmoke.group.visible = anim.gunSmoke.burst(((t + 4.5) % 9) * 0.6);
  }
  if (anim.beam) anim.beam.rotation.y = t * 0.6;
  if (anim.shark) {
    // Patrols the deep channel between the port and Skull Island.
    const a = -t * 0.35;
    anim.shark.position.set(-7.2 + Math.cos(a) * 2.6, sea - 0.52 + Math.sin(t * 0.8) * 0.06, -3.6 + Math.sin(a) * 2.6);
    anim.shark.rotation.y = -a + Math.PI + Math.sin(t * 3) * 0.07;
  }
  for (const p of anim.palms) {
    p.obj.rotation.x = Math.sin(t * 1.1 + p.phase) * 0.022;
    p.obj.rotation.z = Math.sin(t * 0.8 + p.phase * 1.3) * 0.028;
  }
  for (const b of anim.floats) {
    // Rests on the bottom when the water drops away.
    const bottom = (anim.terrain?.heightAt(b.obj.position.x, b.obj.position.z) ?? FLOOR) + 0.2;
    b.obj.position.y = Math.max(bottom, b.y + drop + Math.sin(t * 1.4 + b.phase) * 0.06);
    b.obj.rotation.z = Math.sin(t * 1.1 + b.phase) * 0.09 * b.roll;
    b.obj.rotation.x = Math.cos(t * 0.9 + b.phase) * 0.06 * b.roll;
  }
  for (const c of anim.crabs) {
    // Scuttle sideways, pause, scuttle back.
    const step = Math.max(-1, Math.min(1, Math.sin(t * 0.7 + c.phase) * 2)) * 0.6;
    c.obj.position.set(c.x + Math.cos(c.dir) * step, c.y + Math.abs(Math.sin(t * 12)) * 0.03 * Math.abs(Math.cos(t * 0.7 + c.phase)), c.z + Math.sin(c.dir) * step);
    c.obj.rotation.y = -c.dir;
  }
  for (const g of anim.gulls) flyBird(g, t, 0, -2, g.r, g.y, g.speed, g.phase);
  for (const w of anim.wisps) {
    w.obj.position.set(w.base.x + Math.sin(t * 0.7 + w.phase) * 0.4, w.base.y + Math.sin(t * 1.3 + w.phase) * 0.25, w.base.z + Math.cos(t * 0.5 + w.phase) * 0.4);
    w.obj.material.opacity = 0.5 + Math.sin(t * 2.3 + w.phase) * 0.3;
  }
  for (const tr of anim.torches) {
    const f = 1 + Math.sin(t * 13 + tr.phase) * 0.12 + Math.sin(t * 7.3 + tr.phase * 2) * 0.08;
    tr.flame.scale.set(1 / f, f, 1 / f);
    tr.flame.rotation.z = Math.sin(t * 5 + tr.phase) * 0.12;
    tr.glow.material.opacity = 0.4 + (f - 1) * 1.1;
  }
  for (const n of anim.npcs) {
    const p = t + n.phase;
    n.group.position.y = n.y + Math.abs(Math.sin(p * 2.2)) * 0.035;
    n.group.rotation.y = n.ry + (n.mode === 'look' ? Math.sin(p * 0.6) * 0.5 : Math.sin(p * 0.9) * 0.08);
    n.arm.rotation.z = n.mode === 'wave' ? 2.4 + Math.sin(p * 7) * 0.4 : n.mode === 'work' ? 0.6 + Math.sin(p * 4) * 0.5 : 0.35;
  }
  for (const sm of anim.smokes) sm.smoke.update(t + sm.offset * 10);
  for (const sp of anim.sparkles) {
    const k = Math.max(0, Math.sin(t * 2.5 + sp.phase));
    sp.obj.material.opacity = k * k;
    sp.obj.scale.setScalar(0.3 + k * 0.6);
  }
  if (anim.fish) {
    let i = 0;
    for (const sc of anim.fish.schools) {
      for (let k = 0; k < sc.n; k++, i++) {
        const a = t * sc.speed + k * 0.22 + Math.sin(k * 5) * 0.12;
        const r = sc.r * (0.8 + chance(k, 131) * 0.4);
        fv.set(sc.x + Math.cos(a) * r, sea - 0.38 - chance(k, 132) * 0.3, sc.z + Math.sin(a) * r);
        fq.setFromAxisAngle(UP, -a + (sc.speed > 0 ? 0 : Math.PI) + Math.sin(t * 9 + k) * 0.15);
        anim.fish.mesh.setMatrixAt(i, fm.compose(fv, fq, fs1.setScalar(1.1)));
      }
    }
    anim.fish.mesh.instanceMatrix.needsUpdate = true;
  }

  // Kraken: surfaces every 24 seconds, waves its arms about, then sinks.
  if (anim.kraken) {
    const k = t % 24;
    const up = k < 3 ? k / 3 : k < 13 ? 1 : k < 16 ? 1 - (k - 13) / 3 : 0;
    const e = up * up * (3 - 2 * up);
    anim.kraken.group.visible = up > 0;
    anim.kraken.group.position.y = sea - 5.4 + e * 5;
    if (up > 0) anim.kraken.update(t);
  }
  // A pair of dolphins laps the open water south-east of the palm islet,
  // just under the surface, and leaps clear on each long side of the loop.
  // They never leave, so none ever pops in or out of view.
  for (const d of anim.dolphins) {
    const at = (time: number, out: THREE.Vector3) => dolphinAt(time, d.offset, sea, out);
    at(t, dv0);
    at(t + 0.03, dv1).sub(dv0);
    d.obj.position.copy(dv0);
    d.obj.rotation.set(-Math.atan2(dv1.y, Math.hypot(dv1.x, dv1.z)), Math.atan2(dv1.x, dv1.z), 0, 'YXZ');
    // Splash rings where it breaks the surface and where it dives back in.
    const lap = DOLPHIN.speed * t - d.offset;
    let sk = -1;
    for (const c of [0.5, 1.5]) {
      for (const edge of [-1, 1]) {
        const cross = c * Math.PI + edge * DOLPHIN.window * DOLPHIN.cross;
        const since = (lap - cross - Math.floor((lap - cross) / (Math.PI * 2)) * Math.PI * 2) / DOLPHIN.speed;
        if (since < 0.6 && (sk < 0 || since < sk)) {
          sk = since;
          dolphinAt((cross + d.offset) / DOLPHIN.speed, d.offset, sea, dv1);
          d.splash.position.set(dv1.x, sea + 0.03, dv1.z);
        }
      }
    }
    d.splash.visible = sk >= 0;
    if (sk >= 0) {
      d.splash.scale.setScalar(0.6 + sk * 2.5);
      (d.splash.material as THREE.MeshBasicMaterial).opacity = Math.min(1, sk * 12) * (1 - sk / 0.6);
    }
  }
  if (anim.turtle) {
    const a = t * 0.22;
    anim.turtle.group.position.set(-6.4 + Math.cos(a) * 1.5, sea - 0.1 + Math.sin(t * 1.2) * 0.04, 11.4 + Math.sin(a) * 1);
    anim.turtle.group.rotation.y = -a;
    for (const f of anim.turtle.flippers) f.rotation.z = Math.sin(t * 3 + (f.userData.side as number)) * 0.4 * (f.userData.side as number);
  }
}

export function pirateCove(): BoardDef {
  layout = coveLayout();
  const { spaces, startId } = layout;
  return {
    id: 'pirate',
    name: 'Pirate Cove',
    spaces,
    startId,
    song: pirateTheme,
    buildScenery,
    updateScenery,
    ownTiles: true,
    sky: [0x3f9be8, 0xffe2c4],
    overview: { at: new THREE.Vector3(-1, 0, 1), zoom: 2.75 },
    intro: 'The tide turns every 2 rounds. Low tide bares the sandbars; high tide floats the barges. Watch the pennants!',
    rules: (ctx) => coveRules(ctx, layout, { setLevel, setFlotsam: (ids) => setFlotsam(ctx.scene, ctx.spaces, ids) }),
    happening: {
      title: 'Cannon blast!',
      description: 'The flagship fires you clear across the cove!',
      style: 'launch',
    },
  };
}
