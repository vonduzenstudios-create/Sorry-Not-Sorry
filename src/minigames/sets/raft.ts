import * as THREE from 'three';
import { cachedModel, Model } from '../../render/model';
import { blend, ellipsoid, limb, ripple, type V3 } from '../../render/sculpt';
import { around, Motes, painted, paintedDisc, repeat, sea, seeded, stage, turned, type Placement } from './stagecraft';

/* Hot Fuse: the launch raft of a midnight fireworks festival, moored on a lantern-lit lake. */

export const LAKE_Y = -1.6;

function deckPaint(): THREE.CanvasTexture {
  return painted('raft:deck', 2048, 2048, (g, w) => {
    const c = w / 2;
    const u = w / 14;
    const r = seeded(3);
    // Concentric rings of planks, each plank its own shade.
    const rings: [number, number, number, string[]][] = [
      [0, 1.35, 1, ['#d8432f']],
      [1.35, 3.1, 24, ['#e9b65c', '#dfa549']],
      [3.1, 5.0, 36, ['#3d4b9c', '#35428c']],
      [5.0, 7.0, 48, ['#c98a48', '#b97a3c', '#d2964f']],
    ];
    for (const [a, b, n, tones] of rings) {
      for (let i = 0; i < n; i++) {
        const [t0, t1] = [(i / n) * Math.PI * 2, ((i + 1) / n) * Math.PI * 2];
        g.beginPath();
        g.arc(c, c, b * u, t0, t1);
        g.arc(c, c, a * u, t1, t0, true);
        g.closePath();
        g.fillStyle = tones[Math.floor(r() * tones.length)];
        g.fill();
        g.fillStyle = `rgba(20,10,40,${r() * 0.16})`;
        g.fill();
        if (n > 1) {
          g.strokeStyle = 'rgba(30,14,30,0.6)';
          g.lineWidth = 5;
          g.stroke();
          // Grain and nail heads.
          g.lineWidth = 1.6;
          for (let k = 0; k < 7; k++) {
            const t = t0 + (t1 - t0) * (0.12 + r() * 0.76);
            g.strokeStyle = `rgba(40,16,20,${0.1 + r() * 0.16})`;
            g.beginPath();
            g.moveTo(c + Math.cos(t) * (a + 0.08) * u, c + Math.sin(t) * (a + 0.08) * u);
            g.lineTo(c + Math.cos(t + 0.008) * (b - 0.08) * u, c + Math.sin(t + 0.008) * (b - 0.08) * u);
            g.stroke();
          }
          for (const q of [a + 0.14, b - 0.14]) {
            const t = (t0 + t1) / 2;
            g.fillStyle = 'rgba(25,14,34,0.7)';
            g.beginPath();
            g.arc(c + Math.cos(t) * q * u, c + Math.sin(t) * q * u, 5, 0, 7);
            g.fill();
          }
        }
      }
    }
    const inlay = (rad: number, width: number) => {
      g.strokeStyle = '#ffd98a';
      g.lineWidth = width * u;
      g.beginPath();
      g.arc(c, c, rad * u, 0, 7);
      g.stroke();
    };
    inlay(1.35, 0.1);
    inlay(3.1, 0.12);
    inlay(5, 0.12);
    // Bursting-rocket motif on the blue band and a twelve-ray burst in the hub.
    for (let i = 0; i < 12; i++) {
      const t = (i / 12) * Math.PI * 2;
      g.save();
      g.translate(c + Math.cos(t) * 4.05 * u, c + Math.sin(t) * 4.05 * u);
      g.rotate(t);
      g.strokeStyle = i % 2 ? '#ffd98a' : '#ff8d6b';
      g.lineCap = 'round';
      for (let k = 0; k < 8; k++) {
        g.rotate(Math.PI / 4);
        g.lineWidth = 0.09 * u;
        g.beginPath();
        g.moveTo(0.16 * u, 0);
        g.lineTo((k % 2 ? 0.4 : 0.58) * u, 0);
        g.stroke();
      }
      g.restore();
      g.fillStyle = '#ffe9b8';
      g.beginPath();
      g.moveTo(c + Math.cos(t - 0.12) * 0.42 * u, c + Math.sin(t - 0.12) * 0.42 * u);
      g.lineTo(c + Math.cos(t) * 1.12 * u, c + Math.sin(t) * 1.12 * u);
      g.lineTo(c + Math.cos(t + 0.12) * 0.42 * u, c + Math.sin(t + 0.12) * 0.42 * u);
      g.fill();
    }
    // Scorch marks from past festivals.
    for (let i = 0; i < 9; i++) {
      const t = r() * 6.3;
      const d = 1.8 + r() * 4.4;
      const [x, y, q] = [c + Math.cos(t) * d * u, c + Math.sin(t) * d * u, (0.4 + r() * 0.5) * u];
      const grad = g.createRadialGradient(x, y, 0, x, y, q);
      grad.addColorStop(0, 'rgba(15,8,20,0.42)');
      grad.addColorStop(1, 'rgba(15,8,20,0)');
      g.fillStyle = grad;
      g.fillRect(x - q, y - q, q * 2, q * 2);
    }
  });
}

function crate(color: number): THREE.Mesh {
  return cachedModel(`raft:crate:${color}`, () => {
    const m = new Model();
    m.add(new THREE.BoxGeometry(0.9, 0.62, 0.58), color, { at: [0, 0.34, 0], finish: 'wood', grain: 'x' });
    const trim = new THREE.Color(color).multiplyScalar(0.62).getHex();
    for (const z of [-0.29, 0.29]) {
      for (const y of [0.07, 0.61]) m.add(new THREE.BoxGeometry(0.98, 0.1, 0.07), trim, { at: [0, y, z], finish: 'wood', grain: 'x' });
      for (const x of [-0.43, 0.43]) m.add(new THREE.BoxGeometry(0.1, 0.6, 0.07), trim, { at: [x, 0.34, z], finish: 'wood', grain: 'y' });
      m.add(new THREE.CylinderGeometry(0.15, 0.15, 0.03, 20), 0xffd98a, { at: [0, 0.34, z * 1.03], rot: [Math.PI / 2, 0, 0] });
      m.add(new THREE.ConeGeometry(0.075, 0.13, 3), 0xd8432f, { at: [0, 0.35, z * 1.1], rot: [0, z > 0 ? 0 : Math.PI, 0], scale: [1, 1, 0.3] });
    }
    for (const x of [-0.46, 0.46]) m.add(new THREE.TorusGeometry(0.09, 0.02, 8, 16, Math.PI), 0xd8c49a, { at: [x, 0.4, 0], rot: [0, Math.PI / 2, Math.PI], finish: 'fabric' });
    return m;
  });
}

/** Firework rocket: striped tube, cone hat, tail stick. */
function rocket(): THREE.Mesh {
  return cachedModel('raft:rocket', () => {
    const m = new Model();
    const band = new THREE.Color(0xfff1d0);
    m.add(new THREE.CylinderGeometry(0.12, 0.12, 0.6, 24, 12), 0xffffff, { at: [0, 0.62, 0], finish: 'fabric', roughness: 0.5, paint: (c, x, y, z) => void (Math.sin(Math.atan2(z, x) + y * 14) > 0.35 ? c.copy(band).multiplyScalar(0.5) : c) });
    m.add(new THREE.ConeGeometry(0.17, 0.3, 24), 0xffffff, { at: [0, 1.06, 0], roughness: 0.35 });
    m.add(new THREE.CylinderGeometry(0.02, 0.02, 1.0, 7), 0xc79a5e, { at: [0.1, 0.42, 0], finish: 'wood' });
    m.add(new THREE.TorusGeometry(0.122, 0.018, 6, 24), 0xffcf5a, { at: [0, 0.36, 0], rot: [Math.PI / 2, 0, 0], finish: 'metal' });
    return m;
  });
}

function lanternPost(color: number): THREE.Mesh {
  return cachedModel(`raft:post:${color}`, () => {
    const m = new Model();
    m.add(new THREE.CylinderGeometry(0.14, 0.18, 4.2, 18), 0x6e4128, { at: [0, 0.4, 0], finish: 'wood' });
    m.add(new THREE.SphereGeometry(0.19, 18, 12), 0xffcf5a, { at: [0, 2.56, 0], finish: 'metal' });
    m.add(new THREE.CapsuleGeometry(0.05, 0.75, 6, 10), 0x6e4128, { at: [0, 2.2, 0.4], rot: [Math.PI / 2, 0, 0], finish: 'wood' });
    for (let i = 0; i < 5; i++) m.add(new THREE.TorusGeometry(0.19, 0.035, 8, 24), 0xe8d3a2, { at: [0, 0.2 + i * 0.07, 0], rot: [Math.PI / 2, 0, 0], finish: 'fabric' });
    lantern(m, [0, 1.62, 0.78], 1, color);
    return m;
  });
}

function lantern(m: Model, at: V3, s: number, color: number): void {
  const rib: [number, number][] = Array.from({ length: 33 }, (_, i) => {
    const k = i / 32;
    return [s * (0.13 + 0.21 * Math.sin(k * Math.PI) ** 0.7 + 0.012 * Math.abs(Math.sin(k * Math.PI * 7))), s * (k - 0.5) * 0.66];
  });
  const hot = new THREE.Color(0xfff0b0);
  m.add(turned(rib, 28), color, { at, glow: 0.75, finish: 'fabric', paint: (c, _x, y) => void c.multiplyScalar(0.8).lerp(hot, 0.22 * (1 - Math.min(1, Math.abs(y) / (s * 0.3)))) });
  for (const y of [-0.34, 0.34]) m.add(new THREE.CylinderGeometry(0.14 * s, 0.14 * s, 0.05 * s, 20), 0x2c2038, { at: [at[0], at[1] + y * s, at[2]] });
  m.add(new THREE.CylinderGeometry(0.012 * s, 0.012 * s, 0.3 * s, 6), 0x2c2038, { at: [at[0], at[1] + 0.48 * s, at[2]] });
  for (let i = 0; i < 5; i++) m.add(new THREE.CylinderGeometry(0.01 * s, 0.014 * s, 0.24 * s, 5), 0xffcf5a, { at: [at[0] + Math.cos(i * 1.26) * 0.03 * s, at[1] - 0.47 * s, at[2] + Math.sin(i * 1.26) * 0.03 * s] });
}

/** Little boat with a glowing paper shade, adrift on the lake. */
function lanternBoat(color: number): THREE.Mesh {
  return cachedModel(`raft:boat:${color}`, () => {
    const m = new Model();
    m.sculpt((x, y, z) => Math.max(ellipsoid([0, 0.25, 0], [0.42, 0.4, 0.85])(x, y, z), y - 0.16 - z * z * 0.22, -ellipsoid([0, 0.34, 0], [0.34, 0.34, 0.74])(x, y, z)), 0x8a4f2c, { cell: 0.05, min: [-0.5, -0.2, -0.95], max: [0.5, 0.5, 0.95], finish: 'wood', grain: 'z' });
    m.add(new THREE.BoxGeometry(0.56, 0.06, 1.1), 0xb57640, { at: [0, 0.08, 0], finish: 'wood', grain: 'z' });
    lantern(m, [0, 0.58, 0], 1.35, color);
    return m;
  });
}

function lilyPad(bloom: boolean): THREE.Mesh {
  return cachedModel(`raft:lily:${bloom}`, () => {
    const m = new Model();
    const vein = new THREE.Color(0x8fd46a);
    const pad = new THREE.CylinderGeometry(0.6, 0.56, 0.05, 36, 1, false, 0.25, Math.PI * 2 - 0.5);
    m.add(pad, 0x2f8a4c, { finish: 'foliage', roughness: 0.4, paint: (c, x, _y, z) => void c.lerp(vein, Math.max(0, Math.cos(Math.atan2(z, x) * 9)) ** 12 * 0.6) });
    if (bloom) for (const [n, r, y, t] of [[8, 0.2, 0.1, 0.5], [6, 0.11, 0.17, 1.0]]) for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + y * 9;
      m.add(new THREE.SphereGeometry(0.17, 12, 8).scale(1, 0.25, 0.5), 0xff9ac8, { at: [Math.cos(a) * r, y, Math.sin(a) * r], rot: [0, -a, t], glow: 0.25 });
    }
    if (bloom) m.add(new THREE.SphereGeometry(0.07, 12, 8), 0xffd24a, { at: [0, 0.2, 0], glow: 0.6 });
    return m;
  });
}

/** Lacquered festival bomb with a sulky face. */
export function festivalBomb(): THREE.Mesh {
  return cachedModel('raft:bomb', () => {
    const m = new Model();
    const low = new THREE.Color(0x15122e);
    m.add(new THREE.SphereGeometry(0.42, 40, 28), 0x34307a, { roughness: 0.14, paint: (c, _x, y) => void c.lerp(low, THREE.MathUtils.smoothstep(-y, -0.1, 0.4)) });
    for (const y of [-0.17, 0.17]) m.add(new THREE.TorusGeometry(0.386, 0.028, 10, 48), 0xffc53d, { at: [0, y, 0], rot: [Math.PI / 2, 0, 0], metalness: 0.75, roughness: 0.2, glow: 0.14 });
    for (let i = 0; i < 10; i++) if (i !== 2 && i !== 3) m.add(new THREE.SphereGeometry(0.036, 12, 8), 0xff6a4a, { at: [Math.cos(i * 0.628) * 0.42, 0, Math.sin(i * 0.628) * 0.42], glow: 0.5 });
    // Glare and pout, facing +z.
    m.pair(new THREE.SphereGeometry(0.075, 16, 12), 0xfff6dc, { at: [0.13, 0.03, 0.385], scale: [1, 1.1, 0.45], glow: 0.3 });
    m.pair(new THREE.SphereGeometry(0.036, 12, 8), 0x15122e, { at: [0.115, 0.02, 0.42], scale: [1, 1.2, 0.5] });
    m.pair(new THREE.CapsuleGeometry(0.022, 0.12, 4, 8), 0xffc53d, { at: [0.125, 0.12, 0.4], rot: [0, 0, Math.PI / 2 + 0.45] });
    m.add(new THREE.TorusGeometry(0.06, 0.016, 8, 16, Math.PI), 0xfff6dc, { at: [0, -0.115, 0.402] });
    m.add(turned([[0, 0.38], [0.17, 0.38], [0.18, 0.44], [0.13, 0.47], [0.12, 0.54], [0, 0.54]], 28), 0xffc53d, { metalness: 0.75, roughness: 0.22, glow: 0.12 });
    const cord = new THREE.CatmullRomCurve3([[0, 0.5, 0], [0.02, 0.62, 0], [0.09, 0.7, 0.02], [0.1, 0.78, 0]].map(([x, y, z]) => new THREE.Vector3(x, y, z)));
    m.sculpt(ripple(blend(0.02, ...cord.getPoints(5).slice(1).map((p, i) => limb(cord.getPoints(5)[i].toArray() as V3, p.toArray() as V3, 0.032))), (_x, y) => Math.sin(y * 90) * 0.005), 0xe8d0a0, { cell: 0.014, min: [-0.06, 0.45, -0.06], max: [0.16, 0.84, 0.08], finish: 'fabric' });
    return m;
  });
}

function pontoon(): THREE.Mesh {
  return cachedModel('raft:hull', () => {
    const m = new Model();
    m.add(new THREE.CylinderGeometry(7.55, 7.55, 0.4, 96), 0x7a4a2c, { at: [0, -0.21, 0], finish: 'wood' });
    m.add(new THREE.TorusGeometry(7.55, 0.13, 12, 120), 0xe9c98c, { at: [0, -0.16, 0], rot: [Math.PI / 2, 0, 0], finish: 'fabric' });
    m.add(new THREE.CylinderGeometry(7.2, 7.2, 0.3, 80), 0x4b2d22, { at: [0, -0.55, 0], finish: 'wood' });
    for (let i = 0; i < 26; i++) {
      const a = (i / 26) * Math.PI * 2;
      const at: V3 = [Math.cos(a) * 7.05, -1.15, Math.sin(a) * 7.05];
      const rot: V3 = [0, -a + Math.PI / 2, Math.PI / 2];
      m.add(turned([[0, -0.62], [0.36, -0.62], [0.46, -0.2], [0.46, 0.2], [0.36, 0.62], [0, 0.62]], 24), i % 2 ? 0xb4552f : 0x2f6f8c, { at, rot, finish: 'wood' });
      for (const s of [-0.36, 0.36]) m.add(new THREE.TorusGeometry(0.43, 0.03, 6, 24), 0x2c2038, { at: [at[0] - Math.sin(a) * s, at[1], at[2] + Math.cos(a) * s], rot: [0, -a, 0], finish: 'metal' });
    }
    return m;
  });
}

export interface Raft {
  tick(t: number): void;
}

export function buildRaft(scene: THREE.Scene, radius: number): Raft {
  stage(scene, { sky: [0x2a3a8c, 0x8a6ad0], clouds: 0, sun: [-6, 13, 7], sunColor: 0xffe6cc, sunPower: 2.5, fill: [0xaebcff, 0x7a4a78, 0.75], reach: 15 });
  const lake = sea(140, LAKE_Y, {
    kind: 'water', deep: 0x0a1c55, shallow: 0x1c5a9c, crest: 0xa8c8ff, scale: 0.42, speed: 0.4, wave: 0.42, roughness: 0.1,
    shores: [[0, 0, 7.5]],
  });
  scene.add(lake);
  scene.add(pontoon(), paintedDisc(radius + 0.12, deckPaint(), { roughness: 0.5 }, 0.004));

  // Fireworks crates around the edge, with rockets standing in the gaps.
  const crates = around(22, radius + 0.1);
  scene.add(repeat(crate(0xc07a42), crates.filter((_, i) => i % 2 === 0)));
  scene.add(repeat(crate(0xa85c34), crates.filter((_, i) => i % 2 === 1)));
  const tones = [0xff5a48, 0x3fa0ff, 0xffc02e, 0xb06aff, 0x46c878];
  const r = seeded(12);
  const rockets: Placement[] = [];
  crates.forEach((c, i) => {
    const n = 1 + Math.floor(r() * 3);
    for (let k = 0; k < n; k++) {
      const side = (k - (n - 1) / 2) * 0.27;
      const yaw = c.rot as number;
      rockets.push({ at: [c.at[0] * 1.012 + Math.cos(yaw) * side, 0.52, c.at[2] * 1.012 - Math.sin(yaw) * side], rot: [(r() - 0.5) * 0.4, yaw, (r() - 0.5) * 0.4], scale: 0.62 + r() * 0.2, color: tones[(i * 2 + k) % 5] });
    }
  });
  scene.add(repeat(rocket(), rockets));

  const glows = [0xff5a1e, 0xffa01e, 0xff3a4e, 0xffa01e];
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
    const post = lanternPost(glows[i % 4]);
    post.position.set(Math.cos(a) * 8.05, 0, Math.sin(a) * 8.05);
    post.rotation.y = Math.PI / 2 - a;
    scene.add(post);
    if (i % 2 === 0) {
      const lamp = new THREE.PointLight(0xffa050, 14, 7.5, 1.8);
      lamp.position.set(Math.cos(a) * 8.3, 1.5, Math.sin(a) * 8.3);
      scene.add(lamp);
    }
  }

  const drift = Array.from({ length: 13 }, (_, i) => {
    const b = lanternBoat([0xff6a1e, 0xff3a5e, 0xffa81e, 0x6a52ff][i % 4]);
    const a = i * 2.4 + 0.5;
    b.userData.home = [Math.cos(a) * (11.4 + (i % 4) * 1.9) * 1.1, Math.sin(a) * (10.6 + (i % 4) * 1.3) - 1];
    scene.add(b);
    return b;
  });
  const pads: Placement[][] = [[], []];
  for (let i = 0; i < 46; i++) {
    const a = r() * 6.3;
    const d = 9.7 + r() * 7;
    pads[i % 3 === 0 ? 1 : 0].push({ at: [Math.cos(a) * d * 1.15, LAKE_Y + 0.03, Math.sin(a) * d - 1], rot: r() * 6, scale: 0.7 + r() * 0.8 });
  }
  scene.add(repeat(lilyPad(false), pads[0]), repeat(lilyPad(true), pads[1]));
  const flies = new Motes(60, [28, 4, 24], [0, 1.6, -1], 0.12, 0.05, 0xffe27a, 2.6);
  scene.add(flies);

  return {
    tick(t) {
      lake.tick(t);
      flies.tick(t);
      drift.forEach((b, i) => {
        const [x, z] = b.userData.home as [number, number];
        b.position.set(x + Math.sin(t * 0.15 + i) * 0.7, LAKE_Y + 0.12 + Math.sin(t * 1.3 + i * 2) * 0.05, z + Math.cos(t * 0.13 + i) * 0.6);
        b.rotation.set(Math.sin(t + i) * 0.05, i * 1.3 + t * 0.06, Math.cos(t * 1.2 + i) * 0.06);
      });
    },
  };
}
