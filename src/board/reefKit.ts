import * as THREE from 'three';
import type { Sdf, V3 } from '../render/sculpt';
import { SurfaceMaterial } from '../render/toon';

/*
 * Tools for Bubble Reef: the underwater version of the game's surface
 * material (dancing caustics, sea haze, plants that bend in the current) and
 * a few builders for the organic sheets and tubes that corals are made of.
 */

/** The clock every shader-animated reef material reads. */
export const reefTime = { value: 0 };

// ------------------------------------------------------------------ caustics

const CAUSTIC_SIZE = 512;

/** One tile of the bright web that waves focus on the sea floor. */
let causticMap: THREE.DataTexture | null = null;
function causticTexture(): THREE.DataTexture {
  if (causticMap) return causticMap;
  const n = CAUSTIC_SIZE;
  const data = new Uint8Array(n * n * 4);
  const inten = 0.005;
  for (let row = 0; row < n; row++) {
    for (let colm = 0; colm < n; colm++) {
      const px = (colm / n) * Math.PI * 2 - 250;
      const py = (row / n) * Math.PI * 2 - 250;
      let ix = px;
      let iy = py;
      let c = 1;
      // Iterated domain warp: each pass folds the light a little further.
      for (let k = 0; k < 5; k++) {
        const t = 11.3 * (1 - 3.5 / (k + 1));
        const nx = px + Math.cos(t - ix) + Math.sin(t + iy);
        const ny = py + Math.sin(t - iy) + Math.cos(t + ix);
        ix = nx;
        iy = ny;
        c += 1 / Math.hypot((px * inten) / Math.sin(ix + t), (py * inten) / Math.cos(iy + t));
      }
      const v = Math.min(1, Math.abs(1.17 - (c / 5) ** 1.4) ** 8);
      data.fill(Math.round(v * 255), (row * n + colm) * 4, (row * n + colm) * 4 + 4);
    }
  }
  causticMap = new THREE.DataTexture(data, n, n);
  causticMap.wrapS = causticMap.wrapT = THREE.RepeatWrapping;
  causticMap.minFilter = THREE.LinearMipmapLinearFilter;
  causticMap.magFilter = THREE.LinearFilter;
  causticMap.generateMipmaps = true;
  causticMap.anisotropy = 4;
  causticMap.needsUpdate = true;
  return causticMap;
}

// ------------------------------------------------------------------ material

/** How a reef surface moves or what it is, beyond plain rock and shell. */
export type ReefKind = 'still' | 'sway' | 'swim' | 'flap' | 'sand';

const MOTION_PARS = /* glsl */ `
uniform float reefTime;
uniform vec2 reefMove;
`;

/** Bends `transformed`; shared by the visible material and its shadow. */
const MOTION: Record<ReefKind, string> = {
  still: '',
  sand: '',
  // Rooted at y = 0 and freer toward the tip (also downward, for tentacles).
  sway: /* glsl */ `
  {
    vec4 root = modelMatrix * vec4(0.0, 0.0, 0.0, 1.0);
    #ifdef USE_INSTANCING
      root = modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
    #endif
    float h = clamp(abs(position.y) / reefMove.x, 0.0, 1.2);
    float ph = root.x * 0.31 + root.z * 0.17;
    float k = h * h * reefMove.y;
    float flutter = sin(reefTime * 2.6 + ph * 3.0 + position.y * 2.0 + position.x * 4.0) * 0.07 * length(position.xz) * h;
    transformed.x += (sin(reefTime * 1.1 + ph + h * 2.0) + 0.35) * k + flutter;
    transformed.z += cos(reefTime * 0.8 + ph * 1.3 + h * 1.4) * k * 0.6 + flutter;
    transformed.y -= sign(position.y) * k * h * 0.22;
  }`,
  // A wave of bend running from nose to tail (+z to -z).
  swim: /* glsl */ `
  {
    #ifdef USE_INSTANCING
      float ph = float(gl_InstanceID) * 1.7;
    #else
      float ph = 0.0;
    #endif
    float back = clamp(0.35 - position.z / reefMove.x, 0.0, 1.5);
    transformed.x += sin(reefTime * 8.0 + ph + position.z * 5.0 / reefMove.x) * back * back * reefMove.y;
  }`,
  // Wings beating up and down, tips trailing the shoulders.
  flap: /* glsl */ `
  {
    float w = abs(position.x) / reefMove.x;
    transformed.y += (sin(reefTime * 1.7 - w * 1.5) + 0.15) * w * w * reefMove.y;
    transformed.x *= 1.0 - 0.1 * w * abs(sin(reefTime * 1.7 - w * 1.5));
  }`,
};

const after = (src: string, chunk: string, code: string) => src.replace(`#include <${chunk}>`, `#include <${chunk}>\n${code}`);

/** Adds caustics and sea haze to a surface shader that is about to compile. */
function drown(shader: THREE.WebGLProgramParametersWithUniforms, kind: ReefKind, move: THREE.Vector2): void {
  shader.uniforms.reefTime = reefTime;
  shader.uniforms.reefMove = { value: move };
  shader.uniforms.causticMap = { value: causticTexture() };
  let v = after(shader.vertexShader, 'common', `${MOTION_PARS}varying vec3 vReefPos;\n${kind === 'sand' ? 'attribute float ripple;\nvarying float vRipple;' : ''}`);
  v = after(v, 'begin_vertex', MOTION[kind]);
  v = after(
    v,
    'project_vertex',
    /* glsl */ `
  {
    vec4 rp = vec4(transformed, 1.0);
    #ifdef USE_INSTANCING
      rp = instanceMatrix * rp;
    #endif
    vReefPos = (modelMatrix * rp).xyz;
    ${kind === 'sand' ? 'vRipple = ripple;' : ''}
  }`,
  );
  shader.vertexShader = v;

  let f = after(
    shader.fragmentShader,
    'common',
    /* glsl */ `
uniform float reefTime;
uniform sampler2D causticMap;
varying vec3 vReefPos;
${kind === 'sand' ? 'varying float vRipple;' : ''}
float causticLight() {
  // Slide down the sun's slant so the web wraps over things standing up.
  vec2 p = vReefPos.xz - vReefPos.y * vec2(0.571, 0.429);
  // The web itself bends as it drifts, which keeps it alive without a second pattern showing.
  vec2 bend = vec2(sin(p.y * 0.9 + reefTime * 0.9) + sin(p.y * 0.37 - reefTime * 0.5), cos(p.x * 0.8 - reefTime * 0.8) + sin(p.x * 0.41 + reefTime * 0.6)) * 0.016;
  float a = texture2D(causticMap, p * 0.094 + bend + reefTime * vec2(0.011, 0.007)).r;
  float b = texture2D(causticMap, p.yx * 0.057 - bend + 0.4 - reefTime * vec2(0.008, 0.012)).r;
  return smoothstep(0.16, 0.62, a) * (0.35 + 0.9 * smoothstep(0.05, 0.4, b)) * 1.1;
}
`,
  );
  if (kind === 'sand') {
    f = after(
      f,
      'normal_fragment_maps',
      /* glsl */ `
  {
    // Current-combed ripples, too fine to model.
    vec2 q = vReefPos.xz;
    float phase = q.x * 2.6 + q.y * 5.4 + sin(q.x * 0.55 + q.y * 0.2) * 2.4 + sin(q.y * 0.9 - q.x * 0.33) * 1.7;
    float keep = vRipple * smoothstep(1.6, 0.4, fwidth(phase));
    float s = cos(phase) * 0.6 + cos(phase * 2.0 + 0.6) * 0.18;
    normal = normalize(normal + (viewMatrix * vec4(-s * 0.13, 0.0, -s * 0.27, 0.0)).xyz * keep);
    diffuseColor.rgb *= 1.0 + sin(phase + 0.5) * 0.06 * keep;
  }`,
    );
  }
  // Waves overhead gather sunlight into bright lines, so only the direct light changes.
  f = after(
    f,
    'lights_fragment_end',
    /* glsl */ `
  {
    float web = causticLight();
    // Little of it reaches the deep, where lamps and glowing things take over.
    float sunk = smoothstep(-0.5, -6.0, vReefPos.y);
    vec3 sea = mix(vec3(1.0), vec3(0.42, 0.6, 0.86), sunk);
    reflectedLight.directDiffuse *= (0.58 + web * vec3(1.9, 2.15, 2.0) * (1.0 - 0.5 * sunk)) * sea;
    reflectedLight.indirectDiffuse *= mix(vec3(1.0), vec3(0.72, 0.82, 1.05), sunk);
    reflectedLight.directSpecular *= (0.6 + web) * sea;
  }`,
  );
  // The reef fades to open sea past its rim.
  f = after(
    f,
    'fog_fragment',
    /* glsl */ `
  #ifdef USE_FOG
    float open = smoothstep(33.0, 58.0, length((vReefPos.xz + vec2(0.0, 2.0)) * vec2(1.0, 1.28)));
    gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, open * 0.94);
  #endif`,
  );
  shader.fragmentShader = f;
}

export interface ReefMaterialOptions {
  kind?: ReefKind;
  /** [length the motion is measured over, how far it reaches]. */
  move?: [number, number];
  side?: THREE.Side;
  /** Below 1 the surface is see-through. */
  opacity?: number;
}

/** The game's surface material, under water. Reads color and finish per vertex. */
export class ReefMaterial extends SurfaceMaterial {
  readonly kind: ReefKind;
  readonly move: THREE.Vector2;

  constructor(o: ReefMaterialOptions = {}) {
    const clear = (o.opacity ?? 1) < 1;
    super({ color: 0xffffff, vertexColors: true, surf: true, side: o.side ?? THREE.FrontSide, transparent: clear, opacity: o.opacity ?? 1, depthWrite: !clear });
    this.kind = o.kind ?? 'still';
    this.move = new THREE.Vector2(...(o.move ?? [1, 0]));
  }

  override onBeforeCompile(shader: THREE.WebGLProgramParametersWithUniforms): void {
    super.onBeforeCompile(shader);
    drown(shader, this.kind, this.move);
  }

  override customProgramCacheKey(): string {
    return `reef-${this.kind}`;
  }
}

/** Depth pass for moving plants and animals, so shadows sway along. */
function shadowMaterial(m: ReefMaterial): THREE.MeshDepthMaterial {
  const d = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide });
  d.onBeforeCompile = (sh) => {
    sh.uniforms.reefTime = reefTime;
    sh.uniforms.reefMove = { value: m.move };
    sh.vertexShader = after(after(sh.vertexShader, 'common', MOTION_PARS), 'begin_vertex', MOTION[m.kind]);
  };
  d.customProgramCacheKey = () => `reef-shadow-${m.kind}`;
  return d;
}

function dress<T extends THREE.Mesh>(mesh: T, mat: ReefMaterial, shadow: boolean): T {
  mesh.castShadow = shadow;
  mesh.receiveShadow = true;
  if (shadow && mat.kind !== 'still' && mat.kind !== 'sand') mesh.customDepthMaterial = shadowMaterial(mat);
  return mesh;
}

export function reefMesh(geo: THREE.BufferGeometry, mat = new ReefMaterial(), shadow = true): THREE.Mesh {
  return dress(new THREE.Mesh(geo, mat), mat, shadow);
}

export function reefInstances(geo: THREE.BufferGeometry, mat: ReefMaterial, count: number, shadow = true): THREE.InstancedMesh {
  return dress(new THREE.InstancedMesh(geo, mat, count), mat, shadow);
}

/**
 * Puts everything already in the scene that wears the game's normal surface
 * (tiles, players, gates) under the same rippling light as the reef.
 */
export function submerge(scene: THREE.Object3D): void {
  const still = new THREE.Vector2(1, 0);
  scene.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return;
    for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
      if (!(m instanceof SurfaceMaterial) || m instanceof ReefMaterial || m.userData.submerged) continue;
      m.userData.submerged = true;
      const compile = m.onBeforeCompile;
      m.onBeforeCompile = (sh) => {
        compile.call(m, sh);
        drown(sh, 'still', still);
      };
      const key = m.customProgramCacheKey();
      m.customProgramCacheKey = () => `${key}-submerged`;
      m.needsUpdate = true;
    }
  });
}

// ------------------------------------------------------------------ noise

function hash3(x: number, y: number, z: number): number {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 1440662683);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** Smooth value noise, -1..1. */
export function noise(x: number, y: number, z = 0): number {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const zi = Math.floor(z);
  const s = (t: number) => t * t * (3 - 2 * t);
  const fx = s(x - xi);
  const fy = s(y - yi);
  const fz = s(z - zi);
  const mix = (a: number, b: number, t: number) => a + (b - a) * t;
  const layer = (k: number) =>
    mix(mix(hash3(xi, yi, k), hash3(xi + 1, yi, k), fx), mix(hash3(xi, yi + 1, k), hash3(xi + 1, yi + 1, k), fx), fy);
  return mix(layer(zi), layer(zi + 1), fz) * 2 - 1;
}

/** Three octaves of `noise`, about -1..1. */
export function fbm(x: number, y: number, z = 0): number {
  return (noise(x, y, z) + noise(x * 2.03 + 7, y * 2.03 + 3, z * 2.03) * 0.5 + noise(x * 4.1 + 1, y * 4.1 + 9, z * 4.1 + 5) * 0.25) / 1.5;
}

export const smooth = (a: number, b: number, x: number) => {
  const k = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return k * k * (3 - 2 * k);
};

/** Pushes a field's surface out by up to about 0.3, by a function of position. */
export const displace = (s: Sdf, amount: Sdf): Sdf => (x, y, z) => {
  const d = s(x, y, z);
  return Math.abs(d) > 0.8 ? d : d - amount(x, y, z);
};

// ------------------------------------------------------------------ geometry

/** A smooth sheet through `f(u, v)`, u and v in 0..1. `wrap` joins u = 1 back to u = 0. */
export function sheet(nu: number, nv: number, f: (u: number, v: number) => V3, wrap = false, flip = false): THREE.BufferGeometry {
  const cols = wrap ? nu : nu + 1;
  const pos = new Float32Array(cols * (nv + 1) * 3);
  for (let j = 0; j <= nv; j++) for (let i = 0; i < cols; i++) pos.set(f(i / nu, j / nv), (j * cols + i) * 3);
  const index: number[] = [];
  for (let j = 0; j < nv; j++) {
    for (let i = 0; i < nu; i++) {
      const a = j * cols + i;
      const b = j * cols + ((i + 1) % cols);
      const c = a + cols;
      const d = b + cols;
      if (flip) index.push(a, b, c, b, d, c);
      else index.push(a, c, b, b, c, d);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setIndex(index);
  geo.computeVertexNormals();
  return geo;
}

/** Sheet spun round the y axis; `f(theta, v)` returns [radius, y]. Bottom to top faces outward. */
export function revolve(nu: number, nv: number, f: (theta: number, v: number) => readonly [number, number], flip = false): THREE.BufferGeometry {
  return sheet(
    nu,
    nv,
    (u, v) => {
      const a = u * Math.PI * 2;
      const [r, y] = f(a, v);
      return [Math.sin(a) * r, y, Math.cos(a) * r];
    },
    true,
    !flip,
  );
}

/** Round tube through `pts` with a closed, rounded tip. */
export function tube(pts: V3[], radius: (t: number) => number, sides = 7, steps = pts.length * 3): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)));
  const line = curve.getPoints(steps);
  const side = new THREE.Vector3();
  const up = new THREE.Vector3();
  const dir = new THREE.Vector3();
  const rings: { p: THREE.Vector3; a: THREE.Vector3; b: THREE.Vector3; r: number }[] = [];
  line.forEach((p, i) => {
    dir.copy(line[Math.min(i + 1, steps)]).sub(line[Math.max(i - 1, 0)]).normalize();
    if (i === 0) side.set(Math.abs(dir.y) > 0.9 ? 1 : 0, Math.abs(dir.y) > 0.9 ? 0 : 1, 0);
    side.addScaledVector(dir, -side.dot(dir)).normalize();
    up.crossVectors(dir, side);
    rings.push({ p, a: side.clone(), b: up.clone(), r: radius(i / steps) });
  });
  const last = rings[steps];
  rings.push({ ...last, p: last.p.clone().addScaledVector(dir, last.r * 0.6), r: last.r * 0.6 }, { ...last, p: last.p.clone().addScaledVector(dir, last.r * 0.9), r: 0.0005 });
  return sheet(
    sides,
    rings.length - 1,
    (u, v) => {
      const k = rings[Math.round(v * (rings.length - 1))];
      const c = Math.cos(u * Math.PI * 2) * k.r;
      const s = Math.sin(u * Math.PI * 2) * k.r;
      return [k.p.x + k.a.x * c + k.b.x * s, k.p.y + k.a.y * c + k.b.y * s, k.p.z + k.a.z * c + k.b.z * s];
    },
    true,
    true,
  );
}

const toward = new THREE.Quaternion();
const facing = new THREE.Euler();
/** Euler angles that turn `axis` to point along `n`. */
export function aim(n: THREE.Vector3, axis: V3 = [0, 0, 1]): V3 {
  facing.setFromQuaternion(toward.setFromUnitVectors(new THREE.Vector3(...axis), n.clone().normalize()));
  return [facing.x, facing.y, facing.z];
}

/** Cheap round bead for bumps used by the hundred. */
export const bead = (detail = 1) => new THREE.IcosahedronGeometry(1, detail);
