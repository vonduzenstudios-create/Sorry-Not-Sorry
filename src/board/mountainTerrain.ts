import * as THREE from 'three';
import { fbm } from './pirateTerrain';

/*
 * The land under Frostbite Peak: one continuous height field carrying the
 * four terraces, the cliffs between them, the summit, every trail and slide
 * cut into the snow, and the frozen tarn. Plus the snow, ice and spring-water
 * materials.
 */

/** Height of each terrace: village, tarn, cave, ridge, summit. */
export const TIER = [0, 3.3, 6.6, 10, 13.6] as const;
/** Frozen tarn (centre and radii) on the first terrace. */
export const LAKE = { x: -2, z: 4.6, rx: 10.2, rz: 2.75, y: TIER[1] };
/** Hot spring pool on the ridge. */
export const SPRING = { x: 13, z: -18.2, rx: 2.5, rz: 1.8, y: TIER[3] };
const SQUARE = { x: -2, z: 18, rx: 14.5, rz: 5 };

export type P3 = [number, number, number];
type Path = [number, number][];

/** Something cut into the land: straight pieces from point to point, `w` wide each side. */
export interface Cut {
  pts: P3[];
  w: number;
  kind: 'trail' | 'run' | 'lane';
}

/** Levelled ground for buildings: [x, z, radius, height (the terrace's own if left out)]. */
export type Pad = [number, number, number, number?];

/** [x, z, height, radius] of the peaks on the far side of the valley. */
const PEAKS: [number, number, number, number][] = [
  [-6, -98, 40, 42], [-44, -88, 31, 33], [40, -86, 33, 35], [-82, -76, 27, 33],
  [80, -74, 25, 31], [108, -62, 24, 32], [-112, -62, 26, 34],
];
/** Rock horns that crown the mountain, just behind the summit. */
const HORNS: [number, number, number, number][] = [[-5, -28.5, 9.5, 6.2], [4.5, -29.5, 6.5, 5.4], [-15, -26.5, 6, 5.4], [17, -28, 5, 5.2], [-23, -21, 3.5, 4.4]];

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const ramp = (a: number, b: number, v: number) => {
  const k = clamp01((v - a) / (b - a));
  return k * k * (3 - 2 * k);
};
const mix = (a: number, b: number, k: number) => a + (b - a) * k;

/** 1 at the tarn's shore, less out on the ice. */
export function lakeEdge(x: number, z: number): number {
  const u = (x - LAKE.x) / LAKE.rx;
  const v = (z - LAKE.z) / LAKE.rz;
  const a = Math.atan2(v, u);
  return Math.hypot(u, v) / (1 + Math.sin(a * 3 + 1) * 0.04 + Math.sin(a * 7) * 0.025);
}

/** The range across the valley. */
function backRange(x: number, z: number): number {
  if (z > -48) return 0;
  const wx = x + fbm(x * 0.3 + 7, z * 0.3) * 9;
  const wz = z + fbm(x * 0.3 - 3, z * 0.3 + 11) * 9;
  let h = 0;
  PEAKS.forEach(([px, pz, ph, pr], i) => {
    const a = Math.atan2(wz - pz, wx - px);
    const r = Math.hypot(wx - px, wz - pz) * (1 + 0.13 * Math.sin(a * 5 + i * 2) + 0.07 * Math.sin(a * 11 + i));
    const e = ph * Math.max(0, 1 - r / pr) ** 1.3;
    const k = Math.max(4 - Math.abs(h - e), 0) / 4;
    h = Math.max(h, e) + k * k;
  });
  const crag = 1 - Math.abs(fbm(x * 0.55, z * 0.55)) * 4 + (0.5 - Math.abs(fbm(x * 1.5 + 5, z * 1.5))) * 0.9;
  return Math.max(0, h + crag * Math.min(h, 14) * 0.2) * ramp(-48, -58, z);
}

/** The bare mountain: terraces, cliffs, flanks and horns, before anything is cut into it. */
export function terrace(x: number, z: number): number {
  const n = fbm(x, z);
  // Cliff lines wander and buckle into buttresses.
  const wob = 0.85 * Math.sin(x * 0.31 + 1) + 0.4 * Math.sin(x * 0.83) + n * 1.3;
  const rib = 0.3 * Math.sin(x * 2.1 + z * 0.4) + 0.16 * Math.sin(x * 4.7);
  const step = (at: number, k: number, w = 0.72) => ramp(at + w, at - w, z - (wob * k + rib));
  let h = TIER[1] * step(10.4, 0.8) + (TIER[2] - TIER[1]) * step(1.0, 0.55) + (TIER[3] - TIER[2]) * step(-7.9, 0.6);
  // Toward the flanks the steps melt into one long slope.
  const slope = TIER[3] * clamp01((12.5 - z) / 23);
  h = mix(h, slope, ramp(18.5, 23.5, Math.abs(x)));
  h += (TIER[4] - TIER[3]) * ramp(8.8, 5.6, Math.hypot((x - 1.2) / 1.35, z + 21.4) + n * 1.4);
  let horn = 0;
  for (const [hx, hz, hh, hr] of HORNS) {
    const a = Math.atan2(z - hz, x - hx);
    const r = Math.hypot(x - hx, (z - hz) * 1.1) * (1 + 0.16 * Math.sin(a * 4 + hx) + 0.08 * Math.sin(a * 9));
    horn = Math.max(horn, hh * Math.max(0, 1 - r / hr) ** 0.85);
  }
  h += horn * (1 + fbm(x * 2.4, z * 2.4) * 0.5);
  // The far side drops away; so do the shoulders.
  h *= ramp(-46, -29, z) * ramp(46, 30, Math.abs(x + n * 5));
  const rough = ramp(24, 34, Math.abs(x)) * ramp(30, 10, z);
  return h + rough * (0.5 - Math.abs(fbm(x * 1.4, z * 1.4 + 9))) * 1.6;
}

interface Sample {
  h: number;
  cobble: number;
  packed: number;
}

export interface Land {
  group: THREE.Group;
  /** Height of whatever you would stand on at (x, z). */
  at(x: number, z: number): number;
  /** Call each frame with where the sun's shadow box is centred. */
  update(t: number, focus: THREE.Vector3): void;
}

/** `sun` is the direction toward the sun, for the baked shade beyond the shadow map. */
export function buildLand(cuts: Cut[], pads: Pad[], rand: () => number, sun: THREE.Vector3, shadowReach: number): Land {
  const segs: { a: P3; b: P3; w: number; kind: Cut['kind'] }[] = [];
  for (const c of cuts) for (let i = 1; i < c.pts.length; i++) segs.push({ a: c.pts[i - 1], b: c.pts[i], w: c.w, kind: c.kind });
  const padY = pads.map(([x, z, , y]) => y ?? terrace(x, z));

  /** Nearest trail or slide: how far outside its edge, its height there, and whether it is a slide. */
  const near = { d: 9, y: 0, run: 0, lane: 0 };
  const findCut = (x: number, z: number) => {
    near.d = 9;
    near.run = near.lane = 0;
    let sum = 0;
    let ys = 0;
    for (const { a, b, w, kind } of segs) {
      if (x < Math.min(a[0], b[0]) - 5 || x > Math.max(a[0], b[0]) + 5 || z < Math.min(a[2], b[2]) - 5 || z > Math.max(a[2], b[2]) + 5) continue;
      const dx = b[0] - a[0];
      const dz = b[2] - a[2];
      const u = clamp01(((x - a[0]) * dx + (z - a[2]) * dz) / (dx * dx + dz * dz || 1e-6));
      const d = Math.max(0, Math.hypot(x - a[0] - dx * u, z - a[2] - dz * u) - w);
      const k = 1 / (d ** 4 + 0.0004);
      sum += k;
      ys += (a[1] + (b[1] - a[1]) * u) * k;
      if (d < near.d) near.d = d;
      if (kind === 'run') near.run = Math.max(near.run, ramp(0.5, 0, d));
      if (kind === 'lane') near.lane = Math.max(near.lane, ramp(0.5, 0, d));
    }
    near.y = sum ? ys / sum : 0;
  };

  const sample = (x: number, z: number, out: Sample): Sample => {
    const n = fbm(x, z);
    out.cobble = 0;
    out.packed = 0;
    const base = terrace(x, z);
    const drifts = 0.06 + (fbm(x * 0.95 + 4, z * 0.95) + 0.5) * 0.55 + Math.abs(n) * 0.25;
    let h = base + drifts + backRange(x, z) + ramp(48, 95, Math.abs(x)) * (6 + fbm(x * 0.25, z * 0.25) * 9) + ramp(44, 90, z) * 1.5;
    if (Math.abs(x) < 38 && z > -34 && z < 34) {
      for (let i = 0; i < pads.length; i++) {
        const [px, pz, r] = pads[i];
        const k = ramp(r + 0.9, r - 0.1, Math.hypot(x - px, z - pz));
        if (k > 0) h = mix(h, padY[i] + 0.04, k);
      }
      const sq = Math.hypot((x - SQUARE.x) / SQUARE.rx, (z - SQUARE.z) / SQUARE.rz) + n * 0.12;
      const plaza = ramp(1.04, 0.92, sq) * ramp(0.9, 0.3, base);
      h = mix(h, 0.04, plaza);
      out.cobble = ramp(1.0, 0.84, sq) * ramp(0.5, 0.1, base);
      findCut(x, z);
      if (near.d < 4) {
        const w = Math.max(0, near.d + n * 0.5 * ramp(0.05, 0.6, near.d));
        // Cut down into the drift, or built up out from the slope, with ploughed banks.
        const bank = 0.3 * Math.exp(-(((w - 0.95) / 0.42) ** 2)) * (0.75 + n * 1.1) * (1 - plaza) * (1 - near.run * 0.5);
        h = mix(near.y, h, ramp(0.02, 1.25, w)) + bank;
        out.packed = ramp(0.5, 0.05, w);
        out.cobble *= ramp(0.05, 0.45, w);
        if (near.lane > 0 && base < 0.5) out.cobble = Math.max(out.cobble, near.lane * 0.6);
      }
      const lake = lakeEdge(x, z);
      if (lake < 1.25) {
        h = mix(h, Math.min(h, LAKE.y + 0.16), ramp(1.25, 1.05, lake));
        h = mix(LAKE.y - 0.35, h, ramp(0.955, 1.02, lake));
      }
      const pool = Math.hypot((x - SPRING.x) / SPRING.rx, (z - SPRING.z) / SPRING.rz);
      if (pool < 1.6) h = mix(SPRING.y - 0.7, h, ramp(0.7, 1.15, pool));
    }
    out.h = h;
    return out;
  };

  // ---------------------------------------------------------------- the mesh
  // Grid lines sit close together around the board and spread out beyond it.
  const lines = (from: number, denseA: number, denseB: number, to: number, fine: number, grow: number) => {
    const v: number[] = [];
    for (let p = denseA, s = fine; p > from; p -= s *= grow) v.unshift(p);
    v.unshift(from);
    for (let p = denseA + fine; p < denseB; p += fine) v.push(p);
    for (let p = denseB, s = fine; p < to; p += s *= grow) v.push(p);
    v.push(to);
    return v;
  };
  const xs = lines(-150, -31, 31, 150, 0.21, 1.08);
  const zs = lines(-130, -30, 29, 150, 0.21, 1.08);
  const nx = xs.length;
  const nz = zs.length;
  const pos = new Float32Array(nx * nz * 3);
  const mask = new Float32Array(nx * nz * 4);
  const s: Sample = { h: 0, cobble: 0, packed: 0 };
  for (let j = 0, i = 0; j < nz; j++) {
    for (let k = 0; k < nx; k++, i++) {
      sample(xs[k], zs[j], s);
      pos.set([xs[k], s.h, zs[j]], i * 3);
      mask.set([s.cobble, 0, s.packed, 1], i * 4);
    }
  }
  const index = new Uint32Array((nx - 1) * (nz - 1) * 6);
  for (let j = 0, o = 0; j < nz - 1; j++) {
    for (let k = 0; k < nx - 1; k++) {
      const a = j * nx + k;
      index.set([a, a + nx, a + 1, a + 1, a + nx, a + nx + 1], o);
      o += 6;
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setIndex(new THREE.BufferAttribute(index, 1));
  geo.computeVertexNormals();
  const nor = geo.getAttribute('normal');

  const find = (v: number[], p: number) => {
    let lo = 0;
    let hi = v.length - 2;
    while (lo < hi) {
      const m = (lo + hi + 1) >> 1;
      if (v[m] <= p) lo = m;
      else hi = m - 1;
    }
    return lo;
  };
  const gridAt = (x: number, z: number) => {
    const k = find(xs, x);
    const j = find(zs, z);
    const u = clamp01((x - xs[k]) / (xs[k + 1] - xs[k]));
    const v = clamp01((z - zs[j]) / (zs[j + 1] - zs[j]));
    const y = (a: number, b: number) => pos[(b * nx + a) * 3 + 1];
    return mix(mix(y(k, j), y(k + 1, j), u), mix(y(k, j + 1), y(k + 1, j + 1), u), v);
  };

  // Rock shows on steep faces; far slopes get their own long sun shadows.
  for (let i = 0; i < nx * nz; i++) {
    const [x, y, z] = [pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]];
    const steep = 1 - nor.getY(i);
    mask[i * 4 + 1] = ramp(0.2, 0.42, steep + fbm(x * 1.6 + 9, z * 1.6) * 0.3) * ramp(0.35, 1.2, y) * (1 - mask[i * 4 + 2]);
    if (z > -26) continue;
    let lit = 1;
    for (let step = 1.5, t = 1.5; t < 60; t += step *= 1.18) {
      const over = gridAt(x + sun.x * t, z + sun.z * t) - (y + sun.y * t);
      lit = Math.min(lit, 1 - clamp01(over / (0.4 + t * 0.06)));
      if (lit <= 0) break;
    }
    mask[i * 4 + 3] = lit;
  }
  geo.setAttribute('mask', new THREE.BufferAttribute(mask, 4));

  const tracks = trackTexture(cuts, rand);
  const uniforms = {
    tracks: { value: tracks },
    trackBox: { value: new THREE.Vector4(-TRACK_W / 2, -TRACK_D / 2, TRACK_W, TRACK_D) },
    focus: { value: new THREE.Vector3() },
    reach: { value: shadowReach },
    sunDir: { value: sun },
    time: { value: 0 },
    lake: { value: new THREE.Vector4(LAKE.x, LAKE.z, LAKE.rx, LAKE.rz) },
    pool: { value: new THREE.Vector4(SPRING.x, SPRING.z, SPRING.rx, SPRING.rz) },
  };
  const group = new THREE.Group();
  const snow = new THREE.Mesh(geo, new GroundMaterial('snow', uniforms, { roughness: 0.82 }));
  snow.receiveShadow = true;
  group.add(snow);

  const disc = (rx: number, rz: number) => {
    const g = new THREE.CircleGeometry(1, 96);
    g.rotateX(-Math.PI / 2);
    g.scale(rx, 1, rz);
    return g;
  };
  const ice = new THREE.Mesh(disc(LAKE.rx * 1.1, LAKE.rz * 1.1), new GroundMaterial('ice', uniforms, { roughness: 0.06 }));
  ice.position.set(LAKE.x, LAKE.y, LAKE.z);
  ice.receiveShadow = true;
  const water = new THREE.Mesh(disc(SPRING.rx * 1.05, SPRING.rz * 1.05), new GroundMaterial('spring', uniforms, { roughness: 0.05 }));
  water.position.set(SPRING.x, SPRING.y - 0.02, SPRING.z);
  water.receiveShadow = true;
  group.add(ice, water, farRange());

  return {
    group,
    at: (x, z) => (lakeEdge(x, z) < 1 ? LAKE.y : gridAt(x, z)),
    update(t, focus) {
      uniforms.time.value = t;
      uniforms.focus.value.copy(focus);
    },
  };
}

/** A hazy ring of ridges on the horizon, for any view that looks that far. */
function farRange(): THREE.Mesh {
  const N = 300;
  const rows = [[118, 0], [138, 0.42], [152, 1], [166, 0.3]];
  const pos: number[] = [];
  const col: number[] = [];
  const idx: number[] = [];
  const low = new THREE.Color(0x9db4e4);
  const high = new THREE.Color(0xf6e9f2);
  const c = new THREE.Color();
  for (let i = 0; i <= N; i++) {
    const a = ((i % N) / N) * Math.PI * 2;
    rows.forEach(([r, k], j) => {
      const u = Math.cos(a) * 30;
      const v = Math.sin(a) * 30;
      const peak = 16 + (0.5 - Math.abs(fbm(u, v))) * 34 + (0.5 - Math.abs(fbm(u * 3.4 + 9, v * 3.4 + j))) * 11;
      pos.push(Math.cos(a) * r, peak * k - 3, Math.sin(a) * r);
      c.copy(low).lerp(high, clamp01(k * 0.9 + fbm(u * 5, v * 5 + j * 7) * 0.8)).toArray(col, col.length);
      if (i < N && j < rows.length - 1) {
        const p = i * rows.length + j;
        idx.push(p, p + 1, p + rows.length, p + 1, p + rows.length + 1, p + rows.length);
      }
    });
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, side: THREE.DoubleSide }));
}

/* ------------------------------------------------------------------ */
/* Footprints, ski tracks and swept ice                                */
/* ------------------------------------------------------------------ */

const TRACK_W = 62;
const TRACK_D = 60;
const TRACK_PX = 40;

/** Red: how deep the snow is pressed. Green: where the ice is swept clear. */
function trackTexture(cuts: Cut[], rand: () => number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = TRACK_W * TRACK_PX;
  c.height = TRACK_D * TRACK_PX;
  const g = c.getContext('2d')!;
  g.fillStyle = '#000';
  g.fillRect(0, 0, c.width, c.height);
  g.globalCompositeOperation = 'lighter';
  g.lineCap = g.lineJoin = 'round';
  const X = (x: number) => (x + TRACK_W / 2) * TRACK_PX;
  const Z = (z: number) => (z + TRACK_D / 2) * TRACK_PX;
  const line = (pts: Path, w: number, color: string) => {
    g.strokeStyle = color;
    g.lineWidth = w * TRACK_PX;
    g.beginPath();
    pts.forEach(([x, z], i) => (i ? g.lineTo(X(x), Z(z)) : g.moveTo(X(x), Z(z))));
    g.stroke();
  };
  const print = (x: number, z: number, dir: number, size: number) => {
    // Sole and heel of a boot.
    for (const [along, w, l] of [[0.07, 0.062, 0.1], [-0.11, 0.05, 0.055]]) {
      g.fillStyle = 'rgba(190,0,0,1)';
      g.beginPath();
      g.ellipse(X(x + Math.cos(dir) * along * size), Z(z + Math.sin(dir) * along * size), l * size * TRACK_PX, w * size * TRACK_PX, dir, 0, 7);
      g.fill();
    }
  };
  /** Someone walked this way. */
  const walk = (pts: Path, size = 1) => {
    let side = 1;
    for (let i = 1; i < pts.length; i++) {
      const [ax, az] = pts[i - 1];
      const [bx, bz] = pts[i];
      const len = Math.hypot(bx - ax, bz - az);
      const dir = Math.atan2(bz - az, bx - ax);
      for (let d = 0; d < len; d += 0.4 * size) {
        side = -side;
        const u = d / len;
        print(ax + (bx - ax) * u - Math.sin(dir) * 0.13 * side * size, az + (bz - az) * u + Math.cos(dir) * 0.13 * side * size, dir + side * 0.12 + (rand() - 0.5) * 0.2, size);
      }
    }
  };
  const curve = (pts: Path, steps = 14): Path => new THREE.CatmullRomCurve3(pts.map(([x, z]) => new THREE.Vector3(x, 0, z))).getPoints(steps).map((p) => [p.x, p.z]);
  // Swept lane over the ice, then boots all along the trails.
  for (const cut of cuts) {
    if (cut.kind === 'run') continue;
    const flat = cut.pts.map(([x, , z]): [number, number] => [x, z]);
    line(flat, 2.4, 'rgb(0,255,0)');
    for (let i = 0; i < 2; i++) {
      const p = flat.map(([x, z]): [number, number] => [x + (rand() * 2 - 1) * 0.9, z + (rand() * 2 - 1) * 0.9]);
      walk(rand() < 0.5 ? p : p.reverse(), 0.9 + rand() * 0.25);
    }
  }
  // Wanderers cutting across the village and the terraces.
  for (const p of [
    [[-15, 18.6], [-10, 18.2], [-5.4, 19], [2, 18.7], [9, 18]],
    [[-6.2, 12.6], [-6, 15.4], [-7.4, 18.4]],
    [[14, 24.6], [10, 26.4], [3, 27.4], [-7, 26.6]],
    [[-16, 24], [-19, 26], [-23, 25.4]],
    [[9, -5.6], [6, -5.2], [4.6, -4.4]],
    [[8, -14.8], [10.4, -15.6], [12.4, -15.2]],
    [[-15, 4.6], [-12.6, 3.2], [-9, 2.8]],
  ] as Path[]) walk(curve(p));
  // Skis carving down the west piste and across the lower meadow.
  // Same line the board's skiers ride (COURSE in mountain.ts), out to the edge of the texture.
  for (const [amp, ph] of [[0.8, 0], [0.65, 1.7], [0.85, 3.4]]) {
    const pts = curve([[-20.2, -15.3], [-21.4, -12.7], [-24, -10.8], [-28.4, -3], [-29, 6], [-28, 15.6], [-23.4, 24], [-25.6, 25.7], [-29.5, 25.9], [-31.5, 25.4]], 200).map(([x, z], i): [number, number] => [x + Math.sin(i * 0.22 + ph) * amp, z + Math.cos(i * 0.22 + ph) * 0.3]);
    for (const off of [-0.13, 0.13]) line(pts.map(([x, z]): [number, number] => [x + off, z]), 0.07, 'rgb(150,0,0)');
  }
  for (const p of [[[20, 25.4], [12, 27.2], [0, 28.2], [-12, 26.8]], [[-28, 21], [-22, 26.4], [-10, 28.6]]] as Path[]) {
    const pts = curve(p, 60);
    for (const off of [-0.16, 0.16]) line(pts.map(([x, z]): [number, number] => [x, z + off]), 0.075, 'rgb(150,0,0)');
  }
  // Prints of something with very big feet, coming and going from the cave.
  curve([[9, -6.2], [11, -5.6], [13.4, -6.4], [15.4, -7.2]], 7).forEach(([x, z], i) => {
    const pz = z + (i % 2 ? 0.28 : -0.28);
    g.fillStyle = 'rgb(200,0,0)';
    g.beginPath();
    g.ellipse(X(x), Z(pz), 0.27 * TRACK_PX, 0.2 * TRACK_PX, 0, 0, 7);
    for (const t of [-0.17, -0.06, 0.06, 0.17]) g.ellipse(X(x + 0.34 - Math.abs(t) * 0.4), Z(pz + t), 3.4, 2.6, 0, 0, 7);
    g.fill();
  });
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.NoColorSpace;
  tex.flipY = false;
  tex.anisotropy = 8;
  return tex;
}

/* ------------------------------------------------------------------ */
/* Materials                                                           */
/* ------------------------------------------------------------------ */

const NOISE = /* glsl */ `
varying vec3 vW;
uniform sampler2D tracks;
uniform vec4 trackBox;
uniform vec3 focus;
uniform float reach;
uniform vec3 sunDir;
uniform float time;
uniform vec4 lake;
uniform vec4 pool;
float h21(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * 0.1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}
vec2 h22(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
  q += dot(q, q.yzx + 33.33);
  return fract((q.xx + q.yz) * q.zy);
}
float vn(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y);
}
/** Distance to the nearest cell border, and that cell's random value. */
vec2 cell(vec2 p) {
  vec2 i = floor(p), f = fract(p), id = vec2(0.0);
  float a = 9.0, b = 9.0;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 o = vec2(x, y);
    vec2 r = o + 0.12 + h22(i + o) * 0.76 - f;
    float d = length(r);
    if (d < a) { b = a; a = d; id = i + o; } else if (d < b) b = d;
  }
  return vec2(b - a, h21(id + 7.7));
}
vec4 trackAt(vec2 p) { return texture2D(tracks, (p - trackBox.xy) / trackBox.zw); }
/** Sharp little glints that wink as the camera moves. */
float glints(vec2 p, float density) {
  vec2 c = floor(p * 21.0);
  vec2 r = h22(c);
  vec3 n = normalize(vec3((r.x - 0.5) * 1.5, 1.0, (r.y - 0.5) * 1.5));
  vec3 half_ = normalize(normalize(cameraPosition - vW) + sunDir);
  vec2 q = fract(p * 21.0) - 0.5 - (h22(c + 3.0) - 0.5) * 0.5;
  return smoothstep(0.9955, 0.9995, dot(n, half_)) * smoothstep(0.26, 0.05, length(q)) * step(h21(c + 9.0), density);
}
vec3 bend;
float glow;
vec3 glowTint;
`;

const SNOW = {
  pars: /* glsl */ `
varying vec4 vMask;
/** Wind-carved ripples plus powder grain; packed snow is smoother and lumpier. */
float powder(vec2 p, float packed, float fine) {
  float w = vn(p * 0.31) * 7.0 + vn(p * 1.1) * 2.2;
  float r = 0.5 + 0.5 * sin(dot(p, vec2(1.3, 2.6)) + w);
  return r * r * 0.05 * (1.0 - packed) + vn(p * 2.6) * mix(0.03, 0.045, packed) + (vn(p * 9.0) * 0.012 + vn(p * 23.0) * 0.0045) * fine;
}
float stones(vec2 p, out vec2 c) {
  c = cell(p * 2.1);
  return smoothstep(0.02, 0.3, c.x);
}
`,
  color: /* glsl */ `
{
  vec2 p = vW.xz;
  float fine = 1.0 - smoothstep(0.02, 0.09, fwidth(p.x) + fwidth(p.y));
  float packed = clamp(vMask.z, 0.0, 1.0);
  const float e = 0.035;
  float h0 = powder(p, packed, fine);
  bend = vec3(h0 - powder(p + vec2(e, 0.0), packed, fine), 0.0, h0 - powder(p + vec2(0.0, e), packed, fine)) / e;
  vec3 col = mix(vec3(0.70, 0.78, 0.92), vec3(0.79, 0.84, 0.93), smoothstep(0.01, 0.08, h0));
  col = mix(col, vec3(0.47, 0.60, 0.86), packed * (0.72 + 0.2 * vn(p * 1.7)));
  rough = mix(0.8, 0.5, packed);

  // Boots, skis and sleds have been through here.
  vec2 t = vec2(0.03, 0.0);
  float press = trackAt(p).r;
  bend -= vec3(press - trackAt(p + t.xy).r, 0.0, press - trackAt(p + t.yx).r) * 1.5;
  col *= mix(vec3(1.0), vec3(0.62, 0.74, 0.93), press);

  // Cobbles, swept but never quite clean.
  if (vMask.x > 0.02) {
    vec2 c, u;
    float s = stones(p, c);
    vec3 g = vec3(s - stones(p + vec2(e, 0.0), u), 0.0, s - stones(p + vec2(0.0, e), u));
    vec3 stone = mix(vec3(0.27, 0.25, 0.37), vec3(0.50, 0.45, 0.53), c.y) * (0.82 + 0.3 * vn(p * 11.0));
    stone = mix(stone, vec3(0.55, 0.40, 0.36), step(0.8, c.y) * 0.5);
    float cover = smoothstep(0.42, 0.62, vn(p * 0.8 + 5.0) * 0.55 + vn(p * 3.1) * 0.35 + (1.0 - vMask.x) * 0.75 + (1.0 - s) * 0.16);
    float bare = (1.0 - cover) * smoothstep(0.02, 0.3, vMask.x);
    vec3 floor_ = mix(vec3(0.66, 0.74, 0.90), stone, smoothstep(0.12, 0.45, s));
    col = mix(col, floor_, bare);
    bend = mix(bend, g * 9.0, bare * 0.8);
    rough = mix(rough, 0.55, bare);
  }

  // Mountain rock: tilted beds split by joints, with snow caught on the ledges.
  if (vMask.y > 0.02) {
    vec3 face = normalize(cross(dFdx(vW), dFdy(vW)));
    vec2 q = abs(face.x) > abs(face.z) ? vW.zy : vW.xy;
    float n = vn(q * 0.8) * 0.55 + vn(q * 2.3) * 0.3 + vn(q * 6.1) * 0.15;
    float bed = vW.y * 1.25 + q.x * 0.16 + n * 1.1;
    float ledge = fract(bed);
    vec2 joint = cell(vec2(q.x * 0.75 + floor(bed) * 3.7, bed * 0.9));
    float bare = smoothstep(0.42, 0.52, vMask.y * 0.8 + n * 0.42 - smoothstep(0.8, 0.97, ledge) * 0.2 * vn(q * vec2(1.3, 0.4) + 9.0));
    vec3 rock = mix(vec3(0.17, 0.19, 0.30), vec3(0.40, 0.41, 0.52), n);
    rock = mix(rock, vec3(0.42, 0.34, 0.37), smoothstep(0.55, 0.8, vn(vec2(floor(bed) * 5.3, q.x * 0.12))) * 0.6);
    rock *= 0.78 + 0.4 * joint.y;
    // Beds are lit along their top edge and dark underneath; joints are cracks.
    rock *= mix(0.55, 1.22, smoothstep(0.0, 0.3, ledge)) * mix(0.45, 1.0, smoothstep(0.0, 0.09, joint.x));
    rock += vec3(0.05, 0.06, 0.09) * (vn(q * 17.0) - 0.4) * fine;
    // Rime feathered over the shelves.
    rock = mix(rock, vec3(0.72, 0.80, 0.93), smoothstep(0.86, 0.97, ledge) * smoothstep(0.4, 0.62, vn(q * vec2(1.7, 0.7) + 3.0)) * 0.85);
    col = mix(col, rock, bare);
    vec3 cut = vec3(vn(q * 3.1) - 0.5, (smoothstep(0.0, 0.25, ledge) - smoothstep(0.75, 1.0, ledge)) * -0.35, vn(q * 3.1 + 40.0) - 0.5);
    bend = mix(bend, cut * 1.0, bare);
    rough = mix(rough, 0.82, bare);
    // A blue rim of old ice where snow meets stone.
    col = mix(col, vec3(0.50, 0.66, 0.92), smoothstep(0.0, 0.5, bare) * (1.0 - bare) * 0.8);
  }
  // Past the shadow map, slopes use their baked shade.
  float far_ = smoothstep(reach * 0.8, reach, length(p - focus.xz));
  col *= mix(vec3(1.0), vec3(0.42, 0.52, 0.80), (1.0 - vMask.w) * far_);
  diffuseColor.rgb = col;
  glow = glints(p, 0.5) * fine * (1.0 - packed * 0.6) * 5.0;
  glowTint = vec3(1.0, 0.95, 0.88);
}
`,
};

const ICE = {
  pars: '',
  color: /* glsl */ `
{
  vec2 p = vW.xz;
  vec3 v = normalize(cameraPosition - vW);
  float swept = smoothstep(0.1, 0.9, trackAt(p).g);
  // Looking down through the ice: fracture sheets at three depths slide past each other.
  vec3 col = mix(vec3(0.03, 0.20, 0.36), vec3(0.07, 0.42, 0.56), vn(p * 0.35) * 0.7 + 0.3 * vn(p * 1.2));
  for (int i = 2; i >= 0; i--) {
    float depth = 0.12 + float(i) * 0.4;
    vec2 q = p - v.xz / max(v.y, 0.25) * depth;
    vec2 c = cell(q * (0.42 - float(i) * 0.07) + vn(q * 1.3) * 0.35 + float(i) * 11.0);
    float vein = smoothstep(0.045, 0.0, c.x) + smoothstep(0.24, 0.0, c.x) * 0.22;
    col = mix(col, vec3(0.62, 0.90, 0.98), vein * (0.85 - float(i) * 0.24));
    col += vec3(0.03, 0.08, 0.09) * (c.y - 0.5);
  }
  // Strings of frozen bubbles.
  vec2 bq = p * 3.2 - v.xz / max(v.y, 0.25) * 0.8;
  float bub = smoothstep(0.17, 0.12, length(fract(bq) - 0.5 - (h22(floor(bq)) - 0.5) * 0.6)) * step(0.72, h21(floor(bq) + 2.0)) * step(0.5, vn(p * 0.6 + 8.0));
  col = mix(col, vec3(0.75, 0.94, 1.0), bub * 0.55);
  // Skate cuts: big loops scored into the surface.
  float cut = 0.0;
  for (int i = 0; i < 9; i++) {
    vec2 o = lake.xy + (h22(vec2(float(i), 4.0)) - 0.5) * vec2(15.0, 3.0);
    float r = 0.8 + h21(vec2(float(i), 9.0)) * 1.7;
    vec2 d = (p - o) * vec2(1.0, 0.7 + 0.4 * h21(vec2(float(i), 2.0)));
    cut = max(cut, smoothstep(0.03, 0.008, abs(length(d) - r)) * step(-0.4, sin(atan(d.y, d.x) + float(i))));
  }
  col = mix(col, vec3(0.86, 0.96, 1.0), cut * 0.5);
  // Powder blown into streaks, except along the swept trail.
  float edge = length((p - lake.xy) / lake.zw);
  float drift = vn(p * vec2(0.5, 1.5) + vn(p * 0.7) * 2.0) * 0.65 + vn(p * 3.4) * 0.22 + smoothstep(0.72, 1.0, edge) * 0.5;
  float dust = smoothstep(0.52, 0.8, drift) * (1.0 - swept * 0.88);
  col = mix(col, vec3(0.84, 0.89, 0.96), dust);
  col = mix(col, col * 1.15 + 0.02, swept * 0.5);
  rough = mix(0.07 + 0.12 * vn(p * 2.0), 0.8, dust) + cut * 0.2;
  bend = vec3(vn(p * 1.4) - 0.5, 0.0, vn(p * 1.4 + 20.0) - 0.5) * 0.05;
  diffuseColor.rgb = col;
  glow = glints(p, 0.4) * dust * 4.0;
  glowTint = vec3(1.0);
}
`,
};

const POOL = {
  pars: '',
  color: /* glsl */ `
{
  vec2 p = vW.xz;
  float r = length((p - pool.xy) / pool.zw);
  vec3 col = mix(vec3(0.05, 0.55, 0.60), vec3(0.42, 0.88, 0.80), smoothstep(0.25, 1.0, r));
  float a = vn(p * 2.2 + vec2(time * 0.35, -time * 0.2)), b = vn(p * 2.9 - vec2(time * 0.3, time * 0.42));
  col += vec3(0.20, 0.26, 0.22) * smoothstep(0.08, 0.0, abs(a - b));
  float ring = 0.0;
  for (int i = 0; i < 3; i++) {
    vec2 o = pool.xy + (h22(vec2(float(i), 1.0)) - 0.5) * vec2(2.6, 2.0);
    float d = length(p - o);
    ring += sin(d * 14.0 - time * 4.0 + float(i) * 2.0) * smoothstep(1.3, 0.1, d);
  }
  bend = vec3(a - 0.5 + ring * 0.12, 0.0, b - 0.5 + ring * 0.12) * 0.22;
  rough = 0.06;
  diffuseColor.rgb = col;
  glow = 0.12;
  glowTint = col;
}
`,
};

const KINDS = { snow: SNOW, ice: ICE, spring: POOL };

/** The board's ground surfaces: world-space procedural shading on the standard light model. */
class GroundMaterial extends THREE.MeshStandardMaterial {
  constructor(
    private kind: keyof typeof KINDS,
    private shared: Record<string, THREE.IUniform>,
    params: THREE.MeshStandardMaterialParameters,
  ) {
    super(params);
  }

  override onBeforeCompile(shader: THREE.WebGLProgramParametersWithUniforms): void {
    Object.assign(shader.uniforms, this.shared);
    const masked = this.kind === 'snow';
    const after = (src: string, chunk: string, code: string) => src.replace(`#include <${chunk}>`, `#include <${chunk}>\n${code}`);
    let v = after(shader.vertexShader, 'common', `varying vec3 vW;\n${masked ? 'attribute vec4 mask;\nvarying vec4 vMask;' : ''}`);
    v = after(v, 'begin_vertex', `vW = (modelMatrix * vec4(position, 1.0)).xyz;\n${masked ? 'vMask = mask;' : ''}`);
    shader.vertexShader = v;
    const kind = KINDS[this.kind];
    let f = after(shader.fragmentShader, 'common', `${NOISE}\nfloat rough;\n${kind.pars}`);
    f = after(f, 'color_fragment', kind.color);
    f = after(f, 'roughnessmap_fragment', 'roughnessFactor = clamp(rough, 0.05, 1.0);');
    f = after(f, 'normal_fragment_maps', 'normal = normalize(normal + mat3(viewMatrix) * bend);');
    f = after(f, 'emissivemap_fragment', 'totalEmissiveRadiance += glowTint * glow;');
    shader.fragmentShader = f;
  }

  override customProgramCacheKey(): string {
    return `frostbite-${this.kind}`;
  }
}
