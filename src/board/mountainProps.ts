import * as THREE from 'three';
import { Model, modelMesh } from '../render/model';
import { starShape } from '../render/props';
import { bevelBox, bevelCylinder } from '../render/refine';
import { ball, blend, carve, ellipsoid, limb, plane, ripple, type Sdf } from '../render/sculpt';
import { glowSprite, Smoke } from './decor';
import {
  Assembly, bead, C, chimney, door, drift, footing, gableEnd, icicle, IRONY, jitter, lightString, litWindow, log, logWalls, lumps,
  model, pillow, shared, signBoard, snowPaint, SNOWY, snowyRoof, strut, WOODY,
} from './mountainKit';

/*
 * Set pieces for Frostbite Peak. Builders return groups facing +z (toward
 * the board camera). Each static body is one cached mesh; moving parts are
 * separate children handed back to the board.
 */

const smooth = THREE.MathUtils.smoothstep;
type P3 = [number, number, number];

const LIGHTS = [0xff4b4b, 0xffc93c, 0x3fc4ff, 0xb768ff, 0x4be08a] as const;

function put<T extends THREE.Object3D>(parent: THREE.Object3D, o: T, x = 0, y = 0, z = 0, ry = 0): T {
  o.position.set(x, y, z);
  if (ry) o.rotation.y = ry;
  parent.add(o);
  return o;
}

/* ------------------------------------------------------------------ */
/* Buildings                                                           */
/* ------------------------------------------------------------------ */

interface ChaletOpts {
  w: number;
  d: number;
  h: number;
  wall: number;
  roof: number;
  sign?: string;
  chimney?: boolean;
  shutters?: number;
  /** What hangs in the gable to say what the place is. */
  crest?: 'pretzel' | 'skis' | 'moon' | 'heart';
}

/** Snowbound log chalet with lit windows, shingled roof and a stone chimney. */
export function chalet(o: ChaletOpts): { group: THREE.Group; chimneyTop: THREE.Vector3 | null } {
  const g = new THREE.Group();
  const { w, d, h } = o;
  const pitch = w * 0.62;
  const fz = d / 2 + 0.14;
  const shutters = o.shutters ?? o.roof;
  const tall = h > 3;
  const chimX = w * 0.24;
  const chimTop = h + pitch * 0.95;
  g.add(
    model(`chalet:${JSON.stringify(o)}`, () => {
      const a = new Assembly();
      const m = new Model();
      footing(m, w + 0.34, d + 0.34, 0.36);
      logWalls(m, w, d, 0.34, h - 0.34, o.wall);
      for (const s of [-1, 1]) gableEnd(m, w + 0.1, pitch, h, s * (d / 2 + 0.02), o.wall);
      m.add(bevelBox(w + 0.5, 0.17, 0.24, 0.04, 1), C.timber, { ...WOODY, grain: 'x', at: [0, h + 0.02, d / 2 + 0.06] });
      door(m, [0, 0.36, fz], 0.74, 1.26, shutters, o.roof);
      m.add(bevelBox(1.2, 0.18, 0.5, 0.05, 1), C.stone, { finish: 'stone', at: [0, 0.16, fz + 0.28] });
      m.add(bevelBox(1.5, 0.14, 0.5, 0.05, 1), C.stone, { finish: 'stone', at: [0, 0.04, fz + 0.55] });
      for (const s of [-1, 1]) {
        litWindow(m, [s * w * 0.335, 1.24, fz], 0.44, 0.58, { shutters: undefined, box: s < 0 ? C.red : 0xffb1d0 });
        // Side windows, turned to face outward.
        const side = new Model();
        litWindow(side, [0, 1.35, 0], 0.62, 0.62, { shutters });
        a.add(side, [s * (w / 2 + 0.14), 0, 0.1], [0, (s * Math.PI) / 2, 0]);
        const heap = new Model();
        drift(heap, [0, 0, 0], d * 0.9, 0.34, w + s);
        a.add(heap, [s * (w / 2 + 0.3), 0.02, 0], [0, (s * Math.PI) / 2, 0]);
        // Porch lanterns.
        m.add(bevelBox(0.13, 0.17, 0.13, 0.03, 1), 0xffc65c, { at: [s * 0.62, 1.56, fz + 0.14], glow: 1.6 });
        m.add(new THREE.ConeGeometry(0.12, 0.1, 12), C.iron, { ...IRONY, at: [s * 0.62, 1.69, fz + 0.14] });
      }
      if (tall) {
        // Balcony under the eaves.
        for (const s of [-1, 1]) litWindow(m, [s * w * 0.24, h - 0.62, fz], 0.56, 0.72, { shutters });
        m.add(bevelBox(w * 0.92, 0.12, 0.7, 0.03, 1), C.logDark, { ...WOODY, grain: 'x', at: [0, h - 1.22, fz + 0.3] });
        for (let i = 0; i < 9; i++) m.add(bevelBox(0.09, 0.42, 0.05, 0.015, 1), i % 2 ? shutters : C.cream, { ...WOODY, at: [(i / 8 - 0.5) * w * 0.86, h - 0.96, fz + 0.62] });
        m.add(bevelBox(w * 0.94, 0.08, 0.11, 0.025, 1), C.timber, { ...WOODY, grain: 'x', at: [0, h - 0.72, fz + 0.62] });
        pillow(m, [0, h - 0.66, fz + 0.62], [w * 0.45, 0.07, 0.08], 4, 0.05);
      }
      crest(m, o.crest, [0, h + pitch * 0.42, d / 2 + 0.16]);
      if (o.chimney) chimney(m, chimX, -d * 0.16, h, chimTop, 0.56);
      lightString(m, [-w / 2 - 0.3, h - 0.02, d / 2 + 0.44], [0, h + pitch - 0.26, d / 2 + 0.44], 0.1, 8, LIGHTS);
      lightString(m, [0, h + pitch - 0.26, d / 2 + 0.44], [w / 2 + 0.3, h - 0.02, d / 2 + 0.44], 0.1, 8, LIGHTS);
      drift(m, [-w * 0.42, 0, fz + 0.16], w * 0.34, 0.26, w);
      drift(m, [w * 0.42, 0, fz + 0.16], w * 0.34, 0.3, w + 2);
      a.add(m);
      return a.add(snowyRoof({ w, d, y: h, pitch, color: o.roof, seed: w * 3 + h + d, cover: [0.6 + jitter(w + h) * 0.25, 0.58 + jitter(w * 5) * 0.28] }));
    }),
  );
  if (o.sign) {
    const s = signBoard(o.sign, Math.min(w * 0.62, 1.9), 0.36, { px: 84 });
    put(g, s, 0, tall ? h - 1.55 : h + 0.02, fz + (tall ? 0.72 : 0.2));
  }
  return { group: g, chimneyTop: o.chimney ? new THREE.Vector3(chimX, chimTop + 0.5, -d * 0.16) : null };
}

/** Emblem over the door. */
function crest(m: Model, kind: ChaletOpts['crest'], at: P3): void {
  const [x, y, z] = at;
  if (kind === 'pretzel') {
    const pts = [[-0.16, -0.24], [0.08, -0.05], [0.29, 0.13], [0.16, 0.3], [0, 0.15], [-0.16, 0.3], [-0.29, 0.13], [-0.08, -0.05], [0.16, -0.24]];
    m.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(([a, b], i) => new THREE.Vector3(a, b, Math.sin(i * 1.4) * 0.03))), 64, 0.062, 14), 0xc46a22, { at: [x, y, z + 0.06], roughness: 0.28 });
    for (let i = 0; i < 14; i++) m.add(new THREE.BoxGeometry(0.025, 0.025, 0.025, 2, 1, 1), 0xffffff, { at: [x + (jitter(i) - 0.5) * 0.5, y + 0.12 + (jitter(i + 40) - 0.5) * 0.3, z + 0.12] });
  } else if (kind === 'skis') {
    for (const s of [-1, 1]) {
      m.add(bevelBox(0.1, 1.05, 0.04, 0.018, 1), s > 0 ? C.red : C.gold, { at: [x, y, z + 0.05 + s * 0.025], rot: [0, 0, s * 0.72], roughness: 0.2 });
      m.add(bead(0.05, 2), C.cream, { at: [x - s * 0.36, y + 0.4, z + 0.08], scale: [1, 1, 0.4] });
    }
  } else if (kind === 'moon') {
    const disc = new THREE.Shape();
    disc.absarc(0, 0, 0.3, 0.9, Math.PI * 2 - 0.9, false);
    disc.absarc(0.17, 0, 0.24, Math.PI * 2 - 1.55, 1.55, true);
    m.add(new THREE.ExtrudeGeometry(disc, { depth: 0.05, bevelSize: 0.02, bevelThickness: 0.02, bevelSegments: 3 }), C.gold, { at: [x - 0.03, y, z], metalness: 0.75, roughness: 0.2, glow: 0.2 });
  } else if (kind === 'heart') {
    const h = new THREE.Shape();
    h.moveTo(0, -0.26);
    h.bezierCurveTo(-0.46, 0.06, -0.24, 0.38, 0, 0.14);
    h.bezierCurveTo(0.24, 0.38, 0.46, 0.06, 0, -0.26);
    m.add(new THREE.ExtrudeGeometry(h, { depth: 0.05, bevelSize: 0.02, bevelThickness: 0.02, bevelSegments: 3 }), C.red, { at: [x, y, z], roughness: 0.25 });
  } else if (y > 0) litWindow(m, [x, y - 0.12, z - 0.05], 0.4, 0.4, {});
}

/** The great lodge: stone below, logs above, a glowing glass gable and a deck. */
export function lodge(): { group: THREE.Group; chimneyTop: THREE.Vector3 } {
  const g = new THREE.Group();
  const w = 6.4;
  const d = 4.2;
  const h = 2.7;
  const pitch = 3.7;
  const fz = d / 2 + 0.16;
  const cx = -w * 0.29;
  g.add(
    model('lodge', () => {
      const a = new Assembly();
      const m = new Model();
      footing(m, w + 0.4, d + 0.4, 0.6);
      logWalls(m, w, d, 0.5, h - 0.5, C.log, 0.17);
      for (const s of [-1, 1]) gableEnd(m, w + 0.1, pitch, h, s * (d / 2), s > 0 ? C.logDark : C.log);

      // Glass gable: three tiers of warm panes behind heavy timber.
      const glass = new THREE.Shape([new THREE.Vector2(-2.2, 0), new THREE.Vector2(2.2, 0), new THREE.Vector2(0, 2.55)]);
      const ember = new THREE.Color(0xff7420);
      m.add(new THREE.ShapeGeometry(glass, 1), 0xffc561, { at: [0, h + 0.28, d / 2 + 0.09], glow: 1.1, roughness: 0.15, paint: (c, x, y) => void c.lerp(ember, 0.5 * smooth(Math.abs(x) * 0.5 + y * 0.2, 0.2, 1.1)) });
      for (const y of [0, 0.85, 1.7]) {
        const half = 2.2 * (1 - y / 2.55) + 0.08;
        m.add(bevelBox(half * 2, 0.13, 0.17, 0.03, 1), C.cream, { ...WOODY, grain: 'x', at: [0, h + 0.28 + y, d / 2 + 0.15] });
      }
      for (let i = -3; i <= 3; i++) {
        const x = i * 0.62;
        const top = 2.55 * (1 - Math.abs(x) / 2.2);
        m.add(bevelBox(i ? 0.07 : 0.15, top, 0.13, 0.02, 1), C.cream, { ...WOODY, at: [x, h + 0.28 + top / 2, d / 2 + 0.14] });
      }
      for (const s of [-1, 1]) strut(m, [s * 2.3, h + 0.26, d / 2 + 0.16], [0, h + 2.95, d / 2 + 0.16], 0.09, C.timber, WOODY);
      m.add(bevelBox(w + 0.8, 0.24, 0.34, 0.06, 2), C.timber, { ...WOODY, grain: 'x', at: [0, h + 0.05, d / 2 + 0.12] });

      // Double doors under a porch, flanked by tall windows.
      for (const s of [-1, 1]) {
        door(m, [s * 0.43, 0.62, fz], 0.72, 1.5, 0x8c2f38);
        litWindow(m, [s * 2.15, 1.55, fz], 1.05, 0.95, { shutters: 0x8c2f38, box: C.red });
        const side = new Model();
        for (const x of [-1, 1]) litWindow(side, [x * 1, 1.6, 0], 0.7, 0.8, { shutters: 0x8c2f38 });
        a.add(side, [s * (w / 2 + 0.17), 0, 0], [0, (s * Math.PI) / 2, 0]);
        const heap = new Model();
        drift(heap, [0, 0, 0], d, 0.5, s + 5);
        a.add(heap, [s * (w / 2 + 0.36), 0, 0], [0, (s * Math.PI) / 2, 0]);
      }

      // Deck: planks, log posts, rails with snow, steps.
      const dz = fz + 0.95;
      const dw = w + 1.2;
      for (let i = 0; i < 7; i++) m.add(bevelBox(dw, 0.09, 0.235, 0.02, 1), C.log, { ...WOODY, grain: 'x', at: [0, 0.6, fz + 0.12 + i * 0.25], paint: (c) => void c.multiplyScalar(0.8 + jitter(i * 3) * 0.35) });
      m.add(bevelBox(dw, 0.22, 0.12, 0.03, 1), C.logDark, { ...WOODY, grain: 'x', at: [0, 0.46, fz + 1.76] });
      for (const s of [-1, 1]) {
        for (let i = 0; i < 4; i++) log(m, [s * (0.95 + i * 0.95), 0.62, dz + 0.78], 1.5, 0.085, 'y', C.logDark);
        for (const y of [0.92, 1.24]) log(m, [s * 2.38, y, dz + 0.78], 2.95, 0.06, 'x', C.log);
        for (let i = 0; i < 3; i++) for (const k of [-1, 1]) strut(m, [s * (1.42 + i * 0.95) - k * 0.38, 0.72, dz + 0.78], [s * (1.42 + i * 0.95) + k * 0.38, 1.2, dz + 0.78], 0.03, C.log, WOODY);
        pillow(m, [s * 2.38, 1.31, dz + 0.78], [1.4, 0.09, 0.11], s, 0.06);
        for (let i = 0; i < 4; i++) pillow(m, [s * (0.95 + i * 0.95), 1.4, dz + 0.78], [0.14, 0.09, 0.14], i, 0.035);
        pillow(m, [s * 3.1, 0.68, dz + 0.3], [0.55, 0.16, 0.42], s + 8, 0.07);
      }
      for (let i = 0; i < 3; i++) m.add(bevelBox(1.7, 0.17, 0.34, 0.04, 1), C.stone, { finish: 'stone', at: [0, 0.46 - i * 0.17, dz + 0.98 + i * 0.28] });

      // Skis and poles leaning by the door.
      [[-1.28, C.red], [-1.14, C.red], [1.14, C.blue], [1.28, C.blue]].forEach(([x, c], i) => ski(m, [x, 0.62, fz + 0.2], 1.62, c, i < 2 ? 0.05 : -0.05));
      chimney(m, cx, -0.5, h, h + 4.1, 0.86);
      crestShield(m, [0, h + 3.2, d / 2 + 0.32]);
      lightString(m, [-w / 2 - 0.34, h + 0.02, d / 2 + 0.46], [0, h + pitch - 0.22, d / 2 + 0.46], 0.14, 18, LIGHTS);
      lightString(m, [0, h + pitch - 0.22, d / 2 + 0.46], [w / 2 + 0.34, h + 0.02, d / 2 + 0.46], 0.14, 18, LIGHTS);
      a.add(m);
      return a.add(snowyRoof({ w, d, y: h, pitch, color: 0x7d2b52, over: 0.5, seed: 4, cover: [0.72, 0.64], cell: 0.085 }));
    }),
  );
  put(g, signBoard('SKI LODGE', 2.5, 0.5, { px: 88 }), 0, h + 0.04, d / 2 + 0.38);
  return { group: g, chimneyTop: new THREE.Vector3(cx, h + 4.6, -0.5) };
}

/** Upright ski, tip up, base at `at`. */
function ski(m: Model, at: P3, len: number, color: number, lean: number): void {
  const [x, y, z] = at;
  const s = new THREE.Shape();
  s.moveTo(-0.055, 0);
  s.lineTo(0.055, 0);
  s.lineTo(0.042, len * 0.5);
  s.lineTo(0.06, len * 0.9);
  s.quadraticCurveTo(0.05, len, 0, len * 1.03);
  s.quadraticCurveTo(-0.05, len, -0.06, len * 0.9);
  s.lineTo(-0.042, len * 0.5);
  const stripe = new THREE.Color(C.cream);
  m.add(new THREE.ExtrudeGeometry(s, { depth: 0.018, bevelSize: 0.008, bevelThickness: 0.008, bevelSegments: 2, curveSegments: 8 }), color, {
    at: [x, y, z], rot: [-0.1, 0, lean], roughness: 0.18, paint: (c, _x, yy) => void (yy > len * 0.99 && c.copy(stripe)),
  });
  m.add(bevelBox(0.1, 0.2, 0.07, 0.02, 1), C.iron, { at: [x, y + len * 0.45, z + 0.0], rot: [-0.1, 0, lean], roughness: 0.4 });
}

/** The lodge's own badge: a peak under a star. */
function crestShield(m: Model, at: P3): void {
  const [x, y, z] = at;
  m.add(bevelCylinder(0.3, 0.3, 0.08, 40, 0.03), 0x234a86, { at, rot: [Math.PI / 2, 0, 0], roughness: 0.25 });
  m.add(new THREE.TorusGeometry(0.3, 0.035, 12, 40), C.gold, { at: [x, y, z + 0.03], metalness: 0.75, roughness: 0.2, glow: 0.12 });
  const pk = new THREE.Shape([new THREE.Vector2(-0.22, -0.14), new THREE.Vector2(0.22, -0.14), new THREE.Vector2(0.08, 0.06), new THREE.Vector2(0.03, 0.0), new THREE.Vector2(-0.06, 0.13)]);
  m.add(new THREE.ExtrudeGeometry(pk, { depth: 0.03, bevelSize: 0.008, bevelThickness: 0.008, bevelSegments: 2 }), C.snow, { at: [x, y, z + 0.04] });
  m.add(new THREE.ExtrudeGeometry(starShape(0.075), { depth: 0.02, bevelEnabled: false }), C.gold, { at: [x + 0.12, y + 0.14, z + 0.045], glow: 0.6 });
}

/** Hot cocoa stand: striped scalloped awning, copper urn, steaming mugs. */
export function cocoaStand(): { group: THREE.Group; steam: Smoke } {
  const g = new THREE.Group();
  g.add(
    model('cocoa', () => {
      const m = new Model();
      for (let i = 0; i < 9; i++) m.add(bevelBox(0.2, 0.94, 0.1, 0.02, 1), C.log, { ...WOODY, at: [(i - 4) * 0.21, 0.49, 0.42], paint: (c) => void c.multiplyScalar(0.8 + jitter(i) * 0.35) });
      for (const s of [-1, 1]) m.add(bevelBox(0.1, 0.94, 0.86, 0.02, 1), C.logDark, { ...WOODY, at: [s * 0.93, 0.49, 0] });
      m.add(bevelBox(2.16, 0.1, 1.12, 0.035, 2), C.logDark, { ...WOODY, grain: 'x', at: [0, 1.0, 0.04] });
      for (const x of [-0.96, 0.96]) for (const z of [-0.36, 0.44]) log(m, [x, 1.25, z], 2.5, 0.055, 'y', C.timber);
      // Awning: curved stripes ending in scallops.
      const n = 8;
      for (let i = 0; i < n; i++) {
        const cw = 2.4 / n;
        const x = -1.2 + (i + 0.5) * cw;
        const c = i % 2 ? C.cream : C.red;
        const strip = new THREE.PlaneGeometry(cw, 1, 3, 12);
        const p = strip.getAttribute('position');
        for (let v = 0; v < p.count; v++) {
          const k = 0.5 - p.getY(v);
          p.setXYZ(v, p.getX(v), 2.72 - k * k * 0.42 - k * 0.14 + 0.03 * Math.cos((p.getX(v) / cw) * Math.PI), -0.52 + k * 1.24);
        }
        strip.computeVertexNormals();
        for (const dy of [0, -0.03]) m.add(strip, c, { at: [x, dy, 0], finish: 'fabric' });
        const back = strip.clone();
        back.scale(-1, 1, 1);
        back.computeVertexNormals();
        m.add(back, c, { at: [x, -0.035, 0], finish: 'fabric' });
        m.add(bevelCylinder(cw / 2 - 0.004, cw / 2 - 0.004, 0.035, 20, 0.012), c, { at: [x, 2.13, 0.73], rot: [Math.PI / 2, 0, 0], scale: [1, 1, 1.1], finish: 'fabric' });
      }
      const s = blend(0.2, ellipsoid([-0.5, 2.72, -0.3], [0.75, 0.16, 0.34]), ellipsoid([0.55, 2.73, -0.26], [0.7, 0.19, 0.36]), ellipsoid([0, 2.68, 0], [0.55, 0.13, 0.3]));
      m.sculpt(ripple(s, lumps(0.015, 3)), C.snow, { ...SNOWY, cell: 0.055, min: [-1.4, 2.4, -0.8], max: [1.4, 3.05, 0.45] });
      // Copper urn with a tap.
      const cu = { metalness: 0.75, roughness: 0.22, glow: 0.05 } as const;
      m.add(new THREE.LatheGeometry([[0, 0], [0.21, 0], [0.24, 0.05], [0.26, 0.26], [0.22, 0.44], [0.12, 0.52], [0.05, 0.54], [0.05, 0.6], [0, 0.62]].map(([x, y]) => new THREE.Vector2(x, y)), 36), 0xd06a35, { ...cu, at: [-0.52, 1.05, 0.02] });
      m.add(new THREE.CapsuleGeometry(0.03, 0.12, 4, 12), C.gold, { ...cu, at: [-0.52, 1.17, 0.31], rot: [Math.PI / 2, 0, 0] });
      // Mugs with whipped cream.
      [C.red, C.blue, C.gold, C.green].forEach((c, i) => {
        const [x, z] = [0.02 + i * 0.24, 0.3 - (i % 2) * 0.16];
        m.add(bevelCylinder(0.085, 0.075, 0.15, 24, 0.018), c, { at: [x, 1.125, z], roughness: 0.18 });
        m.add(new THREE.TorusGeometry(0.045, 0.014, 8, 18), c, { at: [x + 0.09, 1.125, z], roughness: 0.18 });
        m.sculpt(blend(0.03, ball(0, 0, 0, 0.066), ball(0.01, 0.05, 0, 0.042), ball(0, 0.085, 0.01, 0.02)), 0xfff4e4, { at: [x, 1.2, z], cell: 0.018, min: [-0.08, -0.08, -0.08], max: [0.08, 0.12, 0.08] });
      });
      // Marshmallow jar.
      m.add(bevelCylinder(0.12, 0.12, 0.26, 24, 0.03), 0xd8ecf6, { at: [0.72, 1.18, -0.24], roughness: 0.08 });
      m.add(bevelCylinder(0.13, 0.13, 0.05, 24, 0.018), C.red, { at: [0.72, 1.33, -0.24] });
      lightString(m, [-1.16, 2.06, 0.8], [1.16, 2.06, 0.8], 0.12, 9, LIGHTS);
      drift(m, [-0.7, 0, 0.6], 0.9, 0.2, 3);
      drift(m, [0.8, 0, 0.5], 0.7, 0.24, 6);
      return m;
    }),
  );
  put(g, signBoard('COCOA', 1.24, 0.36, { px: 120, bg: '#7a1f35', fg: '#fff0d6', snow: false }), 0, 0.56, 0.52);
  const steam = new Smoke(5, 0.13, 1, 0.45, 0xffffff, new THREE.Vector3(0.12, 0, 0));
  put(g, steam.group, 0.3, 1.3, 0.2);
  return { group: g, steam };
}

/** Fishing hut on runners, with a hole in the ice and a line in the water. */
export function fishingHut(color: number): { group: THREE.Group; bob: THREE.Object3D } {
  const g = new THREE.Group();
  g.add(
    model(`hut:${color}`, () => {
      const a = new Assembly();
      const m = new Model();
      for (const s of [-1, 1]) m.add(bevelBox(0.14, 0.14, 1.7, 0.04, 1), C.timber, { ...WOODY, at: [s * 0.55, 0.07, 0] });
      m.add(bevelBox(1.44, 1.3, 1.22, 0.03, 1), C.timber, { at: [0, 0.8, 0] });
      for (let i = 0; i < 7; i++) for (const s of [-1, 1]) m.add(bevelBox(0.2, 1.3, 0.06, 0.02, 1), color, { ...WOODY, at: [(i - 3) * 0.212, 0.8, s * 0.63], paint: (c) => void c.multiplyScalar(0.8 + jitter(i * 3 + s) * 0.3) });
      for (let i = 0; i < 6; i++) for (const s of [-1, 1]) m.add(bevelBox(0.06, 1.3, 0.2, 0.02, 1), color, { ...WOODY, at: [s * 0.74, 0.8, (i - 2.5) * 0.212], paint: (c) => void c.multiplyScalar(0.8 + jitter(i * 5 + s) * 0.3) });
      gableEnd(m, 1.5, 0.75, 1.44, 0.62, color);
      gableEnd(m, 1.5, 0.75, 1.44, -0.62, color);
      door(m, [-0.28, 0.2, 0.66], 0.5, 1.02, C.logDark);
      litWindow(m, [0.4, 0.98, 0.66], 0.34, 0.34, { box: undefined });
      // Stovepipe.
      m.add(bevelCylinder(0.07, 0.07, 0.7, 18, 0.02), C.iron, { ...IRONY, at: [0.4, 2.15, -0.2] });
      m.add(new THREE.ConeGeometry(0.15, 0.13, 20), C.iron, { ...IRONY, at: [0.4, 2.56, -0.2] });
      // The hole: chipped rim of slush, black water.
      m.sculpt(ripple((x, y, z) => Math.hypot(Math.hypot(x, z) - 0.36, y * 1.3) - 0.085, lumps(0.02, 2)), 0xd6ecf8, { at: [1.06, 0.02, 1.0], cell: 0.035, min: [-0.52, -0.05, -0.52], max: [0.52, 0.14, 0.52], roughness: 0.4 });
      m.add(new THREE.CircleGeometry(0.33, 28), 0x06263c, { at: [1.06, 0.025, 1.0], rot: [-Math.PI / 2, 0, 0], roughness: 0.04 });
      // Bucket of fish, stool, tackle box and the rod.
      m.add(bevelCylinder(0.17, 0.13, 0.28, 24, 0.02), 0x9fb3c8, { finish: 'metal', at: [1.62, 0.15, 0.62] });
      for (let i = 0; i < 3; i++) m.add(bead(0.07, 2), [0x3fa3c8, 0xf08a4b, 0x6fc3a8][i], { at: [1.58 + i * 0.045, 0.34, 0.6 + (i % 2) * 0.05], rot: [0.4 * i, 0, 0.5 - i * 0.4], scale: [0.6, 1.9, 0.9], roughness: 0.2 });
      m.add(bevelCylinder(0.2, 0.2, 0.07, 24, 0.025), C.red, { finish: 'fabric', at: [1.02, 0.36, 0.42] });
      for (let i = 0; i < 3; i++) strut(m, [1.02 + Math.cos(i * 2.1) * 0.12, 0.33, 0.42 + Math.sin(i * 2.1) * 0.12], [1.02 + Math.cos(i * 2.1) * 0.19, 0.02, 0.42 + Math.sin(i * 2.1) * 0.19], 0.02, C.logDark, WOODY);
      strut(m, [1.5, 0.05, 1.5], [1.1, 1.05, 1.06], 0.018, C.log, WOODY);
      m.add(new THREE.CylinderGeometry(0.004, 0.004, 1.0, 5), 0xffffff, { at: [1.09, 0.54, 1.04] });
      a.add(m);
      return a.add(snowyRoof({ w: 1.5, d: 1.24, y: 1.44, pitch: 0.75, color: 0x3a4f8f, over: 0.24, seed: color % 7, cell: 0.055, cover: [0.8, 0.66] }));
    }),
  );
  const bob = put(g, model('bob', () => new Model().add(bead(0.06, 2), C.red, { roughness: 0.15 }).add(bead(0.052, 2), C.cream, { at: [0, 0.022, 0], roughness: 0.15 })), 1.09, 0.05, 1.04);
  return { group: g, bob };
}

/** Igloo of carved ice blocks, lit from inside. */
export function igloo(r = 1.6): THREE.Group {
  const g = new THREE.Group();
  g.add(
    model(`igloo:${r}`, () => {
      const m = new Model();
      const tz = r + 0.35;
      const wall: Sdf = blend(0.12, ball(0, 0, 0, r), (x, y, z) => Math.max(Math.hypot(x, y) - 0.72, Math.abs(z - r * 0.8) - (tz - r * 0.8)) );
      const seams = (x: number, y: number, z: number): number => {
        const d = Math.hypot(x, y, z);
        const inTunnel = z > r * 0.92 && Math.hypot(x, y) < 0.85;
        const el = inTunnel ? (z - r) * 2.6 : (Math.asin(THREE.MathUtils.clamp(y / d, -1, 1)) / (Math.PI / 2)) * Math.round(r * 4.2);
        const row = Math.floor(el);
        const around = inTunnel ? Math.atan2(y, x) * 2.4 : (Math.atan2(x, z) / Math.PI) * Math.max(3, Math.round(r * 5.6 * Math.cos(Math.asin(THREE.MathUtils.clamp(y / d, 0, 1))))) + row * 0.5;
        const e = Math.min(el - row, row + 1 - el) * 0.36;
        const f = around - Math.floor(around);
        return Math.min(e, Math.min(f, 1 - f) * 0.5);
      };
      const body = ripple(wall, (x, y, z) => smooth(seams(x, y, z), 0, 0.09) * 0.055 - 0.03);
      const hollow = carve(0.05, body, limb([0, 0.02, r * 0.4], [0, 0.02, tz + 1], 0.46));
      const blue = new THREE.Color(0x7fb4ea);
      m.sculpt((x, y, z) => Math.max(hollow(x, y, z), -0.1 - y), 0xdfeaf8, {
        cell: r > 1.5 ? 0.055 : 0.045, min: [-r - 0.1, -0.12, -r - 0.1], max: [r + 0.1, r + 0.1, tz + 0.1], roughness: 0.42, finish: 'plaster',
        paint: (c, x, y, z) => void c.lerp(blue, 0.75 * (1 - smooth(seams(x, y, z), 0.0, 0.07))),
      });
      m.add(new THREE.CircleGeometry(0.5, 28), 0xffa544, { at: [0, 0.02, r * 0.55], glow: 1.1 });
      // Wind-packed snow on the crown and round the foot.
      pillow(m, [0, r * 0.97, -r * 0.05], [r * 0.62, r * 0.13, r * 0.58], r, 0.07);
      for (let i = 0; i < 7; i++) {
        const a = 0.9 + (i / 6) * (Math.PI * 2 - 1.8);
        pillow(m, [Math.sin(a) * r, 0.04, Math.cos(a) * r], [0.5, 0.2 + jitter(i) * 0.12, 0.4], i, 0.075);
      }
      return m;
    }),
  );
  return g;
}

/* ------------------------------------------------------------------ */
/* Trees and rocks                                                     */
/* ------------------------------------------------------------------ */

/**
 * Snow-laden conifer, about 1 unit tall per `h`. Every tier is a skirt of
 * drooping boughs with needles along the rim and snow lying on the backs.
 */
export function pineGeometry(seed: number, detail: 'near' | 'far', snow = 1, h = 3.4): THREE.BufferGeometry {
  return shared(`pine:${seed}:${detail}:${snow}:${h}`, () => {
    const m = new Model();
    const big = h > 5;
    m.add(new THREE.CylinderGeometry(h * 0.022, h * 0.05, h * 0.42, 6), C.logDark, { ...WOODY, at: [0, h * 0.16, 0] });
    const tiers = big ? 9 : detail === 'near' ? 6 : 5;
    const segs = big ? 88 : detail === 'near' ? 33 : 21;
    const dark = new THREE.Color(0x0f4a3c);
    const green = new THREE.Color(0x1d7a55);
    const tip = new THREE.Color(0x48a870);
    const white = new THREE.Color(C.snow);
    const c = new THREE.Color();
    for (let t = 0; t < tiers; t++) {
      const k = t / (tiers - 1);
      const R = h * (0.33 * (1 - k) ** 0.85 + 0.065) * (0.94 + jitter(seed + t) * 0.12);
      const top = h * (0.34 + 0.645 * k ** 0.92);
      const drop = R * (0.74 - k * 0.1) + h * 0.03;
      const boughs = detail === 'far' ? 7 : Math.round((big ? 15 : 11) - k * 4);
      // Far trees have three points to a bough, so theirs must land on the grid.
      const turn = detail === 'far' ? 1 : jitter(seed * 3 + t * 7) * 6;
      const spin = detail === 'far' ? t * 0.45 : 0;
      const lean = (jitter(seed + t * 11) - 0.5) * 0.12;
      const pos: number[] = [];
      const col: number[] = [];
      const idx: number[] = [];
      const first = [0, 0];
      const ringsOf = (side: number) => (side ? 1 : big ? 8 : detail === 'near' ? 5 : 3);
      for (let side = 0; side < 2; side++) {
        const rings = ringsOf(side);
        first[side] = pos.length / 3;
        for (let r = 0; r <= rings; r++) {
          const u = r / rings;
          for (let i = 0; i <= segs; i++) {
            const a = (i / segs) * Math.PI * 2;
            const b = ((a / (Math.PI * 2)) * boughs + turn) % 1;
            const id = Math.floor((a / (Math.PI * 2)) * boughs + turn) % boughs;
            const mid = 1 - Math.abs(b - 0.5) * 2; // 1 along the spine of a bough
            const len = 0.86 + jitter(id * 5 + t * 3 + seed) * 0.24;
            // Rims taper to a point at each bough, with a jag of needles.
            const jag = i % 2 && r === rings && detail === 'near' ? 0.9 : 1;
            const reach = R * len * (0.6 + 0.4 * mid ** 0.65 * u + 0.4 * (1 - u)) * jag;
            const rad = 0.02 * h * (1 - u) + reach * u;
            const ridge = Math.sin(mid * Math.PI * 0.5) * R * 0.15 * u;
            const lift = u > 0.8 ? (u - 0.8) * R * 0.35 * mid : 0;
            const lie = Math.max(0, smooth(mid + jitter(id + t * 13 + seed * 5) * 0.5 - 0.25, 0.2, 0.55) * smooth(u, 0.02, 0.2) * (detail === 'near' ? smooth(u, 0.99, 0.8) : smooth(u, 1.1, 0.7))) * snow;
            const y = top - drop * u ** 0.86 + ridge + lift + rad * lean * Math.cos(a) + (side ? -R * 0.07 : lie * R * 0.1);
            pos.push(Math.cos(a + spin) * rad, y, Math.sin(a + spin) * rad);
            if (side) c.copy(dark).multiplyScalar(0.55);
            else {
              c.copy(dark).lerp(green, smooth(u, 0.1, 0.7) * 0.75 + mid * 0.25).lerp(tip, smooth(u, 0.82, 1) * 0.75);
              c.lerp(white, smooth(lie, 0.25, 0.6) * 0.97);
            }
            col.push(c.r, c.g, c.b);
          }
        }
      }
      const row = segs + 1;
      const q = (a: number, b: number, d: number, e: number, flip: boolean) => (flip ? idx.push(a, b, d, d, b, e) : idx.push(a, d, b, d, e, b));
      for (let side = 0; side < 2; side++) for (let r = 0; r < ringsOf(side); r++) for (let i = 0; i < segs; i++) {
        const o = first[side] + r * row + i;
        q(o, o + 1, o + row, o + row + 1, side === 0);
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setIndex(idx);
      g.computeVertexNormals();
      let v = 0;
      m.add(g, 0xffffff, { finish: 'foliage', paint: (cc) => void cc.setRGB(col[v * 3], col[v * 3 + 1], col[v++ * 3 + 2]) });
    }
    if (snow > 0 && detail === 'near') pillow(m, [0, h * 1.0, 0], [h * 0.026, h * 0.035, h * 0.026], seed, h * 0.012);
    return m;
  });
}

/** The great decorated pine in the square. Returns three sets of lights to twinkle. */
export function bigPine(): { group: THREE.Group; lights: THREE.Mesh[]; star: THREE.Mesh } {
  const g = new THREE.Group();
  const H = 6.6;
  g.add(modelMesh(pineGeometry(77, 'near', 0.75, H)));
  const surface = (y: number) => 0.33 * H * (1 - THREE.MathUtils.clamp((y / H - 0.2) / 0.8, 0, 1)) ** 0.9 + 0.12;
  g.add(
    model('bigpine:trim', () => {
      const m = new Model();
      // Garlands wound down the tree.
      const pts = Array.from({ length: 90 }, (_, i) => {
        const k = i / 89;
        const y = H * 0.93 - k * H * 0.74;
        const a = k * Math.PI * 11;
        const r = surface(y) * 0.95 + 0.05 * Math.sin(a * 5);
        return new THREE.Vector3(Math.cos(a) * r, y - 0.1 * Math.sin(a * 5), Math.sin(a) * r);
      });
      m.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 420, 0.034, 7), C.gold, { metalness: 0.75, roughness: 0.25, glow: 0.18 });
      // Glass baubles.
      for (let i = 0; i < 46; i++) {
        const y = H * (0.22 + 0.66 * jitter(i * 2.3) ** 1.3);
        const a = i * 2.4;
        const r = surface(y) * 0.98;
        const s = 0.085 + jitter(i) * 0.06;
        const at: P3 = [Math.cos(a) * r, y - 0.08, Math.sin(a) * r];
        m.add(new THREE.SphereGeometry(s, 22, 16), [C.red, C.blue, C.plum, C.gold, 0xf5f5ff][i % 5], { at, roughness: 0.07, metalness: 0.35 });
        m.add(bevelCylinder(s * 0.28, s * 0.28, s * 0.3, 10), C.gold, { at: [at[0], at[1] + s * 1.05, at[2]], finish: 'metal' });
      }
      // Stone planter with parcels round the foot.
      const ring = 14;
      for (let i = 0; i < ring; i++) {
        const a = (i / ring) * Math.PI * 2;
        const j = jitter(i * 4);
        m.add(bevelBox(0.48, 0.42, 0.3, 0.07, 2), C.stone, { finish: 'stone', at: [Math.cos(a) * 1.05, 0.18, Math.sin(a) * 1.05], rot: [0, -a + Math.PI / 2, 0], paint: (c) => void c.multiplyScalar(0.75 + j * 0.4) });
      }
      pillow(m, [0, 0.4, 0], [1.0, 0.16, 1.0], 9, 0.1);
      [[-1.4, 0.75, 0.42, C.red, C.gold], [-0.85, 1.35, 0.34, C.blue, C.cream], [0.95, 1.3, 0.46, C.green, C.red], [1.5, 0.7, 0.3, C.plum, C.gold], [0.35, 1.55, 0.28, C.orange, C.cream]].forEach(([x, z, s, c, rib], i) => parcel(m, x, z, s, c, rib, i));
      return m;
    }),
  );
  const lights = [0, 1, 2].map((set) => {
    const mesh = model(`bigpine:lights:${set}`, () => {
      const m = new Model();
      for (let i = set; i < 72; i += 3) {
        const k = i / 72;
        const y = H * 0.95 - k * H * 0.77;
        const a = k * Math.PI * 11 + 0.35;
        const r = surface(y) + 0.02;
        m.add(bead(0.062, 2), LIGHTS[i % 5], { at: [Math.cos(a) * r, y, Math.sin(a) * r], glow: 2.2 });
      }
      return m;
    });
    mesh.castShadow = false;
    g.add(mesh);
    return mesh;
  });
  const star = model('bigpine:star', () => {
    const m = new Model();
    m.add(new THREE.ExtrudeGeometry(starShape(0.42, 0.45, 8), { depth: 0.08, bevelSize: 0.05, bevelThickness: 0.09, bevelSegments: 1 }), 0xffcf4a, { at: [0, 0, -0.04], glow: 1.3, roughness: 0.15 });
    return m;
  });
  put(g, star, 0, H + 0.42, 0);
  return { group: g, lights, star };
}

function parcel(m: Model, x: number, z: number, s: number, color: number, ribbon: number, i: number): void {
  const ry = i * 0.8;
  const h = s * (0.7 + (i % 3) * 0.2);
  m.add(bevelBox(s, h, s, 0.03, 1), color, { at: [x, h / 2 + 0.04, z], rot: [0, ry, 0], roughness: 0.3 });
  m.add(bevelBox(s * 1.02, h * 1.02, s * 0.2, 0.01, 1), ribbon, { at: [x, h / 2 + 0.04, z], rot: [0, ry, 0], roughness: 0.3 });
  m.add(bevelBox(s * 0.2, h * 1.02, s * 1.02, 0.01, 1), ribbon, { at: [x, h / 2 + 0.04, z], rot: [0, ry, 0], roughness: 0.3 });
  for (const k of [-1, 1]) m.add(new THREE.TorusGeometry(s * 0.14, s * 0.045, 8, 20), ribbon, { at: [x + Math.cos(ry) * k * s * 0.13, h + s * 0.12 + 0.04, z - Math.sin(ry) * k * s * 0.13], rot: [0, ry, k * 0.6], roughness: 0.3 });
}

/** Craggy boulder body used by rocks, ridges and the cave. */
export function crag(r: P3, seed: number, amount = 0.16): Sdf {
  // Cut an ellipsoid with tilted planes for broad chipped faces.
  const cuts: Sdf[] = [];
  for (let i = 0; i < 13; i++) {
    const a = i * 2.4 + seed;
    const y = 1 - ((i + 0.5) / 13) * 1.7;
    const f = Math.sqrt(Math.max(0, 1 - y * y));
    const n: P3 = [(Math.cos(a) * f) / r[0], y / r[1], (Math.sin(a) * f) / r[2]];
    const l = Math.hypot(...n);
    cuts.push(plane(n, (0.76 + jitter(i * 3 + seed) * 0.2) / l));
  }
  const body = ellipsoid([0, 0, 0], r);
  const size = Math.min(...r);
  return (x, y, z) => {
    let d = body(x, y, z);
    if (d > size) return d;
    for (const c of cuts) d = Math.max(d, c(x, y, z));
    const strata = Math.abs(((y * 2.6) / size + Math.sin(x * 2 + seed) * 0.35) % 1);
    return (d + smooth(strata, 0.12, 0.0) * 0.035 * size + Math.sin(x * 5.1 + seed) * Math.sin(y * 6.3) * Math.sin(z * 5.7) * amount * 0.22 * size) * 0.85;
  };
}

const rockPaint = (h: number) => (c: THREE.Color, x: number, y: number, z: number) => {
  c.lerp(new THREE.Color(0xb39a94), 0.35 * (0.5 + 0.5 * Math.sin(y * 7 + x * 1.3)));
  c.lerp(new THREE.Color(0x46405f), 0.5 * (1 - smooth(y, -h * 0.3, h * 0.7)) + 0.12 * Math.sin(z * 4 + x * 3));
};

/** Snow that lies on top of a solid: the solid's own upper surface, thickened. */
function crown(solid: Sdf, from: number, thick: number, seed: number): Sdf {
  return (x, y, z) => {
    const d = solid(x, y - thick * 0.55, z) - thick * (0.55 + 0.3 * Math.sin(x * 3.3 + seed) * Math.sin(z * 2.9 + seed));
    const line = from + Math.sin(x * 2.7 + seed) * thick * 0.7 + Math.sin(z * 3.9 + seed * 2) * thick * 0.5;
    const cut = line - y;
    const k = thick * 1.2;
    const h = Math.max(k - Math.abs(d - cut), 0) / k;
    return Math.max(d, cut) + h * h * k * 0.25;
  };
}

/** Snow-capped boulder, about 2 units across. `kind` picks one of a few shapes. */
export function rockGeometry(kind: number): THREE.BufferGeometry {
  return shared(`rock:${kind}`, () => {
    const r: P3 = [[1.05, 0.78, 0.86], [0.82, 1.0, 0.8], [1.2, 0.58, 0.9]][kind % 3] as P3;
    const s = crag(r, kind * 1.9 + 0.5);
    const at: P3 = [0, r[1] * 0.42, 0];
    const m = new Model();
    m.sculpt(s, C.stone, { at, cell: 0.12, min: [-r[0], -r[1], -r[2]], max: r, finish: 'stone', paint: rockPaint(r[1]) });
    return m.sculpt(crown(s, r[1] * 0.42, 0.13, kind), C.snow, { ...SNOWY, at, cell: 0.12, min: [-r[0] - 0.2, 0, -r[2] - 0.2], max: [r[0] + 0.2, r[1] + 0.35, r[2] + 0.2] });
  });
}

export function snowRock(s = 1, kind = 0): THREE.Mesh {
  const m = modelMesh(rockGeometry(kind));
  m.scale.setScalar(s);
  return m;
}

/** Six-sided ice spar with a cut point. */
function spar(m: Model, at: P3, h: number, r: number, tilt: P3, color: number): void {
  const pts = [[0, 0], [r * 0.8, 0], [r, h * 0.35], [r * 0.86, h * 0.78], [0, h]].map(([x, y]) => new THREE.Vector2(x, y));
  const g = new THREE.LatheGeometry(pts, 6).toNonIndexed();
  g.computeVertexNormals();
  const deep = new THREE.Color(color).multiplyScalar(0.45);
  m.add(g, color, { at, rot: tilt, roughness: 0.05, glow: 0.4, paint: (c, x, y, z) => void c.lerp(deep, (1 - smooth(y, 0, h * 0.8)) * 0.75).multiplyScalar(0.8 + 0.3 * jitter(Math.round(Math.atan2(z, x) * 1.9))) });
}

/** Cluster of glowing ice crystals growing out of the snow. */
export function crystalGeometry(color: number): THREE.BufferGeometry {
  return shared(`crystals:${color}`, () => {
    const m = new Model();
    for (let i = 0; i < 9; i++) {
      const a = i * 2.4;
      const d = i === 0 ? 0 : 0.16 + 0.05 * i;
      const h = i === 0 ? 1.55 : 1.15 - i * 0.08 + jitter(i) * 0.3;
      spar(m, [Math.cos(a) * d, -0.08, Math.sin(a) * d], h, 0.17 - i * 0.008, [Math.sin(a) * d * 1.3, i, -Math.cos(a) * d * 1.3], color);
    }
    pillow(m, [0, 0.02, 0], [0.62, 0.13, 0.55], color % 9, 0.07);
    return m;
  });
}

export function crystals(color = 0x59d2ff, s = 1): THREE.Mesh {
  const m = modelMesh(crystalGeometry(color));
  m.scale.setScalar(s);
  return m;
}

/** The ice cave: a hollowed crag with a glowing blue throat hung with ice. */
export function iceCave(): THREE.Group {
  const g = new THREE.Group();
  g.add(
    model('cave', () => {
      const m = new Model();
      const mk = (at: P3, r: P3, seed: number): Sdf => {
        const c = crag(r, seed);
        return (x, y, z) => c(x - at[0], y - at[1], z - at[2]);
      };
      const mass = blend(
        0.25,
        mk([0, 0.9, -0.9], [2.9, 3.0, 2.2], 1), mk([-2.2, 0.4, 0.3], [1.5, 2.0, 1.6], 2.4), mk([2.2, 0.35, 0.4], [1.45, 1.8, 1.5], 4.1),
        mk([0.9, 2.5, 0.2], [1.5, 1.2, 1.3], 5.2), mk([-1.0, 2.5, -0.2], [1.3, 1.35, 1.2], 6.6),
      );
      const throat = blend(0.4, limb([0, 0.75, 3], [0, 0.8, 0.9], 1.22, 0.95), limb([0, 0.3, 3], [0, 0.3, 0.9], 1.15, 0.9), limb([0, 0.8, 0.9], [0.7, 0.75, -0.6], 0.95, 0.5));
      const rock = carve(0.12, mass, throat);
      const box = { min: [-3.9, -0.2, -3.2] as P3, max: [3.9, 4.2, 2.3] as P3 };
      const icy = new THREE.Color(0x2e9ede);
      m.sculpt((x, y, z) => Math.max(rock(x, y, z), -0.15 - y), C.stone, {
        ...box, cell: 0.1, finish: 'stone',
        paint: (c, x, y, z) => {
          rockPaint(3)(c, x, y, z);
          c.lerp(icy, 0.92 * (1 - smooth(throat(x, y, z), 0.05, 0.28)));
        },
      });
      m.sculpt(crown(rock, 1.75, 0.2, 2), C.snow, { ...SNOWY, cell: 0.1, min: [-3.9, 0.9, -3.2], max: [3.9, 4.6, 2.4] });
      // Light from deep inside.
      m.add(new THREE.SphereGeometry(0.8, 24, 16), 0x5fe0ff, { at: [0.55, 0.8, -0.35], scale: [1, 1, 0.4], glow: 1.5 });
      for (let i = 0; i < 6; i++) spar(m, [-0.8 + i * 0.32, 0, 0.4 - (i % 2) * 0.35], 0.55 + jitter(i) * 0.6, 0.12, [0.1, i, (jitter(i + 3) - 0.5) * 0.6], i % 2 ? 0x59d2ff : 0xb18cff);
      // Fangs of ice round the mouth.
      for (let i = 0; i < 19; i++) {
        const a = 0.35 + (i / 18) * (Math.PI - 0.7);
        const h = 0.25 + jitter(i * 3) * 0.65 * Math.sin(a);
        icicle(m, [Math.cos(a) * 1.17, 0.78 + Math.sin(a) * 1.17, 1.5 + jitter(i) * 0.25], h, 0.05 + h * 0.08);
      }
      for (const [x, z, h, r, c] of [[-1.75, 1.95, 1.5, 0.2, 0x59d2ff], [-2.15, 1.75, 1.0, 0.16, 0xb18cff], [-1.45, 2.25, 0.75, 0.13, 0x59d2ff], [1.8, 1.9, 1.25, 0.19, 0xb18cff], [2.2, 1.6, 0.85, 0.15, 0x59d2ff], [1.5, 2.2, 0.6, 0.12, 0x59d2ff]]) spar(m, [x, -0.05, z], h, r, [0.12, x, -x * 0.12], c);
      for (const [x, z] of [[-2, 2], [2, 1.95], [3, 0.8], [-3.1, 0.9]]) pillow(m, [x, 0.02, z], [0.85, 0.24, 0.6], x, 0.09);
      return m;
    }),
  );
  const s = signBoard('ICE CAVE', 1.7, 0.42, { px: 96, bg: '#123a63', fg: '#c9f3ff' });
  put(g, s, 0, 2.42, 1.75).rotation.x = -0.12;
  return g;
}

/* ------------------------------------------------------------------ */
/* Street furniture                                                    */
/* ------------------------------------------------------------------ */

export function snowman(scarf: number = C.red, hat = true): THREE.Mesh {
  return model(`snowman:${scarf}:${hat}`, () => {
    const m = new Model();
    const body = blend(0.09, ball(0, 0.46, 0, 0.56), ball(0, 1.22, 0, 0.41), ball(0, 1.83, 0.02, 0.32));
    m.sculpt(ripple(body, lumps(0.012, 4)), C.snow, { ...SNOWY, cell: 0.05, min: [-0.62, -0.05, -0.62], max: [0.62, 2.2, 0.62], paint: snowPaint(0, 0.5) });
    // Carrot, a bit crooked, with growth rings.
    m.add(new THREE.ConeGeometry(0.062, 0.42, 16), C.orange, { at: [0.01, 1.83, 0.5], rot: [Math.PI / 2 + 0.08, 0, 0.1], finish: 'wood', roughness: 0.5 });
    const coal = { finish: 'stone', roughness: 0.35 } as const;
    for (const s of [-1, 1]) {
      m.add(bead(0.048, 2), 0x1a1822, { ...coal, at: [s * 0.12, 1.95, 0.29] });
      // Twig arms with fingers, and a mitten on one.
      const el: P3 = [s * 0.82, 1.5, 0.12];
      const hand: P3 = [s * 1.02, 1.86, 0.2];
      strut(m, [s * 0.34, 1.32, 0.03], el, 0.028, C.timber, WOODY);
      strut(m, el, hand, 0.022, C.timber, WOODY);
      if (s > 0) for (const f of [-1, 0, 1]) strut(m, hand, [hand[0] + f * 0.09 + 0.02, hand[1] + 0.15, hand[2]], 0.012, C.timber, WOODY);
      else m.sculpt(blend(0.05, ellipsoid([0, 0.1, 0], [0.1, 0.14, 0.07]), ellipsoid([0.1, 0.05, 0], [0.05, 0.08, 0.05]), ball(0, -0.03, 0, 0.07)), scarf, { at: hand, cell: 0.024, min: [-0.13, -0.12, -0.1], max: [0.18, 0.26, 0.1], finish: 'fabric' });
    }
    for (let i = 0; i < 5; i++) {
      const a = (i - 2) * 0.3;
      m.add(bead(0.026, 1), 0x1a1822, { ...coal, at: [Math.sin(a) * 0.2, 1.72 + Math.abs(i - 2) * 0.028, 0.02 + Math.cos(a) * 0.3] });
    }
    for (const y of [1.05, 1.24, 1.43]) m.add(bead(0.046, 2), 0x1a1822, { ...coal, at: [0, y, Math.sqrt(0.41 ** 2 - (y - 1.22) ** 2) + 0.01] });
    // Knitted scarf with a hanging fringed end.
    const wrap: Sdf = blend(0.05, (x, y, z) => Math.hypot(Math.hypot(x, z) - 0.29, (y - 1.56) * 0.8) - 0.075, limb([0.16, 1.52, 0.27], [0.24, 1.06, 0.4], 0.085, 0.09));
    const light = new THREE.Color(C.cream);
    m.sculpt(ripple(wrap, (x, y, z) => Math.sin(Math.atan2(z, x) * 26 + y * 34) * 0.008), scarf, { cell: 0.032, min: [-0.42, 0.92, -0.42], max: [0.42, 1.7, 0.55], finish: 'fabric', paint: (c, x, y, z) => void ((y < 1.4 ? Math.sin(y * 42) : Math.sin(Math.atan2(z, x) * 9)) > 0.35 && c.lerp(light, 0.8)) });
    if (hat) {
      const felt = { finish: 'fabric', at: [0, 2.08, 0], rot: [-0.06, 0, 0.13] as P3 } as const;
      m.add(new THREE.LatheGeometry([[0, 0], [0.36, -0.03], [0.4, 0.0], [0.38, 0.035], [0.25, 0.04], [0.225, 0.08], [0.215, 0.38], [0.235, 0.42], [0.2, 0.46], [0, 0.45]].map(([x, y]) => new THREE.Vector2(x, y)), 36), 0x2c2440, felt);
      m.add(bevelCylinder(0.228, 0.236, 0.09, 32, 0.015), scarf, { ...felt, at: [-0.012, 2.18, 0] });
      pillow(m, [-0.06, 2.54, 0.03], [0.19, 0.06, 0.18], 2, 0.03);
    } else {
      // Bobble hat.
      m.sculpt(ripple(ellipsoid([0, 0, 0], [0.33, 0.28, 0.33]), (x, _y, z) => Math.sin(Math.atan2(z, x) * 18) * 0.01), scarf, { at: [0, 2.0, 0], cell: 0.035, min: [-0.36, -0.02, -0.36], max: [0.36, 0.3, 0.36], finish: 'fabric' });
      m.add(new THREE.TorusGeometry(0.31, 0.055, 12, 32), C.cream, { at: [0, 2.0, 0], rot: [Math.PI / 2, 0, 0], finish: 'fabric' });
      m.add(bead(0.1, 2), C.cream, { at: [0, 2.33, 0], finish: 'fur' });
    }
    return m;
  });
}

export function lanternPost(glows: THREE.Sprite[]): THREE.Group {
  const g = new THREE.Group();
  g.add(
    model('lantern', () => {
      const m = new Model();
      const iron = { ...IRONY } as const;
      m.add(new THREE.LatheGeometry([[0, 0], [0.24, 0], [0.24, 0.1], [0.17, 0.15], [0.14, 0.36], [0.1, 0.42], [0.065, 0.55], [0.055, 1.5], [0.08, 1.54], [0.08, 1.6], [0.05, 1.64], [0.045, 2.2], [0.14, 2.26], [0, 2.27]].map(([x, y]) => new THREE.Vector2(x, y)), 24), C.iron, iron);
      m.add(new THREE.CylinderGeometry(0.15, 0.115, 0.38, 6), 0xffbd52, { at: [0, 2.46, 0], glow: 1.7 });
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        strut(m, [Math.sin(a) * 0.12, 2.26, Math.cos(a) * 0.12], [Math.sin(a) * 0.158, 2.66, Math.cos(a) * 0.158], 0.012, C.iron, iron);
      }
      m.add(new THREE.ConeGeometry(0.25, 0.2, 6), C.iron, { ...iron, at: [0, 2.76, 0] });
      m.add(bead(0.035, 1), C.gold, { at: [0, 2.96, 0], finish: 'metal' });
      pillow(m, [0, 2.82, 0], [0.19, 0.09, 0.19], 3, 0.032);
      // Bow and greenery tied below the lamp.
      for (let i = 0; i < 12; i++) m.add(new THREE.ConeGeometry(0.04, 0.17, 6), i % 2 ? 0x1c7a4a : 0x2a9a5c, { at: [Math.sin(i * 0.52) * 0.1, 1.86, Math.cos(i * 0.52) * 0.1], rot: [Math.cos(i * 0.52) * 1.5, 0, -Math.sin(i * 0.52) * 1.5], finish: 'foliage' });
      for (const s of [-1, 1]) {
        m.add(new THREE.TorusGeometry(0.07, 0.024, 8, 20), C.red, { at: [s * 0.075, 1.9, 0.13], rot: [0, 0, s * 0.5], scale: [1.2, 0.8, 1], finish: 'fabric' });
        strut(m, [0, 1.88, 0.13], [s * 0.07, 1.66, 0.13], 0.02, C.red, { finish: 'fabric' });
      }
      pillow(m, [0, 0.03, 0], [0.42, 0.13, 0.4], 5, 0.06);
      return m;
    }),
  );
  const glow = put(g, glowSprite(0xffb04a, 1.9, 0.5), 0, 2.46, 0);
  glows.push(glow);
  return g;
}

export function sled(color: number = C.red): THREE.Mesh {
  return model(`sled:${color}`, () => {
    const m = new Model();
    for (let i = 0; i < 4; i++) m.add(bevelBox(0.16, 0.05, 1.36, 0.02, 1), i % 3 ? C.cream : color, { at: [(i - 1.5) * 0.175, 0.32, 0], roughness: 0.25 });
    for (const z of [-0.45, 0.4]) m.add(bevelBox(0.74, 0.05, 0.1, 0.02, 1), C.logDark, { ...WOODY, grain: 'x', at: [0, 0.27, z] });
    for (const s of [-1, 1]) {
      const run = new THREE.CatmullRomCurve3([[-0.72, 0.05], [0, 0.035], [0.55, 0.045], [0.82, 0.16], [0.86, 0.36], [0.7, 0.42]].map(([z, y]) => new THREE.Vector3(s * 0.31, y, z)));
      m.add(new THREE.TubeGeometry(run, 40, 0.028, 10), C.iron, { ...IRONY });
      for (const z of [-0.45, 0.4]) strut(m, [s * 0.31, 0.05, z], [s * 0.29, 0.28, z], 0.024, C.iron, IRONY);
    }
    strut(m, [-0.31, 0.42, 0.7], [0.31, 0.42, 0.7], 0.028, C.logDark, WOODY);
    m.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[-0.26, 0.42, 0.72], [-0.2, 0.2, 1.05], [0.05, 0.06, 1.25], [0.25, 0.2, 1.02], [0.26, 0.42, 0.72]].map((p) => new THREE.Vector3(...(p as P3)))), 30, 0.014, 6), C.rope, { finish: 'fabric' });
    return m;
  });
}

export function signpost(labels: string[]): THREE.Group {
  const g = new THREE.Group();
  g.add(
    model('signpost', () => {
      const m = new Model();
      log(m, [0, 1.15, 0], 2.7, 0.1, 'y', C.logDark);
      pillow(m, [0, 2.53, 0], [0.16, 0.12, 0.16], 1, 0.035);
      pillow(m, [0, 0.03, 0], [0.45, 0.16, 0.42], 5, 0.06);
      return m;
    }),
  );
  labels.forEach((t, i) => {
    const s = i % 2 ? -1 : 1;
    const b = signBoard(t, 1.05, 0.28, { px: t.length > 6 ? 84 : 110, board: C.log, bg: '#6e3c26', fg: '#fff0d6' });
    put(g, b, s * 0.36, 2.15 - i * 0.44, 0.1, s * 0.2).rotation.z = s * 0.04;
  });
  return g;
}

export function woodpile(): THREE.Mesh {
  return model('woodpile', () => {
    const m = new Model();
    for (let row = 0; row < 4; row++) for (let i = 0; i < 5 - (row % 2); i++) log(m, [(i - 2 + (row % 2) * 0.5) * 0.32, 0.16 + row * 0.27, jitter(row * 5 + i) * 0.12], 1.05, 0.155, 'z', jitter(row * 3 + i) > 0.5 ? C.log : C.logDark, 16);
    for (const s of [-1, 1]) for (const z of [-0.4, 0.4]) log(m, [s * 0.86, 0.75, z], 1.6, 0.06, 'y', C.timber);
    pillow(m, [0, 1.2, 0.03], [0.86, 0.17, 0.6], 6, 0.07);
    // Chopping block with an axe.
    log(m, [1.35, 0.2, 0.3], 0.42, 0.26, 'y', C.log, 24);
    strut(m, [1.35, 0.46, 0.3], [1.75, 0.92, 0.36], 0.026, C.logEnd, WOODY);
    m.add(bevelBox(0.09, 0.2, 0.3, 0.03, 1), 0xb9c4d6, { at: [1.37, 0.49, 0.3], rot: [0, 0, 0.8], finish: 'metal' });
    return m;
  });
}

export function skiRack(): THREE.Mesh {
  return model('skirack', () => {
    const m = new Model();
    for (const x of [-1.1, 1.1]) {
      log(m, [x, 0.55, 0], 1.3, 0.075, 'y', C.timber);
      strut(m, [x, 0.75, 0], [x, 0, -0.45], 0.045, C.timber, WOODY);
    }
    log(m, [0, 1.0, 0.0], 2.5, 0.06, 'x', C.log);
    log(m, [0, 0.4, 0.0], 2.4, 0.045, 'x', C.log);
    pillow(m, [0, 1.08, 0], [1.2, 0.07, 0.09], 4, 0.045);
    [C.red, C.blue, C.gold, C.plum, C.teal].forEach((c, i) => {
      for (const s of [-1, 1]) ski(m, [-0.82 + i * 0.41 + s * 0.068, 0, 0.18], 1.5 + jitter(i) * 0.16, c, 0);
    });
    return m;
  });
}

export function bench(): THREE.Mesh {
  return model('bench', () => {
    const m = new Model();
    for (const s of [-1, 1]) {
      const side = new THREE.CatmullRomCurve3([[0.26, 0.02], [0.2, 0.3], [0.24, 0.46], [-0.16, 0.44], [-0.24, 0.8], [-0.34, 0.98]].map(([z, y]) => new THREE.Vector3(s * 0.68, y, z)));
      m.add(new THREE.TubeGeometry(side, 40, 0.032, 10), C.iron, IRONY);
      strut(m, [s * 0.68, 0.44, -0.16], [s * 0.68, 0.02, -0.26], 0.03, C.iron, IRONY);
    }
    for (let i = 0; i < 4; i++) m.add(bevelBox(1.55, 0.05, 0.1, 0.02, 1), C.log, { ...WOODY, grain: 'x', at: [0, 0.48, 0.2 - i * 0.115] });
    for (let i = 0; i < 3; i++) m.add(bevelBox(1.55, 0.1, 0.045, 0.02, 1), C.log, { ...WOODY, grain: 'x', at: [0, 0.62 + i * 0.14, -0.2 - i * 0.045], rot: [-0.28, 0, 0] });
    return pillow(m, [-0.25, 0.52, 0.03], [0.48, 0.09, 0.2], 7, 0.045);
  });
}

/** Archway over the trail: log posts, carved board, lanterns and crossed skis. */
export function welcomeArch(name: string): THREE.Group {
  const g = new THREE.Group();
  g.add(
    model('arch', () => {
      const m = new Model();
      for (const s of [-1, 1]) {
        const x = s * 2.3;
        log(m, [x, 2.0, 0], 4.7, 0.24, 'y', C.log, 26);
        for (const y of [0.55, 3.3]) m.add(new THREE.TorusGeometry(0.245, 0.04, 10, 28), C.iron, { ...IRONY, at: [x, y, 0], rot: [Math.PI / 2, 0, 0] });
        for (let i = 0; i < 9; i++) m.add(bead(0.5, 2), C.stone, { finish: 'stone', at: [x + Math.cos(i * 0.7) * 0.34, 0.1, Math.sin(i * 0.7) * 0.34], scale: [0.34, 0.36 + jitter(i) * 0.2, 0.32], paint: (c) => void c.multiplyScalar(0.7 + jitter(i * 3) * 0.45) });
        strut(m, [x - s * 0.1, 3.0, 0], [x - s * 0.95, 3.95, 0], 0.09, C.logDark, WOODY);
        pillow(m, [x, 4.42, 0], [0.3, 0.2, 0.3], s, 0.05);
        pillow(m, [x, 0.05, 0.1], [0.7, 0.24, 0.6], s + 4, 0.08);
        // Hanging lantern.
        strut(m, [x - s * 0.55, 3.92, 0.2], [x - s * 0.55, 3.6, 0.2], 0.012, C.iron, IRONY);
        m.add(bevelBox(0.2, 0.28, 0.2, 0.04, 1), 0xffbd52, { at: [x - s * 0.55, 3.42, 0.2], glow: 1.7 });
        m.add(new THREE.ConeGeometry(0.2, 0.14, 4), C.iron, { ...IRONY, at: [x - s * 0.55, 3.62, 0.2], rot: [0, Math.PI / 4, 0] });
      }
      log(m, [0, 4.05, 0], 5.7, 0.17, 'x', C.log, 22);
      const cap = ripple((x, y, z) => limb([-2.5, 0, 0], [2.5, 0, 0], 0.17)(x, y / 0.8, z), lumps(0.03, 3));
      m.sculpt((x, y, z) => Math.max(cap(x, y, z), -0.02 - y), C.snow, { ...SNOWY, at: [0, 4.17, 0], cell: 0.055, min: [-2.8, -0.05, -0.25], max: [2.8, 0.25, 0.25] });
      for (let i = 0; i < 22; i++) if (jitter(i * 7) > 0.25) icicle(m, [-2.1 + i * 0.2, 3.94, 0.03], 0.1 + jitter(i * 3) * 0.28);
      lightString(m, [-2.05, 3.78, 0.22], [2.05, 3.78, 0.22], 0.34, 15, LIGHTS);
      return m;
    }),
  );
  const s = signBoard(name, 3.6, 0.62, { px: 58, back: true });
  put(g, s, 0, 2.98, 0.05);
  return g;
}

/** Rope of felt pennants, with bulbs between. */
export function pennants(a: THREE.Vector3, b: THREE.Vector3, sag = 0.5): THREE.Mesh {
  return model(`pennants:${a.toArray()}:${b.toArray()}`, () => {
    const m = new Model();
    lightString(m, a.toArray(), b.toArray(), sag, 13, LIGHTS);
    const tri = new THREE.ExtrudeGeometry(new THREE.Shape([new THREE.Vector2(-0.17, 0), new THREE.Vector2(0, -0.4), new THREE.Vector2(0.17, 0)]), { depth: 0.012, bevelSize: 0.006, bevelThickness: 0.006, bevelSegments: 1 });
    const yaw = Math.atan2(-(b.z - a.z), b.x - a.x);
    const cols = [C.red, C.gold, C.blue, C.plum, C.green];
    for (let i = 1; i < 13; i++) {
      const u = i / 13;
      m.add(tri, cols[i % 5], { finish: 'fabric', at: [a.x + (b.x - a.x) * u, a.y + (b.y - a.y) * u - Math.sin(u * Math.PI) * sag, a.z + (b.z - a.z) * u], rot: [0.12, yaw, 0] });
    }
    return m;
  });
}

/* ------------------------------------------------------------------ */
/* Ski area                                                            */
/* ------------------------------------------------------------------ */

const STEEL = 0x7f8fae;

export function liftTower(h: number): THREE.Mesh {
  return model(`tower:${h.toFixed(2)}`, () => {
    const m = new Model();
    const met = { finish: 'metal', roughness: 0.42 } as const;
    m.add(bevelCylinder(0.15, 0.24, h + 0.6, 24, 0.03), STEEL, { ...met, at: [0, h / 2 - 0.3, 0] });
    m.add(bevelBox(0.9, 0.5, 0.9, 0.08, 2), C.stone, { finish: 'stone', at: [0, 0, 0] });
    for (let y = 0.8; y < h - 0.6; y += 0.36) m.add(new THREE.CapsuleGeometry(0.018, 0.26, 3, 8), C.iron, { ...IRONY, at: [0, y, 0.24], rot: [0, 0, Math.PI / 2] });
    m.add(bevelBox(3.1, 0.2, 0.26, 0.05, 1), C.red, { at: [0, h - 0.06, 0], roughness: 0.3 });
    for (const s of [-1, 1]) {
      strut(m, [s * 0.12, h - 0.75, 0], [s * 0.95, h - 0.12, 0], 0.05, STEEL, met);
      for (const z of [-0.24, 0, 0.24]) m.add(bevelCylinder(0.13, 0.13, 0.08, 20, 0.02), C.iron, { ...IRONY, at: [s * 1.25, h + 0.05, z], rot: [0, 0, Math.PI / 2] });
    }
    pillow(m, [0, h + 0.09, 0], [0.8, 0.09, 0.16], h, 0.045);
    return pillow(m, [0, 0.22, 0], [0.62, 0.16, 0.6], h + 1, 0.08);
  });
}

/** Lift station: engine house, glazed cabin, and the bullwheel out on its gantry. */
export function liftStation(sign?: string): { group: THREE.Group; wheel: THREE.Object3D } {
  const g = new THREE.Group();
  g.add(
    model(`station:${!!sign}`, () => {
      const a = new Assembly();
      const m = new Model();
      footing(m, 3.7, 2.7, 0.4);
      m.add(bevelBox(3.4, 1.9, 2.4, 0.05, 1), C.timber, { at: [0, 1.25, 0] });
      for (let i = 0; i < 14; i++) for (const s of [-1, 1]) m.add(bevelBox(0.236, 1.8, 0.07, 0.02, 1), 0x2f6f9f, { ...WOODY, at: [(i - 6.5) * 0.245, 1.25, s * 1.21], paint: (c) => void c.multiplyScalar(0.82 + jitter(i * 3 + s) * 0.3) });
      for (let i = 0; i < 10; i++) for (const s of [-1, 1]) m.add(bevelBox(0.07, 1.8, 0.236, 0.02, 1), 0x2f6f9f, { ...WOODY, at: [s * 1.71, 1.25, (i - 4.5) * 0.245], paint: (c) => void c.multiplyScalar(0.82 + jitter(i * 7 + s) * 0.3) });
      gableEnd(m, 3.5, 1.15, 2.2, 1.18, 0x2f6f9f);
      gableEnd(m, 3.5, 1.15, 2.2, -1.18, 0x2f6f9f);
      litWindow(m, [-0.7, 1.38, 1.25], 1.35, 0.72, { box: C.red });
      door(m, [0.95, 0.4, 1.25], 0.7, 1.35, C.red, C.red);
      // Gantry and hazard-striped post for the wheel.
      const met = { finish: 'metal', roughness: 0.4 } as const;
      m.add(bevelCylinder(0.2, 0.3, 3.3, 28, 0.04), STEEL, { ...met, at: [0, 1.6, -2] });
      for (let i = 0; i < 5; i++) m.add(bevelCylinder(0.29, 0.29, 0.13, 28, 0.02), i % 2 ? 0x23202e : C.gold, { at: [0, 0.4 + i * 0.13, -2], roughness: 0.4 });
      strut(m, [0, 2.2, -1.2], [0, 3.1, -1.95], 0.1, STEEL, met);
      m.add(bevelBox(0.7, 0.34, 0.7, 0.08, 2), C.red, { at: [0, 3.62, -2], roughness: 0.3 });
      pillow(m, [0, 3.84, -2], [0.38, 0.12, 0.38], 2, 0.05);
      drift(m, [-1, 0, 1.55], 1.6, 0.3, 5);
      a.add(m);
      return a.add(snowyRoof({ w: 3.5, d: 2.5, y: 2.2, pitch: 1.15, color: C.red, seed: 6, cover: [0.7, 0.82] }));
    }),
  );
  const wheel = put(g, model('bullwheel', () => {
    const m = new Model();
    const y = { finish: 'metal', roughness: 0.35 } as const;
    m.add(new THREE.TorusGeometry(1.25, 0.09, 14, 72), C.gold, { rot: [Math.PI / 2, 0, 0], roughness: 0.35 });
    m.add(new THREE.TorusGeometry(1.33, 0.035, 10, 72), C.iron, { ...y, rot: [Math.PI / 2, 0, 0] });
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      strut(m, [0, 0, 0], [Math.cos(a) * 1.2, 0, Math.sin(a) * 1.2], 0.055, C.gold, { roughness: 0.35 });
    }
    return m.add(bevelCylinder(0.3, 0.3, 0.26, 28, 0.05), C.iron, y);
  }), 0, 3.3, -2);
  if (sign) put(g, signBoard(sign, 1.9, 0.42, { px: 80 }), 0, 2.3, 1.42);
  return { group: g, wheel };
}

/** Two-seater chair; the origin is its grip on the cable. */
export function liftChair(color: number): THREE.Mesh {
  return model(`chair:${color}`, () => {
    const m = new Model();
    const met = { finish: 'metal', roughness: 0.35 } as const;
    m.add(bevelBox(0.12, 0.16, 0.26, 0.04, 1), C.iron, { ...IRONY, at: [0, 0, 0] });
    m.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[0, 0, 0], [0, -0.35, -0.12], [0, -0.75, -0.3]].map((p) => new THREE.Vector3(...(p as P3)))), 16, 0.035, 10), STEEL, met);
    const frame = [[-0.55, -1.42, 0.32], [-0.58, -1.4, -0.12], [-0.56, -0.95, -0.28], [-0.4, -0.76, -0.3], [0.4, -0.76, -0.3], [0.56, -0.95, -0.28], [0.58, -1.4, -0.12], [0.55, -1.42, 0.32]];
    m.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(frame.map((p) => new THREE.Vector3(...(p as P3)))), 60, 0.03, 10), STEEL, met);
    m.add(bevelBox(1.06, 0.13, 0.46, 0.055, 2), color, { at: [0, -1.35, 0.08], finish: 'fabric' });
    m.add(bevelBox(1.06, 0.44, 0.12, 0.05, 2), color, { at: [0, -1.05, -0.2], rot: [-0.18, 0, 0], finish: 'fabric' });
    strut(m, [-0.56, -1.0, 0.34], [0.56, -1.0, 0.34], 0.028, C.gold, met);
    for (const s of [-1, 1]) strut(m, [s * 0.56, -1.0, 0.34], [s * 0.57, -0.98, -0.26], 0.024, C.gold, met);
    return pillow(m, [0.15, -1.27, 0.06], [0.34, 0.06, 0.18], 5, 0.04);
  });
}

/** Rocks, lanterns, towels and a cedar tub round the hot spring. The water belongs to the terrain. */
export function hotSpring(rx: number, rz: number): { group: THREE.Group; steam: Smoke[] } {
  const g = new THREE.Group();
  g.add(
    model('spring', () => {
      const a = new Assembly();
      const n = 17;
      for (let i = 0; i < n; i++) {
        const t = (i / n) * Math.PI * 2;
        const j = jitter(i * 3.7);
        const r: P3 = [0.52 + j * 0.24, 0.42 + jitter(i * 9) * 0.26, 0.46 + j * 0.16];
        const s = crag(r, i * 1.3);
        const m = new Model();
        m.sculpt(s, i % 3 ? C.stone : C.stoneDark, { cell: 0.07, min: [-r[0], -r[1], -r[2]], max: r, finish: 'stone', roughness: 0.55, paint: rockPaint(0.6) });
        if (i % 3 !== 1) m.sculpt(crown(s, r[1] * 0.45, 0.08, i), C.snow, { ...SNOWY, cell: 0.06, min: [-r[0] - 0.1, 0, -r[2] - 0.1], max: [r[0] + 0.1, r[1] + 0.2, r[2] + 0.1] });
        a.add(m, [Math.cos(t) * (rx + 0.24), 0.1, Math.sin(t) * (rz + 0.24)], [0, -t + Math.PI / 2, 0]);
      }
      const m = new Model();
      // Stepping stones, a stack of towels and a bucket.
      for (let i = 0; i < 4; i++) m.add(bevelCylinder(0.34, 0.38, 0.14, 18, 0.05), C.stone, { finish: 'stone', at: [0.3 + Math.sin(i) * 0.2, 0.2, rz + 0.95 + i * 0.62], scale: [1.2, 1, 0.8] });
      m.add(bevelBox(1.3, 0.1, 0.5, 0.03, 1), C.log, { ...WOODY, grain: 'x', at: [2.3, 0.62, rz + 0.75] });
      for (const s of [-1, 1]) m.add(bevelBox(0.1, 0.55, 0.42, 0.03, 1), C.logDark, { ...WOODY, at: [2.3 + s * 0.5, 0.36, rz + 0.75] });
      [C.cream, C.teal, 0xff8fa8].forEach((c, i) => m.add(bevelBox(0.5, 0.11, 0.36, 0.05, 2), c, { at: [2.1, 0.73 + i * 0.11, rz + 0.75], finish: 'fabric' }));
      m.add(bevelCylinder(0.18, 0.15, 0.3, 20, 0.02), C.log, { ...WOODY, at: [2.68, 0.82, rz + 0.75] });
      for (const [x, z] of [[-rx - 0.5, -rz + 0.4], [rx + 0.6, -rz + 0.6]]) {
        // Little stone lamps.
        m.add(bevelBox(0.42, 0.24, 0.42, 0.06, 1), C.stone, { finish: 'stone', at: [x, 0.25, z] });
        m.add(bevelCylinder(0.1, 0.13, 0.5, 18), C.stone, { finish: 'stone', at: [x, 0.6, z] });
        m.add(bevelBox(0.34, 0.3, 0.34, 0.06, 1), 0xffb04a, { at: [x, 0.98, z], glow: 1.5 });
        for (const u of [-1, 1]) for (const v of [-1, 1]) m.add(bevelBox(0.09, 0.32, 0.09, 0.02, 1), C.stone, { finish: 'stone', at: [x + u * 0.15, 0.98, z + v * 0.15] });
        m.add(new THREE.ConeGeometry(0.42, 0.26, 4), C.stoneDark, { finish: 'stone', at: [x, 1.26, z], rot: [0, Math.PI / 4, 0] });
        pillow(m, [x, 1.32, z], [0.27, 0.12, 0.27], x, 0.045);
      }
      return a.add(m);
    }),
  );
  const steam: Smoke[] = [];
  for (const [x, z] of [[-1.1, 0.2], [1.1, -0.5], [0.2, 0.9], [-0.2, -1]]) {
    const s = new Smoke(6, 0.5, 2.8, 0.2, 0xf4fbff, new THREE.Vector3(0.2, 0, 0.05));
    put(g, s.group, x, 0.1, z);
    steam.push(s);
  }
  return { group: g, steam };
}

/* ------------------------------------------------------------------ */
/* Locals                                                              */
/* ------------------------------------------------------------------ */

/** Penguin. `userData.head` turns; `userData.flippers` flap (each knows its `side`). */
export function penguin(scarf = 0): THREE.Group {
  const g = new THREE.Group();
  const navy = 0x232a4d;
  g.add(
    model(`penguin:${scarf}`, () => {
      const m = new Model();
      const body = blend(0.12, ellipsoid([0, 0.38, 0], [0.32, 0.37, 0.29]), ellipsoid([0, 0.62, 0.01], [0.23, 0.2, 0.21]), limb([0, 0.16, -0.22], [0, 0.07, -0.37], 0.09, 0.03));
      const cream = new THREE.Color(0xfff6e6);
      const amber = new THREE.Color(0xffb23e);
      m.sculpt(body, navy, {
        cell: 0.032, min: [-0.36, 0, -0.42], max: [0.36, 0.86, 0.34], finish: 'fur', roughness: 0.6,
        paint: (c, x, y, z) => {
          const front = smooth(z - Math.abs(x) * 0.55 + 0.02 * Math.sin(y * 40), 0.045, 0.085);
          c.lerp(cream, front).lerp(amber, front * smooth(y, 0.56, 0.74) * 0.7);
        },
      });
      for (const s of [-1, 1]) for (const t of [-1, 0, 1]) m.add(bead(0.05, 2), C.orange, { at: [s * 0.13 + t * 0.045, 0.03, 0.17 - Math.abs(t) * 0.02], scale: [0.7, 0.55, 1.5], roughness: 0.35 });
      if (scarf) {
        m.add(new THREE.TorusGeometry(0.2, 0.055, 12, 30), scarf, { at: [0, 0.74, 0.01], rot: [Math.PI / 2, 0, 0], finish: 'fabric' });
        strut(m, [0.1, 0.7, 0.2], [0.14, 0.46, 0.29], 0.045, scarf, { finish: 'fabric' });
      }
      return m;
    }),
  );
  const head = put(g, model('penguin:head', () => {
    const m = new Model();
    const cream = new THREE.Color(0xfff6e6);
    m.sculpt(blend(0.05, ball(0, 0, 0, 0.215), ...[-1, 0, 1].map((i) => limb([i * 0.02, 0.18, -0.02], [i * 0.07, 0.29, -0.05], 0.03, 0.01))), navy, {
      cell: 0.026, min: [-0.24, -0.24, -0.24], max: [0.24, 0.32, 0.24], finish: 'fur', roughness: 0.6,
      paint: (c, x, y, z) => void c.lerp(cream, smooth(0.125 - Math.min(Math.hypot(x - 0.085, y + 0.01), Math.hypot(x + 0.085, y + 0.01), Math.hypot(x, y + 0.1)), 0, 0.025) * smooth(z, 0.04, 0.09)),
    });
    m.pair(bead(0.043, 1), 0x14121c, { at: [0.085, 0.025, 0.185], roughness: 0.06 });
    m.pair(bead(0.014, 1), 0xffffff, { at: [0.075, 0.042, 0.223], glow: 0.6 });
    m.pair(bead(0.035, 1), 0xff8f8a, { at: [0.135, -0.045, 0.15], scale: [1, 0.7, 0.4] });
    m.sculpt(blend(0.02, limb([0, -0.03, 0.18], [0, -0.045, 0.31], 0.048, 0.014), ellipsoid([0, -0.055, 0.2], [0.06, 0.025, 0.06])), C.orange, { cell: 0.016, min: [-0.08, -0.1, 0.1], max: [0.08, 0.04, 0.34], roughness: 0.3 });
    return m;
  }), 0, 0.93, 0.02);
  const flippers = [-1, 1].map((side) => {
    const f = put(g, model(`penguin:flipper:${side}`, () => new Model().sculpt(blend(0.05, ellipsoid([side * 0.02, -0.17, 0], [0.045, 0.21, 0.1]), ball(0, 0, 0, 0.05)), navy, { cell: 0.024, min: [-0.1, -0.4, -0.12], max: [0.1, 0.07, 0.12], finish: 'fur', roughness: 0.6 })), side * 0.27, 0.64, 0);
    f.userData.side = side;
    return f;
  });
  g.userData = { head, flippers };
  return g;
}

/** Skier (or, seated, a sled rider) in a puffy jacket, bobble hat and goggles. */
export function skier(jacket: number, hat: number, seated = false): THREE.Mesh {
  return model(`skier:${jacket}:${hat}:${seated}`, () => {
    const m = new Model();
    const cell = 0.03;
    const quilt = (s: Sdf): Sdf => ripple(s, (_x, y) => Math.abs(Math.sin(y * 30)) * 0.012 - 0.006);
    const hip = seated ? 0.17 : 0.42;
    const lean = seated ? -0.04 : 0.1;
    const chest: P3 = [0, hip + 0.32, lean];
    const legs = seated
      ? [-1, 1].map((s) => blend(0.04, limb([s * 0.09, hip, 0], [s * 0.12, hip + 0.09, 0.34], 0.095, 0.08), limb([s * 0.12, hip + 0.09, 0.34], [s * 0.13, 0.12, 0.58], 0.08, 0.075)))
      : [-1, 1].map((s) => blend(0.04, limb([s * 0.08, hip, -0.02], [s * 0.12, 0.27, 0.12], 0.095, 0.08), limb([s * 0.12, 0.27, 0.12], [s * 0.13, 0.12, 0.0], 0.08, 0.07)));
    m.sculpt(blend(0.05, ...legs), 0x2b3357, { cell, min: [-0.28, 0.02, -0.2], max: [0.28, 0.6, 0.72], finish: 'fabric' });
    m.sculpt(quilt(blend(0.08, ellipsoid([0, hip + 0.1, lean * 0.4], [0.2, 0.15, 0.17]), ellipsoid(chest, [0.225, 0.2, 0.185]))), jacket, { cell, min: [-0.3, hip - 0.1, -0.25], max: [0.3, hip + 0.6, 0.36], finish: 'fabric' });
    for (const s of [-1, 1]) {
      const hand: P3 = seated ? [s * 0.24, hip + 0.14, 0.34] : [s * 0.36, hip + 0.1, 0.26];
      const elbow: P3 = [s * 0.33, hip + 0.18, 0.04];
      m.sculpt(quilt(blend(0.04, limb([s * 0.17, hip + 0.4, lean], elbow, 0.08, 0.07), limb(elbow, hand, 0.07, 0.062))), jacket, { cell, min: [s > 0 ? 0.05 : -0.45, hip - 0.02, -0.12], max: [s > 0 ? 0.45 : -0.05, hip + 0.54, 0.38], finish: 'fabric' });
      m.add(bead(0.078, 2), hat, { at: hand, finish: 'fabric' });
      const foot: P3 = seated ? [s * 0.13, 0.1, 0.64] : [s * 0.13, 0.09, 0.04];
      m.add(bevelBox(0.13, 0.15, 0.25, 0.05, 2), 0x23202e, { at: foot, roughness: 0.3 });
      if (!seated) {
        const tip = new THREE.CatmullRomCurve3([[-0.62, 0.02], [0, 0.015], [0.55, 0.02], [0.72, 0.07], [0.8, 0.15]].map(([z, y]) => new THREE.Vector3(s * 0.13, y, z)));
        m.add(new THREE.TubeGeometry(tip, 30, 0.05, 8), hat, { scale: [1, 0.42, 1], at: [0, 0.002, 0], roughness: 0.15 });
        strut(m, [hand[0], hand[1] + 0.12, hand[2] + 0.03], [hand[0] + s * 0.05, 0.03, -0.25], 0.013, STEEL, { finish: 'metal' });
        m.add(new THREE.TorusGeometry(0.05, 0.01, 6, 16), 0x23202e, { at: [hand[0] + s * 0.047, 0.1, -0.2], rot: [Math.PI / 2, 0, 0] });
      }
    }
    // Head: big, like the rest of the cast.
    const hy = hip + 0.68;
    const hz = lean + 0.03;
    m.add(new THREE.SphereGeometry(0.215, 30, 22), 0xe9ad82, { at: [0, hy, hz], finish: 'skin' });
    m.add(bead(0.03, 1), 0xe0936c, { at: [0, hy - 0.055, hz + 0.215], finish: 'skin' });
    m.add(new THREE.TorusGeometry(0.05, 0.011, 8, 18, Math.PI), 0x8a3a34, { at: [0, hy - 0.1, hz + 0.18], rot: [0.35, 0, Math.PI] });
    m.sculpt(ripple(ellipsoid([0, 0, 0], [0.235, 0.24, 0.235]), (x, _y, z) => Math.sin(Math.atan2(z, x) * 16) * 0.008), hat, { at: [0, hy + 0.045, hz], cell, min: [-0.26, 0.02, -0.26], max: [0.26, 0.27, 0.26], finish: 'fabric' });
    m.add(new THREE.TorusGeometry(0.222, 0.04, 10, 32), C.cream, { at: [0, hy + 0.075, hz], rot: [Math.PI / 2, 0, 0], finish: 'fabric' });
    m.add(bead(0.075, 2), C.cream, { at: [0, hy + 0.32, hz], finish: 'fur' });
    // Wraparound goggles.
    m.sculpt(blend(0.03, ellipsoid([-0.075, 0, 0.15], [0.085, 0.062, 0.07]), ellipsoid([0.075, 0, 0.15], [0.085, 0.062, 0.07])), 0x3a1f70, { at: [0, hy + 0.012, hz + 0.03], cell: 0.02, min: [-0.2, -0.1, 0.05], max: [0.2, 0.1, 0.25], roughness: 0.05, metalness: 0.4 });
    m.add(new THREE.TorusGeometry(0.195, 0.045, 10, 36), jacket, { at: [0, hip + 0.49, lean], rot: [Math.PI / 2, 0, 0], finish: 'fabric' });
    return m;
  });
}

/** The yeti: a shy mountain of fur. `userData.arms` swing from the shoulders. */
export function yeti(): THREE.Group {
  const g = new THREE.Group();
  const fur = 0xdfe6f7;
  const tuft = (x: number, y: number, z: number) => (Math.sin(Math.atan2(z, x) * 13 + Math.sin(y * 5) * 1.5) * 0.5 + Math.sin(y * 11 + Math.atan2(z, x) * 5)) * 0.035;
  const shade = new THREE.Color(0x8ba4dd);
  const hide = new THREE.Color(0x4f79cf);
  g.add(
    model('yeti', () => {
      const m = new Model();
      const body = blend(0.35, ellipsoid([0, 1.15, 0], [1.02, 1.2, 0.85]), ellipsoid([0, 2.2, 0.08], [0.78, 0.72, 0.7]), limb([-0.42, 0.4, 0.1], [-0.46, 0.05, 0.2], 0.42, 0.36), limb([0.42, 0.4, 0.1], [0.46, 0.05, 0.2], 0.42, 0.36));
      const mop = [-3, -2, -1, 0, 1, 2, 3].map((i) => limb([i * 0.12, 2.72 - Math.abs(i) * 0.05, 0.12], [i * 0.2 + 0.05, 3.08 - Math.abs(i) * 0.09, 0.3], 0.12, 0.02));
      const face = ellipsoid([0, 2.18, 0.72], [0.5, 0.42, 0.24]);
      const all = blend(0.1, ripple(body, tuft), ...mop);
      m.sculpt(blend(0.05, all, face), fur, {
        cell: 0.075, min: [-1.25, -0.3, -1.05], max: [1.25, 3.2, 1.15], finish: 'fur',
        paint: (c, x, y, z) => {
          c.lerp(shade, 0.55 * smooth(-tuft(x, y, z), 0.0, 0.05) + 0.25 * (1 - smooth(y, 0, 1.2)));
          c.lerp(hide, smooth(0.05 - face(x, y, z), 0.0, 0.05) * smooth(z, 0.62, 0.75));
        },
      });
      // Big soft eyes, wide-set, with brows.
      m.pair(new THREE.SphereGeometry(0.135, 26, 20), 0xffffff, { at: [0.2, 2.27, 0.9], scale: [1, 1.1, 0.6], roughness: 0.08 });
      m.pair(bead(0.088, 2), 0x7a3f1d, { at: [0.185, 2.265, 0.955], scale: [1, 1.1, 0.5], roughness: 0.08 });
      m.pair(bead(0.056, 2), 0x120d18, { at: [0.18, 2.265, 0.985], scale: [1, 1.1, 0.45], roughness: 0.05 });
      m.pair(bead(0.022, 1), 0xffffff, { at: [0.155, 2.315, 1.01], glow: 0.8 });
      m.pair(new THREE.CapsuleGeometry(0.045, 0.17, 6, 14), shade.getHex(), { at: [0.21, 2.47, 0.9], rot: [0, 0.2, Math.PI / 2 + 0.25], finish: 'fur' });
      m.add(bead(0.09, 2), 0x2c4a94, { at: [0, 2.12, 0.98], scale: [1.35, 0.8, 0.8], roughness: 0.3 });
      m.add(new THREE.TorusGeometry(0.17, 0.026, 10, 28, Math.PI), 0x1b2d63, { at: [0, 2.03, 0.92], rot: [0.2, 0, Math.PI] });
      m.pair(new THREE.ConeGeometry(0.045, 0.13, 14), 0xfff7e2, { at: [0.1, 1.93, 0.955], roughness: 0.2 });
      m.pair(bead(0.07, 2), 0xe58fc4, { at: [0.36, 2.1, 0.86], scale: [1, 0.6, 0.35] });
      // Stubby horns.
      m.pair(new THREE.ConeGeometry(0.12, 0.42, 20), 0xcaa36f, { at: [0.55, 2.82, 0.1], rot: [0, 0, -0.55], finish: 'wood' });
      return m;
    }),
  );
  const arms = [-1, 1].map((side) => {
    const a = put(g, model(`yeti:arm:${side}`, () => {
      const m = new Model();
      const arm = blend(0.12, limb([0, 0, 0], [side * 0.1, -1.05, 0.08], 0.34, 0.27), ball(side * 0.12, -1.2, 0.1, 0.3));
      m.sculpt(ripple(arm, tuft), fur, { cell: 0.07, min: [-0.6, -1.6, -0.5], max: [0.6, 0.42, 0.6], finish: 'fur', paint: (c, x, y, z) => void c.lerp(shade, 0.55 * smooth(-tuft(x, y, z), 0, 0.05)) });
      for (let i = 0; i < 4; i++) m.sculpt(limb([0, 0, 0], [0, -0.16, 0.03], 0.085, 0.07), hide.getHex(), { at: [side * 0.12 + (i - 1.5) * 0.14, -1.4, 0.16], cell: 0.045, min: [-0.1, -0.26, -0.1], max: [0.1, 0.1, 0.14], roughness: 0.5 });
      return m;
    }), side * 0.82, 1.85, 0.05);
    a.userData.side = side;
    return a;
  });
  g.userData.arms = arms;
  return g;
}

/** Tuft of berries on frosted twigs. */
export function berryGeometry(): THREE.BufferGeometry {
  return shared('berries', () => {
    const m = new Model();
    for (let i = 0; i < 9; i++) {
      const a = i * 2.4;
      const tip: P3 = [Math.cos(a) * 0.3, 0.42 + jitter(i) * 0.25, Math.sin(a) * 0.3];
      m.add(new THREE.CylinderGeometry(0.008, 0.016, 0.6, 5), C.timber, { at: [tip[0] * 0.5, tip[1] * 0.5, tip[2] * 0.5], rot: [Math.sin(a) * 0.6, 0, -Math.cos(a) * 0.6] });
      for (let j = 0; j < 3; j++) m.add(bead(0.055, 1), 0xd8243c, { at: [tip[0] * (0.7 + j * 0.16), tip[1] * (0.75 + j * 0.13), tip[2] * (0.7 + j * 0.16) + (j - 1) * 0.05], roughness: 0.18 });
    }
    return pillow(m, [0, 0.02, 0], [0.34, 0.12, 0.32], 2, 0.06);
  });
}



/* ------------------------------------------------------------------ */
/* Slides, ropes and markers                                           */
/* ------------------------------------------------------------------ */

/** Ice run laid along `pts`: a glassy half-pipe between striped curbs, in world space. */
export function iceRun(pts: P3[], half: number): THREE.Mesh {
  const curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)));
  const n = Math.round(curve.getLength() / 0.22);
  const at = curve.getSpacedPoints(n);
  const up = new THREE.Vector3(0, 1, 0);
  // Cross-section from the left curb to the right one: [across, up].
  const cup: [number, number][] = Array.from({ length: 13 }, (_, i) => {
    const u = (i / 12) * 2 - 1;
    return [u * half, 0.06 + 0.42 * Math.abs(u) ** 2.6];
  });
  const sweep = (profile: [number, number][], back: boolean): THREE.BufferGeometry => {
    const pos: number[] = [];
    const idx: number[] = [];
    const side = new THREE.Vector3();
    const dir = new THREE.Vector3();
    at.forEach((p, i) => {
      dir.subVectors(at[Math.min(n, i + 1)], at[Math.max(0, i - 1)]).normalize();
      side.crossVectors(dir, up).normalize();
      const lift = new THREE.Vector3().crossVectors(side, dir);
      for (const [x, y] of profile) pos.push(p.x + side.x * x + lift.x * y, p.y + side.y * x + lift.y * y, p.z + side.z * x + lift.z * y);
    });
    const w = profile.length;
    for (let i = 0; i < n; i++) for (let k = 0; k < w - 1; k++) {
      const a = i * w + k;
      if (back) idx.push(a, a + w, a + 1, a + 1, a + w, a + w + 1);
      else idx.push(a, a + 1, a + w, a + 1, a + w + 1, a + w);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  };
  const m = new Model();
  const pale = new THREE.Color(0xc4f0ff);
  const w = cup.length;
  let v = 0;
  m.add(sweep(cup, false), 0x2b9fe0, {
    roughness: 0.07,
    paint: (c) => {
      const u = Math.abs(((v % w) / (w - 1)) * 2 - 1);
      c.lerp(pale, 0.75 * smooth(u, 0.35, 0.95) + 0.25 * (Math.floor(v / w / 3) % 4 === 0 ? 1 : 0));
      v++;
    },
  });
  for (const s of [-1, 1]) {
    const ring: [number, number][] = Array.from({ length: 11 }, (_, i) => {
      const a = (i / 10) * Math.PI * 2;
      return [s * (half + 0.09) + Math.cos(a) * 0.11, 0.42 + Math.sin(a) * 0.12];
    });
    let q = 0;
    m.add(sweep(ring, true), C.red, { roughness: 0.25, paint: (c) => void (Math.floor(q++ / ring.length / 4) % 2 && c.setHex(C.cream)) });
  }
  return modelMesh(m.geometry());
}

/** Timber ladder from a to b, roped to the cliff and rimed with snow. World space. */
export function cliffLadder(a: P3, b: P3): THREE.Mesh {
  const m = new Model();
  const va = new THREE.Vector3(...a);
  const dir = new THREE.Vector3(...b).sub(va);
  const len = dir.length();
  const n = Math.round(len / 0.36);
  for (const s of [-1, 1]) {
    strut(m, [a[0] + s * 0.46, a[1] - 0.3, a[2]], [b[0] + s * 0.46, b[1] + 0.55, b[2]], 0.075, C.log, WOODY);
    m.add(bead(0.1, 2), C.gold, { at: [b[0] + s * 0.46, b[1] + 0.62, b[2]], finish: 'metal' });
  }
  for (let i = 0; i < n; i++) {
    const p = va.clone().addScaledVector(dir, (i + 0.5) / n);
    strut(m, [p.x - 0.5, p.y, p.z], [p.x + 0.5, p.y, p.z], 0.05, i % 2 ? C.logEnd : C.log, WOODY);
    if (jitter(i) > 0.35) pillow(m, [p.x + (jitter(i * 3) - 0.5) * 0.4, p.y + 0.06, p.z + 0.02], [0.24, 0.05, 0.07], i, 0.032);
    for (const s of [-1, 1]) m.add(new THREE.TorusGeometry(0.085, 0.018, 6, 14), C.rope, { at: [p.x + s * 0.46, p.y, p.z], rot: [0.5, Math.PI / 2, 0], finish: 'fabric' });
  }
  return modelMesh(m.geometry());
}

/** Short logs pegged across a steep stretch of trail, a and b being its ends. */
export function logSteps(m: Model, a: P3, b: P3, half: number): void {
  const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
  const run = Math.hypot(d.x, d.z);
  const n = Math.floor((run - 2.2) / 0.55);
  const [sx, sz] = [-d.z / run, d.x / run];
  for (let i = 0; i <= n; i++) {
    const u = (1.1 + (i / Math.max(1, n)) * (run - 2.2)) / run;
    const p: P3 = [a[0] + d.x * u, a[1] + d.y * u + 0.02, a[2] + d.z * u];
    strut(m, [p[0] - sx * half, p[1], p[2] - sz * half], [p[0] + sx * half, p[1], p[2] + sz * half], 0.075, jitter(i + a[0]) > 0.5 ? C.log : C.logDark, WOODY);
  }
}

/** Avalanche warning: a red flag on a springy pole. */
export function dangerFlagGeometry(): THREE.BufferGeometry {
  return shared('danger', () => {
    const m = new Model();
    m.add(new THREE.CapsuleGeometry(0.03, 1.5, 4, 10), C.gold, { at: [0, 0.75, 0], roughness: 0.4 });
    const cloth = new THREE.BoxGeometry(0.62, 0.42, 0.03, 10, 4, 1);
    const p = cloth.getAttribute('position');
    for (let i = 0; i < p.count; i++) p.setZ(i, p.getZ(i) + Math.sin(p.getX(i) * 9) * 0.05);
    cloth.computeVertexNormals();
    m.add(cloth, 0xff2f2f, { at: [0.34, 1.32, 0], glow: 0.55, finish: 'fabric' });
    const bang = new THREE.Color(0xffffff);
    m.add(bevelBox(0.07, 0.2, 0.09, 0.02, 1), bang.getHex(), { at: [0.33, 1.37, 0.03], glow: 0.4 });
    m.add(bead(0.042, 1), bang.getHex(), { at: [0.33, 1.2, 0.04], glow: 0.4 });
    return pillow(m, [0, 0, 0], [0.26, 0.1, 0.24], 3, 0.045);
  });
}

/** Rolling lump of avalanche. */
export function snowLumpGeometry(): THREE.BufferGeometry {
  return shared('lump', () => {
    const s = ripple(blend(0.15, ball(0, 0, 0, 0.42), ball(0.28, 0.12, 0.1, 0.26), ball(-0.2, 0.2, -0.16, 0.28), ball(0.02, -0.22, 0.26, 0.24)), lumps(0.03, 5));
    return new Model().sculpt(s, C.snow, { ...SNOWY, cell: 0.12, min: [-0.6, -0.6, -0.6], max: [0.7, 0.65, 0.65] });
  });
}

/** Summit cairn with the flagpole; the banner is separate so it can take a player's color. */
export function summitCairn(): { group: THREE.Group; banner: THREE.Mesh } {
  const g = new THREE.Group();
  g.add(
    model('cairn', () => {
      const m = new Model();
      let i = 0;
      for (let row = 0; row < 5; row++) {
        const R = 0.95 - row * 0.19;
        const n = Math.max(3, Math.round(R * 8));
        for (let k = 0; k < n; k++, i++) {
          const a = (k / n) * Math.PI * 2 + row * 0.5;
          m.add(bead(0.5, 2), jitter(i) > 0.7 ? 0xa3897c : C.stone, { finish: 'stone', at: [Math.cos(a) * R * 0.72, 0.14 + row * 0.25, Math.sin(a) * R * 0.72], rot: [0, -a, jitter(i) * 0.3], scale: [0.5, 0.32, 0.55 + jitter(i * 3) * 0.12], paint: (c) => void c.multiplyScalar(0.7 + jitter(i * 5) * 0.45) });
        }
      }
      pillow(m, [0, 1.3, 0], [0.42, 0.16, 0.4], 3, 0.06);
      log(m, [0, 2.4, 0], 3.4, 0.07, 'y', C.timber);
      m.add(new THREE.ExtrudeGeometry(starShape(0.26, 0.5), { depth: 0.05, bevelSize: 0.03, bevelThickness: 0.04, bevelSegments: 2 }), C.gold, { at: [0, 4.32, -0.03], glow: 0.7, metalness: 0.5, roughness: 0.2 });
      return m;
    }),
  );
  const banner = put(g, model('banner', () => {
    const cloth = new THREE.BoxGeometry(1.7, 0.95, 0.03, 22, 8, 1);
    const p = cloth.getAttribute('position');
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i) + 0.85;
      // Swallow tail, rippling harder toward the free end.
      if (x > 1.69) p.setX(i, p.getX(i) - 0.32 * (1 - Math.abs(p.getY(i)) / 0.475));
      p.setZ(i, p.getZ(i) + Math.sin(x * 5) * 0.13 * (x / 1.7));
    }
    cloth.computeVertexNormals();
    const m = new Model();
    m.add(cloth, 0xffffff, { at: [0.92, 0, 0], finish: 'fabric', glow: 0.12 });
    m.add(new THREE.ExtrudeGeometry(starShape(0.24, 0.5), { depth: 0.1, bevelEnabled: false }), 0xfff3cf, { at: [0.7, 0, -0.06], glow: 0.3 });
    return m;
  }), 0, 3.5, 0);
  return { group: g, banner };
}

/** Open chest of climbers' coins. */
export function summitChest(): THREE.Mesh {
  return model('chest', () => {
    const m = new Model();
    for (let i = 0; i < 4; i++) m.add(bevelBox(1.05, 0.14, 0.68, 0.03, 1), C.log, { ...WOODY, grain: 'x', at: [0, 0.1 + i * 0.13, 0], paint: (c) => void c.multiplyScalar(0.8 + jitter(i) * 0.35) });
    for (const s of [-0.46, 0, 0.46]) m.add(bevelBox(0.1, 0.6, 0.73, 0.025, 1), C.gold, { at: [s, 0.3, 0], metalness: 0.7, roughness: 0.25 });
    const lid = new THREE.CylinderGeometry(0.34, 0.34, 1.05, 24, 1, false, 0, Math.PI).rotateZ(Math.PI / 2);
    const inner = new THREE.BoxGeometry(1.03, 0.02, 0.66, 2, 1, 1);
    // Hinged at the back and thrown open.
    for (const [g, c] of [[lid, C.logDark], [inner, C.timber]] as const) m.add(g.translate(0, 0, 0.34).rotateX(-1.85).translate(0, 0.62, -0.34), c, { ...WOODY, grain: 'x', roughness: 0.5 });
    for (let i = 0; i < 40; i++) {
      const a = i * 2.4;
      const d = Math.sqrt(i / 40);
      m.add(bevelCylinder(0.1, 0.1, 0.03, 18, 0.008, 1), 0xffc02e, { at: [Math.cos(a) * d * 0.42, 0.62 + (1 - d) * 0.24, Math.sin(a) * d * 0.25], rot: [(jitter(i) - 0.5) * 1.6, 0, (jitter(i * 3) - 0.5) * 1.6], metalness: 0.75, roughness: 0.2, glow: 0.2 });
    }
    return pillow(m, [-0.5, 0.02, 0.3], [0.5, 0.18, 0.35], 4, 0.06);
  });
}

/** Frozen waterfall about `h` tall, leaning back against a cliff behind it. */
export function icefall(h: number, seed: number): THREE.Mesh {
  return model(`icefall:${h}:${seed}`, () => {
    const parts: Sdf[] = [];
    for (let i = 0; i < 9; i++) {
      const j = jitter(i * 3.1 + seed);
      const x = (i - 4) * 0.24 + (j - 0.5) * 0.14;
      const len = i === 0 || i === 8 ? 0.45 + j * 0.25 : i % 3 === 1 ? 0.75 : 1;
      parts.push(limb([x * 0.85, h + 0.05, -1.35], [x, h * 0.86, -0.72 + j * 0.16], 0.17, 0.2), limb([x, h * 0.86, -0.72 + j * 0.16], [x * 1.1, h * 0.86 - h * 0.92 * len, -0.1 + j * 0.3], 0.2, len === 1 ? 0.25 : 0.03));
    }
    parts.push(ellipsoid([0, 0, 0.2], [1.35, 0.22, 0.6]));
    const s = ripple(blend(0.09, ...parts), (x, y, z) => Math.sin(y * 9 + x * 4) * 0.012 + Math.sin(x * 21 + z * 9) * 0.01);
    const deep = new THREE.Color(0x1d7fc4);
    const frost = new THREE.Color(0xe6f6ff);
    const m = new Model();
    return m.sculpt((x, y, z) => Math.max(s(x, y, z), -0.12 - y), 0x86d3f4, {
      cell: 0.075, min: [-1.6, -0.15, -1.6], max: [1.6, h + 0.35, 0.95], roughness: 0.1, glow: 0.08,
      paint: (c, x, y, z) => void c.lerp(deep, 0.6 * (0.5 + 0.5 * Math.sin(x * 11 + z * 5 + seed))).lerp(frost, 0.75 * smooth(y, h * 0.72, h) + 0.6 * (1 - smooth(y, 0.05, 0.4))),
    });
  });
}
