import * as THREE from 'three';
import { cachedModel, Model } from '../../render/model';
import { makeCloud } from '../../render/props';
import { ball, block, blend, carve, ellipsoid, limb, lock, ripple, taper, type Sdf, type V3 } from '../../render/sculpt';
import { blossom, boulder, bunting, bush, ground, leafCoat, meadow, Motes, painted, paintedDisc, repeat, seeded, stage, tree, type Placement } from './stagecraft';

/* Jump Rope Jam: a chalked-up play court on the village green, and the two gentle giants who turn the rope. */

function courtPaint(): THREE.CanvasTexture {
  return painted('green:court', 2048, 2048, (g, w) => {
    const r = seeded(8);
    const c = w / 2;
    g.fillStyle = '#b5563c';
    g.fillRect(0, 0, w, w);
    for (let i = 0; i < 5000; i++) {
      g.fillStyle = r() < 0.5 ? `rgba(70,20,20,${r() * 0.18})` : `rgba(255,200,160,${r() * 0.14})`;
      const q = 1 + r() * 5;
      g.fillRect(r() * w, r() * w, q, q);
    }
    g.fillStyle = '#2f7f86';
    g.beginPath();
    g.arc(c, c, w * 0.4, 0, 7);
    g.fill();
    g.strokeStyle = '#ffe7b8';
    g.lineWidth = 16;
    g.stroke();
    g.lineWidth = 8;
    g.beginPath();
    g.arc(c, c, w * 0.375, 0, 7);
    g.stroke();
    // The disc is squashed in depth, so stretch drawings the other way.
    const chalk = (x: number, y: number, s: number, draw: () => void) => {
      g.save();
      g.translate(x, y);
      g.scale(s, s / 0.55);
      g.lineWidth = 9;
      g.lineCap = g.lineJoin = 'round';
      draw();
      g.restore();
    };
    const tones = ['#fff3dc', '#ffd36a', '#ff9ab5', '#a6f0c6', '#a9d4ff'];
    // Hopscotch along the front.
    for (let i = 0; i < 8; i++) {
      chalk(c - 392 + i * 112, c + 610, 1, () => {
        g.strokeStyle = tones[i % 5];
        g.fillStyle = `${tones[i % 5]}33`;
        g.beginPath();
        g.roundRect(-50, -32, 100, 64, 8);
        g.fill();
        g.stroke();
        g.fillStyle = tones[i % 5];
        g.font = '900 54px sans-serif';
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.fillText(String(i + 1), 0, 4);
      });
    }
    // Suns, stars, spirals and squiggles.
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2 + 0.2;
      if (Math.sin(a) > 0.72) continue;
      chalk(c + Math.cos(a) * w * 0.44, c + Math.sin(a) * w * 0.445, 0.62, () => {
        g.strokeStyle = tones[i % 5];
        g.beginPath();
        if (i % 4 === 0) {
          g.arc(0, 0, 30, 0, 7);
          for (let k = 0; k < 9; k++) {
            g.moveTo(Math.cos(k * 0.7) * 44, Math.sin(k * 0.7) * 44);
            g.lineTo(Math.cos(k * 0.7) * 66, Math.sin(k * 0.7) * 66);
          }
        } else if (i % 4 === 1) {
          for (let k = 0; k <= 5; k++) g.lineTo(Math.sin(k * 2.513) * 56, -Math.cos(k * 2.513) * 56);
        } else if (i % 4 === 2) {
          for (let k = 0; k < 50; k++) g.lineTo(Math.cos(k * 0.36) * k * 1.15, Math.sin(k * 0.36) * k * 1.15);
        } else {
          g.moveTo(0, 46);
          g.bezierCurveTo(-90, -20, -36, -70, 0, -22);
          g.bezierCurveTo(36, -70, 90, -20, 0, 46);
        }
        g.stroke();
      });
    }
  });
}

/** Fence board with a scooped, rounded top. */
function picket(): THREE.Mesh {
  return cachedModel('green:picket', () => {
    const s = new THREE.Shape();
    s.moveTo(-0.24, 0).lineTo(0.24, 0).lineTo(0.24, 1.42);
    s.quadraticCurveTo(0.1, 1.46, 0.13, 1.62).absarc(0, 1.72, 0.17, -0.5, Math.PI + 0.5, false);
    s.quadraticCurveTo(-0.1, 1.46, -0.24, 1.42).lineTo(-0.24, 0);
    const geo = new THREE.ExtrudeGeometry(s, { depth: 0.09, bevelEnabled: true, bevelSize: 0.025, bevelThickness: 0.025, bevelSegments: 2, curveSegments: 10 });
    const low = new THREE.Color(0xb7c49a);
    return new Model().add(geo, 0xfdf4e3, { finish: 'wood', roughness: 0.55, paint: (c, _x, y) => void c.lerp(low, 1 - THREE.MathUtils.smoothstep(y, 0, 0.45)) });
  });
}

function sunflower(): THREE.Mesh {
  return cachedModel('green:sunflower', () => {
    const m = new Model();
    const stem = new THREE.CatmullRomCurve3([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0.06, 1.1, -0.04), new THREE.Vector3(0, 2.05, 0.06)]);
    m.add(new THREE.TubeGeometry(stem, 12, 0.045, 8), 0x4c8f36, { finish: 'foliage' });
    const deep = new THREE.Color(0xe87a12);
    for (const [n, z, s] of [[15, 0.06, 1], [12, 0.1, 0.84]]) for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + z * 9;
      m.add(new THREE.SphereGeometry(0.2, 9, 6).scale(1, 0.4, 0.14), 0xffbe1a, { at: [Math.cos(a) * 0.36 * s, 2.12 + Math.sin(a) * 0.36 * s, z], rot: [0, 0, a], scale: s, paint: (c, x) => void c.lerp(deep, THREE.MathUtils.smoothstep(-x, -0.02, 0.18) * 0.7) });
    }
    m.add(new THREE.SphereGeometry(0.24, 20, 12).scale(1, 1, 0.42), 0x5b2f1a, { at: [0, 2.12, 0.1], finish: 'fur' });
    for (const [y, s] of [[0.7, 1], [1.2, -1]]) m.add(new THREE.SphereGeometry(0.3, 10, 6).scale(1, 0.1, 0.55), 0x4f9d3a, { at: [s * 0.3, y, 0], rot: [0.2, 0, s * 0.5], finish: 'foliage' });
    return m;
  });
}

function cottage(roof: number, wall: number): THREE.Mesh {
  return cachedModel(`green:cottage:${roof}`, () => {
    const m = new Model();
    m.add(new THREE.BoxGeometry(3.4, 2.1, 2.6), wall, { at: [0, 1.05, 0], finish: 'plaster' });
    for (const s of [-1, 1]) {
      for (let k = 0; k < 7; k++) m.add(new THREE.BoxGeometry(4, 0.13, 0.42), roof, { at: [0, 2.05 + k * 0.23, s * (1.62 - k * 0.255)], rot: [s * 0.74, 0, 0], finish: 'wood', grain: 'x' });
      m.add(new THREE.BoxGeometry(0.16, 2.1, 0.16), 0x6b4530, { at: [s * 1.68, 1.05, 1.28], finish: 'wood' });
      m.add(new THREE.BoxGeometry(0.66, 0.66, 0.1), 0xffe49a, { at: [s * 1.02, 1.2, 1.3], glow: 0.6 });
      for (const [w, h] of [[0.8, 0.1], [0.08, 0.7]]) m.add(new THREE.BoxGeometry(w, h, 0.14), 0xfff4e2, { at: [s * 1.02, 1.2, 1.32] });
      m.add(new THREE.BoxGeometry(0.86, 0.2, 0.3), 0x8a5a3a, { at: [s * 1.02, 0.76, 1.42], finish: 'wood' });
      for (let k = 0; k < 4; k++) blossom(m, [s * 1.02 - 0.3 + k * 0.2, 0.92, 1.44], 0.1, k % 2 ? 0xff6a8a : 0xffffff);
    }
    m.add(new THREE.CylinderGeometry(1.1, 1.1, 3.2, 3, 1), wall, { at: [0, 2.35, 0], rot: [Math.PI / 2, 0, Math.PI / 2], scale: [1, 1, 0.75], finish: 'plaster' });
    m.add(new THREE.BoxGeometry(0.76, 1.36, 0.12), 0x3f7f8c, { at: [0, 0.68, 1.31], finish: 'wood' });
    m.add(new THREE.SphereGeometry(0.05, 10, 8), 0xffc53d, { at: [0.25, 0.68, 1.4], finish: 'metal' });
    m.add(new THREE.BoxGeometry(0.55, 1.7, 0.55), 0xa8533f, { at: [1, 3.5, -0.4], finish: 'stone' });
    m.add(new THREE.BoxGeometry(0.7, 0.16, 0.7), 0xd9c7ae, { at: [1, 4.38, -0.4] });
    return m;
  });
}

function slide(): THREE.Mesh {
  return cachedModel('green:slide', () => {
    const m = new Model();
    for (const [x, z] of [[-0.7, -0.6], [0.7, -0.6], [-0.7, 0.6], [0.7, 0.6]]) m.add(new THREE.CylinderGeometry(0.09, 0.09, 3.6, 14), 0xffb52e, { at: [x, 1.8, z], roughness: 0.35 });
    m.add(new THREE.BoxGeometry(1.6, 0.14, 1.4), 0x3fa0c8, { at: [0, 1.95, 0], finish: 'wood' });
    m.add(new THREE.ConeGeometry(1.35, 1, 4), 0xe8483c, { at: [0, 4, 0], rot: [0, Math.PI / 4, 0], roughness: 0.4 });
    m.add(new THREE.SphereGeometry(0.13, 14, 10), 0xffc53d, { at: [0, 4.54, 0], finish: 'metal' });
    // The chute: a U-section swept along a swoop.
    const chute = new THREE.Shape();
    chute.moveTo(-0.55, 0.4).lineTo(-0.55, 0).quadraticCurveTo(0, -0.14, 0.55, 0).lineTo(0.55, 0.4).lineTo(0.47, 0.4).lineTo(0.47, 0.08).quadraticCurveTo(0, -0.05, -0.47, 0.08).lineTo(-0.47, 0.4);
    const path = new THREE.CatmullRomCurve3([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0.5, -0.15, 0), new THREE.Vector3(1.8, -1.35, 0), new THREE.Vector3(2.7, -1.72, 0), new THREE.Vector3(3.3, -1.74, 0)]);
    m.add(new THREE.ExtrudeGeometry(chute, { steps: 26, extrudePath: path }), 0x8a5cff, { at: [0.75, 2.02, 0], roughness: 0.2 });
    for (let k = 0; k < 6; k++) m.add(new THREE.CylinderGeometry(0.05, 0.05, 1.1, 10), 0xffb52e, { at: [-0.95 - (5 - k) * 0.06, 0.3 + k * 0.32, 0], rot: [Math.PI / 2, 0, 0] });
    return m;
  });
}

const EYE = 0x1c1526;

/** Mossel: an old standing stone who woke up fond of children. */
function golem(): THREE.Mesh {
  return cachedModel('green:golem', () => {
    const m = new Model();
    const body = blend(0.16,
      block([0, 1.55, 0], [1.12, 1.15, 0.86], 0.5), block([0, 3.25, 0.05], [0.86, 0.68, 0.74], 0.34),
      block([-0.62, 0.32, 0.1], [0.42, 0.4, 0.55], 0.2), block([0.62, 0.32, 0.1], [0.42, 0.4, 0.55], 0.2),
      ellipsoid([-1.15, 2.2, 0], [0.42, 0.5, 0.45]), ellipsoid([1.15, 2.2, 0], [0.42, 0.5, 0.45]),
      limb([-1.25, 1.95, 0.1], [-1.35, 1.0, 0.35], 0.26, 0.3),
      block([0, 3.62, 0.62], [0.72, 0.13, 0.2], 0.1));
    const cracked = ripple(body, (x, y, z) => {
      const v = Math.abs(Math.sin(x * 2.3 + Math.sin(y * 1.9) * 1.2) * Math.sin(y * 2.6 + z * 1.7 + 0.8));
      return -0.05 * (1 - THREE.MathUtils.smoothstep(v, 0, 0.1));
    });
    const f = carve(0.05, cracked, ball(-0.33, 3.36, 0.86, 0.17), ball(0.33, 3.36, 0.86, 0.17), limb([-0.3, 2.96, 0.8], [0.3, 2.96, 0.8], 0.085), limb([-0.3, 2.96, 0.8], [-0.46, 3.1, 0.78], 0.08), limb([0.3, 2.96, 0.8], [0.46, 3.1, 0.78], 0.08));
    const moss = new THREE.Color(0x5e9a3c);
    const deep = new THREE.Color(0x4b5470);
    m.sculpt(f, 0x8f9ab4, {
      cell: 0.066, min: [-1.8, -0.1, -1], max: [1.7, 4.05, 1.3], finish: 'stone',
      paint: (c, x, y, z) => {
        c.lerp(deep, THREE.MathUtils.smoothstep(-y, -1.6, 0) * 0.65);
        const cap = y - (y > 2.7 ? 3.62 : 2.45) + Math.sin(x * 5) * Math.sin(z * 6) * 0.1;
        if (z < 0.78 || y < 3) c.lerp(moss, THREE.MathUtils.smoothstep(cap, 0, 0.14) * (y > 3.3 || y < 2.75 ? 1 : 0));
      },
    });
    m.pair(new THREE.SphereGeometry(0.115, 20, 14), 0xffd25a, { at: [0.33, 3.36, 0.76], glow: 1.6 });
    m.pair(new THREE.SphereGeometry(0.055, 14, 10), EYE, { at: [0.32, 3.36, 0.855] });
    const grin = new THREE.CatmullRomCurve3([[-0.44, 3.13, 0.765], [-0.24, 2.99, 0.8], [0, 2.95, 0.805], [0.24, 2.99, 0.8], [0.44, 3.13, 0.765]].map((v) => new THREE.Vector3(...v)));
    m.add(new THREE.TubeGeometry(grin, 32, 0.055, 10), 0x232a40, { roughness: 0.9 });
    // Wig of turf with daisies and a sapling.
    const turf = ellipsoid([0, 3.9, -0.04], [0.8, 0.24, 0.68]);
    m.sculpt(turf, 0x4c9336, { cell: 0.07, min: [-0.9, 3.6, -0.8], max: [0.9, 4.2, 0.75], finish: 'foliage' });
    m.add(leafCoat(turf, [-0.9, 3.75, -0.8], [0.9, 4.2, 0.75], 0.1, 0.24, 4, 0.16, 0.7), 0x5da93e, { roughness: 0.65 });
    for (const [x, z, c] of [[-0.5, 0.36, 0xffffff], [0.12, 0.5, 0xff9ab5], [0.55, 0.2, 0xffffff], [-0.2, -0.1, 0xffd84a]]) blossom(m, [x, 4.18, z], 0.13, c);
    m.add(new THREE.CylinderGeometry(0.035, 0.05, 0.6, 10), 0x7a4c2c, { at: [0.28, 4.4, 0], rot: [0, 0, -0.12], finish: 'wood' });
    for (let i = 0; i < 6; i++) m.add(new THREE.SphereGeometry(0.2, 12, 8).scale(1, 0.16, 0.5), 0x7ccc4a, { at: [0.32 + Math.cos(i * 1.05) * 0.16, 4.66 + (i % 2) * 0.1, Math.sin(i * 1.05) * 0.16], rot: [0, -i * 1.05, 0.4], finish: 'foliage' });
    return m;
  });
}

/** Tumble: a shaggy hill-beast with a very good heart. */
function beast(): THREE.Mesh {
  return cachedModel('green:beast', () => {
    const m = new Model();
    const hide = blend(0.3,
      ellipsoid([0, 1.65, 0], [1.28, 1.5, 1.0]), ellipsoid([0, 3.15, 0.08], [0.95, 0.86, 0.8]),
      ellipsoid([-0.62, 0.32, 0.22], [0.46, 0.36, 0.62]), ellipsoid([0.62, 0.32, 0.22], [0.46, 0.36, 0.62]),
      limb([1.05, 2.3, 0], [1.45, 1.1, 0.4], 0.34, 0.27));
    const belly = new THREE.Color(0xf6cfa0);
    const low = new THREE.Color(0x5a2a86);
    const tone = (c: THREE.Color, x: number, y: number, z: number) => {
      c.lerp(low, THREE.MathUtils.smoothstep(-y, -1.5, 0) * 0.6);
      if (z > 0.3) c.lerp(belly, 1 - THREE.MathUtils.smoothstep(Math.hypot(x / 0.82, (y - 1.45) / 1.0), 0.85, 1.05));
      if (z > 0.35 && y > 2.4) c.lerp(belly, 1 - THREE.MathUtils.smoothstep(Math.hypot(x / 0.62, (y - 2.95) / 0.42), 0.85, 1.05));
    };
    m.sculpt(hide, 0x9a55d8, { cell: 0.085, min: [-1.6, -0.1, -1.2], max: [1.9, 4.1, 1.2], finish: 'fur', paint: tone });
    // Shaggy coat everywhere but the face and tummy.
    const coat: Sdf = (x, y, z) => (z > 0.42 && (Math.hypot(x / 0.86, (y - 1.45) / 1.04) < 1 || Math.hypot(x / 0.72, (y - 3.1) / 0.62) < 1) ? 1 : hide(x, y, z));
    m.add(leafCoat(coat, [-1.6, 0, -1.2], [1.9, 4.1, 1.2], 0.125, 0.36, 9, 0.17, 0.32), 0xa863e6, { roughness: 0.8, paint: (c, x, y, z) => { tone(c, x, y, -1); c.multiplyScalar(0.85 + 0.25 * Math.sin(x * 9 + y * 7 + z * 8)); } });
    // Horns, ears, snout, tusks.
    for (const s of [-1, 1]) {
      m.sculpt(ripple(lock([[s * 0.55, 3.75, 0], [s * 1.0, 4.05, 0], [s * 1.2, 4.55, 0.1]], taper(0.2, 0.3)), (_x, y) => Math.sin(y * 34) * 0.012), 0xf2d9a8, { cell: 0.05, min: [s > 0 ? 0.3 : -1.5, 3.5, -0.3], max: [s > 0 ? 1.5 : -0.3, 4.75, 0.4], roughness: 0.4 });
      m.add(new THREE.SphereGeometry(0.34, 20, 12).scale(1, 0.55, 0.3), 0x9a55d8, { at: [s * 1.05, 3.3, 0], rot: [0, 0, -s * 0.35], finish: 'fur' });
      m.add(new THREE.SphereGeometry(0.22, 16, 10).scale(1, 0.5, 0.3), 0xff9ab0, { at: [s * 1.06, 3.29, 0.06], rot: [0, 0, -s * 0.35] });
      m.add(new THREE.ConeGeometry(0.06, 0.2, 14), 0xfffbee, { at: [s * 0.24, 2.86, 0.88], roughness: 0.25 });
    }
    m.pair(new THREE.SphereGeometry(0.17, 24, 16), 0xffffff, { at: [0.3, 3.38, 0.74], roughness: 0.12 });
    m.pair(new THREE.SphereGeometry(0.095, 18, 12), EYE, { at: [0.27, 3.37, 0.87], roughness: 0.08 });
    m.pair(new THREE.SphereGeometry(0.03, 8, 6), 0xffffff, { at: [0.3, 3.42, 0.955], glow: 0.6 });
    m.add(new THREE.SphereGeometry(0.17, 20, 14).scale(1.25, 0.8, 0.8), 0xff7a9a, { at: [0, 3.12, 0.92], roughness: 0.25 });
    m.add(new THREE.TorusGeometry(0.3, 0.035, 8, 24, Math.PI), 0x6a2440, { at: [0, 2.94, 0.86], rot: [0.15, 0, Math.PI] });
    for (const s of [-1, 1]) for (let i = 0; i < 3; i++) m.add(new THREE.SphereGeometry(0.11, 12, 8), 0xf2d9a8, { at: [s * 0.62 + (i - 1) * 0.24, 0.18, 0.82], scale: [0.8, 0.8, 1.2] });
    return m;
  });
}

/** Upper arm reaching from the body to the rope's axle; built along +x. */
function reach(kind: 0 | 1): THREE.Mesh {
  return cachedModel(`green:reach:${kind}`, () => {
    const m = new Model();
    if (kind === 0) {
      m.sculpt(ripple(blend(0.1, limb([1.35, -0.5, 0], [0.75, -0.12, 0.05], 0.36, 0.3), limb([0.75, -0.12, 0.05], [0.2, 0, 0], 0.28, 0.24)), (x, y, z) => -0.03 * (1 - THREE.MathUtils.smoothstep(Math.abs(Math.sin(x * 5 + y * 3 + z * 2)), 0, 0.2))), 0x8f9ab4, { cell: 0.055, min: [-0.1, -0.95, -0.45], max: [1.8, 0.4, 0.45], finish: 'stone' });
    } else {
      const f = blend(0.12, limb([1.3, -0.45, 0], [0.7, -0.1, 0.05], 0.36, 0.28), limb([0.7, -0.1, 0.05], [0.2, 0, 0], 0.27, 0.21));
      m.sculpt(f, 0x9a55d8, { cell: 0.06, min: [-0.1, -0.95, -0.45], max: [1.8, 0.4, 0.45], finish: 'fur' });
      m.add(leafCoat(f, [0.15, -0.95, -0.45], [1.8, 0.4, 0.45], 0.11, 0.28, 5, 0.17, 0.32), 0xa863e6, { roughness: 0.8 });
    }
    return m;
  });
}

/** Hand gripping a turned wooden handle, offset like a crank. */
function grip(kind: 0 | 1): THREE.Mesh {
  return cachedModel(`green:grip:${kind}`, () => {
    const m = new Model();
    const color = kind ? 0x9a55d8 : 0x8f9ab4;
    const palm = blend(0.07, ellipsoid([0, 0.2, 0], [0.27, 0.27, 0.27]), ...[-0.15, 0, 0.15].map((x) => limb([x, 0.4, 0.1], [x, 0.12, 0.29], 0.085, 0.08)), limb([-0.12, 0.05, -0.1], [0.12, -0.02, 0.24], 0.08, 0.07));
    m.sculpt(palm, color, { cell: 0.035, min: [-0.36, -0.16, -0.34], max: [0.36, 0.55, 0.42], finish: kind ? 'fur' : 'stone' });
    m.add(new THREE.CylinderGeometry(0.085, 0.085, 0.86, 18), 0xe0a13e, { at: [0, 0.2, 0], rot: [0, 0, Math.PI / 2], finish: 'wood' });
    m.pair(new THREE.SphereGeometry(0.12, 16, 12), 0xf0564a, { at: [0.42, 0.2, 0], roughness: 0.3 });
    return m;
  });
}

export interface Giant {
  body: THREE.Mesh;
  arm: THREE.Group;
}

/** One rope turner. `at` is where the rope's end sits. */
export function giant(scene: THREE.Scene, side: number, at: V3): Giant {
  const kind = side < 0 ? 0 : 1;
  const body = kind ? beast() : golem();
  body.position.set(at[0] + side * 1.25, 0, 0);
  body.rotation.y = -side * 0.42;
  const upper = reach(kind);
  upper.position.set(...at);
  upper.scale.x = side;
  if (side < 0) {
    // Mirrored geometry needs its faces turned back out.
    upper.scale.x = 1;
    upper.rotation.y = Math.PI;
  }
  const arm = new THREE.Group();
  arm.position.set(...at);
  arm.add(grip(kind));
  scene.add(body, upper, arm);
  return { body, arm };
}

/** Twisted two-tone rope along a curve, with leather sleeves. */
export function braid(curve: THREE.Curve<THREE.Vector3>, r: number): THREE.Mesh {
  const m = new Model();
  const N = 220;
  for (let s = 0; s < 3; s++) {
    const pts = Array.from({ length: N + 1 }, (_, i) => {
      const k = i / N;
      const p = curve.getPoint(k);
      const t = curve.getTangent(k);
      const n = new THREE.Vector3(-t.y, t.x, 0).normalize();
      const a = k * Math.PI * 2 * 26 + (s / 3) * Math.PI * 2;
      return p.addScaledVector(n, Math.cos(a) * r * 0.55).add(new THREE.Vector3(0, 0, Math.sin(a) * r * 0.55));
    });
    m.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 440, r * 0.56, 7), [0xff4a3d, 0xffc22e, 0xff4a3d][s], { finish: 'fabric' });
  }
  for (let i = 1; i < 8; i++) {
    const p = curve.getPoint(i / 8);
    const t = curve.getTangent(i / 8);
    m.add(new THREE.CylinderGeometry(r * 1.35, r * 1.35, 0.3, 18), 0xfff3dc, { at: [p.x, p.y, p.z], rot: [0, 0, Math.atan2(t.y, t.x) + Math.PI / 2], finish: 'fabric' });
  }
  return m.mesh();
}

export interface Green {
  tick(t: number): void;
}

export function buildGreen(scene: THREE.Scene): Green {
  stage(scene, { sky: [0x4fa4f2, 0xd6efff], sun: [-6, 11, 9], sunColor: 0xfff0d2, sunPower: 3, fill: [0xd2e8ff, 0x86a860, 0.55], reach: 18, center: [0, 1, -3], haze: [34, 120, 0xcfe9f7] });
  const hill = (x: number, z: number) => {
    const back = THREE.MathUtils.smoothstep(-z, 9, 46);
    return back * (3.2 + 2.6 * Math.sin(x * 0.075 + 1) + 1.8 * Math.sin(x * 0.16 - z * 0.05)) - 0.03;
  };
  scene.add(ground(170, 0x3f8f34, 0x79b544, { finish: 'foliage' }, hill));
  const court = paintedDisc(9.6, courtPaint(), { finish: 'plaster', roughness: 0.75 }, 0.03);
  court.scale.set(1, 0.55, 1);
  scene.add(court);
  // Cobbled kerb round the court.
  const cobbles: Placement[] = [];
  const r = seeded(5);
  for (let i = 0; i < 74; i++) {
    const a = (i / 74) * Math.PI * 2;
    cobbles.push({ at: [Math.cos(a) * 9.75, 0.02, Math.sin(a) * 9.75 * 0.56], rot: [0, r() * 6, 0], scale: [0.6 + r() * 0.12, 0.3, 0.5 + r() * 0.12] });
  }
  scene.add(repeat(boulder(0xc9bba6, 4), cobbles));

  const pickets: Placement[] = [];
  for (let i = 0; i < 44; i++) pickets.push({ at: [-14.6 + i * 0.68, 0, -6.6], rot: [0, 0, (r() - 0.5) * 0.04], scale: [1, 0.86 + r() * 0.05, 1] });
  scene.add(repeat(picket(), pickets));
  const kit = cachedModel('green:kit', () => {
    const m = new Model();
    for (const y of [0.45, 1.05]) m.add(new THREE.BoxGeometry(30.5, 0.14, 0.09), 0xf3e3c8, { at: [0, y, -6.68], finish: 'wood' });
    const flags = [0xff5a48, 0xffc02e, 0x3fa9f5, 0x58c26a, 0xa56bff];
    for (const x of [-11, -3.7, 3.7, 11]) {
      m.add(new THREE.CylinderGeometry(0.09, 0.12, 5.2, 14), 0xc98f55, { at: [x, 2.6, -7.2], finish: 'wood' });
      m.add(new THREE.SphereGeometry(0.18, 16, 12), 0xff5a48, { at: [x, 5.3, -7.2], roughness: 0.3 });
    }
    bunting(m, [-11, 5.1, -7.2], [-3.7, 5.1, -7.2], flags, 11, 0.8, 0.42);
    bunting(m, [-3.7, 5.1, -7.2], [3.7, 5.1, -7.2], flags, 11, 0.8, 0.42);
    bunting(m, [3.7, 5.1, -7.2], [11, 5.1, -7.2], flags, 11, 0.8, 0.42);
    return m;
  });
  scene.add(kit);
  scene.add(repeat(sunflower(), Array.from({ length: 19 }, (_, i) => ({ at: [-13.2 + i * 1.46 + (r() - 0.5) * 0.5, -0.1, -7.6 - r() * 0.7] as V3, rot: (r() - 0.5) * 0.6, scale: 0.9 + r() * 0.3 }))));

  const at = (x: number, z: number): V3 => [x, hill(x, z) - 0.1, z];
  scene.add(repeat(tree(0x3f9a3c, 1), [[-13.8, -12, 1.25], [14.8, -11.5, 1.3], [-24, -22, 1.6], [6.5, -27, 1.4], [27, -24, 1.7], [-7, -34, 1.5]].map(([x, z, s]) => ({ at: at(x, z), rot: x, scale: s }))));
  scene.add(repeat(tree(0x6aa832, 2), [[-19, -16.5, 1.35], [20, -17, 1.4], [-2, -39, 1.6], [16, -34, 1.6], [-30, -34, 1.9], [36, -36, 1.9]].map(([x, z, s]) => ({ at: at(x, z), rot: x, scale: s }))));
  scene.add(repeat(bush(0x3f9440, 0xff6f91, 2), [[-12.6, -8.6], [12.4, -8.8], [-16.5, -7.6], [16.4, -7.4], [-13.2, 3.2], [13.4, 3.6], [-8.4, -13], [9.4, -14]].map(([x, z], i) => ({ at: at(x, z), rot: i, scale: 1.2 + (i % 3) * 0.25 }))));
  scene.add(repeat(boulder(0xa7a2a6, 2, 0x5f9a3c), [[-12.6, 1.4, 1.1], [12.8, 1.2, 1.0], [-11.4, 5.4, 0.8], [11.6, 5.6, 0.9]].map(([x, z, s]) => ({ at: [x, 0.15, z] as V3, rot: x, scale: s }))));
  const house = (m: THREE.Mesh, x: number, z: number, ry: number, s: number) => {
    m.position.set(...at(x, z));
    m.rotation.y = ry;
    m.scale.setScalar(s);
    scene.add(m);
  };
  house(cottage(0xd8553e, 0xfff0d6), -10.5, -25, 0.35, 1.25);
  house(cottage(0x4a7fb5, 0xffe2c0), 12, -29, -0.3, 1.3);
  house(cottage(0x8a5cb8, 0xf6f0e0), 0.6, -33, 0.05, 1.2);
  house(slide(), 4.6, -13.5, 0.15, 1.0);
  scene.add(meadow(2100, [21, 9.5], (x, z) => Math.hypot(x / 10.2, z / 5.8) < 1 || Math.abs(z + 6.6) < 0.25, 0x57a83a, 11, hill, [0, -2]));
  const petals = [0xffffff, 0xffd84a, 0xff8fb2];
  petals.forEach((c, k) => {
    const spots: Placement[] = [];
    for (let i = 0; i < 34; i++) {
      const x = (r() * 2 - 1) * 16;
      const z = 7.5 - r() * 13;
      if (Math.hypot(x / 10.4, z / 6) > 1.02) spots.push({ at: [x, 0.02, z], rot: r() * 6, scale: 0.9 + r() * 0.5 });
    }
    const posy = cachedModel(`green:posy:${c}`, () => {
      const m = new Model();
      for (const [x, z, h] of [[0, 0, 0.3], [0.14, 0.08, 0.22], [-0.1, 0.12, 0.25]]) {
        m.add(new THREE.CylinderGeometry(0.012, 0.014, h, 5), 0x4c8f36, { at: [x, h / 2, z] });
        blossom(m, [x, h, z], 0.085, c);
      }
      return m;
    });
    scene.add(repeat(posy, spots, k === 0));
  });

  const clouds = [[-23, 13.5, -64, 3], [14, 15, -72, 3.4], [38, 12.5, -62, 2.6], [-46, 16, -72, 3.4]].map(([x, y, z, s]) => {
    const c = makeCloud(s);
    c.position.set(x, y, z);
    c.traverse((o) => o instanceof THREE.Mesh && ((o.material as THREE.Material & { fog: boolean }).fog = false));
    scene.add(c);
    return c;
  });
  const seeds = new Motes(40, [26, 6, 14], [0, 3.4, -1], 0.18, 0.045, 0xffffff, 1.3);
  scene.add(seeds);
  return {
    tick(t) {
      seeds.tick(t);
      clouds.forEach((c, i) => (c.position.x += Math.sin(t * 0.05 + i) * 0.002));
    },
  };
}
