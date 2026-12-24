import * as THREE from 'three';
import { cachedModel, Model } from '../render/model';
import { bevelBox, bevelCylinder } from '../render/refine';
import { addBarrel, beam, broadleaf, bunting, conifer, cord, dice, fbm2, flowers, grassTuft, ground, noise2, boulder, scatterStrips, sheet, smooth, type Spot } from './landscape';

/*
 * Raft Rally's river: twin channels through an autumn valley, split by a
 * gravel spit, with a camp and a water mill on the banks.
 */

export interface River {
  /** Half-width of the gravel spit, and where the outer bank begins. */
  spit: number;
  bank: number;
  /** z where the course ends. */
  end: number;
}

const FAR = -62;
const NEAR = 26;

/** Height of the land; negative is under water. */
export function landY(r: River, x: number, z: number): number {
  const a = Math.abs(x);
  if (a < r.spit + 0.6) return 0.16 + noise2(x * 3, z * 1.5, 4) * 0.12 - smooth(a, r.spit * 0.4, r.spit + 0.35) * 0.9;
  const edge = r.bank + (noise2(z * 0.35, x > 0 ? 9 : 2, 6) - 0.2) * 0.55;
  if (a < edge - 0.5) return -0.75;
  const rise = smooth(a, edge - 0.25, edge + 0.7) * 1.15 - 0.72;
  const hills = smooth(a, edge + 2.5, edge + 22) * (2.5 + fbm2(x * 0.06, z * 0.05, 31) * 11);
  return rise + hills + (fbm2(x * 0.5, z * 0.5, 13) - 0.5) * 0.35 * smooth(a, edge, edge + 1.5);
}

export function makeValley(r: River): THREE.Mesh {
  const turf = new THREE.Color(0x7d9a3a);
  const gold = new THREE.Color(0xc9a03c);
  const rust = new THREE.Color(0xb2622c);
  const gravel = new THREE.Color(0xc9a77c);
  const mud = new THREE.Color(0x5d4430);
  return ground('raftrally', {
    x: [-58, 58],
    z: [r.end + FAR, NEAR],
    cells: [160, 360],
    dense: [1.7, 1],
    height: (x, z) => landY(r, x, z),
    color: 0x7d9a3a,
    paint: (c, x, z, y) => {
      const n = fbm2(x * 0.28, z * 0.28, 5);
      c.copy(turf).lerp(gold, smooth(n, 0.42, 0.62) * 0.8).lerp(rust, smooth(fbm2(x * 0.4, z * 0.4, 9), 0.55, 0.72) * 0.75);
      c.lerp(gravel, 1 - smooth(y + (n - 0.5) * 0.3, 0.12, 0.36)).lerp(mud, 0.75 * (1 - smooth(y, -0.16, 0.06)));
    },
  });
}

/** Everything growing or lying on the banks. */
export function makeWoods(r: River): THREE.Group {
  const g = new THREE.Group();
  const d = dice(404);
  const start = NEAR - 6;
  const stop = r.end + FAR + 6;
  const spots = (n: number, from: number, to: number, s: [number, number], sink = 0.1): Spot[] =>
    Array.from({ length: n }, (_, i): Spot => {
      const z = start + ((stop - start) * (i + d(0, 0.9))) / n;
      const x = (i % 2 ? 1 : -1) * (r.bank + from + d() ** 1.6 * (to - from));
      return { at: [x, landY(r, x, z) - sink, z], ry: d(0, 6.28), s: d(...s) };
    }).filter(({ at: [x, , z] }) => !LANDMARKS.some((l) => Math.hypot(x - l.x, z - l.z) < 5.5));
  g.add(
    scatterStrips(broadleaf(1, 0xd8641e, undefined, 0.18), spots(34, 2, 15, [0.95, 1.4])),
    scatterStrips(broadleaf(2, 0xe39a1c, undefined, 0.18), spots(34, 2, 16, [0.9, 1.35])),
    scatterStrips(broadleaf(3, 0xb52f26, undefined, 0.18), spots(26, 2.2, 14, [0.85, 1.25])),
    scatterStrips(conifer(0, 0x2f6b46, false, 0.2), spots(54, 3, 26, [1.2, 2])),
    scatterStrips(conifer(1, 0x3d7a3f, false, 0.2), spots(46, 5, 28, [1.3, 2.1])),
    scatterStrips(boulder(5, 0x8f8a94, 0x7d8f3a, 0.13), spots(46, -0.1, 4, [0.25, 0.75], 0.08)),
    scatterStrips(grassTuft(0x5f7a2a, 0xd8c050), spots(420, 0.35, 5, [0.9, 1.9], 0.03), 30, false),
    scatterStrips(flowers(0xf4f0ff), spots(70, 0.7, 4, [1.1, 1.7], 0.02), 30, false),
  );
  // Reeds and pebbles down the spit.
  const middle: Spot[] = [];
  const stones: Spot[] = [];
  for (let z = start; z > stop; z -= d(0.7, 2)) {
    const x = d(-0.28, 0.28);
    if (d() < 0.6) middle.push({ at: [x, 0.08, z], ry: d(0, 6), s: d(1, 1.9) });
    else stones.push({ at: [x, 0.1, z], ry: d(0, 6), s: d(0.14, 0.32) });
  }
  g.add(scatterStrips(grassTuft(0x4f7d3a, 0xcfd06a), middle, 30, false), scatterStrips(boulder(8, 0xa39a94, 0x7d8f3a, 0.17), stones));
  return g;
}

/** Clearings kept free of trees: camp, mill, and the far camp. */
const LANDMARKS = [
  { x: -12.5, z: -33 },
  { x: 11.2, z: -72 },
  { x: -12.5, z: -112 },
];

export function makeCamp(r: River, which: 0 | 2): THREE.Group {
  const { x, z } = LANDMARKS[which];
  const g = new THREE.Group();
  g.add(
    cachedModel('raft:camp', () => {
      const m = new Model();
      const stripes = [0xf3e2bd, 0xc23b36];
      // Ridge tent: two striped slopes over a pole frame.
      for (const s of [-1, 1]) {
        m.add(
          sheet(40, 14, (u, v) => [s * 3 * (u - 0.5), 1.9 * v + 0.02 - Math.sin(v * Math.PI) * 0.12, s * (1.25 * (1 - v))]),
          0xffffff,
          { finish: 'fabric', paint: (c, px) => void c.setHex(stripes[Math.floor((px + 3) * 2.5) % 2]) },
        );
      }
      m.add(new THREE.CylinderGeometry(0.04, 0.04, 3.4, 10), 0x7a5138, { at: [0, 1.92, 0], rot: [0, 0, Math.PI / 2], finish: 'wood', grain: 'x' });
      for (const e of [-1.45, 1.45]) for (const s of [-1, 1]) m.add(new THREE.CylinderGeometry(0.035, 0.04, 2.35, 10), 0x7a5138, { at: [e, 1.05, s * 0.6], rot: [-s * 0.58, 0, 0], finish: 'wood' });
      // Fire ring.
      for (let i = 0; i < 9; i++) m.add(new THREE.DodecahedronGeometry(0.16, 1), 0x7d7884, { at: [3 + Math.cos(i * 0.7) * 0.5, 0.06, 0.9 + Math.sin(i * 0.7) * 0.5], finish: 'stone' });
      for (let i = 0; i < 4; i++) m.add(new THREE.CylinderGeometry(0.06, 0.07, 0.8, 10), 0x4a2c20, { at: [3, 0.17, 0.9], rot: [1.2, i * 1.57, 0.2], finish: 'wood' });
      m.add(new THREE.ConeGeometry(0.2, 0.62, 12), 0xff8a2a, { at: [3, 0.42, 0.9], glow: 2 });
      m.add(new THREE.ConeGeometry(0.12, 0.42, 12), 0xffdc6a, { at: [3.08, 0.36, 0.98], glow: 2.6 });
      addBarrel(m, [2.05, 0, -0.75], 0.27, 0.68);
      m.add(new THREE.CylinderGeometry(0.2, 0.22, 1.4, 16), 0x7b4f36, { at: [3.3, 0.2, 2.1], rot: [0, 0.3, Math.PI / 2], finish: 'wood', grain: 'x' });
      return m;
    }),
  );
  g.position.set(x, landY(r, x + 2, z), z);
  g.rotation.y = -0.35;
  return g;
}

/** Stone-footed mill with a shingled roof. The wheel dips into the river and turns on its own. */
export function makeMill(): { group: THREE.Group; wheel: THREE.Mesh } {
  const { x, z } = LANDMARKS[1];
  const group = new THREE.Group();
  group.add(
    cachedModel('raft:mill', () => {
      const m = new Model();
      m.add(bevelBox(3.4, 2.2, 4, 0.1), 0x8e8894, { at: [0, 0.5, 0], finish: 'stone' });
      m.add(bevelBox(3.2, 2.1, 3.8, 0.05), 0xe8d3a8, { at: [0, 2.5, 0], finish: 'plaster' });
      for (const sx of [-1, 1]) {
        for (const pz of [-1.86, -0.6, 0.6, 1.86]) beam(m, [0.18, 2.1, 0.18], 0x5d3a28, [sx * 1.58, 2.5, pz]);
        beam(m, [0.2, 0.2, 4], 0x5d3a28, [sx * 1.6, 1.6, 0]);
        beam(m, [0.2, 0.2, 4], 0x5d3a28, [sx * 1.6, 3.5, 0]);
        for (let i = 0; i < 9; i++) for (let k = 0; k < 11; k++) m.add(bevelBox(0.42, 0.06, 0.42, 0.02), [0x8c3b2c, 0x7a3228, 0xa04a34][(i * 3 + k * 5) % 3], { at: [sx * (2 - i * 0.235), 3.4 + i * 0.2, -2.1 + k * 0.42 + (i % 2) * 0.12], rot: [0, 0, -sx * 0.66], finish: 'wood' });
      }
      for (const sz of [-1, 1]) {
        const s = new THREE.Shape([new THREE.Vector2(-1.6, 0), new THREE.Vector2(1.6, 0), new THREE.Vector2(0, 1.55)]);
        m.add(new THREE.ExtrudeGeometry(s, { depth: 0.12, bevelEnabled: false }), 0xd9bf90, { at: [0, 3.52, sz * 1.84 - 0.06], finish: 'plaster' });
        for (const px of [-1.5, 0, 1.5]) beam(m, [0.18, 2.1, 0.16], 0x5d3a28, [px, 2.5, sz * 1.88]);
        beam(m, [3.3, 0.2, 0.18], 0x5d3a28, [0, 3.52, sz * 1.9]);
      }
      for (const pz of [-0.95, 0.95]) {
        m.add(bevelBox(0.12, 0.85, 0.75, 0.03), 0x5d3a28, { at: [-1.6, 2.6, pz], finish: 'wood' });
        m.add(new THREE.BoxGeometry(0.13, 0.66, 0.56), 0xffc766, { at: [-1.62, 2.6, pz], glow: 1 });
        beam(m, [0.15, 0.66, 0.05], 0x5d3a28, [-1.63, 2.6, pz]);
      }
      m.add(new THREE.CylinderGeometry(0.13, 0.13, 2.2, 16), 0x5d3a28, { at: [-2.4, 0.95, 0], rot: [0, 0, Math.PI / 2], finish: 'wood', grain: 'x' });
      return m;
    }),
  );
  group.position.set(x, 0, z);
  const wheel = cachedModel('raft:millwheel', () => {
    const m = new Model();
    for (const s of [-0.38, 0.38]) {
      for (const R of [1.55, 1.15]) m.add(new THREE.TorusGeometry(R, 0.07, 8, 56), 0x6d452f, { at: [s, 0, 0], rot: [0, Math.PI / 2, 0], finish: 'wood' });
      for (let i = 0; i < 4; i++) beam(m, [0.09, 3.1, 0.12], 0x7d5038, [s, 0, 0], [(i / 4) * Math.PI, 0, 0]);
    }
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2;
      beam(m, [0.86, 0.5, 0.06], 0x8f6040, [0, Math.cos(a) * 1.42, Math.sin(a) * 1.42], [a, 0, 0]);
    }
    return m;
  });
  wheel.position.set(x - 2.95, 0.95, z);
  return { group, wheel };
}

/** Finish gate: log posts, checkered canvas, pennants and beacon bowls. */
export function makeFinish(half: number): THREE.Mesh {
  return cachedModel('raft:finish', () => {
    const m = new Model();
    for (const x of [-half, 0, half]) {
      const h = x ? 5.1 : 4.7;
      m.add(new THREE.CylinderGeometry(0.2, 0.26, h + 0.8, 18), 0x8a5636, { at: [x, h / 2 - 0.4, 0], finish: 'wood' });
      for (const y of [0.7, 3.2, 4.3]) for (let i = 0; i < 3; i++) m.add(new THREE.TorusGeometry(0.235, 0.032, 8, 26), 0xd9b77a, { at: [x, y + i * 0.06, 0], rot: [Math.PI / 2, 0, 0], finish: 'fabric' });
      if (!x) continue;
      m.add(bevelCylinder(0.42, 0.2, 0.28, 28, 0.05), 0x4a4652, { at: [x, h + 0.1, 0], finish: 'metal' });
      m.add(new THREE.ConeGeometry(0.27, 0.75, 14), 0xff8a2a, { at: [x, h + 0.55, 0], glow: 2 });
      m.add(new THREE.ConeGeometry(0.16, 0.5, 12), 0xffe07a, { at: [x + 0.05, h + 0.48, 0.1], glow: 2.6 });
    }
    m.add(new THREE.CylinderGeometry(0.15, 0.15, half * 2 + 0.7, 16), 0x9a6340, { at: [0, 4.5, 0], rot: [0, 0, Math.PI / 2], finish: 'wood', grain: 'x' });
    const cols = 44;
    const w = half * 2 - 0.5;
    m.add(
      sheet(cols * 5, 20, (u, v) => [-w / 2 + u * w, 3.25 + v * 1.15 - Math.sin(u * Math.PI * 4) ** 2 * 0.07 * (1 - v), 0.17 + Math.sin(u * 34) * 0.05 * (1 - v)]),
      0xfff4dc,
      { finish: 'fabric', paint: (c, x, y) => ((Math.floor((x + w / 2) / (w / cols)) + Math.floor((y - 3.18) / 0.3)) % 2 ? void c.setHex(0x2b2440) : undefined) },
    );
    return m;
  });
}

export function makePennants(half: number, z: number): THREE.Mesh {
  const mesh = bunting('raft', [-half - 1.6, 5.4, 0], [half + 1.6, 5.4, 0], 22, [0xd9402f, 0xf4b32c, 0x2f9c94, 0xfff0d0], 0.35, 0.5);
  mesh.position.z = z;
  return mesh;
}

/** Four lashed logs with cloth straps, a mast and a pennant in the crew's color. */
export function makeRaft(color: number, len: number): THREE.Mesh {
  return cachedModel(`raft:raft:${color}`, () => {
    const m = new Model();
    const cream = 0xe8c48e;
    for (let i = 0; i < 4; i++) {
      const x = -0.75 + i * 0.5;
      const l = len * 2 + (i % 2 ? -0.14 : 0.1);
      m.add(new THREE.CylinderGeometry(0.25, 0.25, l, 24, 1, true), [0x8f5c38, 0x9b6640, 0x85532f, 0x9a6238][i], { at: [x, 0, 0], rot: [Math.PI / 2, 0, 0], finish: 'wood', grain: 'z' });
      for (const s of [-1, 1]) {
        m.add(bevelCylinder(0.235, 0.25, 0.06, 28, 0.03), cream, { at: [x, 0, s * (l / 2 + 0.02)], rot: [(s * Math.PI) / 2, 0, 0], finish: 'wood' });
        for (const R of [0.08, 0.15]) m.add(new THREE.TorusGeometry(R, 0.01, 6, 26), 0xb8844e, { at: [x, 0, s * (l / 2 + 0.052)] });
      }
    }
    for (const z of [-len + 0.3, len - 0.3]) {
      m.add(bevelBox(2.14, 0.07, 0.3, 0.03), color, { at: [0, 0.27, z], finish: 'fabric' });
      for (const s of [-1, 1]) m.add(bevelBox(0.07, 0.36, 0.3, 0.03), color, { at: [s * 1.045, 0.1, z], finish: 'fabric' });
      for (const k of [-0.2, 0.2]) cord(m, [[-1.06, 0.05, z + k], [-0.75, 0.29, z + k], [-0.5, 0.2, z + k], [-0.25, 0.29, z + k], [0, 0.2, z + k], [0.25, 0.29, z + k], [0.5, 0.2, z + k], [0.75, 0.29, z + k], [1.06, 0.05, z + k]], 0.03, 0xe0c084);
    }
    // Mast and swallowtail pennant streaming astern.
    const mz = len - 0.2;
    m.add(new THREE.CylinderGeometry(0.035, 0.05, 1.7, 14), 0x6d4630, { at: [0, 1.0, mz], finish: 'wood' });
    m.add(new THREE.SphereGeometry(0.07, 18, 12), 0xffc53d, { at: [0, 1.88, mz], finish: 'metal' });
    const tail = (u: number, v: number) => (u > 0.75 ? 0.5 + (v - 0.5) * (1 + (u - 0.75) * 0.2) : v);
    for (const flip of [1, -1]) {
      m.add(
        sheet(24, 8, (u0, v) => {
          const u = flip > 0 ? u0 : 1 - u0;
          return [0.03 + u * (0.95 - 0.28 * smooth(u, 0.6, 1) * (1 - Math.abs(v - 0.5) * 2)), 1.35 + tail(u, v) * 0.42 - u * 0.05, mz + Math.sin(u * 7) * 0.07 * u + flip * 0.006];
        }),
        color,
        { finish: 'fabric', paint: (c, _x, y) => void (Math.abs(y - 1.54) < 0.055 && c.setHex(0xfff0d0)) },
      );
    }
    addBarrel(m, [-0.68, 0.22, len - 0.42], 0.17, 0.42);
    return m;
  });
}

/** Rope-laced hide drum; its center is at the origin. */
export function makeDrum(color: number): THREE.Mesh {
  return cachedModel(`raft:drum:${color}`, () => {
    const m = new Model();
    m.add(new THREE.LatheGeometry([[0, -0.16], [0.2, -0.16], [0.27, -0.03], [0.28, 0.08], [0.27, 0.14]].map(([x, y]) => new THREE.Vector2(x, y)), 40), color, { finish: 'wood' });
    m.add(bevelCylinder(0.275, 0.285, 0.05, 40, 0.02), 0xf6e4c0, { at: [0, 0.145, 0], roughness: 0.6 });
    m.add(new THREE.TorusGeometry(0.285, 0.022, 8, 40), 0xd9b77a, { at: [0, 0.11, 0], rot: [Math.PI / 2, 0, 0], finish: 'fabric' });
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      m.add(new THREE.CylinderGeometry(0.01, 0.01, 0.25, 6), 0xf0dcae, { at: [Math.cos(a) * 0.262, 0, Math.sin(a) * 0.262], rot: [0.15 * Math.sin(a) * -1, 0, i % 2 ? 0.32 : -0.32] });
    }
    return m;
  });
}

/** Carved paddle hanging down from its grip at the origin. */
export function makePaddle(color: number): THREE.Mesh {
  return cachedModel(`raft:paddle:${color}`, () => {
    const m = new Model();
    m.add(new THREE.CylinderGeometry(0.032, 0.036, 1.7, 14), 0xa56e42, { at: [0, -0.35, 0], finish: 'wood' });
    m.add(new THREE.CapsuleGeometry(0.042, 0.18, 6, 14), 0x7d4a2c, { at: [0, 0.52, 0], rot: [Math.PI / 2, 0, 0], finish: 'wood' });
    m.add(new THREE.SphereGeometry(1, 28, 20), color, { at: [0, -1.2, 0], scale: [0.035, 0.36, 0.165], roughness: 0.35, paint: (c, _x, y) => void (y < -0.55 && y > -0.75 && c.setHex(0xfff0d0)) });
    return m;
  });
}
