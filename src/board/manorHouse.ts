import * as THREE from 'three';
import { Model, modelMesh, type PartOptions } from '../render/model';
import { bevelCylinder } from '../render/refine';
import type { V3 } from '../render/sculpt';
import { glowSprite, seeded } from './decor';
import { archPath, cut, fuse, jitter, mothShape, once, Scraps, slateCone, slates, Tone, tube, turned, V, type Rand } from './manorKit';

/*
 * The manor itself. Built square and true at the origin facing +z, then the
 * whole house is bent a little (see `settle`) so nothing in it is quite
 * straight any more.
 */

/** A century of subsidence: a lean, a twist and a sag, all growing with height. */
function settle(p: THREE.Vector3): THREE.Vector3 {
  const k = Math.max(0, p.y - 0.6);
  const a = k * 0.006;
  const [x, z] = [p.x, p.z];
  p.x = x * Math.cos(a) - z * Math.sin(a) + Math.sin(p.y * 0.55) * 0.07 * Math.min(1, k) - k * 0.012;
  p.z = x * Math.sin(a) + z * Math.cos(a);
  p.y += Math.sin(x * 0.55 + 0.6) * 0.05 * Math.min(1, k * 0.5);
  return p;
}

function settled(geo: THREE.BufferGeometry): THREE.BufferGeometry {
  const pos = geo.getAttribute('position');
  const p = V(0, 0, 0);
  for (let i = 0; i < pos.count; i++) {
    settle(p.fromBufferAttribute(pos, i));
    pos.setXYZ(i, p.x, p.y, p.z);
  }
  geo.computeBoundingSphere();
  return geo;
}

/** Turns and places parts built facing +z. */
class Bench {
  constructor(private m: Model, private o: THREE.Vector3, private ry = 0) {}

  add(geo: THREE.BufferGeometry, color: number, at: V3, o: PartOptions = {}): this {
    const p = V(...at).applyAxisAngle(V(0, 1, 0), this.ry).add(this.o);
    const q = new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), this.ry).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(...(o.rot ?? [0, 0, 0]))));
    const e = new THREE.Euler().setFromQuaternion(q);
    this.m.add(geo, color, { ...o, at: [p.x, p.y, p.z], rot: [e.x, e.y, e.z] });
    return this;
  }
}

const boxes = new Map<string, THREE.BufferGeometry>();
/**
 * Box with softened edges in 44 triangles: six inset faces, twelve edge strips
 * and eight corners sharing the faces' vertices, so shading rolls over the
 * edges as if they were round.
 */
export function bx(w: number, h: number, d: number): THREE.BufferGeometry {
  const key = `${w.toFixed(3)}:${h.toFixed(3)}:${d.toFixed(3)}`;
  let g = boxes.get(key);
  if (!g) boxes.set(key, (g = softBox([w / 2, h / 2, d / 2], Math.min(w, h, d) * 0.14)));
  return g;
}

function softBox(half: V3, r: number): THREE.BufferGeometry {
  const [pos, nor, uv]: number[][] = [[], [], []];
  // Vertex of the face on `axis` at the corner with these signs.
  const id = (axis: number, sg: number[]) => axis * 8 + (sg[0] > 0 ? 4 : 0) + (sg[1] > 0 ? 2 : 0) + (sg[2] > 0 ? 1 : 0);
  const signs = Array.from({ length: 8 }, (_, i) => [i & 4 ? 1 : -1, i & 2 ? 1 : -1, i & 1 ? 1 : -1]);
  for (let axis = 0; axis < 3; axis++) {
    for (const sg of signs) {
      for (let k = 0; k < 3; k++) {
        pos.push(sg[k] * (half[k] - (k === axis ? 0 : r)));
        nor.push(k === axis ? sg[k] : 0);
      }
      uv.push((sg[(axis + 1) % 3] + 1) / 2, (sg[(axis + 2) % 3] + 1) / 2);
    }
  }
  const index: number[] = [];
  const at = (i: number) => V(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]);
  const tri = (a: number, b: number, c: number) => {
    const [p, q, s] = [at(a), at(b), at(c)];
    const out = q.clone().sub(p).cross(s.clone().sub(p)).dot(p.add(q).add(s));
    index.push(a, ...(out > 0 ? [b, c] : [c, b]));
  };
  const quad = (a: number, b: number, c: number, e: number) => {
    tri(a, b, c);
    tri(b, c, e);
  };
  for (let k = 0; k < 3; k++) {
    const [u, v] = [(k + 1) % 3, (k + 2) % 3];
    const corner = (kk: number, uu: number, vv: number) => {
      const s = [0, 0, 0];
      s[k] = kk;
      s[u] = uu;
      s[v] = vv;
      return s;
    };
    for (const e of [-1, 1]) {
      quad(id(k, corner(e, -1, -1)), id(k, corner(e, 1, -1)), id(k, corner(e, -1, 1)), id(k, corner(e, 1, 1)));
      // The edges running along k.
      for (const f of [-1, 1]) quad(id(u, corner(-1, e, f)), id(v, corner(-1, e, f)), id(u, corner(1, e, f)), id(v, corner(1, e, f)));
    }
  }
  for (const sg of signs) tri(id(0, sg), id(1, sg), id(2, sg));
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(index);
  return g;
}

/** Overlapping clapboards from `a` to `b` (left to right seen from outside). */
function siding(s: Scraps, rand: Rand, a: THREE.Vector3, b: THREE.Vector3, h: number, color: number, top?: (y: number) => number): void {
  const right = b.clone().sub(a);
  const len = right.length();
  right.divideScalar(len);
  const out = right.clone().cross(V(0, 1, 0)).normalize();
  const bh = 0.21;
  const n = Math.round(h / bh);
  for (let i = 0; i < n; i++) {
    const y = (i / n) * h;
    // Gable ends narrow as they rise.
    const half = (len / 2) * (top ? top((i + 0.5) / n) : 1);
    let x = -half;
    while (x < half - 0.01) {
      let w = 0.9 + rand() * 1.8;
      if (half - x - w < 0.4) w = half - x;
      const p = (dx: number, dy: number, o: number) => a.clone().addScaledVector(right, len / 2 + dx).add(V(0, y + dy, 0)).addScaledVector(out, o);
      const c = jitter(rand() < 0.05 ? 0x8a7a94 : color, rand, 0.1);
      const sag = (rand() - 0.5) * 0.012;
      const g = 0.008;
      s.quad(p(x + g, -0.01 + sag, 0.062), p(x + w - g, -0.01 - sag, 0.062), p(x + w - g, h / n, 0.014), p(x + g, h / n, 0.014), c);
      s.quad(p(x + g, -0.01 + sag, 0), p(x + w - g, -0.01 - sag, 0), p(x + w - g, -0.01 - sag, 0.062), p(x + g, -0.01 + sag, 0.062), c);
      x += w;
    }
  }
}

/** Rough coursed stone round a rectangle. */
function masonry(m: Model, rand: Rand, w: number, d: number, y0: number, rows: number, course = 0.27, color: number = Tone.stone): void {
  for (let r = 0; r < rows; r++) {
    for (const [len, ox, oz, ry] of [[w, 0, d / 2, 0], [w, 0, -d / 2, 0], [d, w / 2, 0, Math.PI / 2], [d, -w / 2, 0, Math.PI / 2]]) {
      let x = -len / 2 - 0.05;
      while (x < len / 2) {
        let l = 0.35 + rand() * 0.4;
        if (len / 2 + 0.05 - x - l < 0.25) l = len / 2 + 0.05 - x;
        const c = x + l / 2;
        m.add(bx(Math.round(l * 10) / 10 - 0.02, course - 0.02, 0.3), jitter(color, rand, 0.2), {
          at: [ox + (ry ? 0 : c), y0 + (r + 0.5) * course, oz + (ry ? c : 0)], rot: [(rand() - 0.5) * 0.06, ry, (rand() - 0.5) * 0.03], finish: 'stone',
        });
        x += l;
      }
    }
  }
}

interface WindowOptions {
  shutters?: boolean;
  glow?: number;
  tint?: number;
  /** 1 candle on the sill, 2 drawn curtains, 3 someone standing there. */
  scene?: number;
}

/** Pointed window: stone-coloured frame, leaded glass and the room's light behind it. */
function gothic(m: Model, glass: Model, rand: Rand, at: V3, ry: number, w: number, h: number, o: WindowOptions = {}): void {
  const b = new Bench(m, V(...at), ry);
  const gb = new Bench(glass, V(...at), ry);
  const tint = o.tint ?? Tone.candle;
  const pane = new THREE.ShapeGeometry(archPath(new THREE.Shape(), w, h), 8);
  const low = new THREE.Color(tint);
  const high = new THREE.Color(tint).multiplyScalar(0.42).lerp(new THREE.Color(0x8a2a20), 0.35);
  gb.add(pane, tint, [0, 0, 0.05], { glow: o.glow ?? 1.9, roughness: 0.15, paint: (c, x, y) => void c.copy(high).lerp(low, Math.max(0, 1 - Math.hypot(x / w, (y - h * 0.3) / h) * 1.3)) });
  const ring = archPath(new THREE.Shape(), w + 0.24, h + 0.17);
  ring.holes.push(archPath(new THREE.Path(), w, h));
  const frame = cut(ring, 0.14, 0.015);
  frame.translate(0, 0, 0.09);
  b.add(frame, Tone.trim, [0, -0.05, 0], { finish: 'wood' });
  // Lead: a mullion, bars, and a diamond at the top.
  b.add(bx(0.045, h - 0.06, 0.05), Tone.trim, [0, h / 2, 0.08]);
  for (const k of [0.27, 0.54]) b.add(bx(w, 0.04, 0.05), Tone.trim, [0, h * k, 0.08]);
  b.add(bx(w + 0.4, 0.1, 0.26), Tone.trim, [0, -0.09, 0.12], { finish: 'wood', grain: 'x' });
  for (const s of [-1, 1]) b.add(bx(0.08, 0.16, 0.16), Tone.trim, [s * w * 0.45, -0.2, 0.1], { finish: 'wood' });
  if (o.shutters) {
    for (const s of [-1, 1]) {
      const tilt = rand() < 0.3 ? (rand() - 0.5) * 0.22 : 0;
      const x = s * (w / 2 + 0.33);
      b.add(bx(0.36, h * 0.84, 0.07), Tone.copper, [x, h * 0.42, 0.13], { rot: [0, 0, tilt], finish: 'wood' });
      for (let i = 0; i < 7; i++) b.add(bx(0.27, 0.055, 0.05), 0x2f7568, [x - Math.sin(tilt) * (i - 3) * h * 0.1, h * (0.12 + i * 0.1), 0.17], { rot: [0.5, 0, tilt] });
    }
  }
  if (o.scene === 1) {
    b.add(new THREE.CylinderGeometry(0.035, 0.04, 0.2, 10), 0xfff0d0, [w * 0.2, 0.14, 0.09], { glow: 0.8 });
    b.add(new THREE.SphereGeometry(0.04, 10, 8), 0xffd27a, [w * 0.2, 0.3, 0.1], { glow: 5, scale: [0.8, 1.7, 0.8] });
  } else if (o.scene === 2) {
    for (const s of [-1, 1]) {
      const c = new THREE.Shape([V2(s * w * 0.5, 0), V2(s * w * 0.28, 0), V2(s * w * 0.34, h * 0.3), V2(s * w * 0.06, h * 0.93), V2(s * w * 0.4, h * 0.72), V2(s * w * 0.5, h * 0.6)]);
      gb.add(new THREE.ShapeGeometry(c), 0x7a1f2a, [0, 0, 0.056], { glow: 0.7 });
    }
  } else if (o.scene === 3) {
    gb.add(new THREE.CircleGeometry(w * 0.17, 20), 0x3a1410, [0.02, h * 0.56, 0.056], { scale: [1, 1.2, 1] });
    gb.add(new THREE.CircleGeometry(w * 0.34, 20), 0x3a1410, [0.02, h * 0.12, 0.056], { scale: [1, 1.35, 1] });
    gb.add(new THREE.PlaneGeometry(w * 0.3, h * 0.18), 0x3a1410, [0.02, h * 0.78, 0.056]);
    gb.add(new THREE.PlaneGeometry(w * 0.52, h * 0.035), 0x3a1410, [0.02, h * 0.69, 0.056]);
  }
}

const V2 = (x: number, y: number) => new THREE.Vector2(x, y);

/** Turned porch post, `h` tall. */
function post(h: number): THREE.BufferGeometry {
  const k = h / 2.5;
  return turned([[0, 0], [0.17, 0], [0.17, 0.3 * k], [0.12, 0.36 * k], [0.15, 0.44 * k], [0.09, 0.56 * k], [0.13, 1.0 * k], [0.085, 1.75 * k], [0.13, 1.84 * k], [0.09, 1.93 * k], [0.12, 2.02 * k], [0.12, 2.3 * k], [0.17, 2.4 * k], [0.17, h], [0, h]], 18);
}

/** Brick stack with a leaning pot. */
function chimney(m: Model, rand: Rand, x: number, z: number, y0: number, y1: number): THREE.Vector3 {
  const rows = Math.round((y1 - y0) / 0.145);
  for (let r = 0; r < rows; r++) {
    const flare = r > rows - 5 ? 0.05 * (r - rows + 5) : 0;
    const half = 0.34 + flare;
    for (let side = 0; side < 4; side++) {
      for (let i = 0; i < 3; i++) {
        const off = (i - 1 + (r % 2 ? 0.25 : -0.25)) * 0.25;
        const a = (side * Math.PI) / 2;
        m.add(bx(0.24, 0.125, 0.14), jitter(rand() < 0.1 ? 0x59382f : 0x94483a, rand, 0.2), { at: [x + Math.cos(a) * off + Math.sin(a) * half, y0 + r * 0.145, z - Math.sin(a) * off + Math.cos(a) * half], rot: [0, a, (rand() - 0.5) * 0.05], finish: 'stone' });
      }
    }
  }
  m.add(bx(0.8, y1 - y0, 0.8), 0x3a2630, { at: [x, (y0 + y1) / 2 - 0.1, z], scale: [0.72, 1, 0.72] });
  m.add(bx(1.15, 0.13, 1.15), Tone.stoneDark, { at: [x, y1 + 0.02, z], rot: [0.03, 0.05, 0.04], finish: 'stone' });
  m.add(turned([[0.2, 0], [0.2, 0.1], [0.14, 0.16], [0.13, 0.5], [0.19, 0.56], [0.19, 0.64], [0.12, 0.64], [0.1, 0.3]], 18), 0xb5633f, { at: [x + 0.12, y1 + 0.06, z], rot: [0, 0, -0.07], finish: 'plaster' });
  return V(x + 0.14, y1 + 0.75, z);
}

/** Ivy climbing a wall: stems first, then leaves crowding along them. */
function ivy(m: Model, leaves: Scraps, rand: Rand, x: number, z: number, h: number, spread: number): void {
  for (let i = 0; i < 6; i++) {
    const pts: V3[] = [];
    let px = x + (rand() - 0.5) * 0.4;
    const reach = h * (0.45 + rand() * 0.55);
    for (let k = 0; k <= 6; k++) {
      pts.push([px, 0.3 + (k / 6) * reach, z + 0.04]);
      px += (rand() - 0.5 + (i - 2.5) * 0.12) * spread * 0.35;
    }
    m.add(tube(pts, 0.022, 18, 5), 0x4b3527, {});
    const curve = new THREE.CatmullRomCurve3(pts.map((p) => V(...p)));
    for (let k = 0; k < 85; k++) {
      const p = curve.getPoint(Math.pow(rand(), 0.8));
      p.x += (rand() - 0.5) * 0.5;
      p.y += (rand() - 0.5) * 0.3;
      p.z += 0.05 + rand() * 0.1;
      leaves.leaf(p, V(0, 0.25, 1).normalize(), 0.17 + rand() * 0.09, jitter(rand() < 0.22 ? 0xa3372a : [0x3a7a42, 0x2c6238, 0x55863a][Math.floor(rand() * 3)], rand, 0.2), rand);
    }
  }
}

/** Copper cresting along a ridge: a rail of little arches and spikes. */
function cresting(m: Model, a: THREE.Vector3, b: THREE.Vector3): void {
  const len = a.distanceTo(b);
  const ry = Math.atan2(-(b.z - a.z), b.x - a.x);
  const mid = a.clone().lerp(b, 0.5);
  const metal = { finish: 'metal', roughness: 0.5, metalness: 0.45 } as const;
  m.add(bx(len, 0.1, 0.16), Tone.copper, { ...metal, at: [mid.x, mid.y, mid.z], rot: [0, ry, 0] });
  const n = Math.round(len / 0.3);
  for (let i = 0; i <= n; i++) {
    const p = a.clone().lerp(b, i / n);
    m.add(new THREE.ConeGeometry(0.035, 0.3, 6), Tone.copper, { ...metal, at: [p.x, p.y + 0.2, p.z] });
    if (i < n) {
      const q = a.clone().lerp(b, (i + 0.5) / n);
      m.add(new THREE.TorusGeometry(len / n / 2.4, 0.018, 5, 10, Math.PI), Tone.copper, { ...metal, at: [q.x, q.y + 0.06, q.z], rot: [0, ry, 0] });
    }
  }
}

function finial(m: Model, at: THREE.Vector3, s = 1): void {
  m.add(turned([[0, 0], [0.12, 0], [0.05, 0.12], [0.05, 0.2], [0.13, 0.3], [0.05, 0.42], [0.035, 0.7], [0, 0.95]].map(([r, y]) => [r * s, y * s]), 16), Tone.copper, { at: [at.x, at.y, at.z], finish: 'metal', roughness: 0.45, metalness: 0.45 });
}

export interface House {
  group: THREE.Group;
  /** Sets of windows that brighten and dim together. */
  windows: THREE.Mesh[];
  vane: THREE.Group;
  smokeAt: THREE.Vector3[];
  beam: THREE.Group;
  wisp: THREE.Sprite;
  lantern: THREE.Group;
}

const TOWER = { x: 3.9, z: -1.7 };

export function buildHouse(): House {
  const group = new THREE.Group();
  const smokeAt: THREE.Vector3[] = [];
  const glassKeys = [0, 1, 2].map((i) => `manor:house:glass${i}`);

  const body = once('manor:house', () => {
    const rand = seeded(0x4011);
    const m = new Model();
    const wood = new Scraps('wood', { grain: 'x', roughness: 0.7 });
    const woodZ = new Scraps('wood', { grain: 'z', roughness: 0.7 });
    const slate = new Scraps('stone', { roughness: 0.42 });
    const under = new Scraps('plain', { roughness: 0.9 });
    const leaves = new Scraps('foliage', { roughness: 0.6 });
    const glass = [new Model(), new Model(), new Model()];
    const trim = { finish: 'wood', grain: 'x' } as const;

    // --- Foundation and main walls ------------------------------------
    masonry(m, rand, 10.1, 6.9, -0.1, 3);
    m.add(bx(10, 0.7, 6.8), Tone.stoneDark, { at: [0, 0.32, 0], finish: 'stone' });
    const [W, D, Y0, H] = [9.6, 6.4, 0.72, 4.7];
    m.add(bx(W - 0.04, H + 0.3, D - 0.04), Tone.sidingDark, { at: [0, Y0 + H / 2, 0] });
    const walls = (cx: number, cz: number, w: number, d: number, y: number, h: number, color: number) => {
      siding(wood, rand, V(cx - w / 2, y, cz + d / 2), V(cx + w / 2, y, cz + d / 2), h, color);
      siding(wood, rand, V(cx + w / 2, y, cz - d / 2), V(cx - w / 2, y, cz - d / 2), h, color);
      siding(woodZ, rand, V(cx + w / 2, y, cz + d / 2), V(cx + w / 2, y, cz - d / 2), h, color);
      siding(woodZ, rand, V(cx - w / 2, y, cz - d / 2), V(cx - w / 2, y, cz + d / 2), h, color);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) m.add(bx(0.26, h, 0.26), Tone.trim, { at: [cx + (sx * w) / 2, y + h / 2, cz + (sz * d) / 2], finish: 'wood' });
    };
    walls(0, 0, W, D, Y0, H, Tone.siding);
    // Belt course between the floors, and a bracketed cornice.
    m.add(bx(W + 0.36, 0.16, D + 0.36), Tone.trim, { ...trim, at: [0, 3.12, 0] });
    m.add(bx(W + 0.24, 0.12, D + 0.24), Tone.copper, { ...trim, at: [0, 3.26, 0] });
    m.add(bx(W + 0.5, 0.2, D + 0.5), Tone.trim, { ...trim, at: [0, 5.42, 0] });
    for (let i = 0; i < 17; i++) {
      const x = -4.6 + i * 0.575;
      for (const s of [-1, 1]) m.add(bx(0.13, 0.32, 0.34), Tone.trim, { at: [x, 5.2, s * (D / 2 + 0.16)], rot: [s * 0.35, 0, 0], finish: 'wood' });
    }
    for (let i = 0; i < 11; i++) for (const s of [-1, 1]) m.add(bx(0.34, 0.32, 0.13), Tone.trim, { at: [s * (W / 2 + 0.16), 5.2, -2.9 + i * 0.58], rot: [0, 0, -s * 0.35], finish: 'wood' });

    // --- The great roof --------------------------------------------------
    const [ex, ez, ey, ry] = [5.55, 3.95, 5.45, 9.0];
    const rl = 2.3;
    const main = { bell: 1.35, size: 0.32 };
    slates(slate, under, rand, [V(-ex, ey, ez), V(ex, ey, ez), V(-rl, ry, 0), V(rl, ry, 0)], main);
    slates(slate, under, rand, [V(ex, ey, -ez), V(-ex, ey, -ez), V(rl, ry, 0), V(-rl, ry, 0)], main);
    slates(slate, under, rand, [V(ex, ey, ez), V(ex, ey, -ez), V(rl, ry, 0), V(rl, ry, 0)], main);
    slates(slate, under, rand, [V(-ex, ey, -ez), V(-ex, ey, ez), V(-rl, ry, 0), V(-rl, ry, 0)], main);
    m.add(bx(ex * 2 + 0.1, 0.12, ez * 2 + 0.1), Tone.copper, { at: [0, ey - 0.03, 0], finish: 'metal', roughness: 0.55, metalness: 0.4 });
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const pts: V3[] = [];
        for (let i = 0; i <= 8; i++) {
          const u = i / 8;
          pts.push([sx * (rl + (ex - rl) * (1 - u)), ey + (ry - ey) * Math.pow(u, 1.35) + 0.07, sz * ez * (1 - u)]);
        }
        m.add(tube(pts, 0.075, 16, 7), Tone.copper, { finish: 'metal', roughness: 0.5, metalness: 0.45 });
      }
      finial(m, V(sx * rl, ry + 0.02, 0), 1.1);
    }
    cresting(m, V(-rl, ry + 0.06, 0), V(rl, ry + 0.06, 0));

    // --- Front gable with the moth window ----------------------------------
    const gz = 3.5;
    m.add(cut(new THREE.Shape([V2(-1.75, 0), V2(1.75, 0), V2(0, 2.9)]), 2.2, 0), Tone.sidingDark, { at: [0, 5.45, gz - 1.12] });
    siding(wood, rand, V(-1.75, 5.5, gz), V(1.75, 5.5, gz), 2.8, 0x8a6a9c, (k) => 1 - k);
    for (const s of [-1, 1]) {
      const eave = V(s * 2.2, 5.1, gz + 0.45);
      const back = V(s * 2.2, 5.1, 0.6);
      const [top, topB] = [V(0, 8.65, gz + 0.45), V(0, 8.65, 0.6)];
      slates(slate, under, rand, s > 0 ? [eave, back, top, topB] : [back, eave, topB, top], { bell: 1.12, size: 0.28 });
      // Carved bargeboard: scallops down each rake.
      for (let i = 0; i < 12; i++) {
        const u = (i + 0.5) / 12;
        const y = 5.1 + 3.55 * Math.pow(u, 1.12);
        m.add(bx(0.34, 0.24, 0.1), Tone.trim, { at: [s * 2.2 * (1 - u), y - 0.05, gz + 0.46], rot: [0, 0, -s * 1.02], finish: 'wood' });
        m.add(new THREE.CylinderGeometry(0.11, 0.11, 0.08, 14), Tone.trim, { at: [s * (2.2 * (1 - u) - 0.1), y - 0.2, gz + 0.46], rot: [Math.PI / 2, 0, 0], finish: 'wood' });
      }
    }
    cresting(m, V(0, 8.7, gz + 0.45), V(0, 8.7, 0.9));
    finial(m, V(0, 8.6, gz + 0.46), 1.1);
    // Rose window: the family moth in coloured glass.
    m.add(new THREE.TorusGeometry(0.82, 0.1, 10, 40), Tone.trim, { at: [0, 6.5, gz + 0.1], finish: 'wood' });
    glass[2].add(new THREE.CircleGeometry(0.8, 40), 0x16506a, { at: [0, 6.5, gz + 0.09], glow: 1.5 });
    glass[2].add(new THREE.ShapeGeometry(mothShape(0.66), 10), 0xffa02e, { at: [0, 6.52, gz + 0.105], glow: 2.4, paint: (c, x, y) => void c.lerp(new THREE.Color(0xff4f5e), Math.min(1, Math.hypot(x, y) * 1.4)) });
    for (const s of [-1, 1]) {
      glass[2].add(new THREE.CircleGeometry(0.1, 18), 0x5dffd0, { at: [s * 0.4, 6.86, gz + 0.115], glow: 2 });
      glass[2].add(new THREE.CircleGeometry(0.06, 18), 0xfff0a0, { at: [s * 0.34, 6.2, gz + 0.115], glow: 2 });
    }
    m.add(new THREE.CapsuleGeometry(0.05, 0.42, 4, 10), Tone.iron, { at: [0, 6.5, gz + 0.13] });
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + 0.39;
      m.add(bx(0.035, 0.24, 0.05), Tone.iron, { at: [Math.cos(a) * 0.71, 6.5 + Math.sin(a) * 0.71, gz + 0.12], rot: [0, 0, a - Math.PI / 2] });
    }

    // --- Windows -----------------------------------------------------------
    const scenes = [2, 1, 0, 2, 0, 3, 2, 1];
    [1.35, 3.6].forEach((y, f) =>
      [-3.75, -2.05, 2.05, 3.75].forEach((x, i) => {
        if (f === 0 && Math.abs(x) < 3) x *= 1.1;
        gothic(m, glass[(i + f) % 2], rand, [x, y, D / 2 + 0.03], 0, 0.74, 1.35, { shutters: f === 1 || Math.abs(x) > 3, scene: scenes[f * 4 + i] });
      }),
    );
    gothic(m, glass[0], rand, [0, 3.6, D / 2 + 0.03], 0, 0.95, 1.4, { scene: 2 });
    for (const s of [-1, 1]) for (const y of [1.35, 3.6]) for (const z of [-1.7, 1.2]) gothic(m, glass[z > 0 ? 0 : 1], rand, [s * (W / 2 + 0.03), y, z], (s * Math.PI) / 2, 0.74, 1.35, { shutters: true });

    // --- Dormers -------------------------------------------------------------
    for (const x of [-3.25, 3.25]) {
      const z = 2.9;
      m.add(bx(1.15, 1.35, 1.6), Tone.siding, { at: [x, 6.35, z - 0.7], finish: 'wood' });
      m.add(cut(new THREE.Shape([V2(-0.62, 0), V2(0.62, 0), V2(0, 0.95)]), 1.5, 0), Tone.siding, { at: [x, 7, z - 0.68], finish: 'wood' });
      gothic(m, glass[1], rand, [x, 5.95, z + 0.1], 0, 0.5, 1, { scene: x < 0 ? 0 : 1 });
      for (const s of [-1, 1]) {
        const [e, eb, t, tb] = [V(x + s * 0.88, 6.8, z + 0.3), V(x + s * 0.88, 6.8, z - 2), V(x, 8.2, z + 0.3), V(x, 8.2, z - 2)];
        slates(slate, under, rand, s > 0 ? [e, eb, t, tb] : [eb, e, tb, t], { size: 0.24, bell: 1.15 });
        m.add(bx(1.62, 0.13, 0.09), Tone.trim, { at: [x + s * 0.44, 7.47, z + 0.31], rot: [0, 0, -s * 1.0], finish: 'wood', grain: 'x' });
      }
      finial(m, V(x, 8.15, z + 0.3), 0.7);
    }

    // --- Porch ----------------------------------------------------------------
    const pz = 5.15;
    masonry(m, rand, 6.6, 2, -0.1, 3);
    for (let i = 0; i < 22; i++) m.add(bx(0.29, 0.1, 2.35), jitter(0x8c6850, rand, 0.14), { at: [-3.25 + i * 0.31, 0.78, 4.25], finish: 'wood', grain: 'z' });
    // Slide the porch base stones forward under the deck.
    for (let i = 0; i < 16; i++) m.add(bx(0.41, 0.72, 0.24), jitter(Tone.stone, rand, 0.2), { at: [-3.2 + i * 0.427, 0.34, 5.25], finish: 'stone' });
    for (let i = 0; i < 4; i++) {
      const w = 2.3 + i * 0.12;
      m.add(bx(w, 0.19, 0.46), jitter(Tone.stone, rand, 0.1), { at: [0, 0.68 - i * 0.19, 5.55 + i * 0.36], rot: [0, (rand() - 0.5) * 0.03, 0], finish: 'stone' });
    }
    for (const x of [-3.15, -1.25, 1.25, 3.15]) {
      m.add(post(2.5), Tone.trim, { at: [x, 0.82, pz], finish: 'wood' });
      for (const s of [-1, 1]) {
        if (Math.abs(x + s * 0.4) > 3.2) continue;
        m.add(new THREE.TorusGeometry(0.44, 0.045, 7, 14, Math.PI / 2), Tone.trim, { at: [x + s * 0.44, 2.86, pz], rot: [0, s > 0 ? Math.PI : 0, 0], finish: 'wood' });
        m.add(new THREE.TorusGeometry(0.11, 0.03, 6, 18), Tone.trim, { at: [x + s * 0.17, 3.12, pz] });
      }
    }
    for (const s of [-1, 1]) {
      for (const y of [1.06, 1.62]) m.add(bx(1.75, 0.08, 0.1), Tone.trim, { ...trim, at: [s * 2.2, y, pz] });
      for (let i = 0; i < 7; i++) m.add(turned([[0.02, 0], [0.045, 0.14], [0.025, 0.26], [0.045, 0.4], [0.02, 0.54]], 8), Tone.trim, { at: [s * (1.52 + i * 0.23), 1.07, pz] });
      // Handrails down the steps.
      m.add(tube([[s * 1.25, 1.7, pz + 0.05], [s * 1.3, 1.45, pz + 0.7], [s * 1.36, 0.95, pz + 1.35], [s * 1.46, 0.98, pz + 1.55]], 0.04, 16, 7), Tone.iron, { finish: 'metal', roughness: 0.5 });
      m.add(new THREE.CylinderGeometry(0.03, 0.03, 0.95, 7), Tone.iron, { at: [s * 1.38, 0.48, pz + 1.35], finish: 'metal' });
    }
    m.add(bx(7.0, 0.2, 2.5), Tone.trim, { ...trim, at: [0, 3.38, 4.3] });
    const [px, pf, pb, py, pt] = [3.75, 5.75, 3.2, 3.42, 4.35];
    slates(slate, under, rand, [V(-px, py, pf), V(px, py, pf), V(-3.0, pt, pb), V(3.0, pt, pb)], { bell: 1.25, size: 0.27 });
    slates(slate, under, rand, [V(px, py, pf), V(px, py, pb), V(3.0, pt, pb), V(3.0, pt, pb)], { bell: 1.25, size: 0.27 });
    slates(slate, under, rand, [V(-px, py, pb), V(-px, py, pf), V(-3.0, pt, pb), V(-3.0, pt, pb)], { bell: 1.25, size: 0.27 });
    m.add(bx(px * 2 + 0.06, 0.1, 0.12), Tone.copper, { at: [0, py - 0.02, pf], finish: 'metal', roughness: 0.55, metalness: 0.4 });
    // Little pediment with a carved moth over the steps.
    m.add(cut(new THREE.Shape([V2(-1.35, 0), V2(1.35, 0), V2(0, 0.95)]), 0.24, 0.02), Tone.trim, { at: [0, 3.42, pf], finish: 'wood' });
    m.add(cut(mothShape(0.4), 0.06), Tone.brass, { at: [0, 3.78, pf + 0.17], metalness: 0.7, roughness: 0.25, glow: 0.12 });

    // --- Front door -------------------------------------------------------------
    const dz = D / 2 + 0.05;
    const surround = archPath(new THREE.Shape(), 1.75, 2.45);
    surround.holes.push(archPath(new THREE.Path(), 1.35, 2.2));
    m.add(cut(surround, 0.26, 0.03), Tone.stone, { at: [0, 0.82, dz + 0.08], finish: 'stone' });
    m.add(cut(archPath(new THREE.Shape(), 1.35, 2.2), 0.1, 0), 0x7a2130, { at: [0, 0.82, dz], finish: 'wood' });
    for (let i = 0; i < 5; i++) m.add(bx(0.24, 1.75, 0.06), jitter(0x8e2838, rand, 0.12), { at: [-0.52 + i * 0.26, 1.7, dz + 0.06], finish: 'wood' });
    for (const y of [1.15, 2.05]) {
      m.add(bx(1.2, 0.09, 0.05), Tone.iron, { at: [0, y, dz + 0.11], finish: 'metal' });
      for (let i = 0; i < 6; i++) m.add(new THREE.SphereGeometry(0.03, 8, 6), Tone.brass, { at: [-0.5 + i * 0.2, y, dz + 0.14], finish: 'metal' });
    }
    m.add(cut(mothShape(0.2), 0.04), Tone.brass, { at: [0, 2.35, dz + 0.13], metalness: 0.7, roughness: 0.2, glow: 0.2 });
    m.add(new THREE.TorusGeometry(0.1, 0.022, 8, 20), Tone.brass, { at: [0, 1.68, dz + 0.14], metalness: 0.7, roughness: 0.2 });
    m.add(bx(1.3, 0.03, 0.6), 0x8e5a34, { at: [0, 0.84, 4.2], finish: 'fabric' });

    // --- West turret ---------------------------------------------------------------
    const [tx, tz, tr] = [-5, 3, 1.32];
    m.add(new THREE.CylinderGeometry(tr + 0.12, tr + 0.24, 1.1, 32), Tone.stone, { at: [tx, 0.4, tz], finish: 'stone' });
    m.add(new THREE.CylinderGeometry(tr - 0.04, tr - 0.04, 5.6, 32), Tone.sidingDark, { at: [tx, 3.5, tz] });
    // Fish-scale shingles wrap the round wall.
    for (let r = 0; r < 24; r++) {
      const n = 30;
      for (let i = 0; i < n; i++) {
        const a = ((i + (r % 2) * 0.5) / n) * Math.PI * 2;
        const out = V(Math.sin(a), 0, Math.cos(a));
        const c = V(tx, 0.95 + r * 0.225, tz).addScaledVector(out, tr);
        wood.slab(c, V(Math.cos(a), 0, -Math.sin(a)).multiplyScalar(0.13), V(0, 0.15, 0).addScaledVector(out, -0.03), out.clone().multiplyScalar(0.035), jitter(r % 8 > 5 ? 0x9a7aa8 : 0x5d4880, rand, 0.12));
      }
    }
    for (const [y, r] of [[3.2, 0.12], [6.2, 0.26]]) m.add(new THREE.CylinderGeometry(tr + r, tr + r * 0.4, 0.22, 40), Tone.trim, { at: [tx, y, tz], finish: 'wood', grain: 'x' });
    for (let i = 0; i < 4; i++) {
      const a = -1.75 + i * 0.95;
      for (const y of [1.5, 4.1]) gothic(m, glass[(i + (y > 3 ? 1 : 0)) % 2], rand, [tx + Math.sin(a) * (tr + 0.02), y, tz + Math.cos(a) * (tr + 0.02)], a, 0.52, 1.45, { scene: i === 2 && y > 3 ? 3 : i % 3 });
    }
    slateCone(slate, under, rand, V(tx, 6.25, tz), 1.85, 3.5);
    finial(m, V(tx, 9.55, tz), 1.3);

    // --- East tower: a lighthouse for lost spirits -----------------------------------
    const [ox, oz] = [TOWER.x, TOWER.z];
    m.add(bx(2.66, 7.4, 2.66), Tone.sidingDark, { at: [ox, 4.2, oz] });
    walls(ox, oz, 2.7, 2.7, 4.6, 3.25, 0x7d6496);
    m.add(bx(3.15, 0.18, 3.15), Tone.trim, { ...trim, at: [ox, 7.86, oz] });
    // Clock that has been wrong since the house was built.
    m.add(new THREE.TorusGeometry(0.62, 0.09, 10, 36), Tone.brass, { at: [ox, 6.75, oz + 1.42], metalness: 0.7, roughness: 0.3 });
    glass[2].add(new THREE.CircleGeometry(0.6, 36), 0xffe2a0, { at: [ox, 6.75, oz + 1.42], glow: 1.1 });
    for (let i = 0; i < 12; i++) m.add(bx(0.04, i % 3 ? 0.08 : 0.15, 0.03), Tone.iron, { at: [ox + Math.sin(i * 0.5236) * 0.48, 6.75 + Math.cos(i * 0.5236) * 0.48, oz + 1.44], rot: [0, 0, -i * 0.5236] });
    m.add(bx(0.055, 0.42, 0.03), Tone.iron, { at: [ox - 0.09, 6.92, oz + 1.46], rot: [0, 0, 0.5] });
    m.add(bx(0.07, 0.3, 0.03), Tone.iron, { at: [ox + 0.11, 6.84, oz + 1.46], rot: [0, 0, -0.9] });
    // Gallery rail.
    for (const s of [-1, 1]) {
      for (const y of [8.12, 8.36]) {
        m.add(bx(3.05, 0.045, 0.045), Tone.iron, { at: [ox, y, oz + s * 1.48], finish: 'metal' });
        m.add(bx(0.045, 0.045, 3.05), Tone.iron, { at: [ox + s * 1.48, y, oz], finish: 'metal' });
      }
      for (let i = 0; i <= 8; i++) {
        m.add(bx(0.035, 0.45, 0.035), Tone.iron, { at: [ox - 1.48 + i * 0.37, 8.15, oz + s * 1.48], finish: 'metal' });
        m.add(bx(0.035, 0.45, 0.035), Tone.iron, { at: [ox + s * 1.48, 8.15, oz - 1.48 + i * 0.37], finish: 'metal' });
      }
      for (const q of [-1, 1]) m.add(new THREE.SphereGeometry(0.1, 14, 10), Tone.brass, { at: [ox + s * 1.48, 8.5, oz + q * 1.48], metalness: 0.7, roughness: 0.25 });
    }
    // Lantern room: iron ribs round a glass drum.
    m.add(bevelCylinder(0.98, 1.05, 0.3, 32, 0.05), Tone.copper, { at: [ox, 8.05, oz], finish: 'metal', roughness: 0.5, metalness: 0.45 });
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + 0.39;
      m.add(bx(0.07, 1.25, 0.07), Tone.iron, { at: [ox + Math.sin(a) * 0.9, 8.75, oz + Math.cos(a) * 0.9], rot: [0, a, 0], finish: 'metal' });
    }
    for (const y of [8.6, 9.0]) m.add(new THREE.TorusGeometry(0.9, 0.025, 6, 32), Tone.iron, { at: [ox, y, oz], rot: [Math.PI / 2, 0, 0], finish: 'metal' });
    m.add(bevelCylinder(1.12, 1.05, 0.16, 32, 0.04), Tone.copper, { at: [ox, 9.42, oz], finish: 'metal', roughness: 0.5, metalness: 0.45 });
    // Onion dome in ribbed copper.
    m.add(turned([[1.08, 0], [1.2, 0.2], [1.12, 0.5], [0.8, 0.85], [0.42, 1.12], [0.16, 1.4], [0.07, 1.7], [0, 1.75]], 32), Tone.copper, { at: [ox, 9.48, oz], finish: 'metal', roughness: 0.46, metalness: 0.45, paint: (c, x, _y, z) => void c.multiplyScalar(0.86 + 0.2 * Math.cos(Math.atan2(z, x) * 16)) });

    // --- Chimneys, ivy ------------------------------------------------------------------
    smokeAt.push(chimney(m, rand, -3.2, -1.7, 6.4, 9.75), chimney(m, rand, 1.5, -2, 6.6, 9.4));
    ivy(m, leaves, rand, -3.0, D / 2 + 0.07, 4.6, 1.3);
    ivy(m, leaves, rand, 4.4, D / 2 + 0.07, 2.9, 0.9);

    glass.forEach((g, i) => once(glassKeys[i], () => settled(g.geometry())));
    const geo = settled(fuse(m, wood, woodZ, slate, under, leaves));
    geo.userData.smokeAt = smokeAt.map((p) => settle(p));
    return geo;
  });
  const shell = modelMesh(body);
  (shell.material as THREE.Material).side = THREE.DoubleSide;
  group.add(shell);

  const windows = glassKeys.map((k) => {
    const mesh = modelMesh(once(k, () => new THREE.BufferGeometry()));
    mesh.castShadow = false;
    group.add(mesh);
    return mesh;
  });

  // The captive wisp in the lantern room, and the beam it throws.
  const heart = settle(V(TOWER.x, 8.75, TOWER.z));
  const core = new Model().add(new THREE.SphereGeometry(0.34, 28, 18), Tone.wisp, { glow: 2.6 }).mesh();
  core.castShadow = false;
  core.position.copy(heart);
  const wisp = glowSprite(Tone.wisp, 4.2, 0.6);
  wisp.position.copy(heart);
  group.add(core, wisp);
  const beam = new THREE.Group();
  beam.position.copy(heart);
  for (const s of [0, Math.PI]) {
    const cone = new THREE.Mesh(new THREE.ConeGeometry(1.7, 17, 28, 1, true).translate(0, -8.5, 0).rotateX(-Math.PI / 2), beamMaterial());
    cone.rotation.set(0.1, s, 0, 'YXZ');
    cone.renderOrder = 8;
    beam.add(cone);
  }
  group.add(beam);

  // Weathervane: the moth, turning on its pin.
  const vane = new THREE.Group();
  vane.position.copy(settle(V(TOWER.x, 11.15, TOWER.z)));
  const iron = { finish: 'metal', roughness: 0.4 } as const;
  vane.add(
    modelMesh(
      once('manor:vane', () =>
        new Model()
          .add(new THREE.CylinderGeometry(0.03, 0.04, 0.7, 8), Tone.iron, { ...iron, at: [0, 0.2, 0] })
          .add(cut(mothShape(0.42), 0.04), Tone.brass, { at: [0, 0.75, 0], metalness: 0.7, roughness: 0.25, glow: 0.15 })
          .add(bx(1.3, 0.045, 0.045), Tone.iron, { ...iron, at: [0, 0.36, 0] })
          .add(new THREE.ConeGeometry(0.1, 0.24, 8), Tone.brass, { at: [0.75, 0.36, 0], rot: [0, 0, -Math.PI / 2], metalness: 0.7, roughness: 0.3 })
          .geometry(),
      ),
    ),
  );
  group.add(vane);

  const lantern = new THREE.Group();
  lantern.position.set(0, 3.2, 4.75);
  lantern.add(
    modelMesh(
      once('manor:porchlamp', () => {
        const m = new Model();
        m.add(new THREE.CylinderGeometry(0.012, 0.012, 0.3, 6), Tone.iron, { at: [0, -0.15, 0] });
        m.add(new THREE.ConeGeometry(0.2, 0.16, 6), Tone.iron, { ...iron, at: [0, -0.34, 0] });
        m.add(new THREE.CylinderGeometry(0.13, 0.09, 0.28, 6), 0xffb350, { at: [0, -0.55, 0], glow: 3 });
        for (let i = 0; i < 6; i++) m.add(new THREE.CylinderGeometry(0.012, 0.012, 0.3, 5), Tone.iron, { at: [Math.sin(i * 1.047 + 0.52) * 0.125, -0.55, Math.cos(i * 1.047 + 0.52) * 0.125] });
        m.add(new THREE.CylinderGeometry(0.11, 0.06, 0.07, 6), Tone.iron, { ...iron, at: [0, -0.72, 0] });
        return m.geometry();
      }),
    ),
  );
  const halo = glowSprite(0xff9d3c, 1.9, 0.55);
  halo.position.y = -0.55;
  lantern.add(halo);
  group.add(lantern);

  return { group, windows, vane, smokeAt: body.userData.smokeAt as THREE.Vector3[], beam, wisp, lantern };
}

/** Pale shaft of light, brightest where it leaves the lamp. */
function beamMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    vertexShader: 'varying float vD; varying vec3 vN; varying vec3 vV; void main() { vD = position.z / 17.0; vec4 p = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-p.xyz); gl_Position = projectionMatrix * p; }',
    fragmentShader: 'varying float vD; varying vec3 vN; varying vec3 vV; void main() { float d = abs(vD); float soft = pow(abs(dot(normalize(vN), normalize(vV))), 1.6); gl_FragColor = vec4(vec3(0.3, 1.0, 0.78), soft * pow(1.0 - d, 2.0) * 0.16);\n#include <colorspace_fragment>\n}',
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
  });
}
