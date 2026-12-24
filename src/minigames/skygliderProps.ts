import * as THREE from 'three';
import { cachedModel, Model } from '../render/model';
import { bevelBox, bevelCylinder } from '../render/refine';
import { makeIsland } from '../render/props';
import { ball, blend, ellipsoid, overlap, ripple } from '../render/sculpt';
import { beam, broadleaf, conifer, cord, dice, scatter, sheet, smooth, type Spot } from './landscape';

/*
 * Sky Glider's airspace: stitched-silk wings, wind hoops and thunderheads over
 * an archipelago of floating islands and striped balloons.
 */

const GOLD = { finish: 'metal', roughness: 0.2, metalness: 0.75, glow: 0.12 } as const;

/** A ribbed silk wing in the pilot's color with its frame, control bar and rigging. Forward is +Z. */
export function makeGlider(color: number): THREE.Mesh {
  return cachedModel(`sky:glider:${color}`, () => {
    const m = new Model();
    const cream = new THREE.Color(0xfff1d6);
    const deep = new THREE.Color(color).multiplyScalar(0.5);
    const SPAN = 1.95;
    const wing = (k: number, v: number): [number, number, number] => {
      // k: -1..1 across the span, v: 0 at the trailing edge, 1 at the nose.
      const a = Math.abs(k);
      const lead = 1.3 - 1.75 * a ** 1.08;
      const batten = Math.abs(Math.sin(a * 4 * Math.PI));
      const trail = -0.32 - 0.36 * a + batten * 0.13 * (1 - a * 0.5);
      const z = trail + (lead - trail) * v;
      const puff = Math.sin(Math.PI * Math.min(1, v * 0.9 + 0.1)) * (0.13 + batten * 0.055) * (1 - a * 0.6);
      return [k * SPAN, 2.24 + puff - a * a * 0.14 + z * 0.1, z];
    };
    const paint = (c: THREE.Color, x: number, _y: number, z: number) => {
      const a = Math.abs(x) / SPAN;
      const lead = 1.3 - 1.75 * a ** 1.08;
      const v = (z + 0.32 + 0.36 * a) / (lead + 0.32 + 0.36 * a);
      if (a < 0.075 || (v > 0.5 && v < 0.68)) c.copy(cream);
      else if (v < 0.17 || a > 0.86) c.copy(deep);
      c.multiplyScalar(0.8 + 0.2 * smooth(Math.abs(Math.sin(a * 4 * Math.PI)), 0, 0.3));
    };
    m.add(sheet(128, 26, (u, v) => wing(u * 2 - 1, v)), color, { finish: 'fabric', roughness: 0.55, paint });
    m.add(sheet(128, 26, (u, v) => { const [x, y, z] = wing(1 - u * 2, v); return [x, y - 0.025, z]; }), color, { finish: 'fabric', roughness: 0.7, glow: 0.12, paint });
    // Leading-edge spars, keel, crossbar.
    const edge = (s: number) => Array.from({ length: 9 }, (_, i) => { const [x, y, z] = wing((s * i) / 8, 1); return [x, y - 0.02, z] as [number, number, number]; });
    for (const s of [-1, 1]) {
      cord(m, edge(s), 0.036, 0x3a3548, 'metal');
      m.add(new THREE.SphereGeometry(0.06, 16, 10), 0xffc53d, { at: wing(s, 1), ...GOLD });
      cord(m, [[s * 0.62, 1.55, 0.25], [s * 0.36, 1.92, 0.24], [s * 0.05, 2.26, 0.22]], 0.026, 0x4a4558, 'metal');
      m.add(new THREE.CylinderGeometry(0.008, 0.008, 1.42, 6), 0xf0e6d0, { at: [s * 1.1, 1.87, 0.02], rot: [0, 0, -s * 1.05] });
      m.add(new THREE.CylinderGeometry(0.052, 0.052, 0.26, 16), color, { at: [s * 0.36, 1.55, 0.25], rot: [0, 0, Math.PI / 2], finish: 'fabric' });
    }
    cord(m, [[0, 2.33, 1.32], [0, 2.25, 0.4], [0, 2.17, -0.62]], 0.03, 0x3a3548, 'metal');
    m.add(new THREE.CylinderGeometry(0.03, 0.03, 1.36, 16), 0xd8d6e6, { at: [0, 1.55, 0.25], rot: [0, 0, Math.PI / 2], finish: 'metal', roughness: 0.2 });
    m.add(new THREE.SphereGeometry(0.075, 18, 12), 0xffc53d, { at: [0, 2.36, 1.34], ...GOLD });
    // Streamers off the keel.
    for (const s of [-1, 1]) m.add(sheet(16, 2, (u, v) => [s * 0.07 + Math.sin(u * 5 + s) * 0.06 * u + (v - 0.5) * 0.09, 2.16 + Math.sin(u * 7) * 0.05 * u, -0.6 - u * 0.75]), s > 0 ? color : 0xfff1d6, { finish: 'fabric' });
    return m;
  });
}

/** Wind hoop: a torus wrapped in a spiral ribbon. The gold one is winged and set with gems. */
export function makeHoop(radius: number, gold: boolean): THREE.Mesh {
  const mesh = cachedModel(`sky:hoop:${radius}:${gold}`, () => {
    const m = new Model();
    const tube = gold ? 0.12 : 0.13;
    if (gold) m.add(new THREE.TorusGeometry(radius, tube, 22, 90), 0xffbe2e, GOLD);
    else m.add(new THREE.TorusGeometry(radius, tube, 22, 90), 0x1f7dff, { roughness: 0.08, glow: 0.55 });
    const turns = gold ? 9 : 14;
    const wrapAt = new (class extends THREE.Curve<THREE.Vector3> {
      constructor() {
        super();
      }
      override getPoint(t: number, out = new THREE.Vector3()): THREE.Vector3 {
        const a = t * Math.PI * 2;
        const b = a * turns;
        const r = radius + Math.cos(b) * (tube + 0.015);
        return out.set(Math.cos(a) * r, Math.sin(a) * r, Math.sin(b) * (tube + 0.015));
      }
    })();
    m.add(new THREE.TubeGeometry(wrapAt, turns * 24, 0.032, 8, true), gold ? 0xfff0b8 : 0xc6f2ff, { roughness: 0.15, metalness: gold ? 0.6 : 0, glow: gold ? 0.35 : 0.9 });
    if (gold) {
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        m.add(new THREE.OctahedronGeometry(0.12, 0), 0xff4f7a, { at: [Math.cos(a) * radius, Math.sin(a) * radius, 0.12], roughness: 0.05, glow: 0.7 });
        // Feathered vanes around the outside make it read as the prize from far away.
        for (let k = -1; k <= 1; k++) m.add(new THREE.SphereGeometry(1, 16, 10), k ? 0xffd97a : 0xfff0c0, { at: [Math.cos(a + k * 0.13) * (radius + 0.27), Math.sin(a + k * 0.13) * (radius + 0.27), 0], rot: [0, 0, a + k * 0.45], scale: [0.2 - Math.abs(k) * 0.05, 0.055, 0.04], ...GOLD, glow: 0.3 });
      }
    }
    return m;
  });
  mesh.castShadow = false;
  return mesh;
}

/** Bruise-colored thunderhead, about 1.3 across the core. */
export function makeThunderhead(): THREE.Mesh {
  const mesh = cachedModel('sky:storm', () => {
    const lumps = ([[0, 0, 0, 0.92], [0.85, -0.12, 0.1, 0.68], [-0.85, -0.08, 0, 0.7], [0.3, 0.5, -0.1, 0.62], [-0.4, 0.42, 0.1, 0.52], [0.35, -0.1, 0.55, 0.52], [-0.4, -0.12, 0.5, 0.5], [1.3, -0.25, 0, 0.36], [-1.3, -0.25, 0.05, 0.38]] as const).map(([x, y, z, r]) => ball(x, y, z, r));
    const body = overlap(0.2, ripple(blend(0.14, ...lumps), (x, y, z) => Math.sin(x * 7 + y * 3) * Math.sin(y * 6 + z * 4) * 0.035), (_x, y) => -0.52 - y);
    const base = new THREE.Color(0x231a4a);
    const top = new THREE.Color(0x8a7cc4);
    return new Model().sculpt(body, 0x544a8c, { cell: 0.065, min: [-1.75, -0.65, -1], max: [1.75, 1.2, 1.15], roughness: 0.95, paint: (c, _x, y) => void c.lerp(base, 1 - smooth(y, -0.5, 0.1)).lerp(top, smooth(y, 0.2, 1) * 0.7) });
  });
  mesh.castShadow = false;
  return mesh;
}

/** Forked lightning hanging from y = 0. */
export function makeBolt(): THREE.Mesh {
  const mesh = cachedModel('sky:bolt', () => {
    const m = new Model();
    const zig = (pts: [number, number][], w: number) => {
      const s = new THREE.Shape();
      s.moveTo(pts[0][0] - w, pts[0][1]);
      for (let i = 1; i < pts.length; i++) s.lineTo(pts[i][0] - w * (1 - i / (pts.length - 1)), pts[i][1]);
      for (let i = pts.length - 2; i >= 0; i--) s.lineTo(pts[i][0] + w * (1 - i / (pts.length - 1)), pts[i][1]);
      m.add(new THREE.ExtrudeGeometry(s, { depth: 0.05, bevelEnabled: true, bevelSize: 0.015, bevelThickness: 0.02, bevelSegments: 1 }), 0xffe14a, { glow: 2.2 });
    };
    zig([[0, 0], [-0.24, -0.42], [0.1, -0.5], [-0.12, -0.92], [0.14, -0.98], [0, -1.5]], 0.14);
    zig([[0.5, 0], [0.62, -0.32], [0.42, -0.4], [0.6, -0.85]], 0.08);
    zig([[-0.55, 0], [-0.7, -0.3], [-0.52, -0.36], [-0.72, -0.72]], 0.07);
    return m;
  });
  mesh.castShadow = false;
  return mesh;
}

/** A floating island with its own woods and something to look at: ruins or a windmill. */
export function makeSkyIsland(kind: 0 | 1 | 2): THREE.Group {
  const g = makeIsland(5);
  const r = dice(kind * 50 + 9);
  const spots = (n: number, s: [number, number]): Spot[] =>
    Array.from({ length: n }, (): Spot => {
      const a = r(0, Math.PI * 2);
      const d = r(2.4, 4.2);
      return { at: [Math.cos(a) * d, -0.08, Math.sin(a) * d], ry: r(0, 6), s: r(...s) };
    });
  g.add(scatter(conifer(0, 0x2f7d4a, false, 0.18), spots(kind === 1 ? 8 : 4, [0.5, 0.8])), scatter(broadleaf(2, [0xf08aa8, 0x7ab83c, 0xf0a83a][kind], undefined, 0.16), spots(5, [0.5, 0.75])));
  if (kind === 1) return g;
  g.add(
    cachedModel(`sky:folly:${kind}`, () => {
      const m = new Model();
      if (kind === 0) {
        // Broken marble rotunda.
        for (const [R, y] of [[1.6, 0.06], [1.4, 0.18]]) m.add(bevelCylinder(R, R, 0.14, 64, 0.03), 0xe9dccb, { at: [0, y, 0], finish: 'stone' });
        for (let i = 0; i < 8; i++) {
          const a = (i / 8) * Math.PI * 2;
          const h = [1.9, 1.9, 1.9, 1.9, 1.9, 0.8, 1.2, 1.9][i];
          const at = (y: number): [number, number, number] => [Math.cos(a) * 1.15, y, Math.sin(a) * 1.15];
          m.add(new THREE.CylinderGeometry(0.11, 0.13, h, 18), 0xf4eadc, { at: at(0.25 + h / 2), finish: 'plaster' });
          m.add(bevelBox(0.34, 0.09, 0.34, 0.02), 0xe9dccb, { at: at(0.3), finish: 'stone' });
          if (h > 1.5) m.add(bevelBox(0.36, 0.12, 0.36, 0.02), 0xe9dccb, { at: at(2.18), finish: 'stone' });
        }
        m.add(new THREE.TorusGeometry(1.15, 0.13, 10, 60, 4.1), 0xe9dccb, { at: [0, 2.32, 0], rot: [Math.PI / 2, 0, 0.75], finish: 'stone' });
      } else {
        m.add(new THREE.CylinderGeometry(0.62, 0.95, 2.6, 40), 0xf6ead2, { at: [0, 1.3, 0], finish: 'plaster' });
        m.add(new THREE.ConeGeometry(0.86, 0.95, 40), 0xc8432f, { at: [0, 3.05, 0], finish: 'wood' });
        beam(m, [0.45, 0.85, 0.12], 0x6d4630, [0, 0.42, 0.92], [-0.12, 0, 0]);
        for (let i = 0; i < 4; i++) {
          const a = (i / 4) * Math.PI * 2 + 0.4;
          m.add(bevelBox(0.42, 1.7, 0.05, 0.01), 0xfff1d6, { at: [-Math.sin(a) * 1.05, 2.45 + Math.cos(a) * 1.05, 0.95], rot: [0, 0.2, a], finish: 'fabric' });
          beam(m, [0.07, 2, 0.07], 0x6d4630, [-Math.sin(a) * 1, 2.45 + Math.cos(a) * 1, 0.9], [0, 0, a]);
        }
        m.add(new THREE.SphereGeometry(0.14, 18, 12), 0xffc53d, { at: [0, 2.45, 0.98], ...GOLD });
      }
      return m;
    }),
  );
  return g;
}

/** Striped hot-air balloon with a wicker basket, about 4 units tall. */
export function makeAirship(a: number, b: number): THREE.Mesh {
  const mesh = cachedModel(`sky:airship:${a}:${b}`, () => {
    const m = new Model();
    const pts = Array.from({ length: 33 }, (_, i) => {
      const t = Math.PI * (0.1 + 0.9 * (i / 32));
      const y = -Math.cos(t);
      return new THREE.Vector2(Math.max(0.001, 1.38 * Math.sin(t) * (1 + 0.1 * y)), y * 1.45 - 0.22 * (1 - smooth(y, -1, -0.2)));
    });
    const [ca, cb] = [new THREE.Color(a), new THREE.Color(b)];
    m.add(new THREE.LatheGeometry(pts, 96), 0xffffff, {
      finish: 'fabric',
      roughness: 0.6,
      glow: 0.08,
      paint: (c, x, y, z) => {
        const t = (Math.atan2(z, x) / Math.PI / 2 + 1) * 12 + 0.06;
        c.copy(Math.abs(y - 0.1) < 0.22 ? new THREE.Color(0xfff1d6) : Math.floor(t) % 2 ? ca : cb).multiplyScalar(0.72 + 0.28 * smooth(Math.abs(((t % 1) + 1) % 1 - 0.5), 0.5, 0.38));
      },
    });
    m.sculpt(blend(0.05, ellipsoid([0, -2.55, 0], [0.34, 0.3, 0.34])), 0xa8703e, { cell: 0.06, min: [-0.4, -2.9, -0.4], max: [0.4, -2.2, 0.4], finish: 'fabric' });
    m.add(new THREE.TorusGeometry(0.31, 0.05, 10, 32), 0x7a4a2c, { at: [0, -2.36, 0], rot: [Math.PI / 2, 0, 0], finish: 'fabric' });
    for (let i = 0; i < 6; i++) {
      const t = (i / 6) * Math.PI * 2;
      m.add(new THREE.CylinderGeometry(0.012, 0.012, 0.68, 6), 0xe8d3a8, { at: [Math.cos(t) * 0.35, -2.04, Math.sin(t) * 0.35] });
    }
    return m;
  });
  mesh.castShadow = false;
  return mesh;
}
