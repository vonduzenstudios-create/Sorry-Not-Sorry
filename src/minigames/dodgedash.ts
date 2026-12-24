import * as THREE from 'three';
import type { Song } from '../audio/sequencer';
import { cachedModel, Model } from '../render/model';
import { css } from '../render/palette';
import { bevelBox, bevelCylinder } from '../render/refine';
import { ball, blend, ellipsoid, limb } from '../render/sculpt';
import { toon } from '../render/toon';
import { face, fall, knockOut, moveAnim, scorePanel, stick } from './common';
import { bead, Bursts, clothBanner, copies, inWind, lightShafts, motes, noise2, type Placement, sceneryClock, setMood, softSpot, strut } from './scenery';
import { Minigame, type MinigameDef, type MinigamePlayer } from './types';

const HALF_X = 8;
const HALF_Z = 4.5;
const PLAYER_R = 0.45;
const BALL_R = 0.3;
const SPEED = 5.2;
const HOLD_SPEED = 4.4;
const DASH_SPEED = 14;
const DASH_TIME = 0.2;
const DASH_COOLDOWN = 1.1;
const THROW_SPEED = 15;
const THROW_COOLDOWN = 0.35;
const PICK_R = 0.85;
const HP = 2;
const INVUL = 1.1;
const BALL_Y = 1.05;

const repeat = (bar: string, n: number) => Array(n).fill(bar).join(' ');

/** Dodge Dash: driving gym-class rock in E minor. */
const dodgeTheme: Song = {
  name: 'Dodge Dash',
  bpm: 152,
  stepsPerBeat: 4,
  tracks: [
    {
      instrument: 'saw',
      volume: 0.16,
      pattern: [
        'E5 . . E5 . . G5 . A5 . G5 . E5 . D5 .',
        'E5 . . E5 . . G5 . B5 . A5 . G5 - . .',
        'C6 . . B5 . . A5 . G5 . A5 . B5 . G5 .',
        'A5 . . G5 . . F#5 . E5 - - - . . . .',
      ].join(' '),
    },
    {
      instrument: 'bass',
      volume: 0.44,
      pattern: [
        'E2 . E2 . E3 . E2 . E2 . E2 . D3 . E3 .',
        'E2 . E2 . E3 . E2 . G2 . G2 . A2 . B2 .',
        'C3 . C3 . C3 . C3 . A2 . A2 . A2 . A2 .',
        'D3 . D3 . D3 . D3 . B2 . B2 . B2 . D3 .',
      ].join(' '),
    },
    { instrument: 'pulse', volume: 0.07, pattern: repeat('. . B4 . . . B4 . . . B4 . . . B4 .', 2) + ' ' + repeat('. . G4 . . . G4 . . . A4 . . . F#4 .', 2) },
    { instrument: 'kick', volume: 0.62, pattern: repeat('x . . . x . . . x . . . x . x .', 4) },
    { instrument: 'snare', volume: 0.26, pattern: repeat('. . . . x . . . . . . . x . . x', 4) },
    { instrument: 'hat', volume: 0.1, pattern: repeat('x . x . x . x . x . x . x . x .', 4) },
  ],
};

type BallState = 'free' | 'held' | 'flying';

interface Ball {
  mesh: THREE.Mesh;
  shadow: THREE.Mesh;
  vel: THREE.Vector3;
  state: BallState;
  /** Thrower's team while flying. */
  team: number;
  /** CPU opponents who spotted this throw (decided when it's thrown). */
  seen: Set<MinigamePlayer>;
}

interface Dodger {
  hp: number;
  ball: Ball | null;
  dash: number;
  dashCd: number;
  dashDir: THREE.Vector3;
  throwCd: number;
  invul: number;
  /** CPU: seconds until it throws the ball it holds. */
  cpuThrow: number;
  cpuWander: THREE.Vector3;
  cpuWanderT: number;
}

/** Rubber playground ball: pebbled skin, inflation valve and moulded seams. */
function gymBall(): THREE.Mesh {
  return cachedModel('gym-ball', () => {
    const m = new Model();
    m.add(new THREE.SphereGeometry(BALL_R, 40, 28), 0xe0402a, { roughness: 0.42, paint: (c, x, y, z) => { if (Math.abs(y) < 0.05) c.setHex(0xfff0dc); c.multiplyScalar(0.94 + noise2(x * 60, (y + z) * 60) * 0.12); } });
    for (const rot of [[0, 0, 0], [0, Math.PI / 2, 0], [0, Math.PI / 4, 0], [0, -Math.PI / 4, 0]] as const) m.add(new THREE.TorusGeometry(BALL_R * 0.995, 0.009, 6, 48), 0x7a1d18, { rot: [...rot] });
    return m.add(bead(0.025), 0x2a1a20, { at: [0, BALL_R, 0], scale: [1, 0.4, 1] });
  });
}

/** Someone in the stands. The jersey is its own white model, so it can take a team tint. */
function fan(kind: number, jersey: boolean): THREE.Mesh {
  return cachedModel(`gym-fan:${kind}:${jersey}`, () => {
    const m = new Model();
    const skin = [0xf0c09a, 0x8a5636, 0xd99a6a][kind];
    const hair = [0x4a2c1c, 0x1d1620, 0xd8a03a][kind];
    if (jersey) return m.sculpt(blend(0.12, ellipsoid([0, 0.42, 0], [0.26, 0.36, 0.2]), limb([0.2, 0.62, 0], [0.36, 0.95, 0.06], 0.085, 0.07), limb([-0.2, 0.62, 0], [-0.36, kind === 1 ? 0.35 : 0.95, 0.06], 0.085, 0.07)), 0xffffff, { cell: 0.075, min: [-0.5, 0, -0.3], max: [0.5, 1.1, 0.3], finish: 'fabric' });
    m.add(bead(0.24, 3), skin, { at: [0, 1.02, 0.02] });
    m.sculpt(blend(0.08, ball(0, 1.1, -0.05, 0.25), ball(0.12, 1.24, 0.02, 0.1), ball(-0.1, 1.25, 0.02, 0.11)), hair, { cell: 0.07, min: [-0.35, 0.8, -0.35], max: [0.35, 1.42, 0.2], finish: 'fur' });
    for (const s of [-1, 1]) m.add(bead(0.034), 0x1d1826, { at: [s * 0.085, 1.03, 0.25] });
    m.add(new THREE.TorusGeometry(0.06, 0.016, 6, 12, Math.PI), 0x7a2430, { at: [0, 0.96, 0.25], rot: [0, 0, Math.PI] });
    m.pair(bead(0.08, 2), skin, { at: [0.37, 1.02, 0.07] });
    if (kind === 0) for (const x of [-1, 1]) for (let i = 0; i < 9; i++) m.add(bead(0.075), i % 2 ? 0xffd23f : 0xfff6e0, { at: [x * 0.4 + Math.cos(i * 2.4) * 0.09, 1.12 + Math.sin(i * 1.9) * 0.09, 0.08 + Math.sin(i * 2.4) * 0.09] });
    return m;
  });
}

/** Wall-mounted hoop, backboard facing +Z. */
function hoop(): THREE.Mesh {
  return cachedModel('gym-hoop', () => {
    const m = new Model();
    m.add(bevelBox(2.3, 1.5, 0.1, 0.05), 0xfaf6f0, { roughness: 0.2 });
    for (const [w, h, x, y] of [[0.8, 0.07, 0, 0.1], [0.8, 0.07, 0, -0.45], [0.07, 0.6, -0.37, -0.18], [0.07, 0.6, 0.37, -0.18]]) m.add(new THREE.BoxGeometry(w, h, 0.03), 0xe0402a, { at: [x, y, 0.06] });
    m.add(new THREE.TorusGeometry(0.42, 0.04, 10, 36), 0xff6a2a, { at: [0, -0.48, 0.56], rot: [Math.PI / 2, 0, 0], finish: 'metal', roughness: 0.4 });
    for (let i = 0; i < 12; i++) {
      const [a, b] = [i * 0.5236, (i + 1) * 0.5236];
      for (const [p, q] of [[a, b], [b, a]]) strut(m, [Math.cos(p) * 0.42, -0.5, 0.56 + Math.sin(p) * 0.42], [Math.cos(q) * 0.25, -1.05, 0.56 + Math.sin(q) * 0.25], 0.012, 0xffffff, {}, 4);
    }
    for (const s of [-1, 1]) strut(m, [s * 0.5, 0.3, -0.05], [s * 0.3, 0.6, -1.2], 0.05, 0x4a4a62, { finish: 'metal' });
    return m;
  });
}

/**
 * 2 vs 2 dodgeball. Grab a ball, throw it across the line, dash to dodge.
 * Two hits and you're out; knock out both rivals to win.
 */
class DodgeDash extends Minigame {
  readonly timeLimit = 50;
  private balls: Ball[] = [];
  private dodgers = new Map<MinigamePlayer, Dodger>();
  private teamColors: number[] = [];
  private board!: HTMLDivElement;
  private puffs = new Bursts(80, 'soft');
  private sparks = new Bursts(90, 'glow');
  private crowd: THREE.Object3D[] = [];
  /** Scoreboard bulbs: hits each team can still take. */
  private bulbs: THREE.Mesh[][] = [[], []];

  /** Team 0 plays the left half (-X), team 1 the right. */
  private side(p: MinigamePlayer): number {
    return p.team === 0 ? -1 : 1;
  }

  protected setup(): void {
    this.teamColors = [0, 1].map((t) => this.players.find((p) => p.team === t)!.character.def.colors.accent);
    this.buildGym();

    for (const team of [0, 1]) {
      const sx = team === 0 ? -1 : 1;
      this.players
        .filter((p) => p.team === team)
        .forEach((p, i) => {
          p.character.position.set(sx * 5.5, 0, i === 0 ? -1.8 : 1.8);
          p.character.rotation.y = sx < 0 ? Math.PI / 2 : -Math.PI / 2;
          this.dodgers.set(p, {
            hp: HP,
            ball: null,
            dash: 0,
            dashCd: 0,
            dashDir: new THREE.Vector3(),
            throwCd: 0,
            invul: 0,
            cpuThrow: 0,
            cpuWander: new THREE.Vector3(sx * 5, 0, 0),
            cpuWanderT: 0,
          });
        });
      for (const z of [-1.6, 1.6]) this.addBall(new THREE.Vector3(sx * 2.4, 0, z));
    }

    this.camera.position.set(0, 12.8, 14.6);
    this.camera.lookAt(0, 0, 0);
    this.board = scorePanel(this.overlay);
    this.renderScore();
  }

  /** A packed school gym on game night. */
  private buildGym(): void {
    setMood(this.scene, {
      sky: [0x6a86b8, 0xf0d0a8],
      clouds: 0,
      sun: [-6, 14, 8],
      sunColor: 0xfff0d8,
      sunPower: 2.9,
      fill: [0xdfe8ff, 0xd89a60, 0.6],
      reach: 15,
    });
    // Sprung maple floor, board by board.
    const floor = cachedModel('gym-floor', () => {
      const m = new Model();
      const rows = 26;
      const depth = HALF_Z * 2 + 1;
      for (let r = 0; r < rows; r++) {
        let x = -HALF_X - 0.5 - ((r * 1.37) % 1) * 2.4;
        for (let i = 0; x < HALF_X + 0.5; i++) {
          const len = 2.4 + ((r * 5 + i * 3) % 4) * 0.45;
          const [a, b] = [Math.max(x, -HALF_X - 0.5), Math.min(x + len, HALF_X + 0.5)];
          x += len;
          if (b - a < 0.05) continue;
          const k = 0.86 + (((r * 7 + i * 11) % 6) / 6) * 0.24;
          m.add(bevelBox(b - a - 0.012, 0.2, depth / rows - 0.012, 0.012, 1), 0xd29a55, { at: [(a + b) / 2, -0.1, -depth / 2 + (depth / rows) * (r + 0.5)], finish: 'wood', grain: 'x', roughness: 0.24, paint: (c) => void c.multiplyScalar(k) });
        }
      }
      return m;
    });
    this.scene.add(floor);
    const paintOn = (geo: THREE.BufferGeometry, color: number, y: number, opacity = 1) => {
      const mesh = new THREE.Mesh(geo, toon(color, { transparent: true, opacity, roughness: 0.24 }));
      mesh.rotation.x = -Math.PI / 2;
      mesh.position.y = y;
      mesh.receiveShadow = true;
      (mesh.material as THREE.Material).depthWrite = false;
      mesh.renderOrder = Math.round(y * 1000);
      this.scene.add(mesh);
      return mesh;
    };
    for (const team of [0, 1]) {
      const s = team === 0 ? -1 : 1;
      paintOn(new THREE.PlaneGeometry(HALF_X - 0.2, HALF_Z * 2 - 0.3), this.teamColors[team], 0.006, 0.5).position.x = s * (HALF_X / 2);
      // Half circle and back line.
      paintOn(new THREE.RingGeometry(2.1, 2.2, 48, 1, s > 0 ? Math.PI / 2 : -Math.PI / 2, Math.PI), 0xfff6e8, 0.012).position.x = s * (HALF_X - 0.15);
      paintOn(new THREE.PlaneGeometry(0.1, HALF_Z * 2 - 0.3), 0xfff6e8, 0.012).position.x = s * (HALF_X - 0.2);
    }
    for (const z of [-1, 1]) paintOn(new THREE.PlaneGeometry(HALF_X * 2 - 0.4, 0.1), 0xfff6e8, 0.012).position.z = z * (HALF_Z - 0.15);
    paintOn(new THREE.PlaneGeometry(0.2, HALF_Z * 2 - 0.3), 0xfff6e8, 0.014);
    paintOn(new THREE.RingGeometry(1.2, 1.38, 64), 0xfff6e8, 0.013);
    paintOn(new THREE.CircleGeometry(1.2, 48), 0x26345c, 0.012, 0.85);

    // Padded barriers in team colors.
    const pads = new Model();
    const pad = (x: number, z: number, w: number, d: number, color: number) => {
      pads.add(bevelBox(w, 0.62, d, 0.11, 3), color, { at: [x, 0.33, z], roughness: 0.38 });
      pads.add(bevelBox(w - 0.06, 0.08, d + 0.03, 0.03, 1), 0xfff2e0, { at: [x, 0.4, z], roughness: 0.5 });
    };
    for (let i = 0; i < 10; i++) {
      const w = (HALF_X * 2 + 0.8) / 10;
      const x = -HALF_X - 0.4 + w * (i + 0.5);
      for (const z of [-1, 1]) pad(x, z * (HALF_Z + 0.24), w - 0.03, 0.42, this.teamColors[i < 5 ? 0 : 1]);
    }
    for (let i = 0; i < 5; i++) {
      const w = (HALF_Z * 2) / 5;
      for (const s of [0, 1]) pad((s ? 1 : -1) * (HALF_X + 0.24), -HALF_Z + w * (i + 0.5), 0.42, w - 0.03, this.teamColors[s]);
    }
    this.scene.add(pads.mesh());

    // The hall: rubber surround, brick and panel walls, tall windows.
    const hall = new Model();
    hall.add(new THREE.BoxGeometry(34, 0.3, 30), 0x2f5560, { at: [0, -0.3, 1], finish: 'plaster', roughness: 0.6 });
    for (const [w, d, c] of [[20.6, 13.2, 0xf4e2c4], [20.2, 12.8, 0x2f5560], [19.8, 12.4, 0xffc53d], [19.6, 12.2, 0x2f5560]]) hall.add(new THREE.BoxGeometry(w, 0.02, d), c, { at: [0, -0.155 + (20.6 - w) * 0.006, 0.4], roughness: 0.6 });
    const [bz, bx] = [-12.4, 14.4];
    const brick = (c: THREE.Color, x: number, y: number) => {
      const row = Math.floor((y + 50) / 0.24);
      c.multiplyScalar(0.84 + (Math.sin(row * 12.9 + Math.floor((x + (row % 2) * 0.3) / 0.6) * 78.2) * 0.5 + 0.5) * 0.24);
    };
    hall.add(new THREE.BoxGeometry(30, 9, 0.5, 100, 36, 1), 0xb8674a, { at: [0, 4.3, bz], finish: 'plaster', paint: brick });
    for (const s of [-1, 1]) hall.add(new THREE.BoxGeometry(28, 9, 0.5, 90, 36, 1), 0xb8674a, { at: [s * bx, 4.3, 1], rot: [0, -s * Math.PI / 2, 0], finish: 'plaster', paint: brick });
    hall.add(bevelBox(30, 0.5, 0.7, 0.08), 0xf4e2c4, { at: [0, 4.7, bz + 0.1], finish: 'wood' });
    for (const s of [-1, 1]) hall.add(bevelBox(0.7, 0.5, 28, 0.08), 0xf4e2c4, { at: [s * (bx - 0.1), 4.7, 1], finish: 'wood' });
    for (const x of [-11, -6.6, -2.2, 2.2, 6.6, 11]) {
      hall.add(bevelBox(2.6, 3.2, 0.3, 0.05), 0xf4e2c4, { at: [x, 6.7, bz + 0.2], finish: 'plaster' });
      hall.add(new THREE.BoxGeometry(2.2, 2.8, 0.2), 0xffdf9e, { at: [x, 6.7, bz + 0.28], glow: 1.1, roughness: 0.2 });
      for (const k of [-0.37, 0.37]) hall.add(new THREE.BoxGeometry(0.08, 2.8, 0.24), 0xf4e2c4, { at: [x + k * 2, 6.7, bz + 0.3] });
      hall.add(new THREE.BoxGeometry(2.2, 0.08, 0.24), 0xf4e2c4, { at: [x, 6.7, bz + 0.3] });
    }
    // Bleachers: timber treads on steel.
    const fans: Placement[][] = [[], [], []];
    const shirts = [this.teamColors[0], this.teamColors[1]];
    for (let r = 0; r < 4; r++) {
      const y = 0.55 + r * 0.6;
      const z = -HALF_Z - 2 - r * 1.15;
      hall.add(bevelBox(18.4, 0.14, 0.72, 0.04), 0xc98a48, { at: [0, y, z], finish: 'wood', roughness: 0.35 });
      hall.add(new THREE.BoxGeometry(18.4, 0.1, 0.44), 0x3f4a6a, { at: [0, y - 0.32, z + 0.52], finish: 'metal' });
      hall.add(new THREE.BoxGeometry(18.3, y, 0.06), 0x28304a, { at: [0, y / 2 - 0.1, z - 0.3] });
      for (let i = 0; i < 17; i++) {
        const j = noise2(i * 3.7 + r * 11, r * 5.3 + 2);
        if (j < 0.2) continue;
        const x = -8.6 + i * 1.075 + (j - 0.5) * 0.35;
        const side = x < 0 ? 0 : 1;
        fans[(i * 5 + r * 3) % 3].push({ at: [x, y + 0.05, z + 0.05], scale: 0.9 + j * 0.25, turn: -x * 0.05, tint: (i + r) % 4 === 0 ? 0xf4ead8 : shirts[side] });
      }
    }
    for (const s of [-1, 1]) {
      strut(hall, [s * 9.3, 0.2, -HALF_Z - 1.7], [s * 9.3, 3.7, -HALF_Z - 5.7], 0.05, 0xd8dce8, { finish: 'metal' }, 10);
      for (let r = 0; r < 4; r++) strut(hall, [s * 9.3, 0.1 + r * 0.5, -HALF_Z - 2 - r * 1.15], [s * 9.3, 1.1 + r * 0.78, -HALF_Z - 2.4 - r * 1.15], 0.04, 0xd8dce8, { finish: 'metal' }, 8);
      // Benches, coolers and kit bags on the sidelines.
      for (const z of [-1.6, 2.4]) {
        hall.add(bevelBox(0.6, 0.1, 2.6, 0.04), 0xc98a48, { at: [s * (HALF_X + 2.2), 0.42, z], finish: 'wood' });
        for (const k of [-1, 1]) hall.add(bevelBox(0.5, 0.5, 0.1, 0.03, 1), 0x3f4a6a, { at: [s * (HALF_X + 2.2), 0.1, z + k * 1], finish: 'metal' });
      }
      const team = this.teamColors[s < 0 ? 0 : 1];
      hall.add(new THREE.CapsuleGeometry(0.28, 0.6, 8, 20), team, { at: [s * (HALF_X + 2.15), 0.72, -2.1], rot: [Math.PI / 2, 0, 0], finish: 'fabric' });
      hall.add(new THREE.TorusGeometry(0.2, 0.03, 8, 20, Math.PI), 0x26222f, { at: [s * (HALF_X + 2.15), 0.95, -2.1], rot: [0, Math.PI / 2, 0] });
      hall.add(bevelCylinder(0.32, 0.28, 0.75, 32), 0xff8a2a, { at: [s * (HALF_X + 2.2), 0.84, 2.9], roughness: 0.35 });
      hall.add(bevelCylinder(0.34, 0.34, 0.12, 32), 0xffffff, { at: [s * (HALF_X + 2.2), 1.24, 2.9] });
      for (let i = 0; i < 4; i++) hall.add(bevelCylinder(0.08, 0.07, 0.3, 16), i % 2 ? 0x59b8e8 : 0xf4f4fa, { at: [s * (HALF_X + 2.1), 0.62, 1.5 + i * 0.24], roughness: 0.15 });
    }
    // Scoreboard over the stands.
    hall.add(bevelBox(5.2, 1.7, 0.4, 0.08), 0x1c2036, { at: [0, 4.6, bz + 0.6], finish: 'metal', roughness: 0.5 });
    hall.add(bevelBox(5.5, 0.14, 0.5, 0.05), 0xffc53d, { at: [0, 5.5, bz + 0.6], finish: 'metal' });
    for (const t of [0, 1]) {
      for (let i = 0; i < HP * 2; i++) {
        const x = (t ? 1 : -1) * (0.6 + i * 0.52);
        hall.add(new THREE.TorusGeometry(0.21, 0.04, 8, 28), 0xb9bccb, { at: [x, 4.6, bz + 0.81], finish: 'metal' });
        const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.18, 24, 14).scale(1, 1, 0.5), new THREE.MeshBasicMaterial({ color: new THREE.Color(this.teamColors[t]).multiplyScalar(2.2) }));
        bulb.position.set(x, 4.6, bz + 0.82);
        this.bulbs[t].push(bulb);
        this.scene.add(bulb);
      }
    }
    for (const y of [4.4, 4.8]) hall.add(new THREE.BoxGeometry(0.14, 0.14, 0.05), 0xffc53d, { at: [0, y, bz + 0.83], glow: 2.4 });
    this.scene.add(hall.mesh());
    fans.forEach((list, k) => {
      const row = new THREE.Group();
      row.add(copies(inWind(fan(k, true), 0.045), list), copies(inWind(fan(k, false), 0.045), list.map((p) => ({ ...p, tint: undefined }))));
      this.crowd.push(row);
      this.scene.add(row);
    });

    for (const s of [-1, 1]) {
      const h = hoop();
      h.position.set(s * 12.4, 3.6, -1);
      h.rotation.y = -s * Math.PI / 2;
      this.scene.add(h);
      for (const x of [8.8, 11.7]) {
        const flag = clothBanner(1.5, 2.7, this.teamColors[s < 0 ? 0 : 1], 0xfff2e0, (m) => m.add(new THREE.TorusGeometry(0.36, 0.08, 10, 32), 0xfff2e0, { at: [0, -1.05, 0.07] }).add(bevelCylinder(0.2, 0.2, 0.06, 24), 0xffc53d, { at: [0, -1.05, 0.07], rot: [Math.PI / 2, 0, 0] }));
        flag.position.set(s * x, 4.4, bz + 0.75);
        this.scene.add(flag);
      }
    }
    const rack = new Model();
    for (const y of [0.3, 0.95]) for (const z of [-0.3, 0.3]) strut(rack, [-1.1, y, z], [1.1, y, z], 0.035, 0xd8dce8, { finish: 'metal' }, 8);
    for (const x of [-1.1, 1.1]) for (const z of [-0.3, 0.3]) strut(rack, [x, -0.1, z], [x, 1.2, z], 0.04, 0xd8dce8, { finish: 'metal' }, 8);
    const spare: Placement[] = [];
    const shelf = rack.mesh();
    shelf.position.set(-11, 0, -4.6);
    this.scene.add(shelf);
    for (let i = 0; i < 6; i++) spare.push({ at: [-11.8 + (i % 3) * 0.8, i < 3 ? 0.55 : 1.2, -4.6], turn: i, scale: 0.95 });
    spare.push({ at: [11.2, 0.16, -4.4] }, { at: [11.9, 0.16, -4.9], turn: 2 }, { at: [10.9, 0.16, 5], turn: 1 });
    this.scene.add(copies(gymBall(), spare));
    this.scene.add(
      lightShafts(0xffdf9e, [0, 9, -8.5], 8, [-6.6, -2.2, 2.2, 6.6].map((x) => ({ at: [x, 0, -2.6] as const, width: 2, power: 0.09 }))),
      motes({ count: 70, color: 0xffe8c0, size: 0.05, box: [12, 4, 8], at: [0, 4, -2], drift: [0.1, 0.05, 0], glow: 1, blink: 0.4 }),
      this.puffs.mesh,
      this.sparks.mesh,
    );
  }

  private addBall(at: THREE.Vector3): void {
    const mesh = gymBall();
    mesh.position.set(at.x, BALL_R, at.z);
    const shadow = softSpot(BALL_R * 1.25, 0x1a1026, 0.5);
    this.scene.add(mesh, shadow);
    this.balls.push({ mesh, shadow, vel: new THREE.Vector3(), state: 'free', team: -1, seen: new Set() });
  }

  private renderScore(): void {
    this.bulbs.forEach((row, t) => {
      const left = this.players.filter((p) => p.team === t).reduce((n, p) => n + this.dodgers.get(p)!.hp, 0);
      row.forEach((b, i) => (b.visible = i < left));
    });
    this.board.innerHTML = [0, 1]
      .map((t) => {
        const hearts = this.players
          .filter((p) => p.team === t)
          .map((p) => {
            const hp = this.dodgers.get(p)!.hp;
            return '♥'.repeat(hp) + '♡'.repeat(HP - hp);
          })
          .join(' ');
        return `<span style="color:${css(this.teamColors[t])}">${hearts}</span>`;
      })
      .join('');
  }

  private facing(p: MinigamePlayer): THREE.Vector3 {
    const r = p.character.rotation.y;
    return new THREE.Vector3(Math.sin(r), 0, Math.cos(r));
  }

  private opponents(p: MinigamePlayer): MinigamePlayer[] {
    return this.players.filter((o) => o.team !== p.team && o.alive);
  }

  /** Soft lock-on: the rival closest to where the thrower is facing. */
  private autoAim(p: MinigamePlayer): THREE.Vector3 {
    const fwd = this.facing(p);
    let best: THREE.Vector3 | null = null;
    let bestDot = Math.cos(THREE.MathUtils.degToRad(55));
    for (const o of this.opponents(p)) {
      const to = o.character.position.clone().sub(p.character.position).setY(0).normalize();
      const dot = to.dot(fwd);
      if (dot > bestDot) {
        bestDot = dot;
        best = to;
      }
    }
    return best ?? fwd;
  }

  private throwBall(p: MinigamePlayer, d: Dodger, dir: THREE.Vector3): void {
    const b = d.ball!;
    d.ball = null;
    d.throwCd = THROW_COOLDOWN;
    b.state = 'flying';
    b.team = p.team;
    b.vel.copy(dir).setY(0).normalize().multiplyScalar(THROW_SPEED);
    b.seen = new Set(this.opponents(p).filter(() => this.game.rng.next() < 0.5));
    p.character.pose = 'jump';
    face(p, dir, 1);
    this.game.audio.play('jump');
  }

  private startDash(d: Dodger, dir: THREE.Vector3): void {
    d.dash = DASH_TIME;
    d.dashCd = DASH_COOLDOWN;
    d.dashDir.copy(dir).setY(0).normalize();
    const who = this.players.find((p) => this.dodgers.get(p) === d)!.character.position;
    this.puffs.emit([who.x, 0.12, who.z], { count: 8, color: [0xfff2e0, 0xe8d4b8], size: 0.45, speed: 2, lift: 1, gravity: 0, life: 0.45 });
    this.game.audio.note('triangle', 'G5', 0.06, 0.18);
  }

  /** CPU: dodge throws it saw coming, fetch balls, then wind up and fire. */
  private cpu(p: MinigamePlayer, d: Dodger, dt: number): { move: THREE.Vector3; fire: THREE.Vector3 | null } {
    const pos = p.character.position;
    const sx = this.side(p);
    if (d.dashCd <= 0) {
      for (const b of this.balls) {
        if (b.state !== 'flying' || b.team === p.team || !b.seen.has(p)) continue;
        const rel = pos.clone().sub(b.mesh.position).setY(0);
        const along = rel.dot(b.vel) / THROW_SPEED;
        if (along < 0) continue;
        const miss = rel.addScaledVector(b.vel, -along / THROW_SPEED).length();
        if (along / THROW_SPEED < 0.32 && miss < PLAYER_R + BALL_R + 0.3) {
          const side = Math.abs(pos.z) > HALF_Z - 1.5 ? -Math.sign(pos.z) : pos.z >= b.mesh.position.z ? 1 : -1;
          this.startDash(d, new THREE.Vector3(0, 0, side));
          return { move: new THREE.Vector3(), fire: null };
        }
      }
    }
    if (d.ball) {
      d.cpuThrow -= dt;
      const targets = this.opponents(p);
      const target = targets.length ? targets[p.seat % targets.length] : null;
      const goal = new THREE.Vector3(sx * 2.2, 0, target ? target.character.position.z * 0.5 : 0);
      const move = goal.sub(pos).setY(0);
      move.multiplyScalar(move.length() > 0.3 ? 1 / move.length() : 0);
      if (target && d.cpuThrow <= 0 && d.throwCd <= 0) {
        const aim = target.character.position.clone();
        aim.z += (this.game.rng.next() * 2 - 1) * 1.6;
        return { move, fire: aim.sub(pos) };
      }
      return { move, fire: null };
    }
    // Nearest loose ball on our side that our teammate isn't already chasing.
    const mate = this.players.find((o) => o !== p && o.team === p.team && o.alive);
    let best: Ball | null = null;
    let bestD = Infinity;
    for (const b of this.balls) {
      if (b.state !== 'free' || b.mesh.position.x * sx < -0.6) continue;
      const dist = b.mesh.position.distanceTo(pos);
      const mateD = mate && !this.dodgers.get(mate)!.ball ? b.mesh.position.distanceTo(mate.character.position) : Infinity;
      if (mateD < dist - 0.5) continue;
      if (dist < bestD) {
        bestD = dist;
        best = b;
      }
    }
    d.cpuWanderT -= dt;
    if (d.cpuWanderT <= 0) {
      const rng = this.game.rng;
      d.cpuWanderT = rng.range(0.9, 1.8);
      d.cpuWander.set(sx * rng.range(3.5, 7), 0, rng.range(-HALF_Z + 1, HALF_Z - 1));
    }
    const goal = best ? best.mesh.position.clone() : d.cpuWander.clone();
    const move = goal.sub(pos).setY(0);
    const len = move.length();
    move.multiplyScalar(len > 0.25 ? 1 / len : 0);
    if (!best) move.multiplyScalar(0.6);
    return { move, fire: null };
  }

  play(dt: number): void {
    for (const p of this.players) {
      const d = this.dodgers.get(p)!;
      if (!p.alive) {
        fall(p, dt);
        continue;
      }
      d.dashCd = Math.max(0, d.dashCd - dt);
      d.throwCd = Math.max(0, d.throwCd - dt);
      d.invul = Math.max(0, d.invul - dt);
      const c = p.character;
      c.visible = d.invul <= 0 || Math.floor(d.invul * 12) % 2 === 0;

      let move: THREE.Vector3;
      let fire: THREE.Vector3 | null = null;
      if (p.controller) {
        move = stick(p);
        if (d.ball && d.throwCd <= 0 && p.controller.pressed('a')) fire = this.autoAim(p);
        if (d.dashCd <= 0 && d.dash <= 0 && p.controller.pressed('b')) this.startDash(d, move.lengthSq() > 0.04 ? move : this.facing(p));
      } else ({ move, fire } = this.cpu(p, d, dt));

      if (d.dash > 0) {
        d.dash -= dt;
        c.position.addScaledVector(d.dashDir, DASH_SPEED * dt);
        c.pose = 'jump';
      } else {
        c.position.addScaledVector(move, (d.ball ? HOLD_SPEED : SPEED) * dt);
        face(p, move, dt);
        if (d.throwCd < THROW_COOLDOWN - 0.2) moveAnim(p, move.length());
      }
      if (fire) this.throwBall(p, d, fire);
      // Stay on our own half.
      const sx = this.side(p);
      const lo = sx < 0 ? -HALF_X + PLAYER_R : PLAYER_R;
      const hi = sx < 0 ? -PLAYER_R : HALF_X - PLAYER_R;
      c.position.x = THREE.MathUtils.clamp(c.position.x, lo, hi);
      c.position.z = THREE.MathUtils.clamp(c.position.z, -HALF_Z + PLAYER_R, HALF_Z - PLAYER_R);
      if (!d.ball && d.throwCd <= 0) {
        for (const b of this.balls) {
          if (b.state !== 'free' || b.vel.length() > 4) continue;
          const dx = b.mesh.position.x - c.position.x;
          const dz = b.mesh.position.z - c.position.z;
          if (dx * dx + dz * dz > PICK_R * PICK_R) continue;
          b.state = 'held';
          b.vel.set(0, 0, 0);
          d.ball = b;
          d.cpuThrow = this.game.rng.range(0.7, 1.6);
          this.game.audio.play('select');
          break;
        }
      }
      if (d.ball) d.ball.mesh.position.copy(c.position).addScaledVector(this.facing(p), 0.5).setY(1.2);
    }
    // Teammates bump apart; rivals never meet.
    for (const team of [0, 1]) {
      const [a, b] = this.players.filter((p) => p.team === team && p.alive);
      if (!a || !b) continue;
      const pa = a.character.position;
      const pb = b.character.position;
      const gap = new THREE.Vector3(pb.x - pa.x, 0, pb.z - pa.z);
      const len = gap.length();
      if (len > 0 && len < PLAYER_R * 2) {
        gap.multiplyScalar((PLAYER_R * 2 - len) / len / 2);
        pa.sub(gap);
        pb.add(gap);
      }
    }

    for (const b of this.balls) this.updateBall(b, dt);
    this.renderScore();

    for (const team of [0, 1]) {
      if (!this.players.some((p) => p.team === team && p.alive)) {
        return this.finish(this.players.filter((p) => p.team !== team));
      }
    }
  }

  private updateBall(b: Ball, dt: number): void {
    const pos = b.mesh.position;
    if (b.state === 'flying') {
      pos.addScaledVector(b.vel, dt);
      pos.y = BALL_Y;
      // Side walls bank the throw; the end walls kill it.
      if (Math.abs(pos.z) > HALF_Z - BALL_R) {
        pos.z = Math.sign(pos.z) * (HALF_Z - BALL_R);
        b.vel.z = -b.vel.z;
      }
      if (Math.abs(pos.x) > HALF_X - BALL_R) {
        pos.x = Math.sign(pos.x) * (HALF_X - BALL_R);
        b.vel.set(-b.vel.x * 0.25, 0, b.vel.z * 0.25);
        b.state = 'free';
        this.game.audio.note('triangle', 'C3', 0.08, 0.25);
      }
      for (const o of this.players) {
        if (b.state !== 'flying' || o.team === b.team || !o.alive) continue;
        const d = this.dodgers.get(o)!;
        if (d.invul > 0 || d.dash > 0) continue;
        const c = o.character.position;
        if (Math.hypot(c.x - pos.x, c.z - pos.z) > PLAYER_R + BALL_R + 0.1) continue;
        this.hit(o, d, b);
      }
    } else if (b.state === 'free') {
      pos.addScaledVector(b.vel, dt);
      b.vel.multiplyScalar(Math.exp(-2.5 * dt));
      pos.y += (BALL_R - pos.y) * Math.min(1, dt * 10);
      for (const [axis, lim] of [['x', HALF_X], ['z', HALF_Z]] as const) {
        if (Math.abs(pos[axis]) > lim - BALL_R) {
          pos[axis] = Math.sign(pos[axis]) * (lim - BALL_R);
          b.vel[axis] = -b.vel[axis] * 0.5;
        }
      }
    }
    b.shadow.position.set(pos.x, 0.03, pos.z);
  }

  private hit(o: MinigamePlayer, d: Dodger, b: Ball): void {
    const push = b.vel.clone().normalize();
    d.hp--;
    d.invul = INVUL;
    b.state = 'free';
    b.vel.set(-b.vel.x * 0.2, 0, b.vel.z * 0.2 + (this.game.rng.next() - 0.5) * 3);
    this.game.audio.play('pop');
    this.sparks.emit([b.mesh.position.x, 1.1, b.mesh.position.z], { count: 18, color: [0xffe08a, 0xffffff, 0xff7a4a], size: 0.14, speed: 5, lift: 5, life: 0.5 });
    if (d.ball) {
      d.ball.state = 'free';
      d.ball.vel.copy(push).multiplyScalar(2);
      d.ball = null;
    }
    if (d.hp <= 0) {
      o.character.visible = true;
      knockOut(o, push.multiplyScalar(5));
      this.game.audio.play('boom');
    } else {
      o.character.setExpression('surprised');
      o.character.position.addScaledVector(push, 0.6);
    }
  }

  animate(dt: number): void {
    super.animate(dt);
    // The crowd sways on the scenery clock; it gets livelier once play starts.
    sceneryClock.value = this.t;
    this.puffs.update(dt);
    this.sparks.update(dt);
    this.crowd.forEach((c, i) => (c.position.y = Math.max(0, Math.sin(this.t * 6.5 + i * 2.1)) * 0.13));
    for (const b of this.balls) if (b.state !== 'held') b.mesh.rotation.x += b.vel.length() * dt * 2;
  }

  protected standing(p: MinigamePlayer): number | number[] {
    const hp = (team: number) => this.players.filter((q) => q.team === team).reduce((s, q) => s + this.dodgers.get(q)!.hp, 0);
    return [hp(p.team), this.dodgers.get(p)!.hp];
  }

  timeout(): number[] {
    const hp = [0, 1].map((t) => this.players.filter((p) => p.team === t).reduce((s, p) => s + this.dodgers.get(p)!.hp, 0));
    if (hp[0] === hp[1]) return [];
    const team = hp[0] > hp[1] ? 0 : 1;
    return this.players.filter((p) => p.team === team).map((p) => p.seat);
  }
}

export const dodgeDash: MinigameDef = {
  id: 'dodgedash',
  name: 'Dodge Dash',
  kind: '2v2',
  song: dodgeTheme,
  rules: 'Run over a ball to grab it and throw it at the other team. Dash to dodge! Two hits and you are out. Knock out both rivals to win.',
  controls: 'Stick: move · A: throw · B: dash',
  create: () => new DodgeDash(),
};
