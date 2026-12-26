import * as THREE from 'three';
import type { Song } from '../audio/sequencer';
import { cachedModel, Model, modelMesh } from '../render/model';
import { bevelBox } from '../render/refine';
import { face, fall, knockOut, moveAnim, separate, stick } from './common';
import { barrel, bulbs, bush, copies, crate, flowers, grassTuft, ground, lamp, leafTree, Motes, noise2, pine, rectDist, rock, smooth, spots, stage } from './setdressing';
import { Minigame, type MinigameDef, type MinigamePlayer } from './types';

/** Field half-extents: X across the screen, Z toward the camera. */
const HX = 6.5;
const HZ = 5;
const SPEED = 4.6;
const JUMP_V = 8.5;
const GRAVITY = 26;
/** Logs start this far outside the field so they can be seen coming. */
const ENTER = 4;
const BODY = 0.35;
/** The gully at the end of every chute: logs climb out of it and drop into it. */
const PIT_IN = 0.1;
const PIT_OUT = 2.5;
const PIT_DEPTH = 4.4;
/** How far past the chute's end a log rolls in the gully before it's gone. */
const SINK = 1.2;

type Axis = 'x' | 'z';

interface Log {
  group: THREE.Group;
  roller: THREE.Group;
  /** Direction of travel; the log spans the other axis. */
  axis: Axis;
  dir: number;
  pos: number;
  speed: number;
  /** Small logs can be hopped; big ones can't. */
  big: boolean;
  radius: number;
  /** Feet above this clear the log. */
  clear: number;
  /** Open stretch (in the spanning axis) a big log leaves, or null. */
  gap: [number, number] | null;
}

const repeat = (bar: string, n: number) => Array(n).fill(bar).join(' ');

/** Spike Roller: driving lumberjack stomp in A minor. */
export const spikeTheme: Song = {
  name: 'Spike Roller',
  bpm: 150,
  stepsPerBeat: 4,
  tracks: [
    {
      instrument: 'saw',
      volume: 0.14,
      pattern: [
        'A4 . . A4 C5 . A4 . E5 . D5 . C5 . B4 .',
        'A4 . . A4 C5 . E5 . G5 - F5 . E5 . D5 .',
        'F4 . . F4 A4 . F4 . C5 . B4 . A4 . G4 .',
        'E4 . G#4 . B4 . E5 . D5 . B4 . G#4 - - .',
      ].join(' '),
    },
    {
      instrument: 'bass',
      volume: 0.45,
      pattern: [
        'A1 . A2 . A1 . A2 . A1 . A2 . G1 . G2 .',
        'A1 . A2 . A1 . A2 . C2 . C3 . D2 . D3 .',
        'F1 . F2 . F1 . F2 . F1 . F2 . G1 . G2 .',
        'E1 . E2 . E1 . E2 . E1 . E2 . G#1 . G#2 .',
      ].join(' '),
    },
    { instrument: 'pluck', volume: 0.1, pattern: repeat('. . E5 . . . E5 . . . E5 . . . E5 .', 2) + ' ' + repeat('. . C5 . . . C5 . . . B4 . . . B4 .', 2) },
    { instrument: 'kick', volume: 0.62, pattern: repeat('x . . . x . . . x . . . x . x .', 4) },
    { instrument: 'snare', volume: 0.24, pattern: repeat('. . . . x . . . . . . . x . . x', 4) },
    { instrument: 'hat', volume: 0.07, pattern: repeat('x x x x', 16) },
  ],
};

const BARK = 0x6b4226;
const PALE = 0xe8b878;
const IRON = 0x7b8296;
const STEEL = 0xdfe6f2;

/** A felled trunk lying along X: ridged bark, sawn ends with growth rings. */
function trunk(m: Model, len: number, r: number, at: [number, number, number], bark = BARK, seed = 0): void {
  const geo = new THREE.CylinderGeometry(r, r, len, 48, Math.max(4, Math.round(len / 0.16)), true).rotateZ(Math.PI / 2);
  const pos = geo.getAttribute('position');
  for (let i = 0; i < pos.count; i++) {
    const [x, y, z] = [pos.getX(i), pos.getY(i), pos.getZ(i)];
    const a = Math.atan2(z, y);
    // Long plates of bark split by furrows; a periodic angle keeps the seam closed.
    const plates = Math.abs(Math.sin(a * 7 + noise2(x * 0.9 + seed, Math.cos(a) * 2 + 9) * 5));
    const k = 1 + (smooth(plates, 0.05, 0.55) - 0.7) * 0.09;
    pos.setXYZ(i, x, y * k, z * k);
  }
  geo.computeVertexNormals();
  const furrow = new THREE.Color(0x2e1a12);
  m.add(geo, bark, { at, finish: 'wood', grain: 'x', paint: (c, _x, y, z) => void c.lerp(furrow, 1 - smooth(Math.hypot(y, z) / r, 0.93, 1.02)) });
  const ring = new THREE.Color(0xa9683a);
  const disc = new THREE.RingGeometry(0.001, r * 0.99, 48, 14);
  for (const s of [-1, 1]) m.add(disc, PALE, { at: [at[0] + (s * len) / 2, at[1], at[2]], rot: [0, (s * Math.PI) / 2, 0], roughness: 0.8, paint: (c, x, y) => void c.lerp(ring, 0.5 + 0.5 * Math.sin((Math.hypot(x * 1.08, y) / r) * 38) > 0.6 || Math.hypot(x, y) > r * 0.9 ? 0.6 : 0.06) });
}

/** One rolling hazard: a trunk with iron bands and riveted steel spikes. */
function spikedLog(len: number, radius: number, big: boolean): Model {
  const m = new Model();
  trunk(m, len, radius, [0, 0, 0], big ? 0x6b3f22 : 0x9a5f33, len);
  const rings = Math.max(1, Math.floor(len / 0.9));
  const spike = new THREE.ConeGeometry(big ? 0.13 : 0.1, 0.36, 14, 2);
  const boss = new THREE.CylinderGeometry(big ? 0.17 : 0.12, big ? 0.2 : 0.14, 0.07, 14);
  const band = new THREE.CylinderGeometry(radius * 1.035, radius * 1.035, big ? 0.34 : 0.24, 48).rotateZ(Math.PI / 2);
  for (let k = 0; k < rings; k++) {
    const x = -len / 2 + ((k + 0.5) * len) / rings;
    m.add(band, big ? 0xb3372f : IRON, { at: [x, 0, 0], finish: 'metal', roughness: 0.42, metalness: big ? 0.35 : 0.8 });
    for (let j = 0; j < 6; j++) {
      const a = (j / 6) * Math.PI * 2 + (k % 2) * 0.5;
      const at = (d: number): [number, number, number] => [x, Math.cos(a) * (radius + d), Math.sin(a) * (radius + d)];
      m.add(boss, IRON, { at: at(0.03), rot: [a, 0, 0], finish: 'metal' });
      m.add(spike, STEEL, { at: at(0.2), rot: [a, 0, 0], finish: 'metal', roughness: 0.18 });
    }
  }
  return m;
}

/** Tree stump with roots and a sawn top. */
function stump(): THREE.Mesh {
  return cachedModel('sr-stump', () => {
    const m = new Model();
    const geo = new THREE.CylinderGeometry(0.42, 0.56, 0.6, 40, 6, true);
    const pos = geo.getAttribute('position');
    for (let i = 0; i < pos.count; i++) {
      const [x, y, z] = [pos.getX(i), pos.getY(i), pos.getZ(i)];
      const k = 1 + Math.sin(Math.atan2(z, x) * 5) * 0.16 * smooth(-y, -0.1, 0.3) + Math.sin(Math.atan2(z, x) * 16) * 0.03;
      pos.setXYZ(i, x * k, y, z * k);
    }
    geo.computeVertexNormals();
    m.add(geo, BARK, { at: [0, 0.27, 0], finish: 'wood' });
    const ring = new THREE.Color(0xa9683a);
    m.add(new THREE.RingGeometry(0.001, 0.43, 40, 10), PALE, { at: [0, 0.57, 0], rot: [-Math.PI / 2, 0, 0], roughness: 0.8, paint: (c, x, y) => void c.lerp(ring, Math.sin(Math.hypot(x, y) * 80) > 0.3 ? 0.5 : 0) });
    return m;
  });
}

/** The mill: log walls, shingled roof, a waterwheel-sized saw blade out front. */
function sawmill(): THREE.Mesh {
  return cachedModel('sr-mill', () => {
    const m = new Model();
    const [w, d] = [6.4, 3.6];
    for (let i = 0; i < 7; i++) {
      const y = 0.2 + i * 0.38;
      for (const z of [-d / 2, d / 2]) m.add(new THREE.CapsuleGeometry(0.21, w, 6, 18).rotateZ(Math.PI / 2), i % 2 ? 0x9a6138 : 0x8a5430, { at: [0, y, z], finish: 'wood', grain: 'x' });
      for (const x of [-w / 2, w / 2]) m.add(new THREE.CapsuleGeometry(0.21, d, 6, 18).rotateX(Math.PI / 2), i % 2 ? 0x8a5430 : 0x9a6138, { at: [x, y + 0.19, 0], finish: 'wood', grain: 'z' });
    }
    const pitch = 0.62;
    for (const s of [-1, 1]) {
      for (let row = 0; row < 8; row++) {
        const k = row * 0.36;
        for (let i = 0; i < 16; i++) {
          const tone = [0x3f6f78, 0x4a7f86, 0x376069][(i * 5 + row * 3) % 3];
          m.add(bevelBox(0.46, 0.07, 0.5, 0.025, 1), tone, { at: [-3.6 + i * 0.48 + (row % 2) * 0.2, 4.15 - Math.sin(pitch) * k, s * (0.18 + Math.cos(pitch) * k)], rot: [s * (pitch - 0.1), 0, 0], finish: 'wood', grain: 'z' });
        }
      }
    }
    m.add(new THREE.CapsuleGeometry(0.13, 7.6, 6, 14).rotateZ(Math.PI / 2), 0xb3372f, { at: [0.1, 4.25, 0], roughness: 0.6 });
    // Gable ends.
    for (const x of [-w / 2, w / 2]) {
      const tri = new THREE.Shape([new THREE.Vector2(-d / 2 - 0.1, 0), new THREE.Vector2(d / 2 + 0.1, 0), new THREE.Vector2(0, 1.4)]);
      m.add(new THREE.ExtrudeGeometry(tri, { depth: 0.16, bevelEnabled: false }).translate(0, 0, -0.08).rotateY(Math.PI / 2), 0xb98350, { at: [x, 2.75, 0], finish: 'wood' });
    }
    // Door, lit windows and a lamp.
    m.add(new THREE.BoxGeometry(1.3, 2, 0.16), 0x4d3022, { at: [1.6, 1, d / 2 + 0.2], finish: 'wood' });
    for (const x of [-1.9, -0.2]) {
      m.add(new THREE.BoxGeometry(1.1, 1, 0.14), 0x4d3022, { at: [x, 1.55, d / 2 + 0.2], finish: 'wood' });
      for (const [px, py] of [[-0.24, -0.21], [0.24, -0.21], [-0.24, 0.21], [0.24, 0.21]]) m.add(new THREE.BoxGeometry(0.4, 0.34, 0.06), 0xffc766, { at: [x + px, 1.55 + py, d / 2 + 0.27], glow: 1.3 });
    }
    return m;
  });
}

function sawBlade(): THREE.Mesh {
  return cachedModel('sr-blade', () => {
    const pts: THREE.Vector2[] = [];
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      pts.push(new THREE.Vector2(Math.cos(a) * 1.12, Math.sin(a) * 1.12), new THREE.Vector2(Math.cos(a + 0.05) * 1.36, Math.sin(a + 0.05) * 1.36));
    }
    const m = new Model();
    m.add(new THREE.ExtrudeGeometry(new THREE.Shape(pts), { depth: 0.05, bevelEnabled: true, bevelSize: 0.02, bevelThickness: 0.02, bevelSegments: 2 }), 0xc9d2e0, { finish: 'metal', roughness: 0.25 });
    m.add(new THREE.CylinderGeometry(0.32, 0.32, 0.22, 32).rotateX(Math.PI / 2), 0xb3372f, { roughness: 0.4 });
    m.add(new THREE.CylinderGeometry(0.1, 0.1, 0.34, 6).rotateX(Math.PI / 2), 0xffc53d, { finish: 'metal' });
    return m;
  });
}

/**
 * Spiked logs roll across the field from every side. Hop the small ones,
 * find the gap in the big ones. They come faster and more at once.
 * Last one standing wins.
 */
class SpikeRoller extends Minigame {
  readonly timeLimit = 50;
  private logs: Log[] = [];
  private clock = 0;
  private nextWave = 1.2;
  private waves = 0;
  private blade!: THREE.Mesh;
  private motes!: Motes;

  protected setup(): void {
    this.buildYard();

    const n = this.players.length;
    this.players.forEach((p, i) => {
      p.character.position.set((i - (n - 1) / 2) * 2.4, 0, 0.5);
      p.character.rotation.y = 0;
      p.data.vy = 0;
      p.data.react = 0.2;
      // CPUs settle at a spot of their own each round, so no seat is stuck out on the wing.
      const rng = this.game.rng;
      p.data.home = new THREE.Vector3(rng.range(-2.6, 2.6), 0, rng.range(-1.6, 2));
    });
    this.camera.position.set(0, 17, 15);
    this.camera.lookAt(0, 0, 0.8);
  }

  /** A lumber yard in a pine forest, late in the afternoon. */
  private buildYard(): void {
    const s = this.scene;
    stage(s, { sky: [0x4f9ed0, 0xffd9a0], sun: 0xffe2b8, power: 3.1, from: [-9, 12, 7], fill: [0xc4dcff, 0x9a7a4a, 0.55], extent: 17, fog: [0xc9c08a, 30, 95] });
    // Distance from the cross-shaped yard: the deck plus the four chutes.
    const yard = (x: number, z: number) => Math.min(rectDist(x, z, HX + 0.3, HZ + ENTER + 0.6, 0.4), rectDist(x, z, HX + ENTER + 0.6, HZ + 0.3, 0.4));
    // Gullies across the far end of each chute, deep enough to swallow a log.
    const pit = (x: number, z: number) => {
      let k = 0;
      for (const [along, across, half, span] of [[Math.abs(z), Math.abs(x), HZ, HX], [Math.abs(x), Math.abs(z), HX, HZ]]) {
        const e = along - half - ENTER;
        k = Math.max(k, smooth(e, PIT_IN - 0.05, PIT_IN + 0.35) * (1 - smooth(e, PIT_OUT - 0.4, PIT_OUT)) * (1 - smooth(across, span + 0.5, span + 0.95)));
      }
      return k;
    };
    const height = (x: number, z: number) => {
      const d = yard(x, z);
      const land = -0.12 + smooth(d, 0.1, 2.4) * (0.35 + noise2(x * 0.35, z * 0.35) * 0.55) + smooth(d, 5, 34) * 7 * noise2(x * 0.06 + 3, z * 0.06);
      return THREE.MathUtils.lerp(land, -PIT_DEPTH, pit(x, z));
    };
    const gloom = new THREE.Color(0x2e1d12);
    const dirt = new THREE.Color(0x9a6a3e);
    const lush = new THREE.Color(0x7aa83c);
    s.add(ground({
      size: [90, 74], at: [0, -12], cell: 0.42, height, color: 0x4b8636, finish: 'foliage',
      paint: (c, x, y, z) => void c.lerp(lush, smooth(noise2(x * 0.5, z * 0.5), 0.35, 0.8) * 0.7).lerp(dirt, 1 - smooth(yard(x, z) + noise2(x * 1.7, z * 1.7) * 0.9, 0.5, 1.3)).lerp(gloom, smooth(-y, 0.3, 3)),
    }));

    const deck = new Model();
    // The jumping deck: planks with a routed border and iron corner plates.
    const rows = 13;
    const pw = (HZ * 2 + 0.4) / rows;
    for (let i = 0; i < rows; i++) {
      const z = -HZ - 0.2 + (i + 0.5) * pw;
      const cut = [-2.4, 1.1, 3.2, -0.6][i % 4];
      for (const [a, b] of [[-HX - 0.2, cut], [cut, HX + 0.2]]) {
        const tone = 0.86 + ((i * 7 + (a < cut ? 0 : 3)) % 6) * 0.05;
        deck.add(bevelBox(b - a - 0.025, 0.3, pw - 0.03, 0.03, 2), i % 2 ? 0xdcb07c : 0xcb9a66, { at: [(a + b) / 2, -0.15, z], finish: 'wood', grain: 'x', paint: (c) => void c.multiplyScalar(tone) });
        for (const x of [a + 0.16, b - 0.16]) for (const dz of [-0.2, 0.2]) deck.add(new THREE.SphereGeometry(0.035, 8, 6), IRON, { at: [x, 0, z + dz], scale: [1, 0.35, 1], finish: 'metal' });
      }
    }
    for (const x of [-1, 1]) for (const z of [-1, 1]) deck.add(bevelBox(0.7, 0.05, 0.7, 0.02, 1), IRON, { at: [x * (HX - 0.12), 0, z * (HZ - 0.12)], finish: 'metal' });
    // Chutes: half-round corduroy laid crosswise, held by fat side rails.
    const rung = (len: number) => new THREE.CapsuleGeometry(0.16, len, 5, 14).rotateZ(Math.PI / 2);
    for (const side of [-1, 1]) {
      for (let i = 0; i < 12; i++) {
        const o = 0.42 + i * 0.335;
        const tone = i % 3 ? 0x8a5a34 : 0x7b4c2b;
        deck.add(rung(HX * 2 - 0.2), tone, { at: [0, -0.16, side * (HZ + o)], finish: 'wood', grain: 'x' });
        deck.add(rung(HZ * 2 - 0.2), tone, { at: [side * (HX + o), -0.16, 0], rot: [0, Math.PI / 2, 0], finish: 'wood', grain: 'z' });
      }
    }
    for (const x of [-1, 1]) {
      for (const z of [-1, 1]) {
        deck.add(new THREE.CapsuleGeometry(0.2, ENTER - 0.4, 6, 18).rotateX(Math.PI / 2), 0x6b4226, { at: [x * (HX + 0.42), 0.02, z * (HZ + ENTER / 2 + 0.25)], finish: 'wood', grain: 'z' });
        deck.add(new THREE.CapsuleGeometry(0.2, ENTER - 0.4, 6, 18).rotateZ(Math.PI / 2), 0x6b4226, { at: [x * (HX + ENTER / 2 + 0.25), 0.02, z * (HZ + 0.42)], finish: 'wood', grain: 'x' });
        // Lamp posts on the inner corners.
        const [px, pz] = [x * (HX + 0.75), z * (HZ + 0.75)];
        deck.add(new THREE.CylinderGeometry(0.11, 0.15, 2.1, 16), 0x5a3822, { at: [px, 1, pz], finish: 'wood' });
        deck.add(new THREE.CylinderGeometry(0.2, 0.15, 0.36, 8), 0xffb84d, { at: [px, 2.2, pz], glow: 1.8 });
        deck.add(new THREE.ConeGeometry(0.32, 0.26, 20), 0xb3372f, { at: [px, 2.5, pz], roughness: 0.45 });
        if (z < 0) lamp(s, 0xffa040, 9, 7, [px, 2.1, pz]);
      }
    }
    bulbs(deck, [-HX - 0.75, 2.4, -HZ - 0.75], [HX + 0.75, 2.4, -HZ - 0.75], [0xffc766, 0xff8f5a, 0xfff0c0], 0.75);
    s.add(deck.mesh());

    // Stacks of cut timber.
    const pile = new Model();
    for (const [x, z, n, len] of [[10.2, -8.2, 4, 4.6], [-11.6, 7.2, 3, 3]] as const) {
      for (let row = 0; row < n; row++) for (let i = 0; i < n - row; i++) trunk(pile, len + ((i * 3 + row) % 3) * 0.15, 0.4, [x, 0.6 + row * 0.7, z - ((n - row - 1) / 2 - i) * 0.82], i % 2 ? 0x7a4a2a : 0x6b4226, i + row * 3);
    }
    s.add(pile.mesh());

    const mill = sawmill();
    mill.position.set(-10.8, 0.3, -9.4);
    mill.rotation.y = 0.35;
    this.blade = sawBlade();
    this.blade.position.set(-7.6, 1.55, -7.3);
    this.blade.rotation.y = 0.35;
    const bench = new Model();
    bench.add(bevelBox(3.6, 0.3, 0.9, 0.05), 0x7d4e2a, { at: [0, 1.2, -0.65], finish: 'wood', grain: 'x' });
    for (const x of [-1.5, 1.5]) bench.add(bevelBox(0.3, 1.3, 0.8, 0.05), 0x5a3822, { at: [x, 0.55, -0.65], finish: 'wood' });
    trunk(bench, 3.2, 0.36, [0.2, 1.7, -0.65]);
    const benchMesh = bench.mesh();
    benchMesh.position.set(-7.6, 0, -7.3);
    benchMesh.rotation.y = 0.35;
    s.add(mill, this.blade, benchMesh);
    lamp(s, 0xffb050, 14, 8, [-9.8, 1.9, -6.6]);

    for (const [mesh, x, z, r] of [[crate(0.55, 1, 0xb5783f, 0x7d4e2a, IRON), 8.4, 6.7, 0.3], [barrel(), 9.6, 7.3, 0], [barrel(0x7a4a2a), 8.6, 8, 0.6], [crate(0.4, 0.75), 8.5, -6.9, 0.7]] as const) {
      mesh.position.set(x, height(x, z), z);
      mesh.rotation.y = r;
      s.add(mesh);
    }
    s.add(copies(stump(), [[-8.2, 6.8], [11.8, -5.9], [-12.8, -4.9], [12.6, 5.9], [-9.6, 8.8], [5, -13]].map(([x, z], i) => ({ x, z, s: 0.8 + (i % 3) * 0.25, ry: i * 1.3 })), true, height));

    // The forest: near trees cast shadows, the far ones only fill the view.
    const near = (x: number, z: number) => yard(x, z) > 2 && pit(x, z) === 0 && Math.hypot(x + 9.6, z + 8.6) > 4.8 && Math.hypot(x - 10, z + 8) > 3.4 && z < 5 && (z < -6.5 || Math.abs(x) > 13);
    const trees = [(far: boolean) => pine(0, 0x2f7d4f, 0x79b65a, far), (far: boolean) => pine(1, 0x2a6f55, 0x5fae6a, far), (far: boolean) => leafTree(1, 0xb0612a, 0xf0b040, far)];
    trees.forEach((tree, i) => {
      s.add(copies(tree(false), spots(11 + i, [13, 12, 7][i], [18, 7], (x, z) => near(x, z), [1, 1.6], [0, -9]), true, height));
      s.add(copies(tree(true), spots(21 + i, [60, 60, 26][i], [42, 16], (x, z) => yard(x, z) > 7, [1.4, 2.6], [0, -31]), false, height));
    });
    const free = (x: number, z: number) => yard(x, z) > 0.8 && pit(x, z) === 0 && Math.hypot(x + 9.6, z + 8.6) > 3.6 && Math.hypot(x - 10, z + 8) > 2.6;
    s.add(copies(bush(0, 0x4f8a34, 0xb0c850), spots(31, 22, [16, 11], free, [0.8, 1.5]), true, height));
    s.add(copies(bush(1, 0x3c7c3c, 0x8fbf4c, 0xd8383f), spots(32, 14, [16, 11], free, [0.7, 1.2]), true, height));
    s.add(copies(rock(1, 0x8d8894, 0x6f9a48), spots(33, 13, [16, 11], free, [0.3, 0.8]), true, height));
    s.add(copies(grassTuft(0x4f8f34, 0xc6d860), spots(34, 380, [17, 11], (x, z) => yard(x, z) > 0.55 && pit(x, z) === 0, [0.8, 1.7]), false, height));
    s.add(copies(flowers(0xffe9a8, 0xff8f3a), spots(35, 34, [16, 11], free, [1, 1.6]), false, height));
    s.add(copies(flowers(0xe86a8a), spots(36, 24, [16, 11], free, [1, 1.5]), false, height));
    this.motes = new Motes(5, 90, [13, 2.5, 9], [0, 0.3, -1], 0xffd890, 0.11);
    s.add(this.motes.points);
  }

  private buildLog(axis: Axis, big: boolean, gap: [number, number] | null): { group: THREE.Group; roller: THREE.Group } {
    const span = axis === 'z' ? HX : HZ;
    const radius = big ? 0.85 : 0.32;
    const group = new THREE.Group();
    // Pieces of log along the span, leaving out the gap.
    const pieces: [number, number][] = gap ? [[-span - 0.3, gap[0]], [gap[1], span + 0.3]] : [[-span - 0.3, span + 0.3]];
    // One wrapper so the whole log spins about its own length.
    const roller = new THREE.Group();
    for (const [a, b] of pieces) {
      if (b - a < 0.2) continue;
      const len = b - a;
      const log = gap ? modelMesh(spikedLog(len, radius, big).geometry()) : cachedModel(`sr-log:${len}`, () => spikedLog(len, radius, big));
      log.userData.oneOff = !!gap;
      log.position.x = (a + b) / 2;
      roller.add(log);
    }
    roller.position.y = radius;
    group.add(roller);
    // Local X maps onto world Z for logs rolling along X.
    if (axis === 'x') group.rotation.y = -Math.PI / 2;
    return { group, roller };
  }

  private spawn(axis: Axis, big: boolean): void {
    const rng = this.game.rng;
    const dir = rng.next() < 0.5 ? 1 : -1;
    const span = axis === 'z' ? HX : HZ;
    let gap: [number, number] | null = null;
    if (big) {
      const w = 2.6 - Math.min(0.8, this.clock * 0.02);
      const c = rng.range(-span + w / 2 + 0.4, span - w / 2 - 0.4);
      gap = [c - w / 2, c + w / 2];
    }
    const { group, roller } = this.buildLog(axis, big, gap);
    const half = axis === 'z' ? HZ : HX;
    const pos = -dir * (half + ENTER + SINK);
    const speed = (big ? 3.6 : 4.8) + this.clock * 0.07 + rng.range(0, 0.6);
    const radius = big ? 0.85 : 0.32;
    this.logs.push({ group, roller, axis, dir, pos, speed, big, radius, clear: big ? 99 : 0.6, gap });
    this.place(this.logs[this.logs.length - 1]);
    this.scene.add(group);
    this.game.audio.note('bass', big ? 'D2' : 'A2', 0.2, 0.35);
  }

  private place(l: Log): void {
    // Logs climb out of the gully at the end of a chute and drop into the far one,
    // all the way below its rim before they're cleared away.
    const e = Math.max(0, Math.abs(l.pos) - (l.axis === 'z' ? HZ : HX) - ENTER + 0.6);
    const y = -(e * 1.2 + e * e * 2.4);
    if (l.axis === 'z') l.group.position.set(0, y, l.pos);
    else l.group.position.set(l.pos, y, 0);
  }

  /** Decides what rolls in next; more at once and more big logs as time passes. */
  private wave(): void {
    const rng = this.game.rng;
    this.waves++;
    const axis: Axis = rng.next() < 0.5 ? 'x' : 'z';
    const big = this.waves > 2 && !this.logs.some((l) => l.big) && rng.next() < 0.35 + Math.min(0.2, this.clock * 0.006);
    this.spawn(axis, big);
    // Later on, a second log from the cross direction.
    if (this.clock > 15 && rng.next() < Math.min(0.6, (this.clock - 15) * 0.03)) this.spawn(axis === 'x' ? 'z' : 'x', false);
    this.nextWave = this.clock + Math.max(1.0, 2.4 - this.clock * 0.035) + rng.range(0, 0.5);
  }

  /** Where a player sits along a log's path, and across it. */
  private coords(l: Log, pos: THREE.Vector3): { along: number; across: number } {
    return l.axis === 'z' ? { along: pos.z, across: pos.x } : { along: pos.x, across: pos.z };
  }

  private inGap(l: Log, across: number, margin = 0): boolean {
    return !!l.gap && across > l.gap[0] + BODY + margin && across < l.gap[1] - BODY - margin;
  }

  /** CPUs line up with gaps in big logs and hop small ones, now and then mistiming it. */
  private cpu(p: MinigamePlayer): { move: THREE.Vector3; jump: boolean } {
    const pos = p.character.position;
    const move = new THREE.Vector3();
    let jump = false;
    let threat = Infinity;
    for (const l of this.logs) {
      const { along, across } = this.coords(l, pos);
      const ahead = (along - l.pos) * l.dir;
      // Fully rolled past?
      if (ahead < -l.radius - BODY - 0.3) continue;
      const eta = (ahead - l.radius - BODY) / l.speed;
      if (l.big) {
        if (eta < 3.2 && eta < threat) {
          threat = eta;
          const want = (l.gap![0] + l.gap![1]) / 2 + (p.seat - 1.5) * 0.25;
          const d = this.inGap(l, across, 0.2) ? 0 : THREE.MathUtils.clamp((want - across) * 3, -1, 1);
          move.set(0, 0, 0);
          if (l.axis === 'z') move.x = d;
          else move.z = d;
        }
      } else if (eta > -0.05 && eta < (p.data.react as number) && pos.y === 0 && (p.data.vy as number) === 0) {
        jump = true;
      }
    }
    if (threat === Infinity) {
      // Nothing big coming: drift home, stepping away from the edges.
      const home = p.data.home as THREE.Vector3;
      move.set(home.x - pos.x, 0, home.z - pos.z).multiplyScalar(0.3);
      if (move.lengthSq() > 0.36) move.setLength(0.6);
    }
    if (jump) {
      const rng = this.game.rng;
      const flub = rng.next() < 0.035 + this.clock * 0.003;
      p.data.react = flub ? (rng.next() < 0.5 ? 0.0 : 0.7) : 0.1 + rng.next() * 0.14;
    }
    return { move, jump };
  }

  play(dt: number): void {
    this.clock += dt;
    if (this.clock >= this.nextWave) this.wave();

    for (const p of this.alive) {
      const c = p.character;
      let move: THREE.Vector3;
      let jump: boolean;
      if (p.controller) {
        move = stick(p);
        jump = p.controller.pressed('a');
      } else ({ move, jump } = this.cpu(p));
      const grounded = c.position.y === 0;
      if (jump && grounded) {
        p.data.vy = JUMP_V;
        c.pose = 'jump';
        this.game.audio.play('jump');
      }
      c.position.addScaledVector(move, SPEED * dt);
      c.position.x = THREE.MathUtils.clamp(c.position.x, -HX + 0.4, HX - 0.4);
      c.position.z = THREE.MathUtils.clamp(c.position.z, -HZ + 0.4, HZ - 0.4);
      face(p, move, dt);
      if (!grounded || (p.data.vy as number) > 0) {
        p.data.vy = (p.data.vy as number) - GRAVITY * dt;
        c.position.y += (p.data.vy as number) * dt;
        if (c.position.y <= 0) {
          c.position.y = 0;
          p.data.vy = 0;
          c.land();
          c.pose = 'idle';
        }
      } else moveAnim(p, move.length());
    }
    separate(this.alive, 0.42);

    for (const l of this.logs) {
      l.pos += l.dir * l.speed * dt;
      l.roller.rotation.x += (l.speed / l.radius) * dt * (l.axis === 'z' ? l.dir : -l.dir);
      this.place(l);
      for (const p of this.alive) {
        const c = p.character;
        const { along, across } = this.coords(l, c.position);
        if (Math.abs(along - l.pos) > l.radius + BODY) continue;
        if (c.position.y > l.clear || this.inGap(l, across)) continue;
        const push = new THREE.Vector3();
        if (l.axis === 'z') push.set(0, 2, l.dir * 8);
        else push.set(l.dir * 8, 2, 0);
        knockOut(p, push);
        this.game.audio.play('boom');
      }
    }
    // Retire logs that have rolled off the far side.
    this.logs = this.logs.filter((l) => {
      const half = l.axis === 'z' ? HZ : HX;
      if (l.pos * l.dir < half + ENTER + SINK) return true;
      this.scene.remove(l.group);
      for (const m of l.roller.children) if (m.userData.oneOff) (m as THREE.Mesh).geometry.dispose();
      return false;
    });

    if (this.alive.length <= 1) this.finish(this.alive);
  }

  animate(dt: number): void {
    super.animate(dt);
    this.blade.rotation.z -= dt * 7;
    this.motes.update(this.t);
    for (const p of this.players) if (!p.alive) fall(p, dt);
  }

  timeout(): number[] {
    return this.alive.map((p) => p.seat);
  }
}

export const spikeRoller: MinigameDef = {
  id: 'spikeroller',
  name: 'Spike Roller',
  kind: 'ffa',
  duel: true,
  song: spikeTheme,
  rules: 'Spiked logs roll across the field from every side! Jump over the small ones with A, and find the gap in the big ones. Last one standing wins!',
  controls: 'Stick: move · A: jump',
  create: () => new SpikeRoller(),
};
