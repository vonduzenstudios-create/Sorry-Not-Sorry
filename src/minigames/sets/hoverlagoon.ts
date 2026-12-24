import * as THREE from 'three';
import { cachedModel, Model } from '../../render/model';
import { blend, ellipsoid, limb, type Sdf, type V3 } from '../../render/sculpt';
import { toon } from '../../render/toon';
import { boulder, bulbs, bush, Crowd, painted, repeat, sea, seeded, stage, turned, type Placement } from './stagecraft';

/* Hover Race: a glowing raceway strung between the islands of a tropical lagoon. */

export const SEA_Y = -3;

/**
 * The line `off` units to the side of a closed centerline, with the folds that
 * appear inside tight bends pulled tight. Positive is left of travel.
 */
function offsetLine(pts: THREE.Vector3[], tan: THREE.Vector3[], off: number): THREE.Vector3[] {
  const n = pts.length;
  const raw = pts.map((p, i) => new THREE.Vector3(p.x + tan[i].z * off, 0, p.z - tan[i].x * off));
  const reach = Math.abs(off) * 0.985;
  const ok = raw.map((q) => pts.every((p) => Math.hypot(p.x - q.x, p.z - q.z) >= reach));
  const out = raw.map((q) => q.clone());
  for (let i = 0; i < n; i++) {
    if (ok[i]) continue;
    let a = i;
    let b = i;
    while (!ok[(a + n) % n] && i - a < n) a--;
    while (!ok[b % n] && b - i < n) b++;
    out[i].copy(raw[(a + n) % n]).lerp(raw[b % n], (i - a) / (b - a));
  }
  return out;
}

/** Joins two lines (at their own heights) into a closed ribbon. */
function ribbon(a: THREE.Vector3[], ya: number, b: THREE.Vector3[], yb: number, repeatV = 1): THREE.BufferGeometry {
  const n = a.length;
  const pos: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  for (let i = 0; i <= n; i++) {
    const [p, q] = [a[i % n], b[i % n]];
    pos.push(p.x, ya, p.z, q.x, yb, q.z);
    uv.push(0, (i / n) * repeatV, 1, (i / n) * repeatV);
    if (i < n) idx.push(i * 2, i * 2 + 2, i * 2 + 1, i * 2 + 1, i * 2 + 2, i * 2 + 3);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

function roadPaint(): THREE.CanvasTexture {
  const tex = painted('lagoon:road', 512, 1024, (g, w, h) => {
    const r = seeded(6);
    g.fillStyle = '#3a3f7d';
    g.fillRect(0, 0, w, h);
    // Hex-plate panels, each a shade of its own.
    for (let y = 0; y < 8; y++) for (let x = 0; x < 4; x++) {
      const k = r() * 0.16;
      g.fillStyle = r() < 0.5 ? `rgba(120,140,255,${k})` : `rgba(10,10,50,${k})`;
      g.fillRect(x * 128 + 3, y * 128 + 3, 122, 122);
      g.strokeStyle = 'rgba(14,14,54,0.55)';
      g.lineWidth = 4;
      g.strokeRect(x * 128, y * 128, 128, 128);
      g.fillStyle = 'rgba(190,205,255,0.35)';
      for (const [dx, dy] of [[14, 14], [114, 14], [14, 114], [114, 114]]) g.fillRect(x * 128 + dx - 3, y * 128 + dy - 3, 6, 6);
    }
    // Racing line, lane dashes and edge stripes.
    g.fillStyle = 'rgba(8,8,36,0.22)';
    g.fillRect(w * 0.34, 0, w * 0.32, h);
    g.fillStyle = '#f4f0ff';
    for (let y = 0; y < 4; y++) for (const x of [0.333, 0.667]) g.fillRect(w * x - 5, y * 256 + 60, 10, 110);
    g.fillStyle = '#ffce4a';
    for (const x of [0.045, 0.94]) g.fillRect(w * x, 0, 9, h);
  });
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function palm(seed: number): THREE.Mesh {
  return cachedModel(`lagoon:palm:${seed}`, () => {
    const m = new Model();
    const lean = 0.5 + (seed % 3) * 0.45;
    const curve = new THREE.CatmullRomCurve3([new THREE.Vector3(0, -0.2, 0), new THREE.Vector3(lean * 0.25, 1.4, 0), new THREE.Vector3(lean * 0.7, 2.7, 0.1), new THREE.Vector3(lean * 1.25, 3.8, 0)]);
    const p = curve.getPoints(9);
    for (let i = 0; i < 9; i++) {
      const d = p[i + 1].clone().sub(p[i]);
      const q = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize()));
      const r = 0.2 - i * 0.012;
      m.add(new THREE.CylinderGeometry(r * 1.12, r * 0.88, d.length() * 1.06, 16), i % 2 ? 0xa87448 : 0x94623a, { at: p[i].clone().add(p[i + 1]).multiplyScalar(0.5).toArray() as V3, rot: [q.x, q.y, q.z], finish: 'wood' });
    }
    const top = p[9];
    const tip = new THREE.Color(0xb8e04a);
    for (let k = 0; k < 11; k++) {
      const a = (k / 11) * Math.PI * 2 + seed;
      const L = 1.9 + (k % 3) * 0.25;
      const droop = 0.9 + (k % 2) * 0.5;
      // A frond: midrib plus paired leaflets, drooping along a parabola.
      const pos: number[] = [];
      const at = (t: number) => new THREE.Vector3(Math.cos(a) * L * t, 0.75 * t - droop * 1.6 * t * t, Math.sin(a) * L * t);
      const across = new THREE.Vector3(-Math.sin(a), 0, Math.cos(a));
      for (let j = 0; j < 11; j++) {
        const t = (j + 0.6) / 11.5;
        const wide = 0.52 * Math.sin(Math.min(1, t * 1.15 + 0.12) * Math.PI) ** 0.7;
        const [c0, c1] = [at(t), at(t + 0.085)];
        for (const s of [-1, 1]) {
          const end = at(t + 0.13).addScaledVector(across, s * wide).add(new THREE.Vector3(0, -wide * 0.35, 0));
          for (const tri of [[c0, c1, end], [c1, c0, end]]) for (const v of tri) pos.push(v.x, v.y, v.z);
        }
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      geo.computeVertexNormals();
      const nor = geo.getAttribute('normal');
      for (let v = 0; v < nor.count; v++) nor.setXYZ(v, nor.getX(v) * 0.3, Math.abs(nor.getY(v)) + 0.6, nor.getZ(v) * 0.3);
      geo.normalizeNormals();
      m.add(geo, k % 2 ? 0x2f9a48 : 0x43b04a, { at: top.toArray() as V3, roughness: 0.55, paint: (c, x, _y, z) => void c.lerp(tip, Math.min(1, Math.hypot(x, z) / L) * 0.45) });
    }
    for (let k = 0; k < 4; k++) m.add(new THREE.SphereGeometry(0.15, 16, 12), 0x7a4a28, { at: [top.x + Math.cos(k * 1.7) * 0.2, top.y - 0.12, top.z + Math.sin(k * 1.7) * 0.2], finish: 'fur' });
    return m;
  });
}

/** Sandy island with a grassy crown. `sq` squashes it front to back. */
function island(r: number, sq: number, seed: number): THREE.Mesh {
  return cachedModel(`lagoon:isle:${r}:${sq}:${seed}`, () => {
    const wob = (a: number) => 1 + 0.07 * Math.sin(a * 3 + seed) + 0.05 * Math.sin(a * 5 + seed * 2);
    const grass = new THREE.Color(0x4faa3e);
    const wet = new THREE.Color(0xc9975a);
    const sand: Sdf = (x, y, z) => {
      const q = Math.hypot(x, z / sq) / (r * wob(Math.atan2(z / sq, x)));
      const h = q < 1.25 ? 1.5 * (1 - q * q) ** 1 * (q < 1 ? 1 : 0.6) + (q < 0.72 ? 0.28 * THREE.MathUtils.smoothstep(0.72 - q, 0, 0.06) : 0) : -0.9;
      return (y - h) * 0.7;
    };
    return new Model().sculpt((x, y, z) => Math.max(sand(x, y, z), -0.6 - y), 0xf2d08c, {
      cell: Math.max(0.14, r * 0.06), min: [-r * 1.4, -0.7, -r * sq * 1.4], max: [r * 1.4, 2.1, r * sq * 1.4], finish: 'earth',
      paint: (c, x, y, z) => {
        const q = Math.hypot(x, z / sq) / (r * wob(Math.atan2(z / sq, x)));
        c.lerp(wet, THREE.MathUtils.smoothstep(-y, -0.35, 0));
        c.lerp(grass, THREE.MathUtils.smoothstep(0.75 - q + Math.sin(x * 5) * Math.sin(z * 5) * 0.02, 0, 0.05));
      },
    });
  });
}

function hut(roof: number, wall: number): THREE.Mesh {
  return cachedModel(`lagoon:hut:${roof}:${wall}`, () => {
    const m = new Model();
    m.add(new THREE.CylinderGeometry(1.05, 1.1, 0.18, 36), 0xa06a40, { at: [0, 0.1, 0], finish: 'wood' });
    m.add(new THREE.CylinderGeometry(0.78, 0.82, 1.1, 36), wall, { at: [0, 0.72, 0], finish: 'plaster' });
    const straw = new THREE.Color(roof).multiplyScalar(0.6);
    for (let i = 0; i < 4; i++) m.add(turned([[0, 0.3], [1.16 - i * 0.29, -0.06], [1.22 - i * 0.29, 0], [0, 0.45]], 40), roof, { at: [0, 1.22 + i * 0.32, 0], finish: 'fur', paint: (c, x, _y, z) => void c.lerp(straw, 0.35 + 0.35 * Math.sin(Math.atan2(z, x) * 32)) });
    m.add(new THREE.SphereGeometry(0.13, 16, 10), 0xffc53d, { at: [0, 2.66, 0], finish: 'metal' });
    m.add(new THREE.BoxGeometry(0.44, 0.74, 0.12), 0x5a3a78, { at: [0, 0.55, 0.77], finish: 'wood' });
    for (const s of [-1, 1]) m.add(new THREE.SphereGeometry(0.16, 20, 12), 0xffe08a, { at: [s * 0.55, 0.85, 0.58], scale: [1, 1, 0.4], rot: [0, s * 0.75, 0], glow: 1 });
    return m;
  });
}

function lighthouse(): THREE.Mesh {
  return cachedModel('lagoon:light', () => {
    const m = new Model();
    for (let i = 0; i < 6; i++) m.add(new THREE.CylinderGeometry(0.98 - (i + 1) * 0.075, 0.98 - i * 0.075, 0.78, 40), i % 2 ? 0xfff4e2 : 0xe8483c, { at: [0, 0.39 + i * 0.76, 0], finish: 'plaster' });
    m.add(new THREE.CylinderGeometry(0.86, 0.68, 0.2, 40), 0x36406a, { at: [0, 4.64, 0] });
    for (let i = 0; i < 14; i++) m.add(new THREE.CylinderGeometry(0.02, 0.02, 0.34, 6), 0x36406a, { at: [Math.cos(i * 0.449) * 0.78, 4.9, Math.sin(i * 0.449) * 0.78] });
    m.add(new THREE.TorusGeometry(0.78, 0.028, 8, 40), 0xffc53d, { at: [0, 5.08, 0], rot: [Math.PI / 2, 0, 0], finish: 'metal' });
    m.add(new THREE.CylinderGeometry(0.4, 0.4, 0.62, 28), 0xffe9a0, { at: [0, 5.05, 0], glow: 2.4 });
    m.add(new THREE.ConeGeometry(0.62, 0.62, 36), 0xe8483c, { at: [0, 5.66, 0] });
    m.add(new THREE.SphereGeometry(0.1, 14, 10), 0xffc53d, { at: [0, 6, 0], finish: 'metal' });
    m.add(new THREE.BoxGeometry(0.46, 0.8, 0.14), 0x36406a, { at: [0, 0.4, 0.92], finish: 'wood' });
    return m;
  });
}

function sailboat(color: number): THREE.Mesh {
  return cachedModel(`lagoon:sail:${color}`, () => {
    const m = new Model();
    const hull: Sdf = (x, y, z) => Math.max(ellipsoid([0, 0.42, 0], [0.56, 0.72, 1.55])(x, y, z), y - 0.34 - z * z * 0.09, -ellipsoid([0, 0.55, 0], [0.42, 0.5, 1.32])(x, y, z));
    const trim = new THREE.Color(0xfff4e2);
    m.sculpt(hull, color, { cell: 0.07, min: [-0.65, -0.35, -1.7], max: [0.65, 0.75, 1.7], roughness: 0.3, paint: (c, _x, y, z) => void (y - z * z * 0.09 > 0.2 && c.copy(trim)) });
    m.add(new THREE.BoxGeometry(0.76, 0.06, 2.0), 0xc08a50, { at: [0, 0.2, 0], finish: 'wood', grain: 'z' });
    m.add(new THREE.CylinderGeometry(0.045, 0.06, 3.2, 12), 0x8a5a34, { at: [0, 1.8, 0.2], finish: 'wood' });
    const sail = (pts: [number, number][], belly: number, c: number, z: number) => {
      const g = new THREE.BufferGeometry();
      // Subdivide by hand so the cloth can fill with wind.
      const [A, B, C] = pts;
      const N = 8;
      const v: number[] = [];
      const P = (i: number, j: number) => {
        const [u, w] = [i / N, j / N];
        const x = A[0] + (B[0] - A[0]) * u + (C[0] - A[0]) * w;
        const y = A[1] + (B[1] - A[1]) * u + (C[1] - A[1]) * w;
        return [Math.sin(Math.min(1, (u + w) * 0.9) * Math.PI) * belly * (1 - w * 0.6), y, x];
      };
      for (let i = 0; i < N; i++) for (let j = 0; i + j < N; j++) {
        const t = [[P(i, j), P(i + 1, j), P(i, j + 1)]];
        if (i + j < N - 1) t.push([P(i + 1, j), P(i + 1, j + 1), P(i, j + 1)]);
        for (const [a, b, d] of t) v.push(...a, ...b, ...d, ...a, ...d, ...b);
      }
      g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
      g.computeVertexNormals();
      m.add(g, c, { at: [0, 0, z], finish: 'fabric', paint: (k, _x, y) => void (Math.floor(y * 2.2) % 2 && k.lerp(trim, 0.85)) });
    };
    sail([[0, 0.75], [-1.45, 0.75], [0, 3.25]], 0.32, color, 0.12);
    sail([[0, 0.75], [1.05, 0.75], [0, 2.8]], 0.24, 0xfff4e2, 0.3);
    return m;
  });
}

/** Hoverboard: swept deck, fins, thruster ring and a glowing keel. */
export function hoverboard(color: number): THREE.Mesh {
  return cachedModel(`lagoon:board:${color}`, () => {
    const m = new Model();
    const pale = new THREE.Color(0xffffff);
    const deck: Sdf = (x, y, z) => ellipsoid([0, 0.4, 0], [0.34 + 0.05 * Math.sin(z * 3), 0.085, 0.86])(x, y - 0.12 * Math.max(0, Math.abs(z) - 0.45) ** 1.4, z);
    m.sculpt(blend(0.05, deck, limb([0.26, 0.36, -0.55], [0.42, 0.3, -0.85], 0.06, 0.03), limb([-0.26, 0.36, -0.55], [-0.42, 0.3, -0.85], 0.06, 0.03)), color, { cell: 0.028, min: [-0.5, 0.18, -0.98], max: [0.5, 0.62, 0.98], roughness: 0.18, paint: (c, x) => void (Math.abs(x) < 0.05 && c.lerp(pale, 0.9)) });
    for (const z of [-0.4, 0.4]) {
      m.add(new THREE.CylinderGeometry(0.2, 0.24, 0.1, 28), 0x2a2f55, { at: [0, 0.29, z], finish: 'metal' });
      m.add(new THREE.TorusGeometry(0.19, 0.03, 10, 32), 0x7af6ff, { at: [0, 0.24, z], rot: [Math.PI / 2, 0, 0], glow: 3 });
    }
    m.add(new THREE.CylinderGeometry(0.09, 0.12, 0.2, 20), 0x2a2f55, { at: [0, 0.42, -0.92], rot: [Math.PI / 2, 0, 0], finish: 'metal' });
    m.add(new THREE.SphereGeometry(0.075, 14, 10), 0x7af6ff, { at: [0, 0.42, -1.0], glow: 3.5 });
    return m;
  });
}

/** Boost plate with three chevrons raised on it. The mesh itself pulses. */
export function boostPad(w: number): { base: THREE.Mesh; lights: THREE.Mesh } {
  const base = cachedModel(`lagoon:pad:${w}`, () => new Model().add(new THREE.BoxGeometry(w + 0.2, 0.05, 1.7), 0x20244e, { roughness: 0.3 }).add(new THREE.BoxGeometry(w + 0.2, 0.09, 0.09), 0xffc53d, { at: [0, 0.01, 0.84], finish: 'metal' }).add(new THREE.BoxGeometry(w + 0.2, 0.09, 0.09), 0xffc53d, { at: [0, 0.01, -0.84], finish: 'metal' }));
  const s = new THREE.Shape([[0, 0.34], [w * 0.42, -0.02], [w * 0.42, -0.24], [0, 0.1], [-w * 0.42, -0.24], [-w * 0.42, -0.02]].map(([x, y]) => new THREE.Vector2(x, y)));
  const geos = new THREE.ExtrudeGeometry(s, { depth: 0.03, bevelEnabled: false });
  geos.rotateX(Math.PI / 2);
  const lights = new THREE.Mesh(geos, new THREE.MeshBasicMaterial({ color: 0xff7a2a }));
  const g = lights.clone();
  g.position.z = 0.48;
  const h = lights.clone();
  h.position.z = -0.48;
  lights.position.y = 0.062;
  lights.add(g, h);
  return { base, lights };
}

export interface Lagoon {
  tick(t: number): void;
}

export function buildLagoon(scene: THREE.Scene, pts: THREE.Vector3[], tan: THREE.Vector3[], half: number): Lagoon {
  stage(scene, { sky: [0x5aa8ff, 0xffe2c8], sun: [-7, 14, 6], sunColor: 0xfff0d6, sunPower: 3, fill: [0xd2e6ff, 0x66b0b8, 0.5], reach: 30, center: [0, 0, -2] });
  // x, z, radius, squash
  const isles: [number, number, number, number][] = [[3.6, -1.2, 5, 0.46], [-11.4, 0.4, 2.7, 0.85], [-22.5, -13.5, 5.6, 0.7], [20.5, -16.5, 6.4, 0.6], [24.5, 9.5, 4, 0.8], [-23, 11, 3.4, 0.8], [-3, -19.5, 5.2, 0.5], [9.5, 13.6, 2.6, 0.5]];
  const lake = sea(260, SEA_Y, {
    kind: 'water', deep: 0x0560a8, shallow: 0x2fd0cf, crest: 0xffffff, scale: 0.33, speed: 0.5, wave: 0.34, roughness: 0.14,
    shores: isles.map(([x, z, r, q]) => [x, z, r, 1 / q]),
  });
  scene.add(lake);

  // ---- the raceway
  const line = (off: number) => offsetLine(pts, tan, off);
  const [L, R] = [line(half), line(-half)];
  const [Lo, Ro] = [line(half + 0.42), line(-half - 0.42)];
  const [Li, Ri] = [line(half * 0.55), line(-half * 0.55)];
  const road = new THREE.Mesh(ribbon(R, 0, L, 0, 22), toon(0xffffff, { map: roadPaint(), roughness: 0.32 }));
  road.receiveShadow = true;
  road.castShadow = true;
  scene.add(road);
  const m = new Model();
  const strip = (a: THREE.Vector3[], ya: number, b: THREE.Vector3[], yb: number, color: number, o: { glow?: number; roughness?: number } = {}) => m.add(ribbon(a, ya, b, yb), color, { roughness: 0.35, ...o });
  for (const [inner, outer, flip] of [[L, Lo, 1], [R, Ro, -1]] as const) {
    const s = (a: THREE.Vector3[], ya: number, b: THREE.Vector3[], yb: number, c: number, o = {}) => (flip > 0 ? strip(a, ya, b, yb, c, o) : strip(b, yb, a, ya, c, o));
    s(inner, 0, inner, 0.2, 0xe9ecff);
    s(inner, 0.2, outer, 0.2, 0xe9ecff);
    s(outer, 0.2, outer, -0.12, 0xe9ecff);
    s(outer, -0.12, outer, -0.22, flip > 0 ? 0x4af0ff : 0xff5fc0, { glow: 2.2 });
    s(outer, -0.22, flip > 0 ? Li : Ri, -0.85, 0x31366e);
  }
  strip(Li, -0.85, Ri, -0.85, 0x252a58);
  const deck = m.mesh();
  scene.add(deck);
  // Painted curb blocks along the lip.
  const curb = cachedModel('lagoon:curb', () => new Model().add(new THREE.BoxGeometry(0.34, 0.1, 1), 0xffffff, { roughness: 0.3 }));
  const blocks: Placement[] = [];
  for (const edge of [line(half + 0.21), line(-half - 0.21)]) {
    // Even spacing along the edge itself.
    const ring = new THREE.CatmullRomCurve3(edge.filter((p, i) => p.distanceTo(edge[(i + 1) % edge.length]) > 0.04), true, 'centripetal');
    const n = Math.round(ring.getLength() / 0.92 / 2) * 2;
    const step = ring.getSpacedPoints(n);
    for (let i = 0; i < n; i++) {
      const d = step[i + 1].clone().sub(step[i]);
      blocks.push({ at: [(step[i].x + step[i + 1].x) / 2, 0.215, (step[i].z + step[i + 1].z) / 2], rot: Math.atan2(d.x, d.z), scale: [1, 1, d.length() * 0.96], color: i % 2 ? 0xf23d4f : 0xffffff });
    }
  }
  scene.add(repeat(curb, blocks));
  // Pylons down to the sea bed.
  const pylon = cachedModel('lagoon:pylon', () => {
    const p = new Model();
    p.add(turned([[0.36, -4], [0.3, -1.6], [0.42, -0.95], [0.95, -0.72], [0, -0.7]], 28), 0xdfe4ff, { roughness: 0.4 });
    p.add(new THREE.TorusGeometry(0.42, 0.06, 10, 32), 0x4af0ff, { at: [0, -1.9, 0], rot: [Math.PI / 2, 0, 0], glow: 2.4 });
    p.add(new THREE.TorusGeometry(0.5, 0.13, 10, 32), 0xffa52e, { at: [0, -2.98, 0], rot: [Math.PI / 2, 0, 0], roughness: 0.4 });
    return p;
  });
  scene.add(repeat(pylon, Array.from({ length: 16 }, (_, k) => pts[Math.round((k / 16) * pts.length + 6) % pts.length]).map((p) => ({ at: [p.x, 0, p.z] as V3 }))));

  // ---- start gate
  const yaw = Math.atan2(tan[0].x, tan[0].z);
  const start = new THREE.Group();
  const check = painted('lagoon:check', 256, 64, (g) => {
    for (let x = 0; x < 16; x++) for (let y = 0; y < 4; y++) {
      g.fillStyle = (x + y) % 2 ? '#14163a' : '#ffffff';
      g.fillRect(x * 16, y * 16, 16, 16);
    }
  });
  const lineMesh = new THREE.Mesh(new THREE.PlaneGeometry(half * 2 - 0.05, 1.15), toon(0xffffff, { map: check, roughness: 0.4 }));
  lineMesh.rotation.x = -Math.PI / 2;
  lineMesh.position.y = 0.012;
  lineMesh.receiveShadow = true;
  const gate = cachedModel(`lagoon:gate:${half}`, () => {
    const g = new Model();
    const x = half + 0.75;
    for (const s of [-1, 1]) {
      g.add(new THREE.CylinderGeometry(0.17, 0.24, 2.9, 24), 0xe9ecff, { at: [s * x, 1.3, 0], roughness: 0.3 });
      for (const y of [0.6, 1.3, 2]) g.add(new THREE.TorusGeometry(0.21, 0.035, 8, 28), s > 0 ? 0x4af0ff : 0xff5fc0, { at: [s * x, y, 0], rot: [Math.PI / 2, 0, 0], glow: 2.2 });
      g.add(new THREE.SphereGeometry(0.28, 24, 16), 0xffc53d, { at: [s * x, 2.95, 0], finish: 'metal' });
    }
    const pts2 = Array.from({ length: 17 }, (_, i) => new THREE.Vector3((i / 8 - 1) * x, 2.7 + Math.sin((i / 16) * Math.PI) * 0.75, 0));
    const arc = new THREE.CatmullRomCurve3(pts2);
    g.add(new THREE.TubeGeometry(arc, 48, 0.11, 10), 0x31366e, { roughness: 0.3 });
    for (let i = 0; i < 12; i++) {
      const a = arc.getPointAt((i + 0.5) / 12);
      const t = arc.getTangentAt((i + 0.5) / 12);
      for (const k of [0, 1]) g.add(new THREE.BoxGeometry(0.44, 0.24, 0.1), (i + k) % 2 ? 0x14163a : 0xffffff, { at: [a.x, a.y - 0.24 - k * 0.23, 0], rot: [0, 0, Math.atan2(t.y, t.x)], finish: 'fabric' });
    }
    return g;
  });
  start.add(lineMesh, gate);
  start.position.copy(pts[0]);
  start.rotation.y = yaw;
  scene.add(start);

  // ---- islands and their dressing
  isles.forEach(([x, z, r, q], i) => {
    const isle = island(r, q, i);
    isle.position.set(x, SEA_Y, z);
    scene.add(isle);
  });
  const place = (mesh: THREE.Mesh, x: number, y: number, z: number, s = 1, ry = 0) => {
    mesh.position.set(x, SEA_Y + y, z);
    mesh.scale.setScalar(s);
    mesh.rotation.y = ry;
    scene.add(mesh);
    return mesh;
  };
  const r = seeded(40);
  const spots: [number, number, number][] = [[1, -0.9, 0], [6.6, -1.4, 1], [-12.4, -0.3, 2], [-10.2, 1.5, 0], [-24.5, -14, 1], [-20.2, -12.6, 2], [-21.5, -15.6, 0], [17.6, -17.4, 1], [23.6, -17.2, 0], [21.4, -14.8, 2], [25.4, 8.6, 1], [23, 10.4, 0], [-23.8, 11.6, 2], [-22, 10.2, 1], [-5.4, -19.6, 0], [-0.4, -20, 1], [9.2, 13.4, 2]];
  for (const [x, z, k] of spots) place(palm(k), x, 1.15, z, 0.72 + r() * 0.22, r() * 6.3);
  place(lighthouse(), 3.9, 1.5, -1.4, 0.8, 0.2);
  place(hut(0xe8b04a, 0xff8a6a), -22.4, 1.55, -13.2, 0.95, 0.6);
  place(hut(0xd89a3e, 0x6ac8c0), 20, 1.6, -15.9, 1.05, -0.3);
  place(hut(0xe8b04a, 0xb58aff), 23.1, 1.3, -14.2, 0.8, -0.6);
  place(hut(0xd89a3e, 0xffc65a), -2.9, 1.55, -18.9, 0.9, 0.1);
  const stones: Placement[] = [];
  const shrubs: Placement[] = [];
  isles.forEach(([x, z, rad, q]) => {
    for (let k = 0; k < 6; k++) {
      const a = r() * 6.3;
      stones.push({ at: [x + Math.cos(a) * rad * 1.02, SEA_Y + 0.05, z + Math.sin(a) * rad * q * 1.02], rot: [r(), r() * 6, r()], scale: 0.5 + r() * 0.7 });
    }
    for (let k = 0; k < 4; k++) {
      const a = r() * 6.3;
      const d = 0.35 + r() * 0.25;
      shrubs.push({ at: [x + Math.cos(a) * rad * d, SEA_Y + 1.5 * (1 - d * d) + 0.15, z + Math.sin(a) * rad * q * d], rot: r() * 6, scale: 0.7 + r() * 0.5 });
    }
  });
  scene.add(repeat(boulder(0xa89c94, 2), stones), repeat(bush(0x3f9e48, 0xff5f8f, 3), shrubs));

  // A floating grandstand on the near shore of the start straight.
  const pier = cachedModel('lagoon:pier', () => {
    const p = new Model();
    for (let k = 0; k < 3; k++) for (let i = 0; i < 10; i++) p.add(new THREE.BoxGeometry(0.96, 0.14, 0.95), (i + k) % 2 ? 0xc98f55 : 0xb77c45, { at: [-4.5 + i, k * 0.45, -k], finish: 'wood', grain: 'x' });
    for (const x of [-4.8, 4.8]) {
      p.add(new THREE.CylinderGeometry(0.1, 0.12, 4.4, 14), 0x7a4e2e, { at: [x, 0.6, 0.4], finish: 'wood' });
      p.add(new THREE.SphereGeometry(0.17, 16, 10), 0xffc53d, { at: [x, 2.85, 0.4], finish: 'metal' });
    }
    for (let i = 0; i < 6; i++) p.add(new THREE.CylinderGeometry(0.3, 0.3, 1, 20), 0xff8a3a, { at: [-4.5 + i * 1.8, -0.2, 0.2], rot: [Math.PI / 2, 0, 0] });
    bulbs(p, [-4.8, 2.7, 0.4], [4.8, 2.7, 0.4], [0xffc466, 0xff8fc0, 0x7af0ff], 12, 0.6, 0.12, 2.4);
    return p;
  });
  const seats: Placement[] = [];
  const piers: [number, number, number][] = [[-7.4, -11.6, 0.15], [9.5, -13.2, -0.1]];
  for (const [x, z, ry] of piers) {
    const p = pier.clone();
    p.position.set(x, SEA_Y + 0.55, z);
    p.rotation.y = ry;
    scene.add(p);
    for (let k = 0; k < 3; k++) for (let i = 0; i < 10; i++) {
      if (r() < 0.12) continue;
      const v = new THREE.Vector3(-4.5 + i, 0.08 + k * 0.45, -k).applyAxisAngle(new THREE.Vector3(0, 1, 0), ry).add(p.position);
      seats.push({ at: v.toArray() as V3, rot: ry + (r() - 0.5) * 0.4, scale: 1.05 });
    }
  }
  const crowd = new Crowd(seats);
  scene.add(crowd);

  const boats = [0xf2553f, 0xffb02e, 0x3fa9f5, 0x8a5cff].map((c, i) => {
    const b = sailboat(c);
    b.userData.path = [[-26, 2, 1.6], [25, -5, 1.8], [12, -21, 2.5], [-12.5, 14.5, 1.6]][i];
    scene.add(b);
    return b;
  });

  return {
    tick(t) {
      lake.tick(t);
      crowd.tick(t, 0.5);
      boats.forEach((b, i) => {
        const [x, z, d] = b.userData.path as number[];
        const a = t * 0.16 + i * 2;
        b.position.set(x + Math.cos(a) * d, SEA_Y - 0.02 + Math.sin(t * 1.4 + i) * 0.08, z + Math.sin(a) * d * 0.7);
        b.rotation.set(Math.sin(t * 1.1 + i) * 0.05, -a, Math.sin(t * 0.9 + i) * 0.08);
      });
    },
  };
}
