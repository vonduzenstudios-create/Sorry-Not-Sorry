import * as THREE from 'three';
import { Model } from '../render/model';
import { ball, blend, carve, ellipsoid, limb, type V3 } from '../render/sculpt';
import { glowSprite } from './decor';
import { bead, fbm, noise, ReefMaterial, reefMesh, revolve, sheet, smooth, tube } from './reefKit';

/* Bubble Reef's animals (and one small submarine). All of them face +z. */

const INK = 0x141022;

function eyes(m: Model, at: V3, r: number, detail = 3): void {
  m.pair(bead(detail), 0xffffff, { at, scale: [0.6 * r, r, r], roughness: 0.1 });
  m.pair(bead(detail), INK, { at: [at[0] + r * 0.32, at[1], at[2] + r * 0.12], scale: [0.36 * r, 0.66 * r, 0.66 * r], roughness: 0.08 });
  m.pair(bead(0), 0xffffff, { at: [at[0] + r * 0.66, at[1] + r * 0.28, at[2] + r * 0.3], scale: r * 0.2, glow: 0.6 });
}

// ------------------------------------------------------------------ fish

export interface FishLook {
  /** Half length, half height, half width. */
  size: V3;
  body: number;
  belly: number;
  fins: number;
  stripes?: { color: number; at: number[]; width: number };
}

export const FISH: FishLook[] = [
  { size: [0.42, 0.34, 0.1], body: 0xffb400, belly: 0xffe680, fins: 0xff7a1f, stripes: { color: 0x2b2a7a, at: [0.62, 0.3], width: 0.07 } },
  { size: [0.46, 0.2, 0.11], body: 0x1c6cf2, belly: 0xa8e4ff, fins: 0xffd23c, stripes: { color: 0x0d2a8c, at: [0.02], width: 0.12 } },
  { size: [0.44, 0.27, 0.12], body: 0xff4f6a, belly: 0xffc9b0, fins: 0xb6206c, stripes: { color: 0xfff2e8, at: [0.5, 0.05, -0.35], width: 0.05 } },
  { size: [0.4, 0.3, 0.1], body: 0x9a4df2, belly: 0xffb0f0, fins: 0x35e0d0 },
];

export function fishGeometry(look: FishLook): THREE.BufferGeometry {
  const [L, H, W] = look.size;
  const m = new Model();
  const belly = new THREE.Color(look.belly);
  const band = new THREE.Color(look.stripes?.color ?? 0);
  // Outline from tail root (k = 0) to nose (k = 1).
  const tall = (k: number) => 0.16 + 0.84 * Math.sin(Math.min(1, k * 1.04) ** 1.15 * Math.PI * 0.98) ** 0.75 * (k > 0.97 ? 0.5 : 1);
  m.add(
    sheet(12, 14, (u, v) => {
      const a = u * Math.PI * 2;
      const e = v === 0 || v === 1 ? 0.02 : 1;
      return [Math.cos(a) * W * tall(v) * e * (0.4 + 0.6 * smooth(0, 0.5, v)), Math.sin(a) * H * tall(v) * e, (v * 2 - 1) * L];
    }, true, true),
    look.body,
    {
      roughness: 0.22, metalness: 0.15,
      paint: (c, _x, y, z) => {
        c.lerp(belly, smooth(0.1, -0.6, y / H));
        for (const s of look.stripes?.at ?? []) c.lerp(band, 1 - smooth(look.stripes!.width, look.stripes!.width + 0.05, Math.abs(z / L - s + (y / H) ** 2 * 0.12)));
      },
    },
  );
  const fin = (pts: [number, number][], x = 0, tilt = 0) => {
    const s = new THREE.Shape();
    s.moveTo(...pts[0]);
    s.splineThru(pts.slice(1).map((p) => new THREE.Vector2(...p)));
    const g = new THREE.ExtrudeGeometry(s, { depth: 0.014, bevelEnabled: false, curveSegments: 3 });
    // Drawn as (z, y).
    g.rotateY(-Math.PI / 2);
    m.add(g, look.fins, { at: [x + 0.006, 0, 0], rot: [0, 0, tilt], roughness: 0.35, glow: 0.12 });
  };
  fin([[-L * 0.9, 0], [-L * 1.25, H * 0.5], [-L * 1.65, H * 0.95], [-L * 1.4, 0], [-L * 1.65, -H * 0.95], [-L * 1.25, -H * 0.5], [-L * 0.9, 0]]);
  fin([[L * 0.45, H * 0.72], [L * 0.05, H * 1.4], [-L * 0.65, H * 1.15], [-L * 0.55, H * 0.55]]);
  fin([[L * 0.1, -H * 0.8], [-L * 0.25, -H * 1.3], [-L * 0.65, -H * 1.05], [-L * 0.5, -H * 0.55]]);
  for (const s of [-1, 1]) fin([[L * 0.3, -H * 0.1], [-L * 0.05, H * 0.08], [-L * 0.2, -H * 0.3], [L * 0.2, -H * 0.3]], s * W * 1.02, s * 0.5);
  eyes(m, [W * 0.62, H * 0.16, L * 0.62], H * 0.19, 1);
  return m.geometry();
}

// ------------------------------------------------------------------ jellyfish

export interface Jelly {
  group: THREE.Group;
  bell: THREE.Object3D;
}

export function jellyfish(color: number, seed: number): Jelly {
  const group = new THREE.Group();
  const pale = new THREE.Color(0xffffff);
  const bell = reefMesh(
    new Model()
      .add(
        revolve(60, 18, (t, v) => {
          const inside = v > 0.62;
          const k = inside ? 1 - (v - 0.62) / 0.38 : v / 0.62;
          const p = k * Math.PI * 0.56;
          const lobes = Math.cos(t * 12) * 0.05 * k ** 5;
          const r = 0.78 * (inside ? 0.88 : 1);
          return [Math.sin(p) * r * (1 + lobes * 0.6) + 0.001, Math.cos(p) * r * 0.95 - lobes];
        }, true),
        color,
        { roughness: 0.12, glow: 0.3, paint: (c, x, y, z) => void c.lerp(pale, 0.55 * smooth(0.5, 1, Math.cos(Math.atan2(x, z) * 12)) * smooth(0.75, 0.1, y)) },
      )
      .geometry(),
    new ReefMaterial({ opacity: 0.62, side: THREE.DoubleSide }),
  );
  const core = new Model();
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + 0.4;
    core.add(new THREE.TorusGeometry(0.15, 0.055, 10, 24), 0xfff0c0, { at: [Math.cos(a) * 0.23, 0.35, Math.sin(a) * 0.23], rot: [Math.PI / 2, 0, 0], glow: 1.1 });
    // Frilled mouth arms.
    core.add(sheet(6, 16, (u, v) => {
      const s = (u - 0.5) * 2;
      const w = 0.15 * (1 - v * 0.65);
      const d = 0.13 + Math.sin(v * 9 + u * 7 + i) * 0.06 * Math.abs(s);
      return [Math.cos(a) * d - Math.sin(a) * s * w, 0.2 - v * 1.5, Math.sin(a) * d + Math.cos(a) * s * w];
    }), color, { roughness: 0.3, glow: 0.35, paint: (c) => void c.lerp(pale, 0.45) });
  }
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    const len = 1.5 + ((i * 7 + seed) % 5) * 0.2;
    const [c, s] = [Math.cos(a), Math.sin(a)];
    core.add(tube([[c * 0.68, 0, s * 0.68], [c * 0.62, -len * 0.4, s * 0.62], [c * 0.7, -len * 0.75, s * 0.7], [c * 0.58, -len, s * 0.58]], (t) => 0.02 - 0.012 * t, 5, 10), color, { glow: 0.5, paint: (k) => void k.lerp(pale, 0.4) });
  }
  const trail = reefMesh(core.geometry(), new ReefMaterial({ kind: 'sway', move: [2, 0.35], side: THREE.DoubleSide }));
  const glow = glowSprite(color, 3, 0.28);
  glow.position.y = 0.1;
  group.add(trail, bell, glow);
  return { group, bell };
}

// ------------------------------------------------------------------ manta, turtle

/** Manta ray; its wings beat in the shader. */
export function mantaRay(): THREE.Mesh {
  const m = new Model();
  const span = 3.1;
  const [navy, white, spot] = [new THREE.Color(0x1c2f78), new THREE.Color(0xf2f6ff), new THREE.Color(0x8fd0ff)];
  const half = (s: number) => 1.35 * (1 - Math.abs(s) ** 1.35) + 0.04;
  m.add(
    sheet(28, 64, (u, v) => {
      const s = v * 2 - 1;
      const a = u * Math.PI * 2;
      const thick = 0.4 * (1 - Math.abs(s)) ** 1.3 + 0.012;
      return [s * span, Math.sin(a) * thick, -0.75 * Math.abs(s) ** 1.7 + Math.cos(a) * half(s) + 0.1];
    }, true),
    0x1c2f78,
    {
      roughness: 0.35,
      paint: (c, x, y, z) => {
        c.copy(y >= -0.002 ? navy : white);
        if (y < 0) return;
        c.lerp(spot, 0.75 * smooth(0.45, 0.62, noise(x * 3.2 + 4, z * 3.2)));
        // Pale shoulder chevrons.
        c.lerp(white, 0.85 * smooth(0.13, 0.05, Math.abs(z - 0.75 + Math.abs(Math.abs(x) - 0.75) * 0.9)) * smooth(1.5, 1.1, Math.abs(x)) * smooth(0.2, 0.4, Math.abs(x)));
      },
    },
  );
  m.pair(tube([[0.42, 0, 1.25], [0.52, -0.03, 1.6], [0.4, -0.08, 1.92]], (t) => 0.12 - 0.06 * t, 9, 8), 0x1c2f78, { at: [0, 0, 0], roughness: 0.35 });
  eyes(m, [0.62, 0.1, 1.12], 0.1);
  m.add(tube([[0, 0, -1.1], [0.05, 0.03, -2.2], [-0.05, 0.05, -3.8]], (t) => 0.075 * (1 - t * 0.85), 7, 12), 0x1c2f78, { roughness: 0.35 });
  return reefMesh(m.geometry(), new ReefMaterial({ kind: 'flap', move: [span, 1.15] }));
}

export interface Turtle {
  group: THREE.Group;
  flippers: THREE.Object3D[];
}

export function seaTurtle(): Turtle {
  const group = new THREE.Group();
  const m = new Model();
  const [seam, amber] = [new THREE.Color(0xf2d58a), new THREE.Color(0xd9822b)];
  // Shell plates: nearest of a hand-placed set of centres.
  const plates: [number, number][] = [[0, 0.42], [0, 0.06], [0, -0.3], [0.32, 0.26], [-0.32, 0.26], [0.34, -0.12], [-0.34, -0.12], [0.2, 0.68], [-0.2, 0.68], [0.18, -0.62], [-0.18, -0.62], [0.6, 0.4], [-0.6, 0.4], [0.66, 0.02], [-0.66, 0.02], [0.52, -0.42], [-0.52, -0.42]];
  const gap = (x: number, z: number) => {
    let [a, b] = [9, 9];
    for (const [px, pz] of plates) {
      const d = Math.hypot(px - x, pz - z);
      if (d < a) [a, b] = [d, a];
      else if (d < b) b = d;
    }
    return b - a;
  };
  const shell = blend(0.05, ellipsoid([0, 0.06, 0], [0.66, 0.4, 0.82]), ellipsoid([0, 0, 0], [0.72, 0.13, 0.88]));
  m.sculpt((x, y, z) => shell(x, y, z) - (y > 0 ? 0.03 * smooth(0, 0.08, gap(x, z)) : 0), 0x2f8f4e, {
    cell: 0.04, min: [-0.85, -0.3, -1], max: [0.85, 0.6, 1], roughness: 0.3,
    paint: (c, x, y, z) => {
      if (y < -0.02) return void c.copy(seam);
      const g = gap(x, z);
      c.lerp(amber, 0.6 * smooth(0.12, 0.3, g) * (0.6 + 0.4 * noise(x * 9, z * 9))).lerp(seam, 1 - smooth(0.015, 0.05, g));
    },
  });
  const skin = (c: THREE.Color, x: number, y: number, z: number) => void c.lerp(seam, 1 - smooth(0.02, 0.2, Math.abs(noise(x * 9, y * 9, z * 9))));
  m.sculpt(blend(0.1, limb([0, 0.02, 0.75], [0, 0.12, 1.05], 0.13, 0.15), ellipsoid([0, 0.17, 1.17], [0.17, 0.16, 0.21])), 0x4fae6a, { cell: 0.036, min: [-0.25, -0.2, 0.55], max: [0.25, 0.4, 1.45], roughness: 0.4, paint: skin });
  eyes(m, [0.125, 0.21, 1.24], 0.055);
  m.add(new THREE.ConeGeometry(0.06, 0.26, 12), 0x4fae6a, { at: [0, -0.02, -0.95], rot: [-Math.PI / 2, 0, 0] });
  group.add(reefMesh(m.geometry()));
  const flippers: THREE.Object3D[] = [];
  for (const s of [-1, 1]) {
    for (const front of [true, false]) {
      const pivot = new THREE.Group();
      pivot.position.set(s * (front ? 0.5 : 0.42), -0.02, front ? 0.5 : -0.6);
      const L = front ? 0.95 : 0.45;
      pivot.add(
        reefMesh(
          new Model()
            .add(sheet(14, 14, (u, v) => {
              const a = u * Math.PI * 2;
              const w = (front ? 0.2 : 0.16) * Math.sin(Math.min(1, v * 0.88 + 0.12) * Math.PI) ** 0.6 + 0.004;
              return [s * v * L, Math.sin(a) * 0.05 * (1 - v * 0.8), Math.cos(a) * w - v * v * L * (front ? 0.55 : 0.9)];
            }, true, s < 0), 0x4fae6a, { roughness: 0.4, paint: skin })
            .geometry(),
        ),
      );
      pivot.userData = { side: s, front };
      group.add(pivot);
      flippers.push(pivot);
    }
  }
  return { group, flippers };
}

// ------------------------------------------------------------------ octopus

const ARM_RINGS = 22;
const ARM_SIDES = 9;

/** One octopus arm, re-curled every frame by `pose`. */
class Arm {
  readonly mesh: THREE.Mesh;
  private pos: THREE.BufferAttribute;
  private nor: THREE.BufferAttribute;

  constructor(private readonly around: number, color: number, under: number) {
    const pale = new THREE.Color(under);
    // Built straight along +y; the belly side (+z) carries the suckers.
    const geo = new Model()
      .add(sheet(ARM_SIDES, ARM_RINGS, (u, v) => [Math.sin(u * Math.PI * 2), v, Math.cos(u * Math.PI * 2)], true), color, {
        roughness: 0.32,
        paint: (c, _x, y, z) => {
          c.lerp(pale, smooth(0.25, 0.75, z) * (0.65 + 0.35 * Math.sin(y * 70)));
          c.multiplyScalar(0.95 + 0.15 * Math.sin(y * 25));
        },
      })
      .geometry();
    this.pos = geo.getAttribute('position') as THREE.BufferAttribute;
    this.nor = geo.getAttribute('normal') as THREE.BufferAttribute;
    this.pos.setUsage(THREE.DynamicDrawUsage);
    this.nor.setUsage(THREE.DynamicDrawUsage);
    this.mesh = reefMesh(geo);
    this.mesh.frustumCulled = false;
  }

  /** `bend(s)` is the arm's angle from straight up at s = 0..1 along it. */
  pose(length: number, bend: (s: number) => number, sideways: (s: number) => number): void {
    const [ca, sa] = [Math.cos(this.around), Math.sin(this.around)];
    let out = 0.3;
    let up = 0.34;
    const ds = length / ARM_RINGS;
    for (let j = 0; j <= ARM_RINGS; j++) {
      const s = j / ARM_RINGS;
      const a = bend(s);
      if (j > 0) {
        out += Math.sin(a) * ds;
        up += Math.cos(a) * ds;
      }
      const r = 0.2 * (1 - s) ** 0.8 + 0.022;
      const side = sideways(s);
      for (let i = 0; i < ARM_SIDES; i++) {
        const u = (i / ARM_SIDES) * Math.PI * 2;
        const [nx, nz] = [Math.sin(u), Math.cos(u)];
        // Belly direction: under the arm as it curls outward.
        const no = Math.cos(a) * nz;
        const ny = -Math.sin(a) * nz;
        const o = out + no * r;
        const w = side + nx * r;
        const k = j * ARM_SIDES + i;
        this.pos.setXYZ(k, ca * o - sa * w, up + ny * r, sa * o + ca * w);
        this.nor.setXYZ(k, ca * no - sa * nx, ny, sa * no + ca * nx);
      }
    }
    this.pos.needsUpdate = this.nor.needsUpdate = true;
  }
}

export interface Octopus {
  group: THREE.Group;
  head: THREE.Object3D;
  update(t: number): void;
}

/** Octopus lounging on its rock, waving to whoever passes. */
export function octopus(): Octopus {
  const color = 0xf0562e;
  const group = new THREE.Group();
  const m = new Model();
  const [spot, belly] = [new THREE.Color(0xffb04a), new THREE.Color(0xffd9b0)];
  const form = carve(0.05, blend(0.18, ellipsoid([0, 1.12, -0.12], [0.56, 0.64, 0.6]), ellipsoid([0, 0.6, 0.05], [0.42, 0.34, 0.4]), ball(0.23, 0.92, 0.33, 0.17), ball(-0.23, 0.92, 0.33, 0.17)), limb([-0.09, 0.62, 0.5], [0.09, 0.62, 0.5], 0.035));
  m.sculpt(form, color, {
    cell: 0.042, min: [-0.75, 0.15, -0.9], max: [0.75, 1.95, 0.75], roughness: 0.3,
    paint: (c, x, y, z) => void c.lerp(spot, 0.8 * smooth(0.35, 0.55, noise(x * 4.2, y * 4.2 + 3, z * 4.2)) * smooth(0.7, 1.2, y)).lerp(belly, 0.5 * smooth(0.75, 0.45, y)),
  });
  for (const s of [-1, 1]) {
    m.add(new THREE.SphereGeometry(0.13, 24, 16), 0xfff6d8, { at: [s * 0.24, 0.96, 0.44], scale: 1.15, roughness: 0.08 });
    m.add(new THREE.SphereGeometry(0.1, 20, 14), INK, { at: [s * 0.24, 0.97, 0.565], scale: [1, 0.85, 0.6], roughness: 0.06 });
    m.add(new THREE.SphereGeometry(0.028, 10, 8), 0xffffff, { at: [s * 0.24 + 0.04, 1.02, 0.635], glow: 0.8 });
    m.add(new THREE.SphereGeometry(0.07, 14, 10), 0xff8f8f, { at: [s * 0.36, 0.74, 0.35], scale: [1, 0.6, 0.4], rot: [0, s * 0.7, 0] });
  }
  const head = reefMesh(m.geometry());
  // Tipped back to look up at whoever is watching.
  head.rotation.order = 'YXZ';
  head.rotation.x = -0.4;
  group.add(head);
  const arms = Array.from({ length: 8 }, (_, i) => {
    const arm = new Arm((i / 8) * Math.PI * 2 + 0.39, color, 0xffd9b0);
    group.add(arm.mesh);
    return arm;
  });
  return {
    group,
    head,
    update(t) {
      head.scale.set(1 - Math.sin(t * 1.5) * 0.015, 1 + Math.sin(t * 1.5) * 0.025, 1 - Math.sin(t * 1.5) * 0.015);
      arms.forEach((arm, i) => {
        const ph = i * 1.9;
        // The three front arms stay low, clear of the face; a side arm waves.
        const curl = i < 3 ? 1.1 : 2.6;
        if (i === 7) arm.pose(1.9, (s) => 0.95 - s * 0.7 + Math.sin(t * 3.6 - s * 2.2) * 0.45 * s - s * s * 1.1, (s) => Math.sin(t * 3.6 - s * 2) * 0.12 * s);
        else arm.pose(1.75, (s) => 1.15 + 0.95 * Math.sin(s * 3.1) - smooth(0.45, 1, s) * (curl + Math.sin(t * 0.9 + ph) * 0.7), (s) => Math.sin(t * 0.8 + ph + s * 3) * 0.22 * s + Math.sin(ph) * 0.3 * s * s);
      });
    },
  };
}

// ------------------------------------------------------------------ submarine

export interface Sub {
  group: THREE.Group;
  prop: THREE.Object3D;
  lamp: THREE.Sprite;
}

/** Stubby two-seat explorer sub with a big glass nose. */
export function submarine(): Sub {
  const group = new THREE.Group();
  const m = new Model();
  const [red, cream, brass, steel] = [0xe8432e, 0xfff0d8, 0xffb52e, 0x46566e];
  const gold = { metalness: 0.75, roughness: 0.25 } as const;
  const stripe = new THREE.Color(cream);
  m.add(
    revolve(56, 30, (_t, v) => {
      const k = v * 2.5;
      return [0.86 * Math.max(0.02, Math.sin(Math.min(1, v * 1.5 + 0.02) * Math.PI * 0.5) ** 0.6), k];
    }),
    red,
    { rot: [Math.PI / 2, 0, 0], at: [0, 0, -1.6], roughness: 0.25, paint: (c, x) => void c.lerp(stripe, smooth(0.36, 0.4, Math.abs(x)) * 0 + (Math.abs(x) < 0.22 ? 1 : 0)) },
  );
  m.add(new THREE.TorusGeometry(0.87, 0.1, 16, 56), brass, { at: [0, 0, 0.9], ...gold });
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2;
    m.add(bead(), cream, { at: [Math.cos(a) * 0.87, Math.sin(a) * 0.87, 1.0], scale: 0.035, ...gold });
  }
  m.add(new THREE.TorusGeometry(0.82, 0.045, 10, 48), brass, { at: [0, 0, -0.45], ...gold });
  // Hatch, tail fins, ballast tanks and lamps.
  m.add(new THREE.CylinderGeometry(0.36, 0.44, 0.42, 36), red, { at: [0, 0.95, -0.1], roughness: 0.25 });
  m.add(new THREE.SphereGeometry(0.36, 32, 16), brass, { at: [0, 1.15, -0.1], scale: [1, 0.45, 1], ...gold });
  m.add(new THREE.TorusGeometry(0.15, 0.03, 10, 24), steel, { at: [0, 1.36, -0.1], rot: [Math.PI / 2, 0, 0], finish: 'metal' });
  m.add(tube([[0.2, 1.1, -0.35], [0.2, 1.7, -0.35], [0.2, 1.82, -0.2]], () => 0.045, 10, 12), steel, { finish: 'metal' });
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    m.add(new THREE.BoxGeometry(0.07, 0.62, 0.5), brass, { at: [Math.sin(a) * 0.62, Math.cos(a) * 0.62, -1.45], rot: [0, 0, -a], roughness: 0.3 });
  }
  m.add(new THREE.TorusGeometry(0.52, 0.055, 12, 40), brass, { at: [0, 0, -1.85], ...gold });
  for (const s of [-1, 1]) {
    m.add(new THREE.CapsuleGeometry(0.2, 1.5, 10, 24), cream, { at: [s * 0.62, -0.78, -0.35], rot: [Math.PI / 2, 0, 0], roughness: 0.3 });
    m.add(new THREE.TorusGeometry(0.19, 0.045, 12, 28), brass, { at: [s * 0.86, 0.12, 0.2], rot: [0, Math.PI / 2, 0], ...gold });
    m.add(new THREE.SphereGeometry(0.17, 20, 12), 0xffd070, { at: [s * 0.84, 0.12, 0.2], scale: [0.3, 1, 1], glow: 1.2 });
    m.add(new THREE.CylinderGeometry(0.15, 0.1, 0.26, 24), steel, { at: [s * 0.62, 0.72, 0.85], rot: [Math.PI / 2, 0, 0], finish: 'metal' });
    m.add(new THREE.SphereGeometry(0.13, 20, 12), 0xfff2c0, { at: [s * 0.62, 0.72, 0.98], scale: [1, 1, 0.4], glow: 2.4 });
    // Seats behind the glass.
    m.add(new THREE.CapsuleGeometry(0.17, 0.25, 6, 16), 0x2fb7c9, { at: [s * 0.3, -0.12, 0.72], finish: 'fabric' });
  }
  m.add(new THREE.CircleGeometry(0.82, 40), 0x2a3350, { at: [0, 0, 0.6] });
  group.add(reefMesh(m.geometry()));
  const glass = reefMesh(
    new Model().add(new THREE.SphereGeometry(0.84, 40, 24, 0, Math.PI * 2, 0, Math.PI * 0.55), 0xbff4ff, { rot: [Math.PI / 2, 0, 0], at: [0, 0, 0.86], roughness: 0.05 }).geometry(),
    new ReefMaterial({ opacity: 0.32 }),
    false,
  );
  group.add(glass);
  const prop = new THREE.Group();
  prop.position.z = -1.85;
  const screw = new Model().add(new THREE.SphereGeometry(0.11, 20, 14), brass, { scale: [1, 1, 1.5], ...gold });
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2;
    screw.add(new THREE.SphereGeometry(0.22, 20, 12), brass, { at: [Math.sin(a) * 0.25, Math.cos(a) * 0.25, 0], rot: [0.5 * Math.cos(a), -0.5 * Math.sin(a), -a], scale: [0.5, 1, 0.12], ...gold });
  }
  prop.add(reefMesh(screw.geometry()));
  group.add(prop);
  const lamp = glowSprite(0xfff0b8, 2.6, 0.6);
  lamp.position.set(0, 0.7, 1.2);
  group.add(lamp);
  return { group, prop, lamp };
}

/** Weathered lump of rock for the octopus. */
export function perch(): THREE.Mesh {
  const s = blend(0.2, ellipsoid([0, 0, 0], [1.25, 0.72, 1.1]), ellipsoid([0.7, -0.1, 0.4], [0.7, 0.5, 0.6]));
  const pink = new THREE.Color(0xd8457f);
  return reefMesh(
    new Model()
      .sculpt((x, y, z) => s(x, y, z) - fbm(x * 1.6, y * 2.2, z * 1.6) * 0.14, 0x7a6f96, { cell: 0.08, min: [-1.6, -0.6, -1.5], max: [1.7, 1, 1.5], finish: 'stone', paint: (c, x, y, z) => void c.lerp(pink, 0.7 * smooth(0.12, 0.4, fbm(x * 2, y * 2, z * 2))) })
      .geometry(),
  );
}
