import * as THREE from 'three';
import { FINISHES, type Finish } from '../render/detail';
import { addLights, skyDome } from '../render/environment';
import { cachedModel, Model, modelMesh } from '../render/model';
import { bevelCylinder } from '../render/refine';
import { ball, blend, limb, overlap, plane, ripple, type Sdf, type V3 } from '../render/sculpt';
import { finishCode, toon } from '../render/toon';

/*
 * Building blocks for minigame arenas that sit in a real place: rolling
 * ground, water, trees, boulders, crates, bursts of debris. Everything here is
 * scenery, so it draws its randomness from fixed seeds and never from
 * `game.rng`, which online peers must consume identically.
 */

// ------------------------------------------------------------------ noise

function lattice(x: number, y: number, s: number): number {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(s + 11, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** Smooth value noise, 0..1. */
export function noise2(x: number, y: number, seed = 0): number {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  let fx = x - xi;
  let fy = y - yi;
  fx = fx * fx * (3 - 2 * fx);
  fy = fy * fy * (3 - 2 * fy);
  const a = lattice(xi, yi, seed) + (lattice(xi + 1, yi, seed) - lattice(xi, yi, seed)) * fx;
  const b = lattice(xi, yi + 1, seed) + (lattice(xi + 1, yi + 1, seed) - lattice(xi, yi + 1, seed)) * fx;
  return a + (b - a) * fy;
}

/** Layered noise, 0..1, centered on 0.5. */
export function fbm2(x: number, y: number, seed = 0, octaves = 4): number {
  let sum = 0;
  let amp = 0.5;
  let norm = 0;
  for (let i = 0; i < octaves; i++) {
    sum += noise2(x, y, seed + i) * amp;
    norm += amp;
    amp *= 0.5;
    x = x * 2.03 + 5.1;
    y = y * 2.03 + 3.7;
  }
  return sum / norm;
}

export const smooth = (x: number, a: number, b: number): number => THREE.MathUtils.smoothstep(x, a, b);

/** A private dice sequence for placing scenery. */
export function dice(seed: number): (min?: number, max?: number) => number {
  let s = seed >>> 0;
  return (min = 0, max = 1) => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), s | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return min + (((t ^ (t >>> 14)) >>> 0) / 4294967296) * (max - min);
  };
}

// ------------------------------------------------------------------ light

export interface Daylight {
  top: number;
  bottom: number;
  clouds?: number;
  /** Direction toward the sun. */
  sun?: V3;
  sunColor?: number;
  intensity?: number;
  /** Half-size of the shadowed area, and its middle. */
  reach?: number;
  center?: V3;
  /** Distance haze in the horizon's color. */
  haze?: [near: number, far: number];
  /** Sky and bounce light from below, and how strong they are. */
  fill?: [sky: number, ground: number, intensity: number];
}

/** Sky, haze and a sun whose direction, color and shadows all agree. */
export function daylight(scene: THREE.Scene, o: Daylight): THREE.DirectionalLight {
  const dir = new THREE.Vector3(...(o.sun ?? [8, 14, 6])).normalize();
  const color = o.sunColor ?? 0xfff0d0;
  scene.add(skyDome(o.top, o.bottom, { sun: dir, sunColor: color, ...(o.clouds === undefined ? {} : { clouds: o.clouds }) }));
  if (o.haze) scene.fog = new THREE.Fog(o.bottom, ...o.haze);
  const sun = addLights(scene);
  sun.color.setHex(color);
  sun.intensity = o.intensity ?? 2.8;
  const s = o.reach ?? 14;
  Object.assign(sun.shadow.camera, { left: -s, right: s, top: s, bottom: -s, near: 1, far: 90 });
  sun.shadow.camera.updateProjectionMatrix();
  sun.userData.dir = dir;
  scene.add(sun.target);
  aimSun(sun, new THREE.Vector3(...(o.center ?? [0, 0, 0])));
  const hemi = scene.children.find((c): c is THREE.HemisphereLight => c instanceof THREE.HemisphereLight);
  if (hemi && o.fill) {
    hemi.color.setHex(o.fill[0]);
    hemi.groundColor.setHex(o.fill[1]);
    hemi.intensity = o.fill[2];
  }
  return sun;
}

/** Moves the shadowed area; call every frame for games that travel. */
export function aimSun(sun: THREE.DirectionalLight, center: THREE.Vector3): void {
  sun.target.position.copy(center);
  sun.position.copy(center).addScaledVector(sun.userData.dir as THREE.Vector3, 45);
}

// ------------------------------------------------------------------ ground

const geoCache = new Map<string, THREE.BufferGeometry>();

function cachedGeo(key: string, build: () => THREE.BufferGeometry): THREE.BufferGeometry {
  let geo = geoCache.get(key);
  if (!geo) geoCache.set(key, (geo = build()));
  return geo;
}

export interface GroundOptions {
  x: [number, number];
  z: [number, number];
  /** Grid cells along x and z. */
  cells: [number, number];
  /** Above 1, crowds the grid toward the middle of an axis (x, then z). */
  dense?: number | [number, number];
  height: (x: number, z: number) => number;
  color: number;
  paint?: (c: THREE.Color, x: number, z: number, y: number, steep: number) => void;
  finish?: Finish;
  roughness?: number;
}

/** A sculpted landscape: height field with painted soil, one draw call. */
export function ground(key: string, o: GroundOptions): THREE.Mesh {
  const geo = cachedGeo(`ground:${key}`, () => {
    const [nx, nz] = o.cells;
    const count = (nx + 1) * (nz + 1);
    const pos = new Float32Array(count * 3);
    const nor = new Float32Array(count * 3);
    const col = new Float32Array(count * 3);
    const sur = new Float32Array(count * 4);
    const [dx, dz] = typeof o.dense === 'number' ? [o.dense, o.dense] : (o.dense ?? [1, 1]);
    const spread = (t: number, [a, b]: [number, number], dense: number) => {
      const u = t * 2 - 1;
      return (a + b) / 2 + (Math.sign(u) * Math.abs(u) ** dense * (b - a)) / 2;
    };
    const spec = FINISHES[o.finish ?? 'earth'];
    const surf = [finishCode(o.finish ?? 'earth'), o.roughness ?? spec.roughness, 0, 0];
    const c = new THREE.Color();
    const n = new THREE.Vector3();
    for (let j = 0, v = 0; j <= nz; j++) {
      for (let i = 0; i <= nx; i++, v++) {
        const x = spread(i / nx, o.x, dx);
        const z = spread(j / nz, o.z, dz);
        const y = o.height(x, z);
        const e = 0.05;
        n.set(o.height(x - e, z) - o.height(x + e, z), 2 * e, o.height(x, z - e) - o.height(x, z + e)).normalize();
        pos.set([x, y, z], v * 3);
        n.toArray(nor, v * 3);
        c.setHex(o.color);
        o.paint?.(c, x, z, y, 1 - n.y);
        c.toArray(col, v * 3);
        sur.set(surf, v * 4);
      }
    }
    const index: number[] = [];
    for (let j = 0; j < nz; j++) {
      for (let i = 0; i < nx; i++) {
        const a = j * (nx + 1) + i;
        index.push(a, a + nx + 1, a + 1, a + 1, a + nx + 1, a + nx + 2);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.setAttribute('surf', new THREE.BufferAttribute(sur, 4));
    g.setIndex(index);
    return g;
  });
  return modelMesh(geo);
}

// ------------------------------------------------------------------ water

export interface WaterOptions {
  x: [number, number];
  z: [number, number];
  cells: [number, number];
  y?: number;
  shallow: number;
  deep: number;
  foamColor?: number;
  /** Units per second the surface streams along x and z. */
  flow?: [number, number];
  /** Wave steepness. */
  chop?: number;
  /** 0..1 whitewater at a spot: around rocks, along banks. */
  foam?: (x: number, z: number) => number;
}

/** Streaming water with moving ripples, depth color and lacy foam. Advance `userData.time.value`. */
export function water(key: string | null, o: WaterOptions): THREE.Mesh {
  const build = () => {
    const g = new THREE.PlaneGeometry(o.x[1] - o.x[0], o.z[1] - o.z[0], ...o.cells);
    g.rotateX(-Math.PI / 2);
    g.translate((o.x[0] + o.x[1]) / 2, 0, (o.z[0] + o.z[1]) / 2);
    const pos = g.getAttribute('position');
    const foam = new Float32Array(pos.count);
    if (o.foam) for (let i = 0; i < pos.count; i++) foam[i] = o.foam(pos.getX(i), pos.getZ(i));
    g.setAttribute('foam', new THREE.BufferAttribute(foam, 1));
    return g;
  };
  // Water around randomly placed rocks (no key) is shaped anew every time.
  const geo = key === null ? build() : cachedGeo(`water:${key}`, build);
  const time = { value: 0 };
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.12, metalness: 0 });
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, {
      time,
      shallow: { value: new THREE.Color(o.shallow) },
      deep: { value: new THREE.Color(o.deep) },
      foamColor: { value: new THREE.Color(o.foamColor ?? 0xffffff) },
      flow: { value: new THREE.Vector2(...(o.flow ?? [0.2, 0.3])) },
      chop: { value: o.chop ?? 0.35 },
    });
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float foam;\nvarying float vFoam;\nvarying vec2 vFlowPos;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvFoam = foam;\nvFlowPos = (modelMatrix * vec4(position, 1.0)).xz;');
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        /* glsl */ `#include <common>
        uniform float time, chop;
        uniform vec3 shallow, deep, foamColor;
        uniform vec2 flow;
        uniform mat3 normalMatrix;
        varying float vFoam;
        varying vec2 vFlowPos;
        float wHash(vec2 p) { p = fract(p * vec2(0.1031, 0.1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
        float wNoise(vec2 p) {
          vec2 i = floor(p), f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          return mix(mix(wHash(i), wHash(i + vec2(1, 0)), f.x), mix(wHash(i + vec2(0, 1)), wHash(i + vec2(1, 1)), f.x), f.y);
        }
        // Two layers sliding past each other keep the surface from looking like a scrolling picture.
        float wHeight(vec2 p) {
          vec2 d = flow * time;
          return wNoise(p * 0.9 - d * 0.9) * 0.55 + wNoise(p * 2.3 - d * 2.7 + 7.0) * 0.3 + wNoise(p * 5.1 + d.yx * 1.6 - d * 4.0) * 0.15;
        }
        float wH;`,
      )
      .replace(
        '#include <color_fragment>',
        /* glsl */ `#include <color_fragment>
        wH = wHeight(vFlowPos);
        diffuseColor.rgb = mix(deep, shallow, smoothstep(0.25, 0.75, wH) * 0.8 + vFoam * 0.4);
        vec2 fd = vFlowPos * 1.7 - flow * time * 1.7;
        float lace = 1.0 - abs(wNoise(fd + wNoise(fd * 1.9) * 1.4) * 2.0 - 1.0);
        lace = mix(lace, 1.0 - abs(wNoise(fd * 2.6 + 3.0) * 2.0 - 1.0), 0.35);
        float white = smoothstep(1.0 - vFoam * 0.75, 1.12 - vFoam * 0.7, lace + vFoam * 0.12);
        diffuseColor.rgb = mix(diffuseColor.rgb, foamColor, clamp(white, 0.0, 1.0) * step(0.02, vFoam));`,
      )
      .replace(
        '#include <normal_fragment_maps>',
        /* glsl */ `#include <normal_fragment_maps>
        {
          vec2 e = vec2(0.06, 0.0);
          vec3 slope = vec3(wH - wHeight(vFlowPos + e.xy), 0.0, wH - wHeight(vFlowPos + e.yx)) / e.x * chop;
          normal = normalize(normal + normalMatrix * slope);
        }`,
      );
  };
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.y = o.y ?? 0;
  mesh.receiveShadow = true;
  mesh.userData.time = time;
  return mesh;
}

// ------------------------------------------------------------------ copies

export interface Spot {
  at: V3;
  ry?: number;
  tilt?: [number, number];
  s?: number | V3;
  tint?: number;
}

/** Many copies of one model in a single draw call. */
export function scatter(model: THREE.Mesh, spots: Spot[], shadows = true): THREE.InstancedMesh {
  const mesh = new THREE.InstancedMesh(model.geometry, model.material, spots.length);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  const c = new THREE.Color();
  const tinted = spots.some((s) => s.tint !== undefined);
  spots.forEach((spot, i) => {
    const s = spot.s ?? 1;
    e.set(spot.tilt?.[0] ?? 0, spot.ry ?? 0, spot.tilt?.[1] ?? 0, 'YXZ');
    m.compose(new THREE.Vector3(...spot.at), q.setFromEuler(e), typeof s === 'number' ? new THREE.Vector3(s, s, s) : new THREE.Vector3(...s));
    mesh.setMatrixAt(i, m);
    if (tinted) mesh.setColorAt(i, c.setHex(spot.tint ?? 0xffffff));
  });
  mesh.castShadow = shadows;
  mesh.receiveShadow = true;
  return mesh;
}

/** `scatter` for long courses: splits the copies into strips along z, so what is out of view costs nothing. */
export function scatterStrips(model: THREE.Mesh, spots: Spot[], depth = 30, shadows = true): THREE.Group {
  const strips = new Map<number, Spot[]>();
  for (const s of spots) {
    const k = Math.floor(s.at[2] / depth);
    if (!strips.has(k)) strips.set(k, []);
    strips.get(k)!.push(s);
  }
  const g = new THREE.Group();
  for (const list of strips.values()) g.add(scatter(model, list, shadows));
  return g;
}

// ------------------------------------------------------------------ nature

/** A weathered rock about one unit in radius: rounded, chipped flat in places, moss optional. */
export function boulder(seed: number, color = 0x8d8698, moss?: number, cell = 0.075): THREE.Mesh {
  return cachedModel(`land:boulder:${seed}:${color}:${moss}:${cell}`, () => {
    const m = new Model();
    m.sculpt(boulderSdf(seed), color, {
      cell,
      min: [-1.15, -1.1, -1.15],
      max: [1.15, 1.1, 1.15],
      finish: 'stone',
      paint: (c, x, y, z) => {
        const n = fbm2(x * 1.6 + seed, z * 1.6 + y, seed);
        c.multiplyScalar(0.78 + n * 0.44);
        if (moss !== undefined) c.lerp(tone.setHex(moss), smooth(y + (n - 0.5) * 1.4, 0.3, 0.6));
      },
    });
    return m;
  });
}

const tone = new THREE.Color();

export function boulderSdf(seed: number, cuts = 11): Sdf {
  const r = dice(seed * 97 + 5);
  const flats: Sdf[] = [];
  for (let i = 0; i < cuts; i++) {
    const a = i * 2.39996 + r(-0.4, 0.4);
    const y = 1 - ((i + 0.5) / cuts) * 2;
    const k = Math.sqrt(1 - y * y);
    flats.push(plane([Math.cos(a) * k, y, Math.sin(a) * k], r(0.74, 0.95)));
  }
  return ripple(overlap(0.14, ball(0, 0, 0, 1.02), ...flats), (x, y, z) => (Math.sin(x * 5 + seed) * Math.sin(y * 4.3 + z * 2) + Math.sin(z * 6.1 - x * 3)) * 0.018);
}

/** Layered conifer about 3.4 units tall. `snow` lays a white blanket over every tier. */
export function conifer(kind: 0 | 1 | 2, color: number, snow = false, cell = 0.1): THREE.Mesh {
  return cachedModel(`land:conifer:${kind}:${color}:${snow}:${cell}`, () => {
    const m = new Model();
    const tiers = 4 + (kind === 1 ? 1 : 0);
    const tall = 3.4 + kind * 0.25;
    const wide = [1.02, 0.86, 1.15][kind];
    const skirts = (lift: number, shrink: number): Sdf => {
      const parts: Sdf[] = [];
      for (let i = 0; i < tiers; i++) {
        const k = i / tiers;
        const y0 = 0.62 + k * (tall - 1.2) + lift;
        const h = ((tall - 0.6) / tiers) * 1.75;
        const R = wide * (1 - k * 0.74) * shrink;
        const lobes = 9 - i;
        parts.push((x, y, z) => {
          const a = Math.atan2(z, x);
          const wave = Math.sin(a * lobes + i * 1.7 + kind);
          const d = Math.hypot(x, z);
          // Boughs droop at the rim, more between the lobes than under them.
          const t = THREE.MathUtils.clamp((y - y0 + wave * 0.07) / h, 0, 1);
          const r = R * (1 - t) ** 1.25 * (1 + wave * 0.13 * (1 - t));
          return Math.max((d - r) * 0.62, y0 - 0.12 * (1 - d / R) - wave * 0.07 - y, y - y0 - h) - 0.03;
        });
      }
      return blend(0.07, ...parts);
    };
    const deep = tone.setHex(color).clone().multiplyScalar(0.5);
    m.sculpt(skirts(0, 1), color, {
      cell,
      min: [-1.4, 0.2, -1.4],
      max: [1.4, tall + 0.5, 1.4],
      finish: 'foliage',
      paint: (c, x, y, z) => {
        const k = (((y - 0.62) / (tall - 1.2)) * tiers + 10) % 1;
        c.lerp(deep, 0.5 * (1 - smooth(Math.hypot(x, z), 0.1, wide * 0.9)) + 0.25 * k);
      },
    });
    if (snow) m.sculpt(skirts(0.13, 0.9), 0xeaf2ff, { cell, min: [-1.4, 0.3, -1.4], max: [1.4, tall + 0.7, 1.4], finish: 'plaster' });
    m.add(new THREE.CylinderGeometry(0.13, 0.22, 1.1, 10), 0x6d4630, { at: [0, 0.5, 0], finish: 'wood' });
    return m;
  });
}

/** Broadleaf tree about 3.6 units tall with a forked trunk and clumped crown. */
export function broadleaf(seed: number, leaf: number, bark = 0x7a5138, cell = 0.09): THREE.Mesh {
  return cachedModel(`land:broadleaf:${seed}:${leaf}:${bark}:${cell}`, () => {
    const m = new Model();
    const r = dice(seed * 31 + 3);
    const clumps: V3[] = [[0, 2.75, 0]];
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + r(-0.3, 0.3);
      clumps.push([Math.cos(a) * r(0.65, 0.9), 2.35 + r(-0.25, 0.4), Math.sin(a) * r(0.65, 0.9)]);
    }
    m.sculpt(blend(0.12, limb([0, 0, 0], [0.04, 1.4, 0], 0.24, 0.15), ...clumps.slice(1, 5).map((c) => limb([0.02, 1.1, 0], [c[0] * 0.8, c[1] - 0.2, c[2] * 0.8], 0.12, 0.06)), ...[0, 1.3, 2.6, 3.9, 5.2].map((a) => limb([0, 0.2, 0], [Math.cos(a) * 0.42, -0.04, Math.sin(a) * 0.42], 0.13, 0.05))), bark, {
      cell: cell * 0.7,
      min: [-1.1, -0.1, -1.1],
      max: [1.1, 2.8, 1.1],
      finish: 'wood',
    });
    const crown = ripple(blend(0.16, ...clumps.map(([x, y, z], i) => ball(x, y, z, i ? r(0.55, 0.74) : 0.95))), (x, y, z) => Math.sin(x * 9 + seed) * Math.sin(y * 9) * Math.sin(z * 9 + 1) * 0.07);
    const deep = new THREE.Color(leaf).multiplyScalar(0.45);
    const lit = new THREE.Color(leaf).lerp(new THREE.Color(0xf4ff8a), 0.28);
    m.sculpt(crown, leaf, {
      cell,
      min: [-1.8, 1.3, -1.8],
      max: [1.8, 3.9, 1.8],
      finish: 'foliage',
      paint: (c, x, y, z) => void c.lerp(deep, 1 - smooth(y, 1.6, 2.7)).lerp(lit, smooth(y + noise2(x * 3, z * 3, 4) * 0.6, 2.9, 3.8)),
    });
    return m;
  });
}

/** A clump of curved blades, about 0.4 tall. */
export function grassTuft(color: number, tip: number): THREE.Mesh {
  return cachedModel(`land:tuft:${color}:${tip}`, () => {
    const m = new Model();
    const end = new THREE.Color(tip);
    for (let i = 0; i < 9; i++) {
      const a = i * 2.4;
      const h = 0.26 + ((i * 5) % 7) * 0.03;
      const blade = new THREE.ConeGeometry(0.028, h, 4, 3);
      const pos = blade.getAttribute('position');
      for (let v = 0; v < pos.count; v++) {
        const k = pos.getY(v) / h + 0.5;
        pos.setXYZ(v, pos.getX(v) + k * k * 0.14, pos.getY(v) + h / 2, pos.getZ(v) * 0.5);
      }
      blade.computeVertexNormals();
      m.add(blade, color, { at: [Math.cos(a) * 0.05, 0, Math.sin(a) * 0.05], rot: [0, -a, 0], roughness: 0.75, paint: (c, _x, y) => void c.lerp(end, smooth(y / h, 0.2, 1)) });
    }
    return m;
  });
}

/** A few daisies on stems, about 0.35 tall. */
export function flowers(petal: number, heart = 0xffc02e): THREE.Mesh {
  return cachedModel(`land:flowers:${petal}`, () => {
    const m = new Model();
    for (let i = 0; i < 3; i++) {
      const a = i * 2.1;
      const [x, z, h] = [Math.cos(a) * 0.13, Math.sin(a) * 0.13, 0.22 + i * 0.05];
      m.add(new THREE.CylinderGeometry(0.01, 0.014, h, 5), 0x3f8a3c, { at: [x, h / 2, z] });
      for (let p = 0; p < 6; p++) {
        const b = p * 1.047;
        m.add(new THREE.SphereGeometry(0.036, 6, 5), petal, { at: [x + Math.cos(b) * 0.052, h, z + Math.sin(b) * 0.052], rot: [0, -b, 0], scale: [1.25, 0.35, 0.75] });
      }
      m.add(new THREE.SphereGeometry(0.03, 6, 5), heart, { at: [x, h + 0.012, z], scale: [1, 0.7, 1] });
    }
    return m;
  });
}

// ------------------------------------------------------------------ cloth

/** A smooth sheet through `at(u, v)`, both in 0..1: curtains, sails, awnings. Faces the side where u runs right and v runs up. */
export function sheet(nu: number, nv: number, at: (u: number, v: number) => V3): THREE.BufferGeometry {
  const pos = new Float32Array((nu + 1) * (nv + 1) * 3);
  const uv = new Float32Array((nu + 1) * (nv + 1) * 2);
  const index: number[] = [];
  for (let j = 0; j <= nv; j++) {
    for (let i = 0; i <= nu; i++) {
      const a = j * (nu + 1) + i;
      pos.set(at(i / nu, j / nv), a * 3);
      uv.set([i / nu, j / nv], a * 2);
      if (i < nu && j < nv) index.push(a, a + 1, a + nu + 1, a + 1, a + nu + 2, a + nu + 1);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

// ------------------------------------------------------------------ carpentry

/** Adds a beam or board with the grain running along its longest side. */
export function beam(m: Model, size: V3, color: number, at: V3, rot?: V3): void {
  const [w, h, d] = size;
  m.add(new THREE.BoxGeometry(w, h, d), color, { at, rot, finish: 'wood', grain: w >= h && w >= d ? 'x' : d >= h ? 'z' : 'y' });
}

/** Adds a rope, hose or cable through `pts`. */
export function cord(m: Model, pts: V3[], r: number, color: number, finish: Finish = 'fabric'): void {
  const curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)));
  m.add(new THREE.TubeGeometry(curve, pts.length * 7, r, 9), color, { finish });
}

/** A coopered barrel: bulging staves, iron hoops, recessed lid. Stands on y = 0. */
export function addBarrel(m: Model, at: V3, r: number, h: number, wood = 0x9a6238, hoop = 0x4a4652): void {
  const pts = [[0, 0], [0.8, 0], [0.84, 0.03], [0.93, 0.2], [1, 0.5], [0.93, 0.8], [0.84, 0.97], [0.8, 1], [0.74, 1], [0.73, 0.94], [0, 0.94]].map(([x, y]) => new THREE.Vector2(x * r, y * h));
  const staves = 14;
  m.add(new THREE.LatheGeometry(pts, 56), wood, {
    at,
    finish: 'wood',
    paint: (c, x, _y, z) => {
      const a = ((Math.atan2(z, x) / Math.PI / 2 + 1) * staves) % 1;
      c.multiplyScalar(0.55 + 0.45 * smooth(Math.min(a, 1 - a), 0, 0.09));
    },
  });
  for (const [k, R] of [[0.13, 0.905], [0.32, 0.98], [0.68, 0.98], [0.87, 0.905]]) {
    m.add(bevelCylinder(R * r * 1.02, R * r * 1.02, h * 0.06, 48, 0.01), hoop, { at: [at[0], at[1] + h * k, at[2]], finish: 'metal', roughness: 0.45 });
  }
}

/** A plank crate with a cross-braced face and iron corners, centred on its base. */
export function addCrate(m: Model, at: V3, size: V3, wood = 0xb57a42, trim = 0x8a5530): void {
  const [w, h, d] = size;
  const [x, y, z] = at;
  const t = 0.09;
  m.add(new THREE.BoxGeometry(w - t, h - t, d - t), wood, { at: [x, y + h / 2, z], finish: 'wood', grain: 'x', paint: (c, _x, py) => void c.multiplyScalar(0.72 + 0.28 * smooth(Math.abs(((py / 0.27 + 20) % 1) - 0.5), 0.5, 0.42)) });
  for (const sy of [t, h - t]) {
    for (const s of [-1, 1]) {
      beam(m, [w, t * 2, t], trim, [x, y + sy, z + s * (d / 2 - t / 2)]);
      beam(m, [t, t * 2, d], trim, [x + s * (w / 2 - t / 2), y + sy, z]);
    }
  }
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) beam(m, [t * 1.8, h, t * 1.8], trim, [x + sx * (w / 2 - t * 0.9), y + h / 2, z + sz * (d / 2 - t * 0.9)]);
  const brace = Math.hypot(w - t * 3, h - t * 4);
  for (const s of [-1, 1]) beam(m, [brace, t * 1.4, t * 0.7], trim, [x, y + h / 2, z + s * (d / 2 - t * 0.45)], [0, 0, s * Math.atan2(h - t * 4, w - t * 3)]);
  for (const sx of [-1, 1]) for (const sy of [0.06, h - 0.06]) for (const sz of [-1, 1]) m.add(new THREE.BoxGeometry(0.2, 0.13, 0.2), 0x4d4856, { at: [x + sx * (w / 2 - 0.085), y + sy, z + sz * (d / 2 - 0.085)], finish: 'metal', roughness: 0.42 });
}

/** String of cloth pennants sagging between two points. */
export function bunting(key: string, a: V3, b: V3, n: number, colors: number[], sag = 0.6, size = 0.42): THREE.Mesh {
  return cachedModel(`land:bunting:${key}`, () => {
    const m = new Model();
    const at = (k: number): V3 => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k - Math.sin(k * Math.PI) * sag, a[2] + (b[2] - a[2]) * k];
    cord(m, Array.from({ length: 12 }, (_, i) => at(i / 11)), 0.022, 0xf3e6c8);
    const shape = new THREE.Shape();
    shape.moveTo(-0.5, 0);
    shape.lineTo(0.5, 0);
    shape.quadraticCurveTo(0.22, -0.55, 0, -1.15);
    shape.quadraticCurveTo(-0.22, -0.55, -0.5, 0);
    const flag = new THREE.ExtrudeGeometry(shape, { depth: 0.05, bevelEnabled: true, bevelSize: 0.02, bevelThickness: 0.02, bevelSegments: 2, curveSegments: 6 });
    const yaw = Math.atan2(-(b[2] - a[2]), b[0] - a[0]);
    for (let i = 0; i < n; i++) m.add(flag, colors[i % colors.length], { at: at((i + 0.5) / n), rot: [Math.sin(i * 2.3) * 0.22, yaw, Math.sin(i * 1.7) * 0.06], scale: size, finish: 'fabric' });
    return m;
  });
}

/** A painted signboard face: canvas lettering on a lit, wood-grained plane. */
export function lettering(text: string, w: number, h: number, o: { bg: string; fg: string; font?: string; edge?: string }): THREE.Mesh {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = Math.round((512 * h) / w);
  const g = c.getContext('2d')!;
  g.fillStyle = o.bg;
  g.fillRect(0, 0, c.width, c.height);
  if (o.edge) {
    g.strokeStyle = o.edge;
    g.lineWidth = c.height * 0.05;
    g.strokeRect(c.height * 0.08, c.height * 0.08, c.width - c.height * 0.16, c.height * 0.84);
  }
  g.fillStyle = o.fg;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  let px = c.height * 0.66;
  const font = o.font ?? 'Georgia, serif';
  g.font = `900 ${px}px ${font}`;
  px *= Math.min(1, (c.width * 0.86) / g.measureText(text).width);
  g.font = `900 ${px}px ${font}`;
  g.fillText(text, c.width / 2, c.height * 0.53);
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), toon(0xffffff, { map, roughness: 0.75 }));
  mesh.receiveShadow = true;
  return mesh;
}

// ------------------------------------------------------------------ particles

export interface BurstOptions {
  color: number | number[];
  speed: number;
  /** Extra upward kick. */
  up?: number;
  size?: number;
  life?: number;
  /** How far from `at` pieces may start. */
  spread?: number;
  push?: V3;
}

/** Tumbling debris: confetti, splinters, snow, spray. One draw call for all of it. Purely cosmetic. */
export class Burst {
  readonly mesh: THREE.InstancedMesh;
  private bits: { pos: THREE.Vector3; vel: THREE.Vector3; rot: THREE.Euler; spin: THREE.Vector3; size: number; life: number; age: number }[] = [];
  private next = 0;
  private dummy = new THREE.Object3D();

  constructor(geo: THREE.BufferGeometry, material: THREE.Material, private max = 140, private gravity = 14, private floor = -Infinity, private drag = 0.6) {
    this.mesh = new THREE.InstancedMesh(geo, material, max);
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = true;
    const hidden = new THREE.Matrix4().makeScale(0, 0, 0);
    for (let i = 0; i < max; i++) {
      this.mesh.setMatrixAt(i, hidden);
      this.mesh.setColorAt(i, new THREE.Color(0xffffff));
      this.bits.push({ pos: new THREE.Vector3(), vel: new THREE.Vector3(), rot: new THREE.Euler(), spin: new THREE.Vector3(), size: 0, life: 0, age: 1 });
    }
  }

  emit(at: THREE.Vector3, n: number, o: BurstOptions): void {
    const colors = Array.isArray(o.color) ? o.color : [o.color];
    const rnd = () => Math.random() * 2 - 1;
    for (let i = 0; i < n; i++) {
      const id = this.next;
      this.next = (this.next + 1) % this.max;
      const b = this.bits[id];
      const spread = o.spread ?? 0.1;
      b.pos.set(at.x + rnd() * spread, at.y + rnd() * spread, at.z + rnd() * spread);
      b.vel.set(rnd(), rnd() * 0.7, rnd()).normalize().multiplyScalar(o.speed * (0.4 + Math.random() * 0.6));
      b.vel.y += (o.up ?? 0) * (0.5 + Math.random() * 0.5);
      if (o.push) b.vel.add(new THREE.Vector3(...o.push));
      b.rot.set(rnd() * 3, rnd() * 3, rnd() * 3);
      b.spin.set(rnd() * 9, rnd() * 9, rnd() * 9);
      b.size = (o.size ?? 0.1) * (0.6 + Math.random() * 0.8);
      b.life = (o.life ?? 1) * (0.6 + Math.random() * 0.5);
      b.age = 0;
      this.mesh.setColorAt(id, tone.setHex(colors[Math.floor(Math.random() * colors.length)]));
    }
    this.mesh.instanceColor!.needsUpdate = true;
  }

  update(dt: number): void {
    let any = false;
    this.bits.forEach((b, i) => {
      if (b.age >= b.life && b.size === 0) return;
      any = true;
      b.age += dt;
      const k = b.age / b.life;
      if (k >= 1) b.size = 0;
      b.vel.y -= this.gravity * dt;
      b.vel.multiplyScalar(Math.exp(-this.drag * dt));
      b.pos.addScaledVector(b.vel, dt);
      if (b.pos.y < this.floor) {
        b.pos.y = this.floor;
        b.vel.set(b.vel.x * 0.3, 0, b.vel.z * 0.3);
        b.spin.multiplyScalar(0.3);
      }
      b.rot.x += b.spin.x * dt;
      b.rot.y += b.spin.y * dt;
      b.rot.z += b.spin.z * dt;
      this.dummy.position.copy(b.pos);
      this.dummy.rotation.copy(b.rot);
      this.dummy.scale.setScalar(b.size * Math.min(1, (1 - k) * 3));
      this.dummy.updateMatrix();
      this.mesh.setMatrixAt(i, this.dummy.matrix);
    });
    if (any) this.mesh.instanceMatrix.needsUpdate = true;
  }
}

let dot: THREE.CanvasTexture | null = null;

/** Soft round sprite texture shared by glows and drifting specks. */
export function dotTexture(): THREE.CanvasTexture {
  if (dot) return dot;
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.35, 'rgba(255,255,255,0.55)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  dot = new THREE.CanvasTexture(c);
  return dot;
}

/** Specks drifting through a box of air: snowfall, dust, fireflies. They wrap around when they leave it. */
export class Drift {
  readonly points: THREE.Points;
  private home: Float32Array;
  private t = 0;

  constructor(n: number, private min: V3, private max: V3, private vel: V3, o: { color: number; size: number; opacity?: number; glow?: boolean; sway?: number }) {
    const r = dice(n + 17);
    this.home = new Float32Array(n * 3);
    for (let i = 0; i < n * 3; i++) this.home[i] = r();
    this.sway = o.sway ?? 0.4;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    this.points = new THREE.Points(
      geo,
      new THREE.PointsMaterial({ map: dotTexture(), color: o.color, size: o.size, transparent: true, opacity: o.opacity ?? 0.9, depthWrite: false, blending: o.glow ? THREE.AdditiveBlending : THREE.NormalBlending }),
    );
    this.points.frustumCulled = false;
    this.update(0);
  }

  private sway: number;

  update(dt: number): void {
    this.t += dt;
    const pos = this.points.geometry.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      for (let k = 0; k < 3; k++) {
        const span = this.max[k] - this.min[k];
        const p = this.home[i * 3 + k] + (this.vel[k] * this.t * (0.7 + 0.6 * this.home[i * 3 + ((k + 1) % 3)])) / span;
        const wob = k === 1 ? 0 : (Math.sin(this.t * 0.9 + i * 1.3 + k) * this.sway) / span;
        pos.array[i * 3 + k] = this.min[k] + (((p + wob) % 1) + 1) % 1 * span;
      }
    }
    pos.needsUpdate = true;
  }
}

/** Additive halo for lamps and flames. */
export function glow(color: number, size: number, opacity = 0.6): THREE.Sprite {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: dotTexture(), color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false }));
  s.scale.setScalar(size);
  return s;
}

/** Flat blob with an uneven edge, for splats and puddles. Lies on XZ, about one unit in radius. */
export function blobGeometry(seed: number, thick = 0.05): THREE.BufferGeometry {
  return cachedGeo(`blob:${seed}:${thick}`, () => {
    const r = dice(seed * 13 + 1);
    const phase = [r(0, 6), r(0, 6), r(0, 6)];
    const edge = (a: number) => 0.74 + Math.sin(a * 5 + phase[0]) * 0.13 + Math.sin(a * 8 + phase[1]) * 0.09 + Math.sin(a * 3 + phase[2]) * 0.07;
    const rings = 6;
    const seg = 48;
    const pos: number[] = [0, thick, 0];
    for (let j = 1; j <= rings; j++) {
      const k = j / rings;
      for (let i = 0; i < seg; i++) {
        const a = (i / seg) * Math.PI * 2;
        const d = k * THREE.MathUtils.lerp(0.72, edge(a), k ** 3);
        pos.push(Math.cos(a) * d, thick * Math.sqrt(1 - k ** 4), Math.sin(a) * d);
      }
    }
    const index: number[] = [];
    for (let i = 0; i < seg; i++) {
      const n = (i + 1) % seg;
      index.push(0, 1 + n, 1 + i);
      for (let j = 0; j < rings - 1; j++) {
        const [a, b, c, d] = [1 + j * seg + i, 1 + j * seg + n, 1 + (j + 1) * seg + i, 1 + (j + 1) * seg + n];
        index.push(a, b, c, b, d, c);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(index);
    g.computeVertexNormals();
    return g;
  });
}
