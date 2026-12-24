import * as THREE from 'three';
import { cachedModel } from '../render/model';
import { bevelBox, bevelCylinder } from '../render/refine';
import { ball, blend, block, carve, ellipsoid, limb, lock, mirror, overlap, ripple, type Sdf, type V3 } from '../render/sculpt';
import { glowSprite } from './decor';
import { C, CERAMIC, cut, glass, hologram, Kit, lamp, light, neonSign, SATIN, shell, SHINY, turned } from './spaceKit';

/*
 * Landmarks, ships and residents of Star Station. Static parts of each prop
 * are one model (one draw call); anything that moves is a child kept in the
 * returned object so space.ts can animate it.
 */

const smooth = THREE.MathUtils.smoothstep;
const mixTo = (hex: number) => {
  const c = new THREE.Color(hex);
  return (k: THREE.Color, amount: number) => void k.lerp(c, amount);
};
const toIvory = mixTo(0xfff0dc);

/** Square lattice mast from y0 to y1, `w` across, tapering to `w1`. */
function lattice(m: Kit, y0: number, y1: number, w: number, w1: number, color: number, step = 0.8): void {
  const at = (k: number, i: number): V3 => {
    const r = ((w + (w1 - w) * k) / 2) * Math.SQRT2;
    const a = Math.PI / 4 + (i * Math.PI) / 2;
    return [Math.sin(a) * r, y0 + (y1 - y0) * k, Math.cos(a) * r];
  };
  const n = Math.max(1, Math.round((y1 - y0) / step));
  for (let i = 0; i < 4; i++) {
    m.strut(at(0, i), at(1, i), 0.055, color);
    for (let s = 0; s < n; s++) {
      m.strut(at(s / n, i), at((s + 1) / n, (i + 1) % 4), 0.028, C.steel, SATIN, 6);
      m.strut(at((s + 1) / n, i), at((s + 1) / n, (i + 1) % 4), 0.032, color, SATIN, 6);
    }
  }
}

// ------------------------------------------------------------------ the hub

export interface Spire {
  group: THREE.Group;
  /** Gimbal rings round the captive star, and the habitat wheel. */
  rings: THREE.Object3D[];
  wheel: THREE.Object3D;
  star: THREE.Mesh;
  halo: THREE.Sprite;
  beacon: THREE.Mesh;
}

/** The hub tower: a captive star held in gimbals above a turning habitat wheel. */
export function spire(): Spire {
  const group = new THREE.Group();
  group.add(
    cachedModel('station:spire', () => {
      const m = new Kit();
      m.add(turned([[4.5, 0], [4.45, 0.16], [4.1, 0.2], [4.05, 0.42], [3.5, 0.5], [3.4, 0.9], [2.7, 1.05], [0, 1.05]], 72, 0.06), C.ivory, CERAMIC);
      m.add(new THREE.TorusGeometry(4.08, 0.05, 8, 72), C.cyan, { at: [0, 0.24, 0], rot: [Math.PI / 2, 0, 0], glow: 1.9 });
      m.add(new THREE.TorusGeometry(3.46, 0.06, 8, 72), C.copper, { ...SHINY, at: [0, 0.92, 0], rot: [Math.PI / 2, 0, 0] });
      // Four lit doorways with steps, and fins between them.
      m.around(4, () => {
        m.box([1.5, 1.5, 0.9], C.ivory, { ...CERAMIC, at: [0, 0.95, 2.95] }, 0.12);
        m.box([1.66, 0.18, 1.06], C.copper, { ...SHINY, at: [0, 1.72, 2.95] }, 0.06);
        m.box([0.92, 1.15, 0.06], C.graphite, { ...SATIN, at: [0, 0.98, 3.4] });
        for (const s of [-1, 1]) m.box([0.38, 1.02, 0.05], C.cyan, { at: [s * 0.21, 0.96, 3.43], glow: 0.9 });
        for (let i = 0; i < 3; i++) m.box([1.2, 0.14, 0.3], 0xb9c0d8, { ...SATIN, at: [0, 0.36 - i * 0.12, 3.62 + i * 0.28] });
      });
      m.around(
        4,
        () => {
          m.add(cut([[0, 0], [2.0, 0], [1.75, 0.35], [0.75, 1.4], [0.35, 3.4], [0, 3.6]], 0.34, 0.06), C.hull, { ...SATIN, at: [0, 0.4, 1.85], rot: [0, -Math.PI / 2, 0] });
          m.add(cut([[0, 0], [1.6, 0], [0.62, 1.2], [0.24, 3.0], [0, 3.0]], 0.4, 0.04), C.copper, { ...SHINY, at: [0, 0.62, 1.82], rot: [0, -Math.PI / 2, 0] });
        },
        Math.PI / 4,
      );
      // Tower: waisted shaft in bands, with rows of windows.
      const waist = (y: number) => 1.32 + 0.62 * ((y - 3.4) / 2.4) ** 2;
      const bands: [number, number, number][] = [[1.0, 1.7, C.ivory], [1.7, 1.95, C.copper], [1.95, 3.1, C.ivory], [3.1, 3.3, C.teal], [3.3, 4.5, C.ivory], [4.5, 4.75, C.copper], [4.75, 5.3, C.ivory]];
      for (const [a, b, c] of bands) {
        const trim = c !== C.ivory;
        m.add(shell((y) => waist(y) + (trim ? 0.05 : 0), a, b, 5, 56), c, trim ? SHINY : CERAMIC);
        if (trim) for (const y of [a, b]) m.add(new THREE.TorusGeometry(waist(y) + 0.02, 0.035, 8, 56), c, { ...SHINY, at: [0, y, 0], rot: [Math.PI / 2, 0, 0] });
      }
      for (const y of [2.5, 3.85]) {
        m.around(10, (i) => {
          m.box([0.34, 0.5, 0.1], C.graphite, { ...SATIN, at: [0, y, waist(y) - 0.01] }, 0.04);
          m.box([0.24, 0.38, 0.1], C.lamp, { at: [0, y, waist(y) + 0.015], glow: (i * 7) % 5 === 0 ? 0.1 : 1.7 }, 0.03);
        });
      }
      // Observation gallery with raked panes.
      m.add(turned([[1.6, 5.15], [2.75, 5.5], [2.85, 5.72], [2.7, 5.8]], 64, 0.05), C.ivory, CERAMIC);
      m.add(new THREE.CylinderGeometry(2.42, 2.66, 0.62, 48, 1, true), C.cyan, { at: [0, 6.1, 0], glow: 0.55, roughness: 0.08 });
      m.around(16, () => m.strut([0, 5.78, 2.72], [0, 6.44, 2.46], 0.045, C.ivory, CERAMIC));
      m.add(turned([[2.5, 6.4], [2.72, 6.46], [2.6, 6.66], [1.5, 6.95], [1.1, 7.0], [0, 7.0]], 64, 0.06), C.hull, SATIN);
      m.add(new THREE.TorusGeometry(2.66, 0.05, 8, 64), C.copper, { ...SHINY, at: [0, 6.54, 0], rot: [Math.PI / 2, 0, 0] });
      // Three horns cradling the star.
      m.around(3, () => {
        m.pipe([[0, 6.75, 1.25], [0, 7.3, 1.75], [0, 8.1, 1.85], [0, 8.8, 1.55]], 0.13, C.ivory, CERAMIC);
        m.add(new THREE.ConeGeometry(0.13, 0.4, 16), C.copper, { ...SHINY, at: [0, 8.95, 1.44], rot: [-0.65, 0, 0] });
        m.add(new THREE.SphereGeometry(0.16, 16, 12), C.copper, { ...SHINY, at: [0, 7.3, 1.75] });
      });
      m.add(turned([[0.8, 6.95], [0.75, 7.15], [0.3, 7.3], [0, 7.3]], 32, 0.04), C.copper, SHINY);
      return m;
    }),
  );

  const wheel = cachedModel('station:wheel', () => {
    const m = new Kit();
    const R = 4.35;
    m.add(new THREE.TorusGeometry(R, 0.2, 14, 96), C.hull, { ...SATIN, rot: [Math.PI / 2, 0, 0] });
    m.around(12, (i) => {
      const accent = [C.coral, C.teal, C.marigold][i % 3];
      m.within([0, 0, R], [0, 0, 0], () => {
        m.add(new THREE.CapsuleGeometry(0.36, 0.9, 8, 20), C.ivory, { ...CERAMIC, rot: [0, 0, Math.PI / 2] });
        for (const x of [-0.4, 0.4]) m.add(new THREE.TorusGeometry(0.365, 0.035, 8, 28), accent, { ...CERAMIC, at: [x, 0, 0], rot: [0, Math.PI / 2, 0] });
        for (const x of [-0.17, 0.17]) {
          m.add(new THREE.CylinderGeometry(0.12, 0.12, 0.05, 20), C.graphite, { ...SATIN, at: [x, 0.06, 0.345], rot: [Math.PI / 2, 0, 0] });
          m.add(new THREE.CylinderGeometry(0.085, 0.085, 0.06, 20), C.lamp, { at: [x, 0.06, 0.352], rot: [Math.PI / 2, 0, 0], glow: 1.9 });
        }
        m.box([0.5, 0.05, 0.3], accent, { ...CERAMIC, at: [0, 0.36, 0] });
      });
    });
    m.around(6, () => {
      m.strut([0, 0.12, 1.4], [0, 0.05, R], 0.05, C.steel);
      m.strut([0, -0.14, 1.4], [0, -0.05, R], 0.05, C.steel);
      for (let i = 0; i < 6; i++) m.strut([0, 0.1, 1.5 + i * 0.46], [0, -0.1, 1.73 + i * 0.46], 0.022, C.steel, SATIN, 6);
    });
    m.add(turned([[1.42, -0.2], [1.62, -0.14], [1.62, 0.14], [1.42, 0.2]], 48, 0.04), C.copper, SHINY);
    return m;
  });
  wheel.position.y = 3.4;
  group.add(wheel);

  // The captive star: churning plasma behind its own glare.
  const star = new THREE.Mesh(
    new THREE.SphereGeometry(0.78, 48, 32),
    new THREE.ShaderMaterial({
      uniforms: { time: { value: 0 } },
      vertexShader: /* glsl */ `
        varying vec3 vP, vN, vV;
        void main() {
          vP = position; vN = normalize(normalMatrix * normal);
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          vV = normalize(-mv.xyz);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */ `
        uniform float time;
        varying vec3 vP, vN, vV;
        void main() {
          vec3 p = vP * 5.0;
          float n = 0.0, a = 0.5;
          for (int i = 0; i < 4; i++) {
            p += sin(p.yzx * 1.3 + time * (0.5 + float(i) * 0.25)) * 0.7;
            n += abs(sin(p.x + p.y * 0.7 + p.z * 0.9)) * a;
            p *= 1.7; a *= 0.55;
          }
          float rim = pow(1.0 - max(dot(vN, vV), 0.0), 2.0);
          vec3 col = mix(vec3(1.0, 0.26, 0.04), vec3(1.0, 0.72, 0.22), smoothstep(0.3, 0.9, n));
          col = mix(col, vec3(1.0, 0.95, 0.75), smoothstep(0.75, 1.1, n));
          gl_FragColor = vec4(col * (1.7 + rim * 1.6), 1.0);
          #include <colorspace_fragment>
        }`,
    }),
  );
  star.position.y = 8.2;
  const halo = glowSprite(0xff9a3c, 5.2, 0.55);
  halo.position.y = 8.2;
  group.add(star, halo);
  const rings = [1.12, 1.32].map((r, i) => {
    const pivot = new THREE.Group();
    pivot.position.y = 8.2;
    pivot.add(
      cachedModel(`station:gimbal:${i}`, () => {
        const m = new Kit();
        m.add(turned([[r - 0.05, -0.07], [r + 0.05, -0.07], [r + 0.05, 0.07], [r - 0.05, 0.07], [r - 0.05, -0.07]], 72, 0.02), i ? C.copper : C.ivory, i ? SHINY : CERAMIC);
        m.around(i ? 8 : 4, () => m.add(new THREE.SphereGeometry(0.075, 14, 10), i ? C.cyan : C.copper, { ...(i ? { glow: 2 } : SHINY), at: [0, 0, r + 0.03] }));
        return m;
      }),
    );
    group.add(pivot);
    return pivot;
  });
  const beacon = lamp(0.1, C.coral, 3);
  beacon.position.y = 7.4;
  group.add(beacon);
  return { group, rings, wheel, star, halo, beacon };
}

// ------------------------------------------------------------------ launch pad

export interface Rocket {
  group: THREE.Group;
  flame: THREE.Group;
}

/** The courier rocket: a fat teardrop on three swept legs. Origin under its feet. */
export function rocket(): Rocket {
  const group = new THREE.Group();
  const radius = (y: number) => (y < 2.6 ? 0.62 + 0.62 * Math.sin((Math.max(0, y - 0.9) / 1.7) * (Math.PI / 2)) : 1.24 * Math.cos((((y - 2.6) / 4.5) ** 1.25 * Math.PI) / 2));
  group.add(
    cachedModel('station:rocket', () => {
      const m = new Kit();
      const bands: [number, number, number][] = [[0.9, 1.35, C.graphite], [1.35, 1.75, C.marigold], [1.75, 3.55, C.ivory], [3.55, 3.85, C.teal], [3.85, 5.35, C.ivory], [5.35, 7.08, C.coral]];
      for (const [a, b, c] of bands) {
        m.add(shell(radius, a, b, 10, 56), c, c === C.graphite ? SATIN : { roughness: 0.22, metalness: 0.08 });
        m.add(new THREE.TorusGeometry(radius(a) + 0.004, 0.03, 8, 56), C.steel, { ...SHINY, at: [0, a, 0], rot: [Math.PI / 2, 0, 0] });
      }
      m.add(new THREE.CapsuleGeometry(0.05, 0.5, 6, 12), C.steel, { ...SHINY, at: [0, 7.25, 0] });
      m.add(new THREE.SphereGeometry(0.12, 20, 14), C.marigold, { at: [0, 7.6, 0], glow: 1.6 });
      // Portholes and riveted panels.
      for (const [y, r, yaw] of [[4.55, 0.34, 0.35], [2.9, 0.24, 0.35], [2.9, 0.24, -0.35], [4.55, 0.24, 2.4], [2.9, 0.24, 2.4]]) {
        const lean = Math.atan2(radius(y - 0.1) - radius(y + 0.1), 0.2);
        m.within([Math.sin(yaw) * radius(y), y, Math.cos(yaw) * radius(y)], [-lean, yaw, 0], () => {
          m.add(new THREE.TorusGeometry(r, 0.075, 12, 36), C.copper, SHINY);
          m.add(new THREE.SphereGeometry(r, 24, 14), C.cyan, { scale: [1, 1, 0.3], glow: 0.7, roughness: 0.05 });
          for (let i = 0; i < 8; i++) m.add(new THREE.SphereGeometry(0.026, 8, 6), C.steel, { ...SHINY, at: [Math.cos(i * 0.785) * r, Math.sin(i * 0.785) * r, 0.075] });
        });
      }
      m.around(20, () => {
        m.add(new THREE.SphereGeometry(0.03, 8, 6), C.steel, { ...SHINY, at: [0, 1.95, radius(1.95)] });
        m.add(new THREE.SphereGeometry(0.03, 8, 6), C.steel, { ...SHINY, at: [0, 5.2, radius(5.2)] });
      });
      // Swept fins that double as landing legs.
      m.around(3, () => {
        m.add(cut([[0, 2.35], [0.45, 2.1], [1.15, 1.1], [1.3, 0.12], [1.05, 0.12], [0.75, 0.8], [0, 1.05]], 0.2, 0.06, true), C.coral, { roughness: 0.25, at: [0, 0, 0.92], rot: [0, -Math.PI / 2, 0] });
        m.add(bevelCylinder(0.24, 0.3, 0.14, 24, 0.04), C.graphite, { ...SATIN, at: [0, 0.07, 2.08] });
        m.strut([0, 0.14, 2.08], [0, 0.5, 2.02], 0.06, C.steel, SHINY);
        m.box([0.225, 0.5, 0.1], C.marigold, { ...CERAMIC, at: [0, 1.15, 1.72], rot: [-0.45, 0, 0] });
      }, Math.PI);
      m.around(3, () => {
        m.add(turned([[0.36, 0.3], [0.24, 0.62], [0.2, 0.92], [0.17, 0.92], [0.32, 0.3]], 28, 0.02), C.copper, { ...SHINY, at: [0, 0, 0.32] });
        m.add(new THREE.CircleGeometry(0.28, 20), 0xff8a3c, { at: [0, 0.42, 0.32], rot: [Math.PI / 2, 0, 0], glow: 0.8 });
      });
      return m;
    }),
  );
  const flame = new THREE.Group();
  for (const [c, s, y, o] of [[0xfff2c8, 2, -0.1, 1], [0xffa040, 3, -1.1, 0.85], [0xff5a3a, 3.4, -2.3, 0.55], [0x9ff3ff, 2.6, -3.4, 0.35]] as const) {
    const g = glowSprite(c, s, o);
    g.position.y = y;
    flame.add(g);
  }
  flame.visible = false;
  group.add(flame);
  return { group, flame };
}

export interface LaunchPad {
  group: THREE.Group;
  lights: THREE.Mesh[];
  beacon: THREE.Mesh;
}

/** Flame grate, blast ring and service gantry. */
export function launchPad(): LaunchPad {
  const group = new THREE.Group();
  group.add(
    cachedModel('station:launchpad', () => {
      const m = new Kit();
      m.add(turned([[2.95, 0], [2.85, 0.22], [2.5, 0.3], [1.45, 0.3], [1.4, 0.06], [0, 0.06]], 64, 0.05), C.hull, SATIN);
      m.add(new THREE.CircleGeometry(1.42, 32), 0xff7a2a, { at: [0, 0.08, 0], rot: [-Math.PI / 2, 0, 0], glow: 0.6 });
      for (let i = -5; i <= 5; i++) {
        const w = Math.sqrt(1.42 ** 2 - (i * 0.25) ** 2) * 2;
        m.box([w, 0.1, 0.07], C.graphite, { ...SATIN, at: [0, 0.24, i * 0.25] }, 0.015);
      }
      m.around(24, (i) => m.box([0.4, 0.05, 0.5], i % 2 ? C.marigold : C.graphite, { ...CERAMIC, at: [0, 0.31, 2.18] }, 0.015));
      m.within([-2.75, 0.1, -1.2], [0, 0.2, 0], () => {
        lattice(m, 0, 8, 1.1, 0.95, C.coral);
        for (const y of [2.4, 4.8, 7.2]) {
          m.box([1.5, 0.08, 1.5], C.steel, { ...SATIN, at: [0, y, 0] });
          for (const [x, z] of [[-0.7, 0.7], [0.7, 0.7], [0.7, -0.7], [-0.7, -0.7]]) m.strut([x, y, z], [x, y + 0.42, z], 0.022, C.marigold);
          for (const z of [-0.7, 0.7]) m.strut([-0.7, y + 0.42, z], [0.7, y + 0.42, z], 0.022, C.marigold);
          m.add(new THREE.SphereGeometry(0.07, 12, 8), C.lamp, { at: [0, y - 0.1, 0.72], glow: 2.4 });
        }
        // Crew arm and umbilical hoses reaching for the hull.
        m.box([1.5, 0.5, 0.5], C.ivory, { ...CERAMIC, at: [1.2, 5.15, 0.25], rot: [0, -0.3, 0] }, 0.08);
        m.box([0.9, 0.2, 0.05], C.cyan, { at: [1.28, 5.2, 0.52], rot: [0, -0.3, 0], glow: 1.4 });
        m.pipe([[0.5, 2.9, 0.3], [1.0, 2.3, 0.6], [1.5, 2.2, 0.85], [1.75, 2.5, 1]], 0.06, C.marigold, CERAMIC);
        m.pipe([[0.5, 3.3, 0.3], [0.95, 2.8, 0.7], [1.45, 2.7, 0.95], [1.75, 3.0, 1.05]], 0.05, C.teal, CERAMIC);
        m.strut([0, 8, 0], [0, 9, 0], 0.03, C.steel);
      });
      return m;
    }),
  );
  const lights: THREE.Mesh[] = [];
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const l = lamp(0.085, C.coral, 3);
    l.position.set(Math.cos(a) * 2.7, 0.32, Math.sin(a) * 2.7);
    lights.push(l);
  }
  const beacon = lamp(0.12, C.coral, 3.5);
  beacon.position.set(-2.75, 9.15, -1.2);
  group.add(...lights, beacon);
  return { group, lights, beacon };
}

// ------------------------------------------------------------------ garden module

/** Leaves and petals by the hundred; nudged out of round so it isn't smoothed up to a heavier sphere. */
const LEAF = new THREE.SphereGeometry(1, 7, 5).scale(1, 0.99, 1);

/** Curling frond made of paired leaflets. */
function fern(m: Kit, at: V3, yaw: number, size: number, color: number): void {
  m.within(at, [0, yaw, 0], () => {
    for (let i = 0; i < 7; i++) {
      const k = i / 6;
      const z = Math.sin(k * 1.5) * 0.75 * size;
      const y = Math.sin(k * 2.4) * 0.42 * size;
      for (const s of [-1, 1]) m.add(LEAF, color, { at: [s * 0.11 * size * (1.2 - k), y, z], rot: [0.2 + k, s * 0.9, 0], scale: [0.05 * size, 0.014 * size, 0.17 * size * (1.25 - k * 0.8)], finish: 'foliage' });
    }
  });
}

export interface Garden {
  group: THREE.Group;
  plants: THREE.Object3D[];
}

/** Glass biodome on a planted mound; everything inside glows a little. */
export function biodome(): Garden {
  const group = new THREE.Group();
  const R = 1.55;
  group.add(
    cachedModel('station:biodome', () => {
      const m = new Kit();
      m.add(turned([[R + 0.32, 0], [R + 0.28, 0.24], [R + 0.05, 0.34], [R - 0.1, 0.34], [R - 0.12, 0.2]], 64, 0.05), C.ivory, CERAMIC);
      m.add(new THREE.TorusGeometry(R + 0.29, 0.035, 8, 64), 0x6dffa8, { at: [0, 0.14, 0], rot: [Math.PI / 2, 0, 0], glow: 1.4 });
      const soil: Sdf = (x, y, z) => (y - 0.3 - Math.sin(x * 2.4 + 1) * Math.cos(z * 2.1) * 0.09 - 0.22 * Math.max(0, 1 - Math.hypot(x + 0.4, z + 0.3))) * 0.8;
      const loam = mixTo(0x5c3a34);
      m.sculpt(overlap(0.05, soil, (x, y, z) => Math.max(Math.hypot(x, z) - R + 0.08, 0.1 - y)), 0x3f9a4e, { cell: 0.09, min: [-R, 0.08, -R], max: [R, 0.75, R], finish: 'foliage', paint: (c, x, _y, z) => loam(c, smooth(Math.sin(x * 3.1) * Math.sin(z * 2.7 + 1), 0.2, 0.7) * 0.8) });
      // Geodesic frame.
      const ico = new THREE.IcosahedronGeometry(R, 1).getAttribute('position');
      const seen = new Set<string>();
      const v = (i: number): V3 => [ico.getX(i), ico.getY(i), ico.getZ(i)];
      const id = (p: V3) => p.map((n) => Math.round(n * 50)).join();
      for (let i = 0; i < ico.count; i += 3) {
        for (const [a, b] of [[0, 1], [1, 2], [2, 0]]) {
          const [p, q] = [v(i + a), v(i + b)];
          if (p[1] < -0.05 || q[1] < -0.05) continue;
          const key = [id(p), id(q)].sort().join('|');
          if (seen.has(key)) continue;
          seen.add(key);
          m.strut([p[0], p[1] + 0.32, p[2]], [q[0], q[1] + 0.32, q[2]], 0.026, C.ivory, CERAMIC, 6);
          m.add(new THREE.SphereGeometry(0.055, 10, 8), C.copper, { ...SHINY, at: [p[0], p[1] + 0.32, p[2]] });
        }
      }
      for (let i = 0; i < 7; i++) fern(m, [Math.cos(i * 0.9) * 1.05, 0.34, Math.sin(i * 0.9) * 1.05], i * 1.7, 0.7, i % 2 ? 0x3cb868 : 0x1f8a5c);
      return m;
    }),
  );
  const plants: THREE.Object3D[] = [];
  const plant = (key: string, x: number, z: number, build: (m: Kit) => void) => {
    const o = cachedModel(`station:plant:${key}`, () => {
      const m = new Kit();
      build(m);
      return m;
    });
    o.position.set(x, 0.36, z);
    plants.push(o);
    group.add(o);
  };
  plant('tree', -0.35, -0.3, (m) => {
    const trunk = blend(0.06, lock([[0, 0, 0], [0.09, 0.35, 0], [-0.03, 0.7, 0.03], [0.02, 0.95, 0]], (t) => 0.1 - t * 0.05), ...[0, 2.1, 4.2].map((a) => limb([0, 0.05, 0], [Math.cos(a) * 0.2, 0, Math.sin(a) * 0.2], 0.05, 0.02)));
    m.sculpt(trunk, 0x7a4a9a, { cell: 0.035, min: [-0.3, -0.06, -0.3], max: [0.3, 1.02, 0.3], finish: 'wood' });
    const pink = mixTo(0xffa0dc);
    for (const [x, y, z, r] of [[0, 1.02, 0, 0.32], [0.27, 0.88, 0.08, 0.2], [-0.24, 0.86, -0.1, 0.22], [0.02, 0.84, 0.25, 0.19]]) m.add(new THREE.IcosahedronGeometry(r, 3), 0xe0409a, { at: [x, y, z], finish: 'foliage', glow: 0.25, paint: (c, _x, yy) => pink(c, smooth(yy / r, -0.4, 1)) });
  });
  plant('bulbs', 0.75, 0.15, (m) => {
    for (const [x, z, h, c] of [[0, 0, 0.62, C.cyan], [0.22, 0.18, 0.4, C.marigold], [-0.16, 0.24, 0.48, 0xb98cff]]) {
      m.pipe([[x, 0, z], [x + 0.03, h * 0.5, z], [x - 0.02, h, z]], 0.024, C.leaf, { finish: 'foliage' });
      m.add(new THREE.SphereGeometry(0.12, 18, 14), c, { at: [x - 0.02, h + 0.06, z], scale: [1, 1.25, 1], glow: 1.1 });
      for (let i = 0; i < 5; i++) m.add(new THREE.SphereGeometry(0.1, 10, 6), C.leaf, { at: [x + Math.cos(i * 1.257) * 0.08, h - 0.05, z + Math.sin(i * 1.257) * 0.08], scale: [0.6, 0.18, 0.6], finish: 'foliage' });
    }
  });
  plant('caps', 0.1, 0.85, (m) => {
    for (const [x, z, s] of [[0, 0, 1], [0.32, -0.08, 0.65], [-0.28, 0.05, 0.75]]) {
      m.add(turned([[0.09 * s, 0], [0.06 * s, 0.22 * s], [0.05 * s, 0.34 * s]], 18, 0.02), 0xf3e2d0, { at: [x, 0, z] });
      m.add(turned([[0.04 * s, 0.33 * s], [0.25 * s, 0.31 * s], [0.24 * s, 0.38 * s], [0.12 * s, 0.5 * s], [0, 0.53 * s]], 28, 0.05), 0x7a3fd0, { at: [x, 0, z], roughness: 0.3 });
      for (let i = 0; i < 6; i++) m.add(new THREE.SphereGeometry(0.028 * s, 8, 6), 0xc8ffe8, { at: [x + Math.cos(i * 1.05 + s) * 0.16 * s, 0.45 * s, z + Math.sin(i * 1.05 + s) * 0.16 * s], glow: 1.6 });
    }
  });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(R, 40, 20, 0, Math.PI * 2, 0, Math.PI / 2), glass(0xbff8e0, 0.06));
  dome.position.y = 0.32;
  dome.renderOrder = 2;
  group.add(dome);
  return { group, plants };
}

/** Ringed pool with lily pads, a fountain orchid and glowing reeds. */
export function pond(): THREE.Group {
  const g = new THREE.Group();
  g.add(
    cachedModel('station:pond', () => {
      const m = new Kit();
      m.add(turned([[1.6, 0], [1.56, 0.26], [1.28, 0.3], [1.22, 0.1]], 56, 0.05), C.ivory, CERAMIC);
      m.add(new THREE.TorusGeometry(1.42, 0.03, 8, 56), C.copper, { ...SHINY, at: [0, 0.3, 0], rot: [Math.PI / 2, 0, 0] });
      m.add(new THREE.CircleGeometry(1.26, 40), 0x0f6f8a, { at: [0, 0.19, 0], rot: [-Math.PI / 2, 0, 0], roughness: 0.05, glow: 0.25 });
      for (const [x, z, r] of [[0.6, 0.3, 0.24], [-0.5, 0.62, 0.2], [0.15, -0.7, 0.26], [-0.8, -0.1, 0.17]]) {
        m.add(new THREE.CylinderGeometry(r, r * 0.92, 0.03, 24, 1, false, 0.3, 5.7), 0x2ea866, { at: [x, 0.21, z], finish: 'foliage' });
        if (r > 0.22) for (let i = 0; i < 7; i++) m.add(LEAF, 0xff86c8, { at: [x + Math.cos(i * 0.9) * 0.05, 0.27, z + Math.sin(i * 0.9) * 0.05], rot: [0, -i * 0.9, 0.7], scale: [0.075, 0.026, 0.038], glow: 0.35 });
      }
      m.around(9, (i) => {
        m.strut([0, 0.3, 1.42], [0, 0.75 + (i % 3) * 0.18, 1.46], 0.02, C.leaf, { finish: 'foliage' }, 6);
        m.add(new THREE.CapsuleGeometry(0.045, 0.14, 4, 10), [C.cyan, 0xb98cff, 0x8dffb0][i % 3], { at: [0, 0.84 + (i % 3) * 0.18, 1.46], glow: 1.3 });
      }, 0.3);
      m.add(turned([[0.18, 0.18], [0.1, 0.4], [0.26, 0.62], [0.3, 0.66], [0, 0.6]], 28, 0.03), C.copper, SHINY);
      m.add(new THREE.SphereGeometry(0.15, 20, 14), C.cyan, { at: [0, 0.76, 0], glow: 1.2 });
      return m;
    }),
  );
  return g;
}

// ------------------------------------------------------------------ cargo module

/** Corrugated container with corner castings, doors and a stencilled stripe. */
function container(m: Kit, at: V3, yaw: number, color: number): void {
  const paint = { roughness: 0.45, metalness: 0.15 };
  m.within(at, [0, yaw, 0], () => {
    m.box([1.9, 0.86, 0.86], color, paint, 0.03);
    for (let i = -6; i <= 6; i++) {
      m.box([0.06, 0.72, 0.92], color, { ...paint, at: [i * 0.135, 0, 0] }, 0.018);
      m.box([0.06, 0.9, 0.7], color, { ...paint, at: [i * 0.135, 0.01, 0] }, 0.018);
    }
    for (const x of [-0.95, 0.95]) for (const y of [-0.42, 0.42]) for (const z of [-0.42, 0.42]) m.box([0.14, 0.14, 0.14], C.graphite, { ...SATIN, at: [x, y, z] }, 0.03);
    for (const y of [-0.42, 0.42]) for (const z of [-0.43, 0.43]) m.box([1.9, 0.07, 0.07], C.graphite, { ...SATIN, at: [0, y, z] }, 0.015);
    for (const z of [-0.22, 0.22]) {
      m.box([0.04, 0.72, 0.38], color, { ...paint, at: [0.95, 0, z] }, 0.015);
      m.strut([0.985, -0.34, z * 0.5], [0.985, 0.34, z * 0.5], 0.018, C.steel, SHINY);
      m.box([0.03, 0.05, 0.16], C.steel, { ...SHINY, at: [0.995, -0.04, z * 0.7] }, 0.01);
    }
    m.box([0.62, 0.3, 0.02], C.ivory, { ...CERAMIC, at: [-0.4, 0.12, 0.465] }, 0.005);
    m.box([0.4, 0.05, 0.025], C.graphite, { ...CERAMIC, at: [-0.4, 0.17, 0.467] }, 0.005);
    m.box([0.26, 0.05, 0.025], color, { ...CERAMIC, at: [-0.47, 0.07, 0.467] }, 0.005);
  });
}

export function containers(): THREE.Mesh {
  return cachedModel('station:containers', () => {
    const m = new Kit();
    container(m, [0, 0.45, -0.52], 0.03, C.coral);
    container(m, [0.08, 0.45, 0.52], -0.06, C.teal);
    container(m, [-0.05, 1.33, 0], 0.1, C.marigold);
    for (const [x, z, s] of [[-1.35, 0.7, 0.42], [-1.42, 0.12, 0.34], [1.32, -0.2, 0.36]]) crate(m, [x, s / 2, z], s, s * 3);
    return m;
  });
}

/** Banded cargo crate with a status light. */
export function crate(m: Kit, at: V3, s: number, yaw: number): void {
  m.within(at, [0, yaw, 0], () => {
    m.box([s, s, s], 0xc4875a, { roughness: 0.6 }, s * 0.05);
    for (const d of [-0.3, 0.3]) {
      m.box([s * 0.12, s * 1.05, s * 1.05], C.graphite, { ...SATIN, at: [d * s, 0, 0] }, s * 0.02);
    }
    m.box([s * 0.3, s * 0.3, s * 1.03], C.ivory, CERAMIC, s * 0.02);
    m.add(new THREE.SphereGeometry(s * 0.06, 10, 8), 0x6dffa8, { at: [0, 0, s * 0.53], glow: 2 });
  });
}

export interface Crane {
  group: THREE.Group;
  jib: THREE.Group;
  cable: THREE.Mesh;
  hook: THREE.Mesh;
}

/** Tower crane with a slewing jib and a crate on the hook. */
export function crane(): Crane {
  const group = new THREE.Group();
  group.add(
    cachedModel('station:crane', () => {
      const m = new Kit();
      m.box([1.3, 0.3, 1.3], C.hull, { ...SATIN, at: [0, 0.15, 0] }, 0.08);
      for (const [x, z] of [[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, 0.5]]) m.add(bevelCylinder(0.1, 0.12, 0.12, 16), C.copper, { ...SHINY, at: [x, 0.34, z] });
      lattice(m, 0.3, 4, 0.55, 0.45, C.marigold, 0.55);
      m.add(turned([[0.42, 4], [0.45, 4.12], [0.3, 4.2], [0, 4.2]], 32, 0.03), C.graphite, SATIN);
      return m;
    }),
  );
  const jib = new THREE.Group();
  jib.position.y = 4.2;
  jib.add(
    cachedModel('station:jib', () => {
      const m = new Kit();
      const a = (x: number, k: number): V3 => (k === 2 ? [x, 0.42, 0] : [x, 0.08, k ? 0.17 : -0.17]);
      for (let k = 0; k < 3; k++) m.strut(a(-1.2, k), a(2.7, k), 0.034, C.marigold);
      for (let i = 0; i < 10; i++) {
        const [x, y] = [-1.2 + i * 0.39, -0.81 + i * 0.39];
        for (let k = 0; k < 3; k++) m.strut(a(x, k), a(y, (k + 1) % 3), 0.02, C.marigold, SATIN, 6);
      }
      m.box([0.62, 0.5, 0.5], C.ivory, { ...CERAMIC, at: [0.15, 0.2, 0.45] }, 0.08);
      m.box([0.36, 0.24, 0.05], C.cyan, { at: [0.22, 0.26, 0.7], glow: 0.9 });
      m.box([0.5, 0.42, 0.62], C.graphite, { ...SATIN, at: [-1.15, 0.1, 0] }, 0.06);
      m.strut([0, 0.4, 0], [0, 1, 0], 0.04, C.marigold);
      m.strut([0, 1, 0], [2.3, 0.42, 0], 0.014, C.steel, SATIN, 6);
      m.strut([0, 1, 0], [-1.1, 0.42, 0], 0.014, C.steel, SATIN, 6);
      return m;
    }),
  );
  const drop = new THREE.Group();
  drop.position.set(2.2, 0.05, 0);
  const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 1, 6), light(C.steel, 0.4));
  const hook = cachedModel('station:hook', () => {
    const m = new Kit();
    m.box([0.16, 0.16, 0.16], C.marigold, { ...SATIN, at: [0, 0.42, 0] });
    for (const [x, z] of [[-0.2, -0.2], [0.2, -0.2], [0.2, 0.2], [-0.2, 0.2]]) m.strut([0, 0.38, 0], [x, 0.24, z], 0.012, C.steel, SATIN, 6);
    crate(m, [0, 0, 0], 0.48, 0);
    return m;
  });
  drop.add(cable, hook);
  jib.add(drop);
  group.add(jib);
  return { group, jib, cable, hook };
}

// ------------------------------------------------------------------ power module

export interface Reactor {
  group: THREE.Group;
  coils: THREE.Mesh[];
  core: THREE.Mesh;
}

/** Fusion bottle: a glowing column stacked with coils that pulse in turn. */
export function reactor(): Reactor {
  const group = new THREE.Group();
  group.add(
    cachedModel('station:reactor', () => {
      const m = new Kit();
      m.add(turned([[1.55, 0], [1.5, 0.22], [1.15, 0.32], [1.05, 0.6], [0.6, 0.68], [0, 0.68]], 56, 0.05), C.ivory, CERAMIC);
      m.add(new THREE.TorusGeometry(1.1, 0.045, 8, 56), C.copper, { ...SHINY, at: [0, 0.6, 0], rot: [Math.PI / 2, 0, 0] });
      m.add(turned([[0.5, 2.7], [0.95, 2.78], [0.98, 2.95], [0.6, 3.2], [0.24, 3.3], [0.2, 3.5], [0, 3.52]], 56, 0.04), C.ivory, CERAMIC);
      m.around(4, () => {
        m.add(cut([[0, 0], [0.55, 0], [0.4, 0.5], [0.2, 0.9], [0.2, 1.7], [0.42, 2.45], [0, 2.45]], 0.16, 0.03), C.hull, { ...SATIN, at: [0, 0.4, 0.82], rot: [0, -Math.PI / 2, 0] });
        m.pipe([[0.5, 0.2, 1.4], [0.55, 0.6, 1.35], [0.45, 0.75, 1.05]], 0.05, C.copper, SHINY);
        m.box([0.4, 0.26, 0.1], C.graphite, { ...SATIN, at: [0, 0.34, 1.32], rot: [-0.5, 0, 0] });
        m.box([0.3, 0.16, 0.1], 0xb77bff, { at: [0, 0.355, 1.335], rot: [-0.5, 0, 0], glow: 1.5 });
      });
      return m;
    }),
  );
  const core = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 2.1, 32, 1, true), light(0x9a6bff, 2.4));
  core.position.y = 1.7;
  group.add(core);
  const coils = Array.from({ length: 4 }, (_, i) => {
    const c = cachedModel('station:coil', () => new Kit().add(turned([[0.46, -0.12], [0.68, -0.12], [0.68, 0.12], [0.46, 0.12], [0.46, -0.12]], 48, 0.04), C.copper, SHINY));
    c.position.y = 0.98 + i * 0.47;
    group.add(c);
    return c;
  });
  return { group, coils, core };
}

/** Round fuel tanks on legs, plumbed together. */
export function tanks(): THREE.Mesh {
  return cachedModel('station:tanks', () => {
    const m = new Kit();
    for (const [x, z, r, c] of [[-0.55, -0.35, 0.82, C.coral], [0.85, 0.1, 0.62, C.teal], [-0.2, 0.98, 0.48, C.marigold]]) {
      const y = r + 0.32;
      m.within([x, y, z], [0, r * 4, 0], () => {
        m.add(new THREE.SphereGeometry(r, 40, 28), C.ivory, { roughness: 0.24, metalness: 0.1 });
        m.add(shell((h) => Math.sqrt(r * r - h * h) + 0.012, -r * 0.2, r * 0.2, 6, 48), c, { roughness: 0.3 });
        for (const h of [-0.2, 0.2]) m.add(new THREE.TorusGeometry(Math.sqrt(1 - h * h) * r + 0.01, 0.022, 8, 48), C.steel, { ...SHINY, at: [0, h * r, 0], rot: [Math.PI / 2, 0, 0] });
        m.around(4, () => m.strut([0, -r * 0.35, r * 0.94], [0, -y, r * 0.98], 0.05, C.hull), 0.4);
        m.add(turned([[r * 0.3, r * 0.94], [r * 0.28, r * 1.04], [0.07, r * 1.08], [0.07, r * 1.2], [0, r * 1.22]], 24, 0.02), C.copper, SHINY);
        for (let i = 0; i < 6; i++) m.strut([-0.09, -y + 0.12 + i * (y / 5), r * 1.02], [0.09, -y + 0.12 + i * (y / 5), r * 1.02], 0.014, C.steel, SATIN, 6);
        for (const s of [-0.09, 0.09]) m.strut([s, -y, r * 1.02], [s, r * 0.25, r * 1.02], 0.018, C.steel, SATIN, 6);
        m.add(new THREE.CylinderGeometry(0.09, 0.09, 0.05, 20), 0x9dffce, { at: [r * 0.55, r * 0.45, r * 0.72], rot: [1.1, 0, -0.5], glow: 1.1 });
      });
    }
    m.pipe([[-0.55, 0.3, -0.35], [-0.1, 0.16, 0.0], [0.4, 0.16, 0.2], [0.85, 0.3, 0.1]], 0.075, C.copper, SHINY);
    m.pipe([[-0.55, 0.3, -0.35], [-0.6, 0.16, 0.35], [-0.35, 0.16, 0.8], [-0.2, 0.3, 0.98]], 0.075, C.copper, SHINY);
    return m;
  });
}

// ------------------------------------------------------------------ market module

export interface Cafe {
  group: THREE.Group;
  /** Rotating ringed doughnut on the roof. */
  sign: THREE.Object3D;
}

/** Orbit Donuts: a round kiosk with a striped awning, stools and a planet-sized treat on top. */
export function cafe(): Cafe {
  const group = new THREE.Group();
  group.add(
    cachedModel('station:cafe', () => {
      const m = new Kit();
      m.add(turned([[1.0, 0], [1.05, 0.1], [0.98, 0.16], [1.0, 0.72], [1.18, 0.78], [1.18, 0.86], [0.7, 0.88], [0.7, 0.5]], 56, 0.03), C.teal, { roughness: 0.3 });
      m.add(turned([[0.98, 0.76], [1.2, 0.8], [1.2, 0.87], [0.7, 0.89]], 56, 0.02), C.ivory, CERAMIC);
      m.add(new THREE.TorusGeometry(1.02, 0.025, 8, 56), C.pink, { at: [0, 0.66, 0], rot: [Math.PI / 2, 0, 0], glow: 2 });
      m.add(new THREE.CylinderGeometry(0.36, 0.36, 1.7, 32), C.ivory, { ...CERAMIC, at: [0, 0.9, 0] });
      m.around(6, () => m.strut([0, 0.86, 1.06], [0, 1.62, 1.06], 0.025, C.copper, SHINY));
      const n = 16;
      for (let i = 0; i < n; i++) {
        const geo = new THREE.LatheGeometry([[0.3, 2.0], [0.8, 1.88], [1.25, 1.64], [1.42, 1.5], [1.42, 1.38]].map(([x, y]) => new THREE.Vector2(x, y)).reverse(), 4, (i / n) * Math.PI * 2, (Math.PI * 2) / n);
        m.add(geo, i % 2 ? C.ivory : C.coral, { finish: 'fabric' });
        const a = ((i + 0.5) / n) * Math.PI * 2;
        m.add(new THREE.SphereGeometry(0.14, 14, 10), i % 2 ? C.ivory : C.coral, { at: [Math.sin(a) * 1.41, 1.38, Math.cos(a) * 1.41], rot: [0, a, 0], scale: [1.9, 0.6, 0.25], finish: 'fabric' });
        if (i % 2) m.add(new THREE.SphereGeometry(0.045, 10, 8), C.lamp, { at: [Math.sin(a) * 1.38, 1.27, Math.cos(a) * 1.38], glow: 2.6 });
      }
      // Stools, plates and a tower of doughnuts on the counter.
      m.around(7, (i) => {
        m.strut([0, 0, 1.55], [0, 0.4, 1.55], 0.035, C.copper, SHINY);
        m.add(bevelCylinder(0.13, 0.16, 0.04, 20), C.copper, { ...SHINY, at: [0, 0.02, 1.55] });
        m.add(bevelCylinder(0.17, 0.15, 0.09, 24, 0.03), i % 2 ? C.coral : C.marigold, { at: [0, 0.44, 1.55], roughness: 0.4 });
        const icing = [0xff7fb8, 0x7a4326, 0x8fe3ff][i % 3];
        m.add(new THREE.TorusGeometry(0.075, 0.042, 10, 20), 0xd9964c, { at: [0.12, 0.92, 1.0], rot: [Math.PI / 2, 0, 0] });
        m.add(new THREE.TorusGeometry(0.075, 0.04, 10, 20), icing, { at: [0.12, 0.938, 1.0], rot: [Math.PI / 2, 0, 0], roughness: 0.15 });
        m.add(new THREE.CapsuleGeometry(0.045, 0.06, 4, 12), C.ivory, { ...CERAMIC, at: [-0.14, 0.93, 1.02] });
      }, 0.2);
      m.strut([0, 1.9, 0], [0, 2.3, 0], 0.05, C.copper, SHINY);
      return m;
    }),
  );
  const sign = new THREE.Group();
  sign.position.y = 2.75;
  const treat = cachedModel('station:donut', () => {
    const m = new Kit();
    const drip = (a: number) => 0.05 * Math.sin(a * 5) + 0.035 * Math.sin(a * 9 + 1);
    m.add(new THREE.TorusGeometry(0.42, 0.21, 20, 48), 0xd9964c, { finish: 'plaster' });
    const icing: Sdf = (x, y, z) => {
      const a = Math.atan2(y, x);
      const d = Math.hypot(Math.hypot(x, y) - 0.42, z) - 0.235;
      return Math.max(d, -z - 0.02 + drip(a)) * 0.9;
    };
    m.sculpt(icing, 0xff5fa8, { cell: 0.035, min: [-0.7, -0.7, -0.16], max: [0.7, 0.7, 0.26], roughness: 0.12 });
    const colors = [C.cyan, C.marigold, C.ivory, 0x8dffb0];
    for (let i = 0; i < 34; i++) {
      const a = i * 2.4;
      const b = ((i * 7) % 11) / 11 - 0.5;
      const r = 0.42 + b * 0.34;
      m.add(new THREE.CapsuleGeometry(0.014, 0.05, 3, 8), colors[i % 4], { at: [Math.cos(a) * r, Math.sin(a) * r, Math.sqrt(Math.max(0, 0.235 ** 2 - (b * 0.34) ** 2)) + 0.004], rot: [0, 0, i], glow: 0.3 });
    }
    m.add(turned([[0.82, -0.02], [1.02, -0.02], [1.02, 0.02], [0.82, 0.02], [0.82, -0.02]], 64, 0.01), C.lamp, { rot: [1.25, 0.25, 0], glow: 1.3 });
    return m;
  });
  sign.add(treat);
  group.add(sign);
  return { group, sign };
}

/** Two bubble-roofed cabins with porch lights and mailbox antennas. */
export function cabins(): THREE.Mesh {
  return cachedModel('station:cabins', () => {
    const m = new Kit();
    for (const [x, z, yaw, c, s] of [[-0.62, 0.05, 0.3, C.coral, 1], [0.82, -0.1, -0.35, C.marigold, 0.85]]) {
      m.within([x, 0, z], [0, yaw, 0], () => {
        m.add(turned([[0.72, 0], [0.76, 0.1], [0.7, 0.16], [0.7, 0.62], [0.74, 0.68]], 48, 0.03), C.ivory, CERAMIC);
        m.add(turned([[0.76, 0.66], [0.79, 0.74], [0.68, 1.0], [0.42, 1.24], [0, 1.34]], 48, 0.08), c, { roughness: 0.3 });
        m.add(new THREE.TorusGeometry(0.765, 0.03, 8, 48), C.copper, { ...SHINY, at: [0, 0.7, 0], rot: [Math.PI / 2, 0, 0] });
        m.box([0.4, 0.62, 0.16], C.copper, { ...SHINY, at: [0, 0.34, 0.68] }, 0.06);
        m.box([0.3, 0.52, 0.17], C.hull, { ...SATIN, at: [0, 0.32, 0.69] }, 0.05);
        m.add(new THREE.SphereGeometry(0.07, 14, 10), C.lamp, { at: [0, 0.44, 0.775], scale: [1, 1, 0.3], glow: 2 });
        for (const a of [-1.05, 1.05, 2.3, -2.3]) {
          m.within([Math.sin(a) * 0.7, 0.42, Math.cos(a) * 0.7], [0, a, 0], () => {
            m.add(new THREE.TorusGeometry(0.15, 0.032, 10, 28), C.copper, SHINY);
            m.add(new THREE.SphereGeometry(0.145, 18, 12), C.lamp, { scale: [1, 1, 0.25], glow: 1.7 });
          });
        }
        m.strut([0.25, 1.2, -0.2], [0.32, 1.75, -0.25], 0.016, C.steel, SATIN, 6);
        m.add(new THREE.SphereGeometry(0.05, 12, 8), C.cyan, { at: [0.32, 1.78, -0.25], glow: 2 });
        m.add(new THREE.SphereGeometry(0.16, 20, 12), C.cyan, { at: [-0.22, 1.12, 0.32], scale: [1, 0.55, 1], glow: 0.5, roughness: 0.05 });
      }, s);
    }
    planter(m, [0.12, 0, 1.0], 0.62);
    return m;
  });
}

/** Tub of alien blooms. */
export function planter(m: Kit, at: V3, s: number): void {
  m.within(at, [0, s * 9, 0], () => {
    m.add(turned([[0.36, 0], [0.5, 0.36], [0.54, 0.46], [0.46, 0.48], [0.42, 0.4]], 32, 0.03), C.ivory, CERAMIC);
    m.add(new THREE.TorusGeometry(0.47, 0.025, 8, 32), C.copper, { ...SHINY, at: [0, 0.32, 0], rot: [Math.PI / 2, 0, 0] });
    m.add(new THREE.CircleGeometry(0.44, 24), 0x4a2f3a, { at: [0, 0.42, 0], rot: [-Math.PI / 2, 0, 0], finish: 'earth' });
    for (let i = 0; i < 6; i++) fern(m, [Math.cos(i * 1.05) * 0.2, 0.42, Math.sin(i * 1.05) * 0.2], -i * 1.05 + Math.PI / 2, 0.55, i % 2 ? 0x2fae62 : 0x1f8a5c);
    for (const [x, z, h, c] of [[0.05, 0, 0.55, C.pink], [-0.18, 0.12, 0.36, C.cyan], [0.16, -0.16, 0.42, C.marigold]]) {
      m.strut([x * 0.5, 0.42, z * 0.5], [x, 0.42 + h, z], 0.018, C.leaf, { finish: 'foliage' }, 6);
      for (let p = 0; p < 5; p++) m.add(LEAF, c, { at: [x + Math.cos(p * 1.257) * 0.07, 0.44 + h, z + Math.sin(p * 1.257) * 0.07], rot: [0, -p * 1.257, 0.5], scale: [0.09, 0.027, 0.054], glow: 0.4 });
      m.add(new THREE.SphereGeometry(0.045, 10, 8), C.lamp, { at: [x, 0.46 + h, z], glow: 1.8 });
    }
  }, s);
}

// ------------------------------------------------------------------ side platforms

export interface Orrery {
  group: THREE.Group;
  arms: THREE.Object3D[];
}

/** Hologram table showing the system's worlds on their orbits. */
export function orrery(): Orrery {
  const group = new THREE.Group();
  group.add(
    cachedModel('station:orrery', () => {
      const m = new Kit();
      m.add(turned([[1.15, 0], [1.08, 0.2], [0.72, 0.34], [0.66, 0.62], [0.95, 0.78], [0.95, 0.86], [0.5, 0.88], [0.45, 0.8], [0, 0.8]], 56, 0.04), C.ivory, CERAMIC);
      m.add(new THREE.TorusGeometry(0.94, 0.035, 8, 56), C.copper, { ...SHINY, at: [0, 0.84, 0], rot: [Math.PI / 2, 0, 0] });
      m.add(new THREE.CircleGeometry(0.44, 32), C.cyan, { at: [0, 0.83, 0], rot: [-Math.PI / 2, 0, 0], glow: 2 });
      m.around(3, () => m.box([0.34, 0.1, 0.2], C.graphite, { ...SATIN, at: [0, 0.8, 0.98], rot: [0.5, 0, 0] }));
      return m;
    }),
  );
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(1.25, 0.42, 1.3, 40, 1, true), hologram(C.cyan, 0.22));
  beam.position.y = 1.5;
  const sun = new THREE.Mesh(new THREE.SphereGeometry(0.3, 28, 18), hologram(0xffb347, 1.6));
  sun.position.y = 2.1;
  group.add(beam, sun);
  const arms = [[0.62, 0.1, C.cyan], [0.98, 0.17, C.pink], [1.4, 0.13, 0x8dffb0]].map(([r, s, c], i) => {
    const arm = new THREE.Group();
    arm.position.y = 2.1;
    arm.rotation.set(0.12 * (i - 1), 0, 0.1 * i);
    const orbit = new THREE.Mesh(new THREE.TorusGeometry(r, 0.012, 6, 64), hologram(c, 1.4));
    orbit.rotation.x = Math.PI / 2;
    const spin = new THREE.Group();
    const world = new THREE.Mesh(new THREE.SphereGeometry(s, 20, 14), hologram(c, 2));
    world.position.x = r;
    spin.add(world);
    if (i === 1) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(s * 1.7, 0.018, 6, 32), hologram(c, 2));
      ring.position.x = r;
      ring.rotation.x = 1.2;
      spin.add(ring);
    }
    arm.add(orbit, spin);
    group.add(arm);
    return spin;
  });
  return { group, arms };
}

export interface Dish {
  group: THREE.Group;
  head: THREE.Object3D;
  horn: THREE.Mesh;
}

/** Listening dish: ribbed petals on a yoke. */
export function radar(): Dish {
  const group = new THREE.Group();
  group.add(
    cachedModel('station:radar', () => {
      const m = new Kit();
      m.add(turned([[1.5, 0], [1.42, 0.3], [1.0, 0.5], [0.75, 1.5], [0.62, 1.6], [0, 1.6]], 40, 0.06), C.ivory, CERAMIC);
      m.around(6, (i) => m.box([0.3, 0.26, 0.08], C.lamp, { at: [0, 0.98, 0.84], rot: [-0.24, 0, 0], glow: i % 3 ? 1.6 : 0.1 }));
      m.add(new THREE.TorusGeometry(0.72, 0.05, 8, 40), C.copper, { ...SHINY, at: [0, 1.56, 0], rot: [Math.PI / 2, 0, 0] });
      return m;
    }),
  );
  const head = new THREE.Group();
  head.position.y = 1.6;
  head.add(
    cachedModel('station:dish', () => {
      const m = new Kit();
      m.add(bevelCylinder(0.6, 0.62, 0.3, 40, 0.05), C.graphite, { ...SATIN, at: [0, 0.15, 0] });
      m.pair(bevelBox(0.18, 1.5, 0.5, 0.06), C.hull, { ...SATIN, at: [0.62, 0.95, 0] });
      m.within([0, 1.55, 0], [0.75, 0, 0], () => {
        const bowl = (r: number) => 0.12 + r * r * 0.2;
        const pts = Array.from({ length: 12 }, (_, i) => new THREE.Vector2(0.1 + (i / 11) * 2.1, bowl(0.1 + (i / 11) * 2.1)));
        m.add(new THREE.LatheGeometry(pts, 64), 0xb7bfd8, CERAMIC);
        m.add(new THREE.LatheGeometry([...pts].reverse().map((p) => new THREE.Vector2(p.x, p.y + 0.05)), 64), C.ivory, CERAMIC);
        m.add(new THREE.TorusGeometry(2.2, 0.06, 10, 72), C.copper, { ...SHINY, at: [0, bowl(2.2) + 0.02, 0], rot: [Math.PI / 2, 0, 0] });
        m.around(12, () => {
          m.pipe([[0, 0.0, 0.3], [0, bowl(1.2) - 0.08, 1.2], [0, bowl(2.18) - 0.02, 2.18]], 0.035, C.hull);
          m.pipe([[0, bowl(0.4) + 0.055, 0.4], [0, bowl(1.3) + 0.055, 1.3], [0, bowl(2.1) + 0.055, 2.1]], 0.014, 0x9aa4c4);
        });
        m.around(3, () => m.strut([0, bowl(1.5), 1.5], [0, 1.72, 0.08], 0.03, C.steel, SHINY));
        m.add(turned([[0.2, 1.62], [0.22, 1.86], [0.1, 2.0], [0, 2.0]], 24, 0.03), C.coral, CERAMIC);
        m.add(bevelCylinder(0.35, 0.42, 0.4, 28, 0.05), C.graphite, { ...SATIN, at: [0, -0.08, 0] });
      });
      return m;
    }),
  );
  const horn = lamp(0.1, C.coral, 3.2);
  horn.position.set(0, 1.55 + Math.cos(0.75) * 2.08, Math.sin(0.75) * 2.08);
  head.add(horn);
  group.add(head);
  return { group, head, horn };
}

/** Solar wing: framed cells on a truss, tracking the sun about x. */
export function solarWing(): THREE.Mesh {
  return cachedModel('station:solar', () => {
    const m = new Kit();
    m.strut([-5, 0, 0], [5, 0, 0], 0.09, C.steel);
    m.add(turned([[0.3, -0.5], [0.34, -0.4], [0.34, 0.4], [0.3, 0.5]], 24, 0.04), C.copper, { ...SHINY, rot: [0, 0, Math.PI / 2] });
    for (const s of [-1, 1]) {
      for (let p = 0; p < 3; p++) {
        const x = s * (1.25 + p * 1.45);
        m.box([1.36, 0.08, 2.5], C.ivory, { ...CERAMIC, at: [x, 0, 0] }, 0.03);
        for (let i = 0; i < 3; i++) for (let j = 0; j < 6; j++) m.box([0.4, 0.03, 0.375], (i + j) % 2 ? 0x1b2f8f : 0x24409f, { roughness: 0.12, metalness: 0.45, glow: 0.12, at: [x + (i - 1) * 0.43, 0.045, (j - 2.5) * 0.4] }, 0.008);
      }
    }
    return m;
  });
}

// ------------------------------------------------------------------ ships

export interface Ship {
  group: THREE.Group;
  flames: THREE.Sprite[];
}

function engineGlow(parent: THREE.Object3D, at: V3, size: number): THREE.Sprite {
  const s = glowSprite(C.cyan, size, 0.9);
  s.position.set(...at);
  parent.add(s);
  return s;
}

/** Two-seat runabout with drooping wings. Faces +z. */
export function shuttle(accent: number = C.coral): Ship {
  const group = new THREE.Group();
  group.add(
    cachedModel(`station:shuttle:${accent}`, () => {
      const m = new Kit();
      const hull = blend(0.18, ellipsoid([0, 0, 0.1], [0.5, 0.36, 1.15]), ellipsoid([0, -0.05, 0.95], [0.3, 0.2, 0.45]), block([0, 0.02, -0.75], [0.42, 0.26, 0.3], 0.14));
      const trim = mixTo(accent);
      m.sculpt(hull, C.ivory, { cell: 0.06, min: [-0.6, -0.5, -1.2], max: [0.6, 0.55, 1.5], roughness: 0.25, paint: (c, x, y, z) => trim(c, z > 1.05 || (y < -0.1 && z < 0.95) || (Math.abs(x) < 0.09 && y > 0.1 && z < -0.1) ? 1 : 0) });
      m.add(new THREE.SphereGeometry(0.34, 28, 18), 0x123a5c, { at: [0, 0.22, 0.42], scale: [0.95, 0.75, 1.45], roughness: 0.04, metalness: 0.2, glow: 0.35 });
      m.add(new THREE.TorusGeometry(0.33, 0.025, 8, 36), C.copper, { ...SHINY, at: [0, 0.27, 0.42], rot: [Math.PI / 2, 0, 0], scale: [1, 1.48, 1] });
      const wing = cut([[0, 0.45], [0.95, -0.15], [1.05, -0.55], [0.85, -0.6], [0, -0.45]], 0.09, 0.03);
      m.pair(wing, accent, { at: [0.36, -0.06, -0.25], rot: [Math.PI / 2, 0.22, 0], roughness: 0.25 });
      m.pair(new THREE.CapsuleGeometry(0.09, 0.55, 6, 16), C.ivory, { ...CERAMIC, at: [1.36, -0.29, -0.65], rot: [Math.PI / 2, 0, 0] });
      m.pair(new THREE.SphereGeometry(0.05, 12, 8), C.lamp, { at: [1.36, -0.29, -0.28], glow: 2.5 });
      m.add(cut([[0, 0], [0.5, 0], [0.12, 0.55], [-0.12, 0.55]], 0.08, 0.025), accent, { at: [0, 0.22, -0.62], rot: [0, Math.PI / 2, 0], roughness: 0.25 });
      m.pair(turned([[0.2, -0.16], [0.15, 0.12], [0.11, 0.12], [0.17, -0.16]], 24, 0.02), C.copper, { ...SHINY, at: [0.21, 0, -1.1], rot: [Math.PI / 2, 0, 0] });
      m.pair(new THREE.CircleGeometry(0.14, 18), C.cyan, { at: [0.21, 0, -1.16], rot: [0, Math.PI, 0], glow: 2.5 });
      return m;
    }),
  );
  return { group, flames: [engineGlow(group, [-0.21, 0, -1.3], 0.8), engineGlow(group, [0.21, 0, -1.3], 0.8)] };
}

/** Long-haul freighter with containers slung along its spine. Faces +x. */
export function freighter(): Ship {
  const group = new THREE.Group();
  group.add(
    cachedModel('station:freighter', () => {
      const m = new Kit();
      const bow = blend(0.3, ellipsoid([3, 0.1, 0], [1.6, 0.95, 1.15]), block([2.2, 0.75, 0], [0.75, 0.5, 0.7], 0.25));
      const stern = blend(0.3, block([-3.1, 0, 0], [0.85, 0.85, 1.25], 0.35), ellipsoid([-2.6, 0.75, 0], [0.7, 0.45, 0.6]));
      const belly = mixTo(C.hull);
      const paint = (c: THREE.Color, _x: number, y: number) => belly(c, y < -0.18 ? 1 : 0);
      m.sculpt(bow, C.ivory, { cell: 0.1, min: [1.1, -1, -1.3], max: [4.7, 1.5, 1.3], roughness: 0.32, paint });
      m.sculpt(stern, C.ivory, { cell: 0.1, min: [-4.1, -1, -1.4], max: [-1.7, 1.4, 1.4], roughness: 0.32, paint });
      m.box([4.2, 0.34, 0.5], C.graphite, { ...SATIN, at: [-0.2, 0.1, 0] }, 0.06);
      m.box([0.62, 0.3, 1.5], 0x123a5c, { at: [2.75, 0.95, 0], roughness: 0.05, glow: 0.4 }, 0.12);
      for (const z of [-0.45, 0, 0.45]) m.box([0.05, 0.22, 0.3], C.cyan, { at: [3.07, 0.95, z], glow: 1.5 });
      [C.coral, C.teal, C.marigold].forEach((c, i) => {
        for (const s of [-1, 1]) container(m, [-1.35 + i * 1.02, 0.05, s * 0.75], Math.PI / 2, i % 2 ? c : s > 0 ? c : C.hull);
      });
      for (const z of [-0.6, 0.6]) {
        m.add(turned([[0.52, -0.4], [0.36, 0.3], [0.28, 0.3], [0.46, -0.4]], 28, 0.03), C.copper, { ...SHINY, at: [-4.1, 0, z], rot: [0, 0, -Math.PI / 2] });
        m.add(new THREE.CircleGeometry(0.4, 24), C.cyan, { at: [-4.25, 0, z], rot: [0, -Math.PI / 2, 0], glow: 2.8 });
      }
      for (let i = 0; i < 6; i++) for (const s of [-1, 1]) m.add(new THREE.SphereGeometry(0.075, 12, 8), C.lamp, { at: [2.3 + i * 0.28, 0.28, s * (1.17 - i * i * 0.022)], scale: [1, 1, 0.5], glow: 2 });
      m.strut([-2.6, 1.1, 0], [-2.7, 1.9, 0], 0.035, C.steel);
      m.add(new THREE.SphereGeometry(0.08, 12, 8), C.coral, { at: [-2.7, 1.95, 0], glow: 3 });
      return m;
    }),
  );
  return { group, flames: [engineGlow(group, [-4.6, 0, -0.6], 1.8), engineGlow(group, [-4.6, 0, 0.6], 1.8)] };
}

export interface Saucer {
  group: THREE.Group;
  lights: THREE.Mesh[];
  beam: THREE.Mesh;
}

/** Sightseeing saucer: scalloped hull, glass top, a waving local at the wheel. */
export function saucer(): Saucer {
  const group = new THREE.Group();
  group.add(
    cachedModel('station:saucer', () => {
      const m = new Kit();
      m.add(turned([[0, -0.5], [0.5, -0.48], [0.9, -0.3], [1.75, -0.04], [1.82, 0.05], [1.7, 0.12], [0.95, 0.36], [0.82, 0.42], [0.75, 0.34], [0, 0.3]], 72, 0.06), 0x5a3fb8, { roughness: 0.2, metalness: 0.35 });
      m.add(new THREE.TorusGeometry(1.8, 0.075, 12, 72), C.copper, { ...SHINY, at: [0, 0.04, 0], rot: [Math.PI / 2, 0, 0] });
      m.add(new THREE.TorusGeometry(0.84, 0.06, 10, 56), C.copper, { ...SHINY, at: [0, 0.42, 0], rot: [Math.PI / 2, 0, 0] });
      m.around(16, () => m.add(cut([[-0.07, 0], [0.07, 0], [0.02, 0.62], [-0.02, 0.62]], 0.04, 0.012), C.ivory, { ...CERAMIC, at: [0, 0.11, 1.66], rot: [-1.24, 0, 0] }));
      m.add(new THREE.CircleGeometry(0.42, 28), 0x9dffe0, { at: [0, -0.51, 0], rot: [Math.PI / 2, 0, 0], glow: 2.6 });
      return m;
    }),
  );
  const pilot = resident(0x36c48a);
  pilot.group.position.set(0, 0.26, 0);
  pilot.group.scale.setScalar(0.68);
  group.add(pilot.group);
  const dome = new THREE.Mesh(new THREE.SphereGeometry(0.84, 32, 18, 0, Math.PI * 2, 0, Math.PI / 2), glass(0xbfeaff, 0.05));
  dome.scale.y = 1.15;
  dome.position.y = 0.42;
  dome.renderOrder = 2;
  group.add(dome);
  const lights = Array.from({ length: 10 }, (_, i) => {
    const a = (i / 10) * Math.PI * 2;
    const l = lamp(0.09, C.lamp, 2.6);
    l.position.set(Math.cos(a) * 1.45, -0.15, Math.sin(a) * 1.45);
    group.add(l);
    return l;
  });
  const cone = new THREE.CylinderGeometry(0.4, 1.7, 4.6, 32, 1, true).translate(0, -2.8, 0);
  const beam = new THREE.Mesh(cone, hologram(0x7dffd8, 0.3));
  group.add(beam);
  return { group, lights, beam };
}

// ------------------------------------------------------------------ residents

export interface Critter {
  group: THREE.Group;
  body: THREE.Object3D;
  feet: THREE.Object3D[];
}

/** A Pomp: pear-shaped local with leafy ears, a pale tummy and a satchel. Origin at the feet. */
export function resident(color: number): Critter {
  const group = new THREE.Group();
  const body = cachedModel(`station:pomp:${color}`, () => {
    const m = new Kit();
    const dark = mixTo(new THREE.Color(color).multiplyScalar(0.45).getHex());
    const ear = lock([[0.17, 0.98, 0], [0.34, 1.2, -0.03], [0.55, 1.22, -0.1], [0.68, 1.06, -0.14]], (t) => 0.035 + Math.sin(t * Math.PI) * 0.075);
    const form = blend(
      0.12,
      ellipsoid([0, 0.42, 0], [0.4, 0.36, 0.36]),
      ellipsoid([0, 0.82, 0.02], [0.29, 0.28, 0.27]),
      mirror(ear),
      mirror(limb([0.33, 0.52, 0.08], [0.46, 0.34, 0.2], 0.075, 0.06)),
      lock([[0, 0.3, -0.3], [0, 0.32, -0.5], [0, 0.48, -0.6]], (t) => 0.1 - t * 0.03),
    );
    m.sculpt(form, color, {
      cell: 0.04, min: [-0.78, 0.02, -0.74], max: [0.78, 1.36, 0.42], roughness: 0.5,
      paint: (c, x, y, z) => {
        toIvory(c, smooth(0.27 - Math.hypot(x, (y - 0.4) * 0.9), 0, 0.05) * (z > 0.12 ? 0.8 : 0));
        dark(c, Math.max(smooth(Math.abs(x), 0.42, 0.66) * (y > 0.9 ? 0.8 : 0), smooth(-z, 0.46, 0.62)));
      },
    });
    m.pair(new THREE.SphereGeometry(0.095, 22, 16), 0x1a1430, { at: [0.115, 0.87, 0.225], scale: [0.9, 1.2, 0.6], roughness: 0.05 });
    m.pair(new THREE.SphereGeometry(0.03, 10, 8), 0xffffff, { at: [0.09, 0.92, 0.283], glow: 0.8 });
    m.pair(new THREE.SphereGeometry(0.05, 12, 8), 0xff7a8a, { at: [0.21, 0.76, 0.2], scale: [1, 0.6, 0.4] });
    m.add(new THREE.TorusGeometry(0.05, 0.014, 8, 16, Math.PI), 0x3a1830, { at: [0, 0.78, 0.28], rot: [0.1, 0, Math.PI] });
    m.pipe([[-0.24, 0.72, 0.1], [0.05, 0.6, 0.36], [0.36, 0.34, 0.12]], 0.022, 0x7a4a2c, { finish: 'fabric' });
    m.box([0.14, 0.2, 0.24], 0xa8683c, { finish: 'fabric', at: [0.42, 0.26, 0.02], rot: [0, 0, 0.2] }, 0.04);
    m.add(new THREE.SphereGeometry(0.026, 10, 8), C.copper, { ...SHINY, at: [0.49, 0.28, 0.03] });
    return m;
  });
  group.add(body);
  const feet = [-1, 1].map((s) => {
    const f = cachedModel(`station:pompfoot:${color}`, () => new Kit().add(new THREE.SphereGeometry(0.13, 18, 12), new THREE.Color(color).multiplyScalar(0.6).getHex(), { scale: [0.9, 0.6, 1.35], at: [0, 0.07, 0.03] }));
    f.position.x = s * 0.17;
    group.add(f);
    return f;
  });
  return { group, body, feet };
}

/** Spacewalker on a tether-free stroll, waving. */
export function spacewalker(): { group: THREE.Group; arm: THREE.Object3D } {
  const group = new THREE.Group();
  const folds = (s: Sdf) => ripple(s, (x, y, z) => Math.sin(y * 42 + Math.sin(x * 9) * 1.2) * 0.008 + Math.sin(z * 18) * 0.003);
  group.add(
    cachedModel('station:walker', () => {
      const m = new Kit();
      const suit = blend(0.08, block([0, 0.02, 0], [0.33, 0.36, 0.24], 0.17), mirror(limb([0.17, -0.3, 0], [0.24, -0.72, 0.1], 0.15, 0.125)), mirror(limb([0.24, -0.72, 0.1], [0.24, -1.02, -0.06], 0.125, 0.115)), limb([-0.32, 0.2, 0], [-0.58, -0.02, 0.12], 0.12, 0.1), limb([-0.58, -0.02, 0.12], [-0.5, -0.16, 0.38], 0.1, 0.09));
      m.sculpt(folds(suit), C.ivory, { cell: 0.045, min: [-0.75, -1.2, -0.3], max: [0.45, 0.45, 0.5], finish: 'fabric' });
      m.pair(new THREE.TorusGeometry(0.13, 0.032, 10, 24), C.coral, { at: [0.235, -0.66, 0.085], rot: [1.3, 0, 0], roughness: 0.4 });
      m.sculpt(mirror(block([0.24, -1.1, 0.02], [0.12, 0.09, 0.19], 0.07)), C.graphite, { cell: 0.04, min: [-0.42, -1.25, -0.22], max: [0.42, -0.98, 0.25] });
      m.add(new THREE.SphereGeometry(0.115, 18, 12), C.graphite, { at: [-0.49, -0.18, 0.44] });
      m.add(new THREE.SphereGeometry(0.37, 36, 24), C.ivory, { ...CERAMIC, at: [0, 0.68, 0] });
      m.add(new THREE.SphereGeometry(0.31, 32, 20), 0xffa426, { at: [0, 0.68, 0.12], scale: [0.98, 0.84, 0.92], metalness: 0.85, roughness: 0.08, glow: 0.1 });
      m.add(new THREE.TorusGeometry(0.27, 0.03, 10, 40), C.graphite, { ...SATIN, at: [0, 0.68, 0.265], scale: [1.02, 0.88, 1] });
      m.add(new THREE.TorusGeometry(0.26, 0.05, 10, 36), C.copper, { ...SHINY, at: [0, 0.36, 0], rot: [Math.PI / 2, 0, 0] });
      m.box([0.52, 0.7, 0.3], 0xd2c6b4, { ...CERAMIC, at: [0, 0.08, -0.38] }, 0.08);
      m.pair(new THREE.CapsuleGeometry(0.09, 0.46, 6, 16), C.coral, { at: [0.15, 0.08, -0.56], roughness: 0.3 });
      m.box([0.3, 0.2, 0.08], C.graphite, { ...SATIN, at: [0, 0.08, 0.25] }, 0.03);
      for (const [x, c] of [[-0.08, C.coral], [0, C.lamp], [0.08, 0x6dffa8]]) m.add(new THREE.SphereGeometry(0.026, 10, 8), c, { at: [x, 0.11, 0.295], glow: 2.2 });
      m.pair(new THREE.SphereGeometry(0.05, 12, 8), C.lamp, { at: [0.36, 0.78, 0.08], glow: 2.4 });
      return m;
    }),
  );
  const arm = new THREE.Group();
  arm.position.set(0.32, 0.2, 0);
  arm.add(
    cachedModel('station:walkerarm', () => {
      const m = new Kit();
      m.sculpt(folds(blend(0.05, limb([0, 0, 0], [0, 0.34, 0.03], 0.12, 0.1), limb([0, 0.34, 0.03], [0, 0.62, 0], 0.1, 0.09))), C.ivory, { cell: 0.045, min: [-0.15, -0.14, -0.15], max: [0.15, 0.74, 0.16], finish: 'fabric' });
      m.add(new THREE.TorusGeometry(0.09, 0.028, 10, 24), C.coral, { at: [0, 0.58, 0], rot: [Math.PI / 2, 0, 0] });
      m.add(new THREE.SphereGeometry(0.115, 18, 12), C.graphite, { at: [0, 0.74, 0] });
      for (let i = -1; i <= 1; i++) m.add(new THREE.CapsuleGeometry(0.034, 0.08, 4, 10), C.graphite, { at: [i * 0.065, 0.86, 0], rot: [0, 0, -i * 0.3] });
      return m;
    }),
  );
  group.add(arm);
  return { group, arm };
}

/** Deck sweeper: a barrel on a skirt of brushes with one wide eye. Faces +z. */
export function sweeper(): { group: THREE.Group; light: THREE.Mesh } {
  const group = new THREE.Group();
  group.add(
    cachedModel('station:sweeper', () => {
      const m = new Kit();
      m.add(turned([[0.34, 0.1], [0.4, 0.16], [0.4, 0.42], [0.34, 0.5], [0.3, 0.68], [0.16, 0.8], [0, 0.82]], 40, 0.05), C.marigold, { roughness: 0.28 });
      m.add(new THREE.CylinderGeometry(0.405, 0.405, 0.08, 40, 1, true), C.graphite, { ...SATIN, at: [0, 0.29, 0] });
      m.around(22, () => m.strut([0, 0.14, 0.36], [0, 0.0, 0.45], 0.03, 0x3a4a8c, { finish: 'fabric' }, 6));
      m.add(new THREE.SphereGeometry(0.17, 24, 16), C.graphite, { at: [0, 0.6, 0.2], scale: [1.35, 0.7, 0.8], roughness: 0.1 });
      m.pair(new THREE.SphereGeometry(0.05, 14, 10), C.cyan, { at: [0.09, 0.6, 0.315], scale: [0.8, 1.3, 0.5], glow: 2.4 });
      m.strut([0, 0.8, -0.05], [0, 1.0, -0.05], 0.016, C.steel, SATIN, 6);
      m.pair(new THREE.CapsuleGeometry(0.035, 0.2, 4, 10), C.steel, { ...SATIN, at: [0.43, 0.34, 0.1], rot: [0.9, 0, 0.2] });
      return m;
    }),
  );
  const l = lamp(0.055, C.coral, 3);
  l.position.set(0, 1.03, -0.05);
  group.add(l);
  return { group, light: l };
}

/** Parcel drone on four ducted fans. */
export function drone(color: number): { group: THREE.Group; rotors: THREE.Object3D[]; light: THREE.Mesh } {
  const group = new THREE.Group();
  group.add(
    cachedModel(`station:drone:${color}`, () => {
      const m = new Kit();
      m.add(new THREE.SphereGeometry(0.26, 28, 18), color, { scale: [1, 0.62, 1.15], roughness: 0.25 });
      m.add(new THREE.SphereGeometry(0.11, 18, 12), C.graphite, { at: [0, -0.02, 0.24], roughness: 0.05 });
      m.add(new THREE.SphereGeometry(0.05, 12, 8), C.cyan, { at: [0, -0.02, 0.325], glow: 2.4 });
      for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
        m.strut([x * 0.15, 0.03, z * 0.15], [x * 0.36, 0.06, z * 0.36], 0.026, C.graphite);
        m.add(turned([[0.17, 0.0], [0.2, 0.0], [0.2, 0.11], [0.17, 0.11], [0.17, 0.0]], 28, 0.015), C.ivory, { ...CERAMIC, at: [x * 0.42, 0.02, z * 0.42] });
      }
      crate(m, [0, -0.34, 0], 0.26, 0);
      return m;
    }),
  );
  const rotors = [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([x, z]) => {
    const r = cachedModel('station:rotor', () => new Kit().box([0.32, 0.012, 0.045], C.steel, SATIN, 0.004).box([0.045, 0.012, 0.32], C.steel, SATIN, 0.004));
    r.position.set(x * 0.42, 0.09, z * 0.42);
    group.add(r);
    return r;
  });
  const l = lamp(0.04, C.coral, 3);
  l.position.set(0, 0.18, -0.08);
  group.add(l);
  return { group, rotors, light: l };
}

export interface Whale {
  group: THREE.Group;
  tail: THREE.Object3D;
  fins: THREE.Object3D[];
}

/** The old whale that follows the station: night-sky back, pale grooved belly. Faces +x. */
export function whale(): Whale {
  const group = new THREE.Group();
  const paint = (c: THREE.Color, x: number, y: number, z: number) => {
    toIvory(c, smooth(-y - x * 0.05, 0.12, 0.4) * 0.75);
    const s = Math.sin(x * 13.1 + z * 7.7) * Math.sin(z * 17.3 - x * 5.1) * Math.sin(y * 15.7 + x * 3.3);
    if (s > 0.62 && y > 0) c.setRGB(1.4, 1.8, 2.2);
  };
  group.add(
    cachedModel('station:whale', () => {
      const m = new Kit();
      const form = ripple(
        blend(0.5, ellipsoid([0.9, 0.05, 0], [2.3, 1.1, 1.2]), limb([-0.6, 0, 0], [-3, 0.12, 0], 0.95, 0.38), ellipsoid([2.2, -0.2, 0], [1.2, 0.75, 0.95])),
        (_x, y, z) => (y < -0.25 ? Math.sin(z * 22) * 0.028 : 0),
      );
      m.sculpt(form, 0x2f4fb0, { cell: 0.1, min: [-3.5, -1.3, -1.4], max: [3.6, 1.35, 1.4], roughness: 0.4, glow: 0.12, paint });
      m.add(cut([[-0.35, 0], [0.4, 0], [-0.15, 0.42], [-0.4, 0.42]], 0.14, 0.05), 0x2f4fb0, { at: [-0.9, 0.85, 0], roughness: 0.4 });
      for (const s of [-1, 1]) {
        m.add(new THREE.SphereGeometry(0.13, 20, 14), 0x140f28, { at: [2.35, 0.05, s * 0.98], roughness: 0.05 });
        m.add(new THREE.SphereGeometry(0.04, 10, 8), 0xffffff, { at: [2.41, 0.1, s * 1.08], glow: 1 });
        m.pipe([[3.32, -0.3, s * 0.2], [2.8, -0.38, s * 0.82], [2.1, -0.22, s * 1.12]], 0.025, 0x1c2f70);
      }
      for (let i = 0; i < 7; i++) m.add(new THREE.SphereGeometry(0.08, 14, 10), i % 2 ? C.pink : C.cyan, { at: [2 - i * 0.65, 1.13 - Math.abs(i - 2) * 0.075, 0], glow: 2.4 });
      return m;
    }),
  );
  const tail = new THREE.Group();
  tail.position.set(-2.9, 0.12, 0);
  tail.add(
    cachedModel('station:whaletail', () => {
      const m = new Kit();
      const fluke = blend(0.2, limb([0.2, 0, 0], [-1, 0.05, 0], 0.37, 0.17), carve(0.1, ellipsoid([-1.35, 0.05, 0], [0.55, 0.12, 1.5]), ball(-2, 0.05, 0, 0.45)));
      return m.sculpt(fluke, 0x2f4fb0, { cell: 0.075, min: [-2, -0.4, -1.6], max: [0.6, 0.5, 1.6], roughness: 0.4, glow: 0.12, paint });
    }),
  );
  group.add(tail);
  const fins = [-1, 1].map((s) => {
    const pivot = new THREE.Group();
    pivot.position.set(1.1, -0.45, s * 1);
    pivot.scale.z = 1;
    pivot.rotation.y = s > 0 ? 0 : Math.PI;
    pivot.add(cachedModel(`station:whalefin:${s}`, () => new Kit().sculpt(blend(0.1, ellipsoid([s * -0.35, -0.08, 0.65], [0.3, 0.07, 0.75]), limb([0, 0, 0], [s * -0.3, -0.06, 0.5], 0.16, 0.12)), 0x2f4fb0, { cell: 0.07, min: [-0.9, -0.3, -0.25], max: [0.9, 0.25, 1.5], roughness: 0.4, glow: 0.12 })));
    group.add(pivot);
    return pivot;
  });
  return { group, tail, fins };
}

/** Relay satellite in gold foil. */
export function satellite(): THREE.Mesh {
  return cachedModel('station:satellite', () => {
    const m = new Kit();
    m.sculpt(ripple(block([0, 0, 0], [0.4, 0.4, 0.4], 0.08), (x, y, z) => Math.sin(x * 21 + y * 13) * Math.sin(y * 19 - z * 17) * 0.018), 0xffb52e, { cell: 0.05, min: [-0.5, -0.5, -0.5], max: [0.5, 0.5, 0.5], metalness: 0.75, roughness: 0.25, glow: 0.1 });
    for (const s of [-1, 1]) {
      m.strut([s * 0.4, 0, 0], [s * 0.7, 0, 0], 0.035, C.steel);
      m.box([1.3, 0.04, 0.62], C.ivory, { ...CERAMIC, at: [s * 1.35, 0, 0] }, 0.015);
      for (let i = 0; i < 4; i++) for (const z of [-0.145, 0.145]) m.box([0.29, 0.025, 0.26], 0x24409f, { roughness: 0.12, metalness: 0.45, glow: 0.12, at: [s * (0.88 + i * 0.315), 0.02, z] }, 0.006);
    }
    m.add(turned([[0.05, 0.4], [0.3, 0.55], [0.48, 0.78], [0.45, 0.8], [0.28, 0.6], [0, 0.48]], 36, 0.01), C.ivory, CERAMIC);
    m.strut([0, 0.45, 0], [0, 0.9, 0], 0.018, C.copper, SHINY);
    m.add(new THREE.SphereGeometry(0.05, 12, 8), C.coral, { at: [0, 0.93, 0], glow: 3 });
    return m;
  });
}

/** Airlock doors that seal the shortcut. Same contract as the timber gate. */
export function airlock(): THREE.Group & { open(k: number): void } {
  const g = new THREE.Group() as THREE.Group & { open(k: number): void };
  g.add(
    cachedModel('station:airlock', () => {
      const m = new Kit();
      for (const s of [-1, 1]) {
        m.box([0.44, 2.3, 0.62], C.ivory, { ...CERAMIC, at: [s * 1.16, 1.05, 0] }, 0.1);
        m.box([0.12, 1.5, 0.66], C.coral, { at: [s * 1.16, 1.1, 0], glow: 1.8 }, 0.03);
        m.box([0.56, 0.22, 0.76], C.graphite, { ...SATIN, at: [s * 1.16, 0.06, 0] }, 0.05);
        m.add(new THREE.SphereGeometry(0.13, 20, 14), C.marigold, { at: [s * 1.16, 2.38, 0], glow: 2 });
      }
      m.box([2.9, 0.42, 0.7], C.ivory, { ...CERAMIC, at: [0, 2.12, 0] }, 0.12);
      for (let i = 0; i < 8; i++) m.box([0.16, 0.3, 0.74], i % 2 ? C.marigold : C.graphite, { ...CERAMIC, at: [-0.7 + i * 0.2, 2.12, 0], rot: [0, 0, 0.5] }, 0.02);
      return m;
    }),
  );
  const doors = [-1, 1].map((s) => {
    const d = cachedModel(`station:airlockdoor:${s}`, () => {
      const m = new Kit();
      m.box([0.94, 1.86, 0.2], C.hull, { ...SATIN, at: [0, 0.96, 0] }, 0.05);
      m.box([0.66, 0.5, 0.24], C.steel, { ...SATIN, at: [0, 1.42, 0] }, 0.05);
      m.box([0.5, 0.34, 0.26], C.cyan, { at: [0, 1.42, 0], glow: 0.8 }, 0.04);
      for (const y of [0.35, 0.6]) m.box([0.72, 0.09, 0.25], C.copper, { ...SHINY, at: [0, y, 0] }, 0.03);
      // Half of the keyhole lock on the seam.
      m.add(new THREE.CylinderGeometry(0.27, 0.27, 0.3, 32, 1, false, s > 0 ? 0 : Math.PI, Math.PI), C.copper, { ...SHINY, at: [-s * 0.47, 0.98, 0], rot: [Math.PI / 2, 0, 0] });
      m.box([0.05, 0.16, 0.32], C.graphite, { ...SATIN, at: [-s * 0.44, 0.94, 0] }, 0.01);
      return m;
    });
    g.add(d);
    return d;
  });
  g.open = (k: number) => doors.forEach((d, i) => d.position.set((i ? 1 : -1) * (0.475 + k * 0.4), 0, 0) && d.scale.set(1 - k * 0.92, 1, 1));
  g.open(0);
  return g;
}

/** Standing lamp with two drooping heads. */
export function streetLamp(m: Kit, at: V3, yaw: number): void {
  m.within(at, [0, yaw, 0], () => {
    m.add(turned([[0.2, 0], [0.18, 0.12], [0.07, 0.2], [0.05, 1.7], [0.05, 1.75]], 20, 0.03), C.graphite, SATIN);
    m.pair(new THREE.TorusGeometry(0.22, 0.03, 8, 20, Math.PI), C.graphite, { ...SATIN, at: [0.22, 1.72, 0] });
    m.pair(turned([[0.16, 0], [0.14, 0.08], [0.04, 0.16], [0, 0.17]], 24, 0.02), C.copper, { ...SHINY, at: [0.44, 1.62, 0] });
    m.pair(new THREE.SphereGeometry(0.12, 18, 12), C.lamp, { at: [0.44, 1.6, 0], scale: [1, 0.8, 1], glow: 2.6 });
  });
}

/** Hologram welcome sign rising from a projector. */
export function welcomeSign(): { group: THREE.Group; sign: THREE.Mesh } {
  const group = new THREE.Group();
  group.add(cachedModel('station:projector', () => new Kit().add(turned([[0.42, 0], [0.38, 0.16], [0.26, 0.22], [0.22, 0.14], [0, 0.14]], 32, 0.03), C.ivory, CERAMIC).add(new THREE.CircleGeometry(0.22, 24), C.cyan, { at: [0, 0.16, 0], rot: [-Math.PI / 2, 0, 0], glow: 2.6 })));
  const sign = neonSign('STAR STATION', 5, 0.95, '#5fe6ff', 2.6);
  sign.position.y = 1.35;
  sign.rotation.x = -0.45;
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 0.2, 1.1, 32, 1, true), hologram(C.cyan, 0.2));
  beam.position.y = 0.72;
  beam.scale.z = 0.25;
  group.add(sign, beam);
  return { group, sign };
}
