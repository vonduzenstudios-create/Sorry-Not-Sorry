import * as THREE from 'three';
import { cachedModel } from '../render/model';
import { seeded } from './decor';
import { C, CERAMIC, glass, Kit, SATIN, SHINY, slab, turned } from './spaceKit';
import type { Space } from './types';

/*
 * What Star Station's board stands on: round plated platforms with working
 * hulls underneath, and the pads and gangways that carry the spaces.
 */

/** Platform floors sit this far below the spaces. */
export const FLOOR = -0.32;

export interface PlatformStyle {
  /** Accent for the rim and markings. */
  accent: number;
  /** Color of the light strips. */
  glow: number;
  /** Floor plate shades. */
  tones: number[];
  /** Angles (three.js yaw, +z = 0) where the railing opens, and how wide in world units. */
  gaps: { yaw: number; width: number }[];
  /** How deep the hull hangs. */
  depth?: number;
  seed: number;
}

/** Outline of a curved plate between two radii and two angles. */
function sector(r0: number, r1: number, a0: number, a1: number, gap: number): [number, number][] {
  const out: [number, number][] = [];
  const n = Math.max(2, Math.ceil((a1 - a0) / 0.14));
  const edge = (r: number, flip: boolean) => {
    const trim = Math.min(gap / Math.max(r, 0.2), (a1 - a0) * 0.3);
    for (let i = 0; i <= n; i++) {
      const k = flip ? 1 - i / n : i / n;
      const a = a0 + trim + (a1 - a0 - trim * 2) * k;
      out.push([Math.sin(a) * r, Math.cos(a) * r]);
    }
  };
  edge(r1 - gap, false);
  edge(r0 + gap, true);
  return out;
}

/** A round platform: plated floor, lit seams, railing with openings, and the hull below. */
export function platform(key: string, R: number, style: PlatformStyle): THREE.Group {
  const g = new THREE.Group();
  g.add(
    cachedModel(`station:platform:${key}`, () => {
      const m = new Kit();
      const rand = seeded(style.seed);
      const floor = (geo: THREE.BufferGeometry, color: number, o: object = {}, y = 0) => m.add(geo, color, { ...SATIN, ...o, at: [0, FLOOR + y, 0] });
      floor(turned([[0, -0.3], [R - 0.1, -0.3], [R - 0.1, -0.1], [0, -0.1]], 96, 0.02), 0x0d101c, { roughness: 0.9 });
      const step = 1.15;
      const rings = Math.max(2, Math.round((R - 0.95) / step));
      const radius = (r: number) => 0.3 + ((R - 0.55 - 0.3) * r) / rings;
      floor(new THREE.CircleGeometry(0.3, 24).rotateX(-Math.PI / 2), style.accent);
      const lit = rings - 1;
      for (let r = 0; r < rings; r++) {
        const [r0, r1] = [radius(r), radius(r + 1)];
        const n = Math.max(4, Math.round((Math.PI * (r0 + r1)) / 1.7));
        const off = rand() * 0.5;
        for (let i = 0; i < n; i++) {
          const [a0, a1] = [off + (i / n) * Math.PI * 2, off + ((i + 1) / n) * Math.PI * 2];
          const pick = rand();
          if (r > 0 && pick > 0.92) {
            // Open grating over warm light from the deck below.
            floor(slab(sector(r0, r1, a0, a1, 0.08), 0.05, 0.01), C.lamp, { glow: 0.55, finish: 'plain', metalness: 0 }, -0.12);
            const w = (a1 - a0) / 8;
            for (let s = 0; s < 8; s++) floor(slab(sector(r0, r1, a0 + w * (s + 0.3), a0 + w * (s + 1), 0.02), 0.1, 0.02), C.graphite);
            continue;
          }
          const tone = pick < 0.07 ? style.accent : style.tones[Math.floor(rand() * style.tones.length)];
          floor(slab(sector(r0, r1, a0, a1, 0.022), 0.12, 0.03), tone, { roughness: 0.42 + rand() * 0.2, metalness: 0.12 });
          for (const [k, w] of [[0.15, 0.1], [0.15, 0.9], [0.85, 0.08], [0.85, 0.92]]) {
            const a = a0 + (a1 - a0) * w;
            const d = r0 + (r1 - r0) * k;
            m.add(new THREE.ConeGeometry(0.045, 0.025, 6), 0x9aa5cf, { ...SATIN, at: [Math.sin(a) * d, FLOOR + 0.004, Math.cos(a) * d] });
          }
        }
        if (r === lit) m.add(new THREE.TorusGeometry(r0, 0.035, 6, 96), style.glow, { at: [0, FLOOR - 0.005, 0], rot: [Math.PI / 2, 0, 0], glow: 1.9 });
      }

      // Raised coping, with a light seam outside and hazard-colored blocks.
      m.add(turned([[R - 0.62, FLOOR - 0.1], [R - 0.6, FLOOR + 0.05], [R - 0.12, FLOOR + 0.07], [R, FLOOR - 0.06], [R, FLOOR - 0.42], [R - 0.25, FLOOR - 0.5]], 120, 0.05), C.ivory, CERAMIC);
      m.add(new THREE.TorusGeometry(R + 0.005, 0.05, 8, 120), style.glow, { at: [0, FLOOR - 0.24, 0], rot: [Math.PI / 2, 0, 0], glow: 1.8 });
      const blocks = Math.round(R * 3) * 2;
      for (let i = 0; i < blocks; i++) {
        const a0 = (i / blocks) * Math.PI * 2;
        if (i % 2) m.add(slab(sector(R - 0.44, R - 0.26, a0, a0 + (Math.PI * 2) / blocks, 0.02), 0.04, 0.012), i % 6 === 1 ? style.accent : 0x39436c, { ...SATIN, at: [0, FLOOR + 0.085, 0] });
      }

      // Hull: stepped drums, ribs, windows and a thruster at the bottom.
      const D = style.depth ?? R * 0.62;
      const hull = (pts: [number, number][], color: number, o = SATIN) => m.add(turned(pts.map(([x, y]) => [x * R, FLOOR - 0.45 - y * D]), 80, 0.05), color, o);
      hull([[0.8, 0.42], [0.9, 0.38], [0.965, 0.0]], C.hull);
      hull([[0.42, 0.72], [0.74, 0.62], [0.8, 0.42]], C.graphite);
      hull([[0.3, 1], [0.42, 0.95], [0.42, 0.72]], C.ivory, CERAMIC);
      m.add(new THREE.CircleGeometry(R * 0.26, 32), style.glow, { at: [0, FLOOR - 0.45 - D * 0.99, 0], rot: [Math.PI / 2, 0, 0], glow: 3 });
      const bays = Math.max(12, Math.round(R * 3.2));
      m.around(bays, (i) => {
        m.within([0, FLOOR - 0.45 - D * 0.19, R * 0.945], [0.12, 0, 0], () => {
          m.box([0.12, D * 0.4, 0.16], 0x39436c, SATIN);
        });
        m.within([0, 0, 0], [0, Math.PI / bays, 0], () => {
          const w = (Math.PI * 2 * R * 0.93) / bays;
          m.box([w * 0.62, D * 0.1, 0.06], C.lamp, { at: [0, FLOOR - 0.45 - D * 0.16, R * 0.945], rot: [0.1, 0, 0], glow: i % 4 === 2 ? 0.12 : 1.6 });
        });
        if (i % 3 || R < 4) return;
        m.within([0, FLOOR - 0.45 - D * 0.55, R * 0.72], [0.7, 0, 0], () => {
          m.box([0.7, 0.34, 0.3], i % 2 ? C.steel : style.accent, SATIN);
          m.add(new THREE.CapsuleGeometry(0.11, 0.8, 4, 10), 0x6d79a6, { ...SATIN, at: [1, 0, 0.08], rot: [0, 0, Math.PI / 2] });
        });
      });

      // Railing in runs between the openings.
      const rail = R - 0.35;
      const open = (yaw: number) => style.gaps.some((g) => Math.abs(Math.atan2(Math.sin(yaw - g.yaw), Math.cos(yaw - g.yaw))) * R < g.width / 2);
      const n = Math.round(R * 9);
      for (let i = 0; i < n; i++) {
        const [a, b] = [(i / n) * Math.PI * 2, ((i + 1) / n) * Math.PI * 2];
        if (open(a)) continue;
        const p = (yaw: number, y: number): [number, number, number] => [Math.sin(yaw) * rail, FLOOR + y, Math.cos(yaw) * rail];
        const end = open(b) || open(a - (b - a));
        if (end || i % 9 === 0) {
          m.within(p(a, 0), [0, a, 0], () => {
            m.box([0.24, 0.72, 0.24], C.ivory, { ...CERAMIC, at: [0, 0.4, 0] }, 0.05);
            m.box([0.265, 0.09, 0.265], end ? style.glow : C.lamp, { at: [0, 0.62, 0], glow: 2.2 }, 0.02);
            m.box([0.29, 0.07, 0.29], C.graphite, { ...SATIN, at: [0, 0.79, 0] }, 0.03);
          });
        } else m.strut(p(a, 0.05), p(a, 0.62), 0.02, C.steel);
        if (open(b)) continue;
        m.strut(p(a, 0.63), p(b, 0.63), 0.038, style.accent, SHINY);
        m.strut(p(a, 0.2), p(b, 0.2), 0.02, C.steel);
      }
      return m;
    }),
  );
  return g;
}

/** Eight-sided outline for the pads and what sits under them. */
function octagon(w: number, l: number, corner: number): [number, number][] {
  return [[w, l - corner], [w, -l + corner], [w - corner, -l], [-w + corner, -l], [-w, -l + corner], [-w, l - corner], [-w + corner, l], [w - corner, l]];
}

/** Where a pad stands decides what holds it up. */
export type Footing = 'deck' | 'space';

/** The pad under a space: ceramic top, copper trim, a seam of light, and a foot or a hover engine. */
export function pad(footing: Footing): THREE.Mesh {
  return cachedModel(`station:pad:${footing}`, () => {
    const m = new Kit();
    m.add(slab(octagon(1.42, 1.3, 0.52), 0.14, 0.05), C.ivory, { ...CERAMIC, at: [0, 0, 0] });
    m.add(slab(octagon(1.17, 1.17, 0.5), 0.05, 0.02), C.graphite, { ...SATIN, at: [0, 0.016, 0] });
    m.add(slab(octagon(1.46, 1.34, 0.53), 0.06, 0.02), C.copper, { ...SHINY, at: [0, -0.12, 0] });
    m.add(slab(octagon(1.35, 1.22, 0.48), 0.1, 0.01), C.cyan, { at: [0, -0.18, 0], glow: 1.7 });
    for (const s of [-1, 1]) m.box([0.1, 0.03, 0.58], C.lamp, { at: [s * 1.29, 0.004, 0], glow: 1.1 });
    if (footing === 'deck') {
      m.add(slab(octagon(1.5, 1.38, 0.55), 0.12, 0.05), C.hull, { ...SATIN, at: [0, -0.22, 0] });
      return m;
    }
    m.add(slab(octagon(1.42, 1.3, 0.5), 0.3, 0.06), C.hull, { ...SATIN, at: [0, -0.26, 0] });
    m.add(turned([[0.42, -1.15], [0.62, -0.95], [1.02, -0.62], [1.1, -0.5]], 24, 0.05), C.graphite, SATIN);
    m.add(turned([[0.5, -1.2], [0.56, -1.06], [0.5, -0.98]], 24, 0.02), C.copper, SHINY);
    m.add(new THREE.CircleGeometry(0.42, 20), C.cyan, { at: [0, -1.14, 0], rot: [Math.PI / 2, 0, 0], glow: 3 });
    for (const s of [-1, 1]) for (const z of [-0.45, 0, 0.45]) m.box([0.05, 0.12, 0.3], C.graphite, { ...SATIN, at: [s * 1.42, -0.4, z] });
    return m;
  });
}

/** Ribbed gangway between two spots, stopping short of the pads at either end. */
export function gangway(m: Kit, a: THREE.Vector3, b: THREE.Vector3, footing: Footing): void {
  const full = a.distanceTo(b);
  const len = full - 2.1;
  if (len < 0.2) return;
  m.within([(a.x + b.x) / 2, 0, (a.z + b.z) / 2], [0, Math.atan2(b.x - a.x, b.z - a.z), 0], () => {
    m.box([1.4, 0.12, len], 0xa9b1cc, { ...SATIN, at: [0, -0.085, 0] }, 0.03);
    const slats = Math.max(1, Math.round((full - 2.7) / 0.24));
    for (let i = 0; i < slats; i++) m.box([1.05, 0.03, 0.09], 0x6f7aa4, { ...SATIN, at: [0, -0.02, (i - (slats - 1) / 2) * 0.24] }, 0.01);
    const deep = footing === 'space' ? 0.36 : 0.16;
    m.box([0.8, deep, len], C.graphite, { ...SATIN, at: [0, -0.14 - deep / 2, 0] }, 0.04);
    for (const k of [-1, 1]) {
      m.add(new THREE.CapsuleGeometry(0.04, len, 4, 10), C.copper, { ...SHINY, at: [k * 0.71, -0.04, 0], rot: [Math.PI / 2, 0, 0] });
      m.box([0.03, 0.05, len], C.cyan, { at: [k * 0.69, -0.17, 0], glow: 1.8 }, 0.01);
    }
  });
}

/** Way each pad faces, from the space before it to the one after. */
export function headings(spaces: Space[]): number[] {
  return spaces.map((s) => {
    const to = spaces[s.next[0]].pos;
    const from = spaces.find((o) => o.next[0] === s.id)?.pos ?? s.pos;
    return Math.atan2(to.x - from.x, to.z - from.z);
  });
}

/**
 * The fixed cradle a module turns in: a toothed ring with a lit landing at
 * each of its four ways, green for in and amber for out.
 */
export function cradle(R: number): THREE.Mesh {
  return cachedModel(`station:cradle:${R}`, () => {
    const m = new Kit();
    m.add(turned([[R + 0.08, FLOOR - 0.7], [R + 0.55, FLOOR - 0.66], [R + 0.6, FLOOR - 0.4], [R + 0.5, FLOOR - 0.26], [R + 0.08, FLOOR - 0.24], [R + 0.08, FLOOR - 0.7]], 120, 0.04), 0x46517e, SATIN);
    m.around(72, () => m.box([0.2, 0.16, 0.16], C.copper, { ...SHINY, at: [0, FLOOR - 0.2, R + 0.24] }, 0.03));
    m.around(4, (i) => {
      const color = i % 2 ? C.marigold : 0x35e08a;
      m.box([2.3, 0.16, 0.62], C.ivory, { ...CERAMIC, at: [0, -0.1, R + 0.42] }, 0.05);
      m.box([1.5, 0.5, 0.5], C.graphite, { ...SATIN, at: [0, -0.42, R + 0.4] }, 0.05);
      for (const s of [-1, 1]) {
        m.box([0.2, 0.5, 0.34], C.hull, { ...SATIN, at: [s * 1.12, 0.1, R + 0.42] }, 0.04);
        m.box([0.12, 0.3, 0.36], color, { at: [s * 1.12, 0.14, R + 0.42], glow: 2.4 }, 0.03);
      }
      // Chevrons in the floor of the landing, pointing in or out.
      for (const z of [-0.12, 0.12]) for (const s of [-1, 1]) m.box([0.5, 0.02, 0.09], color, { at: [s * 0.19, -0.01, R + 0.42 + z], rot: [0, s * (i % 2 ? 0.6 : -0.6), 0], glow: 2 }, 0.005);
    });
    return m;
  });
}

/** Round floor window: copper frame and glass over a view of the planet far below. */
export function skylight(r: number): THREE.Group {
  const g = new THREE.Group();
  g.add(
    cachedModel(`station:skylight:${r}`, () => {
      const m = new Kit();
      m.add(turned([[r * 1.24, 0], [r * 1.2, 0.1], [r * 1.02, 0.12], [r, 0.02]], 56, 0.03), C.ivory, CERAMIC);
      m.add(new THREE.TorusGeometry(r, 0.05, 10, 56), C.copper, { ...SHINY, at: [0, 0.09, 0], rot: [Math.PI / 2, 0, 0] });
      m.add(new THREE.TorusGeometry(r * 0.5, 0.03, 8, 40), C.copper, { ...SHINY, at: [0, 0.08, 0], rot: [Math.PI / 2, 0, 0] });
      m.around(6, () => m.box([0.06, 0.05, r * 0.5], C.copper, { ...SHINY, at: [0, 0.07, r * 0.75] }, 0.02));
      return m;
    }),
  );
  const view = new THREE.Mesh(
    new THREE.CircleGeometry(r, 48),
    new THREE.ShaderMaterial({
      vertexShader: /* glsl */ `
        varying vec3 vW, vC;
        void main() {
          vec4 w = modelMatrix * vec4(position, 1.0);
          vW = w.xyz; vC = modelMatrix[3].xyz;
          gl_Position = projectionMatrix * viewMatrix * w;
        }`,
      fragmentShader: /* glsl */ `
        varying vec3 vW, vC;
        float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
        void main() {
          vec3 d = normalize(vW - cameraPosition);
          vec2 p = (vW.xz - vC.xz) + d.xz / -d.y * 2.6;
          float r = length(p - vec2(0.2, -0.6));
          vec3 col = vec3(0.012, 0.014, 0.05);
          col += step(0.9, hash(floor(p * 9.0))) * smoothstep(0.35, 0.0, length(fract(p * 9.0) - 0.5)) * vec3(0.9, 0.95, 1.0);
          col = mix(col, mix(vec3(0.03, 0.3, 0.42), vec3(0.01, 0.05, 0.16), smoothstep(-1.0, 1.4, p.x - p.y)), 1.0 - smoothstep(1.46, 1.5, r));
          col += vec3(0.1, 0.42, 0.9) * exp(-abs(r - 1.48) * 7.0) * 0.9;
          gl_FragColor = vec4(col, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }),
  );
  view.rotation.x = -Math.PI / 2;
  view.position.y = 0.03;
  const pane = new THREE.Mesh(new THREE.CircleGeometry(r, 48), glass(0x9fe8ff, 0.02));
  pane.rotation.x = -Math.PI / 2;
  pane.position.y = 0.06;
  g.add(view, pane);
  return g;
}
