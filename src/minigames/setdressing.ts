import * as THREE from 'three';
import { seeded } from '../board/decor';
import type { Finish } from '../render/detail';
import { skyDome } from '../render/environment';
import { cachedModel, Model } from '../render/model';
import { starShape } from '../render/props';
import { ball, blend, ellipsoid, plane, ripple, type Sdf } from '../render/sculpt';
import { mixedSurface, toonMesh, type ToonOptions } from '../render/toon';

/*
 * Building blocks for full minigame environments: staged lighting, sculpted
 * ground, living water, and plants, rocks and trimmings to dress it with.
 * All cosmetic. Scatter uses fixed seeds and never the game RNG, so online
 * peers stay in step.
 */

export type XZ = readonly [x: number, z: number];

// ------------------------------------------------------------------ light

export interface StageOptions {
  sky: [top: number, bottom: number];
  clouds?: number;
  sun?: number;
  power?: number;
  /** Direction toward the sun. */
  from?: [number, number, number];
  fill?: [sky: number, ground: number, power: number];
  /** Half size of the area that gets crisp shadows. */
  extent?: number;
  fog?: [color: number, near: number, far: number];
}

/** Sky, fill, fog and one shadow-casting key light that agree with each other. */
export function stage(scene: THREE.Scene, o: StageOptions): THREE.DirectionalLight {
  const dir = new THREE.Vector3(...(o.from ?? [8, 14, 6])).normalize();
  const color = o.sun ?? 0xffecd2;
  scene.add(skyDome(o.sky[0], o.sky[1], { sun: dir, sunColor: color, ...(o.clouds === undefined ? {} : { clouds: o.clouds }) }));
  const [up, down, power] = o.fill ?? [0xdcebff, 0xe0b49c, 0.5];
  scene.add(new THREE.HemisphereLight(up, down, power));
  const sun = new THREE.DirectionalLight(color, o.power ?? 2.8);
  sun.position.copy(dir).multiplyScalar(45);
  sun.castShadow = true;
  sun.shadow.mapSize.set(4096, 4096);
  const s = o.extent ?? 16;
  Object.assign(sun.shadow.camera, { left: -s, right: s, top: s, bottom: -s, near: 1, far: 100 });
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.03;
  sun.shadow.radius = 3.5;
  scene.add(sun);
  if (o.fog) scene.fog = new THREE.Fog(...o.fog);
  return sun;
}

/** A small colored light with no shadow, for lamps, fires and furnaces. */
export function lamp(parent: THREE.Object3D, color: number, power: number, reach: number, at: [number, number, number]): THREE.PointLight {
  const l = new THREE.PointLight(color, power, reach, 1.6);
  l.position.set(...at);
  parent.add(l);
  return l;
}

// ------------------------------------------------------------------ noise and ground

function lattice(x: number, z: number): number {
  let h = Math.imul(x, 374761393) ^ Math.imul(z, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** Smooth noise, 0..1, one bump per unit. */
export function noise2(x: number, z: number): number {
  const xi = Math.floor(x);
  const zi = Math.floor(z);
  const fx = THREE.MathUtils.smoothstep(x - xi, 0, 1);
  const fz = THREE.MathUtils.smoothstep(z - zi, 0, 1);
  const a = THREE.MathUtils.lerp(lattice(xi, zi), lattice(xi + 1, zi), fx);
  const b = THREE.MathUtils.lerp(lattice(xi, zi + 1), lattice(xi + 1, zi + 1), fx);
  return THREE.MathUtils.lerp(a, b, fz);
}

export const smooth = THREE.MathUtils.smoothstep;

/** Distance from a rectangle centred on the origin (negative inside). */
export function rectDist(x: number, z: number, hx: number, hz: number, r = 0): number {
  const qx = Math.abs(x) - hx + r;
  const qz = Math.abs(z) - hz + r;
  return Math.hypot(Math.max(qx, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qz), 0) - r;
}

export interface GroundOptions {
  size: [w: number, d: number];
  at?: XZ;
  /** Grid spacing. */
  cell: number;
  height: (x: number, z: number) => number;
  color: number;
  paint?: (c: THREE.Color, x: number, y: number, z: number) => void;
  finish?: Finish;
  roughness?: number;
}

/** Rolling ground from a height function, painted per vertex. */
export function ground(o: GroundOptions): THREE.Mesh {
  const [w, d] = o.size;
  const geo = new THREE.PlaneGeometry(w, d, Math.ceil(w / o.cell), Math.ceil(d / o.cell)).rotateX(-Math.PI / 2);
  geo.translate(o.at?.[0] ?? 0, 0, o.at?.[1] ?? 0);
  const pos = geo.getAttribute('position');
  for (let i = 0; i < pos.count; i++) pos.setY(i, o.height(pos.getX(i), pos.getZ(i)));
  geo.computeVertexNormals();
  const mesh = new Model().add(geo, o.color, { finish: o.finish ?? 'earth', paint: o.paint, roughness: o.roughness }).mesh();
  mesh.castShadow = false;
  return mesh;
}

const paintings = new Map<string, THREE.CanvasTexture>();

/**
 * Flat floor art drawn on a canvas, for patterns too crisp for vertex paint.
 * `draw` works in world units with the origin in the middle: x right, y toward
 * the camera (+z). `geo` must have UVs that span the size, lying in XY.
 */
export function painted(key: string, geo: THREE.BufferGeometry, size: XZ, draw: (g: CanvasRenderingContext2D) => void, o: ToonOptions = {}, px = 2048): THREE.Mesh {
  let map = paintings.get(key);
  if (!map) {
    const c = document.createElement('canvas');
    const k = px / Math.max(...size);
    c.width = Math.round(size[0] * k);
    c.height = Math.round(size[1] * k);
    const g = c.getContext('2d')!;
    g.setTransform(k, 0, 0, k, c.width / 2, c.height / 2);
    draw(g);
    map = new THREE.CanvasTexture(c);
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = 8;
    paintings.set(key, map);
  }
  const mesh = toonMesh(geo, 0xffffff, { ...o, map, raw: true });
  mesh.rotation.x = -Math.PI / 2;
  mesh.castShadow = false;
  return mesh;
}

/** A player's accent, deepened so big painted surfaces don't wash out in the sun. */
export function deepen(color: number, light = 0.45, sat = 0.8): number {
  const c = new THREE.Color(color);
  const h = c.getHSL({ h: 0, s: 0, l: 0 }, THREE.SRGBColorSpace);
  return c.setHSL(h.h, Math.min(0.74, h.s * sat), Math.min(h.l, light), THREE.SRGBColorSpace).getHex(THREE.SRGBColorSpace);
}

export const hex = (c: number) => `#${c.toString(16).padStart(6, '0')}`;

// ------------------------------------------------------------------ water

export interface WaterOptions {
  shallow: number;
  deep: number;
  /** GLSL expression: distance from shore at `p` (world xz), in units. */
  shore: string;
  /** Units from shore until the water reaches its deep color. */
  shelf?: number;
  size?: number;
  y?: number;
}

export interface Water extends THREE.Mesh {
  /** Call every frame with the scene clock. */
  tick(t: number): void;
}

const WATER_PARS = /* glsl */ `
varying vec2 vWorld;
uniform float time;
uniform vec3 shallow;
uniform vec3 deep;
uniform float shelf;
float wHash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float wNoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(wHash(i), wHash(i + vec2(1, 0)), f.x), mix(wHash(i + vec2(0, 1)), wHash(i + vec2(1, 1)), f.x), f.y);
}
float wave(vec2 p) {
  return wNoise(p * 0.55 + vec2(time * 0.22, time * 0.13)) * 0.6 + wNoise(p * 1.5 - vec2(time * 0.31, -time * 0.24)) * 0.28 + wNoise(p * 3.7 + vec2(-time * 0.4, time * 0.5)) * 0.12;
}
`;

/** Moving sea: ripples that catch the light, a bright shelf and foam rolling onto the shore. */
export function water(o: WaterOptions): Water {
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.16 });
  const u = {
    time: { value: 0 },
    shallow: { value: new THREE.Color(o.shallow) },
    deep: { value: new THREE.Color(o.deep) },
    shelf: { value: o.shelf ?? 9 },
  };
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vWorld;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvWorld = (modelMatrix * vec4(position, 1.0)).xz;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\n${WATER_PARS}\nfloat shoreAt(vec2 p) { return ${o.shore}; }`)
      .replace(
        '#include <color_fragment>',
        /* glsl */ `#include <color_fragment>
        float sd = shoreAt(vWorld) + (wNoise(vWorld * 0.9) - 0.5) * 0.7;
        float w0 = wave(vWorld);
        diffuseColor.rgb = mix(shallow, deep, smoothstep(0.0, shelf, sd + (w0 - 0.5) * 1.6));
        diffuseColor.rgb *= 0.86 + w0 * 0.3;
        // Caustic web over the shelf.
        float web = abs(wNoise(vWorld * 1.3 + time * 0.25) - wNoise(vWorld * 1.3 - time * 0.21 + 9.0));
        diffuseColor.rgb += (1.0 - smoothstep(0.0, 0.09, web)) * 0.16 * (1.0 - smoothstep(shelf * 0.15, shelf * 0.9, sd));
        // One steady line at the edge and two that roll in.
        float lace = smoothstep(0.25, 0.6, wNoise(vWorld * 3.2 + time * 0.3));
        float foam = (1.0 - smoothstep(0.12, 0.4, sd)) * smoothstep(-0.7, -0.3, sd);
        for (int i = 0; i < 2; i++) {
          float k = fract(time * 0.11 + float(i) * 0.5);
          float at = (1.0 - k) * 3.2 + 0.2;
          foam = max(foam, (1.0 - smoothstep(0.05, 0.2, abs(sd - at))) * smoothstep(0.0, 0.35, k) * (0.35 + 0.65 * lace));
        }
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.95, 0.99, 1.0), clamp(foam, 0.0, 1.0) * 0.9);`,
      )
      .replace(
        '#include <normal_fragment_maps>',
        /* glsl */ `#include <normal_fragment_maps>
        {
          float e = 0.12;
          float fade = 1.0 / (1.0 + length(vViewPosition) * 0.03);
          vec2 g = vec2(wave(vWorld + vec2(e, 0.0)) - w0, wave(vWorld + vec2(0.0, e)) - w0) / e;
          normal = normalize(normal + (viewMatrix * vec4(-g.x, 0.0, -g.y, 0.0)).xyz * 0.42 * fade);
        }`,
      );
  };
  mat.customProgramCacheKey = () => `water:${o.shore}`;
  const size = o.size ?? 300;
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(size, size).rotateX(-Math.PI / 2), mat);
  mesh.position.y = o.y ?? 0;
  mesh.receiveShadow = true;
  return Object.assign(mesh, { tick: (t: number) => void (u.time.value = t) });
}

// ------------------------------------------------------------------ scatter

export interface Spot {
  x: number;
  z: number;
  y?: number;
  s?: number;
  ry?: number;
}

/** Fixed-seed random spots in a rectangle, skipping any that `ok` rejects. */
export function spots(seed: number, count: number, half: XZ, ok: (x: number, z: number) => boolean, scale: [number, number] = [0.8, 1.2], center: XZ = [0, 0]): Spot[] {
  const r = seeded(seed);
  const out: Spot[] = [];
  for (let tries = 0; out.length < count && tries < count * 30; tries++) {
    const x = center[0] + (r() * 2 - 1) * half[0];
    const z = center[1] + (r() * 2 - 1) * half[1];
    const s = scale[0] + r() * (scale[1] - scale[0]);
    const ry = r() * Math.PI * 2;
    if (ok(x, z)) out.push({ x, z, s, ry });
  }
  return out;
}

/** Many copies of one model in a single draw. */
export function copies(model: THREE.Mesh, at: Spot[], shadow = true, height?: (x: number, z: number) => number): THREE.InstancedMesh {
  const mesh = new THREE.InstancedMesh(model.geometry, mixedSurface(), at.length);
  const o = new THREE.Object3D();
  at.forEach((p, i) => {
    o.position.set(p.x, p.y ?? height?.(p.x, p.z) ?? 0, p.z);
    o.rotation.y = p.ry ?? 0;
    o.scale.setScalar(p.s ?? 1);
    o.updateMatrix();
    mesh.setMatrixAt(i, o.matrix);
  });
  mesh.castShadow = shadow;
  mesh.receiveShadow = true;
  return mesh;
}

// ------------------------------------------------------------------ nature

/** Chiselled boulder about one unit in radius. */
export function rock(seed: number, color = 0x8f8a9c, top?: number): THREE.Mesh {
  return cachedModel(`sd-rock:${seed}:${color}:${top}`, () => {
    const r = seeded(seed * 97 + 5);
    const cuts = Array.from({ length: 11 }, () => {
      const a = r() * Math.PI * 2;
      const y = r() * 1.5 - 0.35;
      return plane([Math.cos(a), y, Math.sin(a)], 0.62 + r() * 0.2);
    });
    const base = ellipsoid([0, 0, 0], [1.05, 0.8, 0.95]);
    const shape: Sdf = (x, y, z) => {
      let d = base(x, y, z);
      for (const c of cuts) {
        const e = c(x, y, z);
        const h = Math.max(0.09 - Math.abs(d - e), 0) / 0.09;
        d = Math.max(d, e) + h * h * 0.0225;
      }
      return d;
    };
    const cap = new THREE.Color(top ?? color);
    return new Model().sculpt(ripple(shape, (x, y, z) => (noise2(x * 5 + y * 3, z * 5 - y * 2) - 0.5) * 0.05), color, {
      cell: 0.105, min: [-1.15, -0.45, -1.1], max: [1.15, 0.95, 1.1], finish: 'stone',
      paint: (c, x, y, z) => {
        c.multiplyScalar(0.78 + smooth(y, -0.4, 0.7) * 0.3);
        if (top !== undefined) c.lerp(cap, smooth(y + noise2(x * 4, z * 4) * 0.4, 0.45, 0.75));
      },
    });
  });
}

/** One drooping, ragged skirt of conifer branches. */
function skirt(r: number, h: number, seed: number, far: boolean): THREE.BufferGeometry {
  const [n, rings] = far ? [16, 2] : [44, 3];
  const geo = new THREE.PlaneGeometry(1, 1, n, rings * 2);
  const pos = geo.getAttribute('position');
  for (let j = 0; j <= rings * 2; j++) {
    for (let i = 0; i <= n; i++) {
      const a = (i / n) * Math.PI * 2;
      // Down the outside, then back in underneath.
      const k = j <= rings ? j / rings : 1 - ((j - rings) / rings) * 0.8;
      const rag = 1 + (((i % n) % 4 < 2 ? 0.1 : -0.1) + Math.sin(a * 3 + seed) * 0.05) * k * k;
      const R = r * k * rag;
      const under = j > rings ? 0.1 * h * ((j - rings) / rings) : 0;
      pos.setXYZ(j * (n + 1) + i, Math.sin(a) * R, h * (1 - k ** 0.8) - 0.16 * h * k ** 4 - under, Math.cos(a) * R);
    }
  }
  geo.computeVertexNormals();
  return geo;
}

/** Layered conifer, about three units tall. `far` is a light version for backdrops. */
export function pine(seed = 0, color = 0x2f7d4f, tip = 0x79b65a, far = false): THREE.Mesh {
  return cachedModel(`sd-pine:${seed}:${color}:${tip}:${far}`, () => {
    const m = new Model();
    m.add(new THREE.CylinderGeometry(0.1, 0.19, 0.9, 14), 0x6b4530, { at: [0, 0.4, 0], finish: 'wood' });
    const light = new THREE.Color(tip);
    for (let i = 0; i < 5; i++) {
      const r = 1.05 - i * 0.18;
      m.add(skirt(r, 0.95 - i * 0.06, seed + i, far), color, {
        at: [Math.sin(seed + i) * 0.03, 0.55 + i * 0.47, 0], rot: [0, i * 1.1 + seed, 0], finish: 'foliage',
        paint: (c, x, y, z) => void c.multiplyScalar(0.72 + i * 0.05).lerp(light, smooth(Math.hypot(x, z) / r, 0.45, 1.05) * 0.75 * (y > -0.2 ? 1 : 0.6)),
      });
    }
    return m;
  });
}

/** Round, billowing broadleaf tree, about three units tall. `far` is a light version for backdrops. */
export function leafTree(seed = 0, color = 0x4f9c46, light = 0xa8cf52, far = false): THREE.Mesh {
  return cachedModel(`sd-leaf:${seed}:${color}:${light}:${far}`, () => {
    const r = seeded(seed + 31);
    const m = new Model();
    const trunk = new THREE.CatmullRomCurve3([new THREE.Vector3(0, -0.1, 0), new THREE.Vector3(0.06, 0.6, 0), new THREE.Vector3(-0.03, 1.5, 0.03)]);
    m.add(new THREE.TubeGeometry(trunk, 10, 0.14, 12), 0x75503a, { finish: 'wood' });
    m.add(new THREE.ConeGeometry(0.3, 0.5, 14), 0x75503a, { at: [0, 0.12, 0], finish: 'wood' });
    const lumps = [ball(0, 1.95, 0, 0.72), ...Array.from({ length: 8 }, (_, i) => {
      const a = (i / 8) * Math.PI * 2 + r();
      return ball(Math.cos(a) * 0.6, 1.6 + r() * 0.85, Math.sin(a) * 0.6, 0.36 + r() * 0.16);
    }), ball(0.1, 2.5, 0, 0.42)];
    const hi = new THREE.Color(light);
    const leaves = ripple(blend(0.12, ...lumps), (x, y, z) => (noise2(x * 6 + y * 4, z * 6 - y * 5) - 0.45) * 0.16);
    m.sculpt(leaves, color, { cell: far ? 0.2 : 0.1, min: [-1.35, 0.95, -1.35], max: [1.35, 3.05, 1.35], finish: 'foliage', paint: (c, _x, y) => void c.multiplyScalar(0.8).lerp(hi, smooth(y, 1.5, 2.9) * 0.8) });
    return m;
  });
}

/** Low rounded shrub, one unit wide. */
export function bush(seed = 0, color = 0x3f8f4a, light = 0x9ccc58, berry?: number): THREE.Mesh {
  return cachedModel(`sd-bush:${seed}:${color}:${light}:${berry}`, () => {
    const r = seeded(seed + 7);
    const lumps = Array.from({ length: 6 }, (_, i) => ball(Math.cos(i * 1.05) * 0.27, 0.16 + r() * 0.16, Math.sin(i * 1.05) * 0.22, 0.2 + r() * 0.08));
    const hi = new THREE.Color(light);
    const m = new Model().sculpt(ripple(blend(0.05, ...lumps, ball(0, 0.32, 0, 0.26)), (x, y, z) => (noise2(x * 16 + y * 9, z * 16) - 0.4) * 0.06), color, {
      cell: 0.07, min: [-0.6, -0.05, -0.56], max: [0.6, 0.66, 0.56], finish: 'foliage', paint: (c, _x, y) => void c.multiplyScalar(0.75).lerp(hi, smooth(y, 0.1, 0.6) * 0.75),
    });
    if (berry !== undefined) for (let i = 0; i < 14; i++) {
      const a = i * 2.4;
      const k = 0.15 + (i % 5) * 0.07;
      m.add(new THREE.IcosahedronGeometry(0.045, 1), berry, { at: [Math.cos(a) * k, 0.57 - k * 0.62, Math.sin(a) * k], roughness: 0.35 });
    }
    return m;
  });
}

/** Clump of bent grass blades. */
export function grassTuft(color = 0x4d9a42, tip = 0xb6d65a): THREE.Mesh {
  return cachedModel(`sd-grass:${color}:${tip}`, () => {
    const m = new Model();
    const hi = new THREE.Color(tip);
    for (let i = 0; i < 9; i++) {
      const a = i * 2.4;
      const h = 0.26 + (i % 3) * 0.08;
      const geo = new THREE.ConeGeometry(0.028, h, 4, 3).translate(0, h / 2, 0);
      const pos = geo.getAttribute('position');
      for (let v = 0; v < pos.count; v++) pos.setX(v, pos.getX(v) + (pos.getY(v) / h) ** 2 * 0.13);
      geo.computeVertexNormals();
      m.add(geo, color, { at: [Math.cos(a) * 0.05, 0, Math.sin(a) * 0.05], rot: [0, -a, 0], roughness: 0.75, paint: (c, _x, y) => void c.lerp(hi, y / h) });
    }
    return m;
  });
}

/** A little bunch of blossoms on stems. */
export function flowers(petal: number, eye = 0xffc02e): THREE.Mesh {
  return cachedModel(`sd-flower:${petal}:${eye}`, () => {
    const m = new Model();
    for (let i = 0; i < 3; i++) {
      const [x, z, h] = [Math.cos(i * 2.2) * 0.12, Math.sin(i * 2.2) * 0.12, 0.2 + i * 0.05];
      m.add(new THREE.CylinderGeometry(0.01, 0.013, h, 6), 0x3f8a3f, { at: [x, h / 2, z] });
      for (let p = 0; p < 6; p++) m.add(new THREE.IcosahedronGeometry(0.047, 1), petal, { at: [x + Math.cos(p * 1.047) * 0.055, h, z + Math.sin(p * 1.047) * 0.055], scale: [1, 0.4, 1], roughness: 0.6 });
      m.add(new THREE.IcosahedronGeometry(0.036, 1), eye, { at: [x, h + 0.012, z] });
    }
    return m;
  });
}

/** Coconut palm with feathered fronds. `lean` bends the trunk toward +x. */
export function palm(seed = 0, height = 4.4, lean = 0.9): THREE.Mesh {
  return cachedModel(`sd-palm:${seed}:${height}:${lean}`, () => {
    const m = new Model();
    const curve = new THREE.CatmullRomCurve3([[0, -0.2], [lean * 0.18, height * 0.35], [lean * 0.55, height * 0.72], [lean, height]].map(([x, y]) => new THREE.Vector3(x, y, 0)));
    const rings = Math.round(height * 5);
    const up = new THREE.Vector3(0, 1, 0);
    const q = new THREE.Quaternion();
    const e = new THREE.Euler();
    for (let i = 0; i < rings; i++) {
      const k = i / rings;
      const p = curve.getPointAt(k);
      e.setFromQuaternion(q.setFromUnitVectors(up, curve.getTangentAt(k)));
      const r = 0.25 - k * 0.1 + (i === 0 ? 0.06 : 0);
      m.add(new THREE.CylinderGeometry(r * 1.12, r * 0.92, (height / rings) * 1.25, 18), i % 2 ? 0x9a7048 : 0x85603d, { at: [p.x, p.y, p.z], rot: [e.x, e.y, e.z], finish: 'wood' });
    }
    const top = curve.getPointAt(1);
    for (let i = 0; i < 4; i++) m.add(new THREE.SphereGeometry(0.15, 16, 10), 0x6a4a2a, { at: [top.x + Math.cos(i * 1.6) * 0.2, top.y - 0.14, Math.sin(i * 1.6) * 0.2], finish: 'fur' });
    const dark = new THREE.Color(0x2c8a46);
    const lite = new THREE.Color(0x9ed04c);
    const c = new THREE.Color();
    for (let f = 0; f < 11; f++) {
      const a = (f / 11) * Math.PI * 2 + seed;
      const inner = f % 2;
      const len = inner ? 1.75 : 2.15;
      const rise = inner ? 0.75 : 0.32;
      const at = (k: number) => [k * len * (1 - k * 0.12), rise * Math.sin(k * 2.1) * 1.2 - k * k * (inner ? 0.9 : 1.15)] as const;
      for (let j = 0; j < 17; j++) {
        const k = 0.08 + (j / 17) * 0.94;
        const [px, py] = at(k);
        const [nx, ny] = at(k + 0.05);
        const pitch = Math.atan2(ny - py, nx - px);
        const w = (0.34 + 0.46 * Math.sin(Math.min(1, k * 1.15) * Math.PI)) * (len / 2.15);
        c.copy(dark).lerp(lite, k * 0.75 + (inner ? 0.2 : 0));
        for (const s of [-1, 1]) {
          const leaf = new THREE.ConeGeometry(0.075, w, 4).scale(1, 1, 0.22).translate(0, w / 2, 0);
          // Lie flat, sweep toward the tip and droop.
          leaf.rotateX(Math.PI / 2).rotateX(0.38).rotateY(0.62);
          if (s < 0) leaf.scale(1, 1, -1);
          if (s < 0) flip(leaf);
          leaf.rotateZ(pitch).translate(px, py, 0).rotateY(-a);
          m.add(leaf, c.getHex(), { at: [top.x, top.y + 0.05, 0], roughness: 0.55 });
        }
      }
      const spine = new THREE.CatmullRomCurve3([0, 0.33, 0.66, 1].map((k) => new THREE.Vector3(at(k)[0], at(k)[1], 0)));
      m.add(new THREE.TubeGeometry(spine, 10, 0.026, 6).rotateY(-a), 0x8fae48, { at: [top.x, top.y + 0.05, 0] });
    }
    return m;
  });
}

/** Turns triangles inside out after a mirroring scale. */
function flip(geo: THREE.BufferGeometry): void {
  const ix = geo.index!;
  for (let i = 0; i < ix.count; i += 3) {
    const t = ix.getX(i);
    ix.setX(i, ix.getX(i + 1));
    ix.setX(i + 1, t);
  }
  geo.computeVertexNormals();
}

// ------------------------------------------------------------------ trimmings

/** Points along a rope hanging between two places. */
export function sag(a: [number, number, number], b: [number, number, number], dip: number): THREE.CatmullRomCurve3 {
  return new THREE.CatmullRomCurve3(Array.from({ length: 9 }, (_, i) => {
    const k = i / 8;
    return new THREE.Vector3(a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k - Math.sin(k * Math.PI) * dip, a[2] + (b[2] - a[2]) * k);
  }));
}

/** A string of pennants. */
export function bunting(m: Model, a: [number, number, number], b: [number, number, number], colors: number[], dip = 0.5, size = 0.32): void {
  const curve = sag(a, b, dip);
  m.add(new THREE.TubeGeometry(curve, 24, 0.022, 6), 0xf1e6cf, { finish: 'fabric' });
  const n = Math.round(curve.getLength() / (size * 1.25));
  const yaw = -Math.atan2(b[2] - a[2], b[0] - a[0]);
  const tri = new THREE.Shape([new THREE.Vector2(-size * 0.45, 0), new THREE.Vector2(0, -size * 1.15), new THREE.Vector2(size * 0.45, 0)]);
  const geo = new THREE.ExtrudeGeometry(tri, { depth: 0.02, bevelEnabled: false });
  for (let i = 0; i < n; i++) {
    const p = curve.getPointAt((i + 0.5) / n);
    m.add(geo, colors[i % colors.length], { at: [p.x, p.y, p.z], rot: [Math.sin(i * 2.1) * 0.25, yaw, 0], finish: 'fabric' });
  }
}

/** A string of round bulbs that glow. */
export function bulbs(m: Model, a: [number, number, number], b: [number, number, number], colors: number[], dip = 0.6, glow = 1.6): void {
  const curve = sag(a, b, dip);
  m.add(new THREE.TubeGeometry(curve, 24, 0.018, 6), 0x3a3040);
  const n = Math.max(3, Math.round(curve.getLength() / 0.75));
  for (let i = 0; i < n; i++) {
    const p = curve.getPointAt((i + 0.5) / n);
    m.add(new THREE.CylinderGeometry(0.035, 0.045, 0.07, 8), 0x4a4050, { at: [p.x, p.y - 0.04, p.z] });
    m.add(new THREE.SphereGeometry(0.075, 12, 9), colors[i % colors.length], { at: [p.x, p.y - 0.13, p.z], glow });
  }
}

/** Stave barrel with iron hoops, one unit tall. */
export function barrel(color = 0x9a6236, hoop = 0x6d7080): THREE.Mesh {
  return cachedModel(`sd-barrel:${color}:${hoop}`, () => {
    const m = new Model();
    const bulge = (y: number) => 0.36 + 0.07 * Math.cos((y - 0.5) * Math.PI);
    const pts = [new THREE.Vector2(0, 0.05), new THREE.Vector2(0.3, 0.05), new THREE.Vector2(0.32, 0), ...Array.from({ length: 11 }, (_, i) => new THREE.Vector2(bulge(i / 10), i / 10)), new THREE.Vector2(0.32, 1), new THREE.Vector2(0.3, 0.94), new THREE.Vector2(0, 0.94)];
    m.add(new THREE.LatheGeometry(pts, 32), color, { finish: 'wood' });
    for (const y of [0.1, 0.3, 0.7, 0.9]) m.add(new THREE.CylinderGeometry(bulge(y) + 0.02, bulge(y) + 0.02, 0.07, 32), hoop, { at: [0, y, 0], finish: 'metal', roughness: 0.4 });
    return m;
  });
}

/** Framed crate with corner irons; `half` is half its width, `h` its height. */
export function crate(half: number, h: number, color = 0xb5783f, frame = 0x7d4e2a, iron?: number): THREE.Mesh {
  return cachedModel(`sd-crate:${half}:${h}:${color}:${frame}:${iron}`, () => {
    const m = new Model();
    const w = half * 2;
    const b = Math.min(0.2, w * 0.13);
    const n = Math.max(3, Math.round(h / 0.32));
    for (let i = 0; i < n; i++) m.add(new THREE.BoxGeometry(w - b * 0.7, h / n - 0.018, w - b * 0.7), color, { at: [0, ((i + 0.5) * h) / n, 0], finish: 'wood', grain: 'x', paint: (c) => void c.multiplyScalar(0.88 + ((i * 7) % 5) * 0.05) });
    for (const x of [-1, 1]) {
      for (const z of [-1, 1]) m.add(new THREE.BoxGeometry(b, h, b), frame, { at: [x * (half - b / 2), h / 2, z * (half - b / 2)], finish: 'wood' });
      for (const y of [b / 2, h - b / 2]) {
        m.add(new THREE.BoxGeometry(w - b * 2, b, b), frame, { at: [0, y, x * (half - b / 2)], finish: 'wood', grain: 'x' });
        m.add(new THREE.BoxGeometry(b, b, w - b * 2), frame, { at: [x * (half - b / 2), y, 0], finish: 'wood', grain: 'z' });
      }
      // Diagonal braces on every side.
      const len = Math.hypot(w - b * 2, h - b * 2);
      const tilt = Math.atan2(h - b * 2, w - b * 2);
      m.add(new THREE.BoxGeometry(len, b * 0.8, b * 0.5), frame, { at: [0, h / 2, x * (half - b * 0.42)], rot: [0, 0, tilt * x], finish: 'wood', grain: 'x' });
      m.add(new THREE.BoxGeometry(b * 0.5, b * 0.8, len), frame, { at: [x * (half - b * 0.42), h / 2, 0], rot: [tilt * x, 0, 0], finish: 'wood', grain: 'z' });
    }
    if (iron !== undefined) {
      for (const x of [-1, 1]) for (const y of [0, 1]) for (const z of [-1, 1]) m.add(new THREE.BoxGeometry(b * 1.5, b * 1.5, b * 1.5), iron, { at: [x * (half - b * 0.62), b * 0.7 + y * (h - b * 1.4), z * (half - b * 0.62)], roughness: 0.42, metalness: 0.45 });
// A shipping star stencilled on the lid.
      m.add(new THREE.ShapeGeometry(starShape(half * 0.42)).rotateX(-Math.PI / 2), frame, { at: [0, h + 0.004, 0], roughness: 0.9 });
    }
    return m;
  });
}

/** Specks hanging in the air: pollen, embers, sea spray. */
export class Motes {
  readonly points: THREE.Points;
  private base: Float32Array;

  constructor(seed: number, count: number, private half: [number, number, number], at: [number, number, number], color: number, size: number, private rise = 0.15) {
    const r = seeded(seed);
    this.base = new Float32Array(count * 3);
    for (let i = 0; i < this.base.length; i++) this.base[i] = r();
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 3), 3));
    this.points = new THREE.Points(geo, new THREE.PointsMaterial({ color, size, map: dot(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    this.points.position.set(...at);
    this.points.frustumCulled = false;
    this.update(0);
  }

  update(t: number): void {
    const pos = this.points.geometry.getAttribute('position') as THREE.BufferAttribute;
    const [hx, hy, hz] = this.half;
    for (let i = 0; i < pos.count; i++) {
      const [a, b, c] = [this.base[i * 3], this.base[i * 3 + 1], this.base[i * 3 + 2]];
      const y = (b + (t * this.rise * (0.5 + a)) / (hy * 2)) % 1;
      pos.setXYZ(i, (a * 2 - 1) * hx + Math.sin(t * 0.5 + b * 20) * 0.5, y * hy * 2, (c * 2 - 1) * hz + Math.cos(t * 0.4 + a * 20) * 0.5);
    }
    pos.needsUpdate = true;
  }
}

let dotTexture: THREE.CanvasTexture | null = null;

function dot(): THREE.CanvasTexture {
  if (dotTexture) return dotTexture;
  const c = document.createElement('canvas');
  c.width = c.height = 32;
  const g = c.getContext('2d')!;
  const grad = g.createRadialGradient(16, 16, 0, 16, 16, 16);
  grad.addColorStop(0, '#fff');
  grad.addColorStop(0.35, 'rgba(255,255,255,.7)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 32, 32);
  return (dotTexture = new THREE.CanvasTexture(c));
}

/** A puff of debris, fire or paint. Shape comes from time alone. Drop it when `update` returns false. */
export class Burst {
  readonly group = new THREE.Group();
  private t = 0;
  private puffs: THREE.InstancedMesh;
  private flash: THREE.Mesh<THREE.SphereGeometry, THREE.MeshBasicMaterial>;
  private o = new THREE.Object3D();

  constructor(at: THREE.Vector3, colors: number[], private size = 1, private life = 0.55, private count = 16) {
    this.puffs = new THREE.InstancedMesh(puffGeo, new THREE.MeshStandardMaterial({ roughness: 0.8, emissive: colors[0], emissiveIntensity: 0.25 }), count);
    const c = new THREE.Color();
    for (let i = 0; i < count; i++) this.puffs.setColorAt(i, c.setHex(colors[i % colors.length]));
    this.puffs.frustumCulled = false;
    this.flash = new THREE.Mesh(puffGeo, new THREE.MeshBasicMaterial({ color: 0xfff0c0, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    this.group.add(this.puffs, this.flash);
    this.group.position.copy(at);
    this.update(0);
  }

  update(dt: number): boolean {
    this.t += dt;
    const k = Math.min(1, this.t / this.life);
    const out = 1 - (1 - k) ** 3;
    for (let i = 0; i < this.count; i++) {
      const a = i * 2.4;
      const up = 0.15 + ((i * 7) % 10) / 11;
      const reach = this.size * (0.7 + ((i * 3) % 5) * 0.16) * out;
      this.o.position.set(Math.cos(a) * reach * (1.15 - up * 0.6), up * reach * 1.1 - k * k * this.size * 0.5, Math.sin(a) * reach * (1.15 - up * 0.6));
      this.o.scale.setScalar(Math.min(this.size, 1.2) * (0.16 + ((i * 5) % 4) * 0.045) * (1 - k ** 2.5) + 1e-4);
      this.o.updateMatrix();
      this.puffs.setMatrixAt(i, this.o.matrix);
    }
    this.puffs.instanceMatrix.needsUpdate = true;
    this.flash.scale.setScalar(this.size * (0.3 + out * 0.6));
    this.flash.material.opacity = Math.max(0, 0.85 - k * 3);
    if (this.t < this.life) return true;
    this.group.removeFromParent();
    this.puffs.dispose();
    (this.puffs.material as THREE.Material).dispose();
    this.flash.material.dispose();
    return false;
  }
}

const puffGeo = new THREE.SphereGeometry(1, 12, 8);

/** Runs a list of bursts and forgets the finished ones. */
export class Bursts {
  private live: Burst[] = [];

  constructor(private scene: THREE.Scene) {}

  add(at: THREE.Vector3, colors: number[], size?: number, life?: number, count?: number): void {
    const b = new Burst(at, colors, size, life, count);
    this.scene.add(b.group);
    this.live.push(b);
  }

  update(dt: number): void {
    this.live = this.live.filter((b) => b.update(dt));
  }
}
