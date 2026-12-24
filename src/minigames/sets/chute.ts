import * as THREE from 'three';
import { cachedModel, Model } from '../../render/model';
import { block, blend, carve, ellipsoid, place } from '../../render/sculpt';
import { BRASS, bulbs, Crowd, cutout, glow, GOLD, hash, lathe, pine, rock, rolling, scatter, smooth, stage, STEEL, TAU, toward, tube, type Spot } from '../scenic';

/** Chilly Chute: an ice run winding down an alpine valley past chalets and crowds. */

const SNOW = 0xe9f1ff;
const SHADE = 0x9fb8e8;
const RED = 0xe0323c;
const BLUE = 0x1f62d0;

/** What the set needs to know about the track. */
export interface Track {
  readonly length: number;
  headingAt(s: number): number;
  curveAt(s: number): number;
  /** World point `off` to the left of the centerline, `up` above the ice. */
  point(s: number, off?: number, up?: number, out?: THREE.Vector3): THREE.Vector3;
}

/** Sweeps a cross-section of [offset, height] points along the track. */
function sweep(track: Track, profile: [number, number][], step = 1, from = 0, to = track.length): THREE.BufferGeometry {
  const pos: number[] = [];
  const idx: number[] = [];
  const v = new THREE.Vector3();
  const w = profile.length;
  let n = 0;
  for (let s = from; s <= to; s += step, n++) {
    for (const [off, up] of profile) {
      track.point(s, off, up, v);
      pos.push(v.x, v.y, v.z);
    }
    if (!n) continue;
    for (let j = 0; j < w - 1; j++) {
      const a = (n - 1) * w + j;
      idx.push(a, a + 1, a + w, a + 1, a + w + 1, a + w);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  // Every surface here faces up or inward, whichever way its profile runs.
  const nor = g.getAttribute('normal');
  let up = 0;
  for (let i = 0; i < nor.count; i++) up += nor.getY(i);
  if (up < 0) {
    for (let i = 0; i < idx.length; i += 3) [idx[i], idx[i + 1]] = [idx[i + 1], idx[i]];
    g.setIndex(idx);
    g.computeVertexNormals();
  }
  return g;
}

/** Splits spots into areas, so that those out of view aren't drawn. */
function areas(spots: Spot[], size = 42): Spot[][] {
  const by = new Map<string, Spot[]>();
  for (const s of spots) {
    const k = `${Math.floor(s.at[0] / size)},${Math.floor(s.at[2] / size)}`;
    by.set(k, [...(by.get(k) ?? []), s]);
  }
  return [...by.values()];
}

/** Height of the valley floor: hugs the track, then climbs into hills. */
function groundFn(track: Track): (x: number, z: number) => { y: number; d: number } {
  const pts: THREE.Vector3[] = [];
  for (let s = -14; s < track.length + 1; s += 2.5) pts.push(track.point(s));
  return (x, z) => {
    let best = Infinity;
    let sum = 0;
    let wsum = 0;
    for (const p of pts) {
      const d2 = (p.x - x) ** 2 + (p.z - z) ** 2;
      if (d2 < best) best = d2;
      const w = 1 / (d2 + 2) ** 3;
      sum += p.y * w;
      wsum += w;
    }
    const d = Math.sqrt(best);
    const hills = smooth(d, 9, 46) * (4 + rolling(x * 0.045, z * 0.045, 3) * 17) + smooth(d, 40, 100) * rolling(x * 0.03, z * 0.03, 8) * 22;
    const bumps = smooth(d, 4, 8) * (rolling(x * 0.22, z * 0.22) - 0.55) * 1.1;
    return { y: sum / wsum - 0.55 - smooth(d, 4, 7) * 0.35 + hills + bumps, d };
  };
}

function chalet(kind: number): THREE.Mesh {
  return cachedModel(`chute-chalet:${kind}`, () => {
    const m = new Model();
    const wood = [0x9a5a32, 0x7a4226, 0xb8733c][kind];
    m.add(new THREE.BoxGeometry(4.4, 1.6, 3.8), 0xb8b0bc, { at: [0, 0.4, 0], finish: 'stone' });
    for (let i = 0; i < 6; i++) m.add(new THREE.BoxGeometry(4.5, 0.32, 3.9), i % 2 ? wood : new THREE.Color(wood).multiplyScalar(0.82).getHex(), { at: [0, 1.36 + i * 0.32, 0], finish: 'wood', grain: 'x' });
    m.add(cutout([[-2.2, 0], [2.2, 0], [0, 1.9]], 3.8, 0.02), wood, { at: [0, 3.1, 0], finish: 'wood' });
    const slope = Math.atan2(1.9, 2.2);
    for (const s of [-1, 1]) {
      m.add(new THREE.BoxGeometry(3.7, 0.16, 4.9), 0x5a3422, { at: [s * 1.38, 3.92, 0], rot: [0, 0, -s * slope], finish: 'wood' });
      // A thick, slumping blanket of snow on each slope.
      m.sculpt(place(blend(0.12, block([0, 0.18, 0], [1.72, 0.14, 2.42], 0.13), ellipsoid([1.4 * s, 0.13, 0.9], [0.4, 0.18, 1.1]), ellipsoid([1.4 * s, 0.13, -1], [0.38, 0.2, 0.9])), [s * 1.38, 4.0, 0], [0, 0, -s * slope]), SNOW, { cell: 0.17, min: [s > 0 ? -0.6 : -3.4, 2.4, -2.9], max: [s > 0 ? 3.4 : 0.6, 5.8, 2.9] });
      for (let i = 0; i < 9; i++) {
        const h = 0.2 + hash(i + s) * 0.35;
        m.add(new THREE.ConeGeometry(0.05, h, 7), 0xbfe4ff, { at: [s * 2.72, 2.66 - h / 2, -2 + i * 0.5], rot: [Math.PI, 0, 0], roughness: 0.08 });
      }
    }
    for (const x of [-1.3, 0, 1.3]) {
      m.add(new THREE.BoxGeometry(0.75, 0.8, 0.08), 0xffb850, { at: [x, 2.1, 1.96], glow: 1.7 });
      for (const [w, h] of [[0.75, 0.06], [0.06, 0.8]]) m.add(new THREE.BoxGeometry(w, h, 0.1), 0xfff0dc, { at: [x, 2.1, 1.99] });
      for (const s of [-1, 1]) m.add(new THREE.BoxGeometry(0.2, 0.9, 0.08), [RED, 0x2f8a5a, BLUE][kind], { at: [x + s * 0.5, 2.1, 1.99], finish: 'wood' });
    }
    m.add(new THREE.CylinderGeometry(0.36, 0.36, 0.1, 28), 0xffb850, { at: [0, 3.95, 1.92], rot: [Math.PI / 2, 0, 0], glow: 1.7 });
    m.add(new THREE.BoxGeometry(4.9, 0.12, 0.9), wood, { at: [0, 1.25, 2.3], finish: 'wood', grain: 'x' });
    for (let i = 0; i < 13; i++) m.add(new THREE.BoxGeometry(0.08, 0.5, 0.08), 0xe8c898, { at: [-2.35 + i * 0.39, 1.5, 2.7], finish: 'wood' });
    m.add(new THREE.BoxGeometry(4.9, 0.09, 0.12), 0xe8c898, { at: [0, 1.76, 2.7], finish: 'wood', grain: 'x' });
    m.add(new THREE.BoxGeometry(0.6, 1.6, 0.6), 0xb8b0bc, { at: [-1.1, 5, -0.7], finish: 'stone' });
    m.add(new THREE.SphereGeometry(0.42, 18, 10, 0, TAU, 0, Math.PI / 2), SNOW, { at: [-1.1, 5.78, -0.7], scale: [1, 0.5, 1] });
    return m;
  });
}

function peak(kind: number): THREE.Mesh {
  return cachedModel(`chute-peak:${kind}`, () => {
    const g = new THREE.ConeGeometry(1, 1, 72, 40, true);
    const p = g.getAttribute('position');
    for (let i = 0; i < p.count; i++) {
      const [x, y, z] = [p.getX(i), p.getY(i) + 0.5, p.getZ(i)];
      const a = Math.atan2(z, x);
      const ridge = Math.abs(Math.sin(a * 2.5 + kind)) * 0.3 + Math.abs(Math.sin(a * 6 + kind * 2 + y * 3)) * 0.16;
      const k = 0.72 + ridge * (1 - y * 0.3) + rolling(x * 7 + 20, y * 9 + z * 7, kind) * 0.16;
      p.setXYZ(i, x * k, y ** 1.12 + (rolling(x * 9, z * 9, kind + 4) - 0.5) * 0.07 * (1 - y), z * k);
    }
    g.computeVertexNormals();
    const nor = g.getAttribute('normal');
    // Snow lies where the slope allows; bare rock shows on the steep faces.
    const steep = new Map<string, number>();
    for (let i = 0; i < p.count; i++) steep.set(`${p.getX(i).toFixed(4)},${p.getY(i).toFixed(4)},${p.getZ(i).toFixed(4)}`, nor.getY(i));
    return new Model().add(g, 0x5a6a9a, {
      roughness: 0.9,
      paint: (c, x, y, z) => {
        const up = steep.get(`${x.toFixed(4)},${y.toFixed(4)},${z.toFixed(4)}`) ?? 0.5;
        toward(c, SNOW, smooth(y * 0.75 + up * 0.8 + rolling(x * 14, y * 10 + z * 14) * 0.25, 0.72, 0.98));
        toward(c, 0x7c94cc, (1 - y) * 0.35);
      },
    });
  });
}

function arch(width: number, color: number, finish: boolean): THREE.Mesh {
  return cachedModel(`chute-arch:${finish}`, () => {
    const m = new Model();
    for (const s of [-1, 1]) {
      const x = s * (width + 0.75);
      m.sculpt(blend(0.18, ellipsoid([x, 0.05, 0], [0.85, 0.5, 0.75])), SNOW, { cell: 0.1, min: [x - 1, -0.6, -0.9], max: [x + 1, 0.7, 0.9] });
      m.add(new THREE.CylinderGeometry(0.2, 0.26, 8.4, 24), color, { at: [x, 4.2, 0], roughness: 0.3, paint: (c, px, y, pz) => toward(c, 0xffffff, Math.sin(y * 3 + Math.atan2(pz, px)) > 0 ? 0.95 : 0) });
      m.add(new THREE.SphereGeometry(0.28, 24, 16), BRASS, { ...GOLD, at: [x, 8.65, 0] });
    }
    m.add(new THREE.BoxGeometry(width * 2 + 1.4, 0.66, 0.2), color, { at: [0, 8, 0], roughness: 0.35 });
    for (const y of [7.65, 8.35]) m.add(new THREE.CylinderGeometry(0.05, 0.05, width * 2 + 1.5, 10), 0xffffff, { at: [0, y, 0], rot: [0, 0, Math.PI / 2], ...STEEL });
    const n = 14;
    for (let i = 0; i < n; i++) {
      const x = -width - 0.35 + (i + 0.5) * ((width * 2 + 0.7) / n);
      if (finish) for (let k = 0; k < 2; k++) m.add(new THREE.BoxGeometry((width * 2 + 0.7) / n, 0.26, 0.22), (i + k) % 2 ? 0xffffff : 0x1a1a2a, { at: [x, 7.87 + k * 0.26, 0.01] });
      else m.add(cutout([[-0.14, 0.2], [0.06, 0], [-0.14, -0.2], [0.02, -0.2], [0.22, 0], [0.02, 0.2]], 0.24, 0.01), 0xffffff, { at: [x, 8, 0], glow: 0.5 });
    }
    bulbs(m, [-width - 0.7, 7.6, 0.14], [width + 0.7, 7.6, 0.14], 0.16, 22, finish ? [0xffd27a, 0xff6a6a] : [0x8ae8ff, 0xffffff], 0.06);
    return m;
  });
}

function pylon(): THREE.Mesh {
  return cachedModel('chute-pylon', () => {
    const m = new Model();
    m.add(new THREE.CylinderGeometry(0.16, 0.3, 11, 14), 0x5a6a88, { at: [0, 5.5, 0], ...STEEL });
    m.add(new THREE.BoxGeometry(4.6, 0.26, 0.3), RED, { at: [0, 10.9, 0], roughness: 0.35 });
    for (const x of [-2.1, 2.1]) for (const z of [-0.35, 0, 0.35]) m.add(new THREE.CylinderGeometry(0.15, 0.15, 0.1, 18), 0x2a2e40, { at: [x, 10.7, z], rot: [0, 0, Math.PI / 2], ...STEEL });
    return m.add(new THREE.SphereGeometry(0.6, 20, 12), SNOW, { at: [0, 0, 0], scale: [1.4, 0.6, 1.4] });
  });
}

function gondola(color: number): THREE.Mesh {
  return cachedModel(`chute-gondola:${color}`, () => {
    const m = new Model();
    m.add(lathe([[0, -2.5], [0.55, -2.45], [0.72, -2.2], [0.75, -1.5], [0.68, -1.1], [0.4, -0.9], [0, -0.88]], 32), color, { roughness: 0.25, paint: (c, _x, y) => (toward(c, 0x16233e, y > -1.95 && y < -1.3 ? 0.9 : 0), toward(c, 0xffffff, y < -2.3 ? 0.8 : 0)) });
    m.add(tube([[0, -0.9, 0], [0, -0.5, 0.12], [0, 0, 0]], 0.045, 12, 8), 0x2a2e40, STEEL);
    return m.add(new THREE.SphereGeometry(0.42, 18, 10, 0, TAU, 0, Math.PI / 2), SNOW, { at: [0, -0.95, 0], scale: [1, 0.35, 1] });
  });
}

/** Falling snow in a box that travels with the camera. */
function snowfall(camera: THREE.Camera): THREE.Points {
  const n = 900;
  const pos = new Float32Array(n * 3).map(() => Math.random() * 40);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const mat = new THREE.ShaderMaterial({
    uniforms: { time: { value: 0 }, eye: { value: new THREE.Vector3() }, scale: { value: 1 } },
    vertexShader: /* glsl */ `
      uniform float time; uniform vec3 eye; uniform float scale; varying float vA;
      void main() {
        vec3 p = position + vec3(sin(time * 0.7 + position.y) * 0.8 + time * 0.6, -time * 2.2, cos(time * 0.5 + position.x) * 0.8);
        p = mod(p - eye, 40.0) - 20.0;
        vA = smoothstep(20.0, 12.0, length(p)) * smoothstep(1.0, 3.0, length(p));
        vec4 v = viewMatrix * vec4(p + eye, 1.0);
        gl_Position = projectionMatrix * v;
        gl_PointSize = scale * (0.05 + fract(position.x * 7.0) * 0.05) / -v.z;
      }`,
    fragmentShader: 'varying float vA; void main() { float d = length(gl_PointCoord - 0.5); gl_FragColor = vec4(vec3(1.0), smoothstep(0.5, 0.15, d) * vA * 0.85); }',
    transparent: true,
    depthWrite: false,
  });
  const p = new THREE.Points(geo, mat);
  p.frustumCulled = false;
  const size = new THREE.Vector2();
  p.onBeforeRender = (r) => {
    mat.uniforms.time.value = (performance.now() / 1000) % 3600;
    (mat.uniforms.eye.value as THREE.Vector3).copy(camera.position);
    mat.uniforms.scale.value = r.getDrawingBufferSize(size).y * 1.37;
  };
  return p;
}

export interface Valley {
  sky: THREE.Object3D;
  sun: THREE.DirectionalLight;
  /** `at` is how far down the track the race has got. */
  update(t: number, at: number): void;
}

export function buildValley(scene: THREE.Scene, camera: THREE.Camera, track: Track, edge: number, finish: number): Valley {
  const sun = stage(scene, { sky: [0x2468cc, 0xffe4d4], clouds: 1, sun: [9, 11, 5], sunColor: 0xffe0bc, sunPower: 2.7, fill: [0xbcd4ff, 0xc8b8e8, 0.55], fog: [0xd4def6, 80, 620], shadow: 30 });
  const sky = scene.getObjectByName('sky')!;
  const L = track.length;

  // The ice: a shallow trough either side of a padded divider.
  scene.add(
    cachedModel('chute-ice', () => {
      const m = new Model();
      const half: [number, number][] = Array.from({ length: 17 }, (_, i) => {
        const x = 0.22 + (i / 16) * (edge - 0.22);
        const near = Math.min(x - 0.22, edge - x);
        return [x, 0.16 * (1 - smooth(near, 0, 0.34)) ** 2];
      });
      for (const s of [-1, 1]) {
        const prof = half.map(([x, y]): [number, number] => [x * s, y]);
        const g = sweep(track, prof, 0.5);
        const w = prof.length;
        // Vertices run across then along, so the index gives both back for painting.
        const at = new Map<string, number>();
        const p = g.getAttribute('position');
        for (let i = 0; i < p.count; i++) at.set(`${p.getX(i)},${p.getZ(i)}`, i);
        m.add(g, 0x8fd4f4, {
          roughness: 0.1,
          paint: (c, x, _y, z) => {
            const i = at.get(`${x},${z}`) ?? 0;
            const [across, along] = [i % w, Math.floor(i / w) * 0.5];
            const o = across / (w - 1);
            toward(c, 0x3f9fdc, rolling(o * 5, along * 0.35, 2) * 0.55);
            // Grooves worn by a day of racing.
            const groove = Math.abs(o - 0.5 - Math.sin(along * 0.11) * 0.16);
            toward(c, 0xf2fbff, smooth(Math.abs(groove - 0.12), 0.05, 0) * 0.55 + (rolling(o * 30, along * 0.7, 5) > 0.75 ? 0.3 : 0));
            toward(c, 0xffffff, (1 - smooth(Math.min(o, 1 - o), 0, 0.12)) * 0.7);
          },
        });
        // Outer wall: blue ice under a fat lip of snow.
        const wall: [number, number][] = [[edge, 0.14], [edge + 0.02, 0.45], [edge + 0.03, 0.8]];
        m.add(sweep(track, wall.map(([x, y]): [number, number] => [x * s, y])), 0x4fb0ea, { roughness: 0.12 });
        const lip: [number, number][] = [[edge + 0.03, 0.78], [edge - 0.03, 0.88], [edge + 0.06, 1.02], [edge + 0.32, 1.08], [edge + 0.68, 0.98], [edge + 0.98, 0.62], [edge + 1.4, 0.15], [edge + 2.6, -0.7]];
        m.add(sweep(track, lip.map(([x, y]): [number, number] => [x * s, y])), SNOW, { finish: 'plaster', paint: (c, x, _y, z) => toward(c, SHADE, rolling(x * 1.2, z * 1.2) * 0.35) });
      }
      // Divider: bolsters in racing colors, a glowing tube along the top.
      const pad: [number, number][] = [[-0.22, 0.02], [-0.23, 0.36], [-0.15, 0.5], [0.15, 0.5], [0.23, 0.36], [0.22, 0.02]];
      for (let s = 0, i = 0; s < L - 2; s += 2, i++) m.add(sweep(track, pad, 1, s, Math.min(L, s + 2)), i % 2 ? 0xf6f8ff : RED, { roughness: 0.4 });
      m.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(Array.from({ length: Math.floor(L / 2) }, (_, i) => track.point(i * 2, 0, 0.55))), Math.floor(L), 0.045, 6), 0x5fe8ff, { glow: 2.2 });
      return m;
    }),
  );

  // Marker lamps along both lips.
  const lampSpots: Spot[] = [];
  const v = new THREE.Vector3();
  for (let s = 2, i = 0; s < L; s += 4, i++) for (const side of [-1, 1]) {
    track.point(s, side * (edge + 0.34), 1.05, v);
    lampSpots.push({ at: [v.x, v.y, v.z], tint: side > 0 ? 0xffb45a : 0x6ae0ff });
  }
  const marker = cachedModel('chute-marker', () => new Model().add(new THREE.CylinderGeometry(0.035, 0.045, 0.34, 8), 0xffffff, { at: [0, 0.14, 0] }).add(new THREE.SphereGeometry(0.08, 10, 7), 0xffffff, { at: [0, 0.36, 0], glow: 2.4 }));
  for (const a of areas(lampSpots)) scene.add(scatter(marker, a, false));

  // Terrain, its height measured from the track itself.
  const ground = groundFn(track);
  const box = new THREE.Box3();
  for (let s = 0; s <= L; s += 5) box.expandByPoint(track.point(s, 0, 0, v));
  const [cx, cz] = [(box.min.x + box.max.x) / 2, (box.min.z + box.max.z) / 2];
  const [w, d] = [box.max.x - box.min.x + 190, box.max.z - box.min.z + 170];
  scene.add(
    cachedModel('chute-land', () => {
      const nx = 170;
      const nz = Math.round((nx * d) / w);
      const g = new THREE.PlaneGeometry(w, d, nx, nz);
      g.rotateX(-Math.PI / 2);
      g.translate(cx, 0, cz);
      const p = g.getAttribute('position');
      for (let i = 0; i < p.count; i++) p.setY(i, ground(p.getX(i), p.getZ(i)).y);
      g.computeVertexNormals();
      return new Model().add(g, SNOW, { finish: 'plaster', paint: (c, x, _y, z) => (toward(c, SHADE, rolling(x * 0.13, z * 0.13, 6) * 0.45), toward(c, 0xfff0e4, rolling(x * 0.05, z * 0.05, 9) * 0.35)) });
    }),
  );

  const trees: Spot[][] = [[], [], [], [], [], []];
  const boulders: Spot[] = [];
  for (let i = 0; i < 1500; i++) {
    const x = cx + (hash(i * 1.31) - 0.5) * (w - 24);
    const z = cz + (hash(i * 2.77) - 0.5) * (d - 24);
    const g = ground(x, z);
    if (g.d < 7 || g.d > 78) continue;
    // Woods come in stands, with open snow between.
    if (rolling(x * 0.06, z * 0.06, 12) < 0.42 && hash(i * 4.1) > 0.25) continue;
    if (hash(i * 9.7) < 0.09) boulders.push({ at: [x, g.y - 0.3, z], s: 1.2 + hash(i * 3) * 2.6, ry: i });
    else trees[(i % 3) + (g.d > 21 ? 3 : 0)].push({ at: [x, g.y - 0.15, z], s: 1.05 + hash(i * 5) * 1.25, ry: i });
  }
  trees.forEach((t, k) => {
    for (const a of areas(t)) scene.add(scatter(pine(k % 3, true, [0x1f6a5a, 0x2a7a58, 0x1a5a62][k % 3], k > 2), a));
  });
  for (const a of areas(boulders)) scene.add(scatter(rock(7, 0x7a84a8, SNOW), a));
  // A deep drift closes off the end of the run.
  const drift = cachedModel('chute-drift', () => {
    const m = new Model();
    for (const [x, z, k] of [[0, 1, 1], [-4, 0.4, 0.8], [4.2, 0.6, 0.85], [-7, 2, 0.7], [7.4, 2.2, 0.7]]) m.add(new THREE.SphereGeometry(1, 40, 24), SNOW, { at: [x, 0, z], scale: [3.6 * k, 2.5 * k, 2.6], finish: 'plaster' });
    return m;
  });
  drift.position.copy(track.point(L));
  drift.rotation.y = -track.headingAt(L);
  scene.add(drift);

  const peaks: Spot[][] = [[], []];
  for (let i = 0; i < 22; i++) {
    const a = (i / 22) * TAU;
    const r = 0.5 * Math.hypot(w, d) * (0.92 + hash(i) * 0.35);
    const h = 70 + hash(i * 3) * 75;
    peaks[i % 2].push({ at: [cx + Math.cos(a) * r, -62, cz + Math.sin(a) * r], s: [h * 0.95, h * 1.25, h * 0.95], ry: i * 1.3 });
  }
  peaks.forEach((s, k) => scene.add(scatter(peak(k), s, false)));

  /** Stands something beside the track, turned to face it. */
  const beside = (s: number, off: number, sink = 0.15): { at: [number, number, number]; ry: number } => {
    track.point(s, off, 0, v);
    const h = track.headingAt(s);
    // The track's left is (-cos h, -sin h); look back along it.
    const k = Math.sign(off);
    return { at: [v.x, ground(v.x, v.z).y - sink, v.z], ry: Math.atan2(Math.cos(h) * k, Math.sin(h) * k) };
  };
  const chalets: Spot[][] = [[], [], []];
  [[14, 13], [32, -14], [78, 14], [122, -13.5], [160, 14], [204, -14], [246, 13.5], [290, -14], [334, 14], [finish - 14, -14], [finish + 12, 14], [finish + 26, -13]].forEach(([s, off], i) => chalets[i % 3].push({ ...beside(s, off, 0.5), s: 1.05 }));
  chalets.forEach((c, k) => c.forEach((spot) => scene.add(scatter(chalet(k), [spot]))));
  for (const c of chalets.flat()) {
    const g = glow(0xffa850, 7, 0.28);
    g.position.set(c.at[0] + Math.sin(c.ry!) * 2.6, c.at[1] + 2.4, c.at[2] + Math.cos(c.ry!) * 2.6);
    scene.add(g);
  }

  // Crowds at the start, the big bends and the finish, behind padded fences.
  const crowds: { crowd: Crowd; from: number; to: number }[] = [];
  const fences: Spot[] = [];
  for (const [from, to, side] of [[4, 22, 1], [4, 22, -1], [48, 64, -1], [96, 116, 1], [150, 168, -1], [222, 240, 1], [300, 316, -1], [finish - 24, finish + 16, 1], [finish - 24, finish + 16, -1]]) {
    const fans: Spot[] = [];
    for (let s = from; s < to; s += 0.95) for (let row = 0; row < 2; row++) {
      const b = beside(s + hash(s * 3 + row) * 0.6, side * (edge + 3.7 + row * 1.15 + hash(s + row) * 0.3), 0);
      fans.push({ ...b, s: 1.2 + hash(s * 7) * 0.25 });
    }
    for (let s = from; s < to; s += 2) fences.push({ ...beside(s + 1, side * (edge + 2.9), 0.1), tint: Math.round(s / 2) % 2 ? 0xffffff : side > 0 ? 0xff9a4a : 0x5aa8ff });
    crowds.push({ crowd: new Crowd(fans, true, true), from, to });
  }
  const fence = cachedModel('chute-fence', () => {
    const m = new Model().add(new THREE.BoxGeometry(1.94, 0.62, 0.14), 0xffffff, { at: [0, 0.6, 0], finish: 'fabric' });
    for (const x of [-0.95, 0.95]) m.add(new THREE.CylinderGeometry(0.05, 0.05, 1.1, 10), 0xffffff, { at: [x, 0.5, -0.04] });
    return m;
  });
  scene.add(...crowds.map((c) => c.crowd.group), scatter(fence, fences));

  for (const [s, color, end] of [[20, BLUE, false], [finish, RED, true]] as const) {
    const a = arch(edge, color, end);
    a.position.copy(track.point(s));
    a.rotation.y = -track.headingAt(s);
    scene.add(a);
  }
  // Checkered ice under the finish arch.
  scene.add(
    cachedModel('chute-line', () => {
      const m = new Model();
      for (let r = 0; r < 3; r++) for (let i = 0; i < 16; i++) {
        const o = -edge + 0.1 + i * ((edge * 2 - 0.2) / 16);
        if (Math.abs(o + 0.2) < 0.25) continue;
        m.add(sweep(track, [[o, 0.05], [o + (edge * 2 - 0.2) / 16, 0.05]], 0.4, finish + r * 0.4, finish + r * 0.4 + 0.41), (r + i) % 2 ? 0x14141f : 0xffffff, { roughness: 0.2 });
      }
      return m;
    }),
  );

  // Pennant poles every 40 m, taller chevron boards on the outside of each bend.
  const flags: Spot[][] = [[], []];
  for (let s = 40; s < finish; s += 40) for (const [k, side] of [[0, 1], [1, -1]]) flags[k].push(beside(s, side * (edge + 1.9), -0.2));
  flags.forEach((f, k) =>
    scene.add(
      scatter(
        cachedModel(`chute-flag:${k}`, () => new Model().add(new THREE.CylinderGeometry(0.045, 0.06, 2.8, 10), 0xffffff, { at: [0, 1.2, 0] }).add(cutout([[0, 0], [1.05, -0.3], [0, -0.66]], 0.04, 0.015), k ? BLUE : RED, { at: [0.03, 2.55, 0], finish: 'fabric' }).add(new THREE.SphereGeometry(0.1, 14, 10), BRASS, { ...GOLD, at: [0, 2.65, 0] })),
        f,
      ),
    ),
  );
  const boards: Spot[][] = [[], []];
  for (let s = 12; s < finish - 10; s += 3.2) {
    const k = track.curveAt(s);
    if (Math.abs(k) < 0.035) continue;
    // Positive curvature bends left, so the outside is on the right.
    const b = beside(s, -Math.sign(k) * (edge + 1.75), -0.25);
    boards[k > 0 ? 0 : 1].push(b);
  }
  boards.forEach((b, k) => {
    if (b.length) scene.add(scatter(cachedModel(`chute-board:${k}`, () => {
      const m = new Model().add(new THREE.BoxGeometry(1.3, 0.95, 0.1), 0x1a2140, { at: [0, 1.05, 0], roughness: 0.4 });
      for (const x of [-0.5, 0.5]) m.add(new THREE.CylinderGeometry(0.05, 0.05, 1.1, 8), 0xffffff, { at: [x, 0.35, -0.03] });
      const f = k ? 1 : -1;
      m.add(cutout(([[-0.24, 0.32], [0.08, 0], [-0.24, -0.32], [0, -0.32], [0.32, 0], [0, 0.32]] as [number, number][]).map(([x, y]) => [x * f, y]), 0.06, 0.01), 0xffc02e, { at: [0, 1.05, 0.05], glow: 1.1 });
      return m;
    }), b));
  });

  // Cable cars cross the valley overhead.
  const cars: { m: THREE.Mesh; a: THREE.Vector3; b: THREE.Vector3; off: number }[] = [];
  for (const [i, s] of [70, 190, 310].entries()) {
    const [p, q] = [track.point(s, 26), track.point(s + 14, -26)];
    for (const e of [p, q]) e.y = ground(e.x, e.z).y;
    const turn = Math.atan2(q.x - p.x, q.z - p.z);
    for (const e of [p, q]) {
      const t = pylon();
      t.position.copy(e);
      t.rotation.y = turn;
      scene.add(t);
    }
    const side = new THREE.Vector3(Math.cos(turn), 0, -Math.sin(turn)).multiplyScalar(2.1);
    for (const k of [-1, 1]) {
      const a = p.clone().addScaledVector(side, k).setY(p.y + 10.85);
      const b = q.clone().addScaledVector(side, k).setY(q.y + 10.85);
      scene.add(cachedModel(`chute-cable:${i}:${k}`, () => new Model().add(tube([[a.x, a.y, a.z], [(a.x + b.x) / 2, (a.y + b.y) / 2 - 0.6, (a.z + b.z) / 2], [b.x, b.y, b.z]], 0.045, 24, 6), 0x2a2e40, STEEL)));
      for (let c = 0; c < 2; c++) {
        const m = gondola([RED, 0xffb020, BLUE][(i + c) % 3]);
        scene.add(m);
        cars.push({ m, a: k > 0 ? a : b, b: k > 0 ? b : a, off: c * 0.5 + i * 0.2 });
      }
    }
  }
  scene.add(snowfall(camera));

  return {
    sky,
    sun,
    update(t, at) {
      for (const { crowd, from, to } of crowds) {
        // Specks further off than this, so not worth drawing. The trailing sled holds the camera back.
        crowd.group.visible = from < at + 80 && to > at - 90;
        if (crowd.group.visible) crowd.update(t, at > finish - 45 || at < 12 ? 0.7 : 0.45);
      }
      for (const c of cars) {
        const k = (t * 0.02 + c.off) % 1;
        c.m.position.lerpVectors(c.a, c.b, k);
        c.m.position.y -= 0.6 * 4 * k * (1 - k) * 0.9;
        c.m.rotation.z = Math.sin(t * 0.8 + c.off * 9) * 0.04;
      }
    },
  };
}

/** Two-seat bobsled, nose toward +z, runners on y = 0. */
export function bobsled(color: number): THREE.Mesh {
  return cachedModel(`bobsled:${color}`, () => {
    const m = new Model();
    const dark = new THREE.Color(color).multiplyScalar(0.3).getHex();
    const shell = blend(0.16, block([0, 0.34, -0.1], [0.47, 0.24, 1.02], 0.2), ellipsoid([0, 0.3, 0.95], [0.44, 0.24, 0.85]), ellipsoid([0, 0.5, 0.92], [0.3, 0.2, 0.42]));
    const cockpit = block([0, 0.62, -0.18], [0.36, 0.42, 0.93], 0.16);
    m.sculpt(carve(0.05, shell, cockpit), color, {
      cell: 0.034, min: [-0.6, 0, -1.25], max: [0.6, 0.85, 1.9], roughness: 0.14,
      paint: (c, x, y, z) => {
        toward(c, 0xffffff, Math.abs(x) < 0.13 && Math.abs(x) > 0.05 && z > 0.75 ? 0.95 : 0);
        toward(c, 0xffffff, Math.abs(y - 0.3 - z * 0.05) < 0.045 && Math.abs(x) > 0.3 ? 0.95 : 0);
        toward(c, 0x1a1828, y < 0.17 || (Math.abs(x) < 0.33 && z < 0.7 && y < 0.5) ? 0.85 : 0);
      },
    });
    // Padded rim, windscreen, push bars, bumpers and steel runners.
    m.add(tube([[0.38, 0.57, 0.6], [0.41, 0.58, -0.1], [0.38, 0.58, -0.95], [0, 0.58, -1.1], [-0.38, 0.58, -0.95], [-0.41, 0.58, -0.1], [-0.38, 0.57, 0.6]], 0.045, 90, 10), 0x1f1c2c, { roughness: 0.7 });
    m.add(new THREE.SphereGeometry(0.4, 36, 14, Math.PI * 1.1, Math.PI * 0.8, 0.5, 0.8), 0xbfeaff, { at: [0, 0.42, 0.5], rot: [0, Math.PI, 0], roughness: 0.05, glow: 0.2 });
    for (const s of [-1, 1]) {
      m.add(new THREE.CapsuleGeometry(0.035, 0.3, 6, 12), BRASS, { ...GOLD, at: [s * 0.52, 0.5, -0.75], rot: [Math.PI / 2, 0, 0] });
      m.add(tube([[s * 0.35, 0.09, -1.2], [s * 0.35, 0.035, -1.0], [s * 0.35, 0.035, 0.95], [s * 0.35, 0.09, 1.25], [s * 0.35, 0.22, 1.42]], 0.036, 60, 8), 0xe4ecfa, STEEL);
      for (const z of [-0.7, 0.75]) m.add(new THREE.BoxGeometry(0.06, 0.16, 0.2), dark, { at: [s * 0.35, 0.12, z], ...STEEL });
      m.add(new THREE.SphereGeometry(0.055, 14, 10), 0xfff0b0, { at: [s * 0.2, 0.42, 1.62], glow: 2.4 });
      m.add(new THREE.SphereGeometry(0.05, 14, 10), 0xff3a3a, { at: [s * 0.3, 0.42, -1.12], glow: 2.2 });
    }
    return m;
  });
}
