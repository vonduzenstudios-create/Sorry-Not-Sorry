import * as THREE from 'three';
import type { Song } from '../audio/sequencer';
import { blend, block, carve, ellipsoid, lock, ripple, type Sdf, type V3 } from '../render/sculpt';
import { face, fall, knockOut, moveAnim, stick } from './common';
import { brass, buildSet, bumps, Bursts, dice, flipped, flower, glowLight, grass, iron, IRON, light, palm, rich, water, type Stage, type Water } from './stagecraft';
import { Minigame, type MinigameDef, type MinigamePlayer } from './types';

const R0 = 2.7;
/** A platform smaller than this crumbles into the sea. */
const MIN_R = 0.75;
/** Each pound takes this much off a rival's radius: about ten pounds to sink a fresh platform. */
const SHRINK = 0.2;
const GAP = 6.3;
const SPEED = 4.6;
const JUMP_V = 8.6;
const GRAVITY = 25;
const POUND_V = -20;
const SHOCK_R = 2.6;
const SHOCK_PUSH = 7.5;
const STUN = 0.55;
const BODY_R = 0.35;
const SEA = -6;

interface Pad {
  owner: MinigamePlayer;
  center: THREE.Vector3;
  r: number;
  top: THREE.Group;
  pillar: THREE.Mesh;
  /** Screen-shake left after a pound. */
  shake: number;
  sinking: boolean;
}

interface Body {
  vy: number;
  kick: THREE.Vector3;
  pounding: boolean;
  stun: number;
  grounded: boolean;
}

/** Platform Pop: bouncy staccato tune in A minor over a stomping beat. */
const platformTheme: Song = {
  name: 'Platform Pop',
  bpm: 140,
  stepsPerBeat: 4,
  tracks: [
    {
      instrument: 'pulse',
      volume: 0.14,
      pattern: [
        'A4 . C5 . E5 . . A5 . . G5 . E5 . C5 .',
        'D5 . F5 . A5 . . G5 . . F5 . E5 . D5 .',
        'C5 . E5 . G5 . . C6 . . B5 . G5 . E5 .',
        'E5 . G#5 . B5 . . E6 . D6 . B5 . G#5 . .',
      ].join(' '),
    },
    {
      instrument: 'bass',
      volume: 0.45,
      pattern: [
        'A1 . A2 . A1 . A2 . A1 . A2 . E2 . G2 .',
        'D2 . D3 . D2 . D3 . D2 . D3 . A2 . C3 .',
        'C2 . C3 . C2 . C3 . G1 . G2 . G1 . B1 .',
        'E2 . E3 . E2 . E3 . E2 . D3 . B2 . G#2 .',
      ].join(' '),
    },
    { instrument: 'pluck', volume: 0.1, pattern: Array(4).fill('. . E4 . . . E4 . . . E4 . . . E4 .').join(' ') },
    { instrument: 'kick', volume: 0.65, pattern: Array(4).fill('x . . . x . . . x . . . x . x .').join(' ') },
    { instrument: 'snare', volume: 0.24, pattern: Array(4).fill('. . . . x . . . . . . . x . . x').join(' ') },
    { instrument: 'hat', volume: 0.07, pattern: Array(4).fill('x . x . x . x . x . x . x . x .').join(' ') },
  ],
};

/** Rocks around the atoll: x, z, radius, height above the water. The first four carry torches. */
const REEFS: [number, number, number, number][] = [
  [-9.6, -7.2, 1.7, 2.2],
  [9.8, -7.4, 1.8, 2.5],
  [-9.9, 5.2, 1.4, 1.7],
  [10, 5.4, 1.5, 1.9],
  [0.3, -11.5, 2.6, 1.6],
  [-13.8, -10.5, 2.2, 3.2],
  [14.4, -10, 2.1, 2.8],
  [-6.8, -11.8, 0.9, 0.9],
  [6.4, -12.6, 1, 1.1],
  [0.2, 7.6, 0.9, 0.7],
];

/** Big ceremonial drum in unit radius (it is scaled out to the platform's size); the skin is at y = 0. */
function drumModel(m: Stage, color: number): void {
  const dark = new THREE.Color(color).multiplyScalar(0.55).getHex();
  // Skin: hide with a painted wave ring and a star in the owner's color.
  const paint = new THREE.Color(color);
  const ink = new THREE.Color(0x5a3422);
  const worn = new THREE.Color(0xd9b888);
  m.rough(new THREE.RingGeometry(0.0005, 0.965, 288, 64), 0xf0dcb4, {
    at: [0, 0, 0], rot: [-Math.PI / 2, 0, 0], finish: 'plaster', roughness: 0.55,
    paint: (c, x, y) => {
      const d = Math.hypot(x, y);
      const a = Math.atan2(y, x);
      c.lerp(worn, THREE.MathUtils.smoothstep(d, 0.72, 0.96) * 0.8 + Math.max(0, bumps(x * 5, y * 5)) * 0.25);
      const zig = Math.abs(((a / (Math.PI * 2)) * 18 + 20) % 1 - 0.5) * 2;
      if (d > 0.7 + zig * 0.1 && d < 0.75 + zig * 0.1) c.copy(ink);
      if (d < 0.63 && d > 0.57) c.copy(paint);
      if (d < 0.545 && d > 0.525) c.copy(ink);
      const star = 0.2 + 0.23 * (1 - Math.abs((((a + Math.PI / 2) / (Math.PI * 2)) * 8 + 8.5) % 1 - 0.5) * 2);
      if (d < star) c.copy(paint);
      if (d < 0.12) c.copy(worn);
      if (d < 0.08) c.copy(paint);
    },
  });
  // Shell, bowl-shaped, with carved bands.
  const shell = new THREE.LatheGeometry(new THREE.SplineCurve([[0.3, -1.15], [0.52, -1.08], [0.72, -0.85], [0.9, -0.5], [0.965, -0.2], [0.965, -0.04]].map(([x, y]) => new THREE.Vector2(x, y))).getPoints(30), 96);
  const band = new THREE.Color(color);
  m.rough(shell, 0x8a4a28, { finish: 'wood', grain: 'y', roughness: 0.4, paint: (c, x, y, z) => {
    const a = Math.atan2(z, x);
    if (y < -0.4 && y > -0.62 + Math.abs(Math.sin(a * 12)) * 0.12) c.copy(band);
    if (y < -0.8 && y > -0.86) c.setHex(0xf0b040);
  } });
  // Hoops and rope lacing.
  m.rough(new THREE.TorusGeometry(0.965, 0.035, 14, 96), dark, { at: [0, -0.02, 0], rot: [Math.PI / 2, 0, 0], roughness: 0.3 });
  m.rough(new THREE.TorusGeometry(0.965, 0.028, 12, 96), 0xe2c890, { at: [0, -0.1, 0], rot: [Math.PI / 2, 0, 0], finish: 'fabric' });
  m.rough(new THREE.TorusGeometry(0.93, 0.026, 12, 96), 0xe2c890, { at: [0, -0.42, 0], rot: [Math.PI / 2, 0, 0], finish: 'fabric' });
  const zig: V3[] = [];
  for (let i = 0; i <= 48; i++) {
    const a = (i / 48) * Math.PI * 2;
    const [r, y] = i % 2 ? [0.965, -0.41] : [1, -0.11];
    zig.push([Math.cos(a) * r, y, Math.sin(a) * r]);
  }
  for (let i = 0; i < 48; i++) m.tube([zig[i], zig[i + 1]], 0.012, 0xf2e0b4, { finish: 'fabric' }, 6, 1);
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    m.rough(new THREE.SphereGeometry(0.032, 12, 8), 0xf0b040, { at: [Math.cos(a) * 0.997, -0.02, Math.sin(a) * 0.997], ...brass });
  }
}

/** Craggy sea stack holding a drum up; its top is at y = -1. */
function stackModel(m: Stage, seed: number): void {
  const s = seed * 3.1;
  const rock = ripple(
    (x, y, z) => {
      const k = Math.max(0, -1 - y) / 6;
      const a = Math.atan2(z, x);
      const ledge = Math.round(k * 6 + Math.sin(a * 3 + s) * 0.4) / 6;
      return Math.max((Math.hypot(x, z) - (0.72 + ledge * 0.75 + Math.sin(a * 5 + s) * 0.06)) * 0.75, y + 1, -7.4 - y);
    },
    (x, y, z) => (Math.sin(x * 5 + s) * Math.sin(y * 4.3) * Math.sin(z * 5 - s) + Math.sin(y * 9 + x * 2) * 0.4) * 0.06,
  );
  const wet = new THREE.Color(0x4a3f52);
  const moss = new THREE.Color(0x5f9a48);
  m.sculpt(rock, 0xb98564, { cell: 0.1, min: [-1.75, -7.4, -1.75], max: [1.75, -0.9, 1.75], finish: 'stone', paint: (c, x, y, z) => {
    c.lerp(moss, THREE.MathUtils.smoothstep(bumps(x * 2 + s, z * 2 + y), 0.25, 0.6) * THREE.MathUtils.smoothstep(y, -4.6, -2.5) * 0.8);
    c.lerp(wet, 1 - THREE.MathUtils.smoothstep(y + bumps(x * 3, z * 3) * 0.15, -5.7, -5.2));
  } });
  // Timber cradle under the drum.
  m.add(new THREE.CylinderGeometry(0.86, 0.72, 0.3, 40), 0x6a3c22, { at: [0, -1.05, 0], finish: 'wood' });
  for (let i = 0; i < 3; i++) m.add(new THREE.TorusGeometry(0.8, 0.045, 8, 40), 0xe2c890, { at: [0, -1.0 - i * 0.085, 0], rot: [Math.PI / 2, 0, 0], finish: 'fabric' });
}

/** Teardrop of fire, base at the origin. */
function flameModel(m: Stage): void {
  const tongue = (h: number, r: number, off: number): Sdf => lock([[off, 0, 0], [off * 1.6, h * 0.35, off * 0.4], [off * 0.6, h * 0.7, 0], [off * 1.2, h, off]], (t) => r * (1 - t) ** 0.8 * (0.8 + Math.sin(t * 3) * 0.4) + 0.01);
  const hot = new THREE.Color(0xffd84a);
  m.sculpt(blend(0.1, tongue(0.95, 0.24, 0.02), tongue(0.6, 0.15, 0.13), tongue(0.55, 0.15, -0.14)), 0xff6a14, { cell: 0.04, min: [-0.5, -0.25, -0.4], max: [0.5, 1.05, 0.4], glow: 2, paint: (c, _x, y) => void c.lerp(hot, 1 - THREE.MathUtils.smoothstep(y, 0.05, 0.6)) });
}

function sailboat(m: Stage, color: number): void {
  const hull = carve(0.06, blend(0.1, ellipsoid([0, 0.35, 0], [1.55, 0.6, 0.62])), block([0, 1.0, 0], [2, 0.55, 1], 0.02), ellipsoid([0, 0.55, 0], [1.3, 0.42, 0.46]));
  const cream = new THREE.Color(0xf6ead0);
  m.sculpt(hull, color, { cell: 0.07, min: [-1.65, -0.35, -0.7], max: [1.65, 0.6, 0.7], roughness: 0.25, paint: (c, _x, y) => void (y > 0.26 && c.copy(cream)) });
  for (const x of [-0.6, 0.35]) m.add(new THREE.BoxGeometry(0.22, 0.06, 1.0), 0xb5743c, { at: [x, 0.36, 0], finish: 'wood' });
  m.add(new THREE.CylinderGeometry(0.045, 0.06, 3.2, 14), 0xa8683a, { at: [0.1, 1.8, 0], finish: 'wood' });
  m.add(new THREE.CylinderGeometry(0.035, 0.035, 1.8, 12), 0xa8683a, { at: [-0.75, 0.78, 0], rot: [0, 0, Math.PI / 2], finish: 'wood' });
  const sail = (pts: [number, number][], c: number, bulge: number) => {
    const g = new THREE.BufferGeometry();
    const n = 14;
    const pos: number[] = [];
    const idx: number[] = [];
    const [a, b, d] = pts;
    for (let i = 0; i <= n; i++) for (let j = 0; j <= n - i; j++) {
      const [u, v] = [i / n, j / n];
      pos.push(a[0] + (b[0] - a[0]) * u + (d[0] - a[0]) * v, a[1] + (b[1] - a[1]) * u + (d[1] - a[1]) * v, u * v * (1 - u - v) * 27 * bulge);
    }
    const at = (i: number, j: number) => i * (n + 1) - (i * (i - 1)) / 2 + j;
    for (let i = 0; i < n; i++) for (let j = 0; j < n - i; j++) {
      idx.push(at(i, j), at(i + 1, j), at(i, j + 1));
      if (j < n - i - 1) idx.push(at(i + 1, j), at(i + 1, j + 1), at(i, j + 1));
    }
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    for (const q of [g, flipped(g)]) m.rough(q, c, { finish: 'fabric' });
  };
  sail([[0.04, 0.9], [0.04, 3.25], [-1.6, 0.9]], 0xf8efdc, 0.35);
  sail([[0.2, 0.75], [1.45, 0.65], [0.2, 2.9]], color, 0.3);
}

/** Torch rocks, palm islet, buoys and corals. */
function reefSet(m: Stage): void {
  const r = dice(14);
  REEFS.forEach(([x, z, R, h], i) => {
    m.put([x, SEA, z], i * 1.9, 1, () => {
      const turf = new THREE.Color(0x58a648);
      const wet = new THREE.Color(0x4a3f52);
      const rock = ripple(
        (a, y, c) => {
          const k = Math.max(0, y / h);
          const t = Math.atan2(c, a);
          return Math.max((Math.hypot(a, c) - R * (1.02 - k * 0.28 + Math.sin(t * 4 + i) * 0.07 - Math.round(k * 3) * 0.05)) * 0.75, y - h, -1 - y);
        },
        (a, y, c) => (Math.sin(a * 3.4 + i) * Math.sin(y * 3.7) * Math.sin(c * 3.6) + bumps(a * 2, c * 2 + y) * 0.5) * 0.12,
      );
      m.sculpt(rock, 0xb5866c, { cell: Math.max(0.09, R * 0.065), min: [-R * 1.25, -1, -R * 1.25], max: [R * 1.25, h + 0.25, R * 1.25], finish: 'stone', paint: (c, a, y, b) => {
        c.lerp(turf, THREE.MathUtils.smoothstep(y + bumps(a * 3, b * 3) * 0.12, h - 0.28, h - 0.08));
        c.lerp(wet, 1 - THREE.MathUtils.smoothstep(y + bumps(a * 4, b * 4) * 0.1, 0.2, 0.5));
      } });
      if (i < 4) {
        m.add(new THREE.CylinderGeometry(0.08, 0.13, 1.9, 18), 0x7a4a2a, { at: [0, h + 0.8, 0], finish: 'wood' });
        for (let k = 0; k < 4; k++) m.add(new THREE.TorusGeometry(0.115, 0.03, 8, 24), 0xe2c890, { at: [0, h + 0.95 + k * 0.055, 0], rot: [Math.PI / 2, 0, 0], finish: 'fabric' });
        m.add(new THREE.CylinderGeometry(0.3, 0.13, 0.36, 28), 0xf0b040, { at: [0, h + 1.72, 0], ...brass });
      } else if (R > 2) for (let k = 0; k < 3; k++) palm(m, r(-R * 0.35, R * 0.35), h, r(-R * 0.35, R * 0.35), r(1.8, 2.7), r(-0.8, 0.8));
      for (let k = 0; k < 7; k++) m.put([Math.cos(k * 2.4) * R * r(0.2, 0.55), h - 0.02, Math.sin(k * 2.4) * R * r(0.2, 0.55)], k, 1, () => (k % 3 ? grass(m, 0.3) : flower(m, [0xff5d8a, 0xffffff, 0xffa02a][k % 2])));
    });
  });
  // Buoys.
  for (const [x, z, c] of [[-12.6, 7, 0xe8433f], [12.9, 1.8, 0xe8433f], [-4.7, -9.2, 0xf5b61c], [5.4, 8.2, 0xf5b61c]]) {
    m.put([x, SEA, z], [0.12, 0, 0.1], 1, () => {
      const white = new THREE.Color(0xffffff);
      m.add(new THREE.SphereGeometry(0.55, 32, 22), c, { at: [0, 0.12, 0], roughness: 0.2, paint: (k, _x, y) => void (Math.abs(y) < 0.13 && k.copy(white)) });
      m.add(new THREE.CylinderGeometry(0.06, 0.09, 0.7, 16), IRON, { at: [0, 0.85, 0], ...iron });
      m.add(new THREE.SphereGeometry(0.13, 20, 14), 0xfff0b0, { at: [0, 1.25, 0], glow: 1.5 });
    });
  }
}

/**
 * Everyone owns a platform. Jump over to a rival's and ground-pound it: each
 * pound shrinks it and knocks anyone nearby toward the edge. Pounding your own
 * platform only sends out the shockwave. Fall in the sea and you're out!
 */
class PlatformPop extends Minigame {
  readonly timeLimit = 45;
  private pads: Pad[] = [];
  private bodies = new Map<MinigamePlayer, Body>();
  private rings: THREE.Mesh[] = [];
  private sea!: Water;
  private spray!: Bursts;
  private flames: THREE.Mesh[] = [];
  private boats: THREE.Mesh[] = [];

  protected setup(): void {
    light(this.scene, { sky: [0x3a78d0, 0xffc890], clouds: 1, sun: 0xffd09a, sunPower: 3.2, from: [8, 12, 5], fill: [0xc4d8ff, 0x4a90a0, 0.55], reach: 17 });
    const n = this.players.length;
    const spots =
      n <= 2
        ? [new THREE.Vector3(-GAP / 2, 0, 0), new THREE.Vector3(GAP / 2, 0, 0)]
        : [
            new THREE.Vector3(-GAP / 2, 0, -GAP / 2),
            new THREE.Vector3(GAP / 2, 0, -GAP / 2),
            new THREE.Vector3(GAP / 2, 0, GAP / 2),
            new THREE.Vector3(-GAP / 2, 0, GAP / 2),
          ];
    const reefs: V3[] = REEFS.map(([x, z, r]) => [x, z, r * 0.95]);
    this.sea = water(this.scene, { y: SEA, color: 0x1fb8b8, deep: 0x0a4f86, size: 90, swell: 0.2, around: [...spots.map((c): V3 => [c.x, c.z, 1.35]), ...reefs] });
    this.scene.add(buildSet('pop:reefs', reefSet));
    REEFS.forEach(([x, z, , h], i) => {
      if (i > 3) return;
      const flame = buildSet('pop:flame', flameModel);
      flame.castShadow = false;
      flame.position.set(x, SEA + h + 1.86, z);
      this.flames.push(flame);
      this.scene.add(flame, glowLight(new THREE.Group(), [x, SEA + h + 2.3, z], 0xff9a3c, 12, 7));
    });
    for (const [x, z, a] of [[-14.5, 1.5, 0.6], [15.5, -2.2, 2.4]]) {
      const boat = buildSet(`pop:boat:${a}`, (m) => sailboat(m, a > 1 ? 0xe8433f : 0x2a86c8));
      boat.position.set(x, SEA, z);
      boat.rotation.y = a;
      this.boats.push(boat);
      this.scene.add(boat);
    }
    this.spray = new Bursts(this.scene, 180);

    this.players.forEach((p, i) => {
      const center = spots[i];
      const accent = rich(p.character.def.colors.accent);
      const top = new THREE.Group();
      top.add(buildSet(`pop:drum:${accent}`, (m) => drumModel(m, accent)));
      top.position.copy(center);
      top.scale.set(R0, 1, R0);
      const pillar = buildSet(`pop:stack:${i}`, (m) => stackModel(m, i));
      pillar.position.set(center.x, 0, center.z);
      this.scene.add(top, pillar);
      this.pads.push({ owner: p, center, r: R0, top, pillar, shake: 0, sinking: false });

      p.character.position.set(center.x * 0.85, 0, center.z * 0.85);
      p.character.rotation.y = Math.atan2(-center.x, -center.z);
      this.bodies.set(p, { vy: 0, kick: new THREE.Vector3(), pounding: false, stun: 0, grounded: true });
      p.data.think = 0.4 + this.game.rng.next() * 0.6;
      p.data.target = null;
    });

    this.camera.position.set(0, 17, 13.5);
    this.camera.lookAt(0, -0.5, 0.6);
  }

  private padUnder(pos: THREE.Vector3): Pad | null {
    for (const pad of this.pads) {
      if (pad.sinking) continue;
      if (Math.hypot(pos.x - pad.center.x, pos.z - pad.center.z) <= pad.r) return pad;
    }
    return null;
  }

  private ownPad(p: MinigamePlayer): Pad {
    return this.pads.find((pad) => pad.owner === p)!;
  }

  /**
   * CPUs pick a rival's platform (bigger is juicier, closer is easier), hop
   * over, and pound it from the top of a hop. Shoved near an edge, they scurry
   * back toward the middle first.
   */
  private cpu(p: MinigamePlayer, body: Body, dt: number): { move: THREE.Vector3; jump: boolean; pound: boolean } {
    const rng = this.game.rng;
    const pos = p.character.position;
    const none = { move: new THREE.Vector3(), jump: false, pound: false };
    const here = this.padUnder(pos);

    let target = p.data.target as Pad | null;
    if (!target || target.sinking) {
      const options = this.pads.filter((pad) => pad.owner !== p && !pad.sinking);
      if (!options.length) target = this.ownPad(p);
      else {
        const rank = (pad: Pad) => pad.r * 2 - pad.center.distanceTo(pos) * 0.4 + (pad.owner.alive ? 0.6 : 0) + rng.next() * 1.5;
        target = options.reduce((a, b) => (rank(b) > rank(a) ? b : a));
      }
      p.data.target = target;
    }

    p.data.think = (p.data.think as number) - dt;
    if (!body.grounded) {
      // In the air: steer for the pad we leapt toward, pound once over the target.
      const goal = (p.data.goal as Pad | null) ?? target;
      const to = new THREE.Vector3(goal.center.x - pos.x, 0, goal.center.z - pos.z);
      const over = here === target && to.length() < target.r * 0.6;
      const pound = over && body.vy < 2 && !body.pounding && target.owner !== p;
      return { move: to.length() > 0.2 ? to.normalize() : new THREE.Vector3(), jump: false, pound };
    }
    if (!here) return none;

    // Diagonal pads are too far to clear in one leap, so hop via a neighbor.
    let goal = target;
    if (here !== target && !this.reachable(here, target)) {
      goal = this.pads.find((pad) => pad !== here && this.reachable(here, pad) && this.reachable(pad, target)) ?? here;
    }
    p.data.goal = goal;
    const toGoal = new THREE.Vector3(goal.center.x - pos.x, 0, goal.center.z - pos.z);
    const distG = toGoal.length();

    // Too close to the edge of a platform we aren't heading off: back to the middle.
    const fromHere = new THREE.Vector3(pos.x - here.center.x, 0, pos.z - here.center.z);
    if (here !== goal && fromHere.length() > here.r - 0.5) {
      const away = toGoal.clone().normalize();
      const outward = fromHere.clone().normalize();
      if (away.dot(outward) < 0.6) return { move: outward.multiplyScalar(-1), jump: false, pound: false };
    }

    if ((p.data.think as number) > 0) return { move: fromHere.clone().multiplyScalar(-0.3), jump: false, pound: false };

    if (here === goal) {
      // On the target: hop in place near its middle, then pound at the top.
      if (distG > goal.r * 0.45) return { move: toGoal.normalize(), jump: false, pound: false };
      p.data.think = 0.15 + rng.next() * 0.5;
      if (goal !== target || rng.next() < 0.15) p.data.target = null;
      return { move: new THREE.Vector3(), jump: goal === target, pound: false };
    }
    // Run toward the next pad and leap from the near edge.
    const dir = toGoal.clone().normalize();
    const edgeDist = here.r - fromHere.dot(dir);
    const jump = edgeDist < 0.55 + rng.next() * 0.2;
    return { move: dir, jump, pound: false };
  }

  /** Can a running jump clear the gap between two pads? */
  private reachable(a: Pad, b: Pad): boolean {
    return !b.sinking && a.center.distanceTo(b.center) - a.r - b.r < 2.4;
  }

  play(dt: number): void {
    for (const p of this.alive) {
      const c = p.character;
      const body = this.bodies.get(p)!;
      body.stun = Math.max(0, body.stun - dt);
      let move = new THREE.Vector3();
      let jump = false;
      let pound = false;
      if (body.stun <= 0) {
        if (p.controller) {
          move = stick(p);
          const a = p.controller.pressed('a');
          jump = a && body.grounded;
          pound = (a || p.controller.pressed('b')) && !body.grounded;
        } else ({ move, jump, pound } = this.cpu(p, body, dt));
      }

      if (jump && body.grounded) {
        body.vy = JUMP_V;
        body.grounded = false;
        c.pose = 'jump';
        this.game.audio.play('jump');
      }
      if (pound && !body.grounded && !body.pounding) {
        body.pounding = true;
        body.vy = POUND_V;
        body.kick.set(0, 0, 0);
        this.game.audio.note('square', 'C4', 0.08, 0.15);
      }

      if (!body.pounding) c.position.addScaledVector(move, SPEED * dt);
      c.position.addScaledVector(body.kick, dt);
      body.kick.multiplyScalar(Math.max(0, 1 - dt * (body.grounded ? 5 : 1)));
      face(p, move, dt);
      if (body.pounding) c.rotation.x = Math.min(0.6, c.rotation.x + dt * 6);

      const pad = this.padUnder(c.position);
      if (body.grounded) {
        if (!pad) body.grounded = false;
        else moveAnim(p, move.length());
      }
      if (!body.grounded) {
        body.vy -= GRAVITY * dt;
        const wasAbove = c.position.y >= 0;
        c.position.y += body.vy * dt;
        if (wasAbove && c.position.y <= 0 && pad) {
          c.position.y = 0;
          body.vy = 0;
          body.grounded = true;
          c.land();
          c.pose = 'idle';
          c.rotation.x = 0;
          if (body.pounding) this.slam(p, pad);
          body.pounding = false;
        } else if (c.position.y < -1.2) {
          body.pounding = false;
          c.rotation.x = 0;
          knockOut(p, body.kick.clone().multiplyScalar(0.3));
          this.game.audio.play('back');
        }
      }
    }

    // Bump bodies apart on the same level.
    const live = this.alive;
    for (let i = 0; i < live.length; i++) {
      for (let j = i + 1; j < live.length; j++) {
        const a = live[i].character.position;
        const b = live[j].character.position;
        if (Math.abs(a.y - b.y) > 0.8) continue;
        const d = new THREE.Vector3(b.x - a.x, 0, b.z - a.z);
        const len = d.length();
        if (len > 0 && len < BODY_R * 2) {
          d.multiplyScalar((BODY_R * 2 - len) / len / 2);
          a.sub(d);
          b.add(d);
        }
      }
    }

    for (const p of this.players) if (!p.alive) fall(p, dt);
    if (this.alive.length <= 1 && this.players.length > 1) {
      for (const p of this.alive) p.character.pose = 'cheer';
      this.finish(this.alive);
    }
  }

  /** A ground-pound lands: shockwave, and a rival's platform shrinks. */
  private slam(p: MinigamePlayer, pad: Pad): void {
    const at = p.character.position;
    this.game.audio.play('boom');
    pad.shake = 0.35;
    this.spray.fire(at.clone().setY(0.1), [0xf4e2bc, rich(pad.owner.character.def.colors.accent), 0xffffff], 16, 3.4, 0.07);
    this.shockRing(at);
    for (const o of this.alive) {
      if (o === p) continue;
      const ob = this.bodies.get(o)!;
      const d = new THREE.Vector3(o.character.position.x - at.x, 0, o.character.position.z - at.z);
      const len = d.length();
      if (!ob.grounded || len > SHOCK_R || this.padUnder(o.character.position) !== pad) continue;
      if (len < 0.01) d.set(1, 0, 0);
      ob.kick.copy(d.normalize().multiplyScalar(SHOCK_PUSH * (1.2 - len / SHOCK_R)));
      ob.stun = STUN;
      // A little hop so they can't just stand firm.
      ob.vy = 3.5;
      ob.grounded = false;
      o.character.pose = 'jump';
      o.character.setExpression('surprised');
    }
    if (pad.owner === p) return;
    // CPUs catch their breath after a pound instead of hammering every hop,
    // so a round lasts long enough to play rather than ending in seconds.
    if (!p.controller) p.data.think = 1.4 + this.game.rng.next() * 1.4;
    pad.r -= SHRINK;
    if (pad.r < MIN_R) {
      pad.sinking = true;
      this.game.audio.play('pop');
      for (const o of this.alive) {
        if (Math.hypot(o.character.position.x - pad.center.x, o.character.position.z - pad.center.z) <= pad.r + BODY_R) {
          const ob = this.bodies.get(o)!;
          ob.grounded = false;
          ob.vy = Math.min(ob.vy, 0);
        }
      }
    }
  }

  private shockRing(at: THREE.Vector3): void {
    const mesh = new THREE.Mesh(new THREE.RingGeometry(0.8, 1, 32), new THREE.MeshBasicMaterial({ color: 0xfff2d0, transparent: true, opacity: 0.8, side: THREE.DoubleSide }));
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(at.x, 0.05, at.z);
    mesh.userData.life = 0;
    this.scene.add(mesh);
    this.rings.push(mesh);
  }

  animate(dt: number): void {
    super.animate(dt);
    this.sea.update(dt);
    this.spray.update(dt);
    this.flames.forEach((f, i) => {
      const k = this.t * 9 + i * 2;
      f.scale.set(1 + Math.sin(k) * 0.08, 1 + Math.sin(k * 1.3) * 0.16, 1 + Math.cos(k) * 0.08);
      f.rotation.y = this.t * 1.5 + i;
    });
    this.boats.forEach((b, i) => {
      b.position.y = SEA + Math.sin(this.t * 1.1 + i * 2) * 0.12;
      b.rotation.z = Math.sin(this.t * 0.9 + i) * 0.06;
    });
    for (const p of this.players) {
      // A splash the moment somebody hits the water.
      const wet = p.character.position.y < SEA;
      if (wet && !p.data.wet) this.spray.fire(p.character.position.clone().setY(SEA + 0.2), [0xffffff, 0xc8f4ff, 0x6fd8e8], 44, 6.5, 0.17);
      p.data.wet = wet;
    }
    for (const pad of this.pads) {
      const s = pad.r;
      pad.top.scale.x += (s - pad.top.scale.x) * Math.min(1, dt * 12);
      pad.top.scale.z = pad.top.scale.x;
      pad.shake = Math.max(0, pad.shake - dt);
      const jiggle = pad.shake > 0 ? Math.sin(this.t * 70) * pad.shake * 0.25 : 0;
      pad.top.position.set(pad.center.x + jiggle, pad.center.y - (pad.shake > 0 ? 0.06 : 0), pad.center.z);
      if (pad.sinking) {
        pad.top.position.y = pad.center.y = pad.center.y - dt * 6;
        pad.pillar.position.y -= dt * 6;
      }
    }
    this.rings = this.rings.filter((ring) => {
      ring.userData.life += dt;
      const k = ring.userData.life / 0.4;
      ring.scale.setScalar(0.4 + k * SHOCK_R);
      (ring.material as THREE.MeshBasicMaterial).opacity = 0.8 * (1 - k);
      if (k < 1) return true;
      this.scene.remove(ring);
      return false;
    });
  }

  timeout(): number[] {
    return this.alive.map((p) => p.seat);
  }
}

export const platformPop: MinigameDef = {
  id: 'platformpop',
  name: 'Platform Pop',
  kind: 'ffa',
  duel: true,
  song: platformTheme,
  rules: "Jump onto rivals' platforms and ground-pound them smaller. Every pound shoves nearby players toward the edge. Last one dry wins!",
  controls: 'Stick: move · A: jump · A/B in the air: ground-pound',
  create: () => new PlatformPop(),
};
