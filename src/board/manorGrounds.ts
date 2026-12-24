import * as THREE from 'three';
import { Model } from '../render/model';
import { bevelBox } from '../render/refine';
import { ball, blend, ellipsoid, limb, sculpt, type Sdf, type V3 } from '../render/sculpt';
import { SurfaceMaterial } from '../render/toon';
import { seeded } from './decor';
import { clock, fuse, jitter, kitMesh, many, once, plain, Scraps, SwayMaterial, Tone, V, type Rand, type Spot } from './manorKit';

/*
 * The grounds of Hollow Hill: terrain with its cobbled lane, the lake, the
 * creeping mist, and everything that grows there.
 */

export const LAKE = { x: 36.5, z: -3, rx: 6.6, rz: 10.5 };
/** The house itself; no soil or grass in here. */
const HOUSE = { x: 27.3, z: 16.8 };
const SIZE = 150;

export interface LightPool {
  x: number;
  z: number;
  r: number;
  k: number;
}

/** What the ground is made of at any point, and how high it lies. */
export class Grounds {
  readonly mask: THREE.DataTexture;

  constructor(readonly segs: [number, number, number, number][], pools: LightPool[]) {
    // r: distance to the lane, g: bare earth, b: gravel court, a: lamplight.
    const N = 640;
    const data = new Uint8Array(N * N * 4);
    for (let j = 0; j < N; j++) {
      for (let i = 0; i < N; i++) {
        const x = ((i + 0.5) / N - 0.5) * SIZE;
        const z = ((j + 0.5) / N - 0.5) * SIZE;
        const o = (j * N + i) * 4;
        data[o] = Math.min(255, (this.lane(x, z) / 8) * 255);
        data[o + 1] = Math.min(255, this.earth(x, z) * 255);
        data[o + 2] = Math.min(255, gravel(x, z) * 255);
        let lit = 0;
        for (const p of pools) {
          const d = Math.hypot(x - p.x, z - p.z) / p.r;
          if (d < 1) lit += p.k * (1 - d * d) ** 2;
        }
        data[o + 3] = Math.min(255, lit * 160);
      }
    }
    this.mask = new THREE.DataTexture(data, N, N, THREE.RGBAFormat);
    this.mask.magFilter = this.mask.minFilter = THREE.LinearFilter;
    this.mask.needsUpdate = true;
  }

  /** Distance to the middle of the nearest path. */
  lane(x: number, z: number): number {
    let best = Infinity;
    for (const [ax, az, bx, bz] of this.segs) {
      const dx = bx - ax;
      const dz = bz - az;
      const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
      best = Math.min(best, (x - ax - dx * t) ** 2 + (z - az - dz * t) ** 2);
    }
    return Math.sqrt(best);
  }

  private earth(x: number, z: number): number {
    const wob = lump(x * 0.6, z * 0.6) * 0.25;
    const zone = (cx: number, cz: number, rx: number, rz: number) => 1 - smooth(0.75, 1.1, Math.hypot((x - cx) / rx, (z - cz) / rz) + wob);
    const d = Math.hypot((x - LAKE.x) / LAKE.rx, (z - LAKE.z) / LAKE.rz);
    return Math.max(zone(-3, -22.5, 19, 5) * 0.72, zone(-34, 11, 6, 5.5), 1 - smooth(1.04, 1.24, d + wob * 0.3));
  }

  height(x: number, z: number): number {
    const lane = this.lane(x, z);
    const off = smooth(1.55, 2.2, lane) * 0.09 + smooth(2, 7, lane) * (0.16 + lump(x * 0.22, z * 0.22) * 0.32);
    const indoors = Math.max(Math.abs(x) - HOUSE.x, Math.abs(z) - HOUSE.z);
    const house = smooth(0, 2, indoors);
    const far = Math.hypot(x / 1.3, z + 2);
    const hills = smooth(35, 62, far) * smooth(8, 20, Math.abs(x - 4) + Math.max(0, z + 20)) * (7 + lump(x * 0.05, z * 0.05) * 6);
    const d = Math.hypot((x - LAKE.x) / LAKE.rx, (z - LAKE.z) / LAKE.rz);
    const lake = 1 - smooth(0.72, 1.16, d);
    return off * house * (1 - lake) + hills - lake * 0.95 - (indoors < 0 ? 0.25 : 0.02);
  }

  terrain(): THREE.Mesh {
    const n = 230;
    const geo = new THREE.PlaneGeometry(SIZE, SIZE, n, n).rotateX(-Math.PI / 2);
    const pos = geo.getAttribute('position');
    for (let i = 0; i < pos.count; i++) pos.setY(i, this.height(pos.getX(i), pos.getZ(i)));
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, new GroundMaterial(this.mask));
    mesh.receiveShadow = true;
    return mesh;
  }
}

function smooth(a: number, b: number, x: number): number {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

/** Rolling -1..1 noise from a few sines: smooth, cheap and the same for everyone. */
export function lump(x: number, z: number): number {
  return (Math.sin(x * 1.7 + Math.sin(z * 1.3) * 1.4) + Math.sin(z * 2.1 + Math.sin(x * 0.9 + 2) * 1.7) + Math.sin((x + z) * 1.1 + 4)) / 3;
}

function gravel(x: number, z: number): number {
  return 1 - smooth(0.88, 1.02, Math.hypot(x / 6.4, (z - 21.4) / 4) + lump(x, z) * 0.05);
}

class GroundMaterial extends SurfaceMaterial {
  constructor(private maskTex: THREE.Texture) {
    super({ color: 0xffffff, roughness: 0.95 });
  }

  override onBeforeCompile(shader: THREE.WebGLProgramParametersWithUniforms): void {
    super.onBeforeCompile(shader);
    const c = (hex: number) => ({ value: new THREE.Color(hex) });
    Object.assign(shader.uniforms, {
      uMask: { value: this.maskTex },
      uTime: clock,
      cGrass: c(0x426b34),
      cGrass2: c(0x6f8436),
      cEarth: c(0x6a4c38),
      cStone: c(0x9f97a6),
      cStone2: c(0x74708c),
      cGravel: c(0xa8957c),
      cLamp: c(0xff9a3c),
    });
    let f = shader.fragmentShader;
    f = f.replace(
      '#include <common>',
      /* glsl */ `#include <common>
      uniform sampler2D uMask;
      uniform float uTime;
      uniform vec3 cGrass, cGrass2, cEarth, cStone, cStone2, cGravel, cLamp;
      float gRough = 0.95;
      float gLamp = 0.0;
      vec2 hash2(vec2 p) {
        p = vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)));
        return fract(sin(p) * 43758.5453);
      }
      // Nearest stone: xy = offset from its middle, z = distance to its edge, w = its own random value.
      vec4 stones(vec2 p) {
        vec2 i = floor(p), g = p - i;
        float d1 = 9.0, d2 = 9.0;
        vec2 off = vec2(0.0), id = vec2(0.0);
        for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
          vec2 c = vec2(x, y);
          vec2 o = c + 0.5 + (hash2(i + c) - 0.5) * 0.72 - g;
          float d = dot(o, o);
          if (d < d1) { d2 = d1; d1 = d; off = -o; id = i + c; }
          else if (d < d2) d2 = d;
        }
        return vec4(off, sqrt(d2) - sqrt(d1), hash2(id + 7.0).x);
      }`,
    );
    f = f.replace(
      'sampleDetail(finish);',
      /* glsl */ `
      vec2 gp = vDetailPos.xz;
      vec4 gm = texture2D(uMask, gp / ${SIZE.toFixed(1)} + 0.5);
      float broadN = texture(detailMap, vec3(gp * 0.021, 9.0)).b;
      float fineN = texture(detailMap, vec3(gp * 0.11, 6.0)).b;
      sampleDetail(6.0);
      vec3 sEarth = detailSlope; float tEarth = detailTint;
      sampleDetail(5.0);
      vec3 ground = mix(cGrass, cGrass2, smoothstep(0.42, 0.62, broadN));
      ground *= 0.72 + 0.6 * fineN;
      float earth = smoothstep(0.35, 0.65, gm.g + (fineN - 0.5) * 0.9);
      ground = mix(ground, cEarth * (0.7 + 0.6 * fineN), earth);
      vec3 slope = mix(detailSlope, sEarth, earth);
      float tint = mix(detailTint, tEarth, earth);
      // Raked gravel in the hedge garden.
      float court = smoothstep(0.4, 0.6, gm.b + (fineN - 0.5) * 0.3);
      if (court > 0.0) {
        vec4 s = stones(gp * 5.5);
        ground = mix(ground, cGravel * (0.72 + 0.5 * s.w), court);
        slope = mix(slope, vec3(s.x, 0.0, s.y) * 0.7, court);
        tint = mix(tint, 0.6 + 0.45 * smoothstep(0.0, 0.3, s.z), court);
      }
      // The lane: worn cobbles, moss creeping in from the edges.
      float laneD = gm.r * 8.0 + (fineN - 0.5) * 0.7;
      float lane = 1.0 - smoothstep(1.42, 1.62, laneD);
      if (lane > 0.0) {
        vec4 s = stones(gp * 1.75 + (broadN - 0.5) * 0.6);
        float body = smoothstep(0.03, 0.13, s.z);
        vec3 stone = mix(cStone, cStone2, s.w) * (0.82 + 0.4 * fract(s.w * 7.3));
        stone *= 0.85 + 0.3 * fineN;
        float mossy = smoothstep(0.8, 1.6, laneD) * smoothstep(0.45, 0.6, broadN * 0.5 + fineN * 0.5) * 0.8;
        vec3 joint = mix(cEarth * 0.42, cGrass * 0.65, 0.55);
        vec3 paved = mix(joint, mix(stone, cGrass, mossy), body);
        ground = mix(ground, paved, lane);
        vec3 dome = vec3(s.x, 0.0, s.y) * mix(0.25, 1.7, 1.0 - smoothstep(0.05, 0.26, s.z)) * body;
        slope = mix(slope, dome + sEarth * 0.35, lane);
        tint = mix(tint, mix(tEarth, 1.0, 0.5), lane);
        gRough = mix(0.95, mix(0.5, 0.75, fract(s.w * 3.7)), lane * body);
      }
      detailSlope = slope;
      detailTint = tint;
      gLamp = gm.a * 1.6;
      diffuseColor.rgb = ground;
      `,
    );
    f = f.replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = gRough;');
    f = f.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * cLamp * gLamp * (1.0 + 0.05 * sin(uTime * 9.0 + vDetailPos.x));');
    shader.fragmentShader = f;
  }

  override customProgramCacheKey(): string {
    return 'manor-ground';
  }
}

// ------------------------------------------------------------------ water

/** Dark, slow water with a broken moon lying in it. */
export function waterMaterial(color = 0x0d3a4c, scale = 1): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({ color, roughness: 0.3, metalness: 0.1, transparent: true, opacity: 0.9 });
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = clock;
    shader.uniforms.uScale = { value: scale };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWorld;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        /* glsl */ `#include <common>
        uniform float uTime, uScale;
        varying vec3 vWorld;
        vec2 swell(vec2 p) {
          vec2 g = vec2(0.0);
          float a = 1.0, f = 1.0;
          for (int i = 0; i < 5; i++) {
            float an = float(i) * 2.4 + 0.6;
            vec2 d = vec2(cos(an), sin(an));
            g += d * cos(dot(p, d) * f * 1.9 + uTime * (0.7 + 0.25 * float(i)) + sin(p.y * f * 0.7 + p.x * 0.4)) * a;
            a *= 0.72; f *= 1.75;
          }
          return g;
        }`,
      )
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nvec2 sw = swell(vWorld.xz * uScale);\nvec3 wN = normalize(vec3(sw.x * 0.035, 1.0, sw.y * 0.035));\nnormal = normalize((viewMatrix * vec4(wN, 0.0)).xyz);')
      .replace(
        '#include <opaque_fragment>',
        /* glsl */ `
        {
          vec3 eye = normalize(vWorld - cameraPosition);
          vec3 r = reflect(eye, wN);
          float m = dot(r, normalize(vec3(-0.12, 0.74, -0.66)));
          outgoingLight += vec3(1.0, 0.93, 0.76) * (smoothstep(0.9965, 0.999, m) * 0.7 + pow(max(m, 0.0), 60.0) * 0.16);
          outgoingLight += diffuseColor.rgb * 0.35 * (0.5 + 0.5 * sw.x * 0.4);
        }
        #include <opaque_fragment>`,
      );
  };
  mat.customProgramCacheKey = () => 'manor-water';
  return mat;
}

// ------------------------------------------------------------------ mist

/** Three thin sheets of drifting mist that thin out over the lane. */
export function mist(mask: THREE.Texture): THREE.Group {
  const g = new THREE.Group();
  const N = 128;
  const data = new Uint8Array(N * N * 4);
  const rand = seeded(99);
  const waves = Array.from({ length: 26 }, () => {
    const f = 1 + Math.floor(rand() * 7);
    const h = Math.round((rand() - 0.5) * 2 * 7);
    return [f, h, rand() * 6.28, 1 / Math.hypot(f, h) ** 0.9];
  });
  for (let j = 0; j < N; j++) {
    for (let i = 0; i < N; i++) {
      let s = 0;
      for (const [f, h, p, a] of waves) s += Math.sin(((i * f + j * h) / N) * Math.PI * 2 + p) * a;
      data.fill(Math.max(0, Math.min(255, 128 + s * 42)), (j * N + i) * 4, (j * N + i) * 4 + 4);
    }
  }
  const noise = new THREE.DataTexture(data, N, N);
  noise.wrapS = noise.wrapT = THREE.RepeatWrapping;
  noise.magFilter = noise.minFilter = THREE.LinearFilter;
  noise.needsUpdate = true;
  for (let i = 0; i < 3; i++) {
    const mat = new THREE.ShaderMaterial({
      uniforms: { uTime: clock, uMask: { value: mask }, uNoise: { value: noise }, uLayer: { value: i } },
      vertexShader: 'varying vec3 vW; void main() { vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: /* glsl */ `
        uniform float uTime, uLayer;
        uniform sampler2D uMask, uNoise;
        varying vec3 vW;
        void main() {
          vec2 p = vW.xz;
          vec4 m = texture2D(uMask, p / ${SIZE.toFixed(1)} + 0.5);
          float n = texture2D(uNoise, p * 0.021 + vec2(uTime * 0.006, uLayer * 0.37)).r;
          n = n * 0.6 + 0.4 * texture2D(uNoise, p * 0.049 - vec2(uTime * 0.009, uTime * 0.004 + uLayer * 0.21)).r;
          float open = smoothstep(0.16, 0.6, m.r);
          float a = smoothstep(0.42, 0.78, n) * mix(0.1, 1.0, open) * (0.2 - uLayer * 0.035);
          a *= 1.0 - smoothstep(45.0, 62.0, length(p));
          a *= smoothstep(-0.2, 1.6, max(abs(p.x) - 27.0, abs(p.y) - 16.5)); // none indoors
          vec3 col = mix(vec3(0.26, 0.36, 0.62), vec3(0.75, 0.42, 0.2), clamp(m.a * 1.6, 0.0, 0.8));
          gl_FragColor = vec4(col, a);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
      transparent: true,
      depthWrite: false,
    });
    const sheet = new THREE.Mesh(new THREE.PlaneGeometry(130, 130).rotateX(-Math.PI / 2), mat);
    sheet.position.y = 0.34 + i * 0.3;
    sheet.renderOrder = 3 + i;
    g.add(sheet);
  }
  return g;
}

// ------------------------------------------------------------------ growing things

let swayLeaf: SwayMaterial | null = null;
let swayGrass: SwayMaterial | null = null;
export const leafMaterial = () => (swayLeaf ??= new SwayMaterial(0.006));
const grassMaterial = () => (swayGrass ??= new SwayMaterial(0.09));

/** A sprig of curved blades, shaded like the lawn it grows from. */
function tuftGeo(seed: number, blades: number, h: number, spread: number): THREE.BufferGeometry {
  return once(`manor:tuft:${seed}:${blades}:${h}`, () => {
    const r = seeded(seed);
    const s = new Scraps('plain', { roughness: 0.85 });
    const up = V(0, 1, 0);
    for (let i = 0; i < blades; i++) {
      const a = r() * 6.28;
      const lean = V(Math.cos(a), 0, Math.sin(a));
      const side = V(-Math.sin(a), 0, Math.cos(a)).multiplyScalar(0.032 + r() * 0.018);
      const root = V((r() - 0.5) * spread, -0.05, (r() - 0.5) * spread);
      const H = h * (0.6 + r() * 0.6);
      const mid = root.clone().addScaledVector(lean, H * 0.16).add(V(0, H * 0.6, 0));
      const tip = root.clone().addScaledVector(lean, H * 0.55).add(V(0, H, 0));
      const n = up.clone().addScaledVector(lean, 0.3).normalize();
      s.quad(root.clone().sub(side), root.clone().add(side), mid.clone().addScaledVector(side, 0.8), mid.clone().addScaledVector(side, -0.8), 0x9c9c9c, n);
      s.quad(mid.clone().addScaledVector(side, -0.8), mid.clone().addScaledVector(side, 0.8), tip, tip, 0xffffff, n);
    }
    return s.geometry();
  });
}

/** Grass over the lawns and fallen leaves everywhere, thickest under the trees. */
export function lawn(gr: Grounds, rand: Rand, trees: [number, number][], keepOff: (x: number, z: number) => boolean): THREE.Group {
  const g = new THREE.Group();
  const sets: Spot[][] = [[], [], []];
  const tints = [0x557f35, 0x6d8a36, 0x44703a, 0x8a8a3e];
  for (let i = 0; i < 15000; i++) {
    const x = (rand() * 2 - 1) * 44;
    const z = -34 + rand() * 62;
    const lane = gr.lane(x, z);
    if (lane < 1.55 || gravel(x, z) > 0.3 || keepOff(x, z)) continue;
    // Tall along the lane's edge and in clumps, sparse on open lawn.
    const clump = lump(x * 0.5, z * 0.5);
    if (lane > 2.3 && clump < rand() * 1.4 - 0.7) continue;
    sets[i % 3].push({ x, y: gr.height(x, z), z, ry: rand() * 6.28, s: 0.75 + rand() * 0.6 + Math.max(0, clump) * 0.35, color: jitter(tints[Math.floor(rand() * 4)], rand, 0.15) });
  }
  sets.forEach((spots, i) => g.add(many(tuftGeo(i + 1, 7, 0.34, 0.34), spots, { material: grassMaterial(), cast: false })));

  const leaf = once('manor:fallen', () => {
    const s = new Scraps('plain', { roughness: 0.7 });
    const n = V(0, 1, 0.1).normalize();
    s.quad(V(-0.05, 0.02, 0.13), V(0.075, 0.035, 0), V(0.0, 0.015, -0.13), V(-0.08, 0.04, 0), 0xffffff, n);
    return s.geometry();
  });
  const reds = [0xc9541a, 0xe08a26, 0x9c2f26, 0xb87a2c, 0x7d3a2a];
  const fallen: Spot[] = [];
  for (let i = 0; i < 4200; i++) {
    let x = (rand() * 2 - 1) * 40;
    let z = -30 + rand() * 54;
    if (i % 5) {
      const t = trees[Math.floor(rand() * trees.length)];
      const a = rand() * 6.28;
      const r = Math.sqrt(rand()) * 4.4;
      x = t[0] + Math.cos(a) * r;
      z = t[1] + Math.sin(a) * r;
    }
    if (keepOff(x, z)) continue;
    fallen.push({ x, y: gr.height(x, z) + 0.02, z, ry: rand() * 6.28, tilt: (rand() - 0.5) * 0.5, s: 0.7 + rand() * 0.8, color: jitter(reds[Math.floor(rand() * 5)], rand, 0.2) });
  }
  g.add(many(leaf, fallen, { material: leafMaterial(), cast: false }));
  return g;
}

/** Rough kerb stones shouldering the lane. */
export function kerbs(gr: Grounds, rand: Rand): THREE.InstancedMesh {
  const spots: Spot[] = [];
  for (const [ax, az, bx, bz] of gr.segs) {
    const len = Math.hypot(bx - ax, bz - az);
    const dir = { x: (bx - ax) / len, z: (bz - az) / len };
    for (const side of [-1, 1]) {
      for (let d = rand() * 0.4; d < len; d += 0.42 + rand() * 0.3) {
        const x = ax + dir.x * d - dir.z * side * 1.58;
        const z = az + dir.z * d + dir.x * side * 1.58;
        if (gr.lane(x, z) < 1.5 || rand() < 0.13 || Math.abs(z) < HOUSE.z + 0.4) continue;
        spots.push({ x, y: 0.02 + rand() * 0.04, z, ry: Math.atan2(dir.x, dir.z) + (rand() - 0.5) * 0.4, tilt: (rand() - 0.5) * 0.2, s: 0.75 + rand() * 0.45, color: jitter([0xd6cfe0, 0xb4aec4, 0xc2bca8][Math.floor(rand() * 3)], rand, 0.16) });
      }
    }
  }
  const stone = once('manor:kerb', () => new Model().add(bevelBox(0.26, 0.26, 0.44, 0.09, 2), Tone.stone, { finish: 'stone' }).geometry());
  return many(stone, spots);
}

export interface TreeKind {
  wood: THREE.BufferGeometry;
  leaves: THREE.BufferGeometry | null;
}

/**
 * An old, wind-bent tree: roots gripping the ground, a twisting trunk, and
 * boughs that fork into real twigs. About 5 units tall.
 */
export function treeKind(seed: number, leafy: boolean, girth = 1): TreeKind {
  const tips: THREE.Vector3[] = [];
  const wood = once(`manor:tree:${seed}:${girth}`, () => {
    const r = seeded(seed * 7919);
    const m = new Model();
    const forms: Sdf[] = [];
    // Trunk: a wandering spine.
    const spine: V3[] = [[0, -0.2, 0]];
    let a = r() * 6.28;
    for (let i = 1; i <= 5; i++) {
      a += (r() - 0.3) * 1.8;
      const k = 0.06 + i * 0.035;
      const p = spine[i - 1];
      spine.push([p[0] + Math.cos(a) * k * 1.6, i * 0.52, p[2] + Math.sin(a) * k * 1.6]);
    }
    const rad = (i: number) => girth * (0.37 - i * 0.042);
    for (let i = 0; i < 5; i++) forms.push(limb(spine[i], spine[i + 1], rad(i), rad(i + 1)));
    for (let i = 0; i < 6; i++) {
      const b = (i / 6) * 6.28 + r() * 0.6;
      const L = girth * (0.75 + r() * 0.45);
      forms.push(limb([Math.cos(b) * 0.12, 0.34, Math.sin(b) * 0.12], [Math.cos(b) * L, -0.08, Math.sin(b) * L], 0.17 * girth, 0.05));
    }
    const boughs = 6;
    const twigs: [V3, V3, number][] = [];
    for (let i = 0; i < boughs; i++) {
      const root = spine[i < 2 ? 3 : i < 4 ? 4 : 5];
      const b = (i / boughs) * 6.28 * 1.7 + r() * 0.8;
      const L = 0.95 + r() * 0.5;
      const elbow: V3 = [root[0] + Math.cos(b) * L * 0.62, root[1] + 0.28 + r() * 0.3, root[2] + Math.sin(b) * L * 0.62];
      const b2 = b + (r() - 0.5) * 1.3;
      const end: V3 = [elbow[0] + Math.cos(b2) * L * 0.62, elbow[1] + 0.35 + r() * 0.55, elbow[2] + Math.sin(b2) * L * 0.62];
      forms.push(limb(root, elbow, 0.16 * girth, 0.11 * girth), limb(elbow, end, 0.11 * girth, 0.05));
      tips.push(V(...end));
      for (let j = 0; j < 4; j++) {
        const from = j < 2 ? end : elbow;
        const c = b2 + (j - 1.5) * 0.9 + (r() - 0.5) * 0.6;
        const l = 0.5 + r() * 0.45;
        const to: V3 = [from[0] + Math.cos(c) * l, from[1] + 0.2 + r() * 0.5, from[2] + Math.sin(c) * l];
        twigs.push([from, to, 0.04]);
        const kink: V3 = [to[0] + Math.cos(c + 0.9) * 0.32, to[1] + 0.24, to[2] + Math.sin(c + 0.9) * 0.32];
        twigs.push([to, kink, 0.02], [to, [to[0] + Math.cos(c - 0.8) * 0.34, to[1] + 0.1, to[2] + Math.sin(c - 0.8) * 0.34], 0.02]);
      }
    }
    // A knot-hole just big enough for an owl.
    const moss = new THREE.Color(Tone.moss);
    const body = blend(0.16, ...forms);
    m.sculpt(body, Tone.bark, {
      cell: 0.075, min: [-2.2, -0.12, -2.2], max: [2.2, 5, 2.2], finish: 'wood',
      paint: (c, x, y, z) => void c.lerp(moss, 0.75 * Math.max(0, 1 - y / 1.1) * (0.5 + 0.5 * Math.sin(x * 9 + z * 7))),
    });
    for (const [p, q, w] of twigs) {
      const d = V(...q).sub(V(...p));
      const len = d.length();
      const e = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d.normalize()));
      m.add(new THREE.CylinderGeometry(w * 0.45, w, len, 5, 1, true), Tone.bark, { at: [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (p[2] + q[2]) / 2], rot: [e.x, e.y, e.z], finish: 'wood' });
    }
    const geo = m.geometry();
    geo.userData.tips = tips;
    return geo;
  });
  if (!leafy) return { wood, leaves: null };
  const leaves = once(`manor:crown:${seed}`, () => {
    const r = seeded(seed * 104729);
    const s = new Scraps('foliage', { roughness: 0.72 });
    const crown = V(0, 2.6, 0);
    const puffs = (wood.userData.tips as THREE.Vector3[]).flatMap((t) => [t.clone().add(V(0, 0.25, 0)), t.clone().multiplyScalar(0.72).add(V((r() - 0.5) * 0.7, 1.35, (r() - 0.5) * 0.7))]);
    for (const p of puffs) {
      const R = 0.62 + r() * 0.24;
      for (let i = 0; i < 210; i++) {
        const u = V(r() - 0.5, r() - 0.5, r() - 0.5).normalize();
        const at = p.clone().add(u.clone().multiply(V(R, R * 0.72, R)).multiplyScalar(0.62 + r() * 0.45));
        const out = u.clone().multiplyScalar(0.8).add(at.clone().sub(crown).normalize()).normalize();
        const shade = 0.42 + 0.58 * smooth(-0.8, 0.7, u.y + r() * 0.5 - 0.25);
        const v = Math.round(255 * shade);
        s.leaf(at, out, 0.24 + r() * 0.1, (v << 16) | (Math.round(v * (0.86 + r() * 0.14)) << 8) | Math.round(v * 0.8), r);
      }
    }
    return s.geometry();
  });
  return { wood, leaves };
}

/** Scatters leaves over the surface of a sculpted shape. */
function leafCoat(s: Scraps, geo: THREE.BufferGeometry, n: number, size: number, colors: number[], rand: Rand): void {
  const pos = geo.getAttribute('position');
  const nor = geo.getAttribute('normal');
  for (let i = 0; i < n; i++) {
    const v = Math.floor(rand() * pos.count);
    const out = V(nor.getX(v), nor.getY(v), nor.getZ(v));
    const p = V(pos.getX(v), pos.getY(v), pos.getZ(v)).addScaledVector(out, (rand() - 0.3) * size * 0.5);
    s.leaf(p, out, size * (0.75 + rand() * 0.5), jitter(colors[Math.floor(rand() * colors.length)], rand, 0.2), rand);
  }
}

const HEDGES = [0x2f7040, 0x3d8248, 0x256038, 0x4f8a3c];

/** Clipped hedge along x, dense with real leaves and a little overgrown on top. */
export function hedge(len: number, h = 1.5, w = 0.95): THREE.Mesh {
  const mesh = kitMesh(`hedge:${len}:${h}:${w}`, () => {
    const r = seeded(Math.round(len * 100 + h * 10));
    const s = new Scraps('foliage', { roughness: 0.7 });
    const m = new Model().add(bevelBox(len, h, w, 0.16, 3), 0x1c4229, { at: [0, h / 2, 0], finish: 'foliage' });
    const faces: [number, () => [THREE.Vector3, THREE.Vector3]][] = [
      [len * w * 1.5, () => [V((r() - 0.5) * len, h + r() * r() * 0.16, (r() - 0.5) * w), V(0, 1, 0)]],
      [len * h, () => [V((r() - 0.5) * len, r() * h, w / 2), V(0, 0.15, 1)]],
      [len * h * 0.5, () => [V((r() - 0.5) * len, r() * h, -w / 2), V(0, 0.15, -1)]],
      [w * h, () => [V(len / 2, r() * h, (r() - 0.5) * w), V(1, 0.15, 0)]],
      [w * h, () => [V(-len / 2, r() * h, (r() - 0.5) * w), V(-1, 0.15, 0)]],
    ];
    for (const [area, pick] of faces) {
      for (let i = 0; i < area * 85; i++) {
        const [p, n] = pick();
        const deep = 0.55 + 0.45 * Math.min(1, p.y / h + 0.1);
        const c = new THREE.Color(HEDGES[Math.floor(r() * 4)]).multiplyScalar(deep * (0.8 + r() * 0.45));
        s.leaf(p, n.normalize(), 0.15 + r() * 0.06, c.getHex(), r);
      }
    }
    return fuse(m, s);
  });
  (mesh.material as THREE.Material).side = THREE.DoubleSide;
  return mesh;
}

/** Clipped shapes for the garden: a spiral, a stack of balls, and a moth on a stem. */
export function topiary(kind: 'spiral' | 'balls' | 'cat'): THREE.Mesh {
  const mesh = kitMesh(`topiary:${kind}`, () => {
    const r = seeded(kind.length * 31);
    const form: Sdf =
      kind === 'spiral'
        ? (x, y, z) => {
            const k = Math.min(1, Math.max(0, (y - 0.5) / 2.3));
            const twist = Math.sin(Math.atan2(z, x) + y * 5.2) * 0.16 * (1 - k * 0.6);
            return (Math.max(Math.hypot(x, z) - (0.72 * (1 - k) + 0.07) + twist * -1, y - 2.8, 0.5 - y)) * 0.6;
          }
        : kind === 'balls'
          ? blend(0.05, ball(0, 0.95, 0, 0.55), ball(0, 1.75, 0, 0.4), ball(0, 2.32, 0, 0.27))
          : blend(0.16, ellipsoid([0, 0.95, 0], [0.42, 0.6, 0.48]), ball(0, 1.75, 0.12, 0.36), limb([-0.2, 1.95, 0.1], [-0.27, 2.26, 0.08], 0.13, 0.03), limb([0.2, 1.95, 0.1], [0.27, 2.26, 0.08], 0.13, 0.03), limb([0, 0.55, -0.4], [0.55, 0.9, -0.55], 0.11, 0.09), limb([0.55, 0.9, -0.55], [0.6, 1.5, -0.45], 0.09, 0.07));
    const geo = sculpt(form, { cell: 0.07, min: [-0.95, 0.3, -0.95], max: [0.95, 2.9, 0.95] });
    const s = new Scraps('foliage', { roughness: 0.7 });
    leafCoat(s, geo, 1500, 0.14, HEDGES, r);
    const m = new Model().add(geo, 0x1c4229, { finish: 'foliage' });
    m.add(new THREE.CylinderGeometry(0.42, 0.3, 0.46, 20), 0x9a5236, { at: [0, 0.23, 0], finish: 'plaster' });
    m.add(new THREE.TorusGeometry(0.42, 0.055, 10, 28), 0xb0633f, { at: [0, 0.46, 0], rot: [Math.PI / 2, 0, 0], finish: 'plaster' });
    if (kind === 'cat') m.pair(new THREE.SphereGeometry(0.06, 14, 10), 0xffd040, { at: [0.14, 1.82, 0.44], glow: 1.4 });
    return fuse(m, s);
  });
  (mesh.material as THREE.Material).side = THREE.DoubleSide;
  return mesh;
}

/** Low thorny bush. */
export function bushGeo(seed: number): THREE.BufferGeometry {
  return once(`manor:bush:${seed}`, () => {
    const r = seeded(seed + 500);
    const lumps = Array.from({ length: 5 }, (_, i): Sdf => ball(Math.cos(i * 1.26) * 0.36, 0.22 + r() * 0.2, Math.sin(i * 1.26) * 0.34, 0.3 + r() * 0.12));
    const geo = sculpt(blend(0.1, ...lumps, ball(0, 0.45, 0, 0.34)), { cell: 0.1, min: [-0.9, -0.1, -0.9], max: [0.9, 1, 0.9] });
    const s = new Scraps('foliage', { roughness: 0.7 });
    leafCoat(s, geo, 420, 0.19, [0x3b6f3a, 0x5a7a34, 0x2c5a3c], r);
    return fuse(new Model().add(geo, 0x1d3d26, { finish: 'foliage' }), s);
  });
}

/** Weathered boulder with a mossy crown. */
export function rockGeo(seed: number): THREE.BufferGeometry {
  return once(`manor:rock:${seed}`, () => {
    const r = seeded(seed + 900);
    const cuts = Array.from({ length: 9 }, () => ({ n: V(r() - 0.5, r() - 0.3, r() - 0.5).normalize(), d: 0.3 + r() * 0.16 }));
    const moss = new THREE.Color(Tone.moss);
    const form: Sdf = (x, y, z) => {
      let d = Math.hypot(x, y * 1.2, z) - 0.55;
      for (const c of cuts) d = Math.max(d, x * c.n.x + y * c.n.y + z * c.n.z - c.d);
      return d - 0.03;
    };
    return new Model().sculpt(form, Tone.stone, { cell: 0.06, min: [-0.65, -0.55, -0.65], max: [0.65, 0.6, 0.65], finish: 'stone', paint: (c, x, y, z) => void c.lerp(moss, 0.7 * smooth(0.12, 0.38, y + lump(x * 5, z * 5) * 0.1)) }).geometry();
  });
}

/** Cattails for the lake shore. */
export function reedGeo(): THREE.BufferGeometry {
  return once('manor:reeds', () => {
    const r = seeded(77);
    const s = new Scraps('plain', { roughness: 0.8 });
    const m = new Model();
    for (let i = 0; i < 9; i++) {
      const [x, z] = [(r() - 0.5) * 0.7, (r() - 0.5) * 0.7];
      const h = 1 + r() * 0.7;
      const a = r() * 6.28;
      const side = V(Math.cos(a), 0, Math.sin(a)).multiplyScalar(0.035);
      const top = V(x + Math.sin(a) * 0.35, h * 0.95, z + Math.cos(a) * 0.35);
      s.quad(V(x, -0.2, z).sub(side), V(x, -0.2, z).add(side), top, top, 0x6d8b45, V(0, 0.8, 0.6));
      if (i % 2) continue;
      m.add(new THREE.CylinderGeometry(0.012, 0.018, h + 0.2, 5), 0x7f8a4c, { at: [x, h / 2 - 0.1, z] });
      m.add(new THREE.CapsuleGeometry(0.05, 0.22, 4, 10), 0x6b3d22, { at: [x, h, z], finish: 'fur' });
    }
    return fuse(m, s);
  });
}

/** Glowing toadstool: gilled cap with pale spots. */
export function toadstoolGeo(color: number): THREE.BufferGeometry {
  return once(`manor:shroom:${color}`, () => {
    const m = new Model();
    const cap = (R: number, x: number, y: number, z: number, tilt: number) => {
      const pts = [[0, 0.62], [0.35, 0.56], [0.68, 0.38], [0.92, 0.12], [1, -0.05], [0.9, -0.06], [0.2, 0.08]].map(([a, b]) => new THREE.Vector2(a * R, b * R));
      const geo = new THREE.LatheGeometry(new THREE.SplineCurve(pts).getPoints(8).reverse(), 16);
      m.add(geo, color, { at: [x, y, z], rot: [tilt, 0, tilt * 0.7], roughness: 0.3, glow: 0.45, paint: (c, px, py, pz) => void (py < R * 0.1 && Math.hypot(px, pz) < R * 0.9 && c.setHex(0xfff0d0)) });
      for (let i = 0; i < 7; i++) {
        const a = i * 2.4;
        const d = 0.25 + (i % 3) * 0.24;
        m.add(plain(new THREE.SphereGeometry(R * 0.1, 7, 5)), 0xfff4dc, { at: [x + Math.cos(a) * d * R, y + R * (0.61 - d * d * 0.55), z + Math.sin(a) * d * R], scale: [1, 0.5, 1], glow: 0.5 });
      }
      m.add(plain(new THREE.CylinderGeometry(R * 0.2, R * 0.32, y + 0.05, 12)), Tone.bone, { at: [x, y / 2, z], glow: 0.15 });
    };
    cap(0.24, 0, 0.32, 0, 0.08);
    cap(0.14, 0.24, 0.19, 0.1, -0.2);
    cap(0.1, -0.15, 0.14, 0.19, 0.25);
    return m.geometry();
  });
}
