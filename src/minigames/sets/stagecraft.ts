import * as THREE from 'three';
import { SUN_DIR, skyDome } from '../../render/environment';
import { cachedModel, Model } from '../../render/model';
import { ball, blend, ellipsoid, limb, ripple, sculpt, type Sdf, type V3 } from '../../render/sculpt';
import { mixedSurface, SurfaceMaterial, toon, type ToonOptions } from '../../render/toon';

/*
 * Shared stage-building kit for minigame sets: lighting, liquids, painted
 * floors, foliage, crowds and particles. All of it is cosmetic. Placement uses
 * its own fixed seeds and never the game RNG, so online peers stay in sync.
 */

export { seeded } from '../../board/decor';

// ------------------------------------------------------------------ lighting

export interface StageOptions {
  sky: [top: number, bottom: number];
  clouds?: number;
  /** Direction toward the sun. */
  sun?: V3;
  sunColor?: number;
  sunPower?: number;
  /** Fill light: sky color, ground bounce color, strength. */
  fill?: [sky: number, ground: number, power: number];
  /** Half the width of the area that catches shadows, and its middle. */
  reach?: number;
  center?: V3;
  /** Distance haze: near and far. Takes the horizon color unless given its own. */
  haze?: [near: number, far: number, color?: number];
}

/** Sky, sun, fill and haze for one set. Returns the sun. */
export function stage(scene: THREE.Scene, o: StageOptions): THREE.DirectionalLight {
  const dir = o.sun ? new THREE.Vector3(...o.sun).normalize() : SUN_DIR.clone();
  scene.add(skyDome(o.sky[0], o.sky[1], { sun: dir, sunColor: o.sunColor, clouds: o.clouds }));
  const [sky, ground, power] = o.fill ?? [0xdcebff, 0xe0b49c, 0.5];
  scene.add(new THREE.HemisphereLight(sky, ground, power));
  const sun = new THREE.DirectionalLight(o.sunColor ?? 0xffecd2, o.sunPower ?? 2.8);
  const at = new THREE.Vector3(...(o.center ?? [0, 0, 0]));
  sun.target.position.copy(at);
  sun.position.copy(at).addScaledVector(dir, 50);
  sun.castShadow = true;
  sun.shadow.mapSize.set(4096, 4096);
  const s = o.reach ?? 16;
  Object.assign(sun.shadow.camera, { left: -s, right: s, top: s, bottom: -s, near: 5, far: 110 });
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.02 + s * 0.001;
  sun.shadow.radius = 3;
  scene.add(sun, sun.target);
  if (o.haze) scene.fog = new THREE.Fog(o.haze[2] ?? o.sky[1], o.haze[0], o.haze[1]);
  return sun;
}

// ------------------------------------------------------------------ surfaces

const textures = new Map<string, THREE.CanvasTexture>();

/** A texture drawn once with canvas calls and kept for the session. */
export function painted(key: string, w: number, h: number, draw: (g: CanvasRenderingContext2D, w: number, h: number) => void): THREE.CanvasTexture {
  let tex = textures.get(key);
  if (!tex) {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    draw(c.getContext('2d')!, w, h);
    tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 8;
    textures.set(key, tex);
  }
  return tex;
}

/** Flat round floor carrying a painted texture. */
export function paintedDisc(radius: number, map: THREE.Texture, o: ToonOptions = {}, y = 0): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.CircleGeometry(radius, 96), toon(0xffffff, { ...o, map }));
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = y;
  mesh.receiveShadow = true;
  return mesh;
}

export function paintedPlane(w: number, d: number, map: THREE.Texture, o: ToonOptions = {}, y = 0): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, d), toon(0xffffff, { ...o, map }));
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = y;
  mesh.receiveShadow = true;
  return mesh;
}

/** Broad ground whose color drifts between two tones, with an optional height. */
export function ground(size: number, a: number, b: number, o: ToonOptions = {}, height?: (x: number, z: number) => number, y = 0): THREE.Mesh {
  const geo = new THREE.PlaneGeometry(size, size, 160, 160);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.getAttribute('position');
  const col = new Float32Array(pos.count * 3);
  const ca = new THREE.Color(a);
  const cb = new THREE.Color(b);
  const c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    if (height) pos.setY(i, height(x, z));
    const n = Math.sin(x * 0.31 + Math.sin(z * 0.23) * 2) * Math.sin(z * 0.27 + Math.sin(x * 0.17) * 2) * 0.35 + Math.sin(x * 1.1 + z * 0.7) * Math.sin(z * 1.3 - x * 0.4) * 0.15 + 0.5;
    c.copy(ca).lerp(cb, n).toArray(col, i * 3);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.computeVertexNormals();
  const mat = toon(0xffffff, o);
  mat.vertexColors = true;
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.y = y;
  mesh.receiveShadow = true;
  return mesh;
}

const LIQUID_PARS = /* glsl */ `
uniform float uTime;
uniform vec3 uDeep;
uniform vec3 uShallow;
uniform vec3 uCrest;
uniform vec4 uLiquid; // scale, speed, wave strength, glow
uniform vec4 uShore[8];
varying vec3 vWorldAt;
float lqHash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float lqNoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(lqHash(i), lqHash(i + vec2(1, 0)), f.x), mix(lqHash(i + vec2(0, 1)), lqHash(i + vec2(1, 1)), f.x), f.y);
}
float lqHeight(vec2 p) {
  float t = uTime * uLiquid.y;
  vec2 w = vec2(lqNoise(p * 0.7 + t * 0.3), lqNoise(p * 0.7 + 9.0 - t * 0.25));
  return lqNoise(p + w * 1.6 + t * vec2(0.5, 0.2)) * 0.62 + lqNoise(p * 2.3 - w - t * vec2(0.3, 0.6)) * 0.28 + lqNoise(p * 5.1 + t * 0.7) * 0.1;
}
/** Distance outside the nearest shoreline. */
float lqShore(vec2 p) {
  float d = 1e3;
  for (int i = 0; i < 8; i++) if (uShore[i].z > 0.0) d = min(d, length((p - uShore[i].xy) * vec2(1.0, uShore[i].w)) - uShore[i].z);
  return d;
}
/** Thin bright lines where ripples meet. */
float lqWeb(vec2 p) {
  float t = uTime * uLiquid.y;
  vec2 w = vec2(lqNoise(p * 0.8 + t * 0.4), lqNoise(p * 0.8 + 5.0 - t * 0.4)) * 1.4;
  float n = abs(lqNoise(p + w + t * 0.3) - 0.5) + abs(lqNoise(p * 1.7 - w + 3.0) - 0.5) * 0.5;
  return pow(1.0 - clamp(n * 2.6, 0.0, 1.0), 4.0);
}
`;

export interface LiquidOptions {
  kind: 'water' | 'syrup' | 'lava';
  deep: number;
  shallow: number;
  crest: number;
  /** Ripples per unit, drift speed, bump strength. */
  scale?: number;
  speed?: number;
  wave?: number;
  glow?: number;
  roughness?: number;
  /** Ellipses that stick out of it: x, z, radius, z stretch. Gives shallows and surf. */
  shores?: [number, number, number, number?][];
}

/** Animated water, syrup or lava. Call `tick` with the scene clock. */
export class Liquid extends THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial> {
  private uniforms: Record<string, THREE.IUniform>;

  constructor(geo: THREE.BufferGeometry, o: LiquidOptions) {
    super(geo, new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: o.roughness ?? (o.kind === 'lava' ? 0.85 : 0.12), metalness: 0 }));
    const shore = Array.from({ length: 8 }, (_, i) => {
      const s = o.shores?.[i];
      return s ? new THREE.Vector4(s[0], s[1], s[2], s[3] ?? 1) : new THREE.Vector4();
    });
    const u = (this.uniforms = {
      uTime: { value: 0 },
      uDeep: { value: new THREE.Color(o.deep) },
      uShallow: { value: new THREE.Color(o.shallow) },
      uCrest: { value: new THREE.Color(o.crest) },
      uLiquid: { value: new THREE.Vector4(o.scale ?? 0.4, o.speed ?? 0.5, o.wave ?? 0.3, o.glow ?? 0) },
      uShore: { value: shore },
    });
    const kind = o.kind;
    this.material.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, u);
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWorldAt;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvWorldAt = (modelMatrix * vec4(position, 1.0)).xyz;');
      const color =
        kind === 'water'
          ? `float lqS = lqShore(vWorldAt.xz);
             float lqH = lqHeight(vWorldAt.xz * uLiquid.x);
             vec3 lqC = mix(uDeep, uShallow, clamp(smoothstep(0.35, 0.75, lqH) * 0.45 + exp(-max(lqS, 0.0) * 0.45), 0.0, 1.0));
             lqC = mix(lqC, uCrest, lqWeb(vWorldAt.xz * uLiquid.x * 1.7) * 0.22);
             float lqEdge = lqS + (lqH - 0.5) * 0.9;
             float lqSurf = smoothstep(0.42, 0.12, lqEdge) + smoothstep(0.12, 0.0, abs(lqEdge - 0.85 - 0.25 * sin(uTime * 0.9))) * 0.6;
             diffuseColor.rgb = mix(lqC, uCrest, clamp(lqSurf, 0.0, 1.0) * 0.85);`
          : kind === 'syrup'
            ? `float lqH = lqHeight(vWorldAt.xz * uLiquid.x);
               diffuseColor.rgb = mix(uDeep, uShallow, smoothstep(0.25, 0.75, lqH));
               diffuseColor.rgb = mix(diffuseColor.rgb, uCrest, pow(smoothstep(0.55, 0.85, lqH), 2.0) * 0.5);`
            : `float lqH = lqHeight(vWorldAt.xz * uLiquid.x);
               float lqV = lqWeb(vWorldAt.xz * uLiquid.x * 1.25);
               float lqHot = clamp(smoothstep(0.42, 0.72, lqH) * 0.75 + lqV * 0.9, 0.0, 1.0);
               vec3 lqHotC = mix(uShallow, uCrest, smoothstep(0.55, 1.0, lqHot));
               diffuseColor.rgb = mix(uDeep, lqHotC, lqHot);`;
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', `#include <common>\n${LIQUID_PARS}`)
        .replace('#include <color_fragment>', `#include <color_fragment>\n${color}`)
        .replace(
          '#include <normal_fragment_maps>',
          `#include <normal_fragment_maps>
          if (abs(dFdx(vWorldAt.y)) + abs(dFdy(vWorldAt.y)) < 0.05) {
            vec2 q = vWorldAt.xz * uLiquid.x;
            float e = 0.08;
            float h0 = lqHeight(q);
            vec2 sl = vec2(lqHeight(q + vec2(e, 0.0)) - h0, lqHeight(q + vec2(0.0, e)) - h0) / e;
            normal = normalize(normal - mat3(viewMatrix) * vec3(sl.x, 0.0, sl.y) * uLiquid.z);
          }`,
        )
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n${kind === 'lava' ? 'totalEmissiveRadiance += diffuseColor.rgb * uLiquid.w * (0.12 + lqHot * lqHot);' : 'totalEmissiveRadiance += diffuseColor.rgb * uLiquid.w;'}`);
    };
    this.material.customProgramCacheKey = () => `liquid:${kind}`;
    this.receiveShadow = kind !== 'lava';
  }

  tick(t: number): void {
    this.uniforms.uTime.value = t;
  }
}

/** A liquid filling the horizon. */
export function sea(size: number, y: number, o: LiquidOptions): Liquid {
  const geo = new THREE.PlaneGeometry(size, size);
  geo.rotateX(-Math.PI / 2);
  const m = new Liquid(geo, o);
  m.position.y = y;
  return m;
}

// ------------------------------------------------------------------ instancing

export interface Placement {
  at: V3;
  /** Yaw, or a full rotation. */
  rot?: number | V3 | THREE.Euler;
  scale?: number | V3;
  color?: number;
}

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();
const _c = new THREE.Color();

/** Many copies of one cached model in a single draw. */
export function repeat(model: THREE.Mesh, items: Placement[], shadow = true): THREE.InstancedMesh {
  const mesh = new THREE.InstancedMesh(model.geometry, mixedSurface(), items.length);
  items.forEach((it, i) => {
    const r = it.rot ?? 0;
    if (r instanceof THREE.Euler) _e.copy(r);
    else if (typeof r === 'number') _e.set(0, r, 0, 'XYZ');
    else _e.set(r[0], r[1], r[2], 'XYZ');
    const s = it.scale ?? 1;
    if (typeof s === 'number') _s.setScalar(s);
    else _s.set(s[0], s[1], s[2]);
    mesh.setMatrixAt(i, _m.compose(_p.set(it.at[0], it.at[1], it.at[2]), _q.setFromEuler(_e), _s));
    if (it.color !== undefined) mesh.setColorAt(i, _c.setHex(it.color));
  });
  mesh.castShadow = shadow;
  mesh.receiveShadow = true;
  return mesh;
}

/** `n` spots around a circle, facing the middle. */
export function around(n: number, radius: number, y = 0, start = 0): Placement[] {
  return Array.from({ length: n }, (_, i) => {
    const a = start + (i / n) * Math.PI * 2;
    return { at: [Math.cos(a) * radius, y, Math.sin(a) * radius] as V3, rot: -a - Math.PI / 2 };
  });
}

// ------------------------------------------------------------------ foliage

/** Leaves (or, narrow and low-lying, locks of fur) standing off a sculpted surface, so its outline is broken up. */
export function leafCoat(sdf: Sdf, min: V3, max: V3, spacing: number, leaf: number, seed: number, wide = 0.34, stand = 0.55): THREE.BufferGeometry {
  const skin = sculpt(sdf, { cell: spacing, min, max });
  const p = skin.getAttribute('position');
  const n = skin.getAttribute('normal');
  const pos: number[] = [];
  const nor: number[] = [];
  const N = new THREE.Vector3();
  const T = new THREE.Vector3();
  const B = new THREE.Vector3();
  const C = new THREE.Vector3();
  const hash = (i: number) => Math.abs(Math.sin(i * 12.9898 + seed) * 43758.5453) % 1;
  for (let i = 0; i < p.count; i++) {
    N.fromBufferAttribute(n, i);
    C.fromBufferAttribute(p, i);
    T.set(hash(i) - 0.5, hash(i + 0.3) - 0.9, hash(i + 0.7) - 0.5).cross(N).normalize();
    B.copy(N).cross(T).normalize().addScaledVector(N, stand + hash(i + 0.1) * 0.5).normalize();
    const L = leaf * (0.7 + hash(i + 0.5) * 0.6);
    const tip = C.clone().addScaledVector(B, L);
    const l = C.clone().addScaledVector(B, L * 0.42).addScaledVector(T, L * wide);
    const r = C.clone().addScaledVector(B, L * 0.42).addScaledVector(T, -L * wide);
    const mid = C.clone().addScaledVector(B, L * 0.45).addScaledVector(N, L * 0.1);
    for (const tri of [[C, l, mid], [C, mid, r], [l, tip, mid], [mid, tip, r]]) for (const v of tri) pos.push(v.x, v.y, v.z);
    for (let k = 0; k < 12; k++) nor.push(N.x, N.y, N.z);
  }
  skin.dispose();
  // Both sides, with the normals of the crown so leaves shade as one mass.
  const both = pos.slice();
  for (let i = 0; i < pos.length; i += 9) both.push(...pos.slice(i, i + 3), ...pos.slice(i + 6, i + 9), ...pos.slice(i + 3, i + 6));
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(both), 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array([...nor, ...nor]), 3));
  return geo;
}

/** A leafy mass: solid heart, coat of leaves, light on top and deep below. */
export function leafy(m: Model, sdf: Sdf, color: number, min: V3, max: V3, o: { cell?: number; leaf?: number; spacing?: number; seed?: number } = {}): void {
  const cell = o.cell ?? 0.14;
  const dark = new THREE.Color(color).multiplyScalar(0.42);
  const lit = new THREE.Color(color).lerp(new THREE.Color(0xf4ff8a), 0.28);
  const span = max[1] - min[1];
  const paint = (c: THREE.Color, x: number, y: number, z: number) => {
    const k = (y - min[1]) / span;
    c.lerp(dark, THREE.MathUtils.smoothstep(1 - k, 0.35, 1) * 0.75).lerp(lit, THREE.MathUtils.smoothstep(k, 0.45, 1) * (0.55 + 0.45 * Math.sin(x * 5.1 + z * 4.3 + y * 6)));
  };
  m.sculpt(sdf, color, { cell, min, max, finish: 'foliage', paint: (c, x, y, z) => { paint(c, x, y, z); c.multiplyScalar(0.72); } });
  m.add(leafCoat(sdf, min, max, o.spacing ?? cell * 1.5, o.leaf ?? cell * 2.4, o.seed ?? 1), color, { roughness: 0.62, paint });
}

/** Broad tree with buttressed trunk, about 5 units tall. */
export function tree(color = 0x3f9a3c, seed = 1): THREE.Mesh {
  return cachedModel(`mgtree:${color}:${seed}`, () => {
    const m = new Model();
    const r = (i: number) => (Math.abs(Math.sin(i * 91.7 + seed * 13.3)) * 437.5) % 1;
    const roots = Array.from({ length: 5 }, (_, i) => {
      const a = (i / 5) * Math.PI * 2 + r(i);
      return limb([Math.cos(a) * 0.62, 0.02, Math.sin(a) * 0.62], [0, 0.7, 0], 0.07, 0.2);
    });
    const arms = Array.from({ length: 4 }, (_, i) => {
      const a = (i / 4) * Math.PI * 2 + r(i + 9);
      return limb([0, 1.5, 0], [Math.cos(a) * 0.9, 2.7, Math.sin(a) * 0.9], 0.2, 0.09);
    });
    const trunk = ripple(blend(0.25, limb([0, 0, 0], [0.05, 1.8, 0], 0.3, 0.22), ...roots, ...arms), (x, y, z) => Math.sin(Math.atan2(z, x) * 9 + y * 2) * 0.018);
    m.sculpt(trunk, 0x7a4c2c, { cell: 0.07, min: [-1.1, -0.05, -1.1], max: [1.1, 2.9, 1.1], finish: 'wood' });
    const lumps = Array.from({ length: 9 }, (_, i) => {
      const a = i * 2.4 + seed;
      const k = i / 8;
      return ball(Math.cos(a) * (1.15 - k * 0.7), 2.75 + k * 1.75, Math.sin(a) * (1.15 - k * 0.7), 1.02 - k * 0.32 + r(i + 20) * 0.2);
    });
    leafy(m, blend(0.3, ...lumps), color, [-2.6, 1.5, -2.6], [2.6, 5.6, 2.6], { cell: 0.17, leaf: 0.38, spacing: 0.23, seed });
    return m;
  });
}

export function bush(color = 0x3a8f3e, bloom = 0, seed = 1): THREE.Mesh {
  return cachedModel(`mgbush:${color}:${bloom}:${seed}`, () => {
    const m = new Model();
    const s = blend(0.2, ball(0, 0.38, 0, 0.5), ball(0.45, 0.26, 0.1, 0.36), ball(-0.42, 0.28, 0.12, 0.38), ball(0.05, 0.28, 0.4, 0.36), ball(0, 0.3, -0.38, 0.36));
    leafy(m, s, color, [-0.95, 0, -0.85], [0.95, 0.95, 0.9], { cell: 0.075, leaf: 0.2, spacing: 0.115, seed });
    if (bloom) {
      for (let i = 0; i < 16; i++) {
        const a = i * 2.4 + seed;
        const k = 0.25 + ((i * 7) % 10) * 0.065;
        const at: V3 = [Math.cos(a) * 0.82 * Math.cos(k), 0.35 + Math.sin(k) * 0.55, Math.sin(a) * 0.72 * Math.cos(k)];
        blossom(m, at, 0.1, bloom);
      }
    }
    return m;
  });
}

/** Five petals and a button. */
export function blossom(m: Model, at: V3, size: number, color: number, heart = 0xffc02e): void {
  for (let p = 0; p < 5; p++) {
    const a = p * 1.2566;
    m.add(new THREE.SphereGeometry(size * 0.52, 7, 5).scale(1, 0.4, 1), color, { at: [at[0] + Math.cos(a) * size * 0.6, at[1], at[2] + Math.sin(a) * size * 0.6], roughness: 0.55 });
  }
  m.add(new THREE.SphereGeometry(size * 0.36, 8, 6).scale(1, 0.8, 1), heart, { at: [at[0], at[1] + size * 0.12, at[2]] });
}

/** Weathered boulder about 1 unit across. */
export function boulder(color = 0x8d8794, seed = 1, moss = 0): THREE.Mesh {
  return cachedModel(`mgrock:${color}:${seed}:${moss}`, () => {
    const f: Sdf = (x, y, z) => {
      let d = Math.hypot(x / 1.05, y / 0.8, z / 0.92) - 0.62;
      for (let i = 0; i < 9; i++) {
        // Flat chips knocked off a lump.
        const a = i * 2.4 + seed * 1.7;
        const u = Math.sin(i * 1.9 + seed) * 0.75;
        const c = Math.sqrt(1 - u * u);
        d = Math.max(d, x * Math.cos(a) * c + y * u + z * Math.sin(a) * c - (0.44 + 0.07 * Math.sin(i * 5 + seed)));
      }
      return d - 0.03;
    };
    const deep = new THREE.Color(color).multiplyScalar(0.55);
    const green = new THREE.Color(moss);
    return new Model().sculpt(f, color, {
      cell: 0.05, min: [-0.75, -0.6, -0.75], max: [0.75, 0.65, 0.75], finish: 'stone',
      paint: (c, x, y, z) => {
        c.lerp(deep, THREE.MathUtils.smoothstep(-y, -0.1, 0.5) * 0.7);
        if (moss) c.lerp(green, THREE.MathUtils.smoothstep(y + Math.sin(x * 9) * Math.sin(z * 8) * 0.12, 0.16, 0.36));
      },
    });
  });
}

/** A tuft of nine curved blades, about 0.4 tall. */
export function grassTuft(color = 0x4fa83a): THREE.Mesh {
  return cachedModel(`mggrass:${color}`, () => {
    const m = new Model();
    const pos: number[] = [];
    const nor: number[] = [];
    for (let i = 0; i < 9; i++) {
      const a = i * 2.4;
      const lean = 0.08 + (i % 4) * 0.05;
      const h = 0.26 + ((i * 7) % 5) * 0.04;
      const [dx, dz] = [Math.cos(a), Math.sin(a)];
      const at = (k: number, side: number): V3 => {
        const w = 0.026 * (1 - k * k);
        const out = 0.03 + lean * k * k * 1.6;
        return [dx * out - dz * w * side, h * k, dz * out + dx * w * side];
      };
      for (let k = 0; k < 3; k++) {
        const [a0, b0, a1, b1] = [at(k / 3, 1), at(k / 3, -1), at((k + 1) / 3, 1), at((k + 1) / 3, -1)];
        for (const v of [a0, b0, a1, b0, b1, a1, a0, a1, b0, b0, a1, b1]) {
          pos.push(...v);
          nor.push(dx * 0.3, 0.95, dz * 0.3);
        }
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(nor), 3));
    const root = new THREE.Color(color).multiplyScalar(0.55);
    const tip = new THREE.Color(color).lerp(new THREE.Color(0xe9f58a), 0.35);
    return m.add(geo, color, { roughness: 0.7, paint: (c, _x, y) => void c.copy(root).lerp(tip, Math.min(1, y / 0.36)) });
  });
}

/** Scatters grass over an area, skipping wherever `clear` says so. */
export function meadow(count: number, half: [number, number], clear: (x: number, z: number) => boolean, color = 0x4fa83a, seed = 7, y: number | ((x: number, z: number) => number) = 0, center: [number, number] = [0, 0]): THREE.InstancedMesh {
  const items: Placement[] = [];
  let s = seed;
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let tries = 0; items.length < count && tries < count * 4; tries++) {
    const x = center[0] + (rnd() * 2 - 1) * half[0];
    const z = center[1] + (rnd() * 2 - 1) * half[1];
    const turn = rnd() * 6.3;
    const size = 0.7 + rnd() * 0.9;
    if (clear(x, z)) continue;
    items.push({ at: [x, typeof y === 'number' ? y : y(x, z), z], rot: turn, scale: size });
  }
  return repeat(grassTuft(color), items, false);
}

// ------------------------------------------------------------------ crowd

/** A Pip: the pear-shaped, sprout-topped locals who turn up to watch. Pale, so instances can tint it. */
function pip(): THREE.Mesh {
  return cachedModel('mgpip', () => {
    const m = new Model();
    const belly = new THREE.Color(0xfff6e8);
    const body = blend(0.12, ellipsoid([0, 0.27, 0], [0.27, 0.27, 0.24]), ball(0, 0.56, 0, 0.2), limb([0.22, 0.38, 0.04], [0.36, 0.52, 0.08], 0.06, 0.045), limb([-0.22, 0.38, 0.04], [-0.36, 0.52, 0.08], 0.06, 0.045));
    m.sculpt(body, 0xd8d8d8, { cell: 0.05, min: [-0.45, 0, -0.3], max: [0.45, 0.8, 0.3], finish: 'fur', paint: (c, x, y, z) => void c.lerp(belly, z > 0.12 && Math.hypot(x, (y - 0.24) * 0.9) < 0.17 ? 1 : 0) });
    m.pair(new THREE.SphereGeometry(0.042, 6, 5), 0x1b1626, { at: [0.075, 0.6, 0.175], scale: [0.85, 1.25, 0.6], roughness: 0.15 });
    m.add(new THREE.SphereGeometry(0.035, 6, 5).scale(1.3, 0.8, 0.6), 0x5a2436, { at: [0, 0.52, 0.19] });
    m.add(new THREE.CapsuleGeometry(0.014, 0.12, 2, 5), 0x4c8a3a, { at: [0, 0.8, 0] });
    m.pair(new THREE.SphereGeometry(0.075, 6, 5).scale(1, 0.25, 0.55), 0x67b84a, { at: [0.075, 0.88, 0], rot: [0, 0, 0.45] });
    return m;
  });
}

const PIP_COLORS = [0xff6a5e, 0xffb02e, 0x58c26a, 0x3fa9f5, 0xa56bff, 0xff7fc0, 0x35c9c0, 0xffe066];

/** Rows of Pips, bouncing in their seats. */
export class Crowd extends THREE.InstancedMesh {
  constructor(private seats: Placement[], tint: readonly number[] = PIP_COLORS) {
    super(pip().geometry, mixedSurface(), seats.length);
    seats.forEach((s, i) => this.setColorAt(i, _c.setHex(s.color ?? tint[(i * 5 + Math.floor(i / 7)) % tint.length])));
    this.castShadow = this.receiveShadow = true;
    this.frustumCulled = false;
    this.tick(0);
  }

  /** `hype` 0..1: how hard they are jumping. */
  tick(t: number, hype = 0.35): void {
    this.seats.forEach((s, i) => {
      const beat = Math.sin(t * (5 + (i % 3) * 0.7) + i * 1.9);
      const hop = Math.max(0, beat) * (0.04 + hype * 0.22);
      const size = (typeof s.scale === 'number' ? s.scale : 1) * (0.92 + ((i * 7) % 5) * 0.04);
      const squash = 1 + beat * 0.05;
      _e.set(0, typeof s.rot === 'number' ? s.rot : 0, Math.sin(t * 2.3 + i) * 0.08, 'XYZ');
      this.setMatrixAt(i, _m.compose(_p.set(s.at[0], s.at[1] + hop, s.at[2]), _q.setFromEuler(_e), _s.set(size / squash, size * squash, size / squash)));
    });
    this.instanceMatrix.needsUpdate = true;
  }
}

// ------------------------------------------------------------------ particles

interface Bit {
  p: THREE.Vector3;
  v: THREE.Vector3;
  life: number;
  max: number;
  size: number;
  g: number;
  drag: number;
}

export interface BurstOptions {
  count: number;
  colors: number[];
  speed: number;
  /** Extra upward push. */
  up?: number;
  life?: number;
  size?: number;
  gravity?: number;
  drag?: number;
  /** Brightness multiplier. Above 1 blooms. */
  glow?: number;
  /** Launch along the ground only. */
  flat?: boolean;
}

/** Pooled glowing bits for sparks, splashes, dust and confetti. */
export class Sparks extends THREE.InstancedMesh {
  private bits: Bit[];
  private next = 0;
  private live = 0;
  private s = 1234;

  constructor(private cap = 240, shape: THREE.BufferGeometry = new THREE.IcosahedronGeometry(1, 1)) {
    super(shape, new THREE.MeshBasicMaterial({ color: 0xffffff }), cap);
    this.bits = Array.from({ length: cap }, () => ({ p: new THREE.Vector3(), v: new THREE.Vector3(), life: 0, max: 1, size: 0, g: 0, drag: 0 }));
    this.frustumCulled = false;
    const zero = new THREE.Matrix4().makeScale(0, 0, 0);
    for (let i = 0; i < cap; i++) {
      this.setMatrixAt(i, zero);
      this.setColorAt(i, _c.setHex(0xffffff));
    }
  }

  private rnd(): number {
    return (this.s = (this.s * 16807) % 2147483647) / 2147483647;
  }

  burst(at: THREE.Vector3, o: BurstOptions): void {
    for (let k = 0; k < o.count; k++) {
      const i = this.next;
      this.next = (this.next + 1) % this.cap;
      const b = this.bits[i];
      const a = this.rnd() * Math.PI * 2;
      const y = o.flat ? this.rnd() * 0.25 : this.rnd() * 2 - 1;
      const r = Math.sqrt(Math.max(0, 1 - y * y));
      const speed = o.speed * (0.35 + this.rnd() * 0.65);
      b.p.copy(at);
      b.v.set(Math.cos(a) * r * speed, y * speed + (o.up ?? 0), Math.sin(a) * r * speed);
      b.max = b.life = (o.life ?? 0.7) * (0.6 + this.rnd() * 0.4);
      b.size = (o.size ?? 0.1) * (0.6 + this.rnd() * 0.8);
      b.g = o.gravity ?? 12;
      b.drag = o.drag ?? 1.2;
      this.setColorAt(i, _c.setHex(o.colors[Math.floor(this.rnd() * o.colors.length)]).multiplyScalar(o.glow ?? 1));
    }
    this.live = Math.max(this.live, 0.001);
    if (this.instanceColor) this.instanceColor.needsUpdate = true;
  }

  tick(dt: number): void {
    if (this.live <= 0) return;
    this.live = 0;
    this.bits.forEach((b, i) => {
      if (b.life > 0) {
        b.life -= dt;
        b.v.multiplyScalar(Math.exp(-b.drag * dt));
        b.v.y -= b.g * dt;
        b.p.addScaledVector(b.v, dt);
        this.live++;
      }
      const k = Math.max(0, b.life / b.max);
      this.setMatrixAt(i, _m.compose(b.p, _q.identity(), _s.setScalar(b.size * Math.sqrt(k))));
    });
    // One more pass after the last bit dies, to hide it.
    this.instanceMatrix.needsUpdate = true;
  }
}

/** Specks drifting through the air for good: embers, pollen, fireflies. Placed by the clock alone. */
export class Motes extends THREE.InstancedMesh {
  private seeds: number[][];

  constructor(n: number, private box: V3, private center: V3, private rise: number, size: number, color: number, glow = 1) {
    super(new THREE.IcosahedronGeometry(1, 0), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(glow) }), n);
    const h = (i: number) => Math.abs(Math.sin(i * 78.233) * 43758.5453) % 1;
    this.seeds = Array.from({ length: n }, (_, i) => [h(i + 1), h(i + 101), h(i + 211), size * (0.5 + h(i + 307)), 0.5 + h(i + 401)]);
    this.frustumCulled = false;
    this.tick(0);
  }

  tick(t: number, lift = 0): void {
    this.seeds.forEach(([x, y, z, s, k], i) => {
      const h = (((y + (t * this.rise * k) / this.box[1]) % 1) + 1) % 1;
      _p.set(
        this.center[0] + (x - 0.5) * this.box[0] + Math.sin(t * k + i) * 0.5,
        this.center[1] + lift + (h - 0.5) * this.box[1],
        this.center[2] + (z - 0.5) * this.box[2] + Math.cos(t * k * 0.8 + i * 2) * 0.5,
      );
      _s.setScalar(s * Math.sin(h * Math.PI) * (0.7 + 0.3 * Math.sin(t * 6 * k + i)));
      this.setMatrixAt(i, _m.compose(_p, _q.identity(), _s));
    });
    this.instanceMatrix.needsUpdate = true;
  }
}

// ------------------------------------------------------------------ dressing

/** Rope of pennants sagging between two points. */
export function bunting(m: Model, a: V3, b: V3, colors: number[], n = 12, sag = 0.6, size = 0.34): void {
  const at = (k: number): THREE.Vector3 => new THREE.Vector3(...a).lerp(new THREE.Vector3(...b), k).setY(a[1] + (b[1] - a[1]) * k - Math.sin(k * Math.PI) * sag);
  const pts = Array.from({ length: 13 }, (_, i) => at(i / 12));
  m.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 24, 0.025, 6), 0xf4e6c8, { finish: 'fabric' });
  const yaw = Math.atan2(b[0] - a[0], b[2] - a[2]) - Math.PI / 2;
  const flag = new THREE.Shape([new THREE.Vector2(-size * 0.45, 0), new THREE.Vector2(size * 0.45, 0), new THREE.Vector2(0, -size * 1.15)]);
  const geo = new THREE.ExtrudeGeometry(flag, { depth: 0.02, bevelEnabled: false });
  for (let i = 0; i < n; i++) {
    const p = at((i + 0.5) / n);
    m.add(geo, colors[i % colors.length], { at: [p.x, p.y - 0.01, p.z], rot: [0.12 * Math.sin(i * 2.1), yaw, 0], finish: 'fabric' });
  }
}

/** String of glowing bulbs between two points. */
export function bulbs(m: Model, a: V3, b: V3, colors: number[], n = 12, sag = 0.6, size = 0.09, glow = 2.2): void {
  const at = (k: number): V3 => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k - Math.sin(k * Math.PI) * sag, a[2] + (b[2] - a[2]) * k];
  const pts = Array.from({ length: 13 }, (_, i) => new THREE.Vector3(...at(i / 12)));
  m.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 24, 0.02, 6), 0x2a2433);
  for (let i = 0; i < n; i++) {
    const p = at((i + 0.5) / n);
    m.add(new THREE.CylinderGeometry(size * 0.45, size * 0.5, size * 0.8, 7, 1, true), 0x2a2433, { at: [p[0], p[1] - size * 0.3, p[2]] });
    m.add(new THREE.SphereGeometry(size, 10, 8).scale(1, 1.2, 1), colors[i % colors.length], { at: [p[0], p[1] - size * 1.4, p[2]], glow });
  }
}

/** Extruded outline standing up, centred on its thickness. */
export function plate(points: [number, number][], depth: number, bevel = 0.02): THREE.BufferGeometry {
  const geo = new THREE.ExtrudeGeometry(new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, y))), { depth, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 2 });
  return geo.translate(0, 0, -depth / 2);
}

/** Solid of revolution from radius/height pairs. */
export function turned(profile: [number, number][], seg = 32): THREE.BufferGeometry {
  return new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), seg);
}

export { SurfaceMaterial };
