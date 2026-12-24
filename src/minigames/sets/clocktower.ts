import * as THREE from 'three';
import { cachedModel, Model, type PartOptions } from '../../render/model';
import { makeCloud } from '../../render/props';
import { BRASS, cutout, GOLD, hash, land, lathe, leafy, rolling, scatter, stage, TAU, toward, type Spot } from '../scenic';

/** Bumper Brawl: the face of a giant clock, high above an old town. */

const NAVY = 0x1d2f5e;
const IVORY = 0xf2e2bd;
const GROUND = -19;

/** Strokes of each hour numeral as [x offset, tilt]. */
const NUMERALS: [number, number][][] = [
  [[-0.2, 0.42], [-0.2, -0.42], [0.24, 0], [0.44, 0]],
  [[0, 0]],
  [[-0.11, 0], [0.11, 0]],
  [[-0.22, 0], [0, 0], [0.22, 0]],
  [[-0.32, 0], [0.06, 0.24], [0.26, -0.24]],
  [[-0.1, 0.24], [0.1, -0.24]],
  [[-0.24, 0.24], [-0.04, -0.24], [0.28, 0]],
  [[-0.34, 0.24], [-0.14, -0.24], [0.14, 0], [0.34, 0]],
  [[-0.44, 0.24], [-0.24, -0.24], [0.04, 0], [0.24, 0], [0.44, 0]],
  [[-0.32, 0], [0.12, 0.42], [0.12, -0.42]],
  [[0, 0.42], [0, -0.42]],
  [[-0.14, 0.42], [-0.14, -0.42], [0.28, 0]],
];

function face(R: number): THREE.Mesh {
  return cachedModel('clock-face', () => {
    const m = new Model();
    m.add(lathe([[0, -0.7], [R - 0.05, -0.7], [R - 0.05, 0], [0, 0]], 128), IVORY, { roughness: 0.28, paint: (c, x, _y, z) => toward(c, 0xc79a5c, Math.max(0, Math.hypot(x, z) / R - 0.55) * 0.8 + (rolling(x * 1.4, z * 1.4) - 0.5) * 0.14) });
    const ring = (a: number, b: number, color: number, y: number, o: PartOptions = {}) => m.add(lathe([[b, y - 0.03], [b, y], [a, y], [a, y - 0.03]], 128), color, o);
    ring(0, 2.86, NAVY, 0.008, { roughness: 0.22, paint: (c, x, _y, z) => toward(c, 0x3f74c4, 1 - Math.hypot(x, z) / 2.9) });
    ring(2.86, 3.14, BRASS, 0.016, GOLD);
    ring(5.36, 5.62, BRASS, 0.016, GOLD);
    ring(7.02, 7.08, NAVY, 0.012);
    ring(7.5, 7.56, NAVY, 0.012);
    // A sunburst inlaid in the middle, half of its rays short.
    for (let i = 0; i < 24; i++) {
      const L = i % 2 ? 1.5 : 2.5;
      m.add(cutout([[-0.13, 0.5], [0.13, 0.5], [0, L]], 0.012, 0), i % 2 ? 0xf6d98c : BRASS, { ...GOLD, at: [0, 0.016, 0], rot: [-Math.PI / 2, 0, (i / 24) * TAU] });
    }
    for (let i = 0; i < 60; i++) {
      const a = (i / 60) * TAU;
      const big = i % 5 === 0;
      m.add(new THREE.BoxGeometry(big ? 0.17 : 0.06, 0.03, 0.42), big ? BRASS : NAVY, { ...(big ? GOLD : {}), at: [Math.sin(a) * 7.29, 0.004, -Math.cos(a) * 7.29], rot: [0, -a, 0] });
    }
    NUMERALS.forEach((strokes, h) => {
      const a = (h / 12) * TAU;
      const spin = new THREE.Matrix4().makeRotationY(-a);
      for (const [x, tilt] of strokes) {
        const v = new THREE.Vector3(x * 1.05, 0.004, -6.32).applyMatrix4(spin);
        m.add(new THREE.BoxGeometry(tilt && Math.abs(tilt) < 0.4 && x > 0 ? 0.07 : 0.125, 0.03, tilt ? 1.02 : 0.96), NAVY, { at: [v.x, v.y, v.z], rot: [0, -a + tilt, 0], roughness: 0.25 });
      }
    });
    // Rounded brass bezel with studs, then the cornice under it.
    m.add(new THREE.TorusGeometry(R, 0.19, 20, 160), BRASS, { ...GOLD, rot: [Math.PI / 2, 0, 0] });
    for (let i = 0; i < 48; i++) {
      const a = (i / 48) * TAU;
      m.add(new THREE.SphereGeometry(0.1, 12, 8), 0xffe09a, { ...GOLD, at: [Math.cos(a) * (R + 0.17), 0.02, Math.sin(a) * (R + 0.17)] });
    }
    m.add(lathe([[6.2, -3.4], [6.7, -3.2], [6.9, -2.6], [7.6, -2.3], [7.7, -1.4], [8.2, -1.15], [8.25, -0.7], [7.9, -0.25]], 128), 0xd8b48c, { finish: 'stone' });
    for (let i = 0; i < 32; i++) {
      const a = (i / 32) * TAU;
      m.add(new THREE.BoxGeometry(0.5, 0.75, 0.42), 0xc49a72, { at: [Math.cos(a) * 7.65, -1.72, Math.sin(a) * 7.65], rot: [0, -a, 0], finish: 'stone' });
    }
    return m;
  });
}

function shaftOfTower(): THREE.Mesh {
  return cachedModel('clock-tower', () => {
    const m = new Model();
    m.add(lathe([[8, GROUND], [7.2, GROUND + 1.6], [6.35, GROUND + 2.2], [6.2, -3.3]], 96), 0xb4593f, { finish: 'stone', paint: (c, x, y, z) => toward(c, 0x7c3638, (Math.floor(y * 2.2 + Math.floor(Math.atan2(z, x) * 9) * 0.5) % 2) * 0.22 + (1 - (y - GROUND) / 16) * 0.35) });
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * TAU;
      const [x, z] = [Math.cos(a), Math.sin(a)];
      m.add(new THREE.BoxGeometry(0.8, 15, 0.75), 0xe0c09a, { at: [x * 6.3, -10.8, z * 6.3], rot: [0, -a, 0], finish: 'stone' });
      const b = a + TAU / 24;
      for (const y of [-5.8, -10.5]) {
        const at = (r: number): [number, number, number] => [Math.cos(b) * r, y, Math.sin(b) * r];
        m.add(new THREE.CapsuleGeometry(0.62, 1.5, 6, 20), 0xe0c09a, { at: at(6.02), rot: [0, -b, 0], scale: [0.6, 1, 1], finish: 'stone' });
        m.add(new THREE.CapsuleGeometry(0.44, 1.4, 6, 20), 0xffc873, { at: at(6.12), rot: [0, -b, 0], scale: [0.7, 1, 1], glow: 0.7, roughness: 0.2 });
      }
    }
    return m;
  });
}

function gear(R: number, teeth: number, color: number): THREE.Mesh {
  return cachedModel(`gear:${R}:${teeth}:${color}`, () => {
    const s = new THREE.Shape();
    for (let i = 0; i < teeth * 4; i++) {
      const a = ((i + 0.5) / (teeth * 4)) * TAU;
      const r = i % 4 < 2 ? R : R * 0.86;
      if (i) s.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      else s.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * TAU;
      s.holes.push(new THREE.Path().absarc(Math.cos(a) * R * 0.5, Math.sin(a) * R * 0.5, R * 0.2, 0, TAU));
    }
    const g = new THREE.ExtrudeGeometry(s, { depth: 0.34, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.05, bevelSegments: 2, curveSegments: 14 });
    g.rotateX(-Math.PI / 2);
    const m = new Model().add(g, color, { metalness: 0.7, roughness: 0.32, glow: 0.06 });
    m.add(lathe([[0, 0], [R * 0.24, 0], [R * 0.24, 0.5], [R * 0.12, 0.62], [0, 0.62]], 32), 0x8a4a2c, { metalness: 0.7, roughness: 0.35 });
    m.add(new THREE.TorusGeometry(R * 0.76, 0.05, 8, 64), 0xffdf96, { ...GOLD, at: [0, 0.4, 0], rot: [Math.PI / 2, 0, 0] });
    return m;
  });
}

function house(kind: number): THREE.Mesh {
  return cachedModel(`town-house:${kind}`, () => {
    const m = new Model();
    const wall = [0xf0dcb4, 0xe6a878, 0xb8cfd8, 0xe8c2b8][kind];
    const roof = [0xc2492f, 0x8c3a3c, 0x35517c, 0xa8542e][kind];
    const h = 2.4 + kind * 0.6;
    m.add(new THREE.BoxGeometry(3, h, 2.6), wall, { at: [0, h / 2, 0], finish: 'plaster' });
    m.add(cutout([[-1.85, 0], [1.85, 0], [0, 1.9]], 2.9, 0.06), roof, { at: [0, h, 0], finish: 'wood', grain: 'z' });
    m.add(new THREE.BoxGeometry(0.4, 1.2, 0.4), 0x9a5a44, { at: [0.85, h + 1.35, 0.6], finish: 'stone' });
    for (const z of [-1.32, 1.32]) {
      for (const x of [-0.85, 0, 0.85]) for (const y of [0.9, 2]) if (y < h - 0.4) m.add(new THREE.BoxGeometry(0.42, 0.62, 0.06), (x + y + kind) % 2 > 0.6 ? 0xffc56a : 0x4a6a8c, { at: [x, y, z], glow: (x + y + kind) % 2 > 0.6 ? 0.8 : 0, roughness: 0.2 });
    }
    m.add(new THREE.BoxGeometry(3.08, 0.12, 2.68), 0x7a4c34, { at: [0, h * 0.55, 0], finish: 'wood', grain: 'x' });
    return m;
  });
}

function town(): THREE.Group {
  const g = new THREE.Group();
  const streets: Spot[][] = [[], [], [], []];
  const trees: Spot[] = [];
  let n = 0;
  for (let ring = 0; ring < 7; ring++) {
    const r = 15 + ring * 6.4;
    const count = Math.floor((TAU * r) / 4.6);
    for (let i = 0; i < count; i++) {
      n++;
      const a = (i / count) * TAU + ring * 0.4;
      const [x, z] = [Math.cos(a) * (r + hash(n) * 1.2), Math.sin(a) * (r + hash(n * 2) * 1.2)];
      if (z > 16) continue;
      if (hash(n * 3.3) < 0.2) trees.push({ at: [x, GROUND, z], s: 0.9 + hash(n) * 0.7, ry: n });
      else streets[Math.floor(hash(n * 7.1) * 4)].push({ at: [x, GROUND, z], s: [1, 0.85 + hash(n * 5) * 0.6, 1], ry: -a + Math.PI / 2 + (hash(n * 9) - 0.5) * 0.3 });
    }
  }
  streets.forEach((s, k) => g.add(scatter(house(k), s)));
  g.add(scatter(leafy(3), trees));
  g.add(
    cachedModel('town-ground', () =>
      new Model().add(land(170, 170, 80, (x, z) => GROUND + Math.max(0, Math.hypot(x, z) - 58) * 0.35 * rolling(x * 0.08, z * 0.08), [0, -30]), 0xb99a74, {
        finish: 'earth',
        paint: (c, x, _y, z) => {
          const r = Math.hypot(x, z);
          toward(c, 0x6f9a4a, r > 55 ? 0.9 : rolling(x * 0.2, z * 0.2) > 0.55 ? 0.7 : 0);
        },
      }),
    ),
  );
  return g;
}

/** A glass marble with ribbons of the rider's color swirled inside. */
export function marble(r: number, color: number): THREE.Mesh {
  return cachedModel(`marble:${r}:${color}`, () => {
    const g = new THREE.SphereGeometry(r, 128, 88);
    const light = new THREE.Color(color).lerp(new THREE.Color(0xffffff), 0.75).getHex();
    const dark = new THREE.Color(color).multiplyScalar(0.28).getHex();
    return new Model().add(g, color, {
      roughness: 0.06,
      glow: 0.08,
      paint: (c, x, y, z) => {
        const k = Math.sin(Math.atan2(z, x) * 2 + (y / r) * 4.2 + Math.sin((y / r) * 5) * 0.5);
        toward(c, dark, THREE.MathUtils.smoothstep(k, -0.2, -0.75) * 0.8);
        toward(c, light, THREE.MathUtils.smoothstep(k, 0.62, 0.74));
      },
    });
  });
}

export function buildClockTower(scene: THREE.Scene, R: number): (t: number) => void {
  stage(scene, { sky: [0x3f86d8, 0xffe0b8], clouds: 1, sun: [9, 13, 7], sunColor: 0xffe2b4, sunPower: 3, fog: [0xe8d2c4, 42, 120], shadow: 26 });
  scene.add(face(R), shaftOfTower(), town());

  const hand = (L: number, w: number, y: number) => {
    const h = cachedModel(`clock-hand:${L}`, () => {
      const m = new Model();
      m.add(cutout([[-w * 0.35, -0.8], [w * 0.35, -0.8], [w * 0.5, L * 0.6], [w * 1.3, L * 0.72], [0, L], [-w * 1.3, L * 0.72], [-w * 0.5, L * 0.6]], 0.02, 0.008), 0xb03a2e, { rot: [-Math.PI / 2, 0, 0], roughness: 0.25, metalness: 0.4 });
      return m.add(lathe([[0, -0.01], [w * 1.5, -0.01], [w * 1.4, 0.02], [0, 0.03]], 32), BRASS, GOLD);
    });
    h.position.y = y;
    scene.add(h);
    return h;
  };
  const hour = hand(3.6, 0.3, 0.035);
  const minute = hand(5.9, 0.2, 0.06);

  const gears = [
    { r: 2.6, teeth: 18, a: 0.72, d: 8.6, y: -2.1, c: BRASS },
    { r: 1.7, teeth: 12, a: 1.17, d: 9.3, y: -2.5, c: 0xb8643c },
    { r: 2.9, teeth: 20, a: 2.35, d: 8.6, y: -2.2, c: 0xc98a45 },
    { r: 1.6, teeth: 11, a: 1.93, d: 9.6, y: -2.6, c: BRASS },
    { r: 2.4, teeth: 17, a: -0.35, d: 9, y: -2.3, c: 0xb8643c },
    { r: 2.4, teeth: 17, a: 3.5, d: 9, y: -2.3, c: BRASS },
  ].map((s, i) => {
    const g = gear(s.r, s.teeth, s.c);
    g.position.set(Math.cos(s.a) * s.d, s.y, Math.sin(s.a) * s.d);
    scene.add(g);
    return { g, v: ((i % 2 ? -1 : 1) * 1.4) / s.r };
  });
  const clouds = [[-19, -6, -8, 1.5], [20, -7, -11, 1.8], [-15, -9, 7, 1.2], [17, -9, 6, 1.3], [3, -8, -24, 2.2]].map(([x, y, z, s]) => {
    const c = makeCloud(s);
    c.position.set(x, y, z);
    scene.add(c);
    return c;
  });
  return (t) => {
    // The minute hand ticks; everything else glides.
    const tick = Math.floor(t) + Math.min(1, (t % 1) * 8);
    minute.rotation.y = -tick * 0.105 - 0.6;
    hour.rotation.y = -t * 0.01 + 1.1;
    for (const { g, v } of gears) g.rotation.y = t * v;
    clouds.forEach((c, i) => (c.position.x += Math.sin(t * 0.15 + i * 2) * 0.004));
  };
}
