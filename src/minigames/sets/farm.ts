import * as THREE from 'three';
import { cachedModel, Model } from '../../render/model';
import { blend, block, ellipsoid, limb, mirror } from '../../render/sculpt';
import { toon } from '../../render/toon';
import { cutout, glow, GOLD, hash, lamp, land, lathe, leafy, mist, neon, rolling, scatter, shaft, stage, starfield, TAU, toward, type Shaft, type Spot } from '../scenic';

/** Beam Me Up: a flattened crop circle in a wheat field, one odd night on the farm. */

const RED = 0xa8322c;
const TRIM = 0xf2e6d0;

function ground(R: number): THREE.Mesh {
  return cachedModel('farm-ground', () => {
    const m = new Model();
    m.add(land(90, 70, 110, (x, z) => (Math.hypot(x, z) < R + 1 ? -0.04 : -0.04 + rolling(x * 0.12, z * 0.12) * 0.25), [0, -14]), 0x5a4a2e, { finish: 'earth', paint: (c, x, _y, z) => (toward(c, 0x4a6b38, rolling(x * 0.18, z * 0.18, 2) * 1.4 - 0.3), toward(c, 0x8a6c46, z < -10 && Math.abs(x) < 3 ? 0.8 : 0)) });
    // Stalks pressed flat in rings and petals, each band combed a different way.
    const g = new THREE.RingGeometry(0.001, R + 0.15, 320, 130);
    g.rotateX(-Math.PI / 2);
    m.add(g, 0xc49a4a, {
      finish: 'fur',
      paint: (c, x, _y, z) => {
        const r = Math.hypot(x, z);
        const a = Math.atan2(z, x);
        const petal = Math.abs(r - 4.9 - Math.sin(a * 6) * 1.25);
        const ring = Math.min(Math.abs(r - 2.35), Math.abs(r - 7.15), Math.abs(r - 0.9));
        const spoke = r > 1 && r < 2.35 ? Math.abs(Math.sin(a * 3)) * r * 0.6 : 9;
        const mark = 1 - THREE.MathUtils.smoothstep(Math.min(petal, ring, spoke), 0.13, 0.26);
        toward(c, 0x6b4a22, mark * 0.75);
        toward(c, 0xf0cf7c, (1 - mark) * 0.35 * (0.5 + 0.5 * Math.sin(a * (r > 5 ? 90 : 60) + r * (r > 3 ? 5 : -5))));
        toward(c, 0x9a7434, hash(Math.round(a * 60) + Math.round(r * 5) * 31) * 0.4);
      },
    });
    return m;
  });
}

function wheat(): THREE.Mesh {
  return cachedModel('farm-wheat', () => {
    const m = new Model();
    for (let i = 0; i < 6; i++) {
      const a = i * 2.4;
      const r = 0.07 + (i % 3) * 0.09;
      const h = 0.85 + hash(i) * 0.35;
      const rot: [number, number, number] = [Math.sin(a) * 0.14, 0, -Math.cos(a) * 0.14];
      const stem = new THREE.ConeGeometry(0.028, h, 3, 1, true);
      stem.translate(0, h / 2, 0);
      const ear = new THREE.OctahedronGeometry(1);
      ear.scale(0.055, 0.23, 0.055);
      ear.translate(0, h + 0.1, 0);
      m.add(stem, 0xb09a3c, { at: [Math.cos(a) * r, 0, Math.sin(a) * r], rot, paint: (c, _x, y) => toward(c, 0xe8c05a, y / h) });
      m.add(ear, 0xf2c456, { at: [Math.cos(a) * r, 0, Math.sin(a) * r], rot, roughness: 0.7 });
    }
    return m;
  });
}

function barn(): THREE.Mesh {
  return cachedModel('farm-barn', () => {
    const m = new Model();
    const outline: [number, number][] = [[-3.6, 0], [3.6, 0], [3.6, 3.4], [2.6, 5.3], [0, 6.6], [-2.6, 5.3], [-3.6, 3.4]];
    m.add(cutout(outline, 7, 0.02), RED, { finish: 'wood', grain: 'y' });
    // Board lines on the front.
    for (let i = -8; i <= 8; i++) {
      const x = i * 0.42;
      const top = Math.abs(x) > 2.6 ? 5.3 - (Math.abs(x) - 2.6) * 1.9 : 6.6 - Math.abs(x) * 0.5;
      m.add(new THREE.BoxGeometry(0.05, top - 0.1, 0.05), 0x7c2224, { at: [x, top / 2, 3.52] });
    }
    // Gambrel roof slabs.
    for (const s of [-1, 1]) {
      for (const [x1, y1, x2, y2] of [[0, 6.72, 2.75, 5.36], [2.72, 5.4, 4, 2.95]]) {
        m.add(new THREE.BoxGeometry(Math.hypot(x2 - x1, y2 - y1) + 0.12, 0.2, 7.9), 0x3c4668, { at: [(s * (x1 + x2)) / 2, (y1 + y2) / 2, 0], rot: [0, 0, -s * Math.atan2(y1 - y2, x2 - x1)], finish: 'wood', grain: 'x' });
        m.add(new THREE.BoxGeometry(Math.hypot(x2 - x1, y2 - y1) + 0.1, 0.24, 0.16), TRIM, { at: [(s * (x1 + x2)) / 2, (y1 + y2) / 2, 3.95], rot: [0, 0, -s * Math.atan2(y1 - y2, x2 - x1)] });
      }
    }
    // Sliding door with crossed braces, warm light spilling round it.
    m.add(new THREE.BoxGeometry(3.4, 3.3, 0.06), 0xffb44a, { at: [0, 1.65, 3.53], glow: 1.6 });
    for (const s of [-1, 1]) {
      const x = s * 1.05;
      m.add(new THREE.BoxGeometry(1.5, 3.05, 0.14), 0x9a2c28, { at: [x, 1.55, 3.62], finish: 'wood' });
      for (const [w, h, dx, dy, r] of [[1.5, 0.16, 0, 1.45, 0], [1.5, 0.16, 0, -1.45, 0], [0.16, 3, -0.67, 0, 0], [0.16, 3, 0.67, 0, 0], [0.14, 3.1, 0, 0, 0.43], [0.14, 3.1, 0, 0, -0.43]]) m.add(new THREE.BoxGeometry(w, h, 0.1), TRIM, { at: [x + dx, 1.55 + dy, 3.72], rot: [0, 0, r], finish: 'wood' });
    }
    m.add(new THREE.CylinderGeometry(0.62, 0.62, 0.12, 32), TRIM, { at: [0, 4.75, 3.56], rot: [Math.PI / 2, 0, 0] });
    m.add(new THREE.CylinderGeometry(0.48, 0.48, 0.16, 32), 0xffc45a, { at: [0, 4.75, 3.56], rot: [Math.PI / 2, 0, 0], glow: 1.8 });
    for (const [w, h] of [[0.96, 0.07], [0.07, 0.96]]) m.add(new THREE.BoxGeometry(w, h, 0.1), TRIM, { at: [0, 4.75, 3.65] });
    return m;
  });
}

function silo(): THREE.Mesh {
  return cachedModel('farm-silo', () => {
    const m = new Model();
    m.add(lathe([[1.5, 0], [1.5, 6], [1.42, 6.3], [1.05, 7.1], [0.4, 7.55], [0, 7.6]], 48), 0xa9b6cc, { metalness: 0.55, roughness: 0.4 });
    for (let i = 0; i < 9; i++) m.add(new THREE.TorusGeometry(1.52, 0.05, 8, 48), 0x73809c, { at: [0, 0.4 + i * 0.68, 0], rot: [Math.PI / 2, 0, 0], finish: 'metal' });
    for (let i = 0; i < 14; i++) m.add(new THREE.BoxGeometry(0.5, 0.05, 0.05), 0x4a5268, { at: [0, 0.4 + i * 0.42, 1.62] });
    for (const x of [-0.26, 0.26]) m.add(new THREE.BoxGeometry(0.05, 6, 0.05), 0x4a5268, { at: [x, 3.1, 1.62] });
    return m;
  });
}

function windPump(): { group: THREE.Group; rotor: THREE.Mesh } {
  const group = new THREE.Group();
  group.add(
    cachedModel('farm-pump', () => {
      const m = new Model();
      const leg = (k: number, sx: number, sz: number): [number, number, number] => [sx * (1.1 - k * 0.85), k * 7, sz * (1.1 - k * 0.85)];
      const bar = (a: [number, number, number], b: [number, number, number], r: number) => {
        const [p, q] = [new THREE.Vector3(...a), new THREE.Vector3(...b)];
        const e = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), q.clone().sub(p).normalize()));
        const c = p.clone().add(q).multiplyScalar(0.5);
        m.add(new THREE.CylinderGeometry(r, r, p.distanceTo(q), 8), 0xb8a894, { at: [c.x, c.y, c.z], rot: [e.x, e.y, e.z], finish: 'wood' });
      };
      const C = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
      C.forEach(([x, z], i) => {
        const [nx, nz] = C[(i + 1) % 4];
        bar(leg(0, x, z), leg(1, x, z), 0.075);
        for (let s = 0; s < 4; s++) {
          bar(leg(s / 4, x, z), leg((s + 1) / 4, nx, nz), 0.035);
          bar(leg((s + 1) / 4, x, z), leg((s + 1) / 4, nx, nz), 0.045);
        }
      });
      m.add(new THREE.BoxGeometry(0.4, 0.4, 1.3), 0x73809c, { at: [0, 7.2, 0], finish: 'metal' });
      m.add(cutout([[0, -0.2], [1.5, -0.6], [1.5, 0.6], [0, 0.2]], 0.05), RED, { at: [0, 7.3, -0.6], rot: [0, Math.PI / 2, 0] });
      return m;
    }),
  );
  const rotor = cachedModel('farm-rotor', () => {
    const m = new Model();
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * TAU;
      m.add(cutout([[-0.08, 0.35], [0.08, 0.35], [0.27, 1.65], [-0.27, 1.65]], 0.03, 0.01), i % 2 ? 0xe9edf6 : 0xd8584a, { at: [0, 0, 0], rot: [0, 0.32, a], roughness: 0.4 });
    }
    m.add(new THREE.TorusGeometry(1.3, 0.035, 8, 64), 0x73809c, { finish: 'metal' });
    return m.add(new THREE.SphereGeometry(0.2, 20, 14), 0x73809c, { finish: 'metal' });
  });
  rotor.position.set(0, 7.2, 0.75);
  group.add(rotor);
  return { group, rotor };
}

function cow(): THREE.Mesh {
  return cachedModel('farm-cow', () => {
    const m = new Model();
    const body = blend(0.18, block([0, 0.95, 0], [0.36, 0.36, 0.66], 0.3), limb([0, 1.1, 0.5], [0, 1.25, 0.85], 0.24, 0.2), mirror(limb([0.23, 0.8, 0.46], [0.24, 0.1, 0.48], 0.13, 0.09)), mirror(limb([0.24, 0.8, -0.48], [0.25, 0.1, -0.5], 0.15, 0.09)), ellipsoid([0, 0.6, -0.25], [0.2, 0.14, 0.2]));
    m.sculpt(body, 0xf4eee6, { cell: 0.05, min: [-0.6, 0, -0.9], max: [0.6, 1.55, 1.15], finish: 'fur', paint: (c, x, y, z) => (toward(c, 0x33262e, rolling(x * 2.6 + 9, y * 2.4 + z * 2.6, 5) > 0.55 ? 0.95 : 0), toward(c, 0xe89aa0, y < 0.62 && Math.abs(z + 0.25) < 0.2 && Math.abs(x) < 0.2 ? 0.8 : 0), toward(c, 0x2a1f26, y < 0.14 ? 1 : 0)) });
    m.sculpt(blend(0.1, ellipsoid([0, 1.36, 0.95], [0.21, 0.23, 0.24]), ellipsoid([0, 1.24, 1.16], [0.17, 0.13, 0.16])), 0xf4eee6, { cell: 0.04, min: [-0.35, 1, 0.6], max: [0.35, 1.7, 1.4], paint: (c, x, y, z) => (toward(c, 0xf0a8a4, THREE.MathUtils.smoothstep(z, 1.1, 1.18)), toward(c, 0x33262e, x > 0.04 && y > 1.32 && z < 1.12 ? 0.95 : 0)) });
    m.pair(new THREE.SphereGeometry(0.04, 12, 8), 0x17121c, { at: [0.13, 1.42, 1.13], roughness: 0.1 });
    m.pair(new THREE.SphereGeometry(0.025, 8, 6), 0x9a4a52, { at: [0.06, 1.26, 1.315] });
    m.pair(new THREE.SphereGeometry(0.12, 14, 10), 0xf0b4a8, { at: [0.29, 1.45, 0.88], scale: [1.2, 0.5, 0.7], rot: [0, 0, -0.3] });
    m.pair(new THREE.ConeGeometry(0.045, 0.18, 10), 0xe8d8b0, { at: [0.13, 1.63, 0.9], rot: [0, 0, -0.35] });
    m.add(new THREE.CapsuleGeometry(0.03, 0.6, 4, 8), 0xf4eee6, { at: [0, 0.9, -0.74], rot: [0.15, 0, 0] });
    m.add(new THREE.SphereGeometry(0.08, 10, 8), 0x33262e, { at: [0, 0.55, -0.79], scale: [1, 1.5, 1], finish: 'fur' });
    m.add(new THREE.SphereGeometry(0.085, 14, 10), 0xffc53d, { ...GOLD, at: [0, 1.0, 1.0] });
    return m;
  });
}

function bale(): THREE.Mesh {
  return cachedModel('farm-bale', () => {
    const g = new THREE.CylinderGeometry(0.85, 0.85, 1.3, 48, 6);
    const m = new Model().add(g, 0xe0b04a, { at: [0, 0.85, 0], rot: [0, 0, Math.PI / 2], finish: 'fur' });
    for (const s of [-1, 1]) for (let i = 1; i < 5; i++) m.add(new THREE.TorusGeometry(i * 0.17, 0.035, 6, 32), 0xa87c2c, { at: [s * 0.66, 0.85, 0], rot: [0, Math.PI / 2, 0] });
    for (const x of [-0.35, 0.35]) m.add(new THREE.TorusGeometry(0.86, 0.025, 6, 48), 0x8a5a2a, { at: [x, 0.85, 0], rot: [0, Math.PI / 2, 0] });
    return m;
  });
}

function scarecrow(): THREE.Mesh {
  return cachedModel('farm-scarecrow', () => {
    const m = new Model();
    m.add(new THREE.CylinderGeometry(0.06, 0.07, 2.6, 8), 0x7a5238, { at: [0, 1.3, 0], finish: 'wood' });
    m.add(new THREE.CylinderGeometry(0.05, 0.05, 2, 8), 0x7a5238, { at: [0, 1.75, 0], rot: [0, 0, Math.PI / 2], finish: 'wood' });
    m.add(lathe([[0.36, 0.95], [0.3, 1.5], [0.2, 1.95], [0, 1.98]], 24), 0x3f6fb0, { finish: 'fabric' });
    m.pair(new THREE.CylinderGeometry(0.11, 0.15, 0.65, 14), 0x3f6fb0, { at: [0.48, 1.75, 0], rot: [0, 0, 1.45], finish: 'fabric' });
    for (const x of [-0.92, 0.92]) for (let i = 0; i < 6; i++) m.add(new THREE.ConeGeometry(0.025, 0.35, 4), 0xe8c05a, { at: [x, 1.72, 0], rot: [i, 0, x > 0 ? -1.6 + (i % 3) * 0.3 : 1.6 - (i % 3) * 0.3] });
    m.add(new THREE.SphereGeometry(0.27, 24, 18), 0xd8b078, { at: [0, 2.22, 0], finish: 'fabric' });
    m.pair(new THREE.SphereGeometry(0.045, 10, 8), 0x2a1f26, { at: [0.1, 2.27, 0.24], roughness: 0.2 });
    m.add(new THREE.TorusGeometry(0.1, 0.018, 6, 16, Math.PI), 0x2a1f26, { at: [0, 2.17, 0.25], rot: [0, 0, Math.PI] });
    m.add(lathe([[0.52, 2.38], [0.54, 2.42], [0.26, 2.46], [0.12, 2.95], [0, 3]], 28), 0x8a5a2a, { finish: 'fabric' });
    return m.add(new THREE.TorusGeometry(0.255, 0.04, 8, 28), RED, { at: [0, 2.49, 0], rot: [Math.PI / 2, 0, 0] });
  });
}

function fence(): THREE.Mesh {
  return cachedModel('farm-fence', () => {
    const m = new Model();
    for (const y of [0.45, 0.85]) m.add(new THREE.BoxGeometry(2.3, 0.14, 0.07), 0xd8c8ae, { at: [0, y, 0.06], rot: [0, 0, (y - 0.6) * 0.04], finish: 'wood' });
    return m.add(new THREE.BoxGeometry(0.16, 1.15, 0.16), 0xc4b092, { at: [-1.1, 0.55, 0], finish: 'wood' });
  });
}

export function buildFarm(scene: THREE.Scene, R: number): (t: number) => void {
  stage(scene, {
    sky: [0x101a48, 0x3f4a8c], clouds: 0, sun: [-6, 12, 5], sunColor: 0xbcd0ff, sunPower: 2.5,
    fill: [0x8fa8ff, 0x6a5a78, 0.8], fog: [0x27305f, 24, 70], shadow: 20,
  });
  scene.add(starfield(), ground(R));

  const clear: [number, number, number][] = [[-8.5, -14.4, 5.8], [-14.5, -16, 2.6], [9.5, -13.5, 2.6], [0, -13, 2.4], [15.5, -7, 5.2]];
  const stalks: Spot[] = [];
  for (let i = 0; stalks.length < 3000 && i < 9000; i++) {
    const [x, z] = [(hash(i * 1.37) - 0.5) * 50, -26 + hash(i * 2.91) * 38];
    const r = Math.hypot(x, z);
    if (r < R + 0.35 || clear.some(([cx, cz, cr]) => Math.hypot(x - cx, z - cz) < cr)) continue;
    // Thick right at the rim of the circle, so its edge reads as a wall of wheat.
    if (r > R + 5 && hash(i * 7.7) > 0.72) continue;
    stalks.push({ at: [x, -0.05, z], s: 0.85 + hash(i * 3) * 0.4, ry: i, rx: (hash(i * 5) - 0.5) * 0.24, rz: (hash(i * 6) - 0.5) * 0.24 });
  }
  for (let i = 0; i < 260; i++) {
    const a = (i / 260) * TAU;
    const r = R + 0.25 + hash(i) * 0.35;
    stalks.push({ at: [Math.cos(a) * r, -0.05, Math.sin(a) * r], s: 0.85 + hash(i * 3) * 0.3, ry: i });
  }
  scene.add(scatter(wheat(), stalks, false));

  const put = (o: THREE.Object3D, x: number, z: number, ry = 0, s = 1) => {
    o.position.set(x, 0, z);
    o.rotation.y = ry;
    o.scale.setScalar(s);
    scene.add(o);
    return o;
  };
  put(barn(), -8.5, -14.4, 0.25);
  put(silo(), -14.5, -16);
  const pump = windPump();
  put(pump.group, 9.5, -13.5, -0.3, 0.85);
  put(scarecrow(), -10.6, -3.6, 0.7, 1.05);
  put(leafy(2, 0x2f6b48, 0x6fa85a), 17, -14, 0, 1.6);
  put(leafy(5, 0x2f6b48, 0x6fa85a), 1.5, -19, 0, 1.8);
  scene.add(scatter(bale(), [{ at: [-3.4, 0, -11.8], ry: 0.4 }, { at: [3.4, 0, -12.6], ry: -0.5 }, { at: [4.6, 0, -11.6], ry: 1.2, s: 0.9 }, { at: [-11.5, 0, 3.8], ry: 1 }, { at: [11.2, 0, 5.2], ry: 0.3 }]));
  const cows = [[13.6, -8.4, -1], [16.4, -5.6, -2.2], [17, -9, 0.6], [12.4, -4.6, -1.9]].map(([x, z, ry]) => put(cow(), x, z, ry));
  scene.add(scatter(fence(), Array.from({ length: 9 }, (_, i) => ({ at: [11.4 + (i % 5) * 2.25, 0, i < 5 ? -2.2 : -11.4] as const }))));

  lamp(scene, 0xffa24a, 45, 14, [-7.2, 2.4, -8.6]);
  const spill = glow(0xffa040, 9, 0.35);
  spill.position.set(-7.4, 2.2, -10.4);
  scene.add(spill, mist(0x5a6ab0, 0.25, { layers: 2, step: 0.5, density: 0.22, light: 0xaab8f0, scale: 0.12, size: 90 }));

  // Fireflies.
  const flies = new THREE.InstancedMesh(new THREE.SphereGeometry(0.05, 6, 5), neon(0xd8ff7a, 3), 46);
  flies.frustumCulled = false;
  scene.add(flies);
  const o = new THREE.Object3D();
  return (t) => {
    pump.rotor.rotation.z = -t * 1.6;
    cows.forEach((c, i) => (c.rotation.z = Math.sin(t * 0.9 + i) * 0.02));
    for (let i = 0; i < 46; i++) {
      const a = hash(i) * TAU + t * 0.05;
      const r = 8.5 + hash(i * 3) * 8;
      o.position.set(Math.cos(a) * r + Math.sin(t * 0.7 + i) * 0.6, 1.2 + Math.sin(t + i * 2) * 0.5, Math.sin(a) * r + Math.cos(t * 0.6 + i) * 0.6);
      o.scale.setScalar(Math.max(0.01, Math.sin(t * 2 + i * 1.7)));
      o.updateMatrix();
      flies.setMatrixAt(i, o.matrix);
    }
    flies.instanceMatrix.needsUpdate = true;
  };
}

export interface Saucer {
  /** Beam cone, floor spot and its light; show and hide together. */
  beam: THREE.Group;
  update(t: number, on: boolean): void;
}

/** Hammered-copper saucer with a glass canopy, built around `ufo`'s origin. */
export function buildSaucer(ufo: THREE.Group, height: number, beamR: number): Saucer {
  ufo.add(
    cachedModel('saucer', () => {
      const m = new Model();
      const hull = { metalness: 0.7, roughness: 0.28, glow: 0.05 };
      m.add(lathe([[0, -0.5], [0.5, -0.52], [0.62, -0.42], [1.15, -0.3], [1.68, -0.06], [1.72, 0.02], [1.6, 0.1], [1.05, 0.26], [0.92, 0.36], [0.86, 0.28], [0, 0.2]], 96), 0x9fb4d8, { ...hull, paint: (c, x, y, z) => toward(c, 0x4a5a94, y < -0.05 ? 0.55 : (Math.floor((Math.atan2(z, x) / TAU) * 12 + 12) % 2) * 0.3) });
      m.add(new THREE.TorusGeometry(1.7, 0.09, 14, 96), 0xe88a3c, { ...hull, rot: [Math.PI / 2, 0, 0] });
      m.add(new THREE.TorusGeometry(0.92, 0.07, 12, 72), 0xe88a3c, { ...hull, at: [0, 0.35, 0], rot: [Math.PI / 2, 0, 0] });
      for (let i = 0; i < 24; i++) {
        const a = (i / 24) * TAU;
        m.add(new THREE.SphereGeometry(0.03, 8, 6), 0xf2d2a0, { ...hull, at: [Math.cos(a) * 1.52, 0.135, Math.sin(a) * 1.52] });
      }
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * TAU + 0.5;
        m.add(cutout([[0, 0], [0.7, -0.1], [0.95, 0.4], [0.75, 0.42]], 0.07, 0.02), 0xe88a3c, { ...hull, at: [Math.cos(a) * 1.05, 0.15, Math.sin(a) * 1.05], rot: [0, -a, 0] });
      }
      // The lens the beam comes out of.
      m.add(new THREE.TorusGeometry(0.5, 0.07, 12, 48), 0x4a5a94, { ...hull, at: [0, -0.52, 0], rot: [Math.PI / 2, 0, 0] });
      m.add(new THREE.SphereGeometry(0.44, 32, 16), 0x9affc8, { at: [0, -0.5, 0], scale: [1, 0.3, 1], glow: 1.8 });
      return m;
    }),
  );
  const dome = new THREE.Mesh(new THREE.SphereGeometry(0.88, 48, 24, 0, TAU, 0, Math.PI / 2), toon(0x9fe8ff, { roughness: 0.04, transparent: true, opacity: 0.1 }));
  (dome.material as THREE.Material).depthWrite = false;
  dome.scale.y = 1.25;
  dome.position.y = 0.32;
  ufo.add(dome);
  const lights = Array.from({ length: 10 }, (_, i) => {
    const a = (i / 10) * TAU;
    const l = new THREE.Mesh(new THREE.SphereGeometry(0.1, 14, 10), neon(0xffffff, 1));
    l.position.set(Math.cos(a) * 1.36, -0.21, Math.sin(a) * 1.36);
    ufo.add(l);
    return l;
  });
  const under = glow(0x9affc8, 2.6, 0.5);
  under.position.y = -0.6;
  ufo.add(under);

  const beam = new THREE.Group();
  const cone: Shaft = shaft(0.42, beamR, height - 0.5, 0x8affc0, 0.75, 1);
  cone.position.y = -0.5;
  const inner: Shaft = shaft(0.2, beamR * 0.6, height - 0.5, 0xf0fff0, 0.4, 0.6);
  inner.position.y = -0.5;
  const spot = glow(0x8affc0, beamR * 3.6, 0.85);
  // A ring on the ground marks exactly where the beam catches.
  const ring = new THREE.Mesh(new THREE.TorusGeometry(beamR, 0.05, 8, 72), neon(0xb0ffd8, 2.4));
  ring.rotation.x = Math.PI / 2;
  ring.position.y = -height + 0.08;
  spot.position.y = -height + 0.4;
  beam.add(cone, inner, spot, ring);
  lamp(beam, 0x8affc0, 60, 9, [0, -height + 2, 0]);
  ufo.add(beam);

  const c = [new THREE.Color(0xff5a4a), new THREE.Color(0x4affc0), new THREE.Color(0xffd23a)];
  return {
    beam,
    update(t, on) {
      lights.forEach((l, i) => {
        const k = 0.6 + 2.2 * Math.max(0, Math.sin(t * (on ? 16 : 6) - i * 1.25)) ** 2;
        (l.material as THREE.MeshBasicMaterial).color.copy(c[i % 3]).multiplyScalar(k);
      });
      ring.scale.setScalar(1 + Math.sin(t * 18) * 0.02);
    },
  };
}
