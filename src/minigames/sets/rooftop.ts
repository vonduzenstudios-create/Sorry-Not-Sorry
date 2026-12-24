import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { cachedModel, Model } from '../../render/model';
import { css } from '../../render/palette';
import { toon } from '../../render/toon';
import { Crowd, bulbs, painted, paintedPlane, plate, seeded, stage, turned, type Placement } from './stagecraft';

/* Hoop Troop: a painted court on a city rooftop at golden hour. */

const STEEL = 0x39435c;

function courtPaint(teams: number[]): THREE.CanvasTexture {
  return painted(`court:${teams.join()}`, 2048, 1408, (g, w, h) => {
    const u = w / 16;
    g.fillStyle = '#176a78';
    g.fillRect(0, 0, w, h);
    // Big sweeps of color under the lines.
    g.fillStyle = '#1f8590';
    g.beginPath();
    g.ellipse(w / 2, h * 1.05, w * 0.42, h * 0.7, 0, 0, 7);
    g.fill();
    const hoopZ = 2 * u;
    [0, 1].forEach((t) => {
      const x = (t ? 12.2 : 3.8) * u;
      g.fillStyle = css(teams[t]);
      g.globalAlpha = 0.85;
      g.beginPath();
      g.arc(x, hoopZ, 3.4 * u, 0, 7);
      g.fill();
      g.globalAlpha = 1;
      g.fillStyle = 'rgba(12,34,52,0.55)';
      g.fillRect(x - 1.25 * u, 0, 2.5 * u, 5.4 * u);
      g.beginPath();
      g.arc(x, 5.4 * u, 1.25 * u, 0, Math.PI);
      g.fill();
      g.strokeStyle = '#fff4dc';
      g.lineWidth = 0.09 * u;
      g.strokeRect(x - 1.25 * u, -u, 2.5 * u, 6.4 * u);
      g.beginPath();
      g.arc(x, 5.4 * u, 1.25 * u, 0, Math.PI);
      g.stroke();
      g.beginPath();
      g.arc(x, hoopZ, 3.4 * u, 0, 7);
      g.stroke();
      for (let k = 0; k < 4; k++) for (const s of [-1, 1]) g.fillRect(x + s * 1.25 * u - (s < 0 ? 0.3 * u : 0), (1.6 + k * 0.95) * u, 0.3 * u, 0.12 * u);
      // Shooting spots.
      for (const s of [-1.1, 1.1]) {
        g.fillStyle = '#fff4dc';
        g.beginPath();
        g.arc(x + s * u, 7.5 * u, 0.62 * u, 0, 7);
        g.fill();
        g.fillStyle = css(teams[t]);
        g.beginPath();
        g.arc(x + s * u, 7.5 * u, 0.52 * u, 0, 7);
        g.fill();
      }
    });
    g.strokeStyle = '#fff4dc';
    g.lineWidth = 0.1 * u;
    g.beginPath();
    g.moveTo(w / 2, 0);
    g.lineTo(w / 2, h);
    g.stroke();
    g.strokeRect(0.2 * u, 0.2 * u, w - 0.4 * u, h - 0.4 * u);
    // Scuffs and faded paint.
    const r = seeded(4);
    for (let i = 0; i < 900; i++) {
      g.strokeStyle = r() < 0.6 ? `rgba(8,30,40,${r() * 0.12})` : `rgba(255,255,255,${r() * 0.1})`;
      g.lineWidth = 1 + r() * 4;
      const [x, y, a, l] = [r() * w, r() * h, r() * 6.3, 10 + r() * 70];
      g.beginPath();
      g.moveTo(x, y);
      g.quadraticCurveTo(x + Math.cos(a) * l * 0.5 + r() * 16, y + Math.sin(a) * l * 0.5, x + Math.cos(a) * l, y + Math.sin(a) * l);
      g.stroke();
    }
  });
}

/** Leather ball with inlaid seams. */
export function hoopBall(r: number): THREE.Mesh {
  return cachedModel(`roof:ball:${r}`, () => {
    const m = new Model();
    m.add(new THREE.SphereGeometry(r, 36, 24), 0xe8641c, { finish: 'fabric', roughness: 0.55 });
    const seam = { roughness: 0.7 } as const;
    for (const rot of [[0, 0, 0], [Math.PI / 2, 0, 0]] as const) m.add(new THREE.TorusGeometry(r * 0.995, r * 0.035, 8, 48), 0x2a1a20, { ...seam, rot });
    for (const s of [-1, 1]) m.add(new THREE.TorusGeometry(r * 0.78, r * 0.035, 8, 40), 0x2a1a20, { ...seam, at: [s * r * 0.62, 0, 0], rot: [0, Math.PI / 2, 0] });
    return m;
  });
}

/** Post, padding, backboard and rim, with the rim's middle at (0, rimY, 0). */
export function hoopStand(team: number, rimY: number): THREE.Mesh {
  return cachedModel(`roof:hoop:${team}:${rimY}`, () => {
    const m = new Model();
    const top = rimY + 0.45;
    m.add(new THREE.BoxGeometry(1.5, 0.34, 1.5), STEEL, { at: [0, 0.17, -2.1], finish: 'metal', roughness: 0.5 });
    for (const x of [-0.55, 0.55]) m.add(new THREE.BoxGeometry(0.34, 0.24, 1.1), 0xd9a441, { at: [x, 0.44, -2.2], finish: 'fabric' });
    m.add(new THREE.CylinderGeometry(0.13, 0.16, top - 0.4, 24), STEEL, { at: [0, (top - 0.4) / 2 + 0.2, -1.95], finish: 'metal', roughness: 0.4 });
    m.add(new THREE.CylinderGeometry(0.26, 0.26, 1.7, 28), team, { at: [0, 1.25, -1.95], finish: 'fabric', roughness: 0.6 });
    for (const y of [0.72, 1.25, 1.78]) m.add(new THREE.TorusGeometry(0.262, 0.018, 8, 32), 0xfff2d8, { at: [0, y, -1.95], rot: [Math.PI / 2, 0, 0] });
    for (const y of [0, -0.75]) m.add(new THREE.BoxGeometry(0.12, 0.12, 1.25), STEEL, { at: [0, top - 0.1 + y * 0.8, -1.4], rot: [y ? -0.35 : 0, 0, 0], finish: 'metal', roughness: 0.4 });
    // Board: white glassy panel in a team-colored frame.
    m.add(new THREE.BoxGeometry(2.12, 1.42, 0.1), team, { at: [0, rimY + 0.5, -0.8], roughness: 0.35 });
    m.add(new THREE.BoxGeometry(1.94, 1.24, 0.1), 0xf3f7fb, { at: [0, rimY + 0.5, -0.77], roughness: 0.12 });
    for (const [x, y, w, h] of [[0, 0.72, 0.84, 0.07], [0, 0.12, 0.84, 0.07], [-0.39, 0.42, 0.07, 0.6], [0.39, 0.42, 0.07, 0.6]]) m.add(new THREE.BoxGeometry(w, h, 0.03), team, { at: [x, rimY + y, -0.713] });
    m.add(new THREE.BoxGeometry(0.34, 0.26, 0.16), STEEL, { at: [0, rimY - 0.03, -0.66], finish: 'metal' });
    m.add(new THREE.BoxGeometry(0.16, 0.05, 0.3), 0xff5a1e, { at: [0, rimY, -0.5], roughness: 0.3 });
    m.add(new THREE.TorusGeometry(0.45, 0.038, 14, 56), 0xff5a1e, { at: [0, rimY, 0], rot: [Math.PI / 2, 0, 0], roughness: 0.28, metalness: 0.4, glow: 0.12 });
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      m.add(new THREE.TorusGeometry(0.03, 0.009, 6, 10), 0xffffff, { at: [Math.cos(a) * 0.45, rimY - 0.045, Math.sin(a) * 0.45], rot: [0, -a, 0] });
    }
    return m;
  });
}

/** Knotted cord net hanging from y = 0. */
export function hoopNet(): THREE.Mesh {
  return cachedModel('roof:net', () => {
    const m = new Model();
    const N = 12;
    const ring = (row: number) => ({ r: 0.44 - 0.17 * Math.sin((row / 4) * 1.35), y: -row * 0.155 });
    const at = (row: number, i: number) => {
      const { r, y } = ring(row);
      const a = ((i + (row % 2) * 0.5) / N) * Math.PI * 2;
      return new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r);
    };
    const d = new THREE.Vector3();
    const e = new THREE.Euler();
    const q = new THREE.Quaternion();
    for (let row = 0; row < 4; row++) {
      for (let i = 0; i < N; i++) {
        const a = at(row, i);
        for (const k of [0, 1]) {
          const b = at(row + 1, i + (row % 2 ? k : k - 1));
          d.subVectors(b, a);
          const len = d.length();
          e.setFromQuaternion(q.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.divideScalar(len)));
          m.add(new THREE.CylinderGeometry(0.012, 0.012, len, 5, 1, true), 0xffffff, { at: [(a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2], rot: [e.x, e.y, e.z], glow: 0.15 });
        }
      }
    }
    return m;
  });
}

/** Meter housing; the green zone and pointer are separate, moving parts. */
export function meterCase(h: number, team: number): THREE.Mesh {
  return cachedModel(`roof:meter:${h}:${team}`, () => {
    const m = new Model();
    m.add(new THREE.BoxGeometry(0.36, h + 0.2, 0.1), team, { roughness: 0.3 });
    m.add(new THREE.BoxGeometry(0.25, h + 0.06, 0.1), 0x141a2c, { at: [0, 0, 0.025], roughness: 0.2 });
    for (let i = 1; i < 10; i++) m.add(new THREE.BoxGeometry(i % 5 ? 0.07 : 0.13, 0.014, 0.02), 0x8fa0c4, { at: [-0.06, (i / 10 - 0.5) * h, 0.077], glow: 0.4 });
    m.add(new THREE.CylinderGeometry(0.04, 0.05, 1.0, 14), STEEL, { at: [0, -h / 2 - 0.5, 0], finish: 'metal' });
    m.add(new THREE.CylinderGeometry(0.2, 0.24, 0.08, 24), STEEL, { at: [0, -h / 2 - 0.56, 0], finish: 'metal' });
    m.add(new THREE.SphereGeometry(0.1, 18, 12), 0xffd35a, { at: [0, h / 2 + 0.17, 0], glow: 1.2 });
    return m;
  });
}

function bleachers(): THREE.Mesh {
  return cachedModel('roof:stand', () => {
    const m = new Model();
    const tones = [0xd8553e, 0xe8a43a, 0x3f8fc4];
    for (let i = 0; i < 3; i++) {
      const [y, z] = [0.55 + i * 0.62, -8 - i * 1.05];
      for (const dz of [-0.24, 0.24]) m.add(new THREE.BoxGeometry(17.6, 0.09, 0.42), tones[i], { at: [0, y, z + dz], finish: 'wood', grain: 'x' });
      m.add(new THREE.BoxGeometry(17.6, 0.09, 0.4), 0x8a94ab, { at: [0, y - 0.45, z + 0.72], finish: 'metal' });
      for (let k = 0; k < 9; k++) {
        const x = -8.4 + k * 2.1;
        m.add(new THREE.BoxGeometry(0.09, y, 0.09), STEEL, { at: [x, y / 2, z], finish: 'metal' });
        if (i < 2) m.add(new THREE.CylinderGeometry(0.035, 0.035, 1.35, 8), STEEL, { at: [x, y + 0.05, z - 0.45], rot: [-1.05, 0, 0], finish: 'metal' });
      }
    }
    for (const x of [-8.9, 8.9]) {
      for (let i = 0; i < 4; i++) m.add(new THREE.CylinderGeometry(0.04, 0.04, 1.5 + i * 0.6, 10), 0xffc02e, { at: [x, (1.5 + i * 0.6) / 2, -7.5 - i * 1.05], finish: 'metal' });
      m.add(new THREE.CylinderGeometry(0.045, 0.045, 3.75, 10), 0xffc02e, { at: [x, 2.4, -9.08], rot: [-1.05, 0, 0], finish: 'metal' });
    }
    return m;
  });
}

/** Brick parapet, vents, planters, lamp poles and a water tower. */
function roofFurniture(): THREE.Mesh {
  return cachedModel('roof:kit', () => {
    const m = new Model();
    const brick = 0x9a4a38;
    const cap = 0xd6c6ae;
    for (const [x, z, w, d] of [[0, -12.6, 31, 0.5], [-15.4, -1, 0.5, 23.6], [15.4, -1, 0.5, 23.6]]) {
      m.add(new THREE.BoxGeometry(w, 1.1, d), brick, { at: [x, 0.55, z], finish: 'stone' });
      m.add(new THREE.BoxGeometry(w + 0.2, 0.16, d + 0.24), cap, { at: [x, 1.16, z], finish: 'plaster' });
    }
    // Chain fence on the parapet.
    for (let i = 0; i <= 10; i++) m.add(new THREE.CylinderGeometry(0.05, 0.05, 2.6, 10), STEEL, { at: [-15 + i * 3, 2.4, -12.6], finish: 'metal' });
    for (const y of [1.5, 3.7]) m.add(new THREE.CylinderGeometry(0.04, 0.04, 30, 8), STEEL, { at: [0, y, -12.6], rot: [0, 0, Math.PI / 2], finish: 'metal' });
    // Air handlers.
    for (const [x, z, r] of [[-12.6, -7.2, 0.1], [12.9, -4.6, -0.12]]) {
      m.add(new THREE.BoxGeometry(2.4, 1.5, 1.8), 0xb9c3cf, { at: [x, 0.95, z], rot: [0, r, 0], finish: 'metal', roughness: 0.55 });
      m.add(new THREE.CylinderGeometry(0.62, 0.62, 0.16, 32), STEEL, { at: [x, 1.76, z], finish: 'metal' });
      for (let k = 0; k < 6; k++) m.add(new THREE.BoxGeometry(0.1, 0.03, 0.56), 0x8fa0b4, { at: [x + Math.cos(k * 1.047) * 0.28, 1.86, z + Math.sin(k * 1.047) * 0.28], rot: [0.3, -k * 1.047 + Math.PI / 2, 0], finish: 'metal' });
      for (let k = 0; k < 7; k++) m.add(new THREE.BoxGeometry(2, 0.07, 0.06), 0x7f8b9c, { at: [x, 0.45 + k * 0.16, z + 0.92], rot: [0.4, r, 0], finish: 'metal' });
      for (const s of [-0.9, 0.9]) m.add(new THREE.BoxGeometry(0.2, 0.2, 1.8), STEEL, { at: [x + s, 0.1, z] });
    }
    for (const [x, z] of [[-13.4, -2.8], [13.6, -0.6], [-13.2, 2]]) {
      m.add(turned([[0, 0], [0.42, 0], [0.5, 0.85], [0.58, 0.88], [0.58, 1], [0.44, 1], [0.42, 0.86], [0, 0.86]]), 0xc7663c, { at: [x, 0, z], finish: 'plaster' });
      m.add(new THREE.SphereGeometry(0.42, 16, 8).scale(1, 0.2, 1), 0x4a3026, { at: [x, 0.86, z], finish: 'earth' });
      for (let k = 0; k < 14; k++) {
        const a = k * 2.4;
        const lean = 0.25 + (k % 4) * 0.22;
        m.add(new THREE.SphereGeometry(0.5, 10, 6).scale(0.17, 1, 0.05), k % 2 ? 0x2f8a46 : 0x4aa84c, { at: [x + Math.cos(a) * lean * 0.55, 1.35, z + Math.sin(a) * lean * 0.55], rot: [Math.sin(a) * lean, -a, -Math.cos(a) * lean], finish: 'foliage' });
      }
    }
    // Water tower off to the side.
    const [wx, wz] = [11.6, -10.6];
    for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) m.add(new THREE.CylinderGeometry(0.09, 0.11, 4.2, 12), STEEL, { at: [wx + a * 0.95, 2.1, wz + b * 0.95], finish: 'metal' });
    for (const y of [1.4, 2.9]) for (const s of [-1, 1]) {
      m.add(new THREE.CylinderGeometry(0.04, 0.04, 2.4, 8), STEEL, { at: [wx, y, wz + s * 0.95], rot: [0, 0, s * 0.95], finish: 'metal' });
      m.add(new THREE.CylinderGeometry(0.04, 0.04, 2.4, 8), STEEL, { at: [wx + s * 0.95, y, wz], rot: [s * 0.95, 0, 0], finish: 'metal' });
    }
    m.add(new THREE.CylinderGeometry(1.62, 1.62, 0.16, 40), 0x6b4630, { at: [wx, 4.22, wz], finish: 'wood' });
    for (let k = 0; k < 28; k++) {
      const a = (k / 28) * Math.PI * 2;
      m.add(new THREE.BoxGeometry(0.34, 2.5, 0.12), k % 3 ? 0xa06a42 : 0x8c5836, { at: [wx + Math.cos(a) * 1.4, 5.55, wz + Math.sin(a) * 1.4], rot: [0, -a + Math.PI / 2, 0], finish: 'wood', grain: 'y' });
    }
    for (const y of [4.7, 5.6, 6.5]) m.add(new THREE.TorusGeometry(1.48, 0.045, 8, 48), STEEL, { at: [wx, y, wz], rot: [Math.PI / 2, 0, 0], finish: 'metal' });
    m.add(new THREE.ConeGeometry(1.75, 1.15, 40), 0x3f6b78, { at: [wx, 7.35, wz], finish: 'metal', roughness: 0.55 });
    m.add(new THREE.SphereGeometry(0.14, 16, 10), 0xffc02e, { at: [wx, 7.98, wz], finish: 'metal' });
    // Lamp poles and the strings of bulbs they carry.
    const warm = [0xffc466, 0xff8f5a, 0xffe2a0];
    for (const x of [-10.2, 10.2]) {
      m.add(new THREE.CylinderGeometry(0.08, 0.11, 6.6, 16), STEEL, { at: [x, 3.3, -7.05], finish: 'metal' });
      m.add(new THREE.SphereGeometry(0.16, 18, 12), 0xffc02e, { at: [x, 6.68, -7.05], finish: 'metal' });
    }
    for (const x of [-13.5, 13.5]) m.add(new THREE.CylinderGeometry(0.08, 0.11, 6.6, 16), STEEL, { at: [x, 3.3, 3.5], finish: 'metal' });
    bulbs(m, [-10.2, 6.5, -7.05], [-1.6, 5.6, -10.9], warm, 14, 0.9, 0.12, 2.6);
    bulbs(m, [1.6, 5.6, -10.9], [10.2, 6.5, -7.05], warm, 14, 0.9, 0.12, 2.6);
    bulbs(m, [-13.5, 6.5, 3.5], [-10.2, 6.5, -7.05], warm, 13, 0.8, 0.12, 2.6);
    bulbs(m, [13.5, 6.5, 3.5], [10.2, 6.5, -7.05], warm, 13, 0.8, 0.12, 2.6);
    // A star-spangled ball sign above the stands.
    const sign = plate([[-1.9, -0.55], [1.9, -0.55], [2.2, 0], [1.9, 0.55], [-1.9, 0.55], [-2.2, 0]], 0.2, 0.05);
    m.add(sign, 0x2a2f55, { at: [0, 5.05, -10.9], roughness: 0.3 });
    m.add(new THREE.SphereGeometry(0.42, 28, 18), 0xff7a24, { at: [0, 5.05, -10.72], glow: 0.9 });
    m.add(new THREE.TorusGeometry(0.42, 0.03, 8, 36), 0x2a2f55, { at: [0, 5.05, -10.71], rot: [0, 0.0, 0] });
    m.add(new THREE.TorusGeometry(0.42, 0.03, 8, 36), 0x2a2f55, { at: [0, 5.05, -10.72], rot: [0, Math.PI / 2, 0] });
    for (const s of [-1, 1]) for (let k = 0; k < 3; k++) m.add(new THREE.BoxGeometry(0.62 - k * 0.12, 0.1, 0.05), 0xffd25a, { at: [s * (1.12 - k * 0.06), 5.05 + (1 - k) * 0.24, -10.76], rot: [0, 0, 0], glow: 1.6 });
    for (const x of [-1.5, 1.5]) m.add(new THREE.CylinderGeometry(0.06, 0.06, 4.4, 10), STEEL, { at: [x, 2.4, -11.05], finish: 'metal' });
    return m;
  });
}

/** Skyline: boxes with rows of lit windows, merged by facade. */
function skyline(scene: THREE.Scene): void {
  const r = seeded(77);
  const walls = [['#5a4a7a', '#ffd27a'], ['#8a4f63', '#ffe3a6'], ['#3f5684', '#ffcf6e'], ['#a5685a', '#fff0c0']];
  walls.forEach(([wall, lit], k) => {
    const tex = painted(`facade:${k}`, 256, 256, (g) => {
      const rr = seeded(k + 5);
      g.fillStyle = wall;
      g.fillRect(0, 0, 256, 256);
      for (let y = 0; y < 8; y++) {
        g.fillStyle = 'rgba(0,0,0,0.16)';
        g.fillRect(0, y * 32 + 28, 256, 4);
        for (let x = 0; x < 8; x++) {
          g.fillStyle = rr() < 0.42 ? lit : '#232845';
          g.fillRect(x * 32 + 7, y * 32 + 6, 18, 18);
          g.fillStyle = 'rgba(0,0,0,0.25)';
          g.fillRect(x * 32 + 15, y * 32 + 6, 2, 18);
        }
      }
    });
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    const glowTex = painted(`facadeglow:${k}`, 256, 256, (g) => {
      const rr = seeded(k + 5);
      g.fillStyle = '#000';
      g.fillRect(0, 0, 256, 256);
      for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) if (rr() < 0.42) {
        g.fillStyle = lit;
        g.fillRect(x * 32 + 7, y * 32 + 6, 18, 18);
      }
    });
    glowTex.wrapS = glowTex.wrapT = THREE.RepeatWrapping;
    const geos: THREE.BufferGeometry[] = [];
    for (let i = 0; i < 14; i++) {
      const row = i % 3;
      const w = 5 + r() * 5;
      const h = 7 + r() * r() * 19 + row * 4.5;
      const geo = new THREE.BoxGeometry(w, h, w * 0.8);
      const uv = geo.getAttribute('uv');
      const n = geo.getAttribute('normal');
      for (let v = 0; v < uv.count; v++) uv.setXY(v, Math.abs(n.getY(v)) > 0.5 ? 0.01 : uv.getX(v) * Math.round(w / 8 * 8) / 8, Math.abs(n.getY(v)) > 0.5 ? 0.99 : (uv.getY(v) * Math.round(h)) / 8);
      const x = (i / 13 - 0.5) * 116 + (k - 1.5) * 3.4;
      geo.translate(x, h / 2 - 17 - Math.abs(x) * 0.03, -26 - row * 11 - r() * 5);
      geos.push(geo);
    }
    const mat = toon(0xffffff, { map: tex, finish: 'plaster' });
    mat.emissive.setHex(0xffffff);
    mat.emissiveMap = glowTex;
    mat.emissiveIntensity = 0.55;
    scene.add(new THREE.Mesh(mergeGeometries(geos), mat));
  });
}

export function buildRooftop(scene: THREE.Scene, teams: number[]): Crowd {
  stage(scene, { sky: [0x4c6ec4, 0xffb98a], clouds: 1, sun: [-9, 10, 7], sunColor: 0xffc690, sunPower: 3, fill: [0xb8c4ff, 0xd88a6a, 0.55], reach: 17, center: [0, 0, -3], haze: [20, 78, 0xf4b096] });
  // Roof deck of big square pavers.
  const deck = painted('roof:deck', 1024, 1024, (g) => {
    const r = seeded(9);
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const k = 118 + Math.floor(r() * 26);
      g.fillStyle = `rgb(${k + 26},${k + 6},${k})`;
      g.fillRect(x * 64, y * 64, 64, 64);
      g.strokeStyle = 'rgba(50,30,40,0.55)';
      g.lineWidth = 3;
      g.strokeRect(x * 64, y * 64, 64, 64);
    }
  });
  scene.add(paintedPlane(32, 32, deck, { finish: 'stone' }, -0.06).translateY(1));
  const curb = cachedModel('roof:curb', () => new Model().add(new THREE.BoxGeometry(16.5, 0.12, 11.5), 0xf0dfc0, { at: [0, -0.066, -1], finish: 'plaster' }));
  scene.add(curb);
  const court = paintedPlane(16, 11, courtPaint(teams), { roughness: 0.42 }, 0.002);
  court.position.z = -1;
  scene.add(court, bleachers(), roofFurniture());
  skyline(scene);
  const r = seeded(31);
  const seats: Placement[] = [];
  for (let i = 0; i < 3; i++) for (let k = 0; k < 19; k++) {
    if (r() < 0.12) continue;
    seats.push({ at: [-8.2 + k * 0.91 + (r() - 0.5) * 0.2, 0.6 + i * 0.62, -8 - i * 1.05], rot: (r() - 0.5) * 0.5, scale: 1.0 });
  }
  const crowd = new Crowd(seats);
  scene.add(crowd);
  return crowd;
}
