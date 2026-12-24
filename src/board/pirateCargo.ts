import * as THREE from 'three';
import { Model } from '../render/model';
import { bead, boards, bx, chance, cloth, cyl, gold, GOLD, iron, IRON, Paint, prop, rod, ROPE, slack, surface, tinted, Wood, wood, type P3 } from './pirateKit';

/** Barrels, crates, guns and dockside clutter. */

/** Coopered barrel: bulging staves, iron hoops, a bung. */
export function barrel(): THREE.Group {
  return prop('barrel', () => {
    const m = new Model();
    const n = 14;
    const r = (v: number) => 0.27 + Math.sin(v * Math.PI) * 0.075;
    for (let i = 0; i < n; i++) {
      const a0 = (i / n) * Math.PI * 2;
      const da = ((Math.PI * 2) / n) * 0.94;
      m.add(surface((u, v) => [Math.sin(a0 + da * u) * r(v), v * 0.8, Math.cos(a0 + da * u) * r(v)], 2, 7), Wood.warm, { ...wood, paint: tinted(0.84 + chance(i, 21) * 0.34) });
    }
    m.add(new THREE.CylinderGeometry(0.262, 0.262, 0.76, 14, 1, true), 0x24130b, { at: [0, 0.4, 0] });
    for (const y of [0.03, 0.765]) m.add(cyl(0.262, 0.262, 0.03, 20), Wood.mid, { ...wood, grain: 'x', at: [0, y, 0] });
    for (const v of [0.08, 0.28, 0.72, 0.92]) m.add(new THREE.CylinderGeometry(r(v) + 0.014, r(v) + 0.014, 0.055, 26, 1, true), IRON, { ...iron, at: [0, v * 0.8, 0] });
    m.add(bead(0.035), Wood.dark, { at: [0, 0.4, 0.345] });
    return m;
  });
}

/** Slatted crate with a braced frame, stenciled with a gull's footprint. */
export function crate(size = 0.7): THREE.Group {
  const g = prop('crate', () => {
    const m = new Model();
    m.add(new THREE.BoxGeometry(0.88, 0.88, 0.88), 0x2e1a0f, { at: [0, 0.5, 0] });
    const faces: [P3, P3][] = [[[0, 0.5, 0.45], [0, 0, 0]], [[0, 0.5, -0.45], [0, Math.PI, 0]], [[0.45, 0.5, 0], [0, Math.PI / 2, 0]], [[-0.45, 0.5, 0], [0, -Math.PI / 2, 0]], [[0, 0.95, 0], [-Math.PI / 2, 0, 0]]];
    faces.forEach(([at, rot], f) => {
      boards(m, at, 0.9, 0.9, Wood.light, { n: 5, rot, across: f % 2 === 0, depth: 0.05 });
      const e = new THREE.Euler(...rot);
      const place = (x: number, y: number): P3 => {
        const v = new THREE.Vector3(x, y, 0.04).applyEuler(e);
        return [at[0] + v.x, at[1] + v.y, at[2] + v.z];
      };
      for (const s of [-1, 1]) {
        m.add(bx(0.12, 1, 0.06, 0.015), Wood.mid, { ...wood, at: place(s * 0.44, 0), rot });
        m.add(bx(0.76, 0.12, 0.06, 0.015), Wood.mid, { ...wood, grain: 'x', at: place(0, s * 0.44), rot });
        for (const t of [-1, 1]) m.add(bead(0.02), IRON, { ...iron, at: place(s * 0.44, t * 0.44) });
      }
    });
    return m;
  });
  g.scale.setScalar(size);
  return g;
}

/** Sea chest banded in brass; open ones brim with gold and gems. */
export function chest(open = false): THREE.Group {
  return prop(`chest:${open}`, () => {
    const m = new Model();
    const W = 1;
    const D = 0.64;
    boards(m, [0, 0.27, D / 2], W, 0.5, Wood.warm, { across: true, n: 3 });
    boards(m, [0, 0.27, -D / 2], W, 0.5, Wood.warm, { across: true, n: 3, rot: [0, Math.PI, 0] });
    for (const s of [-1, 1]) boards(m, [s * W * 0.5, 0.27, 0], D, 0.5, Wood.warm, { across: true, n: 3, rot: [0, (s * Math.PI) / 2, 0] });
    m.add(bx(W, 0.05, D), 0x24130b, { at: [0, open ? 0.4 : 0.05, 0] });
    for (const x of [-0.5, 0.5]) for (const z of [-1, 1]) m.add(bx(0.11, 0.55, 0.11, 0.02), GOLD, { ...gold, at: [x, 0.27, (z * D) / 2] });
    for (const y of [0.04, 0.5]) for (const z of [-1, 1]) m.add(bx(W, 0.07, 0.09, 0.015), GOLD, { ...gold, at: [0, y, (z * D) / 2] });
    // Barrel-topped lid, staved like the box.
    const tilt = open ? -1.75 : 0;
    const hinge = new THREE.Vector3(0, 0.53, -D / 2);
    const lid = (x: number, a: number, r: number): P3 => {
      const v = new THREE.Vector3(x, Math.sin(a) * r * 0.85, -Math.cos(a) * r + D / 2).applyAxisAngle(new THREE.Vector3(1, 0, 0), tilt).add(hinge);
      return [v.x, v.y, v.z];
    };
    for (let i = 0; i < 6; i++) m.add(surface((u, v) => lid((u - 0.5) * W, ((i + 0.03 + (1 - v) * 0.94) / 6) * Math.PI, D * 0.52), 2, 3), Wood.mid, { ...wood, grain: 'x', paint: tinted(0.85 + chance(i, 77) * 0.3) });
    for (const x of [-0.5, 0, 0.5]) m.add(surface((u, v) => lid(x + (u - 0.5) * 0.1, (1 - v) * Math.PI, D * 0.55), 1, 14), GOLD, gold);
    for (const x of [-0.5, 0.5]) m.add(surface((u, v) => lid(x, u * Math.PI, D * 0.52 * v), 14, 1), Wood.warm, wood);
    const lk = open ? lid(0, Math.PI, D * 0.58) : ([0, 0.5, D / 2 + 0.05] as P3);
    m.add(bx(0.2, 0.22, 0.08, 0.03), GOLD, { ...gold, at: lk });
    m.add(bead(0.032), 0x1a1018, { at: [lk[0], lk[1], lk[2] + 0.035] });
    if (open) {
      m.add(new THREE.SphereGeometry(0.46, 24, 12), 0xe09a1c, { at: [0, 0.4, 0], scale: [0.98, 0.55, 0.62], ...gold });
      for (let i = 0; i < 70; i++) {
        const a = i * 2.39996;
        const r = Math.sqrt(i / 70);
        const x = Math.cos(a) * r * 0.42;
        const z = Math.sin(a) * r * 0.25;
        m.add(cyl(0.06, 0.06, 0.018, 10), GOLD, { ...gold, at: [x, 0.42 + Math.sqrt(Math.max(0, 1 - r * r)) * 0.24, z], rot: [chance(i) - 0.5, 0, chance(i, 2) - 0.5] });
      }
      const gems: [number, number, number, number][] = [[-0.2, 0.68, 0.06, 0xff2d55], [0.14, 0.7, 0.05, 0x2fd0ff], [0.3, 0.6, 0.12, 0x34e07a], [-0.02, 0.66, 0.16, 0xb45cff]];
      for (const [x, y, z, c] of gems) m.add(new THREE.OctahedronGeometry(0.085), c, { at: [x, y, z], rot: [0.5, x * 9, 0.3], roughness: 0.06, glow: 0.35 });
    }
    return m;
  }, true);
}

/** Gun on a ship's carriage, muzzle toward +z. `cannonParts` adds it to a bigger model. */
export function cannonParts(m: Model, [ox, oy, oz]: P3, ry: number): void {
  const c = Math.cos(ry);
  const s = Math.sin(ry);
  const at = (x: number, y: number, z: number): P3 => [ox + x * c + z * s, oy + y, oz - x * s + z * c];
  const profile = [[0, -0.5], [0.05, -0.55], [0.08, -0.5], [0.05, -0.44], [0.17, -0.42], [0.21, -0.36], [0.2, -0.1], [0.215, -0.08], [0.215, -0.03], [0.17, 0], [0.145, 0.5], [0.17, 0.54], [0.18, 0.62], [0.15, 0.68], [0.1, 0.68], [0.09, 0.55], [0, 0.5]].map(([x, y]) => new THREE.Vector2(x, y));
  const tube = new THREE.LatheGeometry(profile, 22).rotateX(Math.PI / 2 - 0.1);
  m.add(tube, IRON, { ...iron, roughness: 0.38, at: at(0, 0.5, 0.15), rot: [0, ry, 0] });
  for (const x of [-1, 1]) {
    m.add(bx(0.1, 0.28, 0.85, 0.03), Paint.crimson, { ...wood, at: at(x * 0.24, 0.3, 0), rot: [0, ry, 0] });
    m.add(bx(0.1, 0.16, 0.4, 0.03), Paint.crimson, { ...wood, at: at(x * 0.24, 0.48, 0.2), rot: [0, ry, 0] });
    for (const z of [-0.28, 0.3]) {
      m.add(cyl(0.15, 0.15, 0.09, 16).rotateZ(Math.PI / 2), Wood.dark, { ...wood, at: at(x * 0.36, 0.15, z), rot: [0, ry, 0] });
      m.add(bead(0.045), GOLD, { ...gold, at: at(x * 0.42, 0.15, z) });
    }
  }
  m.add(bx(0.42, 0.07, 0.8, 0.02), Wood.mid, { ...wood, at: at(0, 0.2, 0), rot: [0, ry, 0] });
}

export function cannon(): THREE.Group {
  return prop('cannon', () => {
    const m = new Model();
    cannonParts(m, [0, 0, 0], 0);
    return m;
  });
}

/** Pyramid of shot in a rope ring. */
export function cannonballs(): THREE.Group {
  return prop('cannonballs', () => {
    const m = new Model();
    for (const [n, y] of [[3, 0.14], [2, 0.36], [1, 0.58]]) for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) m.add(new THREE.SphereGeometry(0.14, 16, 12), IRON, { ...iron, roughness: 0.35, at: [(i - (n - 1) / 2) * 0.28, y, (j - (n - 1) / 2) * 0.28] });
    m.add(new THREE.TorusGeometry(0.58, 0.045, 8, 26), ROPE, { ...cloth, at: [0, 0.04, 0], rot: [Math.PI / 2, 0, 0] });
    return m;
  });
}

export function anchor(): THREE.Group {
  return prop('anchor', () => {
    const m = new Model();
    m.add(new THREE.CapsuleGeometry(0.075, 1.35, 6, 14), IRON, { ...iron, at: [0, 0.85, 0] });
    m.add(new THREE.TorusGeometry(0.17, 0.045, 10, 22), IRON, { ...iron, at: [0, 1.74, 0] });
    m.add(cyl(0.07, 0.07, 1.05, 14).rotateZ(Math.PI / 2), Wood.warm, { ...wood, grain: 'x', at: [0, 1.42, 0] });
    for (const s of [-1, 1]) {
      m.add(new THREE.TorusGeometry(0.08, 0.022, 4, 14), GOLD, { ...gold, at: [s * 0.4, 1.42, 0], rot: [0, Math.PI / 2, 0] });
      m.add(new THREE.ConeGeometry(0.19, 0.34, 4), IRON, { ...iron, at: [s * 0.61, 0.62, 0], rot: [0, Math.PI / 4, s * -0.5], scale: [1, 1, 0.55] });
    }
    m.add(new THREE.TorusGeometry(0.6, 0.075, 10, 26, Math.PI * 0.9), IRON, { ...iron, at: [0, 0.75, 0], rot: [0, 0, Math.PI * 1.05] });
    slack(m, [0, 1.8, 0.05], [0.9, 0.04, 0.6], 0.25, 0.04);
    return m;
  });
}

export function coil(): THREE.Group {
  return prop('coil', () => {
    const m = new Model();
    for (let i = 0; i < 4; i++) m.add(new THREE.TorusGeometry(0.31 - (i % 2) * 0.025, 0.05, 8, 24), ROPE, { ...cloth, at: [0, 0.05 + i * 0.085, 0], rot: [Math.PI / 2, 0, 0], paint: tinted(0.88 + chance(i, 4) * 0.2) });
    slack(m, [0.3, 0.3, 0], [0.75, 0.04, 0.35], 0.03, 0.045);
    return m;
  });
}

/** Net slung over a drying frame, hung with cork floats and the day's catch. */
export function netRack(): THREE.Group {
  return prop('netrack', () => {
    const m = new Model();
    for (const x of [-1, 1]) {
      rod(m, [x, 0, -0.35], [x, 1.6, 0], 0.06, Wood.dark, { finish: 'wood', seg: 8 });
      rod(m, [x, 0, 0.35], [x, 1.6, 0], 0.06, Wood.dark, { finish: 'wood', seg: 8 });
    }
    rod(m, [-1.2, 1.55, 0], [1.2, 1.55, 0], 0.05, Wood.mid, { finish: 'wood', seg: 8 });
    const at = (u: number, v: number): P3 => [(u - 0.5) * 1.9, 1.56 - Math.abs(v - 0.25) * 1.5 - Math.sin(u * Math.PI * 3) * 0.06, (v - 0.25) * 0.9 + 0.05];
    for (let i = 0; i <= 14; i++) for (let j = 0; j < 9; j++) {
      if (i < 14) rod(m, at(i / 14, j / 9), at((i + 1) / 14, (j + 1) / 9), 0.011, 0x2f7f7a, { seg: 3 });
      if (i > 0) rod(m, at(i / 14, j / 9), at((i - 1) / 14, (j + 1) / 9), 0.011, 0x2f7f7a, { seg: 3 });
    }
    for (let i = 0; i < 6; i++) m.add(new THREE.SphereGeometry(0.08, 12, 8), i % 2 ? Paint.crimson : Paint.mustard, { at: at(i / 5, 1), scale: [1.3, 1, 1] });
    for (let i = 0; i < 3; i++) {
      const p = at(0.25 + i * 0.25, 0.62);
      m.add(new THREE.SphereGeometry(0.1, 12, 8), 0x9fb6c8, { at: [p[0], p[1], p[2] + 0.08], scale: [0.7, 1.9, 0.4], roughness: 0.25, metalness: 0.3 });
      m.add(new THREE.ConeGeometry(0.08, 0.12, 6), 0x7f98ac, { at: [p[0], p[1] - 0.2, p[2] + 0.08], scale: [1, 1, 0.3], roughness: 0.3 });
    }
    return m;
  });
}
