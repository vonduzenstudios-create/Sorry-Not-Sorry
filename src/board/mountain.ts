import * as THREE from 'three';
import { frostbiteTheme } from '../audio/songs/frostbite';
import { Palette } from '../render/palette';
import { makeCloud } from '../render/props';
import { Model, modelMesh } from '../render/model';
import { bevelBox, bevelCylinder } from '../render/refine';
import { bird, flyBird, seeded, Smoke, type Bird } from './decor';
import { Course, Loop, type CoursePoint } from './mountainCourse';
import { C, copies, forest, strut } from './mountainKit';
import { layout, LIFT, type Face, type MountainLayout } from './mountainLayout';
import {
  bench,
  berryGeometry,
  bigPine,
  chalet,
  cliffLadder,
  cocoaStand,
  crystalGeometry,
  crystals,
  dangerFlagGeometry,
  fishingHut,
  hotSpring,
  iceCave,
  icefall,
  iceRun,
  igloo,
  lanternPost,
  liftChair,
  liftStation,
  liftTower,
  lodge,
  logSteps,
  pennants,
  penguin,
  pineGeometry,
  rockGeometry,
  signpost,
  skier,
  skiRack,
  sled,
  snowLumpGeometry,
  snowman,
  snowRock,
  summitCairn,
  summitChest,
  welcomeArch,
  woodpile,
  yeti,
} from './mountainProps';
import { mountainRules, type MountainStage } from './mountainRules';
import { buildLand, LAKE, lakeEdge, SPRING, TIER, type Land, type Pad } from './mountainTerrain';
import type { BoardDef, Space } from './types';

/**
 * Frostbite Peak: climb a mountain. Four terraces rise from the village past
 * a frozen tarn, an ice cave and a hot-spring ridge to the summit; from
 * there it is a toboggan or a long piste back to the bottom.
 */

/** Low winter sun from the south-west: warm on the snow, long blue shadows. */
const SUN = new THREE.Vector3(-10, 11.5, 8.5).normalize();
const SHADOW_REACH = 30;

const T2 = TIER[2];

const PADS: Pad[] = [
  [3.4, 14.4, 3.6], [-10.9, 16, 2.3], [-16.4, 16.2, 2.4], [9.4, 15.8, 2.1], [LIFT.base.x, LIFT.base.z + 2, 2.6], [LIFT.top.x, LIFT.top.z - 2, 2.6],
  [9, -8.2, 3.3, T2], [12.6, 2.9, 1.7], [15.6, 3.1, 1.3], [-2, -22.8, 1.4],
];

/* ------------------------------------------------------------------ */
/* Snowfall and spindrift                                              */
/* ------------------------------------------------------------------ */

function softDot(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.4, 'rgba(255,255,255,0.6)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

/** Flakes that fall forever, animated entirely on the GPU. */
function snowfall(rand: () => number, dot: THREE.Texture): THREE.Points {
  const N = 2600;
  const seed = new Float32Array(N * 4);
  const pos = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) {
    pos.set([(rand() * 2 - 1) * 42, 0, (rand() * 2 - 1) * 42 - 2], i * 3);
    seed.set([0.7 + rand() * 1.1, rand(), 0.6 + rand() * 0.9, rand() * 20], i * 4);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('seed', new THREE.BufferAttribute(seed, 4));
  const mat = new THREE.ShaderMaterial({
    uniforms: { time: { value: 0 }, dot_: { value: dot }, scale: { value: 1000 } },
    vertexShader: /* glsl */ `
      attribute vec4 seed;
      uniform float time, scale;
      varying float vFade;
      void main() {
        float top = 34.0;
        float fall = mod(time * seed.x + seed.y * top, top);
        vec3 p = position;
        p.y = top - fall;
        p.x += sin(time * 0.6 + seed.w) * 0.9 + mod(p.x + time * 0.5 * seed.x + 42.0, 84.0) - 42.0 - p.x;
        p.z += cos(time * 0.45 + seed.w * 1.7) * 0.7;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        // Flakes right in front of the lens would be distracting blobs.
        vFade = smoothstep(4.0, 11.0, -mv.z) * smoothstep(0.0, 2.0, fall);
        gl_PointSize = clamp(0.13 * seed.z * scale / -mv.z, 1.5, 14.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D dot_;
      varying float vFade;
      void main() { gl_FragColor = vec4(vec3(1.0), texture2D(dot_, gl_PointCoord).a * vFade * 0.85); }`,
    transparent: true,
    depthWrite: false,
  });
  const pts = new THREE.Points(geo, mat);
  pts.frustumCulled = false;
  pts.onBeforeRender = (r, _s, cam) => {
    mat.uniforms.scale.value = r.getDrawingBufferSize(new THREE.Vector2()).y / (2 * Math.tan((((cam as THREE.PerspectiveCamera).fov ?? 30) * Math.PI) / 360));
  };
  return pts;
}

/* ------------------------------------------------------------------ */
/* Avalanche                                                           */
/* ------------------------------------------------------------------ */

const LUMPS = 170;
const PUFFS = 46;

/** Tumbling blocks and a rolling cloud of powder, placed purely from its progress. */
class Avalanche {
  readonly group = new THREE.Group();
  private lumps: THREE.InstancedMesh;
  private puffs: THREE.Sprite[] = [];
  private seeds: number[][] = [];
  private m = new THREE.Matrix4();
  private q = new THREE.Quaternion();
  private e = new THREE.Euler();

  constructor(private land: Land, rand: () => number, dot: THREE.Texture) {
    this.lumps = copies(snowLumpGeometry(), Array.from({ length: LUMPS }, () => ({ x: 0, y: -50, z: 0, s: 1, ry: 0 })));
    this.lumps.frustumCulled = false;
    this.group.add(this.lumps);
    for (let i = 0; i < LUMPS + PUFFS; i++) this.seeds.push([rand(), rand(), rand(), rand(), rand()]);
    for (let i = 0; i < PUFFS; i++) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: dot, color: 0xf2f6ff, transparent: true, depthWrite: false }));
      this.puffs.push(s);
      this.group.add(s);
    }
    this.group.visible = false;
  }

  /** Where piece `j` is: down the face, fanning out a little as it goes. */
  private place(sign: number, j: number[], k: number, out: THREE.Vector3): number {
    const own = THREE.MathUtils.clamp((k * 1.35 - j[0] * 0.35) / 1, 0, 1);
    const run = own ** 1.25;
    const x = sign * (9 + j[1] * 12 + (j[2] - 0.5) * 5 * run);
    const z = -21 + run * (33 + j[2] * 7);
    out.set(x, this.land.at(x, z), z);
    return own;
  }

  set(face: Face, k: number | null): void {
    this.group.visible = k !== null;
    if (k === null) return;
    const sign = face === 'west' ? -1 : 1;
    const p = new THREE.Vector3();
    const sc = new THREE.Vector3();
    for (let i = 0; i < LUMPS; i++) {
      const j = this.seeds[i];
      const own = this.place(sign, j, k, p);
      const fade = Math.min(1, own * 8) * (1 - THREE.MathUtils.smoothstep(k, 0.86, 1));
      const s = (0.35 + j[3] * j[3] * 1.6) * fade;
      p.y += s * 0.25 + Math.abs(Math.sin(own * 22 + j[4] * 9)) * 0.9 * (own < 0.98 ? 1 : 0) * j[3];
      this.q.setFromEuler(this.e.set(own * 26 * (0.5 + j[4]), j[2] * 6, own * 9));
      this.lumps.setMatrixAt(i, this.m.compose(p, this.q, sc.setScalar(Math.max(0.001, s))));
    }
    this.lumps.instanceMatrix.needsUpdate = true;
    this.puffs.forEach((s, i) => {
      const j = this.seeds[LUMPS + i];
      const own = this.place(sign, [j[0] * 0.8, j[1], j[2]], k, p);
      s.position.copy(p).setY(p.y + 0.8 + j[3] * 1.8);
      s.scale.setScalar((2.2 + j[4] * 3) * (0.5 + own));
      s.material.opacity = 0.75 * Math.min(1, own * 6) * (1 - THREE.MathUtils.smoothstep(k, 0.7, 1));
      s.material.rotation = j[2] * 6 + own * 2;
    });
  }
}

/* ------------------------------------------------------------------ */
/* The scene                                                           */
/* ------------------------------------------------------------------ */

interface Flyer extends Bird {
  cx: number;
  cz: number;
  r: number;
  y: number;
  speed: number;
  phase: number;
}

/** Everything that moves, for one visit to the board. */
interface Live {
  scene: THREE.Scene;
  land: Land;
  sun: THREE.DirectionalLight;
  sharedSun: THREE.DirectionalLight | null;
  smokes: Smoke[];
  glows: THREE.Sprite[];
  lights: THREE.Mesh[];
  star: THREE.Mesh;
  chairs: THREE.Object3D[];
  wheels: THREE.Object3D[];
  bobs: THREE.Object3D[];
  skiers: { obj: THREE.Object3D; phase: number }[];
  towWheels: THREE.Object3D[];
  colony: { obj: THREE.Group; phase: number }[];
  skaters: { obj: THREE.Group; phase: number }[];
  yeti: THREE.Group;
  birds: Flyer[];
  clouds: { obj: THREE.Object3D; x: number; speed: number }[];
  snow: THREE.Points;
  banner: THREE.Mesh;
  flags: Record<Face, THREE.Object3D>;
  avalanche: Avalanche;
  seat: THREE.Object3D;
  sled: THREE.Object3D;
  rider: { kind: 'chair' | 'sled'; obj: THREE.Object3D } | null;
}

/** Foot and top of the rope tow that brings skiers back up the west flank. */
const TOW: [[number, number], [number, number]] = [[-35, 22], [-34, -15.2]];
/** Where the tow rope runs, from the skier's line: up beside them, back down further out. */
const ROPE = { up: -0.45, back: -1.45, y: 0.72 };

/**
 * The skiers' circuit, just outside the trail on the west: drop in from the
 * ridge, carve down the piste, run out past the village and ride the rope
 * tow back up. A closed loop, so nobody ever appears or vanishes.
 */
const COURSE = new Course([
  { kind: 'glide', pts: [TOW[1], [-32.6, -16.5], [-28, -17], [-23.6, -16.7], [-20.2, -15.3], [-21.4, -12.7], [-24, -10.8]], speed: 2.2, sway: 0.1 },
  { kind: 'carve', pts: [[-24, -10.8], [-28.4, -3], [-29, 6], [-28, 15.6], [-23.4, 24]], speed: 2.9, sway: 0.75 },
  { kind: 'glide', pts: [[-23.4, 24], [-25.6, 25.7], [-29.5, 25.9], [-33.2, 24.7], TOW[0]], speed: 1.9, sway: 0.08 },
  { kind: 'tow', pts: Array.from({ length: 10 }, (_, i) => [TOW[0][0] + ((TOW[1][0] - TOW[0][0]) * i) / 9, TOW[0][1] + ((TOW[1][1] - TOW[0][1]) * i) / 9] as [number, number]), speed: 1.7, sway: 0 },
]);

/** Lake penguins skate rings round the middle space of the ice crossing. */
const RINK = { x: -2.4, z: 4.75, rx: 2.45, rz: 1.7 };

/** Posts, rope and end wheels of the rope tow, following the ground. */
function ropeTow(land: Land): { mesh: THREE.Mesh; wheels: THREE.Group[] } {
  const m = new Model();
  const [[ax, az], [bx, bz]] = TOW;
  const len = Math.hypot(bx - ax, bz - az);
  const n = Math.round(len / 4.6);
  const at = (u: number, off: number, lift: number): [number, number, number] => {
    const [x, z] = [ax + (bx - ax) * u + off, az + (bz - az) * u];
    return [x, land.at(x - off, z) + lift, z];
  };
  const yaw = Math.atan2(bx - ax, bz - az);
  const mid = (ROPE.up + ROPE.back) / 2;
  for (let i = 0; i <= n; i++) {
    const u = i / n;
    const [x, y, z] = at(u, mid, 0);
    m.add(bevelCylinder(0.07, 0.09, 1.05, 12, 0.02), C.log, { finish: 'wood', at: [x, y + 0.5, z] });
    m.add(bevelBox(1.3, 0.09, 0.1, 0.025, 1), C.logDark, { finish: 'wood', at: [x, y + 0.99, z], rot: [0, yaw, 0] });
    for (const off of [ROPE.up, ROPE.back]) m.add(bevelCylinder(0.06, 0.06, 0.05, 14, 0.015), C.iron, { finish: 'metal', at: [x + off - mid, y + ROPE.y + 0.08, z], rot: [0, 0, Math.PI / 2] });
    m.add(new THREE.CylinderGeometry(0.17, 0.2, 0.08, 10), C.snow, { finish: 'earth', at: [x, y + 0.02, z] });
  }
  for (const off of [ROPE.up, ROPE.back])
    for (let i = 0; i < n; i++) {
      const a = at(i / n, off, ROPE.y);
      const b = at((i + 1) / n, off, ROPE.y);
      strut(m, a, b, 0.022, 0xc9b68f, { finish: 'fabric' });
    }
  // A wheel at each end turns the rope round, on a sturdy frame.
  const wheels = [0, 1].map((u) => {
    const [x, y, z] = at(u, mid, 0);
    const r = (ROPE.back - ROPE.up) / 2;
    const out = u ? 1 : -1;
    // A stout post carries the wheel; a little red drive box sits on top at the foot.
    m.add(bevelCylinder(0.11, 0.14, ROPE.y + 0.1, 14, 0.03), C.logDark, { finish: 'wood', at: [x, y + (ROPE.y + 0.1) / 2, z + out * 0.5] });
    m.add(new THREE.CylinderGeometry(0.26, 0.3, 0.1, 14), C.stone, { finish: 'stone', at: [x, y + 0.03, z + out * 0.5] });
    if (!u) m.add(bevelBox(0.34, 0.24, 0.34, 0.05, 2), C.red, { at: [x, y + ROPE.y + 0.3, z + out * 0.5] });
    const w = new THREE.Group();
    const wm = new Model();
    wm.add(new THREE.TorusGeometry(Math.abs(r), 0.035, 8, 28), C.iron, { finish: 'metal', rot: [Math.PI / 2, 0, 0] });
    for (let k = 0; k < 3; k++) wm.add(bevelBox(Math.abs(r) * 2, 0.04, 0.04, 0.01, 1), C.gold, { finish: 'metal', rot: [0, (k * Math.PI) / 3, 0] });
    wm.add(bevelCylinder(0.07, 0.07, 0.12, 12, 0.02), C.gold, { finish: 'metal' });
    w.add(modelMesh(wm.geometry()));
    // The rope swings round the far side of the wheel, beyond the end posts.
    w.position.set(x, y + ROPE.y + 0.08, z + out * 0.5);
    for (const off of [ROPE.up, ROPE.back]) strut(m, at(u, off, ROPE.y), [x + off - mid, y + ROPE.y + 0.08, z + out * 0.5], 0.022, 0xc9b68f, { finish: 'fabric' });
    return w;
  });
  return { mesh: modelMesh(m.geometry()), wheels };
}

function buildScenery(scene: THREE.Scene, map: MountainLayout): Live {
  const rand = seeded(0xf205);
  const { spaces } = map;

  // The shared sun is high and neutral; this board brings its own.
  let sharedSun: THREE.DirectionalLight | null = null;
  scene.traverse((o) => {
    if (o instanceof THREE.DirectionalLight && o.castShadow) sharedSun = o;
    if (o instanceof THREE.HemisphereLight) {
      o.color.setHex(0x9dbcff);
      o.groundColor.setHex(0xb7b4e6);
      o.intensity = 0.62;
    }
  });
  if (sharedSun) {
    (sharedSun as THREE.DirectionalLight).intensity = 0;
    (sharedSun as THREE.DirectionalLight).castShadow = false;
  }
  const sun = new THREE.DirectionalLight(0xffd6a0, 2.75);
  sun.castShadow = true;
  sun.shadow.mapSize.set(4096, 4096);
  Object.assign(sun.shadow.camera, { left: -SHADOW_REACH, right: SHADOW_REACH, top: SHADOW_REACH, bottom: -SHADOW_REACH, near: 10, far: 130 });
  sun.shadow.bias = -0.0005;
  sun.shadow.normalBias = 0.04;
  sun.shadow.radius = 2.4;
  const bounce = new THREE.DirectionalLight(0x86a6ff, 0.45);
  bounce.position.set(20, 14, -16);
  scene.add(sun, sun.target, bounce);
  scene.fog = new THREE.Fog(0xcfdcf8, 85, 240);

  const land = buildLand(map.cuts, PADS, rand, SUN, SHADOW_REACH);
  scene.add(land.group);

  const smokes: Smoke[] = [];
  const glows: THREE.Sprite[] = [];
  /** Circles that scatter keeps clear of. */
  const zones: [number, number, number][] = [];
  const place = <T extends THREE.Object3D>(o: T, x: number, z: number, ry = 0, r = 0, lift = 0): T => {
    o.position.set(x, land.at(x, z) + lift, z);
    o.rotation.y = ry;
    scene.add(o);
    if (r) zones.push([x, z, r]);
    return o;
  };
  const smoke = (at: THREE.Vector3, parent: THREE.Object3D) => {
    const s = new Smoke(7, 0.36, 3, 0.28, 0xf4f1ff, new THREE.Vector3(0.45, 0, -0.12));
    parent.updateMatrixWorld(true);
    s.group.position.copy(parent.localToWorld(at.clone()));
    scene.add(s.group);
    smokes.push(s);
  };

  // --- Slides, ladders, steps -----------------------------------------
  for (const r of map.runs) scene.add(iceRun(r.pts, r.half));
  for (const [a, b] of map.ladders) {
    scene.add(cliffLadder(a, b));
    zones.push([a[0], a[2], 1.6], [b[0], b[2], 1.4]);
  }
  map.icefalls.forEach(([x, y, z], i) => {
    const fall = icefall(y > 6 ? 3.5 : 3.4, i);
    fall.position.set(x, y + 0.05, z + 0.45);
    scene.add(fall);
    zones.push([x, z, 2]);
  });
  const steps = new Model();
  for (const [a, b] of map.stairs) logSteps(steps, a, b, 1.05);
  scene.add(modelMesh(steps.geometry()));

  // --- Village --------------------------------------------------------
  const hall = lodge();
  place(hall.group, 3.4, 14.4, 0, 4.4).scale.setScalar(0.9);
  smoke(hall.chimneyTop, hall.group);
  for (const [x, z, ry, o] of [
    [-10.9, 16, 0.1, { w: 3, d: 2.7, h: 2.5, wall: 0xb0703f, roof: C.red, sign: 'BAKERY', chimney: true, crest: 'pretzel' }],
    [-16.4, 16.2, 0.3, { w: 3.1, d: 2.8, h: 3.7, wall: 0x9a5a3c, roof: 0x6a3a9c, sign: 'INN', chimney: true, crest: 'moon' }],
    [9.4, 15.8, -0.12, { w: 2.8, d: 2.6, h: 2.4, wall: 0xa9683a, roof: C.blue, sign: 'SKI SHOP', crest: 'skis' }],
  ] as const) {
    const c = chalet(o);
    place(c.group, x, z, ry, 2.8);
    if (c.chimneyTop) smoke(c.chimneyTop, c.group);
  }
  // Cabins out in the woods below.
  for (const [x, z, ry, roof] of [[-26, 28.6, 0.4, C.green], [27.5, 30, -0.3, C.orange]] as const) {
    const c = chalet({ w: 2.7, d: 2.4, h: 2.2, wall: 0xa0623a, roof, chimney: true, crest: 'heart' });
    place(c.group, x, z, ry, 3.2);
    smoke(c.chimneyTop!, c.group);
  }
  const tree = bigPine();
  place(tree.group, -3.6, 16.2, 0, 2.8);
  const cocoa = cocoaStand();
  place(cocoa.group, -13.6, 19.4, 0.15, 1.6);
  smokes.push(cocoa.steam);
  place(snowman(C.red), -22.8, 22, 0.6, 1.2);
  place(snowman(C.blue, false), -24.1, 23, 0.8, 0.8).scale.setScalar(0.62);
  for (const [x, z] of [[-8.2, 18.6], [-0.6, 18.3], [7.6, 18.4], [15.3, 20.3], [-4.8, 22.4], [4.6, 22.3]]) place(lanternPost(glows), x, z, 0, 0.8);
  for (const [a, b] of [[[-8.2, 18.6], [-0.6, 18.3]], [[-0.6, 18.3], [7.6, 18.4]]]) scene.add(pennants(new THREE.Vector3(a[0], 2.5, a[1]), new THREE.Vector3(b[0], 2.5, b[1]), 0.55));
  place(skiRack(), 16.2, 15.6, -0.15, 1.5);
  place(woodpile(), -7.8, 13.2, 0.1, 1.4);
  place(sled(C.blue), 0.3, 17.4, 0.7, 0.8);
  place(sled(C.red), -19.6, 24.4, -0.6, 0.8);
  place(signpost(['LIFT', 'SUMMIT', 'TARN']), 16.2, 18.4, -0.1, 0.8);
  const arch = welcomeArch('FROSTBITE PEAK');
  place(arch, 20.45, 17.4, -0.06, 0, -0.1);
  zones.push([18.1, 17.4, 1], [22.8, 17.4, 1]);

  // --- Tarn terrace ----------------------------------------------------
  zones.push([LAKE.x, LAKE.z, 4], [LAKE.x - 6, LAKE.z, 3.6], [LAKE.x + 6, LAKE.z, 3.6]);
  const bobs = ([[-7.4, 2.95, 0xd8505f, 0.25], [1.4, 2.8, 0x2f8f9c, -0.1]] as const).map(([x, z, c, ry]) => {
    const hut = fishingHut(c);
    place(hut.group, x, z, ry);
    return hut.bob;
  });
  place(igloo(1.35), 12.6, 2.9, -0.2, 2.3);
  place(igloo(1.05), 15.9, 3.1, 0.15, 1.8);
  const colony = ([[9.2, 2.7, 0.3, C.red], [10.1, 3.2, -0.4, 0], [9.9, 2.2, 0.1, 0], [14.2, 4.3, 0.5, C.gold], [-11.5, 2.3, 0.6, 0], [-10.6, 2, 0.1, C.teal]] as const).map(([x, z, ry, scarf], i) => {
    const p = place(penguin(scarf), x, z, ry, 0.7);
    p.scale.setScalar(0.9 + (i % 3) * 0.12);
    return { obj: p, phase: i * 1.3 };
  });
  const skaters = [C.plum, 0, C.teal].map((scarf, i) => {
    const p = penguin(scarf);
    p.scale.setScalar(0.82);
    scene.add(p);
    return { obj: p, phase: (i * Math.PI * 2) / 3 + (i === 1 ? 0.35 : 0) };
  });

  // --- Cave terrace ----------------------------------------------------
  place(iceCave(), 9, -8.7, 0, 4.2).position.y = T2 - 0.05;
  // The shy local lives in the cave.
  const beast = yeti();
  beast.scale.setScalar(0.62);
  scene.add(beast);
  for (const [x, z, c, s] of [[-6.1, -6.2, 0x59d2ff, 1.1], [-2, -6.3, 0xb18cff, 1], [-6, -9.8, 0xb18cff, 0.8], [-1.9, -10.2, 0x59d2ff, 0.85], [3.6, -6.4, 0x59d2ff, 0.7], [14.6, -6.6, 0xb18cff, 0.8]] as const) place(crystals(c, s), x, z, x, 0.9);
  place(snowman(C.green), -12.4, -6, 0.15, 1);

  // --- Ridge and summit --------------------------------------------------
  const spring = hotSpring(SPRING.rx, SPRING.rz);
  place(spring.group, SPRING.x, SPRING.z, 0, 4.2).position.y = SPRING.y;
  smokes.push(...spring.steam);
  place(bench(), -8.4, -15.4, 0.1, 1);
  place(snowman(C.plum, false), -10.4, -15.9, 0.3, 1);
  place(lanternPost(glows), -5.9, -14.9, 0, 0.8);
  place(lanternPost(glows), 8.6, -15.2, 0, 0.8);
  const cairn = summitCairn();
  place(cairn.group, -2, -22.9, 0, 1.6);
  place(summitChest(), 0.4, -22.6, -0.25, 1);
  place(sled(C.green), 6.9, -19.6, 1.2, 0.8);
  place(sled(C.red), 8, -20.1, 0.9, 0.8);
  place(signpost(['TOBOGGAN', 'PISTE']), 3.4, -23, 0, 0.8);

  // --- Chairlift ---------------------------------------------------------
  const wheels: THREE.Object3D[] = [];
  for (const [at, ry, sign] of [[LIFT.base, 0, 'CHAIRLIFT'], [LIFT.top, Math.PI, undefined]] as const) {
    const st = liftStation(sign);
    st.group.position.set(at.x, at.y - 3.3, at.z + (ry ? -2 : 2));
    st.group.rotation.y = ry;
    scene.add(st.group);
    wheels.push(st.wheel);
    zones.push([at.x, st.group.position.z, 3]);
  }
  const cable = new Model();
  for (const s of [-1, 1]) {
    const off = new THREE.Vector3(s * LIFT.gauge, 0, 0);
    cable.add(new THREE.TubeGeometry(new THREE.LineCurve3(LIFT.base.clone().add(off), LIFT.top.clone().add(off)), 24, 0.028, 6), C.iron, { finish: 'metal' });
  }
  scene.add(modelMesh(cable.geometry()));
  for (const u of [0.25, 0.52, 0.78]) {
    const p = LIFT.base.clone().lerp(LIFT.top, u);
    const y = land.at(p.x, p.z);
    const t = liftTower(p.y - y);
    t.position.set(p.x, y, p.z);
    scene.add(t);
    zones.push([p.x, p.z, 1.6]);
  }
  const chairs = Array.from({ length: 12 }, (_, i) => {
    const c = liftChair([C.red, C.blue, C.gold, C.plum][i % 4]);
    scene.add(c);
    return c;
  });
  const seat = liftChair(C.red);
  const toboggan = sled(C.gold);
  seat.visible = toboggan.visible = false;
  scene.add(seat, toboggan);

  // --- Skiers on the piste -------------------------------------------------
  const tow = ropeTow(land);
  scene.add(tow.mesh, ...tow.wheels);
  zones.push([TOW[0][0] - 1, TOW[0][1], 2.2], [TOW[1][0] - 1, TOW[1][1], 2.2]);
  const crew = [[C.red, C.gold], [C.blue, C.orange], [C.plum, C.teal], [C.green, C.red], [C.orange, C.blue]] as const;
  const skiers = crew.map(([jacket, hat], i) => {
    const obj = skier(jacket, hat);
    scene.add(obj);
    return { obj, phase: (i / crew.length) * COURSE.period };
  });

  // --- Forests, rocks and undergrowth ---------------------------------------
  const line: [number, number, number][] = [];
  for (const c of map.cuts) for (let i = 1; i < c.pts.length; i++) {
    const [a, b] = [c.pts[i - 1], c.pts[i]];
    for (let k = 0; k < 4; k++) line.push([a[0] + ((b[0] - a[0]) * k) / 4, a[1] + ((b[1] - a[1]) * k) / 4, a[2] + ((b[2] - a[2]) * k) / 4]);
  }
  /** Could something `h` tall standing here get between the camera and a trail? */
  const hides = (x: number, y: number, z: number, h: number, r: number) => line.some(([px, py, pz]) => pz < z && Math.abs(px - x) < 1.1 + r && y + h * 1.08 + 0.35 > py + (z - pz) * 1.02);
  const fits = (x: number, z: number, h: number, r: number, gap: number): number | null => {
    if (zones.some(([zx, zz, zr]) => Math.hypot(x - zx, z - zz) < zr + r * 0.5)) return null;
    if (lakeEdge(x, z) < 1.1 || COURSE.trail.some(([px, pz]) => Math.hypot(px - x, pz - z) < (x < px ? 3.3 : 2.3))) return null;
    if (line.some(([px, , pz]) => Math.hypot(px - x, pz - z) < gap)) return null;
    const y = land.at(x, z);
    // Nothing takes root on a cliff.
    if (Math.max(Math.abs(land.at(x + 0.5, z) - y), Math.abs(land.at(x, z + 0.5) - y), Math.abs(land.at(x, z - 0.5) - y)) > 0.55) return null;
    return hides(x, y, z, h, r) ? null : y;
  };
  type Spot = { x: number; y: number; z: number; s: number; ry: number };
  const groves: Spot[][] = Array.from({ length: 4 }, () => []);
  const far: Spot[][] = Array.from({ length: 2 }, () => []);
  for (let i = 0; i < 4000 && groves.reduce((n, g) => n + g.length, 0) < 165; i++) {
    const x = (rand() * 2 - 1) * 42;
    const z = -30 + rand() * 74;
    const s = 0.55 + rand() * 0.75;
    const y = fits(x, z, 3.5 * s, 0.9 * s, 1.5 + s);
    if (y === null) continue;
    groves[i % 4].push({ x, y: y - 0.12, z, s, ry: rand() * 6 });
    zones.push([x, z, 1.1 * s + 0.3]);
  }
  for (let i = 0; i < 3000 && far[0].length + far[1].length < 340; i++) {
    const a = rand() * Math.PI * 2;
    const r = 38 + rand() ** 1.4 * 60;
    const [x, z] = [Math.cos(a) * r, Math.sin(a) * r];
    if (z < -60 || (Math.abs(x) < 43 && z < 45 && z > -31)) continue;
    const y = land.at(x, z);
    if (Math.abs(land.at(x + 1, z) - y) > 0.9 || Math.abs(land.at(x, z + 1) - y) > 0.9) continue;
    far[i % 2].push({ x, y: y - 0.2, z, s: 0.8 + rand() * 0.9, ry: rand() * 6 });
  }
  groves.forEach((g, i) => g.length && scene.add(forest(pineGeometry(i * 5 + 1, 'near', 0.8 + i * 0.12, 3.5), g)));
  far.forEach((g, i) => scene.add(forest(pineGeometry(i * 7 + 3, 'far', 1, 3.5), g, false)));

  const rocks: Spot[][] = [[], [], []];
  for (let i = 0; i < 1500 && rocks.reduce((n, g) => n + g.length, 0) < 60; i++) {
    const x = (rand() * 2 - 1) * 32;
    const z = -27 + rand() * 60;
    const s = 0.3 + rand() ** 2 * 0.85;
    const y = fits(x, z, 1.3 * s, s, 1.45 + s);
    if (y === null) continue;
    rocks[i % 3].push({ x, y: y - 0.1 * s, z, s, ry: rand() * 6 });
    zones.push([x, z, s + 0.2]);
  }
  rocks.forEach((g, i) => g.length && scene.add(forest(rockGeometry(i), g)));
  for (const [x, z, s, k] of [[-20, 12.6, 1.3, 0], [14.8, 10.6, 1, 1], [-25.5, -20.2, 1.5, 1], [20.4, -17.6, 1.4, 0]] as const) place(snowRock(s, k), x, z, x, s);
  const small = (geo: THREE.BufferGeometry, n: number, min: number, span: number) => {
    const at: Spot[] = [];
    for (let i = 0; i < n * 20 && at.length < n; i++) {
      const [x, z] = [(rand() * 2 - 1) * 30, -25 + rand() * 56];
      const s = min + rand() * span;
      const y = fits(x, z, 0.6 * s, 0.4 * s, 1.7);
      if (y !== null) at.push({ x, y, z, s, ry: rand() * 6 });
    }
    if (at.length) scene.add(forest(geo, at));
  };
  small(berryGeometry(), 34, 0.8, 0.6);
  small(crystalGeometry(0x59d2ff), 12, 0.35, 0.3);

  // --- Warning flags along both faces -------------------------------------
  const flags = {} as Record<Face, THREE.Object3D>;
  for (const f of ['west', 'east'] as const) {
    const at = [...map.faces[f].spaces].map((id) => {
      const p = spaces[id].pos;
      const [x, z] = [p.x + 1.15, p.z - 0.85];
      return { x, y: Math.max(p.y, land.at(x, z)) - 0.05, z, s: 0.95, ry: 0.15 };
    });
    flags[f] = forest(dangerFlagGeometry(), at);
    flags[f].visible = false;
    scene.add(flags[f]);
  }
  const dot = softDot();
  const avalanche = new Avalanche(land, rand, dot);
  scene.add(avalanche.group);

  // --- Sky -----------------------------------------------------------------
  const clouds = Array.from({ length: 9 }, (_, i) => {
    const c = makeCloud(2.4 + rand() * 2);
    c.position.set(0, i < 5 ? 1 + rand() * 3 : 24 + rand() * 9, i < 5 ? -42 - rand() * 14 : -70 - rand() * 30);
    scene.add(c);
    return { obj: c, x: (rand() * 2 - 1) * 120, speed: 0.4 + rand() * 0.5 };
  });
  const birds = [0, 1, 2].map((i): Flyer => {
    const b = bird([0x2f5fb8, 0xb8433f, 0x2f5fb8][i], [0x1d3f86, 0x7e2a2e, 0x1d3f86][i], Palette.yellow);
    b.group.scale.setScalar(0.55);
    scene.add(b.group);
    return { ...b, cx: [-9, 13, 0][i], cz: [6, -6, -16][i], r: 6 + i * 2, y: [9, 13.5, 17.5][i], speed: [0.34, -0.27, 0.22][i], phase: i * 2 };
  });
  const snow = snowfall(rand, dot);
  scene.add(snow);

  return {
    scene, land, sun, sharedSun, smokes, glows, lights: tree.lights, star: tree.star, chairs, wheels, bobs, skiers, towWheels: tow.wheels, colony, skaters, yeti: beast,
    birds, clouds, snow, banner: cairn.banner, flags, avalanche, seat, sled: toboggan, rider: null,
  };
}

/** Chairs go up the west cable, round the top bullwheel, down the east one and round the bottom. */
const LIFT_LOOP = new Loop(LIFT.base, LIFT.top, LIFT.gauge);

const tmp = new THREE.Vector3();
const spot: CoursePoint = { x: 0, z: 0, dx: 0, dz: 1, turn: 0, tow: 0 };

function updateScenery(a: Live, t: number): void {
  // Our sun shadows wherever the shared one was aimed.
  const focus = a.sharedSun ? a.sharedSun.target.position : tmp.set(0, 0, 0);
  a.sun.target.position.copy(focus);
  a.sun.position.copy(focus).addScaledVector(SUN, 65);
  a.scene.environmentIntensity = 0.36;
  a.land.update(t, focus);
  (a.snow.material as THREE.ShaderMaterial).uniforms.time.value = t;

  for (const s of a.smokes) s.update(t);
  a.glows.forEach((g, i) => (g.material.opacity = 0.42 + Math.sin(t * 9 + i) * 0.05 + Math.sin(t * 13 + i * 2) * 0.03));
  a.lights.forEach((m, i) => (m.material as THREE.MeshStandardMaterial).color.setScalar(0.45 + 0.75 * Math.max(0, Math.sin(t * 2.4 + (i * Math.PI * 2) / 3))));
  a.star.rotation.y = t * 0.6;

  const loop = t * 0.0107;
  a.chairs.forEach((c, i) => {
    c.rotation.set(Math.sin(t * 1.4 + i) * 0.05, LIFT_LOOP.at(loop + i / a.chairs.length, c.position), 0);
  });
  for (const w of a.wheels) w.rotation.y = -t * 0.6;
  a.seat.visible = a.rider?.kind === 'chair';
  a.sled.visible = a.rider?.kind === 'sled';
  if (a.rider) {
    const { obj, kind } = a.rider;
    if (kind === 'chair') {
      a.seat.position.copy(obj.position).add(tmp.set(0, LIFT.drop, 0));
      a.seat.rotation.set(0, Math.PI, 0);
    } else {
      a.sled.position.copy(obj.position).add(tmp.set(0, -0.32, 0));
      a.sled.rotation.y = obj.rotation.y;
    }
  }

  // Skiers drop in from the ridge, link turns down the piste and ride the tow back up.
  for (const w of a.towWheels) w.rotation.y = t * 3.4;
  for (const s of a.skiers) {
    const c = COURSE.at(t + s.phase, spot);
    const y = a.land.at(c.x, c.z);
    const ahead = a.land.at(c.x + c.dx * 0.6, c.z + c.dz * 0.6);
    const carve = 1 - c.tow;
    s.obj.position.set(c.x, y + 0.02, c.z);
    s.obj.rotation.order = 'YXZ';
    // On the rope they stand tall and lean back a touch; on the snow they lean into each turn.
    s.obj.rotation.set(
      Math.atan2(y - ahead, 0.6) * (1 - 0.6 * c.tow) + c.tow * 0.12,
      Math.atan2(c.dx, c.dz) - Math.cos(c.turn) * 0.6 * carve + c.tow * 0.35,
      Math.cos(c.turn) * 0.28 * carve,
    );
  }

  for (const p of a.colony) {
    const { flippers, head } = p.obj.userData as { flippers: THREE.Object3D[]; head: THREE.Object3D };
    const flap = Math.max(0, Math.sin(t * 2 + p.phase)) ** 4;
    for (const f of flippers) f.rotation.z = (f.userData.side as number) * (0.2 + flap * 0.9 * Math.abs(Math.sin(t * 16)));
    p.obj.rotation.z = Math.sin(t * 5 + p.phase) * 0.05;
    head.rotation.y = Math.sin(t * 0.7 + p.phase) * 0.6;
  }
  // Penguins skate rings round the middle of the ice: push, push, glide, flippers out for balance.
  for (const p of a.skaters) {
    const ang = t * 0.62 + p.phase;
    const [x, z] = [RINK.x + Math.cos(ang) * RINK.rx, RINK.z + Math.sin(ang) * RINK.rz];
    const yaw = Math.atan2(-Math.sin(ang) * RINK.rx, Math.cos(ang) * RINK.rz);
    const push = Math.sin(t * 3.2 + p.phase * 2);
    p.obj.rotation.order = 'YXZ';
    p.obj.position.set(x, LAKE.y + 0.02 + Math.abs(push) * 0.03, z);
    p.obj.rotation.set(0.12, yaw + push * 0.18, -0.22 + push * 0.1);
    for (const f of p.obj.userData.flippers as THREE.Object3D[]) {
      const side = f.userData.side as number;
      f.rotation.z = side * (0.85 + push * side * 0.25);
    }
  }
  a.bobs.forEach((b, i) => (b.position.y = 0.05 + Math.max(0, Math.sin(t * 1.3 + i * 2)) ** 8 * -0.05 + Math.sin(t * 3 + i) * 0.01));

  // The yeti shuffles out of the cave, waves, and loses its nerve.
  {
    const k = t % 20;
    const out = THREE.MathUtils.smoothstep(Math.min(k * 0.55, (9 - k) * 0.8), 0, 1);
    // Between visits it waits just inside, in the gloom, rather than vanishing.
    const moving = out > 0.01 && out < 1;
    a.yeti.position.set(9.05, T2 + 0.05 + Math.abs(Math.sin(t * 5)) * 0.06 * (moving ? 1 : 0), -8.7 + out * 2.05);
    const arms = a.yeti.userData.arms as THREE.Object3D[];
    const wave = k > 2.4 && k < 7;
    arms[1].rotation.z = wave ? 2.3 + Math.sin(t * 9) * 0.35 : 0.15;
    arms[0].rotation.z = -0.15;
    a.yeti.rotation.z = Math.sin(t * (moving ? 5 : 1.5)) * (moving ? 0.05 : 0.025);
  }

  a.banner.rotation.y = Math.sin(t * 0.8) * 0.18 - 0.1;
  a.banner.rotation.z = Math.sin(t * 2.3) * 0.03;
  for (const b of a.birds) flyBird(b, t, b.cx, b.cz, b.r, b.y, b.speed, b.phase);
  for (const c of a.clouds) c.obj.position.x = ((c.x + t * c.speed + 150) % 300) - 150;
}

export function frostbitePeak(): BoardDef {
  const map = layout();
  let live: Live;
  const stage: MountainStage = {
    warn(face) {
      live.flags.west.visible = face === 'west';
      live.flags.east.visible = face === 'east';
    },
    flag: (color) => void (live.banner.material as THREE.MeshStandardMaterial).color.setHex(color ?? 0xd22f3a),
    slide: (face, k) => live.avalanche.set(face, k),
    mount: (kind, obj) => void (live.rider = obj ? { kind, obj } : null),
  };
  return {
    id: 'mountain',
    name: 'Frostbite Peak',
    spaces: map.spaces,
    startId: map.startId,
    song: frostbiteTheme,
    sky: [0x4f86dc, 0xffd9c4],
    buildScenery(scene: THREE.Scene, _spaces: Space[]) {
      live = buildScenery(scene, map);
      stage.flag(null);
    },
    // The very first frame can arrive with a clock just below zero.
    updateScenery: (t) => updateScenery(live, Math.max(0, t)),
    overview: { at: new THREE.Vector3(0, 4, 3.2), zoom: 4.35 },
    intro: 'Climb to the summit to empty the chest! Green spaces are ladders and ice slides. Red flags mean an avalanche is on its way.',
    happening: { title: 'Slides and Ladders', description: 'Climb a ladder up the cliff, or slide back down the ice!', style: 'launch' },
    rules: (ctx) => mountainRules(ctx, map, stage),
  };
}

