import * as THREE from 'three';
import { wallTheme } from '../audio/songs/chompWallThemes';
import { cachedModel, Model } from '../render/model';
import { bevelBox, bevelCylinder } from '../render/refine';
import { mixedSurface } from '../render/toon';
import { dirPressed, face, fall, knockOut, moveAnim, scorePanel, separate, stick } from './common';
import { barrel, Bursts, crate, deepen, ground, lamp, Motes, noise2, smooth, stage } from './setdressing';
import { Minigame, type MinigameDef, type MinigamePlayer } from './types';

const COLS = 6;
const COL_W = 2;
const HALF_X = (COLS * COL_W) / 2;
const WALL_H = 2.6;
const WALL_D = 0.8;
const WALL_START = -11;
const WALL_END = 11;
/** Runners stay in a strip near the camera. */
const RUN_ZMIN = 3.2;
const RUN_ZMAX = 6.4;
const RUN_SPEED = 6;
const RUNNER_R = 0.3;
/** Blocks can be dropped until the wall gets this close to the runners. */
const CUTOFF = RUN_ZMIN - 4.2;
const BUILD = 1.4;
const DROP_FROM = 7;
const BLOCKS = [3, 3, 4, 4, 4, 4, 4, 4];

const colX = (c: number) => -HALF_X + COL_W * (c + 0.5);
const colAt = (x: number) => THREE.MathUtils.clamp(Math.floor((x + HALF_X) / COL_W), 0, COLS - 1);

interface Block {
  mesh: THREE.Mesh;
  y: number;
  vy: number;
}

const IRON = 0x5c6478;
const IRON_DARK = 0x363c4e;
const HAZARD = 0xf2b822;
const BLACK = 0x24222e;
const MOLTEN = 0xff5a10;
/** Conveyor slats: spacing, how many, and where the belt starts. */
const SLAT = 0.52;
const SLATS = 32;
const BELT_Z = -13.7;

/** Yellow and black diagonal warning stripes. */
const stripes = (u: (x: number, y: number, z: number) => number) => (c: THREE.Color, x: number, y: number, z: number) => void (((u(x, y, z) % 1) + 1) % 1 > 0.5 && c.setHex(BLACK));

/** Warning bar along X: yellow with slanted black bands wrapped over the front, top and back. */
function hazardBar(m: Model, len: number, h: number, d: number, pitch: number, at: [number, number, number], ry = 0): void {
  m.add(bevelBox(len, h, d, 0.02, 1), HAZARD, { at, rot: [0, ry, 0], roughness: 0.45 });
  const slant = Math.min(h, pitch) * 0.8;
  const band = new THREE.Shape([[-pitch / 4 - slant / 2, -h / 2], [pitch / 4 - slant / 2, -h / 2], [pitch / 4 + slant / 2, h / 2], [-pitch / 4 + slant / 2, h / 2]].map(([x, y]) => new THREE.Vector2(x, y * 1.02)));
  const geo = new THREE.ExtrudeGeometry(band, { depth: d + 0.012, bevelEnabled: false }).translate(0, 0, -(d + 0.012) / 2);
  const n = Math.floor((len - slant) / pitch);
  for (let i = 0; i < n; i++) {
    const x = (i - (n - 1) / 2) * pitch;
    m.add(geo, BLACK, { at: [at[0] + x * Math.cos(ry), at[1], at[2] - x * Math.sin(ry)], rot: [0, ry, 0], roughness: 0.5 });
  }
}

/** Forged block: steel frame, glowing maker's mark and rivets, front and back. */
function blockModel(color: number): THREE.Mesh {
  return cachedModel(`ws-block:${color}`, () => {
    const m = new Model();
    const [w, h, d] = [COL_W - 0.06, WALL_H, WALL_D];
    m.add(bevelBox(w - 0.16, h - 0.16, d - 0.14, 0.05), color, { roughness: 0.5, finish: 'stone' });
    const dark = new THREE.Color(color).multiplyScalar(0.45).getHex();
    for (const x of [-1, 1]) {
      m.add(bevelBox(0.24, h, d, 0.05), dark, { at: [x * (w / 2 - 0.12), 0, 0], finish: 'metal', metalness: 0.5, roughness: 0.4 });
      m.add(bevelBox(w - 0.4, 0.24, d, 0.05), dark, { at: [0, x * (h / 2 - 0.12), 0], finish: 'metal', metalness: 0.5, roughness: 0.4 });
      // Face plate, a mark like a hammer in a ring, and its glow.
      const z = x * (d / 2 - 0.05);
      m.add(new THREE.TorusGeometry(0.5, 0.055, 10, 48), 0xffb040, { at: [0, 0.1, z], glow: 1.1 });
      m.add(bevelBox(0.5, 0.2, 0.08, 0.03), 0xffb040, { at: [0, 0.27, z], glow: 1.1 });
      m.add(bevelBox(0.13, 0.5, 0.08, 0.03), 0xffb040, { at: [0, 0, z], glow: 1.1 });
      for (const rx of [-1, 1]) for (let i = 0; i < 5; i++) m.add(new THREE.SphereGeometry(0.05, 14, 9), 0xc8d0e0, { at: [rx * (w / 2 - 0.12), -h / 2 + 0.2 + (i * (h - 0.4)) / 4, x * (d / 2)], scale: [1, 1, 0.5], finish: 'metal' });
    }
    return m;
  });
}

/** Rolling gantry the rider walks on: trussed beam, striped posts, wheels and beacons. */
function gantry(): THREE.Mesh {
  return cachedModel('ws-gantry', () => {
    const m = new Model();
    const w = HALF_X * 2 + 1.2;
    m.add(bevelBox(w, 0.12, WALL_D + 0.3, 0.03), 0x8a93a8, { at: [0, WALL_H + 0.34, 0], finish: 'metal', roughness: 0.4 });
    for (const z of [-1, 1]) {
      const at = z * (WALL_D / 2 + 0.12);
      hazardBar(m, w, 0.32, 0.1, 0.62, [0, WALL_H + 0.22, at]);
      for (let i = 0; i < 25; i++) m.add(new THREE.SphereGeometry(0.035, 10, 7), 0xc8d0e0, { at: [-w / 2 + 0.2 + (i * (w - 0.4)) / 24, WALL_H + 0.42, at], finish: 'metal' });
    }
    for (const s of [-1, 1]) {
      const x = s * (HALF_X + 0.32);
      m.add(bevelBox(0.58, WALL_H + 0.5, WALL_D + 0.3, 0.06), IRON, { at: [x, (WALL_H + 0.5) / 2 + 0.05, 0], finish: 'metal', roughness: 0.4 });
      m.add(new THREE.BoxGeometry(0.62, 0.9, WALL_D + 0.34, 8, 30, 1), HAZARD, { at: [x, 0.85, 0], roughness: 0.45, paint: stripes((px, y) => (px + y) / 0.42) });
      // Pistons up the outside, wheels underneath.
      m.add(bevelCylinder(0.13, 0.13, 1.7, 22, 0.03), IRON_DARK, { at: [x + s * 0.42, 1.0, 0], finish: 'metal' });
      m.add(bevelCylinder(0.07, 0.07, 1.4, 18, 0.02), 0xd8dfec, { at: [x + s * 0.42, 2.2, 0], finish: 'metal', roughness: 0.15 });
      for (const z of [-0.45, 0.45]) {
        m.add(bevelCylinder(0.28, 0.28, 0.24, 32, 0.04).rotateZ(Math.PI / 2), BLACK, { at: [x + s * 0.12, 0.28, z], roughness: 0.6 });
        m.add(bevelCylinder(0.13, 0.13, 0.3, 24, 0.03).rotateZ(Math.PI / 2), HAZARD, { at: [x + s * 0.12, 0.28, z], roughness: 0.4 });
      }
      m.add(bevelCylinder(0.2, 0.24, 0.14, 24, 0.03), IRON_DARK, { at: [x, WALL_H + 0.62, 0], finish: 'metal' });
      m.add(new THREE.SphereGeometry(0.19, 24, 14, 0, Math.PI * 2, 0, Math.PI / 2), 0xff4a28, { at: [x, WALL_H + 0.68, 0], glow: 1.8 });
    }
    return m;
  });
}

/** Upright cogwheel for the machinery along the walls. */
function cog(r: number, teeth: number, color: number): THREE.Mesh {
  return cachedModel(`ws-cog:${r}:${color}`, () => {
    const pts: THREE.Vector2[] = [];
    for (let i = 0; i < teeth; i++) for (const [k, R] of [[0, r * 0.86], [0.2, r * 0.87], [0.32, r], [0.62, r], [0.74, r * 0.87]]) pts.push(new THREE.Vector2(Math.cos(((i + k) / teeth) * Math.PI * 2) * R, Math.sin(((i + k) / teeth) * Math.PI * 2) * R));
    const shape = new THREE.Shape(pts);
    for (let i = 0; i < 6; i++) {
      const hole = new THREE.Path();
      hole.absarc(Math.cos((i / 6) * Math.PI * 2) * r * 0.54, Math.sin((i / 6) * Math.PI * 2) * r * 0.54, r * 0.17, 0, Math.PI * 2, true);
      shape.holes.push(hole);
    }
    const m = new Model();
    m.add(new THREE.ExtrudeGeometry(shape, { depth: 0.4, bevelEnabled: true, bevelSize: 0.04, bevelThickness: 0.04, bevelSegments: 2, curveSegments: 18 }).translate(0, 0, -0.2), color, { finish: 'metal', metalness: 0.55, roughness: 0.4 });
    m.add(bevelCylinder(r * 0.22, r * 0.22, 0.7, 32, 0.05).rotateX(Math.PI / 2), HAZARD, { roughness: 0.4 });
    m.add(new THREE.CylinderGeometry(r * 0.1, r * 0.1, 0.84, 6).rotateX(Math.PI / 2), 0xd8dfec, { finish: 'metal' });
    return m;
  });
}

/** Brick furnace with a roaring mouth and a stack. */
function furnace(): THREE.Mesh {
  return cachedModel('ws-furnace', () => {
    const m = new Model();
    for (let row = 0; row < 9; row++) {
      for (let i = 0; i < 6; i++) {
        const x = -2 + i * 0.8 + (row % 2) * 0.2 - 0.1;
        if (Math.abs(x) < 1.15 && row < 5) continue;
        m.add(bevelBox(0.77, 0.47, 2.4, 0.05, 2), [0x9a4a38, 0x84402f, 0xa85a44][(i * 5 + row * 3) % 3], { at: [x, 0.25 + row * 0.5, 0], finish: 'stone' });
      }
    }
    const heat = new THREE.Color(0xffe070);
    m.add(new THREE.CircleGeometry(1.15, 36), MOLTEN, { at: [0, 1.2, 0.75], glow: 1.7, paint: (c, x, y) => void c.lerp(heat, 1 - smooth(Math.hypot(x, y + 0.4), 0, 0.9)) });
    m.add(new THREE.BoxGeometry(2.3, 0.6, 0.3), MOLTEN, { at: [0, 0.3, 0.7], glow: 1.6 });
    m.add(new THREE.TorusGeometry(1.2, 0.16, 12, 40, Math.PI), IRON, { at: [0, 1.25, 1.22], finish: 'metal' });
    for (const s of [-1, 1]) m.add(bevelBox(0.32, 1.3, 0.3, 0.05), IRON, { at: [s * 1.2, 0.62, 1.22], finish: 'metal' });
    for (let i = 0; i < 5; i++) m.add(new THREE.CylinderGeometry(0.05, 0.05, 1.5, 10), IRON_DARK, { at: [-0.8 + i * 0.4, 0.7, 1.25], finish: 'metal' });
    m.add(bevelCylinder(0.55, 0.8, 5, 32, 0.05), 0x7a3c2e, { at: [0, 6.8, 0], finish: 'stone' });
    for (const y of [5, 7, 9]) m.add(new THREE.TorusGeometry(0.76 - (y - 4.6) * 0.045, 0.08, 10, 36).rotateX(Math.PI / 2), IRON, { at: [0, y, 0], finish: 'metal' });
    return m;
  });
}

/**
 * 1 vs 3. The solo player rides the top of a wall and drops blocks into its
 * frame while it rolls toward the runners. Stand in a gap when it passes or
 * get smashed off the stage. Smash all three to win; any survivors at the
 * end win for the runners.
 */
class WallSmash extends Minigame {
  readonly timeLimit = 35;
  private wall = new THREE.Group();
  private crane = 2;
  private craneX = colX(2);
  private marker!: THREE.Mesh;
  private filled: boolean[] = [];
  private blocks: Block[] = [];
  private left = 0;
  private wave = -1;
  private phase: 'build' | 'push' | 'sink' = 'build';
  private phaseT = 0;
  private hop = 0;
  private cpuStep = 0;
  private cpuDrop = 0;
  /** CPU: wall z at which the last held-back blocks are dropped. */
  private lateZ = 0;
  private board!: HTMLDivElement;
  private belt!: THREE.InstancedMesh;
  private beltAt = 0;
  private lastZ = WALL_START;
  private lava!: THREE.Mesh;
  private cogs: { mesh: THREE.Mesh; rate: number }[] = [];
  private motes!: Motes;
  private bursts = new Bursts(this.scene);

  private get solo(): MinigamePlayer {
    return this.players.find((p) => p.team === 0)!;
  }

  private get runners(): MinigamePlayer[] {
    return this.players.filter((p) => p.team === 1);
  }

  protected setup(): void {
    this.buildFoundry();
    this.wall.add(gantry());
    // Target frame on the beam, over the column a block would drop into.
    const accent = deepen(this.solo.character.def.colors.accent, 0.5);
    this.marker = cachedModel(`ws-marker:${accent}`, () => {
      const m = new Model();
      for (const z of [-1, 1]) m.add(bevelBox(COL_W - 0.2, 0.05, 0.12, 0.02, 1), accent, { at: [0, 0, z * (WALL_D / 2)], glow: 1.3 });
      for (const x of [-1, 1]) m.add(bevelBox(0.12, 0.05, WALL_D, 0.02, 1), accent, { at: [x * (COL_W / 2 - 0.16), 0, 0], glow: 1.3 });
      m.add(new THREE.PlaneGeometry(COL_W - 0.4, WALL_D - 0.1).rotateX(-Math.PI / 2), accent, { glow: 0.3 });
      return m;
    });
    this.marker.castShadow = false;
    this.marker.position.y = WALL_H + 0.42;
    this.wall.add(this.marker);
    this.wall.add(this.solo.character);
    this.solo.character.position.set(this.craneX, WALL_H + 0.4, 0);
    this.solo.character.scale.setScalar(0.8);
    this.scene.add(this.wall);

    this.runners.forEach((p, i) => {
      p.character.position.set((i - 1) * 3.5, 0, (RUN_ZMIN + RUN_ZMAX) / 2);
      p.character.rotation.y = Math.PI;
      p.data.seen = '';
      p.data.react = 0;
    });

    this.camera.position.set(0, 15, 16.5);
    this.camera.lookAt(0, 0, -3.6);
    this.board = scorePanel(this.overlay);
    this.nextWave();
  }

  /** Night shift in a block foundry: conveyor, molten channels, furnaces and cogs. */
  private buildFoundry(): void {
    const s = this.scene;
    stage(s, { sky: [0x39406e, 0xb86a50], clouds: 0, sun: 0xffe2c0, power: 2.9, from: [-6, 14, 7], fill: [0xb8c4ff, 0xc0603a, 0.8], extent: 18, fog: [0x5a3a48, 38, 90] });
    // Shop floor in riveted plates, dropping away under the line.
    const soot = new THREE.Color(0x2c2a3a);
    s.add(ground({
      size: [70, 46], at: [0, -8], cell: 0.35, color: 0x545a72, finish: 'metal', roughness: 0.55,
      height: (x, z) => -0.95 - 0.05 * Number(Math.abs(((x / 2.1) % 1) - 0.5) > 0.46 || Math.abs(((z / 2.1) % 1) + 0.5) > 0.46),
      paint: (c, x, _y, z) => void c.lerp(soot, noise2(x * 0.5, z * 0.5) * 0.75),
    }));

    const set = new Model();
    const W = HALF_X * 2 + 1.6;
    // Bed of the conveyor and its side rails.
    set.add(bevelBox(W, 0.5, 17, 0.06), IRON_DARK, { at: [0, -0.42, -5.4], finish: 'metal' });
    for (const x of [-1, 1]) {
      set.add(bevelBox(0.34, 0.42, 23.4, 0.07), IRON, { at: [x * (W / 2 + 0.02), -0.12, -2.1], finish: 'metal', roughness: 0.4 });
      hazardBar(set, 23.2, 0.24, 0.1, 0.8, [x * (W / 2 + 0.17), -0.12, -2.1], Math.PI / 2);
      for (let i = 0; i < 12; i++) set.add(new THREE.SphereGeometry(0.075, 16, 10), i % 2 ? 0xffc050 : 0xff6a30, { at: [x * (W / 2 + 0.02), 0.1, -13 + i * 2], glow: 1.7 });
    }
    // The runners' deck: tread plate split into six lanes, edged with hazard tape.
    const deckZ = (RUN_ZMIN + RUN_ZMAX) / 2 + 0.5;
    const deckD = RUN_ZMAX - RUN_ZMIN + 2.3;
    for (let c = 0; c < COLS; c++) {
      set.add(bevelBox(COL_W - 0.05, 0.3, deckD, 0.04), c % 2 ? 0x3f8f98 : 0x4aa0a4, { at: [colX(c), -0.151, deckZ], roughness: 0.5 });
      for (let i = 0; i < 9; i++) for (let j = 0; j < 4; j++) set.add(new THREE.CapsuleGeometry(0.022, 0.16, 2, 6).rotateX(Math.PI / 2), 0x86c8c8, { at: [colX(c) - 0.72 + j * 0.48, 0, deckZ - deckD / 2 + 0.55 + i * 0.6], rot: [0, (i + j) % 2 ? 0.7 : -0.7, 0], scale: [1, 0.5, 1] });
    }
    for (const x of [-1, 1]) set.add(bevelBox(0.72, 0.3, deckD, 0.04), IRON, { at: [x * (HALF_X + 0.4), -0.151, deckZ], finish: 'metal' });
    hazardBar(set, W, 0.3, 0.3, 0.7, [0, -0.156, deckZ - deckD / 2 - 0.16]);
    hazardBar(set, W, 0.3, 0.3, 0.7, [0, -0.156, deckZ + deckD / 2 + 0.16]);

    // Molten channels down both sides, with pipes and tanks beyond.
    for (const x of [-1, 1]) {
      set.add(bevelBox(0.3, 0.7, 24, 0.06), 0x8a4636, { at: [x * 8.0, -0.75, -2.5], finish: 'stone' });
      set.add(bevelBox(0.3, 0.7, 24, 0.06), 0x8a4636, { at: [x * 9.6, -0.75, -2.5], finish: 'stone' });
      for (const [r, y, px, c] of [[0.26, 0.4, 11.2, 0xb8643a], [0.18, 1.0, 11.35, IRON], [0.32, -0.35, 11.6, 0x3f7f8a]]) {
        set.add(new THREE.CylinderGeometry(r, r, 26, 28).rotateX(Math.PI / 2), c, { at: [x * px, y, -3], finish: 'metal', roughness: 0.35, metalness: 0.6 });
        for (let i = 0; i < 6; i++) set.add(bevelCylinder(r * 1.3, r * 1.3, 0.2, 28, 0.03).rotateX(Math.PI / 2), 0x9aa4b8, { at: [x * px, y, -14 + i * 4.4], finish: 'metal' });
      }
      for (const [z, c] of [[-8.6, 0xb8643a], [-4.4, 0x3f7f8a]]) {
        set.add(new THREE.CapsuleGeometry(1.15, 2, 14, 40), c, { at: [x * 13.6, 0.9, z], finish: 'metal', roughness: 0.38, metalness: 0.5 });
        for (const y of [0.1, 1.7]) set.add(new THREE.TorusGeometry(1.16, 0.07, 10, 48).rotateX(Math.PI / 2), 0x9aa4b8, { at: [x * 13.6, y, z], finish: 'metal' });
        set.add(bevelCylinder(0.34, 0.34, 0.12, 32, 0.03).rotateX(Math.PI / 2), 0xf4ead0, { at: [x * 13.6 - x * 0.5, 1.1, z + 1.12], roughness: 0.3 });
        set.add(new THREE.BoxGeometry(0.04, 0.26, 0.03), 0xd8382c, { at: [x * 13.6 - x * 0.5, 1.18, z + 1.2], rot: [0, 0, 0.6] });
      }
    }
    // Back wall: panels, girders, lit windows and hanging chains.
    for (let i = 0; i < 23; i++) set.add(bevelBox(2.75, 12, 0.5, 0.06, 1), i % 2 ? 0x4a4562 : 0x524c6c, { at: [-30.8 + i * 2.8, 5, -21.4], finish: 'metal', roughness: 0.6 });
    for (const x of [-23.2, -15.5, -7.7, 0, 7.7, 15.5, 23.2]) set.add(bevelBox(0.6, 12, 0.7, 0.08), IRON, { at: [x, 5, -20.9], finish: 'metal' });
    for (const x of [-11.6, 11.6]) for (const dx of [-1.3, 0, 1.3]) set.add(bevelBox(1.05, 1.5, 0.2, 0.05), 0x8fc0ff, { at: [x + dx, 5.6, -21.05], glow: 0.9 });
    // Tunnel the wall rolls out of.
    for (const x of [-1, 1]) set.add(bevelBox(1.1, 4.4, 1.6, 0.1), IRON, { at: [x * 7.9, 1.2, -13.6], finish: 'metal' });
    hazardBar(set, 16.9, 1, 1.7, 1.3, [0, 3.95, -13.6]);
    for (let i = 0; i < 5; i++) set.add(new THREE.SphereGeometry(0.22, 20, 12), i % 2 ? 0xffd060 : 0xff5a2a, { at: [-6 + i * 3, 4.75, -13.4], glow: 1.7 });
    s.add(set.mesh());

    const lava = cachedModel('ws-lava', () => {
      const m = new Model();
      const hot = new THREE.Color(0xffc030);
      const crust = new THREE.Color(0x4a1010);
      for (const x of [-1, 1]) m.add(new THREE.PlaneGeometry(1.4, 24, 14, 200).rotateX(-Math.PI / 2), MOLTEN, { at: [x * 8.8, -0.62, -2.5], glow: 0.32, roughness: 0.4, paint: (c, px, _y, z) => {
        const n = noise2(px * 1.9 + 5, z * 0.9 + 30) * 0.65 + noise2(px * 4.5, z * 3 + 9) * 0.35;
        c.lerp(hot, smooth(n, 0.5, 0.75)).lerp(crust, 1 - smooth(n, 0.28, 0.42));
      } });
      return m;
    });
    lava.castShadow = false;
    this.lava = lava;
    s.add(lava);
    for (const x of [-1, 1]) for (const z of [-9, -2, 5]) lamp(s, 0xff5a18, 9, 7, [x * 8.8, 0.7, z]);

    // The belt: slats that scroll with the wall.
    const slat = cachedModel('ws-slat', () => {
      const m = new Model();
      m.add(bevelBox(W - 0.4, 0.14, SLAT - 0.05, 0.03, 1), 0x7f88a2, { finish: 'metal', roughness: 0.45, metalness: 0.45 });
      for (let c = 0; c <= COLS; c++) m.add(bevelBox(0.1, 0.03, SLAT - 0.12, 0.01, 1), HAZARD, { at: [-HALF_X + c * COL_W, 0.075, 0], roughness: 0.5 });
      return m;
    });
    this.belt = new THREE.InstancedMesh(slat.geometry, mixedSurface(), SLATS);
    this.belt.receiveShadow = true;
    this.belt.frustumCulled = false;
    s.add(this.belt);

    for (const [x, z, ry] of [[-13, -16.5, 0.3], [13, -16.5, -0.3]]) {
      const f = furnace();
      f.position.set(x, -0.95, z);
      f.rotation.y = ry;
      s.add(f);
      lamp(s, 0xff8030, 40, 12, [x * 0.95, 1.6, z + 3]);
    }
    for (const [r, n, c, x, y, z, ry, dir] of [[1.9, 16, 0xb8643a, -12.2, 1.1, 0.6, Math.PI / 2 - 0.5, 1], [1.2, 10, IRON, -11.6, 0.2, 3.5, Math.PI / 2 - 0.5, -1.6], [1.9, 16, 0xb8643a, 12.2, 1.1, 0.6, 0.5 - Math.PI / 2, -1], [1.2, 10, IRON, 11.6, 0.2, 3.5, 0.5 - Math.PI / 2, 1.6], [2.6, 20, IRON, -4.6, 6, -20.4, 0, 0.6], [1.7, 13, 0xb8643a, -0.5, 7.2, -20.4, 0, -0.92], [2.6, 20, IRON, 5, 6, -20.4, 0, 0.6]]) {
      const g = cog(r, n, c);
      g.position.set(x, y, z);
      g.rotation.set(0, ry, 0, 'YXZ');
      s.add(g);
      this.cogs.push({ mesh: g, rate: dir * 0.7 });
    }
    for (const [mesh, x, z, ry] of [[crate(0.55, 1, 0x7a6a58, 0x4a4250, HAZARD), -11.2, 6.9, 0.3], [barrel(0xb8432f, 0x9aa4b8), 11, 6.7, 0], [barrel(0x3f7f8a, 0x9aa4b8), 11.9, 7.3, 0]] as const) {
      mesh.position.set(x, -0.92, z);
      mesh.rotation.y = ry;
      s.add(mesh);
    }
    this.motes = new Motes(14, 130, [13, 4, 11], [0, -0.5, -4], 0xff9a40, 0.12, 1.1);
    s.add(this.motes.points);
  }

  private nextWave(): void {
    for (const b of this.blocks) this.wall.remove(b.mesh);
    this.blocks = [];
    this.wave++;
    this.filled = Array(COLS).fill(false);
    this.left = BLOCKS[Math.min(this.wave, BLOCKS.length - 1)];
    this.phase = 'build';
    this.phaseT = 0;
    // After the first, each wall rises out of the floor at the far end, just as the last one sank.
    this.wall.position.set(0, this.wave > 0 ? -(WALL_H + 1) : 0, WALL_START);
    this.cpuDrop = this.game.rng.range(0.3, 0.7);
    this.lateZ = CUTOFF - this.game.rng.range(0.2, 3);
    this.renderScore();
  }

  private renderScore(): void {
    this.board.textContent = `Wave ${this.wave + 1} · Blocks: ${'■'.repeat(this.left)}${'□'.repeat(BLOCKS[Math.min(this.wave, BLOCKS.length - 1)] - this.left)}`;
  }

  private drop(c: number): void {
    if (this.left <= 0 || this.filled[c]) return;
    this.filled[c] = true;
    this.left--;
    const mesh = blockModel([0xc8482f, 0x3f62a8, 0x7a4a98][(c + this.wave) % 3]);
    const y = DROP_FROM;
    mesh.position.set(colX(c), y, 0);
    this.wall.add(mesh);
    this.blocks.push({ mesh, y, vy: 0 });
    this.hop = 0.25;
    this.game.audio.play('select');
    this.renderScore();
  }

  /** CPU wall: block the columns the runners stand in, holding some back for a late surprise. */
  private cpuSolo(dt: number): void {
    const z = this.wall.position.z;
    const reserve = this.wave === 0 ? 0 : this.wave < 3 ? 1 : 2;
    const late = z >= this.lateZ;
    if (this.left <= reserve && !late) return;
    const counts = Array(COLS).fill(0);
    for (const r of this.runners) if (r.alive) counts[colAt(r.character.position.x)]++;
    let target = -1;
    for (let c = 0; c < COLS; c++) {
      if (this.filled[c]) continue;
      if (target < 0 || counts[c] > counts[target] || (counts[c] === counts[target] && Math.abs(c - this.crane) < Math.abs(target - this.crane))) target = c;
    }
    if (target < 0) return;
    this.cpuStep -= dt;
    if (target !== this.crane) {
      if (this.cpuStep <= 0) {
        this.crane += Math.sign(target - this.crane);
        this.cpuStep = 0.11;
      }
      return;
    }
    this.cpuDrop -= dt;
    if (this.cpuDrop <= 0 || late) {
      this.drop(this.crane);
      this.cpuDrop = this.game.rng.range(0.15, 0.5);
    }
  }

  /** CPU runner: head for the nearest gap they've noticed, after a short reaction delay. */
  private cpuRun(p: MinigamePlayer, dt: number): THREE.Vector3 {
    const now = this.filled.map((f) => (f ? '1' : '0')).join('');
    if (now !== p.data.seen) {
      if ((p.data.react as number) <= 0) p.data.react = this.game.rng.range(0.12, 0.42);
      p.data.react = (p.data.react as number) - dt;
      if ((p.data.react as number) <= 0) p.data.seen = now;
    }
    const seen = (p.data.seen as string) || now;
    const pos = p.character.position;
    let best = -1;
    let bestCost = Infinity;
    for (let c = 0; c < COLS; c++) {
      if (seen[c] === '1') continue;
      let cost = Math.abs(colX(c) - pos.x);
      for (const o of this.runners) if (o !== p && o.alive && colAt(o.character.position.x) === c) cost += 0.8;
      if (cost < bestCost) {
        bestCost = cost;
        best = c;
      }
    }
    const goal = best < 0 ? pos.x : colX(best) + Math.sin(this.t + p.seat * 2.1) * 0.3;
    const dir = new THREE.Vector3(goal - pos.x, 0, ((RUN_ZMIN + RUN_ZMAX) / 2 - pos.z) * 0.3);
    if (Math.abs(dir.x) < 0.12) dir.x = 0;
    return dir.lengthSq() > 0.02 ? dir.normalize().multiplyScalar(Math.min(1, dir.length() * 2)) : new THREE.Vector3();
  }

  play(dt: number): void {
    const solo = this.solo;
    this.phaseT += dt;
    const z0 = this.wall.position.z;
    const canDrop = this.phase === 'build' || (this.phase === 'push' && z0 < CUTOFF);
    if (canDrop) {
      if (solo.controller) {
        const d = dirPressed(solo);
        if (d === 'left') this.crane = Math.max(0, this.crane - 1);
        if (d === 'right') this.crane = Math.min(COLS - 1, this.crane + 1);
        if (solo.controller.pressed('a')) this.drop(this.crane);
      } else this.cpuSolo(dt);
    }

    if (this.phase === 'build') {
      this.wall.position.y = Math.min(0, this.wall.position.y + dt * 9);
      if (this.phaseT >= BUILD) {
        this.wall.position.y = 0;
        this.phase = 'push';
        this.phaseT = 0;
        this.game.audio.play('dice');
      }
    } else if (this.phase === 'push') {
      const speed = 5 + this.wave * 0.55;
      this.wall.position.z += speed * dt;
      const z1 = this.wall.position.z;
      if (z0 < CUTOFF && z1 >= CUTOFF) {
        // Unused blocks fall in on their own.
        while (this.left > 0) {
          const empty = this.filled.flatMap((f, c) => (f ? [] : [c]));
          this.drop(this.game.rng.pick(empty));
        }
      }
      this.smash(z0 + WALL_D / 2, z1 + WALL_D / 2);
      if (z1 >= RUN_ZMAX + 1.2) {
        this.phase = 'sink';
        this.phaseT = 0;
      }
    } else {
      this.wall.position.z += 4 * dt;
      this.wall.position.y = -this.phaseT * 9;
      if (this.wall.position.y < -(WALL_H + 1) || this.wall.position.z > WALL_END) this.nextWave();
    }

    for (const r of this.runners) {
      if (!r.alive) continue;
      const c = r.character;
      const move = r.controller ? stick(r) : this.cpuRun(r, dt);
      c.position.addScaledVector(move, RUN_SPEED * dt);
      c.position.x = THREE.MathUtils.clamp(c.position.x, -HALF_X + RUNNER_R, HALF_X - RUNNER_R);
      c.position.z = THREE.MathUtils.clamp(c.position.z, RUN_ZMIN, RUN_ZMAX);
      if (move.lengthSq() > 0.01) face(r, move, dt);
      else c.rotation.y += (Math.PI - c.rotation.y) * Math.min(1, dt * 8);
      moveAnim(r, move.length());
      const near = this.phase === 'push' && this.wall.position.z > CUTOFF - 4;
      c.setExpression(near ? 'surprised' : 'determined');
    }
    separate(this.runners.filter((r) => r.alive), RUNNER_R);
    this.hop = Math.max(0, this.hop - dt);
    solo.character.pose = this.hop > 0 ? 'jump' : 'idle';
    if (this.runners.every((r) => !r.alive)) this.finish([solo]);
  }

  /** Runners the wall's front face swept past this frame, outside a gap, are smashed. */
  private smash(from: number, to: number): void {
    for (const r of this.runners) {
      if (!r.alive) continue;
      const p = r.character.position;
      if (p.z < from || p.z >= to) continue;
      const hit = this.filled.some((f, c) => f && Math.abs(p.x - colX(c)) < COL_W / 2 + RUNNER_R * 0.8);
      if (!hit) continue;
      knockOut(r, new THREE.Vector3(0, 0, 9));
      this.bursts.add(p.clone().setY(0.8), [0xffd060, 0xff7a2a, 0xc8c0d0], 1.1, 0.5, 18);
      this.game.audio.play('boom');
      this.solo.character.setExpression('happy');
    }
  }

  animate(dt: number): void {
    super.animate(dt);
    // The belt carries the wall: it moves exactly as far as the wall does.
    const step = this.wall.position.z - this.lastZ;
    this.lastZ = this.wall.position.z;
    if (step > 0) this.beltAt = (this.beltAt + step) % SLAT;
    const m = new THREE.Matrix4();
    for (let i = 0; i < SLATS; i++) this.belt.setMatrixAt(i, m.makeTranslation(0, -0.085, BELT_Z + i * SLAT + this.beltAt));
    this.belt.instanceMatrix.needsUpdate = true;
    for (const c of this.cogs) c.mesh.rotation.z = this.t * c.rate;
    this.lava.position.y = Math.sin(this.t * 1.3) * 0.03;
    this.motes.update(this.t);
    this.bursts.update(dt);
    for (const r of this.runners) if (!r.alive) fall(r, dt);
    for (const b of this.blocks) {
      if (b.y <= WALL_H / 2) continue;
      b.vy -= 40 * dt;
      b.y = Math.max(WALL_H / 2, b.y + b.vy * dt);
      if (b.y === WALL_H / 2) {
        b.vy = 0;
        this.bursts.add(this.wall.localToWorld(new THREE.Vector3(b.mesh.position.x, 0.1, WALL_D / 2)), [0xffc050, 0xff7a2a, 0x9a94a8], 0.8, 0.4, 12);
      }
      b.mesh.position.y = b.y;
    }
    this.craneX += (colX(this.crane) - this.craneX) * Math.min(1, dt * 18);
    this.solo.character.position.x = this.craneX;
    this.solo.character.rotation.y = 0;
    this.marker.position.x = colX(this.crane);
    this.marker.visible = this.left > 0;
  }

  timeout(): number[] {
    return this.runners.filter((r) => r.alive).map((r) => r.seat);
  }
}

export const wallSmash: MinigameDef = {
  id: 'wallsmash',
  name: 'Wall Smash',
  kind: '1v3',
  song: wallTheme,
  rules: 'Wall rider: drop blocks into the rolling wall to smash all three runners! Runners: stand in a gap when the wall rolls past, and survive until time runs out.',
  controls: 'Rider: stick left/right to move, A to drop a block · Runners: stick to run',
  create: () => new WallSmash(),
};
