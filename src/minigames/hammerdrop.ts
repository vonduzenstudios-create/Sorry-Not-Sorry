import * as THREE from 'three';
import { hammerTheme } from '../audio/songs/towerThemes';
import { cachedModel, Model } from '../render/model';
import { Palette } from '../render/palette';
import { bevelBox, bevelCylinder } from '../render/refine';
import { block, blend, carve, limb, ripple, type V3 } from '../render/sculpt';
import { mixedSurface } from '../render/toon';
import { face, moveAnim, separate, stick } from './common';
import { bead, boulder, Bursts, clothBanner, copies, fbm2, flame, inWind, lamp, landscape, leafTree, motes, noise2, type Placement, ropeGeometry, scatterRing, sceneryClock, setMood, smooth, softSpot, strut, tint, waterSheet, weather } from './scenery';
import { Minigame, type MinigameDef, type MinigamePlayer } from './types';

const GRID = 7;
const TILE = 1.5;
const HALF = (GRID * TILE) / 2;
/** Hammer handle length: the head swings down on an arc this far from the hinge. */
const ARM = 5.2;
const HEAD_R = TILE / 2;
const RUN_SPEED = 4.2;
const STEP_REPEAT = 0.13;
const SLAM = 0.1;
const RECOVER = 0.32;
const RAISED = -1.15;
/** Wind-up time shrinks from this to WINDUP_MIN as the clock runs. */
const WINDUP_MAX = 0.85;
const WINDUP_MIN = 0.5;
/** How much of a runner can poke into a struck tile and still get squashed. */
const HIT_MARGIN = 0.22;

type Phase = 'ready' | 'windup' | 'slam' | 'recover';

interface Strike {
  col: number;
  row: number;
  /** Lengthwise along X (a row of tiles) or along Z (a column). */
  across: boolean;
}

const STONE = 0xb8a68e;
const BRASS = { metalness: 0.75, roughness: 0.25, glow: 0.05 } as const;
/** Sea level, far below the ramparts. */
const SEA_Y = -15;
/** Outer face of the wall round the courtyard. */
const WALL = HALF + 1.5;

const tileX = (col: number) => -HALF + TILE / 2 + col * TILE;
const tileZ = (row: number) => -HALF + TILE / 2 + row * TILE;
const clampCell = (n: number) => THREE.MathUtils.clamp(n, 0, GRID - 1);

/** Tiles a strike covers: the aimed tile and one either side along the head. */
function cells(s: Strike): [number, number][] {
  const out: [number, number][] = [];
  for (let k = -1; k <= 1; k++) {
    const c = s.across ? s.col + k : s.col;
    const r = s.across ? s.row : s.row + k;
    if (c >= 0 && c < GRID && r >= 0 && r < GRID) out.push([c, r]);
  }
  return out;
}

/** Whether a point is under a strike (with a little slack on every side). */
function under(s: Strike, x: number, z: number, margin = HIT_MARGIN): boolean {
  const cx = tileX(s.col);
  const cz = tileZ(s.row);
  const hx = (s.across ? TILE * 1.5 : TILE / 2) + margin;
  const hz = (s.across ? TILE / 2 : TILE * 1.5) + margin;
  return Math.abs(x - cx) < hx && Math.abs(z - cz) < hz;
}

/** Carved paving stone, top at y = 0. `inlaid` ones carry a brass-colored rosette. */
function pavingStone(inlaid: boolean, variant: number): THREE.Mesh {
  return cachedModel(`hammer-tile:${inlaid}:${variant}`, () => {
    const m = new Model();
    const base = inlaid ? 0xe6d4b2 : 0x7d8fae;
    const w = TILE - 0.05;
    const worn = (c: THREE.Color, x: number, y: number, z: number) => {
      c.multiplyScalar(0.84 + fbm2(x * 2.2 + variant * 7, z * 2.2) * 0.34);
      if (y < 0) c.multiplyScalar(0.75);
    };
    m.add(bevelBox(w, 0.44, w, 0.05, 3), base, { at: [0, -0.22, 0], finish: 'plaster', roughness: 0.55, paint: worn });
    const lift = (g: THREE.BufferGeometry, h: number) => g.rotateX(-Math.PI / 2).translate(0, h, 0);
    // Raised border, with a rosette or a plain lozenge inside it.
    const frame = new THREE.Shape([[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, y]) => new THREE.Vector2(x * 0.6, y * 0.6)));
    frame.holes.push(new THREE.Path([[-1, -1], [-1, 1], [1, 1], [1, -1]].map(([x, y]) => new THREE.Vector2(x * 0.545, y * 0.545))));
    const cut = { depth: 0.008, bevelEnabled: true, bevelSize: 0.008, bevelThickness: 0.008, bevelSegments: 2, curveSegments: 10 };
    const ink = inlaid ? 0xb98d4e : 0x5c6d90;
    m.add(lift(new THREE.ExtrudeGeometry(frame, cut), 0.001), ink, { finish: 'plaster', roughness: 0.4, paint: worn });
    if (inlaid) {
      for (let i = 0; i < 8; i++) {
        const petal = new THREE.Shape();
        petal.moveTo(0.09, 0).quadraticCurveTo(0.24, 0.11, 0.4, 0).quadraticCurveTo(0.24, -0.11, 0.09, 0);
        m.add(lift(new THREE.ExtrudeGeometry(petal, cut).rotateZ((i * Math.PI) / 4), 0.001), i % 2 ? ink : 0x9a5a48, { finish: 'plaster', roughness: 0.4, paint: worn });
      }
      m.add(new THREE.SphereGeometry(0.07, 24, 12), ink, { at: [0, 0, 0], scale: [1, 0.35, 1], roughness: 0.4 });
    } else {
      const gem = new THREE.Shape([[0, -0.27], [0.27, 0], [0, 0.27], [-0.27, 0]].map(([x, y]) => new THREE.Vector2(x, y)));
      m.add(lift(new THREE.ExtrudeGeometry(gem, cut), 0.001), ink, { finish: 'plaster', roughness: 0.4, paint: worn });
    }
    return m;
  });
}

/** The mallet: hinge at the origin, handle along +Z, a drum of oak bound in brass across the end. */
function mallet(accent: number): THREE.Mesh {
  return cachedModel(`hammer-mallet:${accent}`, () => {
    const m = new Model();
    const len = TILE * 3 - 0.1;
    const lay: V3 = [Math.PI / 2, 0, 0];
    m.add(new THREE.CylinderGeometry(0.15, 0.19, ARM - 0.4, 40, 12), 0x8a5228, { at: [0, 0, ARM / 2 + 0.1], rot: lay, finish: 'wood', roughness: 0.4 });
    // Leather grip and brass collars down the shaft.
    for (let i = 0; i < 22; i++) m.add(new THREE.TorusGeometry(0.2 - i * 0.0004, 0.034, 10, 32), i % 2 ? accent : 0xf0e2c4, { at: [0, 0, 0.75 + i * 0.056], finish: 'fabric' });
    for (const z of [0.62, 2.04, 3.2, ARM - HEAD_R - 0.12]) m.add(bevelCylinder(0.23, 0.23, 0.16, 36, 0.03), 0xe0a93a, { ...BRASS, at: [0, 0, z], rot: lay });
    // Head: barrel staves between iron-hard end caps.
    const across: V3 = [0, 0, Math.PI / 2];
    const staves = new THREE.CylinderGeometry(HEAD_R - 0.03, HEAD_R - 0.03, len - 0.5, 160, 10, true);
    m.add(staves, 0xa8672f, { at: [0, 0, ARM], rot: across, finish: 'wood', grain: 'x', roughness: 0.38, paint: (c, x, _y, z) => { const a = (Math.atan2(z, x) / Math.PI) * 9; c.multiplyScalar(0.55 + 0.5 * smooth(Math.abs((((a % 1) + 1) % 1) - 0.5), 0.5, 0.44)); c.multiplyScalar(0.88 + noise2(Math.floor(a) * 3, 1) * 0.24); } });
    for (const s of [-1, 1]) {
      m.add(bevelCylinder(HEAD_R, HEAD_R, 0.5, 72, 0.07), 0x5c6680, { at: [s * (len / 2 - 0.25), 0, ARM], rot: across, finish: 'metal', roughness: 0.36 });
      m.add(new THREE.TorusGeometry(HEAD_R - 0.04, 0.06, 12, 72), 0xe0a93a, { ...BRASS, at: [s * (len / 2 - 0.52), 0, ARM], rot: [0, Math.PI / 2, 0] });
      // Face of each cap: a brass star in a ring.
      m.add(new THREE.TorusGeometry(HEAD_R * 0.62, 0.035, 10, 60), 0xe0a93a, { ...BRASS, at: [s * (len / 2), 0, ARM], rot: [0, Math.PI / 2, 0] });
      const star = new THREE.Shape(Array.from({ length: 10 }, (_, i) => new THREE.Vector2(Math.sin((i * Math.PI) / 5) * (i % 2 ? 0.15 : 0.34), Math.cos((i * Math.PI) / 5) * (i % 2 ? 0.15 : 0.34))));
      m.add(new THREE.ExtrudeGeometry(star, { depth: 0.02, bevelEnabled: true, bevelSize: 0.02, bevelThickness: 0.02, bevelSegments: 2 }), 0xe0a93a, { ...BRASS, at: [s * (len / 2) + (s < 0 ? -0.02 : 0), 0, ARM], rot: [0, Math.PI / 2, 0] });
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        m.add(bead(0.055, 2), 0xe0a93a, { ...BRASS, at: [s * (len / 2 - 0.26), Math.cos(a) * (HEAD_R - 0.005), ARM + Math.sin(a) * (HEAD_R - 0.005)] });
      }
    }
    // Center band in the player's color, with the socket for the handle.
    m.add(bevelCylinder(HEAD_R + 0.015, HEAD_R + 0.015, 0.72, 72, 0.05), accent, { at: [0, 0, ARM], rot: across, roughness: 0.3 });
    for (const x of [-0.37, 0.37]) m.add(new THREE.TorusGeometry(HEAD_R, 0.045, 10, 72), 0xe0a93a, { ...BRASS, at: [x, 0, ARM], rot: [0, Math.PI / 2, 0] });
    // Hinge block it swings from.
    m.add(bevelCylinder(0.38, 0.38, 0.72, 48, 0.06), 0x4c556c, { rot: across, finish: 'metal' });
    for (const s of [-1, 1]) m.add(bevelCylinder(0.2, 0.2, 0.1, 6, 0.02), 0xe0a93a, { ...BRASS, at: [s * 0.4, 0, 0], rot: across });
    return m.add(bevelBox(0.3, 0.42, 0.6, 0.05), 0x4c556c, { at: [0, 0, 0.4], finish: 'metal' });
  });
}

/** One tooth of the battlements with its share of wall, outer face along +Z, 1.5 wide. */
function merlon(): THREE.Mesh {
  return cachedModel('hammer-merlon', () => {
    const m = new Model();
    const o = { finish: 'stone', paint: weather(0.2) } as const;
    m.add(bevelBox(1.5, 0.55, 0.62, 0.05), STONE, { ...o, at: [0, 0.02, 0] });
    m.add(bevelBox(0.86, 0.66, 0.56, 0.06), STONE, { ...o, at: [0, 0.6, 0] });
    m.add(bevelBox(1.02, 0.14, 0.72, 0.04), 0xd6c6aa, { ...o, at: [0, 0.98, 0] });
    return m.add(bevelBox(1.5, 0.12, 0.74, 0.03), 0xd6c6aa, { ...o, at: [0, 0.29, 0] });
  });
}

/** Corner tower, floor of its deck at y = `top`. */
function tower(r: number, top: number, roof: number | null): THREE.Mesh {
  return cachedModel(`hammer-tower:${r}:${top}:${roof}`, () => {
    const m = new Model();
    const o = { finish: 'stone', paint: weather(0.22, 0.9) } as const;
    const h = top + 17;
    m.add(new THREE.CylinderGeometry(r, r * 1.22, h, 48, 10), STONE, { ...o, at: [0, top - h / 2, 0] });
    for (const [y, k] of [[top - 0.55, 1.05], [top - 0.3, 1.14]]) m.add(bevelCylinder(r * k, r * (k - 0.05), 0.3, 48, 0.05), 0xd6c6aa, { ...o, at: [0, y, 0] });
    m.add(bevelCylinder(r * 1.14, r * 1.14, 0.2, 48, 0.04), 0xcdbb9c, { ...o, at: [0, top - 0.1, 0] });
    const n = Math.round(r * 7);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      m.add(bevelBox(0.13, 0.24, 0.24, 0.03, 1), 0x9a8a74, { finish: 'stone', at: [Math.sin(a) * r * 1.06, top - 0.8, Math.cos(a) * r * 1.06], rot: [0, a, 0] });
    }
    if (roof === null) {
      // Open deck: a low parapet that leaves its keeper in plain view.
      for (let i = 0; i < 9; i++) {
        const a = (i / 9) * Math.PI * 2 + 0.2;
        m.add(bevelBox(0.44, i % 2 ? 0.26 : 0.4, 0.17, 0.04), STONE, { ...o, at: [Math.sin(a) * r * 1.05, top + 0.14, Math.cos(a) * r * 1.05], rot: [0, a, 0] });
      }
    } else {
      m.add(new THREE.CylinderGeometry(r * 0.92, r * 0.92, 1.7, 40), STONE, { ...o, at: [0, top + 0.85, 0] });
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        m.add(bevelBox(0.3, 0.75, 0.08, 0.03), 0x2c2434, { at: [Math.sin(a) * r * 0.92, top + 0.9, Math.cos(a) * r * 0.92], rot: [0, a, 0] });
        m.add(bevelBox(0.42, 0.1, 0.16, 0.03), 0xd6c6aa, { ...o, at: [Math.sin(a) * r * 0.93, top + 0.46, Math.cos(a) * r * 0.93], rot: [0, a, 0] });
      }
      // Roof of overlapping slate courses.
      const rows = 13;
      for (let k = 0; k < rows; k++) {
        const t = k / rows;
        const rr = r * 1.32 * (1 - t) ** 0.88 + 0.05;
        const nxt = r * 1.32 * (1 - (k + 1) / rows) ** 0.88 + 0.05;
        m.add(new THREE.CylinderGeometry(nxt + 0.02, rr + 0.05, (r * 2.5) / rows + 0.03, 40), roof, { at: [0, top + 1.72 + (t + 0.5 / rows) * r * 2.5, 0], roughness: 0.5, paint: (c, x, y, z) => { c.multiplyScalar(0.72 + 0.35 * Math.abs(Math.sin(Math.atan2(z, x) * 12 + (k % 2) * 1.57)) ** 0.4); if (y < 0) c.multiplyScalar(0.8); } });
      }
      m.add(new THREE.CylinderGeometry(0.03, 0.04, 1.1, 12), 0xe0a93a, { ...BRASS, at: [0, top + 1.7 + r * 2.5 + 0.4, 0] });
      m.add(new THREE.SphereGeometry(0.13, 20, 14), 0xe0a93a, { ...BRASS, at: [0, top + 1.75 + r * 2.5, 0] });
    }
    return m;
  });
}

/** Curtain wall running down to the rocks, `w` long along X, facing +Z, top at y = 0. */
function curtainWall(w: number): THREE.Mesh {
  return cachedModel(`hammer-wall:${w}`, () => {
    const m = new Model();
    const o = { finish: 'stone', paint: (c: THREE.Color, x: number, y: number) => { c.multiplyScalar(0.8 + fbm2(x * 0.7, y * 0.7) * 0.4); tint(c, 0x5a7044, smooth(fbm2(x * 0.5 + 4, y * 0.35), 0.48, 0.66) * 0.6); } } as const;
    m.add(new THREE.BoxGeometry(w, 16, 0.8, 24, 24, 1), STONE, { ...o, at: [0, -8, 0] });
    m.add(bevelBox(w, 0.34, 1.05, 0.06), 0xd6c6aa, { finish: 'stone', at: [0, -0.55, 0] });
    const n = Math.floor(w / 3);
    for (let i = 0; i <= n; i++) {
      const x = -w / 2 + 0.5 + (i * (w - 1)) / n;
      m.sculpt(blend(0.1, block([x, -9, 0.6], [0.42, 7, 0.4], 0.08), block([x, -3, 0.45], [0.42, 1.4, 0.25], 0.08)), 0xa89680, { cell: 0.2, min: [x - 0.7, -16, 0], max: [x + 0.7, -1.4, 1.2], finish: 'stone' });
    }
    return m;
  });
}

/** Iron brazier on a tripod, bowl rim at y = 1. */
function brazier(): THREE.Mesh {
  return cachedModel('hammer-brazier', () => {
    const m = new Model();
    const iron = { finish: 'metal', roughness: 0.45 } as const;
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2;
      strut(m, [Math.cos(a) * 0.34, 0, Math.sin(a) * 0.34], [Math.cos(a) * 0.16, 0.82, Math.sin(a) * 0.16], 0.035, 0x39323f, iron, 10);
    }
    m.add(new THREE.LatheGeometry([[0, 0.72], [0.2, 0.76], [0.34, 0.9], [0.38, 1], [0.33, 1], [0.28, 0.92], [0, 0.88]].map(([x, y]) => new THREE.Vector2(x, y)), 40), 0x4a4250, iron);
    for (let i = 0; i < 12; i++) m.add(boulderChip(), i % 3 ? 0xff7a28 : 0x3a2a2a, { at: [Math.cos(i * 2.4) * 0.055 * Math.sqrt(i), 0.95, Math.sin(i * 2.4) * 0.055 * Math.sqrt(i)], rot: [i, i * 2, 0], glow: i % 3 ? 1.6 : 0 });
    return m;
  });
}
const boulderChip = () => new THREE.DodecahedronGeometry(0.085);

/** Training yard clutter along the wall: 0 barrel, 1 shield rack, 2 crate of practice balls. */
function yardProp(kind: number): THREE.Mesh {
  return cachedModel(`hammer-prop:${kind}`, () => {
    const m = new Model();
    const wood = { finish: 'wood', roughness: 0.45 } as const;
    if (kind === 0) {
      m.add(new THREE.LatheGeometry([[0, 0], [0.27, 0], [0.35, 0.35], [0.36, 0.45], [0.35, 0.55], [0.27, 0.9], [0.23, 0.9], [0.23, 0.84], [0, 0.84]].map(([x, y]) => new THREE.Vector2(x, y)), 48), 0x9a6230, { ...wood, paint: (c, x, _y, z) => void c.multiplyScalar(0.7 + 0.35 * Math.abs(Math.sin(Math.atan2(z, x) * 7)) ** 0.25) });
      for (const [y, r] of [[0.12, 0.302], [0.45, 0.365], [0.78, 0.302]]) m.add(new THREE.TorusGeometry(r, 0.022, 8, 44), 0x4a4654, { at: [0, y, 0], rot: [Math.PI / 2, 0, 0], finish: 'metal' });
    } else if (kind === 1) {
      for (const x of [-0.7, 0.7]) strut(m, [x, 0, 0], [x, 0.95, -0.1], 0.05, 0x7a4a26, wood, 12);
      m.add(bevelBox(1.6, 0.09, 0.09, 0.02), 0x7a4a26, { ...wood, at: [0, 0.85, -0.09] });
      [0xc8433a, 0x2f7fc0, 0xe0a030].forEach((color, i) => {
        const at: V3 = [-0.48 + i * 0.48, 0.55, 0.06];
        m.add(new THREE.SphereGeometry(0.36, 40, 12, 0, Math.PI * 2, 0, 0.65), color, { at: [at[0], at[1], at[2] - 0.26], rot: [Math.PI / 2, 0, 0], roughness: 0.35 });
        m.add(new THREE.TorusGeometry(0.218, 0.026, 10, 40), 0xe0a93a, { ...BRASS, at });
        m.add(new THREE.SphereGeometry(0.06, 20, 14), 0xe0a93a, { ...BRASS, at: [at[0], at[1], at[2] + 0.09] });
      });
    } else {
      m.add(bevelBox(0.9, 0.08, 0.7, 0.02), 0x8a5a2e, { ...wood, at: [0, 0.06, 0] });
      for (const y of [0.18, 0.36]) for (const s of [-1, 1]) {
        m.add(bevelBox(0.94, 0.14, 0.06, 0.02), 0xa06c38, { ...wood, at: [0, y, s * 0.35] });
        m.add(bevelBox(0.06, 0.14, 0.7, 0.02), 0xa06c38, { ...wood, at: [s * 0.45, y, 0], grain: 'z' });
      }
      for (let i = 0; i < 9; i++) m.add(new THREE.SphereGeometry(0.15, 20, 14), [0xc8433a, 0xf0e2c4, 0x2f7fc0][i % 3], { at: [-0.29 + (i % 3) * 0.29, 0.38 + (i > 5 ? 0.12 : 0), -0.17 + Math.floor(i / 3) * 0.17], roughness: 0.4 });
    }
    return m;
  });
}

/** A swallow-tailed flag streaming along +X from its pole. */
function pennant(color: number): THREE.Mesh {
  const shape = new THREE.Shape([[0, 0.26], [1.35, 0.1], [1, 0], [1.35, -0.1], [0, -0.26]].map(([x, y]) => new THREE.Vector2(x, y)));
  return new Model().add(new THREE.ExtrudeGeometry(shape, { depth: 0.02, bevelEnabled: false }), color, { finish: 'fabric' }).mesh();
}

/** Sea stack with a tuft of green on its crown. */
function seaStack(kind: number): THREE.Mesh {
  return cachedModel(`hammer-stack:${kind}`, () => {
    const rock = ripple(blend(0.6, limb([0, -2, 0], [kind ? 0.6 : -0.4, 6, 0.3], 2.4, 1.5), limb([1.6, -2, 1], [1.8, 2.4 + kind, 0.8], 1.5, 0.8)), (x, y, z) => (noise2(Math.atan2(z, x) * 4 + kind * 5, y * 0.35) - 0.5) * 0.7 + Math.sin(y * 3.2 + noise2(x, z) * 3) * 0.08);
    return new Model().sculpt(carve(0.2, rock, limb([-3, 7.6 + kind, 0], [3, 7.4 + kind, 0], 1.1)), 0x9a8878, { cell: 0.2, min: [-3.6, -2, -3.2], max: [4, 8.4, 3.4], finish: 'stone', paint: (c, _x, y, z) => { tint(c, 0x5f8f3a, smooth(y + noise2(z * 2, y) * 0.6, 5.7, 6.5)); tint(c, 0x54504e, 1 - smooth(y, -0.4, 0.9)); } });
  });
}

/**
 * 1 vs 3. The solo player works a giant mallet over a tiled courtyard: move
 * the target tile by tile, flip the hammer between rows and columns, and slam.
 * Struck tiles flash red during the wind-up, so the three can scramble clear.
 * Flatten all three to win; any survivor at the bell wins it for the trio.
 */
class HammerDrop extends Minigame {
  readonly timeLimit = 30;
  private tiles: THREE.Mesh[][] = [];
  private tileColors: THREE.Color[][] = [];
  private hammer = new THREE.Group();
  private dust = new Bursts(110, 'soft');
  private chips = new Bursts(130, 'chip');
  private stars = new Bursts(60, 'glow');
  private reticle = new THREE.Group();
  private headShadow = softSpot(1, 0x1a1026, 0.5);
  private arm = new THREE.Group();
  private aim: Strike = { col: 3, row: 3, across: true };
  private strike: Strike | null = null;
  private phase: Phase = 'ready';
  private phaseT = 0;
  /** Seconds of actual play (t also counts the intro). */
  private playT = 0;
  private windup = WINDUP_MAX;
  private stepT = 0;
  private lastStep = new THREE.Vector2();
  private shake = 0;
  private cpuThink = 0;
  private cpuGoal: Strike | null = null;
  private camBase = new THREE.Vector3(0.8, 17, 13);

  private get solo(): MinigamePlayer {
    return this.players.find((p) => p.team === 0)!;
  }

  private get runners(): MinigamePlayer[] {
    return this.players.filter((p) => p.team === 1);
  }

  protected setup(): void {
    this.buildCastle();
    for (let c = 0; c < GRID; c++) {
      this.tiles.push([]);
      this.tileColors.push([]);
      for (let r = 0; r < GRID; r++) {
        const tile = pavingStone((c + r) % 2 === 1, (c * 3 + r) % 3);
        // Its own material: the whole stone lights up when the hammer is over it.
        tile.material = mixedSurface();
        tile.position.set(tileX(c), 0, tileZ(r));
        this.scene.add(tile);
        this.tiles[c].push(tile);
        this.tileColors[c].push(new THREE.Color(1, 1, 1));
      }
    }

    const head = mallet(this.solo.character.def.colors.accent);
    this.arm.add(head);
    this.arm.rotation.x = RAISED;
    this.hammer.add(this.arm);
    this.hammer.position.y = HEAD_R;
    this.scene.add(this.hammer, this.headShadow);
    this.placeHammer(this.aim, 1);

    const solo = this.solo;
    solo.character.position.set(HALF + 1.9, 1.2, -HALF + 1.2);
    solo.character.rotation.y = -Math.PI / 2;
    this.runners.forEach((p, i) => {
      p.data.vel = new THREE.Vector3();
      p.data.wander = new THREE.Vector3();
      p.data.wanderT = 0;
      p.data.seen = false;
      p.data.react = 0;
      p.character.position.set(tileX(1 + i * 2), 0, tileZ(5));
      p.character.rotation.y = Math.PI;
    });

    this.camera.position.copy(this.camBase);
    this.camera.lookAt(0, 0, -0.6);
  }

  /** A castle courtyard on a sea cliff, set out for the games. */
  private buildCastle(): void {
    setMood(this.scene, {
      sky: [0x2f86dc, 0xd8eeff],
      clouds: 1.3,
      sun: [-8, 14, 7],
      sunColor: 0xfff0cc,
      sunPower: 3.1,
      fill: [0xcfe4ff, 0xd8b890, 0.5],
      fog: [0xbfdcf2, 44, 135],
      reach: 14,
    });
    const height = (x: number, z: number) => {
      const r = Math.hypot(x, z * 1.05);
      const crag = 1 - smooth(r + (noise2(x * 0.25, z * 0.25) - 0.5) * 6, 9, 21);
      const coast = smooth(-z + (fbm2(x * 0.07, 3) - 0.5) * 22, 34, 58) * (6 + fbm2(x * 0.08, z * 0.08) * 16);
      return SEA_Y - 3 + crag * 10 + coast + (fbm2(x * 0.3, z * 0.3) - 0.5) * 3 * Math.max(crag, 0.2);
    };
    this.scene.add(
      waterSheet({ half: 95, y: SEA_Y, deep: 0x12609a, shallow: 0x55c4c8, shore: (x, z) => 1 - (SEA_Y - height(x, z)) / 2.6, choppy: 1.5 }),
      landscape({
        half: 90,
        height,
        color: 0x5f9a3c,
        finish: 'foliage',
        roughness: 0.95,
        cut: SEA_Y - 2.4,
        segments: 170,
        paint: (c, x, y, z) => {
          const slope = Math.abs(height(x + 0.6, z) - height(x - 0.6, z)) + Math.abs(height(x, z + 0.6) - height(x, z - 0.6));
          tint(c, 0x8fae4a, smooth(fbm2(x * 0.2, z * 0.2 + 8), 0.45, 0.65) * 0.6);
          tint(c, 0x9a8878, smooth(slope, 0.9, 1.6));
          tint(c, 0xe0cc9a, (1 - smooth(y, SEA_Y + 0.3, SEA_Y + 1.1)) * 0.9);
        },
      }),
      copies(boulder(3, 0x9a8878, 0x6a8a44), scatterRing(17, 46, 11, 21, (_x, z) => z < 14).map(([x, z, r]) => ({ at: [x, height(x, z) - 0.3, z], scale: 0.8 + r() * 1.7, turn: r() * 6 }))),
      copies(leafTree({ kind: 2, bark: 0x6b4a33, leaves: [0x1c5a2a, 0x3a8a34, 0x9ac84a] }), scatterRing(29, 9, 11.5, 18, (x, z) => z < 6 && height(x, z) > SEA_Y + 2).map(([x, z, r]) => ({ at: [x, height(x, z) - 0.2, z], scale: 0.9 + r() * 0.5, turn: r() * 6 }))),
    );
    const stacks: [number, number, number, number][] = [[-24, -14, 1.2, 0], [27, -20, 1.5, 1], [-17, -31, 1, 1], [19, 3, 0.9, 0], [-23, 6, 0.8, 1]];
    for (const k of [0, 1]) this.scene.add(copies(seaStack(k), stacks.filter((s) => s[3] === k).map(([x, z, s]) => ({ at: [x, SEA_Y, z], scale: s, turn: x }))));

    // Courtyard: a paved apron round the tiles, walls and battlements.
    const yard = cachedModel('hammer-yard', () => {
      const m = new Model();
      m.add(bevelBox(HALF * 2 + 0.24, 0.5, HALF * 2 + 0.24, 0.05), 0x5a4c44, { at: [0, -0.4, 0], finish: 'stone' });
      for (const s of [-1, 1]) {
        for (let i = 0; i < 9; i++) {
          const w = (WALL * 2) / 9;
          const at = -WALL + (i + 0.5) * w;
          const o = { finish: 'stone', paint: weather(0.18, 2) } as const;
          m.add(bevelBox(w - 0.04, 0.5, 1.34, 0.05), i % 2 ? 0xc4b298 : 0xb09e86, { ...o, at: [at, -0.29, s * (HALF + 0.78)] });
          if (i > 0 && i < 8) m.add(bevelBox(1.34, 0.5, w - 0.04, 0.05), i % 2 ? 0xc4b298 : 0xb09e86, { ...o, at: [s * (HALF + 0.78), -0.29, at] });
        }
        // Brass strip marking the edge of play.
        m.add(bevelBox(HALF * 2 + 0.22, 0.06, 0.07, 0.02), 0xe0a93a, { ...BRASS, at: [0, -0.02, s * (HALF + 0.06)] });
        m.add(bevelBox(0.07, 0.06, HALF * 2 + 0.22, 0.02), 0xe0a93a, { ...BRASS, at: [s * (HALF + 0.06), -0.02, 0] });
      }
      return m;
    });
    this.scene.add(yard);
    const teeth: Placement[] = [];
    for (const side of [0, 1, 2, 3]) {
      const turn = (side * Math.PI) / 2;
      const wall = curtainWall(WALL * 2 + 0.8);
      wall.position.set(Math.sin(turn) * WALL, 0, Math.cos(turn) * WALL);
      wall.rotation.y = turn;
      this.scene.add(wall);
      for (let i = 0; i < 8; i++) {
        const u = -5.25 + i * 1.5;
        const [x, z] = [Math.cos(turn) * u + Math.sin(turn) * WALL, -Math.sin(turn) * u + Math.cos(turn) * WALL];
        if (side === 2 && Math.abs(u) < 2.5) continue; // the gatehouse stands here
        // Keep the side facing the camera low, and clear of the keeper's tower.
        teeth.push({ at: [x, side === 0 ? -0.35 : 0, z], turn, scale: [1, side === 0 ? 0.75 : 1, 1] });
      }
    }
    this.scene.add(copies(merlon(), teeth));

    const ROOFS = [0x2f6f9a, 0xb8402f];
    ([[-WALL - 0.3, -WALL - 0.3, 1.7, 1.5, 0], [WALL + 0.9, -WALL - 1.9, 1.35, 1.9, 1], [-WALL - 0.2, WALL + 0.2, 1.1, 0.5, null], [WALL + 0.2, WALL + 0.2, 1.1, 0.5, null]] as const).forEach(([x, z, r, top, roof]) => {
      const t = tower(r, top, roof === null ? null : ROOFS[roof]);
      t.position.set(x, 0, z);
      this.scene.add(t);
      if (roof !== null) {
        const flag = inWind(pennant(ROOFS[1 - roof]), 0.02);
        flag.position.set(x, top + 1.7 + r * 2.5 + 0.7, z);
        this.scene.add(flag);
      } else {
        const fire = flame(1.1);
        fire.position.set(x, top + 0.92, z);
        const bowl = brazier();
        bowl.position.set(x, top, z);
        this.scene.add(bowl, fire, lamp(0xff8a3a, 6, 7, [x * 0.92, top + 1.6, z * 0.92]));
      }
    });
    // The keeper's lookout, off the far corner.
    const perch = tower(1.15, 1.2, null);
    perch.position.set(HALF + 1.9, 0, -HALF + 1.2);
    this.scene.add(perch);

    // Gatehouse in the middle of the far wall, hung with the games' banners.
    const gate = cachedModel('hammer-gatehouse', () => {
      const m = new Model();
      const o = { finish: 'stone', paint: weather(0.2) } as const;
      m.sculpt(carve(0.03, block([0, 1.5, 0], [2.3, 1.7, 0.75], 0.05), block([0, 0.5, 1], [0.95, 1, 1.35], 0.02), limb([0, 1.5, -0.3], [0, 1.5, 3], 0.95)), STONE, { cell: 0.075, min: [-2.4, -0.25, -0.8], max: [2.4, 3.25, 0.8], ...o });
      // Oak doors with iron straps, set back in the arch.
      for (const s of [-1, 1]) {
        for (let i = 0; i < 4; i++) m.add(bevelBox(0.225, 2.42 - ((i + 0.5) * 0.235) ** 2 * 0.62, 0.1, 0.02), i % 2 ? 0x8a5428 : 0x7a4822, { at: [s * (0.12 + i * 0.235), (2.42 - ((i + 0.5) * 0.235) ** 2 * 0.62) / 2, -0.24], finish: 'wood', grain: 'y' });
        for (const y of [0.45, 1.45]) m.add(bevelBox(0.8, 0.1, 0.05, 0.015), 0x39323f, { at: [s * 0.5, y, -0.17], finish: 'metal' });
        m.add(new THREE.TorusGeometry(0.1, 0.022, 10, 28), 0xe0a93a, { ...BRASS, at: [s * 0.18, 1.02, -0.15] });
      }
      for (let i = 0; i <= 10; i++) {
        const a = (i / 10) * Math.PI;
        m.add(bevelBox(0.3, 0.32, 0.22, 0.04), i === 5 ? 0xe0a93a : 0xd6c6aa, { finish: 'stone', at: [Math.cos(a) * 1.1, 1.5 + Math.sin(a) * 1.1, 0.74], rot: [0, 0, a + Math.PI / 2] });
      }
      m.add(bevelBox(5, 0.2, 1.8, 0.05), 0xd6c6aa, { ...o, at: [0, 3.24, 0] });
      for (let i = 0; i < 5; i++) m.add(bevelBox(0.6, 0.5, 0.42, 0.05), STONE, { ...o, at: [-2.1 + i * 1.05, 3.55, 0.6] });
      return m;
    });
    gate.position.set(0, 0, -WALL + 0.05);
    this.scene.add(gate);
    const sign = (m: Model) => {
      // A small mallet stitched in gold.
      m.add(bevelBox(0.36, 0.2, 0.03, 0.01), 0xf6c84a, { at: [0, -0.62, 0.04], finish: 'fabric' });
      m.add(bevelBox(0.07, 0.42, 0.03, 0.01), 0xf6c84a, { at: [0, -0.9, 0.035], finish: 'fabric' });
    };
    for (const s of [-1, 1]) {
      const cloth = inWind(clothBanner(0.72, 1.75, s < 0 ? 0xb8302a : 0x1f5fa8, 0xf6c84a, sign), 0.008);
      cloth.position.set(s * 1.68, 2.75, -WALL + 0.92);
      this.scene.add(cloth);
    }

    // Clutter tucked against the walls.
    const props: [number, number, number, number][] = [[0, -4.1, -1, 0.4], [0, -4.85, -1, 1.7], [1, 3.6, -1, 0], [2, 5.1, -1, 0.2]];
    for (const [kind, x, , turn] of props) {
      const p = yardProp(kind);
      p.position.set(x, 0, -HALF - 0.68);
      p.rotation.y = turn;
      this.scene.add(p);
    }
    const line = new Model();
    line.add(ropeGeometry([[-WALL, 2.7, -WALL], [-WALL / 2 - 1.2, 2.3, -WALL], [-2.3, 3.2, -WALL + 0.3]], 0.025, 30), 0xf0e2c4, { finish: 'fabric' });
    line.add(ropeGeometry([[WALL + 0.5, 3, -WALL - 1], [WALL / 2 + 1.2, 2.4, -WALL - 0.3], [2.3, 3.2, -WALL + 0.3]], 0.025, 30), 0xf0e2c4, { finish: 'fabric' });
    this.scene.add(line.mesh());

    // Aiming frame: brass brackets that ride over the three tiles under the hammer.
    const accent = this.solo.character.def.colors.accent;
    const frame = new Model();
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        frame.add(bevelBox(0.62, 0.05, 0.1, 0.02), accent, { at: [sx * (TILE * 1.5 - 0.33), 0.05, sz * (TILE / 2 - 0.07)], glow: 1.1 });
        frame.add(bevelBox(0.1, 0.05, 0.4, 0.02), accent, { at: [sx * (TILE * 1.5 - 0.07), 0.05, sz * (TILE / 2 - 0.22)], glow: 1.1 });
      }
    }
    const brackets = frame.mesh();
    brackets.castShadow = false;
    this.reticle.add(brackets);
    this.scene.add(
      this.reticle,
      this.dust.mesh,
      this.chips.mesh,
      this.stars.mesh,
      motes({ count: 50, color: 0xfff2c8, size: 0.06, box: [8, 3, 7], at: [0, 2.4, 0], drift: [0.3, 0.05, 0.1], glow: 1, blink: 0.5 }),
    );
  }

  /** Hinge sits ARM behind the target so the head lands on it. */
  private placeHammer(s: Strike, k: number): void {
    const target = new THREE.Vector3(tileX(s.col), HEAD_R, tileZ(s.row));
    const back = s.across ? new THREE.Vector3(0, 0, -ARM) : new THREE.Vector3(-ARM, 0, 0);
    const yaw = s.across ? 0 : Math.PI / 2;
    this.hammer.position.lerp(target.add(back), k);
    let diff = yaw - this.hammer.rotation.y;
    diff = Math.atan2(Math.sin(diff), Math.cos(diff));
    this.hammer.rotation.y += diff * k;
  }

  private start(s: Strike): void {
    this.strike = { ...s };
    this.phase = 'windup';
    this.phaseT = 0;
    this.windup = THREE.MathUtils.lerp(WINDUP_MAX, WINDUP_MIN, Math.min(1, this.playT / this.timeLimit));
    this.solo.character.pose = 'jump';
    this.game.audio.play('jump');
    const rng = this.game.rng;
    for (const r of this.runners) {
      r.data.seen = rng.next() < 0.78;
      r.data.react = rng.range(0.05, 0.25);
    }
  }

  private impact(s: Strike): void {
    this.shake = 0.35;
    this.game.audio.play('boom');
    for (const [c, r] of cells(s)) {
      const at: V3 = [tileX(c), 0.12, tileZ(r)];
      this.dust.emit(at, { count: 13, color: [0xf0e2c8, 0xd8c4a4], size: 1, speed: 5.5, lift: 1.3, gravity: 0, life: 0.7, spread: 0.6 });
      this.chips.emit(at, { count: 12, color: [0xe6d4b2, 0x7d8fae, 0xb98d4e], size: 0.13, speed: 5, lift: 6.5, life: 0.8, spread: 0.6 });
    }
    for (const r of this.runners) {
      if (!r.alive) continue;
      const c = r.character;
      if (!under(s, c.position.x, c.position.z)) continue;
      r.alive = false;
      c.position.y = 0.02;
      c.scale.set(1.35, 0.18, 1.35);
      c.pose = 'sulk';
      c.setExpression('surprised');
      this.stars.emit([c.position.x, 0.4, c.position.z], { count: 16, color: [0xffe08a, 0xffffff, 0xff8a4a], size: 0.16, speed: 5, lift: 7, life: 0.8 });
    }
    const squashed = this.runners.filter((r) => !r.alive).length;
    if (squashed > (this.solo.data.squashed as number | undefined ?? 0)) {
      this.solo.data.squashed = squashed;
      this.solo.character.pose = 'cheer';
      this.game.audio.play('pop');
    }
  }

  /** Human solo: stick steps the target tile by tile (hold to repeat), B flips it, A slams. */
  private humanAim(dt: number): boolean {
    const c = this.solo.controller!;
    const s = stick(this.solo);
    const step = new THREE.Vector2(Math.abs(s.x) > 0.5 ? Math.sign(s.x) : 0, Math.abs(s.z) > 0.5 ? Math.sign(s.z) : 0);
    this.stepT -= dt;
    if (step.lengthSq() > 0 && (!step.equals(this.lastStep) || this.stepT <= 0)) {
      this.aim.col = clampCell(this.aim.col + step.x);
      this.aim.row = clampCell(this.aim.row + step.y);
      this.stepT = step.equals(this.lastStep) ? STEP_REPEAT : STEP_REPEAT * 2.2;
    }
    this.lastStep.copy(step);
    if (c.pressed('b')) this.aim.across = !this.aim.across;
    return c.pressed('a');
  }

  /** CPU solo: every so often pick the strike that covers the most runners, walk the target there, slam. */
  private cpuAim(dt: number): boolean {
    this.cpuThink -= dt;
    if (!this.cpuGoal || this.cpuThink <= 0) {
      this.cpuThink = 0.45;
      let best: Strike = this.aim;
      let bestScore = -1;
      const rng = this.game.rng;
      const lead = this.windup * 0.5;
      for (let c = 0; c < GRID; c++) {
        for (let r = 0; r < GRID; r++) {
          for (const across of [true, false]) {
            const s = { col: c, row: r, across };
            let score = rng.next() * 0.4 - (Math.abs(c - this.aim.col) + Math.abs(r - this.aim.row)) * 0.05;
            for (const p of this.runners) {
              if (!p.alive) continue;
              const pos = p.character.position.clone().addScaledVector(p.data.vel as THREE.Vector3, lead);
              if (under(s, pos.x, pos.z, -0.1)) score += 1;
            }
            if (score > bestScore) {
              bestScore = score;
              best = s;
            }
          }
        }
      }
      this.cpuGoal = best;
    }
    const g = this.cpuGoal;
    this.aim.across = g.across;
    this.stepT -= dt;
    if (this.stepT <= 0 && (g.col !== this.aim.col || g.row !== this.aim.row)) {
      this.aim.col += Math.sign(g.col - this.aim.col);
      this.aim.row += Math.sign(g.row - this.aim.row);
      this.stepT = STEP_REPEAT;
    }
    if (g.col !== this.aim.col || g.row !== this.aim.row) return false;
    this.cpuGoal = null;
    return this.runners.some((p) => p.alive && under(this.aim, p.character.position.x, p.character.position.z, 0.6));
  }

  /** CPU runner: drift between random tiles, and dive out sideways when a hammer is coming down on them. */
  private cpuRun(p: MinigamePlayer, dt: number): THREE.Vector3 {
    const pos = p.character.position;
    const s = this.strike;
    if (s && this.phase === 'windup' && p.data.seen && this.phaseT > (p.data.react as number) && under(s, pos.x, pos.z, 0.55)) {
      // Escape across the short side of the strip, toward whichever edge is nearer.
      const dir = new THREE.Vector3();
      if (s.across) dir.z = pos.z >= tileZ(s.row) ? 1 : -1;
      else dir.x = pos.x >= tileX(s.col) ? 1 : -1;
      // No room past the edge of the courtyard on that side: go the other way.
      const center = s.across ? tileZ(s.row) : tileX(s.col);
      const side = s.across ? dir.z : dir.x;
      if (Math.abs(center + side * (TILE / 2 + HIT_MARGIN + 0.5)) > HALF - 0.3) dir.negate();
      return dir;
    }
    p.data.wanderT = (p.data.wanderT as number) - dt;
    const w = p.data.wander as THREE.Vector3;
    if ((p.data.wanderT as number) <= 0) {
      const rng = this.game.rng;
      w.set(tileX(rng.int(0, GRID - 1)), 0, tileZ(rng.int(0, GRID - 1)));
      p.data.wanderT = rng.range(1.2, 2.6);
    }
    const to = w.clone().sub(pos).setY(0);
    const d = to.length();
    if (d < 0.3) return new THREE.Vector3();
    const dir = to.divideScalar(d).multiplyScalar(Math.min(1, d) * 0.85);
    // Don't stroll under a hammer you've seen coming.
    const ahead = pos.clone().addScaledVector(dir, 0.6);
    if (s && this.phase !== 'recover' && p.data.seen && under(s, ahead.x, ahead.z, 0.5)) return new THREE.Vector3();
    return dir;
  }

  play(dt: number): void {
    const solo = this.solo;
    this.playT += dt;
    let fire = false;
    if (this.phase === 'ready') fire = solo.controller ? this.humanAim(dt) : this.cpuAim(dt);
    this.phaseT += dt;
    if (this.phase === 'ready') {
      this.placeHammer(this.aim, Math.min(1, dt * 14));
      this.arm.rotation.x = RAISED + Math.sin(this.t * 3) * 0.05;
      if (fire) this.start(this.aim);
    } else if (this.phase === 'windup') {
      this.arm.rotation.x = THREE.MathUtils.lerp(RAISED, -1.75, Math.min(1, this.phaseT / this.windup));
      if (this.phaseT >= this.windup) {
        this.phase = 'slam';
        this.phaseT = 0;
      }
    } else if (this.phase === 'slam') {
      const k = Math.min(1, this.phaseT / SLAM);
      this.arm.rotation.x = -1.75 * (1 - k * k);
      if (k >= 1) {
        this.impact(this.strike!);
        this.phase = 'recover';
        this.phaseT = 0;
      }
    } else if (this.phaseT >= RECOVER) {
      this.phase = 'ready';
      this.phaseT = 0;
      this.strike = null;
      solo.character.pose = 'idle';
    } else {
      this.arm.rotation.x = THREE.MathUtils.lerp(0, RAISED, this.phaseT / RECOVER);
    }

    for (const r of this.runners) {
      if (!r.alive) continue;
      const move = r.controller ? stick(r) : this.cpuRun(r, dt);
      (r.data.vel as THREE.Vector3).copy(move).multiplyScalar(RUN_SPEED);
      const c = r.character;
      c.position.addScaledVector(move, RUN_SPEED * dt);
      c.position.x = THREE.MathUtils.clamp(c.position.x, -HALF + 0.3, HALF - 0.3);
      c.position.z = THREE.MathUtils.clamp(c.position.z, -HALF + 0.3, HALF - 0.3);
      face(r, move, dt);
      moveAnim(r, move.length());
      const danger = this.strike && this.phase !== 'recover' && under(this.strike, c.position.x, c.position.z);
      c.setExpression(danger ? 'surprised' : 'determined');
    }
    separate(this.alive.filter((p) => p.team === 1), 0.42);

    if (this.runners.every((p) => !p.alive)) this.finish([solo]);
  }

  animate(dt: number): void {
    super.animate(dt);
    sceneryClock.value = this.t;
    this.dust.update(dt);
    this.chips.update(dt);
    this.stars.update(dt);
    const over = this.strike ?? this.aim;
    this.reticle.position.set(tileX(over.col), 0, tileZ(over.row));
    this.reticle.rotation.y = over.across ? 0 : Math.PI / 2;
    this.reticle.visible = this.phase !== 'recover';
    this.reticle.scale.setScalar(1 + Math.sin(this.t * 6) * 0.015);
    // Contact shadow that tightens as the head comes down.
    const drop = THREE.MathUtils.clamp(-this.arm.rotation.x / 1.75, 0, 1);
    this.headShadow.position.set(tileX(over.col), 0.03, tileZ(over.row));
    this.headShadow.rotation.set(-Math.PI / 2, 0, over.across ? 0 : Math.PI / 2);
    this.headShadow.scale.set(TILE * (1.5 + drop * 0.35), TILE * (0.55 + drop * 0.4), 1);
    (this.headShadow.material as THREE.MeshBasicMaterial).opacity = 0.55 - drop * 0.35;
    // Struck tiles blink red during the wind-up; the aimed strip glows softly.
    const warn = this.strike && this.phase === 'windup' ? cells(this.strike) : [];
    const aimed = this.phase === 'ready' ? cells(this.aim) : [];
    const blink = 0.55 + 0.45 * Math.sin(this.t * 30);
    const red = new THREE.Color(Palette.coral);
    const glow = new THREE.Color(this.solo.character.def.colors.accent);
    for (let c = 0; c < GRID; c++) {
      for (let r = 0; r < GRID; r++) {
        const mat = this.tiles[c][r].material as THREE.MeshStandardMaterial;
        mat.color.copy(this.tileColors[c][r]);
        mat.emissive.setRGB(0, 0, 0);
        if (warn.some(([wc, wr]) => wc === c && wr === r)) {
          mat.color.lerp(red, blink);
          mat.emissive.copy(red).multiplyScalar(blink * 0.7);
        }
        else if (aimed.some(([ac, ar]) => ac === c && ar === r)) mat.color.lerp(glow, 0.45);
      }
    }
    this.shake = Math.max(0, this.shake - dt);
    const j = this.shake * 0.9;
    this.camera.position.set(this.camBase.x + Math.sin(this.t * 70) * j, this.camBase.y + Math.cos(this.t * 55) * j, this.camBase.z);
  }

  timeout(): number[] {
    return this.runners.map((p) => p.seat);
  }
}

export const hammerDrop: MinigameDef = {
  id: 'hammerdrop',
  name: 'Hammer Drop',
  kind: '1v3',
  song: hammerTheme,
  rules: 'Hammer: slam the giant mallet down on three tiles at a time and flatten all three runners! Runners: watch for the flashing tiles and stay out from under it until time runs out.',
  controls: 'Hammer: stick to aim, B to turn the hammer, A to slam · Runners: stick to run',
  create: () => new HammerDrop(),
};
