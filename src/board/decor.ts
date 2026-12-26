import * as THREE from 'three';
import { Palette } from '../render/palette';
import { cachedModel, Model } from '../render/model';
import { ball, blend, carve, ellipsoid, limb } from '../render/sculpt';
import { toon } from '../render/toon';
import type { Space } from './types';

/*
 * Shared set-dressing helpers for the boards. Everything here is cosmetic:
 * scatter uses its own fixed-seed generator (never the game RNG) and every
 * animation is a pure function of the board clock, so online peers stay in
 * lockstep and see the same scenery.
 */

/** Small fixed-seed generator (mulberry32) for scattering props. */
export function seeded(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** True when (x, z) is at least `min` away from every space. */
export function clearOfPath(spaces: Space[], x: number, z: number, min: number): boolean {
  for (const s of spaces) {
    const dx = s.pos.x - x;
    const dz = s.pos.z - z;
    if (dx * dx + dz * dz < min * min) return false;
  }
  return true;
}

export interface ScatterOptions {
  count: number;
  /** Square area to scatter over, centred on the origin. */
  extent: number;
  /** Keep this far from every space. */
  clearance: number;
  /** Extra rejection test, e.g. "not on top of the town". */
  reject?: (x: number, z: number) => boolean;
}

/** Fixed-seed scatter that keeps the path clear. */
export function scatter(rand: () => number, spaces: Space[], opts: ScatterOptions): [number, number][] {
  const out: [number, number][] = [];
  for (let tries = 0; out.length < opts.count && tries < opts.count * 40; tries++) {
    const x = (rand() * 2 - 1) * opts.extent;
    const z = (rand() * 2 - 1) * opts.extent;
    if (!clearOfPath(spaces, x, z, opts.clearance)) continue;
    if (opts.reject?.(x, z)) continue;
    out.push([x, z]);
  }
  return out;
}

/**
 * Lots of one small prop in a single draw call (no outlines: they are tiny,
 * and ink hulls on hundreds of pebbles would be wasted fill).
 */
export function instanced(geo: THREE.BufferGeometry, color: number, items: { x: number; y: number; z: number; s: number; ry?: number; sy?: number }[]): THREE.InstancedMesh {
  const mesh = new THREE.InstancedMesh(geo, toon(color), items.length);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  const v = new THREE.Vector3();
  const sc = new THREE.Vector3();
  items.forEach((it, i) => {
    q.setFromEuler(e.set(0, it.ry ?? 0, 0));
    m.compose(v.set(it.x, it.y, it.z), q, sc.set(it.s, it.s * (it.sy ?? 1), it.s));
    mesh.setMatrixAt(i, m);
  });
  mesh.receiveShadow = true;
  return mesh;
}

/** A flying bird: body plus two wings that flap. */
export interface Bird {
  group: THREE.Group;
  wings: THREE.Object3D[];
}

export function bird(body: number, wing: number = body, beak: number = Palette.yellow): Bird {
  const group = new THREE.Group();
  group.add(
    cachedModel(`bird:${body}:${wing}:${beak}`, () => {
      const m = new Model();
      const tail = blend(0.03, ...[-1, 0, 1].map((i) => limb([i * 0.03, 0.02, -0.36], [i * 0.11, 0.03, -0.72], 0.05, 0.035)));
      const form = blend(0.1, ellipsoid([0, 0, 0], [0.24, 0.21, 0.4]), ellipsoid([0, 0.15, 0.4], [0.165, 0.16, 0.17]), tail);
      m.sculpt(form, body, { cell: 0.035, min: [-0.32, -0.28, -0.82], max: [0.32, 0.36, 0.62], finish: 'fur' });
      m.add(new THREE.ConeGeometry(0.055, 0.2, 18), beak, { at: [0, 0.13, 0.63], rot: [Math.PI / 2 + 0.12, 0, 0], roughness: 0.35 });
      m.pair(new THREE.SphereGeometry(0.03, 14, 10), 0x1d1826, { at: [0.115, 0.2, 0.48], roughness: 0.1 });
      m.pair(new THREE.CapsuleGeometry(0.016, 0.16, 4, 8), beak, { at: [0.08, -0.17, -0.22], rot: [1.2, 0, 0] });
      return m;
    }),
  );
  const wings: THREE.Object3D[] = [];
  for (const side of [-1, 1]) {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.16, 0.08, 0);
    // Arm of the wing plus a fan of flight feathers.
    pivot.add(
      cachedModel(`wing:${side}:${wing}`, () => {
        const m = new Model();
        const tip = new THREE.Color(wing).multiplyScalar(0.6);
        for (let i = 0; i < 7; i++) {
          const k = i / 6;
          m.add(new THREE.SphereGeometry(0.5, 16, 10), wing, {
            at: [side * (0.16 + k * 0.52), -k * 0.01, -0.1 + k * 0.04], rot: [0, side * (0.15 + k * 0.75), 0], scale: [0.16, 0.035, 0.5 - k * 0.1], finish: 'fur',
            paint: (c, _x, _y, z) => void c.lerp(tip, THREE.MathUtils.smoothstep(-z, 0.1, 0.5) * 0.7),
          });
        }
        m.add(new THREE.CapsuleGeometry(0.055, 0.58, 6, 16), wing, { at: [side * 0.33, 0.012, 0.09], rot: [0, side * 0.1, Math.PI / 2], finish: 'fur' });
        return m;
      }),
    );
    pivot.userData.side = side;
    group.add(pivot);
    wings.push(pivot);
  }
  return { group, wings };
}

/** Circle a bird around a centre point, flapping as it goes. */
export function flyBird(b: Bird, t: number, cx: number, cz: number, r: number, y: number, speed: number, phase: number): void {
  const a = t * speed + phase;
  const dir = Math.sign(speed) || 1;
  b.group.position.set(cx + Math.cos(a) * r, y + Math.sin(t * 1.3 + phase) * 0.6, cz + Math.sin(a) * r);
  // Face along the circle's tangent and bank into the turn.
  b.group.rotation.set(0, -a + (dir > 0 ? 0 : Math.PI), 0.35 * dir);
  // Flap in bursts, then glide.
  const flap = Math.sin(t * 5 + phase) > -0.3 ? Math.sin(t * 14 + phase) * 0.6 : 0.15;
  for (const w of b.wings) w.rotation.z = flap * (w.userData.side as number);
}

/**
 * A loop of smoke puffs. The puffs are placed by time alone (no state), so
 * they never drift out of sync or pile up.
 */
export class Smoke {
  readonly group = new THREE.Group();
  private puffs: THREE.Mesh[] = [];

  constructor(
    count: number,
    private size: number,
    private rise: number,
    private rate: number,
    color: number = 0xffffff,
    private drift = new THREE.Vector3(0.6, 0, 0),
  ) {
    const geo = new THREE.IcosahedronGeometry(1, 1);
    for (let i = 0; i < count; i++) {
      const mat = toon(color, { transparent: true });
      mat.depthWrite = false;
      const m = new THREE.Mesh(geo, mat);
      m.userData.offset = i / count;
      this.puffs.push(m);
      this.group.add(m);
    }
  }

  /** `amount` 0..1 thins the whole plume, so it can die away instead of vanishing. */
  update(t: number, amount = 1): void {
    for (const p of this.puffs) this.place(p, (t * this.rate + (p.userData.offset as number)) % 1, 0, amount);
  }

  /**
   * One puff of a volley instead of a steady stream: every puff leaves
   * at `t` = 0, a little after the one before, billows out and fades away.
   * Returns false once all of them have gone, so the caller can hide it.
   */
  burst(t: number, stagger = 0.07): boolean {
    let any = false;
    this.puffs.forEach((p, i) => {
      const k = (t - i * stagger) * this.rate;
      p.visible = k > 0 && k < 1;
      if (!p.visible) return;
      any = true;
      this.place(p, k, i + 1);
    });
    return any;
  }

  private place(p: THREE.Mesh, k: number, spread: number, amount = 1): void {
    // A volley's puffs fan out a little so they don't sit inside each other.
    const a = spread * 2.4;
    const out = spread ? (1 - (1 - k) ** 3) * this.size * 1.4 : 0;
    p.position.set(this.drift.x * k * this.rise + Math.cos(a) * out, k * this.rise + Math.sin(a * 1.3) * out * 0.4, this.drift.z * k * this.rise + Math.sin(a) * out);
    p.scale.setScalar(this.size * (0.4 + k * 1.2));
    // Fade in as well as out, so a puff starting over never pops into view.
    (p.material as THREE.MeshStandardMaterial).opacity = Math.min(1, k * 8, (1 - k) * 1.6) * 0.85 * amount;
  }
}

/** Sideways-scuttling little crab. */
export function crab(color: number = Palette.coral): THREE.Group {
  const c = new THREE.Group();
  c.add(
    cachedModel(`crab:${color}`, () => {
      const m = new Model();
      const pale = new THREE.Color(0xffe2c4);
      const shell = blend(0.05, ellipsoid([0, 0.17, 0], [0.29, 0.13, 0.21]), ...[-0.2, -0.07, 0.07, 0.2].map((x) => ball(x, 0.2, 0.16 - Math.abs(x) * 0.25, 0.04)));
      m.sculpt(shell, color, { cell: 0.026, min: [-0.36, 0, -0.27], max: [0.36, 0.34, 0.28], finish: 'stone', roughness: 0.4, paint: (k, _x, y) => void k.lerp(pale, 1 - THREE.MathUtils.smoothstep(y, 0.07, 0.16)) });
      for (const s of [-1, 1]) {
        const claw = carve(0.02, blend(0.03, limb([s * 0.25, 0.17, 0.1], [s * 0.38, 0.22, 0.2], 0.036, 0.04), ellipsoid([s * 0.42, 0.28, 0.27], [0.085, 0.11, 0.075])), limb([s * 0.4, 0.31, 0.3], [s * 0.4, 0.44, 0.36], 0.018, 0.045));
        m.sculpt(claw, color, { cell: 0.02, min: [s > 0 ? 0.18 : -0.54, 0.1, 0.02], max: [s > 0 ? 0.54 : -0.18, 0.42, 0.4], roughness: 0.35 });
        for (let i = 0; i < 3; i++) {
          m.add(new THREE.CapsuleGeometry(0.02, 0.13, 4, 10), color, { at: [s * 0.32, 0.13, -0.02 - i * 0.08], rot: [0, 0, s * 1.1] });
          m.add(new THREE.ConeGeometry(0.019, 0.14, 10), color, { at: [s * 0.41, 0.07, -0.02 - i * 0.08], rot: [Math.PI, 0, s * 0.3] });
        }
        m.add(new THREE.CapsuleGeometry(0.014, 0.09, 4, 10), color, { at: [s * 0.075, 0.32, 0.13] });
        m.add(new THREE.SphereGeometry(0.052, 20, 14), 0xffffff, { at: [s * 0.075, 0.4, 0.135], roughness: 0.12 });
        m.add(new THREE.SphereGeometry(0.028, 16, 12), 0x1d1826, { at: [s * 0.072, 0.403, 0.176], scale: [1, 1.2, 0.6], roughness: 0.1 });
      }
      return m;
    }),
  );
  return c;
}

/** Flat canvas sign. */
export function textTexture(text: string, bg: string, fg: string, w = 256, h = 64, font = '900 40px system-ui, sans-serif'): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d')!;
  g.fillStyle = bg;
  g.fillRect(0, 0, w, h);
  g.fillStyle = fg;
  g.font = font;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(text, w / 2, h / 2 + 2);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Soft round glow sprite (nebulae, lamps, engine glows). */
let glowTex: THREE.CanvasTexture | null = null;
export function glowSprite(color: number, scale: number, opacity = 1): THREE.Sprite {
  if (!glowTex) {
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const g = c.getContext('2d')!;
    const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    grad.addColorStop(0, 'rgba(255,255,255,1)');
    grad.addColorStop(0.35, 'rgba(255,255,255,0.55)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, 128, 128);
    glowTex = new THREE.CanvasTexture(c);
  }
  const s = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: glowTex, color, transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending }),
  );
  s.scale.setScalar(scale);
  return s;
}
