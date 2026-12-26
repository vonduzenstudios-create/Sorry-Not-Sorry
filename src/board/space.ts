import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { spaceTheme } from '../audio/songs/space';
import { cachedModel } from '../render/model';
import { Smoke } from './decor';
import {
  airlock,
  biodome,
  cabins,
  cafe,
  containers,
  crane,
  drone,
  freighter,
  launchPad,
  orrery,
  planter,
  pond,
  radar,
  reactor,
  resident,
  rocket,
  satellite,
  saucer,
  shuttle,
  solarWing,
  spacewalker,
  spire,
  streetLamp,
  sweeper,
  tanks,
  welcomeSign,
  whale,
} from './spaceDecor';
import { cradle, FLOOR, gangway, headings, pad, platform, skylight, type PlatformStyle } from './spaceDeck';
import { C, clock, copies, Kit, lamp, light, lightPool, SATIN } from './spaceKit';
import { dockAngle, FIRST_TURNS, HUB_R, layout, MODULE_R, MODULES, setModules, type Layout } from './spaceLayout';
import { asteroid, buildSky } from './spaceSky';
import type { BoardContext, BoardDef, BoardRules, Space } from './types';
import { buildSpaces, SPACE_COLORS } from './view';

/*
 * Star Station: a hub ring joined to four floating modules. Each round
 * the east or the west pair makes a quarter turn, and since a module is a
 * switch between two ways in and two ways out, the whole map reconnects.
 */

const HALF = Math.PI / 2;
const NAMES = ['Reactor', 'Market', 'Garden', 'Cargo'];

/** three.js yaw (+z = 0) of a direction given as an angle in the XZ plane. */
const yawOf = (a: number) => HALF - a;
const ease = (k: number) => k * k * k * (k * (k * 6 - 15) + 10);

const NIGHT = [0x475693, 0x3e4c85, 0x5061a4, 0x44538c, 0x384577];
const STYLES: Pick<PlatformStyle, 'accent' | 'glow' | 'tones'>[] = [
  { accent: 0x8a52e0, glow: 0xa06bff, tones: [0x534297, 0x4b3b88, 0x604caa, 0x42357a] },
  { accent: C.coral, glow: C.pink, tones: [0x7f4466, 0x743b5d, 0x8e4f71, 0x663555] },
  { accent: C.leaf, glow: 0x5dffa0, tones: [0x337169, 0x2d665d, 0x3d8174, 0x275a55] },
  { accent: C.marigold, glow: 0xffb040, tones: [0x69607c, 0x5d5671, 0x776b88, 0x524c66] },
];

/** Small glowing chevrons on every link, showing which way it runs right now. */
class Flow {
  readonly mesh: THREE.InstancedMesh;
  private readonly links: [from: number, slot: number][] = [];
  private readonly m = new THREE.Matrix4();
  private readonly q = new THREE.Quaternion();
  private readonly color = new THREE.Color();

  constructor(private spaces: Space[]) {
    for (const s of spaces) s.next.forEach((_, i) => this.links.push([s.id, i]));
    const geo = cachedModel('station:chevron', () => {
      const m = new Kit();
      for (const s of [-1, 1]) m.box([0.42, 0.05, 0.14], 0xffffff, { at: [s * 0.13, 0.02, 0], rot: [0, s * 0.65, 0] }, 0.015);
      return m;
    }).geometry;
    this.mesh = new THREE.InstancedMesh(geo, new THREE.MeshBasicMaterial({ color: 0xffffff }), this.links.length);
    this.mesh.frustumCulled = false;
  }

  /** `size` shrinks the chevrons of links a turning module has broken. */
  place(size: number, moving: (id: number) => boolean): void {
    const up = new THREE.Vector3(0, 1, 0);
    this.links.forEach(([from, slot], i) => {
      const a = this.spaces[from];
      const b = this.spaces[a.next[slot]];
      const k = moving(a.id) || moving(b.id) ? Math.max(size, 0.001) : 1;
      this.q.setFromAxisAngle(up, Math.atan2(b.pos.x - a.pos.x, b.pos.z - a.pos.z));
      this.mesh.setMatrixAt(i, this.m.compose(a.pos.clone().lerp(b.pos, 0.5).setY(0.01), this.q, new THREE.Vector3(k, k, k)));
    });
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  update(t: number): void {
    this.links.forEach(([from], i) => {
      const k = Math.max(0, Math.sin(t * 3.2 - from * 0.9)) ** 4;
      this.mesh.setColorAt(i, this.color.setHex(this.spaces[from].next.length > 1 ? C.lamp : C.cyan).multiplyScalar(0.75 + k * 2.2));
    });
    this.mesh.instanceColor!.needsUpdate = true;
  }
}

class StationView {
  private readonly modules: THREE.Group[] = [];
  private readonly tiles: { mesh: THREE.InstancedMesh; ids: number[] }[] = [];
  private readonly anims: ((t: number) => void)[] = [];
  private readonly riders: Set<number>[];
  /** Floor arrows on each module, lit while its turn is coming up. */
  private readonly arrows: THREE.Mesh[] = [];
  private flow!: Flow;

  constructor(private readonly map: Layout) {
    this.riders = map.lanes.map((l) => new Set(l.flat()));
  }

  /** Stands every module, and the tiles on it, at `turns` quarter turns. */
  pose(turns: readonly number[]): void {
    this.modules.forEach((g, m) => (g.rotation.y = -turns[m] * HALF));
    const mat = new THREE.Matrix4();
    for (const { mesh, ids } of this.tiles) {
      // Tiles ride along but stay upright, so their emblems always read.
      ids.forEach((id, i) => mesh.setMatrixAt(i, mat.setPosition(this.map.spaces[id].pos)));
      mesh.instanceMatrix.needsUpdate = true;
    }
    const off = turns.map((n) => Math.abs(n - Math.round(n)));
    const size = 1 - Math.min(1, Math.max(...off) * 12);
    this.flow.place(size, (id) => this.riders.some((r, m) => off[m] > 0 && r.has(id)));
  }

  update(t: number): void {
    clock.value = t;
    for (const a of this.anims) a(t);
  }

  build(scene: THREE.Scene): void {
    const { spaces, lanes } = this.map;
    this.anims.push(buildSky(scene));
    this.lighting(scene);
    this.platforms(scene);

    // Tiles: fixed ones in one group, riding ones where each module can move them.
    const rides = new Set(lanes.flat(2));
    const bare = (list: Space[]) => list.map((s) => ({ ...s, next: [] }));
    scene.add(buildSpaces(bare(spaces.filter((s) => !rides.has(s.id)))));
    const moving = spaces.filter((s) => rides.has(s.id));
    const group = buildSpaces(bare(moving));
    const kinds = Object.keys(SPACE_COLORS).filter((k) => moving.some((s) => s.type === k));
    group.children.forEach((mesh, i) => this.tiles.push({ mesh: mesh as THREE.InstancedMesh, ids: moving.filter((s) => s.type === kinds[i]).map((s) => s.id) }));
    scene.add(group);

    this.flow = new Flow(spaces);
    scene.add(this.flow.mesh);
    this.anims.push((t) => this.flow.update(t));

    this.hub(scene);
    this.landmarks(scene);
    this.traffic(scene);
    this.pose(FIRST_TURNS);
  }

  /** Marks the modules that turn when the next round starts. */
  warn(which: readonly number[]): void {
    this.arrows.forEach((a, m) => (a.userData.on = which.includes(m)));
  }

  /** Warm key, cool fill from the planet, and colored light from the landmarks. */
  private lighting(scene: THREE.Scene): void {
    for (const o of scene.children) {
      if (o instanceof THREE.HemisphereLight) {
        o.color.set(0x93a8ff);
        o.groundColor.set(0x3a6a9a);
        o.intensity = 0.75;
      }
      if (o instanceof THREE.DirectionalLight) {
        o.color.set(0xffe6c4);
        o.intensity = 2.9;
        // Reach across the whole station, and catch things taller than the light itself.
        Object.assign(o.shadow.camera, { left: -27, right: 27, top: 27, bottom: -27, near: -25, far: 60 });
        o.shadow.camera.updateProjectionMatrix();
      }
    }
    const rim = new THREE.DirectionalLight(0x7a6cff, 1.1);
    rim.position.set(-12, 5, -14);
    scene.add(rim);
  }

  private glow(parent: THREE.Object3D, color: number, power: number, reach: number, x: number, y: number, z: number): THREE.PointLight {
    const l = new THREE.PointLight(color, power, reach, 1.6);
    l.position.set(x, y, z);
    parent.add(l);
    return l;
  }

  /** Decks, cradles, trusses, pads and gangways. */
  private platforms(scene: THREE.Scene): void {
    const { spaces, lanes, ways } = this.map;
    const at = (id: number) => spaces[id].pos;
    const add = (key: string, x: number, z: number, R: number, style: PlatformStyle) => {
      const p = platform(key, R, style);
      p.position.set(x, 0, z);
      p.children[0].castShadow = false;
      scene.add(p);
      return p;
    };

    // The hub opens wherever a bridge arrives.
    const ring = spaces.filter((s) => s.tag === 'hub');
    const ports = [...ways.flatMap((w) => [w[2], w[3]]), this.map.startId, spaces.find((s) => s.gate)!.id];
    const gaps = ports.map((id) => ({ yaw: Math.atan2(at(id).x, at(id).z), width: 2.7 }));
    add('hub', 0, 0, HUB_R, { accent: C.copper, glow: C.cyan, tones: NIGHT, gaps, depth: 6.5, seed: 11 });

    MODULES.forEach(([x, z], m) => {
      const base = yawOf(dockAngle(m));
      const g = platform(`module:${m}`, MODULE_R, { ...STYLES[m], gaps: [0, 1, 2, 3].map((i) => ({ yaw: base + i * HALF, width: 2.7 })), seed: 20 + m });
      g.position.set(x, 0, z);
      scene.add(g);
      this.modules.push(g);
      g.children[0].castShadow = false;
      const c = cradle(MODULE_R);
      // The cradle counts its ways anticlockwise in yaw, so even ones land on ways 0 and 2.
      c.position.set(x, 0, z);
      c.rotation.y = base;
      c.castShadow = false;
      scene.add(c);
    });

    // Pads and gangways that ride on a module are built around its centre, unturned.
    const flat = layoutAt(this.map, [0, 0, 0, 0]);
    lanes.forEach((module, m) => {
      const [cx, cz] = MODULES[m];
      const local = (id: number) => flat[id].clone().sub(new THREE.Vector3(cx, 0, cz));
      const items = module.flatMap((ids) => ids.map((id, i) => {
        const [a, b] = [local(ids[Math.max(0, i - 1)]), local(ids[Math.min(2, i + 1)])];
        return { p: local(id), ry: Math.atan2(b.x - a.x, b.z - a.z) };
      }));
      const kit = new Kit();
      for (const ids of module) {
        gangway(kit, local(ids[0]), local(ids[1]), 'deck');
        gangway(kit, local(ids[1]), local(ids[2]), 'deck');
        // Sill from each lane's end out to the rim.
        for (const id of [ids[0], ids[2]]) {
          const p = local(id);
          kit.within([p.x, 0, p.z], [0, Math.atan2(p.x, p.z), 0], () => kit.box([1.9, 0.14, 0.5], 0xa9b1cc, { ...SATIN, at: [0, -0.1, 1.5] }, 0.04));
        }
      }
      const arrows = turnArrows();
      this.modules[m].add(copies(pad('deck'), items), kit.mesh(), arrows);
      this.arrows.push(arrows);
      let last = 0;
      arrows.userData.size = 0;
      this.anims.push((t) => {
        arrows.rotation.y = -t * 0.9;
        // Arrows spread out from the middle when lit and shrink away when not.
        const dt = Math.min(0.1, Math.max(0, t - last));
        last = t;
        const size = (arrows.userData.size as number) + ((arrows.userData.on ? 1 : 0) - (arrows.userData.size as number)) * Math.min(1, dt * 4);
        arrows.userData.size = size;
        arrows.scale.setScalar(Math.max(0.01, size));
        arrows.visible = size > 0.02;
      });
    });

    const rides = new Set(lanes.flat(2));
    const yaw = headings(spaces);
    const fixed = spaces.filter((s) => !rides.has(s.id));
    const place = (list: Space[]) => list.map((s) => ({ p: s.pos.clone(), ry: yaw[s.id] }));
    scene.add(copies(pad('deck'), place(ring)), copies(pad('space'), place(fixed.filter((s) => s.tag !== 'hub')), false));
    const links = new Kit();
    for (const s of fixed) for (const n of s.next) if (!rides.has(n)) gangway(links, at(s.id), at(n), s.tag === 'hub' && spaces[n].tag === 'hub' ? 'deck' : 'space');

    // Bare trusses hold the station together below the walkways.
    const truss = (a: THREE.Vector3, b: THREE.Vector3, w: number) => {
      const len = a.distanceTo(b);
      links.within([(a.x + b.x) / 2, a.y, (a.z + b.z) / 2], [0, Math.atan2(b.x - a.x, b.z - a.z), 0], () => {
        const n = Math.max(2, Math.round(len / (w * 1.3)));
        const corner = (i: number, k: number): [number, number, number] => [((i + 1) & 2 ? 1 : -1) * w * 0.5, (i & 2 ? 1 : -1) * w * 0.4, (k / n - 0.5) * len];
        for (let i = 0; i < 4; i++) {
          links.strut(corner(i, 0), corner(i, n), 0.07, C.steel);
          for (let k = 0; k < n; k++) links.strut(corner(i, k), corner((i + 1) % 4, k + 1), 0.035, C.hull, SATIN, 6);
        }
        links.add(new THREE.CylinderGeometry(w * 0.2, w * 0.2, len, 16, 1, true), C.copper, { ...SATIN, rot: [HALF, 0, 0] });
      });
    };
    const spoke = (x: number, z: number, from: number, to: number, w: number) => {
      const d = new THREE.Vector3(x, 0, z).normalize();
      truss(d.clone().multiplyScalar(from).setY(-2.1), d.clone().multiplyScalar(to).setY(-2.1), w);
    };
    for (const [x, z] of MODULES) spoke(x, z, HUB_R * 0.9, Math.hypot(x, z) - MODULE_R * 0.9, 1.3);
    spoke(0, -1, HUB_R * 0.9, 17.4, 1.1);
    for (const s of [-1, 1]) spoke(s, 0, HUB_R * 0.9, 13.4, 0.9);

    // Side platforms, tied to the outer lanes.
    const quiet = { accent: C.copper, glow: C.cyan, tones: NIGHT };
    add('launch', 0, -20.8, 4.2, { ...quiet, accent: C.coral, glow: C.marigold, gaps: [], seed: 31 });
    add('orrery', 15.4, 0, 2.6, { ...quiet, gaps: [{ yaw: HALF, width: 1.8 }], seed: 32 });
    add('lookout', -15.4, 0, 2.6, { ...quiet, gaps: [{ yaw: -HALF, width: 1.8 }], seed: 33 });
    add('radar', -30, -4, 2.8, { ...quiet, gaps: [], seed: 34 });
    add('sign', -4.9, 12.4, 1.35, { ...quiet, gaps: [], seed: 35 });
    add('parking', 5, 12.6, 1.9, { ...quiet, gaps: [{ yaw: 0, width: 9 }], seed: 36 });
    for (const s of [-1, 1]) gangway(links, new THREE.Vector3(s * 16.9, 0, 0), new THREE.Vector3(s * 22.5, 0, 0), 'space');
    const frame = links.mesh();
    frame.castShadow = false;
    scene.add(frame);
  }

  /** The tower, its captive star, floor windows and the people of the hub. */
  private hub(scene: THREE.Scene): void {
    const s = spire();
    s.group.position.y = FLOOR;
    // Low enough that the camera sees over it to the far side of the ring.
    s.group.scale.setScalar(0.74);
    scene.add(s.group);
    const sun = this.glow(scene, 0xffa850, 95, 26, 0, 6, 0);
    this.anims.push((t) => {
      (s.star.material as THREE.ShaderMaterial).uniforms.time.value = t;
      s.wheel.rotation.y = t * 0.18;
      s.rings[0].rotation.set(t * 0.7, t * 0.3, 0);
      s.rings[1].rotation.set(0.6 + Math.sin(t * 0.4) * 0.3, 0, t * 0.5);
      s.beacon.visible = t % 1.4 < 0.7;
      const pulse = 1 + Math.sin(t * 2.1) * 0.05 + Math.sin(t * 5.3) * 0.02;
      s.halo.scale.setScalar(5.2 * pulse);
      sun.intensity = 95 * pulse;
    });
  }

  /** What stands on each module and side platform. */
  private landmarks(scene: THREE.Scene): void {
    /** Puts a prop on module m: `slot` counts eighth turns from way 0. */
    const on = <T extends THREE.Object3D>(m: number, o: T, slot: number, r: number, turn = 0, scale = 1): T => {
      const a = dockAngle(m) + slot * (Math.PI / 4);
      o.position.set(Math.cos(a) * r, FLOOR, Math.sin(a) * r);
      o.rotation.y = yawOf(a) + turn;
      o.scale.setScalar(scale);
      this.modules[m].add(o);
      return o;
    };

    // Reactor: a fusion bottle facing its fuel tanks.
    const rx = reactor();
    on(0, rx.group, 3, 3.2, 0, 0.9);
    on(0, tanks(), 7, 3.35, 0.4);
    const violet = this.glow(rx.group, 0xa87bff, 26, 9, 0, 2, 0);
    this.anims.push((t) => {
      rx.coils.forEach((c, i) => {
        const k = Math.max(0, Math.sin(t * 3 - i * 1.1)) ** 3;
        c.scale.setScalar(1 + k * 0.09);
        c.position.y = 0.98 + i * 0.47 + k * 0.03;
      });
      rx.core.scale.set(1 + Math.sin(t * 11) * 0.05, 1, 1 + Math.sin(t * 11) * 0.05);
      violet.intensity = 26 + Math.sin(t * 3) * 6;
    });

    // Market: doughnuts and cabins.
    const shop = cafe();
    on(1, shop.group, 3, 3.35, 0, 1.08);
    on(1, cabins(), 7, 3.3, Math.PI, 0.92);
    this.glow(shop.group, 0xff7fb8, 16, 7, 0, 2.4, 1);
    this.anims.push((t) => (shop.sign.rotation.y = t * 0.8));

    // Garden: a biodome and a lily pond.
    const dome = biodome();
    on(2, dome.group, 3, 3.35, 0, 1.02);
    on(2, pond(), 7, 3.35);
    this.glow(dome.group, 0x7dffb0, 15, 7, 0, 1.4, 0);
    this.anims.push((t) => dome.plants.forEach((p, i) => (p.rotation.z = Math.sin(t * 1.1 + i * 2) * 0.05)));

    // Cargo: containers and a working crane.
    on(3, containers(), 3, 3.35, HALF * 0.5);
    const cr = crane();
    on(3, cr.group, 7, 3.4);
    this.anims.push((t) => {
      cr.jib.rotation.y = Math.sin(t * 0.25) * 1.1 + 1.2;
      const drop = 1.1 + (1 + Math.sin(t * 0.5)) * 0.45;
      cr.cable.scale.y = drop;
      cr.cable.position.y = -drop / 2;
      cr.hook.position.y = -drop - 0.4;
    });

    // Outer corners of every module: a lamp, a planter and somebody enjoying the ride.
    const folk = [0x36c48a, 0xf07a3c, 0x4a8cf0, 0xe05a9c, 0xf2b52c, 0x8d62e8, 0x2fb5b0, 0xe2584c];
    const wave = (c: ReturnType<typeof resident>, i: number) =>
      this.anims.push((t) => {
        // Mostly bobbing, now and then a proper jump.
        const jump = Math.max(0, Math.sin(t * 0.7 + i * 1.9) - 0.8) * 5;
        c.body.position.y = Math.abs(Math.sin(t * 5 + i)) * (0.03 + jump * 0.45);
        c.body.rotation.z = Math.sin(t * 2.5 + i) * 0.07;
        c.body.scale.y = 1 + Math.sin(t * 5 + i) * 0.02;
        c.feet.forEach((f) => (f.position.y = c.body.position.y * 0.8));
      });
    for (let m = 0; m < 4; m++) {
      for (const [j, slot] of [1, 5].entries()) {
        const c = resident(folk[m * 2 + j]);
        on(m, c.group, slot + 0.16, 4.75, Math.PI * (j ? 0.85 : 1.1), 0.82);
        wave(c, m * 2 + j);
        const fit = cachedModel(`station:corner:${j}`, () => {
          const kit = new Kit();
          streetLamp(kit, [0, 0, 0], 0);
          return kit;
        });
        on(m, fit, slot - 0.24, 4.95);
      }
    }
    const tubs = new Kit();
    for (const [x, z] of [[15.4, 1.75], [15.4, -1.75], [-2.6, -18.3], [2.9, -18.1]]) planter(tubs, [x, FLOOR, z], 0.62);
    scene.add(tubs.mesh());

    // East: the orrery. West: a floor window with sightseers.
    const orr = orrery();
    orr.group.position.set(15.2, FLOOR, 0);
    scene.add(orr.group);
    this.anims.push((t) => orr.arms.forEach((a, i) => (a.rotation.y = t * (0.9 - i * 0.24) + i * 2)));
    const well = skylight(1.15);
    well.position.set(-15.4, FLOOR + 0.02, 0);
    scene.add(well);
    for (const [i, a] of [0.7, 2.5, 4.4].entries()) {
      const c = resident(folk[(i * 3 + 1) % 8]);
      c.group.position.set(-15.4 + Math.sin(a) * 1.75, FLOOR, Math.cos(a) * 1.75);
      c.group.rotation.y = a + Math.PI;
      c.group.scale.setScalar(0.75);
      scene.add(c.group);
      wave(c, 11 + i);
    }

    this.launch(scene);

    const dish = radar();
    dish.group.position.set(-30, FLOOR, -4);
    dish.group.scale.setScalar(1.15);
    scene.add(dish.group);
    this.anims.push((t) => {
      dish.head.rotation.y = t * 0.3;
      dish.horn.visible = t % 1.2 < 0.6;
    });

    const welcome = welcomeSign();
    welcome.group.position.set(-4.9, FLOOR, 12.4);
    scene.add(welcome.group);
    this.anims.push((t) => {
      welcome.sign.position.y = 1.35 + Math.sin(t * 1.5) * 0.06;
      welcome.sign.visible = Math.sin(t * 40) < 0.985;
    });
    const parked = shuttle(C.teal);
    parked.group.position.set(5, 0.2, 12.6);
    parked.group.rotation.y = 2.3;
    for (const f of parked.flames) f.visible = false;
    scene.add(parked.group);
    const pool = lightPool(C.cyan, 1.8, 0.3);
    pool.position.set(5, FLOOR + 0.03, 12.6);
    scene.add(pool);
  }

  /** Launch platform: the courier rocket leaves and comes home on a 70 s cycle. */
  private launch(scene: THREE.Scene): void {
    const at = new THREE.Vector3(0.6, FLOOR, -20.6);
    const site = launchPad();
    site.group.position.copy(at);
    const ship = rocket();
    scene.add(site.group, ship.group);
    const fire = this.glow(scene, 0xff8a3c, 0, 18, at.x, 1.2, at.z);
    const smokes = [-1, 1].map((k) => {
      const s = new Smoke(9, 0.8, 1.8, 0.9, 0xe8e2f0, new THREE.Vector3(1.7 * k, 0, 0.7));
      s.group.position.copy(at).setY(0);
      scene.add(s.group);
      return s;
    });
    this.anims.push((t) => {
      const p = t % 70;
      let y = 0;
      let burn = 0;
      if (p >= 40 && p < 43) burn = (p - 40) / 3;
      else if (p >= 43 && p < 52) {
        y = 1.9 * (p - 43) ** 2;
        burn = 1;
      } else if (p >= 52 && p < 60) y = 999;
      else if (p >= 60) {
        y = 1.5 * (70 - p) ** 2;
        // Throttles down over the last moments before touchdown.
        burn = 0.75 * Math.min(1, (70 - p) / 1.2);
      }
      const shake = burn > 0 && y < 2 ? Math.sin(t * 70) * 0.03 : 0;
      ship.group.position.set(at.x + shake, at.y + 0.3 + y, at.z);
      ship.group.visible = y < 400;
      ship.flame.visible = burn > 0;
      ship.flame.scale.setScalar((0.3 + burn * 0.8 + Math.sin(t * 45) * 0.08) * Math.min(1, burn * 4));
      fire.intensity = burn * 120 * Math.max(0, 1 - y / 30) * (0.9 + Math.sin(t * 37) * 0.1);
      // Exhaust billows while the engines fire near the pad, then thins away.
      const thick = Math.max(0, Math.min(1, (p - 40) / 1.5, (49 - p) / 4)) + Math.max(0, Math.min(1, (p - 66) / 1.5)) + (t > 60 ? Math.max(0, 1 - p / 5) : 0);
      for (const s of smokes) {
        s.group.visible = thick > 0;
        s.update(t, Math.min(1, thick));
      }
      // Pad lights race round a launch and blink lazily the rest of the time.
      const busy = p >= 36 && (p < 46 || p >= 62);
      site.lights.forEach((l, i) => (l.visible = busy ? Math.floor(t * 10 + i) % 4 === 0 : (t + i * 0.15) % 2 < 1.4));
      site.beacon.visible = t % 1.2 < 0.6;
    });
  }

  /** Everything that flies: shuttle, saucer, freighter, drones, whale and drifting rocks. */
  private traffic(scene: THREE.Scene): void {
    const cab = shuttle();
    cab.group.scale.setScalar(0.85);
    scene.add(cab.group);
    this.anims.push((t) => {
      // Laps between the hub and the modules, banking into the turns.
      const a = t * 0.32;
      cab.group.position.set(Math.cos(a) * 21, 5.6 + Math.sin(t * 1.1) * 0.3, Math.sin(a) * 13 - 3);
      cab.group.rotation.set(0, Math.atan2(-Math.sin(a) * 21, Math.cos(a) * 13), 0);
      cab.group.rotateZ(0.4);
      for (const f of cab.flames) f.scale.setScalar(0.8 + Math.sin(t * 30) * 0.12);
    });

    const tour = saucer();
    scene.add(tour.group);
    this.anims.push((t) => {
      tour.group.position.set(Math.sin(t * 0.11) * 24, 5.5 + Math.sin(t * 0.9) * 0.5, -23 + Math.cos(t * 0.17) * 2);
      tour.group.rotation.set(Math.sin(t * 0.7) * 0.08, t * 0.4, Math.cos(t * 0.6) * 0.08);
      tour.lights.forEach((l, i) => (l.visible = Math.floor(t * 6 + i) % 2 === 0));
      tour.beam.visible = Math.sin(t * 0.5) > 0;
    });

    const hauler = freighter();
    scene.add(hauler.group);
    this.anims.push((t) => {
      hauler.group.position.set(30, -1.6 + Math.sin(t * 0.7) * 0.15, -1);
      hauler.group.rotation.set(Math.sin(t * 0.5) * 0.03, HALF + 0.12, 0);
      for (const f of hauler.flames) f.scale.setScalar(1.6 + Math.sin(t * 13) * 0.15);
    });

    const walker = spacewalker();
    scene.add(walker.group);
    this.anims.push((t) => {
      walker.group.position.set(-10.5 + Math.sin(t * 0.3) * 0.6, 1.6 + Math.sin(t * 0.7) * 0.4, -17.2 + Math.cos(t * 0.25) * 0.8);
      walker.group.rotation.set(Math.sin(t * 0.4) * 0.35, Math.sin(t * 0.2) * 0.8, Math.sin(t * 0.3) * 0.3);
      walker.arm.rotation.z = -0.5 + Math.sin(t * 5) * 0.35;
    });

    const parcels = [C.marigold, C.teal, C.coral].map(drone);
    for (const d of parcels) scene.add(d.group);
    this.anims.push((t) => {
      parcels.forEach((d, i) => {
        const s = 0.18 + i * 0.05;
        const [ax, az] = [t * s + i * 2, t * s * 1.7 + i];
        d.group.position.set(Math.sin(ax) * (13 + i * 3), 4.2 + i * 0.7 + Math.sin(t * 2 + i) * 0.2, Math.sin(az) * (8 + i));
        d.group.rotation.set(0, Math.atan2(Math.cos(ax) * (13 + i * 3), Math.cos(az) * (8 + i) * 1.7), 0);
        d.group.rotateX(0.2);
        for (const r of d.rotors) r.rotation.y = t * 40 + i;
        d.light.visible = (t * 1.5 + i * 0.3) % 1 < 0.3;
      });
    });

    // Deck sweepers patrol the hub's rim, inside the railing.
    const bots = [sweeper(), sweeper()];
    for (const b of bots) {
      b.group.scale.setScalar(0.75);
      scene.add(b.group);
    }
    this.anims.push((t) => {
      bots.forEach((b, i) => {
        const a = t * 0.09 + i * Math.PI;
        b.group.position.set(Math.cos(a) * 4.3, FLOOR, Math.sin(a) * 4.3);
        b.group.rotation.y = -a;
        b.light.visible = (t * 2 + i) % 1 < 0.5;
      });
    });

    const elder = whale();
    elder.group.scale.setScalar(2.4);
    scene.add(elder.group);
    this.anims.push((t) => {
      const a = t * 0.025 + 2;
      elder.group.position.set(Math.cos(a) * 40, -13 + Math.sin(t * 0.3) * 1.5, -4 + Math.sin(a) * 30);
      elder.group.rotation.set(0, Math.atan2(-Math.cos(a) * 30, -Math.sin(a) * 40), Math.sin(t * 0.3) * 0.08);
      elder.tail.rotation.z = Math.sin(t * 1.2) * 0.25;
      elder.fins.forEach((f, i) => (f.rotation.x = Math.sin(t * 0.9 + i * 0.2) * 0.3 * (i ? 1 : -1)));
    });

    const wings: THREE.Mesh[] = [];
    for (const [x, y, z, ry] of [[-13, -1, -27, 0.12], [13, -1, -27, -0.12], [33, -5, 12, 1.2], [-32, -5, 12, -1.2]]) {
      const w = solarWing();
      w.position.set(x, y, z);
      w.rotation.order = 'YXZ';
      w.rotation.y = ry;
      scene.add(w);
      wings.push(w);
    }
    this.anims.push((t) => wings.forEach((w, i) => (w.rotation.x = 0.55 + Math.sin(t * 0.12 + i) * 0.25)));

    const loose: [THREE.Object3D, number, number, number, number][] = [
      [satellite(), 24, 5, -21, 1.2],
      [satellite(), -25, 4, -20, 1.4],
      [asteroid(0), 31, -3, 15, 1.5],
      [asteroid(1), -31, -2, 14, 1.8],
      [asteroid(2), 9, -4, -29, 1.3],
      [asteroid(0), -20, -3, -27, 1.9],
      [asteroid(1), 0, -7, 24, 1.2],
    ];
    for (const [o, , , , s] of loose) {
      o.scale.setScalar(s);
      scene.add(o);
    }
    this.anims.push((t) =>
      loose.forEach(([o, x, y, z], i) => {
        o.position.set(x, y + Math.sin(t * 0.8 + i * 1.7) * 0.5, z);
        o.rotation.set(t * 0.12 + i * 1.7, t * 0.17, 0);
      }),
    );

    // Marker buoys blinking in the gaps between the modules.
    const buoys = [[0, 20.5], [-24.5, -12], [24.5, -12], [25, 11], [-25, 11]].map(([x, z]) => {
      const b = lamp(0.14, C.coral, 3.5);
      b.position.set(x, -0.6, z);
      scene.add(b);
      return b;
    });
    this.anims.push((t) => buoys.forEach((b, i) => (b.visible = (t * 0.8 + i * 0.2) % 1 < 0.45)));
  }
}

/** Three glowing arrows chasing each other clockwise round the middle of a module. */
function turnArrows(): THREE.Mesh {
  const parts = [0, 1, 2].map((i) => {
    const s = new THREE.Shape();
    const [r, w, from, to] = [1.15, 0.13, 0.35, 1.75];
    s.absarc(0, 0, r + w, to, from, true);
    s.lineTo(Math.cos(from) * (r + 0.36), Math.sin(from) * (r + 0.36));
    s.lineTo(Math.cos(from - 0.4) * r, Math.sin(from - 0.4) * r);
    s.lineTo(Math.cos(from) * (r - 0.36), Math.sin(from) * (r - 0.36));
    s.absarc(0, 0, r - w, from, to, false);
    return new THREE.ShapeGeometry(s, 16).rotateX(-HALF).rotateY((i * Math.PI * 2) / 3);
  });
  const m = new THREE.Mesh(mergeGeometries(parts), light(C.marigold, 2.2));
  m.position.y = FLOOR + 0.12;
  return m;
}

/** Where every space would be with the modules at `turns`, leaving the map as it was. */
function layoutAt(map: Layout, turns: readonly number[]): THREE.Vector3[] {
  const copy: Layout = { ...map, spaces: map.spaces.map((s) => ({ ...s, pos: s.pos.clone(), next: [...s.next] })) };
  setModules(copy, turns);
  return copy.spaces.map((s) => s.pos);
}

/** East is the Reactor and the Market, west the Garden and Cargo; they take the rounds in turn. */
const SIDES = [[0, 1], [2, 3]];

function stationRules(map: Layout, view: StationView, ctx: BoardContext): BoardRules {
  let turns = [...FIRST_TURNS];
  /** Which side turns when the next round starts. */
  let due = 0;
  view.warn(SIDES[due]);

  /** Swings the chosen modules a quarter turn with everyone aboard. */
  const spin = async (which: number[]): Promise<void> => {
    const from = [...turns];
    ctx.sound('join');
    await ctx.tween(1.9, (k) => {
      const now = from.map((n, m) => (which.includes(m) ? n + ease(k) : n));
      setModules(map, now);
      view.pose(now);
      ctx.pathsChanged();
    }, (k) => k);
    set(from.map((n, m) => (which.includes(m) ? n + 1 : n) % 4));
    ctx.sound('confirm');
  };
  const set = (next: number[]): void => {
    turns = next;
    setModules(map, turns);
    view.pose(turns);
    ctx.pathsChanged();
  };

  return {
    save: () => ({ turns, due }),
    load(state) {
      const s = state as { turns: number[]; due: number };
      due = s.due;
      view.warn(SIDES[due]);
      set([...s.turns]);
    },
    async roundStart(turn) {
      if (turn === 1) return;
      const side = SIDES[due];
      ctx.focus(new THREE.Vector3(due ? -11 : 11, 0, 0));
      ctx.zoom(2);
      await ctx.say(`${due ? 'West' : 'East'} side, quarter turn!`, 0.9);
      await spin(side);
      due = 1 - due;
      view.warn(SIDES[due]);
      await ctx.sleep(0.4);
      ctx.zoom(1);
    },
    async happening(p) {
      const choices = [[0], [1], [2], [3], [0, 1, 2, 3]];
      // A CPU turns whatever brings it closest to the star.
      let cpu = 0;
      if (!p.seat.controller) {
        const star = ctx.starSpace();
        const steps = choices.map((which) => {
          setModules(map, turns.map((n, m) => (which.includes(m) ? n + 1 : n)));
          return star < 0 ? 0 : ctx.distance(p.spaceId, star);
        });
        setModules(map, turns);
        const best = Math.min(...steps);
        cpu = ctx.rng.pick(steps.map((_, i) => i).filter((i) => steps[i] === best));
      }
      const pick = choices[await ctx.ask(p, 'Which module will you turn?', [...NAMES, 'All four'], cpu)];
      const [x, z] = pick.length > 1 ? [0, 0] : MODULES[pick[0]];
      ctx.focus(new THREE.Vector3(x, 0, z));
      ctx.zoom(pick.length > 1 ? 2.3 : 1.4);
      await ctx.sleep(0.6);
      await spin(pick);
      await ctx.sleep(0.4);
      ctx.zoom(1);
    },
  };
}

export function starStation(): BoardDef {
  const map = layout();
  const view = new StationView(map);
  return {
    id: 'space',
    name: 'Star Station',
    spaces: map.spaces,
    startId: map.startId,
    song: spaceTheme,
    sky: [0x3b4a9a, 0x6a3f8e],
    intro: 'Each round, the two modules marked with arrows make a quarter turn, and their paths lead somewhere new!',
    overview: { at: new THREE.Vector3(0, 0, -1), zoom: 2.7 },
    ownTiles: true,
    makeGate: airlock,
    buildScenery: (scene) => view.build(scene),
    updateScenery: (t) => view.update(t),
    rules: (ctx) => stationRules(map, view, ctx),
    happening: {
      title: 'Control room!',
      description: 'You have your hands on the station controls!',
      style: 'warp',
    },
  };
}
