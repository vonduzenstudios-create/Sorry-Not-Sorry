import * as THREE from 'three';
import { swordTheme } from '../audio/songs/graveSwordThemes';
import { cachedModel, Model, modelMesh } from '../render/model';
import { css } from '../render/palette';
import { makeCloud } from '../render/props';
import { bevelBox, bevelCylinder } from '../render/refine';
import { block, blend, ripple, type Sdf } from '../render/sculpt';
import type { SurfaceMaterial } from '../render/toon';
import { face, fall, knockOut, moveAnim, ring, scorePanel, separate, stick } from './common';
import { bush, copies, grassTuft, lamp, Motes, noise2, painted, rock, smooth, stage } from './setdressing';
import { Minigame, type MinigameDef, type MinigamePlayer } from './types';

const RADIUS = 7;
/** The inner disc never crumbles. */
const CORE = 4.2;
const SEGMENTS = 12;
const CRUMBLE_FROM = 22;
const CRUMBLE_EVERY = 2.2;
const SPEED = 4.2;
const DRAG = 3.2;
const SWING_TIME = 0.32;
const SWING_COOL = 0.65;
const SWING_REACH = 1.7;
const SPIN_TIME = 0.5;
const SPIN_COOL = 2.4;
const SPIN_REACH = 1.75;
const KNOCK = 5;
/** Every hit you take makes the next one send you further. */
const KNOCK_GROWTH = 0.28;
const TAU = Math.PI * 2;

type Attack = 'swing' | 'spin';

interface Fighter {
  vel: THREE.Vector3;
  pivot: THREE.Group;
  attack: Attack | null;
  attackT: number;
  swingCool: number;
  spinCool: number;
  hitThisAttack: Set<MinigamePlayer>;
  hits: number;
  stun: number;
}

interface Segment {
  mesh: THREE.Mesh<THREE.BufferGeometry, SurfaceMaterial>;
  /** Seconds until it falls; shakes for the last one. */
  fallIn: number;
  gone: boolean;
  drop: number;
}

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

const MARBLE = 0xe9dccb;
const MARBLE_DARK = 0xc7ae9c;
const GOLD = 0xf0b53e;
const gold = { metalness: 0.75, roughness: 0.24, glow: 0.06 } as const;

/** Arc-shaped paving slab between two radii; angles run from +Z toward +X. Top at y = 0. */
function slab(r0: number, r1: number, a0: number, a1: number, h: number): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  const b = 0.035;
  const n = 10;
  const p = (r: number, a: number) => new THREE.Vector2(Math.sin(a) * r, -Math.cos(a) * r);
  const pts: THREE.Vector2[] = [];
  for (let i = 0; i <= n; i++) pts.push(p(r1 - b, a0 + b / r1 + ((a1 - a0 - (2 * b) / r1) * i) / n));
  for (let i = n; i >= 0; i--) pts.push(p(r0 + b, a0 + b / r0 + ((a1 - a0 - (2 * b) / r0) * i) / n));
  shape.setFromPoints(pts);
  return new THREE.ExtrudeGeometry(shape, { depth: h - b * 2, bevelEnabled: true, bevelSize: b, bevelThickness: b, bevelSegments: 2 }).rotateX(-Math.PI / 2).translate(0, -h + b, 0);
}

/** One crumbling wedge of the outer ring, built around angle 0..1/12 turn. */
function wedge(kind: number): THREE.BufferGeometry {
  return cachedModel(`ss-wedge:${kind}`, () => {
    const m = new Model();
    const w = TAU / SEGMENTS;
    const g = 0.007;
    const [a, b] = kind ? [0xb5564c, 0xd98c62] : [MARBLE, 0xd9c3ae];
    m.add(slab(CORE + 0.03, 5.45, g, w * 0.5 - g / 2, 0.55), a, { finish: 'stone' });
    m.add(slab(CORE + 0.03, 5.45, w * 0.5 + g / 2, w - g, 0.55), b, { finish: 'stone' });
    m.add(slab(5.47, 6.5, g, w * 0.32, 0.55), b, { finish: 'stone' });
    m.add(slab(5.47, 6.5, w * 0.32 + g, w - g, 0.55), a, { finish: 'stone' });
    m.add(slab(6.53, 6.68, g, w - g, 0.5), GOLD, gold);
    m.add(slab(6.7, RADIUS, g, w - g, 0.62), MARBLE_DARK, { finish: 'stone' });
    // Broken rock clinging underneath.
    for (let i = 0; i < 5; i++) {
      const [an, r] = [w * (0.18 + (i % 3) * 0.32), 4.9 + (i % 2) * 1.1];
      m.add(new THREE.ConeGeometry(0.75 - (i % 3) * 0.14, 1.3 + (i % 3) * 0.4, 6), 0x8a6a78, { at: [Math.sin(an) * r, -1.62, Math.cos(an) * r], rot: [Math.PI, i, 0], finish: 'stone' });
    }
    return m;
  }).geometry;
}

/** Mosaic floor: every tile is laid one by one in rings, following the picture. */
function drawMosaic(g: CanvasRenderingContext2D): void {
  g.fillStyle = '#7d6a66';
  g.fillRect(-CORE, -CORE, CORE * 2, CORE * 2);
  const c = new THREE.Color();
  const pal = { cream: 0xf0e2ca, navy: 0x24366e, blue: 0x345a9c, teal: 0x2c7f8c, gold: 0xe0a238, red: 0xb03a38, rose: 0xd8806a };
  const step = 0.135;
  for (let k = 0; k * step < CORE + step; k++) {
    const r = (k + 0.5) * step;
    const n = Math.max(5, Math.round((r * TAU) / 0.155));
    for (let i = 0; i < n; i++) {
      const a = ((i + (k % 2) * 0.5) / n) * TAU;
      const f = ((a / TAU) * 16) % 1;
      const wave = Math.abs(f - 0.5) * 2;
      const long = Math.floor((a / TAU) * 16) % 2 === 0;
      const ray = 1.0 + (long ? 1.65 : 0.95) * (1 - wave) ** 0.85;
      let col: number;
      if (r < 0.36) col = pal.red;
      else if (r < 0.86) col = pal.gold;
      else if (r < 0.99) col = pal.navy;
      else if (r < ray) col = long ? pal.cream : pal.rose;
      else if (r < 2.7) col = noise2(Math.cos(a) * r * 1.6 + 9, Math.sin(a) * r * 1.6) > 0.55 ? pal.blue : pal.navy;
      else if (r < 2.84) col = pal.gold;
      else if (r < 3.4) col = Math.sin(a * 20) * Math.sin(((r - 2.84) / 0.56) * TAU) > 0 ? pal.teal : pal.cream;
      else if (r < 3.52) col = pal.gold;
      else col = Math.floor((a / TAU) * 48) % 4 === 0 && r > 3.68 && r < 3.95 ? pal.red : pal.cream;
      const v = 0.86 + 0.26 * noise2(k * 7.31, i * 3.17);
      c.setHex(col).multiplyScalar(v);
      g.fillStyle = `#${c.getHexString()}`;
      g.save();
      g.rotate(a + (noise2(i * 5.1, k * 2.3) - 0.5) * 0.02);
      g.beginPath();
      const w = (r * TAU) / n;
      g.roundRect(r - step / 2 + 0.01, -w / 2 + 0.01, step - 0.02, w - 0.02, 0.025);
      g.fill();
      g.restore();
    }
  }
}

/** The hanging crag under the part that never falls. */
function heart(): THREE.Mesh {
  return cachedModel('ss-heart', () => {
    const m = new Model();
    m.add(slab(CORE - 0.02, CORE + 0.03, 0, TAU, 0.6), GOLD, gold);
    const crag: Sdf = ripple(
      (x, y, z) => {
        const k = THREE.MathUtils.clamp((-0.2 - y) / 7, 0, 1);
        const a = Math.atan2(z, x);
        const step = Math.round(k * 6) / 6;
        const r = CORE * (1 - (k * 0.5 + step * 0.5) ** 1.3) * (1 + Math.sin(a * 5 + step * 8) * 0.07 + Math.sin(a * 11) * 0.03);
        return Math.max((Math.hypot(x, z) - r) * 0.6, y + 0.12, -7.2 - y);
      },
      (x, y, z) => (noise2(x * 2 + y, z * 2 - y) - 0.5) * 0.2,
    );
    const low = new THREE.Color(0x6a4f7a);
    m.sculpt(crag, 0xb98a72, { cell: 0.17, min: [-4.7, -7.3, -4.7], max: [4.7, 0, 4.7], finish: 'stone', paint: (c, _x, y) => void c.lerp(low, smooth(-y, 1, 6)) });
    return m;
  });
}

/** Fluted column standing on its own drifting rock. `broken` ones are snapped off. */
function column(broken: number): THREE.Mesh {
  return cachedModel(`ss-column:${broken}`, () => {
    const m = new Model();
    const h = 4.6 * broken;
    const chunk: Sdf = ripple(blend(0.3, block([0, -0.75, 0], [1.05, 0.55, 1.05], 0.3), block([0.1, -1.6, 0], [0.65, 0.8, 0.6], 0.3)), (x, y, z) => (noise2(x * 3 + y * 2, z * 3) - 0.5) * 0.3);
    const moss = new THREE.Color(0x6fa04c);
    m.sculpt(chunk, 0xa07a78, { cell: 0.13, min: [-1.35, -2.7, -1.35], max: [1.35, 0.05, 1.35], finish: 'stone', paint: (c, x, y, z) => void c.lerp(moss, smooth(y + noise2(x * 3, z * 3) * 0.3, -0.3, -0.05)) });
    m.add(bevelBox(1.5, 0.28, 1.5, 0.06), MARBLE_DARK, { at: [0, -0.05, 0], finish: 'stone' });
    m.add(bevelCylinder(0.62, 0.7, 0.24, 40, 0.08), MARBLE, { at: [0, 0.2, 0], finish: 'stone' });
    const shaft = new THREE.CylinderGeometry(0.45, 0.54, h, 72, 14);
    const pos = shaft.getAttribute('position');
    for (let i = 0; i < pos.count; i++) {
      const [x, y, z] = [pos.getX(i), pos.getY(i), pos.getZ(i)];
      const a = Math.atan2(z, x);
      const k = 1 - 0.09 * Math.abs(Math.sin(a * 9)) ** 0.6;
      const snap = broken < 1 && y > h / 2 - 0.01 ? Math.sin(a * 2 + 1) * 0.3 + Math.sin(a * 5) * 0.1 : 0;
      pos.setXYZ(i, x * k, y + snap, z * k);
    }
    shaft.computeVertexNormals();
    m.add(shaft, MARBLE, { at: [0, 0.3 + h / 2, 0], finish: 'stone' });
    if (broken >= 1) {
      m.add(new THREE.TorusGeometry(0.47, 0.09, 12, 40).rotateX(Math.PI / 2), GOLD, { at: [0, h + 0.28, 0], ...gold });
      m.add(bevelCylinder(0.78, 0.5, 0.36, 40, 0.06), MARBLE, { at: [0, h + 0.5, 0], finish: 'stone' });
      m.add(bevelBox(1.6, 0.28, 1.6, 0.06), MARBLE_DARK, { at: [0, h + 0.8, 0], finish: 'stone' });
      // Fire bowl on top.
      m.add(bevelCylinder(0.62, 0.28, 0.42, 36, 0.06), 0x8a5a34, { at: [0, h + 1.14, 0], finish: 'metal', roughness: 0.35 });
      const tip = new THREE.Color(0xe02a08);
      for (let i = 0; i < 8; i++) {
        const [r, fh] = [i ? 0.26 : 0, i ? 0.55 + (i % 3) * 0.16 : 1.05];
        m.add(new THREE.ConeGeometry(i ? 0.15 : 0.27, fh, 12, 5), 0xffa21c, { at: [Math.cos(i * 0.9) * r, h + 1.3 + fh / 2, Math.sin(i * 0.9) * r], rot: [Math.sin(i * 0.9) * 0.25, 0, -Math.cos(i * 0.9) * 0.25], glow: 0.55, paint: (c, _x, y) => void c.lerp(tip, smooth(y, -fh * 0.4, fh * 0.4)) });
      }
    }
    return m;
  });
}

/** Long tournament banner on a gilt pole, cloth rippling along its length. */
function banner(color: number): THREE.Mesh {
  return cachedModel(`ss-banner:${color}`, () => {
    const m = new Model();
    m.add(new THREE.CylinderGeometry(0.06, 0.08, 5, 16), 0x6b4530, { at: [0, 1.6, 0], finish: 'wood' });
    m.add(new THREE.SphereGeometry(0.14, 20, 12), GOLD, { at: [0, 4.18, 0], ...gold });
    m.add(new THREE.CapsuleGeometry(0.045, 1.3, 4, 12).rotateZ(Math.PI / 2), GOLD, { at: [0, 3.8, 0.08], ...gold });
    const cloth = new THREE.BoxGeometry(1.15, 2.9, 0.03, 20, 36, 1).translate(0, -1.45, 0);
    const pos = cloth.getAttribute('position');
    for (let i = 0; i < pos.count; i++) {
      const [x, y] = [pos.getX(i), pos.getY(i)];
      pos.setZ(i, pos.getZ(i) + Math.sin(x * 5 + y * 2) * 0.05 * smooth(-y, 0, 1) + Math.sin(y * 3.2) * 0.07 * smooth(-y, 0, 2));
      // Swallowtail hem.
      if (y < -2.3) pos.setY(i, y + (0.55 - Math.abs(x)) * 0.9 * smooth(-y, 2.3, 2.9));
    }
    cloth.computeVertexNormals();
    const trim = new THREE.Color(0xf6d27a);
    const pale = new THREE.Color(0xfff2dc);
    m.add(cloth, color, {
      at: [0, 3.78, 0.1], finish: 'fabric',
      paint: (c, x, y) => {
        if (Math.abs(x) > 0.48) c.copy(trim);
        // Emblem: crossed blades in a ring.
        const [ex, ey] = [x, y + 1.05];
        const r = Math.hypot(ex, ey);
        if ((r > 0.3 && r < 0.38) || (r < 0.3 && Math.abs(Math.abs(ex) - Math.abs(ey)) < 0.075)) c.copy(pale);
      },
    });
    return m;
  });
}

/** Padded training sword pointing along +Z from the grip at the origin. */
function foamSword(color: number): THREE.Mesh {
  return cachedModel(`ss-sword:${color}`, () => {
    const m = new Model();
    const blade: Sdf = (x, y, z) => {
      const k = THREE.MathUtils.clamp((z - 1.0) / 0.32, 0, 1);
      const [hx, hy] = [0.15 * (1 - k * k * 0.75), 0.075 * (1 - k * 0.4)];
      const e = Math.sqrt((x / hx) ** 2 + (y / hy) ** 2);
      const d = (e - 1) * hy * 0.8;
      return Math.max(d, 0.2 - z, z - 1.32) - 0.02;
    };
    const pale = new THREE.Color(color).lerp(new THREE.Color(0xffffff), 0.75);
    m.sculpt(blade, color, { cell: 0.032, min: [-0.2, -0.12, 0.16], max: [0.2, 0.12, 1.36], roughness: 0.7, paint: (c, x, _y, z) => void (Math.abs(x) < 0.035 && z < 1.05 && c.copy(pale)) });
    for (const z of [0.42, 0.78]) m.add(new THREE.TorusGeometry(0.1, 0.02, 8, 28), 0xfff0d8, { at: [0, 0, z], scale: [1.72, 0.98, 1], finish: 'fabric' });
    m.add(new THREE.CapsuleGeometry(0.055, 0.36, 6, 16).rotateZ(Math.PI / 2), GOLD, { at: [0, 0, 0.17], ...gold });
    for (const x of [-0.24, 0.24]) m.add(new THREE.SphereGeometry(0.075, 18, 12), GOLD, { at: [x, 0, 0.17], ...gold });
    for (let i = 0; i < 6; i++) m.add(new THREE.TorusGeometry(0.04, 0.021, 8, 18), i % 2 ? 0x4a2c30 : 0x6b4038, { at: [0, 0, 0.1 - i * 0.04], finish: 'fabric' });
    m.add(new THREE.SphereGeometry(0.07, 18, 12), color, { at: [0, 0, -0.17], roughness: 0.15 });
    return m;
  });
}

const DOWN = new THREE.Vector3(0, -1, 0);

/**
 * Foam-sword brawl on a round platform. A slashes in front of you, B is a
 * spinning sweep that hits everyone close by. Each hit you take makes you
 * fly further, and the outer ring crumbles away. Last one standing wins.
 */
class SwordSpin extends Minigame {
  readonly timeLimit = 60;
  private fighters = new Map<MinigamePlayer, Fighter>();
  private segments: Segment[] = [];
  private clock = 0;
  private board!: HTMLDivElement;
  private drifters: { obj: THREE.Object3D; y: number; phase: number }[] = [];
  private cloudSea!: THREE.InstancedMesh;
  private motes!: Motes;

  protected setup(): void {
    this.buildSky();

    // The outer ring, in wedges that fall away one by one (order is seeded).
    const order = Array.from({ length: SEGMENTS }, (_, i) => i);
    for (let i = order.length - 1; i > 0; i--) {
      const j = this.game.rng.int(0, i);
      [order[i], order[j]] = [order[j], order[i]];
    }
    for (let i = 0; i < SEGMENTS; i++) {
      const mesh = modelMesh(wedge(i % 2)) as Segment['mesh'];
      mesh.rotation.y = (i / SEGMENTS) * TAU;
      this.scene.add(mesh);
      this.segments.push({ mesh, fallIn: CRUMBLE_FROM + order.indexOf(i) * CRUMBLE_EVERY, gone: false, drop: 0 });
    }
    ring(this.players, 4.6);
    for (const p of this.players) {
      // The pivot aims the blade; animate() keeps it in the character's fist.
      const pivot = new THREE.Group();
      pivot.position.set(0.32, 0.75, 0.05);
      pivot.add(foamSword(p.character.def.colors.accent));
      p.character.add(pivot);
      this.fighters.set(p, {
        vel: new THREE.Vector3(),
        pivot,
        attack: null,
        attackT: 0,
        swingCool: 0,
        spinCool: 0,
        hitThisAttack: new Set(),
        hits: 0,
        stun: 0,
      });
      p.data.slack = 0.35 + this.game.rng.next() * 0.3;
    }
    this.camera.position.set(0, 18, 14);
    this.camera.lookAt(0, 0, 0.4);
    this.board = scorePanel(this.overlay);
    this.renderScore();
  }

  /** Ruined arena adrift above a sea of clouds at sunset. */
  private buildSky(): void {
    const s = this.scene;
    stage(s, { sky: [0x4a55b8, 0xffa98a], clouds: 0.6, sun: 0xffc896, power: 3.4, from: [9, 11, 6], fill: [0xb8c0ff, 0xb0688a, 0.7], extent: 15, fog: [0xd896a0, 32, 120] });
    s.add(painted('ss-mosaic', new THREE.CircleGeometry(CORE, 96), [CORE * 2, CORE * 2], drawMosaic, { roughness: 0.4 }), heart());

    // Columns stand round the back and sides on rocks of their own; braziers burn on the whole ones.
    const colors = [0xc23a44, 0x3b55b0, 0x2f8f78, 0xd8902c];
    for (let i = 0; i < 9; i++) {
      const a = Math.PI + (i / 8) * Math.PI;
      const whole = i % 2 === 0;
      const c = column(whole ? 1 : i % 4 === 1 ? 0.45 : 0.62);
      const r = 9.6 + (i % 2) * 1.1;
      c.position.set(Math.cos(a) * r * 1.1, whole ? -1.7 : -1.1, Math.sin(a) * r * 0.92 + 1.2);
      c.rotation.y = i;
      s.add(c);
      this.drifters.push({ obj: c, y: c.position.y, phase: i * 1.7 });
      if (whole && i > 0 && i < 8) lamp(s, 0xff8a3a, 16, 9, [c.position.x, c.position.y + 6.4, c.position.z + 0.4]);
      if (!whole) {
        const b = banner(colors[(i >> 1) % 4]);
        b.position.set(1.25, 0, 0.75);
        const g = new THREE.Group();
        g.position.copy(c.position).add(new THREE.Vector3(0, -0.1, 0));
        g.add(b);
        s.add(g);
        this.drifters.push({ obj: g, y: g.position.y, phase: i * 1.7 });
      }
    }
    // Two banner rocks frame the front.
    for (const side of [-1, 1]) {
      const g = new THREE.Group();
      const crag = rock(side + 4, 0xa07a78, 0x6fa04c);
      crag.scale.setScalar(1.5);
      const b = banner(colors[side < 0 ? 0 : 1]);
      b.position.set(0, 1.4, 0);
      const tuft = copies(grassTuft(0x5d8f40, 0xc6d860), [0, 1, 2, 3, 4].map((k) => ({ x: Math.cos(k * 1.3) * 0.8, z: Math.sin(k * 1.3) * 0.7, y: 0.9, s: 1.2, ry: k })), false);
      g.add(crag, b, tuft);
      g.position.set(side * 10, -1.6, 4.6);
      s.add(g);
      this.drifters.push({ obj: g, y: -1.6, phase: side });
    }
    // Loose rubble floating by.
    const junk = Array.from({ length: 26 }, (_, i) => {
      const a = i * 2.4;
      const r = 8.6 + (i % 7) * 1.1;
      return { x: Math.cos(a) * r * 1.15, z: Math.sin(a) * r, y: -2.4 - (i % 5) * 1.1, s: 0.22 + (i % 4) * 0.16, ry: i };
    });
    const rubble = new THREE.Group();
    rubble.add(copies(rock(2, 0xb08a80, 0x7fa850), junk.slice(0, 14)), copies(rock(3, 0xd9c3ae), junk.slice(14)));
    s.add(rubble);
    this.drifters.push({ obj: rubble, y: 0, phase: 0 });
    // Bigger islands further out.
    for (const [x, z, y, k] of [[-19, -17, -9, 3], [20, -21, -8, 3.6], [3, -34, -13, 4.5], [-17, 5, -11, 2.2], [18, 3, -12, 2.4]]) {
      const isle = rock(6, 0xa07a88, 0x7fae4c);
      isle.position.set(x, y, z);
      isle.scale.setScalar(k);
      isle.castShadow = false;
      const green = copies(bush(2, 0x4f8f48, 0xc8c858), [0, 1, 2, 3, 4].map((i) => ({ x: x + Math.cos(i * 1.4) * k * 0.45, z: z + Math.sin(i * 1.4) * k * 0.4, y: y + k * 0.62, s: k * 0.32, ry: i })), false);
      s.add(isle, green);
    }
    // The cloud sea.
    const puff = makeCloud().children[0] as THREE.Mesh;
    const sea = Array.from({ length: 58 }, (_, i) => {
      const row = Math.floor(i / 9);
      return { x: ((i % 9) - 4) * 9.5 + (row % 2) * 4.5, z: 12 - row * 8.5, y: -15 - ((i * 7) % 5) * 0.8, s: 4 + ((i * 5) % 4) * 0.8, ry: ((i * 3) % 7) * 0.2 - 0.6 };
    });
    this.cloudSea = copies(puff, sea, false);
    (this.cloudSea.material as SurfaceMaterial).color.setHex(0xd2bbe2);
    s.add(this.cloudSea);
    this.motes = new Motes(3, 80, [12, 4, 9], [0, -1, -1], 0xffb870, 0.12, 0.5);
    s.add(this.motes.points);
  }

  private renderScore(): void {
    this.board.innerHTML = this.players
      .map((p) => {
        const f = this.fighters.get(p)!;
        return `<span style="color:${css(p.character.def.colors.accent)};opacity:${p.alive ? 1 : 0.4}">⚔ ${p.alive ? `${100 + Math.round(f.hits * KNOCK_GROWTH * 100)}%` : 'out'}</span>`;
      })
      .join('');
  }

  /** Is there floor under this point? */
  private solid(pos: THREE.Vector3): boolean {
    const r = Math.hypot(pos.x, pos.z);
    if (r <= CORE) return true;
    if (r > RADIUS) return false;
    // Cylinder theta starts at +Z and runs toward +X.
    const theta = (Math.atan2(pos.x, pos.z) + TAU) % TAU;
    return !this.segments[Math.floor((theta / TAU) * SEGMENTS) % SEGMENTS].gone;
  }

  private facing(p: MinigamePlayer): THREE.Vector3 {
    const y = p.character.rotation.y;
    return new THREE.Vector3(Math.sin(y), 0, Math.cos(y));
  }

  /**
   * CPUs circle round to the center side of their target so hits send them
   * outward, swing when lined up, and spin when crowded.
   */
  private cpu(p: MinigamePlayer, f: Fighter): { move: THREE.Vector3; swing: boolean; spin: boolean } {
    const pos = p.character.position;
    const rng = this.game.rng;
    let target: MinigamePlayer | null = null;
    let best = Infinity;
    let crowd = 0;
    for (const o of this.alive) {
      if (o === p) continue;
      const d = o.character.position.distanceTo(pos);
      if (d < SPIN_REACH) crowd++;
      // Prefer rivals near the edge.
      const score = d - Math.hypot(o.character.position.x, o.character.position.z) * 0.25;
      if (score < best) {
        best = score;
        target = o;
      }
    }
    const move = new THREE.Vector3();
    if (!target) return { move, swing: false, spin: false };
    const tp = target.character.position;
    const out = new THREE.Vector3(tp.x, 0, tp.z);
    if (out.lengthSq() < 0.01) out.set(1, 0, 0);
    out.normalize();
    const spot = tp.clone().addScaledVector(out, -1.2);
    const toSpot = spot.sub(pos).setY(0);
    const dist = pos.distanceTo(tp);
    if (toSpot.length() > 0.3) move.copy(toSpot.normalize());
    // Keep clear of the edge and of crumbling floor.
    const r = Math.hypot(pos.x, pos.z);
    const ahead = pos.clone().addScaledVector(move, 1.2);
    if (r > RADIUS - 1.5 || !this.solid(ahead)) move.addScaledVector(new THREE.Vector3(-pos.x, 0, -pos.z).normalize(), 1.4);
    if (move.length() > 1) move.normalize();
    const toT = tp.clone().sub(pos).setY(0).normalize();
    const lined = Math.abs(wrap(Math.atan2(toT.x, toT.z) - p.character.rotation.y)) < 0.5;
    const swing = dist < SWING_REACH - 0.15 && lined && rng.next() < (p.data.slack as number) * 0.12;
    const spin = f.spinCool <= 0 && rng.next() < (crowd >= 2 ? 0.04 : dist < SPIN_REACH - 0.2 ? 0.008 : 0);
    // Close in facing the target, not the movement.
    if (dist < 2.6) move.lerp(toT.multiplyScalar(0.15), 0.3);
    return { move, swing, spin };
  }

  private hit(attacker: MinigamePlayer, target: MinigamePlayer, scale: number): void {
    const f = this.fighters.get(target)!;
    const dir = target.character.position.clone().sub(attacker.character.position).setY(0);
    if (dir.lengthSq() < 0.0001) dir.copy(this.facing(attacker));
    dir.normalize();
    f.vel.addScaledVector(dir, KNOCK * scale * (1 + f.hits * KNOCK_GROWTH));
    f.hits++;
    f.stun = 0.35;
    f.attack = null;
    target.character.setExpression('surprised');
    this.game.audio.play('pop');
    this.renderScore();
  }

  play(dt: number): void {
    this.clock += dt;
    for (const s of this.segments) {
      if (s.gone || this.clock < s.fallIn) continue;
      s.gone = true;
      this.game.audio.play('boom');
    }

    for (const p of this.alive) {
      const f = this.fighters.get(p)!;
      const c = p.character;
      f.swingCool = Math.max(0, f.swingCool - dt);
      f.spinCool = Math.max(0, f.spinCool - dt);
      let move = new THREE.Vector3();
      let swing = false;
      let spin = false;
      if (f.stun > 0) {
        f.stun -= dt;
        c.pose = 'jump';
      } else if (p.controller) {
        move = stick(p);
        swing = p.controller.pressed('a');
        spin = p.controller.pressed('b');
      } else {
        ({ move, swing, spin } = this.cpu(p, f));
      }
      if (!f.attack && spin && f.spinCool <= 0) {
        f.attack = 'spin';
        f.attackT = 0;
        f.spinCool = SPIN_COOL;
        f.hitThisAttack.clear();
        this.game.audio.play('jump');
      } else if (!f.attack && swing && f.swingCool <= 0) {
        f.attack = 'swing';
        f.attackT = 0;
        f.swingCool = SWING_COOL;
        f.hitThisAttack.clear();
        this.game.audio.note('saw', 'A3', 0.08, 0.15);
      }

      const slow = f.attack === 'spin' ? 0.45 : f.attack === 'swing' ? 0.6 : 1;
      c.position.addScaledVector(move, SPEED * slow * dt);
      c.position.addScaledVector(f.vel, dt);
      f.vel.multiplyScalar(Math.exp(-DRAG * dt));
      if (f.attack === 'spin') c.rotation.y += dt * 26;
      else if (f.stun <= 0) {
        face(p, move, dt);
        moveAnim(p, move.length());
      }

      if (f.attack) {
        f.attackT += dt;
        const len = f.attack === 'spin' ? SPIN_TIME : SWING_TIME;
        const live = f.attack === 'spin' ? f.attackT > 0.05 : f.attackT > 0.06 && f.attackT < 0.24;
        if (live) {
          for (const o of this.alive) {
            if (o === p || f.hitThisAttack.has(o)) continue;
            const d = o.character.position.clone().sub(c.position).setY(0);
            const dist = d.length();
            if (f.attack === 'spin') {
              if (dist > SPIN_REACH) continue;
            } else {
              if (dist > SWING_REACH) continue;
              if (dist > 0.3 && Math.abs(wrap(Math.atan2(d.x, d.z) - c.rotation.y)) > 1.1) continue;
            }
            f.hitThisAttack.add(o);
            this.hit(p, o, f.attack === 'spin' ? 0.85 : 1);
          }
        }
        if (f.attackT >= len) f.attack = null;
      }
    }
    separate(this.alive, 0.42);

    const before = this.alive;
    for (const p of before) {
      if (this.solid(p.character.position)) continue;
      knockOut(p, this.fighters.get(p)!.vel.clone().multiplyScalar(0.6));
      this.game.audio.play('back');
      this.renderScore();
    }
    for (const p of this.players) if (!p.alive) fall(p, dt);
    // Everyone left fell together: they share the win.
    if (before.length > 0 && this.alive.length === 0) this.finish(before);
    else if (this.alive.length <= 1 && this.players.length > 1) this.finish(this.alive);
  }

  animate(dt: number): void {
    super.animate(dt);
    for (const d of this.drifters) d.obj.position.y = d.y + Math.sin(this.t * 0.7 + d.phase) * 0.12;
    this.cloudSea.position.x = Math.sin(this.t * 0.04) * 4;
    this.motes.update(this.t);
    for (const s of this.segments) {
      const left = s.fallIn - this.clock;
      if (s.gone) {
        s.drop += dt;
        s.mesh.position.y = -0.01 - s.drop * s.drop * 12;
        s.mesh.rotation.x = s.drop * 0.25;
        s.mesh.visible = s.drop < 2;
      } else if (left < 1.2 && this.clock > 0) {
        // Shake before it goes so players can get off.
        s.mesh.position.y = -0.01 + Math.sin(this.t * 60) * 0.05;
        s.mesh.material.color.setHex(Math.sin(this.t * 20) > 0 ? 0xff5a48 : 0xffb8a0);
      }
    }
    for (const [p, f] of this.fighters) {
      const pv = f.pivot;
      if (f.attack === 'swing') {
        // Wide horizontal slash, right to left.
        const k = Math.min(1, f.attackT / SWING_TIME);
        pv.rotation.set(0, 1.5 - Math.sin(k * Math.PI * 0.5) * 3, 0);
      } else if (f.attack === 'spin') {
        pv.rotation.set(0, -Math.PI / 2 + 0.3, 0);
      } else {
        // Held up at the ready.
        pv.rotation.x += (-0.9 - pv.rotation.x) * Math.min(1, dt * 10);
        pv.rotation.y += (0.35 - pv.rotation.y) * Math.min(1, dt * 10);
        pv.rotation.z = 0;
      }
      this.grip(p, pv);
      if (p.alive && f.stun <= 0 && !f.attack && p.character.pose === 'jump') p.character.pose = 'idle';
    }
  }

  /** Points the sword arm down the blade and puts the hilt in the hand. */
  private grip(p: MinigamePlayer, pivot: THREE.Group): void {
    const { armR, elbowR, handR } = p.character.rig;
    const aim = new THREE.Vector3(0, 0, 1).applyEuler(pivot.rotation);
    // At the ready the arm stays low while the blade points up.
    aim.y = Math.min(aim.y, 0) - 0.25;
    armR.quaternion.setFromUnitVectors(DOWN, aim.normalize());
    if (elbowR) elbowR.rotation.x = -0.15;
    if (!handR) return;
    handR.updateWorldMatrix(true, false);
    p.character.worldToLocal(handR.getWorldPosition(pivot.position));
  }

  timeout(): number[] {
    return this.alive.map((p) => p.seat);
  }
}

export const swordSpin: MinigameDef = {
  id: 'swordspin',
  name: 'Sword Spin',
  kind: 'ffa',
  duel: true,
  song: swordTheme,
  rules: 'Bonk rivals off the platform with your foam sword! Every hit sends them further, and the outer ring crumbles. Last one standing wins!',
  controls: 'Stick: move · A: slash · B: spin attack',
  create: () => new SwordSpin(),
};
