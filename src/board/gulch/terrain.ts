import * as THREE from 'three';
import { block, blend, carve, limb, type Sdf } from '../../render/sculpt';
import { toon } from '../../render/toon';
import type { Space } from '../types';
import { prop, smooth, type Kit } from './kit';
import { trackDistance } from './layout';

/*
 * The land itself: rolling sand with a worn trail pressed into it, and
 * banded sandstone weathered into ledges, spires and arches.
 */

// ------------------------------------------------------------------ noise

const LATTICE = 64;
const lattice = (() => {
  const v = new Float32Array(LATTICE * LATTICE * LATTICE);
  let h = 0x9e37;
  for (let i = 0; i < v.length; i++) {
    h = (Math.imul(h, 1664525) + 1013904223) >>> 0;
    v[i] = h / 4294967296;
  }
  return v;
})();
const M = LATTICE - 1;

/** Smooth 3D value noise in 0..1. */
export function noise(x: number, y: number, z: number): number {
  const [xi, yi, zi] = [Math.floor(x), Math.floor(y), Math.floor(z)];
  let [fx, fy, fz] = [x - xi, y - yi, z - zi];
  fx *= fx * (3 - 2 * fx);
  fy *= fy * (3 - 2 * fy);
  fz *= fz * (3 - 2 * fz);
  const at = (i: number, j: number, k: number) => lattice[((xi + i) & M) + LATTICE * (((yi + j) & M) + LATTICE * ((zi + k) & M))];
  const row = (j: number, k: number) => at(0, j, k) + (at(1, j, k) - at(0, j, k)) * fx;
  const a = row(0, 0) + (row(1, 0) - row(0, 0)) * fy;
  const b = row(0, 1) + (row(1, 1) - row(0, 1)) * fy;
  return a + (b - a) * fz;
}

/** 2D noise with finer octaves stacked on. */
function fbm(x: number, z: number, octaves: number, seed = 0): number {
  let sum = 0;
  let amp = 0.5;
  for (let i = 0; i < octaves; i++) {
    sum += noise(x, seed + i * 7.3, z) * amp;
    x *= 2.07;
    z *= 2.07;
    amp *= 0.5;
  }
  return sum / (1 - amp * 2);
}

// ------------------------------------------------------------------ where things run

type Path = [number, number][];
export type Zone = [x: number, z: number, r: number];

export const POND = { x: 35, z: 1.5, r: 3.1 };

/** Wagon tracks worn between the buildings. */
const ROADS: Path[] = [
  [[-19.6, -15.8], [-13.5, -15.4], [-13.2, -13.8]],
  [[10.4, -15.4], [15.2, -15.2], [21.8, -15]],
  [[-26.4, -15.6], [-26, -12.6], [-24.4, -11.6]],
  [[29.6, -4.4], [32.4, -5.6]],
];

function toSegment(x: number, z: number, a: readonly number[], b: readonly number[]): number {
  const dx = b[0] - a[0];
  const dz = b[1] - a[1];
  const u = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1)));
  return Math.hypot(x - a[0] - dx * u, z - a[1] - dz * u);
}

const toPaths = (x: number, z: number, paths: Path[]) => paths.reduce((best, p) => p.slice(1).reduce((d, b, i) => Math.min(d, toSegment(x, z, p[i], b)), best), Infinity);

export const roadDistance = (x: number, z: number): number => toPaths(x, z, ROADS);

/** Extent of the painted map and of the finely gridded ground. */
const HALF = 48;
const PX = 2048;
const CELL = 0.25;
const N = (HALF * 2) / CELL + 1;

/** Packed earth in front of the Main Street stores. */
const TOWN = { x: 0, z: -9.6, rx: 7.4, rz: 1.8 };

export class Terrain {
  readonly mesh: THREE.Mesh;
  private trail = new Float32Array(N * N);
  private road = new Float32Array(N * N);
  private rails = new Float32Array(N * N);
  private rise = new Float32Array(N * N);

  constructor(spaces: Space[], private zones: Zone[]) {
    const links: Path[] = [];
    for (const s of spaces) for (const n of s.next) links.push([[s.pos.x, s.pos.z], [spaces[n].pos.x, spaces[n].pos.z]]);
    for (let j = 0; j < N; j++) {
      for (let i = 0; i < N; i++) {
        const x = i * CELL - HALF;
        const z = j * CELL - HALF;
        this.trail[j * N + i] = toPaths(x, z, links);
        this.road[j * N + i] = Math.min(roadDistance(x, z), Math.max(0, Math.hypot((x - TOWN.x) / TOWN.rx, (z - TOWN.z) / TOWN.rz) - 1) * 8);
        this.rails[j * N + i] = trackDistance(x, z);
        this.rise[j * N + i] = this.relief(x, z, this.trail[j * N + i], this.road[j * N + i], this.rails[j * N + i]);
      }
    }
    this.mesh = this.build();
  }

  /** Ground height anywhere on the board. */
  height(x: number, z: number): number {
    return this.sample(this.rise, x, z);
  }

  /** Room to spare between a spot and the nearest trail, rails, road or building. */
  clearance(x: number, z: number): number {
    const paths = Math.min(this.sample(this.trail, x, z) - 1.75, this.sample(this.rails, x, z) - 1.5, this.sample(this.road, x, z) - 1.3);
    const pond = Math.hypot(x - POND.x, (z - POND.z) * 1.25) - POND.r - 0.6;
    return this.zones.reduce((d, [zx, zz, r]) => Math.min(d, Math.hypot(x - zx, z - zz) - r), Math.min(paths, pond));
  }

  private sample(f: Float32Array, x: number, z: number): number {
    const u = THREE.MathUtils.clamp((x + HALF) / CELL, 0, N - 1.001);
    const v = THREE.MathUtils.clamp((z + HALF) / CELL, 0, N - 1.001);
    const [i, j] = [Math.floor(u), Math.floor(v)];
    const [a, b] = [u - i, v - j];
    const o = j * N + i;
    return (f[o] * (1 - a) + f[o + 1] * a) * (1 - b) + (f[o + N] * (1 - a) + f[o + N + 1] * a) * b;
  }

  private relief(x: number, z: number, trail: number, road: number, rails: number): number {
    // Anything built or walked on stays level; dunes swell in the gaps between.
    let clear = Math.min(trail - 2.2, road - 1.8, rails - 2);
    for (const [zx, zz, r] of this.zones) clear = Math.min(clear, Math.hypot(x - zx, z - zz) - r);
    clear = Math.min(clear, Math.hypot(x - POND.x, z - POND.z) - POND.r - 1.5);
    const swell = smooth(clear, 0, 7);
    const dunes = (fbm(x * 0.09 + 3, z * 0.09, 3) - 0.28) * 4.2;
    let h = Math.max(0, dunes) * swell;
    // Sand shouldered aside by a hundred years of boots and wheels.
    const wobble = (noise(x * 0.9, 4, z * 0.9) - 0.5) * 0.5;
    const edge = trail + wobble;
    h += smooth(edge, 1.45, 2.05) * (1 - smooth(edge, 2.2, 3.4)) * smooth(rails, 1.2, 2.4) * (0.1 + 0.1 * noise(x * 1.7, 9, z * 1.7));
    const pond = Math.hypot(x - POND.x, (z - POND.z) * 1.25);
    h += smooth(pond, POND.r - 0.2, POND.r + 0.7) * (1 - smooth(pond, POND.r + 0.7, POND.r + 2)) * 0.14;
    h -= (1 - smooth(pond, POND.r - 1.4, POND.r + 0.3)) * 0.55;
    return h;
  }

  private build(): THREE.Mesh {
    // Grid lines are close together over the board and spread out past its edge.
    const line: number[] = [];
    for (let v = -48; v <= 48.01; v += 0.5) line.push(v);
    for (let v = 48, step = 1; v < 150; step *= 1.5) line.push((v += step));
    for (let v = -48, step = 1; v > -150; step *= 1.5) line.unshift((v -= step));
    const n = line.length;
    const pos = new Float32Array(n * n * 3);
    const nor = new Float32Array(n * n * 3);
    const uv = new Float32Array(n * n * 2);
    const v = new THREE.Vector3();
    for (let j = 0; j < n; j++) {
      for (let i = 0; i < n; i++) {
        const o = j * n + i;
        const [x, z] = [line[i], line[j]];
        const fade = 1 - smooth(Math.max(Math.abs(x), Math.abs(z)), 40, 46);
        pos.set([x, this.height(x, z) * fade, z], o * 3);
        v.set((this.height(x - 0.25, z) - this.height(x + 0.25, z)) * fade, 0.5, (this.height(x, z - 0.25) - this.height(x, z + 0.25)) * fade).normalize();
        nor.set([v.x, v.y, v.z], o * 3);
        uv.set([(x + HALF) / (HALF * 2), (HALF - z) / (HALF * 2)], o * 2);
      }
    }
    const index: number[] = [];
    for (let j = 0; j < n - 1; j++) {
      for (let i = 0; i < n - 1; i++) {
        const o = j * n + i;
        index.push(o, o + n, o + 1, o + 1, o + n, o + n + 1);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    geo.setIndex(index);
    const mesh = new THREE.Mesh(geo, toon(0xffffff, { finish: 'earth', map: this.paint() }));
    mesh.receiveShadow = true;
    return mesh;
  }

  /** Paints the ground pixel by pixel so every edge is ragged rather than ruled. */
  private paint(): THREE.CanvasTexture {
    const c = document.createElement('canvas');
    c.width = c.height = PX;
    const g = c.getContext('2d')!;
    const img = g.createImageData(PX, PX);
    const px = img.data;
    const rgb = (hex: number) => [(hex >> 16) & 255, (hex >> 8) & 255, hex & 255];
    const sand = rgb(0xdcae78);
    const gold = rgb(0xecca94);
    const rust = rgb(0xc07f56);
    const packed = rgb(0xc98f58);
    const rut = rgb(0x9c6238);
    const path = rgb(0x9a6446);
    const pathDark = rgb(0x6f4531);
    const pathDust = rgb(0xb88560);
    const gravel = rgb(0x8f7a70);
    const grass = rgb(0x8ea044);
    const mud = rgb(0x7a5234);
    let [r, gr, b] = [0, 0, 0];
    const mix = (to: number[], k: number) => {
      r += (to[0] - r) * k;
      gr += (to[1] - gr) * k;
      b += (to[2] - b) * k;
    };
    const unit = (HALF * 2) / PX;
    for (let j = 0; j < PX; j++) {
      const z = (j + 0.5) * unit - HALF;
      for (let i = 0; i < PX; i++) {
        const x = (i + 0.5) * unit - HALF;
        const n1 = noise(x * 0.13, 1, z * 0.13);
        const n2 = noise(x * 0.55, 20, z * 0.55);
        const n3 = noise(x * 2.6, 40, z * 2.6);
        const grit = noise(x * 9, 60, z * 9);
        [r, gr, b] = sand;
        mix(gold, smooth(n1 * 0.65 + n2 * 0.35, 0.4, 0.75) * 0.9);
        mix(rust, smooth(1 - n1 + (n2 - 0.5) * 0.5, 0.62, 0.95) * 0.75);
        // Wind ripples, broken into patches.
        const ripple = Math.sin(z * 5.2 + x * 1.3 + n2 * 7 + n1 * 9);
        mix(ripple > 0 ? gold : rust, Math.abs(ripple) * 0.14 * smooth(n2, 0.35, 0.7));
        const edge = (n3 - 0.5) * 0.7 + (grit - 0.5) * 0.3;
        const road = this.sample(this.road, x, z) + edge * 0.8;
        const onRoad = 1 - smooth(road, 0.75, 1.5);
        if (onRoad > 0) {
          mix(packed, onRoad * 0.85);
          mix(rut, Math.exp(-(((road - 0.52) / 0.13) ** 2)) * 0.5 * (0.4 + n3));
          mix(rut, smooth(n3 * 0.6 + n2 * 0.4, 0.6, 0.85) * onRoad * 0.35);
        }
        const trail = this.sample(this.trail, x, z) + edge * 0.5;
        if (trail < 3) {
          mix(rust, (1 - smooth(trail, 1.7, 2.9)) * 0.45);
          const on = 1 - smooth(trail, 1.45, 1.7);
          mix(path, on);
          mix(pathDark, on * smooth(trail, 0.95, 1.55) * 0.75);
          mix(pathDust, on * (1 - smooth(trail, 0, 0.75)) * (0.35 + n3 * 0.5));
          mix(pathDark, on * smooth(n2 * 0.5 + n3 * 0.5, 0.58, 0.85) * 0.4);
        }
        const rail = this.sample(this.rails, x, z) + edge * 0.7;
        if (rail < 2.2) mix(gravel, (1 - smooth(rail, 1.15, 1.8)) * (0.72 + grit * 0.28));
        const pond = Math.hypot(x - POND.x, (z - POND.z) * 1.25) + edge * 1.6;
        if (pond < POND.r + 4) {
          mix(grass, (1 - smooth(pond, POND.r + 0.8, POND.r + 3.6)) * (0.55 + n3 * 0.45));
          mix(mud, 1 - smooth(pond, POND.r - 0.2, POND.r + 0.9));
        }
        // Flecks of dark and pale grit.
        const fleck = 1 + (grit - 0.5) * 0.16 + (grit > 0.86 ? 0.12 : grit < 0.12 ? -0.16 : 0);
        const out = smooth(Math.max(Math.abs(x), Math.abs(z)), HALF - 7, HALF - 1);
        mix(sand, out);
        const k = fleck + (1 - fleck) * out;
        const o = (j * PX + i) * 4;
        px[o] = r * k;
        px[o + 1] = gr * k;
        px[o + 2] = b * k;
        px[o + 3] = 255;
      }
    }
    g.putImageData(img, 0, 0);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 8;
    return tex;
  }
}

// ------------------------------------------------------------------ sandstone

/** Colors of the beds, bottom to top, repeating. */
const BEDS = [0xa8432a, 0xc65c34, 0xdb8049, 0xb54e2e, 0xe6a566, 0xc9673b, 0x9c3c28, 0xd87545, 0xefbd80].map((h) => new THREE.Color(h));
const DUST = new THREE.Color(0xe8ae6c);
const DEEP = new THREE.Color(0x5a2030);
const bed = new THREE.Color();

/** Banded rock paint: wavering beds, dust on the ledges, dark creases. */
export function strata(size: number, dust = 0.75) {
  return (c: THREE.Color, x: number, y: number, z: number, up: number, open: number): void => {
    const v = y / size + (noise(x * 0.25, y * 0.1, z * 0.25) - 0.5) * 0.7 + 40;
    const i = Math.floor(v);
    const f = v - i;
    c.copy(BEDS[i % BEDS.length]).lerp(bed.copy(BEDS[(i + 1) % BEDS.length]), smooth(f, 0.78, 1));
    // Thin dark seam under each bed, and rain streaks down the faces.
    c.multiplyScalar(0.84 + 0.16 * smooth(f, 0, 0.14));
    c.multiplyScalar(0.88 + 0.24 * noise(x * 1.8, y * 0.22, z * 1.8));
    c.lerp(DUST, smooth(up, 0.5, 0.92) * dust);
    c.lerp(DEEP, (1 - open) * 0.6);
  };
}

/** Pushes a surface in and out in hard beds and soft beds, with vertical cracks. */
function weather(x: number, y: number, z: number, size: number, depth: number, seed: number): number {
  const v = y / size + (noise(x * 0.25, y * 0.1, z * 0.25) - 0.5) * 0.7 + 40;
  const f = v - Math.floor(v);
  const hard = noise(Math.floor(v) * 3.7, seed, 0.5);
  const ledge = (hard - 0.5) * 1.3 + smooth(f, 0, 0.2) * 0.35 - smooth(f, 0.86, 1) * 0.35;
  const crack = Math.abs(noise(x * 0.75 + seed, y * 0.07, z * 0.75) - 0.5);
  return (ledge - (1 - smooth(crack, 0, 0.09)) * 0.9 + (noise(x * 1.1, y * 0.9 + seed, z * 1.1) - 0.5) * 0.9) * depth;
}

/** Slender spire with a harder capstone balanced on top. */
export function hoodoo(k: Kit, r: number, h: number, seed: number): void {
  const bedH = h / 8;
  const sdf: Sdf = (x, y, z) => {
    const t = THREE.MathUtils.clamp(y / h, 0, 1);
    const [cx, cz] = [Math.sin(t * 2.6 + seed) * r * 0.22, Math.cos(t * 2.1 + seed) * r * 0.18];
    const neck = 1.12 - t * 0.55 + (1 - smooth(t, 0, 0.2)) * 0.45 - Math.exp(-(((t - 0.76) / 0.08) ** 2)) * 0.2 + smooth(t, 0.8, 0.87) * 0.42;
    const rho = Math.hypot(x - cx, (z - cz) * 1.1) * (1 + Math.sin(Math.atan2(z, x) * 3 + seed) * 0.07);
    const e = Math.max(rho - neck * r, y - h);
    return (e - weather(x * 1.6, y, z * 1.6, bedH, r * 0.11, seed)) * 0.55;
  };
  k.rock(sdf, { cell: Math.max(0.09, r * 0.085), min: [-r * 2.1, -0.3, -r * 2.1], max: [r * 2.1, h + r * 0.3, r * 2.1] }, strata(bedH));
}

/** Length of canyon wall running along x, facing +z. */
export function wall(k: Kit, len: number, h: number, seed: number): void {
  const bedH = h / 7;
  const sdf: Sdf = (x, y, z) => {
    const t = THREE.MathUtils.clamp(y / h, 0, 1);
    const face = 2.4 + Math.sin(x * 0.42 + seed) * 1.1 + Math.sin(x * 0.95 + seed * 2) * 0.5 - t * 1.6 + (1 - smooth(t, 0, 0.35)) ** 2 * 2.2;
    const step = smooth(noise(x * 0.16, seed, 3.3), 0.35, 0.65);
    const top = h * (0.72 + 0.28 * step) + noise(x * 0.4, seed, z * 0.4) * 0.8;
    const e = Math.max(z - face, -4 - z, y - top, Math.abs(x) - len / 2 + noise(seed, y * 0.3, z * 0.3) * 1.5);
    return (e - weather(x, y, z, bedH, h * 0.034, seed)) * 0.55;
  };
  k.rock(sdf, { cell: 0.32, min: [-len / 2 - 1, -0.4, -4.8], max: [len / 2 + 1, h * 1.12, 7] }, strata(bedH));
}

/** Natural arch, wide enough to ride under. */
export function rockArch(k: Kit): void {
  const span = blend(0.9, limb([-3.1, 0, 0], [-2.5, 4.2, 0], 1.35, 0.85), limb([2.9, 0, 0.2], [2.3, 4.3, 0], 1.1, 0.8), limb([-2.5, 4.2, 0], [0, 5.5, 0], 0.85, 0.72), limb([0, 5.5, 0], [2.3, 4.3, 0], 0.72, 0.8));
  k.rock((x, y, z) => (span(x, y, z) - weather(x * 1.4, y, z * 1.4, 0.85, 0.17, 5)) * 0.6, { cell: 0.14, min: [-5, -0.3, -2], max: [4.6, 7, 2] }, strata(0.85));
}

/** Weathered boulder about one unit across. */
export function boulder(k: Kit, seed: number): void {
  const body = blend(0.3, block([0, 0.3, 0], [0.55, 0.42, 0.45], 0.2), block([0.32, 0.12, 0.18], [0.35, 0.28, 0.32], 0.14));
  // Planes knocked off at fixed angles give it broken faces.
  const cuts = [0, 1, 2, 3, 4].map((i): Sdf => {
    const a = seed * 2.1 + i * 1.37;
    const [nx, ny, nz] = [Math.cos(a) * 0.8, 0.35 + 0.3 * Math.sin(a * 2.3), Math.sin(a) * 0.8];
    const l = Math.hypot(nx, ny, nz);
    return (x, y, z) => 0.5 + 0.09 * Math.sin(a * 3) - (x * nx + (y - 0.25) * ny + z * nz) / l;
  });
  const rock = carve(0.02, body, ...cuts);
  k.rock((x, y, z) => (rock(x, y, z) - (noise(x * 4 + seed, y * 4, z * 4) - 0.5) * 0.07) * 0.8, { cell: 0.075, min: [-0.8, -0.2, -0.75], max: [0.95, 0.95, 0.75] }, strata(0.3, 0.45), { finish: 'earth' });
}

export const sandstone = (key: string, build: (k: Kit) => void): THREE.Mesh => prop(`gulch:${key}`, build);
