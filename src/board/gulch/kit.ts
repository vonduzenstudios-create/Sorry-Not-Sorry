import * as THREE from 'three';
import type { Finish } from '../../render/detail';
import { Model, modelMesh, type PartOptions, type SculptPart } from '../../render/model';
import { bevelBox, bevelCylinder } from '../../render/refine';
import { occlusion, sculpt, type Sdf, type SculptOptions, type V3 } from '../../render/sculpt';
import { glowSprite } from '../decor';

/*
 * Carpentry tools for Dusty Gulch: a Model that can be built in nested local
 * frames, with planks, shingles, siding, bricks and carved slab lettering.
 */

/** Sun-baked paint, timber and stone. Everything in the gulch picks from here. */
export const C = {
  timber: 0x8a5630,
  timberDark: 0x5f3a22,
  timberPale: 0xb98350,
  grey: 0x9a8872,
  cream: 0xf2dcae,
  white: 0xf4ecdc,
  iron: 0x3d3a48,
  brass: 0xf0b03c,
  rope: 0xc9a066,
  glass: 0x2c5566,
  lamplight: 0xffb347,
  canvas: 0xead9b4,
  hay: 0xe0ac3c,
  brick: 0xa84a32,
  stone: 0xb59a86,
  ink: 0x2a1c1c,
} as const;

type Paint = NonNullable<PartOptions['paint']>;

export interface Slab {
  size: V3;
  at: V3;
  rot?: V3;
  /** Multiplies the part's color. */
  tint?: number;
}

export interface PlankOptions extends PartOptions {
  bevel?: number;
}

const AXES = ['x', 'y', 'z'] as const;
const boxes = new Map<string, THREE.BufferGeometry>();
const rounds = new Map<string, THREE.BufferGeometry>();

/** Low-cost bevelled box, shared by size. */
function boxGeo(w: number, h: number, d: number, bevel?: number): THREE.BufferGeometry {
  const r = bevel ?? Math.min(0.03, Math.min(w, h, d) * 0.24);
  const key = `${w.toFixed(3)},${h.toFixed(3)},${d.toFixed(3)},${r.toFixed(3)}`;
  let g = boxes.get(key);
  if (!g) boxes.set(key, (g = Math.min(w, h, d) < 0.045 ? new THREE.BoxGeometry(w, h, d) : bevelBox(w, h, d, r, r > 0.05 ? 2 : 1)));
  return g;
}

function roundGeo(rt: number, rb: number, h: number, seg: number, bevel?: number): THREE.BufferGeometry {
  const key = `${rt},${rb},${h},${seg},${bevel}`;
  let g = rounds.get(key);
  if (!g) {
    // Rounded rims only where they're big enough to catch the light.
    const r = Math.max(rt, rb);
    g = r < 0.05 ? new THREE.CylinderGeometry(rt, rb, h, seg) : bevelCylinder(rt, rb, h, seg, bevel, r < 0.12 ? 1 : 2);
    rounds.set(key, g);
  }
  return g;
}

export const shade = (color: number, k: number): number => new THREE.Color(color).multiplyScalar(k).getHex();

/** Repeatable 0..1 noise from an integer. */
export const chance = (i: number): number => {
  const s = Math.sin(i * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
};

export class Kit {
  readonly model = new Model();
  private frame = new THREE.Matrix4();
  private rolls = 0;

  /** Everything added inside `fn` is placed relative to `at` / `rot`. */
  within(at: V3, rot: V3, fn: () => void, scale: number | V3 = 1): this {
    const outer = this.frame;
    this.frame = outer.clone().multiply(matrix({ at, rot, scale }));
    fn();
    this.frame = outer;
    return this;
  }

  /** Next value of a fixed random sequence, for hand-made irregularity. */
  roll(): number {
    return chance(++this.rolls);
  }

  /** Random number in -k..k. */
  jitter(k: number): number {
    return (this.roll() * 2 - 1) * k;
  }

  add(geo: THREE.BufferGeometry, color: number, o: PartOptions = {}): this {
    // Everything here is built at the detail it needs, so skip the automatic smoothing of stock shapes.
    Object.assign(geo, { type: 'BufferGeometry' });
    this.model.add(geo, color, this.resolve(o));
    return this;
  }

  /** The part, and its mirror image across x = 0. */
  pair(geo: THREE.BufferGeometry, color: number, o: PartOptions): this {
    const [x, y, z] = o.at ?? [0, 0, 0];
    const [rx, ry, rz] = o.rot ?? [0, 0, 0];
    this.add(geo, color, o);
    return this.add(geo, color, { ...o, at: [-x, y, z], rot: [rx, -ry, -rz] });
  }

  sculpt(sdf: Sdf, color: number, o: SculptPart): this {
    this.model.sculpt(sdf, color, { ...o, ...this.resolve(o) });
    return this;
  }

  /** Wooden plank; grain follows its longest side wherever it points. */
  plank(size: V3, color: number, at: V3, rot: V3 = [0, 0, 0], o: PlankOptions = {}): this {
    const long = size[0] >= size[1] && size[0] >= size[2] ? 0 : size[2] >= size[1] ? 2 : 1;
    return this.add(boxGeo(...(size as [number, number, number]), o.bevel), color, { finish: 'wood', grain: this.axis(long, rot), ...o, at, rot });
  }

  /** Round pole standing on y, before `rot`. */
  pole(rTop: number, rBottom: number, h: number, color: number, at: V3, rot: V3 = [0, 0, 0], o: PartOptions & { seg?: number; bevel?: number } = {}): this {
    const { seg = 16, bevel, ...part } = o;
    return this.add(roundGeo(rTop, rBottom, h, seg, bevel), color, { finish: 'wood', grain: this.axis(1, rot), ...part, at, rot });
  }

  /** Pole from one point to another. */
  strut(a: V3, b: V3, r: number, color: number, o: PartOptions & { seg?: number; rEnd?: number } = {}): this {
    const va = new THREE.Vector3(...a);
    const vb = new THREE.Vector3(...b);
    const dir = vb.clone().sub(va);
    const len = dir.length();
    const e = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.divideScalar(len)));
    const mid = va.add(vb).multiplyScalar(0.5);
    const { rEnd, ...rest } = o;
    return this.pole(rEnd ?? r, r, len, color, [mid.x, mid.y, mid.z], [e.x, e.y, e.z], { seg: 10, ...rest });
  }

  /** Local frame at `a` whose +y points at `b`. */
  strutted(a: V3, b: V3, fn: () => void): this {
    const dir = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize();
    const e = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir));
    return this.within(a, [e.x, e.y, e.z], fn);
  }

  metal(geo: THREE.BufferGeometry, color: number, o: PartOptions = {}): this {
    return this.add(geo, color, { finish: 'metal', roughness: 0.42, ...o });
  }

  /** Many plain boxes in one part: shingles, bricks, siding, pebbled footings. */
  slabs(list: Slab[], color: number, o: PartOptions = {}): this {
    const pos = new Float32Array(list.length * 72);
    const nor = new Float32Array(list.length * 72);
    const index = new Uint32Array(list.length * 36);
    const unit = new THREE.BoxGeometry(1, 1, 1);
    const up = unit.getAttribute('position');
    const un = unit.getAttribute('normal');
    const v = new THREE.Vector3();
    const n = new THREE.Vector3();
    const q = new THREE.Quaternion();
    list.forEach((s, i) => {
      q.setFromEuler(new THREE.Euler(...(s.rot ?? [0, 0, 0])));
      for (let k = 0; k < 24; k++) {
        v.fromBufferAttribute(up, k);
        v.set(v.x * s.size[0], v.y * s.size[1], v.z * s.size[2]).applyQuaternion(q);
        n.fromBufferAttribute(un, k).applyQuaternion(q);
        pos.set([v.x + s.at[0], v.y + s.at[1], v.z + s.at[2]], (i * 24 + k) * 3);
        nor.set([n.x, n.y, n.z], (i * 24 + k) * 3);
      }
      for (let k = 0; k < 36; k++) index[i * 36 + k] = unit.index!.getX(k) + i * 24;
    });
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    geo.setIndex(new THREE.BufferAttribute(index, 1));
    let vertex = 0;
    const paint: Paint = (c, x, y, z) => {
      c.multiplyScalar(list[Math.floor(vertex++ / 24)].tint ?? 1);
      o.paint?.(c, x, y, z);
    };
    return this.add(geo, color, { ...o, paint });
  }

  /**
   * Hand-split shingles over a panel lying in XZ: x along the ridge, +z down
   * the slope, y out of the roof.
   */
  shingles(w: number, len: number, color: number, at: V3, rot: V3, o: PartOptions & { tile?: number } = {}): this {
    const { tile = 0.3, ...part } = o;
    const rows = Math.max(2, Math.round(len / tile));
    const step = len / rows;
    const list: Slab[] = [];
    for (let r = 0; r < rows; r++) {
      const cols = Math.max(2, Math.round(w / (tile * 0.82)));
      const cw = w / cols;
      for (let c = 0; c < cols + (r % 2); c++) {
        const x = -w / 2 + (c + (r % 2 ? 0 : 0.5)) * cw;
        const edge = r % 2 && (c === 0 || c === cols);
        const sw = edge ? cw * 0.5 : cw;
        list.push({
          size: [sw * 0.94, 0.045, step * 1.3],
          at: [edge ? x + (c === 0 ? 1 : -1) * cw * 0.25 : x, 0.03 + this.roll() * 0.012, -len / 2 + (r + 0.5) * step + this.jitter(0.02)],
          rot: [0.11, this.jitter(0.03), 0],
          tint: 0.78 + this.roll() * 0.4,
        });
      }
    }
    this.within(at, rot, () => {
      this.plank([w, 0.06, len], shade(color, 0.6), [0, -0.02, 0]);
      this.slabs(list, color, { finish: 'wood', grain: this.axis(2), ...part });
    });
    return this;
  }

  /** Lapped boards covering a wall that faces +z. `half(y)` is the half-width at a height above the base. */
  siding(h: number, half: (y: number) => number, color: number, at: V3, ry = 0, o: PartOptions & { row?: number } = {}): this {
    const { row = 0.21, ...part } = o;
    const rows = Math.max(1, Math.round(h / row));
    const step = h / rows;
    const list: Slab[] = [];
    for (let r = 0; r < rows; r++) {
      const w = half((r + 0.5) * step) * 2;
      if (w < 0.06) continue;
      // Split long runs so the joints stagger like real boards.
      const cut = w > 1.6 ? 0.3 + this.roll() * 0.4 : 1;
      const run = (x0: number, x1: number) =>
        list.push({ size: [x1 - x0 - 0.008, step * 1.14, 0.04], at: [(x0 + x1) / 2, (r + 0.5) * step, 0.02], rot: [-0.13, 0, 0], tint: 0.86 + this.roll() * 0.24 });
      run(-w / 2, -w / 2 + w * cut);
      if (cut < 1) run(-w / 2 + w * cut, w / 2);
    }
    return this.within(at, [0, ry, 0], () => void this.slabs(list, color, { finish: 'wood', grain: this.axis(0), roughness: 0.6, ...part }));
  }

  /** Coursed bricks or stone blocks facing +z; the mortar is whatever stands behind. */
  bricks(w: number, h: number, color: number, at: V3, ry = 0, o: PartOptions & { bw?: number; bh?: number } = {}): this {
    const { bw = 0.26, bh = 0.12, ...part } = o;
    const rows = Math.max(1, Math.round(h / bh));
    const cols = Math.max(1, Math.round(w / bw));
    const [rh, cw] = [h / rows, w / cols];
    const list: Slab[] = [];
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols + (r % 2); c++) {
        const edge = r % 2 && (c === 0 || c === cols);
        const x = -w / 2 + (c + (r % 2 ? 0 : 0.5)) * cw + (edge ? (c === 0 ? 1 : -1) * cw * 0.25 : 0);
        list.push({ size: [cw * (edge ? 0.5 : 1) - 0.022, rh - 0.022, 0.06], at: [x, (r + 0.5) * rh, this.roll() * 0.014], tint: 0.8 + this.roll() * 0.38 });
      }
    }
    return this.within(at, [0, ry, 0], () => void this.slabs(list, color, { finish: 'stone', ...part }));
  }

  /** Flat outline extruded toward +z with softened edges. */
  cut(shape: THREE.Shape, depth: number, color: number, o: PartOptions & { bevel?: number; curve?: number } = {}): this {
    const { bevel = 0.02, curve = 14, ...part } = o;
    const geo = new THREE.ExtrudeGeometry(shape, { depth: Math.max(0.001, depth - bevel * 2), bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelOffset: -bevel, bevelSegments: 2, curveSegments: curve });
    geo.translate(0, 0, bevel);
    return this.add(geo, color, part);
  }

  /** Solid of revolution from [radius, y] pairs, smoothed. */
  turned(profile: [number, number][], color: number, o: PartOptions & { seg?: number } = {}): this {
    const { seg = 20, ...part } = o;
    return this.add(new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), seg), color, { finish: 'wood', ...part });
  }

  tube(pts: V3[], r: number, color: number, o: PartOptions & { seg?: number; sides?: number } = {}): this {
    const { seg = pts.length * 5, sides = 8, ...part } = o;
    return this.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))), seg, r, sides), color, part);
  }

  /** Carved slab-serif lettering standing out toward +z, centred on `at`. */
  letters(text: string, h: number, color: number, at: V3, o: PartOptions & { maxW?: number; depth?: number } = {}): this {
    const { maxW = Infinity, depth = 0.06, ...part } = o;
    const glyphs = [...text].map((ch) => GLYPHS[ch] ?? GLYPHS[' ']);
    const gap = 0.13;
    const total = glyphs.reduce((n, g) => n + g.w + gap, -gap);
    const squeeze = Math.min(1, maxW / (total * h));
    const shapes: THREE.Shape[] = [];
    let x = -total / 2;
    for (const g of glyphs) {
      for (const poly of g.polys) shapes.push(new THREE.Shape(poly.map(([px, py]) => new THREE.Vector2((px + x) * h * squeeze, (py - 0.5) * h))));
      x += g.w + gap;
    }
    const geo = new THREE.ExtrudeGeometry(shapes, { depth, bevelEnabled: true, bevelSize: 0.008, bevelThickness: 0.012, bevelSegments: 1 });
    return this.add(geo, color, { roughness: 0.35, ...part, at });
  }

  /**
   * Landscape-sized sculpting. `tint` sees the surface normal and how open the
   * spot is (1 = exposed, 0 = deep crease) as well as the position.
   */
  rock(sdf: Sdf, o: SculptOptions, tint: (c: THREE.Color, x: number, y: number, z: number, up: number, open: number) => void, part: PartOptions = {}): this {
    const geo = sculpt(sdf, o);
    const p = geo.getAttribute('position');
    const n = geo.getAttribute('normal');
    // `occlusion` probes centimetres out; scale the field so it sees whole ledges.
    const s = 0.017 / (o.cell ?? 0.3);
    const small: Sdf = (x, y, z) => sdf(x / s, y / s, z / s) * s;
    let i = 0;
    const paint: Paint = (c, x, y, z) => {
      const open = occlusion(small, x * s, y * s, z * s, n.getX(i), n.getY(i), n.getZ(i));
      tint(c, x, y, z, n.getY(i++), open);
    };
    if (p.count === 0) return this;
    return this.add(geo, 0xffffff, { finish: 'earth', ...part, paint });
  }

  private axis(local: 0 | 1 | 2, rot: V3 = [0, 0, 0]): 'x' | 'y' | 'z' {
    const v = new THREE.Vector3().setComponent(local, 1).applyEuler(new THREE.Euler(...rot)).transformDirection(this.frame);
    const a = [Math.abs(v.x), Math.abs(v.y), Math.abs(v.z)];
    return AXES[a.indexOf(Math.max(...a))];
  }

  private resolve(o: PartOptions): PartOptions {
    const m = this.frame.clone().multiply(matrix(o));
    const p = new THREE.Vector3();
    const q = new THREE.Quaternion();
    const s = new THREE.Vector3();
    m.decompose(p, q, s);
    const e = new THREE.Euler().setFromQuaternion(q);
    return { ...o, at: [p.x, p.y, p.z], rot: [e.x, e.y, e.z], scale: [s.x, s.y, s.z] };
  }
}

function matrix(o: { at?: V3; rot?: V3; scale?: V3 | number }): THREE.Matrix4 {
  const s = o.scale ?? 1;
  return new THREE.Matrix4().compose(
    new THREE.Vector3(...(o.at ?? [0, 0, 0])),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(...(o.rot ?? [0, 0, 0]))),
    typeof s === 'number' ? new THREE.Vector3(s, s, s) : new THREE.Vector3(...s),
  );
}

// ------------------------------------------------------------------ lettering

type Pt = [number, number];
interface Glyph {
  w: number;
  polys: Pt[][];
}

/** Stem and hairline thickness, serif overhang, on a letter one unit tall. */
const [STEM, HAIR, SERIF] = [0.23, 0.15, 0.07];

const rect = (x0: number, y0: number, x1: number, y1: number): Pt[] => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
/** Upright with slab feet, left edge at x. */
const stem = (x: number, y0 = 0, y1 = 1, feet = 3): Pt[][] => [
  rect(x, y0, x + STEM, y1),
  ...(feet & 1 ? [rect(x - SERIF, y0, x + STEM + SERIF, y0 + HAIR)] : []),
  ...(feet & 2 ? [rect(x - SERIF, y1 - HAIR, x + STEM + SERIF, y1)] : []),
];
/** Slanted stroke between two left edges. */
const slant = (x0: number, y0: number, x1: number, y1: number, t = STEM): Pt[] => [[x0, y0], [x0 + t, y0], [x1 + t, y1], [x1, y1]];
/** Curved stroke: thick at the sides, thin at top and bottom. */
const bow = (cx: number, cy: number, rx: number, ry: number, from: number, to: number): Pt[] => {
  const n = Math.max(6, Math.round(Math.abs(to - from) / 15));
  const at = (i: number) => ((from + ((to - from) * i) / n) * Math.PI) / 180;
  const pts: Pt[] = [];
  for (let i = 0; i <= n; i++) pts.push([cx + Math.cos(at(i)) * rx, cy + Math.sin(at(i)) * ry]);
  for (let i = n; i >= 0; i--) pts.push([cx + Math.cos(at(i)) * (rx - STEM), cy + Math.sin(at(i)) * (ry - HAIR)]);
  return pts;
};
/** Two half-rings: a full ring is not a simple outline. */
const ring = (cx: number, cy: number, rx: number, ry: number): Pt[][] => [bow(cx, cy, rx, ry, -90, 90), bow(cx, cy, rx, ry, 90, 270)];

const GLYPHS: Record<string, Glyph> = {
  ' ': { w: 0.3, polys: [] },
  A: { w: 0.94, polys: [slant(0.06, 0, 0.32, 1), slant(0.65, 0, 0.39, 1), rect(0.25, 0.24, 0.68, 0.24 + HAIR), rect(0, 0, 0.35, HAIR), rect(0.59, 0, 0.94, HAIR)] },
  B: { w: 0.78, polys: [...stem(SERIF), bow(0.4, 0.75, 0.33, 0.25, -90, 90), bow(0.4, 0.28, 0.38, 0.28, -90, 90), rect(SERIF, 0, 0.4, HAIR), rect(SERIF, 1 - HAIR, 0.4, 1), rect(SERIF, 0.45, 0.42, 0.56)] },
  C: { w: 0.8, polys: [bow(0.42, 0.5, 0.42, 0.5, 48, 312), rect(0.6, 0.62, 0.76, 0.92), rect(0.6, 0.1, 0.76, 0.3)] },
  D: { w: 0.86, polys: [...stem(SERIF), bow(0.4, 0.5, 0.46, 0.5, -90, 90), rect(SERIF, 0, 0.4, HAIR), rect(SERIF, 1 - HAIR, 0.4, 1)] },
  E: { w: 0.76, polys: [...stem(SERIF), rect(SERIF, 0, 0.76, HAIR), rect(SERIF, 1 - HAIR, 0.74, 1), rect(SERIF, 0.43, 0.58, 0.57), rect(0.64, 0, 0.76, 0.3), rect(0.62, 0.72, 0.74, 1), rect(0.5, 0.34, 0.6, 0.66)] },
  F: { w: 0.74, polys: [...stem(SERIF), rect(SERIF, 1 - HAIR, 0.74, 1), rect(SERIF, 0.43, 0.58, 0.57), rect(0.62, 0.7, 0.74, 1), rect(0.5, 0.34, 0.6, 0.66)] },
  G: { w: 0.86, polys: [bow(0.42, 0.5, 0.42, 0.5, 48, 330), rect(0.6, 0.62, 0.76, 0.92), rect(0.57, 0.08, 0.79, 0.48), rect(0.46, 0.36, 0.86, 0.5)] },
  H: { w: 0.98, polys: [...stem(SERIF), ...stem(0.98 - SERIF - STEM), rect(0.2, 0.42, 0.78, 0.57)] },
  I: { w: 0.37, polys: stem(SERIF) },
  K: { w: 0.94, polys: [...stem(SERIF), slant(0.24, 0.42, 0.62, 1), slant(0.64, 0, 0.32, 0.56), rect(0.52, 1 - HAIR, 0.92, 1), rect(0.56, 0, 0.94, HAIR)] },
  L: { w: 0.74, polys: [...stem(SERIF), rect(SERIF, 0, 0.74, HAIR), rect(0.62, 0, 0.74, 0.32)] },
  M: { w: 1.14, polys: [...stem(SERIF), ...stem(1.14 - SERIF - STEM), slant(0.44, 0.1, 0.1, 1), slant(0.47, 0.1, 0.81, 1)] },
  N: { w: 0.98, polys: [...stem(SERIF, 0, 1), ...stem(0.98 - SERIF - STEM, 0, 1, 2), slant(0.66, 0, 0.1, 1)] },
  O: { w: 0.88, polys: ring(0.44, 0.5, 0.44, 0.5) },
  P: { w: 0.78, polys: [...stem(SERIF), bow(0.4, 0.71, 0.38, 0.29, -90, 90), rect(SERIF, 1 - HAIR, 0.4, 1), rect(SERIF, 0.42, 0.4, 0.42 + HAIR)] },
  R: { w: 0.9, polys: [...stem(SERIF), bow(0.4, 0.72, 0.36, 0.28, -90, 90), rect(SERIF, 1 - HAIR, 0.4, 1), rect(SERIF, 0.44, 0.4, 0.44 + HAIR), slant(0.6, 0, 0.34, 0.5), rect(0.56, 0, 0.9, HAIR)] },
  S: { w: 0.74, polys: [bow(0.37, 0.72, 0.36, 0.28, 25, 270), bow(0.37, 0.285, 0.37, 0.285, -155, 90)] },
  T: { w: 0.86, polys: [...stem(0.315, 0, 1, 1), rect(0, 1 - HAIR, 0.86, 1), rect(0, 0.66, 0.13, 1), rect(0.73, 0.66, 0.86, 1)] },
  U: { w: 0.96, polys: [...stem(SERIF, 0.36, 1, 2), ...stem(0.96 - SERIF - STEM, 0.36, 1, 2), bow(0.48, 0.38, 0.41, 0.38, 180, 360)] },
  V: { w: 0.94, polys: [slant(0.35, 0, 0.06, 1), slant(0.36, 0, 0.65, 1), rect(0, 1 - HAIR, 0.35, 1), rect(0.59, 1 - HAIR, 0.94, 1)] },
  W: { w: 1.28, polys: [slant(0.28, 0, 0.06, 1), slant(0.29, 0, 0.5, 0.9), slant(0.75, 0, 0.55, 0.9), slant(0.76, 0, 0.99, 1), rect(0, 1 - HAIR, 0.35, 1), rect(0.93, 1 - HAIR, 1.28, 1)] },
  X: { w: 0.96, polys: [slant(0, 0, 0.62, 1), slant(0.62, 0, 0, 1), rect(0, 1 - HAIR, 0.36, 1), rect(0.6, 1 - HAIR, 0.96, 1), rect(0, 0, 0.36, HAIR), rect(0.6, 0, 0.96, HAIR)] },
  Y: { w: 0.92, polys: [...stem(0.345, 0, 0.5, 1), slant(0.345, 0.42, 0.05, 1), slant(0.345, 0.42, 0.64, 1), rect(0, 1 - HAIR, 0.34, 1), rect(0.58, 1 - HAIR, 0.92, 1)] },
  $: { w: 0.74, polys: [bow(0.37, 0.68, 0.34, 0.24, 25, 270), bow(0.37, 0.315, 0.35, 0.245, -155, 90), rect(0.32, -0.06, 0.42, 1.06)] },
  '4': { w: 0.8, polys: [...stem(0.42, 0, 1, 1), slant(0, 0.24, 0.4, 1, 0.2), rect(0, 0.22, 0.8, 0.22 + HAIR)] },
  '.': { w: 0.24, polys: [rect(0.02, 0, 0.22, 0.2)] },
};

// ------------------------------------------------------------------ finished props

const cache = new Map<string, THREE.BufferGeometry>();

/** A prop's geometry, built once. `warp` bends the finished shape in place. */
export function propGeometry(key: string, build: (k: Kit) => void, warp?: (p: THREE.Vector3) => void): THREE.BufferGeometry {
  let geo = cache.get(key);
  if (!geo) {
    const k = new Kit();
    build(k);
    geo = k.model.geometry();
    if (warp) {
      const pos = geo.getAttribute('position');
      const v = new THREE.Vector3();
      for (let i = 0; i < pos.count; i++) {
        warp(v.fromBufferAttribute(pos, i));
        pos.setXYZ(i, v.x, v.y, v.z);
      }
    }
    geo.name = key;
    cache.set(key, geo);
  }
  return geo;
}

/** One prop in one draw call. */
export function prop(key: string, build: (k: Kit) => void, warp?: (p: THREE.Vector3) => void): THREE.Mesh {
  return modelMesh(propGeometry(key, build, warp));
}

export interface Spot {
  x: number;
  y?: number;
  z: number;
  s?: number;
  /** Extra vertical stretch. */
  sy?: number;
  ry?: number;
  tilt?: number;
}

/** Any number of the same prop in one draw call. */
export function many(key: string, build: (k: Kit) => void, spots: Spot[], shadow = true): THREE.InstancedMesh {
  const base = prop(key, build);
  const mesh = new THREE.InstancedMesh(base.geometry, base.material, spots.length);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  spots.forEach((p, i) => {
    const sc = p.s ?? 1;
    q.setFromEuler(e.set(p.tilt ?? 0, p.ry ?? 0, 0, 'YXZ'));
    mesh.setMatrixAt(i, m.compose(new THREE.Vector3(p.x, p.y ?? 0, p.z), q, new THREE.Vector3(sc, sc * (p.sy ?? 1), sc)));
  });
  mesh.castShadow = shadow;
  mesh.receiveShadow = true;
  return mesh;
}

/** The same, split into columns so the ones off screen aren't drawn. */
export function strew(key: string, build: (k: Kit) => void, spots: Spot[], shadow = true): THREE.Group {
  const g = new THREE.Group();
  for (let c = -2; c <= 2; c++) {
    const here = spots.filter((p) => Math.max(-2, Math.min(2, Math.round(p.x / 16))) === c);
    if (here.length) g.add(many(key, build, here, shadow));
  }
  return g;
}

export function put<T extends THREE.Object3D>(parent: THREE.Object3D, o: T, x = 0, y = 0, z = 0, ry = 0): T {
  o.position.set(x, y, z);
  if (ry) o.rotation.y = ry;
  parent.add(o);
  return o;
}

/** Warm halo for a lantern or fire. */
export function halo(size: number, opacity: number, color = 0xff9a3c): THREE.Sprite {
  return glowSprite(color, size, opacity);
}

let puffTexture: THREE.CanvasTexture | null = null;

/** Soft, lumpy puff with a lit top and a shaded belly. */
function puffMap(): THREE.CanvasTexture {
  if (puffTexture) return puffTexture;
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d')!;
  for (let i = 0; i < 26; i++) {
    const a = chance(i) * Math.PI * 2;
    const d = Math.sqrt(chance(i + 50)) * 30;
    const [x, y, r] = [64 + Math.cos(a) * d, 64 + Math.sin(a) * d, 16 + chance(i + 90) * 16];
    const lit = Math.round(255 - Math.max(0, Math.sin(a) * d) * 1.6);
    const grad = g.createRadialGradient(x - 3, y - 5, 0, x, y, r);
    grad.addColorStop(0, `rgba(${lit},${lit},${lit},0.55)`);
    grad.addColorStop(1, `rgba(${lit},${lit},${lit},0)`);
    g.fillStyle = grad;
    g.fillRect(0, 0, 128, 128);
  }
  puffTexture = new THREE.CanvasTexture(c);
  puffTexture.colorSpace = THREE.SRGBColorSpace;
  return puffTexture;
}

/** Rising smoke, steam or dust. Placed by the clock alone, so peers agree. */
export class Plume {
  readonly group = new THREE.Group();
  private puffs: THREE.Sprite[] = [];
  /**
   * Set this, and leave the group where it is, for a source that moves: each
   * puff stays where it was let go, so a running engine leaves a trail.
   */
  source: THREE.Vector3 | null = null;
  private born: { cycle: number; at: THREE.Vector3 }[] = [];

  constructor(private o: { count: number; size: number; rise: number; rate: number; color?: number; drift?: V3; opacity?: number }) {
    for (let i = 0; i < o.count; i++) {
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: puffMap(), color: o.color ?? 0xffffff, transparent: true, depthWrite: false }));
      this.puffs.push(sp);
      this.group.add(sp);
    }
  }

  update(t: number): void {
    const { count, size, rise, rate, drift = [0.6, 0, 0], opacity = 0.85 } = this.o;
    this.puffs.forEach((p, i) => {
      const n = t * rate + i / count;
      const k = n % 1;
      const turn = chance(Math.floor(n) * 7 + i);
      const spread = k * rise;
      p.position.set((drift[0] + (turn - 0.5) * 0.3) * spread, rise * k, (drift[2] + (turn - 0.5) * 0.2) * spread);
      if (this.source) {
        const b = (this.born[i] ??= { cycle: NaN, at: this.source.clone() });
        if (b.cycle !== Math.floor(n)) b.at.copy(this.source);
        b.cycle = Math.floor(n);
        p.position.add(b.at);
      }
      p.scale.setScalar(size * (0.5 + k * 1.9));
      p.material.rotation = turn * 6 + k * (turn - 0.5);
      p.material.opacity = Math.min(1, k * 8) * (1 - k) ** 1.2 * opacity;
    });
  }
}

export const smooth = THREE.MathUtils.smoothstep;
export type { Finish, Sdf, V3 };
