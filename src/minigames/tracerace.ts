import * as THREE from 'three';
import { cachedModel, Model } from '../render/model';
import { css } from '../render/palette';
import { bevelBox, bevelCylinder } from '../render/refine';
import { ball, blend, overlap, ripple, type Sdf } from '../render/sculpt';
import { toon } from '../render/toon';
import { deepen, hex, lamp, Motes, painted, smooth, stage } from './setdressing';
import { Minigame, type MinigameDef, type MinigamePlayer } from './types';

const PEN_SPEED = 2.6;
const SAMPLES = 72;
/** How close the pen must pass to count a point on the outline as traced. */
const HIT = 0.32;
/** Beyond this distance from the outline the pen is off the line. */
const OFF = 0.45;
const BOARD = 2.6;
const TRAIL_MAX = 800;

type Shape = (t: number) => [number, number];

/** Outlines to trace, as closed parametric curves (t in 0..1). */
const SHAPES: Shape[] = [
  // Star
  (t) => {
    const a = t * Math.PI * 2 - Math.PI / 2;
    const r = 1.9 * (0.62 + 0.38 * Math.cos(5 * (a + Math.PI / 2)));
    return [Math.cos(a) * r, Math.sin(a) * r];
  },
  // Heart
  (t) => {
    const a = t * Math.PI * 2;
    const x = 16 * Math.sin(a) ** 3;
    const y = 13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a);
    return [x * 0.11, -y * 0.11 - 0.2];
  },
  // Flower
  (t) => {
    const a = t * Math.PI * 2;
    const r = 1.4 + 0.45 * Math.sin(4 * a);
    return [Math.cos(a) * r, Math.sin(a) * r];
  },
];

interface Desk {
  origin: THREE.Vector3;
  pen: THREE.Mesh;
  /** Ink dots laid down behind the pen. */
  trail: THREE.InstancedMesh;
  inked: number;
  last: THREE.Vector3 | null;
  hit: boolean[];
  off: number;
  done: boolean;
  /** How far off the line the pen has wandered, summed over time spent moving. */
  err: number;
  moving: number;
  /** When the player put the pen down; ties on score go to the quicker hand. */
  doneAt: number;
  /** Pen position relative to the desk center (x, z). */
  at: THREE.Vector2;
}

const INK = 0x2a2440;
const beadGeo = new THREE.SphereGeometry(1, 14, 6, 0, Math.PI * 2, 0, Math.PI / 2);
/** Flat-topped drop of paint, so a row of them reads as one stroke. */
const dropGeo = new THREE.LatheGeometry(Array.from({ length: 9 }, (_, i) => new THREE.Vector2(Math.sin((i / 8) * Math.PI * 0.5), 1 - Math.sin((i / 8) * Math.PI * 0.5) ** 8)).reverse(), 18);
const BRASS = 0xe0a63c;
const gold = { metalness: 0.75, roughness: 0.24, glow: 0.05 } as const;
/** Paint pot colors around the desk. */
const PAINTS = [0xd8402f, 0xf0a020, 0x2f9a58, 0x2f62c8, 0x8a3fb0, 0xe85a90, 0x20a0b0];

/** Drawing paper: ruled grid, deckled tint, a margin and pencilled construction lines. */
function drawPaper(g: CanvasRenderingContext2D, accent: number): void {
  const B = BOARD;
  const tint = g.createRadialGradient(0, 0, 0.6, 0, 0, B * 1.45);
  tint.addColorStop(0, '#f6ecd6');
  tint.addColorStop(1, '#e6d3ae');
  g.fillStyle = tint;
  g.fillRect(-B, -B, B * 2, B * 2);
  g.lineWidth = 0.008;
  for (let i = -10; i <= 10; i++) {
    g.strokeStyle = i % 5 ? 'rgba(60,110,170,.35)' : 'rgba(60,110,170,.7)';
    g.beginPath();
    g.moveTo(i * 0.25, -B);
    g.lineTo(i * 0.25, B);
    g.moveTo(-B, i * 0.25);
    g.lineTo(B, i * 0.25);
    g.stroke();
  }
  g.strokeStyle = hex(accent);
  g.lineWidth = 0.035;
  g.strokeRect(-B + 0.14, -B + 0.14, B * 2 - 0.28, B * 2 - 0.28);
  // Loose pencil: circles and a cross that hint at the figure's proportions.
  g.strokeStyle = 'rgba(70,60,80,.2)';
  g.lineWidth = 0.014;
  for (const r of [0.75, 1.42, 1.9]) {
    for (let k = 0; k < 2; k++) {
      g.beginPath();
      g.ellipse(k * 0.03, k * -0.02, r, r * (1 + k * 0.015), k * 0.5, 0, Math.PI * 2);
      g.stroke();
    }
  }
  g.beginPath();
  g.moveTo(-2.2, 0.02);
  g.lineTo(2.2, -0.02);
  g.moveTo(0.02, -2.2);
  g.lineTo(-0.02, 2.2);
  g.stroke();
  // Paint specks near the corners.
  g.fillStyle = hex(accent);
  for (let i = 0; i < 16; i++) {
    const a = i * 2.4;
    g.globalAlpha = 0.5;
    g.beginPath();
    g.arc(2 + Math.cos(a) * 0.05 * i * 0.55, 2.05 + Math.sin(a) * 0.04 * i * 0.5, 0.012 + (i % 4) * 0.011, 0, Math.PI * 2);
    g.fill();
  }
  g.globalAlpha = 1;
}

/** Everything that frames one sheet: a leather blotter with stitching, and brass corners. */
function blotter(accent: number): THREE.Mesh {
  return cachedModel(`tr-blotter:${accent}`, () => {
    const m = new Model();
    const B = BOARD;
    m.add(bevelBox(B * 2 + 0.62, 0.16, B * 2 + 0.62, 0.07, 3), accent, { at: [0, -0.13, 0], roughness: 0.62, finish: 'fabric' });
    m.add(bevelBox(B * 2, 0.06, B * 2, 0.015, 1), 0xe9dab8, { at: [0, -0.035, 0], roughness: 0.9 });
    const thread = new THREE.Color(accent).lerp(new THREE.Color(0xffffff), 0.65).getHex();
    for (let i = 0; i < 26; i++) {
      const k = -B - 0.05 + (i / 25) * (B * 2 + 0.1);
      for (const s of [-1, 1]) {
        m.add(new THREE.CapsuleGeometry(0.014, 0.09, 3, 6).rotateZ(Math.PI / 2), thread, { at: [k, -0.045, s * (B + 0.2)] });
        m.add(new THREE.CapsuleGeometry(0.014, 0.09, 3, 6).rotateX(Math.PI / 2), thread, { at: [s * (B + 0.2), -0.045, k] });
      }
    }
    const tri = new THREE.Shape([new THREE.Vector2(0, 0), new THREE.Vector2(0.62, 0), new THREE.Vector2(0, 0.62)]);
    const corner = new THREE.ExtrudeGeometry(tri, { depth: 0.03, bevelEnabled: true, bevelSize: 0.02, bevelThickness: 0.02, bevelSegments: 2 }).rotateX(-Math.PI / 2);
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2;
      const [x, z] = [-B - 0.24, B + 0.24];
      const at = (px: number, pz: number, y: number): [number, number, number] => [px * Math.cos(a) + pz * Math.sin(a), y, -px * Math.sin(a) + pz * Math.cos(a)];
      m.add(corner, BRASS, { at: at(x, z, 0), rot: [0, a, 0], ...gold });
      m.add(new THREE.SphereGeometry(0.05, 14, 9), 0xfff0c4, { at: at(x + 0.18, z - 0.18, 0.055), scale: [1, 0.5, 1], ...gold });
    }
    return m;
  });
}

/** Fat artist's pencil with its tip at (0, -0.3, 0), leaning away from the page. */
function pencil(accent: number): THREE.Mesh {
  return cachedModel(`tr-pencil:${accent}`, () => {
    const m = new Model();
    const rot: [number, number, number] = [0.35, 0, -0.42];
    const e = new THREE.Euler(...rot);
    const part = (geo: THREE.BufferGeometry, y: number, color: number, o = {}) => {
      const p = new THREE.Vector3(0, y, 0).applyEuler(e);
      m.add(geo, color, { at: [p.x, p.y - 0.3, p.z], rot, ...o });
    };
    part(new THREE.ConeGeometry(0.06, 0.17, 18, 2).rotateX(Math.PI), 0.085, accent, { roughness: 0.35 });
    part(new THREE.CylinderGeometry(0.17, 0.055, 0.36, 24, 3), 0.33, 0xe9c08a, { finish: 'wood' });
    part(new THREE.CylinderGeometry(0.17, 0.17, 1.5, 6), 1.25, accent, { roughness: 0.25 });
    part(new THREE.CylinderGeometry(0.175, 0.175, 0.07, 6), 1.72, 0xfff0d4);
    part(bevelCylinder(0.18, 0.18, 0.24, 28, 0.03), 2.1, BRASS, gold);
    for (const y of [2.05, 2.15]) part(new THREE.TorusGeometry(0.178, 0.018, 8, 28).rotateX(Math.PI / 2), y, 0xc98a2c, gold);
    part(new THREE.CapsuleGeometry(0.155, 0.12, 8, 22), 2.3, 0xe87a8a, { roughness: 0.8 });
    return m;
  });
}

/** Glass pot of paint with a dribble down the side and its lid leaning on it. */
function pot(color: number): THREE.Mesh {
  return cachedModel(`tr-pot:${color}`, () => {
    const m = new Model();
    const jar = [[0, 0], [0.6, 0], [0.7, 0.08], [0.72, 0.9], [0.62, 1.05], [0.62, 1.22], [0.66, 1.24], [0.66, 1.3], [0.56, 1.3], [0.54, 1.12]].map(([x, y]) => new THREE.Vector2(x, y));
    m.add(new THREE.LatheGeometry(jar, 44), color, { roughness: 0.08, paint: (c, _x, y) => void (y > 0.92 && c.lerp(new THREE.Color(0xe8f4f4), 0.75)) });
    m.add(new THREE.CircleGeometry(0.55, 40).rotateX(-Math.PI / 2), color, { at: [0, 1.14, 0], roughness: 0.12 });
    m.add(new THREE.TorusGeometry(0.64, 0.035, 10, 44).rotateX(Math.PI / 2), 0xe8f4f4, { at: [0, 1.28, 0], roughness: 0.1 });
    m.add(new THREE.CylinderGeometry(0.735, 0.735, 0.44, 44, 1, true), 0xf4e8cc, { at: [0, 0.48, 0], roughness: 0.9 });
    m.add(new THREE.CylinderGeometry(0.74, 0.74, 0.1, 44, 1, true), color, { at: [0, 0.48, 0], roughness: 0.8 });
    for (const [a, l] of [[0.6, 0.5], [0.95, 0.28], [2.2, 0.36]]) m.add(new THREE.CapsuleGeometry(0.06, l, 6, 14), color, { at: [Math.sin(a) * 0.71, 1.16 - l / 2, Math.cos(a) * 0.71], roughness: 0.1 });
    m.add(bevelCylinder(0.7, 0.7, 0.2, 44, 0.05), 0x3a3448, { at: [0.98, 0.55, 0.25], rot: [0, 0.3, -1.15], roughness: 0.35 });
    return m;
  });
}

/** Mug of brushes. */
function brushMug(): THREE.Mesh {
  return cachedModel('tr-mug', () => {
    const m = new Model();
    const mug = [[0, 0], [0.75, 0], [0.82, 0.08], [0.84, 1.6], [0.8, 1.66], [0.74, 1.6], [0.72, 0.4], [0, 0.4]].map(([x, y]) => new THREE.Vector2(x, y));
    const band = new THREE.Color(0xf2e4c8);
    m.add(new THREE.LatheGeometry(mug, 48, 0), 0x2f6f8a, { roughness: 0.2, paint: (c, _x, y) => void (y > 0.95 && c.copy(band)) });
    m.add(new THREE.TorusGeometry(0.42, 0.1, 14, 36, Math.PI).rotateZ(-Math.PI / 2), 0x2f6f8a, { at: [0.8, 0.8, 0], roughness: 0.2 });
    for (let i = 0; i < 7; i++) {
      const a = i * 0.9;
      const lean = 0.16 + (i % 3) * 0.06;
      const rot: [number, number, number] = [Math.sin(a) * lean, 0, -Math.cos(a) * lean];
      const e = new THREE.Euler(...rot);
      const len = 2.1 + (i % 3) * 0.35;
      const at = (y: number): [number, number, number] => {
        const p = new THREE.Vector3(0, y, 0).applyEuler(e);
        return [p.x + Math.cos(a) * 0.3, p.y + 0.5, p.z + Math.sin(a) * 0.3];
      };
      m.add(new THREE.CylinderGeometry(0.06, 0.045, len, 14), [0xb8432f, 0xe0a63c, 0x3a4f8a, 0x7a4a2c][i % 4], { at: at(len / 2), rot, roughness: 0.3 });
      m.add(new THREE.CylinderGeometry(0.085, 0.065, 0.32, 16), 0xd8dee8, { at: at(len + 0.12), rot, finish: 'metal' });
      const wet = new THREE.Color(PAINTS[i]);
      const tuft = new THREE.SphereGeometry(0.13, 18, 14);
      m.add(tuft, 0xc89a62, { at: at(len + 0.46), rot, scale: [0.8, 2, 0.8], finish: 'fur', paint: (c, _x, y) => void c.lerp(wet, smooth(y, -0.05, 0.02)) });
    }
    return m;
  });
}

/** Kidney palette with wet blobs of every color. */
function palette(): THREE.Mesh {
  return cachedModel('tr-palette', () => {
    const m = new Model();
    const s = new THREE.Shape();
    s.moveTo(-1.9, 0);
    s.bezierCurveTo(-1.9, 1.5, 0.4, 1.8, 1.5, 1.1);
    s.bezierCurveTo(2.3, 0.6, 2, -0.2, 1.3, -0.3);
    s.bezierCurveTo(0.7, -0.4, 0.9, -1, 0.2, -1.2);
    s.bezierCurveTo(-0.9, -1.5, -1.9, -1, -1.9, 0);
    const hole = new THREE.Path();
    hole.absellipse(0.15, -0.55, 0.26, 0.2, 0, Math.PI * 2, true);
    s.holes.push(hole);
    m.add(new THREE.ExtrudeGeometry(s, { depth: 0.08, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.04, bevelSegments: 3, curveSegments: 28 }).rotateX(-Math.PI / 2), 0xb87a44, { at: [0, 0.04, 0], finish: 'wood', grain: 'x' });
    PAINTS.forEach((c, i) => {
      const a = 2.9 - i * 0.42;
      const [x, z] = [Math.cos(a) * 1.35 - 0.05, -Math.sin(a) * 0.95 - 0.12];
      const blob: Sdf = overlap(0.04, ripple(blend(0.12, ball(0, 0.02, 0, 0.2), ball(0.14, 0.02, 0.06, 0.12), ball(-0.1, 0.02, -0.1, 0.11), ball(0.02, 0.17, 0.02, 0.06)), (px, py, pz) => Math.sin(Math.atan2(pz, px) * 3 + py * 26) * 0.012), (_x, y) => -y);
      m.sculpt(blob, c, { cell: 0.035, min: [-0.28, 0, -0.28], max: [0.32, 0.27, 0.28], at: [x, 0.16, z], roughness: 0.1 });
    });
    return m;
  });
}

/** Desk clutter: ruler, crayons, eraser, tape, ink bottle, sticky notes, shavings. */
function clutter(): THREE.Mesh {
  return cachedModel('tr-clutter', () => {
    const m = new Model();
    // Steel-edged boxwood ruler down the right side.
    const ruler = new THREE.Vector3(8.35, 0.02, 1.2);
    m.add(bevelBox(0.95, 0.14, 8.4, 0.03), 0xe8bf6a, { at: [ruler.x, 0.02, ruler.z], rot: [0, -0.06, 0], finish: 'wood', grain: 'z' });
    m.add(bevelBox(0.08, 0.16, 8.4, 0.02, 1), 0xd8dee8, { at: [ruler.x - 0.45, 0.02, ruler.z], rot: [0, -0.06, 0], finish: 'metal' });
    for (let i = 0; i <= 40; i++) {
      const l = i % 5 ? 0.18 : i % 10 ? 0.3 : 0.44;
      const z = -4 + i * 0.2;
      m.add(new THREE.BoxGeometry(l, 0.004, 0.025), INK, { at: [ruler.x - 0.38 + l / 2 - z * 0.06, 0.094, ruler.z + z], rot: [0, -0.06, 0] });
    }
    // Crayons.
    PAINTS.slice(0, 5).forEach((c, i) => {
      const [x, z, r] = [[-9.3, 4.6, 0.5], [-8.7, 5.5, 0.2], [-10.3, 4.9, 1.1], [9.9, 4.2, -0.6], [10.4, 5.2, -0.2]][i];
      const dir = (k: number): [number, number, number] => [x + Math.sin(r) * k, 0.06, z + Math.cos(r) * k];
      m.add(new THREE.CylinderGeometry(0.2, 0.2, 1.6, 24).rotateX(Math.PI / 2), c, { at: dir(0), rot: [0, r, 0], finish: 'fabric', paint: (k, _x, _y, pz) => void (Math.abs(Math.abs(pz) - 0.6) < 0.05 && k.setHex(INK)) });
      m.add(new THREE.CylinderGeometry(0.17, 0.17, 0.2, 24).rotateX(Math.PI / 2), c, { at: dir(0.88), rot: [0, r, 0], roughness: 0.5 });
      m.add(new THREE.CylinderGeometry(0.06, 0.15, 0.26, 20).rotateX(Math.PI / 2), c, { at: dir(1.1), rot: [0, r, 0], roughness: 0.5 });
    });
    // Two-tone eraser with crumbs.
    m.add(bevelBox(1.1, 0.42, 0.62, 0.1, 3), 0xe87a8a, { at: [-8.9, 0.1, -1.2], rot: [0, 0.5, 0], roughness: 0.85, paint: (c, x) => void (x > 0.1 && c.setHex(0x3f6fb8)) });
    for (let i = 0; i < 12; i++) m.add(new THREE.CapsuleGeometry(0.02, 0.06 + (i % 3) * 0.03, 3, 6), 0xd8707e, { at: [-8 + Math.cos(i * 2.4) * 0.07 * i, -0.17, -0.8 + Math.sin(i * 2.4) * 0.06 * i], rot: [Math.PI / 2, 0, i] });
    // Tape roll.
    m.add(new THREE.TorusGeometry(0.55, 0.16, 4, 48).rotateX(Math.PI / 2), 0xd9b066, { at: [-9.6, 0, 1.3], scale: [1, 1.6, 1], roughness: 0.25 });
    m.add(new THREE.CylinderGeometry(0.46, 0.46, 0.44, 40, 1, true), 0xb8926a, { at: [-9.6, 0, 1.3], roughness: 0.9 });
    // Ink bottle, cork and spill.
    m.add(bevelBox(0.95, 0.85, 0.95, 0.18, 4), 0x28357a, { at: [9.8, 0.25, -2.6], rot: [0, 0.4, 0], roughness: 0.06 });
    m.add(bevelCylinder(0.24, 0.28, 0.36, 28, 0.05), 0x28357a, { at: [9.8, 0.82, -2.6], roughness: 0.06 });
    m.add(bevelCylinder(0.22, 0.18, 0.3, 24, 0.04), 0xb98a5a, { at: [9.1, -0.02, -1.6], rot: [1.4, 0, 0.6], finish: 'earth' });
    const spill: Sdf = overlap(0.02, blend(0.25, ball(0, -0.32, 0, 0.5), ball(0.55, -0.24, 0.2, 0.34), ball(-0.35, -0.2, 0.4, 0.28), ball(0.2, -0.2, 0.6, 0.27)), (_x, y) => -0.02 - y);
    m.sculpt(spill, 0x1c2660, { cell: 0.06, min: [-0.7, -0.04, -0.5], max: [1, 0.2, 1], at: [10.3, -0.17, -1.4], roughness: 0.05 });
    // Curled sticky notes.
    [[-10.4, -3.2, 0.2, 0xf4d850], [-9.7, -3.7, -0.15, 0x7fd0c0], [11, 1.8, 0.3, 0xf49ab0]].forEach(([x, z, r, c]) => {
      const note = new THREE.PlaneGeometry(1.2, 1.2, 1, 10).rotateX(-Math.PI / 2);
      const pos = note.getAttribute('position');
      for (let i = 0; i < pos.count; i++) pos.setY(i, 0.3 * smooth(pos.getZ(i), -0.1, 0.6) ** 2);
      note.computeVertexNormals();
      m.add(note, c, { at: [x, -0.16, z], rot: [0, r, 0], roughness: 0.9 });
    });
    // Pencil shavings.
    for (let i = 0; i < 9; i++) {
      const a = i * 2.4;
      m.add(new THREE.TorusGeometry(0.16, 0.05, 4, 20, 4).scale(1, 1, 0.4), i % 2 ? 0xe9c08a : 0xd8402f, { at: [6.9 + Math.cos(a) * 0.08 * i, -0.08, -4.8 + Math.sin(a) * 0.09 * i], rot: [1.1 + i, i, 0], finish: 'wood' });
    }
    return m;
  });
}

/**
 * Everyone gets the same outline on their own desk and traces it with a pen.
 * Cover as much of the line as you can without wandering off; press A when
 * you're happy. Best score wins.
 */
class TraceRace extends Minigame {
  readonly timeLimit = 25;
  private desks = new Map<MinigamePlayer, Desk>();
  private outline: THREE.Vector2[] = [];
  private board!: HTMLDivElement;
  private motes!: Motes;

  protected setup(): void {
    this.buildStudio();
    const shape = this.game.rng.pick(SHAPES);
    for (let i = 0; i < SAMPLES; i++) {
      const [x, z] = shape(i / SAMPLES);
      this.outline.push(new THREE.Vector2(x, z));
    }
    const n = this.players.length;
    const cols = n <= 2 ? n : 2;
    this.players.forEach((p, i) => {
      const col = i % cols;
      const row = Math.floor(i / cols);
      const rows = Math.ceil(n / cols);
      const origin = new THREE.Vector3((col - (cols - 1) / 2) * 6.6, 0, (row - (rows - 1) / 2) * 6.2);
      this.desks.set(p, this.makeDesk(p, origin));
      p.character.position.copy(origin).add(new THREE.Vector3(-BOARD - 0.9, 0, 0.6));
      p.character.rotation.y = Math.PI / 2;
      p.character.scale.setScalar(0.8);
      p.data.path = 0;
      // CPU hands: steadier ones trace faster and wander off the line less.
      p.data.skill = 0.6 + this.game.rng.next() * 0.32;
    });
    // Pulled back a touch so the score strip under the clock clears the top desks.
    this.camera.position.set(0, 21.5, 11);
    this.camera.lookAt(0, 0, -1.7);
    this.board = document.createElement('div');
    this.board.className = 'mg-score panel';
    this.overlay.appendChild(this.board);
    this.renderScore();
  }

  /** An artist's desk by lamplight, with the players no taller than a paint pot. */
  private buildStudio(): void {
    const s = this.scene;
    stage(s, { sky: [0x7a90c8, 0xf0c8a0], clouds: 0, sun: 0xffe0b4, power: 3, from: [-8, 12, -3], fill: [0xcfe0ff, 0xb07850, 0.55], extent: 15 });
    // Walnut desktop, boards running left to right.
    const top = new Model();
    for (let i = 0; i < 12; i++) {
      const tone = 0.86 + ((i * 5) % 4) * 0.07;
      top.add(bevelBox(46, 0.5, 2.36, 0.03, 1), 0x7a4a30, { at: [((i * 3) % 5) - 2, -0.45, -15 + i * 2.38], finish: 'wood', grain: 'x', paint: (c) => void c.multiplyScalar(tone) });
    }
    s.add(top.mesh(), clutter());
    const place = (mesh: THREE.Mesh, x: number, z: number, ry = 0, k = 1) => {
      mesh.position.set(x, -0.18, z);
      mesh.rotation.y = ry;
      mesh.scale.setScalar(k);
      s.add(mesh);
    };
    PAINTS.forEach((c, i) => {
      if (i !== 3) place(pot(c), -7.6 + i * 2.35, -7.5 - (i % 2) * 0.6, i * 0.9, 0.92);
    });
    place(brushMug(), -10.4, -6.3, 0.6);
    place(brushMug(), 10.7, -5.4, 2.4);
    place(palette(), -9.9, 3, 0.7, 0.8);
    place(pot(PAINTS[6]), 10.6, 6, 0.4, 0.85);
    lamp(s, 0xffc890, 26, 16, [0, 6, -3]);
    this.motes = new Motes(12, 60, [11, 2.5, 7], [0, 0.4, 0], 0xffe8c0, 0.07, 0.12);
    s.add(this.motes.points);
  }

  private makeDesk(p: MinigamePlayer, origin: THREE.Vector3): Desk {
    const accent = deepen(p.character.def.colors.accent, 0.48);
    const mat = blotter(accent);
    mat.position.copy(origin);
    const paper = painted(`tr-paper:${accent}`, new THREE.PlaneGeometry(BOARD * 2, BOARD * 2), [BOARD * 2, BOARD * 2], (g) => drawPaper(g, accent), { roughness: 0.92 }, 1024);
    paper.position.copy(origin);
    this.scene.add(mat, paper);

    // Dotted outline to follow: beads of ink.
    const dots = new THREE.InstancedMesh(beadGeo, toon(INK, { roughness: 0.3 }), this.outline.length);
    const m4 = new THREE.Matrix4();
    this.outline.forEach((v, i) => dots.setMatrixAt(i, m4.makeScale(0.07, 0.035, 0.07).setPosition(origin.x + v.x, 0.004, origin.z + v.y)));
    dots.receiveShadow = true;
    this.scene.add(dots);

    const pen = pencil(accent);
    const start = this.outline[0];
    pen.position.set(origin.x + start.x, 0.35, origin.z + start.y);
    this.scene.add(pen);

    // Wet paint: overlapping domes that read as one glossy stroke.
    const trail = new THREE.InstancedMesh(dropGeo, toon(accent, { roughness: 0.2 }), TRAIL_MAX);
    trail.count = 0;
    trail.frustumCulled = false;
    trail.receiveShadow = true;
    this.scene.add(trail);
    return { origin, pen, trail, inked: 0, last: null, hit: this.outline.map(() => false), off: 0, err: 0, moving: 0, done: false, doneAt: Infinity, at: start.clone() };
  }

  /** Percent traced, minus penalties for time spent off the line and for a shaky hand. */
  private score(d: Desk): number {
    const covered = d.hit.filter(Boolean).length / SAMPLES;
    const shake = d.moving > 0 ? Math.max(0, d.err / d.moving - 0.07) * 70 : 0;
    return Math.max(0, Math.round(covered * 100 - d.off * 12 - shake));
  }

  private renderScore(): void {
    this.board.innerHTML = this.players
      .map((p) => {
        const d = this.desks.get(p)!;
        return `<span style="color:${css(p.character.def.colors.accent)};white-space:nowrap">${this.score(d)}%${d.done ? '&nbsp;✓' : ''}</span>`;
      })
      .join('');
  }

  /** CPUs walk the outline point by point, with a little wobble. */
  private cpuMove(p: MinigamePlayer, d: Desk): THREE.Vector2 {
    const idx = Math.floor(p.data.path as number) % SAMPLES;
    const target = this.outline[(idx + 1) % SAMPLES];
    const dir = target.clone().sub(d.at);
    if (dir.length() < 0.15) p.data.path = (p.data.path as number) + 1;
    const skill = p.data.skill as number;
    const wobble = (Math.sin(this.t * (3 + p.seat) + p.seat) + Math.sin(this.t * 7.3 + p.seat * 2) * 0.5) * (1 - skill) * 2.6;
    dir.normalize().rotateAround(new THREE.Vector2(), wobble);
    if ((p.data.path as number) >= SAMPLES + 1 && !d.done) {
      d.done = true;
      d.doneAt = this.t;
      this.game.audio.play('confirm');
    }
    return dir.multiplyScalar(skill);
  }

  play(dt: number): void {
    let changed = false;
    for (const p of this.players) {
      const d = this.desks.get(p)!;
      if (d.done) continue;
      let move: THREE.Vector2;
      if (p.controller) {
        move = new THREE.Vector2(p.controller.stickX, -p.controller.stickY);
        if (move.lengthSq() > 1) move.normalize();
        if (p.controller.pressed('a') && d.inked > 10) {
          d.done = true;
          d.doneAt = this.t;
          changed = true;
          this.game.audio.play('confirm');
        }
      } else {
        move = this.cpuMove(p, d);
        if (d.done) changed = true;
      }
      d.at.addScaledVector(move, PEN_SPEED * dt);
      d.at.clampScalar(-BOARD + 0.1, BOARD - 0.1);
      d.pen.position.set(d.origin.x + d.at.x, 0.35, d.origin.z + d.at.y);
      p.character.pose = move.lengthSq() > 0.01 ? 'wave' : 'idle';

      if (move.lengthSq() > 0.01) {
        let nearest = Infinity;
        this.outline.forEach((v, i) => {
          const dist = v.distanceTo(d.at);
          nearest = Math.min(nearest, dist);
          if (dist < HIT && !d.hit[i]) {
            d.hit[i] = true;
            changed = true;
          }
        });
        d.err += nearest * dt;
        d.moving += dt;
        if (nearest > OFF) {
          d.off += dt;
          changed = true;
        }
        const here = new THREE.Vector3(d.pen.position.x, 0.006, d.pen.position.z);
        if ((!d.last || d.last.distanceTo(here) > 0.1) && d.inked < TRAIL_MAX) {
          d.trail.setMatrixAt(d.inked++, new THREE.Matrix4().makeScale(0.115, 0.035, 0.115).setPosition(here));
          d.trail.count = d.inked;
          d.trail.instanceMatrix.needsUpdate = true;
          d.last = here;
        }
      }
    }
    if (changed) this.renderScore();
    if (this.players.every((p) => this.desks.get(p)!.done)) this.finish(this.best());
  }

  private best(): MinigamePlayer[] {
    const scores = this.players.map((p) => this.score(this.desks.get(p)!));
    const top = Math.max(...scores);
    if (top <= 0) return [];
    const best = this.players.filter((_, i) => scores[i] === top);
    const first = Math.min(...best.map((p) => this.desks.get(p)!.doneAt));
    return best.filter((p) => this.desks.get(p)!.doneAt === first);
  }

  animate(dt: number): void {
    super.animate(dt);
    this.motes.update(this.t);
    // Pencils lift off and stand proud once their owner is done.
    for (const d of this.desks.values()) if (d.done) d.pen.position.y += (0.9 - d.pen.position.y) * Math.min(1, dt * 6);
  }

  protected standing(p: MinigamePlayer): number | number[] {
    const d = this.desks.get(p)!;
    return [this.score(d), -d.doneAt];
  }

  timeout(): number[] {
    return this.best().map((p) => p.seat);
  }
}

export const traceRace: MinigameDef = {
  id: 'tracerace',
  name: 'Trace Race',
  kind: 'ffa',
  duel: true,
  rules: 'Trace the dotted shape with your pen. Cover the whole line but stay on it! Press A when you are done. Best score wins, and on a tie the quicker finish wins.',
  controls: 'Stick: move pen · A: done',
  create: () => new TraceRace(),
};
