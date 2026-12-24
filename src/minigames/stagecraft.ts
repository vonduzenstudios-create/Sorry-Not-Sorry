import * as THREE from 'three';
import { skyDome, SUN_DIR } from '../render/environment';
import { cachedModel, Model, type PartOptions } from '../render/model';
import { refineGeometry } from '../render/refine';
import { ellipsoid, ripple, type Sdf, type V3 } from '../render/sculpt';
import { mixedSurface, SurfaceMaterial } from '../render/toon';

/*
 * Set building for minigame arenas: lighting, open water, ground, and a stock
 * of props (barrels, lanterns, pines...) that all merge into one draw call.
 */

/** Repeatable scatter numbers. Never use the game's shared rng for looks. */
export function dice(seed: number): (lo?: number, hi?: number) => number {
  let a = seed * 7919 + 13;
  return (lo = 0, hi = 1) => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return lo + (((t ^ (t >>> 14)) >>> 0) / 4294967296) * (hi - lo);
  };
}

/** Gentle rolling noise, about -1..1. */
export const bumps = (x: number, z: number) => Math.sin(x * 1.3 + Math.sin(z * 0.9) * 1.4) * 0.5 + Math.sin(z * 1.7 - x * 0.6 + 2) * 0.32 + Math.sin(x * 3.1 + z * 2.3) * 0.18;

// ------------------------------------------------------------------ light

export interface Mood {
  sky: [top: number, bottom: number];
  clouds?: number;
  sun?: number;
  sunPower?: number;
  /** Direction toward the sun. */
  from?: V3;
  /** Sky fill: light from above, light bounced off the ground, and how much. */
  fill?: [above: number, below: number, power: number];
  /** Half-width of the area that gets shadows. */
  reach?: number;
  fog?: [color: number, near: number, far: number];
}

/** Sky, fill and one soft-shadowed key light, all tuned per arena. */
export function light(scene: THREE.Scene, m: Mood): THREE.DirectionalLight {
  const dir = m.from ? new THREE.Vector3(...m.from).normalize() : SUN_DIR;
  scene.add(skyDome(m.sky[0], m.sky[1], { clouds: m.clouds, sun: dir, sunColor: m.sun ?? 0xfff0d0 }));
  const [above, below, power] = m.fill ?? [0xdcebff, 0xe0b49c, 0.5];
  scene.add(new THREE.HemisphereLight(above, below, power));
  const sun = new THREE.DirectionalLight(m.sun ?? 0xffecd2, m.sunPower ?? 2.8);
  sun.position.copy(dir).multiplyScalar(30);
  sun.castShadow = true;
  sun.shadow.mapSize.set(4096, 4096);
  const s = m.reach ?? 16;
  Object.assign(sun.shadow.camera, { left: -s, right: s, top: s, bottom: -s, near: 1, far: 70 });
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.03;
  sun.shadow.radius = 3.5;
  scene.add(sun);
  if (m.fog) scene.fog = new THREE.Fog(...m.fog);
  return sun;
}

/** A small warm light for lanterns and lamps. No shadow, so a few are fine. */
export function glowLight(scene: THREE.Object3D, at: V3, color: number, power: number, reach: number): THREE.PointLight {
  const l = new THREE.PointLight(color, power, reach);
  l.position.set(...at);
  scene.add(l);
  return l;
}

// ------------------------------------------------------------------ sets

const box = new THREE.Box3();
const vec = new THREE.Vector3();

/** A `Model` that can place whole props: everything added inside `put` moves together. */
export class Stage extends Model {
  private base = new THREE.Matrix4();

  put(at: V3, turn: number | V3, scale: number, prop: (m: Stage) => void): this {
    const keep = this.base.clone();
    const rot = typeof turn === 'number' ? new THREE.Euler(0, turn, 0) : new THREE.Euler(...turn);
    this.base.multiply(new THREE.Matrix4().compose(new THREE.Vector3(...at), new THREE.Quaternion().setFromEuler(rot), new THREE.Vector3(scale, scale, scale)));
    prop(this);
    this.base.copy(keep);
    return this;
  }

  private world<T extends PartOptions>(o: T, wood: THREE.BufferGeometry | null): T {
    const s = o.scale ?? 1;
    const size = typeof s === 'number' ? new THREE.Vector3(s, s, s) : new THREE.Vector3(...s);
    const local = new THREE.Matrix4().compose(new THREE.Vector3(...(o.at ?? [0, 0, 0])), new THREE.Quaternion().setFromEuler(new THREE.Euler(...(o.rot ?? [0, 0, 0]))), size);
    const at = new THREE.Vector3();
    const q = new THREE.Quaternion();
    const scale = new THREE.Vector3();
    this.base.clone().multiply(local).decompose(at, q, scale);
    const e = new THREE.Euler().setFromQuaternion(q);
    const out = { ...o, at: at.toArray() as V3, rot: [e.x, e.y, e.z] as V3, scale: scale.toArray() as V3 };
    if (wood && !o.grain) {
      // Grain follows the longest side, wherever that side ends up pointing.
      wood.computeBoundingBox();
      box.copy(wood.boundingBox!).getSize(vec).multiply(size);
      const long = vec.x > vec.y && vec.x > vec.z ? new THREE.Vector3(1, 0, 0) : vec.z > vec.y ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(0, 1, 0);
      long.applyQuaternion(q);
      const [x, y, z] = [Math.abs(long.x), Math.abs(long.y), Math.abs(long.z)];
      out.grain = x > y && x > z ? 'x' : z > y ? 'z' : 'y';
    }
    return out;
  }

  override add(source: THREE.BufferGeometry, color: number, o: PartOptions = {}): this {
    const geo = refineGeometry(source);
    return super.add(geo, color, this.world(o, o.finish === 'wood' ? geo : null));
  }

  /** Solid of any shape without bevelling: cheap, for small or repeated bits. */
  rough(source: THREE.BufferGeometry, color: number, o: PartOptions = {}): this {
    const plain = new THREE.BufferGeometry().copy(source);
    return super.add(plain, color, this.world(o, o.finish === 'wood' ? plain : null));
  }

  override sculpt(sdf: Sdf, color: number, o: Parameters<Model['sculpt']>[2]): this {
    return super.sculpt(sdf, color, this.world(o, null));
  }

  /** A rope, pipe or wire through the given points. */
  tube(pts: V3[], r: number, color: number, o: PartOptions = {}, sides = 8, steps = pts.length * 5): this {
    const curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)));
    return this.add(new THREE.TubeGeometry(curve, steps, r, sides), color, o);
  }
}

/** One mesh for a whole set, built once per key. */
export function buildSet(key: string, build: (m: Stage) => void): THREE.Mesh {
  return cachedModel(key, () => {
    const m = new Stage();
    build(m);
    return m;
  });
}

export interface Spot {
  at: V3;
  turn?: number;
  scale?: number | V3;
  /** Multiplies the model's colors. */
  tint?: number;
}

/** Many copies of one model in a single draw. */
export function scatter(key: string, build: (m: Stage) => void, spots: Spot[]): THREE.InstancedMesh {
  const geo = buildSet(key, build).geometry;
  const mesh = new THREE.InstancedMesh(geo, mixedSurface(), spots.length);
  const o = new THREE.Object3D();
  const c = new THREE.Color();
  spots.forEach((s, i) => {
    o.position.set(...s.at);
    o.rotation.y = s.turn ?? 0;
    if (typeof s.scale === 'object') o.scale.set(...s.scale);
    else o.scale.setScalar(s.scale ?? 1);
    o.updateMatrix();
    mesh.setMatrixAt(i, o.matrix);
    mesh.setColorAt(i, c.setHex(s.tint ?? 0xffffff));
  });
  mesh.castShadow = mesh.receiveShadow = true;
  mesh.computeBoundingSphere();
  return mesh;
}

/** Smoothly shaded ground sheet with its own height and paint. */
export function terrain(w: number, d: number, cell: number, height: (x: number, z: number) => number): THREE.BufferGeometry {
  const geo = new THREE.PlaneGeometry(w, d, Math.round(w / cell), Math.round(d / cell));
  geo.rotateX(-Math.PI / 2);
  const p = geo.getAttribute('position');
  const n = geo.getAttribute('normal');
  for (let i = 0; i < p.count; i++) {
    const [x, z] = [p.getX(i), p.getZ(i)];
    p.setY(i, height(x, z));
    const e = cell * 0.5;
    vec.set(height(x - e, z) - height(x + e, z), e * 2, height(x, z - e) - height(x, z + e)).normalize();
    n.setXYZ(i, vec.x, vec.y, vec.z);
  }
  return geo;
}

// ------------------------------------------------------------------ water

const MAX_FOAM = 16;

/** Rolling water with swell, glitter and foam lapping around whatever stands in it. */
class WaterMaterial extends SurfaceMaterial {
  time = { value: 0 };
  foam = { value: Array.from({ length: MAX_FOAM }, () => new THREE.Vector3(1e4, 1e4, 0)) };
  swell = { value: 0.12 };
  deep = { value: new THREE.Color() };

  override onBeforeCompile(shader: THREE.WebGLProgramParametersWithUniforms): void {
    super.onBeforeCompile(shader);
    Object.assign(shader.uniforms, { uTime: this.time, uFoam: this.foam, uSwell: this.swell, uDeep: this.deep });
    const waves = /* glsl */ `
      uniform float uTime;
      uniform float uSwell;
      varying vec2 vSea;
      varying float vCrest;
      float seaHeight(vec2 p) {
        return (sin(p.x * 0.55 + uTime * 0.9 + sin(p.y * 0.31) * 1.3) * 0.5
          + sin(p.y * 0.83 - uTime * 1.1 + sin(p.x * 0.47 + uTime * 0.3)) * 0.32
          + sin((p.x + p.y) * 1.6 + uTime * 1.7) * 0.14 + sin((p.x * 1.3 - p.y) * 2.4 - uTime * 2.1) * 0.07) * uSwell;
      }`;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${waves}`)
      .replace('#include <beginnormal_vertex>', `
        vSea = position.xz;
        float sea0 = seaHeight(vSea);
        vCrest = sea0 / max(uSwell, 0.001);
        vec3 objectNormal = normalize(vec3(sea0 - seaHeight(vSea + vec2(0.1, 0.0)), 0.1, sea0 - seaHeight(vSea + vec2(0.0, 0.1))));`)
      .replace('#include <begin_vertex>', 'vec3 transformed = position + vec3(0.0, seaHeight(position.xz), 0.0);');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform float uTime;
        uniform vec3 uFoam[${MAX_FOAM}];
        uniform vec3 uDeep;
        varying vec2 vSea;
        varying float vCrest;
        float seaFoam;
        float h21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
        float vn(vec2 p) {
          vec2 i = floor(p), f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y);
        }
        float ripples(vec2 p) { return vn(p * 1.4 + uTime * vec2(0.35, 0.2)) * 0.6 + vn(p * 3.1 - uTime * vec2(0.3, 0.45)) * 0.4; }`)
      .replace('#include <color_fragment>', `
        #include <color_fragment>
        {
          float n = ripples(vSea);
          float shore = 0.0, ring = 0.0;
          for (int i = 0; i < ${MAX_FOAM}; i++) {
            float d = distance(vSea, uFoam[i].xy) - uFoam[i].z + (n - 0.5) * 0.5;
            shore = max(shore, smoothstep(2.2, 0.0, d));
            ring = max(ring, smoothstep(0.32, 0.12, d));
            float lap = fract(d * 0.62 - uTime * 0.28);
            ring = max(ring, smoothstep(0.86, 0.95, lap) * smoothstep(2.0, 0.3, d) * step(0.0, d) * 0.7);
          }
          diffuseColor.rgb = mix(uDeep, diffuseColor.rgb, clamp(0.42 + vCrest * 0.35 + (n - 0.5) * 0.5 + shore * 0.6, 0.0, 1.0));
          float caps = smoothstep(0.62, 0.95, vCrest * 0.6 + n * 0.62);
          seaFoam = clamp(ring + caps * 0.45, 0.0, 1.0);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.92, 0.98, 1.0), seaFoam);
        }`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.8, seaFoam);')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        {
          float e = 0.06, r0 = ripples(vSea * 1.7);
          vec3 tilt = vec3(r0 - ripples((vSea + vec2(e, 0.0)) * 1.7), 0.0, r0 - ripples((vSea + vec2(0.0, e)) * 1.7)) * 1.3;
          // Fine ripples blur out with distance instead of sparkling.
          tilt /= 1.0 + pow(length(vViewPosition) * 0.045, 2.0);
          normal = normalize(normal + (viewMatrix * vec4(tilt, 0.0)).xyz);
        }`);
  }

  override customProgramCacheKey(): string {
    return 'stage-water';
  }
}

export interface Water {
  mesh: THREE.Mesh;
  update(dt: number): void;
}

/** Open water. `around` lists what it laps against: x, z and radius. */
export function water(scene: THREE.Scene, o: { y: number; color: number; deep: number; size?: number; swell?: number; around?: V3[]; roughness?: number }): Water {
  const mat = new WaterMaterial({ color: o.color, roughness: o.roughness ?? 0.12 });
  mat.deep.value.setHex(o.deep);
  mat.swell.value = o.swell ?? 0.12;
  o.around?.slice(0, MAX_FOAM).forEach((a, i) => mat.foam.value[i].set(...a));
  const size = o.size ?? 120;
  const geo = new THREE.PlaneGeometry(size, size, 180, 180);
  geo.rotateX(-Math.PI / 2);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.y = o.y;
  mesh.receiveShadow = true;
  scene.add(mesh);
  return { mesh, update: (dt) => void (mat.time.value += dt) };
}

// ------------------------------------------------------------------ motes

/** Drifting specks of light: dust, fireflies, embers, snow. */
export class Motes {
  readonly mesh: THREE.InstancedMesh;
  private seeds: number[][] = [];
  private t = 0;
  private o = new THREE.Object3D();

  constructor(
    scene: THREE.Scene,
    count: number,
    color: number,
    private area: { min: V3; max: V3 },
    /** Units per second straight up; negative falls. */
    private rise: number,
    private size: number,
    private twinkle = true,
  ) {
    const mat = new THREE.MeshBasicMaterial({ color });
    if (twinkle) mat.color.multiplyScalar(1.6);
    this.mesh = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 8, 6), mat, count);
    this.mesh.frustumCulled = false;
    const r = dice(count);
    for (let i = 0; i < count; i++) this.seeds.push([r(), r(), r(), r()]);
    scene.add(this.mesh);
    this.update(0);
  }

  update(dt: number): void {
    this.t += dt;
    const { min, max } = this.area;
    const h = max[1] - min[1];
    this.seeds.forEach(([a, b, c, d], i) => {
      const y = (((b * h + this.t * this.rise * (0.6 + d * 0.8)) % h) + h) % h;
      this.o.position.set(min[0] + a * (max[0] - min[0]) + Math.sin(this.t * (0.3 + d * 0.4) + d * 40) * 0.6, min[1] + y, min[2] + c * (max[2] - min[2]) + Math.cos(this.t * (0.25 + a * 0.4) + a * 40) * 0.6);
      const edge = Math.min(1, y * 2, (h - y) * 2);
      this.o.scale.setScalar(this.size * (0.5 + d) * edge * (this.twinkle ? 0.55 + 0.45 * Math.sin(this.t * (1.5 + d * 2) + c * 30) : 1) + 1e-4);
      this.o.updateMatrix();
      this.mesh.setMatrixAt(i, this.o.matrix);
    });
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}

/** A one-shot spray of bits: splinters, paint, sparks. Purely for show. */
export class Bursts {
  private mesh: THREE.InstancedMesh;
  private bits: { p: THREE.Vector3; v: THREE.Vector3; life: number; size: number }[];
  private next = 0;
  private o = new THREE.Object3D();
  private c = new THREE.Color();

  constructor(scene: THREE.Scene, private max = 160, glow = false) {
    const geo = new THREE.IcosahedronGeometry(1, 1);
    this.mesh = new THREE.InstancedMesh(geo, glow ? new THREE.MeshBasicMaterial() : new SurfaceMaterial({ roughness: 0.35 }), max);
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = !glow;
    this.bits = Array.from({ length: max }, () => ({ p: new THREE.Vector3(), v: new THREE.Vector3(), life: 0, size: 0 }));
    for (let i = 0; i < max; i++) this.mesh.setColorAt(i, this.c.setHex(0xffffff));
    scene.add(this.mesh);
    this.update(0);
  }

  fire(at: THREE.Vector3, colors: number[], count: number, speed: number, size: number): void {
    for (let i = 0; i < count; i++) {
      const b = this.bits[this.next];
      const a = Math.random() * Math.PI * 2;
      const up = 0.4 + Math.random() * 0.9;
      b.p.copy(at);
      b.v.set(Math.cos(a) * speed * Math.random(), up * speed, Math.sin(a) * speed * Math.random());
      b.life = 1;
      b.size = size * (0.5 + Math.random() * 0.8);
      this.mesh.setColorAt(this.next, this.c.setHex(colors[i % colors.length]));
      this.next = (this.next + 1) % this.max;
    }
    this.mesh.instanceColor!.needsUpdate = true;
  }

  update(dt: number): void {
    this.bits.forEach((b, i) => {
      if (b.life > 0) {
        b.life -= dt * 1.5;
        b.v.y -= 14 * dt;
        b.p.addScaledVector(b.v, dt);
      }
      this.o.position.copy(b.p);
      this.o.scale.setScalar(b.life > 0 ? b.size * Math.min(1, b.life * 2) : 1e-5);
      this.o.updateMatrix();
      this.mesh.setMatrixAt(i, this.o.matrix);
    });
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}

// ------------------------------------------------------------------ props

export const BRASS = 0xf0b040;
export const brass = { metalness: 0.75, roughness: 0.22, glow: 0.1 } as const;
export const IRON = 0x3a3d4a;
export const iron = { metalness: 0.6, roughness: 0.42 } as const;

/** Boards laid along x or z, each its own shade, with nails and staggered joints. */
export function boards(m: Stage, o: { x: [number, number]; z: [number, number]; y: number; along: 'x' | 'z'; width: number; thick?: number; colors: number[]; seed?: number; nails?: number }): void {
  const r = dice(o.seed ?? 1);
  const t = o.thick ?? 0.12;
  const [a, b] = o.along === 'x' ? [o.x, o.z] : [o.z, o.x];
  const n = Math.round((b[1] - b[0]) / o.width);
  const w = (b[1] - b[0]) / n;
  for (let i = 0; i < n; i++) {
    const c = b[0] + (i + 0.5) * w;
    let s = a[0];
    while (s < a[1] - 0.01) {
      let e = Math.min(a[1], s + r(3.2, 6));
      if (a[1] - e < 1.2) e = a[1];
      const len = e - s - 0.025;
      const mid = (s + e) / 2;
      const y = o.y - t / 2 - r(0, 0.012);
      const geo = o.along === 'x' ? new THREE.BoxGeometry(len, t, w - 0.03) : new THREE.BoxGeometry(w - 0.03, t, len);
      m.add(geo, o.colors[Math.floor(r() * o.colors.length)], { at: o.along === 'x' ? [mid, y, c] : [c, y, mid], finish: 'wood', roughness: 0.55 });
      if (o.nails !== undefined) {
        for (const q of [s + 0.12, e - 0.12]) for (const k of [-0.28, 0.28]) m.rough(new THREE.CylinderGeometry(0.025, 0.025, 0.02, 6), o.nails, { at: o.along === 'x' ? [q, o.y, c + k * w] : [c + k * w, o.y, q], ...iron });
      }
      s = e;
    }
  }
}

const staveWood = [0x9a5f34, 0x8a5230, 0xa86b3c];

/** Oak barrel, 1 unit tall, standing on the ground. */
export function barrel(m: Stage, wood = staveWood): void {
  const R = (y: number) => 0.4 + 0.1 * Math.sin(y * Math.PI);
  const prof = Array.from({ length: 13 }, (_, i) => new THREE.Vector2(R(i / 12), i / 12));
  const seg = (Math.PI * 2) / 14;
  for (let i = 0; i < 14; i++) m.rough(new THREE.LatheGeometry(prof, 3, i * seg + 0.02, seg - 0.04), wood[i % wood.length], { finish: 'wood', grain: 'y' });
  m.rough(new THREE.LatheGeometry(prof.map((p) => new THREE.Vector2(p.x - 0.02, p.y)), 28), 0x3c2414);
  m.add(new THREE.CylinderGeometry(0.37, 0.37, 0.05, 28), wood[0], { at: [0, 0.95, 0], finish: 'wood', grain: 'x' });
  m.add(new THREE.TorusGeometry(0.4, 0.035, 8, 32), wood[1], { at: [0, 0.985, 0], rot: [Math.PI / 2, 0, 0], finish: 'wood', grain: 'x' });
  for (const y of [0.12, 0.3, 0.7, 0.88]) m.rough(new THREE.CylinderGeometry(R(y + 0.03) + 0.014, R(y - 0.03) + 0.014, 0.075, 32, 1, true), IRON, { at: [0, y, 0], ...iron });
}

/** Slatted crate, 1 unit cube. */
export function crate(m: Stage, color = 0xb07842): void {
  m.add(new THREE.BoxGeometry(0.9, 0.9, 0.9), 0x5f3a20, { at: [0, 0.5, 0], finish: 'wood' });
  const dark = new THREE.Color(color).multiplyScalar(0.8).getHex();
  for (const turn of [0, 1, 2, 3]) {
    m.put([0, 0, 0], (turn * Math.PI) / 2, 1, () => {
      for (let i = 0; i < 4; i++) m.add(new THREE.BoxGeometry(0.88, 0.2, 0.05), i % 2 ? color : dark, { at: [0, 0.16 + i * 0.225, 0.455], finish: 'wood' });
      for (const x of [-0.42, 0.42]) m.add(new THREE.BoxGeometry(0.15, 1, 0.07), color, { at: [x, 0.5, 0.475], finish: 'wood' });
      m.add(new THREE.BoxGeometry(0.12, 1.02, 0.05), dark, { at: [0, 0.5, 0.485], rot: [0, 0, 0.7], finish: 'wood' });
    });
  }
  for (let i = 0; i < 4; i++) m.add(new THREE.BoxGeometry(0.96, 0.05, 0.21), i % 2 ? color : dark, { at: [0, 0.975, -0.345 + i * 0.23], finish: 'wood' });
}

/** Hanging or standing lantern, 0.7 tall, base at the origin. */
export function lantern(m: Stage, glow = 0xffb347, metal: number = IRON): void {
  m.add(new THREE.CylinderGeometry(0.2, 0.24, 0.07, 20), metal, { at: [0, 0.035, 0], ...iron });
  m.add(new THREE.SphereGeometry(0.15, 20, 14), glow, { at: [0, 0.27, 0], scale: [1, 1.25, 1], glow: 2.2 });
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + 0.78;
    m.rough(new THREE.CylinderGeometry(0.018, 0.018, 0.42, 6), metal, { at: [Math.cos(a) * 0.17, 0.27, Math.sin(a) * 0.17], ...iron });
  }
  m.add(new THREE.ConeGeometry(0.27, 0.17, 24), metal, { at: [0, 0.55, 0], ...iron });
  m.add(new THREE.TorusGeometry(0.06, 0.014, 8, 18), metal, { at: [0, 0.68, 0], ...iron });
}

/** Weathered boulder about `r` across, sunk slightly into the ground. */
export function boulder(m: Stage, r: number, color: number, seed: number, moss?: number): void {
  const s = seed * 2.7;
  const base = ellipsoid([0, r * 0.35, 0], [r, r * 0.75, r * 0.85]);
  const shape = ripple(base, (x, y, z) => {
    const [a, b, c] = [(x / r) * 2.2 + s, (y / r) * 2.6 - s, (z / r) * 2.4 + s * 0.5];
    const facet = Math.max(Math.sin(a) * Math.cos(c), Math.sin(b + c * 0.7), Math.cos(a - b)) - 0.55;
    return facet * r * 0.2;
  });
  const top = moss === undefined ? null : new THREE.Color(moss);
  m.sculpt(shape, color, { cell: r * 0.11, min: [-r * 1.25, -r * 0.6, -r * 1.2], max: [r * 1.25, r * 1.4, r * 1.2], finish: 'stone', paint: (c, x, y, z) => void (top && c.lerp(top, THREE.MathUtils.smoothstep(y / r + bumps(x * 3 / r, z * 3 / r) * 0.15, 0.62, 0.85))) });
}

/** Tuft of grass blades about `h` tall. */
export function grass(m: Stage, h = 0.3, colors = [0x4f9a3a, 0x6cb548, 0x3f8433]): void {
  for (let i = 0; i < 7; i++) {
    const a = i * 2.4;
    const lean = 0.25 + (i % 3) * 0.17;
    const k = h * (0.75 + ((i * 5) % 4) * 0.12);
    m.rough(new THREE.ConeGeometry(h * 0.075, k, 4), colors[i % colors.length], { at: [Math.cos(a) * h * 0.24, k * 0.42, Math.sin(a) * h * 0.24], rot: [Math.sin(a) * lean, 0, -Math.cos(a) * lean] });
  }
}

/** A daisy-like bloom on a stem. */
export function flower(m: Stage, petal: number, heart = 0xffc02e): void {
  m.rough(new THREE.CylinderGeometry(0.014, 0.018, 0.3, 5), 0x3f8a3a, { at: [0, 0.15, 0] });
  for (const s of [-1, 1]) m.rough(new THREE.SphereGeometry(0.07, 8, 6), 0x4c9c42, { at: [s * 0.07, 0.1, 0], scale: [1, 0.25, 0.5], rot: [0, 0, s * 0.5] });
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2;
    m.rough(new THREE.SphereGeometry(0.06, 8, 6), petal, { at: [Math.cos(a) * 0.08, 0.31, Math.sin(a) * 0.08], scale: [1.15, 0.35, 0.7], rot: [0, -a, 0.2] });
  }
  m.rough(new THREE.SphereGeometry(0.05, 10, 8), heart, { at: [0, 0.325, 0], scale: [1, 0.6, 1] });
}

/** Layered conifer about 3 units tall. `snow` frosts the tips. */
export function pine(m: Stage, seed: number, color = 0x1f6b4a, snow = false): void {
  const white = new THREE.Color(0xf4f9ff);
  const deep = new THREE.Color(color).multiplyScalar(0.55);
  m.add(new THREE.CylinderGeometry(0.1, 0.17, 0.7, 14), 0x6b442a, { at: [0, 0.35, 0], finish: 'wood' });
  for (let k = 0; k < 5; k++) {
    const R = 1.02 - k * 0.19;
    const h = 0.95 - k * 0.07;
    const geo = new THREE.ConeGeometry(R, h, 40, 5, true);
    const p = geo.getAttribute('position');
    for (let i = 0; i < p.count; i++) {
      const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)];
      const a = Math.atan2(z, x);
      const low = 0.5 - y / h;
      // Drooping, ragged boughs.
      const f = 1 + low * (Math.sin(a * 9 + seed + k * 2) * 0.13 + Math.sin(a * 5 - seed) * 0.05);
      p.setXYZ(i, x * f, y - low * low * 0.12 * (1 + Math.sin(a * 9 + seed + k * 2)), z * f);
    }
    geo.computeVertexNormals();
    m.rough(geo, color, {
      at: [0, 0.95 + k * 0.5, 0], finish: 'foliage',
      paint: (c, x, y, z) => {
        const low = 0.5 - y / h;
        c.lerp(deep, (1 - low) * 0.25);
        const tip = Math.sin(Math.atan2(z, x) * 9 + seed + k * 2);
        if (snow) c.lerp(white, THREE.MathUtils.smoothstep(low * 0.6 + tip * 0.3 + (k > 2 ? 0.2 : 0), 0.28, 0.5));
      },
    });
  }
}

/** Leafy mound, `w` by `h` by `d`, resting on the ground. */
export function bush(m: Stage, w: number, h: number, d: number, color: number, seed = 0, cell = 0.09): void {
  const s = ripple(ellipsoid([0, h * 0.42, 0], [w / 2, h * 0.58, d / 2]), (x, y, z) => (Math.sin(x * 7 + seed) * Math.sin(y * 7.5) * Math.sin(z * 7 - seed) + Math.sin(x * 13 + z * 9) * 0.3) * 0.055);
  const lit = new THREE.Color(color).lerp(new THREE.Color(0xc6e65a), 0.35);
  m.sculpt(s, color, { cell, min: [-w * 0.56, -0.15, -d * 0.56], max: [w * 0.56, h * 1.1, d * 0.56], finish: 'foliage', paint: (c, _x, y) => void c.lerp(lit, THREE.MathUtils.smoothstep(y / h, 0.45, 1)) });
}

/** Sagging wire of glowing bulbs between two points. */
export function bulbs(m: Stage, a: V3, b: V3, sag: number, n: number, colors: number[], size = 0.09): void {
  const at = (t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - Math.sin(t * Math.PI) * sag, a[2] + (b[2] - a[2]) * t];
  m.tube([0, 0.25, 0.5, 0.75, 1].map(at), 0.018, 0x2a2433, {}, 6, 24);
  for (let i = 0; i < n; i++) {
    const [x, y, z] = at((i + 0.5) / n);
    m.rough(new THREE.CylinderGeometry(size * 0.4, size * 0.4, size * 0.7, 8), 0x2a2433, { at: [x, y - size * 0.3, z] });
    m.rough(new THREE.SphereGeometry(size, 14, 10), colors[i % colors.length], { at: [x, y - size * 1.4, z], scale: [1, 1.2, 1], glow: 1.8 });
  }
}

/** Raised arrow sign: bevelled face on a darker backing, pointing up (+y), facing +z. */
export function arrowGeometry(size: number, grow = 0): THREE.BufferGeometry {
  const s = new THREE.Shape();
  const g = grow;
  const pts: [number, number][] = [[0, size + g * 1.5], [size * 0.85 + g * 1.7, -g], [size * 0.34 + g, -g], [size * 0.34 + g, -size - g], [-size * 0.34 - g, -size - g], [-size * 0.34 - g, -g], [-size * 0.85 - g * 1.7, -g]];
  pts.forEach(([x, y], i) => (i ? s.lineTo(x, y) : s.moveTo(x, y)));
  s.closePath();
  const geo = new THREE.ExtrudeGeometry(s, { depth: size * 0.22, bevelEnabled: true, bevelSize: size * 0.07, bevelThickness: size * 0.07, bevelSegments: 4 });
  geo.translate(0, 0, -size * 0.11);
  return geo;
}


/** Glossy arrow sign on a dark backing. Recolor it with `tintArrow`. */
export function arrowSign(size: number): THREE.Mesh<THREE.BufferGeometry, SurfaceMaterial> {
  const arrow = new THREE.Mesh(arrowGeometry(size), new SurfaceMaterial({ color: 0xffffff, roughness: 0.15 }));
  const back = new THREE.Mesh(arrowGeometry(size, size * 0.13), new SurfaceMaterial({ color: 0x2b1c3a, roughness: 0.4 }));
  back.position.z = -size * 0.14;
  arrow.castShadow = back.castShadow = true;
  arrow.add(back);
  return arrow;
}

export type ArrowSign = ReturnType<typeof arrowSign>;

export function tintArrow(a: ArrowSign, color: number): void {
  a.material.color.setHex(color);
  a.material.emissive.setHex(color).multiplyScalar(0.45);
}

/** The same hue, deeper: accents look washed out over large areas. */
export function rich(color: number): number {
  const hsl = { h: 0, s: 0, l: 0 };
  const c = new THREE.Color(color);
  c.getHSL(hsl);
  return c.setHSL(hsl.h, Math.min(1, hsl.s * 1.1), hsl.l * 0.8).getHex();
}

/** Copy facing the other way, for the back of sails, leaves and flags. */
export function flipped(geo: THREE.BufferGeometry): THREE.BufferGeometry {
  const g = geo.clone();
  const idx = [...g.index!.array];
  for (let i = 0; i < idx.length; i += 3) [idx[i], idx[i + 1]] = [idx[i + 1], idx[i]];
  g.setIndex(idx);
  const n = g.getAttribute('normal');
  for (let i = 0; i < n.count; i++) n.setXYZ(i, -n.getX(i), -n.getY(i), -n.getZ(i));
  return g;
}

/** Leaning palm, `h` tall, rooted at x, y, z. */
export function palm(m: Stage, x: number, y: number, z: number, h: number, lean: number): void {
  const top: V3 = [x + lean, y + h, z];
  m.tube([[x, y - 0.3, z], [x + lean * 0.25, y + h * 0.5, z], top], 0.13, 0xa87a4a, { finish: 'wood', grain: 'y' }, 10, 14);
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2;
    const [c, s] = [Math.cos(a), Math.sin(a)];
    m.put(top, -a, 1, () => {
      const leaf = new THREE.PlaneGeometry(1.9, 0.62, 10, 2);
      const p = leaf.getAttribute('position');
      for (let k = 0; k < p.count; k++) {
        const t = p.getX(k) / 1.9 + 0.5;
        const w = Math.sin(Math.min(1, t * 1.15 + 0.08) * Math.PI) ** 0.6;
        p.setXYZ(k, t * 1.75, 0.35 * Math.sin(t * 2.2) - t * t * 1.1 - Math.abs(p.getY(k)) * 0.5, p.getY(k) * w);
      }
      leaf.computeVertexNormals();
      m.rough(leaf, i % 2 ? 0x3f9a3c : 0x55b045, { finish: 'foliage' });
      m.rough(flipped(leaf), 0x2f7a34, { finish: 'foliage' });
    });
    if (i < 3) m.add(new THREE.SphereGeometry(0.13, 16, 12), 0x6a4426, { at: [top[0] + c * 0.18, top[1] - 0.14, z + s * 0.18] });
  }
}

/** Rounded-rectangle tube lying flat: a cursor frame around a card or tile. */
export function hoop(w: number, d: number, r: number): THREE.BufferGeometry {
  const pow = (n: number) => Math.sign(n) * Math.abs(n) ** 0.22;
  const pts = Array.from({ length: 48 }, (_, i) => {
    const a = (i / 48) * Math.PI * 2;
    return new THREE.Vector3((pow(Math.cos(a)) * w) / 2, 0, (pow(Math.sin(a)) * d) / 2);
  });
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true), 120, r, 10, true);
}
