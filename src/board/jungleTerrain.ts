import * as THREE from 'three';
import { Model } from '../render/model';
import type { Sdf } from '../render/sculpt';
import { seeded } from './decor';
import { FallsMaterial, GroundMaterial, WaterMaterial } from './jungleSurfaces';
import type { Space } from './types';

/*
 * The lie of the land at the Jade Temple: rolling jungle floor with a river
 * cut into it, the plunge pool, the waterfall and the northern cliffs.
 * `Land` answers "how high is the ground here, and what is it?" for everything
 * that gets planted on top.
 */

export type Path = [number, number][];

export const FALLS_X = -19;
/** Foot of the falls. */
const FALLS_Z = -21.6;
export const CLIFF_TOP = 9;
export const WATER_Y = -0.38;
const SPAN = 112;

/** From the falls, round the front of the temple, back through the jungle and out to the south-west. */
const RIVER: Path = [
  [-19, -22.4], [-19, -16], [-17.6, -10], [-13.6, -4.6], [-7, -1.9], [1, -1.1], [9, -1.6], [15.6, -1.6], [20.2, 0.2], [21.4, 4.2],
  [18.2, 7.6], [11, 8.4], [3, 8.4], [-5, 8.8], [-13, 11], [-22, 12.4], [-32, 16], [-52, 22],
];
export const riverCurve = new THREE.CatmullRomCurve3(RIVER.map(([x, z]) => new THREE.Vector3(x, 0, z)), false, 'centripetal');
const RIVER_LEN = riverCurve.getLength();
const RIVER_N = 320;
const riverPts = riverCurve.getSpacedPoints(RIVER_N);

/** Where along the river (0..1) a spot is closest. */
export function riverAt(x: number, z: number): number {
  let best = Infinity;
  let at = 0;
  riverPts.forEach((p, i) => {
    const d = (p.x - x) ** 2 + (p.z - z) ** 2;
    if (d < best) [best, at] = [d, i];
  });
  return at / RIVER_N;
}

const clamp01 = (n: number) => Math.max(0, Math.min(1, n));
export const smooth = (a: number, b: number, x: number): number => {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};

/** Half-width of the river `d` units below the falls: a wide plunge pool, then a stream that breathes. */
function halfWidth(d: number): number {
  const stream = 1.85 + Math.sin(d * 0.42) * 0.2;
  const k = (d - 2.4) / 4.3;
  const pool = Math.abs(k) < 1 ? 4.4 * Math.sqrt(1 - k * k) : 0;
  const h = Math.max(0.9 - Math.abs(pool - stream), 0) / 0.9;
  return Math.max(pool, stream) + h * h * 0.22;
}

function segDist(x: number, z: number, ax: number, az: number, bx: number, bz: number): number {
  const dx = bx - ax;
  const dz = bz - az;
  const u = clamp01(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1));
  return Math.hypot(x - ax - dx * u, z - az - dz * u);
}

/** Distance outside the river's edge; negative in the water. */
export function shore(x: number, z: number): number {
  let best = Infinity;
  let at = 0;
  for (let i = 0; i <= RIVER_N; i++) {
    const p = riverPts[i];
    const d = (p.x - x) ** 2 + (p.z - z) ** 2;
    if (d < best) {
      best = d;
      at = i;
    }
  }
  return Math.sqrt(best) - halfWidth((at / RIVER_N) * RIVER_LEN);
}

/** Signed distance (roughly) to the edge of the flagstone terrace in front of the temple. */
export function pavedDist(x: number, z: number): number {
  const main = segDist(x, z, -7.6, -5.6, 8.6, -5.7) - 1.75;
  const camp = segDist(x, z, -1.2, 15.8, -1.2, 13.6) - 1.7;
  return Math.min(main, camp);
}

/** Smooth 2D value noise, 0..1. */
export function noise2(x: number, z: number): number {
  const h = (i: number, j: number) => {
    let n = Math.imul(i, 374761393) ^ Math.imul(j, 668265263);
    n = Math.imul(n ^ (n >>> 13), 1274126177);
    return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
  };
  const i = Math.floor(x);
  const j = Math.floor(z);
  const fx = (x - i) ** 2 * (3 - 2 * (x - i));
  const fz = (z - j) ** 2 * (3 - 2 * (z - j));
  const a = h(i, j) + (h(i + 1, j) - h(i, j)) * fx;
  const b = h(i, j + 1) + (h(i + 1, j + 1) - h(i, j + 1)) * fx;
  return a + (b - a) * fz;
}

/** Where the cliff's foot runs: a bay behind the falls, buttresses either side, ragged beyond. */
export function cliffLine(x: number): number {
  const d = Math.abs(x - FALLS_X);
  const bay = FALLS_Z - 1.8;
  const arms = FALLS_Z + 0.2 + Math.sin(x * 0.9) * 0.5;
  const far = -26.4 + Math.sin(x * 0.31 + 1) * 1.3 + Math.sin(x * 0.83) * 0.6;
  return THREE.MathUtils.lerp(THREE.MathUtils.lerp(bay, arms, smooth(2.6, 4.6, d)), far, smooth(6.5, 11, d));
}

export interface Shade {
  x: number;
  z: number;
  r: number;
  /** 0..1, how dark it gets at the middle. */
  k: number;
}

export class Land {
  private links: [number, number, number, number][] = [];

  constructor(readonly spaces: Space[]) {
    // Trails are trodden only where the path runs along the ground.
    for (const s of spaces) for (const n of s.next) {
      const to = spaces[n];
      if (Math.max(s.pos.y, to.pos.y) < 0.8) this.links.push([s.pos.x, s.pos.z, to.pos.x, to.pos.z]);
    }
  }

  /** Distance to the middle of the trail. */
  trail(x: number, z: number): number {
    let best = Infinity;
    for (const l of this.links) best = Math.min(best, segDist(x, z, ...l));
    return best;
  }

  height(x: number, z: number): number {
    const s = shore(x, z);
    if (s < 0) return -0.38 - 0.72 * smooth(0, -1.5, s) - (noise2(x * 1.3, z * 1.3) - 0.5) * 0.16;
    const calm = Math.min(smooth(1.7, 4.6, this.trail(x, z)), smooth(0.2, 2.4, pavedDist(x, z)), smooth(3, 5, Math.hypot(x + 7.5, z - 13.6)), smooth(0.5, 3, Math.max(Math.abs(x) - 8.8, z + 7.6, -21.5 - z)));
    const roll = (noise2(x * 0.22 + 9, z * 0.22) - 0.35) * 0.75 + (noise2(x * 0.7, z * 0.7 + 5) - 0.5) * 0.22;
    const r = Math.hypot(x, z);
    const hills = smooth(27, 48, r) * (1.2 + noise2(x * 0.09, z * 0.09 + 3) * 2.4) * smooth(SPAN / 2, SPAN / 2 - 8, Math.max(Math.abs(x), Math.abs(z)));
    const land = calm * Math.max(-0.12, roll) + hills;
    // Banks slope down to the waterline.
    const bank = smooth(0, 1.25, s);
    return land * smooth(0, 3, s) - 0.38 * (1 - bank);
  }

  /** The ground mesh, with every layer and all the soft baked shade in one texture. */
  ground(shades: Shade[]): THREE.Group {
    const n = 384;
    const data = new Uint8Array(n * n * 4);
    const byte = (v: number) => Math.round(clamp01(v) * 255);
    for (let j = 0; j < n; j++) {
      for (let i = 0; i < n; i++) {
        const x = ((i + 0.5) / n - 0.5) * SPAN;
        const z = ((j + 0.5) / n - 0.5) * SPAN;
        const o = (j * n + i) * 4;
        data[o] = byte(1 - (this.trail(x, z) - 0.55) / 1.9);
        data[o + 1] = byte(0.5 - pavedDist(x, z) / 1.2);
        data[o + 2] = byte(1 - shore(x, z) / 1.5);
        data[o + 3] = 255;
      }
    }
    for (const s of shades) {
      const px = (v: number) => (v / SPAN + 0.5) * n;
      const r = (s.r / SPAN) * n;
      for (let j = Math.max(0, Math.floor(px(s.z) - r)); j <= Math.min(n - 1, px(s.z) + r); j++) {
        for (let i = Math.max(0, Math.floor(px(s.x) - r)); i <= Math.min(n - 1, px(s.x) + r); i++) {
          const d = Math.hypot(i + 0.5 - px(s.x), j + 0.5 - px(s.z)) / r;
          const o = (j * n + i) * 4 + 3;
          data[o] = Math.round(data[o] * (1 - s.k * smooth(1, 0.25, d)));
        }
      }
    }
    const splat = new THREE.DataTexture(data, n, n, THREE.RGBAFormat);
    splat.magFilter = THREE.LinearFilter;
    splat.minFilter = THREE.LinearMipmapLinearFilter;
    splat.generateMipmaps = true;
    splat.needsUpdate = true;

    const seg = 250;
    const geo = new THREE.PlaneGeometry(SPAN, SPAN, seg, seg);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.getAttribute('position');
    for (let i = 0; i < pos.count; i++) pos.setY(i, this.height(pos.getX(i), pos.getZ(i)));
    geo.computeVertexNormals();
    const mat = new GroundMaterial(splat, SPAN);
    const land = new THREE.Mesh(geo, mat);
    land.receiveShadow = true;
    const beyond = new THREE.Mesh(new THREE.RingGeometry(SPAN / 2 - 4, 210, 64, 1), mat);
    beyond.rotation.x = -Math.PI / 2;
    beyond.position.y = -0.12;
    const g = new THREE.Group();
    g.name = 'ground';
    g.add(land, beyond);
    return g;
  }

  /** The river and its plunge pool as one ribbon. `rocks` stand in the current and stir up foam. */
  river(rocks: [number, number, number][]): THREE.Mesh {
    const rows = 420;
    const cols = 32;
    const pos: number[] = [];
    const uv: number[] = [];
    const depth: number[] = [];
    const foam: number[] = [];
    const idx: number[] = [];
    for (let i = 0; i <= rows; i++) {
      // Closer together near the falls, where the pool curves.
      const u = (i / rows) ** 1.25;
      const d = u * RIVER_LEN;
      const p = riverCurve.getPointAt(u);
      const t = riverCurve.getTangentAt(u);
      const w = halfWidth(d) + 0.9;
      for (let j = 0; j <= cols; j++) {
        const off = (j / cols - 0.5) * 2 * w;
        const x = p.x - t.z * off;
        const z = p.z + t.x * off;
        pos.push(x, WATER_Y, z);
        uv.push(off, d);
        depth.push(WATER_Y - this.height(x, z));
        let f = smooth(3.4, 0.6, Math.hypot((x - FALLS_X) * 0.8, z - FALLS_Z)) * 1.1;
        for (const [rx, rz, r] of rocks) f = Math.max(f, smooth(r + 0.55, r, Math.hypot(x - rx, z - rz)) * 0.75);
        foam.push(f);
        if (i < rows && j < cols) {
          const a = i * (cols + 1) + j;
          idx.push(a, a + 1, a + cols + 1, a + 1, a + cols + 2, a + cols + 1);
        }
      }
    }
    const mesh = new THREE.Mesh(waterGeometry(pos, uv, idx, { depth, foam }), new WaterMaterial({ shallow: 0x35b79c, deep: 0x07564f, flow: 1.5, churn: 0 }));
    mesh.receiveShadow = true;
    mesh.renderOrder = 1;
    return mesh;
  }
}

function waterGeometry(pos: number[], uv: number[], idx: number[], extra: Record<string, number[]>): THREE.BufferGeometry {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  for (const [k, v] of Object.entries(extra)) geo.setAttribute(k, new THREE.Float32BufferAttribute(v, 1));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  // Wind every sheet so its normals face the light.
  if (geo.getAttribute('normal').getY(0) < 0) {
    geo.setIndex([...idx].reverse());
    geo.computeVertexNormals();
  }
  return geo;
}

/** Still water in a basin, `w` by `d`. */
export function basinWater(w: number, d: number): THREE.Mesh {
  const geo = new THREE.PlaneGeometry(w, d, 10, 8);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.getAttribute('position');
  const depth: number[] = [];
  const foam: number[] = [];
  const uv: number[] = [];
  for (let i = 0; i < pos.count; i++) {
    uv.push(pos.getX(i), pos.getZ(i));
    depth.push(0.45);
    foam.push(smooth(0.75, 0.1, Math.hypot(pos.getX(i) * 0.7, pos.getZ(i) + d / 2 - 0.1)) * 0.9);
  }
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setAttribute('depth', new THREE.Float32BufferAttribute(depth, 1));
  geo.setAttribute('foam', new THREE.Float32BufferAttribute(foam, 1));
  const m = new THREE.Mesh(geo, new WaterMaterial({ shallow: 0x3fd0ae, deep: 0x0d7f70, flow: 0.45, churn: 0 }));
  m.receiveShadow = true;
  m.renderOrder = 1;
  return m;
}

/**
 * A curtain of falling water that follows `profile` ([y, z] from the lip
 * down). Foam builds after each drop in `splash` (0..1 per profile point).
 */
export function curtain(w: number, profile: [y: number, z: number, splash: number][], bulge = 0.12, tint?: number): THREE.Mesh {
  const cols = 14;
  const pos: number[] = [];
  const uv: number[] = [];
  const foam: number[] = [];
  const rim: number[] = [];
  const idx: number[] = [];
  let run = 0;
  profile.forEach(([y, z, splash], i) => {
    if (i) run += Math.hypot(y - profile[i - 1][0], z - profile[i - 1][1]);
    for (let j = 0; j <= cols; j++) {
      const k = (j / cols) * 2 - 1;
      // The curtain fans out a touch and ripples into strands on the way down.
      const spread = 1 + 0.12 * (i / profile.length);
      const x = (k * w * spread) / 2;
      pos.push(x, y, z + (1 - k * k) * bulge + Math.sin(k * 9 + 1) * bulge * 0.4 * Math.min(1, i / 4));
      uv.push(x, run);
      foam.push(splash);
      rim.push(1 - Math.abs(k));
      if (i < profile.length - 1 && j < cols) {
        const a = i * (cols + 1) + j;
        idx.push(a, a + cols + 1, a + 1, a + 1, a + cols + 1, a + cols + 2);
      }
    }
  });
  const m = new THREE.Mesh(waterGeometry(pos, uv, idx, { foam, rim }), new FallsMaterial(tint));
  m.receiveShadow = true;
  m.renderOrder = 2;
  return m;
}

/** The big waterfall, from the stream on the plateau to the plunge pool. */
export function waterfall(): THREE.Group {
  const g = new THREE.Group();
  const profile: [number, number, number][] = [];
  for (let i = 0; i <= 6; i++) profile.push([CLIFF_TOP + 0.15 - i * 0.02, FALLS_Z - 7.4 + i * 0.72, 0.1]);
  const drop = CLIFF_TOP - WATER_Y;
  for (let i = 1; i <= 26; i++) {
    const k = i / 26;
    profile.push([CLIFF_TOP - drop * k ** 1.35, FALLS_Z - 3 + 2.6 * Math.sqrt(k), smooth(0.45, 1, k) * 0.9]);
  }
  const main = curtain(4.2, profile, 0.35);
  main.position.x = FALLS_X;
  g.add(main);
  // Thin side falls splitting off round the buttresses.
  for (const [x, w, top, z] of [[FALLS_X - 3.7, 0.8, 6.2, FALLS_Z + 0.3], [FALLS_X + 3.5, 0.6, 5, FALLS_Z + 0.5]] as const) {
    const p: [number, number, number][] = [];
    for (let i = 0; i <= 16; i++) p.push([top - (top + 0.3) * (i / 16) ** 1.4, z - 0.9 + 1.5 * Math.sqrt(i / 16), smooth(0.6, 1, i / 16) * 0.9]);
    const c = curtain(w, p, 0.08);
    c.position.x = x;
    g.add(c);
  }
  return g;
}

/** The northern cliffs: strata, cracks and ledges sculpted in one piece. */
export function cliffs(): Model {
  const noise3 = (x: number, y: number, z: number) => noise2(x + z * 0.71, y * 1.13 - z * 0.37);
  const face = (x: number, y: number) => {
    const slab = Math.floor(y / 1.7 + noise2(x * 0.35, 3) * 0.8);
    const f = y / 1.7 + noise2(x * 0.35, 3) * 0.8 - slab;
    // Each stratum juts out at its top edge, and breaks into upright columns.
    const ledge = slab * -0.34 + smooth(0.0, 0.8, f) * 0.3;
    const col = noise2(x * 0.62 + slab * 3.7, slab * 1.9);
    const crack = Math.max(0, 0.16 - Math.abs(((x * 0.42 + slab * 0.37 + col * 0.35) % 1 + 1) % 1 - 0.5)) * 3.2;
    return cliffLine(x) + ledge + (col - 0.5) * 1.5 - crack;
  };
  const top = (x: number, z: number) => CLIFF_TOP + (noise2(x * 0.2, z * 0.2) - 0.5) * 1.6 * smooth(2.4, 6, Math.abs(x - FALLS_X)) - 0.75 * smooth(2.6, 1.7, Math.abs(x - FALLS_X));
  const sdf: Sdf = (x, y, z) => {
    const wall = (z - face(x, y)) * 0.55 - (noise3(x * 1.9, y * 1.9, z * 1.9) - 0.5) * 0.22;
    const roof = (y - top(x, z)) * 0.8;
    const h = Math.max(0.5 - Math.abs(wall - roof), 0) / 0.5;
    return Math.max(wall, roof) + h * h * 0.125;
  };
  const low = new THREE.Color(0x5a5348);
  const pale = new THREE.Color(0xb9a886);
  return new Model().sculpt(sdf, 0x8b7f6a, {
    cell: 0.3,
    min: [-48, -0.9, -33],
    max: [44, CLIFF_TOP + 1.4, -19.6],
    finish: 'stone',
    paint: (c, x, y) => {
      const band = noise2(y * 1.3 + noise2(x * 0.3, 1) * 1.5, 7);
      c.lerp(band > 0.5 ? pale : low, Math.abs(band - 0.5) * 1.3);
    },
  });
}

/** Flagstones: positions, sizes and turns for the paved terraces. */
export function flagstones(): { x: number; z: number; w: number; d: number; ry: number; tone: number }[] {
  const rand = seeded(0xf1a6);
  const out: ReturnType<typeof flagstones> = [];
  const size = 1.02;
  for (let row = 0; row < 32; row++) {
    const z = -8 + row * size * 0.8;
    for (let col = 0; col < 22; col++) {
      const x = -11 + (col + (row % 2) * 0.5) * size;
      if (pavedDist(x, z) > -0.35) continue;
      // Here and there the jungle has taken a slab back.
      if (noise2(x * 0.5 + 40, z * 0.5) > 0.7 && rand() < 0.75) continue;
      out.push({ x: x + (rand() - 0.5) * 0.06, z: z + (rand() - 0.5) * 0.06, w: size * (0.9 + rand() * 0.07), d: size * 0.8 * (0.9 + rand() * 0.07), ry: (rand() - 0.5) * 0.07, tone: rand() });
    }
  }
  return out;
}
