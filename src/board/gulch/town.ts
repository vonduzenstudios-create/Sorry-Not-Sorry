import * as THREE from 'three';
import type { V3 } from '../../render/sculpt';
import { barrel, crate, hayBale, lantern, sack } from './goods';
import { C, halo, Plume, prop, put, shade, type Kit } from './kit';

/*
 * Frontier architecture. Every building faces +z, is one draw call, and is
 * put together the way a carpenter would: footing, lapped siding, corner
 * boards, sash windows, bracketed cornices, shingled roofs, plank walks.
 */

export interface WindowStyle {
  trim: number;
  curtain?: number;
  shutters?: number;
  lit?: boolean;
  /** Iron bars instead of curtains. */
  bars?: boolean;
  arched?: boolean;
}

/** Sash window on a wall facing +z, `at` the middle of the opening. */
export function sash(k: Kit, w: number, h: number, at: V3, ry: number, s: WindowStyle): void {
  k.within(at, [0, ry, 0], () => {
    k.plank([w, h, 0.05], s.lit ? 0xffb54a : C.glass, [0, 0, 0.02], [0, 0, 0], { finish: 'plain', roughness: 0.08, metalness: s.lit ? 0 : 0.2, glow: s.lit ? 0.75 : 0 });
    if (s.curtain !== undefined) {
      for (const x of [-1, 1]) {
        const drape = new THREE.Shape();
        drape.moveTo((x * w) / 2, h / 2);
        drape.lineTo(0, h / 2);
        drape.quadraticCurveTo(x * w * 0.12, h * 0.02, x * w * 0.36, -h * 0.12);
        drape.lineTo(x * w * 0.3, -h / 2);
        drape.lineTo((x * w) / 2, -h / 2);
        k.cut(drape, 0.02, s.curtain, { at: [0, 0, 0.045], finish: 'fabric', bevel: 0.004 });
      }
    }
    if (s.bars) for (let i = 0; i < 4; i++) k.pole(0.024, 0.024, h, C.iron, [-w * 0.33 + i * w * 0.22, 0, 0.1], [0, 0, 0], { finish: 'metal', roughness: 0.45, seg: 10 });
    // Muntins, casing, sill and a little hood.
    k.plank([0.035, h, 0.05], s.trim, [0, 0, 0.06]);
    k.plank([w, 0.045, 0.06], s.trim, [0, 0.02, 0.06]);
    for (const x of [-1, 1]) k.plank([0.1, h + 0.1, 0.1], s.trim, [x * (w / 2 + 0.03), 0, 0.06]);
    k.plank([w + 0.3, 0.09, 0.2], s.trim, [0, -h / 2 - 0.05, 0.1]);
    k.plank([w + 0.22, 0.12, 0.11], s.trim, [0, h / 2 + 0.06, 0.07]);
    k.plank([w + 0.36, 0.06, 0.2], s.trim, [0, h / 2 + 0.15, 0.1]);
    if (s.arched) {
      const fan = new THREE.Shape();
      fan.absarc(0, 0, w / 2 + 0.12, 0, Math.PI);
      k.cut(fan, 0.1, s.trim, { at: [0, h / 2 + 0.16, 0.02], finish: 'wood' });
    }
    if (s.shutters !== undefined) {
      for (const x of [-1, 1]) {
        k.within([x * (w / 2 + 0.25), 0, 0.07], [0, x * -0.14, 0], () => {
          for (const sx of [-0.14, 0.14]) k.plank([0.06, h + 0.08, 0.06], s.shutters!, [sx, 0, 0]);
          for (const y of [-h / 2, 0, h / 2]) k.plank([0.3, 0.07, 0.055], s.shutters!, [0, y, 0]);
          const slats = Math.round(h / 0.09);
          k.slabs(Array.from({ length: slats }, (_, i) => ({ size: [0.24, 0.07, 0.02] as V3, at: [0, -h / 2 + ((i + 0.5) / slats) * h, 0] as V3, rot: [0.5, 0, 0] as V3 })), shade(s.shutters!, 0.85), { finish: 'wood', grain: 'x' });
        });
      }
    }
  });
}

/** Panelled door with a glazed top light. */
export function door(k: Kit, w: number, h: number, at: V3, ry: number, color: number, trim: number, glazed = true): void {
  k.within(at, [0, ry, 0], () => {
    k.plank([w, h, 0.07], color, [0, h / 2, 0.02]);
    for (const x of [-1, 1]) k.plank([0.13, h + 0.12, 0.14], trim, [x * (w / 2 + 0.06), h / 2 + 0.03, 0.05]);
    k.plank([w + 0.42, 0.15, 0.16], trim, [0, h + 0.1, 0.06]);
    k.plank([w + 0.54, 0.06, 0.24], trim, [0, h + 0.2, 0.08]);
    for (const x of [-1, 1]) {
      k.plank([w * 0.34, h * 0.32, 0.04], shade(color, 1.18), [x * w * 0.23, h * 0.24, 0.06]);
      if (glazed) k.plank([w * 0.34, h * 0.38, 0.03], 0xffb54a, [x * w * 0.23, h * 0.68, 0.055], [0, 0, 0], { finish: 'plain', roughness: 0.1, glow: 0.6 });
      else k.plank([w * 0.34, h * 0.38, 0.04], shade(color, 1.18), [x * w * 0.23, h * 0.68, 0.06]);
    }
    k.add(new THREE.SphereGeometry(0.045, 16, 12), C.brass, { at: [w * 0.4, h * 0.47, 0.1], finish: 'metal', roughness: 0.25 });
  });
}

/** Lathe-turned porch post with a square foot and a pair of curved brackets. */
function porchPost(k: Kit, x: number, y: number, z: number, h: number, color: number, brackets = true): void {
  k.within([x, y, z], [0, 0, 0], () => {
    k.plank([0.24, 0.3, 0.24], color, [0, 0.15, 0], [0, 0, 0], { bevel: 0.03 });
    k.turned([[0.085, 0.3], [0.11, 0.34], [0.07, 0.42], [0.095, 0.6], [0.085, h * 0.55], [0.065, h - 0.42], [0.1, h - 0.36], [0.07, h - 0.3], [0.085, h - 0.24]], color, { grain: 'y' });
    k.plank([0.22, 0.26, 0.22], color, [0, h - 0.13, 0], [0, 0, 0], { bevel: 0.03 });
    if (!brackets) return;
    for (const s of [-1, 1]) {
      const b = new THREE.Shape();
      b.moveTo(0, 0);
      b.lineTo(s * 0.42, 0);
      b.quadraticCurveTo(s * 0.36, -0.06, s * 0.3, -0.1);
      b.quadraticCurveTo(s * 0.1, -0.14, s * 0.07, -0.42);
      b.lineTo(0, -0.46);
      k.cut(b, 0.07, color, { at: [s * 0.1, h, -0.035], finish: 'wood' });
    }
  });
}

/** Plank walk resting on stringers, with a step down to the street. */
function boardwalk(k: Kit, w: number, d: number, z: number, h = 0.22): void {
  const n = Math.round(w / 0.27);
  k.slabs(
    Array.from({ length: n }, (_, i) => ({ size: [w / n - 0.022, 0.075, d + k.jitter(0.05)] as V3, at: [-w / 2 + ((i + 0.5) / n) * w, h - 0.04 + k.jitter(0.008), z] as V3, rot: [0, k.jitter(0.012), 0] as V3, tint: 0.78 + k.roll() * 0.4 })),
    C.timberPale,
    { finish: 'wood', grain: 'z' },
  );
  k.plank([w, h - 0.08, d - 0.12], shade(C.timberDark, 0.6), [0, (h - 0.08) / 2, z]);
  k.plank([w + 0.02, 0.12, 0.07], C.timber, [0, h - 0.11, z + d / 2]);
  k.plank([Math.min(1.7, w * 0.4), 0.11, 0.34], C.timber, [0, 0.055, z + d / 2 + 0.2]);
}

/** Turned balusters under a handrail, running along x. */
function railing(k: Kit, w: number, at: V3, color: number, ry = 0): void {
  k.within(at, [0, ry, 0], () => {
    const n = Math.max(2, Math.round(w / 0.24));
    for (let i = 0; i < n; i++) k.turned([[0.03, 0.02], [0.045, 0.08], [0.025, 0.16], [0.045, 0.28], [0.025, 0.42], [0.035, 0.5]], color, { at: [-w / 2 + ((i + 0.5) / n) * w, 0, 0], seg: 8 });
    k.plank([w, 0.06, 0.08], color, [0, 0.02, 0]);
    k.plank([w + 0.08, 0.075, 0.13], color, [0, 0.54, 0], [0, 0, 0], { bevel: 0.03 });
  });
}

export type Profile = 'stepped' | 'arched' | 'peaked' | 'flat';

export interface FrontierOptions {
  w: number;
  d: number;
  /** Wall height. */
  h: number;
  wall: number;
  trim: number;
  roof: number;
  accent: number;
  profile: Profile;
  sign: string;
  signColor: number;
  letterColor: number;
  storeys?: 1 | 2;
  shutters?: number;
  curtain?: number;
  bars?: boolean;
  porch?: 'awning' | 'balcony' | 'none';
  masonry?: boolean;
  doorColor?: number;
  /** Leave the doorway open (the saloon hangs its own doors). */
  openDoor?: boolean;
}

/** Half-width of the false front at a height above the eaves. */
function crown(p: Profile, w: number, y: number, top: number): number {
  const half = w / 2;
  if (p === 'flat') return half;
  if (p === 'stepped') return y < top * 0.58 ? half : half * 0.62;
  if (p === 'peaked') return y < top * 0.45 ? half : half * Math.max(0, 1 - ((y - top * 0.45) / (top * 0.55)) * 0.86);
  const u = Math.max(0, (y - top * 0.4) / (top * 0.6));
  return y < top * 0.4 ? half : half * 0.76 * Math.sqrt(Math.max(0, 1 - u * u));
}

/** A false-fronted main street building. */
export function frontier(k: Kit, o: FrontierOptions): void {
  const { w, d, h } = o;
  const front = d / 2;
  const top = 1.55;
  const wallDark = shade(o.wall, 0.5);
  const walls = (len: number, height: number, at: V3, ry: number) =>
    o.masonry ? k.bricks(len, height, o.wall, at, ry, { bw: 0.5, bh: 0.27 }) : k.siding(height, () => len / 2, o.wall, at, ry);

  // Footing stones, then the walls.
  const stones = Math.round(w / 0.42);
  for (const [len, ry, off] of [[w, 0, front], [w, Math.PI, front], [d, Math.PI / 2, w / 2], [d, -Math.PI / 2, w / 2]] as const) k.bricks(len + 0.1, 0.24, C.stone, [Math.sin(ry) * off, 0, Math.cos(ry) * off], ry, { bw: len / stones, bh: 0.24 });
  k.plank([w - 0.04, h, d - 0.04], wallDark, [0, h / 2, 0], [0, 0, 0], { finish: 'plain' });
  for (const s of [-1, 1]) walls(d, h - 0.2, [(s * w) / 2, 0.2, 0], (s * Math.PI) / 2);
  walls(w, h - 0.2, [0, 0.2, -d / 2], Math.PI);
  for (const sx of [-1, 1]) k.plank([0.16, h, 0.16], o.trim, [sx * (w / 2 + 0.01), h / 2, -d / 2]);

  // Gable roof tucked behind the front.
  const pitch = 0.5;
  const run = w / 2 + 0.28;
  const slope = run / Math.cos(pitch);
  const ridge = h + Math.tan(pitch) * (w / 2) + 0.04;
  for (const s of [-1, 1]) {
    k.within([0, ridge, -0.14], [0, (s * Math.PI) / 2, 0], () => k.shingles(d + 0.3, slope, o.roof, [0, (-Math.sin(pitch) * slope) / 2, run / 2], [pitch, 0, 0]));
    k.plank([slope, 0.13, 0.07], o.trim, [(s * run) / 2, ridge - (Math.sin(pitch) * slope) / 2 - 0.03, -d / 2 - 0.32], [0, 0, -s * pitch]);
  }
  k.plank([0.2, 0.09, d + 0.34], shade(o.roof, 0.7), [0, ridge + 0.06, -0.14]);
  k.siding(Math.tan(pitch) * (w / 2), (y) => Math.max(0, w / 2 - y / Math.tan(pitch)), o.wall, [0, h, -d / 2], Math.PI);
  // Stovepipe.
  k.pole(0.09, 0.09, 1.1, C.iron, [w * 0.26, h + 1, -d * 0.18], [0, 0, 0], { finish: 'metal', roughness: 0.5 });
  k.pole(0.03, 0.17, 0.14, C.iron, [w * 0.26, h + 1.64, -d * 0.18], [0, 0, 0], { finish: 'metal', roughness: 0.5 });

  // False front: backing, siding up to its shaped crown, then trim.
  const face = front + 0.1;
  const half = (y: number) => crown(o.profile, w + 0.1, y - h, top);
  const outline = new THREE.Shape();
  const steps = 40;
  outline.moveTo(-w / 2 - 0.05, 0);
  for (let i = 0; i <= steps; i++) outline.lineTo(-half(h + (i / steps) * top), h + (i / steps) * top);
  for (let i = steps; i >= 0; i--) outline.lineTo(half(h + (i / steps) * top), h + (i / steps) * top);
  outline.lineTo(w / 2 + 0.05, 0);
  k.cut(outline, 0.17, shade(o.wall, 0.62), { at: [0, 0, front - 0.06], finish: 'wood', grain: 'y', bevel: 0.01 });
  if (o.masonry) {
    k.bricks(w, h, o.wall, [0, 0.2, face], 0, { bw: 0.5, bh: 0.27 });
    k.bricks(w * (o.profile === 'stepped' ? 0.6 : 1), top - 0.4, o.wall, [0, h + 0.2, face], 0, { bw: 0.5, bh: 0.27 });
  } else k.siding(h + top - 0.22, (y) => half(y + 0.2) - 0.02, o.wall, [0, 0.2, face]);
  for (const sx of [-1, 1]) k.plank([0.2, h + top * 0.42, 0.16], o.trim, [sx * (w / 2 + 0.02), (h + top * 0.42) / 2, face + 0.03], [0, 0, 0], { bevel: 0.03 });
  // Cap pieces follow the outline of the crown.
  const cap = (a: [number, number], b: [number, number], t = 0.13) => {
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    k.plank([len + 0.1, t, 0.34], o.trim, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, face], [0, 0, Math.atan2(b[1] - a[1], b[0] - a[0])], { bevel: 0.03 });
  };
  const hw = w / 2 + 0.1;
  const crest = h + top;
  if (o.profile === 'stepped') {
    const y = h + top * 0.58;
    for (const s of [-1, 1]) {
      cap([s * hw * 0.6, y + 0.04], [s * (hw + 0.08), y + 0.04]);
      k.plank([0.13, top * 0.42, 0.3], o.trim, [s * hw * 0.61, h + top * 0.79, face]);
      k.turned([[0.001, 0.42], [0.06, 0.36], [0.03, 0.26], [0.12, 0.14], [0.05, 0.04], [0.1, 0]], o.accent, { at: [s * (hw - 0.06), y + 0.1, face] });
    }
    cap([-hw * 0.68, crest], [hw * 0.68, crest], 0.16);
  } else if (o.profile === 'peaked') {
    const y = h + top * 0.45;
    for (const s of [-1, 1]) cap([s * (hw + 0.1), y - 0.03], [s * hw * 0.12, crest]);
    cap([-hw * 0.2, crest + 0.02], [hw * 0.2, crest + 0.02], 0.15);
    k.turned([[0.001, 0.5], [0.05, 0.42], [0.03, 0.3], [0.13, 0.17], [0.05, 0.05], [0.12, 0]], o.accent, { at: [0, crest + 0.08, face] });
  } else if (o.profile === 'arched') {
    const y = h + top * 0.4;
    for (const s of [-1, 1]) {
      cap([s * hw * 0.74, y], [s * (hw + 0.08), y]);
      k.turned([[0.001, 0.42], [0.06, 0.36], [0.03, 0.26], [0.12, 0.14], [0.05, 0.04], [0.1, 0]], o.accent, { at: [s * (hw - 0.06), y + 0.06, face] });
    }
    const arc: V3[] = Array.from({ length: 17 }, (_, i) => {
      const a = (i / 16) * Math.PI;
      return [Math.cos(a) * hw * 0.78, y + Math.sin(a) * top * 0.61, face];
    });
    for (let i = 0; i < 16; i++) cap([arc[i][0], arc[i][1]], [arc[i + 1][0], arc[i + 1][1]]);
  } else cap([-hw - 0.08, crest], [hw + 0.08, crest], 0.18);

  // Cornice between the storefront and its crown, on a row of brackets.
  const line = h + 0.02;
  k.plank([w + 0.42, 0.12, 0.36], o.trim, [0, line, face + 0.09], [0, 0, 0], { bevel: 0.03 });
  k.plank([w + 0.26, 0.1, 0.24], o.accent, [0, line - 0.11, face + 0.05], [0, 0, 0], { bevel: 0.02 });
  const teeth = Math.round(w / 0.36);
  for (let i = 0; i <= teeth; i++) k.plank([0.1, 0.2, 0.2], o.trim, [-w / 2 + (i / teeth) * w, line - 0.24, face + 0.07], [0, 0, 0], { bevel: 0.03 });

  // Sign board with raised lettering in a moulded frame.
  const signW = Math.min(w * (o.profile === 'stepped' ? 0.98 : 0.86), o.sign.length * 0.62 + 0.5);
  const signY = h + (o.profile === 'peaked' ? 0.42 : 0.47);
  k.plank([signW, 0.68, 0.09], o.signColor, [0, signY, face + 0.12], [0, 0, 0], { bevel: 0.03 });
  for (const s of [-1, 1]) {
    k.plank([signW + 0.12, 0.07, 0.14], o.accent, [0, signY + s * 0.35, face + 0.13], [0, 0, 0], { bevel: 0.025 });
    k.plank([0.07, 0.74, 0.14], o.accent, [(s * signW) / 2 + s * 0.02, signY, face + 0.13], [0, 0, 0], { bevel: 0.025 });
  }
  k.letters(o.sign, 0.44, o.letterColor, [0, signY, face + 0.165], { maxW: signW - 0.22, metalness: 0.4, roughness: 0.35 });

  // Doors and windows.
  const style: WindowStyle = { trim: o.trim, shutters: o.shutters, curtain: o.curtain, bars: o.bars, lit: true };
  const doorH = 1.62;
  const step = o.porch === 'none' ? 0.3 : 0.22;
  if (o.openDoor) {
    k.plank([1.12, doorH + 0.05, 0.05], 0x2a1512, [0, step + doorH / 2, face + 0.04], [0, 0, 0], { finish: 'plain' });
    for (const x of [-1, 1]) k.plank([0.15, doorH + 0.1, 0.18], o.trim, [x * 0.62, step + doorH / 2, face + 0.08]);
    k.plank([1.5, 0.17, 0.2], o.trim, [0, step + doorH + 0.1, face + 0.08]);
  } else door(k, 0.88, doorH, [0, step, face + 0.03], 0, o.doorColor ?? shade(o.accent, 0.8), o.trim);
  const winX = w * 0.315;
  const winW = Math.min(0.78, w * 0.21);
  for (const s of [-1, 1]) sash(k, winW, 0.92, [s * winX, 1.28, face + 0.04], 0, { ...style, shutters: w > 3.6 ? o.shutters : undefined });
  if (o.storeys === 2) for (const x of w > 4.5 ? [-1, 0, 1] : [-1, 1]) sash(k, 0.68, 0.86, [x * w * 0.31, h - 0.92, face + 0.04], 0, { ...style, lit: x !== 0 });
  for (const s of [-1, 1]) {
    for (const z of [-0.24, 0.24]) sash(k, 0.62, 0.86, [s * (w / 2 + 0.03), 1.3, z * d], (s * Math.PI) / 2, { trim: o.trim, curtain: o.curtain, bars: o.bars });
    if (o.storeys === 2) for (const z of [-0.24, 0.24]) sash(k, 0.62, 0.8, [s * (w / 2 + 0.03), h - 0.95, z * d], (s * Math.PI) / 2, { trim: o.trim, curtain: o.curtain, lit: z > 0 });
  }

  // Porch.
  if (o.porch === 'none') return;
  const deep = 1.5;
  boardwalk(k, w + 0.6, deep, face + deep / 2 + 0.02);
  const pz = face + deep - 0.14;
  const py = o.porch === 'balcony' ? 2.12 : 1.98;
  const posts = w > 4.5 ? [-1, -0.36, 0.36, 1] : [-1, 1];
  for (const x of posts) porchPost(k, x * (w / 2 + 0.12), 0.22, pz, py, o.trim);
  k.plank([w + 0.5, 0.17, 0.16], o.trim, [0, py + 0.3, pz], [0, 0, 0], { bevel: 0.03 });
  if (o.porch === 'balcony') {
    boardwalkTop(k, w + 0.6, deep, py + 0.42, face + deep / 2 + 0.02);
    railing(k, w + 0.36, [0, py + 0.46, pz + 0.02], o.trim);
    for (const s of [-1, 1]) {
      railing(k, deep - 0.3, [s * (w / 2 + 0.18), py + 0.46, face + deep / 2], o.trim, Math.PI / 2);
      k.plank([0.16, 0.74, 0.16], o.accent, [s * (w / 2 + 0.18), py + 0.8, pz + 0.02], [0, 0, 0], { bevel: 0.03 });
      k.add(new THREE.SphereGeometry(0.09, 16, 12), o.trim, { at: [s * (w / 2 + 0.18), py + 1.22, pz + 0.02], finish: 'wood' });
    }
  } else {
    k.shingles(w + 0.7, deep + 0.3, o.roof, [0, py + 0.6, face + deep / 2 + 0.06], [0.3, 0, 0], { tile: 0.26 });
    for (const s of [-1, 1]) k.plank([0.07, 0.12, deep + 0.3], o.trim, [s * (w / 2 + 0.37), py + 0.58, face + deep / 2 + 0.06], [0.3, 0, 0]);
  }
}

function boardwalkTop(k: Kit, w: number, d: number, y: number, z: number): void {
  k.plank([w, 0.06, d], shade(C.timberDark, 0.8), [0, y - 0.06, z]);
  const n = Math.round(w / 0.25);
  k.slabs(Array.from({ length: n }, (_, i) => ({ size: [w / n - 0.02, 0.05, d + 0.05] as V3, at: [-w / 2 + ((i + 0.5) / n) * w, y, z] as V3, tint: 0.82 + k.roll() * 0.34 })), C.timberPale, { finish: 'wood', grain: 'z' });
}

/** Buildings spread very slightly toward the top, like everything drawn from memory. */
const flare = (p: THREE.Vector3): void => {
  const f = 1 + Math.max(0, p.y) * 0.012;
  p.x *= f;
};

// ------------------------------------------------------------------ main street

export function saloon(doors: THREE.Object3D[]): THREE.Group {
  const g = new THREE.Group();
  const face = 1.6;
  g.add(
    prop('gulch:saloon', (k) => {
      frontier(k, { w: 5.4, d: 3, h: 3.95, wall: 0xa62c22, trim: C.cream, roof: 0x5a3a34, accent: 0xd99a2e, profile: 'arched', sign: 'SALOON', signColor: 0x2c1620, letterColor: 0xffc64a, storeys: 2, shutters: 0x1f6a5a, curtain: 0xf5dfc0, porch: 'balcony', openDoor: true });
      // Bunting swags along the balcony.
      for (let i = 0; i < 5; i++) {
        const swag = new THREE.Shape();
        swag.moveTo(-0.5, 0);
        swag.quadraticCurveTo(0, -0.16, 0.5, 0);
        swag.quadraticCurveTo(0, -0.78, -0.5, 0);
        k.cut(swag, 0.03, [0x1f6a5a, C.cream][i % 2], { at: [-2.16 + i * 1.08, 2.52, face + 1.44], finish: 'fabric', bevel: 0.006 });
      }
      for (const x of [-1, 1]) {
        lantern(k, [x * 1.02, 1.88, face + 0.24], 0.8);
        k.within([x * 2.36, 0.22, face + 0.55], [0, x, 0], () => barrel(k, 0x9c5a2e));
      }
      // Bench under the window and a foaming mug over the door.
      k.within([-1.7, 0.22, face + 0.42], [0, 0, 0], () => {
        k.plank([1.1, 0.07, 0.34], C.timber, [0, 0.4, 0]);
        for (const x of [-0.42, 0.42]) k.plank([0.08, 0.38, 0.28], C.timberDark, [x, 0.19, 0]);
      });
      k.within([0, 5.28, face + 0.12], [0, 0, 0], () => {
        k.pole(0.19, 0.17, 0.4, 0xffa928, [0, -0.02, 0], [0, 0, 0], { finish: 'plain', roughness: 0.15, glow: 0.35 });
        for (const y of [-0.2, 0.14]) k.pole(0.205, 0.205, 0.05, C.brass, [0, y, 0], [0, 0, 0], { finish: 'metal' });
        k.metal(new THREE.TorusGeometry(0.13, 0.032, 10, 20, Math.PI), C.brass, { at: [0.18, -0.02, 0], rot: [0, 0, -Math.PI / 2] });
        for (let i = 0; i < 7; i++) k.add(new THREE.SphereGeometry(0.09, 16, 12), 0xfff6e2, { at: [Math.cos(i * 0.95) * 0.12, 0.2 + (i % 2) * 0.05, Math.sin(i * 0.95) * 0.12] });
      });
    }, flare),
  );
  for (const side of [-1, 1]) {
    const leaf = prop(`gulch:batwing:${side}`, (k) => {
      const top = new THREE.Shape();
      top.moveTo(0, 0);
      top.lineTo(-side * 0.5, 0);
      top.lineTo(-side * 0.5, 0.05);
      top.quadraticCurveTo(-side * 0.3, 0.05, -side * 0.02, 0.24);
      top.lineTo(0, 0.24);
      k.cut(top, 0.06, 0xc07a35, { at: [0, 0.36, -0.03], finish: 'wood', grain: 'x' });
      for (const x of [0.03, 0.47]) k.plank([0.07, 0.8, 0.06], 0xc07a35, [-side * x, 0, 0]);
      k.plank([0.5, 0.07, 0.06], 0xc07a35, [-side * 0.25, -0.37, 0]);
      k.slabs(Array.from({ length: 9 }, (_, i) => ({ size: [0.4, 0.075, 0.018] as V3, at: [-side * 0.25, -0.3 + i * 0.078, 0] as V3, rot: [0.55, 0, 0] as V3 })), 0xa8642a, { finish: 'wood', grain: 'x' });
    });
    leaf.userData.side = side;
    put(g, leaf, side * 0.53, 1.08, face + 0.16);
    doors.push(leaf);
  }
  return g;
}

export const generalStore = (): THREE.Mesh =>
  prop('gulch:general', (k) => {
    frontier(k, { w: 3.5, d: 3, h: 2.7, wall: 0x2f7f63, trim: C.cream, roof: 0x7c4a30, accent: 0xe0a030, profile: 'stepped', sign: 'STORE', signColor: C.cream, letterColor: 0x8c2a20, curtain: 0xf0d8a8, porch: 'awning' });
    k.letters('GENERAL', 0.3, C.cream, [0, 3.98, 1.72], {});
    const z = 2.35;
    k.within([-1.45, 0.22, z], [0, 0.2, 0], () => crate(k, 0.62, 0xc08a4c));
    k.within([-1.35, 0.84, z], [0, 0.7, 0], () => crate(k, 0.42, 0xb0763c));
    // Apples, a flour sack and a barrel of brooms.
    k.within([1.35, 0.22, z], [0, -0.2, 0], () => {
      crate(k, 0.56, 0xc08a4c);
      for (let i = 0; i < 12; i++) k.add(new THREE.SphereGeometry(0.085, 16, 12), i % 4 ? 0xc92a22 : 0x9cb536, { at: [-0.18 + (i % 4) * 0.12, 0.6 + (i % 3) * 0.02, -0.14 + Math.floor(i / 4) * 0.14], roughness: 0.25 });
    });
    k.within([0.86, 0.22, z - 0.4], [0, 0.6, 0], () => sack(k));
    k.within([-0.82, 0.22, z - 0.45], [0, 0, 0], () => {
      barrel(k, 0x8f552c, 0.8);
      for (let i = 0; i < 3; i++) {
        k.pole(0.02, 0.02, 1.1, C.timberPale, [i * 0.08 - 0.08, 1, 0.02 * i], [0, 0, 0.1 - i * 0.1], { seg: 8 });
        k.pole(0.05, 0.13, 0.3, C.hay, [i * 0.14 - 0.14, 1.6, 0.02 * i], [Math.PI, 0, 0.1 - i * 0.1], { finish: 'foliage' });
      }
    });
  }, flare);

export const bank = (): THREE.Mesh =>
  prop('gulch:bank', (k) => {
    frontier(k, { w: 3.5, d: 3, h: 3.2, wall: 0xc9a47c, trim: 0xf0e2c4, roof: 0x3f5a72, accent: 0x28557f, profile: 'peaked', sign: 'BANK', signColor: 0x28557f, letterColor: 0xffcf5c, porch: 'none', masonry: true, bars: true, doorColor: 0x28456a });
    const face = 1.6;
    for (const [y, z, w] of [[0.08, 0.72, 2.7], [0.2, 0.56, 2.4]] as const) k.plank([w, 0.16, z * 1.4], 0xe0cfae, [0, y, face + z * 0.7], [0, 0, 0], { finish: 'stone', bevel: 0.03 });
    // Portico: fluted columns carrying a pediment.
    for (const x of [-1, 1]) {
      k.within([x * 0.98, 0.28, face + 0.66], [0, 0, 0], () => {
        k.pole(0.2, 0.22, 0.14, 0xf0e2c4, [0, 0.07, 0], [0, 0, 0], { finish: 'plaster', seg: 24 });
        k.pole(0.12, 0.145, 2, 0xf0e2c4, [0, 1.1, 0], [0, 0, 0], { finish: 'plaster', seg: 24 });
        for (let i = 0; i < 12; i++) k.pole(0.013, 0.017, 1.86, 0xfff6e0, [Math.cos(i * 0.5236) * 0.133, 1.1, Math.sin(i * 0.5236) * 0.133], [0, 0, 0], { finish: 'plaster', seg: 6 });
        k.pole(0.2, 0.14, 0.13, 0xf0e2c4, [0, 2.14, 0], [0, 0, 0], { finish: 'plaster', seg: 24 });
        k.plank([0.44, 0.09, 0.44], 0xf0e2c4, [0, 2.25, 0], [0, 0, 0], { finish: 'plaster' });
      });
    }
    k.plank([2.6, 0.24, 0.98], 0xf0e2c4, [0, 2.68, face + 0.44], [0, 0, 0], { finish: 'plaster', bevel: 0.04 });
    const ped = new THREE.Shape([[-1.38, 0], [1.38, 0], [0, 0.62]].map(([x, y]) => new THREE.Vector2(x, y)));
    k.cut(ped, 0.9, 0xe4d2ac, { at: [0, 2.8, face + 0.02], finish: 'plaster', bevel: 0.03 });
    for (const s of [-1, 1]) k.plank([1.56, 0.1, 1.06], 0x28557f, [s * 0.7, 3.14, face + 0.5], [0, 0, -s * 0.42], { bevel: 0.03 });
    // Struck gold medallion.
    k.within([0, 3.03, face + 0.95], [Math.PI / 2, 0, 0], () => {
      k.pole(0.2, 0.2, 0.07, C.brass, [0, 0, 0], [0, 0, 0], { finish: 'metal', roughness: 0.2, metalness: 0.75, glow: 0.12, seg: 32 });
      k.metal(new THREE.TorusGeometry(0.2, 0.024, 10, 32), C.brass, { rot: [Math.PI / 2, 0, 0], at: [0, 0.03, 0], roughness: 0.2, metalness: 0.75, glow: 0.12 });
    });
    k.letters('$', 0.26, 0xfff0b0, [0, 3.03, face + 0.97], { depth: 0.03, metalness: 0.6 });
  }, flare);

export const hotel = (): THREE.Mesh =>
  prop('gulch:hotel', (k) => {
    frontier(k, { w: 3.9, d: 3, h: 4, wall: 0xd9932c, trim: C.white, roof: 0x8a3b2a, accent: 0x27566a, profile: 'stepped', sign: 'HOTEL', signColor: 0x27566a, letterColor: 0xffe2a0, storeys: 2, curtain: 0xd9e6e0, porch: 'balcony', doorColor: 0x27566a });
    // Window boxes on the balcony, spilling over.
    for (const s of [-1, 1]) {
      k.plank([0.9, 0.18, 0.2], 0x7a4526, [s * 1.1, 2.8, 3.2]);
      for (let i = 0; i < 9; i++) {
        k.add(new THREE.SphereGeometry(0.1, 14, 10), i % 2 ? 0x4d8a3c : 0x6aa548, { at: [s * 1.1 - 0.38 + i * 0.095, 2.92, 3.22 + (i % 3) * 0.03], finish: 'foliage' });
        k.add(new THREE.SphereGeometry(0.052, 12, 9), [0xe8452e, 0xffc83c, 0xf06a9a][i % 3], { at: [s * 1.1 - 0.38 + i * 0.095, 3.01 - (i % 2) * 0.05, 3.29], roughness: 0.4 });
      }
    }
    for (const x of [-0.78, 0.78]) lantern(k, [x, 1.82, 1.85], 0.7);
  }, flare);

export function sheriff(): { group: THREE.Group; chair: THREE.Object3D } {
  const g = new THREE.Group();
  g.add(
    prop('gulch:sheriff', (k) => {
      frontier(k, { w: 3.2, d: 2.8, h: 2.7, wall: 0x4a5a94, trim: C.cream, roof: 0x433a52, accent: 0xd9a13a, profile: 'peaked', sign: 'SHERIFF', signColor: 0xf2dcae, letterColor: 0x7d2320, bars: true, porch: 'awning', doorColor: 0x6e3b22 });
      const star = new THREE.Shape(
        Array.from({ length: 10 }, (_, i) => {
          const r = i % 2 ? 0.14 : 0.31;
          return new THREE.Vector2(Math.sin((i / 10) * Math.PI * 2) * r, Math.cos((i / 10) * Math.PI * 2) * r);
        }),
      );
      const gold = { finish: 'metal', roughness: 0.2, metalness: 0.75, glow: 0.14 } as const;
      k.cut(star, 0.09, C.brass, { at: [0, 3.84, 1.6], bevel: 0.03, ...gold });
      for (let i = 0; i < 5; i++) k.add(new THREE.SphereGeometry(0.045, 14, 10), C.brass, { at: [Math.sin(i * 1.2566) * 0.31, 3.84 + Math.cos(i * 1.2566) * 0.31, 1.65], ...gold });
      // Handbills by the door and a rack of lanterns.
      for (const [x, y, r] of [[-0.58, 1.5, 0.05], [-0.62, 1.08, -0.07]] as const) k.plank([0.26, 0.34, 0.02], 0xf2e2b8, [x, y, 1.62], [0, 0, r], { finish: 'fabric' });
      k.within([-1.15, 0.22, 2.2], [0, 0.4, 0], () => barrel(k, 0x86502c, 0.85));
    }, flare),
  );
  const chair = prop('gulch:rocker', (k) => {
    const wood = 0x9a5a2c;
    k.plank([0.5, 0.06, 0.46], wood, [0, 0.42, 0.02], [0, 0, 0], { bevel: 0.02 });
    k.within([0, 0.44, -0.2], [-0.24, 0, 0], () => {
      for (const x of [-0.23, 0.23]) k.pole(0.028, 0.034, 0.86, wood, [x, 0.42, 0]);
      for (let i = 0; i < 5; i++) k.pole(0.016, 0.016, 0.6, wood, [-0.14 + i * 0.07, 0.36, 0], [0, 0, 0], { seg: 8 });
      k.plank([0.5, 0.15, 0.05], wood, [0, 0.76, 0], [0, 0, 0], { bevel: 0.02 });
    });
    for (const x of [-0.24, 0.24]) {
      const runner: V3[] = Array.from({ length: 7 }, (_, i) => [x, 0.05 + ((i - 3) / 3) ** 2 * 0.1, -0.46 + i * 0.15]);
      k.tube(runner, 0.032, wood, { finish: 'wood', grain: 'z' });
      for (const z of [-0.18, 0.2]) k.pole(0.025, 0.028, 0.4, wood, [x, 0.24, z]);
      k.pole(0.022, 0.022, 0.24, wood, [x, 0.56, 0.18]);
      k.plank([0.07, 0.035, 0.46], wood, [x, 0.69, 0]);
    }
    k.add(new THREE.SphereGeometry(0.22, 20, 14), 0xb23a2c, { at: [0, 0.49, 0.02], scale: [1, 0.26, 0.95], finish: 'fabric' });
  });
  put(g, chair, 1.05, 0.22, 2.3, -0.35);
  return { group: g, chair };
}

// ------------------------------------------------------------------ working buildings

/** Open-fronted forge under a tin roof. */
export function smithy(): { group: THREE.Group; smoke: Plume; glow: THREE.Sprite } {
  const g = new THREE.Group();
  g.add(
    prop('gulch:smithy', (k) => {
      const wall = 0x7d5a44;
      k.bricks(3.6, 0.2, C.stone, [0, 0, 1.35], 0, { bw: 0.4, bh: 0.2 });
      k.plank([3.6, 0.16, 2.7], 0x8a7768, [0, 0.08, 0], [0, 0, 0], { finish: 'stone' });
      k.plank([3.4, 2.4, 0.1], shade(wall, 0.5), [0, 1.3, -1.25]);
      k.siding(2.4, () => 1.72, wall, [0, 0.14, -1.2], 0);
      k.siding(2.4, () => 1.72, wall, [0, 0.14, -1.3], Math.PI);
      k.plank([0.1, 2.4, 2.4], shade(wall, 0.5), [-1.66, 1.3, 0]);
      k.siding(2.4, () => 1.25, wall, [-1.6, 0.14, 0], Math.PI / 2);
      k.siding(2.4, () => 1.25, wall, [-1.72, 0.14, 0], -Math.PI / 2);
      for (const [x, z] of [[-1.62, 1.25], [1.62, 1.25], [1.62, -1.2], [-1.62, -1.25]]) {
        k.plank([0.2, 2.75, 0.2], C.timber, [x, 1.4, z], [0, 0, 0], { bevel: 0.035 });
        if (z > 0) k.plank([0.1, 0.75, 0.1], C.timber, [x - Math.sign(x) * 0.26, 2.5, z], [0, 0, Math.sign(x) * -0.8]);
      }
      k.plank([3.7, 0.2, 0.2], C.timber, [0, 2.72, 1.25]);
      // Rolled tin roof with a rust bloom.
      const rust = new THREE.Color(0xa34e26);
      k.within([0, 2.95, 0], [0.18, 0, 0], () => {
        k.plank([4.1, 0.06, 3.3], C.timberDark, [0, -0.05, 0]);
        for (let i = 0; i < 21; i++) {
          let v = k.roll();
          k.pole(0.115, 0.115, 3.4, 0x8d9aa6, [-2 + i * 0.2, 0, 0], [Math.PI / 2, 0, 0], { finish: 'metal', roughness: 0.55, metalness: 0.5, seg: 10, paint: (c, x, y) => { v = Math.sin(i * 2.1 + y * 1.7) * 0.5 + 0.5; c.lerp(rust, Math.max(0, v - 0.45) * 1.5 + (x > 0.05 ? 0.1 : 0)); } });
        }
      });
      // Brick forge and chimney.
      k.plank([1.3, 1, 1], 0x5a4038, [-0.8, 0.65, -0.6], [0, 0, 0], { finish: 'stone' });
      k.bricks(1.34, 0.98, C.brick, [-0.8, 0.16, -0.1]);
      k.bricks(1, 0.98, C.brick, [-0.13, 0.16, -0.6], Math.PI / 2);
      k.plank([1.45, 0.1, 1.15], 0x6e5a52, [-0.8, 1.18, -0.6], [0, 0, 0], { finish: 'stone', bevel: 0.03 });
      for (let i = 0; i < 16; i++) k.add(new THREE.DodecahedronGeometry(0.09 + k.roll() * 0.04), i % 3 ? 0xff5a14 : 0x2a1a18, { at: [-0.8 + k.jitter(0.36), 1.25, -0.5 + k.jitter(0.24)], glow: i % 3 ? 2.2 : 0, roughness: 0.9 });
      k.plank([0.62, 2.6, 0.62], 0x5a4038, [-0.8, 2.6, -0.88], [0, 0, 0], { finish: 'stone' });
      for (const [ry, dx, dz] of [[0, 0, 0.31], [Math.PI / 2, 0.31, 0], [-Math.PI / 2, -0.31, 0], [Math.PI, 0, -0.31]] as const) k.bricks(0.66, 2.6, C.brick, [-0.8 + dx, 1.35, -0.88 + dz], ry);
      k.plank([0.84, 0.14, 0.84], 0x8a7768, [-0.8, 3.95, -0.88], [0, 0, 0], { finish: 'stone', bevel: 0.03 });
      // Anvil on a stump, hammer resting on top.
      k.within([0.5, 0.16, 0.45], [0, 0.4, 0], () => {
        k.pole(0.27, 0.31, 0.48, 0x7a4a2a, [0, 0.24, 0], [0, 0, 0], { seg: 18 });
        const iron = { finish: 'metal', roughness: 0.35 } as const;
        k.plank([0.44, 0.1, 0.26], C.iron, [0, 0.53, 0], [0, 0, 0], iron);
        k.plank([0.24, 0.16, 0.16], C.iron, [0, 0.64, 0], [0, 0, 0], iron);
        k.plank([0.56, 0.14, 0.24], C.iron, [0, 0.78, 0], [0, 0, 0], { ...iron, bevel: 0.03 });
        k.add(new THREE.ConeGeometry(0.1, 0.36, 18), C.iron, { at: [0.44, 0.79, 0], rot: [0, 0, -Math.PI / 2], ...iron });
        k.pole(0.02, 0.02, 0.5, C.timberPale, [-0.05, 0.92, 0.06], [Math.PI / 2, 0.6, 0], { seg: 8 });
        k.plank([0.1, 0.1, 0.2], C.iron, [-0.18, 0.93, -0.12], [0, 0.6, 0], iron);
      });
      for (let i = 0; i < 4; i++) k.metal(new THREE.TorusGeometry(0.13, 0.03, 8, 18, Math.PI * 1.45), 0x6a6672, { at: [0.15 + i * 0.36, 1.75, -1.13], rot: [0, 0, Math.PI * 1.28] });
      for (let i = 0; i < 4; i++) k.pole(0.018, 0.018, 0.7, i % 2 ? C.iron : C.timberPale, [0.2 + i * 0.3, 1.2, -1.1], [0, 0, 0.05], { finish: i % 2 ? 'metal' : 'wood', seg: 8 });
      k.within([1.25, 0.16, 0.85], [0, 0, 0], () => {
        barrel(k, 0x86502c, 0.85);
        k.pole(0.24, 0.24, 0.02, 0x2f6f86, [0, 0.66, 0], [0, 0, 0], { finish: 'plain', roughness: 0.06 });
      });
      k.plank([1.9, 0.5, 0.08], 0x2c2226, [0.4, 2.78, 1.78], [0, 0, 0], { bevel: 0.03 });
      k.letters('SMITHY', 0.32, 0xffb14a, [0.4, 2.78, 1.82], { maxW: 1.7 });
    }),
  );
  const glow = put(g, halo(2.6, 0.7, 0xff6a1e), -0.8, 1.5, -0.3);
  const smoke = new Plume({ count: 9, size: 0.62, rise: 3.6, rate: 0.16, color: 0x8d8288, drift: [0.45, 0, 0.1] });
  put(g, smoke.group, -0.8, 4.1, -0.88);
  return { group: g, smoke, glow };
}

/** Split doors, a hay hoist and a long shingled roof. */
export const livery = (): THREE.Mesh =>
  prop('gulch:livery', (k) => {
    const [w, d, h] = [4.2, 2.9, 2.2];
    const wall = 0x8f5a34;
    k.bricks(w + 0.1, 0.22, C.stone, [0, 0, d / 2], 0, { bw: 0.42, bh: 0.22 });
    k.plank([w - 0.05, h + 0.1, d - 0.05], shade(wall, 0.45), [0, h / 2, 0]);
    for (const [len, ry, off] of [[w, 0, d / 2], [w, Math.PI, d / 2], [d, Math.PI / 2, w / 2], [d, -Math.PI / 2, w / 2]] as const) k.siding(h, () => len / 2, wall, [Math.sin(ry) * off, 0.1, Math.cos(ry) * off], ry);
    for (const x of [-1, 1]) for (const z of [-1, 1]) k.plank([0.18, h + 0.1, 0.18], C.cream, [(x * w) / 2, h / 2, (z * d) / 2]);
    // Ridge along x.
    const pitch = 0.62;
    const run = d / 2 + 0.35;
    const slope = run / Math.cos(pitch);
    const ridge = h + Math.tan(pitch) * (d / 2) + 0.1;
    for (const s of [0, Math.PI]) k.within([0, ridge, 0], [0, s, 0], () => k.shingles(w + 0.7, slope, 0x6d5844, [0, (-Math.sin(pitch) * slope) / 2, run / 2], [pitch, 0, 0]));
    k.plank([w + 0.76, 0.1, 0.2], C.timberDark, [0, ridge + 0.07, 0]);
    for (const s of [-1, 1]) {
      k.siding(ridge - h - 0.1, (y) => Math.max(0, d / 2 - y / Math.tan(pitch)), wall, [(s * w) / 2, h, 0], (s * Math.PI) / 2);
      for (const z of [-1, 1]) k.plank([0.08, 0.14, slope], C.cream, [s * (w / 2 + 0.37), ridge - (Math.sin(pitch) * slope) / 2, (z * run) / 2], [z * pitch, 0, 0]);
    }
    // Three stalls with half doors.
    for (const x of [-1.32, 0, 1.32]) {
      k.plank([1.02, 1.74, 0.06], 0x23130f, [x, 0.98, d / 2 + 0.03], [0, 0, 0], { finish: 'plain' });
      k.plank([0.98, 0.95, 0.08], 0xa66a3a, [x, 0.6, d / 2 + 0.08]);
      for (const s of [-1, 1]) {
        k.plank([0.1, 1.86, 0.12], C.cream, [x + s * 0.55, 0.98, d / 2 + 0.07]);
        k.plank([0.09, 1.26, 0.05], C.cream, [x, 0.6, d / 2 + 0.13], [0, 0, s * 0.8]);
      }
      for (const y of [0.17, 1.05]) k.plank([0.98, 0.09, 0.06], C.cream, [x, y, d / 2 + 0.13]);
      k.plank([1.24, 0.12, 0.13], C.cream, [x, 1.93, d / 2 + 0.07]);
    }
    k.plank([2, 0.5, 0.09], C.cream, [0, 2.42, d / 2 + 0.36], [-0.15, 0, 0], { bevel: 0.03 });
    k.letters('LIVERY', 0.33, 0x7d2a1e, [0, 2.42, d / 2 + 0.41], { maxW: 1.8, rot: [-0.15, 0, 0] });
    for (const x of [-0.8, 0.8]) k.plank([0.07, 0.6, 0.07], C.timberDark, [x, 2.4, d / 2 + 0.25]);
    k.within([2.75, 0, 0.75], [0, 0.4, 0], () => hayBale(k));
    k.within([2.7, 0, -0.45], [0, 1.4, 0], () => hayBale(k));
    k.within([2.72, 0.56, 0.15], [0, 0.9, 0], () => hayBale(k));
  });

/** Gambrel-roofed red barn. */
export const barn = (): THREE.Mesh =>
  prop('gulch:barn', (k) => {
    const [w, d, h] = [5, 4.6, 2.9];
    const red = 0xa82a22;
    k.bricks(w + 0.1, 0.3, C.stone, [0, 0, d / 2], 0, { bw: 0.45, bh: 0.3 });
    k.plank([w - 0.05, h, d - 0.05], shade(red, 0.45), [0, h / 2, 0]);
    for (const [len, ry, off] of [[d, Math.PI / 2, w / 2], [d, -Math.PI / 2, w / 2]] as const) k.siding(h, () => len / 2, red, [Math.sin(ry) * off, 0.1, 0], ry);
    // Gambrel outline: half-width by height above the eaves.
    const [kneeX, kneeY, peakY] = [1.72, 1.35, 2.2];
    const half = (y: number) => (y < h ? w / 2 : y < h + kneeY ? w / 2 - ((y - h) / kneeY) * (w / 2 - kneeX) : Math.max(0, kneeX * (1 - (y - h - kneeY) / (peakY - kneeY))));
    const gable = new THREE.Shape([[-w / 2, 0], [w / 2, 0], [kneeX, kneeY], [0, peakY], [-kneeX, kneeY]].map(([x, y]) => new THREE.Vector2(x, y)));
    k.cut(gable, d - 0.05, shade(red, 0.45), { at: [0, h, -d / 2 + 0.02] });
    for (const ry of [0, Math.PI]) k.siding(h + peakY - 0.15, (y) => half(y + 0.1), red, [0, 0.1, Math.cos(ry) * (d / 2)], ry);
    for (const s of [-1, 1]) {
      const low = Math.atan2(kneeY, w / 2 - kneeX);
      const lowLen = Math.hypot(kneeY, w / 2 - kneeX) + 0.28;
      const high = Math.atan2(peakY - kneeY, kneeX);
      const highLen = Math.hypot(peakY - kneeY, kneeX) + 0.12;
      const panel = (len: number, a: number, x0: number, y0: number) => {
        k.within([s * x0, y0, 0], [0, (s * Math.PI) / 2, 0], () => k.shingles(d + 0.7, len, 0x4d4650, [0, (-Math.sin(a) * len) / 2 + 0.07, (Math.cos(a) * len) / 2], [a, 0, 0]));
        for (const z of [-1, 1]) k.plank([len, 0.17, 0.1], C.white, [s * (x0 + (Math.cos(a) * len) / 2), y0 - (Math.sin(a) * len) / 2 + 0.03, z * (d / 2 + 0.36)], [0, 0, -s * a]);
      };
      panel(highLen, high, 0, h + peakY + 0.04);
      panel(lowLen, low, kneeX, h + kneeY + 0.04);
      for (const z of [-1, 1]) k.plank([0.2, h, 0.2], C.white, [(s * w) / 2, h / 2, (z * d) / 2]);
      // Great doors, braced in white.
      k.within([s * 0.78, 0.1, d / 2 + 0.08], [0, 0, 0], () => {
        k.plank([1.5, 2.3, 0.08], shade(red, 0.8), [0, 1.15, 0]);
        for (const x of [-0.7, 0.7]) k.plank([0.13, 2.3, 0.07], C.white, [x, 1.15, 0.06]);
        for (const y of [0.08, 1.15, 2.22]) k.plank([1.5, 0.13, 0.07], C.white, [0, y, 0.06]);
        for (const [y, r] of [[0.61, s], [1.69, -s]] as const) k.plank([1.72, 0.12, 0.05], C.white, [0, y, 0.055], [0, 0, r * 0.62]);
        k.metal(new THREE.TorusGeometry(0.09, 0.02, 8, 18), C.iron, { at: [-s * 0.55, 1.15, 0.13] });
      });
      sash(k, 0.6, 0.7, [s * (w / 2 + 0.03), 1.5, 0.9], (s * Math.PI) / 2, { trim: C.white });
      sash(k, 0.6, 0.7, [s * (w / 2 + 0.03), 1.5, -0.9], (s * Math.PI) / 2, { trim: C.white });
    }
    k.plank([3.5, 0.1, 0.14], C.iron, [0, 2.52, d / 2 + 0.14], [0, 0, 0], { finish: 'metal', roughness: 0.5 });
    // Hayloft with a hoist beam.
    k.plank([1.24, 1.1, 0.06], 0x23130f, [0, h + 0.72, d / 2 + 0.05], [0, 0, 0], { finish: 'plain' });
    for (const x of [-0.68, 0.68]) k.plank([0.12, 1.24, 0.12], C.white, [x, h + 0.72, d / 2 + 0.08]);
    for (const y of [0.12, 1.32]) k.plank([1.48, 0.12, 0.12], C.white, [0, h + y, d / 2 + 0.08]);
    for (let i = 0; i < 9; i++) k.add(new THREE.SphereGeometry(0.2, 12, 9), C.hay, { at: [-0.45 + (i % 5) * 0.22, h + 0.24 + Math.floor(i / 5) * 0.16, d / 2 + 0.06], scale: [1.1, 0.8, 0.7], finish: 'foliage' });
    k.plank([0.14, 0.16, 1.3], C.timberDark, [0, h + 1.72, d / 2 + 0.5]);
    k.pole(0.015, 0.015, 1.1, C.rope, [0, h + 1.1, d / 2 + 1], [0, 0, 0], { finish: 'fabric', seg: 6 });
    k.metal(new THREE.TorusGeometry(0.08, 0.02, 8, 16, Math.PI * 1.5), C.iron, { at: [0, h + 0.5, d / 2 + 1] });
    // Cupola and weathervane.
    k.within([0, h + peakY, 0], [0, 0, 0], () => {
      k.plank([0.8, 0.8, 0.8], C.white, [0, 0.3, 0], [0, 0, 0], { bevel: 0.03 });
      for (let i = 0; i < 4; i++) k.within([0, 0, 0], [0, (i * Math.PI) / 2, 0], () => k.slabs(Array.from({ length: 5 }, (_, j) => ({ size: [0.52, 0.09, 0.02] as V3, at: [0, 0.16 + j * 0.1, 0.41] as V3, rot: [0.5, 0, 0] as V3 })), 0x5a4a50, { finish: 'wood' }));
      k.add(new THREE.ConeGeometry(0.72, 0.55, 4, 1), 0x4d4650, { at: [0, 0.98, 0], rot: [0, Math.PI / 4, 0], finish: 'wood' });
      k.pole(0.02, 0.02, 0.8, C.iron, [0, 1.5, 0], [0, 0, 0], { finish: 'metal', seg: 8 });
      k.pole(0.015, 0.015, 0.7, C.brass, [0, 1.66, 0], [0, 0, Math.PI / 2], { finish: 'metal', seg: 8 });
      k.add(new THREE.ConeGeometry(0.07, 0.18, 14), C.brass, { at: [0.4, 1.66, 0], rot: [0, 0, -Math.PI / 2], finish: 'metal' });
      k.add(new THREE.SphereGeometry(0.12, 16, 12), C.brass, { at: [-0.02, 1.92, 0], scale: [1.5, 0.85, 0.35], finish: 'metal' });
      k.add(new THREE.ConeGeometry(0.09, 0.26, 12), C.brass, { at: [-0.2, 2.02, 0], rot: [0, 0, 0.7], scale: [1, 1, 0.35], finish: 'metal' });
      k.add(new THREE.SphereGeometry(0.06, 14, 10), C.brass, { at: [0.16, 2.04, 0], finish: 'metal' });
    });
    k.within([3.05, 0, 1.9], [0, 0.4, 0], () => hayBale(k));
    k.within([3.15, 0, 0.8], [0, 1.4, 0], () => hayBale(k));
    k.within([3.05, 0.56, 1.35], [0, 1, 0], () => hayBale(k));
  });

/** White clapboard chapel with an open belfry. */
export function chapel(): { group: THREE.Group; bell: THREE.Object3D } {
  const g = new THREE.Group();
  const [w, d, h] = [3.5, 5, 2.9];
  const tz = d / 2 - 0.2;
  g.add(
    prop('gulch:chapel', (k) => {
      const wall = 0xf0e6d2;
      const roof = 0x3f6076;
      k.bricks(w + 0.1, 0.3, C.stone, [0, 0, d / 2], 0, { bw: 0.45, bh: 0.3 });
      for (const s of [-1, 1]) k.bricks(d + 0.1, 0.3, C.stone, [(s * w) / 2, 0, 0], (s * Math.PI) / 2, { bw: 0.45, bh: 0.3 });
      k.plank([w - 0.05, h, d - 0.05], shade(wall, 0.6), [0, h / 2, 0]);
      const pitch = 0.82;
      const run = w / 2 + 0.3;
      const slope = run / Math.cos(pitch);
      const ridge = h + Math.tan(pitch) * (w / 2) + 0.05;
      for (const s of [-1, 1]) {
        k.siding(h - 0.2, () => d / 2, wall, [(s * w) / 2, 0.2, 0], (s * Math.PI) / 2);
        k.within([0, ridge, 0], [0, (s * Math.PI) / 2, 0], () => k.shingles(d + 0.6, slope, roof, [0, (-Math.sin(pitch) * slope) / 2, run / 2], [pitch, 0, 0], { tile: 0.27 }));
        for (const z of [-1, 1]) {
          k.plank([slope, 0.16, 0.09], C.white, [(s * run) / 2, ridge - (Math.sin(pitch) * slope) / 2, z * (d / 2 + 0.3)], [0, 0, -s * pitch]);
          k.plank([0.17, h, 0.17], C.white, [(s * w) / 2, h / 2, (z * d) / 2]);
        }
        // Tall colored-glass lancets.
        for (const z of [-1.5, 0, 1.5]) {
          k.within([s * (w / 2 + 0.05), 1.5, z], [0, (s * Math.PI) / 2, 0], () => {
            const lancet = (r: number) => new THREE.Shape([[-r, -0.65 - (r - 0.26)], [r, -0.65 - (r - 0.26)], [r, 0.4], [r * 0.7, 0.68], [0, 0.6 + r], [-r * 0.7, 0.68], [-r, 0.4]].map(([x, y]) => new THREE.Vector2(x, y)));
            k.cut(lancet(0.36), 0.09, C.white, { finish: 'wood' });
            const tones = [0x2f7fb0, 0xd9482e, 0xf0a92c, 0x2e8f66];
            k.cut(lancet(0.26), 0.05, 0x3a86b4, { at: [0, 0, 0.065], roughness: 0.1, glow: 0.35, bevel: 0.006 });
            for (let i = 0; i < 4; i++) k.plank([0.2, 0.2, 0.02], tones[(i + 1) % 4], [0, -0.45 + i * 0.32, 0.12], [0, 0, Math.PI / 4], { finish: 'plain', roughness: 0.1, glow: 0.4 });
          });
        }
      }
      for (const ry of [0, Math.PI]) k.siding(h - 0.2 + Math.tan(pitch) * (w / 2) - 0.1, (y) => (y + 0.2 < h ? w / 2 : Math.max(0, w / 2 - (y + 0.2 - h) / Math.tan(pitch))), wall, [0, 0.2, Math.cos(ry) * (d / 2)], ry);
      const gable = new THREE.Shape([[-w / 2, 0], [w / 2, 0], [0, Math.tan(pitch) * (w / 2)]].map(([x, y]) => new THREE.Vector2(x, y)));
      k.cut(gable, d - 0.04, shade(wall, 0.6), { at: [0, h, -d / 2 + 0.02] });
      k.plank([0.18, 0.1, d + 0.66], shade(roof, 0.7), [0, ridge + 0.06, 0]);
      // Tower: shaft, belfry on four posts, spire.
      const tb = 1.42;
      k.plank([tb, 5.4, tb], shade(wall, 0.7), [0, 2.7, tz + 0.3]);
      for (const [ry, dx, dz] of [[0, 0, 1], [Math.PI / 2, 1, 0], [-Math.PI / 2, -1, 0], [Math.PI, 0, -1]] as const) k.siding(5.3, () => tb / 2, wall, [(dx * tb) / 2, 0.1, tz + 0.3 + (dz * tb) / 2], ry);
      for (const x of [-1, 1]) for (const z of [-1, 1]) {
        k.plank([0.15, 5.4, 0.15], C.white, [(x * tb) / 2, 2.7, tz + 0.3 + (z * tb) / 2]);
        k.plank([0.17, 1.25, 0.17], C.white, [x * 0.58, 6.1, tz + 0.3 + z * 0.58], [0, 0, 0], { bevel: 0.03 });
      }
      for (const [y, s] of [[5.45, 1.75], [6.76, 1.65]] as const) {
        k.plank([s, 0.13, s], C.white, [0, y, tz + 0.3], [0, 0, 0], { bevel: 0.04 });
        k.plank([s - 0.18, 0.12, s - 0.18], roof, [0, y - 0.11, tz + 0.3], [0, 0, 0], { bevel: 0.03 });
      }
      for (let i = 0; i < 4; i++) {
        k.within([0, 6.8, tz + 0.3], [0, (i * Math.PI) / 2, 0], () => {
          // Tapering courses of slate up each face of the spire.
          for (let r = 0; r < 11; r++) {
            const t = r / 11;
            const half = 0.86 * (1 - t) ** 1.15 + 0.03;
            k.plank([half * 2.02, 0.27, 0.05], shade(roof, 0.85 + ((r * 3 + i) % 4) * 0.09), [0, 0.12 + r * 0.22, half], [-0.3 + t * 0.1, 0, 0], { bevel: 0.012 });
          }
        });
      }
      k.pole(0.03, 0.12, 0.4, C.brass, [0, 9.3, tz + 0.3], [0, 0, 0], { finish: 'metal' });
      k.plank([0.07, 0.78, 0.07], C.brass, [0, 9.75, tz + 0.3], [0, 0, 0], { finish: 'metal' });
      k.plank([0.42, 0.07, 0.07], C.brass, [0, 9.86, tz + 0.3], [0, 0, 0], { finish: 'metal' });
      const f = tz + 0.3 + tb / 2 + 0.03;
      door(k, 0.88, 1.7, [0, 0.35, f], 0, 0x9c3427, C.white, false);
      k.pole(0.36, 0.36, 0.1, C.white, [0, 3.35, f + 0.02], [Math.PI / 2, 0, 0], { seg: 28 });
      k.pole(0.27, 0.27, 0.06, 0xe09a2c, [0, 3.35, f + 0.07], [Math.PI / 2, 0, 0], { finish: 'plain', roughness: 0.1, glow: 0.4, seg: 28 });
      for (let i = 0; i < 6; i++) k.add(new THREE.SphereGeometry(0.085, 14, 10), [0x2f7fb0, 0xd9482e][i % 2], { at: [Math.cos(i * 1.047) * 0.17, 3.35 + Math.sin(i * 1.047) * 0.17, f + 0.1], scale: [1, 1, 0.3], roughness: 0.1, glow: 0.35 });
      for (let i = 0; i < 3; i++) k.plank([2 - i * 0.28, 0.12, 0.95 - i * 0.28], 0xc8b49c, [0, 0.06 + i * 0.11, f + 0.4 - i * 0.14], [0, 0, 0], { finish: 'stone', bevel: 0.03 });
    }),
  );
  const bell = prop('gulch:bell', (k) => {
    k.turned([[0.001, 0], [0.09, -0.02], [0.15, -0.1], [0.18, -0.3], [0.24, -0.45], [0.34, -0.56], [0.34, -0.6], [0.28, -0.58], [0.16, -0.4], [0.1, -0.12]], C.brass, { finish: 'metal', roughness: 0.22, metalness: 0.75, glow: 0.1, seg: 32 });
    k.pole(0.02, 0.02, 0.5, C.iron, [0, -0.35, 0], [0, 0, 0], { finish: 'metal', seg: 8 });
    k.add(new THREE.SphereGeometry(0.075, 16, 12), C.iron, { at: [0, -0.62, 0], finish: 'metal' });
    k.pole(0.04, 0.04, 1.2, C.timberDark, [0, 0.03, 0], [0, 0, Math.PI / 2]);
  });
  put(g, bell, 0, 6.6, tz + 0.3);
  return { group: g, bell };
}

/** Ticket office with a clock over the street. */
export const depot = (): THREE.Mesh =>
  prop('gulch:depot', (k) => {
    frontier(k, { w: 4.6, d: 2.4, h: 2.6, wall: 0xc9622b, trim: C.cream, roof: 0x2f6257, accent: 0x2f6257, profile: 'flat', sign: 'DEPOT', signColor: 0x1f4a42, letterColor: 0xffdf9a, curtain: 0xf0dfb8, porch: 'awning' });
    // Clock on the parapet.
    k.within([0, 4.5, 1.32], [0, 0, 0], () => {
      k.plank([1.1, 0.5, 0.26], C.cream, [0, -0.32, 0], [0, 0, 0], { bevel: 0.04 });
      k.pole(0.46, 0.46, 0.24, 0x1f4a42, [0, 0.12, 0], [Math.PI / 2, 0, 0], { seg: 36, bevel: 0.05 });
      k.pole(0.37, 0.37, 0.06, 0xfff4d8, [0, 0.12, 0.12], [Math.PI / 2, 0, 0], { finish: 'plain', seg: 36, glow: 0.12 });
      for (let i = 0; i < 12; i++) k.plank([0.03, i % 3 ? 0.05 : 0.09, 0.02], C.ink, [Math.sin(i * 0.5236) * 0.3, 0.12 + Math.cos(i * 0.5236) * 0.3, 0.155], [0, 0, -i * 0.5236], { finish: 'plain' });
      k.plank([0.032, 0.25, 0.02], C.ink, [0.06, 0.21, 0.165], [0, 0, -0.6], { finish: 'plain' });
      k.plank([0.04, 0.18, 0.02], C.ink, [-0.07, 0.17, 0.17], [0, 0, 0.95], { finish: 'plain' });
    });
    // Luggage waiting on the walk.
    const z = 2.1;
    k.within([-1.9, 0.22, z], [0, 0.4, 0], () => sack(k));
    k.within([1.95, 0.22, z], [0, 0.2, 0], () => crate(k, 0.5, 0xb0763c));
    k.within([1.2, 0.22, z - 0.1], [0, -0.1, 0], () => {
      k.plank([0.6, 0.4, 0.38], 0x74302a, [0, 0.2, 0], [0, 0, 0], { finish: 'fabric', bevel: 0.05 });
      for (const x of [-0.2, 0.2]) k.plank([0.07, 0.42, 0.4], C.timberPale, [x, 0.2, 0]);
      k.add(new THREE.SphereGeometry(0.04, 12, 10), C.brass, { at: [0, 0.28, 0.2], finish: 'metal' });
    });
  }, flare);

export const outhouse = (): THREE.Mesh =>
  prop('gulch:outhouse', (k) => {
    const wall = 0x6f8f86;
    k.plank([1, 2, 1], shade(wall, 0.45), [0, 1, 0]);
    for (const [ry, dx, dz] of [[0, 0, 0.5], [Math.PI / 2, 0.5, 0], [-Math.PI / 2, -0.5, 0], [Math.PI, 0, -0.5]] as const)
      k.within([dx, 0, dz], [0, ry, 0], () => k.slabs(Array.from({ length: 5 }, (_, i) => ({ size: [0.19, 2 + k.jitter(0.05), 0.05] as V3, at: [-0.4 + i * 0.2, 1, 0.02] as V3, tint: 0.8 + k.roll() * 0.4 })), wall, { finish: 'wood', grain: 'y' }));
    k.plank([0.74, 1.62, 0.06], 0x9c6a3c, [0, 0.92, 0.57]);
    for (const y of [0.4, 1.5]) k.plank([0.74, 0.1, 0.05], 0x7a4e2a, [0, y, 0.61]);
    const moon = new THREE.Shape();
    moon.absarc(0, 0, 0.13, Math.PI * 0.35, Math.PI * 1.65);
    moon.quadraticCurveTo(-0.05, 0, 0.06, 0.116);
    k.cut(moon, 0.02, C.ink, { at: [0.02, 1.27, 0.6], bevel: 0.002 });
    k.shingles(1.4, 1.5, 0x7c4a30, [0, 2.2, 0.02], [0.24, 0, 0], { tile: 0.24 });
    k.add(new THREE.SphereGeometry(0.035, 12, 10), C.iron, { at: [0.28, 0.95, 0.63], finish: 'metal' });
  }, (p) => {
    // It has seen better days.
    p.x += p.y * 0.05;
  });
