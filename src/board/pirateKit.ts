import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { cachedModel, Model, modelMesh } from '../render/model';
import { bevelBox, bevelCylinder } from '../render/refine';
import { finishCode, SurfaceMaterial, toon } from '../render/toon';

/*
 * Pirate Cove's modelling kit: parametric surfaces (hulls, sails, tiled
 * roofs), light bevelled stock, ropes, leaf clusters and plants that bend in
 * the wind. Every prop on the board is built from these plus `Model`.
 */

export const Wood = {
  light: 0xc98f55,
  mid: 0xa86f3f,
  warm: 0x8f552e,
  dark: 0x5c3520,
  hull: 0x74421f,
  ghost: 0x64607a,
  ghostLight: 0x86839c,
};
export const Paint = {
  crimson: 0xc22b36,
  teal: 0x12808a,
  mustard: 0xe0a020,
  navy: 0x233c70,
  cream: 0xf6e6c4,
  canvas: 0xf1e0bd,
  terracotta: 0xc4552f,
  lime: 0xeadfc6,
};
export const STONE = 0xcdb591;
export const STONE_DARK = 0x9c8468;
export const IRON = 0x34333f;
export const GOLD = 0xffbd3a;
export const ROPE = 0xc9a268;
export const LAMP = 0xffc05c;

export const wood = { finish: 'wood' } as const;
export const stone = { finish: 'stone' } as const;
export const cloth = { finish: 'fabric' } as const;
export const iron = { finish: 'metal', roughness: 0.48 } as const;
export const gold = { roughness: 0.22, metalness: 0.75, glow: 0.12 } as const;

export type P3 = readonly [number, number, number];

/** Repeatable 0..1 value for an integer pair: plank tints, tile chips. */
export function chance(a: number, b = 0): number {
  const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return s - Math.floor(s);
}

/** Paint function that shades each part of a model a little differently. */
export const tinted = (k: number) => (c: THREE.Color) => void c.multiplyScalar(k);

/** Sheet through f(u, v), u and v in 0..1. Seen from the side where u runs right and v runs up. */
export function surface(f: (u: number, v: number) => P3, nu: number, nv: number): THREE.BufferGeometry {
  const pos = new Float32Array((nu + 1) * (nv + 1) * 3);
  const uv = new Float32Array((nu + 1) * (nv + 1) * 2);
  const index: number[] = [];
  for (let j = 0; j <= nv; j++) {
    for (let i = 0; i <= nu; i++) {
      const k = j * (nu + 1) + i;
      pos.set(f(i / nu, j / nv), k * 3);
      uv.set([i / nu, j / nv], k * 2);
      if (i < nu && j < nv) index.push(k, k + 1, k + nu + 2, k, k + nu + 2, k + nu + 1);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

/** Bevelled box light enough to use by the hundred. */
export const bx = (w: number, h: number, d: number, r?: number) => bevelBox(w, h, d, r ?? Math.min(w, h, d) * 0.18, 1);
/** Small round bead for fruit, petals and studs, where the stock sphere's detail would be wasted. */
export const bead = (r: number) => new THREE.SphereGeometry(r, 6, 5);
/** Bevelled cylinder, likewise. */
export const cyl = (top: number, bottom: number, h: number, seg = 14) => bevelCylinder(top, bottom, h, seg, undefined, 1);

const UP = new THREE.Vector3(0, 1, 0);

/** Straight rod between two points, for spars, ropes and rails. */
export function rod(m: Model, a: P3, b: P3, r: number, color: number, o: { finish?: 'wood' | 'fabric' | 'metal' | 'plain'; seg?: number; r2?: number } = {}): void {
  const va = new THREE.Vector3(...a);
  const d = new THREE.Vector3(...b).sub(va);
  const len = d.length();
  const g = new THREE.CylinderGeometry(o.r2 ?? r, r, len, o.seg ?? 6, 1, true);
  const e = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, d.normalize()));
  const mid = va.addScaledVector(d, len / 2);
  m.add(g, color, { at: [mid.x, mid.y, mid.z], rot: [e.x, e.y, e.z], finish: o.finish ?? 'fabric' });
}

/** Slack rope between two points. */
export function slack(m: Model, a: P3, b: P3, sag: number, r = 0.02, color = ROPE, n = 8): void {
  const pts = Array.from({ length: n + 1 }, (_, i) => {
    const t = i / n;
    return new THREE.Vector3(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - Math.sin(t * Math.PI) * sag, a[2] + (b[2] - a[2]) * t);
  });
  m.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), n, r, 6), color, cloth);
}

/** Lantern: caged amber glass with an iron hood. Origin at the middle of the glass. */
export function lantern(m: Model, at: P3, s = 1, glass = LAMP): void {
  const [x, y, z] = at;
  m.add(new THREE.SphereGeometry(0.1 * s, 14, 10), glass, { at, scale: [1, 1.25, 1], glow: 1.9 });
  m.add(cyl(0.12 * s, 0.13 * s, 0.05 * s, 12), IRON, { ...iron, at: [x, y - 0.14 * s, z] });
  m.add(cyl(0.03 * s, 0.16 * s, 0.11 * s, 12), IRON, { ...iron, at: [x, y + 0.17 * s, z] });
  m.add(new THREE.TorusGeometry(0.045 * s, 0.012 * s, 4, 12), IRON, { ...iron, at: [x, y + 0.26 * s, z] });
  for (let i = 0; i < 4; i++) {
    const a = i * 1.571 + 0.785;
    rod(m, [x + Math.cos(a) * 0.12 * s, y - 0.13 * s, z + Math.sin(a) * 0.12 * s], [x + Math.cos(a) * 0.12 * s, y + 0.14 * s, z + Math.sin(a) * 0.12 * s], 0.01 * s, IRON, { finish: 'metal' });
  }
}

/** Wooden wall, deck or door made of separate boards. Lies in XY, facing +z. */
export function boards(m: Model, at: P3, w: number, h: number, color: number, o: { n?: number; depth?: number; rot?: P3; across?: boolean } = {}): void {
  const n = o.n ?? Math.max(2, Math.round((o.across ? h : w) / 0.18));
  const e = new THREE.Euler(...(o.rot ?? [0, 0, 0]));
  const v = new THREE.Vector3();
  for (let i = 0; i < n; i++) {
    const k = (i + 0.5) / n - 0.5;
    v.set(o.across ? 0 : k * w, o.across ? k * h : 0, 0).applyEuler(e);
    const g = o.across ? bx(w, (h / n) * 0.96, o.depth ?? 0.06, 0.012) : bx((w / n) * 0.96, h, o.depth ?? 0.06, 0.012);
    m.add(g, color, { ...wood, grain: o.across ? 'x' : 'y', at: [at[0] + v.x, at[1] + v.y, at[2] + v.z], rot: o.rot, paint: tinted(0.86 + chance(i, w * 7 + h) * 0.28) });
  }
}

// ------------------------------------------------------------------ foliage

export interface Blob {
  at: P3;
  r: number;
  /** Squash in y. */
  flat?: number;
}

/**
 * Leafy mass: dark cores wrapped in hundreds of little folded leaves whose
 * normals follow the blob, so the clump shades as one soft shape with a
 * ragged, natural outline.
 */
export function leafCluster(m: Model, blobs: Blob[], leaf: number, perM2: number, low: number, high: number): void {
  const pos: number[] = [];
  const nor: number[] = [];
  const n = new THREE.Vector3();
  const t = new THREE.Vector3();
  const b = new THREE.Vector3();
  const p = new THREE.Vector3();
  let minY = Infinity;
  let maxY = -Infinity;
  for (const bl of blobs) {
    minY = Math.min(minY, bl.at[1] - bl.r * (bl.flat ?? 1));
    maxY = Math.max(maxY, bl.at[1] + bl.r * (bl.flat ?? 1));
  }
  const inside = (q: THREE.Vector3, skip: Blob) => blobs.some((o) => o !== skip && Math.hypot(q.x - o.at[0], (q.y - o.at[1]) / (o.flat ?? 1), q.z - o.at[2]) < o.r * 0.88);
  blobs.forEach((bl, bi) => {
    const f = bl.flat ?? 1;
    m.add(new THREE.IcosahedronGeometry(bl.r * 0.86, 2), low, { at: bl.at, scale: [1, f, 1], finish: 'foliage', paint: tinted(0.62) });
    const count = Math.round(4 * Math.PI * bl.r * bl.r * perM2);
    for (let i = 0; i < count; i++) {
      const y = 1 - (2 * (i + 0.5)) / count;
      if (y < -0.75) continue;
      const a = i * 2.39996 + bi;
      const r = Math.sqrt(1 - y * y);
      n.set(Math.cos(a) * r, y, Math.sin(a) * r);
      const out = bl.r * (0.86 + chance(i, bi) * 0.16);
      p.set(bl.at[0] + n.x * out, bl.at[1] + n.y * out * f, bl.at[2] + n.z * out);
      if (inside(p, bl)) continue;
      // Leaves hang outward and down, each twisted its own way.
      t.set(-n.z, 0, n.x).normalize().applyAxisAngle(n, chance(i, bi + 9) * 6.28);
      b.crossVectors(n, t).multiplyScalar(0.75).addScaledVector(n, 0.45).normalize();
      t.crossVectors(b, n).normalize();
      const s = leaf * (0.75 + chance(i, bi + 5) * 0.5);
      const at = (u: number, v: number, w: number) => pos.push(p.x + t.x * u * s + b.x * v * s + n.x * w * s, p.y + t.y * u * s + b.y * v * s + n.y * w * s, p.z + t.z * u * s + b.z * v * s + n.z * w * s);
      // Two halves folded along the midrib.
      at(0, -0.5, 0); at(0.3, 0.05, 0.12); at(0, 0.62, 0);
      at(0, -0.5, 0); at(0, 0.62, 0); at(-0.3, 0.05, 0.12);
      for (let k = 0; k < 6; k++) nor.push(n.x, n.y * 0.8 + 0.25, n.z);
    }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(nor), 3));
  g.normalizeNormals();
  const top = new THREE.Color(high);
  let i = 0;
  m.add(g, low, {
    finish: 'foliage',
    roughness: 0.6,
    paint: (c, _x, y) => {
      const k = THREE.MathUtils.smoothstep((y - minY) / (maxY - minY), 0.15, 1);
      c.lerp(top, k * 0.85).multiplyScalar(0.84 + chance(Math.floor(i++ / 6), 3) * 0.32);
    },
  });
}

/** Seconds on the board clock, shared by every plant that bends. */
export const wind = { value: 0 };

/** Plants: the higher the vertex, the further it leans with the breeze. */
class BreezeMaterial extends SurfaceMaterial {
  bend = 0.05;

  override onBeforeCompile(shader: THREE.WebGLProgramParametersWithUniforms): void {
    super.onBeforeCompile(shader);
    shader.uniforms.windTime = wind;
    shader.uniforms.bend = { value: this.bend };
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nuniform float windTime;\nuniform float bend;').replace(
      '#include <begin_vertex>',
      /* glsl */ `#include <begin_vertex>
      {
        vec3 root = vec3(0.0);
        #ifdef USE_INSTANCING
          root = instanceMatrix[3].xyz;
        #endif
        float gust = sin(windTime * 1.7 + root.x * 0.45 + root.z * 0.3) + 0.45 * sin(windTime * 4.3 + root.x * 2.1 + position.x * 3.0);
        transformed.xz += vec2(0.8, 0.45) * gust * bend * position.y * position.y;
      }`,
    );
  }

  override customProgramCacheKey(): string {
    return 'pirate-breeze';
  }
}

function breeze(bend: number): BreezeMaterial {
  const mat = new BreezeMaterial({ color: 0xffffff, vertexColors: true, surf: true, finish: finishCode('foliage') });
  mat.bend = bend;
  mat.side = THREE.DoubleSide;
  return mat;
}

export interface Spot {
  x: number;
  y: number;
  z: number;
  s: number;
  ry?: number;
  sy?: number;
  /** Multiplies the model's own color. */
  tint?: number;
}

type CrowdOptions = { bend?: number; shadow?: boolean; twoSided?: boolean };

/** Groups things by which 26 m patch of the map they stand on, so patches off screen can be skipped. */
const patchOf = (x: number, z: number) => `${Math.floor((x + 13) / 26)}:${Math.floor((z + 13) / 26)}`;

/** Many copies of one model, drawn once per patch of map. `bend` > 0 makes them sway. */
export function crowd(key: string, build: () => Model, spots: Spot[], o: CrowdOptions = {}): THREE.Group {
  const cells = new Map<string, Spot[]>();
  for (const s of spots) {
    const k = patchOf(s.x, s.z);
    const list = cells.get(k);
    if (list) list.push(s);
    else cells.set(k, [s]);
  }
  const out = new THREE.Group();
  for (const list of cells.values()) out.add(swarm(key, build, list, o));
  return out;
}

/** Many copies of one model in a single draw. */
export function swarm(key: string, build: () => Model, spots: Spot[], o: CrowdOptions = {}): THREE.InstancedMesh {
  const base = cachedModel(`pirate:${key}`, build);
  const mat = o.bend ? breeze(o.bend) : (base.material as THREE.Material);
  if (o.twoSided) mat.side = THREE.DoubleSide;
  const mesh = new THREE.InstancedMesh(base.geometry, mat, spots.length);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const c = new THREE.Color();
  spots.forEach((p, i) => {
    q.setFromAxisAngle(UP, p.ry ?? 0);
    mesh.setMatrixAt(i, m.compose(new THREE.Vector3(p.x, p.y, p.z), q, new THREE.Vector3(p.s, p.s * (p.sy ?? 1), p.s)));
    if (p.tint !== undefined) mesh.setColorAt(i, c.setHex(p.tint));
  });
  mesh.name = key;
  mesh.castShadow = o.shadow ?? true;
  mesh.receiveShadow = true;
  return mesh;
}

/** A cached model wrapped in a group, so callers can place and parent it freely. */
export function prop(key: string, build: () => Model, twoSided = false): THREE.Group {
  const g = new THREE.Group();
  const mesh = cachedModel(`pirate:${key}`, build);
  g.name = key;
  if (twoSided) (mesh.material as THREE.Material).side = THREE.DoubleSide;
  g.add(mesh);
  return g;
}

/** One-off model as a group. */
export function solid(m: Model, twoSided = false): THREE.Group {
  const g = new THREE.Group();
  const mesh = modelMesh(m.geometry());
  if (twoSided) (mesh.material as THREE.Material).side = THREE.DoubleSide;
  g.add(mesh);
  return g;
}

// ------------------------------------------------------------------ lettering

/** Carved, gilded lettering on dark planks, as a texture. */
function letteringTexture(text: string, aspect: number, bg: string, fg: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.height = 128;
  c.width = Math.round(128 * aspect);
  const g = c.getContext('2d')!;
  g.fillStyle = bg;
  g.fillRect(0, 0, c.width, c.height);
  // Grain and plank seams.
  for (let i = 0; i < 70; i++) {
    g.fillStyle = `rgba(${i % 2 ? '0,0,0' : '255,210,150'},${0.03 + chance(i) * 0.07})`;
    g.fillRect(0, chance(i, 2) * 128, c.width, 1 + chance(i, 4) * 2);
  }
  g.fillStyle = 'rgba(0,0,0,0.45)';
  for (const y of [43, 86]) g.fillRect(0, y, c.width, 2);
  let size = 78;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  do g.font = `900 ${size}px Georgia, 'Times New Roman', serif`;
  while (g.measureText(text).width > c.width * 0.86 && --size > 12);
  g.fillStyle = 'rgba(0,0,0,0.6)';
  g.fillText(text, c.width / 2 + 3, 70);
  g.fillStyle = 'rgba(255,240,200,0.55)';
  g.fillText(text, c.width / 2 - 2, 64);
  g.fillStyle = fg;
  g.fillText(text, c.width / 2, 66);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/** Painted board with the same text front and back. */
export function lettered(text: string, w: number, h: number, bg = '#4f2f1c', fg = '#ffcf6a'): THREE.Mesh {
  const face = toon(0xffffff, { map: letteringTexture(text, w / h, bg, fg), roughness: 0.6 });
  const edge = toon(Wood.dark, { finish: 'wood', grain: 'x' });
  const mesh = new THREE.Mesh(bevelBox(w, h, 0.09, 0.02, 1), [edge, edge, edge, edge, face, face]);
  mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
}

// ------------------------------------------------------------------ merging

/**
 * Merges every still model under `root` into one mesh per 26 m patch of map,
 * so the whole island costs a few draws yet off-screen parts are skipped.
 * Anything textured, moving (`userData.noBake`) or not made by `Model` moves
 * across as it is.
 */
export function fuse(root: THREE.Object3D): THREE.Group {
  root.updateMatrixWorld(true);
  const out = new THREE.Group();
  const keep: THREE.Object3D[] = [];
  const cells = new Map<string, THREE.BufferGeometry[]>();
  const at = new THREE.Vector3();
  const walk = (o: THREE.Object3D) => {
    if (o.userData.noBake) return void keep.push(o);
    if (o instanceof THREE.Mesh) {
      if (o instanceof THREE.InstancedMesh || !o.geometry.getAttribute('surf')) return void keep.push(o);
      o.getWorldPosition(at);
      const side = (o.material as THREE.Material).side;
      const key = `${patchOf(at.x, at.z)}:${side}:${o.castShadow}`;
      const list = cells.get(key) ?? [];
      list.push((o.geometry as THREE.BufferGeometry).clone().applyMatrix4(o.matrixWorld));
      cells.set(key, list);
    } else if (o !== root && !(o instanceof THREE.Group)) return void keep.push(o);
    for (const c of [...o.children]) walk(c);
  };
  walk(root);
  for (const [key, geos] of cells) {
    const mesh = modelMesh(mergeGeometries(geos));
    for (const g of geos) g.dispose();
    const [, , side, shadow] = key.split(':');
    (mesh.material as THREE.Material).side = Number(side) as THREE.Side;
    mesh.castShadow = shadow === 'true';
    out.add(mesh);
  }
  for (const k of keep) out.attach(k);
  return out;
}
