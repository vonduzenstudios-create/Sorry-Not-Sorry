import * as THREE from 'three';
import { jungleTheme } from '../audio/songs/jungle';
import { cachedModel, Model } from '../render/model';
import { makeCloud } from '../render/props';
import { bevelBox } from '../render/refine';
import { bird, flyBird, glowSprite, scatter, seeded, Smoke, type Bird } from './decor';
import { RopeBridge } from './jungleBridge';
import * as flora from './jungleFlora';
import { jungleMap, TEMPLE, TERRACE_H, type JungleMap } from './jungleLayout';
import { butterfly, campfire, crate, crocodile, fireGlow, flame, frog, gear, mapTable, monkey, nameplate, pennant, tent } from './jungleProps';
import * as ruins from './jungleRuins';
import { jungleRules } from './jungleRules';
import { FoliageMaterial, jungleClock, RuinMaterial } from './jungleSurfaces';
import { basinWater, CLIFF_TOP, cliffLine, cliffs, curtain, FALLS_X, flagstones, Land, noise2, pavedDist, riverAt, riverCurve, shore, waterfall, WATER_Y, type Shade } from './jungleTerrain';
import type { BoardDef, Space } from './types';
import { buildSpaces } from './view';

/** Down from the altar, round the temple's shoulder, over the river and out in the west. */
const slidePath = new THREE.CatmullRomCurve3(
  [[-3.75, 6.75, -16.4], [-6.6, 6, -16], [-9.9, 4.9, -14.2], [-12.4, 3.8, -11], [-14, 2.8, -7.2], [-14.7, 1.75, -3.4], [-14.75, 1.05, -0.9]].map((p) => new THREE.Vector3(...p)),
  false,
  'centripetal',
);

interface Spot {
  x: number;
  y?: number;
  z: number;
  ry?: number;
  s?: number | [number, number, number];
  /** Multiplies the model's own colors. */
  tint?: number;
}

/**
 * Plants many copies of cached models with one draw per model and map
 * square, so what the camera can't see costs nothing.
 */
class Kit {
  private beds = new Map<string, { geo: THREE.BufferGeometry; mat: THREE.Material; shadow: boolean; spots: Spot[] }>();

  plant(key: string, build: () => Model, mat: THREE.Material, spots: Spot[], shadow = true): void {
    if (!spots.length) return;
    let bed = this.beds.get(key);
    if (!bed) this.beds.set(key, (bed = { geo: cachedModel(`jungle:${key}`, build).geometry, mat, shadow, spots: [] }));
    bed.spots.push(...spots);
  }

  flush(scene: THREE.Scene): void {
    const q = new THREE.Quaternion();
    const up = new THREE.Vector3(0, 1, 0);
    const m = new THREE.Matrix4();
    const white = new THREE.Color(0xffffff);
    const tint = new THREE.Color();
    for (const { geo, mat, shadow, spots } of this.beds.values()) {
      const squares = new Map<string, Spot[]>();
      // Heavy models go in small squares, light ones in big squares to save draws.
      const size = geo.getAttribute('position').count > 3000 ? 10 : 24;
      for (const s of spots) {
        const k = `${Math.floor(s.x / size + 0.5)}:${Math.floor(s.z / size + 0.5)}`;
        squares.set(k, [...(squares.get(k) ?? []), s]);
      }
      for (const list of squares.values()) {
        const mesh = new THREE.InstancedMesh(geo, mat, list.length);
        const tinted = list.some((s) => s.tint !== undefined);
        list.forEach((s, i) => {
          const k = s.s ?? 1;
          mesh.setMatrixAt(i, m.compose(new THREE.Vector3(s.x, s.y ?? 0, s.z), q.setFromAxisAngle(up, s.ry ?? 0), typeof k === 'number' ? new THREE.Vector3(k, k, k) : new THREE.Vector3(...k)));
          if (tinted) mesh.setColorAt(i, s.tint === undefined ? white : tint.setHex(s.tint));
        });
        mesh.castShadow = shadow;
        mesh.receiveShadow = true;
        scene.add(mesh);
      }
    }
  }
}

type Flyer = Bird & { cx: number; cz: number; r: number; y: number; speed: number; phase: number };

/** Everything that moves by the clock alone. */
interface Life {
  flames: THREE.Object3D[];
  glows: THREE.Sprite[];
  smokes: Smoke[];
  mist: THREE.Sprite[];
  monkeys: { pivot: THREE.Object3D; phase: number; speed: number }[];
  birds: Flyer[];
  butterflies: { obj: ReturnType<typeof butterfly>; cx: number; cz: number; y: number; phase: number }[];
  clouds: { obj: THREE.Object3D; x: number; speed: number }[];
  idolGlow: THREE.Sprite;
  croc: ReturnType<typeof crocodile>;
  cloth: THREE.Mesh;
}

/** Built with the scenery, driven by the rules. */
interface Stage {
  life: Life;
  bridges: RopeBridge[];
  offering: THREE.Group;
}

function buildStage(scene: THREE.Scene, map: JungleMap): Stage {
  const { spaces } = map;
  const rand = seeded(0x1a6e);
  const land = new Land(spaces);
  const kit = new Kit();
  const stone = new RuinMaterial();
  const cleanStone = new RuinMaterial(0.55);
  const leaves = new FoliageMaterial(0.022);
  const crowns = new FoliageMaterial(0.012);
  const plain = cachedModel('jungle:crate', crate).material as THREE.Material;
  const shades: Shade[] = [];
  const zones: [number, number, number][] = [];
  const [tx, tz] = TEMPLE;
  const life: Partial<Life> & Pick<Life, 'flames' | 'glows' | 'smokes' | 'mist' | 'monkeys' | 'birds' | 'butterflies' | 'clouds'> = {
    flames: [], glows: [], smokes: [], mist: [], monkeys: [], birds: [], butterflies: [], clouds: [],
  };

  /** Sets one piece on the ground, keeps plants off it and darkens the soil beneath. */
  const set = (key: string, build: () => Model, mat: THREE.Material, x: number, z: number, ry = 0, r = 1, s = 1, y = 0) => {
    kit.plant(key, build, mat, [{ x, y, z, ry, s }]);
    if (r) {
      zones.push([x, z, r]);
      shades.push({ x, z, r: r * 1.35, k: 0.55 });
    }
  };

  // Humid air: everything far off sinks into pale green light.
  scene.fog = new THREE.Fog(0xcfe6c4, 70, 210);
  const back = new THREE.DirectionalLight(0xffd890, 0.7);
  back.position.set(-14, 12, -22);
  scene.add(back);

  // --- Tiles and bridges ---------------------------------------------
  // Tiles that ride on a bridge are drawn by the bridge, and nothing hangs in the air
  // over the slide, the river or the tunnel.
  const aloft = new Set(map.bridges.map((b) => b.mid));
  const solid = spaces.filter((s) => !aloft.has(s.id));
  const seat = new Map(solid.map((s, i) => [s.id, i]));
  const stones = (s: Space) => (s.id === map.tunnel ? [] : s.next.filter((n) => seat.has(n) && Math.abs(spaces[n].pos.y - s.pos.y) < 1));
  scene.add(buildSpaces(solid.map((s, i) => ({ ...s, id: i, next: stones(s).map((n) => seat.get(n)!) }))));
  const bridges = map.bridges.map((b, i) => new RopeBridge(spaces[b.from].pos, spaces[b.to].pos, spaces[b.mid], i));
  for (const b of bridges) scene.add(b.group);

  // --- The temple -----------------------------------------------------
  const temple = new THREE.Mesh(cachedModel('jungle:temple', ruins.temple).geometry, cleanStone);
  temple.castShadow = temple.receiveShadow = true;
  temple.position.set(tx, 0, tz);
  scene.add(temple);
  shades.push({ x: tx, z: tz - 8, r: 13, k: 0.7 }, { x: tx - 5, z: tz - 6, r: 8, k: 0.5 }, { x: tx + 6, z: tz - 6, r: 8, k: 0.5 });
  kit.plant('fig', ruins.figRoots, crowns, [{ x: tx, z: tz }]);
  const [fx, fy, fz] = ruins.FIG;
  kit.plant('figcrown', () => flora.figCrown(), crowns, [{ x: tx + fx + 0.3, y: fy + 2.5, z: tz + fz - 0.3 }]);
  const [dx, dy, dz] = ruins.SHRINE_DOOR;
  const idol = new THREE.Mesh(cachedModel('jungle:idol', ruins.idol).geometry, plain);
  idol.position.set(tx + dx, dy + 0.18, tz + dz - 0.35);
  idol.castShadow = true;
  scene.add(idol);
  life.idolGlow = glowSprite(0x58ffc8, 2.6, 0.35);
  life.idolGlow.position.set(tx + dx, dy + 1, tz + dz + 0.4);
  scene.add(life.idolGlow);
  const jadeLight = new THREE.PointLight(0x4dffc0, 14, 7, 1.8);
  jadeLight.position.set(tx, dy + 1.3, tz + dz + 0.7);
  scene.add(jadeLight);
  const offering = new THREE.Group();
  offering.position.set(tx + 1.55, dy, tz - 10.6);
  scene.add(offering);
  kit.plant('dish', ruins.offeringDish, plain, [{ x: tx + 1.55, y: dy, z: tz - 10.45 }]);

  // Water spills from the shrine's spring down the eastern terraces into a basin.
  const spill: [number, number, number][] = [];
  const ledges = ruins.TIERS.map((t) => t.front);
  spill.push([TERRACE_H * 3 + 0.06, -11.4, 0]);
  for (let i = 2; i >= 0; i--) {
    const y = TERRACE_H * (i + 1);
    spill.push([y + 0.05, ledges[i] - 0.1, 0.1], [y - 0.08, ledges[i] + 0.2, 0.15]);
    for (let k = 1; k <= 5; k++) spill.push([y - 0.08 - (TERRACE_H - 0.1) * (k / 5) ** 1.3, ledges[i] + 0.22 + 0.16 * Math.sqrt(k / 5), 0.2 + 0.7 * (k / 5) ** 2]);
    if (i) for (let k = 1; k <= 3; k++) spill.push([y - TERRACE_H + 0.05, ledges[i] + 0.4 + k * 0.75, 0.7 - k * 0.2]);
  }
  const cascade = curtain(0.75, spill, 0.03, 0x2fb8a0);
  cascade.position.set(tx + 3.05, 0, tz);
  scene.add(cascade);
  kit.plant('basin', () => ruins.basin(2.2, 1.1), stone, [{ x: tx + 3.45, z: tz - 0.72 }]);
  const pool = basinWater(2.2, 1.1);
  pool.position.set(tx + 3.45, 0.24, tz - 0.72);
  scene.add(pool);
  zones.push([tx + 3.45, tz - 0.6, 1.9]);

  // Braziers by the stairs and the shrine.
  const brazier = (x: number, y: number, z: number, s = 1) => {
    kit.plant('brazier', ruins.brazier, cleanStone, [{ x, y, z, s }]);
    const f = flame(s);
    f.position.set(x, y + 1.02 * s, z);
    const g = fireGlow(1.7 * s);
    g.position.set(x, y + 1.35 * s, z);
    scene.add(f, g);
    life.flames.push(f);
    life.glows.push(g);
  };
  brazier(tx - 2.7, 0, tz + 0.25);
  brazier(tx + 5.6, 0, tz - 0.35);
  for (const x of [-1.75, 1.75]) brazier(tx + x, TERRACE_H * 3, tz - 11.55, 0.8);
  for (const x of [-2.4, 2.35]) brazier(tx + x, TERRACE_H * 2, tz - 7.95, 0.72);
  // Vines pouring over the ledges.
  ruins.TIERS.forEach((t, i) => {
    for (let x = -t.w / 2 + 0.7; x < t.w / 2 - 0.5; x += 1.3 + rand() * 1.5) {
      if (Math.abs(x) < 2.4 || (x > 2.2 && x < 4.4)) continue;
      const vine = Math.floor(rand() * 3);
      kit.plant(`curtain${vine}`, () => flora.vineCurtain(vine), leaves, [{ x: tx + x, y: TERRACE_H * (i + 1) - 0.02, z: tz + t.front + 0.24, s: 0.7 + rand() * 0.45 }]);
    }
  });

  // --- The slide ------------------------------------------------------
  const chute = new THREE.Mesh(cachedModel('jungle:slide', () => ruins.slide(slidePath)).geometry, stone);
  chute.castShadow = chute.receiveShadow = true;
  scene.add(chute, slideWater());
  const slidePts = slidePath.getSpacedPoints(40);
  const nearSlide = (x: number, z: number) => slidePts.some((p) => Math.hypot(p.x - x, p.z - z) < 1.7);
  for (const p of slidePts) if (p.y < 5) shades.push({ x: p.x - p.y * 0.4, z: p.z - p.y * 0.3, r: 1.5, k: 0.12 });

  // --- Terrace in front, and ruins about the place ----------------------
  for (const [x, z, kind] of [[10.3, -8.6, 1], [12.6, -9, 2], [15, -9.3, 0], [-23.4, 9.6, 2], [28.6, 6.6, 3], [28.8, 1.2, 1], [22.6, 14.4, 2], [-19.6, 17, 3]]) {
    set(`column${kind}`, () => ruins.column(kind), stone, x, z, rand() * 6, 0.85);
  }
  set('fallen', ruins.fallenColumn, stone, 18.2, -4.6, 0.25, 1.7);
  set('fallen', ruins.fallenColumn, stone, 28.6, -5.4, 1.1, 1.9);
  set('fallen', ruins.fallenColumn, stone, -10.4, 5.9, -0.25, 1.5, 0.85);
  for (const [x, z, k, ry] of [[-11.6, -10.9, 0, 0.4], [18.6, -9.6, 1, 0.2], [22.6, -1.4, 2, 1], [-19.6, 10.2, 1, 2], [28.9, 10.4, 0, 0.3], [14.4, 5.7, 1, 0.4]]) set(`rubble${k}`, () => ruins.rubble(k), stone, x, z, ry, 1.5, 0.9);
  set('wyrm', ruins.wyrmStatue, stone, 14.3, -3.9, -0.3, 1.1, 0.85);
  set('wyrm', ruins.wyrmStatue, stone, -11.4, 14.1, 0.5, 1.1, 0.9);
  set('keeper', ruins.keeperStatue, stone, -22.4, 2.7, 0.32, 2.7, 1);
  set('tower', ruins.watchtower, stone, 18.9, -12.6, -0.2, 3, 1);
  set('gateway', () => ruins.gateway(3.4, 2.5, true), stone, -1.2, 12.9, 0, 0, 1);
  zones.push([-3.2, 12.9, 1.1], [-1.2, 11.9, 1.6], [0.8, 12.9, 1.1]);
  shades.push({ x: -1.2, z: 12.6, r: 3, k: 0.35 });
  const plate = nameplate('JADE TEMPLE', 4.1, 0.6);
  plate.position.set(-1.2, 3.16, 12.9 + 0.54);
  scene.add(plate);
  const t = spaces[map.tunnel].pos;
  set('tunnel', ruins.tunnelMouth, stone, t.x + 3.4, t.z - 0.7, -0.72, 2.3, 0.95);

  // The bridge that always holds.
  const [wb, beach] = [new THREE.Vector3(-17.4, 0, 7.2), spaces[map.beach].pos];
  kit.plant('stonebridge', () => ruins.stoneBridge(5.4), cleanStone, [{ x: wb.x + (beach.x - wb.x) * 0.58, z: wb.z + (beach.z - wb.z) * 0.58, ry: Math.atan2(beach.x - wb.x, beach.z - wb.z) }]);

  // Flagstones, each a real slab.
  const slabs = flagstones();
  kit.plant('slab', () => new Model().add(bevelBox(1, 0.16, 1, 0.035, 2), 0xffffff, { finish: 'stone' }), new RuinMaterial(0.5), slabs.map((s) => ({ x: s.x, y: -0.045 + s.tone * 0.03, z: s.z, ry: s.ry, s: [s.w, 1, s.d] as [number, number, number], tint: [0xb39a6c, 0xa28a5e, 0xc2ab7e, 0x93805a][Math.floor(s.tone * 4)] })), false);

  // --- The camp -------------------------------------------------------
  const camp = (o: THREE.Object3D, x: number, z: number, ry: number, r: number) => {
    o.position.set(x, land.height(x, z), z);
    o.rotation.y = ry;
    scene.add(o);
    zones.push([x, z, r]);
    shades.push({ x, z, r: r * 1.3, k: 0.5 });
  };
  camp(tent(0xe9c98c, 0xc2512f), -8.8, 13.6, 0.45, 1.8);
  camp(tent(0x6fa39a, 0xf0e2bc), -5.4, 12.6, -0.1, 1.7);
  camp(cachedModel('jungle:fire', campfire), -7.4, 21, 0.4, 2.1);
  const fire = flame(1.35);
  fire.position.set(-7.4, 0.14, 21);
  const fireLight = fireGlow(2.6);
  fireLight.position.set(-7.4, 0.6, 21);
  const smoke = new Smoke(5, 0.12, 2, 0.32, 0xcfd2c8, new THREE.Vector3(0.3, 0, -0.2));
  smoke.group.position.set(-7.4, 1.4, 21);
  scene.add(fire, fireLight, smoke.group);
  life.flames.push(fire);
  life.glows.push(fireLight);
  life.smokes.push(smoke);
  camp(cachedModel('jungle:table', mapTable), 2.4, 18.6, -0.25, 1.2);
  camp(cachedModel('jungle:gear', gear), 4.6, 17.9, -0.5, 0.8);
  for (const [x, z, ry, y] of [[5.9, 18.9, 0.3, 0], [6.7, 18.5, 0.8, 0], [6.25, 18.75, 0.5, 0.7], [-3.5, 14.0, 0.2, 0], [22.4, 9.2, 0.5, 0]]) kit.plant('crate', crate, plain, [{ x, z, ry, y: y + (y ? 0 : land.height(x, z)) }]);
  zones.push([6.3, 18.7, 1.2], [-3.5, 14, 0.8], [22.4, 9.2, 0.8]);
  const flag = pennant();
  camp(flag.group, -3.6, 18.9, 0, 0.5);
  life.cloth = flag.cloth;

  // --- Cliffs and falls -------------------------------------------------
  const cliff = new THREE.Mesh(cachedModel('jungle:cliffs', cliffs).geometry, stone);
  cliff.castShadow = cliff.receiveShadow = true;
  scene.add(cliff, waterfall());
  for (let x = -44; x <= 42; x += 3) shades.push({ x, z: cliffLine(x) - 0.4, r: 4.2, k: 0.4 });
  for (let i = 0; i < 9; i++) {
    const s = glowSprite(0xe4fff4, 3, 0.2);
    s.material.blending = THREE.NormalBlending;
    s.userData.phase = i / 9;
    life.mist.push(s);
    scene.add(s);
  }

  // --- The river's own life ---------------------------------------------
  const boulders = [0, 1, 2, 3].map((k) => () => flora.boulder(k));
  const rocks: [number, number, number][] = [];
  const openWater = (x: number, z: number, r: number) => spaces.every((s) => Math.hypot(s.pos.x - x, s.pos.z - z) > r + 1) && land.trail(x, z) > r + 1.5 && !nearSlide(x, z);
  for (const [x, z, r] of [[-22.1, -20, 1], [-16.1, -20.4, 0.85], [-21.6, -18, 0.6], [-16.9, -17.6, 0.55]]) rocks.push([x, z, r]);
  for (let i = 0; i < 90 && rocks.length < 24; i++) {
    const u = 0.1 + rand() * 0.72;
    const p = riverCurve.getPointAt(u);
    const v = riverCurve.getTangentAt(u);
    const off = (rand() < 0.5 ? -1 : 1) * (0.7 + rand() * 1.1);
    const [x, z] = [p.x - v.z * off, p.z + v.x * off];
    const r = 0.25 + rand() * 0.35;
    if (openWater(x, z, r) && !CROC.near(x, z, r + 1.1)) rocks.push([x, z, r]);
  }
  rocks.forEach(([x, z, r], i) => kit.plant(`boulder${i % 4}`, boulders[i % 4], stone, [{ x, z, y: WATER_Y - r * 0.35, ry: i * 2.1, s: r * 1.9 }]));
  scene.add(land.river(rocks));
  const pads = new FoliageMaterial(0);
  const frogs = [0x3fae3a, 0xe2732a, 0x2a8fc0];
  for (let i = 0, n = 0; i < 160 && n < 26; i++) {
    const u = 0.22 + rand() * 0.6;
    const p = riverCurve.getPointAt(u);
    const v = riverCurve.getTangentAt(u);
    const off = (rand() < 0.5 ? -1 : 1) * (0.5 + rand() * 1);
    const [x, z] = [p.x - v.z * off, p.z + v.x * off];
    if (!openWater(x, z, 0.6) || CROC.near(x, z, 0.65) || rocks.some(([a, b, r]) => Math.hypot(a - x, b - z) < r + 0.8)) continue;
    const kind = n % 3;
    kit.plant(`lotus${kind}`, () => flora.lotus(kind), pads, [{ x, z, y: WATER_Y + 0.01, ry: rand() * 6, s: 0.8 + rand() * 0.5 }]);
    if (n % 6 === 2) {
      const f = frog(frogs[Math.floor(n / 6) % 3]);
      f.position.set(x, WATER_Y + 0.02, z);
      f.rotation.y = rand() * 6;
      scene.add(f);
    }
    n++;
  }

  // --- The jungle -------------------------------------------------------
  const inTemple = (x: number, z: number, pad: number) => Math.abs(x - tx) < ruins.TIERS[0].w / 2 + pad && z < tz - 1 && z > tz - 16;
  const blocked = (x: number, z: number, r: number) =>
    land.trail(x, z) < 1.5 + r || shore(x, z) < 0.15 + r || pavedDist(x, z) < r || z < cliffLine(x) + 1 + r || inTemple(x, z, 0.4 + r) || nearSlide(x, z) || zones.some(([a, b, q]) => Math.hypot(x - a, z - b) < q + r);
  /** True when something `h` tall at (x, z) would hide a space from the camera, which always looks from the south. Pass the largest size it can grow to. */
  const hides = (x: number, z: number, w: number, h: number) => spaces.some((s) => Math.abs(s.pos.x - x) < w + 0.8 && z > s.pos.z - 0.5 && z - s.pos.z < (h - s.pos.y) * 0.95 + 0.6);
  const pick = (count: number, extent: number, r: number, w = 0, h = 0) => scatter(rand, spaces, { count, extent, clearance: 1.6 + r, reject: (x, z) => blocked(x, z, r) || (h > 0 && hides(x, z, w, h)) });
  const grow = (key: string, build: () => Model, at: [number, number][], size: [number, number], mat: THREE.Material, room: number, shade: number, shadow = true) => {
    for (const [x, z] of at) {
      const s = size[0] + rand() * (size[1] - size[0]);
      const spot = { x, z, y: land.height(x, z) - 0.03, ry: rand() * 6.3, s, tint: new THREE.Color().setScalar(0.86 + rand() * 0.26).getHex() };
      kit.plant(key, build, mat, [spot], shadow);
      if (key.startsWith('tree')) perches.push(spot);
      if (room) zones.push([x, z, room * s]);
      if (shade) shades.push({ x: x - shade * 0.3, z: z - shade * 0.25, r: shade * s * 1.5, k: 0.5 });
    }
  };

  /** Trees by the path, for the monkeys. */
  const perches: Spot[] = [];
  // Giants round the rim, thick enough to close the map in.
  const trees = [0, 1, 2].map((k) => () => flora.canopyTree(k));
  for (let k = 0; k < 3; k++) {
    grow(`tree${k}`, trees[k], pick(24, 44, 1.1, 2.9 * 1.4, 6.2 * 1.4), [0.95, 1.4], crowns, 1.25, 2.2);
  }
  // A few hand-placed ones frame the usual camera view.
  for (const [x, z, k] of [[-31, -8, 0], [31.5, -9, 1], [-31, 9, 2], [32, 13, 0], [24, -15, 2], [-27, -14, 1], [12, -21, 0], [-10.5, -21, 2]]) if (!blocked(x, z, 0.6) && !hides(x, z, 2.9 * 1.35, 6.2 * 1.35)) grow(`tree${k}`, trees[k], [[x, z]], [1.1, 1.35], crowns, 1.25, 2.2);
  for (let x = -43; x < 42; x += 2.6 + rand() * 1.4) {
    if (Math.abs(x - FALLS_X) < 3.4) continue;
    const k = Math.floor(rand() * 3);
    kit.plant(`tree${k}`, trees[k], crowns, [{ x, z: cliffLine(x) - 3.6 - rand() * 2.5, y: CLIFF_TOP - 0.5, ry: rand() * 6, s: 0.8 + rand() * 0.45 }]);
  }
  kit.plant('tree1', trees[1], crowns, [{ x: 19.2, y: ruins.TOWER_TOP - 1.2, z: -13, s: 0.72 }]);
  for (let k = 0; k < 2; k++) grow(`palm${k}`, () => flora.palm(k), pick(9, 34, 0.5, 1.4 * 1.1, 4.2 * 1.1), [0.85, 1.1], leaves, 0.7, 1.3);
  grow('bamboo', flora.bamboo, pick(12, 38, 0.6, 0.9 * 1.15, 3.8 * 1.15), [0.85, 1.15], leaves, 0.7, 0.9);
  for (let k = 0; k < 2; k++) grow(`banana${k}`, () => flora.banana(k), pick(20, 36, 0.55, 0.9, 1.9), [0.8, 1.2], leaves, 0.75, 0.9);
  grow('log', flora.fallenLog, pick(5, 28, 1.2, 1.4, 1), [0.9, 1.15], leaves, 1.2, 1.1);
  grow('ear', flora.elephantEar, pick(34, 34, 0.45, 0.6, 1), [0.75, 1.15], leaves, 0.6, 0.6);
  grow('heliconia', flora.heliconia, pick(26, 32, 0.35, 0.5, 1), [0.85, 1.15], leaves, 0.45, 0.45);
  for (const [i, [petal, heart]] of [[0xff5d8f, 0xb01850], [0xffb02e, 0xe05a1a], [0xf4f0ff, 0xd070c0]].entries()) grow(`bush${i}`, () => flora.flowerBush(petal, heart), pick(16, 33, 0.45), [0.8, 1.2], leaves, 0.6, 0.6);
  grow('fern', flora.fern, pick(110, 34, 0.2), [0.65, 1.15], leaves, 0.4, 0.45);
  grow('bromeliad', flora.bromeliad, pick(36, 30, 0.15), [0.9, 1.4], leaves, 0.3, 0, false);
  for (const [i, [cap, glow]] of [[0xd8452e, 0], [0x9a5cd8, 0.35], [0x35b8a4, 0.5]].entries()) grow(`shroom${i}`, () => flora.mushrooms(cap, glow), pick(8, 28, 0.15), [0.9, 1.5], plain, 0.3, 0.2, false);
  for (let k = 0; k < 4; k++) grow(`boulder${k}`, boulders[k], pick(9, 36, 0.4), [0.7, 1.35], stone, 0.7, 0.6);
  for (const [i, petal] of [0xffffff, 0xffd23f, 0xff8fc0, 0x9aa8ff].entries()) grow(`cover${i}`, () => flora.groundCover(petal), pick(60, 31, 0), [0.8, 1.4], leaves, 0, 0, false);
  // Reeds along the banks.
  const bank: Spot[] = [];
  for (let i = 0; i < 260 && bank.length < 90; i++) {
    const u = rand() * 0.86;
    const p = riverCurve.getPointAt(u);
    const v = riverCurve.getTangentAt(u);
    const off = (rand() < 0.5 ? -1 : 1) * (2 + rand() * 0.6);
    const [x, z] = [p.x - v.z * off, p.z + v.x * off];
    const s = shore(x, z);
    if (s < -0.1 || s > 0.5 || land.trail(x, z) < 1.9 || nearSlide(x, z) || z < cliffLine(x) + 0.5) continue;
    bank.push({ x, z, y: land.height(x, z) - 0.02, ry: rand() * 6, s: 0.6 + rand() * 0.45 });
  }
  kit.plant('reeds', flora.reeds, leaves, bank);
  // Pebbles where the water laps.
  const pebbles: Spot[] = [];
  for (let i = 0; i < 420; i++) {
    const u = rand() * 0.86;
    const p = riverCurve.getPointAt(u);
    const v = riverCurve.getTangentAt(u);
    const off = (rand() < 0.5 ? -1 : 1) * (1.6 + rand() * 1.2);
    const [x, z] = [p.x - v.z * off, p.z + v.x * off];
    if (land.trail(x, z) < 1.2) continue;
    const s = 0.06 + rand() * 0.13;
    pebbles.push({ x, z, y: land.height(x, z), ry: rand() * 6, s: [s, s * 0.6, s * 0.85], tint: [0xb8a888, 0x8e8678, 0xcfc0a0, 0x75706a][i % 4] });
  }
  kit.plant('pebble', () => new Model().add(new THREE.IcosahedronGeometry(1, 1), 0xffffff, { finish: 'stone', roughness: 0.5 }), plain, pebbles, false);
  // Grass everywhere it can get a foothold, thicker away from the path.
  const lawn: Spot[][] = [[], [], []];
  for (let i = 0; i < 11000; i++) {
    const [x, z] = [(rand() * 2 - 1) * 33, -22 + rand() * 45];
    const d = land.trail(x, z);
    if (d < 1.55 + rand() * 0.5 || shore(x, z) < 0.45 || pavedDist(x, z) < 0.05 || inTemple(x, z, 0.1) || z < cliffLine(x) + 0.6) continue;
    if (noise2(x * 0.45 + 20, z * 0.45) < 0.3 + rand() * 0.25) continue;
    lawn[i % 3].push({ x, z, y: land.height(x, z), ry: rand() * 6.3, s: 0.75 + rand() * 0.75, tint: new THREE.Color().setHSL(0.24 + rand() * 0.06, 0.35, 0.72 + rand() * 0.16).getHex() });
  }
  lawn.forEach((spots, k) => kit.plant(`grass${k}`, () => flora.grassTuft(k), leaves, spots, false));

  // --- The horizon --------------------------------------------------------
  const far = new RuinMaterial(0.5);
  for (const [i, [x, z, s]] of [[-44, -50, 1.7], [-30, -58, 2.1], [-12, -64, 1.6], [14, -60, 2], [34, -54, 1.5], [52, -46, 1.9], [60, -18, 1.3], [-60, -20, 1.5], [-58, 24, 1.2], [60, 26, 1.1]].entries()) kit.plant(`karst${i % 3}`, () => flora.karst(i % 3), far, [{ x, z, ry: i, s: [s * (0.85 + rand() * 0.3), s, s] }]);
  kit.flush(scene);

  const ground = land.ground(shades);
  followShadows(scene, ground.children[0] as THREE.Mesh);
  scene.add(ground, motes());

  // --- Animals --------------------------------------------------------------
  life.croc = crocodile();
  scene.add(life.croc.group);
  const near = (t: Spot) => Math.min(...spaces.map((s) => Math.hypot(s.pos.x - t.x, s.pos.z - t.z)));
  perches.sort((a, b) => near(a) - near(b));
  for (let i = 0; i < 6; i++) {
    const t = perches[i * 2];
    const k = t.s as number;
    const [x, y, z] = [t.x + (i % 2 ? 0.8 : -0.8) * k, t.y! + 3.5 * k, t.z + 1.5 * k];
    const m = monkey([0xa8693a, 0x7a4f34, 0xc08a4c][i % 3], 1.5);
    m.position.set(x, y, z);
    scene.add(m);
    life.monkeys.push({ pivot: m, phase: i * 1.9, speed: 1.3 + (i % 3) * 0.25 });
  }
  ([[0xe2352b, 0x1f7fd0, 0xf6e7c8], [0x1c6fd6, 0xf7b51e, 0x2a2430], [0x35a84a, 0xe8452e, 0xf3c13a], [0xf4c21f, 0x2aa7a0, 0x2a2430]] as const).forEach(([body, wing, beak], i) => {
    const b = bird(body, wing, beak);
    // Small and well below the lens, so a fly-past never fills the screen.
    b.group.scale.setScalar(0.6);
    scene.add(b.group);
    life.birds.push({ ...b, cx: [-16, 15, 0, 24][i], cz: [-10, -8, 6, 8][i], r: 5 + i * 2, y: 7.6 + i * 0.6, speed: [-0.35, 0.3, 0.24, -0.28][i], phase: i * 1.7 });
  });
  [0x2f8fff, 0xffa01e, 0xf04c8c, 0x9a62f0, 0xffe04a].forEach((c, k) => {
    for (let i = 0; i < 3; i++) {
      const obj = butterfly(c);
      scene.add(obj.group);
      life.butterflies.push({ obj, cx: [-22, -6, 6, 14, 24][(k + i * 2) % 5] + i, cz: [14.5, 5, -5, 11, 3][(k * 2 + i) % 5], y: 1 + (i % 2) * 0.4, phase: k * 1.3 + i * 2.1 });
    }
  });
  for (let i = 0; i < 6; i++) {
    const c = makeCloud(2 + rand() * 1.5);
    c.position.set(0, 26 + rand() * 10, -70 - rand() * 40);
    scene.add(c);
    life.clouds.push({ obj: c, x: (rand() * 2 - 1) * 120, speed: 0.5 + rand() * 0.5 });
  }
  return { life: life as Life, bridges, offering };
}

/** Clear water running down the jade slide. */
function slideWater(): THREE.Mesh {
  const profile: [number, number, number][] = [];
  const pts = slidePath.getSpacedPoints(48);
  let run = 0;
  pts.forEach((p, i) => {
    if (i) run += p.distanceTo(pts[i - 1]);
    profile.push([p.y - 0.3, run, 0.05 + 0.5 * (i / 48) ** 4]);
  });
  const mesh = curtain(0.95, profile, 0, 0x22a88a);
  // Bend the straight sheet along the slide.
  const pos = mesh.geometry.getAttribute('position');
  const cols = pos.count / pts.length;
  for (let i = 0; i < pos.count; i++) {
    const row = Math.floor(i / cols);
    const t = slidePath.getTangentAt(row / 48);
    const l = Math.hypot(t.x, t.z);
    const x = pos.getX(i) / (1 + 0.12 * (row / pts.length));
    pos.setXYZ(i, pts[row].x + (t.z / l) * x, pts[row].y - 0.4 + x * x * 0.55, pts[row].z - (t.x / l) * x);
  }
  mesh.geometry.computeVertexNormals();
  mesh.geometry.computeBoundingSphere();
  return mesh;
}

/** Drifting pollen and fireflies, moved entirely on the GPU. */
function motes(): THREE.Points {
  const rand = seeded(0x3073);
  const n = 420;
  const pos = new Float32Array(n * 3);
  const seed = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    pos.set([(rand() * 2 - 1) * 32, 0.4 + rand() ** 1.5 * 7, -22 + rand() * 44], i * 3);
    seed[i] = rand();
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('seed', new THREE.BufferAttribute(seed, 1));
  const mat = new THREE.ShaderMaterial({
    uniforms: { time: jungleClock },
    vertexShader: /* glsl */ `
      attribute float seed;
      uniform float time;
      varying float vGlow;
      varying float vFly;
      void main() {
        vec3 p = position;
        float a = time * (0.15 + seed * 0.25) + seed * 40.0;
        p += vec3(sin(a) * 1.3, sin(a * 1.7 + seed * 9.0) * 0.5, cos(a * 0.8) * 1.1);
        vFly = step(0.72, seed);
        vGlow = mix(0.35, pow(0.5 + 0.5 * sin(time * (1.2 + seed) + seed * 60.0), 3.0) * 1.6, vFly);
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = (projectionMatrix[1][1] * mix(18.0, 42.0, vFly)) / -mv.z * 2.0;
      }`,
    fragmentShader: /* glsl */ `
      varying float vGlow;
      varying float vFly;
      void main() {
        float d = length(gl_PointCoord - 0.5) * 2.0;
        float a = smoothstep(1.0, 0.0, d);
        gl_FragColor = vec4(mix(vec3(1.0, 0.95, 0.75), vec3(0.85, 1.0, 0.3) * 2.0, vFly), a * a * vGlow);
      }`,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const p = new THREE.Points(geo, mat);
  p.frustumCulled = false;
  return p;
}

/**
 * The sun's shadow box is sized for the close-up camera. When the view pulls
 * back it grows to match, so the whole temple keeps its shadows.
 */
function followShadows(scene: THREE.Scene, ground: THREE.Mesh): void {
  let half = 0;
  ground.onBeforeRender = (_r, _s, camera) => {
    const want = Math.min(34, Math.max(15, (camera.position.y / 16) * 13.5));
    if (Math.abs(want - half) < 0.25) return;
    half = want;
    const sun = scene.children.find((o): o is THREE.DirectionalLight => o instanceof THREE.DirectionalLight && o.castShadow);
    if (!sun) return;
    Object.assign(sun.shadow.camera, { left: -half, right: half, top: half, bottom: -half, near: -30, far: 60 });
    sun.shadow.camera.updateProjectionMatrix();
  };
}

/**
 * The croc's beat: a closed loop along the southern bend, keeping to one
 * side of the river going and the other coming back, so it never has to
 * sink out of sight to turn round.
 */
const CROC = (() => {
  const [a, b] = [riverAt(18, 7.6), riverAt(-12, 10.7)];
  const len = riverCurve.getLength() * Math.abs(b - a);
  const w = 0.7;
  const arc = Math.PI * w;
  const total = 2 * (len + arc);
  const p = new THREE.Vector3();
  const d = new THREE.Vector3();
  /** Point and heading `dist` units along the river from `a`, `off` to its right. */
  const along = (dist: number, off: number, out: THREE.Vector3) => {
    const u = a + ((b - a) * dist) / len;
    riverCurve.getPointAt(u, p);
    riverCurve.getTangentAt(u, d).multiplyScalar(Math.sign(b - a)).setY(0).normalize();
    return out.set(p.x - d.z * off, 0, p.z + d.x * off);
  };
  const turn = (dist: number, k: number, back: number, out: THREE.Vector3): number => {
    along(dist, 0, out);
    const [dx, dz] = [d.x * back, d.z * back];
    const [c, s] = [Math.cos(k), Math.sin(k)];
    // From the right bank (relative to `back`), round the far side, to the left bank.
    out.x += -dz * w * c + dx * w * s;
    out.z += dx * w * c + dz * w * s;
    return Math.atan2(dz * s * w + dx * c * w, -dx * s * w + dz * c * w);
  };
  const beat = {
    /** Is anything within `r` of the croc's path? Rocks and lily pads keep out of its way. */
    near(x: number, z: number, r: number): boolean {
      return lane.some(([px, pz]) => Math.hypot(px - x, pz - z) < r);
    },
    /** Moves `out` to where the croc is after `s` units of swimming; returns its heading. */
    at(s: number, out: THREE.Vector3): number {
      let k = ((s % total) + total) % total;
      if (k < len) {
        along(k, w, out);
        return Math.atan2(d.x, d.z);
      }
      k -= len;
      if (k < arc) return turn(len, k / w, 1, out);
      k -= arc;
      if (k < len) {
        along(len - k, -w, out);
        return Math.atan2(-d.x, -d.z);
      }
      return turn(0, (k - len) / w, -1, out);
    },
  };
  const lane: [number, number][] = [];
  const v = new THREE.Vector3();
  for (let s = 0; s < total; s += 0.4) {
    beat.at(s, v);
    lane.push([v.x, v.z]);
  }
  return beat;
})();

function updateLife(life: Life, t: number): void {
  jungleClock.value = t;
  life.idolGlow.material.opacity = 0.32 + Math.sin(t * 1.8) * 0.1;
  life.flames.forEach((f, i) => {
    f.scale.set(1 + Math.sin(t * 11 + i) * 0.07, 0.95 + Math.sin(t * 14 + i) * 0.13 + Math.sin(t * 23 + i * 2) * 0.07, 1 + Math.cos(t * 9 + i) * 0.07);
    f.rotation.set(Math.sin(t * 5 + i) * 0.07, t * 2 + i, Math.cos(t * 4 + i) * 0.07);
  });
  life.glows.forEach((g, i) => (g.material.opacity = 0.26 + Math.sin(t * 9 + i) * 0.05 + Math.sin(t * 13 + i * 2) * 0.04));
  for (const s of life.smokes) s.update(t);
  for (const m of life.mist) {
    const k = (t * 0.16 + (m.userData.phase as number)) % 1;
    const a = (m.userData.phase as number) * 40;
    m.position.set(FALLS_X + Math.sin(a) * 2.4, WATER_Y + 0.4 + k * 2.6, -20.6 + Math.cos(a) * 0.8 + k * 1.6);
    m.scale.setScalar(1.8 + k * 3.2);
    m.material.opacity = Math.sin(k * Math.PI) * 0.26;
  }
  // The croc patrols the slow southern bend: down one bank, a lazy U-turn, back up the other.
  {
    const { group, tail } = life.croc;
    const yaw = CROC.at(t * 0.6, group.position);
    group.position.y = WATER_Y - 0.02 + Math.sin(t * 1.4) * 0.02;
    group.rotation.y = yaw + Math.sin(t * 1.9) * 0.06;
    tail.forEach((j, i) => (j.rotation.y = Math.sin(t * 1.9 - i * 0.9) * 0.24));
  }
  for (const m of life.monkeys) m.pivot.rotation.set(Math.sin(t * m.speed * 0.7 + m.phase) * 0.12, 0, Math.sin(t * m.speed + m.phase) * 0.45);
  for (const b of life.birds) flyBird(b, t, b.cx, b.cz, b.r, b.y, b.speed, b.phase);
  for (const b of life.butterflies) {
    const a = t * 0.5 + b.phase;
    const g = b.obj.group;
    g.position.set(b.cx + Math.sin(a) * 2.2 + Math.sin(a * 2.3) * 0.6, b.y + Math.sin(t * 2.2 + b.phase) * 0.35, b.cz + Math.sin(a * 0.8) * 1.6);
    g.rotation.y = Math.atan2(Math.cos(a) * 2.2, Math.cos(a * 0.8) * 1.3);
    const flap = 0.35 + Math.sin(t * 15 + b.phase) * 0.85;
    for (const w of b.obj.wings) w.rotation.z = flap * (w.userData.side as number);
  }
  for (const c of life.clouds) c.obj.position.x = ((c.x + t * c.speed + 150) % 300) - 150;
  const pos = (life.cloth.geometry as THREE.PlaneGeometry).getAttribute('position');
  for (let i = 0; i < pos.count; i++) pos.setZ(i, Math.sin(t * 5 - pos.getX(i) * 4.5) * 0.13 * pos.getX(i));
  pos.needsUpdate = true;
  life.cloth.geometry.computeVertexNormals();
}

export function jadeTemple(): BoardDef {
  const map = jungleMap();
  let stage: Stage;
  return {
    id: 'jungle',
    name: 'Jade Temple',
    spaces: map.spaces,
    startId: map.startId,
    song: jungleTheme,
    sky: [0x4f9fdc, 0xf2ecc0],
    intro: 'Rope bridges snap after two crossings and sweep riders downstream. Vines rebuild them two rounds later!',
    overview: { at: new THREE.Vector3(-0.6, 0, -0.2), zoom: 3.15 },
    ownTiles: true,
    buildScenery: (scene) => void (stage = buildStage(scene, map)),
    updateScenery: (t) => updateLife(stage.life, t),
    rules: (ctx) => jungleRules(ctx, map, stage.bridges, slidePath, stage.offering),
    happening: {
      title: 'The Keeper stirs!',
      description: 'Standing bridges fall, and fallen ones rise!',
      style: 'warp',
    },
  };
}
