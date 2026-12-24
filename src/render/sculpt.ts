import * as THREE from 'three';

/*
 * Sculpting in code. Shapes are signed distance functions that blend into
 * each other like clay; `sculpt` turns one into a smooth mesh (surface nets,
 * then every vertex is pulled onto the true surface and takes its normal from
 * the field, so even a coarse grid shades perfectly smoothly).
 */

export type Sdf = (x: number, y: number, z: number) => number;
export type V3 = readonly [number, number, number];

// ------------------------------------------------------------------ shapes

export function ball(x0: number, y0: number, z0: number, r: number): Sdf {
  return (x, y, z) => Math.sqrt((x - x0) ** 2 + (y - y0) ** 2 + (z - z0) ** 2) - r;
}

export function ellipsoid(c: V3, r: V3): Sdf {
  return (x, y, z) => {
    const px = (x - c[0]) / r[0];
    const py = (y - c[1]) / r[1];
    const pz = (z - c[2]) / r[2];
    const k0 = Math.sqrt(px * px + py * py + pz * pz);
    if (k0 < 1e-4) return -Math.min(r[0], r[1], r[2]);
    const k1 = Math.sqrt((px / r[0]) ** 2 + (py / r[1]) ** 2 + (pz / r[2]) ** 2);
    return (k0 * (k0 - 1)) / k1;
  };
}

/** Tapered capsule from a (radius ra) to b (radius rb). */
export function limb(a: V3, b: V3, ra: number, rb: number = ra): Sdf {
  const [dx, dy, dz] = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const len2 = dx * dx + dy * dy + dz * dz || 1e-9;
  return (x, y, z) => {
    const px = x - a[0];
    const py = y - a[1];
    const pz = z - a[2];
    const t = Math.max(0, Math.min(1, (px * dx + py * dy + pz * dz) / len2));
    return Math.sqrt((px - dx * t) ** 2 + (py - dy * t) ** 2 + (pz - dz * t) ** 2) - (ra + (rb - ra) * t);
  };
}

/** Rounded box. */
export function block(c: V3, half: V3, r: number): Sdf {
  return (x, y, z) => {
    const qx = Math.abs(x - c[0]) - half[0] + r;
    const qy = Math.abs(y - c[1]) - half[1] + r;
    const qz = Math.abs(z - c[2]) - half[2] + r;
    return Math.sqrt(Math.max(qx, 0) ** 2 + Math.max(qy, 0) ** 2 + Math.max(qz, 0) ** 2) + Math.min(Math.max(qx, qy, qz), 0) - r;
  };
}

/** Ring lying flat in XZ, optionally squashed front to back. */
export function ringY(c: V3, R: number, r: number, squash = 1): Sdf {
  return (x, y, z) => Math.sqrt((Math.sqrt((x - c[0]) ** 2 + ((z - c[2]) / squash) ** 2) - R) ** 2 + (y - c[1]) ** 2) - r;
}

/** Everything on the side the normal points away from: `plane([0,1,0], h)` keeps y < h. */
export function plane(n: V3, h: number): Sdf {
  const l = Math.hypot(...n);
  return (x, y, z) => (x * n[0] + y * n[1] + z * n[2]) / l - h;
}

/**
 * A lock of hair, ribbon or horn: a tapered tube through `pts`. `flat` < 1
 * squashes it along the direction `up` for ribbon-like locks.
 */
export function lock(pts: V3[], radius: (t: number) => number, steps = 7): Sdf {
  const curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)));
  const p = curve.getPoints(steps);
  const r = p.map((_, i) => radius(i / steps));
  const mid = new THREE.Box3().setFromPoints(p).getCenter(new THREE.Vector3());
  const bound = Math.max(...p.map((q, i) => q.distanceTo(mid) + r[i]));
  const segs = p.slice(1).map((q, i) => limb([p[i].x, p[i].y, p[i].z], [q.x, q.y, q.z], r[i], r[i + 1]));
  return (x, y, z) => {
    // Far away the bounding sphere is a good enough answer, and much cheaper.
    const far = Math.sqrt((x - mid.x) ** 2 + (y - mid.y) ** 2 + (z - mid.z) ** 2) - bound;
    if (far > 0.12) return far;
    let d = Infinity;
    for (const s of segs) d = Math.min(d, s(x, y, z));
    return d;
  };
}

/** Fat at the root, full through the middle, fine at the tip. */
export const taper = (r: number, tip = 0.15) => (t: number) => r * (tip + (1 - tip) * Math.sqrt(Math.max(0, 1 - t ** 2.2)) * (0.75 + 0.25 * Math.sin(Math.min(1, t * 2.2) * Math.PI * 0.5)));

// ------------------------------------------------------------------ combining

/** Union with a soft seam of width k. */
export function blend(k: number, ...parts: Sdf[]): Sdf {
  return (x, y, z) => {
    let d = parts[0](x, y, z);
    for (let i = 1; i < parts.length; i++) {
      const e = parts[i](x, y, z);
      const h = Math.max(k - Math.abs(d - e), 0) / k;
      d = Math.min(d, e) - h * h * k * 0.25;
    }
    return d;
  };
}

export function carve(k: number, base: Sdf, ...cuts: Sdf[]): Sdf {
  return (x, y, z) => {
    let d = base(x, y, z);
    for (const c of cuts) {
      const e = -c(x, y, z);
      const h = Math.max(k - Math.abs(d - e), 0) / k;
      d = Math.max(d, e) + h * h * k * 0.25;
    }
    return d;
  };
}

export function overlap(k: number, a: Sdf, ...rest: Sdf[]): Sdf {
  return carve(k, a, ...rest.map((s): Sdf => (x, y, z) => -s(x, y, z)));
}

export function inflate(s: Sdf, r: number): Sdf {
  return (x, y, z) => s(x, y, z) - r;
}

/** Pushes the surface out by a function of position: folds, ribs, dimples. */
export function ripple(s: Sdf, amount: (x: number, y: number, z: number) => number): Sdf {
  return (x, y, z) => {
    const d = s(x, y, z);
    return d > 0.15 ? d : d - amount(x, y, z);
  };
}

/** Mirrors a shape built on the +x side onto both sides. */
export function mirror(s: Sdf): Sdf {
  return (x, y, z) => s(Math.abs(x), y, z);
}

export function place(s: Sdf, pos: V3, rot: V3 = [0, 0, 0], scale = 1): Sdf {
  const m = new THREE.Matrix4().compose(new THREE.Vector3(...pos), new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)), new THREE.Vector3(scale, scale, scale)).invert().elements;
  return (x, y, z) => s(m[0] * x + m[4] * y + m[8] * z + m[12], m[1] * x + m[5] * y + m[9] * z + m[13], m[2] * x + m[6] * y + m[10] * z + m[14]) * scale;
}

// ------------------------------------------------------------------ meshing

export interface SculptOptions {
  /** Grid spacing. Smaller keeps finer features; cost grows with the square. */
  cell?: number;
  /** Region to mesh; must contain the whole shape. */
  min: V3;
  max: V3;
}

const EDGES: [number, number][] = [
  [0, 1], [2, 3], [4, 5], [6, 7],
  [0, 2], [1, 3], [4, 6], [5, 7],
  [0, 4], [1, 5], [2, 6], [3, 7],
];

export function sculpt(sdf: Sdf, opts: SculptOptions): THREE.BufferGeometry {
  const cell = opts.cell ?? 0.022;
  const [ox, oy, oz] = opts.min.map((n) => n - cell * 1.5);
  const nx = Math.ceil((opts.max[0] - ox) / cell) + 2;
  const ny = Math.ceil((opts.max[1] - oy) / cell) + 2;
  const nz = Math.ceil((opts.max[2] - oz) / cell) + 2;
  const at = (i: number, j: number, k: number) => i + nx * (j + ny * k);
  const val = new Float32Array(nx * ny * nz).fill(NaN);
  const field = (i: number, j: number, k: number): number => {
    const o = at(i, j, k);
    let d = val[o];
    if (d !== d) val[o] = d = sdf(ox + i * cell, oy + j * cell, oz + k * cell);
    return d;
  };

  const cells = new Int32Array(nx * ny * nz).fill(-1);
  const pos: number[] = [];
  const active: number[] = [];
  const corner = new Float32Array(8);
  const B = 4;
  const reach = B * cell * 0.87 * 1.7;
  for (let bk = 0; bk < nz - 1; bk += B) {
    for (let bj = 0; bj < ny - 1; bj += B) {
      for (let bi = 0; bi < nx - 1; bi += B) {
        // Skip whole blocks the surface can't reach.
        if (Math.abs(sdf(ox + (bi + B / 2) * cell, oy + (bj + B / 2) * cell, oz + (bk + B / 2) * cell)) > reach) continue;
        for (let k = bk; k < Math.min(bk + B, nz - 1); k++) {
          for (let j = bj; j < Math.min(bj + B, ny - 1); j++) {
            for (let i = bi; i < Math.min(bi + B, nx - 1); i++) {
              let mask = 0;
              for (let c = 0; c < 8; c++) {
                corner[c] = field(i + (c & 1), j + ((c >> 1) & 1), k + (c >> 2));
                if (corner[c] < 0) mask |= 1 << c;
              }
              if (mask === 0 || mask === 255) continue;
              let sx = 0, sy = 0, sz = 0, n = 0;
              for (const [a, b] of EDGES) {
                if (corner[a] < 0 === corner[b] < 0) continue;
                const t = corner[a] / (corner[a] - corner[b]);
                sx += (a & 1) + ((b & 1) - (a & 1)) * t;
                sy += ((a >> 1) & 1) + (((b >> 1) & 1) - ((a >> 1) & 1)) * t;
                sz += (a >> 2) + ((b >> 2) - (a >> 2)) * t;
                n++;
              }
              cells[at(i, j, k)] = pos.length / 3;
              active.push(i, j, k);
              pos.push(ox + (i + sx / n) * cell, oy + (j + sy / n) * cell, oz + (k + sz / n) * cell);
            }
          }
        }
      }
    }
  }

  // Pull vertices onto the surface and read normals off the field.
  const count = pos.length / 3;
  const nor = new Float32Array(count * 3);
  const e = cell * 0.35;
  for (let v = 0; v < count; v++) {
    let x = pos[v * 3], y = pos[v * 3 + 1], z = pos[v * 3 + 2];
    let gx = 0, gy = 1, gz = 0;
    for (let pass = 0; pass < 2; pass++) {
      gx = sdf(x + e, y, z) - sdf(x - e, y, z);
      gy = sdf(x, y + e, z) - sdf(x, y - e, z);
      gz = sdf(x, y, z + e) - sdf(x, y, z - e);
      const g = Math.sqrt(gx * gx + gy * gy + gz * gz) || 1;
      if (pass === 0) {
        const slope = Math.max(0.5, g / (2 * e));
        const move = Math.max(-cell * 0.6, Math.min(cell * 0.6, sdf(x, y, z) / slope));
        x -= (gx / g) * move;
        y -= (gy / g) * move;
        z -= (gz / g) * move;
      } else {
        nor.set([gx / g, gy / g, gz / g], v * 3);
      }
    }
    pos[v * 3] = x;
    pos[v * 3 + 1] = y;
    pos[v * 3 + 2] = z;
  }

  const index: number[] = [];
  const quad = (a: number, b: number, c: number, d: number, flip: boolean) => {
    if (a < 0 || b < 0 || c < 0 || d < 0) return;
    if (flip) index.push(a, c, b, a, d, c);
    else index.push(a, b, c, a, c, d);
  };
  for (let v = 0; v < active.length; v += 3) {
    const [i, j, k] = [active[v], active[v + 1], active[v + 2]];
    const d0 = field(i, j, k) < 0;
    if (j > 0 && k > 0 && d0 !== field(i + 1, j, k) < 0) quad(cells[at(i, j - 1, k - 1)], cells[at(i, j, k - 1)], cells[at(i, j, k)], cells[at(i, j - 1, k)], !d0);
    if (i > 0 && k > 0 && d0 !== field(i, j + 1, k) < 0) quad(cells[at(i - 1, j, k - 1)], cells[at(i - 1, j, k)], cells[at(i, j, k)], cells[at(i, j, k - 1)], !d0);
    if (i > 0 && j > 0 && d0 !== field(i, j, k + 1) < 0) quad(cells[at(i - 1, j - 1, k)], cells[at(i, j - 1, k)], cells[at(i, j, k)], cells[at(i - 1, j, k)], !d0);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  geo.setIndex(index);
  return geo;
}

/** How open the space above a surface point is: 1 in the clear, toward 0 in creases. */
export function occlusion(sdf: Sdf, x: number, y: number, z: number, nx: number, ny: number, nz: number): number {
  let occ = 0;
  let w = 1;
  for (const h of [0.03, 0.08, 0.16]) {
    occ += Math.max(0, h - sdf(x + nx * h, y + ny * h, z + nz * h)) * w;
    w *= 0.6;
  }
  return Math.max(0, 1 - occ * 6);
}

/** Distance from `from` along `dir` to where a ray coming in from outside first meets the surface. */
export function project(sdf: Sdf, from: THREE.Vector3, dir: THREE.Vector3, far: number): number {
  let t = far;
  for (let i = 0; i < 48 && t > 0; i++) {
    const d = sdf(from.x + dir.x * t, from.y + dir.y * t, from.z + dir.z * t);
    if (d < 0.0008) break;
    t -= d * 0.8;
  }
  return Math.max(0, t);
}
