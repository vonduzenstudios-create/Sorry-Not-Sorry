import * as THREE from 'three';
import { keep } from '../../render/release';
import { cachedModel, Model } from '../../render/model';
import { ball, blend, block, carve, type Sdf, type V3 } from '../../render/sculpt';
import { around, bulbs, bush, Crowd, ground, meadow, Motes, painted, paintedDisc, plate, repeat, seeded, stage, tree, turned, type Placement } from './stagecraft';

/* Magnet Mayhem: a scrapyard at golden hour, with a crane looming over it. */

const STEEL = 0x5b6478;
const YELLOW = 0xf2b01e;
const DARK = 0x2a2c3a;
const PAINTS = [0xc8402f, 0x2f7fb8, 0xe39a24, 0x3f9a68, 0x7a5ab8];

function deck(radius: number): THREE.CanvasTexture {
  return painted('scrap:deck', 2048, 2048, (g, w) => {
    const c = w / 2;
    const u = w / (radius * 2);
    const r = seeded(41);
    g.fillStyle = '#7b8292';
    g.fillRect(0, 0, w, w);
    // Riveted steel plates, each its own shade.
    const s = 2.2 * u;
    for (let i = -5; i < 6; i++) for (let j = -5; j < 6; j++) {
      const x = c + i * s + (j % 2 ? s / 2 : 0);
      const y = c + j * s;
      const v = 96 + r() * 34;
      g.fillStyle = `rgb(${v},${v + 7},${v + 22})`;
      g.fillRect(x, y, s, s);
      if (r() > 0.62) {
        const rust = g.createRadialGradient(x + r() * s, y + r() * s, 4, x + s / 2, y + s / 2, s * 0.75);
        rust.addColorStop(0, 'rgba(172,84,34,0.62)');
        rust.addColorStop(1, 'rgba(172,84,34,0)');
        g.fillStyle = rust;
        g.fillRect(x, y, s, s);
      }
      g.strokeStyle = 'rgba(24,26,40,0.75)';
      g.lineWidth = 6;
      g.strokeRect(x, y, s, s);
      g.strokeStyle = 'rgba(230,238,255,0.25)';
      g.lineWidth = 2;
      g.strokeRect(x + 5, y + 5, s - 10, s - 10);
      for (const [a, b] of [[0.09, 0.09], [0.91, 0.09], [0.09, 0.91], [0.91, 0.91], [0.5, 0.09], [0.5, 0.91]]) {
        g.fillStyle = 'rgba(24,26,40,0.6)';
        g.beginPath();
        g.arc(x + a * s + 2, y + b * s + 2, 8, 0, 7);
        g.fill();
        g.fillStyle = '#b9c2d4';
        g.beginPath();
        g.arc(x + a * s, y + b * s, 6.5, 0, 7);
        g.fill();
      }
    }
    for (let i = 0; i < 260; i++) {
      g.strokeStyle = r() > 0.5 ? 'rgba(235,240,255,0.16)' : 'rgba(20,20,34,0.18)';
      g.lineWidth = 1 + r() * 2.5;
      const [x, y, a, l] = [r() * w, r() * w, r() * 6.3, 20 + r() * 130];
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l);
      g.stroke();
    }
    // Painted pick-up target.
    g.strokeStyle = 'rgba(255,196,44,0.9)';
    g.lineWidth = 0.14 * u;
    for (const k of [1.6, 4.6]) {
      g.setLineDash(k > 2 ? [0.9 * u, 0.4 * u] : []);
      g.beginPath();
      g.arc(c, c, k * u, 0, 7);
      g.stroke();
    }
    g.setLineDash([]);
    g.fillStyle = 'rgba(255,196,44,0.9)';
    for (let i = 0; i < 4; i++) {
      g.save();
      g.translate(c, c);
      g.rotate((i * Math.PI) / 2 + Math.PI / 4);
      g.beginPath();
      for (const [x, y] of [[2.1, 0], [3, -0.5], [3, -0.2], [3.9, -0.2], [3.9, 0.2], [3, 0.2], [3, 0.5]]) g.lineTo(x * u, y * u);
      g.fill();
      g.restore();
    }
    // Hazard stripes right round the rim.
    const n = 72;
    for (let i = 0; i < n; i++) {
      g.fillStyle = i % 2 ? '#1f2030' : '#f5b51c';
      const a = (i / n) * Math.PI * 2;
      const b = a + (Math.PI * 2) / n + 0.002;
      g.beginPath();
      g.arc(c, c, (radius - 0.04) * u, a, b);
      g.arc(c, c, (radius - 0.62) * u, b + 0.07, a + 0.07, true);
      g.fill();
    }
  });
}

function container(color: number): THREE.Mesh {
  return cachedModel(`scrap:container:${color}`, () => {
    const m = new Model();
    const rust = new THREE.Color(0x8a4526);
    const paint = (c: THREE.Color, x: number, y: number, z: number) => void c.lerp(rust, Math.max(0, Math.sin(x * 2.1 + z) * Math.sin(y * 2.7 + x) - 0.45) * 1.4);
    m.add(new THREE.BoxGeometry(5, 2, 2.1), color, { at: [0, 1.1, 0], finish: 'metal', metalness: 0.2, roughness: 0.6, paint });
    for (let i = 0; i < 17; i++) for (const z of [-1.06, 1.06]) m.add(new THREE.BoxGeometry(0.15, 1.8, 0.1), color, { at: [-2.24 + i * 0.28, 1.1, z], metalness: 0.2, roughness: 0.6, paint });
    for (const y of [0.1, 2.12]) for (const z of [-1.06, 1.06]) m.add(new THREE.BoxGeometry(5.1, 0.16, 0.16), color, { at: [0, y, z], roughness: 0.55 });
    for (const x of [-2.5, 2.5]) for (const z of [-1.06, 1.06]) m.add(new THREE.BoxGeometry(0.18, 2.16, 0.18), color, { at: [x, 1.1, z], roughness: 0.55 });
    for (const z of [-0.7, -0.25, 0.25, 0.7]) m.add(new THREE.CylinderGeometry(0.04, 0.04, 1.9, 8), 0xc8d0dc, { at: [2.58, 1.1, z], finish: 'metal' });
    for (let i = 0; i < 8; i++) m.add(new THREE.BoxGeometry(0.2, 0.05, 1.9), color, { at: [-2.1 + i * 0.6, 2.13, 0], roughness: 0.55 });
    return m;
  });
}

/** Car body pressed into a brick. */
function crushed(color: number, seed: number): THREE.Mesh {
  return cachedModel(`scrap:cube:${color}`, () => {
    const m = new Model();
    const r = seeded(seed);
    const body: Sdf = (x, y, z) => block([0, 0.42, 0], [0.8, 0.42, 0.55], 0.1)(x, y, z) + Math.sin(x * 7 + seed) * Math.sin(y * 9 + z * 5) * 0.035 + Math.abs(Math.sin(y * 7.5 + Math.sin(x * 3 + seed) * 0.8)) * 0.05;
    m.sculpt(body, color, { cell: 0.055, min: [-1, -0.1, -0.75], max: [1, 1, 0.75], finish: 'metal', metalness: 0.3, roughness: 0.42 });
    for (let i = 0; i < 5; i++) m.add(new THREE.BoxGeometry(0.2 + r() * 0.3, 0.05, 0.05), 0xc8d0dc, { at: [(r() - 0.5) * 1.2, 0.15 + r() * 0.6, 0.57], rot: [0, 0, r() - 0.5], finish: 'metal' });
    m.add(new THREE.CylinderGeometry(0.13, 0.13, 0.05, 20), 0xffe9b0, { at: [0.5, 0.45, 0.58], rot: [Math.PI / 2, 0, 0.3], roughness: 0.1, glow: 0.4 });
    return m;
  });
}

function tires(): THREE.Mesh {
  return cachedModel('scrap:tires', () => {
    const m = new Model();
    for (let k = 0; k < 3; k++) {
      const at: V3 = [Math.sin(k * 2.4) * 0.08, 0.2 + k * 0.38, Math.cos(k * 2.4) * 0.08];
      m.add(new THREE.TorusGeometry(0.46, 0.2, 16, 40), 0x25252f, { at, rot: [Math.PI / 2, 0, 0], roughness: 0.85 });
      for (let i = 0; i < 22; i++) {
        const a = (i / 22) * Math.PI * 2 + k;
        m.add(new THREE.BoxGeometry(0.06, 0.26, 0.09), 0x1c1c25, { at: [at[0] + Math.cos(a) * 0.645, at[1], at[2] + Math.sin(a) * 0.645], rot: [0.25, -a, 0], roughness: 0.9 });
      }
      m.add(new THREE.TorusGeometry(0.3, 0.035, 8, 32), k === 2 ? 0xf5f0e0 : 0x3a3a48, { at: [at[0], at[1] + 0.13, at[2]], rot: [Math.PI / 2, 0, 0] });
    }
    return m;
  });
}

const METALS = [0xaebacb, 0xd07a42, 0x8494ac, 0xe0b040];

/** Loose bits, about half a unit across: 0 bolt, 1 nut, 2 gear. */
export function buildScrap(kind: number, tone: number): THREE.Mesh {
  const color = METALS[tone];
  const g = cachedModel(`scrap:bit:${kind}:${tone}`, () => {
    const m = new Model();
    const shiny = { metalness: 0.7, roughness: 0.26, glow: 0.12 };
    if (kind === 0) {
      const side = { rot: [0, 0, Math.PI / 2] as V3 };
      m.add(new THREE.CylinderGeometry(0.2, 0.2, 0.14, 6), color, { at: [0, 0.02, 0], ...side, ...shiny });
      m.add(new THREE.CylinderGeometry(0.2, 0.16, 0.035, 6), color, { at: [-0.085, 0.02, 0], ...side, ...shiny });
      m.add(new THREE.CylinderGeometry(0.075, 0.075, 0.5, 20), color, { at: [0.3, 0.02, 0], ...side, ...shiny });
      for (let i = 0; i < 9; i++) m.add(new THREE.TorusGeometry(0.076, 0.016, 6, 20), color, { at: [0.2 + i * 0.04, 0.02, 0], rot: [0.12, Math.PI / 2, 0], ...shiny });
    } else if (kind === 1) {
      const hex = Array.from({ length: 6 }, (_, i) => [Math.cos((i * Math.PI) / 3) * 0.24, Math.sin((i * Math.PI) / 3) * 0.24] as [number, number]);
      const shape = new THREE.Shape(hex.map(([x, y]) => new THREE.Vector2(x, y)));
      shape.holes.push(new THREE.Path().absarc(0, 0, 0.115, 0, Math.PI * 2, true));
      m.add(new THREE.ExtrudeGeometry(shape, { depth: 0.13, bevelEnabled: true, bevelSize: 0.02, bevelThickness: 0.02, bevelSegments: 2, curveSegments: 20 }), color, { at: [0, 0.065, 0], rot: [Math.PI / 2, 0, 0], ...shiny });
      for (const y of [-0.04, 0, 0.04]) m.add(new THREE.TorusGeometry(0.118, 0.012, 6, 24), color, { at: [0, y, 0], rot: [Math.PI / 2, 0, 0], ...shiny });
    } else {
      const N = 10;
      const teeth: THREE.Vector2[] = [];
      for (let i = 0; i < N; i++) for (const [k, r] of [[0, 0.25], [0.2, 0.25], [0.32, 0.34], [0.68, 0.34], [0.8, 0.25]]) {
        const a = ((i + k) / N) * Math.PI * 2;
        teeth.push(new THREE.Vector2(Math.cos(a) * r, Math.sin(a) * r));
      }
      const shape = new THREE.Shape(teeth);
      for (let i = 0; i < 5; i++) shape.holes.push(new THREE.Path().absarc(Math.cos(i * 1.2566) * 0.155, Math.sin(i * 1.2566) * 0.155, 0.04, 0, Math.PI * 2, true));
      m.add(new THREE.ExtrudeGeometry(shape, { depth: 0.07, bevelEnabled: true, bevelSize: 0.015, bevelThickness: 0.015, bevelSegments: 2, curveSegments: 12 }), color, { at: [0, 0.035, 0], rot: [Math.PI / 2, 0, 0], ...shiny });
      m.add(new THREE.CylinderGeometry(0.075, 0.085, 0.15, 24), color, { at: [0, 0.01, 0], ...shiny });
      m.add(new THREE.CylinderGeometry(0.035, 0.035, 0.16, 16), DARK, { at: [0, 0.012, 0] });
    }
    return m;
  });
  g.position.y = 0.1;
  g.scale.setScalar(1.4);
  return g;
}

/** Plainer cut of the same bits, for heaps of hundreds. */
function heapBit(kind: number, color: number): THREE.Mesh {
  return cachedModel(`scrap:heap:${kind}:${color}`, () => {
    const m = new Model();
    const shiny = { metalness: 0.6, roughness: 0.34 };
    const extrude = (pts: THREE.Vector2[], hole: number) => {
      const shape = new THREE.Shape(pts);
      shape.holes.push(new THREE.Path(Array.from({ length: 8 }, (_, i) => new THREE.Vector2(Math.cos(i * -0.785) * hole, Math.sin(i * -0.785) * hole))));
      return new THREE.ExtrudeGeometry(shape, { depth: 0.1, bevelEnabled: false });
    };
    if (kind === 0) {
      m.add(new THREE.CylinderGeometry(0.2, 0.2, 0.14, 6), color, { rot: [0, 0, Math.PI / 2], ...shiny });
      m.add(new THREE.CylinderGeometry(0.08, 0.08, 0.5, 6), color, { at: [0.3, 0, 0], rot: [0, 0, Math.PI / 2], ...shiny });
    } else if (kind === 1) m.add(extrude(Array.from({ length: 6 }, (_, i) => new THREE.Vector2(Math.cos(i * 1.0472) * 0.25, Math.sin(i * 1.0472) * 0.25)), 0.115), color, shiny);
    else m.add(extrude(Array.from({ length: 32 }, (_, i) => new THREE.Vector2(Math.cos(i * 0.19635), Math.sin(i * 0.19635)).multiplyScalar(i % 4 < 2 ? 0.25 : 0.34)), 0.08), color, shiny);
    return m;
  });
}

/** Dented bucket worn as a backpack. */
export function buildBucket(color: number): THREE.Mesh {
  const b = cachedModel(`scrap:bucket:${color}`, () => {
    const m = new Model();
    m.add(turned([[0, -0.17], [0.175, -0.17], [0.185, -0.15], [0.24, 0.16], [0.255, 0.17], [0.25, 0.19], [0.225, 0.17], [0.165, -0.13], [0, -0.13]], 36), color, { roughness: 0.32, metalness: 0.3 });
    for (const y of [-0.06, 0.07]) m.add(new THREE.TorusGeometry(0.21 + y * 0.18, 0.013, 8, 36), color, { at: [0, y, 0], rot: [Math.PI / 2, 0, 0], roughness: 0.3 });
    m.add(new THREE.TorusGeometry(0.245, 0.014, 8, 28, Math.PI), 0xc8d0dc, { at: [0, 0.16, 0], rot: [-0.9, 0, 0], finish: 'metal' });
    for (let i = 0; i < 4; i++) m.add(new THREE.CylinderGeometry(0.06, 0.06, 0.05, 6), METALS[i], { at: [Math.cos(i * 1.6) * 0.1, 0.07 + (i % 2) * 0.03, Math.sin(i * 1.6) * 0.1], rot: [i * 0.7, i, 0.5], metalness: 0.7, roughness: 0.3 });
    return m;
  });
  b.position.set(0, 0.9, -0.33);
  return b;
}

/** Pull-zone marker: a dashed ring with chevrons pointing in. White, for tinting. */
export function buildZone(radius: number): THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial> {
  const map = painted('scrap:zone', 1024, 1024, (g, w) => {
    const c = w / 2;
    g.clearRect(0, 0, w, w);
    const glow = g.createRadialGradient(c, c, c * 0.45, c, c, c * 0.97);
    glow.addColorStop(0, 'rgba(255,255,255,0)');
    glow.addColorStop(1, 'rgba(255,255,255,0.32)');
    g.fillStyle = glow;
    g.beginPath();
    g.arc(c, c, c * 0.97, 0, 7);
    g.fill();
    g.strokeStyle = '#ffffff';
    g.lineWidth = w * 0.022;
    g.beginPath();
    g.arc(c, c, c * 0.97, 0, 7);
    g.stroke();
    g.lineCap = g.lineJoin = 'round';
    for (let i = 0; i < 12; i++) {
      g.save();
      g.translate(c, c);
      g.rotate((i / 12) * Math.PI * 2);
      for (const [k, a] of [[0.84, 0.95], [0.73, 0.6], [0.62, 0.3]]) {
        g.globalAlpha = a;
        g.lineWidth = w * 0.016;
        g.beginPath();
        g.moveTo(c * (k + 0.05), -c * 0.055);
        g.lineTo(c * k, 0);
        g.lineTo(c * (k + 0.05), c * 0.055);
        g.stroke();
      }
      g.restore();
    }
  });
  return new THREE.Mesh(new THREE.CircleGeometry(radius, 64).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false }));
}

export interface Crane {
  /** Hangs from the boom; put it where the magnet should be. */
  magnet: THREE.Group;
  /** 0 idle blue, 1 full red alert. */
  charge(k: number): void;
}

const MAST: V3 = [0, 0, -13.6];
const BOOM_Y = 10.5;

function crane(scene: THREE.Scene): Crane & { follow(): void } {
  const lattice = (m: Model, len: number, w: number, color: number, z0: number) => {
    for (const x of [-w, w]) for (const y of [-w, w]) m.add(new THREE.BoxGeometry(0.1, 0.1, len), color, { at: [x, y, z0 + len / 2], roughness: 0.4 });
    const n = Math.round(len / (w * 2));
    for (let i = 0; i < n; i++) {
      const z = z0 + ((i + 0.5) / n) * len;
      const d = Math.hypot(w * 2, len / n);
      const tilt = Math.atan2(w * 2, len / n) * (i % 2 ? 1 : -1);
      for (const s of [-w, w]) {
        m.add(new THREE.BoxGeometry(0.06, 0.06, d), color, { at: [s, 0, z], rot: [tilt, 0, 0], roughness: 0.4 });
        m.add(new THREE.BoxGeometry(0.06, 0.06, d), color, { at: [0, s, z], rot: [0, tilt, 0], roughness: 0.4 });
      }
    }
  };
  const base = cachedModel('scrap:mast', () => {
    const m = new Model();
    m.add(new THREE.CylinderGeometry(1.5, 1.8, 0.8, 32), 0x8d8a92, { at: [0, 0, 0], finish: 'stone' });
    m.add(turned([[0.9, 0.3], [0.8, 1], [0.62, 1.4], [0.55, 9.4], [0.95, 9.6], [0.95, 9.9], [0, 9.9]], 32), YELLOW, { roughness: 0.35 });
    for (let i = 0; i < 6; i++) m.add(new THREE.TorusGeometry(0.6, 0.07, 8, 32), DARK, { at: [0, 1.8 + i * 1.35, 0], rot: [Math.PI / 2, 0, 0] });
    for (let i = 0; i < 16; i++) m.add(new THREE.BoxGeometry(0.6, 0.05, 0.06), 0xc8d0dc, { at: [0, 1.6 + i * 0.5, 0.72], finish: 'metal' });
    return m;
  });
  base.position.set(MAST[0], -0.8, MAST[2]);
  const arm = new THREE.Group();
  arm.position.set(MAST[0], BOOM_Y, MAST[2]);
  arm.add(cachedModel('scrap:boom', () => {
    const m = new Model();
    lattice(m, 8, 0.42, YELLOW, 0.6);
    m.sculpt(carve(0.04, block([0.95, 0.1, 0.4], [0.6, 0.72, 0.8], 0.2), block([0.95, 0.3, 1.2], [0.42, 0.3, 0.3], 0.08)), YELLOW, { cell: 0.07, min: [0.2, -0.8, -0.6], max: [1.7, 1, 1.4], roughness: 0.32 });
    m.add(new THREE.BoxGeometry(0.86, 0.6, 0.05), 0x7ad0f0, { at: [0.95, 0.3, 0.98], roughness: 0.06, glow: 0.3 });
    m.add(new THREE.CylinderGeometry(0.75, 0.75, 0.5, 32), DARK, { at: [0, -0.5, 0], finish: 'metal' });
    for (let i = 0; i < 3; i++) m.add(new THREE.BoxGeometry(1.5, 0.95, 0.42), i % 2 ? 0x6d6a76 : 0x827e8a, { at: [0, 0, -1.3 - i * 0.46], finish: 'stone' });
    return m;
  }));
  const jib = cachedModel('scrap:jib', () => {
    const m = new Model();
    lattice(m, 13, 0.27, 0xd8452e, -13);
    m.add(new THREE.CylinderGeometry(0.34, 0.34, 0.3, 28), DARK, { at: [0, -0.05, 0], rot: [0, 0, Math.PI / 2], finish: 'metal' });
    m.add(new THREE.SphereGeometry(0.13, 16, 12), 0xff4a3a, { at: [0, 0.42, 0], glow: 2.4 });
    return m;
  });
  arm.add(jib);

  const magnet = new THREE.Group();
  magnet.add(cachedModel('scrap:magnet', () => {
    const m = new Model();
    m.add(turned([[1.12, -0.32], [1.3, -0.3], [1.36, -0.12], [1.32, 0.12], [1.05, 0.3], [0.55, 0.42], [0.42, 0.6], [0, 0.62]], 64), 0xd8402e, { roughness: 0.3 });
    m.add(new THREE.TorusGeometry(1.35, 0.07, 10, 64), YELLOW, { at: [0, 0, 0], rot: [Math.PI / 2, 0, 0], roughness: 0.3 });
    // Cooling fins and copper windings showing between them.
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      m.add(new THREE.BoxGeometry(0.72, 0.16, 0.09), i % 3 ? 0xd8402e : 0xfff0d6, { at: [Math.cos(a) * 0.82, 0.42, Math.sin(a) * 0.82], rot: [0, -a, -0.32], roughness: 0.3 });
      m.add(new THREE.SphereGeometry(0.055, 12, 8), 0xc8d0dc, { at: [Math.cos(a + 0.26) * 1.16, 0.27, Math.sin(a + 0.26) * 1.16], finish: 'metal' });
    }
    for (let i = 0; i < 4; i++) m.add(new THREE.TorusGeometry(0.62 + i * 0.055, 0.05, 8, 48), 0xc8692c, { at: [0, -0.28, 0], rot: [Math.PI / 2, 0, 0], metalness: 0.7, roughness: 0.3 });
    m.add(new THREE.CylinderGeometry(0.52, 0.46, 0.34, 40), 0xaab4c4, { at: [0, -0.24, 0], finish: 'metal' });
    m.add(new THREE.CylinderGeometry(1.14, 1.14, 0.06, 48), DARK, { at: [0, -0.22, 0] });
    // Yoke and chains up to the hook.
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2;
      for (let k = 0; k < 8; k++) {
        const f = k / 8;
        const rr = 0.95 * (1 - f) + 0.06;
        m.add(new THREE.TorusGeometry(0.085, 0.025, 7, 16), 0xb4bdcc, { at: [Math.cos(a) * rr, 0.42 + f * 1.25, Math.sin(a) * rr], rot: [k % 2 ? 0 : Math.PI / 2, -a, 0.65], finish: 'metal' });
      }
    }
    m.sculpt(blend(0.06, ball(0, 1.78, 0, 0.2), block([0, 1.95, 0], [0.16, 0.16, 0.16], 0.06)), YELLOW, { cell: 0.05, min: [-0.3, 1.5, -0.3], max: [0.3, 2.2, 0.3], roughness: 0.3 });
    m.add(new THREE.CylinderGeometry(0.045, 0.045, 4.4, 10), DARK, { at: [0, 4.2, 0], finish: 'metal' });
    return m;
  }));
  const coil = new THREE.Mesh(coilGeo(), new THREE.MeshStandardMaterial({ color: 0x101420, emissive: 0x3ab8ff, emissiveIntensity: 2 }));
  coil.position.y = -0.06;
  magnet.add(coil);
  const lamp = new THREE.PointLight(0x3ab8ff, 14, 9, 1.6);
  lamp.position.y = -0.9;
  magnet.add(lamp);
  scene.add(base, arm, magnet);

  const cool = new THREE.Color(0x3ab8ff);
  const hot = new THREE.Color(0xff3a22);
  return {
    magnet,
    charge(k) {
      coil.material.emissive.copy(cool).lerp(hot, k);
      coil.material.emissiveIntensity = 2 + k * 3;
      lamp.color.copy(coil.material.emissive);
      lamp.intensity = 14 + k * 40;
    },
    follow() {
      const dx = magnet.position.x - MAST[0];
      const dz = magnet.position.z - MAST[2];
      arm.rotation.y = Math.atan2(dx, dz);
      jib.position.z = Math.hypot(dx, dz);
    },
  };
}

let ringGeo: THREE.BufferGeometry | null = null;
const coilGeo = () => (ringGeo ??= keep(new THREE.TorusGeometry(1.42, 0.06, 12, 72).rotateX(Math.PI / 2)));

export interface Yard extends Crane {
  tick(t: number, hype: number): void;
}

export function buildYard(scene: THREE.Scene, radius: number): Yard {
  stage(scene, { sky: [0x3f7fc4, 0xffc888], clouds: 0.65, sun: [-9, 12, 6], sunColor: 0xffd9a4, sunPower: 3, fill: [0xc8dcff, 0xb08860, 0.55], reach: 19, center: [0, 0, -2] });
  const Y = -0.85;
  scene.add(ground(110, 0x8f6238, 0xb98a50, { finish: 'earth' }, undefined, Y));
  scene.add(paintedDisc(radius, deck(radius), { finish: 'metal', metalness: 0.35, roughness: 0.42 }, 0.002));
  scene.add(cachedModel(`scrap:plinth:${radius}`, () => {
    const m = new Model();
    m.add(turned([[radius - 0.02, Y], [radius - 0.1, -0.34], [radius + 0.05, -0.3], [radius + 0.05, -0.05], [radius - 0.02, 0]], 120), STEEL, { finish: 'metal' });
    for (let i = 0; i < 60; i++) {
      const a = (i / 60) * Math.PI * 2;
      m.add(new THREE.SphereGeometry(0.06, 10, 8), 0xc8d0dc, { at: [Math.cos(a) * (radius + 0.05), -0.17, Math.sin(a) * (radius + 0.05)], finish: 'metal' });
      if (i % 3 === 0) m.add(new THREE.BoxGeometry(0.3, 0.5, 0.2), DARK, { at: [Math.cos(a) * (radius + 0.04), -0.6, Math.sin(a) * (radius + 0.04)], rot: [0, -a, 0], finish: 'metal' });
      if (i % 6 === 0) m.add(new THREE.SphereGeometry(0.1, 14, 10), 0xffb030, { at: [Math.cos(a) * (radius + 0.06), -0.42, Math.sin(a) * (radius + 0.06)], glow: 2 });
    }
    return m;
  }));

  const put = (m: THREE.Object3D, x: number, z: number, ry = 0, y = 0, s = 1) => {
    m.position.set(x, Y + y, z);
    m.rotation.y = ry;
    m.scale.setScalar(s);
    scene.add(m);
  };
  put(container(PAINTS[0]), -9.8, -9.4, 0.75);
  put(container(PAINTS[1]), -10.4, -9.9, 0.55, 2.2);
  put(container(PAINTS[2]), 9.9, -9.4, -0.72);
  put(container(PAINTS[3]), -5.4, -12.2, 0.1);
  put(container(PAINTS[4]), 5.6, -12.3, -0.08);
  put(container(PAINTS[1]), 14, -4.2, -1.35);
  put(container(PAINTS[2]), -14, -3.6, 1.4);

  const r = seeded(73);
  const cubes: Placement[][] = PAINTS.map(() => []);
  for (const [cx, cz, n] of [[-12.4, 2.4, 3], [12.6, 1.6, 3], [-11.4, 6.2, 2], [11.8, 6, 2], [10.6, -6.2, 1]]) {
    // Little pyramids of pressed cars.
    for (let k = 0; k < n; k++) for (let i = 0; i < n - k; i++) cubes[Math.floor(r() * 5)].push({ at: [cx, Y + k * 0.86, cz + (i - (n - k - 1) / 2) * 1.7], rot: Math.PI / 2 + (r() - 0.5) * 0.24 });
  }
  cubes.forEach((c, i) => c.length && scene.add(repeat(crushed(PAINTS[i], i + 2), c)));
  scene.add(repeat(tires(), [[-10.1, 4.2], [-9.6, 5.6], [10.4, 3.8], [9.5, 6.2], [-11, -5.4], [-7.4, 8.6], [7.6, 8.7], [11, -3.4]].map(([x, z], i) => ({ at: [x, Y, z] as V3, rot: i, scale: 0.9 + (i % 3) * 0.12 }))));

  // Drifts of loose metal banked against the containers.
  const bits: Placement[][] = Array.from({ length: 6 }, () => []);
  for (const [cx, cz, R] of [[-7.4, -9.4, 1.9], [7.5, -9.5, 1.9], [-12, -0.4, 1.4], [12.2, -1.2, 1.4], [0, -11.2, 1.3]]) {
    for (let i = 0; i < 110; i++) {
      const a = r() * 6.3;
      const d = Math.sqrt(r()) * R;
      bits[i % 6].push({ at: [cx + Math.cos(a) * d, Y + (1 - d / R) * R * 0.62 * (0.5 + r() * 0.5) + 0.1, cz + Math.sin(a) * d], rot: new THREE.Euler(r() * 6, r() * 6, r() * 6), scale: 1.3 + r() * 1.3 });
    }
  }
  bits.forEach((b, i) => scene.add(repeat(heapBit(i % 3, METALS[i % 4]), b)));

  const rig = new Model();
  // Floodlight masts with bulbs strung between, and pallets for the crowd.
  const masts: V3[] = [[-13.6, 0, -8], [-3.2, 0, -14.6], [3.2, 0, -14.6], [13.6, 0, -8]];
  masts.forEach(([x, , z], i) => {
    rig.add(new THREE.CylinderGeometry(0.1, 0.15, 7, 14), STEEL, { at: [x, 2.6, z], finish: 'metal' });
    rig.add(new THREE.BoxGeometry(1.5, 0.5, 0.2), DARK, { at: [x, 6.1, z + 0.1], rot: [0.4, -x * 0.05, 0], finish: 'metal' });
    for (const s of [-0.45, 0, 0.45]) rig.add(new THREE.CylinderGeometry(0.17, 0.17, 0.06, 20), 0xffe9b8, { at: [x + s, 6.05, z + 0.24], rot: [Math.PI / 2 + 0.4, 0, 0], glow: 2.4 });
    if (i % 2 === 0) bulbs(rig, [x, 5.4, z], [masts[i + 1][0], 5.4, masts[i + 1][2]], [0xffc466, 0xff8f6a], 16, 1, 0.11);
  });
  const seats: Placement[] = [];
  for (const { at } of around(46, radius + 1.35, Y)) {
    const a = Math.atan2(at[2], at[0]);
    if (Math.sin(a) > 0.72 || (Math.abs(at[0]) < 1.8 && at[2] < 0)) continue;
    rig.add(new THREE.BoxGeometry(1.15, 0.16, 0.95), 0xa9713d, { at: [at[0], Y + 0.42, at[2]], rot: [0, Math.PI / 2 - a, 0], finish: 'wood' });
    rig.add(new THREE.BoxGeometry(1, 0.36, 0.75), 0x7d4f2a, { at: [at[0], Y + 0.17, at[2]], rot: [0, Math.PI / 2 - a, 0], finish: 'wood' });
    for (const s of [-0.045, 0.045]) if (r() > 0.2) seats.push({ at: [Math.cos(a + s * 0.62) * (radius + 1.35), Y + 0.52, Math.sin(a + s * 0.62) * (radius + 1.35)], rot: -a - Math.PI / 2 + (r() - 0.5) * 0.4, scale: 1.05 });
  }
  // Signboard gear on a post.
  for (const s of [-1, 1]) {
    rig.add(new THREE.CylinderGeometry(0.08, 0.1, 2.2, 12), STEEL, { at: [s * 9.4, Y + 1.1, 8.4], finish: 'metal' });
    rig.add(plate([[-0.8, 0], [0, 0.8], [0.8, 0], [0, -0.8]], 0.1, 0.03), YELLOW, { at: [s * 9.4, Y + 2.3, 8.5], rot: [-0.6, 0, 0], roughness: 0.35 });
    rig.add(plate([[0.1, 0.5], [-0.28, -0.06], [-0.02, -0.06], [-0.1, -0.5], [0.28, 0.08], [0.02, 0.08]], 0.05, 0.01), DARK, { at: [s * 9.4, Y + 2.34, 8.58], rot: [-0.6, 0, 0] });
  }
  scene.add(rig.mesh());
  const crowd = new Crowd(seats);
  scene.add(crowd);
  scene.add(repeat(tree(0x6a9a38, 7), [[-17, -11, 1.1], [17, -11, 1.1], [-18, 3, 1], [18, 2, 1]].map(([x, z, s]) => ({ at: [x, Y, z] as V3, rot: x, scale: s }))));
  scene.add(repeat(bush(0x6b9438, 0, 3), [[-14.6, 0], [15, -1], [-13.6, 8], [13.8, 8.2], [-8, -14.6], [8.4, -14.6]].map(([x, z], i) => ({ at: [x, Y, z] as V3, rot: i, scale: 0.9 + (i % 3) * 0.2 }))));
  scene.add(meadow(420, [21, 15], (x, z) => Math.hypot(x, z) < radius + 2.6 || Math.sin(x * 0.8) * Math.sin(z * 0.7) < 0.1, 0x8a9a3c, 15, Y, [0, -2]));
  const dust = new Motes(60, [24, 6, 20], [0, 2.6, 0], 0.18, 0.035, 0xffdca0, 1.5);
  scene.add(dust);

  const c = crane(scene);
  return {
    magnet: c.magnet,
    charge: c.charge,
    tick(t, hype) {
      c.follow();
      crowd.tick(t, hype);
      dust.tick(t);
    },
  };
}
