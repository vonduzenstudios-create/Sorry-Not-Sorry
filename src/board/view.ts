import * as THREE from 'three';
import { cachedModel, Model, modelMesh } from '../render/model';
import { bevelBox, bevelCylinder } from '../render/refine';
import { starShape } from '../render/props';
import type { Space, SpaceType } from './types';

export const SPACE_COLORS: Record<SpaceType, number> = {
  start: 0xfff0d2,
  blue: 0x2f86f5,
  red: 0xf0384f,
  happening: 0x18b877,
  item: 0x9257f0,
  battle: 0xff7d1f,
  villain: 0x43247e,
  shop: 0xffb916,
};

const R = 0.98;
const HEIGHT = 0.25;
/** Emblems sit this far above the enamel. */
const FACE_Y = HEIGHT - 0.012;
const IVORY = 0xfff7e6;

/** Extruded emblem lying face up, its top pointing away from the camera (-z). */
function emblem(m: Model, shape: THREE.Shape, color = IVORY, lift = 0, depth = 0.028): void {
  const geo = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.012, bevelSegments: 3, curveSegments: 20 });
  m.add(geo, color, { at: [0, FACE_Y + lift, 0], rot: [-Math.PI / 2, 0, 0], roughness: 0.3 });
}

const poly = (pts: number[][]) => new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y)));

/** Broad chevron; `up` = 1 climbs, -1 drops. */
function chevron(y: number, up: number, w = 0.33, t = 0.15): THREE.Shape {
  const h = 0.2 * up;
  const pts = [[-w, y - h / 2], [0, y + h / 2], [w, y - h / 2], [w, y - h / 2 + t * up], [0, y + h / 2 + t * up], [-w, y - h / 2 + t * up]];
  return poly(up > 0 ? pts : pts.reverse());
}

const EMBLEMS: Record<SpaceType, (m: Model) => void> = {
  // Gain: two chevrons rising. Loss: two falling.
  blue(m) {
    emblem(m, chevron(0.04, 1));
    emblem(m, chevron(-0.24, 1));
  },
  red(m) {
    emblem(m, chevron(-0.04, -1));
    emblem(m, chevron(0.24, -1));
  },
  // Board event: an eight-pointed spark.
  happening(m) {
    emblem(m, starShape(0.47, 0.42, 8));
    m.add(new THREE.SphereGeometry(0.13, 28, 18), 0xffe45c, { at: [0, FACE_Y + 0.03, 0], scale: [1, 0.4, 1], glow: 0.8 });
  },
  // Item: a ribboned gift.
  item(m) {
    emblem(m, poly([[-0.3, -0.36], [0.3, -0.36], [0.3, 0.06], [-0.3, 0.06]]));
    emblem(m, poly([[-0.35, 0.1], [0.35, 0.1], [0.35, 0.22], [-0.35, 0.22]]));
    m.add(bevelBox(0.1, 0.03, 0.6, 0.012), 0xff5fa8, { at: [0, FACE_Y + 0.048, 0.07], roughness: 0.3 });
    m.pair(new THREE.TorusGeometry(0.085, 0.032, 12, 28), 0xff5fa8, { at: [0.1, FACE_Y + 0.03, -0.31], rot: [-Math.PI / 2, 0, 0.5], scale: [1.25, 0.8, 1], roughness: 0.3 });
  },
  // Battle: two bolts clashing over a spark.
  battle(m) {
    const bolt = [[0.06, 0.42], [-0.13, 0.02], [-0.015, 0.02], [-0.07, -0.42], [0.14, 0.09], [0.02, 0.09]];
    for (const s of [-1, 1]) {
      const turned = bolt.map(([x, y]) => new THREE.Vector2(x * 1.15, y).rotateAround(new THREE.Vector2(), s * 0.42).add(new THREE.Vector2(s * -0.19, 0)));
      emblem(m, new THREE.Shape(turned), s < 0 ? IVORY : 0xffe45c, s < 0 ? 0 : 0.012);
    }
  },
  // The Grudge's scowl: horns, brows, glowing eyes.
  villain(m) {
    for (const s of [-1, 1]) {
      const horn = [[0.17, 0.2], [0.36, 0.46], [0.41, 0.16], [0.3, 0.03]].map(([x, y]) => [x * s, y]);
      emblem(m, poly(s > 0 ? horn.reverse() : horn), 0xffdf9e);
      const eye = [[0.06, -0.02], [0.33, 0.07], [0.28, -0.13], [0.13, -0.16]].map(([x, y]) => [x * s, y]);
      const geo = new THREE.ExtrudeGeometry(poly(s > 0 ? eye.reverse() : eye), { depth: 0.02, bevelSize: 0.008, bevelThickness: 0.008, bevelSegments: 2 });
      m.add(geo, 0xff5a3c, { at: [0, FACE_Y, 0], rot: [-Math.PI / 2, 0, 0], glow: 1.5 });
    }
    emblem(m, poly([[-0.27, -0.42], [-0.18, -0.29], [-0.09, -0.38], [0, -0.28], [0.09, -0.38], [0.18, -0.29], [0.27, -0.42], [0, -0.34]].reverse()), 0xffdf9e);
  },
  // Shop: a striped awning over a doorway.
  shop(m) {
    for (let i = 0; i < 5; i++) {
      const x = -0.36 + i * 0.144;
      const s = new THREE.Shape();
      s.moveTo(x, 0.34);
      s.lineTo(x, 0.02);
      s.absarc(x + 0.072, 0.02, 0.072, Math.PI, Math.PI * 2);
      s.lineTo(x + 0.144, 0.34);
      emblem(m, s, i % 2 ? IVORY : 0xf0384f, i % 2 ? 0 : 0.006);
    }
    const front = poly([[-0.3, -0.4], [0.3, -0.4], [0.3, -0.06], [-0.3, -0.06]]);
    emblem(m, front, IVORY, -0.012);
    emblem(m, poly([[-0.08, -0.4], [0.1, -0.4], [0.1, -0.12], [-0.08, -0.12]]), 0x8a4f2c, 0.02);
  },
  // Start: a planted flag.
  start(m) {
    emblem(m, poly([[-0.25, -0.44], [-0.17, -0.44], [-0.17, 0.44], [-0.25, 0.44]]), 0x8a5a3b);
    const flag = new THREE.Shape();
    flag.moveTo(-0.17, 0.42);
    flag.bezierCurveTo(0.03, 0.52, 0.17, 0.3, 0.38, 0.4);
    flag.lineTo(0.38, 0.0);
    flag.bezierCurveTo(0.17, -0.1, 0.03, 0.12, -0.17, 0.02);
    emblem(m, flag, 0xf0384f);
  },
};

/**
 * A board tile: a six-sided stone plinth, brass collar and glossy enamel
 * top with a raised emblem. Lit studs at the corners show the type from afar.
 */
function tile(type: SpaceType): THREE.BufferGeometry {
  const m = new Model();
  const color = SPACE_COLORS[type];
  const hex = (r0: number, r1: number, h: number, bevel: number) => faceted(bevelCylinder(r0, r1, h, 6, bevel, 3));
  m.add(hex(R * 0.98, R * 1.06, 0.15, 0.03), 0xe6dccb, { at: [0, 0.075, 0], finish: 'stone' });
  m.add(hex(R * 0.95, R * 0.97, 0.07, 0.025), 0xf2bd4a, { at: [0, 0.18, 0], finish: 'metal', roughness: 0.28 });
  const deep = new THREE.Color(color).multiplyScalar(0.72);
  m.add(hex(R * 0.86, R * 0.88, 0.05, 0.02), color, { at: [0, HEIGHT - 0.03, 0], roughness: 0.14, paint: (c, x, _y, z) => void c.lerp(deep, THREE.MathUtils.smoothstep(Math.hypot(x, z), 0.35, 0.85)) });
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    m.add(new THREE.SphereGeometry(0.052, 20, 14), type === 'start' ? 0xffc53d : color, { at: [Math.sin(a) * R * 0.93, 0.205, Math.cos(a) * R * 0.93], scale: [1, 0.75, 1], glow: 0.9, roughness: 0.15 });
  }
  EMBLEMS[type](m);
  return m.geometry();
}

/** Flat-shades the six sides of a low-poly lathe while keeping its bevels. */
function faceted(geo: THREE.BufferGeometry): THREE.BufferGeometry {
  const g = geo.toNonIndexed();
  g.computeVertexNormals();
  return g;
}

const DOT_LIFT = new THREE.Vector3(0, 0.03, 0);

/** Builds the board's tiles and the glowing stepping stones between them. */
export function buildSpaces(spaces: Space[]): THREE.Group {
  const group = new THREE.Group();
  const m = new THREE.Matrix4();
  const instances = (geo: THREE.BufferGeometry, at: THREE.Vector3[], shadow: boolean) => {
    const base = modelMesh(geo);
    const mesh = new THREE.InstancedMesh(geo, base.material, at.length);
    at.forEach((p, i) => mesh.setMatrixAt(i, m.makeTranslation(p.x, p.y, p.z)));
    mesh.castShadow = shadow;
    mesh.receiveShadow = true;
    // Tiles span the whole board, so per-mesh culling never helps.
    mesh.frustumCulled = false;
    group.add(mesh);
  };
  for (const type of Object.keys(SPACE_COLORS) as SpaceType[]) {
    const at = spaces.filter((s) => s.type === type).map((s) => s.pos.clone());
    if (at.length) instances(cachedModel(`tile:${type}`, () => wrap(tile(type))).geometry, at, true);
  }
  const dots: THREE.Vector3[] = [];
  for (const s of spaces) {
    for (const n of s.next) {
      const b = spaces[n].pos;
      const count = Math.max(1, Math.floor(s.pos.distanceTo(b) / 0.8) - 2);
      for (let i = 1; i <= count; i++) dots.push(s.pos.clone().lerp(b, i / (count + 1)).add(DOT_LIFT));
    }
  }
  const stone = cachedModel('tile:dot', () =>
    new Model()
      .add(bevelCylinder(0.15, 0.17, 0.07, 28, 0.025), 0xe6dccb, { finish: 'stone' })
      .add(new THREE.SphereGeometry(0.085, 20, 12), 0xffd98a, { at: [0, 0.035, 0], scale: [1, 0.4, 1], glow: 0.5 }),
  );
  if (dots.length) instances(stone.geometry, dots, false);
  return group;
}

/** Lets ready-made model geometry go through the shared cache. */
function wrap(geo: THREE.BufferGeometry): Model {
  return Object.assign(new Model(), { geometry: () => geo });
}

export const SPACE_TOP = HEIGHT;
