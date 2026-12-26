import * as THREE from 'three';
import { manorTheme } from '../audio/songs/manor';
import { skyDome } from '../render/environment';
import { Model } from '../render/model';
import { flyBird, glowSprite, seeded, Smoke, type Bird } from './decor';
import { bushGeo, Grounds, hedge, kerbs, LAKE, lawn, leafMaterial, mist, reedGeo, rockGeo, toadstoolGeo, topiary, treeKind, waterMaterial, type LightPool } from './manorGrounds';
import { buildHouse, type House } from './manorHouse';
import { clock, kitMesh, many, plain, Tone, tube, turned, V, type Spot } from './manorKit';
import { DOORS, HUES, planSpaces, ROOMS, roomOf, setDoors, spaceId, type Hue } from './manorPlan';
import { bat, cat, crypt, fence, fountain, gates, graveGeo, lampPost, lilyGeo, pumpkinGeo, resident, rowboat, scarecrow, signpost, vineGeo, well } from './manorProps';
import { buildInterior, type Interior } from './manorRooms';
import { easeOutBack } from '../core/tasks';
import type { BoardContext, BoardDef, BoardRules, Space } from './types';
import { buildSpaces } from './view';

/**
 * Hollow Hill Manor by moonlight, seen with its roof off: nine furnished
 * rooms, a promenade round the great clock, and a graveyard walk behind a
 * locked garden door. Every second round the clock strikes and a different
 * set of secret doors stands open. The Lodger, a ghost with no room of his
 * own, haunts one room each round and carries off whoever stops there.
 */

/** Rounds between strikes of the great clock. */
const STRIKE_EVERY = 2;
/** The foyer is always safe: it is where knocked-out players wake up. */
const HAUNTS = ROOMS.map((_, i) => i).slice(1);
const DRAWER_COINS = 5;
const MOON = new THREE.Vector3(-11, 17, -5);

// ------------------------------------------------------------------ the world

interface World {
  update(t: number): void;
  /** Jumps every door to where it belongs. `slide` 0..1 is how far the set for `to` has opened. */
  doors(from: Hue, to: Hue, slide: number): void;
  hue(hue: Hue): void;
  haunt(room: number): void;
  /** Lets the haunted room's floor fade while the Lodger is between rooms. */
  leave(): void;
  /** Where the Lodger hovers in a room. */
  spot(room: number): THREE.Vector3;
  lodger: THREE.Group;
  clockAt: THREE.Vector3;
}

/** Where the Lodger hangs about in each room, clear of the paths. */
const LODGER_SPOT: [number, number][] = [[0, 9], [3.6, -0.6], [-16.4, 11.5], [-13, 1.6], [-18.3, -8.9], [-2.8, -9.2], [21.6, -10.9], [19.2, -0.2], [18.4, 10.8]];

function buildWorld(scene: THREE.Scene, spaces: Space[]): World {
  const rand = seeded(0x6057);
  const between = (a: Space, b: Space): [THREE.Vector3, THREE.Vector3] => [a.pos, b.pos];
  // Paths indoors get the carpet runner; the graveyard walk gets cobbles.
  const outdoors = (p: THREE.Vector3) => roomOf(p) < 0;
  const links: [THREE.Vector3, THREE.Vector3][][] = [[], [], [], []];
  const walk: [number, number, number, number][] = [[0, 17, 0, 19.2]];
  const hueOf = (a: number, b: number) => DOORS.find((d) => d.hue !== undefined && spaceId(d.from) === a && spaceId(d.to) === b)?.hue;
  for (const s of spaces) {
    for (const n of s.next) {
      const to = spaces[n];
      if (outdoors(s.pos) || outdoors(to.pos)) {
        walk.push([s.pos.x, s.pos.z, to.pos.x, to.pos.z]);
        if (outdoors(s.pos) && outdoors(to.pos)) continue;
      }
      const hue = hueOf(s.id, n);
      links[hue === undefined ? 0 : hue + 1].push(between(s, to));
    }
  }

  // --- Light: a high moon from behind, cool fill, warm rooms -----------------
  scene.traverse((o) => {
    if (o instanceof THREE.HemisphereLight) {
      o.color.set(0x8fa4ff);
      o.groundColor.set(0x4a3a6a);
      o.intensity = 0.55;
    } else if (o instanceof THREE.DirectionalLight) {
      // The stock sun becomes a soft fill from the camera's side.
      o.color.set(0xb8b0ff);
      o.intensity = 0.4;
      o.castShadow = false;
    }
  });
  const dome = scene.getObjectByName('sky');
  if (dome) scene.remove(dome);
  scene.add(skyDome(0x0d1440, 0x4a3a86, { sun: MOON.clone().normalize(), sunColor: 0xcfdcff, clouds: 0.35 }));
  scene.fog = new THREE.Fog(0x232452, 48, 150);
  const moon = new THREE.DirectionalLight(0xbccfff, 3.6);
  moon.position.copy(MOON).multiplyScalar(2);
  moon.castShadow = true;
  moon.shadow.mapSize.set(4096, 4096);
  // One shadow map over the whole estate, so nothing pops as the camera moves.
  Object.assign(moon.shadow.camera, { left: -40, right: 40, top: 27, bottom: -27, near: 5, far: 95 });
  moon.shadow.bias = -0.0004;
  moon.shadow.normalBias = 0.04;
  moon.shadow.radius = 2.5;
  scene.add(moon, moon.target);
  // Follows the players about, taking its color from the nearest lamp.
  const glow = new THREE.PointLight(0xffa050, 26, 18, 1.7);
  const chill = new THREE.PointLight(0x4dffc0, 20, 12, 1.6);
  scene.add(glow, chill);

  // --- Terrain and planting ---------------------------------------------------
  const pools: LightPool[] = [];
  const lampAt: Spot[] = [];
  for (const [x, z] of [[-5.2, 18.6], [5.2, 18.6], [-14.6, -18.1], [-5, -22], [1, -18.1], [-29.8, 16], [30, 10.5], [-20.5, 18.8], [20.5, 18.8]]) {
    lampAt.push({ x, z, ry: x });
    pools.push({ x, z, r: 6, k: 0.9 });
  }
  pools.push({ x: 0, z: 18.5, r: 7, k: 0.9 }, { x: -34, z: 11, r: 7, k: 0.8 }, { x: 4, z: -25, r: 9, k: 0.8 });
  // Light spilling from the house over the grass outside.
  for (let x = -24; x <= 24; x += 8) pools.push({ x, z: 17.5, r: 5, k: 0.3 }, { x, z: -17.5, r: 5, k: 0.25 });
  const gr = new Grounds(walk, pools);
  scene.add(gr.terrain(), mist(gr.mask));
  const s = new THREE.Group();
  scene.add(s);
  const place = <T extends THREE.Object3D>(o: T, x: number, z: number, ry = 0, scale = 1, dy = 0): T => {
    o.position.set(x, gr.height(x, z) + dy, z);
    o.rotation.y = ry;
    o.scale.setScalar(scale);
    s.add(o);
    return o;
  };
  const indoors = (x: number, z: number, pad = 0) => Math.abs(x) < 27.6 + pad && Math.abs(z) < 17.1 + pad;
  const wet = (x: number, z: number, k = 1) => Math.hypot((x - LAKE.x) / LAKE.rx, (z - LAKE.z) / LAKE.rz) < k;

  const treeSpots: [number, number, number][] = [
    [-31.5, 3.6, 1.05], [-36, -3.5, 1.25], [-31.6, -8.5, 1], [-38, -13, 1.35], [-32, -17.5, 1.15], [-40.5, 4.5, 1.2], [-41, 18, 1.2], [-25.5, -24, 1.2], [-20.5, -28.5, 1.3], [-31, -26, 1.4],
    [31.2, 14.5, 1.1], [38, 15.5, 1.25], [43.5, 9.5, 1.2], [30.8, -17, 1.1], [37, -19, 1.3], [44.5, -14, 1.3], [24, -23.5, 1.15], [18.5, -27, 1.2], [30, -26.5, 1.4], [45, -2, 1.25],
  ];
  for (let i = 0; i < 10; i++) {
    const a = Math.PI + (i / 9) * Math.PI + (rand() - 0.5) * 0.08;
    treeSpots.push([Math.cos(a) * (50 + rand() * 9), Math.sin(a) * (36 + rand() * 8) - 2, 1.4 + rand() * 0.7]);
  }
  const kinds = [treeKind(1, true), treeKind(2, true, 1.2), treeKind(3, true), treeKind(4, false, 1.15)];
  const crowns = [0xe0641c, 0xf09a28, 0xb83226, 0xd8812a, 0x9a3a5a];
  kinds.forEach((kind, k) => {
    const spots = treeSpots.filter((_, i) => i % kinds.length === k).map(([x, z, sc], i): Spot => ({ x, y: gr.height(x, z) - 0.05, z, s: sc, ry: x * 1.7 + i, color: 0xffffff }));
    s.add(many(kind.wood, spots.map(({ color: _, ...p }) => p)));
    if (kind.leaves) s.add(many(kind.leaves, spots.map((p, i) => ({ ...p, color: crowns[(i * 2 + k) % 5] })), { material: leafMaterial() }));
  });
  const near = treeSpots.slice(0, 20).map(([x, z]): [number, number] => [x, z]);
  s.add(lawn(gr, rand, near, (x, z) => indoors(x, z) || wet(x, z, 1.05)), kerbs(gr, rand));

  const scatterSpots = (n: number, ok: (x: number, z: number) => boolean, lo: number, hi: number): Spot[] => {
    const out: Spot[] = [];
    for (let i = 0; i < n * 30 && out.length < n; i++) {
      const [x, z] = [(rand() * 2 - 1) * 44, -32 + rand() * 56];
      if (indoors(x, z, 0.9) || wet(x, z, 1.15) || gr.lane(x, z) < 2.4 || !ok(x, z)) continue;
      out.push({ x, y: gr.height(x, z), z, ry: rand() * 6.3, s: lo + rand() * (hi - lo) });
    }
    return out;
  };
  const free = (x: number, z: number) => Math.hypot(x, (z - 21.4) * 1.5) > 7 && Math.hypot(x + 34, z - 11) > 5 && !(Math.abs(x - 4) < 9 && z < -24) && Math.hypot(x + 12.5, z + 25) > 4 && !lampAt.some((l) => Math.hypot(x - l.x, z - l.z) < 2);
  for (let k = 0; k < 3; k++) {
    const leafyBush = many(bushGeo(k), scatterSpots(13, (x, z) => free(x, z) && z < 19.5, 0.8, 1.5));
    (leafyBush.material as THREE.Material).side = THREE.DoubleSide;
    s.add(leafyBush, many(rockGeo(k), scatterSpots(12, free, 0.5, 1.3)));
  }
  for (const c of [0xff4f8a, 0x8a5fff, 0x2fe0b0]) s.add(many(toadstoolGeo(c), scatterSpots(20, free, 0.9, 1.9)));

  // --- Lake, east ----------------------------------------------------------------
  const water = new THREE.Mesh(new THREE.CircleGeometry(1, 64).rotateX(-Math.PI / 2), waterMaterial());
  water.scale.set(LAKE.rx * 1.08, 1, LAKE.rz * 1.08);
  water.position.set(LAKE.x, -0.16, LAKE.z);
  water.renderOrder = 2;
  s.add(water);
  const reeds: Spot[] = [];
  for (let i = 0; i < 34; i++) {
    const a = rand() * 6.28;
    if (Math.sin(a * 2 + 1) < -0.35) continue;
    const [x, z] = [LAKE.x + Math.cos(a) * LAKE.rx * 0.98, LAKE.z + Math.sin(a) * LAKE.rz * 0.98];
    reeds.push({ x, y: gr.height(x, z), z, ry: a, s: 0.8 + rand() * 0.6 });
  }
  const reedBed = many(reedGeo(), reeds);
  (reedBed.material as THREE.Material).side = THREE.DoubleSide;
  s.add(reedBed);
  for (const flower of [true, false]) {
    s.add(many(lilyGeo(flower), Array.from({ length: flower ? 9 : 17 }, () => {
      const a = rand() * 6.28;
      const r = 0.35 + rand() * 0.55;
      return { x: LAKE.x + Math.cos(a) * LAKE.rx * r, y: -0.13, z: LAKE.z + Math.sin(a) * LAKE.rz * r, ry: rand() * 6, s: 0.8 + rand() * 0.6 };
    }), { cast: false }));
  }
  const boat = rowboat();
  s.add(boat);
  // Jetty from the lawn.
  place(kitMesh('jetty', () => {
    const m = new Model();
    for (let i = 0; i < 11; i++) m.add(new THREE.BoxGeometry(0.36, 0.09, 1.5), i % 3 ? Tone.wood : 0x9a6a48, { at: [i * 0.4, 0.32, 0], rot: [0, (i % 2) * 0.04 - 0.02, 0], finish: 'wood', grain: 'z' });
    for (const x of [0.2, 2.1, 4]) for (const z of [-0.7, 0.7]) m.add(new THREE.CylinderGeometry(0.09, 0.1, 1.9, 9), Tone.woodDark, { at: [x, 0, z], finish: 'wood' });
    return m.geometry();
  }), 28.9, 1.4);

  // --- Pumpkin patch, west -----------------------------------------------------------
  const crow = scarecrow();
  place(crow.group, -34, 10.4, 0.7, 1.15);
  const patch: Spot[][] = [[], [], [], []];
  for (let i = 0; i < 34; i++) {
    const a = i * 2.4;
    const r = 1.5 + Math.sqrt(i) * 0.72;
    const [x, z] = [-34 + Math.cos(a) * r * 1.05, 11 + Math.sin(a) * r * 0.85];
    if (indoors(x, z, 0.5)) continue;
    patch[i % 5 === 0 ? 1 : i % 7 === 0 ? 2 : i % 3 === 0 ? 3 : 0].push({ x, y: gr.height(x, z) - 0.03, z, ry: i % 5 && i % 7 ? rand() * 6 : 0.4 + (rand() - 0.5) * 0.5, tilt: i % 5 && i % 7 ? 0 : -0.35, s: 0.7 + rand() * 0.85 });
  }
  // Jack-o'-lanterns lining the way in.
  for (const [x, z, sc] of [[-2.1, 18.2, 0.95], [2.1, 18.1, 1.05], [-2.7, 19.3, 0.75], [2.9, 19.5, 0.8], [-1.9, 23.6, 0.9], [2, 23.5, 0.8], [-13.4, -21.9, 0.7], [0, -21.8, 0.75], [9.3, -18.2, 0.7]]) patch[1 + (Math.round(sc * 20) % 2)].push({ x, y: gr.height(x, z), z, s: sc, ry: -x * 0.08, tilt: -0.38 });
  s.add(many(pumpkinGeo(0), patch[0]), many(pumpkinGeo(1), patch[1]), many(pumpkinGeo(2, 0xe85a12), patch[2]), many(pumpkinGeo(0, 0xe8d8a8), patch[3]));
  for (let k = 0; k < 2; k++) {
    const vines = many(vineGeo(k), Array.from({ length: 7 }, (_, i) => {
      const [x, z] = [-34 + Math.cos(i * 0.9 + k) * (2 + (i % 3) * 1.1), 11 + Math.sin(i * 0.9 + k) * (1.8 + (i % 3) * 0.9)];
      return { x, y: gr.height(x, z), z, ry: i * 1.3, s: 1 };
    }), { cast: false });
    (vines.material as THREE.Material).side = THREE.DoubleSide;
    s.add(vines);
  }

  // --- Front garden -------------------------------------------------------------------
  place(gates(), 0, 26.2);
  for (const x of [-14.6, 14.6]) for (const k of [0, 1]) place(fence(11.8), x + Math.sign(x) * k * 12.4, 26.2);
  place(fountain(), 0, 21.6);
  const pool = new THREE.Mesh(new THREE.CircleGeometry(1.64, 40).rotateX(-Math.PI / 2), waterMaterial(0x14506a, 2));
  place(pool, 0, 21.6, 0, 1, 0.5);
  const jets = new THREE.Group();
  place(jets, 0, 21.6);
  for (let i = 0; i < 28; i++) {
    const d = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 6), new THREE.MeshBasicMaterial({ color: 0xbfe8ff }));
    d.userData.k = (i * 0.618) % 1;
    d.userData.a = (i % 7) * 0.8976;
    jets.add(d);
  }
  for (const side of [-1, 1]) {
    place(hedge(6.4, 1.05, 0.8), side * 10.6, 19.2);
    place(hedge(6.4, 1.05, 0.8), side * 18.6, 19.2);
    place(hedge(3.4, 1.05, 0.8), side * 7.2, 21.2, Math.PI / 2);
    place(topiary('spiral'), side * 7.2, 18.8);
    place(topiary('balls'), side * 14.6, 19.1);
    place(topiary('cat'), side * 3.9, 18, -side * 0.4, 0.75);
  }
  for (const p of lampAt) p.y = gr.height(p.x, p.z);
  const lampGeo = lampPost();
  s.add(many(lampGeo.geometry, lampAt));
  const halos = lampAt.map((p) => {
    const h = glowSprite(0xff9a3c, 2, 0.5);
    h.position.set(p.x, p.y! + 2.3, p.z);
    scene.add(h);
    return h;
  });
  place(well(), 31.2, 5.4, 0.4);
  place(signpost([['MANOR', -2.6], ['GRAVES', 1.3], ['LAKE', 0.1]]), 8.9, 23.4, 0.2);

  // --- Graveyard walk, north ------------------------------------------------------------
  const tomb = crypt();
  place(tomb.group, -12.5, -25.2, 0.12);
  const kitty = cat();
  kitty.position.set(1.1, 3.75, 0.9);
  kitty.rotation.y = 0.5;
  tomb.group.add(kitty);
  const graves: Spot[][] = [[], [], [], [], [], []];
  for (const [x, z] of [[-20.6, -22.6], [-18.4, -23], [-17.6, -25.6], [-8, -23], [-5.9, -24.5], [-3.9, -23.1], [-1.8, -24.6], [0.2, -22.9], [13, -22.6], [15, -23.8], [15.4, -20.8], [17.4, -22.2], [-21.3, -19.4], [-20.9, -25.8], [-7.6, -26], [10, -23.6], [17.7, -19]]) {
    const i = graves.flat().length;
    graves[i % 6].push({ x, y: gr.height(x, z) - 0.04, z, ry: (rand() - 0.5) * 0.4, tilt: (rand() - 0.5) * 0.16, s: 0.95 + rand() * 0.25 });
  }
  graves.forEach((g, i) => s.add(many(graveGeo(i), g)));
  for (const x of [-26.6, 24.6]) place(fence(5.4), x, -21);
  // The old wing, still with its roof on, looks down over the graves.
  const house: House = buildHouse();
  place(house.group, 4, -32.5, 0, 1.12);
  house.group.updateMatrixWorld(true);

  // --- Indoors ------------------------------------------------------------------------------
  const inside: Interior = buildInterior(links);
  scene.add(inside.group);
  // Tiles, with the usual stepping stones on the lasting ways and lit studs on
  // the secret ones, which show only while their doors are open.
  const lasting = spaces.map((s) => ({ ...s, next: s.next.filter((n) => hueOf(s.id, n) === undefined) }));
  scene.add(buildSpaces(lasting));
  const studs = HUES.map((h, i) => {
    const geo = new Model().add(turned([[0, 0], [0.2, 0], [0.17, 0.05], [0.11, 0.07], [0, 0.07]], 20), 0xc8923a, { metalness: 0.7, roughness: 0.3 }).add(plain(new THREE.SphereGeometry(0.1, 12, 8)), h.color, { at: [0, 0.055, 0], scale: [1, 0.5, 1], glow: 1.6 }).geometry();
    const at: Spot[] = [];
    for (const [a, b] of links[i + 1]) {
      const n = Math.max(1, Math.floor(a.distanceTo(b) / 0.8) - 2);
      for (let k = 1; k <= n; k++) at.push({ x: a.x + ((b.x - a.x) * k) / (n + 1), y: 0.03, z: a.z + ((b.z - a.z) * k) / (n + 1) });
    }
    const mesh = many(geo, at, { cast: false });
    scene.add(mesh);
    return mesh;
  });
  // Brass arrows let into the floor of every doorway.
  const arrow = kitMesh('arrow', () => {
    const c = new THREE.Shape([[-0.42, -0.2], [0, 0.18], [0.42, -0.2], [0.42, 0.06], [0, 0.44], [-0.42, 0.06]].map(([x, y]) => new THREE.Vector2(x, y)));
    return new Model().add(new THREE.ShapeGeometry(c).rotateX(Math.PI / 2).scale(1, -1, 1), 0xffc53d, { metalness: 0.6, roughness: 0.3, glow: 0.55 }).geometry();
  });
  (arrow.material as THREE.Material).side = THREE.DoubleSide;
  const arrows = [-1, 0, 1, 2].map((h) => {
    const mesh = many(arrow.geometry, DOORS.filter((d) => (d.hue ?? -1) === h).map((d) => {
      const [a, b] = [spaces[spaceId(d.from)].pos, spaces[spaceId(d.to)].pos];
      return { x: d.x, y: 0.045, z: d.z, ry: Math.atan2(b.x - a.x, b.z - a.z) };
    }), { cast: false, material: arrow.material as THREE.Material });
    scene.add(mesh);
    return mesh;
  });
  // The clock's gems: one for each set of doors, on a slowly turning crown.
  const clockAt = V(-0.3, 0, -0.6);
  const gems = HUES.map((h, i) => {
    const g = new THREE.Mesh(new THREE.OctahedronGeometry(0.2, 0), new THREE.MeshStandardMaterial({ color: h.color, emissive: h.color, roughness: 0.08 }));
    g.position.set(clockAt.x + (i - 1) * 0.5, 2.42 + (i === 1 ? -0.05 : 0.06), clockAt.z + 0.98);
    scene.add(g);
    const halo = glowSprite(h.color, 0.9, 0);
    halo.position.copy(g.position).add(V(0, 0.05, 0.2));
    scene.add(halo);
    return { g, halo };
  });
  const hand = kitMesh('clockhand', () => new Model().add(new THREE.BoxGeometry(0.07, 0.68, 0.03), 0x2a1d1d, { at: [0, 0.28, 0] }).add(new THREE.ConeGeometry(0.1, 0.2, 4), 0x2a1d1d, { at: [0, 0.68, 0] }).add(new THREE.SphereGeometry(0.08, 12, 9), 0xffc53d, { metalness: 0.7, roughness: 0.25 }).geometry());
  const dial = new THREE.Group();
  dial.position.set(clockAt.x, 2.66, clockAt.z + 0.28);
  dial.rotation.x = -0.6;
  dial.add(hand);
  scene.add(dial);

  // The glasshouse tree, planted indoors where the frost can't reach.
  const elder = treeKind(9, true, 1);
  s.add(many(elder.wood, [{ x: -18.3, y: 0.35, z: -10.3, s: 0.62 }]), many(elder.leaves!, [{ x: -18.3, y: 0.35, z: -10.3, s: 0.62, color: 0x2fc8a0 }], { material: leafMaterial() }));

  // --- Residents -------------------------------------------------------------------------------
  const ghosts: { o: THREE.Group; move: (t: number, o: THREE.Object3D) => void }[] = [];
  const haunt = (o: THREE.Group, move: (t: number, o: THREE.Object3D) => void) => {
    scene.add(o);
    ghosts.push({ o, move });
  };
  haunt(resident('butler', 0.8), (t, o) => {
    // Carries on serving dinner, up one side of the table and down the other.
    o.position.set(-18.9 + Math.sin(t * 0.25) * 2.6, 0.95 + Math.sin(t * 1.4) * 0.08, 11.45);
    o.rotation.y = Math.cos(t * 0.25) > 0 ? 0.7 : -0.7;
  });
  haunt(resident('dame', 0.78), (t, o) => {
    o.position.set(-18.5 + 1.75, 0.15 + Math.sin(t * 1.2) * 0.06, 0.95);
    o.rotation.y = -Math.PI / 2 + Math.sin(t * 2.4) * 0.16;
  });
  haunt(resident('cook', 0.8), (t, o) => {
    o.position.set(2.9, 0.1 + Math.sin(t * 1.6) * 0.08, -15.8);
    o.rotation.y = -0.9 + Math.sin(t * 1.1) * 0.25;
  });
  haunt(resident('child', 0.62), (t, o) => {
    o.position.set(-0.3 + Math.sin(t * 0.3) * 2.6, 0.5 + Math.abs(Math.sin(t * 1.5)) * 0.5, -0.6 + Math.cos(t * 0.3) * 2.6);
    o.rotation.y = t * 0.3 + Math.PI / 2;
  });
  for (let i = 0; i < 3; i++) {
    for (const [k, who] of (['butler', 'dame'] as const).entries()) {
      haunt(resident(who, 0.78), (t, o) => {
        // Three couples waltzing: round the floor, and round each other.
        const a = t * 0.35 + (i / 3) * Math.PI * 2;
        const b = t * 1.5 + i + k * Math.PI;
        o.position.set(18.4 + Math.cos(a) * 1.75 + Math.cos(b) * 0.42, 0.1 + Math.sin(t * 2 + i) * 0.1, 10.9 + Math.sin(a) * 1.35 + Math.sin(b) * 0.42);
        o.rotation.y = -b - Math.PI / 2;
      });
    }
  }
  haunt(resident('child', 0.8), (t, o) => {
    o.position.set(LAKE.x + Math.sin(t * 0.17) * 3, 0.5 + Math.sin(t) * 0.2, LAKE.z + Math.cos(t * 0.23) * 5);
    o.rotation.y = Math.sin(t * 0.17);
  });
  haunt(resident('dame', 0.95), (t, o) => {
    const up = Math.sin(Math.min(1, ((t % 13) / 13) * 1.5) * Math.PI);
    o.position.set(-4.8, -2.2 + up * 2.5, -23.4);
    o.visible = up > 0.03;
    o.rotation.y = Math.sin(t * 0.8) * 0.5;
  });
  const lodger = resident('lodger', 1.25);
  scene.add(lodger);

  const bats: { b: Bird; cx: number; cz: number; r: number; y: number; speed: number; phase: number }[] = [];
  for (let i = 0; i < 9; i++) {
    const b = bat();
    b.group.scale.setScalar(0.95);
    scene.add(b.group);
    const tower = i < 5;
    bats.push({ b, cx: tower ? 8 : -36, cz: tower ? -30 : -6, r: 3 + i * 0.6, y: tower ? 9 + i * 0.5 : 6.5 + i * 0.3, speed: (i % 2 ? 1 : -1) * (0.8 + i * 0.06), phase: i * 1.9 });
  }
  const smokes = house.smokeAt.map((at) => {
    const m = new Smoke(5, 0.42, 2.6, 0.3, 0x6a6a9a, V(0.6, 0, -0.4));
    m.group.position.copy(house.group.localToWorld(at.clone()));
    scene.add(m.group);
    return m;
  });
  const wisps = Array.from({ length: 30 }, (_, i) => {
    const w = glowSprite([Tone.wisp, 0x7fb8ff, 0xffc060][i % 3], 0.5 + rand() * 0.4, 0.8);
    scene.add(w);
    const spot = i < 14 ? [-20 + rand() * 38, -26 + rand() * 8] : i < 22 ? [30 + rand() * 13, -12 + rand() * 20] : [-42 + rand() * 13, -14 + rand() * 26];
    return { w, x: spot[0], z: spot[1], y: 1 + rand() * 1.6, p: rand() * 10 };
  });
  // Sparks between the laboratory's coils.
  const arcs = [0, 1].map(() => {
    const m = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.6, 2.6, 5) }));
    scene.add(m);
    return m;
  });
  const arcGeo = Array.from({ length: 6 }, (_, k) => {
    const r = seeded(k + 70);
    return tube(Array.from({ length: 9 }, (_, i): [number, number, number] => [24.23 + i * 0.196, 1.83 + (i % 8 ? (r() - 0.5) * 0.4 : 0), 3.3 + i * 0.04 + (i % 8 ? (r() - 0.5) * 0.3 : 0)]), 0.022, 24, 4);
  });

  let haunted = -1;
  let shown = false;
  const camSun = scene.children.find((o): o is THREE.DirectionalLight => o instanceof THREE.DirectionalLight && o !== moon);
  const lampColor = new THREE.Color();
  let last = 0;
  const setDoor = (d: Interior['secrets'][number], open: number, t: number) => {
    d.wall.position.y = -2.05 * open;
    d.wall.position.x = open > 0.01 && open < 0.99 ? Math.sin(t * 60) * 0.02 : 0;
    d.wall.visible = open < 0.995;
    for (const g of d.gems) g.scale.setScalar(0.35 + 0.65 * open);
  };

  const world: World = {
    lodger,
    clockAt,
    doors(from, to, slide) {
      for (const d of inside.secrets) setDoor(d, from === to ? (d.hue === to ? 1 : 0) : d.hue === to ? slide : d.hue === from ? 1 - slide : 0, clock.value);
      const open = [0, 0, 0];
      open[from] = 1 - slide;
      open[to] = from === to ? 1 : slide;
      inside.carpet.uniforms.uOpen.value.fromArray(open);
      dial.rotation.z = 0;
      hand.rotation.z = -((from === to ? to : from + slide) * Math.PI * 2) / 3;
      arrows.forEach((a, i) => (a.visible = i === 0 || open[i - 1] > 0.6));
      studs.forEach((m, i) => (m.visible = open[i] > 0.6));
    },
    hue(hue) {
      // update() eases each gem's glow toward this.
      gems.forEach(({ g }, i) => (g.userData.lit = i === hue));
    },
    haunt(room) {
      haunted = room;
      shown = room >= 0;
      if (room < 0) return;
      const [x0, z0, x1, z1] = ROOMS[room].box;
      inside.carpet.uniforms.uHaunt.value.set((x0 + x1) / 2, (z0 + z1) / 2, (x1 - x0) / 2, (z1 - z0) / 2);
      lodger.position.copy(world.spot(room));
    },
    leave() {
      haunted = -1;
    },
    spot: (room) => V(LODGER_SPOT[room][0], 0.3, LODGER_SPOT[room][1]),
    update(t) {
      const dt = Math.min(0.1, Math.max(0, t - last));
      last = t;
      clock.value = t;
      for (const g of ghosts) g.move(t, g.o);
      for (const o of [lodger, ...ghosts.map((g) => g.o)]) for (const a of o.userData.arms as THREE.Object3D[]) a.rotation.z = (a.userData.side as number) * (Math.sin(t * 2.2 + o.position.x) * 0.22 - 0.05);
      const u = inside.carpet.uniforms.uHaunted;
      u.value += ((haunted >= 0 ? 1 : 0) - u.value) * Math.min(1, dt * 2);
      lodger.visible = shown;
      if (!lodger.userData.busy) lodger.position.y = 0.35 + Math.sin(t * 1.3) * 0.15;
      chill.position.copy(lodger.position).add(V(0, 2.2, 0.8));
      chill.intensity = haunted >= 0 ? 20 + Math.sin(t * 3) * 3 : 0;
      for (const b of bats) flyBird(b.b, t, b.cx, b.cz, b.r, b.y, b.speed, b.phase);
      for (const m of smokes) m.update(t);
      halos.forEach((h, i) => (h.material.opacity = 0.42 + Math.sin(t * 9 + i * 2.3) * 0.05 + Math.sin(t * 23 + i) * 0.03));
      for (const w of wisps) {
        w.w.position.set(w.x + Math.sin(t * 0.5 + w.p) * 1.2, w.y + Math.sin(t * 1.3 + w.p) * 0.5, w.z + Math.cos(t * 0.4 + w.p) * 1.2);
        w.w.material.opacity = 0.5 + Math.sin(t * 3 + w.p) * 0.3;
      }
      gems.forEach(({ g, halo }, i) => {
        g.rotation.y = g.userData.lit ? t * 1.6 : i;
        const m = g.material as THREE.MeshStandardMaterial;
        const ease = Math.min(1, dt * 3);
        m.emissiveIntensity += ((g.userData.lit ? 2.6 : 0.04) - m.emissiveIntensity) * ease;
        halo.material.opacity += ((g.userData.lit ? 0.4 : 0) - halo.material.opacity) * ease;
      });
      for (const d of inside.secrets) for (const g of d.gems) g.rotation.y = t * 0.8;
      crow.head.rotation.y = Math.sin(t * 0.35) * 0.9;
      tomb.door.rotation.y = -0.5 - Math.sin(t * 0.4) * 0.35;
      tomb.glow.material.opacity = 0.35 + Math.sin(t * 2) * 0.1;
      (kitty.userData.tail as THREE.Object3D).rotation.z = Math.sin(t * 2.2) * 0.5;
      const chomp = t % 4 < 1 ? Math.abs(Math.sin(t * 6.3)) * 0.55 + 0.08 : 0.5 + Math.sin(t * 1.4) * 0.06;
      for (const j of inside.jaws) for (const lip of j.children) lip.rotation.x = -(lip.userData.side as number) * chomp;
      const [bx, bz] = [LAKE.x - 1.5 + Math.sin(t * 0.12) * 1.5, LAKE.z + 4.5];
      boat.position.set(bx, -0.28 + Math.sin(t * 1.3) * 0.04, bz);
      boat.rotation.set(Math.sin(t * 1.1) * 0.04, 0.9 + Math.sin(t * 0.12) * 0.3, Math.sin(t * 1.3) * 0.05);
      for (const d of jets.children) {
        const k = (t * 0.75 + (d.userData.k as number)) % 1;
        const a = d.userData.a as number;
        const r = 0.12 + k * 1.15;
        d.position.set(Math.cos(a) * r, 2.35 + Math.sin(k * 2.6) * 0.55 - k * k * 2.2, Math.sin(a) * r);
      }
      house.vane.rotation.y = Math.sin(t * 0.3) * 1.2 + Math.sin(t * 1.7) * 0.2;
      house.beam.rotation.y = t * 0.28;
      house.wisp.material.opacity = 0.5 + Math.sin(t * 2.4) * 0.12;
      house.lantern.rotation.z = Math.sin(t * 1.6) * 0.08;
      house.windows.forEach((w, i) => {
        const m = w.material as THREE.MeshStandardMaterial;
        m.color.setScalar(0.82 + Math.sin(t * 0.7 + i * 2.1) * 0.14 + Math.sin(t * 11 + i) * 0.02);
      });
      arcs.forEach((m, i) => {
        m.geometry = arcGeo[(Math.floor(t * 18) + i * 3) % 6];
        m.visible = Math.sin(t * 2.1 + i) > 0.1;
      });
      // The players' own light: near the ceiling, in the room's color.
      if (camSun) {
        const f = camSun.target.position;
        let [r, g, b, w] = [0, 0, 0, 0.0001];
        for (const l of inside.lamps) {
          const d2 = (l.at.x - f.x) ** 2 + (l.at.z - f.z) ** 2;
          const k = l.k / (1 + d2 * d2 * 0.02);
          r += l.color.r * k;
          g += l.color.g * k;
          b += l.color.b * k;
          w += k;
        }
        lampColor.setRGB(r / w, g / w, b / w).lerp(new THREE.Color(0xffb070), 0.35);
        glow.color.lerp(lampColor, Math.min(1, dt * 3));
        glow.position.set(f.x, 6.2, f.z + 2.2);
      }
    },
  };
  world.doors(0, 0, 1);
  world.hue(0);
  world.haunt(-1);
  world.update(0);
  return world;
}

// ------------------------------------------------------------------ rules

interface ManorState {
  hue: Hue;
  /** Index into ROOMS, or -1 for nobody. */
  haunt: number;
}

function manorRules(ctx: BoardContext, world: World): BoardRules {
  const s: ManorState = { hue: 0, haunt: -1 };
  const following = (h: Hue): Hue => ((h + 1) % HUES.length) as Hue;

  const apply = () => {
    setDoors(ctx.spaces, s.hue);
    world.doors(s.hue, s.hue, 1);
    world.hue(s.hue);
    world.haunt(s.haunt);
    ctx.pathsChanged();
  };
  apply();

  /** The clock strikes: one set of doors grinds shut, the next opens. */
  const strike = async (line: string) => {
    const from = s.hue;
    s.hue = following(from);
    ctx.focus(world.clockAt);
    ctx.zoom(1.9);
    world.hue(s.hue);
    ctx.sound('boom');
    setDoors(ctx.spaces, s.hue);
    ctx.pathsChanged();
    void ctx.tween(1.5, (k) => world.doors(from, s.hue, k));
    await ctx.say(line, 2.2);
    await ctx.sleep(0.3);
    ctx.zoom(1);
  };

  /** Steps to the star if the doors were set to `hue`. */
  const toStar = (from: number, hue: Hue): number => {
    if (ctx.starSpace() < 0) return 0;
    setDoors(ctx.spaces, hue);
    const d = ctx.distance(from, ctx.starSpace());
    setDoors(ctx.spaces, s.hue);
    return d;
  };

  /** The Lodger rises out of the floor the first time, and drifts over the walls after that. */
  const moveLodger = async (before: number, room: number) => {
    const ghost = world.lodger;
    const to = world.spot(room);
    ghost.userData.busy = true;
    if (before < 0) {
      world.haunt(room);
      const size = ghost.scale.x;
      ctx.focus(to);
      ctx.sound('pop');
      await ctx.tween(1, (k) => {
        ghost.scale.setScalar(size * Math.max(0.01, k));
        ghost.position.y = to.y - 1.6 * (1 - k);
      }, easeOutBack);
    } else {
      world.leave();
      const from = ghost.position.clone();
      const at = new THREE.Vector3();
      ctx.focus(from);
      ctx.sound('pop');
      await ctx.tween(1.3 + from.distanceTo(to) / 18, (k) => {
        at.lerpVectors(from, to, k);
        at.y += Math.sin(k * Math.PI) * 3.2;
        ghost.position.copy(at);
        ghost.rotation.y = Math.sin(k * Math.PI) * 0.5;
        ctx.focus(at);
      });
      world.haunt(room);
    }
    ghost.userData.busy = false;
  };

  return {
    save: () => ({ ...s }),
    load(state) {
      Object.assign(s, state as ManorState);
      apply();
    },

    async roundStart(turn) {
      if (turn > 1 && (turn - 1) % STRIKE_EVERY === 0) await strike(`The great clock strikes! The ${HUES[following(s.hue)].name} doors grind open.`);
      if (turn < 2) return;
      const room = ctx.rng.pick(HAUNTS.filter((r) => r !== s.haunt));
      const before = s.haunt;
      s.haunt = room;
      await moveLodger(before, room);
      await ctx.say(`The Lodger is haunting the ${ROOMS[room].name}. Don't stop there!`, 2);
    },

    async happening(p) {
      const name = p.character.def.name;
      const next = following(s.hue);
      const gain = toStar(p.spaceId, s.hue) - toStar(p.spaceId, next);
      const pick = await ctx.ask(p, `A crooked candlestick on the wall! Pull it and the ${HUES[next].name} doors open.`, ['Pull it!', `Take ${DRAWER_COINS} coins`], gain > 0 ? 0 : 1);
      if (pick === 1) {
        await ctx.coins(p, DRAWER_COINS);
        return;
      }
      p.character.pose = 'cheer';
      await strike(`${name} pulls the candlestick... and the whole house rearranges itself!`);
      p.character.pose = 'idle';
    },

    async turnEnd(p) {
      if (s.haunt < 0 || roomOf(ctx.spaces[p.spaceId].pos) !== s.haunt) return;
      const name = p.character.def.name;
      const ghost = world.lodger;
      const home = ghost.position.clone();
      const at = p.character.position.clone();
      ghost.userData.busy = true;
      ctx.focus(at);
      p.character.setExpression('surprised');
      ctx.sound('boom');
      const side = V(at.x - 1.5, 0.3, at.z - 0.4);
      await ctx.tween(0.7, (k) => ghost.position.lerpVectors(home, side, k));
      // Anywhere plain and blue in another room, but never onto the star.
      const spots = ctx.spaces.filter((o) => {
        const r = roomOf(o.pos);
        return r >= 0 && r !== s.haunt && o.type === 'blue' && o.id !== ctx.starSpace();
      });
      const to = ctx.rng.pick(spots);
      await ctx.say(`"Out of my room!" The Lodger sweeps ${name} off to the ${ROOMS[roomOf(to.pos)].name}!`, 1.8, 'The Lodger');
      const mid = at.clone().lerp(to.pos, 0.5).setY(5.5);
      const up = V(at.x + (to.pos.x - at.x) * 0.12, 4.2, at.z + (to.pos.z - at.z) * 0.12);
      let flying = true;
      void ctx.tween(1.9, () => {
        if (flying) ghost.position.copy(p.character.position).add(V(-1.1, 0.2, -0.5));
      });
      await ctx.carry(p, to.id, [up, mid], 1.9, 'jump');
      flying = false;
      p.character.setExpression('neutral');
      ctx.settle();
      ctx.sound('pop');
      const there = ghost.position.clone();
      await ctx.tween(0.9, (k) => ghost.position.lerpVectors(there, home, k));
      ghost.userData.busy = false;
    },
  };
}

export function hollowHill(): BoardDef {
  const spaces = planSpaces();
  let world: World;
  return {
    id: 'manor',
    name: 'Hollow Hill Manor',
    spaces,
    startId: spaceId('f0'),
    song: manorTheme,
    sky: [0x0d1440, 0x4a3a86],
    ownTiles: true,
    buildScenery(scene) {
      world = buildWorld(scene, spaces);
    },
    updateScenery: (t) => world.update(t),
    rules: (ctx) => manorRules(ctx, world),
    intro: `Secret doors come in three colors, and only one color is open at a time. The great clock changes them every ${STRIKE_EVERY} rounds!`,
    overview: { at: new THREE.Vector3(0, 0, 1.5), zoom: 2.95 },
    happening: { title: 'Click!', description: 'Something shifts behind the wallpaper.', style: 'warp' },
  };
}
