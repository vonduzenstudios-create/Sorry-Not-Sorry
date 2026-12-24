import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { FINISHES, type Finish } from '../render/detail';
import { Model, modelMesh } from '../render/model';
import type { V3 } from '../render/sculpt';
import { finishCode, SurfaceMaterial } from '../render/toon';

/*
 * Building blocks for Hollow Hill Manor: a collector for thousands of small
 * hand-placed pieces (slates, siding, leaves), a few shapes that recur across
 * the grounds, and the swaying material used by anything that grows.
 */

export const Tone = {
  siding: 0x6d5688,
  sidingDark: 0x4f3d6b,
  trim: 0xe2d3b8,
  slate: 0x35466b,
  slateDark: 0x26304f,
  copper: 0x3f9c88,
  stone: 0x8d8798,
  stoneDark: 0x5f5a70,
  iron: 0x2c2a3a,
  brass: 0xe0a23c,
  bark: 0x5a4238,
  wood: 0x8a5a3a,
  woodDark: 0x573523,
  hedge: 0x2f6b3e,
  moss: 0x5d7d38,
  pumpkin: 0xf0701a,
  candle: 0xffa63d,
  wisp: 0x4dffc8,
  bone: 0xf1e6cf,
} as const;

export type Rand = () => number;

export const jitter = (color: number, rand: Rand, amount = 0.12): number => {
  const c = new THREE.Color(color);
  c.multiplyScalar(1 + (rand() - 0.5) * 2 * amount);
  return c.getHex();
};

const va = new THREE.Vector3();
const vb = new THREE.Vector3();
const vn = new THREE.Vector3();
const vc = new THREE.Color();

/**
 * Collects flat-shaded slivers straight into one geometry, in the same vertex
 * layout as `Model`. Far cheaper than a `Model` part for each when a roof
 * needs two thousand slates.
 */
export class Scraps {
  private pos: number[] = [];
  private nor: number[] = [];
  private col: number[] = [];
  private sur: number[] = [];
  private idx: number[] = [];
  private surf: number[];

  constructor(finish: Finish = 'plain', o: { grain?: 'x' | 'y' | 'z'; roughness?: number; glow?: number } = {}) {
    const f = FINISHES[finish];
    this.surf = [finishCode(finish, o.grain), o.roughness ?? f.roughness, f.metalness, o.glow ?? 0];
  }

  /** Corners run counter-clockwise seen from the front. */
  quad(a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, d: THREE.Vector3, color: number, normal?: THREE.Vector3): void {
    if (normal) vn.copy(normal);
    else vn.crossVectors(va.subVectors(b, a), vb.subVectors(d, a)).normalize();
    vc.setHex(color);
    const at = this.pos.length / 3;
    for (const p of [a, b, c, d]) {
      this.pos.push(p.x, p.y, p.z);
      this.nor.push(vn.x, vn.y, vn.z);
      this.col.push(vc.r, vc.g, vc.b);
      this.sur.push(...this.surf);
    }
    this.idx.push(at, at + 1, at + 2, at, at + 2, at + 3);
  }

  /** A thin slab lying on a surface: `right` x `up` spans it, `out` is its thickness. No underside. */
  slab(c: THREE.Vector3, right: THREE.Vector3, up: THREE.Vector3, out: THREE.Vector3, color: number): void {
    const p = (r: number, u: number, o: number) => c.clone().addScaledVector(right, r).addScaledVector(up, u).addScaledVector(out, o);
    const [a, b, d, e] = [p(-1, -1, 1), p(1, -1, 1), p(1, 1, 1), p(-1, 1, 1)];
    const [f, g, h, i] = [p(-1, -1, 0), p(1, -1, 0), p(1, 1, 0), p(-1, 1, 0)];
    this.quad(a, b, d, e, color);
    this.quad(f, g, b, a, color);
    this.quad(g, h, d, b, color);
    this.quad(i, f, a, e, color);
  }

  /** One leaf at `p`, shaded as if it were part of a surface facing `out`. */
  leaf(p: THREE.Vector3, out: THREE.Vector3, size: number, color: number, rand: Rand): void {
    const n = out.clone().add(new THREE.Vector3(rand() - 0.5, rand() - 0.5, rand() - 0.5).multiplyScalar(1.5)).normalize();
    const side = new THREE.Vector3(rand() - 0.5, rand() - 0.5, rand() - 0.5).cross(n).normalize().multiplyScalar(size * 0.36);
    const tip = side.clone().cross(n).normalize().multiplyScalar(size * 0.62);
    const shade = out.clone().lerp(n, 0.3).normalize();
    this.quad(p.clone().sub(tip), p.clone().add(side), p.clone().add(tip), p.clone().sub(side), color, shade);
  }

  geometry(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.setAttribute('surf', new THREE.Float32BufferAttribute(this.sur, 4));
    g.setIndex(this.idx);
    return g;
  }
}

/** Joins Models and Scraps into one geometry. */
export function fuse(...parts: (Model | Scraps)[]): THREE.BufferGeometry {
  return mergeGeometries(parts.map((p) => p.geometry()));
}

const cache = new Map<string, THREE.BufferGeometry>();

/** Builds a geometry once per key, for the life of the page. */
export function once(key: string, build: () => THREE.BufferGeometry): THREE.BufferGeometry {
  let g = cache.get(key);
  if (!g) cache.set(key, (g = build()));
  return g;
}

/** `once` plus a shadow-casting mesh around it. */
export function kitMesh(key: string, build: () => THREE.BufferGeometry): THREE.Mesh {
  return modelMesh(once(`manor:${key}`, build));
}

export const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

/**
 * Lays overlapping slates over a roof slope given by its two eave corners and
 * two ridge corners (left to right seen from outside). `bell` above 1 makes
 * the slope kick out at the eaves and steepen toward the ridge.
 */
export function slates(
  s: Scraps,
  under: Scraps,
  rand: Rand,
  [el, er, rl, rr]: [THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3],
  o: { bell?: number; size?: number; color?: number; ragged?: number } = {},
): void {
  const size = o.size ?? 0.3;
  const bell = o.bell ?? 1;
  const color = o.color ?? Tone.slate;
  const at = (x: number, u: number): THREE.Vector3 => {
    const a = el.clone().lerp(er, x);
    const b = rl.clone().lerp(rr, x);
    const p = a.clone().lerp(b, u);
    p.y = a.y + (b.y - a.y) * Math.pow(u, bell);
    return p;
  };
  const len = at(0.5, 0).distanceTo(at(0.5, 0.5)) + at(0.5, 0.5).distanceTo(at(0.5, 1));
  const rows = Math.max(3, Math.round(len / (size * 0.8)));
  const right = er.clone().sub(el).normalize();
  for (let r = 0; r < rows; r++) {
    const u0 = r / rows;
    const u1 = (r + 1) / rows;
    const [a, b, c, d] = [at(0, u0), at(1, u0), at(1, u1), at(0, u1)];
    under.quad(a, b, c, d, Tone.slateDark);
    const up = at(0.5, u1).sub(at(0.5, u0));
    const rise = up.length();
    up.normalize();
    const out = right.clone().cross(up).normalize();
    const width = a.distanceTo(b);
    const n = Math.max(1, Math.round(width / size));
    for (let i = 0; i < n; i++) {
      if (rand() < (o.ragged ?? 0.012)) continue;
      const x = (i + 0.5 + (r % 2 ? 0.25 : -0.25)) / n;
      const p = at(Math.min(1 - 0.4 / n, Math.max(0.4 / n, x)), (u0 + u1) / 2);
      // Tail end lifted over the row below.
      const lift = up.clone().multiplyScalar(rise * 0.62).addScaledVector(out, -0.03);
      const skew = right.clone().multiplyScalar((width / n) * 0.47).addScaledVector(up, (rand() - 0.5) * 0.03);
      const k = rand();
      const tint = k < 0.06 ? 0x557a66 : k < 0.14 ? 0x4c4470 : color;
      s.slab(p.addScaledVector(out, 0.035), skew, lift, out.clone().multiplyScalar(0.028 + rand() * 0.018), jitter(tint, rand, 0.22));
    }
  }
}

/** Round witch-hat roof with a flared brim. */
export function slateCone(s: Scraps, under: Scraps, rand: Rand, c: THREE.Vector3, R: number, h: number, size = 0.26, color: number = Tone.slate): void {
  const rows = Math.round(Math.hypot(R, h) / (size * 0.8));
  const ring = (u: number, a: number) => V(c.x + Math.sin(a) * R * (1 - u), c.y + h * Math.pow(u, 1.45), c.z + Math.cos(a) * R * (1 - u));
  for (let r = 0; r < rows; r++) {
    const [u0, u1] = [r / rows, (r + 1) / rows];
    const n = Math.max(7, Math.round((Math.PI * 2 * R * (1 - u0)) / size));
    for (let i = 0; i < n; i++) {
      const a = ((i + (r % 2) * 0.5) / n) * Math.PI * 2;
      const da = Math.PI / n;
      under.quad(ring(u0, a - da), ring(u0, a + da), ring(u1, a + da), ring(u1, a - da), Tone.slateDark);
      const lo = ring(u0, a);
      const up = ring(u1, a).sub(lo);
      const right = V(Math.cos(a), 0, -Math.sin(a));
      const out = right.clone().cross(up).normalize();
      const w = R * (1 - (u0 + u1) / 2) * Math.sin(da) * 0.95;
      s.slab(lo.addScaledVector(up, 0.5).addScaledVector(out, 0.03), right.multiplyScalar(w), up.multiplyScalar(0.62).addScaledVector(out, -0.025), out.clone().multiplyScalar(0.028 + rand() * 0.015), jitter(color, rand, 0.22));
    }
  }
}

/** The house emblem: a long-tailed moth, wings spread, about 2 x `s` wide. */
export function mothShape(s: number): THREE.Shape {
  const p = new THREE.Shape();
  p.moveTo(0, s * 0.3);
  p.bezierCurveTo(s * 0.25, s * 0.55, s * 0.75, s * 0.85, s * 1.02, s * 0.62);
  p.bezierCurveTo(s * 0.98, s * 0.3, s * 0.7, s * 0.05, s * 0.42, -s * 0.02);
  p.bezierCurveTo(s * 0.62, -s * 0.2, s * 0.5, -s * 0.5, s * 0.62, -s * 0.9);
  p.bezierCurveTo(s * 0.36, -s * 0.78, s * 0.3, -s * 0.45, s * 0.08, -s * 0.2);
  p.lineTo(0, -s * 0.36);
  p.lineTo(-s * 0.08, -s * 0.2);
  p.bezierCurveTo(-s * 0.3, -s * 0.45, -s * 0.36, -s * 0.78, -s * 0.62, -s * 0.9);
  p.bezierCurveTo(-s * 0.5, -s * 0.5, -s * 0.62, -s * 0.2, -s * 0.42, -s * 0.02);
  p.bezierCurveTo(-s * 0.7, s * 0.05, -s * 0.98, s * 0.3, -s * 1.02, s * 0.62);
  p.bezierCurveTo(-s * 0.75, s * 0.85, -s * 0.25, s * 0.55, 0, s * 0.3);
  return p;
}

/** Slab cut from a shape, centred on z, with a soft edge. */
export function cut(shape: THREE.Shape, depth: number, bevel = 0.012): THREE.BufferGeometry {
  const g = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 2, curveSegments: 10 });
  g.translate(0, 0, -depth / 2);
  return g;
}

/** Pointed arch outline, `w` wide, `h` tall to the tip, base at y = 0. */
export function archPath<T extends THREE.Path>(p: T, w: number, h: number): T {
  const r = w / 2;
  const spring = h - w * 0.85;
  p.moveTo(-r, 0);
  p.lineTo(r, 0);
  p.lineTo(r, spring);
  p.quadraticCurveTo(r, spring + w * 0.5, 0, h);
  p.quadraticCurveTo(-r, spring + w * 0.5, -r, spring);
  p.closePath();
  return p;
}

export function tube(pts: V3[], r: number, seg = 24, sides = 7): THREE.BufferGeometry {
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => V(...p))), seg, r, sides);
}

/** Keeps a small part's own segment count; stock shapes get subdivided otherwise. */
export const plain = (geo: THREE.BufferGeometry): THREE.BufferGeometry => new THREE.BufferGeometry().copy(geo);

/** A lathe turned from (radius, height) pairs. */
export function turned(pts: [number, number][], seg = 24): THREE.BufferGeometry {
  return new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), seg);
}

/** Seconds on the board clock, shared by every moving shader on the grounds. */
export const clock = { value: 0 };

/** The shared surface with a breeze: vertices drift more the higher they are. */
export class SwayMaterial extends SurfaceMaterial {
  constructor(private amount = 0.05) {
    super({ color: 0xffffff, vertexColors: true, surf: true, side: THREE.DoubleSide });
  }

  override onBeforeCompile(shader: THREE.WebGLProgramParametersWithUniforms): void {
    super.onBeforeCompile(shader);
    shader.uniforms.uTime = clock;
    shader.uniforms.uSway = { value: this.amount };
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime;\nuniform float uSway;').replace(
      '#include <project_vertex>',
      /* glsl */ `
      {
        vec3 root = modelMatrix[3].xyz;
        #ifdef USE_INSTANCING
          root += instanceMatrix[3].xyz;
        #endif
        float gust = sin(uTime * 1.3 + root.x * 0.35 + root.z * 0.2 + position.x * 0.8) + 0.5 * sin(uTime * 3.1 + root.z + position.z * 2.0);
        transformed.x += gust * uSway * position.y;
        transformed.z += gust * uSway * 0.4 * position.y;
      }
      #include <project_vertex>`,
    );
    // Leaves are lit from both sides alike.
    shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_begin>', 'vec3 normal = normalize(vNormal);\nvec3 nonPerturbedNormal = normal;');
    shader.fragmentShader = shader.fragmentShader.replace('normalMatrix * detailSlope * faceDirection', 'normalMatrix * detailSlope * 0.4');
  }

  override customProgramCacheKey(): string {
    return 'manor-sway';
  }
}

export interface Spot {
  x: number;
  y?: number;
  z: number;
  s?: number;
  sy?: number;
  ry?: number;
  tilt?: number;
  color?: number;
}

/** Many copies of one geometry in a single draw. */
export function many(geo: THREE.BufferGeometry, spots: Spot[], o: { material?: THREE.Material; cast?: boolean } = {}): THREE.InstancedMesh {
  const base = modelMesh(geo);
  const mesh = new THREE.InstancedMesh(geo, o.material ?? (base.material as THREE.Material), spots.length);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  const tint = new THREE.Color();
  const colored = spots.some((p) => p.color !== undefined);
  spots.forEach((p, i) => {
    const s = p.s ?? 1;
    q.setFromEuler(e.set(p.tilt ?? 0, p.ry ?? 0, (p.tilt ?? 0) * 0.6));
    mesh.setMatrixAt(i, m.compose(va.set(p.x, p.y ?? 0, p.z), q, vb.set(s, s * (p.sy ?? 1), s)));
    if (colored) mesh.setColorAt(i, tint.setHex(p.color ?? 0xffffff));
  });
  mesh.castShadow = o.cast ?? true;
  mesh.receiveShadow = true;
  mesh.computeBoundingSphere();
  return mesh;
}
