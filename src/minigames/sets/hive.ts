import * as THREE from 'three';
import { cachedModel, Model } from '../../render/model';
import { ball, blend, ellipsoid, limb, ripple, type Sdf, type V3 } from '../../render/sculpt';
import { starShape } from '../../render/props';
import { blossom, Motes, plate, repeat, sea, seeded, stage, type Liquid, type Placement } from './stagecraft';

/* Hex Hop: glazed wax caps floating in the heart of a giant beehive. */

const WAX = 0xc4761a;
export const HONEY_Y = -6.5;

const hex = (r: number): [number, number][] => Array.from({ length: 6 }, (_, i) => [Math.sin((i / 6) * Math.PI * 2) * r, Math.cos((i / 6) * Math.PI * 2) * r]);
const FLAT: V3 = [-Math.PI / 2, 0, 0];

/** Hexagonal rim: a hex with a smaller hex cut out. */
function hexRing(outer: number, inner: number, h: number, bevel: number): THREE.BufferGeometry {
  const s = new THREE.Shape(hex(outer).map(([x, y]) => new THREE.Vector2(x, y)));
  s.holes.push(new THREE.Path(hex(inner).map(([x, y]) => new THREE.Vector2(x, y))));
  return new THREE.ExtrudeGeometry(s, { depth: h, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 3 }).translate(0, 0, -h / 2);
}

/** Wax cup under every tile, with honey hanging off its belly. */
export function waxCup(r: number): THREE.Mesh {
  return cachedModel(`hive:cup:${r}`, () => {
    const m = new Model();
    const dark = new THREE.Color(0xa85a12);
    m.add(plate(hex(r * 0.9), 0.36, 0.06), WAX, { at: [0, -0.06, 0], rot: FLAT, finish: 'plaster', roughness: 0.45 });
    m.add(hexRing(r * 0.95, r * 0.85, 0.3, 0.035), 0xd98c1c, { at: [0, 0.055, 0], rot: FLAT, finish: 'plaster', roughness: 0.4 });
    const drips: Sdf[] = [[0, 0, 1.15], [0.5, 0.25, 0.7], [-0.45, 0.35, 0.85], [0.15, -0.55, 0.6], [-0.4, -0.4, 0.5]].map(([x, z, l]) => blend(0.06, limb([x, -0.1, z], [x, -0.25 - l * 0.7, z], 0.13, 0.05), ball(x, -0.28 - l * 0.72, z, 0.085)));
    m.sculpt(blend(0.22, ellipsoid([0, -0.2, 0], [r * 0.72, 0.2, r * 0.72]), ...drips), 0xffa11c, { cell: 0.06, min: [-1, -1.3, -1], max: [1, 0.05, 1], roughness: 0.1, glow: 0.16, paint: (c, _x, y) => void c.lerp(dark, THREE.MathUtils.smoothstep(-y, 0.25, 1.2) * 0.5) });
    return m;
  });
}

/** Colored glaze with its own raised emblem, so tiles read by shape as well as color. */
export function glaze(r: number, color: number, emblem: number): THREE.Mesh {
  return cachedModel(`hive:glaze:${r}:${color}`, () => {
    const m = new Model();
    const edge = new THREE.Color(color).multiplyScalar(0.62);
    m.add(plate(hex(r * 0.8), 0.1, 0.05), color, { at: [0, 0.165, 0], rot: FLAT, roughness: 0.16, paint: (c, x, y) => void c.lerp(edge, THREE.MathUtils.smoothstep(Math.hypot(x, y) / r, 0.5, 0.85)) });
    const ink = { roughness: 0.3, glow: 0.12 } as const;
    const pale = new THREE.Color(color).lerp(new THREE.Color(0xffffff), 0.78).getHex();
    const y = 0.285;
    if (emblem === 0) {
      // Mint: a sprig of three leaves.
      for (const [a, s] of [[0, 1], [2.1, 0.8], [-2.1, 0.8]]) m.add(new THREE.SphereGeometry(0.3, 20, 10).scale(0.6, 0.14, 1.15), pale, { ...ink, at: [Math.sin(a) * 0.34 * s, y, -Math.cos(a) * 0.34 * s], rot: [0, -a, 0], scale: s });
    } else if (emblem === 1) {
      // Peach: the fruit, its crease and a leaf.
      m.add(new THREE.SphereGeometry(0.42, 28, 12).scale(1, 0.16, 0.95), pale, { ...ink, at: [0, y, 0.08] });
      m.add(new THREE.TorusGeometry(0.34, 0.022, 6, 20, 1.5), color, { at: [-0.24, y + 0.045, 0.08], rot: [-Math.PI / 2, 0, -0.75] });
      m.add(new THREE.SphereGeometry(0.17, 16, 8).scale(1, 0.18, 0.5), pale, { ...ink, at: [0.17, y, -0.35], rot: [0, 0.6, 0] });
    } else if (emblem === 2) {
      // Lavender: a five-petalled bloom.
      blossom(m, [0, y, 0], 0.4, pale, 0xffd24a);
    } else {
      // Butter: a sunburst.
      const s = starShape(0.56, 0.62, 9);
      m.add(new THREE.ExtrudeGeometry(s, { depth: 0.03, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 2 }), pale, { ...ink, at: [0, y - 0.03, 0], rot: FLAT });
      m.add(new THREE.SphereGeometry(0.2, 20, 10).scale(1, 0.2, 1), color, { at: [0, y + 0.03, 0], roughness: 0.2 });
    }
    return m;
  });
}

/** One comb cell of the hive wall; `full` ones brim with honey, others are capped. */
function cell(r: number, kind: number): THREE.Mesh {
  return cachedModel(`hive:cell:${r}:${kind}`, () => {
    const m = new Model();
    const low = new THREE.Color(0x8a3f0a);
    const paint = (c: THREE.Color, _x: number, _y: number, z: number) => void c.lerp(low, THREE.MathUtils.smoothstep(-z, -5.5, 4.5) * 0.85);
    m.add(plate(hex(r * 0.93), 12, 0.05), WAX, { at: [0, -6.35, 0], rot: FLAT, finish: 'plaster', roughness: 0.55, paint });
    m.add(hexRing(r * 0.95, r * 0.76, 0.5, 0.05), 0xdb8f24, { at: [0, -0.3, 0], rot: FLAT, finish: 'plaster', roughness: 0.45 });
    if (kind === 0) m.add(plate(hex(r * 0.78), 0.05, 0.02), 0xe06c02, { at: [0, -0.22, 0], rot: FLAT, roughness: 0.05, glow: 0.12 });
    else if (kind === 1) m.add(new THREE.SphereGeometry(r * 0.78, 24, 10, 0, 6.2832, 0, Math.PI / 2).scale(1, 0.24, 1), 0xe0a045, { at: [0, -0.3, 0], finish: 'plaster', roughness: 0.6 });
    else m.add(plate(hex(r * 0.78), 0.05, 0.02), 0x7a3408, { at: [0, -0.33, 0], rot: FLAT, roughness: 0.8 });
    return m;
  });
}

function beeBody(): THREE.Mesh {
  return cachedModel('hive:bee', () => {
    const m = new Model();
    const dark = new THREE.Color(0x3a2216);
    const cream = new THREE.Color(0xfff0c8);
    const f = blend(0.12, ellipsoid([0, 0, -0.35], [0.5, 0.46, 0.68]), ellipsoid([0, 0.08, 0.42], [0.42, 0.4, 0.38]), limb([0, -0.05, -0.9], [0, -0.08, -1.2], 0.12, 0.02));
    m.sculpt(ripple(f, (x, y, z) => 0.012 * Math.sin(x * 40) * Math.sin(y * 40) * Math.sin(z * 40)), 0xffbf1f, {
      cell: 0.055, min: [-0.6, -0.55, -1.25], max: [0.6, 0.6, 0.85], finish: 'fur',
      paint: (c, _x, y, z) => {
        if (z < 0.02) c.lerp(dark, THREE.MathUtils.smoothstep(Math.sin(z * 11 + 0.6), 0.0, 0.25));
        else if (z < 0.24) c.lerp(cream, 0.85);
        else c.lerp(cream, THREE.MathUtils.smoothstep(-y, -0.05, 0.15) * 0.6);
      },
    });
    m.pair(new THREE.SphereGeometry(0.1, 18, 14), 0x1d1420, { at: [0.2, 0.14, 0.72], scale: [0.8, 1.25, 0.6], roughness: 0.08 });
    m.pair(new THREE.SphereGeometry(0.03, 8, 6), 0xffffff, { at: [0.225, 0.2, 0.78], glow: 0.5 });
    m.pair(new THREE.SphereGeometry(0.075, 12, 8), 0xff8a5a, { at: [0.31, 0, 0.66], scale: [1, 0.7, 0.4] });
    const feeler = new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0.05, 0.2, 0.06), new THREE.Vector3(0.16, 0.3, 0.2)]), 10, 0.022, 7);
    m.add(feeler, 0x3a2216, { at: [0.13, 0.42, 0.5] });
    m.add(feeler, 0x3a2216, { at: [-0.13, 0.42, 0.5], rot: [0, -1.1, 0] });
    m.add(new THREE.SphereGeometry(0.055, 12, 8), 0xff8a2a, { at: [0.29, 0.72, 0.7] });
    for (const s of [-1, 1]) for (let i = 0; i < 3; i++) m.add(new THREE.CapsuleGeometry(0.035, 0.2, 4, 8), 0x3a2216, { at: [s * 0.24, -0.42, 0.25 - i * 0.25], rot: [0.3, 0, s * 0.35] });
    // A little pail of honey, always.
    m.add(new THREE.CylinderGeometry(0.17, 0.13, 0.24, 24), 0xd84f3a, { at: [0, -0.68, 0.05], roughness: 0.3 });
    m.add(new THREE.CylinderGeometry(0.15, 0.15, 0.03, 24), 0xffa81c, { at: [0, -0.56, 0.05], roughness: 0.05, glow: 0.3 });
    return m;
  });
}

function beeWing(): THREE.Mesh {
  return cachedModel('hive:wing', () => new Model().add(new THREE.SphereGeometry(0.5, 20, 10).scale(1, 0.03, 0.5), 0xe8f6ff, { at: [0.5, 0, 0], roughness: 0.1, glow: 0.25 }).add(new THREE.SphereGeometry(0.34, 18, 8).scale(1, 0.03, 0.5), 0xcfeaff, { at: [0.34, -0.01, -0.3], rot: [0, 0.5, 0], roughness: 0.1, glow: 0.25 }));
}

/** Wooden dipper, glazed in honey, stuck in the comb. */
function dipper(): THREE.Mesh {
  return cachedModel('hive:dipper', () => {
    const m = new Model();
    m.add(new THREE.CylinderGeometry(0.16, 0.2, 7, 20), 0xa8662e, { at: [0, 3.6, 0], finish: 'wood' });
    m.add(new THREE.SphereGeometry(0.34, 24, 16), 0xb87534, { at: [0, 7.1, 0], finish: 'wood' });
    for (let i = 0; i < 6; i++) m.add(new THREE.CylinderGeometry(0.75 - Math.abs(i - 2.5) * 0.12, 0.75 - Math.abs(i - 2.5) * 0.12, 0.2, 32), 0xb87534, { at: [0, i * 0.3 - 0.7, 0], finish: 'wood' });
    m.sculpt(blend(0.2, ellipsoid([0, 0.5, 0], [0.5, 0.5, 0.5]), limb([0.45, 0.3, 0.2], [0.62, -1, 0.3], 0.14, 0.06), limb([-0.4, 0.3, 0.3], [-0.6, -0.7, 0.42], 0.13, 0.06)), 0xffa11c, { cell: 0.07, min: [-0.9, -1.2, -0.7], max: [0.9, 1.1, 0.8], roughness: 0.06, glow: 0.2 });
    return m;
  });
}

function wildflower(color: number): THREE.Mesh {
  return cachedModel(`hive:flower:${color}`, () => {
    const m = new Model();
    m.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new THREE.Vector3(0, -1, 0), new THREE.Vector3(0.2, 0.6, 0.1), new THREE.Vector3(0, 1.9, 0.3)]), 14, 0.09, 9), 0x4f9a35, { finish: 'foliage' });
    const deep = new THREE.Color(color).multiplyScalar(0.55);
    for (const [n, r, y, s] of [[9, 0.75, 1.9, 1], [7, 0.45, 2.02, 0.75]]) {
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2 + y;
        m.add(new THREE.SphereGeometry(0.5, 14, 8).scale(1, 0.12, 0.5), color, { at: [Math.cos(a) * r, y, 0.3 + Math.sin(a) * r], rot: [0, -a, 0.28], scale: s, roughness: 0.5, paint: (c, x) => void c.lerp(deep, THREE.MathUtils.smoothstep(-x, -0.1, 0.45)) });
      }
    }
    m.add(new THREE.SphereGeometry(0.34, 24, 14).scale(1, 0.6, 1), 0xffb01e, { at: [0, 2.08, 0.3], finish: 'fur' });
    m.pair(new THREE.SphereGeometry(0.5, 14, 8).scale(1, 0.1, 0.42), 0x5dae3c, { at: [0.55, 0.3, 0.1], rot: [0, 0.3, 0.5], finish: 'foliage' });
    return m;
  });
}

export interface Hive {
  tick(t: number): void;
}

export function buildHive(scene: THREE.Scene, tile: number): Hive {
  stage(scene, { sky: [0xa06a40, 0xf5d6a8], clouds: 0, sun: [7, 15, 5], sunColor: 0xffe2b0, sunPower: 3.1, fill: [0xfff0d8, 0xb06a3c, 0.55], reach: 19, haze: [30, 62, 0xc9731f] });
  const honey: Liquid = sea(120, HONEY_Y, { kind: 'syrup', deep: 0x8a3400, shallow: 0xd87404, crest: 0xffb52e, scale: 0.28, speed: 0.22, wave: 0.55, glow: 0.06, roughness: 0.1 });
  scene.add(honey);

  // Comb terraces climb away from the playfield on the same lattice as the tiles.
  const rand = seeded(21);
  const walls: Placement[][] = [[], [], []];
  const wall = tile * 1.12;
  for (let q = -16; q <= 16; q++) {
    for (let r = -14; r <= 12; r++) {
      const x = wall * Math.sqrt(3) * (q + r / 2);
      const z = wall * 1.5 * r;
      const d = Math.hypot(x, z * 1.05);
      const a = Math.atan2(z, x);
      const edge = 10.6 + Math.sin(a * 3 + 1) * 0.9 + Math.sin(a * 5) * 0.5;
      const pick = rand();
      const lift = rand();
      if (d < edge || d > 27 || Math.abs(x) > 24) continue;
      // Low in front of the camera, high behind.
      const top = HONEY_Y + 0.5 + (d - edge) * (z > 4 ? 0.28 : 0.62) + lift * 1.3;
      walls[pick < 0.45 ? 0 : pick < 0.78 ? 1 : 2].push({ at: [x, Math.min(top, z > 4 ? -2.5 : 5), z], scale: 1 });
    }
  }
  walls.forEach((w, k) => scene.add(repeat(cell(wall, k), w)));

  const add = (m: THREE.Object3D, at: V3, rot: V3, s: number) => {
    m.position.set(...at);
    m.rotation.set(...rot);
    m.scale.setScalar(s);
    scene.add(m);
  };
  add(dipper(), [-11.5, -3.6, -6.5], [0.25, 0, 0.5], 1.15);
  add(dipper(), [13, -4.5, 3.5], [-0.35, 0.4, -0.55], 0.9);
  add(wildflower(0xff5c8a), [11.8, -3.4, -6.4], [0.35, -0.3, -0.12], 1.35);
  add(wildflower(0x8a5cff), [14.2, -3, -3.4], [0.3, 0.6, -0.2], 1.05);
  add(wildflower(0xff5c8a), [-14.2, -3.6, 1.2], [0.3, 0.3, 0.25], 1.1);
  add(wildflower(0xffffff), [-11.9, -4.8, 4.2], [0.3, 0, 0.2], 1);
  add(wildflower(0x8a5cff), [6.2, -2.2, -11.2], [0.4, 0, 0], 1.15);
  add(wildflower(0xffffff), [-6.8, -2.4, -11.4], [0.4, 0.8, 0], 1.25);

  const bees = Array.from({ length: 5 }, () => {
    const g = new THREE.Group();
    const wings = [1, -1].map((s) => {
      const w = beeWing();
      w.castShadow = false;
      const pivot = new THREE.Group();
      pivot.position.set(s * 0.18, 0.42, 0.12);
      pivot.scale.x = s;
      pivot.add(w);
      g.add(pivot);
      return pivot;
    });
    g.add(beeBody());
    scene.add(g);
    return { g, wings };
  });
  const pollen = new Motes(70, [26, 9, 22], [0, 0, -1], 0.35, 0.055, 0xffe08a, 1.6);
  scene.add(pollen);

  return {
    tick(t) {
      honey.tick(t);
      pollen.tick(t);
      bees.forEach((b, i) => {
        // Patrol the far side, clear of the tiles.
        const sway = t * (0.3 + i * 0.04) + i * 1.9;
        const a = -Math.PI / 2 + Math.sin(sway) * 1.9;
        const r = 11 + (i % 3) * 1.1;
        b.g.position.set(Math.cos(a) * r, -0.6 + (i % 3) * 0.9 + Math.sin(t * 2.2 + i) * 0.35, Math.sin(a) * r * 0.82 - 0.8);
        b.g.rotation.set(0.12, -a + (Math.cos(sway) > 0 ? 0 : Math.PI), Math.sin(t * 1.7 + i) * 0.15);
        b.g.scale.setScalar(0.95);
        for (const w of b.wings) w.rotation.z = (0.35 + Math.sin(t * 55 + i) * 0.55) * w.scale.x;
      });
    },
  };
}
