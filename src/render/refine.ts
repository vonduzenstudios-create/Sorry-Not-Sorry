import * as THREE from 'three';
import { keep } from './release';

/*
 * Turns stock primitives into nicer ones: boxes and cylinders get bevelled
 * edges that catch the light, cones lose their needle tips, and coarse curves
 * get enough segments to look round. Deliberately faceted shapes (six sides
 * or fewer) and anything whose vertices were edited are left alone.
 */

const done = new WeakMap<THREE.BufferGeometry, THREE.BufferGeometry>();
const shared = new Map<string, THREE.BufferGeometry>();
const FULL = Math.PI * 2 - 1e-4;

type Params = Record<string, number | boolean | undefined>;

/**
 * Where `geo` sits relative to a freshly built `pristine` copy: a plain
 * offset, or null if it was reshaped or rotated and must not be replaced.
 */
function offsetFrom(geo: THREE.BufferGeometry, pristine: THREE.BufferGeometry): THREE.Vector3 | null {
  const a = geo.getAttribute('position');
  const b = pristine.getAttribute('position');
  if (!a || a.count !== b.count) return null;
  const off = new THREE.Vector3(a.getX(0) - b.getX(0), a.getY(0) - b.getY(0), a.getZ(0) - b.getZ(0));
  for (let i = 1; i < a.count; i++) {
    if (
      Math.abs(a.getX(i) - b.getX(i) - off.x) > 1e-4 ||
      Math.abs(a.getY(i) - b.getY(i) - off.y) > 1e-4 ||
      Math.abs(a.getZ(i) - b.getZ(i) - off.z) > 1e-4
    ) {
      return null;
    }
  }
  return off;
}

/**
 * Box with rounded edges. Unlike three's RoundedBoxGeometry it is indexed,
 * uses few triangles, and keeps BoxGeometry's six material groups and UVs.
 */
export function bevelBox(w: number, h: number, d: number, radius?: number, steps = 2): THREE.BufferGeometry {
  const min = Math.min(w, h, d);
  const r = Math.min(radius ?? Math.min(min * 0.22, 0.07), min / 2);
  const geo = new THREE.BoxGeometry(w, h, d, steps * 2 + 1, steps * 2 + 1, steps * 2 + 1);
  const pos = geo.getAttribute('position');
  const nor = geo.getAttribute('normal');
  const uv = geo.getAttribute('uv');
  const half = [w / 2, h / 2, d / 2];
  const inner = half.map((n) => n - r);
  const seg = steps * 2 + 1;
  // Grid lines 0..steps and steps+1..seg land on the bevel arcs.
  const arc = (k: number, i: number): number => {
    const near = k <= steps;
    const a = ((near ? steps - k : k - steps - 1) / steps) * (Math.PI / 4);
    return (near ? -1 : 1) * (inner[i] + Math.tan(a) * r);
  };
  const p = new THREE.Vector3();
  const c = new THREE.Vector3();
  const n = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    p.fromBufferAttribute(pos, i);
    n.fromBufferAttribute(nor, i);
    const face = Math.abs(n.x) > 0.5 ? 0 : Math.abs(n.y) > 0.5 ? 1 : 2;
    const from = [p.x, p.y, p.z];
    const v = [...from];
    for (let k = 0; k < 3; k++) {
      if (k === face) continue;
      v[k] = arc(Math.round((v[k] / (half[k] * 2) + 0.5) * seg), k);
    }
    p.set(v[0], v[1], v[2]);
    c.set(
      THREE.MathUtils.clamp(p.x, -inner[0], inner[0]),
      THREE.MathUtils.clamp(p.y, -inner[1], inner[1]),
      THREE.MathUtils.clamp(p.z, -inner[2], inner[2]),
    );
    n.copy(p).sub(c).normalize();
    p.copy(c).addScaledVector(n, r);
    pos.setXYZ(i, p.x, p.y, p.z);
    nor.setXYZ(i, n.x, n.y, n.z);
    // UVs follow the new positions so textures don't stretch across the bevel.
    // Stock box faces run U and V either way; keep each vertex's direction.
    const [iu, iv] = face === 0 ? [2, 1] : face === 1 ? [0, 2] : [0, 1];
    const run = (was: number, k: number) => ((was - 0.5) * from[k] >= 0 ? 1 : -1) * (p.getComponent(k) / (half[k] * 2)) + 0.5;
    uv.setXY(i, run(uv.getX(i), iu), run(uv.getY(i), iv));
  }
  geo.computeBoundingBox();
  return geo;
}

/** Solid of revolution with rounded rims, centred like CylinderGeometry. */
export function bevelCylinder(top: number, bottom: number, h: number, seg = 32, radius?: number, steps = 2): THREE.BufferGeometry {
  const r = Math.min(radius ?? Math.min(Math.max(top, bottom) * 0.18, h * 0.22, 0.06), h / 2.01);
  const pts: THREE.Vector2[] = [new THREE.Vector2(0, -h / 2)];
  const rim = (R: number, y: number, dir: 1 | -1) => {
    if (R < 1e-3) {
      if (dir > 0) pts.push(new THREE.Vector2(0, y));
      return;
    }
    const k = Math.min(r, R * 0.9);
    // Extra rings right beside the bevel keep the caps and sides flat-shaded.
    const cap = new THREE.Vector2((R - k) * 0.985, y);
    const side = new THREE.Vector2(R + (top - bottom) * dir * -0.02 * (k / h), y - dir * k * 1.08);
    pts.push(dir < 0 ? cap : side);
    for (let i = 0; i <= steps; i++) {
      const a = (i / steps) * (Math.PI / 2);
      const x = R - k + Math.sin(dir < 0 ? a : Math.PI / 2 - a) * k;
      const yy = y - dir * (k - Math.cos(dir < 0 ? a : Math.PI / 2 - a) * k);
      pts.push(new THREE.Vector2(x, yy));
    }
    pts.push(dir < 0 ? side : cap);
    if (dir > 0) pts.push(new THREE.Vector2(0, y));
  };
  rim(bottom, -h / 2, -1);
  rim(top, h / 2, 1);
  return new THREE.LatheGeometry(pts, seg);
}

function build(geo: THREE.BufferGeometry): THREE.BufferGeometry | null {
  const p = (geo as THREE.BufferGeometry & { parameters?: Params }).parameters;
  if (!p) return null;
  const num = (k: string, fallback = 0) => (typeof p[k] === 'number' ? (p[k] as number) : fallback);
  let pristine: THREE.BufferGeometry;
  let make: () => THREE.BufferGeometry;
  switch (geo.type) {
    case 'BoxGeometry': {
      const [w, h, d] = [num('width'), num('height'), num('depth')];
      if (num('widthSegments', 1) > 1 || num('heightSegments', 1) > 1 || num('depthSegments', 1) > 1) return null;
      if (Math.min(w, h, d) < 0.012) return null;
      pristine = new THREE.BoxGeometry(w, h, d);
      make = () => bevelBox(w, h, d, undefined, Math.min(w, h, d) > 0.25 ? 3 : 2);
      break;
    }
    case 'CylinderGeometry':
    case 'ConeGeometry': {
      const cone = geo.type === 'ConeGeometry';
      const top = cone ? 0 : num('radiusTop');
      const bottom = cone ? num('radius') : num('radiusBottom');
      const [h, seg] = [num('height'), num('radialSegments', 32)];
      if (seg <= 6 || p.openEnded || num('thetaLength', Math.PI * 2) < FULL || num('heightSegments', 1) > 1 || Math.max(top, bottom) < 0.02) return null;
      pristine = cone ? new THREE.ConeGeometry(bottom, h, seg) : new THREE.CylinderGeometry(top, bottom, h, seg);
      const smooth = Math.max(seg, Math.max(top, bottom) > 1 ? 64 : 28);
      // Cones get a small rounded tip instead of a needle point.
      make = () => bevelCylinder(cone ? bottom * 0.07 : top, bottom, h, smooth);
      break;
    }
    case 'SphereGeometry': {
      const [r, ws, hs] = [num('radius', 1), num('widthSegments', 32), num('heightSegments', 16)];
      if (ws <= 6) return null;
      const want = r > 0.6 ? 40 : r > 0.15 ? 28 : r > 0.05 ? 18 : 12;
      if (ws >= want && hs >= want / 2) return null;
      const rest = [num('phiStart'), num('phiLength', Math.PI * 2), num('thetaStart'), num('thetaLength', Math.PI)] as const;
      pristine = new THREE.SphereGeometry(r, ws, hs, ...rest);
      make = () => new THREE.SphereGeometry(r, Math.max(ws, want), Math.max(hs, Math.round(want * 0.6)), ...rest);
      break;
    }
    case 'CapsuleGeometry': {
      const [r, h, cs, rs] = [num('radius', 1), num('height', num('length', 1)), num('capSegments', 4), num('radialSegments', 8)];
      const [wantR, wantC] = r > 0.08 ? [24, 8] : r > 0.03 ? [16, 5] : [10, 3];
      if (rs <= 6 || (rs >= wantR && cs >= wantC)) return null;
      pristine = new THREE.CapsuleGeometry(r, h, cs, rs);
      make = () => new THREE.CapsuleGeometry(r, h, Math.max(cs, wantC), Math.max(rs, wantR));
      break;
    }
    case 'TorusGeometry': {
      const [R, r, rs, ts, arc] = [num('radius', 1), num('tube', 0.4), num('radialSegments', 12), num('tubularSegments', 48), num('arc', Math.PI * 2)];
      if (ts <= 6 || rs <= 4) return null;
      pristine = new THREE.TorusGeometry(R, r, rs, ts, arc);
      make = () => new THREE.TorusGeometry(R, r, Math.max(rs, r > 0.02 ? 14 : 8), Math.max(ts, R > 1.5 ? 72 : 40), arc);
      break;
    }
    default:
      return null;
  }
  const off = offsetFrom(geo, pristine);
  pristine.dispose();
  if (!off) return null;
  const key = `${geo.type}:${JSON.stringify(p)}:${off.x.toFixed(4)},${off.y.toFixed(4)},${off.z.toFixed(4)}`;
  let out = shared.get(key);
  if (!out) {
    out = make();
    if (off.lengthSq() > 1e-8) out.translate(off.x, off.y, off.z);
    shared.set(key, keep(out));
  }
  return out;
}

export function refineGeometry(geo: THREE.BufferGeometry): THREE.BufferGeometry {
  let out = done.get(geo);
  if (!out) {
    out = build(geo) ?? geo;
    done.set(geo, out);
  }
  return out;
}
