import * as THREE from 'three';
import { cachedModel, Model } from '../../render/model';
import { band, BRASS, bulbs, Crowd, cutout, glow, GOLD, hash, haze, lamp, lathe, leafy, lightPools, neon, rope, scatter, stage, TAU, toward, tube, water, type Spot } from '../scenic';

/** Bomb Drop: a fireworks barge moored in a lantern-lit river at dusk. */

const RED = 0xc8362e;
const TEAL = 0x1f7f86;
export const SHELL_COLORS = [0xff4a3c, 0x3fb8ff, 0xffc02e, 0xb060ff];

function deck(R: number): THREE.Mesh {
  return cachedModel('barge-deck', () => {
    const m = new Model();
    const step = 0.52;
    const inner = R - 0.28;
    for (let i = -13; i <= 13; i++) {
      const z = i * step;
      const half = Math.sqrt(Math.max(0, inner * inner - z * z));
      if (half < 0.4) continue;
      // Split each row into boards of uneven length.
      const cuts = [-half];
      let x = -half + 1.4 + hash(i * 3.3) * 2.4;
      while (x < half - 1) {
        cuts.push(x);
        x += 2.6 + hash(i * 7 + x) * 1.8;
      }
      cuts.push(half);
      for (let k = 1; k < cuts.length; k++) {
        const w = cuts[k] - cuts[k - 1] - 0.025;
        const shade = new THREE.Color(0x9a6a48).lerp(new THREE.Color(hash(i * 13 + k) > 0.5 ? 0x70462e : 0xbc8e64), hash(i * 5 + k * 3) * 0.6);
        m.add(new THREE.BoxGeometry(w, 0.2, step - 0.03), shade.getHex(), { at: [(cuts[k] + cuts[k - 1]) / 2, -0.1 + hash(i + k * 9) * 0.008, z], finish: 'wood', grain: 'x' });
        for (const e of [cuts[k - 1] + 0.12, cuts[k] - 0.12]) for (const dz of [-0.13, 0.13]) m.add(new THREE.CylinderGeometry(0.022, 0.022, 0.02, 7), 0x4a3020, { at: [e, 0.004, z + dz], metalness: 0.5 });
      }
    }
    m.add(new THREE.CylinderGeometry(R - 0.3, R - 0.3, 0.3, 64), 0x2a1712, { at: [0, -0.37, 0] });
    // Painted crest worn into the boards.
    const paint = { roughness: 0.6, finish: 'wood' as const, grain: 'x' as const };
    for (const [a, b, c] of [[4.35, 4.6, 0xf0cf8a], [4.7, 5.15, TEAL], [1.65, 1.8, 0xf0cf8a], [0, 1.6, TEAL]]) m.add(band(a, b, 0.018), c, paint);
    for (let i = 0; i < 16; i++) m.add(cutout([[-0.2, 1.95], [0.2, 1.95], [0, i % 2 ? 3 : 4.2]], 0.01, 0), i % 2 ? 0xf0cf8a : TEAL, { ...paint, at: [0, 0.014, 0], rot: [-Math.PI / 2, 0, (i / 16) * TAU] });
    for (let i = 0; i < 8; i++) m.add(cutout([[-0.13, 0.35], [0.13, 0.35], [0, 1.35]], 0.01, 0), 0xf0cf8a, { ...paint, at: [0, 0.022, 0], rot: [-Math.PI / 2, 0, (i / 8) * TAU] });
    // Gunwale, brass capping, and a lacquered hull.
    m.add(lathe([[R - 0.3, -0.4], [R + 0.35, -0.4], [R + 0.4, 0.22], [R + 0.3, 0.32], [R - 0.22, 0.32], [R - 0.3, 0.24], [R - 0.3, -0.4]], 128), RED, { roughness: 0.3 });
    m.add(new THREE.TorusGeometry(R + 0.05, 0.075, 10, 128), BRASS, { ...GOLD, at: [0, 0.33, 0], rot: [Math.PI / 2, 0, 0] });
    m.add(lathe([[5.4, -3.2], [6.4, -2.4], [6.85, -1.4], [6.95, -0.35]], 96), 0x7c2a26, { finish: 'wood', grain: 'x', paint: (c, _x, y) => toward(c, 0xf0cf8a, y > -1 && y < -0.75 ? 0.9 : 0) });
    for (let i = 0; i < 24; i++) {
      const a = ((i + 0.5) / 24) * TAU;
      m.add(new THREE.SphereGeometry(0.17, 18, 12), BRASS, { ...GOLD, at: [Math.cos(a) * 6.95, -0.55, Math.sin(a) * 6.95] });
    }
    return m;
  });
}

/** A rack of three launch tubes. */
function mortar(color: number): THREE.Mesh {
  return cachedModel(`mortar:${color}`, () => {
    const m = new Model();
    m.add(new THREE.BoxGeometry(1.5, 0.35, 0.65), 0x7a4a2a, { at: [0, 0.15, 0], finish: 'wood', grain: 'x' });
    for (let i = -1; i <= 1; i++) {
      const h = 1 + (i === 0 ? 0.3 : 0);
      m.add(lathe([[0.2, 0], [0.2, h], [0.14, h], [0.14, 0.2], [0, 0.2]], 28), i ? color : 0xf0cf8a, { at: [i * 0.46, 0.3, 0], roughness: 0.4, paint: (c, _x, y) => toward(c, 0xf4e6c8, Math.floor(y * 5) % 2 ? 0.75 : 0) });
      for (const y of [0.06, h - 0.06]) m.add(new THREE.TorusGeometry(0.205, 0.035, 8, 28), BRASS, { ...GOLD, at: [i * 0.46, 0.3 + y, 0], rot: [Math.PI / 2, 0, 0] });
    }
    return m;
  });
}

function paperLantern(): THREE.Mesh {
  return cachedModel('river-lantern', () => {
    const m = new Model();
    m.add(lathe([[0, 0], [0.42, 0], [0.46, 0.08], [0.3, 0.1], [0, 0.1]], 24), 0x7a4a2a, { finish: 'wood' });
    m.add(lathe([[0.2, 0.1], [0.3, 0.3], [0.32, 0.5], [0.24, 0.72], [0.12, 0.78]], 24), 0xffb45a, { glow: 1.7, paint: (c, x, y, z) => (toward(c, 0xfff0b0, 1 - Math.abs(y - 0.35) * 2.4), toward(c, 0xa84818, Math.abs(Math.sin(Math.atan2(z, x) * 4)) < 0.12 ? 0.8 : 0)) });
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TAU;
      m.add(new THREE.SphereGeometry(0.16, 12, 8), 0xf28aa8, { at: [Math.cos(a) * 0.42, 0.06, Math.sin(a) * 0.42], rot: [0, -a, 0.35], scale: [1, 0.22, 0.7] });
    }
    return m;
  });
}

function boat(color: number): THREE.Mesh {
  return cachedModel(`river-boat:${color}`, () => {
    const m = new Model();
    const rows: THREE.Vector3[][] = [];
    for (let i = 0; i <= 20; i++) {
      const k = (i / 20) * 2 - 1;
      const w = 0.85 * Math.sqrt(Math.max(0, 1 - Math.abs(k) ** 2.6));
      const lift = k * k * 0.55;
      rows.push(Array.from({ length: 13 }, (_, j) => {
        const a = (j / 12) * Math.PI;
        return new THREE.Vector3(-Math.cos(a) * w, 0.45 + lift - Math.sin(a) * 0.62 * (0.35 + 0.65 * (w / 0.85)), k * 2.5);
      }));
    }
    for (const inside of [false, true]) {
      const pos = rows.flatMap((r) => r.flatMap((v) => (inside ? [v.x * 0.9, v.y + 0.07, v.z * 0.97] : [v.x, v.y, v.z])));
      const idx: number[] = [];
      for (let i = 0; i < 20; i++) for (let j = 0; j < 12; j++) {
        const [a, b, c, d] = [i * 13 + j, i * 13 + j + 1, (i + 1) * 13 + j, (i + 1) * 13 + j + 1];
        idx.push(...(inside ? [a, c, b, b, c, d] : [a, b, c, b, d, c]));
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setIndex(idx);
      g.computeVertexNormals();
      m.add(g, inside ? 0xa8703e : color, { finish: 'wood', grain: 'z' });
    }
    for (const s of [0, 12]) m.add(tube(rows.filter((_, i) => i % 2 === 0).map((r) => [r[s].x * 0.96, r[s].y + 0.03, r[s].z] as const), 0.055, 40, 8), 0xf0cf8a, { finish: 'wood' });
    for (const z of [-1, 0.2, 1.3]) m.add(new THREE.BoxGeometry(1.45, 0.08, 0.35), 0xc89058, { at: [0, 0.38, z], finish: 'wood' });
    m.add(tube([[0, 0.9, 2.2], [0, 1.9, 2.3], [0, 2.2, 1.9], [0, 2.1, 1.6]], 0.04, 24, 8), 0x4a3020, { finish: 'wood' });
    m.add(new THREE.SphereGeometry(0.24, 24, 16), 0xffa040, { at: [0, 1.78, 1.6], scale: [1, 1.2, 1], glow: 2 });
    return m;
  });
}

/** Riverside house on the quay: timber frame, lit windows, tiled eaves. */
function quayHouse(kind: number): THREE.Mesh {
  return cachedModel(`quay-house:${kind}`, () => {
    const m = new Model();
    const wall = [0xe8c896, 0xc9756a, 0x8fb0a8][kind];
    const roof = [0x3a4a78, 0x7a3040, 0x2f6a70][kind];
    m.add(new THREE.BoxGeometry(4.6, 3, 3.2), wall, { at: [0, 1.5, 0], finish: 'plaster' });
    m.add(new THREE.BoxGeometry(4.9, 2.2, 3.5), wall, { at: [0, 4.2, 0], finish: 'plaster' });
    const beam = (w: number, h: number, x: number, y: number, z = 1.77, r = 0) => m.add(new THREE.BoxGeometry(w, h, 0.12), 0x4a2c22, { at: [x, y, z], rot: [0, 0, r], finish: 'wood' });
    for (const y of [3.05, 5.3]) beam(5, 0.2, 0, y);
    for (const x of [-2.4, -0.8, 0.8, 2.4]) beam(0.17, 2.2, x, 4.2);
    beam(0.12, 2, -1.6, 4.2, 1.77, 0.75);
    beam(0.12, 2, 1.6, 4.2, 1.77, -0.75);
    m.add(new THREE.BoxGeometry(1.1, 1.1, 0.1), 0xffb04a, { at: [0, 4.2, 1.76], glow: 1.5 });
    beam(0.07, 1.1, 0, 4.2, 1.83);
    beam(1.1, 0.07, 0, 4.2, 1.83);
    for (const x of [-1.5, 1.5]) m.add(new THREE.BoxGeometry(0.9, 1.1, 0.1), 0xffc46a, { at: [x, 1.7, 1.62], glow: 1.4 });
    m.add(new THREE.BoxGeometry(0.95, 1.9, 0.12), 0x5a2f24, { at: [0, 0.95, 1.62], finish: 'wood' });
    m.add(new THREE.BoxGeometry(4.6, 0.12, 1.1), roof, { at: [0, 2.75, 2.1], rot: [0.35, 0, 0], finish: 'fabric' });
    m.add(cutout([[-3, 0], [3, 0], [2.2, 0.75], [0, 2.3], [-2.2, 0.75]], 4.1, 0.08), roof, { at: [0, 5.35, 0], finish: 'wood', grain: 'x' });
    return m;
  });
}

export function buildBarge(scene: THREE.Scene, R: number): (t: number) => void {
  stage(scene, {
    sky: [0x2a2a68, 0xe8826a], clouds: 0.5, sun: [-9, 11, 5], sunColor: 0xffc0a0, sunPower: 2.1,
    fill: [0x9a90ff, 0xa06070, 0.75], fog: [0x4a3a72, 30, 85], shadow: 19,
  });
  scene.add(water({ deep: 0x0c1f4a, shallow: 0x2a5a8c, y: -2, shore: `min(length(p) - 6.3, p.y + 11.6)`, wave: 0.3, shelf: 3 }), deck(R));

  // Launch tubes ride on outriggers just past the rail.
  for (let i = 0; i < 9; i++) {
    const a = -Math.PI / 2 + ((i - 4) / 9) * TAU * 0.86;
    const g = mortar([RED, TEAL, 0x8a4ac0][i % 3]);
    g.position.set(Math.cos(a) * (R + 1.15), -0.35, Math.sin(a) * (R + 1.15));
    g.rotation.set(0, -a + Math.PI / 2, 0);
    scene.add(g);
  }

  const lanterns: Spot[] = [];
  for (let i = 0; lanterns.length < 54; i++) {
    const [x, z] = [(hash(i * 1.7) - 0.5) * 46, -10.6 + hash(i * 2.3) * 21];
    if (Math.hypot(x, z) > R + 3) lanterns.push({ at: [x, -1.98, z], s: 0.8 + hash(i) * 0.5, ry: i });
  }
  const floats = scatter(paperLantern(), lanterns);
  scene.add(floats);
  scene.add(lightPools(0xff8a30, 5, -1.88, lanterns.map((l) => [l.at[0], l.at[2]]), 0.75));

  const boats = ([[-13.5, -5.5, 0.5, TEAL], [13, -7.5, -0.7, 0x8a3a5a], [12.5, 4.5, 2.6, RED], [-12.8, 5.5, -2.3, 0x3a4a8c]] as const).map(([x, z, ry, c]) => {
    const b = boat(c);
    b.position.set(x, -2.05, z);
    b.rotation.y = ry;
    scene.add(b);
    return b;
  });

  // The far bank: stone quay, houses, onlookers and strings of bulbs.
  scene.add(
    cachedModel('quay', () => {
      const m = new Model();
      m.add(new THREE.BoxGeometry(80, 3, 12), 0x8a7a88, { at: [0, -2, -17.6], finish: 'stone' });
      m.add(new THREE.BoxGeometry(80, 0.3, 0.9), 0xb8a8a4, { at: [0, -0.4, -11.9], finish: 'stone' });
      for (let i = -9; i <= 9; i++) m.add(lathe([[0.2, 0], [0.22, 0.1], [0.14, 0.2], [0.14, 0.55], [0.22, 0.65], [0, 0.72]], 18), 0x2c2636, { at: [i * 2.4, -0.25, -11.9], finish: 'metal' });
      for (let i = -4; i < 4; i++) bulbs(m, [i * 5, 3.4, -12.4], [i * 5 + 5, 3.4, -12.4], 0.8, 9, [0xffd27a, 0xff8a6a, 0x8ad8ff]);
      for (let i = -4; i <= 4; i++) m.add(new THREE.CylinderGeometry(0.07, 0.1, 3.8, 10), 0x3a2a30, { at: [i * 5, 1.6, -12.4], finish: 'wood' });
      return m;
    }),
  );
  for (let i = -4; i <= 4; i++) {
    const h = quayHouse((i + 9) % 3);
    h.position.set(i * 5.4 + hash(i + 9) * 0.5, -0.5, -15.8 - hash(i + 5) * 0.8);
    scene.add(h);
  }
  scene.add(scatter(leafy(1, 0x2f6b58, 0x5f9a68), [{ at: [-13.4, -0.5, -13.6], s: 0.9 }, { at: [8.2, -0.5, -13.7], s: 0.8 }]));
  const crowd = new Crowd(Array.from({ length: 34 }, (_, i) => ({ at: [(i - 16.5) * 0.95 + hash(i) * 0.5, -0.5, -12.7 + hash(i * 3) * 0.5] as const, s: 1.15, ry: (hash(i * 7) - 0.5) * 0.5 })));
  scene.add(crowd.group);

  // Mooring lines and the barge's own lamps.
  scene.add(
    cachedModel('barge-rig', () => {
      const m = new Model();
      rope(m, [-4.6, 0.3, -4.9], [-7.2, 0.3, -11.8], 0.9, 0.06);
      rope(m, [4.6, 0.3, -4.9], [7.2, 0.3, -11.8], 0.9, 0.06);
      return m;
    }),
  );
  lamp(scene, 0xffa050, 70, 20, [-9, 2.5, -9]);
  lamp(scene, 0xffa050, 70, 20, [9, 2.5, -9]);

  return (t) => {
    crowd.update(t, 0.35);
    floats.position.set(Math.sin(t * 0.3) * 0.25, Math.sin(t * 1.1) * 0.05, Math.cos(t * 0.25) * 0.2);
    boats.forEach((b, i) => {
      b.position.y = -2.05 + Math.sin(t * 1.2 + i * 2) * 0.07;
      b.rotation.z = Math.sin(t * 0.9 + i) * 0.04;
    });
  };
}

/** Aerial shell: paper-wrapped, roped and stamped, about 0.5 in radius. */
export function fireworkShell(color: number): THREE.Group {
  const g = new THREE.Group();
  g.add(
    cachedModel(`firework:${color}`, () => {
      const m = new Model();
      m.add(new THREE.SphereGeometry(0.5, 64, 44), color, { roughness: 0.42, paint: (c, x, y, z) => (toward(c, 0xfff0d2, Math.sin(Math.atan2(z, x) * 6) > 0.55 ? 0.95 : 0), toward(c, 0x2a1a3a, Math.abs(y) < 0.075 ? 0.95 : 0)) });
      for (const y of [-0.09, 0.09]) m.add(new THREE.TorusGeometry(0.495, 0.03, 8, 48), BRASS, { ...GOLD, at: [0, y, 0], rot: [Math.PI / 2, 0, 0] });
      m.add(lathe([[0.2, 0.44], [0.2, 0.56], [0.12, 0.62], [0, 0.62]], 24), BRASS, GOLD);
      m.add(lathe([[0, -0.66], [0.12, -0.64], [0.2, -0.46]], 24), BRASS, GOLD);
      m.add(tube([[0, 0.6, 0], [0.02, 0.72, 0], [0.1, 0.8, 0], [0.16, 0.9, 0.02]], 0.03, 16, 7), 0xe8d8b0, { finish: 'fabric' });
      return m;
    }),
  );
  const tip = glow(0xffc050, 1.3, 1);
  tip.position.set(0.16, 0.94, 0.02);
  const spark = new THREE.Mesh(new THREE.SphereGeometry(0.06, 10, 8), neon(0xffe08a, 3));
  spark.position.copy(tip.position);
  g.add(tip, spark);
  return g;
}

/** Landing marker: a fixed ring at the blast's true reach with a disc that fills it as the shell falls. */
export function dangerMark(R: number): { group: THREE.Group; set(k: number): void } {
  const group = new THREE.Group();
  const mat = (o: number) => new THREE.MeshBasicMaterial({ color: 0xff2a1a, transparent: true, opacity: o, depthWrite: false });
  const ring = new THREE.Mesh(new THREE.RingGeometry(R - 0.09, R, 64), new THREE.MeshBasicMaterial({ color: 0xffe0c8, transparent: true, depthWrite: false }));
  const fill = new THREE.Mesh(new THREE.CircleGeometry(R - 0.1, 48), mat(0.2));
  const dark = new THREE.Mesh(new THREE.CircleGeometry(0.55, 32), new THREE.MeshBasicMaterial({ color: 0x120818, transparent: true, opacity: 0.3, depthWrite: false }));
  dark.position.z = 0.004;
  group.add(ring, fill, dark);
  group.rotation.x = -Math.PI / 2;
  return {
    group,
    set(k) {
      fill.scale.setScalar(Math.max(0.02, k));
      fill.material.opacity = 0.3 + k * 0.4;
      ring.material.opacity = 0.35 + k * 0.6;
      dark.scale.setScalar(0.4 + k * 0.6);
      dark.material.opacity = 0.15 + k * 0.45;
    },
  };
}

/** Fireball shell and ground shockwave; `set(0..1)` plays it. */
export function blastFx(R: number, color: number): { group: THREE.Group; set(k: number): void } {
  const group = new THREE.Group();
  const core = haze(0xfff0c0, 3, 1.2);
  const rim = haze(color, 3, 1.6, true);
  const a = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 20), core);
  const b = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 28), rim);
  const wave = new THREE.Mesh(new THREE.TorusGeometry(1, 0.09, 10, 64), haze(color, 2.4, 1));
  wave.rotation.x = Math.PI / 2;
  wave.position.y = 0.12;
  const flash = glow(color, R * 5, 1);
  group.add(a, b, wave, flash);
  return {
    group,
    set(k) {
      const out = 1 - (1 - k) ** 3;
      a.scale.setScalar(R * (0.35 + out * 0.45));
      b.scale.setScalar(R * (0.4 + out * 0.6));
      wave.scale.set(R * (0.3 + out * 0.9), R * (0.3 + out * 0.9), 1);
      core.uniforms.power.value = 3.2 * (1 - k) ** 2;
      rim.uniforms.power.value = 3 * (1 - k);
      (wave.material as THREE.ShaderMaterial).uniforms.power.value = 2.4 * (1 - k);
      flash.material.opacity = (1 - k) ** 2;
    },
  };
}
