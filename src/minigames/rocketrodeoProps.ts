import * as THREE from 'three';
import { cachedModel, Model } from '../render/model';
import { bevelBox, bevelCylinder } from '../render/refine';
import { starShape } from '../render/props';
import { block, blend, ellipsoid, limb, overlap } from '../render/sculpt';
import { cord, dice, fbm2, noise2, smooth } from './landscape';

/*
 * Rocket Rodeo's corral: a plated landing disc adrift above a ringed gas
 * giant, with thrusters humming underneath and an asteroid belt drifting by.
 */

const STEEL = { finish: 'metal', roughness: 0.38 } as const;
const GOLD = { finish: 'metal', roughness: 0.22, metalness: 0.75, glow: 0.05 } as const;

/** One curved floor plate between two radii, with a gap to its neighbors. */
function plate(r0: number, r1: number, a0: number, a1: number, h: number): THREE.BufferGeometry {
  const gap = 0.045;
  const s = new THREE.Shape();
  s.absarc(0, 0, r1 - gap, a0 + gap / r1, a1 - gap / r1, false);
  s.absarc(0, 0, r0 + gap, a1 - gap / r0, a0 + gap / r0, true);
  const g = new THREE.ExtrudeGeometry(s, { depth: h, bevelEnabled: true, bevelSize: 0.025, bevelThickness: 0.03, bevelSegments: 2, curveSegments: 10 });
  g.rotateX(-Math.PI / 2);
  return g;
}

/** The whole floating corral. Plates top out at y = 0. */
export function makeCorral(R: number): THREE.Mesh {
  return cachedModel(`rocket:corral:${R}`, () => {
    const m = new Model();
    const top = -0.03;
    m.add(bevelCylinder(R, R, 0.7, 128, 0.12), 0x2a2744, { at: [0, -0.42, 0], ...STEEL });
    // Seams glow through the gaps: teal inside, amber warning near the edge.
    m.add(new THREE.RingGeometry(0.4, R - 1.35, 128).rotateX(-Math.PI / 2), 0x35e0d0, { at: [0, -0.066, 0], glow: 0.9 });
    m.add(new THREE.RingGeometry(R - 1.35, R - 0.1, 128).rotateX(-Math.PI / 2), 0xff8a2a, { at: [0, -0.066, 0], glow: 1.1 });
    const rings: [r0: number, r1: number, n: number, colors: number[]][] = [
      [1.55, 3, 12, [0xd9793f, 0xe8924f]],
      [3, 4.6, 18, [0x4d4a86, 0x59569a]],
      [4.6, 6.2, 24, [0x35637f, 0x3f7591]],
      [6.2, R - 1.35, 30, [0x4d4a86, 0x59569a]],
    ];
    for (const [r0, r1, n, colors] of rings) {
      for (let i = 0; i < n; i++) m.add(plate(r0, r1, (i / n) * Math.PI * 2, ((i + 1) / n) * Math.PI * 2, 0.05), colors[i % colors.length], { at: [0, top - 0.05, 0], ...STEEL, metalness: 0.45 });
    }
    // Chevron band, then a fat rolled rim set with lamps.
    const n = 60;
    for (let i = 0; i < n; i++) m.add(plate(R - 1.35, R - 0.42, (i / n) * Math.PI * 2, ((i + 1) / n) * Math.PI * 2, 0.05), i % 2 ? 0xffb52e : 0x2b2440, { at: [0, top - 0.05, 0], roughness: 0.45 });
    m.add(new THREE.TorusGeometry(R - 0.2, 0.17, 18, 160), 0xb9b4d6, { at: [0, -0.12, 0], rot: [Math.PI / 2, 0, 0], ...STEEL });
    for (let i = 0; i < 30; i++) {
      const a = (i / 30) * Math.PI * 2;
      const at = (r: number, y: number): [number, number, number] => [Math.cos(a) * r, y, Math.sin(a) * r];
      m.add(bevelCylinder(0.15, 0.18, 0.1, 20, 0.03), 0x4a4668, { at: at(R - 0.2, 0.05), ...STEEL });
      m.add(new THREE.SphereGeometry(0.1, 18, 12), i % 2 ? 0xff5b6e : 0xfff0c0, { at: at(R - 0.2, 0.12), glow: 1.8 });
      m.add(bevelBox(0.7, 0.4, 0.12, 0.04), i % 2 ? 0x7672ac : 0x5a5690, { at: at(R + 0.03, -0.5), rot: [0, -a + Math.PI / 2, 0], ...STEEL });
    }
    // Center medallion with a brass sheriff's star.
    m.add(bevelCylinder(1.5, 1.5, 0.1, 80, 0.03), 0x2f2b52, { at: [0, -0.06, 0], ...STEEL });
    m.add(new THREE.TorusGeometry(1.36, 0.06, 12, 80), 0xffc53d, { at: [0, -0.02, 0], rot: [Math.PI / 2, 0, 0], ...GOLD });
    const star = new THREE.ExtrudeGeometry(starShape(1.12, 0.5), { depth: 0.03, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.03, bevelSegments: 3 });
    m.add(star, 0xffc53d, { at: [0, -0.04, 0], rot: [-Math.PI / 2, 0, 0], ...GOLD });
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      m.add(new THREE.SphereGeometry(0.13, 20, 12), 0xffd97a, { at: [Math.sin(a) * 1.12, 0, -Math.cos(a) * 1.12], scale: [1, 0.4, 1], ...GOLD });
    }
    // Underside: ribbed hull tapering to a reactor.
    m.add(new THREE.LatheGeometry([[0, -5.6], [0.7, -5.5], [1, -4.9], [1.2, -4.2], [2.6, -3.4], [2.7, -3], [5, -2.1], [5.2, -1.7], [7.9, -1], [8.3, -0.7]].map(([x, y]) => new THREE.Vector2((x * R) / 9, y)), 96), 0x47437a, STEEL);
    for (const [r, y] of [[2.68, -3.2], [5.12, -1.9], [1.1, -4.55]]) m.add(new THREE.TorusGeometry((r * R) / 9, 0.09, 12, 90), 0x35e0d0, { at: [0, y, 0], rot: [Math.PI / 2, 0, 0], glow: 1.8 });
    return m;
  });
}

/** Banded gas giant with a storm eye. Radius 1. */
export function makePlanet(): THREE.Mesh {
  return cachedModel('rocket:planet', () => {
    const bands = [0xf2a65a, 0xd9655a, 0xf6c98a, 0xb84a6e, 0xf0b070, 0x8a3a72].map((c) => new THREE.Color(c));
    return new Model().add(new THREE.SphereGeometry(1, 220, 160), 0xffffff, {
      roughness: 0.85,
      paint: (c, x, y, z) => {
        const a = Math.atan2(z, x);
        const wx = x * 3;
        const wz = z * 3;
        const storm = Math.hypot((a - 1.35) * 2.2, (y - 0.42) * 6);
        const swirl = 0.5 * Math.exp(-storm * storm);
        const k = (y + (fbm2(wx + y * 2, wz, 4) - 0.5) * 0.16 + Math.sin(storm * 9) * swirl * 0.1) * 7 + 20;
        const i = Math.floor(k);
        c.copy(bands[i % 6]).lerp(bands[(i + 1) % 6], smooth(k - i, 0.35, 1));
        c.multiplyScalar(0.82 + noise2(wx * 5, y * 40 + wz * 3, 2) * 0.3);
        c.lerp(new THREE.Color(0xffe6c0), 1 - smooth(storm, 0.3, 0.55));
      },
    });
  });
}

/** Dust rings around a planet of radius 1, in the XZ plane. */
export function makePlanetRings(): THREE.Mesh {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 1;
  const g = c.getContext('2d')!;
  for (let i = 0; i < 512; i++) {
    const n = noise2(i * 0.07, 1, 3) * 0.6 + noise2(i * 0.31, 2, 5) * 0.4;
    const gap = i > 300 && i < 326 ? 0 : 1;
    const edge = smooth(i, 0, 40) * (1 - smooth(i, 470, 512));
    g.fillStyle = `rgba(${230 - n * 40},${190 - n * 60},${200 + n * 40},${n * gap * edge * 0.95})`;
    g.fillRect(i, 0, 1, 1);
  }
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  const geo = new THREE.RingGeometry(1.25, 2.1, 160, 1);
  const pos = geo.getAttribute('position');
  const uv = geo.getAttribute('uv');
  for (let i = 0; i < pos.count; i++) uv.setXY(i, (Math.hypot(pos.getX(i), pos.getY(i)) - 1.25) / 0.85, 0.5);
  geo.rotateX(-Math.PI / 2);
  return new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map, transparent: true, side: THREE.DoubleSide, depthWrite: false }));
}

/** Cratered moon, radius 1. */
export function makeMoon(): THREE.Mesh {
  return cachedModel('rocket:moon', () => {
    const r = dice(3);
    const pits = Array.from({ length: 34 }, () => {
      const v = new THREE.Vector3(r(-1, 1), r(-1, 1), r(-1, 1)).normalize();
      return { v, s: r(0.08, 0.3) };
    });
    const geo = new THREE.SphereGeometry(1, 120, 80);
    const pos = geo.getAttribute('position');
    const p = new THREE.Vector3();
    const dent = (q: THREE.Vector3): number => {
      let d = 0;
      for (const { v, s } of pits) {
        const k = q.distanceTo(v) / s;
        if (k < 1.3) d += k < 1 ? (k * k - 1) * s * 0.3 + 0.02 : 0.02 * (1 - (k - 1) / 0.3);
      }
      return d;
    };
    for (let i = 0; i < pos.count; i++) {
      p.fromBufferAttribute(pos, i).normalize();
      p.multiplyScalar(1 + dent(p));
      pos.setXYZ(i, p.x, p.y, p.z);
    }
    geo.computeVertexNormals();
    return new Model().add(geo, 0x8f8ac0, { finish: 'stone', paint: (c, x, y, z) => void c.multiplyScalar(0.55 + 0.5 * smooth(Math.hypot(x, y, z), 0.93, 1.01)) });
  });
}

/**
 * A stubby rocket pointing along +Z: enamel hull, brass trim, portholes,
 * swept fins, a bell nozzle and a leather saddle with a horn to hold on to.
 */
export function makeRocket(color: number): THREE.Mesh {
  return cachedModel(`rocket:rocket:${color}`, () => {
    const m = new Model();
    const cream = 0xf6e7cc;
    const along: [number, number, number] = [Math.PI / 2, 0, 0];
    const hull = [[0, 1.62], [0.05, 1.6], [0.14, 1.5], [0.27, 1.25], [0.38, 0.9], [0.44, 0.45], [0.45, 0.05], [0.42, -0.4], [0.33, -0.82], [0.29, -0.92], [0, -0.92]].reverse();
    const curve = new THREE.SplineCurve(hull.slice(1, -1).map(([x, y]) => new THREE.Vector2(x, y)));
    m.add(new THREE.LatheGeometry([new THREE.Vector2(0, -0.92), ...curve.getPoints(60), new THREE.Vector2(0, 1.63)], 56), cream, {
      rot: along,
      roughness: 0.18,
      paint: (c, _x, y) => void ((y > 0.92 || (y > -0.62 && y < -0.38)) && c.setHex(color)),
    });
    for (const [z, r] of [[0.92, 0.385], [-0.38, 0.428], [-0.62, 0.385]]) m.add(new THREE.TorusGeometry(r, 0.026, 12, 52), 0xffc53d, { at: [0, 0, z], ...GOLD });
    m.add(new THREE.SphereGeometry(0.085, 20, 14), 0xffc53d, { at: [0, 0, 1.63], ...GOLD });
    for (const s of [-1, 1]) {
      for (const z of [0.62, 0.22]) {
        m.add(new THREE.TorusGeometry(0.115, 0.03, 12, 32), 0xffc53d, { at: [s * 0.425, 0.04, z], rot: [0, Math.PI / 2, 0], ...GOLD });
        m.add(new THREE.SphereGeometry(0.11, 20, 14), 0x6fe0ff, { at: [s * 0.415, 0.04, z], scale: [0.35, 1, 1], roughness: 0.05, glow: 0.5 });
      }
    }
    // Fins: two swept wings and a dorsal tail.
    const f = new THREE.Shape();
    f.moveTo(0, 0.35);
    f.quadraticCurveTo(0.42, 0.12, 0.6, -0.42);
    f.quadraticCurveTo(0.63, -0.58, 0.5, -0.56);
    f.quadraticCurveTo(0.25, -0.36, 0, -0.38);
    const fin = new THREE.ExtrudeGeometry(f, { depth: 0.05, bevelEnabled: true, bevelSize: 0.04, bevelThickness: 0.035, bevelSegments: 4, curveSegments: 12 });
    fin.translate(0, 0, -0.025);
    fin.rotateX(Math.PI / 2);
    for (const a of [-0.35, Math.PI + 0.35, -Math.PI / 2]) m.add(fin, color, { at: [Math.cos(a) * 0.32, Math.sin(a) * 0.32, -0.52], rot: [0, 0, a], roughness: 0.2 });
    // Bell nozzle.
    m.add(new THREE.LatheGeometry([[0.12, -0.88], [0.17, -0.96], [0.2, -1.04], [0.3, -1.18], [0.33, -1.2], [0.29, -1.17], [0.15, -1.02], [0, -1]].map(([x, y]) => new THREE.Vector2(x, y)), 44), 0x5a5672, { rot: along, ...STEEL });
    // Saddle on a blanket in the rider's color.
    m.sculpt(overlap(0.05, blend(0.02, ellipsoid([0, 0, -0.02], [0.49, 0.49, 0.5])), (_x, y) => 0.12 - y), color, { cell: 0.028, min: [-0.6, 0.05, -0.6], max: [0.6, 0.55, 0.55], finish: 'fabric', paint: (c, _x, y) => void (y < 0.19 && c.setHex(0xffe2a0)) });
    m.sculpt(blend(0.1, block([0, 0.5, 0], [0.24, 0.07, 0.28], 0.07), limb([-0.16, 0.6, -0.26], [0.16, 0.6, -0.26], 0.08), limb([0, 0.52, 0.24], [0, 0.72, 0.32], 0.06, 0.055)), 0x8a4526, { cell: 0.025, min: [-0.4, 0.35, -0.45], max: [0.4, 0.85, 0.45], roughness: 0.42 });
    m.add(new THREE.SphereGeometry(0.075, 18, 12), 0xffc53d, { at: [0, 0.77, 0.335], ...GOLD });
    for (const s of [-1, 1]) {
      cord(m, [[s * 0.2, 0.5, 0.06], [s * 0.44, 0.28, 0.1], [s * 0.52, 0.02, 0.12]], 0.028, 0x5e2d1a);
      m.add(new THREE.TorusGeometry(0.085, 0.022, 8, 24), 0xffc53d, { at: [s * 0.54, -0.07, 0.12], ...GOLD });
    }
    return m;
  });
}

/** Exhaust plume along +Y from the origin, one unit long: white-hot at the nozzle, red at the tip. */
export function makeFlame(): THREE.Mesh {
  const mesh = cachedModel('rocket:flame', () => {
    const pts = Array.from({ length: 24 }, (_, i) => {
      const k = i / 23;
      return new THREE.Vector2(Math.max(0.001, 0.29 * Math.sin((k * 0.86 + 0.14) * Math.PI) ** 0.75 * (1 - k * 0.45)), k);
    });
    const [hot, mid, tip] = [0xfff2b0, 0xffa62e, 0xff4a1e].map((c) => new THREE.Color(c));
    return new Model().add(new THREE.LatheGeometry(pts, 32), 0xffffff, { glow: 1.7, paint: (c, _x, y) => void c.copy(hot).lerp(mid, smooth(y, 0.1, 0.45)).lerp(tip, smooth(y, 0.4, 0.95)) });
  });
  mesh.castShadow = false;
  return mesh;
}
