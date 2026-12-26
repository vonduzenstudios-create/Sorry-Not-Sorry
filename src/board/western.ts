import * as THREE from 'three';
import { westernTheme } from '../audio/songs/western';
import { bird, flyBird, seeded, type Bird } from './decor';
import { expressRules, FARE, type Stage } from './gulch/express';
import { chance, Plume, prop, put, strew, type Spot } from './gulch/kit';
import { layTrail, STATIONS, type Trail } from './gulch/layout';
import { crossings, halt, semaphore, signalBox, track, Train, type Roadside } from './gulch/railway';
import { boulder, hoodoo, POND, rockArch, sandstone, Terrain, wall, type Zone } from './gulch/terrain';
import { bank, barn, chapel, depot, generalStore, hotel, livery, outhouse, saloon, sheriff, smithy } from './gulch/town';
import { agave, barrelCactus, bunchgrass, hen, horse, longhorn, prairieDog, pricklyPear, roadrunner, sagebrush, saguaro, snag, tumbleweed, wildflower, type Animal } from './gulch/wildlife';
import {
  bones,
  bootHill,
  campfire,
  corral,
  coveredWagon,
  fence,
  flagpole,
  gateway,
  hitchingRail,
  mine,
  mineCart,
  mineRails,
  pool,
  reeds,
  streetLamp,
  telegraphPole,
  tent,
  trough,
  wantedBoard,
  waterTower,
  well,
  windmill,
} from './gulch/yard';
import type { BoardDef } from './types';

/** Things that move by the clock alone. */
interface Ambient {
  update(t: number): void;
}

/**
 * Dusty Gulch: a frontier town strung along a figure-eight railroad. Main
 * Street and its stores lie north of the Diamond, where the line crosses
 * itself; the mine and the ranch sit inside the two loops of track; canyon
 * walls close in the rest.
 */
function buildGulch(scene: THREE.Scene, trail: Trail): { stage: Stage; ambient: Ambient[] } {
  const rand = seeded(0x60d);
  const ambient: Ambient[] = [];
  const animate = (update: (t: number) => void) => void ambient.push({ update });
  const { spaces } = trail;

  // Footprints: kept level, and clear of scrub.
  const zones: Zone[] = [
    // Main Street stores, and the second row behind the trail.
    [-5, -13.4, 3], [0, -13.6, 3.6], [5.1, -13.8, 2.8], [-13.4, -19, 3.2], [-20.2, -18.4, 2.9], [10.2, -18.6, 2.8], [15.8, -18.4, 3.2], [22.6, -17.8, 3.6],
    [-27.2, -18.6, 3.6], [-35, -12.5, 5.4], [-7.6, -17, 1],
    // Inside the loops.
    [-19, -4.8, 4.8], [-17.6, 4.6, 3.4], [20.2, -4.6, 3.4], [19.2, 4.7, 3.7], [-10.4, 0, 1.9], [9.7, 0, 1.8],
    // Around the edge.
    [-13.4, 18.6, 2.4], [-18.4, 18.4, 1.9], [-23.4, 17.6, 2.4], [34, -8.6, 2.2], [-35.6, 4, 3.6], [-4, 7.6, 1.2], [4.2, 7.8, 1.8], [0, 14.3, 3.3], 
    // The locked gate, and the paddock fences.
    [-27, 0, 1.9], [-7, 18.6, 2.2], [10, 18.6, 2.2], [30.6, -13, 2.2], [32.6, 6.8, 1.6],
  ];
  const land = new Terrain(spaces, zones);
  scene.add(land.mesh);
  const place = <T extends THREE.Object3D>(o: T, x: number, z: number, ry = 0): T => put(scene, o, x, land.height(x, z), z, ry);

  light(scene, land.mesh);

  // Something this tall this far south of a space would stand between it and the camera.
  const hides = (x: number, z: number, h: number) =>
    spaces.reduce((n, s) => {
      const behind = z - s.pos.z;
      return Math.abs(x - s.pos.x) < 1.15 && behind > -0.3 && behind < h * 0.88 + 0.9 ? n + 1.2 - behind * 0.1 : n;
    }, 0);
  const roadside: Roadside = (x, z, h, count) => {
    const found: [number, number][] = [];
    while (found.length < count) {
      let best = -Infinity;
      let pick: [number, number] = [x, z];
      for (const r of [2, 2.3, 2.6, 2.9]) {
        for (let i = 0; i < 36; i++) {
          const a = (i / 36) * Math.PI * 2;
          const at: [number, number] = [x + Math.cos(a) * r, z + Math.sin(a) * r];
          const crowd = found.some(([fx, fz]) => Math.hypot(at[0] - fx, at[1] - fz) < 2.4) ? 5 : 0;
          const score = Math.min(0.1, land.clearance(...at)) - hides(...at, h) - crowd - r * 0.12;
          if (score > best) [best, pick] = [score, at];
        }
      }
      found.push(pick);
      zones.push([...pick, 0.8]);
    }
    return found;
  };

  // --- Railroad -----------------------------------------------------------
  scene.add(track());
  for (const st of STATIONS) scene.add(halt(st));
  const { group: signs, lamps } = crossings(roadside);
  scene.add(signs);
  const train = new Train();
  scene.add(train.group);
  const signals: Stage['signals'] = new Map();
  for (const s of spaces.filter((o) => o.type === 'happening')) {
    const [[x, z]] = roadside(s.pos.x, s.pos.z, 3.2, 1);
    const sig = semaphore();
    place(sig.group, x, z);
    signals.set(s.id, sig);
  }
  place(signalBox(), -10.4, 0);
  place(waterTower(), 9.7, 0, Math.PI);

  // --- Main Street ----------------------------------------------------------
  const doors: THREE.Object3D[] = [];
  place(saloon(doors), 0, -13.6);
  animate((t) => {
    for (const d of doors) d.rotation.y = (d.userData.side as number) * Math.max(0, Math.sin(t * 2.2)) * 0.9 * Math.max(0, Math.sin(t * 0.4));
  });
  place(generalStore(), -5, -13.4);
  place(bank(), 5.05, -13.9);
  place(hotel(), -13.4, -19, 0.06);
  const forge = smithy();
  place(forge.group, -20.2, -18.4, 0.12);
  animate((t) => {
    forge.smoke.update(t);
    forge.glow.material.opacity = 0.6 + Math.sin(t * 7) * 0.15 + Math.sin(t * 17) * 0.08;
  });
  const jail = sheriff();
  place(jail.group, 10.2, -18.6, -0.04);
  animate((t) => void (jail.chair.rotation.x = Math.sin(t * 1.8) * 0.12));
  place(depot(), 15.8, -18.4);
  place(livery(), 22.6, -17.8, -0.12);
  place(outhouse(), -7.6, -17, 0.25);
  const { group: pole, flag } = flagpole();
  place(pole, 7.9, -17.2);
  animate((t) => {
    flag.rotation.y = 0.25 + Math.sin(t * 1.3) * 0.18;
    flag.scale.z = 1 + Math.sin(t * 4.1) * 0.7;
  });
  const lampAt: [number, number, number][] = [[-2.7, -9.6, 0], [2.7, -9.6, Math.PI], [-2.5, 5, 0], [2.5, 5, Math.PI], [-9.4, -15.4, 0], [12.9, -15.6, Math.PI]];
  for (const [i, [x, z, ry]] of lampAt.entries()) {
    const l = streetLamp();
    place(l.group, x, z, ry);
    animate((t) => void (l.glow.material.opacity = 0.72 + Math.sin(t * 9 + i) * 0.07 + Math.sin(t * 13 + i * 2) * 0.05));
  }
  // Far enough south that the sign never covers a space or the head of someone on it.
  place(gateway(), 0, 14.3);
  place(well(), -4, 7.6);
  place(hitchingRail(), 4.1, 7);
  place(trough(), 5.3, 8.3, 0.5);
  place(wantedBoard(), -3.1, 10.6, 0.25);
  const graze = (a: Animal, phase: number) =>
    animate((t) => {
      a.parts.neck.rotation.z = -0.55 * Math.max(0, Math.sin(t * 0.5 + phase)) ** 2;
      a.parts.tail.rotation.x = Math.sin(t * 2.6 + phase) * 0.35;
    });
  const bay = horse(0xa05a2c, 0x33201a, true);
  place(bay.group, 3.9, 8.3, -0.25);
  graze(bay, 0);
  const grey = horse(0xb9b2ba, 0x4a4450, false);
  place(grey.group, 26, -15.4, 2.6);
  graze(grey, 2);
  const hens = [0xf4ead6, 0xc4652c, 0xf4ead6, 0x8a4a2c, 0xe0a050];
  hens.forEach((color, i) => {
    const h = hen(color);
    const [x, z] = [-2.6 + (i % 3) * 0.9, 6 + Math.floor(i / 3) * 1.2];
    scene.add(h.group);
    animate((t) => {
      const k = t * 0.5 + i * 1.7;
      h.group.position.set(x + Math.sin(k) * 0.45, Math.max(0, Math.sin(t * 9 + i * 1.7)) * 0.05, z + Math.sin(k * 0.7) * 0.4);
      h.group.rotation.y = -Math.atan2(Math.cos(k * 0.7) * 0.28, Math.cos(k) * 0.45);
      h.parts.head.rotation.z = Math.sin(t * 3 + i * 1.7) > 0.5 ? -0.9 : 0;
    });
  });

  // --- Mine, in the western loop --------------------------------------------
  place(mine(), -19.2, -4.8, 0.32);
  const cartWay = put(scene, new THREE.Group(), -17.9, 0, -2.75, 0.32 - Math.PI / 2);
  cartWay.add(mineRails());
  const cart = mineCart();
  cartWay.add(cart);
  animate((t) => void (cart.position.x = Math.max(-1, Math.min(1, Math.sin(t * 0.35) * 1.6)) * 1.2 - 0.3));
  for (const [x, z, r, h, seed] of [[-18.9, 4.4, 0.85, 3.5, 1], [-16.6, 5.6, 0.62, 2.5, 4], [-17, 3.1, 0.5, 1.9, 7]] as const) place(sandstone(`hoodoo:${seed}`, (k) => hoodoo(k, r, h, seed)), x, z, seed);

  // --- Ranch, in the eastern loop -------------------------------------------
  // Kept low so the depot platform behind it stays in view.
  place(barn(), 20.2, -4.6).scale.setScalar(0.74);
  place(corral(3.2), 19.2, 4.7, 0.2);
  const herd: [number, number][] = [[0xa24f26, 1], [0x5a3a30, 7], [0xc07a3a, 13]];
  herd.forEach(([coat, seed], i) => {
    const c = longhorn(coat, seed);
    c.group.scale.setScalar(0.88);
    scene.add(c.group);
    animate((t) => {
      // The herd ambles round the corral nose to tail, evenly spaced, so they never walk backwards or through each other.
      const phase = i * 2.1;
      const ang = (i * Math.PI * 2) / herd.length + t * 0.06;
      c.group.position.set(19.2 + Math.cos(ang) * 1.75, 0, 4.7 + Math.sin(ang) * 1.75);
      c.group.rotation.y = -ang - Math.PI / 2;
      c.parts.head.rotation.z = -Math.max(0, Math.sin(t * 0.6 + phase)) * 0.75;
      c.parts.tail.rotation.x = Math.sin(t * 2.5 + phase) * 0.35;
    });
  });
  const mill = windmill();
  place(mill.group, 34, -8.6, -0.35);
  animate((t) => void (mill.wheel.rotation.z = t * 1.5));
  scene.add(pool());
  put(scene, reeds(), POND.x, 0, POND.z);
  place(trough(), 32.6, -5.4, 0.4);

  // --- Prospectors' camp, by the south-west station --------------------------
  place(tent(), -13.4, 18.6, 0.35);
  place(coveredWagon(), -23.4, 17.6, 1.1);
  const fire = campfire();
  place(fire.group, -18.4, 18.2);
  animate((t) => {
    fire.smoke.update(t);
    fire.flame.scale.set(1, 0.85 + Math.sin(t * 14) * 0.12 + Math.sin(t * 23) * 0.06, 1);
    fire.flame.rotation.y = Math.sin(t * 3) * 0.4;
    fire.glow.material.opacity = 0.55 + Math.sin(t * 11) * 0.12;
  });

  // --- Chapel and Boot Hill --------------------------------------------------
  const church = chapel();
  place(church.group, -27.2, -18.8, 0.2);
  animate((t) => void (church.bell.rotation.x = Math.sin(t * 2.4) * 0.35 * Math.max(0, Math.sin(t * 0.21))));
  place(bootHill(), -35, -12.5, 0.3);

  // --- Canyon ------------------------------------------------------------------
  const cliff = (seed: number) => sandstone(`wall:${seed}`, (k) => wall(k, 26, [10, 12, 9][seed], seed * 5 + 1));
  for (const [seed, x, z, ry] of [[0, -31, -28, 0.12], [1, -7, -27.5, -0.03], [2, 17, -27.5, 0.03], [0, 40, -25, -0.35], [1, -44.5, -8, 1.45], [2, -44, 16, 1.7], [2, 45, -4, -1.5], [0, 45.5, 20, -1.72]] as const) put(scene, cliff(seed), x, 0, z, ry);
  place(sandstone('arch', rockArch), -35.6, 4, 1.15);
  place(bones(), -33.6, 13, 0.9);

  // Telegraph line along the foot of the north wall.
  const wires: THREE.Vector3[][] = [[], []];
  const polesAt = Array.from({ length: 9 }, (_, i) => new THREE.Vector3(-36 + i * 9, 0, -23.4));
  for (const p of polesAt) place(telegraphPole(), p.x, p.z, Math.PI / 2);
  for (const [w, off] of [[0, -0.5], [1, 0.5]] as const) {
    for (let i = 0; i < polesAt.length - 1; i++) for (let j = 0; j <= 8; j++) wires[w].push(new THREE.Vector3(polesAt[i].x + (j / 8) * 9, 4.15 - Math.sin((j / 8) * Math.PI) * 0.4, -23.4 + off));
    scene.add(prop(`gulch:wire:${w}`, (k) => void k.tube(wires[w].map((p) => [p.x, p.y, p.z]), 0.018, 0x3a3038, { seg: 140, sides: 4 })));
  }
  for (const [x, z, ry, len] of [[-7, 18.6, 0.05, 4.5], [10, 18.6, -0.05, 4.5], [30.6, -13, -0.9, 4.5], [32.6, 6.8, 1.2, 3]]) place(fence(len), x, z, ry);

  // --- Scrub --------------------------------------------------------------------
  /** Random open spots, at least `room` from anything built and from each other. */
  const grown: Zone[] = [];
  const sow = (n: number, room: number, apart: number, scale: [number, number], ok: (x: number, z: number) => boolean = () => true): Spot[] => {
    const out: Spot[] = [];
    for (let tries = 0; out.length < n && tries < n * 60; tries++) {
      const [x, z] = [(rand() * 2 - 1) * 39, -24 + rand() * 47];
      if (land.clearance(x, z) < room || !ok(x, z) || grown.some(([gx, gz, r]) => Math.hypot(x - gx, z - gz) < r + apart)) continue;
      grown.push([x, z, apart]);
      out.push({ x, y: land.height(x, z) - 0.03, z, s: scale[0] + rand() * (scale[1] - scale[0]), ry: rand() * 6.28 });
    }
    return out;
  };
  // Nothing tall between the trail and the camera.
  const back = (_x: number, z: number) => z < -9 || (z < 6 && Math.abs(_x) > 30);
  for (const kind of [0, 1, 2]) scene.add(strew(`gulch:saguaro:${kind}`, saguaro(kind), sow([9, 9, 6][kind], 0.7, 0.9, [0.75, 1.1], back)));
  scene.add(strew('gulch:barrelcactus', barrelCactus, sow(20, 0.3, 0.45, [0.6, 1.15])));
  scene.add(strew('gulch:pricklypear', pricklyPear, sow(18, 0.55, 0.65, [0.7, 1.1])));
  scene.add(strew('gulch:agave', agave, sow(18, 0.45, 0.55, [0.65, 1.05])));
  for (const seed of [1, 2, 3]) scene.add(strew(`gulch:boulder:${seed}`, (k) => boulder(k, seed), sow(16, 0.45, 0.5, [0.55, 1.7])));
  scene.add(strew('gulch:sage', sagebrush, sow(70, 0.2, 0.3, [0.7, 1.35])));
  scene.add(strew('gulch:grass', bunchgrass, sow(170, 0, 0.12, [0.7, 1.3])));
  for (const [i, color] of [0xf0567a, 0xffb82e, 0x8a6ae0].entries()) scene.add(strew(`gulch:flower:${i}`, wildflower(color), sow(45, 0, 0.08, [0.8, 1.4]), false));
  for (const [x, z, ry] of [[-32, -4.6, 1], [31.2, -18.6, 3], [36, 14, 2]]) place(snag(), x, z, ry);
  const pebbles: Spot[] = Array.from({ length: 520 }, (_, i) => {
    const [x, z] = [(chance(i * 2 + 5) * 2 - 1) * 40, -24 + chance(i * 2 + 6) * 47];
    return { x, y: land.height(x, z), z, s: 0.5 + chance(i + 4000) * 1.1, ry: i };
  }).filter((p) => land.clearance(p.x, p.z) > -0.35);
  scene.add(strew('gulch:pebble', (k) => void k.add(new THREE.DodecahedronGeometry(0.1, 0), 0xb0643c, { finish: 'stone', scale: [1.2, 0.7, 1] }), pebbles, false));

  // --- Wild things ----------------------------------------------------------------
  for (const [i, [x, z]] of ([[7.2, 19.6], [9.2, 21], [-5.6, 20.2], [-7.4, 21.4], [30.6, 13.8], [-31.6, -1.4]] as const).entries()) {
    const d = prairieDog();
    place(d.group, x, z);
    animate((t) => {
      const k = (t * 0.25 + i * 1.7) % 4;
      const up = k < 2 ? Math.min(1, k * 4, (2 - k) * 4) : 0;
      d.body.position.y = -0.62 + up * 0.68;
      d.body.rotation.y = Math.sin(t * 1.5 + i) * 0.8;
      d.body.visible = up > 0.05;
    });
  }
  const runner = roadrunner();
  scene.add(runner.group);
  animate((t) => {
    const cycle = (t + 6) % 18;
    runner.group.visible = cycle < 6;
    const x = -44 + cycle * 15;
    runner.group.position.set(x, land.height(x, 18.9) + Math.abs(Math.sin(t * 22)) * 0.08, 18.9);
    runner.parts.leg0.rotation.z = Math.sin(t * 30) * 0.9;
    runner.parts.leg1.rotation.z = -runner.parts.leg0.rotation.z;
  });
  const weeds = [-3.6, -15.8, 11.6, 21.4].map((z, i) => {
    const w = prop('gulch:tumbleweed', tumbleweed);
    scene.add(w);
    return { w, z, off: i * 27 };
  });
  animate((t) => {
    for (const { w, z, off } of weeds) {
      const x = ((t * 3 + off) % 100) - 50;
      w.position.set(x, land.height(x, z) + 0.5 + Math.abs(Math.sin(t * 4 + off)) * 0.6, z);
      w.rotation.set(0.3, 0, -t * 6);
    }
  });
  const buzzards = [[-24, -17, 7, 6.5], [14, -20, 9, 7.5], [33, 6, 5, 6]].map(([cx, cz, r, y], i) => {
    const b: Bird = bird(0x3a2a30, 0x4a363a, 0xe8a05a);
    b.group.scale.setScalar(0.62);
    scene.add(b.group);
    return { b, cx, cz, r, y, speed: [-0.25, 0.3, 0.22][i], phase: i * 2 };
  });
  animate((t) => {
    for (const v of buzzards) flyBird(v.b, t, v.cx, v.cz, v.r, v.y, v.speed, v.phase);
  });
  // A dust devil wandering the edge of town.
  const devil = [0, 1, 2, 3].map((i) => {
    const p = new Plume({ count: 9, size: 0.5 + i * 0.3, rise: 1.2 + i * 0.5, rate: 0.6, color: 0xe0b07a, drift: [0.4, 0, 0.2], opacity: 0.38 });
    scene.add(p.group);
    return p;
  });
  animate((t) => {
    const [x, z] = [Math.sin(t * 0.05) * 30, -21.6 + Math.sin(t * 0.17)];
    devil.forEach((p, i) => {
      p.group.position.set(x + Math.sin(t * 5 + i * 1.6) * 0.22 * (i + 1), i * 0.75, z + Math.cos(t * 5 + i * 1.6) * 0.22 * (i + 1));
      p.update(t + i * 0.3);
    });
  });

  return { stage: { train, lamps, signals }, ambient };
}

/** Low golden sun, violet bounce from the canyon and a dusty distance. */
function light(scene: THREE.Scene, ground: THREE.Mesh): void {
  scene.fog = new THREE.Fog(0xf0b98a, 75, 210);
  const bounce = new THREE.DirectionalLight(0xff9a62, 0.5);
  bounce.position.set(-30, 12, -14);
  scene.add(bounce);
  const sun = scene.children.find((o): o is THREE.DirectionalLight => o instanceof THREE.DirectionalLight && o.castShadow);
  if (!sun) return;
  sun.color.set(0xffdfb0);
  sun.shadow.bias = -0.00012;
  const cam = sun.shadow.camera;
  // Shadows cover whatever the camera sees: tight and crisp up close, wide on the overview.
  ground.onBeforeRender = (_r, _s, view) => {
    const half = THREE.MathUtils.clamp(view.position.y * 0.95, 15, 46);
    if (Math.abs(cam.right - half) < 0.4) return;
    Object.assign(cam, { left: -half, right: half, top: half, bottom: -half, near: -60, far: 90 });
    cam.updateProjectionMatrix();
  };
}

export function dustyGulch(): BoardDef {
  const trail = layTrail();
  let gulch: ReturnType<typeof buildGulch>;
  return {
    id: 'western',
    name: 'Dusty Gulch',
    spaces: trail.spaces,
    startId: trail.id.start,
    song: westernTheme,
    sky: [0x4aa0e0, 0xffc894],
    overview: { at: new THREE.Vector3(0, 0, 0), zoom: 2.9 },
    intro: `The Gulch Express runs every round. Buy a ride at a station for ${FARE} coins, and don't get caught on the crossings!`,
    buildScenery: (scene) => void (gulch = buildGulch(scene, trail)),
    updateScenery: (t) => gulch.ambient.forEach((a) => a.update(t)),
    rules: (ctx) => expressRules(ctx, trail, gulch.stage),
    happening: {
      title: 'Signal lever!',
      description: 'Throw it and send the Express on its way!',
      style: 'launch',
    },
  };
}
