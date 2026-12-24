import * as THREE from 'three';
import { addLights, skyDome, type SkySpec } from '../render/environment';
import { cachedModel, Model, type PartOptions } from '../render/model';
import { ball, blend, block, limb, place, ripple, type Sdf, type V3 } from '../render/sculpt';
import { mixedSurface, toon } from '../render/toon';

/*
 * Set dressing shared by minigame arenas: lighting rigs, living water, lava
 * and fire, light shafts, particles, and a stock of scenery (trees, rocks,
 * bunting, crowds). Everything here is for looks only. Nothing touches
 * gameplay state or the game's seeded rng, so online peers stay in sync.
 */

export const TAU = Math.PI * 2;

/** Repeatable 0..1 noise for laying out scenery. */
export function hash(n: number): number {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
}

export function smooth(x: number, a: number, b: number): number {
  return THREE.MathUtils.smoothstep(x, a, b);
}

/** Visual clock for shaders that animate by themselves. */
const now = () => (performance.now() / 1000) % 3600;

// ------------------------------------------------------------------ light

export interface StageSpec {
  sky: [top: number, bottom: number];
  clouds?: number;
  /** Direction toward the sun (or moon). */
  sun?: V3;
  sunColor?: number;
  sunPower?: number;
  /** Light bounced from the sky and the ground. */
  fill?: [sky: number, ground: number, power: number];
  /** Distance haze; keep the color close to the sky's lower one. */
  fog?: [color: number, near: number, far: number];
  /** Half the width of the area that gets sun shadows. */
  shadow?: number;
}

/** Sky, haze and a sun with shadows fitted to the arena. Returns the sun. */
export function stage(scene: THREE.Scene, o: StageSpec): THREE.DirectionalLight {
  const dir = new THREE.Vector3(...(o.sun ?? [8, 14, 6])).normalize();
  const sky: Partial<SkySpec> = { sun: dir, sunColor: o.sunColor ?? 0xfff0d0 };
  if (o.clouds !== undefined) sky.clouds = o.clouds;
  scene.add(skyDome(o.sky[0], o.sky[1], sky));
  if (o.fog) scene.fog = new THREE.Fog(...o.fog);
  const sun = addLights(scene);
  sun.color.setHex(o.sunColor ?? 0xffecd2);
  sun.intensity = o.sunPower ?? 2.8;
  sun.position.copy(dir).multiplyScalar(40);
  const s = o.shadow ?? 14;
  Object.assign(sun.shadow.camera, { left: -s, right: s, top: s, bottom: -s, near: 1, far: 90 });
  sun.shadow.normalBias = 0.02 + s * 0.0006;
  if (o.fill) {
    const hemi = scene.children.find((c) => c instanceof THREE.HemisphereLight) as THREE.HemisphereLight;
    hemi.color.setHex(o.fill[0]);
    hemi.groundColor.setHex(o.fill[1]);
    hemi.intensity = o.fill[2];
  }
  return sun;
}

export function lamp(parent: THREE.Object3D, color: number, power: number, reach: number, at: V3): THREE.PointLight {
  const l = new THREE.PointLight(color, power, reach, 1.6);
  l.position.set(...at);
  parent.add(l);
  return l;
}

/** Unlit color brighter than white, so it blooms. */
export function neon(color: number, power = 2): THREE.MeshBasicMaterial {
  const m = new THREE.MeshBasicMaterial({ color });
  m.color.multiplyScalar(power);
  return m;
}

export function starfield(n = 700, minY = 0.05): THREE.Points {
  const pos = new Float32Array(n * 3);
  const col = new Float32Array(n * 3);
  const c = new THREE.Color();
  for (let i = 0; i < n; i++) {
    const y = minY + (1 - minY) * hash(i * 3.1);
    const a = hash(i * 7.7) * TAU;
    const r = Math.sqrt(1 - y * y);
    pos.set([Math.cos(a) * r * 190, y * 190, Math.sin(a) * r * 190], i * 3);
    c.setHSL(0.55 + hash(i * 1.3) * 0.2, 0.6, 0.8).multiplyScalar(0.5 + hash(i * 9.1) ** 3 * 2.5).toArray(col, i * 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return new THREE.Points(g, new THREE.PointsMaterial({ size: 2.2, sizeAttenuation: false, vertexColors: true, fog: false, depthWrite: false }));
}

let halo: THREE.CanvasTexture | null = null;

function haloTexture(): THREE.CanvasTexture {
  if (halo) return halo;
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d')!;
  const r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  for (const [k, a] of [[0, 1], [0.15, 0.62], [0.4, 0.2], [0.7, 0.05], [1, 0]]) r.addColorStop(k, `rgba(255,255,255,${a})`);
  g.fillStyle = r;
  g.fillRect(0, 0, 128, 128);
  return (halo = new THREE.CanvasTexture(c));
}

/** Pools of light lying on the ground or water, one per [x, z], in a single draw. */
export function lightPools(color: number, size: number, y: number, at: [number, number][], opacity = 0.5): THREE.InstancedMesh {
  const geo = new THREE.PlaneGeometry(size, size);
  geo.rotateX(-Math.PI / 2);
  const mat = new THREE.MeshBasicMaterial({ map: haloTexture(), color, opacity, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
  const m = new THREE.InstancedMesh(geo, mat, at.length);
  at.forEach(([x, z], i) => m.setMatrixAt(i, new THREE.Matrix4().makeTranslation(x, y, z)));
  return m;
}

/** Soft additive glow that always faces the camera. */
export function glow(color: number, size: number, opacity = 0.6): THREE.Sprite {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: haloTexture(), color, opacity, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
  s.scale.setScalar(size);
  return s;
}

// ------------------------------------------------------------------ shaders

const NOISE = /* glsl */ `
  float nHash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float nVal(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(nHash(i), nHash(i + vec2(1, 0)), f.x), mix(nHash(i + vec2(0, 1)), nHash(i + vec2(1, 1)), f.x), f.y);
  }
  float nFbm(vec2 p) { float s = 0.0, a = 0.5; for (int i = 0; i < 4; i++) { s += nVal(p) * a; p = p * 2.03 + 17.1; a *= 0.5; } return s; }
`;

const OUT = /* glsl */ `
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
`;

const UV_VERT = /* glsl */ `
  varying vec2 vUv; varying vec3 vW; varying vec3 vN; varying vec3 vV;
  void main() {
    vUv = uv;
    vec4 w = modelMatrix * vec4(position, 1.0);
    vW = w.xyz;
    vN = normalize(mat3(modelMatrix) * normal);
    vV = normalize(cameraPosition - w.xyz);
    gl_Position = projectionMatrix * viewMatrix * w;
  }
`;

/** Keeps a `time` uniform running without any wiring in the game. */
function ticking<T extends THREE.Mesh>(mesh: T, time: THREE.IUniform): T {
  mesh.onBeforeRender = () => void (time.value = now());
  return mesh;
}

export interface WaterSpec {
  deep: number;
  shallow: number;
  y: number;
  size?: number;
  /**
   * GLSL for the distance from `vec2 p` (world XZ) to the nearest thing in
   * the water. Foam laps around it and the water turns shallow.
   */
  shore?: string;
  wave?: number;
  /** How far out the shallow color reaches. */
  shelf?: number;
}

/** Rippling, reflective water with foam where it meets the set. */
export function water(o: WaterSpec): THREE.Mesh {
  const time = { value: 0 };
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.14, metalness: 0 });
  const shore = o.shore ?? '99.0';
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { time, deep: { value: new THREE.Color(o.deep) }, shallow: { value: new THREE.Color(o.shallow) }, wave: { value: o.wave ?? 0.35 }, shelf: { value: o.shelf ?? 4 } });
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vW;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvW = (modelMatrix * vec4(position, 1.0)).xyz;');
    s.fragmentShader = s.fragmentShader
      .replace(
        '#include <common>',
        /* glsl */ `#include <common>
        varying vec3 vW; uniform float time; uniform vec3 deep; uniform vec3 shallow; uniform float wave; uniform float shelf;
        ${NOISE}
        float shoreDist(vec2 p) { return ${shore}; }
        float swell(vec2 p) {
          return nVal(p * 0.55 + vec2(time * 0.22, time * 0.13)) + nVal(p * 1.35 - vec2(time * 0.3, -time * 0.21)) * 0.5 + nVal(p * 3.1 + vec2(-time * 0.35, time * 0.4)) * 0.2;
        }
        float foamAmt;`,
      )
      .replace(
        '#include <color_fragment>',
        /* glsl */ `#include <color_fragment>
        {
          float sd = shoreDist(vW.xz);
          float n = nFbm(vW.xz * 0.9 + time * 0.12);
          vec3 c = mix(shallow, deep, smoothstep(0.0, shelf, sd + (n - 0.5) * shelf * 0.5));
          // Light caught in the tops of the swell.
          c = mix(c, shallow, smoothstep(0.85, 1.35, swell(vW.xz)) * 0.45);
          float lap = 0.32 + 0.18 * sin(time * 1.3 + n * 5.0);
          foamAmt = smoothstep(lap + 0.12, lap - 0.1, sd - (n - 0.45) * 0.7);
          float ripple = fract(sd * 0.55 - time * 0.16);
          foamAmt = max(foamAmt, smoothstep(0.86, 0.97, ripple) * smoothstep(3.2, 0.4, sd) * smoothstep(0.4, 0.62, n) * 0.75);
          diffuseColor.rgb = mix(c, vec3(0.95, 1.0, 1.0), clamp(foamAmt, 0.0, 1.0) * 0.9);
        }`,
      )
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.8, clamp(foamAmt, 0.0, 1.0));')
      .replace(
        '#include <normal_fragment_maps>',
        /* glsl */ `#include <normal_fragment_maps>
        {
          float far = 1.0 - smoothstep(25.0, 110.0, length(vViewPosition)) * 0.85;
          vec2 e = vec2(0.12, 0.0);
          float h0 = swell(vW.xz);
          vec3 wn = normalize(vec3((h0 - swell(vW.xz + e.xy)) * wave * far / e.x, 1.0, (h0 - swell(vW.xz + e.yx)) * wave * far / e.x));
          normal = normalize((viewMatrix * vec4(wn, 0.0)).xyz);
        }`,
      );
  };
  mat.customProgramCacheKey = () => `water:${shore}`;
  const size = o.size ?? 400;
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(size, size), mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = o.y;
  mesh.receiveShadow = true;
  return ticking(mesh, time);
}

/** Molten rock: dark drifting crust over glowing seams. Lies flat unless given a geometry. */
export function lava(geo: THREE.BufferGeometry, opts: { scale?: number; flow?: [number, number]; heat?: number; uv?: boolean } = {}): THREE.Mesh {
  const time = { value: 0 };
  const mat = new THREE.ShaderMaterial({
    uniforms: { time, scale: { value: opts.scale ?? 0.22 }, flow: { value: new THREE.Vector2(...(opts.flow ?? [0.12, 0.05])) }, heat: { value: opts.heat ?? 1 } },
    vertexShader: UV_VERT,
    fragmentShader: /* glsl */ `
      varying vec2 vUv; varying vec3 vW; uniform float time; uniform float scale; uniform vec2 flow; uniform float heat;
      ${NOISE}
      void main() {
        vec2 p = (${opts.uv ? 'vUv * vec2(6.0, 14.0)' : 'vW.xz'}) * scale + flow * time;
        vec2 q = p + vec2(nFbm(p * 1.4 + time * 0.03), nFbm(p * 1.4 + 7.0 - time * 0.04)) * 1.3;
        float seam = 1.0 - abs(nFbm(q) * 2.0 - 1.0);
        seam = pow(seam, 5.0);
        float pool = smoothstep(0.6, 0.86, nFbm(q * 0.6 + 3.0));
        float t = clamp(seam * 0.85 + pool * 0.75, 0.0, 1.0);
        vec3 c = mix(vec3(0.09, 0.02, 0.025), vec3(0.75, 0.05, 0.01), smoothstep(0.05, 0.35, t));
        c = mix(c, vec3(1.7, 0.3, 0.02), smoothstep(0.3, 0.72, t));
        c = mix(c, vec3(3.0, 1.15, 0.14), smoothstep(0.72, 1.0, t));
        gl_FragColor = vec4(c * heat, 1.0);
        ${OUT}
      }`,
  });
  return ticking(new THREE.Mesh(geo, mat), time);
}

/** A living flame standing on its origin, `size` wide. */
export function flame(size = 1, color = 0xff7a1c, core = 0xffe9a0): THREE.Mesh {
  const time = { value: 0 };
  const mat = new THREE.ShaderMaterial({
    uniforms: { time, tint: { value: new THREE.Color(color) }, hot: { value: new THREE.Color(core) }, seed: { value: Math.random() * 40 } },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        // Turns to face the camera but stays upright.
        vec3 o = (modelMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
        vec3 s = vec3(length(modelMatrix[0].xyz), length(modelMatrix[1].xyz), 1.0);
        vec3 right = normalize(vec3(viewMatrix[0][0], 0.0, viewMatrix[2][0]));
        vec3 up = normalize(mix(vec3(0.0, 1.0, 0.0), vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]), 0.45));
        gl_Position = projectionMatrix * viewMatrix * vec4(o + right * position.x * s.x + up * position.y * s.y, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      varying vec2 vUv; uniform float time; uniform float seed; uniform vec3 tint; uniform vec3 hot;
      ${NOISE}
      void main() {
        vec2 p = vec2(vUv.x * 2.0 - 1.0, vUv.y);
        float n = nFbm(vec2(p.x * 2.2 + seed, p.y * 2.6 - time * 2.6));
        p.x += (n - 0.5) * 0.9 * p.y;
        float w = 0.85 * sqrt(max(0.0, p.y + 0.02)) * pow(max(0.0, 1.0 - p.y), 0.75) * 1.75;
        float d = 1.0 - abs(p.x) / max(w, 0.001);
        float a = smoothstep(0.0, 0.45, d + (n - 0.5) * 0.7);
        a *= smoothstep(1.0, 0.65, p.y + (n - 0.5) * 0.4) * smoothstep(0.0, 0.05, p.y);
        float k = smoothstep(0.25, 1.0, d * (1.15 - p.y * 0.85));
        gl_FragColor = vec4(mix(tint * 1.5, hot * 1.7, k * k) * a, a * 0.75);
        ${OUT}
      }`,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.CustomBlending,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneMinusSrcAlphaFactor,
  });
  const geo = new THREE.PlaneGeometry(size, size * 1.6);
  geo.translate(0, size * 0.8, 0);
  const m = new THREE.Mesh(geo, mat);
  m.frustumCulled = false;
  return ticking(m, time);
}

export interface Shaft extends THREE.Mesh {
  material: THREE.ShaderMaterial;
}

/** A cone of visible light hanging down from its origin. `rings` sends pulses along it. */
export function shaft(top: number, bottom: number, h: number, color: number, power = 0.5, rings = 0): Shaft {
  const time = { value: 0 };
  const mat = new THREE.ShaderMaterial({
    uniforms: { time, color: { value: new THREE.Color(color) }, power: { value: power }, rings: { value: rings } },
    vertexShader: UV_VERT,
    fragmentShader: /* glsl */ `
      varying vec2 vUv; varying vec3 vN; varying vec3 vV; uniform float time; uniform vec3 color; uniform float power; uniform float rings;
      void main() {
        float edge = pow(abs(dot(normalize(vN), normalize(vV))), 1.6);
        float pulse = 1.0 + rings * 1.6 * smoothstep(0.7, 1.0, fract(vUv.y * 4.0 - time * 1.8));
        float fade = mix(smoothstep(0.0, 0.9, vUv.y), 1.0, rings > 0.0 ? 0.7 : 0.0);
        gl_FragColor = vec4(color * power * edge * fade * pulse, 1.0);
        ${OUT}
      }`,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
  });
  const geo = new THREE.CylinderGeometry(top, bottom, h, 48, 1, true);
  geo.translate(0, -h / 2, 0);
  return ticking(new THREE.Mesh(geo, mat) as unknown as Shaft, time);
}

// ------------------------------------------------------------------ particles

export interface BurstSpec {
  /** Sideways and upward launch speed. */
  speed?: number;
  up?: number;
  life?: number;
  size?: number;
  /** Launch in every direction instead of a fountain. */
  sphere?: boolean;
  spread?: number;
}

/** Lit puffs that thin out toward their edges, so overlapping ones read as one cloud. */
function smokeMaterial(): THREE.MeshLambertMaterial {
  const mat = new THREE.MeshLambertMaterial({ transparent: true, opacity: 0.6, depthWrite: false });
  mat.onBeforeCompile = (s) => {
    s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', 'diffuseColor.a *= pow(abs(dot(normal, normalize(vViewPosition))), 2.2);\n#include <opaque_fragment>');
  };
  mat.customProgramCacheKey = () => 'smoke';
  return mat;
}

/** A pool of tumbling bits drawn in one call: splinters, confetti, sparks, smoke. */
export class Bits {
  readonly mesh: THREE.InstancedMesh;
  private p: { pos: THREE.Vector3; vel: THREE.Vector3; rot: THREE.Euler; spin: number; life: number; full: number; size: number }[] = [];
  private next = 0;
  private live = false;
  private static readonly o = new THREE.Object3D();
  private static readonly c = new THREE.Color();

  constructor(
    parent: THREE.Object3D,
    private max: number,
    private opts: { geo?: THREE.BufferGeometry; gravity?: number; drag?: number; glow?: number; smoke?: boolean } = {},
  ) {
    const geo = opts.geo ?? new THREE.TetrahedronGeometry(1);
    const mat = opts.glow ? new THREE.MeshBasicMaterial() : opts.smoke ? smokeMaterial() : toon(0xffffff, { roughness: 0.45 });
    if (!opts.smoke) mat.side = THREE.DoubleSide;
    this.mesh = new THREE.InstancedMesh(geo, mat, max);
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = !opts.glow && !opts.smoke;
    this.mesh.visible = false;
    Bits.o.scale.setScalar(0);
    Bits.o.updateMatrix();
    for (let i = 0; i < max; i++) {
      this.p.push({ pos: new THREE.Vector3(), vel: new THREE.Vector3(), rot: new THREE.Euler(), spin: 0, life: 0, full: 1, size: 0 });
      this.mesh.setMatrixAt(i, Bits.o.matrix);
      this.mesh.setColorAt(i, Bits.c.setHex(0xffffff));
    }
    parent.add(this.mesh);
  }

  burst(at: THREE.Vector3, colors: number[], count: number, o: BurstSpec = {}): void {
    const speed = o.speed ?? 4;
    for (let i = 0; i < count; i++) {
      const q = this.p[this.next];
      const a = Math.random() * TAU;
      const r = Math.sqrt(Math.random()) * (o.spread ?? 0.15);
      q.pos.set(at.x + Math.cos(a) * r, at.y, at.z + Math.sin(a) * r);
      if (o.sphere) q.vel.randomDirection().multiplyScalar(speed * (0.75 + Math.random() * 0.25));
      else q.vel.set(Math.cos(a) * speed * Math.random(), (o.up ?? speed) * (0.4 + Math.random() * 0.6), Math.sin(a) * speed * Math.random());
      q.rot.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
      q.spin = (Math.random() - 0.5) * 16;
      q.life = q.full = (o.life ?? 0.9) * (0.7 + Math.random() * 0.3);
      q.size = (o.size ?? 0.12) * (0.6 + Math.random() * 0.6);
      Bits.c.setHex(colors[Math.floor(Math.random() * colors.length)]);
      if (this.opts.glow) Bits.c.multiplyScalar(this.opts.glow);
      this.mesh.setColorAt(this.next, Bits.c);
      this.next = (this.next + 1) % this.max;
    }
    this.mesh.instanceColor!.needsUpdate = true;
    this.live = true;
  }

  update(dt: number): void {
    this.mesh.visible = this.live;
    if (!this.live) return;
    this.live = false;
    const drag = Math.exp(-(this.opts.drag ?? 0.6) * dt);
    this.p.forEach((q, i) => {
      if (q.life <= 0 && q.size === 0) return;
      q.life -= dt;
      q.vel.y -= (this.opts.gravity ?? 14) * dt;
      q.vel.multiplyScalar(drag);
      q.pos.addScaledVector(q.vel, dt);
      q.rot.x += q.spin * dt;
      q.rot.z += q.spin * 0.7 * dt;
      const k = Math.max(0, q.life / q.full);
      const s = this.opts.smoke ? Math.sin(Math.sqrt(k) * Math.PI) * (1.6 - k) : Math.min(1, k * 2.5);
      if (k === 0) q.size = 0;
      else this.live = true;
      Bits.o.position.copy(q.pos);
      Bits.o.rotation.copy(q.rot);
      Bits.o.scale.setScalar(q.size * s);
      Bits.o.updateMatrix();
      this.mesh.setMatrixAt(i, Bits.o.matrix);
    });
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}

/** Curled slip of paper for confetti and torn balloon skin. */
export function scrap(): THREE.BufferGeometry {
  const g = new THREE.PlaneGeometry(1.5, 1, 4, 1);
  const p = g.getAttribute('position');
  for (let i = 0; i < p.count; i++) p.setZ(i, Math.cos(p.getX(i) * 2) * 0.35);
  g.computeVertexNormals();
  return g;
}

// ------------------------------------------------------------------ geometry

/** Solid of revolution from [radius, height] pairs, bottom to top. */
export function lathe(pts: [number, number][], seg = 64): THREE.BufferGeometry {
  // Doubling up points next to each corner keeps edges crisp under smooth normals.
  const out: THREE.Vector2[] = [];
  pts.forEach(([x, y], i) => {
    const p = new THREE.Vector2(x, y);
    for (const q of [pts[i - 1], pts[i + 1]]) {
      if (!q) continue;
      const d = new THREE.Vector2(q[0] - x, q[1] - y);
      const l = d.length();
      out.push(p.clone().addScaledVector(d, Math.min(0.02, l * 0.2) / l));
    }
    if (i === 0) out.unshift(p);
    else if (i === pts.length - 1) out.push(p);
  });
  return new THREE.LatheGeometry(out, seg);
}

export function tube(pts: V3[], r: number, seg = pts.length * 8, radial = 10): THREE.BufferGeometry {
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))), seg, r, radial);
}

/** Flat outline given real thickness and a soft edge, centred on z = 0. */
export function cutout(pts: [number, number][], depth: number, bevel = 0.03, smoothLine = false): THREE.BufferGeometry {
  const v = pts.map(([x, y]) => new THREE.Vector2(x, y));
  const s = smoothLine ? new THREE.Shape().setFromPoints(new THREE.SplineCurve([...v, v[0]]).getPoints(v.length * 5)) : new THREE.Shape(v);
  const g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 2, curveSegments: 10 });
  g.translate(0, 0, -depth / 2);
  return g;
}

/** Rolling ground: a grid lifted by `height`. */
export function land(w: number, d: number, seg: number, height: (x: number, z: number) => number, at: [number, number] = [0, 0]): THREE.BufferGeometry {
  const g = new THREE.PlaneGeometry(w, d, seg, Math.max(1, Math.round((seg * d) / w)));
  g.rotateX(-Math.PI / 2);
  g.translate(at[0], 0, at[1]);
  const p = g.getAttribute('position');
  for (let i = 0; i < p.count; i++) p.setY(i, height(p.getX(i), p.getZ(i)));
  g.computeVertexNormals();
  return g;
}

/** Soft 2D value noise in 0..1 for terrain and mottled color. */
export function rolling(x: number, z: number, seed = 0): number {
  const xi = Math.floor(x);
  const zi = Math.floor(z);
  const f = (t: number) => t * t * (3 - 2 * t);
  const h = (a: number, b: number) => hash(a * 1.7 + b * 57.3 + seed * 13.1);
  const fx = f(x - xi);
  const a = h(xi, zi) + (h(xi + 1, zi) - h(xi, zi)) * fx;
  const b = h(xi, zi + 1) + (h(xi + 1, zi + 1) - h(xi, zi + 1)) * fx;
  return a + (b - a) * f(z - zi);
}

const mixTo = new THREE.Color();
/** Paint helper: blends the part's color toward `hex`. */
export function toward(c: THREE.Color, hex: number, k: number): void {
  c.lerp(mixTo.setHex(hex), THREE.MathUtils.clamp(k, 0, 1));
}

export const GOLD: PartOptions = { metalness: 0.75, roughness: 0.22, glow: 0.12 };
export const BRASS = 0xe0a63e;
export const STEEL: PartOptions = { finish: 'metal' };

// ------------------------------------------------------------------ placement

export interface Spot {
  at: V3;
  s?: number | V3;
  ry?: number;
  rx?: number;
  rz?: number;
  tint?: number;
}

/** Many copies of one cached model in a single draw. */
export function scatter(model: THREE.Mesh, spots: Spot[], shadows = true): THREE.InstancedMesh {
  const mesh = new THREE.InstancedMesh(model.geometry, mixedSurface(), spots.length);
  mesh.castShadow = shadows;
  mesh.receiveShadow = true;
  const o = new THREE.Object3D();
  const c = new THREE.Color();
  const tinted = spots.some((s) => s.tint !== undefined);
  spots.forEach((s, i) => {
    o.position.set(...s.at);
    o.rotation.set(s.rx ?? 0, s.ry ?? 0, s.rz ?? 0);
    if (typeof s.s === 'object') o.scale.set(...s.s);
    else o.scale.setScalar(s.s ?? 1);
    o.updateMatrix();
    mesh.setMatrixAt(i, o.matrix);
    if (tinted) mesh.setColorAt(i, c.setHex(s.tint ?? 0xffffff));
  });
  return mesh;
}

/** Point on a rope hung between a and b. */
export function hang(a: V3, b: V3, sag: number, k: number): V3 {
  return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k - sag * 4 * k * (1 - k), a[2] + (b[2] - a[2]) * k];
}

export function rope(m: Model, a: V3, b: V3, sag: number, r = 0.03, color = 0xcaa772): void {
  m.add(tube(Array.from({ length: 9 }, (_, i) => hang(a, b, sag, i / 8)), r, 24, 7), color, { finish: 'fabric' });
}

/** Rope with pennants in rotating colors. */
export function bunting(m: Model, a: V3, b: V3, sag: number, colors: number[], size = 0.42): void {
  rope(m, a, b, sag, 0.025, 0xf0e2c4);
  const n = Math.max(3, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) / (size * 1.25)));
  const yaw = -Math.atan2(b[2] - a[2], b[0] - a[0]);
  const flag = cutout([[-size * 0.45, 0], [size * 0.45, 0], [0.04 * size, -size * 1.15], [-0.04 * size, -size * 1.15]], 0.02, 0.012);
  for (let i = 0; i < n; i++) {
    const p = hang(a, b, sag, (i + 0.5) / n);
    m.add(flag, colors[i % colors.length], { at: p, rot: [Math.sin(i * 2.1) * 0.25, yaw, Math.sin(i * 1.3) * 0.08], finish: 'fabric' });
  }
}

/** Cable with glowing bulbs. */
export function bulbs(m: Model, a: V3, b: V3, sag: number, n: number, colors: number[] = [0xffd27a], r = 0.09, power = 2.6): void {
  rope(m, a, b, sag, 0.02, 0x2c2636);
  for (let i = 0; i < n; i++) {
    const [x, y, z] = hang(a, b, sag, (i + 0.5) / n);
    m.add(new THREE.CylinderGeometry(r * 0.5, r * 0.5, r, 8), 0x2c2636, { at: [x, y - r * 0.4, z] });
    m.add(new THREE.SphereGeometry(r, 10, 8), colors[i % colors.length], { at: [x, y - r * 1.5, z], glow: power });
  }
}

// ------------------------------------------------------------------ scenery

/** A weathered boulder, about 1 across and sitting on y = 0. */
export function rock(seed = 0, color = 0x8d8496, top?: number): THREE.Mesh {
  return cachedModel(`sc-rock:${seed}:${color}:${top}`, () => {
    const lumps: Sdf[] = Array.from({ length: 5 }, (_, i) => {
      const a = hash(seed * 9 + i) * TAU;
      const r = i === 0 ? 0 : 0.24 + hash(seed + i * 3) * 0.12;
      return block([Math.cos(a) * r, 0.22 + (i === 0 ? 0.12 : hash(seed * 3 + i) * 0.1), Math.sin(a) * r], [0.2 + hash(seed + i) * 0.13, 0.2 + hash(seed * 2 + i) * 0.16, 0.2 + hash(seed * 5 + i) * 0.13], 0.07);
    }).map((s, i) => place(s, [0, 0, 0], [hash(seed + i * 11) * 0.5 - 0.25, hash(seed + i * 5) * 3, hash(seed + i * 17) * 0.5 - 0.25]));
    const shape = ripple(blend(0.07, ...lumps), (x, y, z) => Math.sin(x * 9 + seed) * Math.sin(y * 11) * Math.sin(z * 8 + seed * 2) * 0.018);
    return new Model().sculpt(shape, color, { cell: 0.055, min: [-0.85, -0.1, -0.85], max: [0.85, 0.95, 0.85], finish: 'stone', paint: (c, _x, y) => (toward(c, 0x2c2440, 0.45 * (1 - smooth(y, 0, 0.45))), top !== undefined && toward(c, top, smooth(y, 0.38, 0.6))) });
  });
}

/** Snow-laden or bare conifer, 3 units tall. `far` is a light version for distant woods. */
export function pine(seed = 0, snow = false, color = 0x1f6b52, far = false): THREE.Mesh {
  return cachedModel(`sc-pine:${seed}:${snow}:${color}:${far}`, () => {
    const m = new Model();
    m.add(new THREE.CylinderGeometry(0.1, 0.17, 0.8, 10), 0x6b4630, { at: [0, 0.4, 0], finish: 'wood' });
    for (let t = 0; t < 5; t++) {
      const y = 0.55 + t * 0.5;
      const R = 1.02 - t * 0.19;
      const n = 11 - t;
      // Each tier is a skirt with drooping, uneven boughs.
      const g = new THREE.ConeGeometry(R, 0.95, n * (far ? 2 : 6), far ? 2 : 5, true);
      const p = g.getAttribute('position');
      for (let i = 0; i < p.count; i++) {
        const [x, py, z] = [p.getX(i), p.getY(i), p.getZ(i)];
        const a = Math.atan2(z, x);
        const k = 0.5 - py / 0.95;
        const bough = Math.abs(Math.sin((a * n) / 2 + seed + t * 1.7));
        const w = 1 + (bough - 0.55) * 0.42 * k + (hash(Math.round(a * 3) + t * 7 + seed) - 0.5) * 0.12 * k;
        p.setXYZ(i, x * w, py - (1 - bough) * -0.16 * k - bough * 0.12 * k * k, z * w);
      }
      g.computeVertexNormals();
      m.add(g, color, {
        at: [0, y + 0.45, 0],
        rot: [0, seed + t, 0],
        finish: 'foliage',
        paint: (c, x, py, z) => {
          const k = 0.5 - py / 0.95;
          toward(c, 0x0c3a3c, 0.55 * (1 - k));
          toward(c, 0x7ccf7a, 0.22 * k);
          if (snow) toward(c, 0xf4f8ff, smooth(Math.sin(Math.atan2(z, x) * 3 + t * 2 + seed) * 0.22 + 0.72 - k * 0.55, 0.32, 0.5));
        },
      });
    }
    if (snow) m.add(new THREE.SphereGeometry(0.16, 14, 10), 0xf4f8ff, { at: [0, 3.35, 0], scale: [1, 1.5, 1] });
    return m;
  });
}

/** Leafy tree with a sculpted crown, about 3 tall. */
export function leafy(seed = 0, color = 0x3f9a48, light = 0xa4dc5c): THREE.Mesh {
  return cachedModel(`sc-leafy:${seed}:${color}:${light}`, () => {
    const m = new Model();
    const trunk = blend(0.12, limb([0, 0, 0], [0.05, 1.2, 0], 0.2, 0.12), limb([0.03, 0.9, 0], [0.55, 1.6, 0.1], 0.1, 0.05), limb([0.03, 1, 0], [-0.5, 1.7, 0.05], 0.1, 0.05), ball(0, 0, 0, 0.26));
    m.sculpt(trunk, 0x7a5238, { cell: 0.07, min: [-0.75, -0.2, -0.35], max: [0.8, 1.9, 0.35], finish: 'wood' });
    const lumps = Array.from({ length: 8 }, (_, i) => {
      const a = i * 2.4 + seed;
      const r = i === 0 ? 0 : 0.62;
      return ball(Math.cos(a) * r, 2.05 + (i === 0 ? 0.45 : (hash(seed + i) - 0.4) * 0.8), Math.sin(a) * r, 0.62 + hash(seed * 3 + i) * 0.2);
    });
    const crown = ripple(blend(0.12, ...lumps), (x, y, z) => (Math.sin(x * 13 + seed) * Math.sin(y * 12) * Math.sin(z * 13) + Math.sin(x * 6 + y * 7) * Math.sin(z * 7)) * 0.045);
    return m.sculpt(crown, color, { cell: 0.1, min: [-1.55, 1, -1.55], max: [1.55, 3.4, 1.55], finish: 'foliage', paint: (c, x, y, z) => (toward(c, light, smooth(y * 0.6 + x * 0.25 + z * 0.15, 1.2, 1.9) * 0.6), toward(c, 0x14523f, (1 - smooth(y, 1.2, 1.9)) * 0.5)) });
  });
}

/** Palm with a curved, ringed trunk and split fronds, about 4 tall. */
export function palm(seed = 0): THREE.Mesh {
  return cachedModel(`sc-palm:${seed}`, () => {
    const m = new Model();
    const lean = 0.5 + hash(seed) * 0.7;
    const at = (k: number): V3 => [lean * k * k, k * 3.6, 0];
    for (let i = 0; i < 13; i++) {
      const [x, y] = at(i / 12);
      m.add(new THREE.CylinderGeometry(0.17 - i * 0.005, 0.12 - i * 0.004, 0.33, 12), i % 2 ? 0x9a7048 : 0x86603e, { at: [x, y, 0], rot: [0, i, -Math.atan(2 * lean * (i / 12) / 3.6)], finish: 'wood' });
    }
    const [tx, ty] = at(1);
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * TAU + seed;
      const L = 1.7 + hash(seed + i) * 0.4;
      const g = new THREE.PlaneGeometry(0.75, L, 8, 16);
      const p = g.getAttribute('position');
      for (let v = 0; v < p.count; v++) {
        const k = p.getY(v) / L + 0.5;
        const w = Math.sin(Math.min(1, k * 1.15 + 0.08) * Math.PI) ** 0.6;
        const row = Math.round(k * 16);
        const px = p.getX(v) * w * (row % 2 ? 1 : 0.62);
        p.setXYZ(v, px, 0.35 + Math.sin(k * 2.1) * 0.75 - k * k * 1.35 - Math.abs(px) * 0.55, k * L);
      }
      g.computeVertexNormals();
      const back = g.clone();
      back.setIndex([...back.index!.array].reverse());
      back.computeVertexNormals();
      for (const side of [g, back]) m.add(side, i % 2 ? 0x2f9a55 : 0x46b05a, { at: [tx, ty - 0.2, 0], rot: [0, a, 0], finish: 'foliage', paint: (c, _x, _y, z) => toward(c, 0xc8dd62, (z / L) ** 2 * 0.5) });
    }
    for (let i = 0; i < 4; i++) m.add(new THREE.SphereGeometry(0.14, 14, 10), 0x7a4a2c, { at: [tx + Math.cos(i * 1.6) * 0.18, ty - 0.1, Math.sin(i * 1.6) * 0.18], finish: 'fur' });
    return m;
  });
}

/** A clump of grass or reeds. */
export function tuft(color = 0x4fae4c, tip = 0xb8e060, h = 0.45): THREE.Mesh {
  return cachedModel(`sc-tuft:${color}:${tip}:${h}`, () => {
    const m = new Model();
    for (let i = 0; i < 9; i++) {
      const a = i * 2.4;
      const r = 0.03 + (i % 3) * 0.05;
      const lean = 0.15 + (i % 4) * 0.13;
      const bh = h * (0.65 + hash(i) * 0.45);
      const g = new THREE.ConeGeometry(0.035, bh, 4, 3);
      g.translate(0, bh / 2, 0);
      m.add(g, color, { at: [Math.cos(a) * r, 0, Math.sin(a) * r], rot: [Math.sin(a) * lean, 0, -Math.cos(a) * lean], paint: (c, _x, y) => toward(c, tip, (y / bh) * 0.8), roughness: 0.8 });
    }
    return m;
  });
}

/** Townsfolk of the game's world: little felt pawns with hats and scarves. */
function pawn(look: number, winter: boolean): THREE.Mesh {
  return cachedModel(`sc-pawn:${look}:${winter}`, () => {
    const coat = COATS[look];
    const hair = HAIR[look];
    // Sun hats give way to woolly ones in the snow.
    const kind = winter && look % 4 === 2 ? 0 : look % 4;
    const m = new Model();
    m.add(lathe([[0, 0], [0.26, 0], [0.29, 0.12], [0.22, 0.5], [0.13, 0.66], [0, 0.68]], 20), coat, { finish: 'fabric' });
    m.pair(new THREE.CapsuleGeometry(0.06, 0.26, 3, 8), coat, { at: [0.24, 0.6, 0.03], rot: [0, 0, 2.5], finish: 'fabric' });
    const skin = SKINS[look];
    m.add(new THREE.SphereGeometry(0.21, 16, 11), skin, { at: [0, 0.84, 0], finish: 'skin' });
    m.pair(new THREE.SphereGeometry(0.028, 8, 6), 0x1c1622, { at: [0.075, 0.86, 0.195], roughness: 0.15 });
    m.add(new THREE.TorusGeometry(0.14, 0.055, 6, 16), 0xfff0d8, { at: [0, 0.67, 0], rot: [Math.PI / 2, 0, 0], finish: 'fabric' });
    if (kind === 0) {
      m.add(lathe([[0.215, 0.88], [0.2, 0.98], [0.1, 1.08], [0, 1.1]], 20), coat, { finish: 'fabric' });
      m.add(new THREE.SphereGeometry(0.065, 12, 8), 0xfff0d8, { at: [0, 1.13, 0], finish: 'fur' });
    } else if (kind === 1) m.add(new THREE.SphereGeometry(0.225, 18, 12), hair, { at: [0, 0.88, -0.03], finish: 'fur' });
    else if (kind === 2) {
      m.add(lathe([[0, 0.96], [0.36, 0.96], [0.36, 0.99], [0.19, 1.0], [0.17, 1.14], [0, 1.16]], 24), 0xd8b26a, { finish: 'fabric' });
    } else {
      m.add(new THREE.SphereGeometry(0.22, 18, 12, 0, TAU, 0, 1.7), hair, { at: [0, 0.88, -0.03], finish: 'fur' });
      m.pair(new THREE.SphereGeometry(0.09, 12, 8), hair, { at: [0.22, 0.92, -0.06], finish: 'fur' });
    }
    return m;
  });
}

const COATS = [0xe4533f, 0x3f7fd8, 0xf0b32e, 0x46a86a, 0x9a5bd0, 0xe87aa4, 0x2fb0b8, 0xf2824a];
const SKINS = [0xf6cfae, 0xefbd94, 0xc98a5c, 0x6b4230, 0x7d4c32, 0xf8d6ba, 0xe8b088, 0xf2c6a2];
const HAIR = [0x3a241c, 0x7a4524, 0x241a1e, 0x1c1518, 0x1c1518, 0xd9a548, 0x4a2c1e, 0xb0502a];

/** Onlookers who bob and hop. Each spot's `ry` is where they look. */
export class Crowd {
  readonly group = new THREE.Group();
  private kinds: { mesh: THREE.InstancedMesh; spots: Spot[]; seed: number[] }[] = [];
  private static readonly o = new THREE.Object3D();

  constructor(spots: Spot[], shadows = true, winter = false) {
    for (let k = 0; k < 8; k++) {
      const mine = spots.filter((_, i) => Math.floor(hash(i * 5.3) * 8) === k);
      if (!mine.length) continue;
      const mesh = scatter(pawn(k, winter), mine, shadows);
      this.group.add(mesh);
      this.kinds.push({ mesh, spots: mine, seed: mine.map((_, i) => hash(i * 1.9 + k * 7) * 9) });
    }
  }

  /** `cheer` 0..1 sets how high they hop. */
  update(t: number, cheer = 0.3): void {
    const o = Crowd.o;
    for (const k of this.kinds) {
      k.spots.forEach((s, i) => {
        const q = k.seed[i];
        const hop = Math.max(0, Math.sin(t * (5 + (q % 1.5)) + q)) * cheer;
        const size = (s.s as number | undefined) ?? 1;
        o.position.set(s.at[0], s.at[1] + hop * 0.4 * size, s.at[2]);
        o.rotation.set(0, (s.ry ?? 0) + Math.sin(t * 0.8 + q) * 0.2, Math.sin(t * 3 + q) * 0.08);
        o.scale.set(size, size * (1 + hop * 0.12), size);
        o.updateMatrix();
        k.mesh.setMatrixAt(i, o.matrix);
      });
      k.mesh.instanceMatrix.needsUpdate = true;
    }
  }
}

/** Flat inlaid band from radius a to b, its top at height y. */
export function band(a: number, b: number, y: number, seg = 128): THREE.BufferGeometry {
  return lathe([[b, y - 0.03], [b, y], [a, y], [a, y - 0.03]], seg);
}

/** Additive volume that is brightest where you look straight through it: beams, blasts, force fields. */
export function haze(color: number, power = 1, edge = 1.5, shell = false): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { color: { value: new THREE.Color(color) }, power: { value: power }, edge: { value: edge } },
    vertexShader: UV_VERT,
    fragmentShader: /* glsl */ `
      varying vec3 vN; varying vec3 vV; uniform vec3 color; uniform float power; uniform float edge;
      void main() {
        float f = abs(dot(normalize(vN), normalize(vV)));
        f = pow(${shell ? '1.0 - f' : 'f'}, edge);
        gl_FragColor = vec4(color * power * f, 1.0);
        ${OUT}
      }`,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
}

/** Drifting bank of mist or cloud: several thin noisy sheets stacked up from height `y`. */
export function mist(color: number, y: number, opts: { size?: number; layers?: number; step?: number; density?: number; light?: number; scale?: number } = {}): THREE.Group {
  const g = new THREE.Group();
  const n = opts.layers ?? 5;
  for (let i = 0; i < n; i++) {
    const time = { value: 0 };
    const mat = new THREE.ShaderMaterial({
      uniforms: { time, color: { value: new THREE.Color(color) }, light: { value: new THREE.Color(opts.light ?? 0xffffff) }, k: { value: i / Math.max(1, n - 1) }, density: { value: opts.density ?? 1 }, scale: { value: opts.scale ?? 0.1 } },
      vertexShader: UV_VERT,
      fragmentShader: /* glsl */ `
        varying vec2 vUv; varying vec3 vW; uniform float time; uniform vec3 color; uniform vec3 light; uniform float k; uniform float density; uniform float scale;
        ${NOISE}
        void main() {
          vec2 p = vW.xz * scale + vec2(time * 0.02, time * 0.008);
          float n = nFbm(p + nFbm(p * 1.7 - time * 0.015) * 0.8);
          float a = smoothstep(0.3 + k * 0.28, 0.62 + k * 0.22, n) * density;
          a *= 1.0 - smoothstep(0.32, 0.5, length(vUv - 0.5));
          gl_FragColor = vec4(mix(color, light, clamp(k * 0.55 + (n - 0.45) * 1.3, 0.0, 1.0)), clamp(a, 0.0, 1.0) * mix(0.95, 0.6, k));
          ${OUT}
        }`,
      transparent: true,
      depthWrite: false,
    });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(opts.size ?? 160, opts.size ?? 160), mat);
    m.rotation.x = -Math.PI / 2;
    m.position.y = y + i * (opts.step ?? 0.6);
    m.renderOrder = i - 20;
    g.add(ticking(m, time));
  }
  return g;
}
