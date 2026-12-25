import * as THREE from 'three';
import { Palette } from '../render/palette';
import { makeCloud, makeCoin } from '../render/props';
import { cachedModel, Model } from '../render/model';
import { bevelCylinder } from '../render/refine';
import { ball, blend, carve, limb, ripple, type V3 } from '../render/sculpt';
import { glowSprite } from './decor';
import type { Space } from './types';

/** Board health. Hitting 0 knocks a player out: they drop coins and respawn at the start. */
export const MAX_HP = 10;
/** Share of a knocked-out player's coins that spill onto the board. */
export const KO_DROP = 0.5;
/** Spilled coins land on spaces up to this many steps (either direction) from the KO. */
export const SCATTER_RANGE = 2;

/** A pile of spilled coins on a space; anyone but `owner` scoops it up by walking past. */
export interface CoinPile {
  spaceId: number;
  owner: number;
  amount: number;
}

/** A Snap Trap (or Jelly Mine) on a space; it bites the first rival of `owner` to step on it. */
export interface Trap {
  spaceId: number;
  owner: number;
  /** Left out for Snap Traps, which came first. */
  kind?: 'mine';
}

/** Damage a hazard deals when it goes off. */
export function trapDamage(t: Trap): number {
  return t.kind === 'mine' ? 3 : 5;
}

/** Lasting effects from combat items. All of it is in the board snapshot. */
export interface Status {
  /** Bubble Shield: the next hit does nothing. */
  shield: boolean;
  /** Mirror Shell: the next rival's attack bounces back at them. */
  mirror: boolean;
  /** Gloom Spores: turns of poison left, 1 damage at the start of each. */
  poison: number;
  /** Snare Net: skips the next move. */
  stun: boolean;
  /** Cream Pie: the next roll only goes up to 5. */
  dizzy: boolean;
}

export function freshStatus(): Status {
  return { shield: false, mirror: false, poison: 0, stun: false, dizzy: false };
}

/** Every space up to `n` steps back along the paths that lead into `from`. */
export function behind(spaces: Space[], from: number, n: number): Set<number> {
  const prev = spaces.map(() => [] as number[]);
  for (const s of spaces) for (const id of s.next) prev[id].push(s.id);
  const out = new Set<number>();
  let ring = [from];
  for (let i = 0; i < n && ring.length; i++) {
    const nextRing: number[] = [];
    for (const id of ring)
      for (const p of prev[id])
        if (!out.has(p) && p !== from) {
          out.add(p);
          nextRing.push(p);
        }
    ring = nextRing;
  }
  return out;
}

/** Spaces you can reach in both directions, so ranges reach players behind you too. */
export function neighbors(spaces: Space[]): number[][] {
  const out = spaces.map(() => [] as number[]);
  for (const s of spaces) {
    for (const n of s.next) {
      if (!out[s.id].includes(n)) out[s.id].push(n);
      if (!out[n].includes(s.id)) out[n].push(s.id);
    }
  }
  return out;
}

/** Every space within `range` steps of `from`, in BFS order, with its distance. */
export function within(adj: number[][], from: number, range: number): Map<number, number> {
  const seen = new Map<number, number>([[from, 0]]);
  const queue = [from];
  while (queue.length) {
    const id = queue.shift()!;
    const d = seen.get(id)!;
    if (d >= range) continue;
    for (const n of adj[id]) {
      if (!seen.has(n)) {
        seen.set(n, d + 1);
        queue.push(n);
      }
    }
  }
  return seen;
}

/** The `n` spaces ahead of `from` along the main path (first exit at junctions). */
export function pathAhead(spaces: Space[], from: number, n: number): number[] {
  const out: number[] = [];
  let id = from;
  for (let i = 0; i < n; i++) {
    if (!spaces[id].next.length) break;
    id = spaces[id].next[0];
    out.push(id);
  }
  return out;
}

// ------------------------------------------------------------------ meshes

/** A cork round, still trailing fizz, with a brass cap and foil collar. */
export function makeCork(): THREE.Mesh {
  const cork = cachedModel('cork', () => {
    const m = new Model();
    m.add(bevelCylinder(0.24, 0.27, 0.46, 40, 0.05, 3), 0xc98a4e, { at: [0, -0.06, 0], finish: 'earth' });
    m.add(bevelCylinder(0.285, 0.285, 0.14, 40, 0.05, 3), 0xffbf45, { at: [0, 0.22, 0], finish: 'metal' });
    m.add(new THREE.TorusGeometry(0.245, 0.028, 12, 40), 0xf0384f, { at: [0, -0.03, 0], rot: [Math.PI / 2, 0, 0], roughness: 0.25 });
    m.add(new THREE.SphereGeometry(0.09, 24, 16), 0xffe08a, { at: [0, 0.29, 0], scale: [1, 0.5, 1], finish: 'metal' });
    return m;
  });
  cork.add(glowSprite(Palette.yellow, 1.1, 0.7));
  return cork;
}

/** Storm cloud plus a zig-zag bolt that hangs under it (hidden until it strikes). */
export function makeStorm(): THREE.Group & { bolt: THREE.Object3D } {
  const g = new THREE.Group() as THREE.Group & { bolt: THREE.Object3D };
  const cloud = makeCloud(0.9);
  const puff = cloud.children[0] as THREE.Mesh;
  puff.material = (puff.material as THREE.MeshStandardMaterial).clone();
  (puff.material as THREE.MeshStandardMaterial).color.setHex(0x5f5a86);
  g.add(cloud);
  const bolt = new THREE.Group();
  const mat = new THREE.MeshBasicMaterial({ color: new THREE.Color(Palette.yellow).multiplyScalar(4) });
  // Jagged bolt: short segments that kink left and right on the way down.
  const pts = [
    [0, -0.4],
    [0.35, -1.4],
    [-0.25, -2.4],
    [0.3, -3.4],
    [-0.1, -4.6],
  ];
  for (let i = 0; i < pts.length - 1; i++) {
    const a = new THREE.Vector3(pts[i][0], pts[i][1], 0);
    const b = new THREE.Vector3(pts[i + 1][0], pts[i + 1][1], 0);
    const seg = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, a.distanceTo(b), 6), mat);
    seg.position.lerpVectors(a, b, 0.5);
    seg.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
    bolt.add(seg);
  }
  bolt.add(glowSprite(Palette.yellow, 3, 0.9));
  bolt.children[bolt.children.length - 1].position.y = -4.4;
  bolt.visible = false;
  g.add(bolt);
  g.bolt = bolt;
  return g;
}

/** Spring-loaded jaws in the owner's color, sitting on a space. */
export function makeTrap(color: number): THREE.Group {
  const g = new THREE.Group();
  g.add(
    cachedModel(`trap:${color}`, () => {
      const m = new Model();
      const steel = { finish: 'metal', roughness: 0.35 } as const;
      m.add(bevelCylinder(0.5, 0.58, 0.09, 48, 0.03, 3), 0x5c5b70, { ...steel, at: [0, 0.045, 0] });
      m.add(bevelCylinder(0.2, 0.23, 0.05, 40, 0.02, 3), color, { at: [0, 0.115, 0], roughness: 0.2 });
      m.add(new THREE.SphereGeometry(0.07, 24, 16), color, { at: [0, 0.14, 0], scale: [1, 0.6, 1], glow: 1.4 });
      // Two half-ring jaws cranked open, teeth curving inward.
      for (const s of [-1, 1]) {
        const arc = 0.5;
        for (let i = 0; i <= 14; i++) {
          const a = (i / 14) * Math.PI;
          const at = (r: number, lift: number): V3 => [Math.cos(a) * r, 0.1 + Math.sin(a) * lift, s * Math.sin(a) * r * 0.86];
          m.add(new THREE.SphereGeometry(0.05, 14, 10), color, { at: at(arc, 0.13), roughness: 0.25, metalness: 0.4 });
          if (i > 0 && i < 14 && i % 2) m.add(new THREE.ConeGeometry(0.052, 0.21, 16), 0xe8eaf4, { ...steel, at: at(arc * 0.95, 0.3), rot: [-s * Math.sin(a) * 0.35, 0, Math.cos(a) * 0.35] });
        }
        m.add(new THREE.TorusGeometry(0.06, 0.018, 10, 24), 0xffbf45, { at: [s * 0.52, 0.11, 0], rot: [0, Math.PI / 2, 0], finish: 'metal' });
      }
      return m;
    }),
  );
  return g;
}

/** Big rolling stone, chipped and cracked, with a bowling-ball finger grip. */
export function makeBoulder(): THREE.Group {
  const g = new THREE.Group();
  g.add(
    cachedModel('boulder', () => {
      const lump = ripple(ball(0, 0, 0, 0.88), (x, y, z) => Math.sin(x * 5 + y * 3) * Math.sin(z * 4.5 - y * 2) * 0.03 + Math.sin(y * 7 + z * 5) * 0.014);
      const grips = [[-0.2, 0.36], [0.2, 0.36], [0, 0.04]].map(([x, y]) => limb([x, y, 0.6], [x * 1.1, y * 1.1, 1], 0.11));
      const holes = blend(0.01, ...grips);
      return new Model()
        .sculpt(carve(0.05, lump, holes), 0xa58c74, { cell: 0.055, min: [-1, -1, -1], max: [1, 1, 1], finish: 'stone', paint: (c, x, y, z) => void (holes(x, y, z) < 0.03 && c.multiplyScalar(0.22)) })
        .add(new THREE.TorusGeometry(0.885, 0.045, 12, 64), 0xffbf45, { rot: [0, Math.PI / 2, 0], finish: 'metal', roughness: 0.35 });
    }),
  );
  return g;
}

/** Flat shockwave ring for the Quake Drum. */
export function makeShockwave(): THREE.Mesh {
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.8, 1, 48),
    new THREE.MeshBasicMaterial({ color: 0xffc27a, transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false }),
  );
  ring.rotation.x = -Math.PI / 2;
  return ring;
}

/** A little coin stack; taller for bigger piles. */
export function makePile(amount: number): THREE.Group {
  const g = new THREE.Group();
  const n = Math.min(5, 1 + Math.floor(amount / 3));
  for (let i = 0; i < n; i++) {
    const c = makeCoin(0.28);
    c.rotation.x = 0;
    c.position.set(Math.sin(i * 2.4) * 0.08, 0.05 + i * 0.08, Math.cos(i * 2.4) * 0.08);
    g.add(c);
  }
  return g;
}
