import * as THREE from 'three';
import { cachedModel, Model } from '../../render/model';
import { band, BRASS, glow, GOLD, hash, haze, lamp, lathe, mist, neon, rock, scatter, stage, starfield, TAU, toward, type Spot } from '../scenic';

/** Beam Hop: a star observatory on a crystal peak above the clouds. */

function deck(R: number): THREE.Mesh {
  return cachedModel('observatory-deck', () => {
    const m = new Model();
    m.add(lathe([[0, -0.6], [R, -0.6], [R, -0.08], [R - 0.08, 0], [0, 0]], 128), 0x232a63, {
      roughness: 0.24,
      finish: 'plaster',
      paint: (c, x, _y, z) => toward(c, 0x4a3f9a, 1 - Math.hypot(x, z) / R),
    });
    // Pale marble tiles around the rim, then brass rings at the old distance marks.
    for (let i = 0; i < 48; i++) {
      const a = ((i + 0.5) / 48) * TAU;
      m.add(new THREE.BoxGeometry(1.05, 0.04, 0.84), i % 2 ? 0xd9d3ee : 0x8f8ac6, { at: [Math.cos(a) * 6.72, 0, Math.sin(a) * 6.72], rot: [0, -a, 0], roughness: 0.3 });
    }
    for (const [a, b] of [[2.94, 3.06], [3.16, 3.19], [5.14, 5.26], [5.36, 5.39], [6.08, 6.18], [7.28, 7.36]]) m.add(band(a, b, 0.022), BRASS, GOLD);
    for (let i = 0; i < 72; i++) {
      const a = (i / 72) * TAU;
      m.add(new THREE.BoxGeometry(i % 6 ? 0.16 : 0.4, 0.02, 0.025), BRASS, { ...GOLD, at: [Math.cos(a) * (i % 6 ? 5.56 : 5.62), 0.012, Math.sin(a) * (i % 6 ? 5.56 : 5.62)], rot: [0, -a, 0] });
    }
    // Star chart: made-up constellations inlaid in gold.
    const star = (x: number, z: number, s: number) => m.add(new THREE.CylinderGeometry(s, s, 0.03, 8), 0xfff0b8, { at: [x, 0.006, z], glow: 1.1 });
    for (let c = 0; c < 9; c++) {
      const base = (c / 9) * TAU;
      let [px, pz] = [0, 0];
      for (let i = 0; i < 5; i++) {
        const a = base + i * 0.12 + hash(c * 7 + i) * 0.1;
        const r = 3.5 + hash(c * 11 + i * 3) * 1.4;
        const [x, z] = [Math.cos(a) * r, Math.sin(a) * r];
        star(x, z, 0.05 + hash(c + i * 5) * 0.05);
        if (i) m.add(new THREE.BoxGeometry(Math.hypot(x - px, z - pz), 0.02, 0.02), 0xb8a26a, { ...GOLD, at: [(x + px) / 2, 0.004, (z + pz) / 2], rot: [0, -Math.atan2(z - pz, x - px), 0] });
        [px, pz] = [x, z];
      }
    }
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * TAU;
      m.add(new THREE.ConeGeometry(0.16, 1, 4), BRASS, { ...GOLD, at: [Math.cos(a) * 2.35, -0.0, Math.sin(a) * 2.35], rot: [Math.PI / 2, 0, -a + Math.PI / 2], scale: [1, 1, 0.12] });
    }
    // Marble drum below, ribbed and banded.
    m.add(lathe([[4.2, -4.6], [5, -4.4], [5.6, -3.4], [6.4, -2.4], [6.6, -1.4], [7.2, -1.1], [7.4, -0.6]], 128), 0xcfc7e6, { finish: 'stone' });
    for (const [r, y] of [[7.42, -0.75], [6.5, -2.35], [5.12, -4.3]]) m.add(new THREE.TorusGeometry(r, 0.13, 12, 128), BRASS, { ...GOLD, at: [0, y, 0], rot: [Math.PI / 2, 0, 0] });
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * TAU;
      m.add(new THREE.BoxGeometry(0.4, 1.3, 0.3), 0xe9e4f6, { at: [Math.cos(a) * 6.62, -1.8, Math.sin(a) * 6.62], rot: [0, -a, 0], finish: 'stone' });
    }
    return m;
  });
}

/** Six-sided crystals bursting out of one spot. */
function crystals(color: number): THREE.Mesh {
  return cachedModel(`crystals:${color}`, () => {
    const m = new Model();
    for (let i = 0; i < 7; i++) {
      const a = i * 2.4;
      const h = i ? 0.8 + hash(i + 3) * 1.1 : 2.4;
      const tilt = i ? 0.35 + hash(i) * 0.35 : 0.05;
      const r = i ? 0.13 + hash(i * 2) * 0.09 : 0.28;
      const g = new THREE.CylinderGeometry(r * 0.85, r, h * 0.75, 6).toNonIndexed();
      g.translate(0, h * 0.375, 0);
      const tip = new THREE.ConeGeometry(r * 0.85, h * 0.25, 6).toNonIndexed();
      tip.translate(0, h * 0.875, 0);
      for (const part of [g, tip]) {
        part.computeVertexNormals();
        m.add(part, color, { rot: [Math.sin(a) * tilt, a, -Math.cos(a) * tilt], roughness: 0.1, glow: 0.75, paint: (c, _x, y) => toward(c, 0xffffff, (y / h) ** 2 * 0.5) });
      }
    }
    return m;
  });
}

function telescope(): THREE.Mesh {
  return cachedModel('telescope', () => {
    const m = new Model();
    m.add(lathe([[0, -0.5], [1.1, -0.5], [1.75, -0.12], [1.75, 0], [0, 0]], 48), 0xcfc7e6, { finish: 'stone' });
    m.add(new THREE.TorusGeometry(1.75, 0.07, 10, 64), BRASS, { ...GOLD, rot: [Math.PI / 2, 0, 0] });
    m.add(lathe([[0.7, 0], [0.62, 0.12], [0.2, 0.3], [0.16, 1.2], [0.3, 1.4], [0, 1.45]], 32), 0x3a3f7a, { roughness: 0.3 });
    // Barrel tilted up at the sky, lens glinting.
    const tilt = 0.85;
    const along = (d: number): [number, number, number] => [0, 1.65 + Math.sin(tilt) * d, -Math.cos(tilt) * d];
    const rot: [number, number, number] = [-Math.PI / 2 + tilt, 0, 0];
    m.add(new THREE.CylinderGeometry(0.42, 0.34, 1.9, 32), 0xe9e4f6, { at: along(0.55), rot, roughness: 0.25 });
    m.add(new THREE.CylinderGeometry(0.24, 0.22, 0.9, 24), BRASS, { ...GOLD, at: along(-0.75), rot });
    m.add(new THREE.CylinderGeometry(0.3, 0.12, 0.22, 24), 0x2a2440, { at: along(-1.25), rot });
    for (const d of [-0.35, 0.2, 1.05, 1.5]) m.add(new THREE.CylinderGeometry(0.47, 0.47, 0.12, 32), BRASS, { ...GOLD, at: along(d), rot });
    m.add(new THREE.CylinderGeometry(0.36, 0.36, 0.05, 32), 0x7fe0ff, { at: along(1.55), rot, glow: 1.4, roughness: 0.05 });
    return m;
  });
}

function planet(kind: number): THREE.Mesh {
  return cachedModel(`planet:${kind}`, () => {
    const m = new Model();
    const [r, a, b] = ([[0.95, 0xe86a4a, 0xffc27a], [0.7, 0x3fa0d8, 0xd8f4ff], [1.15, 0x9a62d8, 0xf2b8e8]] as const)[kind];
    m.add(new THREE.SphereGeometry(r, 64, 48), a, { roughness: 0.35, glow: 0.15, paint: (c, x, y) => toward(c, b, THREE.MathUtils.smoothstep(Math.sin(y * 9 + Math.sin(x * 4) * 0.6), 0, 0.7)) });
    if (kind === 2) for (const [q, t] of [[1.75, 0.11], [2.05, 0.05]]) m.add(new THREE.TorusGeometry(q, t, 8, 72), BRASS, { ...GOLD, rot: [Math.PI / 2 - 0.35, 0.2, 0], scale: [1, 1, 0.4] });
    m.add(new THREE.CylinderGeometry(0.06, 0.06, 1.6, 10), BRASS, { ...GOLD, at: [0, -r - 0.7, 0] });
    return m;
  });
}

export interface Observatory {
  /** Turns the armillary with the beams. */
  update(t: number, angle: number): void;
}

export function buildObservatory(scene: THREE.Scene, R: number): Observatory {
  stage(scene, {
    sky: [0x131445, 0x5a3f9e], clouds: 0, sun: [-7, 13, 6], sunColor: 0xc4d0ff, sunPower: 2.3,
    fill: [0x8f9cff, 0x8a5aa8, 0.9], fog: [0x33297a, 26, 95], shadow: 17,
  });
  scene.add(starfield(), deck(R));

  const spires: Spot[] = [{ at: [0, -22, 0], s: [13, 20, 13], ry: 0.6 }];
  const gems: [Spot[], Spot[], Spot[]] = [[], [], []];
  for (let i = 0; i < 26; i++) {
    const a = i * 2.4;
    const r = 13.5 + i * 1.5;
    const [x, z] = [Math.cos(a) * r, Math.sin(a) * r];
    if (z > 4) continue;
    const h = 6 + hash(i) * 9;
    const w = 3.5 + hash(i * 3) * 4;
    const top = -13 - hash(i * 7) * 3 + h * 0.72;
    spires.push({ at: [x, -14, z], s: [w, h, w], ry: i });
    for (let k = 0; k < 3; k++) gems[(i + k) % 3].push({ at: [x + Math.cos(k * 2 + i) * w * 0.32, top - 2.4 + (k ? -0.6 : 0.6), z + Math.sin(k * 2 + i) * w * 0.32], s: 1 + hash(i + k) * 1.1, ry: i + k, rz: (hash(k + i * 2) - 0.5) * 0.5 });
  }
  scene.add(scatter(rock(4, 0x4b4386, 0x8f86d8), spires));
  // More crystals sprout from the peak right under the deck.
  for (let i = 0; i < 15; i++) {
    const a = (i / 15) * TAU + 0.2;
    gems[i % 3].push({ at: [Math.cos(a) * 5.6, -5.4 + hash(i) * 0.5, Math.sin(a) * 5.6], s: 1 + hash(i * 3) * 0.7, rx: Math.sin(a) * 0.9, rz: -Math.cos(a) * 0.9 });
  }
  [0x3fd8e8, 0xe85ac8, 0x8a6aff].forEach((c, i) => scene.add(scatter(crystals(c), gems[i])));

  scene.add(mist(0x5a4fc0, -12.5, { layers: 7, step: 0.65, light: 0xcfb8ff, scale: 0.085 }));

  for (const [x, y, z, ry] of [[-11.8, -0.6, -4.5, -0.9], [11.8, -0.6, -4.5, 0.9], [0, -0.3, -12.2, 0]]) {
    const s = telescope();
    s.position.set(x, y, z);
    s.rotation.y = -ry;
    scene.add(s);
    // Slim brass footbridge back to the deck.
    const L = Math.hypot(x, z) - R - 1.6;
    const b = cachedModel(`obs-bridge:${L.toFixed(2)}`, () => {
      const m = new Model().add(new THREE.BoxGeometry(1, 0.16, L + 0.6), 0xb9b0dc, { finish: 'stone' });
      for (const s2 of [-0.5, 0.5]) m.add(new THREE.BoxGeometry(0.08, 0.26, L + 0.6), BRASS, { ...GOLD, at: [s2, 0.05, 0] });
      return m;
    });
    const k = (R + L / 2) / Math.hypot(x, z);
    b.position.set(x * k, y * 0.75 - 0.15, z * k);
    b.rotation.y = Math.atan2(x, z);
    scene.add(b);
  }

  // Edge lamps.
  const post = cachedModel('obs-lamp', () =>
    new Model()
      .add(lathe([[0, -0.2], [0.2, -0.2], [0.2, 0.02], [0.12, 0.1], [0, 0.1]], 20), BRASS, GOLD)
      .add(new THREE.SphereGeometry(0.14, 16, 12), 0xffffff, { at: [0, 0.2, 0], glow: 1.8 }),
  );
  scene.add(scatter(post, Array.from({ length: 16 }, (_, i) => ({ at: [Math.cos((i / 16) * TAU) * (R - 0.1), 0, Math.sin((i / 16) * TAU) * (R - 0.1)] as const, tint: i % 2 ? 0x7ff0e0 : 0xffd88a })), false));

  // The emitter: brass plinth, a caged crystal heart and spinning armillary rings.
  scene.add(
    cachedModel('obs-emitter', () => {
      const m = new Model();
      m.add(lathe([[1.36, 0], [1.36, 0.14], [1.2, 0.22], [0.92, 0.34], [0.86, 1.25], [1.02, 1.38], [1.02, 1.5], [0.62, 1.6], [0, 1.6]], 64), 0x353a80, { roughness: 0.28 });
      for (const [r, y] of [[1.3, 0.18], [0.9, 0.36], [1.03, 1.44]]) m.add(new THREE.TorusGeometry(r, 0.06, 12, 64), BRASS, { ...GOLD, at: [0, y, 0], rot: [Math.PI / 2, 0, 0] });
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * TAU;
        m.add(new THREE.CapsuleGeometry(0.045, 0.78, 4, 10), BRASS, { ...GOLD, at: [Math.cos(a) * 0.9, 0.82, Math.sin(a) * 0.9] });
      }
      return m;
    }),
  );
  const heart = new THREE.Mesh(new THREE.IcosahedronGeometry(0.5, 0), neon(0xd8b8ff, 1.7));
  heart.position.y = 2.2;
  const aura = glow(0xb48aff, 4.2, 0.55);
  aura.position.y = 2.2;
  scene.add(heart, aura);
  const rings = [0.78, 0.96, 1.14].map((r, i) => {
    const g = cachedModel(`armillary:${r}`, () => {
      const m = new Model().add(new THREE.TorusGeometry(r, 0.045, 12, 72), BRASS, { ...GOLD, scale: [1, 1, 1.6] });
      for (let k = 0; k < 8; k++) m.add(new THREE.SphereGeometry(0.07, 12, 8), 0xfff0b8, { ...GOLD, at: [Math.cos((k / 8) * TAU) * r, Math.sin((k / 8) * TAU) * r, 0] });
      return m;
    });
    g.position.y = 2.2;
    g.rotation.x = i * 0.9;
    scene.add(g);
    return g;
  });
  lamp(scene, 0xa884ff, 40, 12, [0, 3, 0]);
  lamp(scene, 0x49d8f0, 120, 26, [-9, -5, 7]);
  lamp(scene, 0xf060c8, 120, 26, [9, -5, 7]);

  const planets = [0, 1, 2].map((k) => {
    const p = planet(k);
    scene.add(p);
    return p;
  });
  return {
    update(t, angle) {
      heart.rotation.set(t * 0.7, t, 0);
      heart.scale.setScalar(1 + Math.sin(t * 5) * 0.06);
      rings[0].rotation.y = -angle;
      rings[1].rotation.set(0.9 + t * 0.5, angle, 0);
      rings[2].rotation.set(t * 0.3, 0, t * 0.6);
      planets.forEach((p, i) => {
        const a = t * (0.12 - i * 0.025) + i * 2.1;
        const r = 10.6 + i * 1.5;
        p.position.set(Math.cos(a) * r, -1.6 - i * 0.6, Math.sin(a) * r);
        p.rotation.y = t * 0.5;
      });
    },
  };
}

export interface LaserLook {
  pivot: THREE.Group;
  aura: THREE.ShaderMaterial;
  streak: THREE.Mesh;
}

/** One sweeping beam: white-hot core, soft sleeve, a brass nozzle and its light on the floor. */
export function laser(from: number, len: number, color: number): LaserLook {
  const pivot = new THREE.Group();
  const aura = haze(color, 1.6, 2.2);
  const rod = (r: number, mat: THREE.Material) => {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, 24, 1, true), mat);
    m.rotation.z = Math.PI / 2;
    m.position.x = from + len / 2;
    pivot.add(m);
    return m;
  };
  rod(0.3, aura);
  rod(0.16, aura);
  rod(0.055, neon(0xffffff, 3));
  const nozzle = cachedModel('laser-nozzle', () => {
    const g = lathe([[0.3, 0], [0.3, 0.12], [0.2, 0.2], [0.18, 0.5], [0.27, 0.62], [0.27, 0.7], [0.14, 0.7]], 32);
    g.rotateZ(-Math.PI / 2);
    return new Model().add(g, BRASS, GOLD);
  });
  nozzle.position.x = 0.75;
  pivot.add(nozzle);
  const end = new THREE.Mesh(new THREE.SphereGeometry(0.2, 20, 14), aura);
  end.position.x = from + len;
  pivot.add(end);
  const floor = new THREE.PlaneGeometry(len, 1);
  floor.rotateX(-Math.PI / 2);
  const streak = new THREE.Mesh(
    floor,
    new THREE.ShaderMaterial({
      uniforms: { color: aura.uniforms.color, power: { value: 0.5 } },
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: /* glsl */ `varying vec2 vUv; uniform vec3 color; uniform float power;
        void main() { float d = 1.0 - abs(vUv.y * 2.0 - 1.0); gl_FragColor = vec4(color * power * d * d, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        }`,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    }),
  );
  streak.position.x = from + len / 2;
  pivot.add(streak);
  return { pivot, aura, streak };
}
