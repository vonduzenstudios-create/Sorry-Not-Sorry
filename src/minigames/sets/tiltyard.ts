import * as THREE from 'three';
import { cachedModel, Model } from '../../render/model';
import { starShape } from '../../render/props';
import { ball, blend, block, carve, ellipsoid, limb, mirror, type V3 } from '../../render/sculpt';
import { around, boulder, bunting, bush, Crowd, ground, meadow, Motes, painted, paintedDisc, plate, repeat, seeded, stage, tree, turned, type Placement } from './stagecraft';

/* Knight Joust: a sandy tiltyard under the castle walls on tournament day. */

const TIMBER = 0x8a5630;
const GOLD = 0xffbe3a;
const HERALD = [0xd83a3a, 0x7a4ad0, 0x2c9a58, 0xf0a020];

function sand(radius: number): THREE.CanvasTexture {
  return painted('tilt:sand', 2048, 2048, (g, w) => {
    const c = w / 2;
    const u = w / (radius * 2);
    const r = seeded(77);
    const base = g.createRadialGradient(c, c, 0, c, c, c);
    base.addColorStop(0, '#dfae68');
    base.addColorStop(0.7, '#d29a55');
    base.addColorStop(1, '#a9713d');
    g.fillStyle = base;
    g.fillRect(0, 0, w, w);
    for (let i = 0; i < 9000; i++) {
      g.fillStyle = r() > 0.5 ? 'rgba(255,230,170,0.16)' : 'rgba(110,62,24,0.14)';
      const s = 1 + r() * 4;
      g.fillRect(r() * w, r() * w, s, s);
    }
    // Rake lines drawn in circles.
    for (let k = 1.8; k < radius - 0.2; k += 0.13) {
      g.strokeStyle = `rgba(120,70,30,${0.08 + r() * 0.12})`;
      g.lineWidth = 3;
      g.beginPath();
      g.arc(c, c, k * u, r() * 6, r() * 6 + 4.6);
      g.stroke();
    }
    // Chalk rings.
    for (const k of [3, 6]) {
      g.strokeStyle = 'rgba(255,248,226,0.9)';
      g.lineWidth = 0.13 * u;
      g.setLineDash([0.75 * u, 0.12 * u]);
      g.beginPath();
      g.arc(c, c, k * u, 0, 7);
      g.stroke();
    }
    g.setLineDash([]);
    // Hoofprints wandering about.
    for (let i = 0; i < 26; i++) {
      let [x, y, a] = [c + (r() - 0.5) * 14 * u, c + (r() - 0.5) * 14 * u, r() * 6.3];
      for (let k = 0; k < 12; k++) {
        a += (r() - 0.5) * 0.4;
        x += Math.cos(a) * 0.42 * u;
        y += Math.sin(a) * 0.42 * u;
        g.strokeStyle = 'rgba(98,54,22,0.36)';
        g.lineWidth = 0.045 * u;
        g.beginPath();
        const s = k % 2 ? 0.12 : -0.12;
        g.arc(x - Math.sin(a) * s * u, y + Math.cos(a) * s * u, 0.085 * u, a - 2.2, a + 2.2);
        g.stroke();
      }
    }
    // Quartered roundel with a horseshoe.
    for (let i = 0; i < 4; i++) {
      g.fillStyle = i % 2 ? '#f3e2ba' : '#c8322f';
      g.beginPath();
      g.moveTo(c, c);
      g.arc(c, c, 1.42 * u, (i * Math.PI) / 2, ((i + 1) * Math.PI) / 2);
      g.fill();
    }
    g.strokeStyle = '#5a2a1a';
    g.lineWidth = 0.09 * u;
    g.beginPath();
    g.arc(c, c, 1.42 * u, 0, 7);
    g.stroke();
    for (const [width, color] of [[0.46, '#5a2a1a'], [0.32, '#ffbe3a']] as const) {
      g.strokeStyle = color;
      g.lineWidth = width * u;
      g.beginPath();
      g.arc(c, c - 0.08 * u, 0.68 * u, 2.4, 0.75);
      g.stroke();
    }
    g.fillStyle = '#5a2a1a';
    for (let i = 0; i < 6; i++) {
      const a = 2.7 + i * 0.75;
      g.beginPath();
      g.arc(c + Math.cos(a) * 0.68 * u, c - 0.08 * u + Math.sin(a) * 0.68 * u, 0.055 * u, 0, 7);
      g.fill();
    }
  });
}

/** Heater shield, facing +z, about one unit tall. */
function shieldParts(m: Model, at: V3, yaw: number, size: number, field: number, charge: number): void {
  const outline: [number, number][] = [[-0.42, 0.46], [0, 0.52], [0.42, 0.46], [0.42, 0.02], [0.3, -0.28], [0, -0.56], [-0.3, -0.28], [-0.42, 0.02]];
  const sc = (k: number, d: number) => plate(outline.map(([x, y]) => [x * k, y * k]), d, 0.025);
  const put = (geo: THREE.BufferGeometry, color: number, z: number, o = {}) => m.add(geo, color, { at: [at[0] + Math.sin(yaw) * z * size, at[1], at[2] + Math.cos(yaw) * z * size], rot: [0, yaw, 0], scale: size, ...o });
  put(sc(1.1, 0.07), GOLD, 0, { finish: 'metal' });
  put(sc(0.96, 0.07), field, 0.035, { finish: 'wood' });
  put(plate([[-0.08, 0.44], [0.08, 0.44], [0.08, -0.4], [0, -0.5], [-0.08, -0.4]], 0.05, 0.01), charge, 0.08);
  put(plate([[-0.38, 0.16], [0.38, 0.16], [0.38, 0], [-0.38, 0]], 0.05, 0.01), charge, 0.08);
  put(new THREE.SphereGeometry(0.13, 20, 14).scale(1, 1, 0.6), GOLD, 0.12, { finish: 'metal' });
}

function fencePanel(hue: number, plain: boolean): THREE.Mesh {
  return cachedModel(`tilt:fence:${hue}:${plain}`, () => {
    const m = new Model();
    m.sculpt(blend(0.03, limb([0, -0.1, 0], [0, 1.12, 0], 0.13, 0.115)), TIMBER, { cell: 0.045, min: [-0.2, -0.25, -0.2], max: [0.2, 1.3, 0.2], finish: 'wood', grain: 'y' });
    m.add(new THREE.SphereGeometry(0.15, 18, 12), GOLD, { at: [0, 1.26, 0], finish: 'metal' });
    for (const y of [0.42, 0.95]) m.add(new THREE.CylinderGeometry(0.075, 0.085, 1.56, 14), 0xa56a3a, { at: [0.74, y, 0], rot: [0, 0, Math.PI / 2], finish: 'wood', grain: 'y' });
    if (!plain) {
      // Tournament cloth slung over the top rail.
      const cloth = plate([[0.14, 1.03], [1.34, 1.03], [1.34, 0.42], [1.04, 0.2], [0.74, 0.42], [0.44, 0.2], [0.14, 0.42]], 0.05, 0.02);
      for (const z of [-0.1, 0.1]) m.add(cloth, HERALD[hue], { at: [0, 0, z], finish: 'fabric' });
      m.add(new THREE.CapsuleGeometry(0.115, 1.1, 6, 16), HERALD[hue], { at: [0.74, 0.98, 0], rot: [0, 0, Math.PI / 2], finish: 'fabric' });
      for (const z of [-0.14, 0.14]) m.add(new THREE.ExtrudeGeometry(starShape(0.2, 0.5, 5), { depth: 0.02, bevelEnabled: false }), 0xfff0cc, { at: [0.74, 0.7, z], rot: [0, z < 0 ? Math.PI : 0, 0] });
    }
    return m;
  });
}

/** Eight-sided campaign tent with a heraldic shield over the door. */
function pavilion(hue: number): THREE.Mesh {
  return cachedModel(`tilt:pavilion:${hue}`, () => {
    const m = new Model();
    const [a, b] = [HERALD[hue], 0xfff0d2];
    for (let i = 0; i < 16; i++) {
      const [from, span] = [(i / 16) * Math.PI * 2, Math.PI / 8];
      const cloth = i % 2 ? a : b;
      m.add(new THREE.LatheGeometry([[2.05, 0], [1.9, 1.1], [1.85, 2.1]].map(([x, y]) => new THREE.Vector2(x, y)), 3, from, span), cloth, { finish: 'fabric' });
      m.add(new THREE.LatheGeometry([[2.2, 1.86], [1.85, 2.1], [1.2, 2.72], [0.55, 3.6], [0.08, 4.5]].map(([x, y]) => new THREE.Vector2(x, y)), 3, from, span), cloth, { finish: 'fabric' });
      const t = from + span / 2;
      m.add(plate([[-0.42, 0.1], [0.42, 0.1], [0.42, -0.16], [0, -0.46], [-0.42, -0.16]], 0.04, 0.01), i % 2 ? b : a, { at: [Math.sin(t) * 2.18, 1.84, Math.cos(t) * 2.18], rot: [0, t, 0], finish: 'fabric' });
    }
    m.add(new THREE.CylinderGeometry(0.05, 0.05, 1.3, 12), GOLD, { at: [0, 5, 0], finish: 'metal' });
    m.add(new THREE.SphereGeometry(0.15, 18, 12), GOLD, { at: [0, 4.55, 0], finish: 'metal' });
    m.add(plate([[0, 0.28], [1.25, 0.2], [0.85, 0], [1.25, -0.2], [0, -0.28]], 0.03, 0), a, { at: [0.04, 5.35, 0], finish: 'fabric' });
    m.add(new THREE.SphereGeometry(0.62, 24, 16).scale(1, 2.5, 0.3), 0x33203a, { at: [0, 0.1, 1.86] });
    for (const s of [-1, 1]) m.add(new THREE.SphereGeometry(0.34, 18, 14).scale(0.5, 2.8, 0.45), a, { at: [s * 0.52, 0.78, 2.02], rot: [0, 0, s * 0.18], finish: 'fabric' });
    shieldParts(m, [0, 2.35, 1.86], 0, 0.85, a, 0xfff0d2);
    for (let i = 0; i < 8; i++) {
      const t = (i / 8) * Math.PI * 2 + 0.2;
      m.add(new THREE.CylinderGeometry(0.018, 0.018, 1.95, 6), 0xe8d4a4, { at: [Math.sin(t) * 2.52, 0.95, Math.cos(t) * 2.52], rot: [Math.cos(t) * -0.36, 0, Math.sin(t) * 0.36] });
    }
    return m;
  });
}

/** Castle front: curtain wall, gatehouse, two round towers. */
function castle(): THREE.Mesh {
  return cachedModel('tilt:castle', () => {
    const m = new Model();
    const stone = 0xa8978a;
    const pale = 0xc4b3a0;
    const r = seeded(9);
    const tower = (x: number, z: number, rad: number, h: number, cap: number) => {
      m.add(turned([[rad * 1.18, 0], [rad * 1.02, 0.8], [rad, h - 0.7], [rad * 1.2, h - 0.2], [rad * 1.2, h + 0.35], [0, h + 0.35]], 48), stone, { at: [x, 0, z], finish: 'stone' });
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        m.add(new THREE.BoxGeometry(rad * 0.34, 0.5, 0.34), pale, { at: [x + Math.sin(a) * rad * 1.08, h + 0.55, z + Math.cos(a) * rad * 1.08], rot: [0, a, 0], finish: 'stone' });
      }
      m.add(turned([[rad * 1.02, h + 0.4], [rad * 0.62, h + 1.7], [rad * 0.24, h + 3], [0.02, h + 3.9]], 40), cap, { at: [x, 0, z], finish: 'wood' });
      m.add(new THREE.SphereGeometry(0.16, 16, 12), GOLD, { at: [x, h + 3.95, z], finish: 'metal' });
      // Dressed blocks standing proud of the rubble.
      for (let i = 0; i < 26; i++) {
        const a = (r() - 0.5) * 3.6;
        const y = 0.9 + r() * (h - 2);
        m.add(new THREE.BoxGeometry(0.55 + r() * 0.3, 0.28, 0.12), r() > 0.5 ? pale : 0x8d7d76, { at: [x + Math.sin(a) * rad * 1.0, y, z + Math.cos(a) * rad * 1.0], rot: [0, a, 0], finish: 'stone' });
      }
      for (const [a, y] of [[0, h * 0.62], [-0.7, h * 0.4], [0.7, h * 0.4]]) {
        m.add(new THREE.CapsuleGeometry(0.17, 0.6, 6, 16), 0xffc76a, { at: [x + Math.sin(a) * rad, y, z + Math.cos(a) * rad], rot: [0, a, 0], glow: 0.9 });
        m.add(new THREE.BoxGeometry(0.62, 0.14, 0.3), pale, { at: [x + Math.sin(a) * rad, y - 0.56, z + Math.cos(a) * rad], rot: [0, a, 0], finish: 'stone' });
      }
    };
    m.add(new THREE.BoxGeometry(34, 4.4, 1.6), stone, { at: [0, 2.2, 0], finish: 'stone' });
    m.add(new THREE.BoxGeometry(34, 0.3, 2), pale, { at: [0, 4.3, 0], finish: 'stone' });
    for (let i = 0; i < 24; i++) m.add(new THREE.BoxGeometry(0.8, 0.7, 0.4), pale, { at: [-16.5 + i * 1.435, 4.75, 0.78], finish: 'stone' });
    for (let i = 0; i < 90; i++) m.add(new THREE.BoxGeometry(0.6 + r() * 0.5, 0.32, 0.14), r() > 0.5 ? pale : 0x8d7d76, { at: [(r() - 0.5) * 33, 0.4 + Math.floor(r() * 9) * 0.42, 0.8], finish: 'stone' });
    tower(-4.2, 0.4, 1.9, 6.4, 0x3a5fb8);
    tower(4.2, 0.4, 1.9, 6.4, 0x3a5fb8);
    tower(-15, 0, 2.3, 5.4, 0xc23a34);
    tower(15, 0, 2.3, 5.4, 0xc23a34);
    // Gate with a portcullis.
    m.add(new THREE.BoxGeometry(6, 5.6, 1.9), stone, { at: [0, 2.8, 0.1], finish: 'stone' });
    m.add(new THREE.CapsuleGeometry(1.5, 2.6, 8, 32).scale(1, 1, 0.2), 0x2a1e2c, { at: [0, 1.5, 0.98] });
    for (let i = -3; i <= 3; i++) m.add(new THREE.CylinderGeometry(0.06, 0.06, 4, 8), 0x4c4a58, { at: [i * 0.4, 2.1, 1.32], finish: 'metal' });
    for (let i = 0; i < 6; i++) m.add(new THREE.CylinderGeometry(0.05, 0.05, 2.8, 8), 0x4c4a58, { at: [0, 0.5 + i * 0.6, 1.34], rot: [0, 0, Math.PI / 2], finish: 'metal' });
    for (const s of [-1, 1]) {
      const x = s * 9.6;
      m.add(plate([[-0.9, 3.7], [0.9, 3.7], [0.9, 1.1], [0, 0.5], [-0.9, 1.1]], 0.06, 0.02), s < 0 ? 0xd83a3a : 0x7a4ad0, { at: [x, 0, 0.98], finish: 'fabric' });
      m.add(new THREE.ExtrudeGeometry(starShape(0.55, 0.5, 6), { depth: 0.04, bevelEnabled: false }), GOLD, { at: [x, 2.4, 1.02] });
    }
    return m;
  });
}

function hay(): THREE.Mesh {
  return cachedModel('tilt:hay', () => {
    const m = new Model();
    m.sculpt(block([0, 0.36, 0], [0.62, 0.36, 0.4], 0.1), 0xe0ab3c, { cell: 0.07, min: [-0.75, -0.1, -0.5], max: [0.75, 0.85, 0.5], finish: 'fur' });
    for (const x of [-0.3, 0.3]) m.add(new THREE.BoxGeometry(0.05, 0.76, 0.84), 0xb2452e, { at: [x, 0.36, 0], finish: 'fabric' });
    const r = seeded(4);
    for (let i = 0; i < 34; i++) m.add(new THREE.CylinderGeometry(0.012, 0.012, 0.3, 4), 0xf4cd62, { at: [(r() - 0.5) * 1.2, r() * 0.76, (r() > 0.5 ? 1 : -1) * 0.4], rot: [r() * 3, r() * 3, r() * 3] });
    return m;
  });
}

function rack(): THREE.Mesh {
  return cachedModel('tilt:rack', () => {
    const m = new Model();
    for (const x of [-0.95, 0.95]) m.add(new THREE.CylinderGeometry(0.08, 0.1, 1.5, 12), TIMBER, { at: [x, 0.75, 0], finish: 'wood' });
    for (const y of [0.45, 1.3]) m.add(new THREE.BoxGeometry(2.1, 0.12, 0.16), TIMBER, { at: [0, y, 0], finish: 'wood' });
    for (let i = 0; i < 4; i++) m.add(new THREE.ConeGeometry(0.11, 3, 16), HERALD[i], { at: [-0.66 + i * 0.44, 1.5, 0.2], rot: [-0.14, 0, 0], finish: 'wood' });
    for (let i = 0; i < 2; i++) shieldParts(m, [-0.45 + i * 0.9, 0.75, 0.42], 0, 0.75, HERALD[(i * 2 + 1) % 4], 0xfff0d2);
    return m;
  });
}

/** Tiered benches curving round the back of the yard. */
function stands(m: Model, inner: number, from: number, to: number, y0: number): Placement[] {
  const seats: Placement[] = [];
  const r = seeded(23);
  const n = Math.round((to - from) / 0.13);
  for (let i = 0; i < n; i++) {
    const a = from + ((i + 0.5) / n) * (to - from);
    for (let k = 0; k < 3; k++) {
      const d = inner + 0.4 + k * 0.85;
      const h = 0.55 + k * 0.5;
      const at: V3 = [Math.cos(a) * d, y0 + h, Math.sin(a) * d];
      const wide = d * ((to - from) / n) * 1.02;
      m.add(new THREE.BoxGeometry(wide, 0.1, 0.6), 0xb57a45, { at, rot: [0, Math.PI / 2 - a, 0], finish: 'wood', grain: 'x' });
      m.add(new THREE.BoxGeometry(wide, h, 0.08), k ? 0x8a5630 : HERALD[i % 4], { at: [Math.cos(a) * (d - 0.3), y0 + h / 2 - 0.04, Math.sin(a) * (d - 0.3)], rot: [0, Math.PI / 2 - a, 0], finish: k ? 'wood' : 'fabric' });
      for (const s of [-0.25, 0.25]) if (r() > 0.14) {
        const b = a + (s * wide) / d;
        seats.push({ at: [Math.cos(b) * d, y0 + h + 0.05, Math.sin(b) * d], rot: -b - Math.PI / 2 + (r() - 0.5) * 0.4, scale: 1.05 });
      }
    }
  }
  return seats;
}

export interface Tiltyard {
  tick(t: number, hype: number): void;
}

export function buildTiltyard(scene: THREE.Scene, radius: number): Tiltyard {
  stage(scene, { sky: [0x2f86dc, 0xffe2b4], clouds: 0.7, sun: [-7, 13, 6], sunColor: 0xffe4b4, sunPower: 3, fill: [0xcfe2ff, 0xb08a58, 0.55], reach: 20, center: [0, 0, -2] });
  const Y = -0.3;
  scene.add(ground(110, 0x3f8636, 0x74ac44, { finish: 'foliage' }, undefined, Y));
  scene.add(paintedDisc(radius + 0.7, sand(radius + 0.7), { finish: 'earth', roughness: 0.95 }, 0));
  scene.add(cachedModel(`tilt:curb:${radius}`, () => {
    const m = new Model();
    m.add(turned([[radius + 0.68, -0.02], [radius + 1.15, -0.08], [radius + 1.6, -0.34]], 96), 0x9c6d3c, { finish: 'earth' });
    const r = seeded(31);
    for (let i = 0; i < 60; i++) {
      const a = (i / 60) * Math.PI * 2;
      m.add(new THREE.SphereGeometry(0.3 + r() * 0.1, 9, 7).scale(1, 0.6, 0.8), r() > 0.5 ? 0xa8978a : 0x8d7d76, { at: [Math.cos(a) * (radius + 1.12), -0.12, Math.sin(a) * (radius + 1.12)], rot: [r() * 0.4, -a + Math.PI / 2, 0], finish: 'stone' });
    }
    // Road from the gate.
    m.add(new THREE.BoxGeometry(3.4, 0.06, 8), 0xc08f58, { at: [0, Y, -14.4], finish: 'earth' });
    return m;
  }));
  const posts = around(40, radius + 0.4).map((p) => ({ ...p, rot: Math.atan2(-Math.cos(Math.atan2(p.at[2], p.at[0])), -Math.sin(Math.atan2(p.at[2], p.at[0]))) + Math.PI }));
  for (let h = 0; h < 4; h++) for (const plain of [false, true]) scene.add(repeat(fencePanel(plain ? 0 : h, plain), posts.filter((_, i) => (plain ? i % 2 === 1 && Math.floor(i / 2) % 4 === h : i % 2 === 0 && (i / 2) % 4 === h))));

  const put = (m: THREE.Object3D, x: number, z: number, ry = 0, s = 1) => {
    m.position.set(x, Y, z);
    m.rotation.y = ry;
    m.scale.setScalar(s);
    scene.add(m);
  };
  put(pavilion(0), -13.8, -5.2, 0.95);
  put(pavilion(1), 13.8, -5.2, -0.95);
  put(pavilion(2), -13.6, 2.6, 1.6);
  put(pavilion(3), 13.6, 2.6, -1.6);
  put(castle(), 0, -18.2);
  put(rack(), -11.9, 6.4, 2.05);
  put(rack(), 11.9, 6.4, -2.05);

  const work = new Model();
  const seats = [...stands(work, radius + 1.7, -Math.PI * 0.82, -Math.PI * 0.55, Y), ...stands(work, radius + 1.7, -Math.PI * 0.45, -Math.PI * 0.18, Y)];
  // Flagpoles at the ends of the stands, pennants strung between.
  const poles: V3[] = [-0.84, -0.53, -0.47, -0.16].map((k) => [Math.cos(k * Math.PI) * (radius + 1.7), 0, Math.sin(k * Math.PI) * (radius + 1.7)] as V3);
  poles.forEach(([x, , z], i) => {
    work.add(new THREE.CylinderGeometry(0.08, 0.12, 4.6, 14), 0xfff0d2, { at: [x, 2, z], finish: 'wood' });
    work.add(new THREE.SphereGeometry(0.17, 16, 12), GOLD, { at: [x, 4.35, z], finish: 'metal' });
    work.add(plate([[0, 0.34], [1.5, 0.22], [1.05, 0], [1.5, -0.22], [0, -0.34]], 0.03, 0), HERALD[i], { at: [x + 0.05, 3.9, z], rot: [0, 0.2, 0], finish: 'fabric' });
  });
  for (const [a, b] of [[poles[0], poles[1]], [poles[2], poles[3]]]) bunting(work, [a[0], 3.3, a[2]], [b[0], 3.3, b[2]], HERALD, 16, 0.7, 0.36);
  scene.add(work.mesh());
  const crowd = new Crowd(seats);
  scene.add(crowd);

  scene.add(repeat(hay(), [[-10.9, 4.6, 0.5], [-11.7, 5, 0.9], [-11.2, 4.8, 0.7, 0.74], [10.9, 4.7, -0.5], [11.8, 4.9, -0.8], [9.3, 8.5, 0.9], [-9.2, 8.6, -0.7], [-8.4, 9.2, -0.5]].map(([x, z, ry, up = 0]) => ({ at: [x, Y + up, z] as V3, rot: ry }))));
  scene.add(repeat(tree(0x4a9a36, 4), [[-18.5, -9.5, 1.1], [18.5, -9.5, 1.15], [-19, 0, 1], [19, -1, 1]].map(([x, z, s]) => ({ at: [x, Y, z] as V3, rot: x, scale: s }))));
  scene.add(repeat(bush(0x3f9440, 0xf4604c, 5), [[-15.4, 5.6], [15.6, 5.4], [-12.4, -9.4], [12.6, -9.6], [-6.4, -15.6], [6.4, -15.6], [12.6, 9], [-12.8, 9.2]].map(([x, z], i) => ({ at: [x, Y, z] as V3, rot: i, scale: 0.9 + (i % 3) * 0.2 }))));
  scene.add(repeat(boulder(0x9a8c84, 3, 0x5c8f3c), [[-15.4, 8, 1.2], [14.8, 8.2, 1], [-16.8, -2, 1.3], [16.8, -2.4, 1.2]].map(([x, z, s]) => ({ at: [x, Y + 0.15, z] as V3, rot: x, scale: s }))));
  scene.add(meadow(1500, [21, 15], (x, z) => Math.hypot(x, z) < radius + 1.8 || (Math.abs(x) < 1.8 && z < -9), 0x5aa03a, 12, Y, [0, -2]));
  const dust = new Motes(50, [22, 5, 20], [0, 2.5, 0], 0.15, 0.035, 0xffe8b0, 1.4);
  scene.add(dust);
  return {
    tick(t, hype) {
      crowd.tick(t, hype);
      dust.tick(t);
    },
  };
}

/** Stuffed hobby horse: felt head, yarn mane, leather bridle, wheels at the tail. */
export function buildHobbyHorse(color: number, coat: number): THREE.Group {
  const g = new THREE.Group();
  g.add(cachedModel(`tilt:horse:${color}:${coat}`, () => {
    const m = new Model();
    m.add(new THREE.CylinderGeometry(0.06, 0.06, 1.9, 16), 0xb06f38, { at: [0, 0.5, 0.1], rot: [Math.PI / 2 - 0.35, 0, 0], finish: 'wood' });
    const muzzle = new THREE.Color(0xfff0dc);
    const head = carve(0.02, blend(0.08,
      limb([0, 0.74, 0.84], [0, 1.14, 0.94], 0.19, 0.17),
      limb([0, 1.16, 0.98], [0, 0.98, 1.36], 0.19, 0.135),
      ellipsoid([0, 0.95, 1.43], [0.155, 0.135, 0.15]),
      mirror(limb([0.1, 1.3, 0.9], [0.14, 1.5, 0.86], 0.065, 0.02)),
    ), mirror(ball(0.07, 0.98, 1.58, 0.035)));
    m.sculpt(head, coat, { cell: 0.032, min: [-0.32, 0.5, 0.6], max: [0.32, 1.58, 1.66], finish: 'fabric', paint: (c, _x, y, z) => void c.lerp(muzzle, THREE.MathUtils.smoothstep(z - y * 0.25, 1.06, 1.14)) });
    // Yarn mane, forelock and a bow where the pole goes in.
    for (let i = 0; i < 9; i++) {
      const k = i / 8;
      for (const s of [-1, 0, 1]) m.add(new THREE.SphereGeometry(0.085, 12, 9), color, { at: [s * 0.07, 1.36 - k * 0.58 + (s ? -0.03 : 0.02), 0.86 - Math.sin(k * 2.2) * 0.1 - (s ? 0 : 0.05)], scale: [0.8, 1, 1.2], rot: [i, s, 0], finish: 'fur' });
    }
    m.add(new THREE.SphereGeometry(0.09, 14, 10), color, { at: [0, 1.36, 1.04], scale: [0.9, 0.8, 1.4], rot: [0.5, 0, 0], finish: 'fur' });
    m.pair(new THREE.SphereGeometry(0.052, 20, 14), 0x1b1420, { at: [0.168, 1.17, 1.1], roughness: 0.08 });
    m.pair(new THREE.SphereGeometry(0.017, 10, 8), 0xffffff, { at: [0.205, 1.195, 1.125], glow: 0.6 });
    m.add(new THREE.TorusGeometry(0.172, 0.022, 8, 32), 0x7a3a22, { at: [0, 1.0, 1.3], rot: [0.45, 0, 0], roughness: 0.5 });
    m.add(new THREE.TorusGeometry(0.2, 0.022, 8, 32), 0x7a3a22, { at: [0, 1.13, 1.0], rot: [0.2, 0, 0], scale: [1, 1.05, 1], roughness: 0.5 });
    m.pair(new THREE.TorusGeometry(0.045, 0.016, 8, 18), GOLD, { at: [0.18, 1.0, 1.3], rot: [0, Math.PI / 2, 0], finish: 'metal' });
    m.add(new THREE.TorusGeometry(0.17, 0.05, 10, 28), color, { at: [0, 0.76, 0.84], rot: [Math.PI / 2 - 0.2, 0, 0], finish: 'fabric' });
    for (const s of [-1, 1]) {
      m.add(new THREE.CylinderGeometry(0.17, 0.17, 0.07, 24), 0xd83a3a, { at: [s * 0.12, 0.17, -0.78], rot: [0, 0, Math.PI / 2], finish: 'wood' });
      m.add(new THREE.SphereGeometry(0.05, 12, 8), GOLD, { at: [s * 0.17, 0.17, -0.78], finish: 'metal' });
    }
    return m;
  }));
  return g;
}

/** Fluted lance with a spiral ribbon, bell guard and a safe wooden crown for a tip. */
export function buildLance(color: number): THREE.Group {
  const g = new THREE.Group();
  g.add(cachedModel(`tilt:lance:${color}`, () => {
    const m = new Model();
    const along = { rot: [Math.PI / 2, 0, 0] as V3 };
    m.add(turned([[0.05, -0.55], [0.06, -0.1], [0.135, 0.02], [0.125, 0.4], [0.045, 2.02], [0, 2.03]], 28), 0xfff0d2, { ...along, finish: 'wood', grain: 'y' });
    const ribbon = new THREE.CatmullRomCurve3(Array.from({ length: 90 }, (_, i) => {
      const k = i / 89;
      const r = 0.133 - k * 0.078;
      return new THREE.Vector3(Math.cos(k * 34) * r, Math.sin(k * 34) * r, 0.1 + k * 1.85);
    }));
    m.add(new THREE.TubeGeometry(ribbon, 220, 0.026, 7), color, { finish: 'fabric' });
    m.add(turned([[0.06, -0.14], [0.2, -0.1], [0.3, 0.06], [0.33, 0.22], [0.29, 0.2], [0.18, 0.02], [0.06, -0.06]], 36), GOLD, { ...along, finish: 'metal' });
    m.add(new THREE.TorusGeometry(0.33, 0.03, 10, 40), color, { at: [0, 0, 0.21] });
    m.add(new THREE.SphereGeometry(0.09, 18, 12), GOLD, { at: [0, 0, 2.03], finish: 'metal' });
    for (let i = 0; i < 3; i++) m.add(new THREE.SphereGeometry(0.042, 12, 8), GOLD, { at: [Math.cos(i * 2.09) * 0.07, Math.sin(i * 2.09) * 0.07, 2.11], finish: 'metal' });
    m.add(new THREE.SphereGeometry(0.075, 14, 10), color, { at: [0, 0, -0.56] });
    return m;
  }));
  g.position.set(0.4, 1.0, 0.1);
  return g;
}

export function buildShield(color: number): THREE.Mesh {
  const s = cachedModel(`tilt:shield:${color}`, () => {
    const m = new Model();
    shieldParts(m, [0, 0, 0], 0, 0.88, color, 0xfff0d2);
    return m;
  });
  s.rotation.y = -Math.PI / 2 + 0.25;
  s.position.set(-0.5, 1.02, 0.25);
  return s;
}
