import * as THREE from 'three';
import { cachedModel, Model } from '../../render/model';
import { starShape } from '../../render/props';
import { block, blend, carve, ellipsoid, inflate, overlap, type Sdf, type V3 } from '../../render/sculpt';
import { around, bulbs, bunting, bush, Crowd, ground, meadow, painted, paintedDisc, plate, repeat, seeded, stage, tree, turned, type Placement } from './stagecraft';

/* Kart Clash: the bumper ring of a travelling fair, early evening. */

const DARK = 0x262a45;

function floorPaint(): THREE.CanvasTexture {
  return painted('fair:floor', 2048, 2048, (g, w) => {
    const c = w / 2;
    const u = w / 23.2;
    const r = seeded(14);
    g.fillStyle = '#27305e';
    g.fillRect(0, 0, w, w);
    // Swirling pinwheel of steel sheets.
    for (let i = 0; i < 16; i++) {
      g.fillStyle = i % 2 ? '#2b3a78' : '#3a4f9a';
      g.beginPath();
      const a = (i / 16) * Math.PI * 2;
      const b = ((i + 1) / 16) * Math.PI * 2;
      g.moveTo(c, c);
      for (let k = 0; k <= 20; k++) g.lineTo(c + Math.cos(a + k * 0.045) * k * 0.56 * u, c + Math.sin(a + k * 0.045) * k * 0.56 * u);
      for (let k = 20; k >= 0; k--) g.lineTo(c + Math.cos(b + k * 0.045) * k * 0.56 * u, c + Math.sin(b + k * 0.045) * k * 0.56 * u);
      g.fill();
    }
    g.lineWidth = 2.5;
    g.strokeStyle = 'rgba(10,12,40,0.5)';
    for (let i = 0; i < 24; i++) {
      g.beginPath();
      g.moveTo(i * u, 0);
      g.lineTo(i * u, w);
      g.moveTo(0, i * u);
      g.lineTo(w, i * u);
      g.stroke();
    }
    const ring = (rad: number, width: number, color: string) => {
      g.strokeStyle = color;
      g.lineWidth = width * u;
      g.beginPath();
      g.arc(c, c, rad * u, 0, 7);
      g.stroke();
    };
    // Checkered ring.
    for (let i = 0; i < 48; i++) for (const k of [0, 1]) {
      g.strokeStyle = (i + k) % 2 ? '#fff3d8' : '#161a36';
      g.lineWidth = 0.42 * u;
      g.beginPath();
      g.arc(c, c, (6.1 + k * 0.42) * u, (i / 48) * Math.PI * 2, ((i + 1) / 48) * Math.PI * 2 + 0.002);
      g.stroke();
    }
    ring(5.82, 0.1, '#ffc02e');
    ring(6.8, 0.1, '#ffc02e');
    ring(10.6, 0.7, '#e8463c');
    ring(10.2, 0.09, '#ffc02e');
    // Lightning star in the middle.
    g.fillStyle = '#e8463c';
    g.beginPath();
    g.arc(c, c, 2.5 * u, 0, 7);
    g.fill();
    ring(2.5, 0.12, '#fff3d8');
    g.fillStyle = '#ffc02e';
    g.beginPath();
    starShape(2.15 * u, 0.56, 8).getPoints().forEach((p, i) => (i ? g.lineTo(c + p.x, c + p.y) : g.moveTo(c + p.x, c + p.y)));
    g.fill();
    g.fillStyle = '#27305e';
    g.beginPath();
    for (const [x, y] of [[0.35, -1.05], [-0.62, 0.18], [-0.08, 0.18], [-0.36, 1.05], [0.62, -0.22], [0.08, -0.22]]) g.lineTo(c + x * u, c + y * u);
    g.fill();
    // Rubber streaks.
    for (let i = 0; i < 90; i++) {
      const a = r() * 6.3;
      const d = (2 + r() * 8) * u;
      g.strokeStyle = `rgba(8,8,22,${0.08 + r() * 0.16})`;
      g.lineWidth = (0.1 + r() * 0.1) * u;
      g.beginPath();
      g.arc(c + Math.cos(a) * d, c + Math.sin(a) * d, (0.8 + r() * 2.6) * u, r() * 6, r() * 6 + 0.5 + r());
      g.stroke();
    }
  });
}

/** Padded barrier: fat vinyl roll on a steel foot, with a lamp on every other one. */
function barrier(lamp: boolean): THREE.Mesh {
  return cachedModel(`fair:barrier:${lamp}`, () => {
    const m = new Model();
    const color = lamp ? 0xe8463c : 0xfff1d6;
    m.add(new THREE.CapsuleGeometry(0.4, 1.0, 10, 28), color, { at: [0, 0.48, 0], rot: [0, 0, Math.PI / 2], roughness: 0.32 });
    for (const x of [-0.45, 0, 0.45]) m.add(new THREE.TorusGeometry(0.405, 0.028, 8, 32), lamp ? 0xffc02e : 0xe8463c, { at: [x, 0.48, 0], rot: [0, Math.PI / 2, 0] });
    m.add(new THREE.BoxGeometry(1.5, 0.2, 0.9), DARK, { at: [0, 0.08, 0], finish: 'metal' });
    if (lamp) {
      m.add(new THREE.CylinderGeometry(0.1, 0.14, 0.24, 18), 0xffc02e, { at: [0, 0.96, 0], finish: 'metal' });
      m.add(new THREE.SphereGeometry(0.17, 20, 14), 0xffe29a, { at: [0, 1.18, 0], glow: 2.2 });
    }
    return m;
  });
}

function tent(a: number, b: number): THREE.Mesh {
  return cachedModel(`fair:tent:${a}`, () => {
    const m = new Model();
    const N = 16;
    const roof = Array.from({ length: 15 }, (_, i) => new THREE.Vector2(3.05 * (1 - i / 14) + 0.05, 1.82 + 2.6 * (i / 14) ** 1.7));
    const wall = [new THREE.Vector2(2.75, 0), new THREE.Vector2(2.68, 0.95), new THREE.Vector2(2.6, 1.9)];
    // One gore of cloth per stripe keeps the seams crisp.
    for (let i = 0; i < N; i++) {
      const [from, span] = [(i / N) * Math.PI * 2, (Math.PI * 2) / N];
      for (const line of [roof, wall]) m.add(new THREE.LatheGeometry(line, 6, from, span), i % 2 ? a : b, { finish: 'fabric' });
    }
    for (let i = 0; i < N; i++) {
      const t = ((i + 0.5) / N) * Math.PI * 2 - Math.PI;
      m.add(new THREE.SphereGeometry(0.58, 14, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2).scale(1, 0.75, 0.12), i % 2 ? b : a, { at: [Math.cos(t) * 3.04, 1.86, Math.sin(t) * 3.04], rot: [0, Math.PI / 2 - t, 0], finish: 'fabric' });
    }
    m.add(new THREE.TorusGeometry(3.05, 0.05, 8, 80), 0xffc02e, { at: [0, 1.85, 0], rot: [Math.PI / 2, 0, 0], finish: 'metal' });
    m.add(new THREE.CylinderGeometry(0.04, 0.05, 1.2, 10), 0xffc02e, { at: [0, 4.9, 0], finish: 'metal' });
    m.add(new THREE.SphereGeometry(0.13, 16, 10), 0xffc02e, { at: [0, 5.5, 0], finish: 'metal' });
    m.add(plate([[0, 0.24], [0.8, 0], [0, -0.24]], 0.03, 0), b, { at: [0.04, 5.2, 0], finish: 'fabric' });
    // Curtained doorway on the arena side.
    m.add(new THREE.SphereGeometry(0.9, 24, 16).scale(0.8, 1.7, 0.25), DARK, { at: [0, 0.3, 2.6] });
    for (const s of [-1, 1]) m.add(new THREE.SphereGeometry(0.5, 16, 12).scale(0.42, 1.8, 0.3), 0xffc02e, { at: [s * 0.62, 0.85, 2.72], rot: [0, 0, s * 0.2], finish: 'fabric' });
    return m;
  });
}

/** Big wheel: the frame stays put, `wheel` turns, `cabins` stay level. */
function bigWheel(): { group: THREE.Group; wheel: THREE.Mesh; cabins: THREE.Mesh[] } {
  const group = new THREE.Group();
  const R = 5.4;
  const legs = cachedModel('fair:legs', () => {
    const m = new Model();
    for (const z of [-0.95, 0.95]) for (const s of [-1, 1]) m.add(new THREE.CylinderGeometry(0.15, 0.2, 7.2, 16), 0xfff1d6, { at: [s * 1.6, 3.25, z], rot: [0, 0, s * 0.46], roughness: 0.4 });
    m.add(new THREE.CylinderGeometry(0.34, 0.34, 2.4, 28), 0xffc02e, { at: [0, 6.4, 0], rot: [Math.PI / 2, 0, 0], finish: 'metal' });
    m.add(new THREE.BoxGeometry(6, 0.5, 3), 0x5a3fa8, { at: [0, 0.25, 0], finish: 'wood' });
    return m;
  });
  const wheel = cachedModel('fair:wheel', () => {
    const m = new Model();
    for (const z of [-0.55, 0.55]) {
      m.add(new THREE.TorusGeometry(R, 0.1, 10, 96), 0xe8463c, { at: [0, 0, z], roughness: 0.35 });
      m.add(new THREE.TorusGeometry(R * 0.55, 0.06, 8, 72), 0xffc02e, { at: [0, 0, z], roughness: 0.35 });
      for (let i = 0; i < 12; i++) m.add(new THREE.CylinderGeometry(0.045, 0.06, R, 8), 0xfff1d6, { at: [Math.cos((i / 12) * Math.PI * 2) * R * 0.5, Math.sin((i / 12) * Math.PI * 2) * R * 0.5, z], rot: [0, 0, (i / 12) * Math.PI * 2 - Math.PI / 2] });
      for (let i = 0; i < 48; i++) m.add(new THREE.SphereGeometry(0.095, 10, 7), [0xffe29a, 0xff8f6a, 0x7ae6ff][i % 3], { at: [Math.cos((i / 48) * Math.PI * 2) * R, Math.sin((i / 48) * Math.PI * 2) * R, z * 1.24], glow: 2.4 });
    }
    m.add(new THREE.ExtrudeGeometry(starShape(1.15, 0.55, 8), { depth: 0.2, bevelEnabled: true, bevelSize: 0.06, bevelThickness: 0.06, bevelSegments: 2 }), 0xffc02e, { at: [0, 0, 0.7], glow: 0.5 });
    return m;
  });
  wheel.position.y = 6.4;
  group.add(legs, wheel);
  const tones = [0x3fa9f5, 0xff6a5e, 0x58c26a, 0xffb02e, 0xa56bff, 0xff7fc0];
  const cabins = Array.from({ length: 12 }, (_, i) => {
    const c = cachedModel(`fair:cabin:${i % 6}`, () => {
      const m = new Model();
      const t = tones[i % 6];
      m.sculpt(carve(0.04, block([0, -0.75, 0], [0.56, 0.42, 0.48], 0.24), block([0, -0.35, 0], [0.46, 0.42, 0.38], 0.16)), t, { cell: 0.055, min: [-0.6, -1.2, -0.52], max: [0.6, -0.25, 0.52], roughness: 0.3 });
      m.add(new THREE.ConeGeometry(0.78, 0.36, 28), t, { at: [0, 0.12, 0], roughness: 0.35 });
      for (const x of [-0.46, 0.46]) m.add(new THREE.CylinderGeometry(0.03, 0.03, 0.7, 8), 0xfff1d6, { at: [x, -0.25, 0] });
      return m;
    });
    group.add(c);
    return c;
  });
  return { group, wheel, cabins };
}

function stall(kind: 0 | 1): THREE.Mesh {
  return cachedModel(`fair:stall:${kind}`, () => {
    const m = new Model();
    const [body, trim] = kind ? [0x3fa9a0, 0xfff1d6] : [0xe8463c, 0xffd98a];
    m.add(new THREE.BoxGeometry(2.6, 1.05, 1.5), body, { at: [0, 0.62, 0], finish: 'wood', grain: 'y' });
    m.add(new THREE.BoxGeometry(2.8, 0.12, 1.75), trim, { at: [0, 1.2, 0.05], finish: 'wood' });
    for (const x of [-1.2, 1.2]) for (const z of [-0.62, 0.72]) m.add(new THREE.CylinderGeometry(0.05, 0.05, 1.7, 12), 0xffc02e, { at: [x, 2, z], finish: 'metal' });
    for (let i = 0; i < 9; i++) m.add(new THREE.BoxGeometry(0.33, 0.06, 2.2), i % 2 ? trim : body, { at: [-1.32 + i * 0.33, 2.86, 0.12], rot: [0.28, 0, 0], finish: 'fabric' });
    for (let i = 0; i < 9; i++) m.add(new THREE.CylinderGeometry(0.165, 0.165, 0.05, 16), i % 2 ? trim : body, { at: [-1.32 + i * 0.33, 2.5, 1.18], rot: [Math.PI / 2 - 0.1, 0, 0], finish: 'fabric' });
    for (const x of [-0.95, 0.95]) {
      m.add(new THREE.CylinderGeometry(0.42, 0.42, 0.14, 32), 0x7a4a2c, { at: [x, 0.42, 0.86], rot: [Math.PI / 2, 0, 0], finish: 'wood' });
      m.add(new THREE.TorusGeometry(0.42, 0.05, 8, 32), 0xffc02e, { at: [x, 0.42, 0.88], finish: 'metal' });
    }
    if (kind) for (let i = 0; i < 7; i++) {
      // Spun sugar on sticks.
      m.add(new THREE.CylinderGeometry(0.025, 0.025, 0.5, 8), 0xfff1d6, { at: [-1 + i * 0.33, 1.46, 0.35] });
      m.add(new THREE.SphereGeometry(0.17, 16, 12), [0xff9ac8, 0x9ad8ff, 0xffe08a][i % 3], { at: [-1 + i * 0.33, 1.78, 0.35], scale: [1, 1.15, 1], finish: 'fur' });
    } else for (let i = 0; i < 8; i++) {
      // Striped cones brimming with popcorn.
      const x = -1 + i * 0.29;
      m.add(new THREE.CylinderGeometry(0.12, 0.07, 0.3, 16), i % 2 ? 0xe8463c : 0xffffff, { at: [x, 1.42, 0.4] });
      for (let k = 0; k < 5; k++) m.add(new THREE.SphereGeometry(0.06, 7, 5), 0xfff0b8, { at: [x + Math.cos(k * 1.26) * 0.06, 1.6 + (k % 2) * 0.04, 0.4 + Math.sin(k * 1.26) * 0.06] });
    }
    return m;
  });
}

export interface KartParts {
  body: THREE.Mesh;
  /** Lamp housings; hide the first child to blow the bulb. */
  lamps: THREE.Group[];
}

/** Bumper kart: a fat rubber-ringed pod with a marquee arch of three big bulbs behind the seat. */
export function buildKart(accent: number, lampCount: number): KartParts {
  const body = cachedModel(`fair:kart:${accent}`, () => {
    const m = new Model();
    const shell: Sdf = blend(0.18, ellipsoid([0, 0.5, 0.25], [0.74, 0.36, 1.05]), block([0, 0.52, -0.5], [0.7, 0.3, 0.52], 0.24), ellipsoid([0, 0.66, 0.72], [0.4, 0.22, 0.5]));
    const pod = carve(0.06, shell, ellipsoid([0, 0.98, -0.12], [0.5, 0.52, 0.56]));
    m.sculpt(pod, accent, { cell: 0.05, min: [-0.85, 0.1, -1.1], max: [0.85, 1.0, 1.35], roughness: 0.16 });
    // Racing stripes: a skin laid over the nose, so their edges stay sharp.
    for (const x of [-0.16, 0.16]) m.sculpt(overlap(0.004, inflate(pod, 0.012), block([x, 0.9, 0.95], [0.06, 0.4, 0.62], 0.02)), 0xfff1d6, { cell: 0.028, min: [x - 0.1, 0.5, 0.3], max: [x + 0.1, 1.05, 1.35], roughness: 0.16 });
    // Rubber ring and its chrome bead.
    const ring = new THREE.TorusGeometry(0.95, 0.15, 14, 72);
    m.add(ring, 0x23233a, { at: [0, 0.3, 0.06], rot: [Math.PI / 2, 0, 0], scale: [1, 1.25, 1], roughness: 0.75 });
    m.add(new THREE.TorusGeometry(1.0, 0.045, 10, 72), 0xdfe6f2, { at: [0, 0.42, 0.06], rot: [Math.PI / 2, 0, 0], scale: [0.98, 1.24, 1], finish: 'metal' });
    m.add(new THREE.CylinderGeometry(0.8, 0.7, 0.16, 36), DARK, { at: [0, 0.14, 0] });
    // Seat, wheel, headlamps, fins.
    m.sculpt(blend(0.08, block([0, 0.92, -0.62], [0.42, 0.34, 0.12], 0.1), block([0, 0.62, -0.32], [0.4, 0.1, 0.34], 0.08)), 0xfff1d6, { cell: 0.045, min: [-0.5, 0.48, -0.8], max: [0.5, 1.32, 0.08], finish: 'fabric' });
    m.add(new THREE.CylinderGeometry(0.035, 0.035, 0.42, 12), 0xdfe6f2, { at: [0, 0.88, 0.42], rot: [-0.8, 0, 0], finish: 'metal' });
    m.add(new THREE.TorusGeometry(0.2, 0.035, 10, 32), 0x23233a, { at: [0, 1.02, 0.28], rot: [-0.8, 0, 0], roughness: 0.6 });
    m.pair(new THREE.SphereGeometry(0.15, 24, 16), 0xdfe6f2, { at: [0.42, 0.62, 0.98], finish: 'metal' });
    m.pair(new THREE.SphereGeometry(0.12, 20, 14), 0xffeeb0, { at: [0.43, 0.63, 1.06], glow: 1.6 });
    for (const s of [-1, 1]) m.add(plate([[0, 0], [0.55, 0], [0.7, 0.42], [0.45, 0.34]], 0.08, 0.03), accent, { at: [s * 0.6, 0.66, -0.55], rot: [0, Math.PI / 2, 0], roughness: 0.16 });
    // Marquee arch.
    const arch = new THREE.CatmullRomCurve3([new THREE.Vector3(-0.68, 0.6, -0.86), new THREE.Vector3(-0.72, 1.5, -0.9), new THREE.Vector3(0, 1.92, -0.92), new THREE.Vector3(0.72, 1.5, -0.9), new THREE.Vector3(0.68, 0.6, -0.86)]);
    m.add(new THREE.TubeGeometry(arch, 48, 0.055, 12), 0xffc02e, { finish: 'metal' });
    for (let i = 0; i < 3; i++) {
      const [x, y] = lampAt(i);
      m.add(turned([[0, 0], [0.17, 0], [0.2, 0.08], [0.15, 0.2], [0, 0.2]], 24), DARK, { at: [x, y - 0.12, -0.92], rot: [0, 0, -x * 0.5], finish: 'metal' });
    }
    return m;
  });
  const lamps = Array.from({ length: lampCount }, (_, i) => {
    const g = new THREE.Group();
    const [x, y] = lampAt(i);
    g.position.set(x, y, -0.92);
    g.rotation.z = -x * 0.5;
    g.add(cachedModel(`fair:bulb:${accent}`, () => {
      const m = new Model();
      // Threaded brass base, glowing filament, pear-shaped glass.
      m.add(new THREE.CylinderGeometry(0.17, 0.15, 0.24, 24), accent, { at: [0, 0.14, 0], roughness: 0.2 });
      for (let k = 0; k < 3; k++) m.add(new THREE.TorusGeometry(0.17, 0.026, 8, 24), 0xffc02e, { at: [0, 0.07 + k * 0.08, 0], rot: [Math.PI / 2, 0, 0], finish: 'metal' });
      m.add(turned([[0.13, 0.26], [0.15, 0.36], [0.24, 0.52], [0.3, 0.68], [0.28, 0.84], [0.17, 0.97], [0, 1.02]], 32), 0xffd66a, { roughness: 0.05, glow: 1.1 });
      return m;
    }));
    return g;
  });
  return { body, lamps };
}

function lampAt(i: number): [number, number] {
  return [(i - 1) * 0.62, i === 1 ? 2.05 : 1.78];
}

export interface Fair {
  tick(t: number, hype: number): void;
}

export function buildFair(scene: THREE.Scene, radius: number): Fair {
  stage(scene, { sky: [0x4a62c8, 0xffc79a], clouds: 0.7, sun: [-8, 13, 7], sunColor: 0xffdcae, sunPower: 2.9, fill: [0xc4ccff, 0x9a7a60, 0.6], reach: 24, center: [0, 0, -3] });
  scene.add(ground(120, 0x3c7d3a, 0x6aa348, { finish: 'foliage' }, undefined, -0.62));
  scene.add(cachedModel(`fair:base:${radius}`, () => {
    const m = new Model();
    m.add(new THREE.CylinderGeometry(radius + 1.35, radius + 1.55, 0.62, 96), 0x5a3fa8, { at: [0, -0.33, 0], finish: 'wood' });
    m.add(new THREE.TorusGeometry(radius + 1.42, 0.1, 10, 110), 0xffc02e, { at: [0, -0.06, 0], rot: [Math.PI / 2, 0, 0], finish: 'metal' });
    for (let i = 0; i < 72; i++) m.add(new THREE.SphereGeometry(0.1, 10, 7), i % 2 ? 0xffe29a : 0xff9a7a, { at: [Math.cos((i / 72) * Math.PI * 2) * (radius + 1.56), -0.32, Math.sin((i / 72) * Math.PI * 2) * (radius + 1.56)], glow: 2.2 });
    // Sandy apron and paths between the attractions.
    m.add(new THREE.CylinderGeometry(radius + 5, radius + 5.2, 0.08, 72), 0xd9b27c, { at: [0, -0.6, 0], finish: 'earth' });
    for (const [x, z, a] of [[-15, -8, 0.5], [15, -8, -0.5], [0, -17, 1.57], [-16, 6, -0.35], [16, 6, 0.35]]) m.add(new THREE.BoxGeometry(10, 0.07, 3.4), 0xd9b27c, { at: [x, -0.6, z], rot: [0, a, 0], finish: 'earth' });
    return m;
  }));
  scene.add(paintedDisc(radius + 0.65, floorPaint(), { finish: 'metal', metalness: 0.25, roughness: 0.34 }, 0.004));
  const pads = around(44, radius + 0.42);
  scene.add(repeat(barrier(true), pads.filter((_, i) => i % 2 === 0)), repeat(barrier(false), pads.filter((_, i) => i % 2 === 1)));

  const put = (m: THREE.Object3D, x: number, z: number, ry = 0, s = 1) => {
    m.position.set(x, -0.6, z);
    m.rotation.y = ry;
    m.scale.setScalar(s);
    scene.add(m);
  };
  put(tent(0xe8463c, 0xfff1d6), -16.4, -11.6, 0.75, 1.25);
  put(tent(0x3f8fd8, 0xffe08a), 16.6, -11.8, -0.75, 1.25);
  put(tent(0x8a5cd8, 0xfff1d6), -9.6, -18.8, 0.3, 1);
  put(tent(0x2fa88c, 0xfff1d6), 10, -19.2, -0.3, 1);
  put(tent(0xffa52e, 0xfff1d6), -19.8, 1.6, 1.3, 0.95);
  put(tent(0xe85a9a, 0xfff1d6), 19.9, 1.8, -1.3, 0.95);
  put(stall(0), -15.2, -4.6, 1.15, 1);
  put(stall(1), 15.4, -4.8, -1.15, 1);
  put(stall(1), -14.7, 7, 1.9, 0.95);
  put(stall(0), 14.8, 7.2, -1.9, 0.95);
  const wheel = bigWheel();
  put(wheel.group, 0, -20.5, 0, 0.92);

  const rig = cachedModel('fair:rig', () => {
    const m = new Model();
    const warm = [0xffc466, 0xff8f6a, 0x7ae6ff];
    const poles: V3[] = [];
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
      const p: V3 = [Math.cos(a) * 14.1, 0, Math.sin(a) * 14.1];
      poles.push(p);
      m.add(new THREE.CylinderGeometry(0.1, 0.15, 5, 16), 0xfff1d6, { at: [p[0], 1.9, p[2]], roughness: 0.4 });
      m.add(new THREE.TorusGeometry(0.15, 0.05, 8, 24), 0xe8463c, { at: [p[0], 1.6, p[2]], rot: [Math.PI / 2, 0, 0] });
      m.add(new THREE.SphereGeometry(0.22, 18, 12), 0xffc02e, { at: [p[0], 4.5, p[2]], finish: 'metal' });
    }
    // Strings run round the ring but leave the camera's side open.
    for (let i = 0; i < 8; i++) {
      if (i === 1) continue;
      const [a, b] = [poles[i], poles[(i + 1) % 8]];
      bulbs(m, [a[0], 4.35, a[2]], [b[0], 4.35, b[2]], warm, 14, 0.9, 0.12, 2.4);
      if (i > 2) bunting(m, [a[0], 3.6, a[2]], [b[0], 3.6, b[2]], [0xe8463c, 0xffc02e, 0x3fa9f5, 0xfff1d6], 12, 0.8, 0.4);
    }
    return m;
  });
  scene.add(rig);

  const r = seeded(50);
  const folk: Placement[] = [];
  for (let i = 0; i < 96; i++) {
    const a = (i / 96) * Math.PI * 2;
    // Nobody stands between the camera and the ring.
    if (Math.sin(a) > 0.62 || r() < 0.18) continue;
    const d = 13.1 + r() * 0.8;
    folk.push({ at: [Math.cos(a) * d, -0.56, Math.sin(a) * d], rot: -a - Math.PI / 2 + (r() - 0.5) * 0.4, scale: 1.3 });
  }
  const crowd = new Crowd(folk);
  scene.add(crowd);
  scene.add(repeat(tree(0x3f9a3c, 1), [[-23, -16, 1.2], [23.5, -16.5, 1.2], [-5, -26, 1.2], [5.6, -26.5, 1.1], [-25, -4, 1.1], [25, -4, 1.1]].map(([x, z, s]) => ({ at: [x, -0.65, z] as V3, rot: x, scale: s }))));
  scene.add(repeat(bush(0x3f9440, 0xffc84a, 2), [[-18.4, -7.4], [18.6, -7.6], [-12.4, -14.6], [12.6, -14.8], [-17.6, 9], [17.4, 9.2], [-5, -17], [5, -17]].map(([x, z], i) => ({ at: [x, -0.6, z] as V3, rot: i, scale: 1.1 + (i % 3) * 0.2 }))));
  scene.add(meadow(1300, [25, 18], (x, z) => Math.hypot(x, z) < radius + 5.4, 0x4f9a3a, 19, -0.62, [0, -5]));
  return {
    tick(t, hype) {
      crowd.tick(t, hype);
      const a = t * 0.18;
      wheel.wheel.rotation.z = a;
      wheel.cabins.forEach((c, i) => {
        const k = a + (i / 12) * Math.PI * 2;
        c.position.set(Math.cos(k) * 5.4, 6.4 + Math.sin(k) * 5.4, 0);
        c.rotation.z = Math.sin(t * 1.4 + i) * 0.08;
      });
    },
  };
}
