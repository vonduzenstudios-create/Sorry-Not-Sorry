import * as THREE from 'three';
import { block, blend, carve, limb, ripple, type Sdf, type V3 } from '../../render/sculpt';
import { barrel, crate, lantern, wagonWheel } from './goods';
import { C, halo, Plume, prop, put, shade, smooth } from './kit';
import { noise, POND, strata } from './terrain';

/* Outdoor set pieces: things people in the gulch have built, dug or left lying about. */

const iron = { finish: 'metal', roughness: 0.5 } as const;

/** Tank on a braced trestle, with a filler spout over the rails. */
export const waterTower = (): THREE.Mesh =>
  prop('gulch:tower', (k) => {
    const feet = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
    for (const [x, z] of feet) {
      k.plank([0.4, 0.2, 0.4], C.stone, [x * 1.05, 0.1, z * 1.05], [0, 0, 0], { finish: 'stone', bevel: 0.05 });
      k.strut([x * 1.05, 0.1, z * 1.05], [x * 0.85, 3, z * 0.85], 0.12, C.timber, { rEnd: 0.1, seg: 12 });
    }
    for (let i = 0; i < 4; i++) {
      const [a, b] = [feet[i], feet[(i + 1) % 4]];
      for (const [y0, y1] of [[0.4, 1.6], [1.6, 2.8]]) {
        const [r0, r1] = [1.05 - y0 * 0.066, 1.05 - y1 * 0.066];
        k.strut([a[0] * r0, y0, a[1] * r0], [b[0] * r1, y1, b[1] * r1], 0.04, C.timberPale);
        k.strut([b[0] * r0, y0, b[1] * r0], [a[0] * r1, y1, a[1] * r1], 0.04, C.timberPale);
      }
      k.strut([a[0] * 0.95, 1.6, a[1] * 0.95], [b[0] * 0.95, 1.6, b[1] * 0.95], 0.06, C.timber);
    }
    k.pole(1.55, 1.55, 0.14, C.timberDark, [0, 3.06, 0], [0, 0, 0], { grain: 'x', seg: 28 });
    const R = 1.32;
    k.pole(R - 0.04, R - 0.04, 1.8, 0x5a3420, [0, 4.02, 0], [0, 0, 0], { seg: 32 });
    for (let i = 0; i < 26; i++) {
      const a = (i / 26) * Math.PI * 2;
      k.plank([(R * Math.PI * 2) / 26 - 0.018, 1.86, 0.08], shade(0xa85c30, 0.84 + k.roll() * 0.3), [Math.sin(a) * R, 4.04, Math.cos(a) * R], [0, a, 0], { bevel: 0.02 });
    }
    for (const y of [3.3, 3.72, 4.3, 4.78]) k.metal(new THREE.TorusGeometry(R + 0.055, 0.032, 8, 48), C.iron, { at: [0, y, 0], rot: [Math.PI / 2, 0, 0] });
    // Conical shingled cap.
    for (let r = 0; r < 6; r++) {
      const rad = 1.55 * (1 - r / 6) + 0.05;
      const n = Math.max(6, Math.round(rad * 15));
      k.slabs(Array.from({ length: n }, (_, i) => {
        const a = ((i + (r % 2) * 0.5) / n) * Math.PI * 2;
        return { size: [((rad * Math.PI * 2) / n) * 0.96, 0.05, 0.42] as V3, at: [Math.sin(a) * (rad - 0.13), 5.07 + r * 0.16, Math.cos(a) * (rad - 0.13)] as V3, rot: new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromEuler(new THREE.Euler(0, a, 0)).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(0.56, 0, 0)))).toArray().slice(0, 3) as unknown as V3, tint: 0.8 + k.roll() * 0.4 };
      }), 0xa83a26, { finish: 'wood', grain: 'z' });
    }
    k.turned([[0.001, 0.4], [0.05, 0.34], [0.03, 0.22], [0.11, 0.1], [0.08, 0]], C.brass, { finish: 'metal', at: [0, 5.98, 0] });
    k.tube([[0, 3.4, 1.3], [0, 3.3, 1.8], [0, 2.7, 2.15], [0, 2.4, 2.2]], 0.1, C.iron, { ...iron, sides: 14 });
    k.strut([0, 4.9, 1.35], [0, 3.1, 2], 0.014, C.iron, iron);
    // Ladder.
    for (const x of [-0.2, 0.2]) k.strut([1.5, 0.05, x], [1.44, 4.9, x], 0.025, C.timberPale, { seg: 8 });
    for (let i = 0; i < 16; i++) k.pole(0.018, 0.018, 0.4, C.timberPale, [1.5 - i * 0.004, 0.25 + i * 0.3, 0], [Math.PI / 2, 0, 0], { seg: 6 });
  });

export function windmill(): { group: THREE.Group; wheel: THREE.Object3D } {
  const group = new THREE.Group();
  group.add(
    prop('gulch:windmill', (k) => {
      const legs = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
      const r = (y: number) => 0.95 - y * 0.13;
      for (const [x, z] of legs) k.strut([x * r(0), 0, z * r(0)], [x * r(5.4), 5.4, z * r(5.4)], 0.075, C.timberPale, { rEnd: 0.055 });
      for (let i = 0; i < 4; i++) {
        const [a, b] = [legs[i], legs[(i + 1) % 4]];
        for (const y of [1.2, 2.6, 4]) k.strut([a[0] * r(y), y, a[1] * r(y)], [b[0] * r(y), y, b[1] * r(y)], 0.04, C.timberPale);
        for (const [y, h] of [[0.05, 1.15], [1.2, 1.4], [2.6, 1.4], [4, 1.3]]) k.strut([a[0] * r(y), y, a[1] * r(y)], [b[0] * r(y + h), y + h, b[1] * r(y + h)], 0.02, C.iron, iron);
      }
      k.plank([1.05, 0.08, 1.05], C.timber, [0, 4.75, 0]);
      k.pole(0.14, 0.18, 0.7, C.iron, [0, 5.6, 0], [0, 0, 0], iron);
      k.pole(0.08, 0.08, 0.8, C.iron, [0, 5.75, 0.1], [Math.PI / 2, 0, 0], iron);
      const vane = new THREE.Shape([[0, -0.08], [0.8, -0.36], [1.3, -0.36], [1.15, 0], [1.3, 0.36], [0.8, 0.36], [0, 0.08]].map(([x, y]) => new THREE.Vector2(x, y)));
      k.cut(vane, 0.05, 0xc33a2a, { at: [0, 5.75, -0.3], rot: [0, Math.PI / 2, 0] });
      k.pole(0.025, 0.025, 5.4, C.iron, [0, 2.7, 0], [0, 0, 0], iron);
    }),
  );
  const wheel = prop('gulch:windmill:wheel', (k) => {
    for (const [r, t] of [[1.45, 0.028], [0.72, 0.028]] as const) k.metal(new THREE.TorusGeometry(r, t, 8, 48), 0x8f8a96, {});
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * Math.PI * 2;
      k.within([0, 0, 0], [0, 0, a], () => {
        const blade = new THREE.Shape([[-0.09, 0.62], [0.09, 0.62], [0.23, 1.62], [-0.23, 1.62]].map(([x, y]) => new THREE.Vector2(x, y)));
        k.cut(blade, 0.03, i % 3 ? 0xe8dcc4 : 0xc33a2a, { rot: [0, 0.45, 0], finish: 'metal', roughness: 0.5, metalness: 0.25, bevel: 0.006 });
        if (i % 3 === 0) k.strut([0, 0.05, 0], [0, 1.45, 0], 0.02, C.iron, iron);
      });
    }
    k.pole(0.15, 0.15, 0.22, C.brass, [0, 0, 0.02], [Math.PI / 2, 0, 0], { finish: 'metal' });
  });
  put(group, wheel, 0, 5.75, 0.55);
  return { group, wheel };
}

export const well = (): THREE.Mesh =>
  prop('gulch:well', (k) => {
    for (let r = 0; r < 4; r++) {
      const n = 15;
      for (let i = 0; i < n; i++) {
        const a = ((i + (r % 2) * 0.5) / n) * Math.PI * 2;
        k.plank([0.34, 0.215, 0.26 + k.roll() * 0.05], shade([C.stone, 0xa58c7a, 0xc7ad96][(i * 7 + r) % 3], 0.9 + k.roll() * 0.2), [Math.sin(a) * 0.76, 0.11 + r * 0.21, Math.cos(a) * 0.76], [k.jitter(0.05), a, k.jitter(0.05)], { finish: 'stone', bevel: 0.05 });
      }
    }
    k.pole(0.66, 0.66, 0.04, 0x1f5a72, [0, 0.55, 0], [0, 0, 0], { finish: 'plain', roughness: 0.04, seg: 28 });
    for (let i = 0; i < 12; i++) k.plank([0.44, 0.08, 0.32], C.timber, [Math.sin(i * 0.5236) * 0.78, 0.9, Math.cos(i * 0.5236) * 0.78], [0, i * 0.5236, 0]);
    for (const x of [-0.82, 0.82]) k.plank([0.13, 1.7, 0.13], C.timber, [x, 1.65, 0], [0, 0, 0], { bevel: 0.025 });
    k.pole(0.08, 0.08, 1.7, C.timberDark, [0, 1.95, 0], [0, 0, Math.PI / 2]);
    for (let i = 0; i < 6; i++) k.add(new THREE.TorusGeometry(0.09, 0.022, 6, 14), C.rope, { at: [-0.13 + i * 0.05, 1.95, 0], rot: [0, Math.PI / 2, 0], finish: 'fabric' });
    k.pole(0.014, 0.014, 0.6, C.rope, [0.1, 1.62, 0.08], [0, 0, 0], { finish: 'fabric', seg: 6 });
    k.within([0.1, 1.08, 0.08], [0, 0, 0], () => {
      k.pole(0.17, 0.13, 0.26, 0xa86a3a, [0, 0.13, 0]);
      for (const y of [0.05, 0.21]) k.metal(new THREE.TorusGeometry(0.15 + y * 0.1, 0.014, 6, 20), C.iron, { at: [0, y, 0], rot: [Math.PI / 2, 0, 0] });
    });
    k.tube([[0.88, 1.95, 0], [1.02, 1.95, 0], [1.02, 1.7, 0], [1.16, 1.7, 0]], 0.02, C.iron, iron);
    for (const s of [-1, 1]) k.within([0, 2.88, 0], [0, (s * Math.PI) / 2, 0], () => k.shingles(1.6, 1.15, 0xb3472c, [0, -0.36, 0.44], [0.68, 0, 0], { tile: 0.22 }));
    k.plank([0.14, 0.08, 1.66], shade(0xb3472c, 0.7), [0, 2.93, 0]);
  });

export const hitchingRail = (): THREE.Mesh =>
  prop('gulch:hitch', (k) => {
    for (const x of [-0.95, 0.95]) {
      k.pole(0.085, 0.1, 1.1, C.timber, [x, 0.52, 0]);
      k.metal(new THREE.TorusGeometry(0.07, 0.015, 6, 16), C.iron, { at: [x, 0.7, 0.1] });
    }
    k.pole(0.07, 0.07, 2.3, C.timberPale, [0, 0.95, 0], [0, 0, Math.PI / 2]);
    k.add(new THREE.TorusGeometry(0.1, 0.018, 6, 18), C.rope, { at: [0.3, 0.92, 0], rot: [0, Math.PI / 2, 0], finish: 'fabric' });
  });

export const trough = (): THREE.Mesh =>
  prop('gulch:trough', (k) => {
    const color = 0x99633a;
    for (const z of [-0.3, 0.3]) for (let i = 0; i < 2; i++) k.plank([1.6, 0.24, 0.07], shade(color, 0.9 + k.roll() * 0.25), [0, 0.2 + i * 0.25, z]);
    for (const x of [-0.72, 0.72]) k.plank([0.08, 0.5, 0.56], color, [x, 0.32, 0]);
    for (const x of [-0.55, 0.55]) k.plank([0.12, 0.12, 0.8], C.timberDark, [x, 0.06, 0]);
    k.plank([1.42, 0.05, 0.54], 0x2b7f9c, [0, 0.46, 0], [0, 0, 0], { finish: 'plain', roughness: 0.04 });
  });

/** Handbills and one very large reward. */
export const wantedBoard = (): THREE.Mesh =>
  prop('gulch:wanted', (k) => {
    for (const x of [-0.78, 0.78]) k.plank([0.12, 2.05, 0.12], C.timber, [x, 1.02, 0], [0, 0, 0], { bevel: 0.025 });
    for (let i = 0; i < 4; i++) k.plank([1.6, 0.28, 0.06], shade(C.timberPale, 0.8 + k.roll() * 0.25), [0, 0.85 + i * 0.29, 0]);
    k.shingles(1.9, 0.5, 0x7c4a30, [0, 2.12, 0.05], [0.35, 0, 0], { tile: 0.2 });
    const paper = { finish: 'fabric' } as const;
    k.within([-0.34, 1.32, 0.045], [0, 0, 0.05], () => {
      k.plank([0.62, 0.84, 0.02], 0xf4e2b4, [0, 0, 0], [0, 0, 0], paper);
      k.letters('WANTED', 0.13, 0x7d2320, [0, 0.31, 0.01], { depth: 0.008, maxW: 0.52 });
      // The Grudge, unmistakably.
      k.add(new THREE.SphereGeometry(0.17, 20, 14), 0x8a1f4a, { at: [0, 0, 0.012], scale: [1.1, 1, 0.12] });
      for (const s of [-1, 1]) {
        k.add(new THREE.ConeGeometry(0.05, 0.16, 12), 0xe8d0a0, { at: [s * 0.16, 0.15, 0.015], rot: [0, 0, -s * 0.6], scale: [1, 1, 0.2] });
        k.add(new THREE.SphereGeometry(0.04, 12, 10), 0xfff2b0, { at: [s * 0.065, 0.02, 0.035], scale: [1, 0.8, 0.2] });
      }
      k.letters('$ 4 $', 0.12, 0x7d2320, [0, -0.32, 0.01], { depth: 0.008 });
    });
    for (const [x, y, r, w] of [[0.32, 1.46, -0.07, 0.4], [0.42, 1.02, 0.06, 0.34]] as const) {
      k.plank([w, w * 1.15, 0.02], 0xefdcae, [x, y, 0.045], [0, 0, r], paper);
      for (let i = 0; i < 4; i++) k.plank([w * 0.7, 0.02, 0.01], 0x7a5a40, [x, y + w * 0.3 - i * w * 0.2, 0.057], [0, 0, r], paper);
    }
  });

/** Lamp post with a hanging lantern. */
export function streetLamp(): { group: THREE.Group; glow: THREE.Sprite } {
  const group = new THREE.Group();
  group.add(
    prop('gulch:lamp', (k) => {
      k.turned([[0.17, 0], [0.17, 0.08], [0.1, 0.16], [0.07, 0.4], [0.055, 1.2], [0.045, 2.5], [0.07, 2.56], [0.001, 2.66]], C.iron, iron);
      k.tube([[0, 2.35, 0], [0.12, 2.62, 0], [0.38, 2.66, 0], [0.46, 2.5, 0]], 0.024, C.iron, iron);
      k.tube([[0, 2, 0], [0.16, 2.16, 0], [0.24, 2.42, 0]], 0.016, C.iron, iron);
      lantern(k, [0.46, 2.18, 0], 1.05);
    }),
  );
  return { group, glow: put(group, halo(1.7, 0.75), 0.46, 2.18, 0) };
}

export const coveredWagon = (): THREE.Mesh =>
  prop('gulch:wagon', (k) => {
    const blue = 0x2b6a7c;
    k.plank([1.3, 0.1, 3], C.timberDark, [0, 0.78, 0]);
    for (const x of [-1, 1]) for (let i = 0; i < 2; i++) k.plank([0.07, 0.27, 3.05], shade(blue, 0.92 + k.roll() * 0.2), [x * 0.67, 0.95 + i * 0.28, 0], [0, 0, -x * 0.08]);
    for (const z of [-1.5, 1.5]) for (let i = 0; i < 2; i++) k.plank([1.34, 0.27, 0.07], blue, [0, 0.95 + i * 0.28, z]);
    // Billowing bonnet pulled tight over five hoops.
    const cover: Sdf = (x, y, z) => {
      const t = z / 1.85;
      const hoop = Math.cos(z * 4.2) ** 2 * 0.055;
      const rx = 0.86 + hoop + t * t * 0.06;
      const ry = 1.18 + hoop + t * t * 0.12;
      const d = (Math.hypot(x / rx, Math.max(0, y - 1.35) / ry) - 1) * 0.86;
      const shell = Math.abs(d) - 0.045;
      return Math.max(shell, Math.abs(z) - 1.75, 1.28 - y);
    };
    k.sculpt(cover, C.canvas, { cell: 0.055, min: [-1.1, 1.2, -1.85], max: [1.1, 2.85, 1.85], finish: 'fabric' });
    k.add(new THREE.SphereGeometry(0.7, 20, 14), 0x3a2820, { at: [0, 1.5, 0], scale: [0.95, 0.9, 2], finish: 'plain' });
    for (const [z, r] of [[-1.05, 0.62], [1.05, 0.52]] as const) {
      k.pole(0.05, 0.05, 1.8, C.iron, [0, r, z], [0, 0, Math.PI / 2], iron);
      for (const s of [-1, 1]) k.within([s * 0.86, r, z], [0, (s * Math.PI) / 2, 0], () => wagonWheel(k, r, 0xb0402a));
    }
    k.strut([0, 0.55, 1.4], [0, 0.12, 3.3], 0.06, C.timber);
    k.pole(0.04, 0.04, 1.1, C.timber, [0, 0.16, 3.1], [0, 0, Math.PI / 2]);
    k.within([-0.84, 0.72, 0], [0, 0, 0], () => barrel(k, 0x8f552c, 0.62));
  });

/** Wall tent with a sluice, a gold pan and a pick outside. */
export const tent = (): THREE.Mesh =>
  prop('gulch:tent', (k) => {
    const canvas: Sdf = (x, y, z) => {
      const sag = Math.cos((z / 1.35) * Math.PI) * 0.03 + 0.05 * (1 - y / 1.8);
      const w = Math.max(0.02, (1.75 - y) * 0.72 - sag);
      const outer = (Math.abs(x) - w) * 0.8;
      const body = Math.max(outer, Math.abs(z) - 1.3 + 0.03 * Math.sin(x * 9), -y);
      const mouth = Math.max((Math.abs(x) - (1.25 - y) * 0.42) * 0.8, 0.25 - z);
      return Math.max(body, -mouth);
    };
    k.sculpt(canvas, 0xe6cf9e, { cell: 0.055, min: [-1.45, -0.05, -1.45], max: [1.45, 1.85, 1.45], finish: 'fabric' });
    for (const z of [-1.36, 1.36]) k.pole(0.04, 0.045, 1.95, C.timber, [0, 0.95, z]);
    for (const s of [-1, 1]) for (const z of [-1.2, 1.2]) {
      k.strut([s * 0.55, 0.95, z], [s * 1.75, 0.05, z * 1.25], 0.012, C.rope, { finish: 'fabric', seg: 5 });
      k.pole(0.03, 0.015, 0.25, C.timberPale, [s * 1.77, 0.08, z * 1.26], [0, 0, -s * 0.4], { seg: 8 });
    }
    k.plank([0.7, 0.12, 1.3], 0x9c3427, [0, 0.08, 0.75], [0, 0, 0], { finish: 'fabric', bevel: 0.05 });
    // Sluice box.
    k.within([2, 0.42, 0.2], [0.16, 0.15, 0], () => {
      k.plank([0.5, 0.05, 2.1], C.timberPale, [0, 0, 0]);
      for (const x of [-0.26, 0.26]) k.plank([0.05, 0.26, 2.1], C.timber, [x, 0.1, 0]);
      k.plank([0.44, 0.03, 2.05], 0x3a93ab, [0, 0.06, 0], [0, 0, 0], { finish: 'plain', roughness: 0.05 });
      for (let i = 0; i < 6; i++) k.plank([0.44, 0.06, 0.04], C.timberDark, [0, 0.06, -0.8 + i * 0.32]);
      for (let i = 0; i < 9; i++) k.add(new THREE.DodecahedronGeometry(0.035, 0), 0xffc42e, { at: [k.jitter(0.18), 0.09, k.jitter(0.9)], finish: 'metal', roughness: 0.2, glow: 0.3 });
    });
    for (const z of [-0.7, 0.9]) k.plank([0.6, 0.5, 0.08], C.timber, [2, 0.2, 0.2 + z]);
    k.turned([[0.001, 0.02], [0.2, 0.02], [0.32, 0.11], [0.34, 0.1], [0.21, 0], [0.001, 0]], 0x77727e, { ...iron, at: [1.25, 0.02, 1.55], seg: 28 });
    for (let i = 0; i < 6; i++) k.add(new THREE.DodecahedronGeometry(0.04, 0), 0xffc42e, { at: [1.25 + k.jitter(0.12), 0.06, 1.55 + k.jitter(0.12)], finish: 'metal', roughness: 0.2, glow: 0.3 });
  });

/** Ring of stones, crossed logs, a coffee pot on a tripod. */
export function campfire(): { group: THREE.Group; flame: THREE.Object3D; glow: THREE.Sprite; smoke: Plume } {
  const group = new THREE.Group();
  group.add(
    prop('gulch:fire', (k) => {
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2;
        k.plank([0.26, 0.2 + k.roll() * 0.08, 0.2], shade(C.stone, 0.75 + k.roll() * 0.35), [Math.cos(a) * 0.56, 0.08, Math.sin(a) * 0.56], [k.jitter(0.3), a, k.jitter(0.3)], { finish: 'stone', bevel: 0.07 });
      }
      for (let i = 0; i < 5; i++) {
        const a = i * 1.2566;
        k.strut([Math.cos(a) * 0.42, 0.06, Math.sin(a) * 0.42], [Math.cos(a + 0.4) * -0.05, 0.42, Math.sin(a + 0.4) * -0.05], 0.065, 0x4a2c1e, { seg: 10 });
      }
      for (let i = 0; i < 9; i++) k.add(new THREE.DodecahedronGeometry(0.07, 0), 0xff5a14, { at: [k.jitter(0.24), 0.07, k.jitter(0.24)], glow: 2 });
      for (const a of [0.4, 2.5]) {
        k.within([Math.cos(a) * 1.5, 0.21, Math.sin(a) * 1.5], [0, -a + Math.PI / 2, 0], () => {
          k.pole(0.21, 0.22, 1.5, 0x6e4630, [0, 0, 0], [0, 0, Math.PI / 2], { seg: 20 });
          for (const s of [-1, 1]) k.pole(0.17, 0.17, 0.03, 0xc99a66, [s * 0.75, 0, 0], [0, 0, Math.PI / 2]);
        });
      }
      for (let i = 0; i < 3; i++) k.strut([Math.cos(i * 2.094 + 0.5) * 0.7, 0, Math.sin(i * 2.094 + 0.5) * 0.7], [0, 1.5, 0], 0.02, C.iron, { ...iron, seg: 6 });
      k.pole(0.01, 0.01, 0.5, C.iron, [0, 1.25, 0], [0, 0, 0], { ...iron, seg: 6 });
      k.turned([[0.001, 0], [0.13, 0], [0.14, 0.05], [0.1, 0.26], [0.08, 0.28], [0.001, 0.33]], 0x3f6f9c, { finish: 'plain', roughness: 0.2, at: [0, 0.72, 0], seg: 24 });
      k.strut([0.1, 0.8, 0], [0.22, 0.96, 0], 0.025, 0x3f6f9c, { finish: 'plain', rEnd: 0.015, seg: 8 });
    }),
  );
  const flame = prop('gulch:flame', (k) => {
    for (const [r, h, c, n] of [[0.17, 0.72, 0xff5a10, 5], [0.1, 0.5, 0xffb020, 4]] as const) {
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2;
        const tip: V3 = [Math.cos(a + 0.8) * 0.07, h * (0.8 + k.roll() * 0.4), Math.sin(a + 0.8) * 0.07];
        k.sculpt(blend(0.08, limb([Math.cos(a) * r, 0.05, Math.sin(a) * r], tip, 0.1, 0.012)), c, { cell: 0.035, min: [-0.35, -0.08, -0.35], max: [0.35, h * 1.3, 0.35], glow: 2.4 });
      }
    }
  });
  flame.castShadow = false;
  put(group, flame, 0, 0.1, 0);
  const glow = put(group, halo(2.6, 0.6, 0xff7a24), 0, 0.5, 0);
  const smoke = new Plume({ count: 7, size: 0.4, rise: 3, rate: 0.17, color: 0xa79a98, drift: [0.35, 0, -0.1], opacity: 0.5 });
  put(group, smoke.group, 0, 1.1, 0);
  return { group, flame, glow, smoke };
}

/** Rocky knoll with a timbered adit, headframe and spoil heaps. */
export const mine = (): THREE.Mesh =>
  prop('gulch:mine', (k) => {
    const hump: Sdf = blend(1.1, (x, y, z) => (Math.hypot(x / 3.4, y / 2.9, (z + 0.6) / 2.7) - 1) * 2.7, (x, y, z) => (Math.hypot((x + 1) / 1.9, (y - 1.6) / 2, (z + 1) / 1.7) - 1) * 1.7);
    const adit: Sdf = (x, y, z) => Math.max(Math.hypot(Math.max(0, Math.abs(x) - 0.4), Math.max(0, y - 1.25)) - 0.42, -0.4 - z);
    const bedH = 0.6;
    const sdf: Sdf = (x, y, z) => {
      const v = y / bedH + noise(x * 0.4, y * 0.2, z * 0.4) * 1.4;
      const f = v - Math.floor(v);
      const ledge = f * (1 - smooth(f, 0.72, 1)) * 0.26;
      return Math.max(hump(x, y, z) + ledge - (noise(x * 1.3, y * 1.3, z * 1.3) - 0.5) * 0.7, -adit(x, y, z)) * 0.6;
    };
    const paint = strata(bedH, 0.6);
    k.rock(sdf, { cell: 0.13, min: [-4.2, -0.3, -4], max: [4.2, 4.6, 2.9] }, (c, x, y, z, up, open) => {
      paint(c, x, y, z, up, open);
      if (adit(x, y, z) < 0.06) c.multiplyScalar(0.1 + 0.4 * Math.max(0, z - 1.2));
    });
    for (const [z, h] of [[2.35, 2.05], [1.5, 1.95]]) {
      for (const x of [-0.92, 0.92]) k.plank([0.28, h, 0.28], C.timber, [x, h / 2, z], [0, 0, x * 0.07], { bevel: 0.05 });
      k.plank([2.5, 0.3, 0.34], C.timber, [0, h + 0.06, z], [0, 0, 0.02], { bevel: 0.05 });
    }
    for (const x of [-0.6, 0, 0.6]) k.plank([0.5, 0.08, 1.3], C.timberPale, [x, 2.2, 1.9], [0, k.jitter(0.05), 0]);
    k.plank([1.6, 0.52, 0.09], 0x5a3a2c, [0, 2.68, 2.5], [-0.12, 0, 0.03], { bevel: 0.03 });
    k.letters('MINE', 0.36, 0xffc64a, [0, 2.68, 2.56], { rot: [-0.12, 0, 0.03] });
    lantern(k, [0.62, 1.68, 2.62], 0.85);
    // Headframe over the shaft.
    k.within([-0.9, 3.15, -1], [0, 0.3, 0], () => {
      for (const x of [-0.6, 0.6]) for (const z of [-0.6, 0.6]) k.strut([x * 1.35, -0.5, z * 1.35], [x * 0.55, 2.3, z * 0.55], 0.085, C.timberPale);
      for (const y of [0.4, 1.3]) for (const s of [-1, 1]) {
        const r = 0.72 - y * 0.16;
        k.strut([-r, y, s * r], [r, y + 0.7, s * (r - 0.1)], 0.04, C.timber);
        k.strut([s * r, y, -r], [s * (r - 0.1), y + 0.7, r], 0.04, C.timber);
      }
      k.plank([1, 0.14, 1], C.timber, [0, 2.34, 0]);
      k.within([0, 2.78, 0], [0, 0, 0], () => wagonWheel(k, 0.46, 0x6e6976));
      k.pole(0.018, 0.018, 2.8, C.rope, [0.44, 1.35, 0], [0, 0, 0], { finish: 'fabric', seg: 6 });
    });
    // Spoil, ore and things best kept away from the campfire.
    for (let i = 0; i < 26; i++) {
      const [x, z] = [2.4 + k.jitter(0.7), 2.4 + k.jitter(0.5)];
      k.add(new THREE.DodecahedronGeometry(0.17 + k.roll() * 0.14, 0), i % 6 ? shade(0x9b5a40, 0.75 + k.roll() * 0.5) : 0xffc22e, { at: [x, 0.1 + Math.max(0, 0.6 - Math.hypot(x - 2.4, z - 2.4)) * k.roll(), z], rot: [i, i * 2, 0], finish: i % 6 ? 'stone' : 'metal', glow: i % 6 ? 0 : 0.2 });
    }
    k.within([-2.05, 0, 2.5], [0, 0.4, 0], () => {
      crate(k, 0.62, 0xb8452c);
      k.letters('TNT', 0.2, C.cream, [0, 0.33, 0.37], { depth: 0.02 });
      for (let i = 0; i < 6; i++) k.pole(0.05, 0.05, 0.36, 0xd03a26, [-0.16 + (i % 3) * 0.13, 0.7, -0.08 + Math.floor(i / 3) * 0.14], [0.1, 0, k.jitter(0.12)], { finish: 'fabric' });
    });
    k.strut([1.32, 0, 2.75], [1.18, 1.15, 2.55], 0.03, C.timberPale, { seg: 10 });
    k.tube([[0.82, 0.95, 2.5], [1.18, 1.17, 2.55], [1.56, 1.05, 2.6]], 0.035, 0x77727e, iron);
  });

export const mineCart = (): THREE.Mesh =>
  prop('gulch:cart', (k) => {
    const tub: Sdf = (x, y, z) => {
      const flare = 0.36 + (y - 0.3) * 0.28;
      const outer = block([0, 0.62, 0], [flare + 0.2, 0.34, flare], 0.06)(x, y, z);
      return Math.max(outer, -block([0, 0.75, 0], [flare + 0.13, 0.36, flare - 0.07], 0.05)(x, y, z)) * 0.85;
    };
    k.sculpt(tub, 0x6f6472, { cell: 0.035, min: [-0.85, 0.2, -0.65], max: [0.85, 1.05, 0.65], finish: 'metal', roughness: 0.55, metalness: 0.4 });
    for (const x of [-0.45, 0.45]) k.plank([0.06, 0.62, 1], C.iron, [x, 0.64, 0], [0, 0, 0], iron);
    for (let i = 0; i < 22; i++) k.add(new THREE.DodecahedronGeometry(0.12 + k.roll() * 0.07, 0), i % 3 ? 0xffc22e : 0x8a5a48, { at: [k.jitter(0.42), 0.88 + k.roll() * 0.18, k.jitter(0.28)], rot: [i, i * 1.7, 0], finish: i % 3 ? 'metal' : 'stone', roughness: 0.25, glow: i % 3 ? 0.18 : 0 });
    for (const x of [-0.34, 0.34]) for (const z of [-0.34, 0.34]) k.pole(0.17, 0.17, 0.08, 0x4a4552, [x, 0.27, z], [Math.PI / 2, 0, 0], { ...iron, seg: 24 });
  });

export const mineRails = (): THREE.Mesh =>
  prop('gulch:minerails', (k) => {
    for (let i = 0; i < 6; i++) k.plank([0.22, 0.09, 1.05], C.timberDark, [-1.9 + i * 0.52, 0.03, 0], [0, k.jitter(0.06), 0]);
    for (const z of [-0.34, 0.34]) k.plank([3.1, 0.07, 0.06], 0x8a7f86, [-0.5, 0.1, z], [0, 0, 0], { finish: 'metal', roughness: 0.4 });
    k.plank([0.24, 0.5, 1], C.timber, [1.05, 0.25, 0], [0, 0, 0], { bevel: 0.05 });
  });

/** Split-rail fence along x. */
export const fence = (len: number): THREE.Mesh =>
  prop(`gulch:fence:${len.toFixed(2)}`, (k) => {
    const n = Math.max(1, Math.round(len / 1.5));
    for (let i = 0; i <= n; i++) k.pole(0.08, 0.1, 1.15, C.timber, [-len / 2 + (i / n) * len, 0.5, 0], [k.jitter(0.05), 0, k.jitter(0.05)], { seg: 10 });
    for (let i = 0; i < n; i++) for (const y of [0.36, 0.66, 0.93]) k.strut([-len / 2 + (i / n) * len - 0.1, y + k.jitter(0.035), 0.06], [-len / 2 + ((i + 1) / n) * len + 0.1, y + k.jitter(0.035), 0.06], 0.05, shade(C.timberPale, 0.85 + k.roll() * 0.25), { seg: 7 });
  });

/** Round pen with a gate standing open toward +z. */
export const corral = (r: number): THREE.Mesh =>
  prop(`gulch:corral:${r}`, (k) => {
    const n = Math.round((Math.PI * 2 * r) / 1.5);
    for (let i = 0; i < n; i++) {
      const a = Math.PI / 2 + ((i + 0.5) / n) * Math.PI * 2;
      const b = Math.PI / 2 + ((i + 1.5) / n) * Math.PI * 2;
      k.pole(0.09, 0.11, 1.25, C.timber, [Math.cos(a) * r, 0.55, Math.sin(a) * r], [k.jitter(0.05), 0, k.jitter(0.05)], { seg: 10 });
      const open = i === n - 1;
      for (const y of [0.36, 0.68, 0.98]) {
        const end: V3 = open ? [Math.cos(a) * r - 0.2, y, Math.sin(a) * r + 1.35] : [Math.cos(b) * r, y + k.jitter(0.04), Math.sin(b) * r];
        k.strut([Math.cos(a) * r, y + k.jitter(0.04), Math.sin(a) * r], end, 0.052, shade(C.timberPale, 0.85 + k.roll() * 0.25), { seg: 7 });
      }
    }
  });

/** Pole with crossarm and glass insulators; wires hang from (±0.5, 4.15). */
export const telegraphPole = (): THREE.Mesh =>
  prop('gulch:telegraph', (k) => {
    k.pole(0.08, 0.12, 4.5, 0x6e4a32, [0, 2.2, 0], [0, 0, 0], { seg: 14 });
    k.plank([1.4, 0.12, 0.12], 0x6e4a32, [0, 4, 0.08]);
    for (const s of [-1, 1]) {
      k.strut([0, 3.6, 0.08], [s * 0.42, 3.95, 0.08], 0.02, C.iron, iron);
      k.turned([[0.001, 0.15], [0.045, 0.13], [0.035, 0.08], [0.06, 0.03], [0.05, 0]], 0x4fc2b0, { finish: 'plain', roughness: 0.08, at: [s * 0.5, 4.06, 0.08], seg: 14 });
    }
  });

/** Timber gateway carrying the town's name over the trail. */
export const gateway = (): THREE.Mesh =>
  prop('gulch:gateway', (k) => {
    for (const x of [-2.9, 2.9]) {
      k.pole(0.24, 0.3, 4.9, C.timber, [x, 2.4, 0], [0, 0, 0], { seg: 20 });
      for (const y of [1, 3.2]) k.metal(new THREE.TorusGeometry(0.285 - y * 0.012, 0.03, 8, 28), C.iron, { at: [x, y, 0], rot: [Math.PI / 2, 0, 0], scale: [1, 1, 2] });
      for (let i = 0; i < 7; i++) k.plank([0.4, 0.3 + k.roll() * 0.12, 0.34], shade(C.stone, 0.8 + k.roll() * 0.3), [x + Math.cos(i * 0.9) * 0.36, 0.14, Math.sin(i * 0.9) * 0.36], [0, i * 0.9, k.jitter(0.12)], { finish: 'stone', bevel: 0.09 });
      k.strut([x, 3.5, 0], [x - Math.sign(x) * 0.85, 4.35, 0], 0.09, C.timberPale);
      lantern(k, [x - Math.sign(x) * 0.5, 3.35, 0.25], 0.95);
    }
    k.pole(0.2, 0.22, 7.2, C.timber, [0, 4.55, 0], [0, 0, Math.PI / 2], { seg: 20 });
    for (const s of [-1, 1]) k.pole(0.17, 0.17, 0.03, 0xc99a66, [s * 3.61, 4.55, 0], [0, 0, Math.PI / 2]);
    // Hanging board, planks and carved letters.
    for (const y of [-0.24, 0.24]) k.plank([4.7, 0.46, 0.12], shade(0x7a4526, 0.92 + k.roll() * 0.2), [0, 3.72 + y, 0.02], [0, 0, 0], { bevel: 0.03 });
    for (const y of [3.22, 4.22]) k.plank([4.84, 0.08, 0.2], C.brass, [0, y, 0.02], [0, 0, 0], { finish: 'metal', roughness: 0.35 });
    k.letters('DUSTY GULCH', 0.6, 0xffcf6a, [0, 3.72, 0.09], { maxW: 4.3, depth: 0.07 });
    for (const x of [-1.9, 1.9]) k.pole(0.02, 0.02, 0.4, C.iron, [x, 4.35, 0.02], [0, 0, 0], iron);
    // Longhorn skull at the crown.
    k.within([0, 4.98, 0.2], [0, 0, 0], () => {
      const bone = 0xf0e2c6;
      const skull = carve(0.04, blend(0.1, limb([0, 0.1, 0], [0, -0.42, 0.1], 0.19, 0.1), block([0, 0.12, 0], [0.22, 0.12, 0.1], 0.08)), limb([-0.13, 0.05, 0.16], [-0.13, 0.03, 0.3], 0.06, 0.07), limb([0.13, 0.05, 0.16], [0.13, 0.03, 0.3], 0.06, 0.07), limb([0, -0.4, 0.16], [0, -0.36, 0.3], 0.03, 0.05));
      k.sculpt(skull, bone, { cell: 0.03, min: [-0.32, -0.6, -0.25], max: [0.32, 0.35, 0.3], finish: 'plaster' });
      for (const s of [-1, 1]) k.sculpt(blend(0.05, limb([s * 0.18, 0.16, 0], [s * 0.62, 0.14, 0], 0.075, 0.06), limb([s * 0.62, 0.14, 0], [s * 0.95, 0.44, 0.05], 0.06, 0.015)), 0xd9c39a, { cell: 0.03, min: [s > 0 ? 0.08 : -1, 0, -0.12], max: [s > 0 ? 1 : -0.08, 0.5, 0.15], roughness: 0.35 });
    });
  });

/** Sun-bleached skull and ribs, half swallowed by the sand. */
export const bones = (): THREE.Mesh =>
  prop('gulch:bones', (k) => {
    const bone = 0xf0e2c6;
    const skull = carve(0.04, blend(0.12, limb([0, 0.16, -0.1], [0, 0.1, 0.42], 0.21, 0.11), block([0, 0.2, -0.16], [0.24, 0.13, 0.12], 0.08)), limb([-0.15, 0.3, 0], [-0.2, 0.42, 0.02], 0.06, 0.08), limb([0.15, 0.3, 0], [0.2, 0.42, 0.02], 0.06, 0.08));
    k.sculpt(skull, bone, { cell: 0.032, min: [-0.35, -0.12, -0.36], max: [0.35, 0.5, 0.58], finish: 'plaster' });
    for (const s of [-1, 1]) k.tube([[s * 0.2, 0.26, -0.18], [s * 0.6, 0.3, -0.24], [s * 0.85, 0.62, -0.2]], 0.045, 0xd9c39a, { roughness: 0.35 });
    for (let i = 0; i < 6; i++) for (const s of [-1, 1]) {
      const r = 0.52 - Math.abs(i - 2) * 0.06;
      k.tube([[s * 0.05, 0.1, -0.9 - i * 0.27], [s * r, r * 0.72, -0.86 - i * 0.27], [s * r * 0.75, r * 1.45, -0.82 - i * 0.27]], 0.034, bone, { finish: 'plaster', seg: 10 });
    }
    for (let i = 0; i < 10; i++) k.plank([0.14, 0.13, 0.14], bone, [0, 0.08, -0.65 - i * 0.2], [0, 0.4, 0], { finish: 'plaster', bevel: 0.04 });
  });

/** Hilltop graveyard; the crosses lean the way the wind blows. */
export const bootHill = (): THREE.Mesh =>
  prop('gulch:boothill', (k) => {
    const h = (x: number, z: number) => Math.max(0, 1.25 * (1 - (x / 4.9) ** 2 - (z / 3.9) ** 2));
    const mound: Sdf = (x, y, z) => (y - 1.25 * (1 - (x / 4.9) ** 2 - (z / 3.9) ** 2) - (noise(x, 1, z) - 0.5) * 0.12) * 0.7;
    const [lo, hi] = [new THREE.Color(0xd9ae7a), new THREE.Color(0xe4c090)];
    k.rock((x, y, z) => Math.max(mound(x, y, z), -0.4 - y), { cell: 0.2, min: [-5.4, -0.3, -4.4], max: [5.4, 1.6, 4.4] }, (c, _x, y, _z, _up, open) => void c.copy(lo).lerp(hi, y).multiplyScalar(0.7 + open * 0.3), { finish: 'earth' });
    for (let i = 0; i < 9; i++) {
      const [x, z] = [-2.7 + (i % 5) * 1.35 + (i > 4 ? 0.65 : 0), i > 4 ? 1.1 : -0.8];
      k.within([x, h(x, z), z], [0, k.jitter(0.25), k.jitter(0.14)], () => {
        if (i % 3 === 1) {
          k.plank([0.12, 1.1, 0.09], C.grey, [0, 0.5, 0]);
          k.plank([0.62, 0.12, 0.08], C.grey, [0, 0.74, 0.02]);
        } else {
          const slab = new THREE.Shape();
          slab.moveTo(-0.3, -0.1);
          slab.lineTo(-0.3, 0.55);
          if (i % 3) slab.absarc(0, 0.55, 0.3, Math.PI, 0, true);
          else {
            slab.quadraticCurveTo(-0.22, 0.72, 0, 0.92);
            slab.quadraticCurveTo(0.22, 0.72, 0.3, 0.55);
          }
          slab.lineTo(0.3, -0.1);
          k.cut(slab, 0.16, 0xa59a9c, { at: [0, 0, -0.08], finish: 'stone', bevel: 0.03 });
          for (let j = 0; j < 3; j++) k.plank([0.32 - j * 0.06, 0.03, 0.02], 0x6f6468, [0, 0.55 - j * 0.12, 0.085], [0, 0, 0], { finish: 'plain' });
        }
        k.add(new THREE.SphereGeometry(0.4, 18, 12), 0x9a7150, { at: [0, 0.02, 0.62], scale: [0.75, 0.24, 1.3], finish: 'earth' });
      });
    }
    for (const x of [-0.85, 0.85]) k.plank([0.17, 2.2, 0.17], C.timberDark, [x, 1.1, 3.7], [0, 0, 0], { bevel: 0.03 });
    k.plank([2.3, 0.52, 0.1], 0x5a3a2c, [0, 2.1, 3.7], [0, 0, 0.03], { bevel: 0.03 });
    k.letters('BOOT HILL', 0.3, C.cream, [0, 2.1, 3.76], { maxW: 2, rot: [0, 0, 0.03] });
  });

/** Spring-fed pool; the water sits a little below the sand. */
export function pool(): THREE.Mesh {
  const geo = new THREE.CircleGeometry(POND.r + 0.5, 56);
  geo.rotateX(-Math.PI / 2);
  geo.scale(1, 1, 0.8);
  const water = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: 0x1f8a99, roughness: 0.05, metalness: 0.1, transparent: true, opacity: 0.86 }));
  water.receiveShadow = true;
  water.position.set(POND.x, -0.12, POND.z);
  return water;
}

/** Reeds, bulrushes and lily pads for the pool's edge. */
export const reeds = (): THREE.Mesh =>
  prop('gulch:reeds', (k) => {
    for (let i = 0; i < 80; i++) {
      const a = k.roll() * Math.PI * 2;
      if (Math.sin(a) > 0.35 && i % 3) continue;
      const r = POND.r + 0.1 + k.jitter(0.35);
      const [x, z] = [Math.cos(a) * r, Math.sin(a) * r * 0.8];
      const h = 0.7 + k.roll() * 0.8;
      const lean = k.jitter(0.25);
      k.strut([x, -0.1, z], [x + lean, h, z + k.jitter(0.15)], 0.026, i % 2 ? 0x5f8f3a : 0x86a84a, { finish: 'foliage', rEnd: 0.008, seg: 5 });
      if (i % 5 === 0) k.pole(0.055, 0.055, 0.3, 0x6b3f24, [x + lean * 0.95, h + 0.02, z], [0, 0, 0], { finish: 'fur', seg: 12 });
    }
    for (let i = 0; i < 7; i++) {
      const a = i * 2.4;
      const r = 0.8 + (i % 3) * 0.6;
      const pad = new THREE.Shape();
      pad.absarc(0, 0, 0.3 + (i % 2) * 0.08, 0.25, Math.PI * 2 - 0.25);
      pad.lineTo(0, 0);
      k.cut(pad, 0.03, 0x4f9a48, { at: [Math.cos(a) * r, -0.1, Math.sin(a) * r * 0.8], rot: [-Math.PI / 2, 0, a], bevel: 0.008, roughness: 0.35 });
      if (i % 3 === 0) for (let p = 0; p < 8; p++) k.add(new THREE.SphereGeometry(0.07, 12, 8), 0xffa8c4, { at: [Math.cos(a) * r + Math.cos(p * 0.785) * 0.07, 0, Math.sin(a) * r * 0.8 + Math.sin(p * 0.785) * 0.07], scale: [1, 1.3, 1] });
    }
  });

/** Tall pole with a pennant that streams from it. */
export function flagpole(): { group: THREE.Group; flag: THREE.Object3D } {
  const group = new THREE.Group();
  group.add(
    prop('gulch:flagpole', (k) => {
      k.pole(0.045, 0.08, 5.2, C.white, [0, 2.6, 0], [0, 0, 0], { seg: 14 });
      k.add(new THREE.SphereGeometry(0.11, 18, 14), C.brass, { at: [0, 5.26, 0], finish: 'metal', roughness: 0.2 });
      k.plank([0.5, 0.18, 0.5], C.stone, [0, 0.08, 0], [0, 0, 0], { finish: 'stone', bevel: 0.05 });
    }),
  );
  const cloth: Sdf = ripple((x, y, z) => Math.max(Math.abs(z - Math.sin(x * 4.2) * 0.1 * x) - 0.04, Math.abs(y) - (0.42 - x * 0.12), -x, x - 1.75 + Math.abs(y) * -1) * 0.7, () => 0);
  const cream = new THREE.Color(C.cream);
  const flag = prop('gulch:flag', (k) => void k.sculpt(cloth, 0xb02a20, { cell: 0.05, min: [-0.05, -0.5, -0.32], max: [2.2, 0.5, 0.32], finish: 'fabric', paint: (c, x, y) => { if (Math.hypot(x - 0.55, y) < 0.2 || Math.abs(y) > 0.36 - x * 0.12) c.copy(cream); } }));
  put(group, flag, 0.03, 4.65, 0);
  return { group, flag };
}
