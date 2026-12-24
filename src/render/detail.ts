import * as THREE from 'three';

/*
 * Procedural surface detail. One texture array holds a small tiling patch for
 * every finish (wood grain, stone, fabric weave...). Each texel stores a
 * tangent-space slope (rg), an albedo variation (b) and a roughness variation
 * (a). `Surface` materials project it triplanar in object space, so nothing
 * needs UVs and every model in the game gets close-up detail.
 */

export type Finish = 'plain' | 'wood' | 'stone' | 'fabric' | 'metal' | 'foliage' | 'earth' | 'skin' | 'fur' | 'plaster';

export interface FinishSpec {
  layer: number;
  /** Texture repeats per world unit. */
  scale: number;
  /** Bump strength. */
  bump: number;
  /** How far the patch lightens and darkens the base color. */
  tint: number;
  /** Default roughness and metalness. */
  roughness: number;
  metalness: number;
}

export const FINISHES: Record<Finish, FinishSpec> = {
  plain: { layer: 0, scale: 0.7, bump: 0.05, tint: 0.05, roughness: 0.5, metalness: 0 },
  wood: { layer: 1, scale: 0.55, bump: 0.55, tint: 0.42, roughness: 0.68, metalness: 0 },
  stone: { layer: 2, scale: 0.4, bump: 0.8, tint: 0.3, roughness: 0.88, metalness: 0 },
  fabric: { layer: 3, scale: 2.4, bump: 0.35, tint: 0.14, roughness: 0.9, metalness: 0 },
  metal: { layer: 4, scale: 0.8, bump: 0.05, tint: 0.05, roughness: 0.3, metalness: 0.8 },
  foliage: { layer: 5, scale: 0.6, bump: 0.7, tint: 0.38, roughness: 0.78, metalness: 0 },
  earth: { layer: 6, scale: 0.35, bump: 0.6, tint: 0.24, roughness: 0.95, metalness: 0 },
  skin: { layer: 7, scale: 2, bump: 0.015, tint: 0.02, roughness: 0.55, metalness: 0 },
  fur: { layer: 8, scale: 1.9, bump: 0.32, tint: 0.2, roughness: 0.85, metalness: 0 },
  plaster: { layer: 9, scale: 0.5, bump: 0.35, tint: 0.12, roughness: 0.85, metalness: 0 },
};

const LAYERS = Object.values(FINISHES).sort((a, b) => a.layer - b.layer);
const SIZE = 256;

/** Integer lattice hash in 0..1. */
function hash(x: number, y: number, s: number): number {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(s, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** Value noise that tiles every (px, py) cells; u and v are in 0..1. */
function noise(u: number, v: number, px: number, py: number, seed: number): number {
  const x = u * px;
  const y = v * py;
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  let fx = x - xi;
  let fy = y - yi;
  fx = fx * fx * (3 - 2 * fx);
  fy = fy * fy * (3 - 2 * fy);
  const wrap = (n: number, p: number) => ((n % p) + p) % p;
  const x0 = wrap(xi, px);
  const x1 = wrap(xi + 1, px);
  const y0 = wrap(yi, py);
  const y1 = wrap(yi + 1, py);
  const a = hash(x0, y0, seed) + (hash(x1, y0, seed) - hash(x0, y0, seed)) * fx;
  const b = hash(x0, y1, seed) + (hash(x1, y1, seed) - hash(x0, y1, seed)) * fx;
  return a + (b - a) * fy;
}

function fbm(u: number, v: number, px: number, py: number, seed: number, octaves = 4): number {
  let sum = 0;
  let amp = 0.5;
  let norm = 0;
  for (let i = 0; i < octaves; i++) {
    sum += noise(u, v, px << i, py << i, seed + i) * amp;
    norm += amp;
    amp *= 0.5;
  }
  return sum / norm;
}

/** Tiling cellular noise: distance to the nearest edge between cells, plus the cell's own random value. */
function cells(u: number, v: number, n: number, seed: number): [edge: number, id: number] {
  const x = u * n;
  const y = v * n;
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  let d1 = 9;
  let d2 = 9;
  let id = 0;
  for (let j = -1; j <= 1; j++) {
    for (let i = -1; i <= 1; i++) {
      const cx = (((xi + i) % n) + n) % n;
      const cy = (((yi + j) % n) + n) % n;
      const dx = xi + i + 0.15 + hash(cx, cy, seed) * 0.7 - x;
      const dy = yi + j + 0.15 + hash(cx, cy, seed + 7) * 0.7 - y;
      const d = Math.hypot(dx, dy);
      if (d < d1) {
        d2 = d1;
        d1 = d;
        id = hash(cx, cy, seed + 13);
      } else if (d < d2) d2 = d;
    }
  }
  return [d2 - d1, id];
}

const step = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** Height (0..1) and albedo variation (0..1, 0.5 neutral) of each finish. */
const PAINTERS: ((u: number, v: number) => [height: number, tint: number])[] = [
  // plain: barely-there mottling
  (u, v) => {
    const n = fbm(u, v, 5, 5, 1);
    return [n, n];
  },
  // wood: planks along v, rings of grain that wander, a few knots
  (u, v) => {
    const plank = Math.floor(u * 4);
    const fu = u * 4 - plank;
    const shift = hash(plank, 3, 5);
    const warp = fbm(u, v + shift, 4, 2, 21) * 2.4;
    const grain = 0.5 + 0.5 * Math.sin((fu * 5 + warp + shift * 9) * Math.PI * 2);
    const fine = noise(u, v, 128, 6, 33);
    const seam = step(0, 0.045, Math.min(fu, 1 - fu));
    const h = (0.55 + grain * 0.22 + fine * 0.23) * (0.35 + 0.65 * seam);
    return [h, (0.3 + grain * 0.2 + fine * 0.22 + hash(plank, 9, 5) * 0.28) * (0.45 + 0.55 * seam)];
  },
  // stone: chipped cells with fine cracks and grit
  (u, v) => {
    const [edge, id] = cells(u, v, 5, 41);
    const grit = fbm(u, v, 12, 12, 43);
    const crack = step(0.0, 0.11, edge + (grit - 0.5) * 0.08);
    return [crack * (0.5 + id * 0.2) + grit * 0.3, 0.2 + crack * 0.2 + id * 0.22 + grit * 0.28];
  },
  // fabric: over-under weave
  (u, v) => {
    const n = 48;
    const a = Math.sin(u * n * Math.PI * 2);
    const b = Math.sin(v * n * Math.PI * 2);
    const over = (Math.floor(u * n) + Math.floor(v * n)) % 2 === 0;
    const h = over ? Math.abs(a) : Math.abs(b);
    const n2 = fbm(u, v, 6, 6, 51);
    return [h * 0.7 + n2 * 0.3, 0.3 + h * 0.15 + n2 * 0.4];
  },
  // metal: long hair-line scratches
  (u, v) => {
    const s = noise(u, v, 3, 128, 61) * 0.6 + noise(u, v, 6, 64, 62) * 0.4;
    const n = fbm(u, v, 4, 4, 63);
    return [s * 0.7 + n * 0.3, s * 0.4 + n * 0.6];
  },
  // foliage: overlapping blades and clumps
  (u, v) => {
    const wob = fbm(u, v, 6, 6, 71) * 0.12;
    const blade = noise(u + wob, v, 56, 14, 72) * 0.6 + noise(u - wob, v, 40, 20, 73) * 0.4;
    const clump = fbm(u, v, 4, 4, 74);
    return [blade * 0.7 + clump * 0.3, blade * 0.45 + clump * 0.55];
  },
  // earth: soft mounds, grit and scattered pebbles
  (u, v) => {
    const n = fbm(u, v, 4, 4, 81, 5);
    const grit = noise(u, v, 96, 96, 82);
    const [edge, id] = cells(u, v, 14, 83);
    const pebble = id > 0.82 ? step(0.1, 0.5, edge) : 0;
    return [n * 0.55 + grit * 0.2 + pebble * 0.4, n * 0.6 + grit * 0.25 + pebble * 0.15];
  },
  // skin: fine pores over broad softness
  (u, v) => {
    const n = noise(u, v, 64, 64, 91) * 0.5 + noise(u, v, 128, 128, 92) * 0.5;
    return [n, fbm(u, v, 4, 4, 93)];
  },
  // fur: short combed strokes
  (u, v) => {
    const comb = fbm(u, v, 5, 5, 101) * 0.16;
    const s = noise(u + comb, v, 72, 12, 102) * 0.65 + noise(u + comb * 1.5, v, 112, 18, 103) * 0.35;
    return [s, s * 0.7 + fbm(u, v, 4, 4, 104) * 0.3];
  },
  // plaster: trowelled patches
  (u, v) => {
    const a = fbm(u, v, 3, 5, 111, 5);
    const b = step(0.42, 0.58, fbm(u, v, 5, 4, 112));
    return [a * 0.6 + b * 0.4, a * 0.7 + b * 0.3];
  },
];

let texture: THREE.DataArrayTexture | null = null;

export function detailTexture(): THREE.DataArrayTexture {
  if (texture) return texture;
  const data = new Uint8Array(SIZE * SIZE * 4 * PAINTERS.length);
  const height = new Float32Array(SIZE * SIZE);
  const tint = new Float32Array(SIZE * SIZE);
  PAINTERS.forEach((paint, layer) => {
    let mean = 0;
    for (let y = 0; y < SIZE; y++) {
      for (let x = 0; x < SIZE; x++) {
        const [h, t] = paint((x + 0.5) / SIZE, (y + 0.5) / SIZE);
        height[y * SIZE + x] = h;
        tint[y * SIZE + x] = t;
        mean += t;
      }
    }
    mean /= SIZE * SIZE;
    const base = layer * SIZE * SIZE * 4;
    const byte = (n: number) => Math.max(0, Math.min(255, Math.round(n * 255)));
    for (let y = 0; y < SIZE; y++) {
      for (let x = 0; x < SIZE; x++) {
        const at = (i: number, j: number) => height[((j + SIZE) % SIZE) * SIZE + ((i + SIZE) % SIZE)];
        const o = base + (y * SIZE + x) * 4;
        data[o] = byte(0.5 - (at(x + 1, y) - at(x - 1, y)) * 1.6);
        data[o + 1] = byte(0.5 - (at(x, y + 1) - at(x, y - 1)) * 1.6);
        // Centred on 0.5 so a finish never shifts the overall color.
        data[o + 2] = byte(0.5 + tint[y * SIZE + x] - mean);
        data[o + 3] = byte(1 - height[y * SIZE + x] * 0.8);
      }
    }
  });
  texture = new THREE.DataArrayTexture(data, SIZE, SIZE, PAINTERS.length);
  texture.format = THREE.RGBAFormat;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return texture;
}

/** GLSL lookup tables generated from FINISHES, indexed by layer. */
export function finishGlsl(): string {
  const f = (n: number) => n.toFixed(3);
  const n = LAYERS.length;
  return `const vec3 FINISH[${n}] = vec3[${n}](${LAYERS.map((l) => `vec3(${f(l.scale)}, ${f(l.bump)}, ${f(l.tint)})`).join(', ')});`;
}
