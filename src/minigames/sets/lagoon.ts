import * as THREE from 'three';
import { cachedModel, Model } from '../../render/model';
import { makeCloud } from '../../render/props';
import { BRASS, bunting, cutout, GOLD, hash, lathe, palm, rock, scatter, stage, TAU, toward, tube, tuft, water, type Spot } from '../scenic';

/** Balloon Bounce: a balloon port among the sea stacks of a warm lagoon. */

export const SKINS = [0xe8354f, 0x1f86e0, 0xf5b016, 0x22a868, 0x8347d8, 0xf5752a];

/** Ribbed envelope: gores of two tones pinched at the seams. */
function envelope(r: number, gores: number, taper: number): THREE.BufferGeometry {
  const g = new THREE.SphereGeometry(r, gores * 10, 48);
  const p = g.getAttribute('position');
  for (let i = 0; i < p.count; i++) {
    const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)];
    const seam = (1 - Math.abs(Math.sin((Math.atan2(z, x) * gores) / 2))) ** 4;
    const k = (1 - 0.055 * seam * (1 - (y / r) ** 4)) * (y < 0 ? 1 + (y / r) * taper : 1);
    p.setXYZ(i, x * k, y, z * k);
  }
  g.computeVertexNormals();
  return g;
}

/** Bouncy platform balloon of radius `r`, with a stitched crown patch. */
export function bouncer(r: number, color: number): THREE.Mesh {
  return cachedModel(`bouncer:${r}:${color}`, () => {
    const m = new Model();
    const light = new THREE.Color(color).lerp(new THREE.Color(0xffffff), 0.78).getHex();
    m.add(envelope(r, 12, 0.08), color, {
      roughness: 0.14,
      glow: 0.1,
      paint: (c, x, y, z) => {
        toward(c, light, Math.sin(Math.atan2(z, x) * 6) > 1e-3 ? 0.92 : 0);
        // A solid cap on top shows where to land.
        const cap = Math.hypot(x, z) / r;
        if (y > 0) toward(c, cap < 0.2 ? 0xffe9b0 : color, cap < 0.33 ? 1 : 0);
        toward(c, 0x3a1f5a, y < 0 ? (-y / r) ** 2 * 0.4 : 0);
      },
    });
    m.add(new THREE.TorusGeometry(r * 0.27, 0.035, 8, 48), BRASS, { ...GOLD, at: [0, r * 0.962, 0], rot: [Math.PI / 2, 0, 0] });
    m.add(new THREE.TorusGeometry(r * 1.002, 0.03, 8, 96), 0xfff0d2, { rot: [Math.PI / 2, 0, 0], finish: 'fabric' });
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * TAU;
      m.add(new THREE.SphereGeometry(0.055, 12, 8), BRASS, { ...GOLD, at: [Math.cos(a) * r * 1.0, 0, Math.sin(a) * r * 1.0] });
    }
    return m;
  });
}

/** Knot, brass collar and a pair of curling ribbons. */
export function balloonTail(color: number): THREE.Mesh {
  return cachedModel(`balloon-tail:${color}`, () => {
    const m = new Model();
    m.add(lathe([[0.2, -0.2], [0.08, 0], [0.16, 0.2]], 24), color, { roughness: 0.2 });
    m.add(new THREE.TorusGeometry(0.1, 0.035, 8, 24), BRASS, { ...GOLD, rot: [Math.PI / 2, 0, 0] });
    for (const s of [-1, 1]) m.add(tube([[0, -0.1, 0], [0.18 * s, -0.5, 0.08], [-0.14 * s, -0.95, -0.06], [0.16 * s, -1.4, 0.05], [0, -1.8, 0]], 0.03, 40, 6), s > 0 ? 0xfff0d2 : color, { finish: 'fabric' });
    return m;
  });
}

/** Small balloon worn by a player, hanging from its own origin. */
export function miniBalloon(color: number): THREE.Mesh {
  return cachedModel(`mini-balloon:${color}`, () => {
    const m = new Model();
    m.add(envelope(0.3, 8, 0.2), color, { roughness: 0.1, glow: 0.12, scale: [1, 1.15, 1], paint: (c, x, y, z) => toward(c, 0xffffff, (y > 0.08 && y < 0.14) || (y < -0.02 && y > -0.05) ? 0.75 : x * z > 9 ? 1 : 0) });
    m.add(new THREE.ConeGeometry(0.06, 0.1, 12), color, { at: [0, -0.36, 0] });
    return m;
  });
}

function airship(kind: number): THREE.Mesh {
  return cachedModel(`port-balloon:${kind}`, () => {
    const m = new Model();
    const [a, b] = [[0xe8402f, 0xfff0d2], [0x1f6fc8, 0xffcf4a], [0x7a3fc0, 0xffb0c8], [0x1f9a80, 0xfff0d2]][kind];
    const env = envelope(2.4, 14, 0.38);
    env.scale(1, 1.12, 1);
    m.add(env, a, { at: [0, 4.6, 0], roughness: 0.4, finish: 'fabric', paint: (c, x, y, z) => (toward(c, b, kind % 2 ? (Math.abs(y - 0.2 + Math.abs(Math.sin(Math.atan2(z, x) * 7)) * 0.5) < 0.5 ? 1 : 0) : Math.sin(Math.atan2(z, x) * 7) > 1e-3 ? 1 : 0), toward(c, 0x40204a, y < 0 ? (-y / 2.7) ** 2 * 0.5 : 0)) });
    m.add(new THREE.TorusGeometry(1.0, 0.07, 10, 48), BRASS, { ...GOLD, at: [0, 2.15, 0], rot: [Math.PI / 2, 0, 0] });
    for (let i = 0; i < 8; i++) {
      const t = (i / 8) * TAU;
      m.add(tube([[Math.cos(t) * 0.62, 0.7, Math.sin(t) * 0.62], [Math.cos(t) * 0.85, 1.4, Math.sin(t) * 0.85], [Math.cos(t) * 1, 2.15, Math.sin(t) * 1]], 0.02, 10, 6), 0xd8b878, { finish: 'fabric' });
    }
    m.add(lathe([[0, -0.1], [0.5, -0.1], [0.58, 0.1], [0.68, 0.7], [0.6, 0.7], [0.5, 0.1], [0, 0.1]], 32), 0xa86a34, { finish: 'fabric' });
    m.add(new THREE.TorusGeometry(0.64, 0.07, 10, 40), 0x7a4420, { at: [0, 0.7, 0], rot: [Math.PI / 2, 0, 0], finish: 'fabric' });
    for (let i = 0; i < 6; i++) m.add(new THREE.SphereGeometry(0.15, 14, 10), b, { at: [Math.cos(i * 1.05) * 0.72, 0.3, Math.sin(i * 1.05) * 0.72], scale: [1, 1.5, 1], finish: 'fabric' });
    m.add(new THREE.SphereGeometry(0.16, 16, 12), 0xffb04a, { at: [0, 1.6, 0], scale: [1, 1.8, 1], glow: 2.4 });
    return m;
  });
}

function sailboat(color: number): THREE.Mesh {
  return cachedModel(`port-boat:${color}`, () => {
    const m = new Model();
    const g = new THREE.SphereGeometry(1, 40, 20, 0, TAU, Math.PI / 2, Math.PI / 2);
    m.add(g, 0x9a5a34, { scale: [0.5, 0.42, 1.35], at: [0, 0.35, 0], finish: 'wood', grain: 'z' });
    m.add(new THREE.CylinderGeometry(1, 1, 0.08, 40), 0xd8a468, { scale: [0.52, 1, 1.38], at: [0, 0.35, 0], finish: 'wood', grain: 'z' });
    m.add(new THREE.CylinderGeometry(0.04, 0.05, 2.9, 10), 0x7a4a2a, { at: [0, 1.7, 0.1], finish: 'wood' });
    m.add(cutout([[0.06, 0.7], [1.25, 0.75], [0.8, 1.7], [0.06, 3]], 0.04, 0.02), 0xfff0d8, { rot: [0, Math.PI / 2 + 0.35, 0], finish: 'fabric', paint: (c, _x, y) => toward(c, color, Math.floor(y * 2.2) % 2 ? 0.95 : 0) });
    return m.add(cutout([[-0.06, 0.7], [-0.95, 0.75], [-0.06, 2.6]], 0.04, 0.02), color, { rot: [0, Math.PI / 2 + 0.35, 0], finish: 'fabric' });
  });
}

function stiltHut(kind: number): THREE.Mesh {
  return cachedModel(`port-hut:${kind}`, () => {
    const m = new Model();
    for (const x of [-1.1, 1.1]) for (const z of [-0.9, 0.9]) m.add(new THREE.CylinderGeometry(0.09, 0.12, 2.4, 10), 0x7a4a2a, { at: [x, -0.9, z], finish: 'wood' });
    m.add(new THREE.BoxGeometry(3.2, 0.18, 2.7), 0xc08a54, { at: [0, 0.3, 0], finish: 'wood', grain: 'x' });
    m.add(new THREE.BoxGeometry(2.2, 1.5, 1.7), [0xf0dcb0, 0x7fc0c0, 0xf0a890][kind], { at: [0, 1.1, -0.2], finish: 'plaster' });
    m.add(new THREE.ConeGeometry(2, 1.35, 4, 1), [0xc85a34, 0xd89a3a, 0x3f7fa8][kind], { at: [0, 2.5, -0.2], rot: [0, Math.PI / 4, 0], scale: [1, 1, 0.85], finish: 'fabric' });
    m.add(new THREE.BoxGeometry(0.55, 1, 0.08), 0x7a3f28, { at: [-0.45, 0.88, 0.67], finish: 'wood' });
    m.add(new THREE.BoxGeometry(0.5, 0.5, 0.08), 0xffcf78, { at: [0.5, 1.2, 0.67], glow: 0.8 });
    return m;
  });
}

export function buildLagoon(scene: THREE.Scene, seaY: number): (t: number) => void {
  stage(scene, { sky: [0x2f7fd8, 0xffdcb4], clouds: 1, sun: [8, 11, 7], sunColor: 0xffdca8, sunPower: 3.1, fog: [0xf0d8c4, 45, 125], shadow: 24 });

  const stacks: [number, number, number, number][] = [[-13, -7, 3.6, 5], [14, -9, 4, 6.2], [-6, -21, 4.6, 6.6], [9.5, -25, 4, 5.4], [-23, -18, 5.4, 8], [25, -21, 5.6, 8.4], [15.5, 5.5, 2.7, 2.6], [-15.5, 5, 2.5, 2.4], [-13, -36, 7, 9], [16, -42, 8, 9]];
  const near = stacks.map(([x, z, r]) => `length(p - vec2(${x.toFixed(1)}, ${z.toFixed(1)})) - ${(r * 0.92).toFixed(1)}`).reduce((a, b) => `min(${a}, ${b})`);
  scene.add(water({ deep: 0x0b6a9a, shallow: 0x35c4bd, y: seaY, shore: near, wave: 0.3, shelf: 5.5 }));

  const cliffs: Spot[] = [];
  const palms: Spot[] = [];
  const tufts: Spot[] = [];
  stacks.forEach(([x, z, r, h], i) => {
    // Rock model is ~0.75 across its radius and ~0.6 high; stretch it into a stack.
    cliffs.push({ at: [x, seaY - 0.6, z], s: [r * 1.35, h * 1.35, r * 1.35], ry: i * 1.7 });
    const top = seaY - 0.6 + h * 1.35 * 0.5;
    for (let k = 0; k < 4; k++) {
      const a = k * 2.2 + i;
      palms.push({ at: [x + Math.cos(a) * r * 0.32, top + 0.1, z + Math.sin(a) * r * 0.32], s: 0.6 + hash(i + k * 3) * 0.35, ry: a * 2 });
    }
    for (let k = 0; k < 16; k++) {
      const a = k * 2.4;
      const d = Math.sqrt(k / 16) * r * 0.5;
      tufts.push({ at: [x + Math.cos(a) * d, top + 0.2, z + Math.sin(a) * d], s: 1.4 + hash(k + i) * 0.8, ry: a });
    }
  });
  scene.add(scatter(rock(5, 0xc49a78, 0x5fae48), cliffs), scatter(palm(3), palms), scatter(tuft(), tufts));

  const huts: Spot[][] = [[], [], []];
  [[-9.5, -13.5, 0.5], [-5.6, -14.6, 0.1], [-1.6, -15, -0.1], [2.6, -14.8, -0.3], [18, -2.6, -1], [-18.4, -1.5, 1.1]].forEach(([x, z, ry], i) => huts[i % 3].push({ at: [x, seaY + 1.5, z], ry, s: 1.1 }));
  huts.forEach((h, k) => scene.add(scatter(stiltHut(k), h)));
  scene.add(
    cachedModel('port-pier', () => {
      const m = new Model();
      for (let i = 0; i < 30; i++) m.add(new THREE.BoxGeometry(0.46, 0.12, 1.3), i % 3 ? 0xb8824c : 0xa06a3a, { at: [-10.4 + i * 0.5, seaY + 1.7, -12.7 - Math.sin(i / 9.5) * 0.5], rot: [0, hash(i) * 0.08, 0], finish: 'wood', grain: 'z' });
      for (let i = 0; i < 8; i++) for (const z of [-0.6, 0.6]) m.add(new THREE.CylinderGeometry(0.09, 0.1, 3, 10), 0x7a4a2a, { at: [-10.4 + i * 2.05, seaY + 0.6, -12.95 + z], finish: 'wood' });
      bunting(m, [-10.4, seaY + 4.4, -12.4], [-3, seaY + 4.4, -12.4], 0.7, SKINS, 0.42);
      bunting(m, [-3, seaY + 4.4, -12.4], [4.4, seaY + 4.4, -12.4], 0.7, SKINS, 0.42);
      for (const x of [-10.4, -3, 4.4]) m.add(new THREE.CylinderGeometry(0.06, 0.08, 4.4, 10), 0xf0dcb0, { at: [x, seaY + 2.3, -12.4], finish: 'wood' });
      return m;
    }),
  );

  const drift = ([[-13.5, 1.2, -4.5, 0, 0.85], [15, 1.6, -5, 1, 0.95], [-8.5, 3, -19, 2, 1.1], [8.5, 2.6, -20, 3, 1.1], [23, 4, -17, 0, 1.2], [-22, 4.6, -20, 1, 1.25], [1, 5.5, -36, 0, 1.4]] as const).map(([x, y, z, k, s]) => {
    const b = airship(k);
    b.position.set(x, y - 3.4, z);
    b.scale.setScalar(s * 0.8);
    scene.add(b);
    return b;
  });
  const boats = ([[-9.5, 3.8, 0.8, 0xe8402f], [10.5, 1.5, -2.2, 0x1f6fc8], [7.6, -9.5, 0.4, 0xf0a020], [-11, 9.5, 2, 0x22a868], [12.5, 9.8, -0.6, 0x8347d8]] as const).map(([x, z, ry, c]) => {
    const b = sailboat(c);
    b.position.set(x, seaY - 0.05, z);
    b.rotation.y = ry;
    scene.add(b);
    return b;
  });
  const clouds = [[-7.5, 5.5, 0.62], [8.2, 6.4, 0.7], [-19, -9, 1.1], [20, -13, 1.2], [3.5, -28, 1.4]].map(([x, z, s], i) => {
    const c = makeCloud(s);
    c.position.set(x, seaY + 1.9 + (i > 1 ? 4 : 0), z);
    scene.add(c);
    return c;
  });
  return (t) => {
    drift.forEach((b, i) => {
      b.position.y = [1.2, 1.6, 3, 2.6, 4, 4.6, 5.5][i] - 3.4 + Math.sin(t * 0.5 + i * 1.7) * 0.4;
      b.rotation.set(Math.sin(t * 0.4 + i) * 0.03, t * 0.05 + i, Math.cos(t * 0.45 + i) * 0.03);
    });
    boats.forEach((b, i) => {
      b.position.y = seaY - 0.05 + Math.sin(t * 1.4 + i * 2) * 0.08;
      b.rotation.z = Math.sin(t * 1.1 + i) * 0.07;
    });
    clouds.forEach((c, i) => (c.position.x += Math.sin(t * 0.2 + i) * 0.004));
  };
}
