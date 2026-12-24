import * as THREE from 'three';
import { cachedModel, Model } from '../../render/model';
import { band, BRASS, bunting, cutout, GOLD, hash, land, lathe, palm, rock, rolling, rope, scatter, stage, TAU, toward, tube, water, type Spot } from '../scenic';

/** Cannon Volley: two galleys broadside to broadside in a turquoise cove. */

const LEN = 11.6;
/** Half-width of the hull at a point along it: straight amidships, pinched at bow and stern. */
const beam = (x: number) => 3.05 * (x > 8 ? Math.sqrt(Math.max(0, 1 - ((x - 8) / (LEN - 8)) ** 2)) : x < -8.4 ? 1 - ((-8.4 - x) / 3.2) * 0.28 : 1);
const lift = (x: number) => (x > 8 ? ((x - 8) / 3.6) ** 2 * 0.7 : x < -8.4 ? 0.12 : 0);

function loft(rows: THREE.Vector3[][]): THREE.BufferGeometry {
  const w = rows[0].length;
  const idx: number[] = [];
  for (let i = 0; i < rows.length - 1; i++) for (let j = 0; j < w - 1; j++) {
    const [a, b, c, d] = [i * w + j, i * w + j + 1, (i + 1) * w + j, (i + 1) * w + j + 1];
    idx.push(a, b, c, b, d, c);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(rows.flat().flatMap((v) => [v.x, v.y, v.z]), 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

function hull(team: number, color: number): THREE.Mesh {
  return cachedModel(`galley:${team}`, () => {
    const m = new Model();
    const xs = Array.from({ length: 61 }, (_, i) => -LEN + (i / 60) * LEN * 2);
    // Planked sides sweeping up from the keel.
    const skin = xs.map((x) => Array.from({ length: 19 }, (_, j) => {
      const k = (j / 18) * 2 - 1;
      const side = Math.sign(k) * Math.min(1, Math.abs(k) * 1.35) ** 0.55;
      return new THREE.Vector3(x, Math.abs(k) > 0.74 ? lift(x) + 0.02 - (1 - Math.abs(k)) * 3.4 : -0.86 - (0.74 - Math.abs(k)) * 1.2 + lift(x) * 0.6, side * beam(x) * 1.04);
    }));
    for (const rows of [skin, [...skin].reverse()]) m.add(loft(rows), 0x8a5230, { finish: 'wood', grain: 'x', paint: (c, _x, y) => (toward(c, color, y > -0.42 && y < -0.1 ? 0.95 : 0), toward(c, 0x2c1a18, y < -0.9 ? 0.6 : 0)) });
    m.add(cutout([...xs.map((x): [number, number] => [x, beam(x)]), ...[...xs].reverse().map((x): [number, number] => [x, -beam(x)])], 0.1, 0), 0x5a3420, { at: [0, -0.16, 0], rot: [-Math.PI / 2, 0, 0], finish: 'wood', grain: 'x' });
    // Deck boards, laid fore and aft, clipped to the hull.
    for (let r = -5; r <= 5; r++) {
      const z = r * 0.55;
      let end = LEN;
      while (beam(end) < Math.abs(z) + 0.2) end -= 0.1;
      let x = -LEN + 0.15 + hash(r + 20) * 1.6;
      let from = -LEN + 0.1;
      while (beam(from) < Math.abs(z) + 0.2) from += 0.1;
      while (x < from) x += 2.4;
      let k = 0;
      while (from < end) {
        const to = Math.min(end, x + 2.4);
        const shade = new THREE.Color(0xc18a56).lerp(new THREE.Color(hash(r * 9 + k) > 0.5 ? 0xa06a3c : 0xe0b27c), hash(r * 7 + k * 3) * 0.55);
        m.add(new THREE.BoxGeometry(to - from - 0.03, 0.16, 0.525), shade.getHex(), { at: [(from + to) / 2, -0.08 + hash(r + k * 5) * 0.006, z], finish: 'wood', grain: 'x' });
        from = to;
        x += 2.6 + hash(k + r * 3) * 0.8;
        k++;
      }
    }
    // Painted firing line and the balloon rack's floor strip.
    for (const s of [-1, 1]) {
      const rail: [number, number, number][] = xs.filter((_, i) => i % 3 === 0).map((x) => [x, 0.3 + lift(x), s * beam(x) * 1.02]);
      m.add(tube(rail, 0.09, 120, 8), color, { roughness: 0.35 });
      m.add(tube(rail.map(([x, y, z]) => [x, y - 0.33, z] as const), 0.075, 120, 8), 0x6b3c22, { finish: 'wood' });
      for (let i = 0; i < 21; i++) {
        const x = -LEN + 0.7 + i * 1.02;
        m.add(new THREE.CylinderGeometry(0.05, 0.065, 0.32, 10), 0xf0dcb0, { at: [x, 0.14 + lift(x), s * beam(x) * 1.02], roughness: 0.5 });
      }
      for (let i = -4; i <= 4; i++) {
        m.add(new THREE.CylinderGeometry(0.24, 0.24, 0.1, 24), BRASS, { ...GOLD, at: [i * 1.9, -0.62, s * 3.14], rot: [Math.PI / 2, 0, 0] });
        m.add(new THREE.CylinderGeometry(0.16, 0.16, 0.14, 24), 0x1a1220, { at: [i * 1.9, -0.62, s * 3.15], rot: [Math.PI / 2, 0, 0] });
      }
    }
    // Stern castle, wheel and lanterns; bowsprit and figurehead at the other end.
    m.add(new THREE.BoxGeometry(2.2, 0.55, 4.9), 0xa06a3c, { at: [-10.5, 0.27, 0], finish: 'wood', grain: 'z' });
    for (let i = 0; i < 3; i++) m.add(new THREE.BoxGeometry(0.3, 0.18 * (3 - i), 1.5), 0xc18a56, { at: [-9.35 + i * 0.28, 0.09 * (3 - i), 0], finish: 'wood', grain: 'z' });
    m.add(new THREE.TorusGeometry(0.5, 0.05, 10, 36), BRASS, { ...GOLD, at: [-10.3, 1.2, 0], rot: [0, Math.PI / 2, 0] });
    for (let i = 0; i < 4; i++) m.add(new THREE.CapsuleGeometry(0.03, 1.2, 4, 8), 0x6b3c22, { at: [-10.3, 1.2, 0], rot: [(i * Math.PI) / 4, 0, 0], finish: 'wood' });
    m.add(new THREE.BoxGeometry(0.16, 0.9, 0.2), 0x6b3c22, { at: [-10.42, 0.9, 0], finish: 'wood' });
    for (const z of [-2.2, 2.2]) {
      m.add(new THREE.CylinderGeometry(0.05, 0.05, 1.1, 8), BRASS, { ...GOLD, at: [-11.4, 1, z] });
      m.add(lathe([[0.12, 1.5], [0.2, 1.56], [0.17, 1.9], [0.06, 2.02], [0, 2.1]], 16), 0xffc860, { at: [-11.4, 0, z], glow: 1.3 });
    }
    m.add(new THREE.CylinderGeometry(0.09, 0.2, 3.4, 14), 0x6b3c22, { at: [12.2, 1, 0], rot: [0, 0, -1.2], finish: 'wood' });
    for (const y of [-0.7, 0.2, 1]) m.add(new THREE.TorusGeometry(0.17, 0.035, 8, 20), BRASS, { ...GOLD, at: [12.2 + y * 0.93, 1 + y * 0.36, 0], rot: [0, Math.PI / 2, 0.37] });
    m.add(cutout([[0, 0.5], [0.5, 0.15], [0.35, -0.4], [-0.35, -0.4], [-0.5, 0.15]], 0.2, 0.05), color, { at: [11.75, 0.45, 0], rot: [0, Math.PI / 2, 0] });
    // Coiled rope, shot piles and crates in the corners players never reach.
    for (const [x, z] of [[8.7, -1.6], [-8.6, 1.9]]) for (let i = 0; i < 4; i++) m.add(new THREE.TorusGeometry(0.42 - i * 0.02, 0.07, 8, 32), 0xd8b878, { at: [x, 0.07 + i * 0.12, z], rot: [Math.PI / 2, 0, i], finish: 'fabric' });
    for (const [x, z] of [[8.9, 1.4], [-8.7, -1.9]]) for (let i = 0; i < 4; i++) m.add(new THREE.SphereGeometry(0.24, 24, 16), 0x2a2636, { at: i === 3 ? [x, 0.6, z] : [x + Math.cos(i * 2.1) * 0.27, 0.24, z + Math.sin(i * 2.1) * 0.27], finish: 'metal', roughness: 0.4 });
    return m;
  });
}

function mast(color: number, tall: boolean): THREE.Mesh {
  return cachedModel(`galley-mast:${color}:${tall}`, () => {
    const m = new Model();
    const h = tall ? 7.5 : 2.6;
    m.add(new THREE.CylinderGeometry(0.13, 0.24, h, 20), 0x7a4a2a, { at: [0, h / 2, 0], finish: 'wood' });
    for (const y of [0.3, h * 0.5, h - 0.3]) m.add(new THREE.TorusGeometry(0.22, 0.04, 8, 24), BRASS, { ...GOLD, at: [0, y, 0], rot: [Math.PI / 2, 0, 0] });
    m.add(new THREE.SphereGeometry(0.2, 20, 14), BRASS, { ...GOLD, at: [0, h + 0.1, 0] });
    if (!tall) return m;
    // Bellied square sail with broad stripes and a painted star.
    const g = new THREE.PlaneGeometry(6.4, 3.9, 40, 24);
    const p = g.getAttribute('position');
    for (let i = 0; i < p.count; i++) {
      const [u, v] = [p.getX(i) / 3.2, p.getY(i) / 1.95];
      p.setXYZ(i, p.getX(i) * (1 - (1 - v) * -0.04), p.getY(i) - (1 - u * u) * (v < 0 ? -0.25 * v : 0), (1 - u * u) * (1 - v * v * 0.8) * 0.95);
    }
    g.computeVertexNormals();
    const back = g.clone();
    back.setIndex([...back.index!.array].reverse());
    back.computeVertexNormals();
    for (const s of [g, back]) m.add(s, 0xfaf0dc, { at: [0, 4.6, 0.2], finish: 'fabric', paint: (c, x) => toward(c, color, Math.floor((x + 3.2) / 0.92) % 2 ? 0.92 : 0) });
    for (const [y, w] of [[6.62, 6.9], [2.72, 6.5]]) m.add(new THREE.CapsuleGeometry(0.08, w, 6, 12), 0x6b3c22, { at: [0, y, 0.2], rot: [0, 0, Math.PI / 2], finish: 'wood' });
    m.add(cutout([[0, 0], [1.5, -0.28], [0, -0.6]], 0.03, 0.01), color, { at: [0.05, h + 0.05, 0], finish: 'fabric' });
    return m;
  });
}

function fort(): THREE.Mesh {
  return cachedModel('cove-fort', () => {
    const m = new Model();
    const tower = (x: number, z: number, r: number, h: number) => {
      m.add(lathe([[r * 1.12, 0], [r, 1], [r * 0.94, h - 0.7], [r * 1.12, h - 0.35], [r * 1.12, h], [0, h]], 40), 0xd8c4a2, { at: [x, 0, z], finish: 'stone' });
      for (let i = 0; i < 9; i++) m.add(new THREE.BoxGeometry(0.42, 0.55, r * 0.48), 0xd8c4a2, { at: [x + Math.cos((i / 9) * TAU) * r, h + 0.2, z + Math.sin((i / 9) * TAU) * r], rot: [0, -(i / 9) * TAU, 0], finish: 'stone' });
    };
    tower(-3, 0, 1.5, 4.2);
    tower(3, 0, 1.5, 4.2);
    m.add(new THREE.BoxGeometry(5, 3, 1.2), 0xc9b28e, { at: [0, 1.5, 0], finish: 'stone' });
    m.add(new THREE.CapsuleGeometry(0.8, 1.2, 6, 24), 0x4a2c22, { at: [0, 0.8, 0.45], scale: [1, 1, 0.4], finish: 'wood' });
    return m;
  });
}

export function buildCove(scene: THREE.Scene, teams: number[]): (t: number) => void {
  stage(scene, { sky: [0x2f86d8, 0xd8f0f4], clouds: 1, sun: [7, 13, 8], sunColor: 0xffeccc, sunPower: 3.1, fog: [0xbfe4ee, 45, 130], shadow: 20 });
  // Foam hugs both hulls and laps the beaches.
  const box = (z: number) => `(length(max(abs(p - vec2(0.3, ${z})) - vec2(9.6, 1.6), 0.0)) - 1.5)`;
  const isle = (x: number, z: number, r: number) => `(length((p - vec2(${x.toFixed(1)}, ${z.toFixed(1)})) * vec2(0.8, 1.0)) - ${r.toFixed(1)})`;
  scene.add(water({ deep: 0x0a6f9c, shallow: 0x2fbdb6, y: -1, shore: `min(min(${box(6.5)}, ${box(-6.5)}), min(${isle(-19, -14, 5.4)}, min(${isle(18.5, -15, 6)}, ${isle(19.5, 5, 3.6)})))`, wave: 0.34, shelf: 5 }));

  for (const team of [0, 1]) {
    const side = team === 0 ? 1 : -1;
    const g = new THREE.Group();
    const h = hull(team, teams[team]);
    // Bows point opposite ways.
    h.rotation.y = team === 0 ? 0 : Math.PI;
    g.add(h);
    if (team === 1) {
      // Only the far ship flies full sail; on the near one it would hide the deck.
      for (const x of [-4.4, 4.4]) {
        const s = mast(teams[1], true);
        s.position.set(x, 0, -2.75);
        g.add(s);
      }
    } else {
      for (const x of [-9.2, 9.4]) {
        const s = mast(teams[0], false);
        s.position.set(x, 0, 0);
        g.add(s);
      }
    }
    g.add(
      cachedModel(`galley-flags:${team}`, () => {
        const m = new Model();
        if (team === 1) for (const [a, b] of [[-4.4, 4.4]]) bunting(m, [a, 7.4, -2.75], [b, 7.4, -2.75], 0.7, [teams[1], 0xfff0d2, 0xffc02e], 0.45);
        else {
          // Balloon rack along the stern rail.
          for (const x of [-9.2, 9.4]) rope(m, [x, 2.5, 0], [x * 0.98, 0.3, side * 3], 0.1, 0.03);
        }
        return m;
      }),
    );
    g.position.z = side * 6.5;
    scene.add(g);
  }

  // Rope of painted floats between the ships.
  const float = cachedModel('cove-float', () => new Model().add(new THREE.SphereGeometry(0.34, 32, 22), 0xf6efe0, { roughness: 0.3, paint: (c, _x, y) => toward(c, 0xe0402e, Math.abs(y) < 0.12 ? 1 : 0) }).add(new THREE.CylinderGeometry(0.05, 0.05, 0.3, 8), BRASS, { ...GOLD, at: [0, 0.42, 0] }));
  const floats: THREE.Mesh[] = [];
  for (let i = -6; i <= 6; i++) {
    const f = new THREE.Mesh(float.geometry, float.material);
    f.castShadow = f.receiveShadow = true;
    f.position.set(i * 1.75, -0.85, 0);
    scene.add(f);
    floats.push(f);
  }
  scene.add(cachedModel('cove-line', () => new Model().add(tube(Array.from({ length: 27 }, (_, i) => [(i - 13) * 0.875, i % 2 ? -0.93 : -0.86, 0] as const), 0.04, 120, 7), 0xd8b878, { finish: 'fabric' })));

  // Islets with palms, rocks and an old fort.
  const isles: [number, number, number, number][] = [[-19, -14, 6.4, 1.6], [18.5, -15, 7, 1.9], [19.5, 5, 4.3, 1.1]];
  const palms: Spot[] = [];
  const rocks: Spot[] = [];
  isles.forEach(([x, z, r, h], k) => {
    const top = (px: number, pz: number) => {
      const d = Math.hypot((px - x) * 0.8, pz - z) / r;
      return -1.6 + (h + 0.6) * (1 - THREE.MathUtils.smoothstep(d, 0.25, 1.05)) + rolling(px * 0.5, pz * 0.5, k) * 0.25;
    };
    scene.add(cachedModel(`cove-isle:${k}`, () => new Model().add(land(r * 2.8, r * 2.3, 56, top, [x, z]), 0xf0d090, { finish: 'earth', paint: (c, px, py, pz) => (toward(c, 0x5fae48, THREE.MathUtils.smoothstep(py + rolling(px, pz, 3) * 0.4, -0.35, 0.05) * 0.95), toward(c, 0xb09058, py < -1 ? 0.6 : 0)) })));
    for (let i = 0; i < 5 + k; i++) {
      const a = i * 2.4 + k;
      const d = r * (0.25 + hash(i + k * 9) * 0.35);
      palms.push({ at: [x + Math.cos(a) * d, top(x + Math.cos(a) * d, z + Math.sin(a) * d) - 0.1, z + Math.sin(a) * d], s: 0.85 + hash(i * 3) * 0.4, ry: i * 2 });
    }
    for (let i = 0; i < 7; i++) {
      const a = i * 0.95 + k;
      rocks.push({ at: [x + Math.cos(a) * r * 1.02, -1.35, z + Math.sin(a) * r * 0.85], s: 0.9 + hash(i * 5 + k) * 1.6, ry: i });
    }
  });
  scene.add(scatter(palm(1), palms), scatter(rock(2, 0x9a8a80, 0xb8a890), rocks));
  const f = fort();
  f.position.set(18.5, 0.1, -16.5);
  f.scale.setScalar(0.9);
  scene.add(f);

  return (t) => {
    // Decks stay put for the game; only the trimmings ride the swell.
    floats.forEach((b, i) => {
      b.position.y = -0.85 + Math.sin(t * 1.8 + i * 0.8) * 0.08;
      b.rotation.z = Math.sin(t * 1.3 + i) * 0.2;
    });
    };
}

/** Striped parade balloon moored to a sandbag, one of the five each crew protects. */
export function targetBalloon(color: number): THREE.Group {
  const g = new THREE.Group();
  g.add(
    cachedModel(`volley-balloon:${color}`, () => {
      const m = new Model();
      const env = new THREE.SphereGeometry(0.56, 72, 48);
      const p = env.getAttribute('position');
      for (let i = 0; i < p.count; i++) {
        const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)];
        const rib = 1 - 0.045 * (1 - Math.abs(Math.sin(Math.atan2(z, x) * 5))) ** 3;
        const taper = y < 0 ? 1 + (y / 0.56) * 0.16 : 1;
        p.setXYZ(i, x * rib * taper, y * 1.2, z * rib * taper);
      }
      env.computeVertexNormals();
      m.add(env, color, { at: [0, 2, 0], roughness: 0.16, glow: 0.12, paint: (c, x, y, z) => (toward(c, 0xfff4dc, Math.sin(Math.atan2(z, x) * 5) > 1e-3 ? 0.9 : 0), toward(c, BRASS, Math.abs(y) < 0.06 ? 0.9 : 0)) });
      m.add(new THREE.ConeGeometry(0.1, 0.16, 14), color, { at: [0, 1.28, 0] });
      m.add(tube([[0, 1.25, 0], [0.05, 0.9, 0.02], [-0.03, 0.55, 0], [0, 0.25, 0]], 0.018, 24, 6), 0xf0dcb0, { finish: 'fabric' });
      m.add(lathe([[0, 0], [0.2, 0], [0.24, 0.12], [0.14, 0.24], [0.08, 0.3], [0, 0.3]], 20), 0xc89a5c, { finish: 'fabric' });
      return m;
    }),
  );
  return g;
}

/** Shoulder cannon in bronze with a band in the player's color. */
export function handCannon(color: number): THREE.Mesh {
  return cachedModel(`hand-cannon:${color}`, () => {
    const m = new Model();
    const g = lathe([[0, -0.46], [0.09, -0.44], [0.07, -0.38], [0.19, -0.33], [0.22, -0.15], [0.17, 0.1], [0.155, 0.34], [0.21, 0.38], [0.21, 0.46], [0.13, 0.46], [0.12, 0.1], [0, 0.1]], 40);
    m.add(g, 0xb9793a, { metalness: 0.7, roughness: 0.3, glow: 0.06 });
    m.add(band(0.1, 0.225, 0, 40), color, { at: [0, -0.02, 0], roughness: 0.35 });
    m.add(new THREE.CylinderGeometry(0.195, 0.21, 0.12, 40, 1), color, { at: [0, -0.02, 0], roughness: 0.35 });
    for (const y of [-0.3, 0.2, 0.42]) m.add(new THREE.TorusGeometry(y > 0.3 ? 0.2 : y > 0 ? 0.17 : 0.2, 0.028, 8, 36), 0xffd98a, { ...GOLD, at: [0, y, 0], rot: [Math.PI / 2, 0, 0] });
    return m;
  });
}

export function ironShot(): THREE.Mesh {
  return cachedModel('iron-shot', () => {
    const m = new Model().add(new THREE.SphereGeometry(0.3, 40, 28), 0x34303f, { finish: 'metal', roughness: 0.35 });
    m.add(new THREE.TorusGeometry(0.3, 0.025, 8, 48), 0xff7a2a, { glow: 1.4 });
    return m;
  });
}
