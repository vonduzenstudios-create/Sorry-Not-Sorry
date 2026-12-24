import * as THREE from 'three';
import { cachedModel, Model } from '../../render/model';
import { mixedSurface, toon } from '../../render/toon';
import { band, BRASS, cutout, glow, GOLD, hash, lamp, lathe, lightPools, neon, scatter, shaft, stage, STEEL, TAU, toward, tube, type Shaft } from '../scenic';

/** Boogie Stomp: a roller-disco club, mid-song. */

const PINK = 0xff2f9a;
const CYAN = 0x22d3ff;
const AMBER = 0xffb01f;
const LIME = 0x5cf06a;
export const BEAT_COLORS = [PINK, CYAN, AMBER, LIME];

function mirrorBall(): THREE.Mesh {
  const g = new THREE.SphereGeometry(0.8, 34, 20).toNonIndexed();
  // Every little mirror is flat and set at its own slight angle.
  const p = g.getAttribute('position');
  const n = g.getAttribute('normal');
  const c = new THREE.Vector3();
  for (let i = 0; i < p.count; i += 3) {
    c.set(0, 0, 0);
    for (let k = 0; k < 3; k++) c.add(new THREE.Vector3(p.getX(i + k), p.getY(i + k), p.getZ(i + k)));
    c.normalize();
    const f = Math.round((Math.atan2(c.z, c.x) / TAU) * 34) * 31 + Math.round(c.y * 12);
    c.x += (hash(f) - 0.5) * 0.35;
    c.y += (hash(f + 9) - 0.5) * 0.35;
    c.normalize();
    for (let k = 0; k < 3; k++) n.setXYZ(i + k, c.x, c.y, c.z);
  }
  const ball = new THREE.Mesh(g, toon(0xf4f4ff, { metalness: 0.85, roughness: 0.1, emissive: 0x4a3c70 }));
  ball.castShadow = true;
  return ball;
}

function speaker(): THREE.Mesh {
  return cachedModel('disco-speaker', () => {
    const m = new Model();
    for (const [y, h] of [[0, 2.6], [2.7, 2.1]]) {
      m.add(new THREE.BoxGeometry(2.3, h, 1.7), 0x2a2140, { at: [0, y + h / 2, 0], roughness: 0.35 });
      m.add(new THREE.BoxGeometry(2.08, h - 0.22, 0.05), 0x15101f, { at: [0, y + h / 2, 0.86], finish: 'fabric' });
      for (const x of [-1.06, 1.06]) for (const yy of [y + 0.1, y + h - 0.1]) m.add(new THREE.SphereGeometry(0.13, 14, 10), BRASS, { ...GOLD, at: [x, yy, 0.78] });
    }
    const cone = (x: number, y: number, r: number, ring: number) => {
      const g = lathe([[r, 0], [r, 0.09], [r * 0.86, 0.1], [r * 0.8, 0.03], [r * 0.34, -0.14], [0, -0.14]], 40);
      m.add(g, 0x3a3350, { at: [x, y, 0.88], rot: [Math.PI / 2, 0, 0], roughness: 0.5 });
      m.add(new THREE.SphereGeometry(r * 0.32, 24, 14), 0xc8c4e0, { at: [x, y, 0.8], scale: [1, 1, 0.5], ...STEEL });
      m.add(new THREE.TorusGeometry(r * 1.02, 0.045, 10, 56), ring, { at: [x, y, 0.93], glow: 2.2 });
    };
    cone(0, 1.3, 0.92, PINK);
    cone(0, 3.45, 0.55, CYAN);
    cone(-0.72, 4.42, 0.2, AMBER);
    cone(0.72, 4.42, 0.2, AMBER);
    return m;
  });
}

function truss(w: number): THREE.Mesh {
  return cachedModel(`disco-truss:${w}`, () => {
    const m = new Model();
    for (const [y, z] of [[0.25, 0.25], [0.25, -0.25], [-0.25, 0]]) m.add(new THREE.CylinderGeometry(0.055, 0.055, w, 10), 0xb8bdd4, { at: [0, y, z], rot: [0, 0, Math.PI / 2], ...STEEL });
    const n = Math.round(w / 0.55);
    for (let i = 0; i < n; i++) {
      const x = -w / 2 + (i + 0.5) * (w / n);
      const s = i % 2 ? 1 : -1;
      for (const z of [0.25, -0.25]) m.add(new THREE.CylinderGeometry(0.026, 0.026, 0.74, 7), 0xb8bdd4, { at: [x, 0, z / 2], rot: [Math.sign(z) * 0.46, 0, s * 0.72], ...STEEL });
    }
    return m;
  });
}

/** Neon sign on a backing board; every shape is this club's own. */
function sign(kind: number): THREE.Mesh {
  return cachedModel(`disco-sign:${kind}`, () => {
    const m = new Model();
    const line = (pts: [number, number][], color: number, r = 0.06, closed = true) => {
      const curve = new THREE.CatmullRomCurve3(pts.map(([x, y]) => new THREE.Vector3(x, y, 0.1)), closed, 'catmullrom', 0.12);
      m.add(new THREE.TubeGeometry(curve, pts.length * 14, r, 8, closed), color, { glow: 2.6 });
    };
    m.add(lathe([[0, 0], [1.75, 0], [1.75, 0.08], [1.62, 0.1], [0, 0.1]], 48), 0x241a3c, { rot: [Math.PI / 2, 0, 0], at: [0, 0, -0.1] });
    line(Array.from({ length: 24 }, (_, i) => [Math.cos((i / 24) * TAU) * 1.55, Math.sin((i / 24) * TAU) * 1.55]), kind ? AMBER : CYAN);
    if (kind) {
      // A boot with a wheel: the house mascot's skate.
      line([[-0.75, 0.85], [-0.1, 0.85], [-0.08, 0.2], [0.7, 0.02], [0.8, -0.35], [-0.75, -0.35]], PINK);
      for (const x of [-0.5, 0.52]) line(Array.from({ length: 10 }, (_, i) => [x + Math.cos((i / 10) * TAU) * 0.2, -0.64 + Math.sin((i / 10) * TAU) * 0.2]), LIME, 0.05);
      line([[-0.7, 0.55], [-0.15, 0.55]], CYAN, 0.045, false);
    } else {
      line(Array.from({ length: 10 }, (_, i) => {
        const r = i % 2 ? 0.45 : 1.05;
        return [Math.sin((i / 10) * TAU) * r, Math.cos((i / 10) * TAU) * r] as [number, number];
      }), PINK);
      line(Array.from({ length: 12 }, (_, i) => [Math.cos((i / 12) * TAU) * 0.24, Math.sin((i / 12) * TAU) * 0.24]), AMBER, 0.05);
    }
    return m;
  });
}

export interface Disco {
  /** Lights up a quarter of the floor for this beat. */
  step(beat: number): void;
  update(t: number, pulse: number): void;
}

export function buildDisco(scene: THREE.Scene): Disco {
  stage(scene, {
    sky: [0x1a0f38, 0x4a1f6a], clouds: 0, sun: [4, 10, 12], sunColor: 0xffe2d0, sunPower: 1.9,
    fill: [0x9a7aff, 0xff4aa8, 0.7], fog: [0x1a0f34, 24, 60], shadow: 13,
  });

  // Tiles, dimmed glass until their beat comes round.
  const tile = cachedModel('disco-tile', () => new Model().add(new THREE.BoxGeometry(0.93, 0.2, 0.93), 0xffffff, { roughness: 0.12, glow: 1 }));
  const spots = [];
  const phase: number[] = [];
  for (let i = -6; i <= 6; i++) for (let j = -3; j <= 1; j++) {
    spots.push({ at: [i, -0.1, j] as const, tint: 0xffffff });
    phase.push((i * 3 + j * 5 + 40) % 4);
  }
  const floor = scatter(tile, spots, false);
  scene.add(floor);
  const color = new THREE.Color();

  scene.add(
    cachedModel('disco-stage', () => {
      const m = new Model();
      m.add(new THREE.BoxGeometry(13.6, 0.5, 5.6), 0x1c1530, { at: [0, -0.42, -1], roughness: 0.3 });
      for (const [w, d, x, z] of [[13.9, 0.28, 0, 1.76], [13.9, 0.28, 0, -3.76], [0.28, 5.8, 6.8, -1], [0.28, 5.8, -6.8, -1]]) m.add(new THREE.BoxGeometry(w, 0.34, d), 0xb8bdd4, { at: [x, -0.15, z], ...STEEL });
      for (let i = 0; i < 3; i++) m.add(new THREE.BoxGeometry(13.7, 0.05, 0.05), [PINK, CYAN, PINK][i], { at: [0, -0.4 - i * 0.14, 1.84], glow: 2.4 });
      for (let i = 0; i < 28; i++) m.add(new THREE.SphereGeometry(0.07, 12, 8), 0xffd98a, { at: [-6.75 + i * 0.5, 0.04, 1.8], glow: 2.6 });
      m.add(new THREE.BoxGeometry(14.6, 0.5, 6.6), 0x1c1530, { at: [0, -0.85, -1], roughness: 0.3 });
      // Back wall: padded panels, brass ribs and a fan of light strips.
      m.add(new THREE.BoxGeometry(36, 13, 0.4), 0x2a1648, { at: [0, 5, -6.6], finish: 'fabric' });
      for (let i = -8; i <= 8; i++) for (let k = 0; k < 6; k++) m.add(new THREE.BoxGeometry(1.86, 1.86, 0.3), (i + k) % 2 ? 0x3c1f66 : 0x4a2678, { at: [i * 1.95, 0.2 + k * 1.95, -6.35], finish: 'fabric' });
      for (let i = 0; i < 17; i++) {
        const a = Math.PI * (0.04 + (i / 16) * 0.92);
        m.add(tube([[Math.cos(a) * 3.6, 2.2 + Math.sin(a) * 3.6, -5.95], [Math.cos(a) * 9.6, 2.2 + Math.sin(a) * 9.6, -5.95]], 0.07, 4, 8), [PINK, AMBER, CYAN][i % 3], { glow: 1.6 });
      }
      for (const r of [3.5, 3.75]) m.add(new THREE.TorusGeometry(r, 0.07, 10, 80, Math.PI), r > 3.6 ? CYAN : PINK, { at: [0, 2.2, -5.9], glow: 2 });
      // Side walls close the room in.
      for (const s of [-1, 1]) m.add(new THREE.BoxGeometry(0.4, 13, 24), 0x2a1648, { at: [s * 16, 5, 3], finish: 'fabric' });
      return m;
    }),
  );
  const club = new THREE.Mesh(new THREE.PlaneGeometry(50, 40), toon(0x1f1636, { roughness: 0.12, finish: 'plaster' }));
  club.rotation.x = -Math.PI / 2;
  club.position.y = -1.1;
  club.receiveShadow = true;
  scene.add(club);

  // Equalizer bars between the lanes and the wall.
  const bars = new THREE.InstancedMesh(cachedModel('disco-bar', () => new Model().add(new THREE.BoxGeometry(0.3, 1, 0.12), 0xffffff, { at: [0, 0.5, 0], glow: 1.3 })).geometry, mixedSurface(), 44);
  bars.frustumCulled = false;
  for (let i = 0; i < 44; i++) bars.setColorAt(i, color.setHSL(0.92 - (i / 44) * 0.42, 1, 0.5));
  scene.add(bars);

  const stacks = [-1, 1].map((s) => {
    const g = speaker();
    g.position.set(s * 8.5, -1.1, -3);
    g.rotation.y = -s * 0.32;
    g.scale.setScalar(1.12);
    scene.add(g);
    const n = sign(s > 0 ? 1 : 0);
    n.position.set(s * 8.9, 6.9, -4.6);
    n.rotation.y = -s * 0.3;
    n.scale.setScalar(0.92);
    scene.add(n);
    return g;
  });

  const beam = truss(19);
  beam.position.set(0, 9.05, -3);
  scene.add(beam);
  const ball = mirrorBall();
  ball.position.set(0, 8.1, -2.2);
  const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1, 8), toon(0xb8bdd4, { finish: 'metal' }));
  cable.position.set(0, 9.2, -2.2);
  const shine = glow(0xe0d8ff, 4.5, 0.35);
  shine.position.copy(ball.position);
  scene.add(ball, cable, shine);

  const heads = Array.from({ length: 6 }, (_, i) => {
    const g = new THREE.Group();
    g.position.set(-7.5 + i * 3, 8.7, -3);
    const body = cachedModel('disco-head', () => {
      const m = new Model();
      m.add(lathe([[0.3, -0.42], [0.32, 0.05], [0.2, 0.3], [0, 0.32]], 28), 0x241c38, { roughness: 0.3 });
      m.add(new THREE.TorusGeometry(0.31, 0.04, 8, 32), 0xb8bdd4, { at: [0, -0.4, 0], rot: [Math.PI / 2, 0, 0], ...STEEL });
      return m;
    });
    const lens = new THREE.Mesh(new THREE.CircleGeometry(0.27, 24), neon(0xffffff, 2));
    lens.rotation.x = Math.PI / 2;
    lens.position.y = -0.41;
    const cone: Shaft = shaft(0.24, 1.7, 10, PINK, 0.2);
    cone.position.y = -0.4;
    g.add(body, lens, cone);
    scene.add(g);
    return { g, lens, cone };
  });

  // Mirror-ball flecks gliding over the floor.
  const flecks = lightPools(0xd8c8ff, 0.9, 0, Array.from({ length: 70 }, (_, i) => [Math.cos(i * 2.4) * (3 + Math.sqrt(i) * 1.9), Math.sin(i * 2.4) * (3 + Math.sqrt(i) * 1.9)]), 0.55);
  flecks.position.set(0, -1.08, 0);
  scene.add(flecks);

  const wash = [lamp(scene, PINK, 60, 18, [-6, 4, 3]), lamp(scene, CYAN, 60, 18, [6, 4, 3])];

  const o = new THREE.Object3D();
  const step = (beat: number) => {
    const lit = ((beat % 4) + 4) % 4;
    phase.forEach((p, i) => {
      if (p === lit) color.setHex(BEAT_COLORS[lit]).multiplyScalar(1.15);
      else color.setHex(BEAT_COLORS[p]).lerp(new THREE.Color(0x2a1a50), 0.72).multiplyScalar(0.55);
      floor.setColorAt(i, color);
    });
    floor.instanceColor!.needsUpdate = true;
    heads.forEach((h, i) => {
      const c = BEAT_COLORS[(((beat + i) % 4) + 4) % 4];
      (h.cone.material.uniforms.color.value as THREE.Color).setHex(c);
      h.lens.material.color.setHex(c).multiplyScalar(3);
    });
    wash[0].color.setHex(BEAT_COLORS[lit]);
    wash[1].color.setHex(BEAT_COLORS[(lit + 1) % 4]);
  };
  step(0);
  return {
    step,
    update(t, pulse) {
      ball.rotation.y = t * 0.9;
      flecks.rotation.y = t * 0.22;
      stacks.forEach((s) => s.scale.setScalar(1.12 + pulse * 0.02));
      wash.forEach((l) => (l.intensity = 45 + pulse * 45));
      heads.forEach((h, i) => h.g.rotation.set(0.25 + Math.sin(t * 0.8 + i) * 0.22, 0, Math.sin(t * 1.1 + i * 1.3) * 0.5));
      for (let i = 0; i < 44; i++) {
        const x = (i - 21.5) * 0.42;
        const v = Math.abs(Math.sin(t * (3 + hash(i) * 4) + i * 1.7)) * (0.5 + pulse * 0.9) + 0.15;
        o.position.set(x, -0.1, -4.4);
        o.scale.set(1, v * (2.4 - Math.abs(x) * 0.12), 1);
        o.updateMatrix();
        bars.setMatrixAt(i, o.matrix);
      }
      bars.instanceMatrix.needsUpdate = true;
    },
  };
}

/** The tall display a dancer's notes slide down. */
export function noteBoard(h: number, hit: number, color: number): THREE.Mesh {
  return cachedModel(`note-board:${h.toFixed(2)}:${color}`, () => {
    const m = new Model();
    m.add(new THREE.BoxGeometry(1.56, h, 0.18), 0x130d26, { roughness: 0.75 });
    for (const x of [-0.82, 0.82]) {
      m.add(new THREE.BoxGeometry(0.13, h + 0.2, 0.28), 0xc4c8de, { at: [x, 0, 0], ...STEEL });
      m.add(new THREE.BoxGeometry(0.04, h - 0.1, 0.04), color, { at: [x * 0.88, 0, 0.12], glow: 2.2 });
    }
    m.add(new THREE.BoxGeometry(1.9, 0.2, 0.36), 0xc4c8de, { at: [0, -h / 2 - 0.02, 0], ...STEEL });
    m.add(cutout([[-0.95, 0], [0.95, 0], [0.6, 0.34], [-0.6, 0.34]], 0.3, 0.03), color, { at: [0, h / 2 + 0.04, 0], roughness: 0.25 });
    m.add(new THREE.SphereGeometry(0.11, 18, 12), 0xffffff, { at: [0, h / 2 + 0.2, 0.18], glow: 2 });
    // Faint chevrons point the way down to the ring.
    for (let i = 0; i < 6; i++) {
      const y = h / 2 - 0.55 - i * 0.62;
      if (y < hit + 0.75) break;
      for (const s of [-1, 1]) m.add(new THREE.BoxGeometry(0.42, 0.05, 0.02), color, { at: [s * 0.17, y, 0.1], rot: [0, 0, s * 0.5], glow: 0.35 });
    }
    m.add(new THREE.BoxGeometry(1.4, 0.06, 0.03), 0xffffff, { at: [0, hit, 0.1], glow: 1.4 });
    return m;
  });
}

/** Low podium with a neon lip that flares on a hit. */
export function dancePad(color: number): THREE.Mesh {
  return cachedModel(`dance-pad:${color}`, () => {
    const m = new Model();
    m.add(lathe([[0.98, -0.04], [0.98, 0.01], [0.92, 0.03], [0, 0.03]], 64), 0x1a1230, { roughness: 0.15, paint: (c, x, _y, z) => toward(c, color, Math.hypot(x, z) < 0.62 ? 0.55 : 0) });
    m.add(new THREE.TorusGeometry(0.95, 0.045, 10, 72), color, { at: [0, 0.02, 0], rot: [Math.PI / 2, 0, 0], glow: 2.4 });
    for (const [a, b] of [[0.64, 0.68], [0.3, 0.33]]) m.add(band(a, b, 0.036, 64), 0xffffff, { glow: 1 });
    return m;
  });
}
