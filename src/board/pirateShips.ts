import * as THREE from 'three';
import { Model } from '../render/model';
import { ball, blend, ellipsoid, limb } from '../render/sculpt';
import { toon } from '../render/toon';
import { glowSprite, Smoke } from './decor';
import { parrot, pirateNpc, type Npc } from './pirateFolk';
import { barrel, crate, coil } from './pirateCargo';
import { bead, boards, bx, chance, cloth, cyl, gold, GOLD, iron, IRON, lantern, Paint, prop, rod, ROPE, slack, solid, surface, tinted, Wood, wood, type P3 } from './pirateKit';

/** Everything that floats, or used to. Hulls are lofted from curves and planked strake by strake. */

interface HullSpec {
  len: number;
  /** Half width amidships. */
  beam: number;
  /** Depth of the keel below the waterline (y = 0). */
  keel: number;
  /** Height of the rail amidships, and how far it sweeps up at each end. */
  rail: number;
  bow: number;
  stern: number;
}

class Hull {
  constructor(readonly s: HullSpec) {}

  /** Half width at u (0 stern .. 1 bow). */
  half(u: number): number {
    const k = u * 2 - 1;
    return this.s.beam * (k > 0 ? Math.max(0.02, (1 - k ** 2.7) ** 0.7) : 1 - 0.3 * Math.abs(k) ** 2.4);
  }

  railY(u: number): number {
    const k = u * 2 - 1;
    return this.s.rail + (k > 0 ? this.s.bow : this.s.stern) * k * k;
  }

  /** Point on the skin; v runs -1 (port rail) .. 0 (keel) .. 1 (starboard rail). */
  at(u: number, v: number, out = 0): P3 {
    const { len, keel, rail } = this.s;
    const k = u * 2 - 1;
    const top = this.railY(u);
    const low = -keel + (k > 0.4 ? ((k - 0.4) / 0.6) ** 2.2 * (keel + rail * 0.85) : k < -0.7 ? ((-k - 0.7) / 0.3) ** 2 * keel * 0.7 : 0);
    const a = Math.min(1, Math.abs(v)) * Math.PI * 0.5;
    const y = top - (top - low) * Math.cos(a) ** 0.8;
    const z = Math.sign(v) * (this.half(u) * Math.sin(a) ** 0.62 * (1 - 0.1 * Math.abs(v) ** 5) + out);
    return [(u - 0.5) * len + Math.max(0, k) ** 3 * (y - rail * 0.3) * 0.35, y, z];
  }

  /** Lapped planking: `color` picks each strake's paint; `gap` can leave holes. */
  plank(m: Model, n: number, color: (i: number) => number, gap?: (i: number, side: number, u: number) => boolean): void {
    for (const side of [-1, 1]) {
      for (let i = 0; i < n; i++) {
        const [v0, v1] = [i / n, (i + 1) / n];
        const runs: [number, number][] = [];
        if (!gap) runs.push([0, 1]);
        else {
          let from = -1;
          for (let k = 0; k <= 26; k++) {
            const hole = k === 26 || gap(i, side, (k + 0.5) / 26);
            if (!hole && from < 0) from = k;
            if (hole && from >= 0) {
              runs.push([from / 26, k / 26]);
              from = -1;
            }
          }
        }
        runs.forEach(([a, b], r) => {
          const nu = Math.max(3, Math.round((b - a) * 34));
          // The lower edge of each strake stands proud of the one below.
          const geo = surface((u, v) => this.at(a + (b - a) * u, side * (v0 + (v1 - v0) * v), 0.045 * (1 - v)), nu, 2);
          m.add(geo, color(i), { ...wood, grain: 'x', paint: tinted(0.86 + chance(i * 3 + r, side + 5) * 0.26) });
        });
      }
    }
  }

  /** Flat floor `drop` below the rail between two stations. */
  deck(m: Model, drop: number, a = 0.015, b = 0.965, color: number = Wood.light): void {
    const geo = surface((u, v) => {
      const s = a + (b - a) * u;
      const y = this.railY(s) - drop;
      return [(s - 0.5) * this.s.len, y, -this.half(s) * 0.95 * (v * 2 - 1)];
    }, 30, 4);
    m.add(geo, color, { ...wood, grain: 'x' });
  }

  /** Rounded rail or rubbing strake along both sides. */
  trim(m: Model, v: number, r: number, color: number, o: object = {}): void {
    for (const side of [-1, 1]) {
      const pts = Array.from({ length: 25 }, (_, i) => new THREE.Vector3(...this.at(0.002 + (i / 24) * 0.994, side * v, r * 0.4)));
      m.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 40, r, 8), color, { ...wood, grain: 'x', ...o });
    }
  }

  transom(m: Model, color: number): void {
    const [, cy] = [0, (this.railY(0) - this.s.keel * 0.3) / 2];
    m.add(surface((u, v) => {
      const p = this.at(0, u * 2 - 1);
      return [p[0], cy + (p[1] - cy) * v, p[2] * v];
    }, 20, 4), color, { ...wood, grain: 'z' });
  }
}

/** Billowing square sail hung from a yard at (x, top), bellying toward +x. */
function squareSail(m: Model, x: number, top: number, w: number, h: number, stripes: number, belly = 0.7): void {
  const at = (u: number, v: number): P3 => [x + 0.08 + Math.sin(Math.PI * u) ** 0.8 * Math.sin(Math.PI * (0.1 + v * 0.8)) * belly, top - h * (1 - v) + Math.sin(Math.PI * u) * 0.12 * (1 - v) * h * 0.6, (u - 0.5) * w * (1.06 - v * 0.12)];
  const n = 7;
  // One panel per cloth, so the stripes have crisp, stitched seams.
  for (let i = 0; i < n; i++) m.add(surface((u, v) => at((i + u) / n, v), 4, 14), i % 2 ? stripes : Paint.canvas, { ...cloth, paint: (c, _x, y) => void c.multiplyScalar(0.86 + 0.14 * THREE.MathUtils.smoothstep(y, top - h, top)) });
  const yard = w * 0.56;
  m.add(new THREE.CapsuleGeometry(0.075, yard * 2, 4, 10), Wood.dark, { ...wood, at: [x, top + 0.04, 0], rot: [Math.PI / 2, 0, 0] });
  for (let i = 0; i < 9; i++) m.add(new THREE.TorusGeometry(0.09, 0.018, 4, 10), ROPE, { ...cloth, at: [x, top + 0.02, (i / 8 - 0.5) * w * 0.92] });
  // Foot ropes to the corners.
  for (const s of [-1, 1]) slack(m, at(s < 0 ? 0 : 1, 0), [x - 0.4, top - h - 0.7, s * w * 0.4], 0.05, 0.014);
}

/** Rope ladder from the rail up to a mast. */
function shrouds(m: Model, mastX: number, mastY: number, railX: number, railY: number, z: number): void {
  for (const s of [-1, 1]) {
    const foot = (i: number): P3 => [railX + (i - 1.5) * 0.3, railY, s * z];
    const head: P3 = [mastX, mastY, s * 0.1];
    for (let i = 0; i < 4; i++) rod(m, foot(i), head, 0.016, ROPE, { seg: 4 });
    for (let k = 1; k < 9; k++) {
      const t = k / 10;
      const mix = (a: P3): P3 => [a[0] + (head[0] - a[0]) * t, a[1] + (head[1] - a[1]) * t, a[2] + (head[2] - a[2]) * t];
      rod(m, mix(foot(0)), mix(foot(3)), 0.011, ROPE, { seg: 4 });
    }
  }
}

let flagTex: THREE.CanvasTexture | null = null;

/** The cove's own colors: a winking skull over crossed oars. */
function flagTexture(): THREE.CanvasTexture {
  if (flagTex) return flagTex;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 176;
  const g = c.getContext('2d')!;
  g.fillStyle = '#1d1a2b';
  g.fillRect(0, 0, 256, 176);
  g.fillStyle = '#c22b36';
  g.fillRect(0, 0, 256, 12);
  g.fillRect(0, 164, 256, 12);
  g.strokeStyle = '#d9a24a';
  g.lineCap = 'round';
  for (const s of [-1, 1]) {
    g.lineWidth = 9;
    g.beginPath();
    g.moveTo(128 - s * 74, 40);
    g.lineTo(128 + s * 66, 138);
    g.stroke();
    g.lineWidth = 24;
    g.beginPath();
    g.moveTo(128 + s * 58, 132);
    g.lineTo(128 + s * 76, 145);
    g.stroke();
  }
  g.fillStyle = '#fbf0d8';
  g.beginPath();
  g.ellipse(128, 76, 45, 41, 0, 0, Math.PI * 2);
  g.fill();
  g.beginPath();
  g.roundRect(101, 98, 54, 34, 9);
  g.fill();
  g.fillStyle = '#1d1a2b';
  g.beginPath();
  g.ellipse(110, 78, 12, 14, 0, 0, Math.PI * 2);
  g.fill();
  g.beginPath();
  g.moveTo(128, 90);
  g.lineTo(121, 102);
  g.lineTo(135, 102);
  g.fill();
  g.strokeStyle = '#1d1a2b';
  g.lineWidth = 7;
  g.beginPath();
  g.arc(147, 86, 12, Math.PI * 1.1, Math.PI * 1.95);
  g.stroke();
  g.lineWidth = 4;
  for (const x of [115, 128, 141]) {
    g.beginPath();
    g.moveTo(x, 114);
    g.lineTo(x, 130);
    g.stroke();
  }
  flagTex = new THREE.CanvasTexture(c);
  flagTex.colorSpace = THREE.SRGBColorSpace;
  flagTex.anisotropy = 4;
  return flagTex;
}

/** A waving flag flying toward +x; the board animates its vertices. */
export function flag(w: number, h: number): THREE.Mesh {
  const geo = new THREE.PlaneGeometry(w, h, 14, 3).translate(w / 2, 0, 0);
  const mat = toon(0xffffff, { map: flagTexture(), finish: 'fabric' });
  mat.side = THREE.DoubleSide;
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = true;
  return mesh;
}

export interface Ship {
  group: THREE.Group;
  wheel: THREE.Object3D;
  smoke: Smoke;
  flags: THREE.Mesh[];
  parrot: THREE.Object3D;
  crew: Npc[];
  lanterns: THREE.Sprite[];
}

/** The Second Helping: a three-masted galleon under full sail, golden gull at the prow. */
export function ship(): Ship {
  const root = new THREE.Group();
  const hull = new Hull({ len: 9.6, beam: 1.62, keel: 0.9, rail: 1.45, bow: 0.75, stern: 0.65 });
  const m = new Model();
  hull.plank(m, 11, (i) => (i < 5 ? 0x4a2818 : i === 7 ? Paint.teal : i === 8 ? Paint.cream : i === 10 ? Paint.crimson : Wood.hull));
  hull.transom(m, Wood.hull);
  hull.deck(m, 0.36);
  hull.trim(m, 1, 0.07, GOLD, { finish: 'plain', ...gold });
  hull.trim(m, 0.62, 0.05, Wood.dark);
  hull.trim(m, 0.82, 0.035, GOLD, { finish: 'plain', ...gold });
  // Stem post and carved beak.
  const stem = Array.from({ length: 9 }, (_, i) => new THREE.Vector3(...hull.at(1, (1 - i / 8) * 0.98)));
  m.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(stem), 20, 0.1, 8), Wood.dark, wood);

  // Quarterdeck and great cabin.
  const Q = 0.29;
  const qy = (u: number) => hull.railY(u) + 0.62;
  for (const side of [-1, 1]) {
    m.add(surface((u, v) => {
      const s = 0.003 + u * Q;
      return [(s - 0.5) * 9.6, hull.railY(s) - 0.1 + v * 0.78, side * hull.half(s) * (0.93 - v * 0.05)];
    }, 10, 3), Wood.warm, { ...wood, grain: 'x' });
    // Lit gallery windows in gilt frames.
    for (let i = 0; i < 3; i++) {
      const s = 0.06 + i * 0.075;
      const p: P3 = [(s - 0.5) * 9.6, hull.railY(s) + 0.24, side * (hull.half(s) * 0.915)];
      m.add(bx(0.4, 0.4, 0.07, 0.02), GOLD, { ...gold, at: p });
      m.add(bx(0.29, 0.29, 0.1, 0.02), 0xffb14a, { at: p, glow: 1.3 });
      m.add(bx(0.03, 0.3, 0.12, 0.006), Wood.dark, { at: p });
      m.add(bx(0.3, 0.03, 0.12, 0.006), Wood.dark, { at: p });
    }
  }
  m.add(surface((u, v) => {
    const s = 0.002 + u * (Q + 0.012);
    return [(s - 0.5) * 9.6, qy(s), -hull.half(s) * 0.9 * (v * 2 - 1)];
  }, 10, 4), Wood.light, { ...wood, grain: 'x' });
  const fx = (Q - 0.5) * 9.6;
  boards(m, [fx, hull.railY(Q) + 0.15, 0], hull.half(Q) * 1.78, 0.92, Wood.warm, { rot: [0, Math.PI / 2, 0], n: 13 });
  boards(m, [fx + 0.06, hull.railY(Q) + 0.08, 0], 0.62, 0.8, Paint.teal, { rot: [0, Math.PI / 2, 0], n: 4 });
  m.add(new THREE.SphereGeometry(0.05, 12, 8), GOLD, { ...gold, at: [fx + 0.13, hull.railY(Q) + 0.08, 0.2] });
  // Stern gallery: windows across the transom and a carved crest.
  for (let i = -2; i <= 2; i++) {
    const p: P3 = [-4.82, hull.railY(0) + 0.2, i * 0.4];
    m.add(bx(0.08, 0.5, 0.34, 0.02), GOLD, { ...gold, at: p });
    m.add(bx(0.11, 0.38, 0.23, 0.02), 0xffb14a, { at: p, glow: 1.3 });
  }
  m.add(surface((u, v) => [-4.8, hull.railY(0) - 0.12 + v * 0.76, (u * 2 - 1) * hull.half(0) * 0.92], 6, 2), Wood.warm, { ...wood, grain: 'z' });
  // Rails round the quarterdeck and forward of it.
  for (const side of [-1, 1]) {
    let last: P3 | null = null;
    for (let i = 0; i <= 7; i++) {
      const s = 0.01 + (i / 7) * Q;
      const p: P3 = [(s - 0.5) * 9.6, qy(s), side * hull.half(s) * 0.88];
      const top: P3 = [p[0], p[1] + 0.36, p[2]];
      rod(m, p, top, 0.035, GOLD, { seg: 6, r2: 0.028, finish: 'plain' });
      if (last) rod(m, last, top, 0.045, Paint.crimson, { finish: 'wood' });
      last = top;
    }
    for (let i = 0; i < 6; i++) m.add(bx(0.24, 0.08, 0.5, 0.02), Wood.mid, { ...wood, at: [fx + 0.18 + i * 0.13, qy(Q) - 0.1 - i * 0.145, side * 0.95] });
  }
  for (let i = -5; i <= 5; i++) if (Math.abs(i) > 3 || Math.abs(i) < 2) rod(m, [fx, qy(Q), i * 0.22], [fx, qy(Q) + 0.36, i * 0.22], 0.03, GOLD, { finish: 'plain' });
  rod(m, [fx, qy(Q) + 0.36, -1.2], [fx, qy(Q) + 0.36, 1.2], 0.045, Paint.crimson, { finish: 'wood' });

  // Guns run out through lidded ports.
  for (const x of [-1.5, -0.4, 0.7, 1.8]) {
    for (const side of [-1, 1]) {
      const u = x / 9.6 + 0.5;
      const z = side * (hull.half(u) * 0.99);
      m.add(bx(0.42, 0.4, 0.1, 0.03), Wood.dark, { ...wood, at: [x, 0.78, z] });
      m.add(bx(0.4, 0.06, 0.36, 0.02), Paint.crimson, { ...wood, at: [x, 1.05, z + side * 0.16], rot: [side * 0.5, 0, 0] });
      m.add(cyl(0.105, 0.14, 0.62, 16), IRON, { ...iron, at: [x, 0.78, z + side * 0.2], rot: [side * Math.PI / 2, 0, 0] });
      m.add(new THREE.TorusGeometry(0.105, 0.032, 8, 16), IRON, { ...iron, at: [x, 0.78, z + side * 0.5] });
      m.add(new THREE.CircleGeometry(0.075, 14), 0x08070a, { at: [x, 0.78, z + side * 0.52], rot: [0, side > 0 ? 0 : Math.PI, 0] });
    }
  }

  // Deck furniture: gratings, capstan, cargo, coils.
  const dy = (x: number) => hull.railY(x / 9.6 + 0.5) - 0.36;
  for (const x of [-0.75, 1.9]) {
    m.add(bx(1, 0.14, 0.95), Wood.dark, { ...wood, at: [x, dy(x) + 0.07, 0] });
    for (let i = -3; i <= 3; i++) {
      m.add(bx(0.9, 0.04, 0.05, 0.008), Wood.mid, { ...wood, at: [x, dy(x) + 0.16, i * 0.12] });
      m.add(bx(0.05, 0.04, 0.84, 0.008), Wood.warm, { ...wood, at: [x + i * 0.13, dy(x) + 0.175, 0] });
    }
  }
  m.add(cyl(0.2, 0.28, 0.42, 16), Wood.warm, { ...wood, at: [3.35, dy(3.3) + 0.21, 0] });
  m.add(cyl(0.3, 0.3, 0.12, 16), Wood.dark, { ...wood, at: [3.35, dy(3.3) + 0.46, 0] });
  for (let i = 0; i < 3; i++) m.add(bx(1.1, 0.06, 0.06), Wood.light, { ...wood, at: [3.35, dy(3.3) + 0.47, 0], rot: [0, (i * Math.PI) / 3, 0] });

  // Three masts with tops, yards and shrouds.
  const mast = (x: number, h: number, r: number) => {
    const y0 = dy(x);
    m.add(cyl(r * 0.5, r, h, 14), Wood.dark, { ...wood, at: [x, y0 + h / 2, 0] });
    for (let i = 1; i < 5; i++) m.add(new THREE.TorusGeometry(r * (1 - i * 0.1), 0.02, 6, 16), i % 2 ? ROPE : IRON, { ...cloth, at: [x, y0 + h * i * 0.17, 0], rot: [Math.PI / 2, 0, 0] });
    m.add(new THREE.SphereGeometry(0.1, 14, 10), GOLD, { ...gold, at: [x, y0 + h + 0.05, 0] });
    return y0;
  };
  const y1 = mast(0.55, 6.2, 0.17);
  const y2 = mast(2.75, 5.3, 0.15);
  const y3 = mast(-2.55, 4.6, 0.13);
  squareSail(m, 0.6, y1 + 3.55, 3.7, 2.05, Paint.crimson, 0.85);
  squareSail(m, 0.6, y1 + 5.35, 2.7, 1.45, Paint.crimson, 0.6);
  squareSail(m, 2.8, y2 + 3.05, 3.1, 1.7, Paint.crimson, 0.7);
  squareSail(m, 2.8, y2 + 4.55, 2.2, 1.2, Paint.crimson, 0.5);
  // Slanted lateen on the mizzen, triangular jibs on the bowsprit.
  const tri = (a: P3, b: P3, c: P3, belly: number, color: number, bands = 0) =>
    m.add(surface((u, v) => {
      const k = 1 - v;
      const bow = Math.sin(Math.PI * u) * Math.sin(Math.PI * Math.min(1, v * 0.85 + 0.1)) * belly;
      return [a[0] * v + (b[0] * (1 - u) + c[0] * u) * k, a[1] * v + (b[1] * (1 - u) + c[1] * u) * k, a[2] * v + (b[2] * (1 - u) + c[2] * u) * k + bow];
    }, 10, 10), color, { ...cloth, paint: bands ? (col, _x, y) => void (Math.floor(y * bands) % 2 === 0 && col.setHex(Paint.crimson)) : undefined });
  tri([-1.5, y3 + 1.35, 0], [-3.7, y3 + 4.4, 0], [-4.15, y3 + 1.75, 0], 0.4, Paint.canvas, 1.7);
  rod(m, [-1.3, y3 + 1.1, 0.02], [-3.85, y3 + 4.65, 0.02], 0.06, Wood.dark, { finish: 'wood', seg: 10 });
  const tip: P3 = [7.05, 3.15, 0];
  rod(m, [4.05, 1.85, 0], tip, 0.11, Wood.dark, { finish: 'wood', seg: 12, r2: 0.05 });
  tri([2.85, y2 + 4.5, 0], [4.7, 2.5, 0.05], [6.8, 3.15, 0], 0.4, Paint.canvas);
  tri([2.85, y2 + 3.3, 0], [3.75, 2.35, 0.05], [5.5, 2.75, 0], 0.32, 0xe8cf9f);
  shrouds(m, 0.55, y1 + 4, 0.2, hull.railY(0.52), hull.half(0.52));
  shrouds(m, 2.75, y2 + 3.4, 2.45, hull.railY(0.76), hull.half(0.76));
  shrouds(m, -2.55, y3 + 3, -2.85, qy(0.2) + 0.36, hull.half(0.2) * 0.88);
  for (const [a, b] of [[[0.55, y1 + 6, 0], [2.75, y2 + 5.1, 0]], [[2.75, y2 + 5.1, 0], tip], [[0.55, y1 + 6, 0], [-2.55, y3 + 4.4, 0]], [[-2.55, y3 + 4.4, 0], [-4.7, qy(0) + 0.4, 0]]] as [P3, P3][]) slack(m, a, b, 0.12, 0.016);
  // Crow's nest.
  m.add(cyl(0.52, 0.34, 0.08, 18), Wood.dark, { ...wood, at: [0.55, y1 + 5.65, 0] });
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    m.add(bx(0.05, 0.42, 0.22, 0.012), Wood.warm, { ...wood, at: [0.55 + Math.cos(a) * 0.48, y1 + 5.85, Math.sin(a) * 0.48], rot: [0, -a, 0] });
  }
  m.add(new THREE.TorusGeometry(0.5, 0.035, 8, 24), GOLD, { ...gold, at: [0.55, y1 + 6.07, 0], rot: [Math.PI / 2, 0, 0] });

  // Figurehead: a golden gull, wings swept back along the beak.
  m.sculpt(
    blend(0.1, ellipsoid([5.35, 1.75, 0], [0.42, 0.24, 0.22]), limb([5.6, 1.9, 0], [5.85, 2.2, 0], 0.13, 0.12), ball(5.92, 2.3, 0, 0.15), limb([6.02, 2.28, 0], [6.25, 2.2, 0], 0.06, 0.015),
      ...[-1, 1].flatMap((s) => [limb([5.35, 1.86, s * 0.18], [4.9, 2.2, s * 0.42], 0.12, 0.08), limb([4.9, 2.2, s * 0.42], [4.35, 2.42, s * 0.4], 0.09, 0.03), limb([5.2, 1.82, s * 0.2], [4.55, 2.02, s * 0.46], 0.09, 0.03)])),
    GOLD, { cell: 0.05, min: [4.2, 1.4, -0.6], max: [6.35, 2.55, 0.6], ...gold });
  for (const s of [-1, 1]) m.add(bead(0.035), 0x14101a, { at: [5.98, 2.34, s * 0.12], roughness: 0.1 });

  // Lanterns on the taffrail.
  const lanterns: THREE.Sprite[] = [];
  for (const z of [-0.85, 0, 0.85]) {
    const at: P3 = [-4.78, qy(0) + 0.75, z];
    rod(m, [-4.7, qy(0), z], [-4.78, qy(0) + 0.6, z], 0.03, GOLD, { finish: 'plain' });
    lantern(m, at, 1.25);
    const g = glowSprite(0xffa84a, 1.2, 0.5);
    g.position.set(...at);
    lanterns.push(g);
  }
  root.add(solid(m, true), ...lanterns);

  // Wheel, pennants, crew.
  const wheel = prop('wheel', () => {
    const w = new Model();
    w.add(new THREE.TorusGeometry(0.33, 0.045, 10, 28), Wood.warm, wood);
    w.add(cyl(0.08, 0.08, 0.12, 14), GOLD, { ...gold, rot: [Math.PI / 2, 0, 0] });
    for (let i = 0; i < 4; i++) w.add(new THREE.CapsuleGeometry(0.024, 0.86, 4, 8), Wood.dark, { ...wood, rot: [0, 0, (i / 4) * Math.PI] });
    return w;
  });
  wheel.children[0].rotation.y = Math.PI / 2;
  wheel.position.set(-2.15, qy(0.27) + 0.55, 0);
  const f1 = flag(1.25, 0.86);
  f1.position.set(0.55, y1 + 6.75, 0);
  const f2 = flag(0.8, 0.5);
  f2.position.set(2.75, y2 + 5.2, 0);
  for (const [f, x, y, h] of [[f1, 0.55, y1 + 6.2, 1], [f2, 2.75, y2 + 5.2, 0.45]] as const) {
    const p = new Model();
    rod(p, [x, y, 0], [x, y + h, 0], 0.03, Wood.dark, { finish: 'wood' });
    root.add(solid(p), f);
  }
  const bird = parrot();
  bird.position.set(fx, qy(Q) + 0.4, 0.8);
  bird.rotation.y = 0.6;
  const captain = pirateNpc({ shirt: Paint.crimson, skin: 0xe8b08a, hat: 'tricorn', beard: 0x8a3a1a });
  captain.group.position.set(-2.62, qy(0.23), 0);
  captain.group.rotation.y = Math.PI / 2;
  const lookout = pirateNpc({ shirt: Paint.navy, skin: 0x9a6240, hat: 'bandana' });
  lookout.group.position.set(0.72, y1 + 5.68, 0);
  lookout.group.rotation.y = Math.PI / 2;
  lookout.group.scale.setScalar(0.85);
  const hand = pirateNpc({ shirt: Paint.mustard, skin: 0xc58c64, hat: 'bandana', phase: 2 });
  hand.group.position.set(1.0, dy(1), 0.85);
  hand.group.rotation.y = -0.4;
  for (const [o, x, z] of [[barrel(), 1.3, -0.95], [barrel(), 1.75, -1.0], [crate(0.5), -1.35, 0.95], [crate(0.42), -1.0, -1.05], [coil(), 3.9, 0.35]] as const) {
    o.position.set(x, dy(x), z);
    o.scale.multiplyScalar(0.85);
    root.add(o);
  }
  // The nearest gun on the camera side goes off now and then.
  const smoke = new Smoke(6, 0.36, 1.6, 0.9, 0xf4efe6, new THREE.Vector3(0, 0.4, 1.5));
  smoke.group.position.set(0.7, 0.8, 2.3);
  root.add(wheel, smoke.group, bird, captain.group, lookout.group, hand.group);
  return { group: root, wheel, smoke, flags: [f1, f2], parrot: bird, crew: [captain, lookout, hand], lanterns };
}

/** Port Gull's fishing sloop: one mast, a gaff mainsail and a jib. */
export function sloop(): { group: THREE.Group; flag: THREE.Mesh } {
  const hull = new Hull({ len: 5, beam: 0.95, keel: 0.5, rail: 0.75, bow: 0.4, stern: 0.2 });
  const g = prop('sloop', () => {
    const m = new Model();
    hull.plank(m, 7, (i) => (i < 3 ? 0x8a2f28 : i === 6 ? Paint.mustard : Paint.cream));
    hull.transom(m, Paint.cream);
    hull.deck(m, 0.24);
    hull.trim(m, 1, 0.045, Wood.dark);
    m.add(bx(1.1, 0.42, 0.95, 0.06), Wood.light, { ...wood, at: [-0.35, 0.78, 0] });
    m.add(bx(1.25, 0.07, 1.1, 0.03), Paint.teal, { ...wood, at: [-0.35, 1.02, 0] });
    for (const s of [-1, 1]) m.add(new THREE.SphereGeometry(0.11, 14, 10), 0xffb14a, { at: [-0.2, 0.8, s * 0.48], scale: [1, 1, 0.3], glow: 0.9 });
    m.add(cyl(0.055, 0.1, 4.6, 12), Wood.mid, { ...wood, at: [0.6, 2.8, 0] });
    m.add(new THREE.SphereGeometry(0.08, 12, 8), GOLD, { ...gold, at: [0.6, 5.12, 0] });
    rod(m, [0.6, 1.35, 0], [-2.35, 1.25, 0.3], 0.05, Wood.dark, { finish: 'wood', seg: 8 });
    rod(m, [0.6, 3.6, 0], [-1.3, 4.6, 0.2], 0.045, Wood.dark, { finish: 'wood', seg: 8 });
    m.add(surface((u, v) => [0.55 - u * (2.85 - v), 1.45 + v * 2.15 + u * v * 1.0, 0.3 * u + Math.sin(Math.PI * u) * Math.sin(Math.PI * (0.15 + v * 0.7)) * 0.42], 12, 10), Paint.canvas, { ...cloth, paint: (c, _x, y) => void (y > 2.35 && y < 2.8 && c.setHex(Paint.teal)) });
    m.add(surface((u, v) => [(0.65 * v + (1 - v) * (1 + u * 1.9)), 4.4 * v + (1 - v) * (1.3 - u * 0.05), Math.sin(Math.PI * u) * (1 - v) * v * 1.1], 8, 8), 0xe8cf9f, cloth);
    rod(m, [2, 1.05, 0], [3.1, 1.4, 0], 0.06, Wood.dark, { finish: 'wood', seg: 8 });
    for (const s of [-1, 1]) rod(m, [0.6, 4.3, 0], [0.3, 0.8, s * 0.88], 0.013, ROPE, { seg: 4 });
    slack(m, [0.6, 4.7, 0], [3.1, 1.4, 0], 0.08, 0.013);
    slack(m, [0.6, 4.7, 0], [-2.4, 0.95, 0], 0.08, 0.013);
    return m;
  }, true);
  const f = flag(0.6, 0.4);
  f.position.set(0.6, 5, 0);
  g.add(f);
  return { group: g, flag: f };
}

/** Clinker-built rowboat with thwarts, oars and a tarpaulin. */
export function rowboat(): THREE.Group {
  return prop('rowboat', () => {
    const m = new Model();
    const hull = new Hull({ len: 2.7, beam: 0.58, keel: 0.22, rail: 0.36, bow: 0.22, stern: 0.1 });
    hull.plank(m, 5, (i) => (i === 4 ? Paint.teal : i === 3 ? Paint.cream : Wood.mid));
    hull.transom(m, Wood.mid);
    hull.deck(m, 0.36, 0.05, 0.9, Wood.warm);
    hull.trim(m, 1, 0.03, Wood.dark);
    for (const x of [-0.7, 0, 0.65]) m.add(bx(0.24, 0.05, hull.half(x / 2.7 + 0.5) * 1.8), Wood.light, { ...wood, grain: 'z', at: [x, 0.25, 0] });
    for (const s of [-1, 1]) {
      rod(m, [0.1, 0.3, s * 0.25], [-0.25, 0.2, s * 1.35], 0.025, Wood.light, { finish: 'wood' });
      m.add(bx(0.14, 0.03, 0.42), Wood.light, { ...wood, grain: 'z', at: [-0.3, 0.18, s * 1.5], rot: [s * 0.08, s * 0.3, 0] });
    }
    m.add(new THREE.TorusGeometry(0.15, 0.04, 8, 16), ROPE, { ...cloth, at: [0.95, 0.28, 0], rot: [Math.PI / 2, 0, 0] });
    return m;
  }, true);
}

/**
 * Deck barge that carries players over the gap at high tide. Its top sits at
 * y = 0 in its own space, painted with chevrons toward +z.
 */
export function barge(len: number): THREE.Group {
  return prop(`barge:${len.toFixed(1)}`, () => {
    const m = new Model();
    const w = 1.9;
    m.add(bx(w * 0.94, 0.34, len * 0.96, 0.1), Paint.teal, { ...wood, grain: 'z', at: [0, -0.25, 0] });
    m.add(bx(w * 0.96, 0.08, len * 0.98, 0.03), Paint.cream, { ...wood, grain: 'z', at: [0, -0.16, 0] });
    boards(m, [0, -0.05, 0], w, len, Wood.light, { rot: [-Math.PI / 2, 0, 0], across: true, depth: 0.09 });
    for (const s of [-1, 1]) {
      m.add(bx(0.12, 0.12, len, 0.03), Wood.dark, { ...wood, at: [s * w * 0.48, 0.03, 0] });
      for (const z of [-0.36, 0.36]) {
        m.add(cyl(0.2, 0.2, 0.62, 16), Paint.crimson, { ...wood, at: [s * w * 0.53, -0.22, z * len] });
        for (const y of [-0.42, -0.02]) m.add(new THREE.TorusGeometry(0.205, 0.025, 4, 18), IRON, { ...iron, at: [s * w * 0.53, y, z * len], rot: [Math.PI / 2, 0, 0] });
      }
    }
    const n = Math.max(1, Math.floor(len / 0.8));
    for (let i = 0; i < n; i++) {
      const z = ((i + 0.5) / n - 0.5) * len * 0.8;
      for (const s of [-1, 1]) m.add(bx(0.62, 0.03, 0.17, 0.01), Paint.mustard, { at: [s * 0.21, 0.01, z], rot: [0, s * 0.72, 0] });
    }
    return m;
  });
}

/** One half of a galleon that broke its back on the reef. +x is the intact end. */
function wreckHalf(m: Model, bow: boolean): void {
  const hull = new Hull({ len: 11, beam: 2, keel: 1.1, rail: 1.7, bow: 1, stern: 0.9 });
  const range = (u: number) => (bow ? u < 0.63 : u > 0.4);
  hull.plank(m, 10, (i) => (i < 4 ? 0x3e4f4c : i === 7 ? 0x4f7a72 : Wood.ghost), (i, side, u) => {
    if (range(u)) return true;
    const torn = bow ? u - 0.63 : 0.4 - u;
    return torn < chance(i, side + 3) * 0.12 || chance(i * 7 + side, Math.floor(u * 13)) < 0.14;
  });
  // Bare ribs reach past the broken planking.
  for (let k = 0; k < 9; k++) {
    const u = bow ? 0.58 + k * 0.045 : 0.45 - k * 0.05;
    const reach = 0.7 + chance(k, bow ? 1 : 2) * 0.3;
    for (const s of [-1, 1]) {
      const pts = Array.from({ length: 9 }, (_, i) => new THREE.Vector3(...hull.at(u, s * (i / 8) * reach, -0.1)));
      m.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 14, 0.085, 6), 0x514b62, wood);
    }
  }
  const [a, b] = bow ? [0.7, 0.96] : [0.02, 0.33];
  hull.deck(m, 0.4, a, b, Wood.ghostLight);
  const pts = Array.from({ length: 8 }, (_, i) => new THREE.Vector3(...hull.at(bow ? 0.62 + (i / 7) * 0.37 : 0.01 + (i / 7) * 0.36, 1, 0)));
  for (const s of [-1, 1]) m.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(p.x, p.y, p.z * s))), 14, 0.07, 7), Wood.ghostLight, wood);
  if (bow) rod(m, [4.6, 2.2, 0], [6.9, 3.4, 0], 0.12, 0x514b62, { finish: 'wood', seg: 9, r2: 0.05 });
  else {
    hull.transom(m, Wood.ghost);
    for (let i = -2; i <= 2; i++) m.add(bx(0.1, 0.5, 0.34), i === 1 ? 0x101418 : 0x58ffb0, { at: [-5.52, 1.75, i * 0.48], glow: i === 1 ? 0 : 1.1 });
  }
  // Snapped mast, tattered sail and trailing weed.
  const mx = bow ? 2.6 : -2.5;
  const h = bow ? 3.6 : 2.4;
  m.add(cyl(0.12, 0.17, h, 10), 0x514b62, { ...wood, at: [mx + 0.15, 1.3 + h / 2, 0], rot: [0, 0, -0.08] });
  m.add(new THREE.ConeGeometry(0.12, 0.5, 5), 0x7d768f, { ...wood, at: [mx + 0.32, 1.4 + h, 0], rot: [0.2, 0, 0.3] });
  if (bow) {
    rod(m, [mx + 0.25, 4.1, -1.3], [mx + 0.25, 4.5, 1.4], 0.06, 0x514b62, { finish: 'wood', seg: 8 });
    for (let i = 0; i < 6; i++) {
      const z0 = -1.15 + i * 0.4;
      const len = 0.9 + chance(i, 8) * 1.4;
      m.add(surface((u, v) => [mx + 0.3 + Math.sin(v * 2.6) * 0.25, 4.15 + (z0 + 1.2) * 0.15 - v * len, z0 + u * 0.38 * (1 - v * 0.6 * chance(i, 4))], 2, 7), 0x9fb8a8, { ...cloth, paint: tinted(0.75 + chance(i) * 0.3) });
    }
  }
  for (let i = 0; i < 16; i++) {
    const u = bow ? 0.68 + chance(i, 1) * 0.26 : 0.05 + chance(i, 1) * 0.28;
    const s = i % 2 ? 1 : -1;
    const [x, y, z] = hull.at(u, s * 0.98, 0.06);
    const len = 0.4 + chance(i, 2) * 0.8;
    m.add(surface((p, v) => [x + (p - 0.5) * 0.16 * (1 - v), y - v * len, z + s * Math.sin(v * 3 + i) * 0.05], 1, 5), 0x3f7a4a, { finish: 'foliage' });
  }
}

/** The ghost wreck, split so the boardwalk runs between its halves. */
export function ghostWreck(): { bow: THREE.Group; stern: THREE.Group } {
  const half = (bow: boolean) => {
    const m = new Model();
    wreckHalf(m, bow);
    return solid(m, true);
  };
  return { bow: half(true), stern: half(false) };
}

/** Harbor buoy with a caged lamp. */
export function buoy(): THREE.Group {
  return prop('buoy', () => {
    const m = new Model();
    m.add(cyl(0.5, 0.42, 0.34, 20), Paint.crimson, { at: [0, 0.05, 0], roughness: 0.4 });
    m.add(new THREE.TorusGeometry(0.5, 0.06, 8, 24), Wood.dark, { at: [0, 0.03, 0], rot: [Math.PI / 2, 0, 0], roughness: 0.8 });
    for (let i = 0; i < 4; i++) {
      const a = i * 1.571;
      rod(m, [Math.cos(a) * 0.36, 0.2, Math.sin(a) * 0.36], [Math.cos(a) * 0.1, 1.05, Math.sin(a) * 0.1], 0.03, Paint.cream, { finish: 'plain' });
    }
    m.add(new THREE.TorusGeometry(0.23, 0.022, 4, 16), Paint.cream, { at: [0, 0.62, 0], rot: [Math.PI / 2, 0, 0] });
    lantern(m, [0, 1.2, 0], 1.1, 0xff6a4a);
    return m;
  });
}
