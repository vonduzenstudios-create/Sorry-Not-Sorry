import * as THREE from 'three';
import { cachedModel, Model } from './model';
import { bevelBox, bevelCylinder } from './refine';
import { ball, blend, ellipsoid, overlap, ripple, type Sdf } from './sculpt';
import { toonMesh } from './toon';

/** Star outline with `size` as the outer radius. */
export function starShape(size: number, inner = 0.5, points = 5): THREE.Shape {
  return new THREE.Shape(
    Array.from({ length: points * 2 }, (_, i) => {
      const r = i % 2 ? size * inner : size;
      const a = (i / (points * 2)) * Math.PI * 2;
      return new THREE.Vector2(Math.sin(a) * r, Math.cos(a) * r);
    }),
  );
}

/** A star cut like a gem: every arm is a pair of facets rising to a ridge, front and back. */
function starGem(size: number, depth: number): THREE.BufferGeometry {
  const pts = starShape(size, 0.52).getPoints();
  const pos: number[] = [];
  for (const s of [1, -1]) {
    for (let i = 0; i < 10; i++) {
      const a = pts[i];
      const b = pts[(i + 1) % 10];
      const tri = [[0, 0, depth * s], [a.x, a.y, 0], [b.x, b.y, 0]];
      if (s > 0) tri.reverse();
      pos.push(...tri.flat());
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
  geo.computeVertexNormals();
  return geo;
}

const GOLD = 0xffc53d;

/** The prize: a faceted amber star gem in a gold setting. */
export function makeStar(size = 1, color = 0xffb42a): THREE.Mesh {
  return cachedModel(`star:${size}:${color}`, () => {
    const m = new Model();
    const warm = new THREE.Color(0xff7a2f);
    m.add(starGem(size * 0.86, size * 0.3), color, { roughness: 0.08, metalness: 0.1, glow: 0.42, paint: (c, x, y) => void c.lerp(warm, THREE.MathUtils.smoothstep(Math.hypot(x, y) / size, 0.3, 1) * 0.55) });
    // Raised frame: a star with a smaller star cut out of it.
    const frame = starShape(size * 1.02, 0.55);
    frame.holes.push(starShape(size * 0.79, 0.53));
    const geo = new THREE.ExtrudeGeometry(frame, { depth: size * 0.1, bevelEnabled: true, bevelSize: size * 0.035, bevelThickness: size * 0.05, bevelSegments: 4 });
    geo.translate(0, 0, -size * 0.05);
    m.add(geo, GOLD, { metalness: 0.75, roughness: 0.18, glow: 0.14 });
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      m.add(new THREE.SphereGeometry(size * 0.085, 24, 16), 0xfff1c4, { at: [Math.sin(a) * size, Math.cos(a) * size, 0], finish: 'metal', roughness: 0.15 });
    }
    return m;
  });
}

/** One pip layout per value, in -1..1 face units. */
const PIPS: Record<number, [number, number][]> = {
  1: [[0, 0]],
  2: [[-1, -1], [1, 1]],
  3: [[-1, -1], [0, 0], [1, 1]],
  4: [[-1, -1], [1, -1], [-1, 1], [1, 1]],
  5: [[-1, -1], [1, -1], [0, 0], [-1, 1], [1, 1]],
  6: [[-1, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [1, 1]],
};

/** Lacquered show die with inlaid gold pips and brass corners. */
export function makeDie(size = 1): THREE.Mesh {
  return cachedModel(`die:${size}`, () => {
    const m = new Model();
    m.add(bevelBox(size, size, size, size * 0.15, 5), 0x5a35c9, { roughness: 0.16 });
    // Opposite faces sum to 7.
    const faces: [number, [number, number, number]][] = [
      [3, [0, Math.PI / 2, 0]], [4, [0, -Math.PI / 2, 0]],
      [1, [-Math.PI / 2, 0, 0]], [6, [Math.PI / 2, 0, 0]],
      [2, [0, 0, 0]], [5, [0, Math.PI, 0]],
    ];
    const v = new THREE.Vector3();
    for (const [value, rot] of faces) {
      const e = new THREE.Euler(...rot);
      for (const [x, y] of PIPS[value]) {
        v.set(x * size * 0.24, y * size * 0.24, size * 0.495).applyEuler(e);
        m.add(new THREE.SphereGeometry(size * (value === 1 ? 0.13 : 0.085), 24, 16), value === 1 ? 0xff5b6e : GOLD, { at: [v.x, v.y, v.z], rot, scale: [1, 1, 0.3], finish: 'metal', roughness: 0.2 });
      }
    }
    corners(m, size);
    return m;
  });
}

/** Brass caps on all eight corners of a cube. */
export function corners(m: Model, size: number): void {
  for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) m.add(new THREE.SphereGeometry(size * 0.13, 24, 16), GOLD, { at: [x * size * 0.405, y * size * 0.405, z * size * 0.405], finish: 'metal', roughness: 0.22 });
}

/**
 * Minted coin: milled edge, raised rim and an embossed S on both sides.
 * Stands up facing the camera; set `rotation.x = 0` to lay it flat.
 */
export function makeCoin(radius = 0.4, metal: 'gold' | 'silver' = 'gold'): THREE.Mesh {
  const color = metal === 'gold' ? 0xffc02e : 0xdfe6f2;
  const coin = cachedModel(`coin:${radius}:${metal}`, () => {
    const m = new Model();
    const t = radius * 0.24;
    const shine = { roughness: 0.2, metalness: 0.75, glow: 0.16 } as const;
    m.add(bevelCylinder(radius * 0.88, radius * 0.88, t * 0.7, 56, t * 0.1), color, shine);
    for (const s of [-1, 1]) m.add(new THREE.TorusGeometry(radius * 0.88, t * 0.36, 14, 56), color, { ...shine, at: [0, s * t * 0.2, 0], rot: [Math.PI / 2, 0, 0] });
    for (let i = 0; i < 40; i++) {
      const a = (i / 40) * Math.PI * 2;
      m.add(new THREE.CapsuleGeometry(radius * 0.024, t * 0.55, 3, 7), color, { ...shine, at: [Math.cos(a) * radius * 0.995, 0, Math.sin(a) * radius * 0.995] });
    }
    const s = radius * 0.27;
    const curve = new THREE.CatmullRomCurve3([[1.15, 1.35], [0.15, 1.95], [-1.05, 1.2], [-0.45, 0.28], [0.45, -0.28], [1.05, -1.2], [-0.15, -1.95], [-1.15, -1.35]].map(([x, y]) => new THREE.Vector3(x * s, 0, -y * s)));
    m.add(new THREE.TubeGeometry(curve, 48, radius * 0.085, 12), color, { ...shine, at: [0, t * 0.36, 0] });
    m.add(new THREE.TubeGeometry(curve, 48, radius * 0.085, 12), color, { ...shine, at: [0, -t * 0.36, 0], rot: [Math.PI, 0, 0] });
    return m;
  });
  // YXZ order lets callers spin it around world Y with rotation.y.
  coin.rotation.order = 'YXZ';
  coin.rotation.x = Math.PI / 2;
  return coin;
}

/** Low, broad blade tufts for the tops of islands. */
function tuft(m: Model, x: number, z: number, h: number, seed: number): void {
  for (let i = 0; i < 5; i++) {
    const a = seed + i * 1.26;
    m.add(new THREE.ConeGeometry(h * 0.16, h, 7), i % 2 ? 0x5fc45a : 0x47a94e, { at: [x + Math.cos(a) * h * 0.22, h * 0.4, z + Math.sin(a) * h * 0.22], rot: [Math.sin(a) * 0.45, 0, -Math.cos(a) * 0.45], finish: 'foliage' });
  }
}

/** Floating island: grassy cap spilling over layered, craggy rock. */
export function makeIsland(radius = 7): THREE.Group {
  const island = new THREE.Group();
  island.add(
    cachedModel(`island:${radius}`, () => {
      const m = new Model();
      const R = radius;
      const cell = R * 0.03;
      const rim = (a: number) => Math.sin(a * 5) * 0.018 + Math.sin(a * 9 + 1) * 0.014 + Math.sin(a * 17 + 2) * 0.008;
      const turf: Sdf = (x, y, z) => {
        const a = Math.atan2(z, x);
        const drip = -0.62 - 0.32 * Math.max(0, Math.sin(a * 11 + Math.sin(a * 4) * 2));
        const d = Math.hypot(x, z) - R * (1 + rim(a)) + 0.22;
        const e = Math.max(y + 0.22, drip + 0.22 - y);
        return Math.hypot(Math.max(d, 0), Math.max(e, 0)) + Math.min(Math.max(d, e), 0) - 0.22;
      };
      m.sculpt(turf, 0x68b356, { cell, min: [-R * 1.08, -1.05, -R * 1.08], max: [R * 1.08, 0.05, R * 1.08], finish: 'foliage' });
      const rock = ripple(
        (x, y, z) => {
          const a = Math.atan2(z, x);
          const k = THREE.MathUtils.clamp((-0.35 - y) / 5, 0, 1);
          // Terraces step inward on the way down to a ragged point.
          const step = Math.round(k * 5) / 5;
          const r = R * (0.95 * (1 - (k * 0.55 + step * 0.45) ** 1.25)) * (1 + rim(a) * 2.2 + Math.sin(a * 7 + step * 9) * 0.06);
          return Math.max((Math.hypot(x, z) - r) * 0.6, y + 0.35, -5.35 - y);
        },
        (x, y, z) => (Math.sin(x * 3.1 + y * 2) * Math.sin(z * 2.7 - y) + Math.sin(y * 5)) * 0.05,
      );
      const low = new THREE.Color(0x8b6a86);
      m.sculpt(rock, 0xd8ab7c, { cell: cell * 1.15, min: [-R * 1.1, -5.4, -R * 1.1], max: [R * 1.1, -0.2, R * 1.1], finish: 'stone', paint: (c, _x, y) => void c.lerp(low, THREE.MathUtils.smoothstep(-y, 1.2, 4.6)) });
      for (let i = 0; i < 22; i++) {
        const a = i * 2.4;
        const d = R * (0.8 + ((i * 7) % 10) * 0.013);
        tuft(m, Math.cos(a) * d, Math.sin(a) * d, 0.16 + ((i * 3) % 5) * 0.03, i);
      }
      const petals = [0xff8fb2, 0xffd95a, 0xffffff, 0xb79cff];
      for (let i = 0; i < 16; i++) {
        const a = i * 2.4 + 1;
        const d = R * (0.84 + ((i * 5) % 9) * 0.012);
        const [x, z] = [Math.cos(a) * d, Math.sin(a) * d];
        m.add(new THREE.CylinderGeometry(0.009, 0.012, 0.16, 8), 0x3f9a48, { at: [x, 0.08, z] });
        for (let p = 0; p < 5; p++) m.add(new THREE.SphereGeometry(0.035, 12, 8), petals[i % 4], { at: [x + Math.cos(p * 1.257) * 0.04, 0.165, z + Math.sin(p * 1.257) * 0.04], scale: [1, 0.45, 1] });
        m.add(new THREE.SphereGeometry(0.024, 12, 8), 0xffc02e, { at: [x, 0.175, z] });
      }
      return m;
    }),
  );
  return island;
}

/** Billowing cumulus with a flat, shaded underside. */
export function makeCloud(scale = 1): THREE.Group {
  const cloud = new THREE.Group();
  const puff = cachedModel('cloud', () => {
    const lumps: Sdf[] = [
      [0, 0.12, 0, 0.92], [0.92, -0.08, 0.1, 0.7], [-0.95, -0.12, 0.02, 0.66], [0.4, 0.55, -0.12, 0.62], [-0.42, 0.42, 0.12, 0.6],
      [1.5, -0.28, 0, 0.42], [-1.5, -0.3, 0.05, 0.4], [0.3, 0.05, 0.6, 0.55], [-0.45, -0.02, 0.55, 0.52], [0.05, 0.85, 0, 0.42],
    ].map(([x, y, z, r]) => ball(x, y, z, r));
    const shape = overlap(0.25, blend(0.16, ...lumps, ellipsoid([0, -0.35, 0], [1.6, 0.25, 0.6])), (_x, y) => -0.5 - y);
    const under = new THREE.Color(0xc9d2f2);
    return new Model().sculpt(shape, 0xffffff, { cell: 0.085, min: [-2.05, -0.62, -1.05], max: [2.05, 1.4, 1.25], roughness: 1, glow: 0.1, paint: (c, _x, y) => void c.lerp(under, 1 - THREE.MathUtils.smoothstep(y, -0.5, 0.35)) });
  });
  puff.castShadow = false;
  cloud.add(puff);
  cloud.scale.setScalar(scale);
  return cloud;
}

/** Rounded wooden post or plank, grain along its length. */
export function plank(w: number, h: number, d: number, color = 0xb5784a): THREE.Mesh {
  return toonMesh(new THREE.BoxGeometry(w, h, d), color, { finish: 'wood' });
}
