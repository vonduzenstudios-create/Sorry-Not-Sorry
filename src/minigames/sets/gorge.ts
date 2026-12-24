import * as THREE from 'three';
import { cachedModel, Model } from '../../render/model';
import { blend, block, type Sdf } from '../../render/sculpt';
import { Bits, BRASS, bunting, cutout, flame, glow, GOLD, hang, hash, lamp, lathe, lava, neon, rock, rope, scatter, smooth, stage, TAU, toward, tube, type Spot } from '../scenic';

/** Bridge Burn: a rope bridge between basalt cliffs, with a river of lava below. */

const LAVA_Y = -15;
const HOT = 0xff5a1c;

function column(): THREE.Mesh {
  return cachedModel('gorge-column', () => {
    // One unit tall, hanging down from y = 0, so its scale sets how deep it goes.
    const g = new THREE.CylinderGeometry(0.97, 0.97, 1, 6, 8).toNonIndexed();
    g.computeVertexNormals();
    const cap = new THREE.CylinderGeometry(0.86, 0.97, 0.012, 6).toNonIndexed();
    cap.computeVertexNormals();
    const m = new Model();
    m.add(g, 0x5a4a5e, { at: [0, -0.5, 0], finish: 'stone', paint: (c, _x, y) => (toward(c, 0x2a1c2c, smooth(-y, -0.2, 0.3) * 0.7), toward(c, 0xc8401c, smooth(-y, 0.32, 0.5) * 0.55)) });
    return m.add(cap, 0x7a6674, { at: [0, 0.006, 0], finish: 'stone' });
  });
}

function terrace(len: number, seed: number): THREE.Mesh {
  return cachedModel(`gorge-terrace:${len}:${seed}`, () => {
    const m = new Model();
    // Fitted flagstones over a rough stone bed; the top stays flat at y = 0.
    m.add(new THREE.BoxGeometry(11.6, 0.6, len), 0x5f4c56, { at: [0, -0.36, 0], finish: 'stone' });
    for (let i = 0; i < 8; i++) for (let j = 0; j < Math.round(len / 1.25); j++) {
      const n = Math.round(len / 1.25);
      const [w, d] = [11.6 / 8, len / n];
      const shift = (j % 2) * 0.5 * w * (i === 0 || i === 7 ? 0 : 1);
      const tone = new THREE.Color(0xb08a78).lerp(new THREE.Color(hash(i * 7 + j + seed) > 0.5 ? 0x8a6a68 : 0xd0a888), hash(i + j * 9 + seed) * 0.7);
      m.add(new THREE.BoxGeometry(w - 0.07, 0.12, d - 0.07), tone.getHex(), { at: [-5.8 + (i + 0.5) * w + (shift ? 0.12 : 0), -0.062 + hash(i * 3 + j * 5) * 0.004, -len / 2 + (j + 0.5) * d], finish: 'stone' });
    }
    return m;
  });
}

function torch(): THREE.Group {
  const g = new THREE.Group();
  g.add(
    cachedModel('gorge-torch', () => {
      const m = new Model();
      m.add(new THREE.CylinderGeometry(0.06, 0.09, 1.7, 10), 0x5a3420, { at: [0, 0.85, 0], finish: 'wood' });
      m.add(lathe([[0.05, 1.5], [0.2, 1.72], [0.24, 1.86], [0.16, 1.86], [0, 1.7]], 24), 0x3a3040, { finish: 'metal' });
      for (const y of [0.4, 1.2]) m.add(new THREE.TorusGeometry(0.085, 0.025, 6, 20), 0xd8b070, { at: [0, y, 0], rot: [Math.PI / 2, 0, 0], finish: 'fabric' });
      return m;
    }),
  );
  const f = flame(0.55);
  f.position.y = 1.75;
  const halo = glow(HOT, 2.4, 0.5);
  halo.position.y = 2.1;
  g.add(f, halo);
  return g;
}

function gate(): THREE.Mesh {
  return cachedModel('gorge-gate', () => {
    const m = new Model();
    const stone = (sdf: Sdf, min: [number, number, number], max: [number, number, number]) => m.sculpt(sdf, 0xa88878, { cell: 0.09, min, max, finish: 'stone', paint: (c, _x, y) => toward(c, 0x5a4458, 0.6 * (1 - smooth(y, 0, 1.6))) });
    for (const s of [-1, 1]) {
      const x = s * 3.05;
      // The pillar nearest the camera is a stump, so it never hides the burner.
      if (s > 0) {
        stone(block([x, 0.3, 0], [0.55, 0.33, 0.55], 0.1), [x - 0.8, -0.1, -0.8], [x + 0.8, 0.8, 0.8]);
        m.add(new THREE.BoxGeometry(0.5, 0.06, 0.5), 0x4dffa0, { at: [x, 0.64, 0], glow: 2 });
        continue;
      }
      stone(blend(0.05, block([x, 0.3, 0], [0.62, 0.35, 0.62], 0.1), block([x, 1.2, 0], [0.46, 0.65, 0.46], 0.09), block([x + s * 0.03, 2.35, 0], [0.42, 0.6, 0.43], 0.09)), [Math.min(x - 0.8, x + 0.8), -0.1, -0.8], [x + 0.8, 3.1, 0.8]);
      m.add(new THREE.BoxGeometry(0.1, 0.8, 0.1), 0x4dffa0, { at: [x + 0.45 * 1, 1.35, 0], glow: 2.2 });
      m.add(new THREE.BoxGeometry(0.1, 0.8, 0.1), 0x4dffa0, { at: [x - 0.45, 1.35, 0], glow: 2.2 });
    }
    return m;
  });
}

function campTent(color: number): THREE.Mesh {
  return cachedModel(`gorge-tent:${color}`, () => {
    const m = new Model();
    const g = new THREE.ConeGeometry(1.35, 2.1, 32, 10, true);
    const p = g.getAttribute('position');
    for (let i = 0; i < p.count; i++) {
      const a = Math.atan2(p.getZ(i), p.getX(i));
      const k = 0.5 - p.getY(i) / 2.1;
      const s = 1 + (Math.abs(Math.sin(a * 4)) - 0.6) * 0.2 * k - Math.sin(k * Math.PI) * 0.1;
      p.setXYZ(i, p.getX(i) * s, p.getY(i), p.getZ(i) * s);
    }
    g.computeVertexNormals();
    m.add(g, color, { at: [0, 1.05, 0], finish: 'fabric', paint: (c, x, _y, z) => (toward(c, 0xfff0d2, Math.floor(((Math.atan2(z, x) + Math.PI) / TAU) * 8) % 2 ? 0.9 : 0), toward(c, 0x2a1626, x > 0.35 && Math.abs(z) < 0.3 ? 0.9 : 0)) });
    for (let i = 0; i < 4; i++) m.add(new THREE.CylinderGeometry(0.035, 0.035, 0.9, 7), 0x7a4a2a, { at: [Math.cos(i * 1.6) * 0.12, 2.3, Math.sin(i * 1.6) * 0.12], rot: [Math.sin(i * 1.6) * 0.3, 0, -Math.cos(i * 1.6) * 0.3], finish: 'wood' });
    return m;
  });
}

export interface GorgeSpec {
  start: number;
  end: number;
  cutter: THREE.Vector3;
  goal: number;
  half: number;
  row0: number;
}

export function buildGorge(scene: THREE.Scene, o: GorgeSpec): (t: number, dt: number) => void {
  stage(scene, {
    sky: [0x3a2458, 0xff8a50], clouds: 0.7, sun: [13, 11, 5], sunColor: 0xffc090, sunPower: 2.7,
    fill: [0xa890e0, 0xff6a30, 0.85], fog: [0x8a3c48, 38, 105], shadow: 20,
  });
  const pool = new THREE.PlaneGeometry(170, 90);
  pool.rotateX(-Math.PI / 2);
  const river = lava(pool, { scale: 0.2, flow: [-0.05, 0.02], heat: 0.8 });
  river.position.set(-50, LAVA_Y, 0);
  scene.add(river);

  // Columns packed like a honeycomb wherever there is cliff rather than river.
  const cols: Spot[] = [];
  const [dx, dz] = [1.7, 1.47];
  for (let i = 0; i < 46; i++) for (let j = -26; j <= 26; j++) {
    const x = 9 - i * dz;
    const z = (j + (i % 2) / 2) * dx + 0.6;
    const n = hash(i * 13.7 + j * 3.1);
    // The gorge narrows and bends as it runs off behind the bridge.
    const bend = Math.sin(x * 0.07) * Math.max(0, -x - 10) * 0.16;
    const away = Math.max(0, -x - 6);
    const wall = z > 0 ? z - bend - (o.start - 2.1 - away * 0.045 - n * 0.8) : -(z - bend) + (o.end - 0.9) - (-away * 0.045 + n * 0.8);
    if (wall < 0) {
      // A few broken stumps still stand in the lava.
      if (wall > -3 && n > 0.72 && x < -4) cols.push({ at: [x, -9.5 - n * 3 - wall * -1, z], s: [1, 6, 1], tint: 0xd8c0c8 });
      continue;
    }
    const onTop = Math.abs(x) < 6.6 && wall < 7.6;
    const rise = away * 0.1 + Math.max(0, wall - 7) * 0.35;
    const top = onTop ? -0.72 - n * 0.25 : x > 6 ? -1.2 - n * 2.4 : -1.4 + n * 2.2 + rise;
    cols.push({ at: [x, top, z], s: [1, 16 + top, 1], tint: [0xffffff, 0xe8d8e0, 0xf8e4d4, 0xcfc0d0][Math.floor(n * 4)] });
  }
  const columns = scatter(column(), cols);
  scene.add(columns);

  for (const [z, len, seed] of [[o.start + 2, 7, 1], [o.end - 3.2, 6.4, 2]] as const) {
    const t = terrace(len, seed);
    t.position.z = z;
    scene.add(t);
  }

  // Lavafall at the head of the gorge and two thin ones down its sides.
  const falls: THREE.Mesh[] = [];
  for (const [x, z, w, h, ry] of [[-52, 5, 13, 19, Math.PI / 2], [-15.5, -10.2, 2, 14, 0.35], [-20, 9.6, 2.2, 14.5, Math.PI - 0.4]]) {
    const g = new THREE.CylinderGeometry(w / 2, w / 2, h, 32, 1, true, -Math.PI / 2, Math.PI);
    g.scale(1, 1, 0.3);
    const f = lava(g, { uv: true, scale: 0.55, flow: [0, 0.42], heat: 1.3 });
    f.position.set(x, LAVA_Y + h / 2, z);
    f.rotation.y = ry;
    scene.add(f);
    falls.push(f);
  }
  const splash = glow(HOT, 16, 0.6);
  splash.position.set(-50, LAVA_Y + 2, 5);
  scene.add(splash);
  for (const [x, z] of [[2, 0], [-14, 0], [-30, 2]]) lamp(scene, HOT, 420, 34, [x, LAVA_Y + 4, z]);

  scene.add(scatter(rock(6, 0x4a3a4a, 0x6a5664), Array.from({ length: 16 }, (_, i) => ({ at: [-3 - hash(i) * 34, LAVA_Y - 0.5, (hash(i * 5) - 0.5) * 13] as const, s: [1.6 + hash(i * 2) * 2.4, 1.2 + hash(i * 7) * 3.5, 1.6 + hash(i * 3) * 2.4] as const, ry: i }))));

  // Camp on the runners' side, shrine on the other.
  const put = (m: THREE.Object3D, x: number, z: number, ry = 0) => {
    m.position.set(x, 0, z);
    m.rotation.y = ry;
    scene.add(m);
  };
  put(campTent(0xd8402c), -4.1, o.start + 2.6, 0.5);
  put(campTent(0x2f7fb8), -4.3, o.start - 0.4, -0.1);
  const torches = [[-2.7, o.start - 1.2], [2.7, o.start - 1.2], [-4.9, o.end - 2.2], [3.4, o.end - 5.6]].map(([x, z]) => {
    const t = torch();
    put(t, x, z);
    return t;
  });
  put(gate(), 0, o.goal - 0.6);
  scene.add(
    cachedModel('gorge-camp', () => {
      const m = new Model();
      for (const x of [-5.2, 5.2]) m.add(new THREE.CylinderGeometry(0.06, 0.08, 3.4, 10), 0x7a4a2a, { at: [x, 1.7, o.start + 4.6], finish: 'wood' });
      bunting(m, [-5.2, 3.3, o.start + 4.6], [5.2, 3.3, o.start + 4.6], 0.9, [0xd8402c, 0xffc02e, 0x2f7fb8, 0xfff0d2], 0.5);
      for (const [x, z, s] of [[3.9, o.start + 2.7, 0.8], [4.7, o.start + 2.1, 0.62], [4.0, o.start + 1.7, 0.5]]) {
        m.add(new THREE.BoxGeometry(s, s, s), 0xb57a44, { at: [x, s / 2, z], rot: [0, s * 3, 0], finish: 'wood' });
        for (const y of [0.1, 0.9]) m.add(new THREE.BoxGeometry(s * 1.06, s * 0.14, s * 1.06), 0x7a4a2a, { at: [x, s * y, z], rot: [0, s * 3, 0], finish: 'wood' });
      }
      // Dais under the burner.
      m.add(lathe([[0, -0.02], [2.05, -0.02], [2.05, 0.0], [0, 0.0]], 48), 0x6a4a58, { at: [0.5, 0.01, o.cutter.z], finish: 'stone' });
      m.add(new THREE.TorusGeometry(2, 0.05, 8, 72), BRASS, { ...GOLD, at: [0.5, 0.02, o.cutter.z], rot: [Math.PI / 2, 0, 0] });
      return m;
    }),
  );
  // Finish mat: green chevrons pointing home.
  scene.add(
    cachedModel('gorge-goal', () => {
      const m = new Model();
      m.add(new THREE.BoxGeometry(o.half * 2 + 1.2, 0.03, 0.62), 0x14824a, { at: [0, 0.012, o.goal], finish: 'fabric' });
      for (let i = -3; i <= 3; i++) m.add(cutout([[-0.26, 0.16], [0, -0.16], [0.26, 0.16], [0.26, 0.02], [0, -0.28], [-0.26, 0.02]].map(([x, y]) => [x, -y] as [number, number]), 0.02, 0), 0x7dffb0, { at: [i * 0.7, 0.03, o.goal], rot: [-Math.PI / 2, 0, 0], glow: 1.5 });
      return m;
    }),
  );

  // Ropes: hand lines on posts, hangers down to the planks, bracing lines beneath.
  scene.add(
    cachedModel('gorge-ropes', () => {
      const m = new Model();
      const [a, b] = [o.row0 + 1.1, o.end - 0.5];
      const n = 6;
      for (const s of [-1, 1]) {
        const x = s * (o.half + 0.17);
        for (let i = 0; i <= n; i++) {
          const z = a + ((b - a) * i) / n;
          const end = i === 0 || i === n;
          m.add(new THREE.CylinderGeometry(end ? 0.13 : 0.065, end ? 0.16 : 0.075, end ? 1.5 : 1.05, 14), 0x7a4a2a, { at: [x, end ? 0.6 : 0.3, z], finish: 'wood' });
          if (end) m.add(new THREE.SphereGeometry(0.16, 16, 12), BRASS, { ...GOLD, at: [x, 1.38, z] });
          m.add(new THREE.TorusGeometry(end ? 0.16 : 0.09, 0.035, 7, 20), 0xe0c080, { at: [x, 0.74, z], rot: [Math.PI / 2, 0, 0], finish: 'fabric' });
          if (i === n) continue;
          const z2 = a + ((b - a) * (i + 1)) / n;
          const [p, q]: [[number, number, number], [number, number, number]] = [[x, 0.78, z], [x, 0.78, z2]];
          rope(m, p, q, 0.16, 0.045, 0xe0c080);
          rope(m, [x, 0.3, z], [x, 0.3, z2], 0.08, 0.03, 0xc8a468);
          // Netting on the far side only: in front it would hide the runners' feet.
          if (s > 0) continue;
          for (let k = 1; k < 6; k++) {
            const [, y, hz] = hang(p, q, 0.16, k / 6);
            m.add(new THREE.CylinderGeometry(0.018, 0.018, y + 0.12, 6), 0xc8a468, { at: [x, (y - 0.12) / 2, hz], finish: 'fabric' });
          }
        }
        m.add(tube([[x * 0.92, -0.2, a], [x * 0.92, -0.2, b]], 0.06, 4, 8), 0xc8a468, { finish: 'fabric' });
      }
      return m;
    }),
  );

  const embers = new Bits(scene, 130, { glow: 4, gravity: -1.6, drag: 0.4 });
  const at = new THREE.Vector3();
  let due = 0;
  return (t, dt) => {
    due += dt;
    while (due > 0.06) {
      due -= 0.06;
      at.set(4 - Math.random() * 26, LAVA_Y + 1, (Math.random() - 0.5) * 16);
      embers.burst(at, [0xff7a20, 0xffc040], 1, { speed: 0.8, up: 3.5, life: 5, size: 0.075 });
    }
    embers.update(dt);
    torches.forEach((g, i) => (g.children[2] as THREE.Sprite).scale.setScalar(2.4 + Math.sin(t * 13 + i * 2) * 0.2));
  };
}

/** One bridge tile: three lashed boards, in a few cuts. */
export function bridgePlank(w: number, d: number, kind: number): THREE.Mesh {
  return cachedModel(`bridge-plank:${kind % 4}`, () => {
    const m = new Model();
    for (let i = 0; i < 3; i++) {
      const bw = d / 3 - 0.03;
      const tone = new THREE.Color(0xc08048).lerp(new THREE.Color(hash(kind * 3 + i) > 0.5 ? 0x94582e : 0xdca468), hash(kind * 7 + i) * 0.7);
      m.add(new THREE.BoxGeometry(w - 0.02 - hash(kind + i * 5) * 0.06, 0.17, bw), tone.getHex(), { at: [(hash(i * 3 + kind) - 0.5) * 0.05, hash(kind * 2 + i) * 0.012, (i - 1) * (d / 3)], rot: [0, (hash(kind * 9 + i) - 0.5) * 0.03, 0], finish: 'wood', grain: 'x' });
    }
    for (const x of [-w / 2 + 0.17, w / 2 - 0.17]) {
      m.add(new THREE.BoxGeometry(0.09, 0.03, d * 0.96), 0xe0c080, { at: [x, 0.1, 0], finish: 'fabric' });
      for (let i = 0; i < 3; i++) m.add(new THREE.SphereGeometry(0.035, 10, 7), 0x4a4050, { at: [x + (x > 0 ? -0.1 : 0.1), 0.095, (i - 1) * (d / 3)], finish: 'metal' });
    }
    return m;
  });
}

/** Iron fire bowl on claw feet. */
export function brazier(): THREE.Group {
  const g = new THREE.Group();
  g.add(
    cachedModel('gorge-brazier', () => {
      const m = new Model();
      m.add(lathe([[0, 0.3], [0.2, 0.32], [0.42, 0.5], [0.5, 0.78], [0.56, 0.8], [0.54, 0.86], [0.44, 0.84], [0.34, 0.6], [0, 0.55]], 40), 0x3c3244, { finish: 'metal', roughness: 0.45 });
      m.add(new THREE.TorusGeometry(0.52, 0.035, 8, 48), BRASS, { ...GOLD, at: [0, 0.72, 0], rot: [Math.PI / 2, 0, 0] });
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * TAU;
        m.add(tube([[Math.cos(a) * 0.32, 0.5, Math.sin(a) * 0.32], [Math.cos(a) * 0.5, 0.25, Math.sin(a) * 0.5], [Math.cos(a) * 0.38, 0.03, Math.sin(a) * 0.38]], 0.05, 16, 8), 0x3c3244, { finish: 'metal' });
      }
      for (let i = 0; i < 9; i++) m.add(new THREE.DodecahedronGeometry(0.13), i % 3 ? 0xff5a1c : 0x2a1a20, { at: [Math.cos(i * 2.4) * 0.05 * i, 0.72, Math.sin(i * 2.4) * 0.05 * i], glow: i % 3 ? 2.2 : 0 });
      return m;
    }),
  );
  const f = flame(1);
  f.position.y = 0.68;
  const halo = glow(HOT, 3.6, 0.55);
  halo.position.y = 1.2;
  g.add(f, halo);
  lamp(g, 0xff8a3c, 7, 8, [0, 1.6, 0]);
  return g;
}

/** Glowing corner brackets round the plank about to be lit. */
export function burnCursor(w: number, d: number, color: number): THREE.Group {
  const g = new THREE.Group();
  const mat = neon(new THREE.Color(color).lerp(new THREE.Color(0xffffff), 0.55).getHex(), 2.4);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    for (const [lx, lz] of [[0.42, 0.13], [0.13, 0.42]]) {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(lx, 0.06, lz), mat);
      bar.position.set(sx * (w / 2 - lx / 2), 0.05, sz * (d / 2 - lz / 2));
      g.add(bar);
    }
  }
  const f = flame(0.5, color, 0xffffff);
  f.position.y = 0.1;
  g.add(f);
  return g;
}
