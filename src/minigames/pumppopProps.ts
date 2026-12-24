import * as THREE from 'three';
import { cachedModel, Model } from '../render/model';
import { bevelBox, bevelCylinder } from '../render/refine';
import { ball, blend, ellipsoid, overlap, type V3 } from '../render/sculpt';
import { starShape } from '../render/props';
import { beam, cord, fbm2, sheet, smooth } from './landscape';

/*
 * Pump Pump Pop plays on the stage of the Bellows Theatre: teal velvet, a
 * painted sunset with wooden clouds, and four brass pressure pumps.
 */

const BRASS = 0xe2a23c;
const VELVET = 0x0f6470;
const GOLD = { finish: 'metal', roughness: 0.24, metalness: 0.75, glow: 0.05 } as const;

/** Floorboards, carved apron, curtains and proscenium: everything that never moves. */
export function makeTheatre(): THREE.Group {
  const g = new THREE.Group();
  g.add(
    cachedModel('pump:stage', () => {
      const m = new Model();
      const boards = [0xa86a3a, 0x9a5f34, 0xb27443, 0x925730];
      for (let i = 0; i < 44; i++) m.add(bevelBox(0.585, 0.22, 9.4, 0.025), boards[(i * 7) % 4], { at: [-12.9 + i * 0.6, -0.11, -0.6], finish: 'wood', grain: 'z', roughness: 0.42 });
      // Apron: dark panels between gilded pilasters under a rolled lip.
      m.add(new THREE.BoxGeometry(26.4, 2.4, 0.4), 0x3d1f33, { at: [0, -1.35, 3.8], finish: 'wood', grain: 'x' });
      m.add(new THREE.CylinderGeometry(0.17, 0.17, 26.4, 24), BRASS, { ...GOLD, at: [0, -0.13, 4.12], rot: [0, 0, Math.PI / 2] });
      for (let i = 0; i < 12; i++) {
        const x = -12.1 + i * 2.2;
        m.add(bevelBox(0.3, 1.9, 0.18, 0.05), BRASS, { ...GOLD, at: [x, -1.3, 4.05] });
        m.add(bevelBox(1.55, 0.72, 0.1, 0.05), 0x7a2f4c, { at: [x + 1.1, -0.86, 4.0], finish: 'fabric' });
        const star = new THREE.ExtrudeGeometry(starShape(0.24), { depth: 0.05, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 3 });
        m.add(star, BRASS, { ...GOLD, at: [x + 1.1, -0.86, 4.06] });
      }
      return m;
    }),
    cachedModel('pump:curtains', () => {
      const m = new Model();
      const shade = new THREE.Color(0x05262f);
      const lit = new THREE.Color(0x1c93a0);
      // Side drapes swept back to a golden tie, like a waist, then falling free.
      for (const s of [-1, 1]) {
        const geo = sheet(150, 44, (u, v) => {
          const y = v * 9.2;
          const waist = Math.exp(-(((y - 2.7) / 1.5) ** 2));
          const open = 3.1 + 2.3 * smooth(y, 2.8, 8.4) - waist * 1.5 + 0.35 * (1 - smooth(y, 0, 2));
          const k = s > 0 ? 1 - u : u;
          const fold = Math.sin(k * 44 + Math.sin(y * 0.7) * 0.7) * (0.2 - waist * 0.09) + Math.sin(k * 19 + 1) * 0.1;
          return [s * (11.8 - k * open), y - 0.02, -3.55 + fold + waist * 0.35 * Math.sin(k * Math.PI)];
        });
        m.add(geo, VELVET, { finish: 'fabric', roughness: 0.72, paint: (c, _x, y, z) => void c.lerp(shade, 0.75 * (1 - smooth(z, -3.85, -3.45))).lerp(lit, 0.5 * smooth(z, -3.5, -3.2) + 0.12 * smooth(y, 2, 8)) });
        for (let i = 0; i < 3; i++) m.add(new THREE.TorusGeometry(0.84, 0.075, 12, 36), BRASS, { ...GOLD, at: [s * 10.95, 2.62 + i * 0.13, -3.4], rot: [Math.PI / 2, 0, 0], scale: [1, 0.55, 1] });
        cord(m, [[s * 10.3, 2.7, -2.95], [s * 10.2, 2.2, -2.85], [s * 10.25, 1.75, -2.85]], 0.05, BRASS);
        m.add(new THREE.ConeGeometry(0.17, 0.6, 14), BRASS, { at: [s * 10.25, 1.45, -2.85], finish: 'fabric' });
        m.add(new THREE.SphereGeometry(0.13, 16, 12), 0xc63e52, { at: [s * 10.25, 1.78, -2.85], finish: 'fabric' });
      }
      // Scalloped valance across the top with a bullion fringe.
      const swags = 7;
      const width = 24;
      const drop = (u: number) => 1.15 + Math.abs(Math.sin(u * swags * Math.PI)) * 0.85;
      m.add(
        sheet(280, 22, (u, v) => {
          const y = 8.5 - drop(u) * (1 - v);
          const local = Math.abs(Math.sin(u * swags * Math.PI));
          return [-width / 2 + u * width, y, -2.75 + Math.sin((1 - v) * 15 * (0.4 + local * 0.6)) * 0.13 * local + local * 0.25 * (1 - v)];
        }),
        0x9c2747,
        { finish: 'fabric', roughness: 0.75, paint: (c, x) => void c.multiplyScalar(0.55 + 0.6 * Math.abs(Math.sin((x / width + 0.5) * swags * Math.PI)) ** 0.6) },
      );
      for (let i = 0; i < 150; i++) {
        const u = (i + 0.5) / 150;
        const local = Math.abs(Math.sin(u * swags * Math.PI));
        m.add(new THREE.CapsuleGeometry(0.055, 0.2, 3, 8), i % 2 ? BRASS : 0xf3c766, { at: [-width / 2 + u * width, 8.36 - drop(u), -2.75 + local * 0.25], finish: 'fabric' });
      }
      return m;
    }),
    cachedModel('pump:backdrop', () => {
      const m = new Model();
      const dusk = [new THREE.Color(0xffa24d), new THREE.Color(0xe2596a), new THREE.Color(0x45307a)];
      // Painted canvas flat, a carved sun, and three rows of plywood hills.
      m.add(sheet(48, 24, (u, v) => [-14 + u * 28, v * 9.5, -5.6 + Math.sin(u * 40) * 0.02]), 0xffffff, {
        finish: 'fabric',
        roughness: 1,
        glow: 0.12,
        paint: (c, x, y) => {
          const k = y / 9 + (fbm2(x * 0.5, y * 1.6, 3) - 0.5) * 0.25;
          c.copy(dusk[0]).lerp(dusk[1], smooth(k, 0.15, 0.5)).lerp(dusk[2], smooth(k, 0.45, 0.95));
        },
      });
      const cut = { depth: 0.12, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 2, curveSegments: 20 };
      [[0x8a3a63, 2.5, 0.55, 0], [0x5e2b5c, 1.75, 0.7, 2], [0x3a2150, 1.0, 0.9, 4]].forEach(([color, h, f, p], i) => {
        const s = new THREE.Shape();
        s.moveTo(-14, -0.2);
        for (let k = 0; k <= 84; k++) s.lineTo(-14 + k / 3, h + Math.sin((k / 3) * f + p) * 0.42 + Math.sin((k / 3) * f * 2.3 + p) * 0.16);
        s.lineTo(14, -0.2);
        m.add(new THREE.ExtrudeGeometry(s, cut), color, { at: [0, 0, -5.1 + i * 0.3], finish: 'wood', grain: 'x' });
      });
      return m;
    }),
  );
  return g;
}

/** The carved sun with alternating long and wavy rays; spins slowly behind the hills. */
export function makeStageSun(): THREE.Mesh {
  return cachedModel('pump:sun', () => {
    const m = new Model();
    const cut = { depth: 0.1, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 2 };
    for (let i = 0; i < 20; i++) {
      const a = (i / 20) * Math.PI * 2;
      const long = i % 2 ? 0.95 : 1.45;
      const s = new THREE.Shape();
      s.moveTo(-0.2, 0);
      s.lineTo(0.2, 0);
      s.quadraticCurveTo(0.12, long * 0.6, 0, long);
      s.quadraticCurveTo(-0.12, long * 0.6, -0.2, 0);
      m.add(new THREE.ExtrudeGeometry(s, cut), i % 2 ? 0xff8a3a : 0xffc246, { at: [-Math.sin(a) * 1.35, Math.cos(a) * 1.35, 0], rot: [0, 0, a], finish: 'wood', glow: 0.18 });
    }
    m.add(bevelCylinder(1.42, 1.42, 0.24, 72, 0.08), 0xffd25a, { rot: [Math.PI / 2, 0, 0], at: [0, 0, 0.08], finish: 'wood', glow: 0.25 });
    m.add(new THREE.TorusGeometry(1.12, 0.05, 12, 60), 0xf08a2c, { at: [0, 0, 0.21], glow: 0.1 });
    return m;
  });
}

/** Plywood cloud hanging on two cords. */
export function makeStageCloud(kind: number): THREE.Mesh {
  return cachedModel(`pump:cloud:${kind}`, () => {
    const m = new Model();
    const puffs: [number, number, number][] = kind ? [[-0.75, 0, 0.42], [-0.15, 0.25, 0.55], [0.5, 0.08, 0.46], [0.95, -0.05, 0.32]] : [[-1, -0.02, 0.36], [-0.5, 0.2, 0.5], [0.1, 0.32, 0.6], [0.72, 0.1, 0.48], [1.15, -0.06, 0.3]];
    const shape = overlap(0.04, blend(0.05, ...puffs.map(([x, y, r]) => ball(x, y, 0, r))), (_x, _y, z) => Math.abs(z) - 0.08, (_x, y) => -0.24 - y);
    m.sculpt(shape, 0xfff0dc, { cell: 0.035, min: [-1.5, -0.4, -0.2], max: [1.5, 1.1, 0.2], finish: 'wood', grain: 'x', paint: (c, _x, y) => void c.lerp(new THREE.Color(0xf6a58a), 1 - smooth(y, -0.3, 0.6)) });
    for (const x of [-0.45, 0.45]) m.add(new THREE.CylinderGeometry(0.014, 0.014, 5, 6), 0xe8d3a8, { at: [x, 3, 0] });
    return m;
  });
}

/** Shell-backed footlight. */
export function makeFootlight(): THREE.Mesh {
  return cachedModel('pump:footlight', () => {
    const m = new Model();
    for (let i = 0; i < 9; i++) {
      const a = ((i - 4) / 4) * 1.25;
      m.add(new THREE.CapsuleGeometry(0.052, 0.24, 5, 12), BRASS, { ...GOLD, at: [Math.sin(a) * 0.19, 0.08 + Math.cos(a) * 0.19, 0.08], rot: [0.25, 0, -a] });
    }
    m.add(bevelCylinder(0.13, 0.17, 0.08, 28, 0.02), BRASS, { ...GOLD, at: [0, 0.04, 0] });
    m.add(new THREE.SphereGeometry(0.095, 20, 14), 0xffe3a0, { at: [0, 0.14, -0.04], glow: 2.4, roughness: 0.2 });
    return m;
  });
}

/** Cast-iron and brass pump. The barrel's mouth is at y = 1.1; its plunger is a separate part. */
export function makePump(accent: number): THREE.Mesh {
  return cachedModel(`pump:pump:${accent}`, () => {
    const m = new Model();
    const iron = 0x3c3a4a;
    m.add(bevelCylinder(0.44, 0.5, 0.14, 48, 0.04), iron, { at: [0, 0.07, 0], finish: 'metal', roughness: 0.5 });
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + 0.3;
      m.add(new THREE.CylinderGeometry(0.045, 0.045, 0.06, 6), BRASS, { ...GOLD, at: [Math.cos(a) * 0.39, 0.16, Math.sin(a) * 0.39] });
    }
    m.add(new THREE.LatheGeometry([[0, 0.12], [0.34, 0.12], [0.31, 0.2], [0.26, 0.28], [0.255, 0.9], [0.29, 0.96], [0.29, 1.03], [0.24, 1.08], [0.13, 1.1], [0.09, 1.1]].map(([x, y]) => new THREE.Vector2(x, y)), 56), BRASS, GOLD);
    m.add(bevelCylinder(0.272, 0.272, 0.2, 48, 0.03), accent, { at: [0, 0.42, 0], roughness: 0.25 });
    for (const y of [0.3, 0.54, 0.88]) m.add(new THREE.TorusGeometry(0.268, 0.024, 10, 48), 0xffd27a, { ...GOLD, at: [0, y, 0], rot: [Math.PI / 2, 0, 0] });
    // Pressure gauge facing the house.
    m.add(bevelCylinder(0.2, 0.2, 0.1, 40, 0.03), 0xffd27a, { ...GOLD, at: [0, 0.72, 0.29], rot: [Math.PI / 2, 0, 0] });
    m.add(bevelCylinder(0.165, 0.165, 0.02, 40, 0.006), 0xfff6e2, { at: [0, 0.72, 0.342], rot: [Math.PI / 2, 0, 0] });
    for (let i = 0; i < 9; i++) {
      const a = -2.2 + (i / 8) * 4.4;
      m.add(new THREE.BoxGeometry(0.012, 0.035, 0.01), i > 5 ? 0xd8283c : 0x2b2440, { at: [Math.sin(a) * 0.135, 0.72 + Math.cos(a) * 0.135, 0.355], rot: [0, 0, -a] });
    }
    // Hose bib, then a ribbed hose curling over to the balloon's valve stand.
    m.add(new THREE.CylinderGeometry(0.075, 0.09, 0.2, 20), 0xffd27a, { ...GOLD, at: [0.3, 0.26, 0], rot: [0, 0, Math.PI / 2] });
    const curl: V3[] = [[0.36, 0.26, 0], [0.55, 0.2, 0.06], [0.66, 0.07, 0.2], [0.82, 0.06, 0.2], [0.93, 0.07, -0.1], [1, 0.12, -0.4]];
    cord(m, curl, 0.055, 0x2a2734);
    const path = new THREE.CatmullRomCurve3(curl.map((p) => new THREE.Vector3(...p)));
    const up = new THREE.Vector3(0, 0, 1);
    for (let i = 1; i < 26; i++) {
      const p = path.getPointAt(i / 26);
      const e = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(up, path.getTangentAt(i / 26)));
      m.add(new THREE.TorusGeometry(0.056, 0.012, 6, 18), 0x4a4558, { at: [p.x, p.y, p.z], rot: [e.x, e.y, e.z] });
    }
    // Valve stand the balloon sits on.
    m.add(bevelCylinder(0.2, 0.28, 0.08, 40, 0.025), iron, { at: [1, 0.04, -0.4], finish: 'metal', roughness: 0.5 });
    m.add(new THREE.LatheGeometry([[0, 0.06], [0.13, 0.06], [0.08, 0.12], [0.06, 0.18], [0.085, 0.2], [0.085, 0.225], [0.05, 0.24], [0, 0.24]].map(([x, y]) => new THREE.Vector2(x, y)), 32), BRASS, { ...GOLD, at: [1, 0, -0.4] });
    return m;
  });
}

/** Rod and turned T-handle, resting on y = 0. */
export function makePlunger(accent: number): THREE.Mesh {
  return cachedModel(`pump:plunger:${accent}`, () => {
    const m = new Model();
    m.add(new THREE.CylinderGeometry(0.045, 0.045, 1.2, 20), 0xe6e8f2, { at: [0, 0.2, 0], finish: 'metal', roughness: 0.15 });
    m.add(new THREE.LatheGeometry([[0, -0.44], [0.07, -0.44], [0.095, -0.38], [0.075, -0.26], [0.06, -0.12], [0.075, 0], [0.06, 0.12], [0.075, 0.26], [0.095, 0.38], [0.07, 0.44], [0, 0.44]].map(([x, y]) => new THREE.Vector2(x, y)), 28), 0x8c4a28, { at: [0, 0.8, 0], rot: [0, 0, Math.PI / 2], finish: 'wood', roughness: 0.35 });
    for (const x of [-0.45, 0.45]) m.add(new THREE.SphereGeometry(0.09, 20, 14), accent, { at: [x, 0.8, 0], roughness: 0.2 });
    m.add(bevelCylinder(0.085, 0.085, 0.16, 24, 0.03), BRASS, { ...GOLD, at: [0, 0.79, 0] });
    return m;
  });
}

/** Gauge needle; pivots around its own origin. */
export function makeNeedle(): THREE.Mesh {
  return cachedModel('pump:needle', () => new Model().add(new THREE.ConeGeometry(0.016, 0.14, 8), 0xd8283c, { at: [0, 0.055, 0] }).add(new THREE.SphereGeometry(0.024, 14, 10), BRASS, GOLD));
}

/** Glossy latex, about one unit in radius, darker and thicker toward the neck. */
export function makeBalloon(color: number): THREE.Mesh {
  return cachedModel(`pump:balloon:${color}`, () => {
    const pts: THREE.Vector2[] = [];
    for (let i = 0; i <= 48; i++) {
      const a = (i / 48) * Math.PI;
      const y = -Math.cos(a);
      // Full at the shoulders, drawn in to the neck.
      pts.push(new THREE.Vector2(Math.max(0.0001, Math.sin(a) * (1 + 0.07 * y - 0.2 * Math.exp(-((y + 1) * 3.4)))), y));
    }
    const dark = new THREE.Color(color).multiplyScalar(0.42);
    const pale = new THREE.Color(color).lerp(new THREE.Color(0xffffff), 0.22);
    const m = new Model().add(new THREE.LatheGeometry(pts, 72), color, {
      roughness: 0.1,
      glow: 0.14,
      paint: (c, x, y, z) => {
        c.lerp(dark, 0.8 * (1 - smooth(y, -1, -0.45))).lerp(pale, 0.55 * smooth(y, 0.1, 1));
        // Fine printed stripes near the crown.
        const lat = Math.abs(((y - 0.35) * 9) % 1);
        if (y > 0.35 && y < 0.58 && lat < 0.4 && Math.hypot(x, z) > 0.5) c.lerp(new THREE.Color(0xfff6e2), 0.75);
      },
    });
    return m;
  });
}

export function makeKnot(color: number): THREE.Mesh {
  return cachedModel(`pump:knot:${color}`, () =>
    new Model()
      .add(new THREE.LatheGeometry([[0.05, -0.02], [0.11, -0.05], [0.12, -0.03], [0.07, 0.03], [0.055, 0.08], [0.09, 0.14]].map(([x, y]) => new THREE.Vector2(x, y)), 28), color, { roughness: 0.2, paint: (c) => void c.multiplyScalar(0.6) })
      .add(new THREE.TorusGeometry(0.07, 0.025, 10, 28), 0xf6e2b0, { at: [0, 0.03, 0], rot: [Math.PI / 2, 0, 0], finish: 'fabric' }),
  );
}

/** Wings of the stage: trunks, spare hose, gas bottles and a prop crate or two. */
export function makeWings(): THREE.Mesh {
  return cachedModel('pump:wings', () => {
    const m = new Model();
    for (const s of [-1, 1]) {
      const x = s * 8.6;
      m.add(bevelBox(1.5, 0.95, 0.9, 0.08), s > 0 ? 0x8c3346 : 0x2f5d86, { at: [x, 0.5, -2.1], finish: 'fabric' });
      for (const k of [-0.5, 0.5]) beam(m, [0.14, 1.02, 0.96], 0x7a4a28, [x + k, 0.5, -2.1]);
      for (const y of [0.1, 0.68, 0.98]) m.add(bevelBox(1.56, 0.06, 0.96, 0.015), BRASS, { ...GOLD, at: [x, y, -2.1] });
      m.add(bevelBox(0.18, 0.2, 0.08, 0.02), 0xffd27a, { ...GOLD, at: [x, 0.66, -1.62] });
      for (let i = 0; i < 2; i++) {
        const bx = s * (7.35 - i * 0.02);
        const bz = -2.75 + i * 0.55;
        const h = 1.45 - i * 0.2;
        m.sculpt(blend(0.05, ellipsoid([bx, h - 0.15, bz], [0.24, 0.24, 0.24]), (px, py, pz) => Math.max(Math.hypot(px - bx, pz - bz) - 0.24, py - h + 0.15, 0.03 - py)), i ? 0xd9662f : 0x3c8a62, { cell: 0.035, min: [bx - 0.3, 0, bz - 0.3], max: [bx + 0.3, h + 0.15, bz + 0.3], roughness: 0.3 });
        m.add(new THREE.CylinderGeometry(0.05, 0.07, 0.2, 16), 0xffd27a, { ...GOLD, at: [bx, h + 0.14, bz] });
        m.add(new THREE.TorusGeometry(0.09, 0.022, 8, 20), 0xd8283c, { at: [bx, h + 0.24, bz], rot: [Math.PI / 2, 0, 0] });
      }
    }
    for (let i = 0; i < 4; i++) m.add(new THREE.TorusGeometry(0.42 - i * 0.03, 0.055, 10, 40), 0x2a2734, { at: [-8.55 + i * 0.02, 1.07 + i * 0.09, -2.1], rot: [Math.PI / 2, 0, 0], finish: 'fabric' });
    return m;
  });
}
