import * as THREE from 'three';
import { sweepTheme } from '../audio/songs/minigameThemes';
import { cachedModel, Model } from '../render/model';
import { makeCloud } from '../render/props';
import { bevelBox, bevelCylinder } from '../render/refine';
import { face, fall, knockOut, moveAnim, ring, separate, stick } from './common';
import { copies, hex, lamp, Motes, painted, smooth, stage, type Spot } from './setdressing';
import { Minigame, type MinigameDef, type MinigamePlayer } from './types';

const RADIUS = 7;
const INNER = 1.4;
const SPEED = 4;
const JUMP_V = 8.5;
const GRAVITY = 26;
/** Feet above this clear the bar. */
const CLEAR = 0.6;
const BAR_Y = 0.35;
const SECOND_BAR_AT = 14;
/** Seconds the second hand takes to swing out before it moves. */
const UNFOLD = 1.2;

interface Bar {
  pivot: THREE.Group;
  angle: number;
  /** Signed angular speed multiplier. */
  dir: number;
  on: boolean;
}

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const TAU = Math.PI * 2;

const BRASS = 0xe0a63c;
const BRASS_DARK = 0xa8702a;
const NAVY = 0x24346e;
const gold = { metalness: 0.75, roughness: 0.24, glow: 0.05 } as const;

/** The enamel of the clock face: minute track, engine turning and a night-sky centre. */
function drawFace(g: CanvasRenderingContext2D): void {
  const disc = (r: number, c: string | CanvasGradient) => {
    g.fillStyle = c;
    g.beginPath();
    g.arc(0, 0, r, 0, TAU);
    g.fill();
  };
  const circle = (r: number, w: number, c: string) => {
    g.strokeStyle = c;
    g.lineWidth = w;
    g.beginPath();
    g.arc(0, 0, r, 0, TAU);
    g.stroke();
  };
  const brass = hex(0xd79a34);
  const navy = hex(NAVY);
  disc(RADIUS + 0.1, navy);
  const cream = g.createRadialGradient(0, 0, 2, 0, 0, 6.5);
  cream.addColorStop(0, '#e6d3ae');
  cream.addColorStop(0.7, '#f3e8cf');
  cream.addColorStop(1, '#e2cda4');
  disc(6.5, cream);
  // Engine-turned rosette on the open enamel.
  g.lineWidth = 0.018;
  g.strokeStyle = 'rgba(160,116,66,.28)';
  for (let i = 0; i < 72; i++) {
    const a = (i / 72) * TAU;
    g.beginPath();
    g.arc(Math.cos(a) * 1.9, Math.sin(a) * 1.9, 3.05, 0, TAU);
    g.stroke();
  }
  g.fillStyle = '#ecdcb8';
  g.beginPath();
  g.arc(0, 0, 6.5, 0, TAU);
  g.arc(0, 0, 5.05, 0, TAU, true);
  g.fill();
  for (const [r, w] of [[6.54, 0.09], [5.05, 0.09], [4.92, 0.03]]) circle(r, w, brass);
  for (let i = 0; i < 60; i++) {
    g.save();
    g.rotate((i / 60) * TAU);
    g.fillStyle = '#3a2f4a';
    if (i % 5) g.fillRect(6.12, -0.03, 0.3, 0.06);
    g.fillStyle = brass;
    g.beginPath();
    g.arc(6.78, 0, i % 5 ? 0.035 : 0, 0, TAU);
    g.fill();
    g.restore();
  }
  // Fleur pointers on the quarters.
  for (let i = 0; i < 4; i++) {
    g.save();
    g.rotate((i / 4) * TAU);
    g.fillStyle = '#2e7f86';
    g.beginPath();
    g.moveTo(2.7, 0);
    g.quadraticCurveTo(3.5, 0.1, 3.8, 0.36);
    g.quadraticCurveTo(4, 0.1, 4.8, 0);
    g.quadraticCurveTo(4, -0.1, 3.8, -0.36);
    g.quadraticCurveTo(3.5, -0.1, 2.7, 0);
    g.fill();
    g.restore();
  }
  const night = g.createRadialGradient(0, 0, 0.6, 0, 0, 2.6);
  night.addColorStop(0, '#3b4fa8');
  night.addColorStop(1, '#17224f');
  disc(2.55, night);
  circle(2.6, 0.12, brass);
  for (const [n, long, short, c] of [[24, 2.2, 1.1, '#2e7f86'], [12, 2.42, 1.0, '#eab650'], [12, 2.1, 0.95, '#f7e3ae']] as const) {
    g.fillStyle = c;
    g.beginPath();
    for (let i = 0; i < n * 2; i++) {
      const [a, r] = [(i / (n * 2)) * TAU, i % 2 ? short : long];
      g.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    g.fill();
  }
  g.fillStyle = '#fff3cf';
  for (let i = 0; i < 70; i++) {
    const [a, r] = [i * 2.4, 1.3 + ((i * 7) % 12) * 0.1];
    g.beginPath();
    g.arc(Math.cos(a) * r, Math.sin(a) * r, 0.012 + (i % 3) * 0.008, 0, TAU);
    g.fill();
  }
}

/** Brass bezel and hour markers around the clock face. */
function dial(): THREE.Mesh {
  return cachedModel('sl-dial', () => {
    const m = new Model();
    m.add(new THREE.CylinderGeometry(RADIUS - 0.02, RADIUS - 0.02, 0.6, 96, 1, true), NAVY, { at: [0, -0.31, 0] });
    // Twelve hour markers, flush brass lozenges with a gem at the quarters.
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * TAU;
      const at = (r: number): [number, number, number] => [Math.cos(a) * r, 0, Math.sin(a) * r];
      m.add(bevelBox(0.86, 0.05, i % 3 ? 0.17 : 0.34, 0.02, 2), BRASS, { at: at(5.75), rot: [0, -a, 0], ...gold });
      if (i % 3 === 0) m.add(new THREE.SphereGeometry(0.13, 20, 12), 0xe23b4e, { at: at(5.75), scale: [1.6, 0.35, 0.8], rot: [0, -a, 0], roughness: 0.08, glow: 0.35 });
      m.add(new THREE.SphereGeometry(0.09, 16, 10), 0xfff0c4, { at: at(6.8), scale: [1, 0.4, 1], ...gold });
    }
    // Rolled brass bezel.
    m.add(new THREE.TorusGeometry(RADIUS + 0.12, 0.2, 18, 128).rotateX(Math.PI / 2), BRASS, { at: [0, -0.1, 0], ...gold });
    m.add(new THREE.TorusGeometry(RADIUS + 0.42, 0.12, 14, 128).rotateX(Math.PI / 2), BRASS_DARK, { at: [0, -0.3, 0], ...gold });
    return m;
  });
}

/** A toothed wheel with spokes, lying flat. */
function gear(r: number, teeth: number, color: number): THREE.Mesh {
  return cachedModel(`sl-gear:${r}:${teeth}:${color}`, () => {
    const pts: THREE.Vector2[] = [];
    for (let i = 0; i < teeth; i++) {
      for (const [k, R] of [[0, r * 0.88], [0.18, r * 0.89], [0.3, r], [0.62, r], [0.74, r * 0.89]]) {
        const a = ((i + k) / teeth) * TAU;
        pts.push(new THREE.Vector2(Math.cos(a) * R, Math.sin(a) * R));
      }
    }
    const shape = new THREE.Shape(pts);
    for (let i = 0; i < 5; i++) {
      const [a, w] = [(i / 5) * TAU, TAU / 5 - 0.3];
      const hole = new THREE.Path();
      hole.absarc(0, 0, r * 0.72, a, a + w, false);
      hole.absarc(0, 0, r * 0.32, a + w - 0.12, a + 0.12, true);
      hole.closePath();
      shape.holes.push(hole);
    }
    const m = new Model();
    m.add(new THREE.ExtrudeGeometry(shape, { depth: 0.2, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 2, curveSegments: 12 }).rotateX(-Math.PI / 2), color, { metalness: 0.7, roughness: 0.34 });
    m.add(new THREE.CylinderGeometry(r * 0.16, r * 0.2, 0.42, 28), 0xf0c060, { at: [0, 0.16, 0], ...gold });
    m.add(new THREE.SphereGeometry(r * 0.09, 18, 12), 0xe23b4e, { at: [0, 0.38, 0], roughness: 0.1, glow: 0.3 });
    return m;
  });
}

/** One clock hand, pointing along +X: faceted steel with brass collars and a spear tip. */
function hand(color: number, trim: number): THREE.Mesh {
  return cachedModel(`sl-hand:${color}`, () => {
    const m = new Model();
    const len = RADIUS - 0.4;
    m.add(new THREE.CylinderGeometry(0.27, 0.27, len - 0.7, 6).rotateX(0).rotateZ(Math.PI / 2), color, { at: [len / 2 + 0.05, 0, 0], roughness: 0.22, metalness: 0.35 });
    for (let k = 0; k < 7; k++) {
      const x = 0.9 + k * 0.9;
      if (x > len - 0.2) break;
      m.add(bevelCylinder(0.31, 0.31, 0.14, 32, 0.04).rotateZ(Math.PI / 2), trim, { at: [x, 0, 0], ...gold });
      m.add(new THREE.SphereGeometry(0.07, 14, 10), k % 2 ? 0x7fe0ff : 0xffe08a, { at: [x + 0.45, 0.25, 0], scale: [1.8, 0.7, 1], glow: 0.9, roughness: 0.1 });
    }
    m.add(bevelCylinder(0.33, 0.27, 0.2, 32, 0.05).rotateZ(Math.PI / 2), trim, { at: [len - 0.28, 0, 0], ...gold });
    m.add(new THREE.ConeGeometry(0.31, 0.72, 6, 2).rotateZ(-Math.PI / 2), trim, { at: [len + 0.12, 0, 0], ...gold });
    return m;
  });
}

/** The spindle in the middle: turned brass, a glass dome and a glowing heart. */
function spindle(): THREE.Mesh {
  return cachedModel('sl-spindle', () => {
    const m = new Model();
    const lathe = [[0, 0], [0.84, 0], [0.86, 0.1], [0.76, 0.16], [0.66, 0.22], [0.62, 0.6], [0.7, 0.66], [0.7, 0.76], [0.6, 0.82], [0.52, 1.05], [0.58, 1.2], [0.72, 1.32], [0.72, 1.42], [0.6, 1.48], [0, 1.48]].map(([x, y]) => new THREE.Vector2(x, y));
    m.add(new THREE.LatheGeometry(lathe, 56), BRASS, gold);
    for (let i = 0; i < 12; i++) m.add(new THREE.CapsuleGeometry(0.045, 0.3, 4, 10), 0x24346e, { at: [Math.cos((i / 12) * TAU) * 0.65, 0.41, Math.sin((i / 12) * TAU) * 0.65], roughness: 0.2 });
    m.add(new THREE.SphereGeometry(0.56, 40, 22, 0, TAU, 0, Math.PI / 2), 0xe23b4e, { at: [0, 1.46, 0], roughness: 0.07, glow: 0.3, paint: (c, _x, y) => void c.lerp(new THREE.Color(0xffa050), smooth(y, 0.1, 0.56) * 0.6) });
    for (let i = 0; i < 6; i++) m.add(new THREE.TorusGeometry(0.575, 0.03, 8, 24, Math.PI / 2), BRASS, { at: [0, 1.46, 0], rot: [0, (i / 6) * TAU, 0], ...gold });
    m.add(new THREE.SphereGeometry(0.12, 18, 12), BRASS, { at: [0, 2.08, 0], ...gold });
    m.add(new THREE.ConeGeometry(0.05, 0.34, 14), BRASS, { at: [0, 2.3, 0], ...gold });
    return m;
  });
}

/** The square belfry roof around the dial, with parapets, lamps and corner spires. */
function belfry(): THREE.Mesh {
  return cachedModel('sl-belfry', () => {
    const m = new Model();
    const H = 9.2;
    const slab = new THREE.Shape([new THREE.Vector2(-H, -H), new THREE.Vector2(H, -H), new THREE.Vector2(H, H), new THREE.Vector2(-H, H)]);
    m.add(new THREE.ExtrudeGeometry(slab, { depth: 0.8, bevelEnabled: false }).rotateX(-Math.PI / 2), 0x6c6488, { at: [0, -1.75, 0], finish: 'stone' });
    for (let side = 0; side < 4; side++) {
      const a = (side * Math.PI) / 2;
      const put = (geo: THREE.BufferGeometry, x: number, y: number, z: number, color: number, o = {}) => m.add(geo, color, { at: [x * Math.cos(a) + z * Math.sin(a), y, -x * Math.sin(a) + z * Math.cos(a)], rot: [0, a, 0], finish: 'stone', ...o });
      // Coping stones, merlons, and the tower face below.
      for (let i = 0; i < 12; i++) put(bevelBox(1.5, 0.42, 0.9, 0.06, 2), (i - 5.5) * 1.53, -0.72, H, i % 2 ? 0xa79cb8 : 0x9489a8);
      for (let i = 0; i < 5; i++) put(bevelBox(1.25, 0.62, 0.62, 0.08, 2), (i - 2) * 3.2, -0.25, H, 0xb3a8c2);
      put(bevelBox(H * 2, 24, 0.5, 0.05, 1), 0, -13.2, H - 0.1, 0x7a6f96);
      for (const x of [-4.6, 0, 4.6]) {
        put(bevelBox(2.6, 0.4, 1.3, 0.08, 2), x, -2.2, H + 0.3, 0xa79cb8);
        put(new THREE.CylinderGeometry(0.9, 0.9, 0.2, 32).rotateX(Math.PI / 2), x, -4.4, H + 0.15, 0xffb95e, { finish: 'plain', glow: 1.1 });
        put(new THREE.TorusGeometry(0.95, 0.14, 12, 40), x, -4.4, H + 0.26, BRASS, { finish: 'plain', ...gold });
      }
      // Corner spire.
      put(bevelBox(1.9, 2.1, 1.9, 0.1, 2), H, -0.6, H, 0x8f84a6);
      put(bevelBox(2.2, 0.3, 2.2, 0.08, 2), H, 0.52, H, 0xb3a8c2);
      put(new THREE.ConeGeometry(1.35, 2.3, 4, 1).rotateY(Math.PI / 4), H, 1.8, H, 0x2f6f78, { finish: 'wood' });
      put(new THREE.SphereGeometry(0.2, 18, 12), H, 3.02, H, BRASS, { finish: 'plain', ...gold });
      put(new THREE.ConeGeometry(0.06, 0.6, 12), H, 3.4, H, BRASS, { finish: 'plain', ...gold });
      for (const [x, z] of [[-1, 0], [0, -1]]) put(bevelBox(x ? 0.08 : 0.7, 0.95, z ? 0.08 : 0.7, 0.03, 1), H + x * 0.95, -0.35, H + z * 0.95, 0xffc56a, { finish: 'plain', glow: 1.3 });
    }
    return m;
  });
}

/** A town house seen from above: steep tiled roof, chimney, lit windows. */
function townHouse(wall: number, roof: number): THREE.Mesh {
  return cachedModel(`sl-house:${wall}:${roof}`, () => {
    const m = new Model();
    m.add(new THREE.BoxGeometry(3, 5, 2.6).translate(0, 2.5, 0), wall, { finish: 'plaster' });
    const gable = new THREE.Shape([new THREE.Vector2(-1.65, 0), new THREE.Vector2(1.65, 0), new THREE.Vector2(0, 2)]);
    m.add(new THREE.ExtrudeGeometry(gable, { depth: 3.4, bevelEnabled: false }).translate(0, 0, -1.7).rotateY(Math.PI / 2), roof, { at: [0, 4.9, 0], finish: 'wood', grain: 'x' });
    m.add(new THREE.BoxGeometry(0.5, 1.5, 0.5), 0x8a5a50, { at: [0.8, 6.3, 0.5], finish: 'stone' });
    for (const z of [-1.32, 1.32]) for (const x of [-0.9, 0, 0.9]) for (const y of [1.3, 3.4]) if ((x * 10 + y * 7 + z * 3) % 3 > -1.4) m.add(new THREE.PlaneGeometry(0.5, 0.8), 0xffc060, { at: [x, y, z], rot: [0, z < 0 ? Math.PI : 0, 0], glow: 1.7 });
    return m;
  });
}

/**
 * The hands of a giant tower clock sweep its face. Press A to hop over them; get clipped and
 * you're sent flying. They speed up, and a second one joins. Last one standing wins.
 */
class SweepLeap extends Minigame {
  readonly timeLimit = 45;
  private bars: Bar[] = [];
  private speed = 1.5;
  private clock = 0;
  private gears: { mesh: THREE.Mesh; rate: number }[] = [];
  private clouds: { group: THREE.Group; x: number }[] = [];
  private motes!: Motes;

  protected setup(): void {
    this.buildTower();
    // Which gap the hands start in changes each round, so no seat is always swept last.
    const start = Math.PI / 4 + Math.floor(this.game.rng.next() * 4) * (Math.PI / 2);
    for (let i = 0; i < 2; i++) {
      const pivot = new THREE.Group();
      const bar = i ? hand(0xb8263c, 0xf4d27a) : hand(0x2b4fa8, BRASS);
      bar.position.set(0.4, BAR_Y, 0);
      pivot.add(bar);
      pivot.visible = i === 0;
      this.scene.add(pivot);
      // Start between the players, never on top of one.
      this.bars.push({ pivot, angle: start + i * Math.PI, dir: i ? -0.8 : 1, on: i === 0 });
    }

    ring(this.players, 4.2);
    for (const p of this.players) {
      p.data.vy = 0;
      p.data.react = 0.25;
      // Where on the face each CPU likes to stand.
      p.data.want = 4 + this.game.rng.next() * 0.6;
    }
    this.camera.position.set(0, 15, 14);
    this.camera.lookAt(0, 0, 0.5);
  }

  /** Top of the clock tower, high over town at dusk. */
  private buildTower(): void {
    const s = this.scene;
    stage(s, { sky: [0x3b4fa0, 0xffa67a], sun: 0xffd2b0, power: 3, from: [-10, 11, 5], fill: [0xa9b8ff, 0x8a5a70, 0.75], extent: 15, fog: [0xb98a9c, 34, 110] });
    s.add(painted('sl-face', new THREE.CircleGeometry(RADIUS, 128), [RADIUS * 2, RADIUS * 2], drawFace, { roughness: 0.32 }), dial(), belfry(), spindle());
    lamp(s, 0xff9a5a, 10, 6, [0, 2.6, 0]);
    // The works, turning in the open corners of the roof.
    for (const [x, z, r, teeth, color, dir] of [
      [-7.35, -7.1, 1.55, 18, BRASS, 1], [7.35, -7.1, 1.55, 18, BRASS, -1], [-7.35, 7.1, 1.55, 18, BRASS, -1], [7.35, 7.1, 1.55, 18, BRASS, 1],
      [-5.0, -7.75, 0.95, 11, 0xb86a3c, -1.64], [5.0, -7.75, 0.95, 11, 0xb86a3c, 1.64], [-5.0, 7.75, 0.95, 11, 0xb86a3c, 1.64], [5.0, 7.75, 0.95, 11, 0xb86a3c, -1.64],
    ]) {
      const g = gear(r, teeth, color);
      g.position.set(x, -0.85, z);
      s.add(g);
      this.gears.push({ mesh: g, rate: dir * 0.5 });
    }

    // The town far below: streets of lit houses thinning into the haze.
    const base = -27;
    const earth = new THREE.Mesh(new THREE.PlaneGeometry(320, 320).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x4a4668, roughness: 0.95 }));
    earth.position.set(0, base, -40);
    s.add(earth);
    const kinds = [townHouse(0xd8b49a, 0xa8433c), townHouse(0xc9c0d8, 0x3f5f8a), townHouse(0xe0c890, 0x7a4a6a), townHouse(0xb8a8b0, 0x2f7470)];
    const plots: Spot[][] = [[], [], [], []];
    for (let i = -11; i <= 11; i++) {
      for (let j = -13; j <= 4; j++) {
        if (i % 4 === 0 || (j + 40) % 5 === 0) continue;
        const k = ((i * 13 + j * 7) % 11 + 11) % 11;
        if (Math.abs(i) < 3 && j > -2) continue;
        plots[k % 4].push({ x: i * 4.4 + (k % 3) * 0.3, y: base, z: j * 4.4, s: 1 + (k % 5) * 0.14, ry: (k % 2) * (Math.PI / 2) });
      }
    }
    kinds.forEach((h, i) => s.add(copies(h, plots[i], false)));
    for (const [x, z, k] of [[-17, -16, 1], [16, -24, 1.2], [-13, 3, 0.8], [17, -5, 0.9], [-2, -32, 1.4], [-24, -34, 1.5], [28, -38, 1.6]]) {
      const c = makeCloud(k * 1.8);
      c.position.set(x, -13 - k * 2, z);
      this.clouds.push({ group: c, x });
      s.add(c);
    }
    this.motes = new Motes(9, 70, [11, 3, 9], [0, -0.5, 0], 0xffcf90, 0.1, 0.3);
    s.add(this.motes.points);
  }

  /** Seconds until a bar sweeps into this spot (ignores bars that are off). */
  private eta(pos: THREE.Vector3): number {
    const phi = Math.atan2(pos.z, pos.x);
    const r = Math.max(INNER, Math.hypot(pos.x, pos.z));
    const w = Math.asin(Math.min(1, 0.5 / r));
    let best = Infinity;
    for (const b of this.bars) {
      if (!b.on) continue;
      const ahead = b.dir > 0 ? phi - w - b.angle : b.angle - (phi + w);
      const gap = ((ahead % TAU) + TAU) % TAU;
      best = Math.min(best, gap / (this.speed * Math.abs(b.dir)));
    }
    return best;
  }

  /** CPUs hop at a reaction time drawn per jump; now and then they mistime it. */
  private cpu(p: MinigamePlayer): { move: THREE.Vector3; jump: boolean } {
    const pos = p.character.position;
    const r = Math.hypot(pos.x, pos.z);
    const want = p.data.want as number;
    const move = new THREE.Vector3(pos.x, 0, pos.z).normalize().multiplyScalar(THREE.MathUtils.clamp((want - r) * 0.4, -0.5, 0.5));
    const jump = (p.data.vy as number) === 0 && pos.y === 0 && this.eta(pos) < (p.data.react as number);
    if (jump) {
      const rng = this.game.rng;
      const flub = rng.next() < 0.04 + this.clock * 0.004;
      p.data.react = flub ? (rng.next() < 0.5 ? 0.02 : 0.75) : 0.1 + rng.next() * 0.2;
    }
    return { move, jump };
  }

  play(dt: number): void {
    this.clock += dt;
    this.speed = 1.5 + this.clock * 0.07;
    const prev = this.bars.map((b) => b.angle);
    for (const b of this.bars) {
      if (!b.on && b.dir < 0 && this.clock >= SECOND_BAR_AT - UNFOLD) {
        // The second hand swings out from the spindle before it starts sweeping.
        if (!b.pivot.visible) this.game.audio.play('select');
        b.pivot.visible = true;
        const k = Math.min(1, (this.clock - SECOND_BAR_AT + UNFOLD) / UNFOLD);
        b.pivot.scale.set(1 - (1 - k) ** 3, 1, 1);
        if (this.clock >= SECOND_BAR_AT) {
          b.on = true;
          b.pivot.scale.set(1, 1, 1);
          this.game.audio.play('boom');
        }
      }
      if (b.on) b.angle = wrap(b.angle + this.speed * b.dir * dt);
      b.pivot.rotation.y = -b.angle;
    }

    for (const p of this.alive) {
      const c = p.character;
      let move: THREE.Vector3;
      let jump: boolean;
      if (p.controller) {
        move = stick(p);
        jump = p.controller.pressed('a');
      } else {
        ({ move, jump } = this.cpu(p));
      }
      const grounded = c.position.y === 0;
      if (jump && grounded) {
        p.data.vy = JUMP_V;
        c.pose = 'jump';
        this.game.audio.play('jump');
      }
      c.position.addScaledVector(move, SPEED * dt);
      const r = Math.hypot(c.position.x, c.position.z);
      if (r > RADIUS - 0.5) c.position.multiplyScalar((RADIUS - 0.5) / r);
      if (r < INNER) c.position.multiplyScalar(INNER / Math.max(0.01, r));
      face(p, move, dt);
      if (!grounded || (p.data.vy as number) > 0) {
        p.data.vy = (p.data.vy as number) - GRAVITY * dt;
        c.position.y += (p.data.vy as number) * dt;
        if (c.position.y <= 0) {
          c.position.y = 0;
          p.data.vy = 0;
          c.land();
        }
      } else moveAnim(p, move.length());
    }
    separate(this.alive, 0.45);

    // Did a hand sweep through anyone with their feet down? Checked in substeps so fast hands can't skip over.
    for (const p of this.alive) {
      const c = p.character;
      if (c.position.y > CLEAR) continue;
      const phi = Math.atan2(c.position.z, c.position.x);
      const r = Math.hypot(c.position.x, c.position.z);
      const w = Math.asin(Math.min(1, 0.45 / r));
      this.bars.forEach((b, i) => {
        if (!b.on || !p.alive) return;
        const step = wrap(b.angle - prev[i]);
        for (let s = 1; s <= 4; s++) {
          if (Math.abs(wrap(phi - (prev[i] + (step * s) / 4))) < w) {
            const tangent = new THREE.Vector3(-Math.sin(phi), 0, Math.cos(phi)).multiplyScalar(Math.sign(b.dir) * 9);
            knockOut(p, tangent.add(new THREE.Vector3(Math.cos(phi), 0, Math.sin(phi)).multiplyScalar(3)));
            this.game.audio.play('boom');
            return;
          }
        }
      });
    }
    for (const p of this.alive) if (p.character.pose === 'jump' && p.character.position.y === 0) p.character.pose = 'idle';

    if (this.alive.length <= 1) this.finish(this.alive);
  }

  animate(dt: number): void {
    super.animate(dt);
    for (const g of this.gears) g.mesh.rotation.y = this.t * g.rate;
    for (const c of this.clouds) c.group.position.x = c.x + Math.sin(this.t * 0.05 + c.x) * 3;
    this.motes.update(this.t);
    for (const p of this.players) if (!p.alive) fall(p, dt);
  }

  timeout(): number[] {
    return this.alive.map((p) => p.seat);
  }
}

export const sweepLeap: MinigameDef = {
  id: 'sweepleap',
  name: 'Sweep Leap',
  kind: 'ffa',
  duel: true,
  song: sweepTheme,
  rules: 'The hands of the giant clock sweep around! Jump over them with A. They speed up, and a second hand joins in. Last one standing wins!',
  controls: 'Stick: move · A: jump',
  create: () => new SweepLeap(),
};
