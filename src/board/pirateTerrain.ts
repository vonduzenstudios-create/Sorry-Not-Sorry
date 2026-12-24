import * as THREE from 'three';
import { finishCode, SurfaceMaterial } from '../render/toon';
import type { Space } from './types';

/*
 * Pirate Cove's sculpted ground: one heightfield shared by the island mesh
 * and the water shader, so beaches, cliffs and the foam lines that lap at
 * them always agree. Everything is a pure function of the board layout and
 * a fixed seed, so every peer builds the same coastline.
 */

/** Water surface height at each tide. */
export const SEA_HIGH = -0.26;
export const SEA_LOW = -1.02;
/** Sea floor, far from any island. */
export const FLOOR = -2.7;
/** Height span stored in the water's depth map, measured up from the floor. */
export const SEA_RANGE = 3.3;

/** One island blob: an ellipse with a beach rim and an optional hill or cone. */
export interface Isle {
  x: number;
  z: number;
  rx: number;
  rz: number;
  /** Rotation of the ellipse (radians). */
  rot?: number;
  /** Height of the flat ground just behind the beach. */
  top?: number;
  /** Extra height of the hill in the middle. */
  hill?: number;
  /** How far (m) the hill takes to rise. */
  hillR?: number;
  /** Straight-sided volcano with a crater instead of a rounded hill. */
  cone?: boolean;
  /** Metres the ground takes to drop away at the edge; small makes a cliff. */
  cliff?: number;
  grass?: number;
}

/** Painted ground patches: plazas and dirt tracks. */
export interface Patch {
  ax: number;
  az: number;
  bx: number;
  bz: number;
  r: number;
  color: number;
  /** Paved with cobbles instead of trodden earth. */
  cobbles?: boolean;
}

export interface TerrainSpec {
  spaces: Space[];
  /** Space ids that sit on planks over the water instead of on land. */
  overWater: { has(id: number): boolean };
  /** Space ids on narrow sandbars. */
  bars: Set<number>;
  isles: Isle[];
  patches: Patch[];
  /** Dredged berths: the bottom drops to `y` within `r` metres. */
  berths: { x: number; z: number; r: number; y: number }[];
}

const MIN_X = -54;
const MIN_Z = -52;
const SIZE_X = 108;
const SIZE_Z = 90;
/** Metres per sample of the fine grid (texture); the mesh uses every other one. */
const STEP = 0.25;

function smooth(a: number, b: number, x: number): number {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

function hash(ix: number, iz: number): number {
  let h = (Math.imul(ix, 374761393) + Math.imul(iz, 668265263) + 0x5ea) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function valueNoise(x: number, z: number): number {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fz = z - iz;
  const sx = fx * fx * (3 - 2 * fx);
  const sz = fz * fz * (3 - 2 * fz);
  const a = hash(ix, iz);
  const b = hash(ix + 1, iz);
  const c = hash(ix, iz + 1);
  const d = hash(ix + 1, iz + 1);
  return a + (b - a) * sx + (c - a) * sz + (a - b - c + d) * sx * sz;
}

/** Smooth noise in -0.5..0.5. */
export function fbm(x: number, z: number): number {
  return valueNoise(x * 0.22, z * 0.22) * 0.65 + valueNoise(x * 0.7 + 31, z * 0.7 - 17) * 0.35 - 0.5;
}

interface Sample {
  h: number;
  /** Metres inland from the waterline (negative out at sea). */
  inland: number;
  /** Index of the isle that won, or -1 for the path strip. */
  owner: number;
  /** Metres to the middle of the nearest stretch of path. */
  path: number;
}

/** Builds the height function for a layout. */
export function heightField(spec: TerrainSpec): (x: number, z: number, out: Sample) => Sample {
  // ax, ay, az, bx, by, bz, sandbar?
  const edges: number[] = [];
  for (const s of spec.spaces) {
    for (const n of s.next) {
      if (spec.overWater.has(s.id) || spec.overWater.has(n)) continue;
      const t = spec.spaces[n];
      edges.push(...s.pos.toArray(), ...t.pos.toArray(), spec.bars.has(s.id) || spec.bars.has(n) ? 1 : 0);
    }
  }
  const isles = spec.isles.map((i) => ({ ...i, cos: Math.cos(i.rot ?? 0), sin: Math.sin(i.rot ?? 0), reach2: (Math.max(i.rx, i.rz) + 9) ** 2 }));

  return (x, z, out) => {
    const n = fbm(x, z);
    // The strip of land the path runs along.
    let near = Infinity;
    let sumY = 0;
    let sumW = 0;
    out.path = 99;
    out.h = FLOOR;
    out.inland = -9;
    out.owner = -1;
    for (let i = 0; i < edges.length; i += 7) {
      const ax = edges[i];
      const az = edges[i + 2];
      const bx = edges[i + 3];
      const bz = edges[i + 5];
      // Edges are short; anything 7 m outside their box can't matter.
      if (x < Math.min(ax, bx) - 7 || x > Math.max(ax, bx) + 7 || z < Math.min(az, bz) - 7 || z > Math.max(az, bz) + 7) continue;
      const dx = bx - ax;
      const dz = bz - az;
      const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)));
      const d = Math.hypot(ax + dx * t - x, az + dz * t - z);
      const y = edges[i + 1] + (edges[i + 4] - edges[i + 1]) * t;
      const bar = edges[i + 6];
      const w = 1 / (d * d + 0.05) ** 4;
      sumY += y * w;
      sumW += w;
      near = Math.min(near, d);
      // No noise right under the spaces, so they always sit on flat ground.
      const wide = bar ? 1.15 : 1.9;
      const e = d - wide + n * (bar ? 1.3 : 0.8) * smooth(wide - 0.7, wide + 0.5, d);
      out.h = Math.max(out.h, e < 0 ? y : y + (FLOOR - y) * smooth(0, (bar ? 2.7 : 3.3) + Math.max(0, y) * 0.5, e));
      if (bar) continue;
      out.path = Math.min(out.path, d);
      out.inland = Math.max(out.inland, 0.65 - e);
    }

    for (let k = 0; k < isles.length; k++) {
      const isle = isles[k];
      const ox = x - isle.x;
      const oz = z - isle.z;
      // Far from this isle it can't win the height or the beach test.
      if (ox * ox + oz * oz > isle.reach2) continue;
      const lx = ox * isle.cos - oz * isle.sin;
      const lz = ox * isle.sin + oz * isle.cos;
      const dist = Math.max(1e-4, Math.hypot(lx / isle.rx, lz / isle.rz));
      // Ellipse radius along this direction turns the distance into metres.
      const r = Math.hypot(lx, lz);
      const along = r > 1e-3 ? r / dist : Math.min(isle.rx, isle.rz);
      const m = (1 - dist) * along - n * 1.6;
      const top = isle.top ?? 0;
      let h: number;
      if (m >= 0) {
        const k2 = Math.max(0, (m - 1.4) / (isle.hillR ?? 4));
        if (isle.cone) {
          const c = Math.min(1, k2);
          h = top + (isle.hill ?? 0) * c;
          // Scoop a crater out of the summit.
          if (c > 0.86) h -= (c - 0.86) * (isle.hill ?? 0) * 1.6;
        } else {
          h = top + (isle.hill ?? 0) * smooth(0, 1, k2);
        }
      } else {
        h = top + (FLOOR - top) * smooth(0, isle.cliff ?? 3.4 + top * 0.6, -m);
      }
      if (h > out.h) {
        out.h = h;
        out.owner = k;
      }
      out.inland = Math.max(out.inland, m + 0.65 + top);
    }
    // The path always wins: hills are cut back and hollows filled to meet it.
    if (near < 2.9) out.h += (sumY / sumW - out.h) * (1 - smooth(1.35, 2.9, near));
    for (const b of spec.berths) {
      const d = Math.hypot(x - b.x, z - b.z);
      if (d < b.r && b.y < out.h) out.h += (b.y - out.h) * (1 - smooth(b.r * 0.62, b.r, d));
    }
    return out;
  };
}

export interface Terrain {
  mesh: THREE.Object3D;
  /** For the water: ground height in r, foam around floating things in g. */
  heightTex: THREE.DataTexture;
  bounds: THREE.Vector4;
  /** Moves the caustics and the wash on the beach. */
  clock: { value: number };
  /** Height of the sea right now. */
  sea: { value: number };
  /** Ground height lookup for placing props. */
  heightAt(x: number, z: number): number;
  /** Metres inland from the waterline at a point (negative at sea). */
  inlandAt(x: number, z: number): number;
  /** Metres to the middle of the path. */
  pathAt(x: number, z: number): number;
  /** Rings something standing in the water with foam. */
  addFoam(x: number, z: number, r: number): void;
}

const GROUND_PARS = /* glsl */ `
  uniform float time;
  uniform float sea;
  varying vec4 vF1;
  varying vec4 vF2;
  varying vec3 vGrass;
  varying vec3 vPatch;
  float groundRough;
  vec3 groundGlow;

  /** Web of bright lines that sunlight throws through ripples. */
  float caustic(vec2 p) {
    vec2 i = p;
    float c = 1.0;
    for (int n = 1; n < 4; n++) {
      float t = time * 0.55 * (1.0 - 2.2 / float(n + 2));
      i = p + vec2(cos(t - i.x) + sin(t + i.y), sin(t - i.y) + cos(t + i.x));
      c += 1.0 / length(vec2(p.x / (sin(i.x + t) * 90.0), p.y / (cos(i.y + t) * 90.0)));
    }
    c = 1.17 - pow(c / 3.0, 1.4);
    return clamp(pow(abs(c), 8.0), 0.0, 1.0);
  }
`;

const GROUND_COLOR = /* glsl */ `
  vec3 gp = vDetailPos;
  float coarse = vF2.z;

  sampleDetail(6.0);
  vec3 sandSlope = detailSlope;
  float sandTint = detailTint;
  float sandRough = detailRough;
  sampleDetail(5.0);
  vec3 grassSlope = detailSlope;
  float grassTint = detailTint;
  float grassRough = detailRough;
  sampleDetail(2.0);
  vec3 rockSlope = detailSlope;
  float rockTint = detailTint;
  float rockRough = detailRough;

  // Dry sand, combed into ripples by the wind.
  float comb = gp.x * 1.4 + gp.z * 5.2 + coarse * 9.0 + sin(gp.x * 0.7) * 1.3;
  vec3 col = mix(vec3(0.80, 0.56, 0.27), vec3(0.93, 0.73, 0.42), 0.5 + coarse) * mix(1.0, sandTint, 0.75);
  vec3 slope = sandSlope * 0.8 + vec3(0.05, 0.0, 0.16) * cos(comb) * 0.55;
  float rough = 0.93;
  float fine = sandRough;

  // Wet and dark where the waves reach, shining until it dries.
  float lap = 0.1 + 0.06 * sin(time * 0.8 + gp.x * 0.35 + gp.z * 0.25);
  float above = gp.y - sea;
  float wet = smoothstep(lap + 0.16, lap - 0.02, above + (sandTint - 1.0) * 0.08);
  col = mix(col, col * vec3(0.55, 0.52, 0.52), wet);
  slope = mix(slope, slope * 0.35, wet);
  // Sand that drowns at every high tide stays a damp, cooler shade.
  col = mix(col, col * vec3(0.80, 0.79, 0.82), smoothstep(-0.2, -0.42, gp.y) * (1.0 - wet));
  rough = mix(rough, 0.34, wet * smoothstep(-0.12, 0.02, above));

  // Trodden earth: the trail between spaces, tracks and plazas.
  float worn = smoothstep(-0.16, 0.2, vF2.y + (sandTint - 1.0) * 0.8);
  vec3 dirt = mix(vec3(0.50, 0.29, 0.14), vec3(0.66, 0.42, 0.22), 0.5 + coarse) * sandTint;

  // Grass creeps over the sand in a ragged fringe.
  float turf = smoothstep(-0.10, 0.14, vF1.x + (grassTint - 1.0) * 0.9);
  float lush = smoothstep(-0.3, 0.32, coarse + (grassTint - 1.0) * 0.35);
  vec3 grass = mix(vGrass * vec3(1.25, 1.12, 0.75), vGrass * vec3(0.62, 0.82, 0.62), lush) * mix(1.0, grassTint, 0.85);
  // The fringe throws a thin shade on the sand below it.
  col *= 1.0 - 0.35 * smoothstep(-0.5, 0.0, vF1.x) * (1.0 - turf) * (1.0 - wet);
  col = mix(col, grass, turf);
  slope = mix(slope, grassSlope, turf);
  rough = mix(rough, 0.86, turf);
  fine = mix(fine, grassRough, turf);
  float bare = worn * smoothstep(0.0, 0.5, vF1.x);
  col = mix(col, dirt, bare * 0.85);
  slope = mix(slope, sandSlope, bare);

  // Paving and yards.
  float yard = smoothstep(-0.12, 0.12, vF2.x + (rockTint - 1.0) * 0.5);
  float paved = vF2.w;
  vec3 yardCol = vPatch * mix(sandTint, rockTint * rockTint, paved);
  col = mix(col, yardCol, yard);
  slope = mix(slope, mix(sandSlope, rockSlope * 0.9, paved), yard);
  rough = mix(rough, mix(0.95, 0.72, paved), yard);

  // Cliffs: warped strata, darker in the cracks, mossy on the ledges.
  float cliff = smoothstep(-0.12, 0.12, vF1.z + (rockTint - 1.0) * 0.4);
  float layer = gp.y * 2.3 + coarse * 2.4 + sin(gp.x * 0.5) * 0.5;
  float strata = smoothstep(0.1, 0.5, abs(fract(layer) - 0.5) * 2.0);
  vec3 rock = mix(vec3(0.33, 0.24, 0.20), vec3(0.58, 0.46, 0.36), strata * 0.6 + 0.4 * fract(floor(layer) * 0.618));
  vec3 basalt = mix(vec3(0.085, 0.062, 0.075), vec3(0.21, 0.155, 0.16), strata);
  float volcano = vGrass.r < 0.001 ? 1.0 : 0.0;
  rock = mix(rock, basalt, volcano) * rockTint * rockTint;
  float moss = smoothstep(0.72, 0.92, normalize(vDetailNormal).y + (grassTint - 1.0) * 0.4) * (1.0 - volcano);
  rock = mix(rock, vec3(0.16, 0.30, 0.09) * grassTint, moss * 0.85);
  col = mix(col, rock, cliff);
  slope = mix(slope, rockSlope * 1.35, cliff);
  rough = mix(rough, 0.86, cliff);
  fine = mix(fine, rockRough, cliff);

  // Molten crater and the glowing cracks that run down from it.
  float crack = smoothstep(0.86, 0.70, rockTint) * smoothstep(-3.2, 0.2, vF1.w) * volcano;
  float melt = max(smoothstep(-0.1, 0.15, vF1.w), crack);
  float churn = 0.75 + 0.25 * sin(time * 1.1 + gp.x * 2.0 + coarse * 12.0);
  groundGlow = vec3(1.9, 0.26, 0.012) * melt * churn * mix(1.0, rockTint, 0.8);
  col = mix(col, vec3(0.25, 0.04, 0.02), melt);

  // Sunlight dancing on the bottom.
  float under = smoothstep(0.0, 0.25, -above);
  if (under > 0.0) {
    float web = caustic(mod(gp.xz * 1.35, 6.28318) - 250.0);
    col = mix(col, col * vec3(0.78, 0.95, 0.92), under);
    groundGlow += col * web * under * exp(above * 1.1) * 1.5;
  }

  detailSlope = slope;
  detailTint = 1.0;
  detailRough = fine;
  groundRough = rough;
  diffuseColor.rgb = col;
`;

/** Sand, turf, trails, paving, cliffs and lava, blended per pixel from the ground fields. */
class GroundMaterial extends SurfaceMaterial {
  readonly clock = { value: 0 };
  readonly sea = { value: SEA_LOW };

  override onBeforeCompile(shader: THREE.WebGLProgramParametersWithUniforms): void {
    super.onBeforeCompile(shader);
    shader.uniforms.time = this.clock;
    shader.uniforms.sea = this.sea;
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        attribute vec4 aF1;
        attribute vec4 aF2;
        attribute vec3 aGrass;
        attribute vec3 aPatch;
        varying vec4 vF1;
        varying vec4 vF2;
        varying vec3 vGrass;
        varying vec3 vPatch;`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vF1 = aF1;
        vF2 = aF2;
        vGrass = aGrass;
        vPatch = aPatch;`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace('void main() {', `${GROUND_PARS}\nvoid main() {`)
      .replace('sampleDetail(finish);', GROUND_COLOR)
      .replace('roughnessFactor + detailRough', 'groundRough + detailRough')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += groundGlow;');
  }

  // Its own program: sharing the stock one would paint every prop as ground.
  override customProgramCacheKey(): string {
    return 'pirate-ground';
  }
}

const TURF = 0x4d9a2c;

export function buildTerrain(spec: TerrainSpec): Terrain {
  const field = heightField(spec);
  const W = Math.round(SIZE_X / STEP) + 1;
  const D = Math.round(SIZE_Z / STEP) + 1;
  const heights = new Float32Array(W * D);
  const inland = new Float32Array(W * D);
  const path = new Float32Array(W * D);
  const owner = new Int8Array(W * D);
  const s: Sample = { h: 0, inland: 0, owner: -1, path: 0 };
  for (let j = 0; j < D; j++) {
    for (let i = 0; i < W; i++) {
      field(MIN_X + i * STEP, MIN_Z + j * STEP, s);
      const k = j * W + i;
      heights[k] = s.h;
      inland[k] = s.inland;
      owner[k] = s.owner;
      path[k] = s.path;
    }
  }

  const at = (i: number, j: number) => heights[Math.min(D - 1, Math.max(0, j)) * W + Math.min(W - 1, Math.max(0, i))];

  // Each vertex carries signed "distance to the next material" fields; the
  // shader blends across them per pixel with the surface detail, so borders
  // come out ragged and crisp at any zoom.
  const count = W * D;
  const pos = new Float32Array(count * 3);
  const f1 = new Float32Array(count * 4);
  const f2 = new Float32Array(count * 4);
  const grass = new Float32Array(count * 3);
  const patch = new Float32Array(count * 3);
  const col = new THREE.Color();
  for (let j = 0; j < D; j++) {
    for (let i = 0; i < W; i++) {
      const k = j * W + i;
      const x = MIN_X + i * STEP;
      const z = MIN_Z + j * STEP;
      const h = heights[k];
      const isle = owner[k] >= 0 ? spec.isles[owner[k]] : null;
      const slope = Math.hypot(at(i + 1, j) - at(i - 1, j), at(i, j + 1) - at(i, j - 1)) / (2 * STEP);
      const n = fbm(x * 2.3, z * 2.3);
      const inl = inland[k];
      // Gentle shores stay sand all the way down; only real cliffs show rock.
      let rock = slope - (h > 0.2 ? 0.85 : 1.35) - n * 0.3;
      if (isle?.cone) rock = Math.max(rock, h - (2.2 + n * 1.5));
      const lava = isle?.cone ? Math.min(h - (isle.hill ?? 0) * 0.78, 0.55 - slope) : -9;
      pos.set([x, h, z], k * 3);
      f1.set([Math.min(inl - (1.15 + n * 0.5), (h + 0.12) * 6), 0, rock, isle?.cone ? Math.max(lava, (h - (isle.hill ?? 0)) * 0.45) : lava], k * 4);
      // Plazas and tracks.
      let best = -9;
      let pc = 0;
      let paved = 0;
      for (const p of spec.patches) {
        const dx = p.bx - p.ax;
        const dz = p.bz - p.az;
        const len2 = dx * dx + dz * dz;
        const t = len2 > 0 ? Math.max(0, Math.min(1, ((x - p.ax) * dx + (z - p.az) * dz) / len2)) : 0;
        const v = p.r - Math.hypot(p.ax + dx * t - x, p.az + dz * t - z) + n * 0.4;
        if (v > best) {
          best = v;
          pc = p.color;
          paved = p.cobbles ? 1 : 0;
        }
      }
      f2.set([best, 0.55 - path[k] + n * 0.5, n, paved], k * 4);
      // Pure black marks the volcano for the shader.
      if (isle?.cone) grass.set([0, 0, 0], k * 3);
      else col.setHex(isle?.grass ?? TURF).toArray(grass, k * 3);
      col.setHex(pc).toArray(patch, k * 3);
    }
  }
  // Cut into tiles that share one set of vertices, so what's off screen is skipped.
  const attrs: Record<string, THREE.BufferAttribute> = {
    position: new THREE.BufferAttribute(pos, 3),
    aF1: new THREE.BufferAttribute(f1, 4),
    aF2: new THREE.BufferAttribute(f2, 4),
    aGrass: new THREE.BufferAttribute(grass, 3),
    aPatch: new THREE.BufferAttribute(patch, 3),
  };
  const normal = new Float32Array(count * 3);
  for (let j = 0; j < D; j++) {
    for (let i = 0; i < W; i++) {
      const [nx, nz] = [at(i - 1, j) - at(i + 1, j), at(i, j - 1) - at(i, j + 1)];
      const len = Math.hypot(nx, 2 * STEP, nz);
      normal.set([nx / len, (2 * STEP) / len, nz / len], (j * W + i) * 3);
    }
  }
  attrs.normal = new THREE.BufferAttribute(normal, 3);
  const mat = new GroundMaterial({ color: 0xffffff, finish: finishCode('earth') });
  const mesh = new THREE.Group();
  const TILE = 72;
  for (let tj = 0; tj < D - 1; tj += TILE) {
    for (let ti = 0; ti < W - 1; ti += TILE) {
      const index: number[] = [];
      let top = FLOOR;
      for (let j = tj; j < Math.min(D - 1, tj + TILE); j++) {
        for (let i = ti; i < Math.min(W - 1, ti + TILE); i++) {
          const a = j * W + i;
          const b = a + 1;
          const c = a + W;
          const d = c + 1;
          const high = Math.max(heights[a], heights[b], heights[c], heights[d]);
          if (high < FLOOR + 0.06) continue;
          top = Math.max(top, high);
          index.push(a, c, b, b, c, d);
        }
      }
      if (!index.length) continue;
      const geo = new THREE.BufferGeometry();
      for (const [name, attr] of Object.entries(attrs)) geo.setAttribute(name, attr);
      geo.setIndex(index);
      const half = (TILE * STEP) / 2;
      const mid = new THREE.Vector3(MIN_X + ti * STEP + half, (top + FLOOR) / 2, MIN_Z + tj * STEP + half);
      geo.boundingSphere = new THREE.Sphere(mid, Math.hypot(half, half, (top - FLOOR) / 2));
      const part = new THREE.Mesh(geo, mat);
      part.receiveShadow = true;
      // Flat beaches have nothing to throw a shadow on.
      part.castShadow = top > 0.5;
      mesh.add(part);
    }
  }

  const bytes = new Uint8Array(W * D * 2);
  for (let k = 0; k < W * D; k++) bytes[k * 2] = Math.round(Math.min(1, Math.max(0, (heights[k] - FLOOR) / SEA_RANGE)) * 255);
  const heightTex = new THREE.DataTexture(bytes, W, D, THREE.RGFormat, THREE.UnsignedByteType);
  heightTex.unpackAlignment = 1;
  heightTex.magFilter = heightTex.minFilter = THREE.LinearFilter;
  heightTex.needsUpdate = true;
  const addFoam = (x: number, z: number, r: number) => {
    const reach = r + 0.5;
    for (let j = Math.max(0, Math.floor((z - reach - MIN_Z) / STEP)); j <= Math.min(D - 1, (z + reach - MIN_Z) / STEP); j++) {
      for (let i = Math.max(0, Math.floor((x - reach - MIN_X) / STEP)); i <= Math.min(W - 1, (x + reach - MIN_X) / STEP); i++) {
        const d = Math.hypot(MIN_X + i * STEP - x, MIN_Z + j * STEP - z);
        const k = (j * W + i) * 2 + 1;
        bytes[k] = Math.max(bytes[k], 255 * Math.min(1, Math.max(0, 1 - (d - r) / 0.5)));
      }
    }
    heightTex.needsUpdate = true;
  };

  const heightAt = (x: number, z: number) => {
    const fi = (x - MIN_X) / STEP;
    const fj = (z - MIN_Z) / STEP;
    const i = Math.floor(fi);
    const j = Math.floor(fj);
    const tx = fi - i;
    const tz = fj - j;
    return (at(i, j) * (1 - tx) + at(i + 1, j) * tx) * (1 - tz) + (at(i, j + 1) * (1 - tx) + at(i + 1, j + 1) * tx) * tz;
  };
  const probe: Sample = { h: 0, inland: 0, owner: -1, path: 0 };
  const inlandAt = (x: number, z: number) => field(x, z, probe).inland;
  const pathAt = (x: number, z: number) => field(x, z, probe).path;
  return { mesh, heightTex, clock: mat.clock, sea: mat.sea, inlandAt, pathAt, addFoam, bounds: new THREE.Vector4(MIN_X - STEP / 2, MIN_Z - STEP / 2, W * STEP, D * STEP), heightAt };
}
