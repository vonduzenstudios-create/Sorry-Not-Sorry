import * as THREE from 'three';
import type { V3 } from '../../render/sculpt';
import { barrel, crate, lantern, sack } from './goods';
import { C, chance, halo, many, Plume, prop, propGeometry, put, shade, type Kit, type Spot } from './kit';
import { modelMesh } from '../../render/model';
import { CROSSINGS, nodeAt, trackPoint, trackYaw, TRACK_LENGTH, type Station } from './layout';

/* The Gulch Express and everything it runs on. */

const GAUGE = 0.62;
/** Top of the rails: just proud of a board tile, so tiles can sit in a crossing. */
const RAIL_TOP = 0.3;

const iron = { finish: 'metal', roughness: 0.5 } as const;
const brass = { finish: 'metal', roughness: 0.2, metalness: 0.75, glow: 0.1 } as const;

// ------------------------------------------------------------------ track

/** Steel rail swept along the whole figure eight. */
function rail(side: number): THREE.BufferGeometry {
  const profile = [[-0.075, 0.1], [-0.022, 0.13], [-0.022, 0.24], [-0.05, 0.255], [-0.05, RAIL_TOP], [0.05, RAIL_TOP], [0.05, 0.255], [0.022, 0.24], [0.022, 0.13], [0.075, 0.1]];
  const steps = 420;
  const pos: number[] = [];
  const index: number[] = [];
  const m = profile.length;
  for (let i = 0; i <= steps; i++) {
    const s = (i / steps) * TRACK_LENGTH;
    const p = trackPoint(s);
    const yaw = trackYaw(s);
    const [nx, nz] = [Math.sin(yaw), Math.cos(yaw)];
    // Each profile edge gets its own pair of vertices so the steel stays crisp.
    for (let j = 0; j < m - 1; j++) for (const [o, y] of [profile[j], profile[j + 1]]) pos.push(p.x + nx * (side * GAUGE + o), y, p.z + nz * (side * GAUGE + o));
  }
  const row = (m - 1) * 2;
  for (let i = 0; i < steps; i++) {
    for (let j = 0; j < m - 1; j++) {
      const a = i * row + j * 2;
      index.push(a, a + row, a + 1, a + 1, a + row, a + row + 1);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(index);
  geo.computeVertexNormals();
  return geo;
}

export function track(): THREE.Group {
  const g = new THREE.Group();
  g.add(
    prop('gulch:rails', (k) => {
      for (const s of [-1, 1]) k.add(rail(s), 0xa9a4ae, { finish: 'metal', roughness: 0.28 });
    }),
  );
  const near = (s: number, r: number) => CROSSINGS.some((c) => Math.abs(trackPoint(s).distanceTo(trackPoint(c.s))) < r);
  const sleepers: Spot[] = [];
  const n = Math.round(TRACK_LENGTH / 0.68);
  for (let i = 0; i < n; i++) {
    const s = (i / n) * TRACK_LENGTH;
    if (near(s, 1.25)) continue;
    const p = trackPoint(s);
    sleepers.push({ x: p.x, z: p.z, ry: trackYaw(s) + (chance(i) - 0.5) * 0.06, s: 0.96 + chance(i + 900) * 0.1 });
  }
  g.add(many('gulch:sleeper', (k) => {
    k.plank([0.34, 0.14, 1.95], 0x6b452c, [0, 0.055, 0], [0, 0, 0], { bevel: 0.03 });
    for (const z of [-GAUGE, GAUGE]) for (const d of [-0.1, 0.1]) k.pole(0.026, 0.026, 0.05, 0x7a7078, [d * 0.7, 0.14, z + d], [0, 0, 0], { ...iron, seg: 6 });
  }, sleepers));
  const stones: Spot[] = [];
  for (let i = 0; i < 900; i++) {
    const s = chance(i * 3) * TRACK_LENGTH;
    if (near(s, 1.6)) continue;
    const p = trackPoint(s);
    const yaw = trackYaw(s);
    const o = (chance(i * 3 + 1) * 2 - 1) * 1.45;
    stones.push({ x: p.x + Math.sin(yaw) * o, y: 0.02, z: p.z + Math.cos(yaw) * o, s: 0.6 + chance(i * 3 + 2) * 0.9, ry: i });
  }
  g.add(many('gulch:ballast', (k) => void k.add(new THREE.DodecahedronGeometry(0.095, 0), 0x9b8a80, { finish: 'stone', scale: [1.2, 0.75, 1] }), stones, false));
  return g;
}

/** Finds `count` spots beside the space at `x`,`z` for something `h` tall. */
export type Roadside = (x: number, z: number, h: number, count: number) => [number, number][];

/** Plank decks and warning signs where the trail meets the rails. Returns the lamps that flash. */
export function crossings(roadside: Roadside): { group: THREE.Group; lamps: { at: number; sprite: THREE.Sprite }[] } {
  const group = new THREE.Group();
  const lamps: { at: number; sprite: THREE.Sprite }[] = [];
  const done = new Set<string>();
  CROSSINGS.forEach((c, i) => {
    if (done.has(c.node)) return;
    done.add(c.node);
    const [x, z] = nodeAt(c.node);
    const yaw = trackYaw(c.s);
    const diamond = c.node === 'diamond';
    const deck = prop(diamond ? 'gulch:deck:diamond' : 'gulch:deck', (k) => {
      const list = Array.from({ length: diamond ? 9 : 8 }, (_, j) => ({ size: [0.31, 0.12, diamond ? 2.6 : 2.9] as V3, at: [-1.2 + j * 0.34 - (diamond ? 0.16 : 0), 0.05 + k.jitter(0.008), 0] as V3, tint: 0.75 + k.roll() * 0.45 }));
      k.slabs(list, 0x8a5a36, { finish: 'wood', grain: 'z' });
    });
    put(group, deck, x, 0, z, diamond ? 0 : yaw);
    for (const [px, pz] of roadside(x, z, 2.3, 2)) {
      const sign = prop('gulch:crossbuck', (k) => {
        k.pole(0.16, 0.2, 0.14, C.stone, [0, 0.07, 0], [0, 0, 0], { finish: 'stone' });
        for (let j = 0; j < 7; j++) k.pole(0.062, 0.062, 0.271, j % 2 ? 0xc33a2a : C.white, [0, 0.27 + j * 0.27, 0], [0, 0, 0], { bevel: 0.004 });
        for (const s of [-1, 1]) {
          k.plank([1.15, 0.2, 0.05], C.white, [0, 1.95, 0.08 + s * 0.012], [0, 0, s * 0.72], { bevel: 0.02 });
          k.plank([1.0, 0.045, 0.02], 0xc33a2a, [0, 1.95, 0.115 + s * 0.012], [0, 0, s * 0.72]);
          k.pole(0.12, 0.12, 0.08, C.iron, [s * 0.3, 1.38, 0.08], [Math.PI / 2, 0, 0], iron);
          k.add(new THREE.SphereGeometry(0.085, 18, 12), 0xd42a1e, { at: [s * 0.3, 1.38, 0.12], scale: [1, 1, 0.5], roughness: 0.12, glow: 0.35 });
        }
        k.plank([0.66, 0.06, 0.05], C.iron, [0, 1.38, 0.05], [0, 0, 0], iron);
        k.turned([[0.001, 0.14], [0.05, 0.13], [0.09, 0.05], [0.13, 0], [0.001, 0]], C.brass, { ...brass, at: [0, 2.3, 0] });
      });
      put(group, sign, px, 0, pz);
      for (const s of [-1, 1]) {
        const sprite = put(group, halo(0.9, 0, 0xff2a18), px + s * 0.3, 1.38, pz + 0.25);
        sprite.userData.side = s;
        lamps.push({ at: i, sprite });
      }
    }
  });
  return { group, lamps };
}

/** Platform, canopy and name board between the rails and the trail. */
export function halt(st: Station): THREE.Mesh {
  const mesh = prop(`gulch:halt:${st.node}`, (k) => {
    const len = 4.6;
    k.plank([len - 0.1, 0.34, 1.1], C.timberDark, [0, 0.17, 0]);
    k.slabs(Array.from({ length: 17 }, (_, i) => ({ size: [0.255, 0.07, 1.22] as V3, at: [-len / 2 + 0.135 + i * 0.27, 0.37 + k.jitter(0.006), 0] as V3, tint: 0.8 + k.roll() * 0.36 })), C.timberPale, { finish: 'wood', grain: 'z' });
    k.plank([len, 0.09, 0.12], 0xe0a030, [0, 0.37, 0.6]);
    for (const x of [-2.1, -0.7, 0.7, 2.1]) k.plank([0.16, 0.36, 0.16], C.timber, [x, 0.18, 0.5]);
    // Name board on two posts, readable from the board camera whichever way the platform faces.
    const face = -st.yaw;
    const sideways = Math.abs(Math.cos(face)) < 0.6;
    for (const x of [-1.75, 1.75]) {
      k.within([x, 0.4, -0.2], [0, 0, 0], () => {
        k.plank([0.13, 1.5, 0.13], C.timber, [0, 0.75, 0], [0, 0, 0], { bevel: 0.025 });
        k.add(new THREE.SphereGeometry(0.085, 16, 12), C.brass, { ...brass, at: [0, 1.56, 0] });
      });
    }
    const [name, color] = ({ ranch: ['RANCH', 0x8f2a22], depot: ['TOWN', 0x1f4a42], camp: ['CAMP', 0x27566a], mine: ['MINE', 0x5a3a2c] } as Record<string, [string, number]>)[st.node];
    k.within([0, sideways ? 2.36 : 1.62, -0.2], [0, face, 0], () => {
      k.plank([1.9, 0.56, 0.1], color, [0, 0, 0], [0, 0, 0], { bevel: 0.03 });
      for (const y of [-0.3, 0.3]) k.plank([2, 0.07, 0.15], C.cream, [0, y, 0], [0, 0, 0], { bevel: 0.02 });
      k.letters(name, 0.36, C.cream, [0, 0, 0.055], { maxW: 1.6 });
      k.letters(name, 0.36, C.cream, [0, 0, -0.055], { maxW: 1.6, rot: [0, Math.PI, 0] });
    });
    k.plank([3.6, 0.09, 0.1], C.timber, [0, 1.95, -0.2]);
    lantern(k, [-1.45, 1.6, -0.2], 0.75);
    k.within([-1.9, 0.4, 0.15], [0, 0.4, 0], () => barrel(k, 0x8f552c, 0.7));
    k.within([1.75, 0.4, 0.25], [0, -0.3, 0], () => crate(k, 0.42, 0xb0763c));
    k.within([1.35, 0.4, 0.2], [0, 0.9, 0], () => void sack(k), 0.8);
  });
  mesh.position.set(st.x, 0, st.z);
  mesh.rotation.y = st.yaw;
  return mesh;
}

/** Semaphore beside each lever space; the arm swings when the signal is thrown. */
export function semaphore(): { group: THREE.Group; arm: THREE.Object3D; lever: THREE.Object3D } {
  const group = new THREE.Group();
  group.add(
    prop('gulch:semaphore', (k) => {
      k.plank([0.5, 0.16, 0.5], C.stone, [0, 0.08, 0], [0, 0, 0], { finish: 'stone', bevel: 0.05 });
      k.plank([0.15, 3, 0.15], C.white, [0, 1.6, 0], [0, 0, 0], { bevel: 0.03 });
      k.plank([0.17, 0.5, 0.17], 0xc33a2a, [0, 0.45, 0], [0, 0, 0], { bevel: 0.03 });
      k.turned([[0.001, 0.36], [0.05, 0.28], [0.03, 0.2], [0.1, 0.1], [0.05, 0.02], [0.1, 0]], C.brass, { ...brass, at: [0, 3.1, 0] });
      // Lever frame at the foot.
      k.within([0.42, 0, 0.1], [0, 0, 0], () => {
        k.plank([0.3, 0.14, 0.42], C.timberDark, [0, 0.07, 0]);
        for (const x of [-0.09, 0.09]) k.metal(new THREE.TorusGeometry(0.2, 0.022, 6, 16, Math.PI), C.iron, { at: [x, 0.13, 0], rot: [0, Math.PI / 2, 0] });
      });
      k.strut([0.42, 0.2, 0.1], [0.08, 2.5, 0], 0.012, C.iron, { ...iron, seg: 6 });
    }),
  );
  const arm = prop('gulch:semaphore:arm', (k) => {
    const blade = new THREE.Shape([[0, -0.11], [1.05, -0.15], [0.93, 0], [1.05, 0.15], [0, 0.11]].map(([x, y]) => new THREE.Vector2(x, y)));
    k.cut(blade, 0.06, 0xd03a26, { at: [0.05, 0, 0.02], finish: 'wood', grain: 'x' });
    k.plank([0.13, 0.25, 0.07], C.white, [0.78, 0, 0.055], [0, 0, 0]);
    k.pole(0.1, 0.1, 0.1, C.iron, [0, 0, 0.03], [Math.PI / 2, 0, 0], iron);
    for (const [x, c] of [[-0.2, 0xe03a20], [-0.42, 0x2fae5e]] as const) {
      k.metal(new THREE.TorusGeometry(0.1, 0.025, 8, 20), C.iron, { at: [x, 0, 0.05] });
      k.add(new THREE.SphereGeometry(0.09, 16, 12), c, { at: [x, 0, 0.05], scale: [1, 1, 0.35], roughness: 0.1, glow: 0.9 });
    }
  });
  put(group, arm, 0, 2.72, 0.08);
  const lever = prop('gulch:semaphore:lever', (k) => {
    k.pole(0.022, 0.03, 0.85, 0xb9b4c0, [0, 0.42, 0], [0, 0, 0], iron);
    k.pole(0.045, 0.04, 0.22, 0xc33a2a, [0, 0.86, 0], [0, 0, 0], { finish: 'plain', roughness: 0.3 });
  });
  put(group, lever, 0.42, 0.1, 0.1);
  lever.rotation.x = -0.4;
  return { group, arm, lever };
}

/** Two-storey signal cabin watching over the Diamond. */
export const signalBox = (): THREE.Mesh =>
  prop('gulch:signalbox', (k) => {
    const wall = 0x2f6f6a;
    k.bricks(2.2, 1.2, C.brick, [0, 0, 1], 0);
    k.bricks(2, 1.2, C.brick, [1.1, 0, 0], Math.PI / 2);
    k.bricks(2, 1.2, C.brick, [-1.1, 0, 0], -Math.PI / 2);
    k.plank([2.18, 2.7, 1.98], shade(wall, 0.45), [0, 1.35, 0]);
    k.plank([2.5, 0.13, 2.3], C.cream, [0, 1.24, 0], [0, 0, 0], { bevel: 0.03 });
    for (const [w, ry, d] of [[2.2, 0, 1], [2, Math.PI / 2, 1.1], [2, -Math.PI / 2, 1.1]] as const) {
      k.siding(0.55, () => w / 2, wall, [Math.sin(ry) * d, 1.3, Math.cos(ry) * d], ry);
      // A band of windows all round.
      k.within([Math.sin(ry) * d, 2.28, Math.cos(ry) * d], [0, ry, 0], () => {
        k.plank([w - 0.12, 0.76, 0.04], 0xffb54a, [0, 0, 0.01], [0, 0, 0], { finish: 'plain', roughness: 0.08, glow: 0.55 });
        for (let i = 0; i <= 4; i++) k.plank([0.07, 0.82, 0.08], C.cream, [-w / 2 + 0.04 + (i / 4) * (w - 0.08), 0, 0.03]);
        for (const y of [-0.4, 0.05, 0.4]) k.plank([w, 0.06, 0.08], C.cream, [0, y, 0.03]);
      });
    }
    for (let i = 0; i < 4; i++) k.pole(0.024, 0.024, 0.5, [0xc33a2a, 0x3568b0, 0xe0a030, 0xc33a2a][i], [-0.6 + i * 0.35, 2.1, 1.12], [-0.2 + (i % 2) * 0.35, 0, 0], { ...iron, seg: 8 });
    for (const s of [0, Math.PI]) k.within([0, 3.5, 0], [0, s, 0], () => k.shingles(2.9, 1.65, 0x7a3a2c, [0, -0.38, 0.68], [0.52, 0, 0], { tile: 0.26 }));
    for (const s of [-1, 1]) {
      const gable = new THREE.Shape([[-1.05, 0], [1.05, 0], [0, 0.62]].map(([x, y]) => new THREE.Vector2(x, y)));
      k.cut(gable, 0.08, wall, { at: [s * 1.1, 2.72, 0], rot: [0, (s * Math.PI) / 2, 0], finish: 'wood' });
    }
    k.plank([2.96, 0.1, 0.18], C.cream, [0, 3.54, 0]);
    // Outside stair.
    for (let i = 0; i < 6; i++) k.plank([0.7, 0.07, 0.3], C.timberPale, [1.5, 0.2 + i * 0.2, 1.25 - i * 0.3]);
    for (const x of [1.18, 1.84]) k.strut([x, 0.08, 1.4], [x, 1.28, -0.4], 0.05, C.timber);
    k.plank([0.86, 0.09, 0.8], C.timberPale, [1.5, 1.25, -0.75]);
    k.plank([1.7, 0.38, 0.07], 0x2c1620, [0, 1.62, 1.09], [0, 0, 0], { bevel: 0.02 });
    k.letters('DIAMOND', 0.25, 0xffc64a, [0, 1.62, 1.13], { maxW: 1.5 });
  });

// ------------------------------------------------------------------ rolling stock

const RED = 0xb02a20;
const GREEN = 0x1d5a4a;

/** Wheels are separate so they can turn: [x, radius]. */
interface Car {
  body: (k: Kit) => void;
  wheels: [number, number][];
  /** Offset of the car's middle behind the train's middle. */
  back: number;
}

function wheel(k: Kit, r: number): void {
  k.metal(new THREE.TorusGeometry(r - 0.03, 0.04, 6, 24), 0x8f8a96, { roughness: 0.3 });
  k.pole(r + 0.02, r + 0.02, 0.03, 0x6e6976, [0, 0, -0.045], [Math.PI / 2, 0, 0], { ...iron, seg: 24, bevel: 0.01 });
  k.pole(r - 0.05, r - 0.05, 0.05, RED, [0, 0, 0], [Math.PI / 2, 0, 0], { finish: 'plain', roughness: 0.35, seg: 20, bevel: 0.01 });
  for (let i = 0; i < 10; i++) k.strut([0, 0, 0.03], [Math.cos(i * 0.6283) * (r - 0.05), Math.sin(i * 0.6283) * (r - 0.05), 0.03], 0.022, 0xe0b04a, { finish: 'plain', seg: 6 });
  k.pole(0.08, 0.08, 0.13, C.brass, [0, 0, 0.02], [Math.PI / 2, 0, 0], { ...brass });
}

/** Bogie frame hiding the axles under a car. */
function truck(k: Kit, x: number, r: number): void {
  k.plank([0.95, 0.14, 1.0], 0x2e2a36, [x, RAIL_TOP + r + 0.06, 0], [0, 0, 0], iron);
}

function locomotive(k: Kit): void {
  const y0 = RAIL_TOP;
  const cy = y0 + 1.08;
  k.plank([3.5, 0.16, 0.86], 0x2e2a36, [-0.05, y0 + 0.5, 0], [0, 0, 0], iron);
  // Boiler, bands and smokebox.
  k.pole(0.46, 0.46, 2.05, GREEN, [0.35, cy, 0], [0, 0, Math.PI / 2], { finish: 'plain', roughness: 0.22, seg: 36 });
  for (const x of [-0.45, 0.05, 0.55, 1.05]) k.pole(0.478, 0.478, 0.06, C.brass, [x, cy, 0], [0, 0, Math.PI / 2], { ...brass, seg: 36, bevel: 0.01 });
  k.pole(0.49, 0.49, 0.42, 0x2b2833, [1.42, cy, 0], [0, 0, Math.PI / 2], { ...iron, seg: 36 });
  k.pole(0.4, 0.4, 0.06, 0x3a3644, [1.65, cy, 0], [0, 0, Math.PI / 2], { ...iron, seg: 32 });
  k.metal(new THREE.TorusGeometry(0.4, 0.025, 8, 36), C.brass, { at: [1.66, cy, 0], rot: [0, Math.PI / 2, 0], ...brass });
  for (let i = 0; i < 10; i++) k.add(new THREE.SphereGeometry(0.024, 8, 6), C.brass, { ...brass, at: [1.68, cy + Math.sin(i * 0.628) * 0.33, Math.cos(i * 0.628) * 0.33] });
  k.pole(0.1, 0.1, 0.06, C.brass, [1.7, cy, 0], [0, 0, Math.PI / 2], brass);
  // Balloon stack.
  k.turned([[0.2, 0], [0.16, 0.08], [0.15, 0.4], [0.2, 0.5], [0.4, 0.86], [0.42, 0.95], [0.36, 1.04], [0.24, 1.1], [0.2, 1.1], [0.2, 1.0]], 0x2b2833, { ...iron, at: [1.36, cy + 0.42, 0], seg: 32 });
  k.metal(new THREE.TorusGeometry(0.415, 0.03, 8, 32), C.brass, { at: [1.36, cy + 1.35, 0], rot: [Math.PI / 2, 0, 0], ...brass });
  // Bell in its yoke, sand dome, steam dome, whistle.
  k.turned([[0.001, 0.2], [0.06, 0.19], [0.09, 0.1], [0.14, 0], [0.12, 0]], C.brass, { ...brass, at: [0.82, cy + 0.58, 0], seg: 24 });
  for (const z of [-0.17, 0.17]) k.plank([0.05, 0.34, 0.04], 0x2b2833, [0.82, cy + 0.6, z], [0, 0, 0], iron);
  k.plank([0.05, 0.05, 0.38], 0x2b2833, [0.82, cy + 0.79, 0], [0, 0, 0], iron);
  k.turned([[0.24, 0], [0.2, 0.06], [0.2, 0.24], [0.15, 0.34], [0.001, 0.39]], RED, { finish: 'plain', roughness: 0.25, at: [0.28, cy + 0.4, 0], seg: 28 });
  k.turned([[0.26, 0], [0.21, 0.06], [0.21, 0.28], [0.16, 0.4], [0.001, 0.46]], C.brass, { ...brass, at: [-0.28, cy + 0.4, 0], seg: 28 });
  k.pole(0.035, 0.035, 0.2, C.brass, [-0.55, cy + 0.6, 0.12], [0, 0, 0], brass);
  // Lamp.
  k.plank([0.32, 0.36, 0.34], RED, [1.56, cy + 0.66, 0], [0, 0, 0], { finish: 'plain', roughness: 0.3, bevel: 0.04 });
  k.pole(0.15, 0.15, 0.06, C.brass, [1.74, cy + 0.66, 0], [0, 0, Math.PI / 2], brass);
  k.add(new THREE.SphereGeometry(0.125, 20, 14), 0xfff0b8, { at: [1.75, cy + 0.66, 0], scale: [0.5, 1, 1], glow: 2 });
  // Cab with arched windows and a curved roof.
  k.plank([0.08, 1.2, 1.24], RED, [-0.72, cy + 0.42, 0], [0, 0, 0], { finish: 'plain', roughness: 0.28 });
  for (const s of [-1, 1]) {
    const side = new THREE.Shape([[-1, -0.3], [0, -0.3], [0, 1], [-1, 1]].map(([x, y]) => new THREE.Vector2(x, y)));
    const hole = new THREE.Path();
    hole.moveTo(-0.8, 0.28);
    hole.lineTo(-0.2, 0.28);
    hole.lineTo(-0.2, 0.62);
    hole.absarc(-0.5, 0.62, 0.3, 0, Math.PI);
    side.holes.push(hole);
    k.cut(side, 0.07, RED, { at: [-0.68, cy - 0.04, s * 0.6 - 0.035], roughness: 0.28, bevel: 0.012 });
    k.plank([0.74, 0.045, 0.1], C.brass, [-1.18, cy + 0.22, s * 0.62], [0, 0, 0], brass);
    k.letters('4', 0.24, C.brass, [-1.18, cy - 0.12, s * 0.645], { rot: [0, s < 0 ? Math.PI : 0, 0], depth: 0.02, ...brass });
    // Side rods' slide bar, cylinder and running board.
    k.plank([2.6, 0.05, 0.22], C.brass, [0.42, y0 + 0.78, s * 0.56], [0, 0, 0], brass);
    k.pole(0.17, 0.17, 0.5, 0x2b2833, [1.2, y0 + 0.42, s * 0.66], [0, 0, Math.PI / 2], { ...iron, seg: 24 });
    for (const x of [-0.24, 0.24]) k.pole(0.185, 0.185, 0.05, C.brass, [1.2 + x, y0 + 0.42, s * 0.66], [0, 0, Math.PI / 2], { ...brass, seg: 24 });
    k.plank([1.6, 0.045, 0.045], 0xc8c4d0, [-0.02, y0 + 0.34, s * 0.77], [0, 0, 0], { finish: 'metal', roughness: 0.25 });
    k.tube([[1.5, cy + 0.42, s * 0.38], [0.4, cy + 0.36, s * 0.42], [-0.66, cy + 0.36, s * 0.42]], 0.022, C.brass, { ...brass, seg: 10 });
  }
  const roof = new THREE.Shape();
  roof.moveTo(-0.78, 0);
  roof.quadraticCurveTo(0, 0.3, 0.78, 0);
  roof.lineTo(0.78, 0.07);
  roof.quadraticCurveTo(0, 0.4, -0.78, 0.07);
  k.cut(roof, 1.36, 0x2b2833, { at: [-1.86, cy + 0.93, 0], rot: [0, Math.PI / 2, 0], roughness: 0.4 });
  // Footplate crew.
  k.within([-1.25, cy - 0.2, 0.18], [0, 0, 0], () => {
    k.pole(0.13, 0.17, 0.5, 0x35588f, [0, 0.4, 0], [0, 0, 0], { finish: 'fabric' });
    k.add(new THREE.SphereGeometry(0.15, 20, 16), 0xb77a54, { at: [0, 0.78, 0], finish: 'skin' });
    k.add(new THREE.SphereGeometry(0.1, 16, 12), 0xe8e0d4, { at: [0.09, 0.7, 0], scale: [0.7, 0.8, 1.1], finish: 'fur' });
    k.pole(0.155, 0.16, 0.12, 0x35588f, [0, 0.9, 0], [0, 0, 0], { finish: 'fabric' });
    k.plank([0.2, 0.03, 0.24], 0x35588f, [0.14, 0.86, 0], [0, 0, 0], { finish: 'fabric' });
  });
  // Cowcatcher: fanned bars down to a pointed sill.
  k.plank([0.14, 0.26, 1.3], RED, [1.72, y0 + 0.44, 0], [0, 0, 0], { finish: 'plain', roughness: 0.3, bevel: 0.04 });
  for (let i = -4; i <= 4; i++) {
    const z = i * 0.155;
    k.strut([1.76, y0 + 0.52, z * 0.9], [2.32 - Math.abs(z) * 0.62, y0 - 0.12, z], 0.032, 0xe0a030, { finish: 'plain', roughness: 0.35, seg: 8 });
  }
  for (const s of [-1, 1]) k.strut([2.34, y0 - 0.12, 0], [1.92, y0 - 0.12, s * 0.66], 0.04, 0xe0a030, { finish: 'plain', roughness: 0.35 });
  truck(k, 1.3, 0.24);
}

function tender(k: Kit): void {
  const y0 = RAIL_TOP;
  k.plank([1.6, 0.14, 1.04], 0x2e2a36, [0, y0 + 0.48, 0], [0, 0, 0], iron);
  k.plank([1.5, 0.7, 1.14], GREEN, [0, y0 + 0.88, 0], [0, 0, 0], { finish: 'plain', roughness: 0.25, bevel: 0.06 });
  for (const y of [0.6, 1.2]) k.plank([1.54, 0.05, 1.18], C.brass, [0, y0 + y, 0], [0, 0, 0], brass);
  for (let i = 0; i < 26; i++) {
    const [x, z] = [k.jitter(0.62), k.jitter(0.42)];
    k.add(new THREE.DodecahedronGeometry(0.11 + k.roll() * 0.07, 0), 0x2a2630, { at: [x, y0 + 1.24 + (1 - Math.abs(x) / 0.7) * 0.2 * k.roll(), z], rot: [k.roll() * 3, k.roll() * 3, 0], roughness: 0.35, metalness: 0.2 });
  }
  for (const s of [-1, 1]) k.letters('D.G.', 0.28, C.brass, [0, y0 + 0.9, s * 0.575], { rot: [0, s < 0 ? Math.PI : 0, 0], depth: 0.015, ...brass });
}

function coach(k: Kit): void {
  const y0 = RAIL_TOP;
  const len = 3.1;
  k.plank([len + 0.5, 0.13, 1.1], 0x2e2a36, [0, y0 + 0.48, 0], [0, 0, 0], iron);
  k.plank([len, 0.52, 1.2], RED, [0, y0 + 0.8, 0], [0, 0, 0], { finish: 'plain', roughness: 0.28, bevel: 0.03 });
  k.plank([len - 0.06, 0.62, 1.12], 0xffb54a, [0, y0 + 1.32, 0], [0, 0, 0], { finish: 'plain', roughness: 0.1, glow: 0.65 });
  k.plank([len, 0.2, 1.2], RED, [0, y0 + 1.7, 0], [0, 0, 0], { finish: 'plain', roughness: 0.28, bevel: 0.03 });
  for (const s of [-1, 1]) {
    for (let i = 0; i <= 6; i++) k.plank([0.1, 0.66, 0.06], C.cream, [-len / 2 + 0.05 + (i / 6) * (len - 0.1), y0 + 1.32, s * 0.58]);
    for (const y of [0.57, 1.06, 1.61, 1.79]) k.plank([len + 0.03, 0.04, 0.05], C.brass, [0, y0 + y, s * 0.6], [0, 0, 0], brass);
    k.letters('EXPRESS', 0.24, C.brass, [0, y0 + 0.81, s * 0.605], { rot: [0, s < 0 ? Math.PI : 0, 0], depth: 0.015, ...brass });
    // End platforms.
    k.plank([0.34, 0.05, 1.08], C.timberPale, [s * (len / 2 + 0.17), y0 + 0.57, 0]);
    for (const z of [-0.5, 0, 0.5]) k.pole(0.02, 0.02, 0.5, C.iron, [s * (len / 2 + 0.32), y0 + 0.82, z], [0, 0, 0], { ...iron, seg: 8 });
    k.pole(0.024, 0.024, 1.06, C.brass, [s * (len / 2 + 0.32), y0 + 1.07, 0], [Math.PI / 2, 0, 0], brass);
  }
  // Clerestory roof.
  const roof = new THREE.Shape();
  roof.moveTo(-0.7, 0);
  roof.quadraticCurveTo(-0.6, 0.2, -0.3, 0.24);
  roof.lineTo(0.3, 0.24);
  roof.quadraticCurveTo(0.6, 0.2, 0.7, 0);
  k.cut(roof, len + 0.6, 0x3a3240, { at: [-len / 2 - 0.3, y0 + 1.8, 0], rot: [0, Math.PI / 2, 0], roughness: 0.5 });
  k.plank([len - 0.2, 0.18, 0.56], C.cream, [0, y0 + 2.1, 0]);
  for (let i = 0; i < 7; i++) for (const s of [-1, 1]) k.plank([0.26, 0.1, 0.02], 0xffb54a, [-1.2 + i * 0.4, y0 + 2.1, s * 0.285], [0, 0, 0], { finish: 'plain', glow: 0.6 });
  k.plank([len, 0.07, 0.72], 0x3a3240, [0, y0 + 2.22, 0], [0, 0, 0], { bevel: 0.03 });
  truck(k, -1.05, 0.24);
  truck(k, 1.05, 0.24);
}

function caboose(k: Kit): void {
  const y0 = RAIL_TOP;
  const len = 1.9;
  k.plank([len + 0.5, 0.13, 1.1], 0x2e2a36, [0, y0 + 0.48, 0], [0, 0, 0], iron);
  k.plank([len, 1.1, 1.1], shade(0xd9932c, 0.55), [0, y0 + 1.1, 0]);
  for (const s of [-1, 1]) {
    k.siding(1.08, () => len / 2, 0xd9932c, [0, y0 + 0.56, s * 0.56], s > 0 ? 0 : Math.PI, { row: 0.14 });
    k.siding(1.08, () => 0.55, 0xd9932c, [(s * len) / 2, y0 + 0.56, 0], (s * Math.PI) / 2, { row: 0.14 });
    for (const x of [-0.5, 0.5]) {
      k.plank([0.42, 0.42, 0.05], C.cream, [x, y0 + 1.2, s * 0.6]);
      k.plank([0.3, 0.3, 0.06], C.glass, [x, y0 + 1.2, s * 0.61], [0, 0, 0], { finish: 'plain', roughness: 0.08 });
    }
    k.plank([0.32, 0.05, 1.08], C.timberPale, [s * (len / 2 + 0.17), y0 + 0.57, 0]);
    k.pole(0.024, 0.024, 1.06, C.brass, [s * (len / 2 + 0.3), y0 + 1.07, 0], [Math.PI / 2, 0, 0], brass);
    for (const z of [-0.5, 0.5]) k.pole(0.02, 0.02, 0.5, C.iron, [s * (len / 2 + 0.3), y0 + 0.82, z], [0, 0, 0], { ...iron, seg: 8 });
  }
  k.plank([len + 0.7, 0.1, 1.34], 0x7a2a20, [0, y0 + 1.7, 0], [0, 0, 0], { bevel: 0.04 });
  k.plank([0.86, 0.46, 0.86], 0xd9932c, [-0.1, y0 + 1.95, 0]);
  for (const s of [-1, 1]) k.plank([0.6, 0.24, 0.04], 0xffb54a, [-0.1, y0 + 1.98, s * 0.44], [0, 0, 0], { finish: 'plain', glow: 0.7 });
  k.plank([1.05, 0.09, 1.05], 0x7a2a20, [-0.1, y0 + 2.22, 0], [0, 0, 0], { bevel: 0.03 });
  k.add(new THREE.SphereGeometry(0.09, 16, 12), 0xff3a1e, { at: [-len / 2 - 0.12, y0 + 1.5, 0.46], glow: 1.4 });
  truck(k, 0, 0.24);
}

const CARS: Car[] = [
  { body: locomotive, wheels: [[-0.75, 0.4], [0.02, 0.4], [1.02, 0.24], [1.52, 0.24]], back: -3.5 },
  { body: tender, wheels: [[-0.45, 0.24], [0.45, 0.24]], back: -0.75 },
  { body: coach, wheels: [[-1.35, 0.24], [-0.8, 0.24], [0.8, 0.24], [1.35, 0.24]], back: 2.1 },
  { body: caboose, wheels: [[-0.42, 0.24], [0.42, 0.24]], back: 5.05 },
];

/** Reach of the train ahead of its middle: where the cowcatcher is. */
export const TRAIN_NOSE = 5.6;

export class Train {
  readonly group = new THREE.Group();
  readonly smoke = new Plume({ count: 12, size: 0.75, rise: 3.4, rate: 0.42, color: 0xf6efe8, drift: [0.35, 0, 0.1] });
  /** Where a passenger stands: on top of the coal, where everyone can see who paid. */
  readonly seat = new THREE.Vector3();
  private cars: { obj: THREE.Group; back: number }[] = [];
  private wheels: { mesh: THREE.InstancedMesh; r: number; list: { car: number; x: number; z: number }[] }[] = [];
  private glow = halo(1.6, 0.8, 0xffd890);

  constructor() {
    CARS.forEach((c, i) => {
      const obj = new THREE.Group();
      obj.add(modelMesh(propGeometry(`gulch:car:${i}`, c.body)));
      if (i === 0) put(obj, this.glow, 1.95, RAIL_TOP + 1.74, 0);
      this.cars.push({ obj, back: c.back });
      this.group.add(obj);
    });
    for (const r of [0.4, 0.24]) {
      const list = CARS.flatMap((c, car) => c.wheels.filter((w) => w[1] === r).flatMap(([x]) => [-1, 1].map((z) => ({ car, x, z }))));
      const mesh = many(`gulch:wheel:${r}`, (k) => wheel(k, r), list.map(() => ({ x: 0, z: 0 })));
      mesh.frustumCulled = false;
      this.wheels.push({ mesh, r, list });
      this.group.add(mesh);
    }
    this.group.add(this.smoke.group);
  }

  /** Lines the whole train up with its middle at `s`. */
  place(s: number): void {
    const p = new THREE.Vector3();
    for (const c of this.cars) {
      trackPoint(s - c.back, p);
      c.obj.position.set(p.x, 0, p.z);
      c.obj.rotation.y = trackYaw(s - c.back);
      c.obj.updateMatrix();
    }
    const m = new THREE.Matrix4();
    const roll = new THREE.Matrix4();
    for (const w of this.wheels) {
      roll.makeRotationZ(-s / w.r);
      w.list.forEach(({ car, x, z }, i) => {
        m.makeTranslation(x, RAIL_TOP + w.r, z * GAUGE);
        // The flange faces inward on both sides.
        if (z < 0) m.multiply(new THREE.Matrix4().makeRotationY(Math.PI)).multiply(new THREE.Matrix4().makeRotationZ((2 * s) / w.r));
        w.mesh.setMatrixAt(i, m.multiply(roll).premultiply(this.cars[car].obj.matrix));
      });
      w.mesh.instanceMatrix.needsUpdate = true;
    }
    const loco = this.cars[0].obj;
    (this.smoke.source ??= new THREE.Vector3()).set(1.36, RAIL_TOP + 2.65, 0).applyMatrix4(loco.matrix);
    this.seat.set(0, RAIL_TOP + 1.12, 0).applyMatrix4(this.cars[1].obj.matrix);
  }

  update(t: number): void {
    this.smoke.update(t);
    this.glow.material.opacity = 0.7 + Math.sin(t * 11) * 0.06;
  }
}
