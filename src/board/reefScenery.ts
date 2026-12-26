import * as THREE from 'three';
import { crab, glowSprite, seeded } from './decor';
import { ROCKS, PLANTS, Planter, type PlantKind } from './reefCorals';
import { fishGeometry, FISH, jellyfish, mantaRay, octopus, perch, seaTurtle, submarine, type Jelly, type Octopus, type Sub, type Turtle } from './reefCritters';
import { bubbleMaterial } from './reefCurrents';
import { fbm, noise, ReefMaterial, reefInstances, reefMesh, reefTime, smooth, submerge } from './reefKit';
import { anchor, coralCastle, crystalCluster, giantClam, lampPost, reefSign, rockArch, scallopCottage, urchinCottage, ventChimney, whelkCottage, type Clam } from './reefLandmarks';
import { DEEP, deepEdge, groundAt, headroom, idOf, pathAt, SHELF, shelfEdge, TERRACE } from './reefLayout';
import type { Space } from './types';

/*
 * Dresses Bubble Reef: ground, coral gardens, landmarks and wildlife. All of
 * it is cosmetic. Scatter uses fixed seeds and motion is a pure function of
 * the board clock, so online peers see the same reef.
 */

const HAZE = 0x0b4f86;
const [HALF_X, NORTH, SOUTH] = [47, -35, 33];
const CELL = 0.36;

// ------------------------------------------------------------------ ground

function seabed(): THREE.Mesh {
  const nx = Math.round((HALF_X * 2) / CELL);
  const nz = Math.round((SOUTH - NORTH) / CELL);
  const count = (nx + 1) * (nz + 1);
  const pos = new Float32Array(count * 3);
  const col = new Float32Array(count * 3);
  const surf = new Float32Array(count * 4);
  const ripple = new Float32Array(count);
  const dist = new Float32Array(count);
  const at = (i: number, j: number) => j * (nx + 1) + i;
  for (let j = 0; j <= nz; j++) {
    for (let i = 0; i <= nx; i++) {
      const x = -HALF_X + (i / nx) * HALF_X * 2;
      const z = NORTH + (j / nz) * (SOUTH - NORTH);
      const p = pathAt(x, z);
      dist[at(i, j)] = p.d;
      pos.set([x, groundAt(x, z, p), z], at(i, j) * 3);
    }
  }
  const index: number[] = [];
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) index.push(at(i, j), at(i, j + 1), at(i + 1, j), at(i + 1, j), at(i, j + 1), at(i + 1, j + 1));
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setIndex(index);
  geo.computeVertexNormals();
  const nor = geo.getAttribute('normal');

  const c = new THREE.Color();
  const hue = (h: number) => new THREE.Color(h);
  const [gold, rose, dusk] = [hue(0xe0a75c), hue(0xd3947c), hue(0x6d6da8)];
  const [trailGold, trailRose, trailDusk] = [hue(0xffe3ac), hue(0xffd9c0), hue(0xb9c4f4)];
  const [rock, crust, algae] = [hue(0x5c4f86), hue(0xc23f7c), hue(0x1f9584)];
  const trail = new THREE.Color();
  for (let i = 0; i < count; i++) {
    const [x, y, z] = [pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]];
    const d = dist[i] + noise(x * 1.6, z * 1.6) * 0.16;
    const up = smooth(TERRACE + 1.2, SHELF - 0.8, y);
    const low = smooth(TERRACE - 1, DEEP + 1, y);
    c.copy(rose).lerp(gold, up).lerp(dusk, low).multiplyScalar(0.92 + fbm(x * 0.35, z * 0.35, 2) * 0.2);
    const steep = 1 - smooth(0.62, 0.86, nor.getY(i));
    const wall = Math.max(steep, smooth(30, 35, Math.abs(x)), smooth(-20, -23.5, z)) * smooth(1.5, 2.2, d);
    if (wall > 0) {
      const p = fbm(x * 0.7, y * 0.7, z * 0.7);
      const stone = rock.clone().lerp(crust, 0.3 * smooth(0.05, 0.4, p)).lerp(algae, 0.3 * smooth(0.05, 0.4, -p));
      c.lerp(stone.multiplyScalar(0.8 + noise(x * 2, y * 2, z * 2) * 0.2), wall);
    }
    // Crushed-shell trail with a damp edge.
    trail.copy(trailRose).lerp(trailGold, up).lerp(trailDusk, low);
    c.multiplyScalar(1 - 0.3 * smooth(2.1, 1.6, d) * smooth(1.2, 1.5, d));
    c.lerp(trail, smooth(1.48, 1.3, d));
    c.toArray(col, i * 3);
    // 6 is the layer of the 'earth' finish.
    surf.set([6, 0.92, 0, 0], i * 4);
    ripple[i] = smooth(1.5, 2.6, d) * (1 - steep);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.setAttribute('surf', new THREE.BufferAttribute(surf, 4));
  geo.setAttribute('ripple', new THREE.BufferAttribute(ripple, 1));
  return reefMesh(geo, new ReefMaterial({ kind: 'sand' }));
}

// ------------------------------------------------------------------ gardens

/** Where buildings and big props stand: x, z, radius to keep clear. */
const CASTLE = { x: 9.6, z: 3.4, size: 0.86 };
const CLAM = { x: -5.2, z: 10.2 };
const OCTO = { x: 1.2, z: 2.6 };
const COTTAGES: { x: number; z: number; ry: number; make: () => THREE.Object3D }[] = [
  { x: -21.6, z: -16.2, ry: 0.35, make: () => whelkCottage(0xff9a6a, 0xd8366c) },
  { x: -14.6, z: -16.6, ry: 0.1, make: () => urchinCottage(0x7a45d8, 0xffc9f0) },
  { x: -6, z: -16.2, ry: 0.15, make: () => scallopCottage(0xffd9a8, 0xe8374f) },
  { x: 1.3, z: -17, ry: -0.05, make: () => whelkCottage(0x4fc3e8, 0x2450c8) },
  { x: 8.6, z: -15.4, ry: -0.15, make: () => urchinCottage(0xf0752e, 0xffe9a8) },
  { x: 16.6, z: -17, ry: -0.2, make: () => scallopCottage(0xf6c4d8, 0x1fa99a) },
];
const VENTS: [x: number, z: number, h: number, seed: number][] = [
  [-18.2, 10.4, 3.4, 1],
  [-15.4, 9.4, 2.3, 2],
  [16.6, 8.6, 2.8, 3],
  [28.6, 14.6, 3.2, 4],
];
const LAMPS: [number, number, number][] = [
  [-24.6, -11.8, 0], [-11.9, -14.9, 0], [-1, -14.9, 0], [12.6, -14.8, 3.14], [22.6, -15, 3.14], [-5.2, -2.4, 0], [-11.4, 4.9, 3.14], [21.8, 1.6, 3.14], [6.2, 8.6, 0], [13.3, 8.4, 3.14],
];
const KEEP_CLEAR: [number, number, number][] = [
  [CASTLE.x, CASTLE.z, 4.4], [CLAM.x, CLAM.z, 3.4], [OCTO.x, OCTO.z, 1.8], [-9, -3.6, 3],
  ...COTTAGES.map((c): [number, number, number] => [c.x, c.z, 2.4]),
  ...COTTAGES.map((c): [number, number, number] => [c.x, c.z + 2.4, 1.3]),
  ...VENTS.map(([x, z]): [number, number, number] => [x, z, 2]),
  ...LAMPS.map(([x, z]): [number, number, number] => [x, z, 0.8]),
];

const PALETTE = {
  shelf: [0xff5a4a, 0xff8a1f, 0xffbe2e, 0xf23d86, 0xff6fa0, 0xf5f0dc],
  terrace: [0xa445f0, 0xf0398c, 0x1fb8c4, 0x3f74f5, 0xff7a2f, 0x9ad032],
  deep: [0x2f62f5, 0x7a3cf0, 0x14c2c8, 0xd42f9a, 0x4a8cff, 0xb8f05a],
};
const GROWS: Record<keyof typeof PALETTE, PlantKind[]> = {
  shelf: ['staghorn', 'table', 'brain', 'staghorn', 'lettuce', 'anemone', 'fingers', 'fan', 'barrel'],
  terrace: ['pipes', 'leather', 'fingers', 'whips', 'brain', 'staghorn', 'barrel', 'lettuce', 'anemone', 'fan'],
  deep: ['fan', 'whips', 'pipes', 'anemone', 'fingers', 'leather', 'staghorn'],
};

interface Seat {
  y: number;
  up: THREE.Vector3;
}

class Gardener {
  readonly planter = new Planter();
  private rand = seeded(4711);
  private rocks: { x: number; y: number; z: number; s: number; ry: number; shape: number }[] = [];
  private taken: [number, number, number][] = [];

  /** Ground or rock top at (x, z), and which way it faces. */
  private seat(x: number, z: number): Seat {
    const e = 0.25;
    const y = groundAt(x, z);
    const up = new THREE.Vector3(groundAt(x - e, z) - groundAt(x + e, z), 2 * e, groundAt(x, z - e) - groundAt(x, z + e)).normalize();
    let best: Seat = { y, up };
    for (const r of this.rocks) {
      const [dx, dz] = [(x - r.x) / r.s, (z - r.z) / r.s];
      if (dx * dx + dz * dz > 2.2) continue;
      const [c, s] = [Math.cos(r.ry), Math.sin(r.ry)];
      const [lx, lz] = [dx * c - dz * s, dx * s + dz * c];
      const sdf = ROCKS[r.shape];
      for (let ly = 1.9; ly > 0; ly -= 0.06) {
        if (sdf(lx, ly, lz) > 0) continue;
        const top = r.y + ly * r.s;
        if (top < best.y) break;
        const h = 0.05;
        const [gx, gy, gz] = [sdf(lx + h, ly, lz) - sdf(lx - h, ly, lz), sdf(lx, ly + h, lz) - sdf(lx, ly - h, lz), sdf(lx, ly, lz + h) - sdf(lx, ly, lz - h)];
        best = { y: top, up: new THREE.Vector3(gx * c + gz * s, gy, -gx * s + gz * c).normalize() };
        break;
      }
    }
    return best;
  }

  private free(x: number, z: number, r: number, spacing = 1): boolean {
    if (pathAt(x, z).d < r + 1.35) return false;
    if (KEEP_CLEAR.some(([cx, cz, cr]) => (cx - x) ** 2 + (cz - z) ** 2 < (cr + r * 0.6) ** 2)) return false;
    return spacing === 0 || this.taken.every(([cx, cz, cr]) => (cx - x) ** 2 + (cz - z) ** 2 > ((cr + r) * spacing) ** 2);
  }

  /** Beds a rock in the ground, or into a cliff face at height `on`. */
  private rock(x: number, z: number, s: number, on?: number): boolean {
    const shape = Math.floor(this.rand() * ROCKS.length);
    const spec = PLANTS[`rock${shape as 0 | 1 | 2 | 3}`];
    const y = on ?? Math.min(groundAt(x, z), groundAt(x, z + s * 0.6), groundAt(x, z - s * 0.4)) - 0.12 * s;
    if (!this.free(x, z, s * 0.95, 0) || this.rocks.some((r) => (r.x - x) ** 2 + (r.z - z) ** 2 + (r.y - y) ** 2 < ((r.s + s) * (on === undefined ? 0.75 : 0.52)) ** 2)) return false;
    if (headroom(x, z, y, s) < spec.height * s) return false;
    const ry = this.rand() * Math.PI * 2;
    this.rocks.push({ x, y, z, s, ry, shape });
    this.planter.add(`rock${shape as 0 | 1 | 2 | 3}`, { x, y, z, s, ry });
    return true;
  }

  private plant(kind: PlantKind, x: number, z: number, s: number, color: number, spacing = 0.72): boolean {
    const spec = PLANTS[kind];
    if (!this.free(x, z, spec.radius * s * 0.8, spacing)) return false;
    const seat = this.seat(x, z);
    const room = headroom(x, z, seat.y, spec.radius * s) / (spec.height * s);
    if (room < 0.6) return false;
    const k = Math.min(1, room);
    const lean = new THREE.Vector3(0, 1, 0).lerp(seat.up, 0.65).normalize();
    this.planter.add(kind, { x, y: seat.y - 0.05 * s, z, s: s * k, ry: kind === 'fan' ? (this.rand() - 0.5) * 0.9 : this.rand() * Math.PI * 2, color, up: lean });
    if (spacing > 0) this.taken.push([x, z, spec.radius * s * k]);
    return true;
  }

  grow(): void {
    const r = this.rand;
    const pick = <T>(a: readonly T[]) => a[Math.floor(r() * a.length)];
    const zone = (x: number, z: number): keyof typeof PALETTE => (z < shelfEdge(x) ? 'shelf' : z < deepEdge(x) ? 'terrace' : 'deep');

    // Rock first: staggered courses up each cliff, the rim, then islands on the flats.
    for (const edge of [shelfEdge, deepEdge]) {
      for (let x = -33; x < 33; x += 1.25) {
        // Boulders bedded into the face at three heights.
        const [low, high] = edge === shelfEdge ? [TERRACE, SHELF] : [DEEP, TERRACE];
        for (const [k, out] of [[0.12, 0.95], [0.42, 0.35], [0.72, -0.15]]) {
          const jx = x + (k === 0.42 ? 0.6 : 0) + (r() - 0.5) * 0.5;
          this.rock(jx, edge(jx) + out + (r() - 0.5) * 0.4, 0.95 + r() * 0.55, low + (high - low) * k - 0.7);
        }
        this.rock(x + r() * 0.6, edge(x) + 1.7 + r() * 0.8, 0.6 + r() * 0.6);
        this.rock(x + r() * 0.6, edge(x) - 0.5 - r() * 0.5, 0.45 + r() * 0.45);
      }
    }
    for (let i = 0; i < 70; i++) {
      const a = Math.PI * (0.93 + (i / 69) * 1.14);
      const k = 1 + r() * 0.35;
      this.rock(Math.cos(a) * 31 * k, -1 + Math.sin(a) * 20.5 * k + 1.5, 1.8 + r() * 1.7);
    }
    for (let i = 0; i < 260; i++) this.rock((r() * 2 - 1) * 31, -19 + r() * 40, 0.4 + r() * r() * 1.3);

    // Corals crowd where the rocks are and thin out over open sand.
    for (let i = 0; i < 2600 && this.taken.length < 360; i++) {
      const near = i % 3 !== 0;
      let x = (r() * 2 - 1) * 32;
      let z = -22 + r() * 43;
      if (near) {
        const k = pick(this.rocks);
        const a = r() * Math.PI * 2;
        const d = r() * 1.5 * k.s;
        [x, z] = [k.x + Math.cos(a) * d, k.z + Math.sin(a) * d];
      } else if (noise(x * 0.16 + 3, z * 0.16) < 0.12) continue;
      if (Math.abs(x) > 40 || z < -29 || z > 22) continue;
      const area = zone(x, z);
      // Neighbors share a color family, so each garden has its own look.
      const colors = PALETTE[area];
      const family = Math.floor((noise(x * 0.12 + 20, z * 0.12) * 0.5 + 0.5) * colors.length + r() * 1.6);
      this.plant(pick(GROWS[area]), x, z, 0.55 + r() * r() * 0.95 + smooth(26, 36, Math.abs(x)) * 0.6, colors[family % colors.length]);
    }

    // Kelp stands: west and east flanks, behind the village, and tufts in the deep.
    const stand = (cx: number, cz: number, rx: number, rz: number, n: number, s: number) => {
      for (let i = 0; i < n; i++) {
        const a = r() * Math.PI * 2;
        const d = Math.sqrt(r());
        this.plant('kelp', cx + Math.cos(a) * rx * d, cz + Math.sin(a) * rz * d, s * (0.7 + r() * 0.5), pick([0xffffff, 0xe8ffd0, 0xd8f0b0]), 0.35);
      }
    };
    stand(-29.5, 1, 4, 8, 44, 1.1);
    stand(30.5, -1, 3, 8, 26, 1);
    stand(-10.5, -19.4, 2.4, 1.6, 9, 0.9);
    stand(12.6, -19.2, 2, 1.6, 8, 0.95);
    stand(-24.5, -19, 3, 2, 10, 1);
    stand(23.5, -19, 3.5, 2.4, 12, 1);
    stand(-18, 7.5, 3.5, 2, 12, 0.6);
    stand(-29, 14, 3, 5, 16, 1.1);

    // Meadows of eelgrass.
    for (let i = 0; i < 2600; i++) {
      const x = (r() * 2 - 1) * 31;
      const z = -20 + r() * 41;
      if (noise(x * 0.22 + 50, z * 0.22) < 0.18 || pathAt(x, z).d < 1.75) continue;
      this.plant('eelgrass', x, z, 0.6 + r() * 0.6, pick(zone(x, z) === 'deep' ? [0x2fa890, 0x3f8fc0] : [0x5fc24a, 0x8fcf3a, 0x3fae5a]), 0);
    }

    // Beachcombing.
    const bits: [PlantKind, number, number[]][] = [
      ['starfish', 46, [0xff5a2f, 0xffb52e, 0xe0398c, 0x7a4df0]],
      ['scallop', 40, [0xffb7a0, 0xfff0d8, 0xe88fc0]],
      ['whelk', 34, [0xffd9a8, 0xf0a070, 0xd8c4f0]],
      ['urchin', 16, [0xffffff, 0xff8fb0, 0xa0c0ff]],
    ];
    for (const [kind, n, colors] of bits) for (let i = 0, tries = 0; i < n && tries < n * 12; tries++) if (this.plant(kind, (r() * 2 - 1) * 28, -18 + r() * 37, 0.8 + r() * 0.6, pick(colors), 0.5)) i++;
  }

  /** Stones and shells lining both sides of the trail. */
  edging(spaces: Space[]): void {
    const r = this.rand;
    const tones = [0xf5e6d0, 0xd8a8b8, 0xb8a8d8, 0xffcfa0, 0x9fd0d0];
    for (const s of spaces) {
      for (const id of s.next) {
        const b = spaces[id].pos;
        const [dx, dz] = [b.x - s.pos.x, b.z - s.pos.z];
        const len = Math.hypot(dx, dz);
        for (let t = 0; t < len; t += 0.5) {
          for (const side of [-1, 1]) {
            const off = side * (1.5 + r() * 0.14);
            const x = s.pos.x + (dx * t - dz * off) / len;
            const z = s.pos.z + (dz * t + dx * off) / len;
            if (pathAt(x, z).d < 1.42) continue;
            const size = 0.09 + r() * r() * 0.16;
            this.planter.add('pebble', { x, y: groundAt(x, z) + size * 0.2, z, s: size, ry: r() * 6, color: tones[Math.floor(r() * tones.length)] });
          }
        }
      }
    }
  }
}

// ------------------------------------------------------------------ wildlife

interface School {
  c: [number, number, number];
  rx: number;
  rz: number;
  speed: number;
  look: number;
  count: number;
}

// Each loop clears the houses, castle and rocks below it (kelp they may weave through).
const SCHOOLS: School[] = [
  { c: [-8, 10.8, -17.5], rx: 9, rz: 1.6, speed: 0.22, look: 0, count: 14 },
  { c: [13, 9.8, -13.5], rx: 8, rz: 1.8, speed: -0.24, look: 2, count: 13 },
  { c: [-28, 3.5, 2], rx: 3.5, rz: 6, speed: 0.3, look: 1, count: 14 },
  { c: [28.8, 3, 0], rx: 2.4, rz: 6, speed: -0.3, look: 3, count: 12 },
  { c: [9.6, 1, 7.2], rx: 6, rz: 1.5, speed: 0.4, look: 0, count: 10 },
  { c: [-15, -2.4, 12.4], rx: 7, rz: 1, speed: 0.26, look: 3, count: 12 },
];

interface Bubble {
  x: number;
  z: number;
  y0: number;
  rise: number;
  rate: number;
  off: number;
  size: number;
}

/** Everything on the reef that moves by itself. */
export class ReefLife {
  /** 0 shut, 1 wide open; the board's rules decide. */
  clamOpen = 1;
  private clamK = 1;
  private clam: Clam;
  private octo: Octopus;
  private turtle: Turtle;
  private manta: THREE.Mesh;
  private sub: Sub;
  private jellies: (Jelly & { base: THREE.Vector3; phase: number })[] = [];
  private crabs: { obj: THREE.Object3D; x: number; z: number; phase: number }[] = [];
  private fish: { mesh: THREE.InstancedMesh; school: School; off: [number, number, number, number][] }[] = [];
  private bubbles: THREE.InstancedMesh;
  private bubbleData: Bubble[] = [];
  private plumes: { s: THREE.Sprite; x: number; y: number; z: number; off: number }[] = [];
  private rays: THREE.ShaderMaterial;
  private sun: THREE.DirectionalLight | undefined;
  private wet = false;
  private last = 0;

  constructor(private readonly scene: THREE.Scene) {
    scene.traverse((o) => o instanceof THREE.DirectionalLight && (this.sun = o));
    this.survey(true);
    const rand = seeded(99);
    const add = <T extends THREE.Object3D>(o: T, x = 0, y = 0, z = 0, ry = 0, s = 1): T => {
      o.position.set(x, y, z);
      o.rotation.y = ry;
      o.scale.setScalar(s);
      scene.add(o);
      return o;
    };

    this.clam = giantClam();
    add(this.clam.group, CLAM.x, DEEP - 0.25, CLAM.z, 0.05);
    this.octo = octopus();
    add(perch(), OCTO.x, groundAt(OCTO.x, OCTO.z) + 0.25, OCTO.z);
    add(this.octo.group, OCTO.x, groundAt(OCTO.x, OCTO.z) + 0.65, OCTO.z, -Math.PI / 2 + 0.6);
    this.octo.group.children[0].rotation.y = Math.PI / 2 - 0.6 - 0.5;
    this.turtle = seaTurtle();
    add(this.turtle.group, 0, 0, 0, 0, 1.5);
    this.manta = add(mantaRay());
    this.sub = submarine();
    add(this.sub.group, 0, 0, 0, 0, 0.95);

    const glowing = [0xff7ad0, 0x9a7aff, 0x5ad8ff, 0xffa06a, 0xff7ad0, 0x5ad8ff, 0x9a7aff];
    ([[-20.5, -2.6, 10.2], [-11.4, -2.9, 9.4], [-1.2, -2.7, 9.6], [4.9, -1.6, 6.6], [14.6, -1.2, 5.4], [23.6, -2.4, 9.2], [28.5, -1.5, 9]] as const).forEach(([x, y, z], i) => {
      const j = jellyfish(glowing[i], i);
      add(j.group, x, y, z, i, 0.8 + (i % 3) * 0.18);
      this.jellies.push({ ...j, base: new THREE.Vector3(x, y, z), phase: i * 1.7 });
    });
    for (const [x, z] of [[-7.6, -13.4], [11.4, -14], [-18, -3.4], [15.6, 0.4], [-10, 18.4], [5.8, 17.6]]) {
      const c = add(crab(rand() < 0.5 ? 0xf0442e : 0xff8a1f), x, 0, z, 0, 1.25);
      this.crabs.push({ obj: c, x, z, phase: rand() * 6 });
    }

    const swim = FISH.map((f) => fishGeometry(f));
    for (const school of SCHOOLS) {
      const mesh = reefInstances(swim[school.look], new ReefMaterial({ kind: 'swim', move: [0.9, 0.12] }), school.count);
      mesh.frustumCulled = false;
      scene.add(mesh);
      this.fish.push({ mesh, school, off: Array.from({ length: school.count }, (_, i) => [i * 0.13 + rand() * 0.1, (rand() - 0.5) * 1.6, (rand() - 0.5) * 1.5, 1.1 + rand() * 0.5]) });
    }

    const column = (x: number, z: number, y0: number, rise: number, n: number, size: number, spread: number) => {
      for (let i = 0; i < n; i++) this.bubbleData.push({ x: x + (rand() - 0.5) * spread, z: z + (rand() - 0.5) * spread, y0, rise, rate: (2.4 + rand()) / rise, off: rand(), size: size * (0.5 + rand() * 0.9) });
    };
    for (const [x, z, h] of VENTS) column(x, z, groundAt(x, z) + h, 13, 16, 0.15, 0.5);
    for (const c of COTTAGES) column(c.x - 0.8, c.z - 0.5, SHELF + 2.8, 8, 5, 0.12, 0.3);
    column(CLAM.x, CLAM.z + 1, DEEP + 1.8, 10, 8, 0.12, 2.4);
    column(OCTO.x, OCTO.z + 0.4, 2, 7, 4, 0.09, 0.3);
    for (let i = 0; i < 70; i++) {
      const [x, z] = [(rand() * 2 - 1) * 30, -20 + rand() * 38];
      column(x, z, groundAt(x, z), 11, 1, 0.1, 0);
    }
    this.bubbles = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 14, 10), bubbleMaterial(), this.bubbleData.length);
    this.bubbles.frustumCulled = false;
    scene.add(this.bubbles);

    for (const [x, z, h] of VENTS) {
      for (let i = 0; i < 6; i++) {
        const s = glowSprite(0xff8a4a, 1, 0.2);
        s.material.blending = THREE.NormalBlending;
        scene.add(s);
        this.plumes.push({ s, x: x + Math.sin(h * 0.8) * 0.1, y: groundAt(x, z) + h, z, off: i / 6 });
      }
      add(glowSprite(0xff7a2a, 3.2, 0.45), x, groundAt(x, z) + h + 0.1, z);
    }
    this.rays = sunRays(scene);
    marineSnow(scene);
  }

  /** Spreads sharp shadows over the play area, or thinner ones over the whole board for wide shots. */
  survey(wide: boolean): void {
    if (!this.sun) return;
    const r = wide ? 28 : 17;
    Object.assign(this.sun.shadow.camera, { left: -r, right: r, top: r, bottom: -r, near: -30, far: 70 });
    this.sun.shadow.camera.updateProjectionMatrix();
  }

  update(t: number): void {
    // Tiles and players join the scene after the scenery is built.
    if (!this.wet) {
      this.wet = true;
      submerge(this.scene);
    }
    const dt = Math.min(0.1, Math.max(0, t - this.last));
    this.last = t;
    reefTime.value = t;
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const e = new THREE.Euler();
    const p = new THREE.Vector3();
    const s = new THREE.Vector3();

    this.bubbleData.forEach((b, i) => {
      const k = (t * b.rate + b.off) % 1;
      const size = b.size * (0.6 + k * 0.7) * Math.min(1, k * 12, (1 - k) * 8) + 0.0005;
      m.compose(p.set(b.x + Math.sin(t * 2.2 + b.off * 40 + k * 8) * 0.2, b.y0 + k * b.rise, b.z + Math.cos(t * 1.7 + b.off * 30) * 0.15), q.identity(), s.set(size, size * 0.86, size));
      this.bubbles.setMatrixAt(i, m);
    });
    this.bubbles.instanceMatrix.needsUpdate = true;

    for (const { mesh, school, off } of this.fish) {
      const dir = Math.sign(school.speed);
      off.forEach(([lag, out, high, size], i) => {
        const a = t * school.speed - lag * dir * (6 / school.rx);
        const [rx, rz] = [school.rx + out * 0.6, school.rz + out * 0.5];
        e.set(Math.sin(t * 0.9 + i) * 0.1, Math.atan2(-Math.sin(a) * rx * dir, Math.cos(a) * rz * dir), 0);
        m.compose(p.set(school.c[0] + Math.cos(a) * rx, school.c[1] + high + Math.sin(t * 1.1 + i) * 0.2, school.c[2] + Math.sin(a) * rz), q.setFromEuler(e), s.setScalar(size));
        mesh.setMatrixAt(i, m);
      });
      mesh.instanceMatrix.needsUpdate = true;
    }

    // The clam swings with the tide, breathing a little while open.
    this.clamK += Math.sign(this.clamOpen - this.clamK) * Math.min(Math.abs(this.clamOpen - this.clamK), dt * (this.clamOpen ? 0.7 : 2.5));
    const open = smooth(0, 1, this.clamK);
    this.clam.lid.rotation.x = -open * (0.85 + Math.sin(t * 0.9) * 0.05) - 0.02;
    this.clam.pearl.visible = open > 0.05;
    this.clam.pearl.position.y = 1.35 + open * 0.75 + Math.sin(t * 1.4) * 0.05 * open;
    this.clam.pearl.scale.setScalar(0.7 + 0.3 * open);
    this.clam.glow.material.opacity = open * (0.4 + Math.sin(t * 2) * 0.08);

    this.octo.update(t);

    for (const j of this.jellies) {
      const beat = Math.sin(t * 2.1 + j.phase);
      j.group.position.set(j.base.x + Math.sin(t * 0.3 + j.phase) * 0.8, j.base.y + Math.sin(t * 0.6 + j.phase) * 0.6 + Math.max(0, beat) * 0.2, j.base.z + Math.cos(t * 0.25 + j.phase) * 0.6);
      j.group.rotation.set(Math.sin(t * 0.5 + j.phase) * 0.12, 0, Math.cos(t * 0.4 + j.phase) * 0.12);
      j.bell.scale.set(1 + beat * 0.09, 1 - beat * 0.13, 1 + beat * 0.09);
    }

    let a = t * 0.14;
    this.manta.position.set(Math.cos(a) * 25, 9.5 + Math.sin(t * 0.5) * 0.6, -21 + Math.sin(a) * 3);
    this.manta.rotation.set(0, Math.atan2(-Math.sin(a) * 25, Math.cos(a) * 3), 0);
    this.manta.rotateZ(Math.sin(a) * 0.2);

    a = 1.6 - t * 0.16;
    this.sub.group.position.set(18.6 + Math.cos(a) * 3.2, -1.2 + Math.sin(t * 0.6) * 0.3, 5.6 + Math.sin(a) * 1.7);
    this.sub.group.rotation.set(Math.sin(t * 0.6) * 0.05, Math.atan2(Math.sin(a) * 3.2, -Math.cos(a) * 1.7), 0);
    this.sub.prop.rotation.z = t * 8;
    this.sub.lamp.material.opacity = 0.5 + Math.sin(t * 3) * 0.06;

    a = t * 0.17 + 2;
    this.turtle.group.position.set(-27.4 + Math.cos(a) * 2.6, 6.8 + Math.sin(t * 0.9) * 0.4, -10 + Math.sin(a) * 4.6);
    this.turtle.group.rotation.set(Math.sin(t * 0.9 + 1) * 0.08, Math.atan2(-Math.sin(a) * 2.6, Math.cos(a) * 4.6), 0.12);
    for (const f of this.turtle.flippers) {
      const { side, front } = f.userData as { side: number; front: boolean };
      f.rotation.set(front ? Math.cos(t * 1.8) * 0.35 : 0, 0, side * Math.sin(t * 1.8 + (front ? 0 : 1.5)) * (front ? 0.55 : 0.2));
    }

    for (const c of this.crabs) {
      const w = Math.sin(t * 0.7 + c.phase);
      const x = c.x + Math.sign(w) * Math.min(1, Math.abs(w) * 1.6) * 0.9;
      c.obj.position.set(x, groundAt(x, c.z) + Math.abs(Math.sin(t * 12 + c.phase)) * 0.03, c.z);
    }

    for (const pl of this.plumes) {
      const k = (t * 0.22 + pl.off) % 1;
      pl.s.position.set(pl.x + Math.sin(t * 0.8 + k * 4) * k * 0.7 + k * 0.8, pl.y + k * 4.5, pl.z);
      pl.s.scale.setScalar(0.7 + k * 2.6);
      pl.s.material.opacity = 0.34 * Math.min(1, k * 6) * (1 - k);
      pl.s.material.color.setHSL(0.05 + k * 0.03, 0.7 - k * 0.45, 0.55 - k * 0.2);
    }
    this.rays.uniforms.time.value = t;
  }
}

/** Slanting shafts of sunlight; the board camera never turns, so flat sheets facing it do. */
function sunRays(scene: THREE.Scene): THREE.ShaderMaterial {
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    uniforms: { time: { value: 0 } },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying float vSeed;
      void main() {
        vUv = uv;
        vSeed = modelMatrix[3].x * 0.37;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      varying vec2 vUv;
      varying float vSeed;
      uniform float time;
      void main() {
        float x = vUv.x * 9.0 + vSeed;
        float beam = 0.5 + 0.5 * sin(x * 1.7 + time * 0.23) * sin(x * 0.9 - time * 0.17 + 2.0);
        beam *= 0.6 + 0.4 * sin(x * 4.1 - time * 0.4);
        float fade = smoothstep(0.0, 0.55, vUv.y) * smoothstep(1.0, 0.8, vUv.y) * smoothstep(0.0, 0.25, vUv.x) * smoothstep(1.0, 0.75, vUv.x);
        gl_FragColor = vec4(vec3(0.62, 0.93, 1.0) * max(beam, 0.0) * fade * 0.13, 1.0);
      }`,
  });
  const view = new THREE.Vector3(0, 16, 14).normalize();
  const up = new THREE.Vector3(8, 14, 6).normalize();
  up.addScaledVector(view, -up.dot(view)).normalize();
  const right = new THREE.Vector3().crossVectors(up, view);
  const basis = new THREE.Matrix4().makeBasis(right, up, view);
  const geo = new THREE.PlaneGeometry(13, 34);
  for (const [x, y, z] of [[-18, 8, -8], [-4, 7, -2], [12, 8, -8], [24, 5, 0], [-12, 1.5, 11], [6, 1.5, 12]]) {
    const m = new THREE.Mesh(geo, mat);
    m.quaternion.setFromRotationMatrix(basis);
    m.position.set(x, y, z);
    m.renderOrder = 4;
    scene.add(m);
  }
  return mat;
}

/** Specks of plankton hanging in the water. */
function marineSnow(scene: THREE.Scene): void {
  const rand = seeded(5);
  const n = 700;
  const pos = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) pos.set([(rand() * 2 - 1) * 32, -6 + rand() * 17, -24 + rand() * 46], i * 3);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { reefTime },
    vertexShader: /* glsl */ `
      uniform float reefTime;
      varying float vA;
      void main() {
        vec3 p = position;
        float s = fract(position.x * 7.31 + position.z * 3.17);
        p.x += sin(reefTime * 0.3 + s * 40.0) * 0.8;
        p.y = -6.0 + mod(position.y + 6.0 - reefTime * (0.12 + s * 0.15), 17.0);
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        vA = (0.25 + 0.4 * s) * smoothstep(2.0, 8.0, -mv.z);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = (0.03 + s * 0.04) * projectionMatrix[1][1] * 540.0 / -mv.z;
      }`,
    fragmentShader: /* glsl */ `
      varying float vA;
      void main() {
        float d = length(gl_PointCoord - 0.5);
        gl_FragColor = vec4(0.8, 0.96, 1.0, vA * smoothstep(0.5, 0.1, d));
      }`,
  });
  const dust = new THREE.Points(geo, mat);
  dust.frustumCulled = false;
  scene.add(dust);
}

// ------------------------------------------------------------------ all together

export function buildReef(scene: THREE.Scene, spaces: Space[]): ReefLife {
  // Sunlight filtered by the sea. The board has already put its lights and sky in.
  scene.traverse((o) => {
    if (o instanceof THREE.HemisphereLight) {
      o.color.set(0x8fe4ff);
      o.groundColor.set(0x4a4fb8);
      o.intensity = 0.75;
    } else if (o instanceof THREE.DirectionalLight) {
      o.color.set(0xfff3dc);
      o.intensity = 2.9;
    }
  });
  scene.fog = new THREE.Fog(HAZE, 26, 125);

  scene.add(seabed());
  const gardener = new Gardener();
  gardener.grow();
  gardener.edging(spaces);
  scene.add(gardener.planter.build());

  const put = (o: THREE.Object3D, x: number, z: number, ry = 0, s = 1, sink = 0.1, y = groundAt(x, z)) => {
    o.position.set(x, y - sink, z);
    o.rotation.y = ry;
    o.scale.setScalar(s);
    scene.add(o);
  };
  put(coralCastle(), CASTLE.x, CASTLE.z, 0, CASTLE.size, 0.1, DEEP);
  for (const c of COTTAGES) put(c.make(), c.x, c.z, c.ry, 1.12, -0.12);
  for (const [x, z, h, seed] of VENTS) put(ventChimney(h, seed), x, z, seed);
  for (const [x, z, ry] of LAMPS) put(lampPost(), x, z, ry, 1.1);
  put(reefSign(), -9, -3.6, 0.12, 0.92);
  put(anchor(), 24.6, -13.9, 0.5, 1.1, 0.35);
  // Rock gateways over the two climbs.
  for (const [a, b, seed] of [['e1', 'e2', 1], ['p2', 'p3', 2]] as const) gateway(scene, spaces, a, b, seed);
  ([[4.6, 5.4, 0x35e0ff, 1], [14.7, 4.6, 0xb06bff, 2], [-9.4, 9.2, 0x35e0ff, 3], [-0.6, 9.4, 0xff6bd0, 4], [21.4, 8.6, 0xb06bff, 5], [-24.8, 11, 0x35e0ff, 6], [12, 7.6, 0x35e0ff, 7], [7, 7.2, 0xff6bd0, 8]] as const).forEach(([x, z, color, seed]) => {
    put(crystalCluster(color, seed), x, z, seed, 1.1);
    const g = glowSprite(color, 3.6, 0.32);
    g.position.set(x, groundAt(x, z) + 0.7, z);
    scene.add(g);
  });
  return new ReefLife(scene);
}

function gateway(scene: THREE.Scene, spaces: Space[], from: string, to: string, seed: number): void {
  const [a, b] = [spaces[idOf[from]].pos, spaces[idOf[to]].pos];
  const arch = rockArch(3.3, 3.2, seed);
  arch.position.lerpVectors(a, b, 0.5).y -= 0.5;
  arch.rotation.y = Math.atan2(b.x - a.x, b.z - a.z);
  scene.add(arch);
}
