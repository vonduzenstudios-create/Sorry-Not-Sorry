import * as THREE from 'three';
import { seeded } from '../board/decor';
import type { Finish } from '../render/detail';
import { skyDome } from '../render/environment';
import { cachedModel, Model, type PartOptions } from '../render/model';
import { ball, blend, limb, lock, overlap, plane, ripple, type Sdf, type V3 } from '../render/sculpt';
import { SurfaceMaterial, toon } from '../render/toon';

/*
 * Set building for minigame arenas: lighting moods, landscape, water, lava,
 * fire, trees, rocks, grass and particles. Everything here is for show. It
 * uses fixed-seed generators and the arena clock, never the game's RNG, so
 * online peers stay in step.
 */

/** Drives wind, water, lava and fire. Set it to the arena clock every frame. */
export const sceneryClock: { value: number } = { value: 0 };

// ------------------------------------------------------------------ light

export interface Mood {
  sky: [top: number, bottom: number];
  /** 0 = clear. */
  clouds?: number;
  /** Direction toward the key light. */
  sun?: V3;
  sunColor?: number;
  sunPower?: number;
  /** Sky and ground bounce colors, and how strong the bounce is. */
  fill?: [sky: number, ground: number, power: number];
  /** Haze: color, where it starts and where it swallows everything. */
  fog?: [color: number, near: number, far: number];
  /** Half the width of the area that gets crisp shadows. */
  reach?: number;
}

/** Sky, haze, bounce light and one shadow-casting key light. Returns the key light. */
export function setMood(scene: THREE.Scene, m: Mood): THREE.DirectionalLight {
  const dir = new THREE.Vector3(...(m.sun ?? [8, 14, 6])).normalize();
  const color = m.sunColor ?? 0xffecd2;
  scene.add(skyDome(m.sky[0], m.sky[1], { clouds: m.clouds, sun: dir, sunColor: color }));
  if (m.fog) scene.fog = new THREE.Fog(...m.fog);
  const [top, ground, power] = m.fill ?? [0xdcebff, 0xe0b49c, 0.5];
  scene.add(new THREE.HemisphereLight(top, ground, power));
  const sun = new THREE.DirectionalLight(color, m.sunPower ?? 2.8);
  sun.position.copy(dir).multiplyScalar(40);
  sun.castShadow = true;
  sun.shadow.mapSize.set(4096, 4096);
  const s = m.reach ?? 14;
  Object.assign(sun.shadow.camera, { left: -s, right: s, top: s, bottom: -s, near: 1, far: 90 });
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.03;
  sun.shadow.radius = 3.5;
  scene.add(sun);
  return sun;
}

/** Colored accent light without shadows. */
export function lamp(color: number, power: number, reach: number, at: V3): THREE.PointLight {
  const l = new THREE.PointLight(color, power, reach, 1.6);
  l.position.set(...at);
  return l;
}

// ------------------------------------------------------------------ noise

function lattice(x: number, y: number): number {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** Smooth value noise, 0..1. */
export function noise2(x: number, y: number): number {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const fx = (x - xi) ** 2 * (3 - 2 * (x - xi));
  const fy = (y - yi) ** 2 * (3 - 2 * (y - yi));
  const a = lattice(xi, yi) + (lattice(xi + 1, yi) - lattice(xi, yi)) * fx;
  const b = lattice(xi, yi + 1) + (lattice(xi + 1, yi + 1) - lattice(xi, yi + 1)) * fx;
  return a + (b - a) * fy;
}

/** Four octaves of noise, 0..1. */
export function fbm2(x: number, y: number): number {
  return (noise2(x, y) * 8 + noise2(x * 2.1 + 5, y * 2.1) * 4 + noise2(x * 4.3, y * 4.3 + 9) * 2 + noise2(x * 8.7 + 3, y * 8.7)) / 15;
}

export const smooth = THREE.MathUtils.smoothstep;

/** Shorthand for `paint` callbacks: pull a color toward another. */
const mixTmp = new THREE.Color();
export function tint(c: THREE.Color, hex: number, k: number): void {
  if (k > 0) c.lerp(mixTmp.setHex(hex), Math.min(1, k));
}

// ------------------------------------------------------------------ ground

export interface GroundOptions {
  /** Half the side of the square it covers. */
  half: number;
  height: (x: number, z: number) => number;
  color: number;
  paint?: (c: THREE.Color, x: number, y: number, z: number) => void;
  finish?: Finish;
  roughness?: number;
  /** Grid lines per side. They crowd together near the middle. */
  segments?: number;
  /** Leave out ground this deep (it would never be seen). */
  cut?: number;
}

/** Landscape: a height field that is finest near the arena. */
export function landscape(o: GroundOptions): THREE.Mesh {
  const n = o.segments ?? 180;
  const at = (i: number) => {
    const u = (i / n) * 2 - 1;
    return Math.sign(u) * (0.35 * Math.abs(u) + 0.65 * Math.abs(u) ** 2.4) * o.half;
  };
  const pos = new Float32Array((n + 1) ** 2 * 3);
  const col = new Float32Array((n + 1) ** 2 * 3);
  const c = new THREE.Color();
  for (let j = 0; j <= n; j++) {
    for (let i = 0; i <= n; i++) {
      const v = (j * (n + 1) + i) * 3;
      const [x, z] = [at(i), at(j)];
      const y = o.height(x, z);
      pos.set([x, y, z], v);
      c.setHex(o.color);
      o.paint?.(c, x, y, z);
      c.toArray(col, v);
    }
  }
  const index: number[] = [];
  const cut = o.cut ?? -Infinity;
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const a = j * (n + 1) + i;
      const [b, d, e] = [a + 1, a + n + 1, a + n + 2];
      if (Math.max(pos[a * 3 + 1], pos[b * 3 + 1], pos[d * 3 + 1], pos[e * 3 + 1]) < cut) continue;
      index.push(a, d, b, b, d, e);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.setIndex(index);
  geo.computeVertexNormals();
  const mat = toon(0xffffff, { finish: o.finish ?? 'earth', roughness: o.roughness });
  mat.vertexColors = true;
  const mesh = new THREE.Mesh(geo, mat);
  mesh.receiveShadow = true;
  return mesh;
}

// ------------------------------------------------------------------ moving surfaces

const NOISE_GLSL = /* glsl */ `
float shash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float snoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(shash(i), shash(i + vec2(1, 0)), f.x), mix(shash(i + vec2(0, 1)), shash(i + vec2(1, 1)), f.x), f.y);
}
float sfbm(vec2 p) { return snoise(p) * 0.55 + snoise(p * 2.1 + 7.3) * 0.3 + snoise(p * 4.3 + 1.7) * 0.15; }
`;

/** Rippling, reflective water. Vertex `foam` (0..1) breaks it into surf. */
class WaterMaterial extends THREE.MeshStandardMaterial {
  choppy = 1;

  constructor(color: number, choppy: number) {
    super({ color, roughness: 0.08, metalness: 0.1, vertexColors: true });
    this.choppy = choppy;
  }

  override onBeforeCompile(s: THREE.WebGLProgramParametersWithUniforms): void {
    s.uniforms.time = sceneryClock;
    s.uniforms.choppy = { value: this.choppy };
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float foam;\nvarying float vFoam;\nvarying vec2 vWave;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvFoam = foam;\nvWave = (modelMatrix * vec4(position, 1.0)).xz;');
    s.fragmentShader = s.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>\nuniform float time;\nuniform float choppy;\nuniform mat3 normalMatrix;\nvarying float vFoam;\nvarying vec2 vWave;\n${NOISE_GLSL}
        float wave(vec2 p) {
          return sfbm(p * 0.55 + vec2(time * 0.11, time * 0.07)) + sfbm(p * 0.9 - vec2(time * 0.09, -time * 0.12) + 31.0) * 0.6;
        }`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        float crest = wave(vWave);
        diffuseColor.rgb *= 0.78 + crest * 0.32;
        float lace = sfbm(vWave * 2.3 + vec2(time * 0.16, -time * 0.12));
        float swash = vFoam + sin(time * 1.3 + vWave.x * 0.35 + vWave.y * 0.4) * 0.07 * step(0.01, vFoam);
        float surf = smoothstep(1.02, 1.16, swash + lace);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.93, 0.97, 1.0), surf * 0.85);`,
      )
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.8, surf);')
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
        {
          float e = 0.12;
          vec2 g = vec2(wave(vWave + vec2(e, 0.0)) - crest, wave(vWave + vec2(0.0, e)) - crest) / e;
          float calm = 1.0 / (1.0 + length(vViewPosition) * 0.012);
          normal = normalize(normal + normalMatrix * vec3(-g.x, 0.0, -g.y) * 0.34 * choppy * calm);
        }`,
      );
  }

  override customProgramCacheKey(): string {
    return 'scenery-water';
  }
}

export interface WaterOptions {
  half: number;
  y: number;
  deep: number;
  shallow?: number;
  /** 0 open water .. 1 right at the shore; tints toward `shallow` and adds surf. */
  shore?: (x: number, z: number) => number;
  choppy?: number;
  /** How much of the shore breaks into white surf; 0 for ponds. */
  surf?: number;
}

export function waterSheet(o: WaterOptions): THREE.Mesh {
  const n = o.shore ? 150 : 1;
  const geo = new THREE.PlaneGeometry(o.half * 2, o.half * 2, n, n).rotateX(-Math.PI / 2);
  const pos = geo.getAttribute('position');
  const col = new Float32Array(pos.count * 3);
  const foam = new Float32Array(pos.count);
  const deep = new THREE.Color(o.deep);
  const shallow = new THREE.Color(o.shallow ?? o.deep);
  const c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const k = o.shore ? THREE.MathUtils.clamp(o.shore(pos.getX(i), pos.getZ(i)), 0, 1) : 0;
    c.copy(deep).lerp(shallow, k).toArray(col, i * 3);
    foam[i] = k ** 3 * 0.75 * (o.surf ?? 1);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.setAttribute('foam', new THREE.BufferAttribute(foam, 1));
  const mesh = new THREE.Mesh(geo, new WaterMaterial(0xffffff, o.choppy ?? 1));
  mesh.position.y = o.y;
  mesh.receiveShadow = true;
  return mesh;
}

/** Molten rock: glowing cracks drifting between plates of dark crust. */
export function lavaSheet(half: number, y: number): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(half * 2, half * 2).rotateX(-Math.PI / 2), lavaMaterial(0));
  mesh.position.y = y;
  return mesh;
}

/** A curtain of lava, `w` wide, pouring down from its origin. */
export function lavaFall(w: number, h: number): THREE.Mesh {
  const geo = new THREE.PlaneGeometry(w, h, 12, 20).translate(0, -h / 2, 0);
  const pos = geo.getAttribute('position');
  for (let i = 0; i < pos.count; i++) pos.setZ(i, Math.cos((pos.getX(i) / w) * Math.PI) * w * 0.42 + Math.sqrt(-pos.getY(i) / h) * 0.7);
  geo.computeVertexNormals();
  return new THREE.Mesh(geo, lavaMaterial(1));
}

function lavaMaterial(pour: number): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({ color: 0x1c0d10, roughness: 0.75 });
  mat.onBeforeCompile = (s) => {
    s.uniforms.time = sceneryClock;
    s.uniforms.pour = { value: pour };
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float time;\nuniform float pour;\nvarying vec2 vWave;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvec4 lavaAt = modelMatrix * vec4(position, 1.0);\nvWave = mix(lavaAt.xz, vec2((lavaAt.x + lavaAt.z) * 2.6, lavaAt.y * 0.8 + time * 2.2), pour);');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nuniform float time;\nuniform float pour;\nvarying vec2 vWave;\n${NOISE_GLSL}`).replace(
      '#include <emissivemap_fragment>',
      `vec2 q = vWave * 0.2 + vec2(time * 0.018, time * 0.011);
      vec2 bend = vec2(sfbm(q * 1.4 + time * 0.03), sfbm(q * 1.4 + 9.1 - time * 0.02));
      float a = abs(sfbm(q * 1.7 + bend * 1.3) - 0.5);
      float b = abs(sfbm(q * 4.1 - bend) - 0.5);
      float hot = smoothstep(0.17, 0.0, a) + smoothstep(0.07, 0.0, b) * 0.45 + pour * 0.45;
      float pulse = 0.85 + 0.15 * sin(time * 0.9 + q.x * 3.0);
      totalEmissiveRadiance += mix(vec3(0.42, 0.03, 0.01), vec3(3.4, 0.95, 0.12), clamp(hot * hot, 0.0, 1.0)) * (0.12 + hot) * pulse;`,
    );
  };
  mat.customProgramCacheKey = () => 'scenery-lava';
  return mat;
}

/** The game's surface material, swaying in the wind: the higher a point is on its model, the further it moves. */
class WindMaterial extends SurfaceMaterial {
  sway = 0.06;

  override onBeforeCompile(s: THREE.WebGLProgramParametersWithUniforms): void {
    super.onBeforeCompile(s);
    s.uniforms.time = sceneryClock;
    s.uniforms.sway = { value: this.sway };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float time;\nuniform float sway;').replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
      {
        vec3 root = modelMatrix[3].xyz;
        #ifdef USE_INSTANCING
          root += instanceMatrix[3].xyz;
        #endif
        float gust = sin(time * 1.7 + root.x * 0.5 + root.z * 0.35) + 0.5 * sin(time * 3.9 + root.x * 1.3 + position.y * 2.0 + position.x * 3.0);
        transformed.x += gust * sway * max(position.y, 0.0);
        transformed.z += gust * 0.5 * sway * max(position.y, 0.0);
      }`,
    );
  }

  override customProgramCacheKey(): string {
    return 'surface-wind';
  }
}

/** Swaps a model's material for one that sways. */
export function inWind<T extends THREE.Mesh>(mesh: T, sway: number): T {
  const mat = new WindMaterial({ color: 0xffffff, vertexColors: true, surf: true });
  mat.sway = sway;
  mesh.material = mat;
  return mesh;
}

/** Ground mist drifting at height `y`; it thins out inside `clear` units of the center. */
export function mist(half: number, y: number, color: number, power: number, clear: number): THREE.Mesh {
  const mat = new THREE.ShaderMaterial({
    uniforms: { time: sceneryClock, color: { value: new THREE.Color(color) } },
    vertexShader: 'varying vec2 vP; void main() { vP = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform float time; uniform vec3 color; varying vec2 vP; ${NOISE_GLSL}
      void main() {
        vec2 bend = vec2(sfbm(vP * 0.16 + time * 0.03), sfbm(vP * 0.16 + 9.0 - time * 0.025));
        float n = smoothstep(0.42, 0.85, sfbm(vP * 0.24 + bend * 1.8 + vec2(time * 0.05, 0.0)));
        float r = length(vP);
        float a = n * (0.12 + 0.88 * smoothstep(${(clear * 0.6).toFixed(2)}, ${(clear * 1.3).toFixed(2)}, r)) * (1.0 - smoothstep(${(half * 0.7).toFixed(2)}, ${half.toFixed(2)}, r));
        gl_FragColor = vec4(color, a * ${power.toFixed(2)});
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    transparent: true,
    depthWrite: false,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(half * 2, half * 2).rotateX(-Math.PI / 2), mat);
  mesh.position.y = y;
  return mesh;
}

// ------------------------------------------------------------------ fire and glow

const flameMat = (() => {
  let mat: THREE.ShaderMaterial | null = null;
  return () =>
    (mat ??= new THREE.ShaderMaterial({
      uniforms: { time: sceneryClock },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        varying float vSeed;
        varying vec3 vTint;
        attribute vec3 tint;
        void main() {
          vUv = uv;
          vec3 at = (modelMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
          vSeed = at.x * 1.7 + at.z * 2.3;
          vTint = tint;
          // Upright billboard: turns to the camera but stays vertical.
          vec3 side = normalize(vec3(viewMatrix[0][0], 0.0, viewMatrix[2][0]));
          float sx = length(modelMatrix[0].xyz), sy = length(modelMatrix[1].xyz);
          vec3 up = normalize(vec3(0.0, 1.0, 0.0) + vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]) * 0.6);
          gl_Position = projectionMatrix * viewMatrix * vec4(at + side * position.x * sx + up * position.y * sy, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        uniform float time;
        varying vec2 vUv;
        varying float vSeed;
        varying vec3 vTint;
        ${NOISE_GLSL}
        void main() {
          vec2 p = vec2(vUv.x * 2.0 - 1.0, vUv.y);
          float n = sfbm(vec2(p.x * 1.6 + vSeed, p.y * 2.2 - time * 2.3 + vSeed));
          p.x += (n - 0.5) * 1.1 * p.y;
          float w = 0.62 * sqrt(max(p.y, 0.0)) * pow(max(1.0 - p.y, 0.0), 0.8) * 2.0;
          float body = smoothstep(w, w * 0.35, abs(p.x)) * smoothstep(1.0, 0.72, p.y + (n - 0.5) * 0.5) * smoothstep(0.0, 0.06, p.y);
          float core = smoothstep(w * 0.75, 0.0, abs(p.x)) * smoothstep(0.75, 0.1, p.y);
          vec3 col = mix(vTint * 1.7, vec3(3.6, 2.7, 1.3), core);
          gl_FragColor = vec4(col * body, body);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
      transparent: true,
      depthWrite: false,
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneMinusSrcAlphaFactor,
      side: THREE.DoubleSide,
    }));
})();

/** A living flame, rooted at its origin. */
export function flame(height: number, color = 0xff6a1a): THREE.Mesh {
  const geo = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0);
  const c = new THREE.Color(color);
  geo.setAttribute('tint', new THREE.BufferAttribute(new Float32Array([0, 1, 2, 3].flatMap(() => c.toArray())), 3));
  const mesh = new THREE.Mesh(geo, flameMat());
  mesh.scale.set(height * 0.75, height, 1);
  mesh.frustumCulled = false;
  return mesh;
}

export interface MoteOptions {
  count: number;
  color: number;
  /** World-space diameter. */
  size: number;
  /** Half extents of the box they drift in, and its center. */
  box: V3;
  at: V3;
  /** Drift, units per second. */
  drift: V3;
  /** Brightness; above 1 they bloom. */
  glow?: number;
  /** 0 = steady, 1 = blink like fireflies. */
  blink?: number;
}

/** Dust, embers or fireflies: soft points that drift through a box forever. */
export function motes(o: MoteOptions): THREE.Points {
  const rand = seeded(o.count * 7 + o.color);
  const pos = new Float32Array(o.count * 3).map(() => rand());
  const seed = new Float32Array(o.count).map(() => rand());
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('seed', new THREE.BufferAttribute(seed, 1));
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      time: sceneryClock,
      box: { value: new THREE.Vector3(...o.box) },
      drift: { value: new THREE.Vector3(...o.drift) },
      color: { value: new THREE.Color(o.color).multiplyScalar(o.glow ?? 1) },
      size: { value: o.size },
      blink: { value: o.blink ?? 0 },
      viewport: { value: new THREE.Vector2(1280, 720) },
    },
    vertexShader: /* glsl */ `
      uniform float time, size, blink;
      uniform vec2 viewport;
      uniform vec3 box, drift;
      attribute float seed;
      varying float vA;
      void main() {
        vec3 span = box * 2.0;
        vec3 p = position * span + drift * time * (0.6 + seed * 0.8);
        p += vec3(sin(time * 0.7 + seed * 40.0), sin(time * 0.9 + seed * 70.0) * 0.5, cos(time * 0.6 + seed * 55.0)) * 0.5;
        p = mod(p, span) / span;
        vec3 edge = smoothstep(0.0, 0.12, p) * smoothstep(1.0, 0.88, p);
        vA = edge.x * edge.y * edge.z * mix(1.0, pow(0.5 + 0.5 * sin(time * (1.0 + seed) + seed * 90.0), 3.0), blink);
        vec4 mv = modelViewMatrix * vec4(p * span - box, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = max(1.5, size * (0.5 + seed) * projectionMatrix[1][1] * viewport.y * 0.5 / -mv.z);
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 color;
      varying float vA;
      void main() {
        float d = length(gl_PointCoord - 0.5) * 2.0;
        gl_FragColor = vec4(color, vA * smoothstep(1.0, 0.1, d));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const pts = new THREE.Points(geo, mat);
  pts.position.set(...o.at);
  pts.frustumCulled = false;
  const size = new THREE.Vector2();
  pts.onBeforeRender = (r) => {
    const rt = r.getRenderTarget();
    if (rt) mat.uniforms.viewport.value.set(rt.width, rt.height);
    else mat.uniforms.viewport.value.copy(r.getDrawingBufferSize(size));
  };
  return pts;
}

export interface BurstOptions {
  count: number;
  color: number | number[];
  size?: number;
  /** Outward and upward speed. */
  speed?: number;
  lift?: number;
  life?: number;
  gravity?: number;
  /** Radius they start within. */
  spread?: number;
}

/** Lit like a solid, but fading out toward the silhouette so a cluster reads as one soft cloud. */
function puffMaterial(): THREE.Material {
  const mat = new THREE.MeshLambertMaterial({ transparent: true, opacity: 0.7, depthWrite: false });
  mat.onBeforeCompile = (sh) => {
    sh.fragmentShader = sh.fragmentShader.replace('#include <opaque_fragment>', `float facing = abs(dot(normalize(vNormal), normalize(vViewPosition)));
      diffuseColor.a *= smoothstep(0.1, 1.0, facing) * smoothstep(0.1, 1.0, facing);
      #include <opaque_fragment>`);
  };
  mat.customProgramCacheKey = () => 'scenery-puff';
  return mat;
}

/** A pool of chips, sparks or puffs thrown out by impacts. One draw call. */
export class Bursts {
  readonly mesh: THREE.InstancedMesh;
  private bits: { p: THREE.Vector3; v: THREE.Vector3; age: number; life: number; size: number; g: number; spin: number }[] = [];
  private next = 0;
  private rand = seeded(99);
  private m = new THREE.Matrix4();
  private q = new THREE.Quaternion();
  private e = new THREE.Euler();
  private s = new THREE.Vector3();

  /** `glow`: sparks that light themselves. `soft`: round puffs that swell and fade by shrinking. */
  constructor(
    capacity = 160,
    private kind: 'chip' | 'glow' | 'soft' = 'chip',
  ) {
    const geo = kind === 'soft' ? new THREE.IcosahedronGeometry(0.5, 2) : kind === 'glow' ? new THREE.OctahedronGeometry(0.5, 0) : new THREE.DodecahedronGeometry(0.5, 0);
    const mat = kind === 'glow' ? new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, 2.4, 2.4) }) : kind === 'soft' ? puffMaterial() : toon(0xffffff, { roughness: 0.5 });
    this.mesh = new THREE.InstancedMesh(geo, mat, capacity);
    this.mesh.castShadow = kind === 'chip';
    this.mesh.frustumCulled = false;
    this.m.makeScale(0, 0, 0);
    const c = new THREE.Color(1, 1, 1);
    for (let i = 0; i < capacity; i++) {
      this.mesh.setMatrixAt(i, this.m);
      this.mesh.setColorAt(i, c);
      this.bits.push({ p: new THREE.Vector3(), v: new THREE.Vector3(), age: 1, life: 0, size: 0, g: 0, spin: 0 });
    }
  }

  emit(at: THREE.Vector3 | V3, o: BurstOptions): void {
    const [x, y, z] = at instanceof THREE.Vector3 ? [at.x, at.y, at.z] : at;
    const colors = Array.isArray(o.color) ? o.color : [o.color];
    const r = this.rand;
    for (let i = 0; i < o.count; i++) {
      const k = this.next;
      this.next = (this.next + 1) % this.bits.length;
      const b = this.bits[k];
      const a = r() * Math.PI * 2;
      const out = (o.speed ?? 3) * (0.35 + r() * 0.65);
      const d = (o.spread ?? 0.2) * Math.sqrt(r());
      b.p.set(x + Math.cos(a) * d, y, z + Math.sin(a) * d);
      b.v.set(Math.cos(a) * out, (o.lift ?? 4) * (0.4 + r() * 0.6), Math.sin(a) * out);
      b.age = 0;
      b.life = (o.life ?? 0.7) * (0.7 + r() * 0.6);
      b.size = (o.size ?? 0.14) * (0.5 + r());
      b.g = o.gravity ?? 14;
      b.spin = r() * 20 - 10;
      this.mesh.setColorAt(k, mixTmp.setHex(colors[Math.floor(r() * colors.length)]));
    }
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }

  update(dt: number): void {
    let live = false;
    for (let i = 0; i < this.bits.length; i++) {
      const b = this.bits[i];
      if (b.age >= b.life && b.size === 0) continue;
      live = true;
      b.age += dt;
      b.v.y -= b.g * dt;
      if (this.kind === 'soft') b.v.multiplyScalar(Math.exp(-3 * dt));
      b.p.addScaledVector(b.v, dt);
      const k = Math.min(1, b.age / b.life);
      const grow = this.kind === 'soft' ? Math.sin(Math.PI * Math.sqrt(k)) * (0.7 + k) : 1 - k * k;
      const s = Math.max(0, b.size * grow);
      if (k >= 1) b.size = 0;
      this.q.setFromEuler(this.e.set(b.age * b.spin, b.age * b.spin * 0.7, 0));
      this.mesh.setMatrixAt(i, this.m.compose(b.p, this.q, this.s.set(s, s, s)));
    }
    if (live) this.mesh.instanceMatrix.needsUpdate = true;
  }
}

// ------------------------------------------------------------------ copies

export interface Placement {
  at: V3;
  scale?: number | V3;
  turn?: number;
  /** Full rotation; `turn` alone spins about Y. */
  rot?: V3;
  tint?: number;
}

/** Many copies of one model in a single draw call. */
export function copies(model: THREE.Mesh, items: Placement[]): THREE.InstancedMesh {
  const out = new THREE.InstancedMesh(model.geometry, model.material, items.length);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  const p = new THREE.Vector3();
  const s = new THREE.Vector3();
  const tinted = items.some((i) => i.tint !== undefined);
  items.forEach((it, i) => {
    const k = it.scale ?? 1;
    if (typeof k === 'number') s.setScalar(k);
    else s.set(...k);
    q.setFromEuler(e.set(...(it.rot ?? [0, it.turn ?? 0, 0])));
    out.setMatrixAt(i, m.compose(p.set(...it.at), q, s));
    if (tinted) out.setColorAt(i, mixTmp.setHex(it.tint ?? 0xffffff));
  });
  out.castShadow = model.castShadow;
  out.receiveShadow = true;
  return out;
}

/** `count` random spots in a ring around the origin that pass `ok`. */
export function scatterRing(seed: number, count: number, r0: number, r1: number, ok: (x: number, z: number) => boolean = () => true): [x: number, z: number, r: () => number][] {
  const rand = seeded(seed);
  const out: [number, number, () => number][] = [];
  for (let tries = 0; out.length < count && tries < count * 30; tries++) {
    const a = rand() * Math.PI * 2;
    const r = Math.sqrt(r0 * r0 + rand() * (r1 * r1 - r0 * r0));
    const [x, z] = [Math.cos(a) * r, Math.sin(a) * r];
    if (ok(x, z)) out.push([x, z, rand]);
  }
  return out;
}

// ------------------------------------------------------------------ nature

/** A small round detail (petal, berry, rivet) that stays light even by the thousand. */
export function bead(r: number, detail = 1): THREE.BufferGeometry {
  return new THREE.IcosahedronGeometry(r, detail);
}

/** A chipped boulder about one unit in radius, sitting on y = 0. `hero` ones hold up in close-up. */
export function boulder(kind = 0, color = 0x8f8a96, moss = 0, hero = false): THREE.Mesh {
  return cachedModel(`scenery-rock:${kind}:${color}:${moss}:${hero}`, () => {
    const rand = seeded(kind * 31 + 5);
    const cuts: Sdf[] = [];
    for (let i = 0; i < 13; i++) {
      const a = rand() * Math.PI * 2;
      const y = rand() * 1.5 - 0.6;
      cuts.push(plane([Math.cos(a), y, Math.sin(a)], 0.62 + rand() * 0.24));
    }
    const shape = ripple(overlap(0.07, ball(0, 0, 0, 1), ...cuts), (x, y, z) => (Math.sin(x * 7 + y * 4) * Math.sin(z * 6 - y * 5) + Math.sin(y * 13 + x * 3) * 0.5) * 0.016);
    return new Model().sculpt(shape, color, {
      cell: hero ? 0.05 : 0.12,
      min: [-1, -1, -1],
      max: [1, 1, 1],
      at: [0, 0.42, 0],
      finish: 'stone',
      paint: (c, x, y, z) => {
        c.multiplyScalar(0.72 + 0.4 * smooth(y, -0.7, 0.6));
        if (moss) tint(c, moss, smooth(y + noise2(x * 4 + 9, z * 4) * 0.7, 0.62, 0.95));
      },
    });
  });
}

/** Pushes leaf-shaped facets over a set of balls into one geometry, lit as a soft mass. */
function leafShell(rand: () => number, blobs: [number, number, number, number][], count: number, size: number, droop: number): THREE.BufferGeometry {
  const pos: number[] = [];
  const nor: number[] = [];
  const total = blobs.reduce((s, b) => s + b[3] ** 2, 0);
  const n = new THREE.Vector3();
  const along = new THREE.Vector3();
  const side = new THREE.Vector3();
  const face = new THREE.Vector3();
  const at = new THREE.Vector3();
  const v = new THREE.Vector3();
  for (const [bx, by, bz, r] of blobs) {
    const k = Math.round((count * r * r) / total);
    for (let i = 0; i < k; i++) {
      const u = rand() * 2 - 1;
      const a = rand() * Math.PI * 2;
      const f = Math.sqrt(1 - u * u);
      n.set(Math.cos(a) * f, u, Math.sin(a) * f);
      at.copy(n).multiplyScalar(r * (0.9 + rand() * 0.2)).add(v.set(bx, by, bz));
      // Buried inside another clump: nobody will see it.
      if (blobs.some(([x, y, z, q]) => (at.x - x) ** 2 + (at.y - y) ** 2 + (at.z - z) ** 2 < (q * 0.82) ** 2)) continue;
      along.set(rand() - 0.5, rand() - 0.5 - droop, rand() - 0.5);
      along.addScaledVector(n, -along.dot(n) + 0.25 + rand() * 0.35).normalize();
      side.crossVectors(along, n).normalize();
      face.crossVectors(side, along);
      const len = size * (0.7 + rand() * 0.6);
      const w = len * 0.36;
      const pt = (l: number, s: number, h: number) => v.copy(at).addScaledVector(along, l * len).addScaledVector(side, s * w).addScaledVector(face, h * len).toArray();
      const [base, left, tip, right, mid] = [pt(0, 0, 0), pt(0.42, -1, 0.1), pt(1, 0, -0.08), pt(0.42, 1, 0.1), pt(0.45, 0, 0)];
      for (const tri of [[base, mid, left], [left, mid, tip], [base, right, mid], [right, tip, mid]]) pos.push(...tri.flat());
      // Normals lean to the clump's own, so the crown shades as one soft mass.
      const soft = v.copy(n).multiplyScalar(0.75).addScaledVector(face, 0.45).normalize();
      for (let j = 0; j < 12; j++) nor.push(soft.x, soft.y, soft.z);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(nor), 3));
  return geo;
}

export interface TreeOptions {
  kind?: number;
  bark?: number;
  /** Shade, body and sunlit leaf colors. */
  leaves?: [number, number, number];
}

/** A broadleaf tree about five units tall: rooted, forked trunk and a crown of real leaves. */
export function leafTree(o: TreeOptions = {}): THREE.Mesh {
  const kind = o.kind ?? 0;
  const bark = o.bark ?? 0x6b4a33;
  const [dark, body, lit] = o.leaves ?? [0x1f5a2c, 0x3c8a35, 0x8ec63f];
  const mesh = cachedModel(`scenery-tree:${kind}:${bark}:${dark}:${body}:${lit}`, () => {
    const rand = seeded(kind * 101 + 17);
    const m = new Model();
    const lean = (rand() - 0.5) * 0.5;
    const fork: V3 = [lean, 1.7, (rand() - 0.5) * 0.3];
    const blobs: [number, number, number, number][] = [[lean * 1.3, 3.5, 0, 1.15]];
    const limbs: Sdf[] = [lock([[0, -0.1, 0], [lean * 0.2, 0.8, 0.05], fork], (t) => 0.3 - t * 0.12)];
    const arms = 5;
    for (let i = 0; i < arms; i++) {
      const a = (i / arms) * Math.PI * 2 + rand();
      const r = 0.95 + rand() * 0.4;
      const y = 2.6 + rand() * 0.7;
      const tip: V3 = [fork[0] + Math.cos(a) * r, y, fork[2] + Math.sin(a) * r];
      limbs.push(lock([fork, [fork[0] + Math.cos(a) * r * 0.4, fork[1] + 0.5, fork[2] + Math.sin(a) * r * 0.4], tip], (t) => 0.15 - t * 0.09));
      blobs.push([tip[0], tip[1] + 0.2, tip[2], 0.72 + rand() * 0.3]);
      const b = a + 0.6;
      limbs.push(limb([0, 0.35, 0], [Math.cos(b) * 0.62, -0.06, Math.sin(b) * 0.62], 0.17, 0.06));
    }
    const trunk = ripple(blend(0.16, ...limbs), (x, y, z) => Math.sin(Math.atan2(z, x) * 9 + y * 1.5) * 0.012);
    m.sculpt(trunk, bark, { cell: 0.1, min: [-1.6, -0.1, -1.6], max: [1.6, 3.4, 1.6], finish: 'wood', paint: (c, _x, y) => void c.multiplyScalar(0.65 + 0.45 * smooth(y, -0.1, 1.2)) });
    const core = blend(0.3, ...blobs.map(([x, y, z, r]) => ball(x, y, z, r * 0.88)));
    const shade = new THREE.Color(dark);
    const paint = (c: THREE.Color, x: number, y: number, z: number) => {
      const up = smooth(y + (noise2(x * 2.2 + 7, z * 2.2) - 0.5) * 1.1, 2.4, 4.5);
      c.setHex(body).lerp(shade, 1 - smooth(y, 1.9, 3.2));
      tint(c, lit, up * 0.85);
      c.multiplyScalar(0.8 + lattice(Math.round(x * 9), Math.round((y + z) * 9)) * 0.4);
    };
    m.sculpt(core, dark, { cell: 0.24, min: [-3, 1, -3], max: [3, 5.4, 3], finish: 'foliage', paint: (c) => void c.multiplyScalar(0.7) });
    m.add(leafShell(rand, blobs, 2300, 0.27, 0.35), body, { paint, roughness: 0.62 });
    return m;
  });
  return inWind(mesh, 0.012);
}

/** Conifer about five units tall with drooping, needled boughs. */
export function firTree(kind = 0, colors: [number, number, number] = [0x143c33, 0x1f6148, 0x5aa56a]): THREE.Mesh {
  const mesh = cachedModel(`scenery-fir:${kind}:${colors.join()}`, () => {
    const rand = seeded(kind * 57 + 3);
    const m = new Model();
    m.add(new THREE.CylinderGeometry(0.05, 0.2, 4.6, 12), 0x5a3f2e, { at: [0, 2.3, 0], finish: 'wood' });
    const pos: number[] = [];
    const nor: number[] = [];
    const v = new THREE.Vector3();
    const rows = 17;
    for (let row = 0; row < rows; row++) {
      const k = row / (rows - 1);
      const y = 0.65 + k * 4.2;
      const reach = (1 - k) ** 0.85 * 1.65 + 0.12;
      const n = Math.round(9 + (1 - k) * 13);
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2 + row * 0.7 + rand() * 0.25;
        const len = reach * (0.8 + rand() * 0.35);
        const [ca, sa] = [Math.cos(a), Math.sin(a)];
        const pt = (l: number, s: number, up: number): number[] => [ca * l * len - sa * s, y + up - l * l * len * 0.5, sa * l * len + ca * s];
        // Each bough is a ridge with jagged needles down both sides.
        const teeth = 5;
        for (let j = 0; j < teeth; j++) {
          const [l0, l1] = [j / teeth, (j + 1) / teeth];
          const w = (0.09 + 0.17 * len) * (1 - l0 * 0.75);
          for (const s of [-1, 1]) {
            const tri = [pt(l0, 0, 0.07), pt(l1 + 0.04, 0, 0.05), pt(l1 + 0.05, s * w, -0.07)];
            if (s > 0) tri.reverse();
            pos.push(...tri.flat());
            v.set(ca * 0.65, 0.8, sa * 0.65).add(new THREE.Vector3(-sa * s, 0, ca * s).multiplyScalar(0.35)).normalize();
            for (let q = 0; q < 3; q++) nor.push(v.x, v.y, v.z);
          }
        }
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(nor), 3));
    m.add(geo, colors[1], {
      finish: 'foliage',
      paint: (c, x, y, z) => {
        const r = Math.hypot(x, z) / ((1 - (y - 0.4) / 4.6) * 1.6 + 0.2);
        c.setHex(colors[0]);
        tint(c, colors[1], smooth(r, 0.2, 0.75));
        tint(c, colors[2], smooth(r, 0.7, 1.15) * 0.8);
      },
    });
    return m;
  });
  return inWind(mesh, 0.01);
}

/** Tufts of curved blades. `items` place them; `tint` varies the color. */
export function grass(items: Placement[], base = 0x2f7a30, tip = 0x9bd04a, height = 0.34): THREE.InstancedMesh {
  const model = cachedModel(`scenery-grass:${base}:${tip}:${height}`, () => {
    const rand = seeded(8);
    const pos: number[] = [];
    const nor: number[] = [];
    for (let b = 0; b < 8; b++) {
      const a = rand() * Math.PI * 2;
      const [ox, oz] = [(rand() - 0.5) * 0.24, (rand() - 0.5) * 0.24];
      const h = height * (0.6 + rand() * 0.6);
      const bend = 0.3 + rand() * 0.5;
      const w = 0.022;
      const face = rand() * Math.PI;
      const row = (t: number): [number[], number[]] => {
        const out = bend * t * t * h;
        const [x, y, z] = [ox + Math.cos(a) * out, h * t * (1 - 0.15 * t), oz + Math.sin(a) * out];
        const k = w * (1 - t * 0.92);
        return [[x - Math.cos(face) * k, y, z - Math.sin(face) * k], [x + Math.cos(face) * k, y, z + Math.sin(face) * k]];
      };
      for (let s = 0; s < 2; s++) {
        const [[p, q], [r, t]] = [row(s / 2), row((s + 1) / 2)];
        // Both windings, so a blade never vanishes from behind.
        for (const tri of [[p, q, r], [q, t, r], [q, p, r], [t, q, r]]) {
          pos.push(...tri.flat());
          for (let i = 0; i < 3; i++) nor.push(Math.cos(a) * 0.25, 0.94, Math.sin(a) * 0.25);
        }
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(nor), 3));
    return new Model().add(geo, base, { roughness: 0.7, paint: (c, _x, y) => tint(c, tip, smooth(y / height, 0.15, 1)) });
  });
  const out = copies(inWind(model, 0.16), items);
  out.castShadow = false;
  return out;
}

/** Little five-petalled flowers on stems. Color each one with `tint`. */
export function flowers(items: Placement[]): THREE.InstancedMesh {
  const model = cachedModel('scenery-flower', () => {
    const m = new Model();
    m.add(new THREE.CylinderGeometry(0.012, 0.016, 0.26, 5), 0x6f9a50, { at: [0, 0.13, 0] });
    for (let i = 0; i < 5; i++) {
      const a = i * 1.2566;
      m.add(bead(0.055), 0xffffff, { at: [Math.cos(a) * 0.062, 0.27, Math.sin(a) * 0.062], scale: [1, 0.35, 0.8], rot: [0, -a, 0.35] });
    }
    return m.add(bead(0.036), 0xffc02e, { at: [0, 0.28, 0], scale: [1, 0.6, 1] });
  });
  const out = copies(inWind(model, 0.12), items);
  out.castShadow = false;
  return out;
}

/** Leaves or petals tumbling down through the arena. */
export class LeafFall {
  readonly mesh: THREE.InstancedMesh;
  private bits: { x: number; y: number; z: number; s: number; k: number }[] = [];
  private m = new THREE.Matrix4();
  private q = new THREE.Quaternion();
  private e = new THREE.Euler();

  constructor(
    count: number,
    colors: number[],
    private half: V3,
    size = 0.16,
  ) {
    const rand = seeded(count + colors[0]);
    const shape = new THREE.Shape();
    shape.moveTo(0, -0.5).quadraticCurveTo(0.42, -0.1, 0, 0.5).quadraticCurveTo(-0.42, -0.1, 0, -0.5);
    const mat = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.7 });
    this.mesh = new THREE.InstancedMesh(new THREE.ShapeGeometry(shape, 5), mat, count);
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = true;
    for (let i = 0; i < count; i++) {
      this.bits.push({ x: rand(), y: rand(), z: rand(), s: size * (0.7 + rand() * 0.7), k: rand() });
      this.mesh.setColorAt(i, mixTmp.setHex(colors[Math.floor(rand() * colors.length)]));
    }
  }

  update(t: number): void {
    const [hx, hy, hz] = this.half;
    const s = new THREE.Vector3();
    const p = new THREE.Vector3();
    this.bits.forEach((b, i) => {
      const y = (((b.y - t * (0.05 + b.k * 0.04)) % 1) + 1) % 1;
      const w = t * (0.8 + b.k) + b.k * 30;
      p.set((((b.x + t * 0.012) % 1) * 2 - 1) * hx + Math.sin(w) * 0.6, y * hy, (b.z * 2 - 1) * hz + Math.cos(w * 0.8) * 0.4);
      this.q.setFromEuler(this.e.set(Math.sin(w) * 1.1 + 1.2, w * 0.7, Math.cos(w * 1.3)));
      this.mesh.setMatrixAt(i, this.m.compose(p, this.q, s.setScalar(b.s * Math.min(1, y * 12, (1 - y) * 8))));
    });
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}

// ------------------------------------------------------------------ dressing

/** Rope or cable through the given points. */
export function ropeGeometry(points: V3[], radius: number, segments = 48): THREE.BufferGeometry {
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p))), segments, radius, 10);
}

/** Points of a cord hanging between two spots. */
export function sag(a: V3, b: V3, drop: number, n = 8): V3[] {
  return Array.from({ length: n + 1 }, (_, i): V3 => {
    const t = i / n;
    return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - Math.sin(t * Math.PI) * drop, a[2] + (b[2] - a[2]) * t];
  });
}

/** A hanging cloth with soft folds and a swallow-tailed hem, facing +Z, hung from y = 0. */
export function clothBanner(w: number, h: number, color: number, trim: number, device?: (m: Model) => void): THREE.Mesh {
  const m = new Model();
  const geo = new THREE.BoxGeometry(w, h, 0.03, 28, 36, 1);
  const pos = geo.getAttribute('position');
  for (let i = 0; i < pos.count; i++) {
    const [x, y] = [pos.getX(i), pos.getY(i)];
    const down = 0.5 - y / h;
    const fold = Math.sin((x / w) * Math.PI * 5) * 0.045 * down + Math.sin((x / w) * 4 + down * 5) * 0.03 * down;
    const tail = down ** 6 * (1 - Math.abs(x / w) * 2) * w * 0.3;
    pos.setXYZ(i, x, y + tail - h / 2, pos.getZ(i) + fold);
  }
  geo.computeVertexNormals();
  m.add(geo, color, {
    finish: 'fabric',
    paint: (c, x, y) => {
      if (Math.abs(x) > w * 0.42 || y > -h * 0.05) c.setHex(trim);
      c.multiplyScalar(0.88 + 0.16 * Math.sin((x / w) * Math.PI * 5));
    },
  });
  m.add(new THREE.CylinderGeometry(0.05, 0.05, w * 1.16, 12), 0xc99a3e, { rot: [0, 0, Math.PI / 2], at: [0, 0.02, 0], finish: 'metal' });
  m.pair(new THREE.SphereGeometry(0.09, 16, 12), 0xc99a3e, { at: [w * 0.6, 0.02, 0], finish: 'metal' });
  device?.(m);
  return m.mesh();
}

/** Soft puff of roughness and color so plain slabs don't look stamped out. */
export function weather(amount = 0.16, scale = 1.3): (c: THREE.Color, x: number, y: number, z: number) => void {
  return (c, x, y, z) => void c.multiplyScalar(1 - amount + fbm2(x * scale + y * 0.7, z * scale + y) * amount * 2);
}


/** Slanting beams of light: `items` give the foot of each beam, its width and strength. */
export function lightShafts(color: number, slant: V3, height: number, items: { at: V3; width: number; power: number }[]): THREE.Mesh {
  const pos: number[] = [];
  const uv: number[] = [];
  const pow: number[] = [];
  const dir = new THREE.Vector3(...slant).normalize();
  const lift = height / dir.y;
  for (const it of items) {
    const top = dir.clone().multiplyScalar(lift);
    // Two crossed sheets, so a beam holds up from any side.
    for (const [sx, sz] of [[1, 0], [0.3, 0.95]]) {
      const w = it.width / 2;
      const q = [[-w, 0], [w, 0], [-w, 1], [w, 1]].map(([s, k]) => [it.at[0] + sx * s + top.x * k, it.at[1] + top.y * k, it.at[2] + sz * s + top.z * k]);
      for (const i of [0, 1, 2, 1, 3, 2]) {
        pos.push(...q[i]);
        uv.push(i % 2, i > 1 ? 1 : 0);
        pow.push(it.power);
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(uv), 2));
  geo.setAttribute('power', new THREE.BufferAttribute(new Float32Array(pow), 1));
  const mat = new THREE.ShaderMaterial({
    uniforms: { time: sceneryClock, color: { value: new THREE.Color(color) } },
    vertexShader: 'attribute float power; varying vec2 vUv; varying float vP; varying float vX; void main() { vUv = uv; vP = power; vX = position.x + position.z; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: /* glsl */ `
      uniform float time;
      uniform vec3 color;
      varying vec2 vUv;
      varying float vP;
      varying float vX;
      void main() {
        float s = 1.0 - abs(vUv.x * 2.0 - 1.0);
        float a = s * s * (3.0 - 2.0 * s) * smoothstep(0.0, 0.25, vUv.y) * (1.0 - smoothstep(0.55, 1.0, vUv.y));
        gl_FragColor = vec4(color, a * vP * (0.8 + 0.2 * sin(time * 0.5 + vX)));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  return mesh;
}

/**
 * Sends a player who was just knocked out sailing over the edge of the arena
 * (`radius` from the middle) instead of dropping through the floor. For show:
 * they are already out.
 */
export function fling(p: { character: THREE.Object3D; data: Record<string, unknown> }, dir: THREE.Vector3, radius: number, up = 11): void {
  const f = p.data.fall as { vel: THREE.Vector3 } | undefined;
  if (!f) return;
  const { x, z } = p.character.position;
  const d = new THREE.Vector3(dir.x, 0, dir.z);
  if (d.lengthSq() < 1e-4) d.set(x || 1, 0, z);
  d.normalize();
  const along = x * d.x + z * d.z;
  const reach = -along + Math.sqrt(Math.max(0, along * along - (x * x + z * z) + radius * radius));
  f.vel.copy(d.multiplyScalar(Math.max(4, (reach * 25) / (2 * up)))).setY(up);
}

/** Paving stone shaped like a slice of a ring, top face at y = 0. */
export function slab(r0: number, r1: number, a0: number, a1: number, thick = 0.2, gap = 0.03): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  const n = Math.max(3, Math.ceil((a1 - a0) * r1 * 1.6));
  const edge = (r: number, from: number, to: number) =>
    Array.from({ length: n + 1 }, (_, i) => {
      const inset = Math.min(gap / Math.max(r, 0.2), (a1 - a0) * 0.3);
      const a = from + (to - from) * (i / n);
      const b = THREE.MathUtils.clamp(a, a0 + inset, a1 - inset);
      return new THREE.Vector2(Math.cos(b) * r, Math.sin(b) * r);
    });
  shape.setFromPoints([...edge(r1 - gap, a0, a1), ...(r0 > 0.01 ? edge(r0 + gap, a1, a0) : [new THREE.Vector2()])]);
  const bevel = 0.025;
  const geo = new THREE.ExtrudeGeometry(shape, { depth: thick - bevel, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 2, bevelOffset: -bevel });
  // Shape XY to ground XZ, extruding downward.
  return geo.rotateX(Math.PI / 2).translate(0, -bevel, 0);
}

/** Classical column `h` tall: stepped base, fluted shaft and a leafy capital. */
export function pillar(h: number, color = 0xe9dcc9, gold = 0xd9a441): THREE.Mesh {
  return cachedModel(`scenery-pillar:${h}:${color}:${gold}`, () => {
    const m = new Model();
    m.add(new THREE.BoxGeometry(1.1, 0.22, 1.1), color, { at: [0, 0.11, 0], finish: 'plaster' });
    m.add(new THREE.TorusGeometry(0.42, 0.09, 10, 28), color, { at: [0, 0.3, 0], rot: [Math.PI / 2, 0, 0], finish: 'plaster' });
    m.add(new THREE.TorusGeometry(0.38, 0.05, 10, 28), gold, { at: [0, 0.42, 0], rot: [Math.PI / 2, 0, 0], metalness: 0.75, roughness: 0.25 });
    const shaft = new THREE.CylinderGeometry(0.32, 0.38, h - 1.1, 96, 8);
    const pos = shaft.getAttribute('position');
    for (let i = 0; i < pos.count; i++) {
      const a = Math.atan2(pos.getZ(i), pos.getX(i));
      const k = 1 - 0.07 * Math.abs(Math.sin(a * 8));
      pos.setX(i, pos.getX(i) * k);
      pos.setZ(i, pos.getZ(i) * k);
    }
    shaft.computeVertexNormals();
    m.add(shaft, color, { at: [0, h / 2 - 0.1, 0], finish: 'plaster', paint: (c, _x, y) => void c.multiplyScalar(0.82 + 0.2 * smooth(y, -h / 2, -h / 4)) });
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      m.add(new THREE.CapsuleGeometry(0.09, 0.28, 3, 8), gold, { at: [Math.cos(a) * 0.38, h - 0.5, Math.sin(a) * 0.38], rot: [Math.sin(a) * 0.45, 0, -Math.cos(a) * 0.45], metalness: 0.75, roughness: 0.28 });
    }
    m.add(new THREE.CylinderGeometry(0.5, 0.34, 0.4, 28), color, { at: [0, h - 0.44, 0], finish: 'plaster' });
    return m.add(new THREE.BoxGeometry(1.15, 0.22, 1.15), color, { at: [0, h - 0.11, 0], finish: 'plaster' });
  });
}

/** Turned baluster, 0.7 tall. */
export function baluster(color = 0xf2e6d4): THREE.Mesh {
  return cachedModel(`scenery-baluster:${color}`, () => {
    const pts = [[0, 0], [0.11, 0], [0.11, 0.07], [0.06, 0.1], [0.05, 0.16], [0.12, 0.3], [0.1, 0.4], [0.045, 0.52], [0.06, 0.58], [0.1, 0.62], [0.1, 0.7], [0, 0.7]].map(([x, y]) => new THREE.Vector2(x, y));
    return new Model().add(new THREE.LatheGeometry(pts, 14), color, { finish: 'plaster' });
  });
}

/** A sea of billowing cloud below the arena. */
export function cloudSea(seed: number, count: number, y: number, r0: number, r1: number, colors: [lit: number, shade: number], scale = 3): THREE.InstancedMesh {
  const puff = cachedModel(`scenery-cloud:${colors.join()}`, () => {
    const rand = seeded(5);
    const lumps: Sdf[] = [ball(0, 0, 0, 1)];
    for (let i = 0; i < 30; i++) {
      const a = rand() * Math.PI * 2;
      const d = 0.5 + rand() * 1.25;
      lumps.push(ball(Math.cos(a) * d * 1.3, (rand() - 0.25) * 0.8 * (1.4 - d * 0.5), Math.sin(a) * d * 0.9, 0.26 + rand() * 0.34));
    }
    const billow = ripple(blend(0.1, ...lumps), (x, y, z) => (Math.sin(x * 5.1 + z * 2) * Math.sin(y * 5.7 + 1) + Math.sin(z * 5.3 - x * 2.2)) * 0.035);
    return new Model().sculpt(billow, colors[0], { cell: 0.13, min: [-3, -1.2, -2.4], max: [3, 1.5, 2.4], roughness: 1, glow: 0.08, paint: (c, _x, py) => tint(c, colors[1], 1 - smooth(py, -0.7, 0.6)) });
  });
  puff.castShadow = false;
  const out = copies(puff, scatterRing(seed, count, r0, r1).map(([x, z, r]) => ({ at: [x, y - r() * 2.4, z], scale: [scale * (0.8 + r() * 0.9), scale * (0.55 + r() * 0.4), scale * (0.8 + r() * 0.8)], turn: r() * 6.3 })));
  out.receiveShadow = false;
  // Haze far below, so gaps between the clouds read as depth.
  const haze = new THREE.Mesh(new THREE.CircleGeometry(190, 72).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: new THREE.Color(colors[1]).multiplyScalar(0.8) }));
  haze.position.y = y - 14;
  out.add(haze);
  return out;
}

let shadowTex: THREE.CanvasTexture | null = null;
/** Soft round decal lying on the floor: landing marks, contact shadows, scorch. */
export function softSpot(radius: number, color = 0x1a1026, opacity = 0.5): THREE.Mesh {
  if (!shadowTex) {
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const g = c.getContext('2d')!;
    const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    grad.addColorStop(0, 'rgba(255,255,255,1)');
    grad.addColorStop(0.55, 'rgba(255,255,255,0.75)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, 128, 128);
    shadowTex = new THREE.CanvasTexture(c);
  }
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(radius * 2, radius * 2), new THREE.MeshBasicMaterial({ map: shadowTex, color, transparent: true, opacity, depthWrite: false }));
  mesh.rotation.x = -Math.PI / 2;
  return mesh;
}

/** Toothed brass wheel lying in the XY plane. */
export function gear(radius: number, teeth: number, color = 0xc08a35, thick = 0.3): THREE.Mesh {
  return cachedModel(`scenery-gear:${radius}:${teeth}:${color}:${thick}`, () => {
    const pts: THREE.Vector2[] = [];
    for (let i = 0; i < teeth; i++) {
      for (const [k, r] of [[0, 0.86], [0.22, 0.88], [0.32, 1], [0.6, 1], [0.7, 0.88]]) {
        const a = ((i + k) / teeth) * Math.PI * 2;
        pts.push(new THREE.Vector2(Math.cos(a) * radius * r, Math.sin(a) * radius * r));
      }
    }
    const shape = new THREE.Shape(pts);
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      const hole = new THREE.Path();
      hole.absarc(Math.cos(a) * radius * 0.52, Math.sin(a) * radius * 0.52, radius * 0.19, 0, Math.PI * 2, true);
      shape.holes.push(hole);
    }
    const geo = new THREE.ExtrudeGeometry(shape, { depth: thick, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 2, curveSegments: 14 }).translate(0, 0, -thick / 2);
    const m = new Model().add(geo, color, { metalness: 0.75, roughness: 0.28, glow: 0.04 });
    m.add(new THREE.CylinderGeometry(radius * 0.2, radius * 0.24, thick * 1.7, 28), 0x7a4f22, { rot: [Math.PI / 2, 0, 0], finish: 'metal' });
    m.add(new THREE.SphereGeometry(radius * 0.11, 20, 14), 0xf0c766, { at: [0, 0, thick * 0.85], finish: 'metal' });
    return m;
  });
}

/** Round bar between two points; the building block of trusses, rigging and fences. */
export function strut(m: Model, a: V3, b: V3, r: number, color: number, o: PartOptions = {}, sides = 6): void {
  const [p, q] = [new THREE.Vector3(...a), new THREE.Vector3(...b)];
  const d = q.clone().sub(p);
  const e = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize()));
  p.add(q).multiplyScalar(0.5);
  m.add(new THREE.CylinderGeometry(r, r, d.length(), sides), color, { ...o, at: [p.x, p.y, p.z], rot: [e.x, e.y, e.z] });
}

/** Four-legged steel lattice standing on y = 0, `w` wide and `h` tall. */
export function truss(m: Model, at: V3, w: number, h: number, color: number, bays: number, horizontal = false): void {
  const p = (x: number, y: number, z: number): V3 => (horizontal ? [at[0] + y, at[1] + x, at[2] + z] : [at[0] + x, at[1] + y, at[2] + z]);
  const o: PartOptions = { finish: 'metal', roughness: 0.42, metalness: 0.35 };
  const k = w / 2;
  for (const x of [-k, k]) for (const z of [-k, k]) strut(m, p(x, 0, z), p(x, h, z), w * 0.1, color, o, 8);
  for (let i = 0; i <= bays; i++) {
    const y = (h * i) / bays;
    for (const s of [-k, k]) {
      strut(m, p(-k, y, s), p(k, y, s), w * 0.055, color, o);
      strut(m, p(s, y, -k), p(s, y, k), w * 0.055, color, o);
      if (i === bays) continue;
      const f = i % 2 ? 1 : -1;
      strut(m, p(-k * f, y, s), p(k * f, y + h / bays, s), w * 0.05, color, o);
      strut(m, p(s, y, -k * f), p(s, y + h / bays, k * f), w * 0.05, color, o);
    }
  }
}

/** Triangular prism with its ridge along Z: gables and roofs. */
export function gable(w: number, h: number, d: number): THREE.BufferGeometry {
  const s = new THREE.Shape();
  s.moveTo(-w / 2, 0).lineTo(w / 2, 0).lineTo(0, h).lineTo(-w / 2, 0);
  return new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: false }).translate(0, 0, -d / 2);
}

/** A rolling fireball that swells and burns out as `setBlast` runs from 0 to 1. */
export function blast(radius: number): THREE.Mesh {
  const mat = new THREE.ShaderMaterial({
    uniforms: { k: { value: 0 }, seed: { value: 0 } },
    vertexShader: `varying vec3 vP; varying vec3 vN; varying vec3 vV; uniform float k; uniform float seed; ${NOISE_GLSL}
      void main() {
        vP = position * 1.4 / ${radius.toFixed(2)};
        float n = sfbm(vP.xy * 2.2 + seed) + sfbm(vP.zy * 2.2 - seed);
        vec4 mv = modelViewMatrix * vec4(position * (0.8 + n * 0.35), 1.0);
        vN = normalize(normalMatrix * normal);
        vV = normalize(-mv.xyz);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `varying vec3 vP; varying vec3 vN; varying vec3 vV; uniform float k; uniform float seed; ${NOISE_GLSL}
      void main() {
        float n = sfbm(vP.xy * 3.0 + vec2(seed, k * 2.0)) * 0.5 + sfbm(vP.zy * 3.0 + vec2(k * 1.5, seed)) * 0.5;
        float rim = 1.0 - max(dot(vN, vV), 0.0);
        float heat = clamp(1.25 - k * 1.1 - rim * 0.55 + (n - 0.5) * 1.1, 0.0, 1.0);
        vec3 col = mix(vec3(0.16, 0.07, 0.09), vec3(1.7, 0.32, 0.05), smoothstep(0.1, 0.45, heat));
        col = mix(col, vec3(4.2, 2.6, 0.9), smoothstep(0.5, 0.95, heat));
        float a = smoothstep(k * 1.15 - 0.2, k * 1.15 + 0.08, n + 0.12 - rim * 0.25);
        gl_FragColor = vec4(col, a * 0.95);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    transparent: true,
    depthWrite: false,
  });
  const mesh = new THREE.Mesh(new THREE.IcosahedronGeometry(radius, 5), mat);
  setBlast(mesh, 0);
  return mesh;
}

export function setBlast(mesh: THREE.Mesh, k: number): void {
  const u = (mesh.material as THREE.ShaderMaterial).uniforms;
  u.k.value = k;
  u.seed.value = mesh.id % 17;
  mesh.scale.setScalar(0.45 + 0.6 * Math.sqrt(Math.min(1, k * 1.6)));
}
