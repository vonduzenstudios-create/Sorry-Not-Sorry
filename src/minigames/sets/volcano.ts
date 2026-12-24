import * as THREE from 'three';
import { keep } from '../../render/release';
import { cachedModel, Model } from '../../render/model';
import type { V3 } from '../../render/sculpt';
import { boulder, Crowd, Liquid, Motes, painted, repeat, seeded, stage, type Placement } from './stagecraft';

/* Lava Rise: the throat of a volcano, ringed with columns of basalt. */

const TINTS = [0x8f7ad6, 0xd6825a, 0xc9637e];
const HOT = [0x3a0f16, 0xff4a12, 0xffd25a] as const;

/** Six-sided column with a chamfered head. Its top is at y = 0. */
function column(m: Model, x: number, z: number, r: number, h: number, top: number, side: number, turn = 0, drop = 0): void {
  const rot: V3 = [0, turn, 0];
  m.add(new THREE.CylinderGeometry(r, r * 0.94, h, 6), side, { at: [x, -h / 2 - 0.05 - drop, z], rot, finish: 'stone' });
  m.add(new THREE.CylinderGeometry(r * 0.86, r, 0.05, 6), top, { at: [x, -0.025 - drop, z], rot, finish: 'stone' });
}

/** A floating raft of basalt columns, one unit in radius, standing surface at y = 0. */
function ledge(tint: number, seed: number, cell: number, deep: number): THREE.Mesh {
  return cachedModel(`volcano:ledge:${tint}:${seed}:${cell}`, () => {
    const m = new Model();
    const r = seeded(seed * 31 + 5);
    const base = new THREE.Color(tint);
    const dark = new THREE.Color(0x35243f);
    m.add(new THREE.CylinderGeometry(0.93, 0.8, deep * 0.4, 30), new THREE.Color(tint).lerp(dark, 0.6).getHex(), { at: [0, -deep * 0.2 - 0.012, 0], finish: 'stone' });
    const n = Math.ceil(1 / cell) + 1;
    for (let i = -n; i <= n; i++) for (let j = -n; j <= n; j++) {
      const x = (i + (j % 2 ? 0.5 : 0)) * cell * Math.sqrt(3);
      const z = j * cell * 1.5;
      const d = Math.hypot(x, z);
      if (d > 1.02 - cell * 0.45) continue;
      const top = base.clone().lerp(new THREE.Color(0xfff0d8), 0.08 + r() * 0.2).getHex();
      const side = base.clone().lerp(dark, 0.5 + r() * 0.3).getHex();
      column(m, x, z, cell * 0.97, deep * (1.15 - d * 0.75) * (0.7 + r() * 0.6), top, side);
    }
    // Rubble along the rim closes the circle.
    const k = Math.round(5.2 / cell / 1.6);
    for (let i = 0; i < k; i++) {
      const a = (i / k) * Math.PI * 2 + r() * 0.1;
      m.add(new THREE.CylinderGeometry(cell * 0.52, cell * 0.36, deep * (0.3 + r() * 0.3), 6), base.clone().lerp(dark, 0.12 + r() * 0.25).getHex(), { at: [Math.cos(a) * (1 - cell * 0.42), -deep * 0.2 - 0.02, Math.sin(a) * (1 - cell * 0.42)], rot: [0, r() * 3, 0], finish: 'stone' });
    }
    return m;
  });
}

/** Wall section: a palisade of columns, nine units tall. */
function palisade(seed: number): THREE.Mesh {
  return cachedModel(`volcano:wall:${seed}`, () => {
    const m = new Model();
    const r = seeded(seed * 17 + 3);
    for (let i = 0; i < 9; i++) for (let k = 0; k < 2; k++) {
      const x = -1.6 + i * 0.4 + (k ? 0.2 : 0);
      const z = -k * 0.45 + (r() - 0.5) * 0.35;
      const rad = 0.3 + r() * 0.07;
      const [h1, h2] = [2 + r() * 5, 9.3];
      const c = new THREE.Color(0x5b4470).lerp(new THREE.Color(r() > 0.5 ? 0x7d5578 : 0x43335e), r());
      m.add(new THREE.CylinderGeometry(rad, rad, h2, 6), c.getHex(), { at: [x, h2 / 2, z], rot: [0, r() * 0.4, 0], finish: 'stone' });
      // Broken-off neighbor standing in front.
      if (r() > 0.35) {
        const f = c.clone().lerp(new THREE.Color(0x9a6a80), 0.35).getHex();
        m.add(new THREE.CylinderGeometry(rad * 1.02, rad * 1.05, h1, 6), c.getHex(), { at: [x, h1 / 2, z + 0.42], finish: 'stone' });
        m.add(new THREE.CylinderGeometry(rad * 0.86, rad * 1.02, 0.07, 6), f, { at: [x, h1 + 0.03, z + 0.42], finish: 'stone' });
      }
      if (r() > 0.62) m.add(new THREE.CylinderGeometry(0.035, 0.02, 1.2 + r() * 2, 5), 0xff6a1e, { at: [x + 0.2, 1 + r() * 7, z + 0.27], rot: [0, 0, (r() - 0.5) * 0.3], glow: 2 });
    }
    return m;
  });
}

function crystals(color: number, seed: number): THREE.Mesh {
  return cachedModel(`volcano:crystal:${color}:${seed}`, () => {
    const m = new Model();
    const r = seeded(seed);
    const pale = new THREE.Color(0xffffff);
    for (let i = 0; i < 9; i++) {
      const a = r() * 6.3;
      const lean = i ? 0.25 + r() * 0.75 : 0;
      const h = (i ? 0.5 + r() * 0.6 : 1.5) * 0.8;
      const w = 0.1 + h * 0.11;
      const rot: V3 = [Math.cos(a) * lean, 0, Math.sin(a) * lean];
      const e = new THREE.Euler(...rot);
      const at = (y: number) => new THREE.Vector3(0, y, 0).applyEuler(e).toArray() as unknown as V3;
      m.add(new THREE.CylinderGeometry(w, w * 0.7, h, 6), color, { at: at(h / 2), rot, roughness: 0.1, glow: 0.35, paint: (c, _x, y) => void c.lerp(pale, Math.max(0, y) * 0.12) });
      m.add(new THREE.ConeGeometry(w, w * 1.9, 6), color, { at: at(h + w * 0.95), rot, roughness: 0.1, glow: 0.55 });
    }
    return m;
  });
}

/** Timber balcony bolted to the rock, with a lantern at each end. */
function balcony(): THREE.Mesh {
  return cachedModel('volcano:balcony', () => {
    const m = new Model();
    for (let i = 0; i < 9; i++) m.add(new THREE.BoxGeometry(0.34, 0.12, 1.15), i % 2 ? 0x9a5f34 : 0x84502c, { at: [-1.4 + i * 0.35, 0, 0], finish: 'wood', grain: 'z' });
    for (const x of [-1.45, 0, 1.45]) {
      m.add(new THREE.CylinderGeometry(0.06, 0.07, 1.5, 10), 0x6e4124, { at: [x, -0.55, -0.12], rot: [0.75, 0, 0], finish: 'wood' });
      m.add(new THREE.CylinderGeometry(0.05, 0.06, 0.75, 10), 0x6e4124, { at: [x, 0.35, 0.52], finish: 'wood' });
    }
    m.add(new THREE.CylinderGeometry(0.045, 0.045, 3, 10), 0xc98a4a, { at: [0, 0.62, 0.52], rot: [0, 0, Math.PI / 2], finish: 'wood' });
    for (const s of [-1, 1]) {
      m.add(new THREE.CylinderGeometry(0.05, 0.06, 1.5, 10), 0x6e4124, { at: [s * 1.5, 0.75, 0.3], finish: 'wood' });
      m.add(new THREE.CylinderGeometry(0.13, 0.13, 0.28, 16), 0x7ff0ff, { at: [s * 1.5, 1.28, 0.55], glow: 2.2 });
      for (const y of [1.11, 1.45]) m.add(new THREE.CylinderGeometry(0.16, 0.16, 0.05, 16), 0x3a3448, { at: [s * 1.5, y, 0.55], finish: 'metal' });
      m.add(new THREE.BoxGeometry(0.06, 0.06, 0.4), 0x3a3448, { at: [s * 1.5, 1.5, 0.4], finish: 'metal' });
    }
    return m;
  });
}

/** Molten rock pouring down the wall. Scrolls with the clock. */
function lavafall(width: number, height: number): { mesh: THREE.Mesh; map: THREE.Texture } {
  const map = painted('volcano:fall', 256, 512, (g, w, h) => {
    g.fillStyle = '#ff5a14';
    g.fillRect(0, 0, w, h);
    const r = seeded(8);
    for (let i = 0; i < 170; i++) {
      const x = r() * w;
      const y = r() * h;
      const l = 40 + r() * 190;
      g.fillStyle = ['rgba(255,214,96,0.5)', 'rgba(255,150,40,0.5)', 'rgba(160,24,10,0.45)'][i % 3];
      // Drawn twice so the strip tiles top to bottom.
      for (const dy of [0, -h]) {
        g.beginPath();
        g.ellipse(x, y + dy + l / 2, 2 + r() * 7, l / 2, 0, 0, 7);
        g.fill();
      }
    }
  }).clone();
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(1, height / (width * 2.4));
  const geo = new THREE.CylinderGeometry(width * 0.62, width * 0.62, height, 20, 1, true, -1.1, 2.2);
  const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map, color: new THREE.Color(1.5, 1.35, 1.2) }));
  return { mesh, map };
}

export interface Volcano {
  lava: Liquid;
  /** Follow the camera up the shaft and the lava behind it. */
  tick(t: number, camY: number, lavaY: number, hype: number): void;
  /** Glowing bubble for the lava surface. */
  bubble(): THREE.Mesh;
}

const WALL_X = 12.2;
const WALL_Z = 10;
const TOP = 72;

let bubbleGeo: THREE.BufferGeometry | null = null;

export function buildVolcano(scene: THREE.Scene): Volcano {
  const sun = stage(scene, { sky: [0x2b1440, 0xff8a4a], clouds: 0.4, sun: [-5, 11, 10], sunColor: 0xffd2b0, sunPower: 2.1, fill: [0xb9a4ff, 0xff7a3a, 0.75], reach: 15 });
  const r = seeded(66);
  const sunFrom = sun.position.clone();

  const walls: Placement[][] = [[], [], []];
  const gems: Placement[][] = [[], []];
  const seats: Placement[] = [];
  const decks: Placement[] = [];
  const cold = new THREE.Color(0xc4b8ff);
  const warm = new THREE.Color(0xffd0b8);
  for (let i = 0; i < 21; i++) {
    const a = -Math.PI / 2 + (i / 20 - 0.5) * Math.PI * 1.5;
    const yaw = Math.atan2(-Math.cos(a) * WALL_X, -Math.sin(a) * WALL_Z);
    for (let h = -1; h < TOP / 9; h++) {
      const out = 1 + (r() - 0.5) * 0.09;
      walls[(i * 2 + h + 3) % 3].push({ at: [Math.cos(a) * WALL_X * out, h * 9 + (i % 3) * 1.7, Math.sin(a) * WALL_Z * out], rot: yaw + (r() - 0.5) * 0.12, color: warm.clone().lerp(cold, Math.min(1, h / 6)).getHex() });
      if (i > 2 && i < 18 && r() > 0.45) gems[(i + h + 1) % 2].push({ at: [Math.cos(a) * WALL_X * 0.93, h * 9 + r() * 8, Math.sin(a) * WALL_Z * 0.93], rot: new THREE.Euler(0.95, yaw, 0, 'YXZ'), scale: 0.7 + r() * 0.7 });
    }
  }
  walls.forEach((w, i) => scene.add(repeat(palisade(i + 1), w)));
  scene.add(repeat(crystals(0x16a4dc, 5), gems[0], false), repeat(crystals(0x9a34e8, 9), gems[1], false));

  // Spectators watch from balconies that climb the wall.
  for (let k = 0; k < 22; k++) {
    const a = -Math.PI / 2 + [-0.62, 0.55, -0.3, 0.28][k % 4] * Math.PI * 0.72;
    const y = 2.6 + k * 2.9;
    const yaw = Math.atan2(-Math.cos(a) * WALL_X, -Math.sin(a) * WALL_Z);
    const at = new THREE.Vector3(Math.cos(a) * WALL_X * 0.89, y, Math.sin(a) * WALL_Z * 0.89);
    decks.push({ at: at.toArray() as unknown as V3, rot: yaw });
    for (let s = 0; s < 4; s++) seats.push({ at: [at.x + Math.cos(yaw) * (s - 1.5) * 0.66, y + 0.06, at.z - Math.sin(yaw) * (s - 1.5) * 0.66], rot: yaw, scale: 1.15 });
  }
  scene.add(repeat(balcony(), decks));
  const crowd = new Crowd(seats);
  scene.add(crowd);

  const falls = [[-0.2, 1.5], [0.72, 1.1], [-0.86, 1.2]].map(([k, w]) => {
    const f = lavafall(w, TOP + 12);
    const a = -Math.PI / 2 + k * Math.PI * 0.6;
    f.mesh.position.set(Math.cos(a) * WALL_X * 0.95, TOP / 2 - 6, Math.sin(a) * WALL_Z * 0.95);
    f.mesh.rotation.y = Math.atan2(-Math.cos(a) * WALL_X, -Math.sin(a) * WALL_Z);
    scene.add(f.mesh);
    return f;
  });

  const lava = new Liquid(new THREE.CircleGeometry(34, 64).rotateX(-Math.PI / 2), { kind: 'lava', deep: HOT[0], shallow: HOT[1], crest: HOT[2], scale: 0.3, speed: 0.55, wave: 0.6, glow: 1.5 });
  scene.add(lava);
  // Heat glow climbing the rock just above the surface.
  const fade = painted('volcano:fade', 8, 256, (g, w, h) => {
    const k = g.createLinearGradient(0, 0, 0, h);
    k.addColorStop(0, '#000000');
    k.addColorStop(0.55, '#3a0f04');
    k.addColorStop(1, '#ff6a1c');
    g.fillStyle = k;
    g.fillRect(0, 0, w, h);
  });
  const halo = new THREE.Mesh(
    new THREE.CylinderGeometry(1, 1, 7, 64, 1, true).scale(WALL_X * 0.86, 1, WALL_Z * 0.86),
    new THREE.MeshBasicMaterial({ map: fade, side: THREE.BackSide, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.55 }),
  );
  halo.position.y = 3.5;
  lava.add(halo);
  const raft = new THREE.Group();
  // Cooling boulders bobbing at the edge of the pool.
  for (let i = 0; i < 9; i++) {
    const a = -Math.PI * (0.04 + i * 0.115);
    const b = boulder(0x5b4458, 2 + (i % 3));
    b.position.set(Math.cos(a) * 9.6, 0, Math.sin(a) * 7.8);
    b.scale.setScalar(1.3 + (i % 3) * 0.45);
    b.rotation.y = i * 1.7;
    raft.add(b);
  }
  lava.add(raft);
  const lights = [[-4.5, 2.5], [4.5, 2.5], [0, -5]].map(([x, z]) => {
    const l = new THREE.PointLight(0xff6a24, 46, 17, 1.6);
    l.position.set(x, 1.8, z);
    lava.add(l);
    return l;
  });
  const embers = new Motes(130, [20, 20, 16], [0, 6, -1], 1.5, 0.055, 0xff8a34, 3);
  scene.add(embers);

  return {
    lava,
    tick(t, camY, lavaY, hype) {
      lava.tick(t);
      raft.children.forEach((b, i) => {
        b.position.y = Math.sin(t * 0.9 + i * 1.7) * 0.16;
        b.rotation.z = Math.sin(t * 0.7 + i) * 0.12;
      });
      lights.forEach((l, i) => (l.intensity = 46 + Math.sin(t * 7 + i * 2) * 5 + Math.sin(t * 13.7 + i) * 4));
      falls.forEach((f, i) => (f.map.offset.y = (t * (0.34 + i * 0.05)) % 1));
      crowd.tick(t, hype);
      embers.tick(t, lavaY);
      // Move the shadow camera in steps, so shadow edges hold still between them.
      const lift = Math.round(camY / 4) * 4;
      sun.position.copy(sunFrom).y += lift;
      sun.target.position.y = lift;
    },
    bubble() {
      bubbleGeo ??= keep(new THREE.SphereGeometry(1, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.6));
      return new THREE.Mesh(bubbleGeo, new THREE.MeshStandardMaterial({ color: 0xd83a08, emissive: 0xff4a08, emissiveIntensity: 0.9, roughness: 0.55 }));
    },
  };
}

/** The wide floor everyone starts on. */
export function buildFloor(radius: number): THREE.Mesh {
  const m = ledge(0x7566ae, 1, 0.1, 0.22);
  m.scale.set(radius, 5.5, radius);
  return m;
}

/** All the ledges, drawn in a few instanced batches. */
export function buildLedges(spots: { x: number; y: number; z: number; r: number; tint: number }[]): THREE.Object3D {
  const g = new THREE.Group();
  TINTS.forEach((tint, k) => {
    for (const seed of [2, 3]) {
      const mine = spots.filter((s, i) => s.tint === k && i % 2 === seed % 2);
      if (mine.length) g.add(repeat(ledge(tint, seed, 0.2, 0.75), mine.map((s, i) => ({ at: [s.x, s.y, s.z], rot: i * 1.3, scale: [s.r, 1, s.r] }))));
    }
  });
  return g;
}
