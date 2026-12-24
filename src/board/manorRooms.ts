import * as THREE from 'three';
import type { Finish } from '../render/detail';
import { Model } from '../render/model';
import { SurfaceMaterial } from '../render/toon';
import { seeded } from './decor';
import * as F from './manorFurniture';
import { bx } from './manorHouse';
import { clock, jitter, kitMesh, once, Scraps, Tone, V, type Rand } from './manorKit';
import { DOORS, HUES, ROOMS, roomOf } from './manorPlan';

/*
 * The inside of the manor, seen with its roof off: floors, waist-high walls,
 * furniture, and the lamplight painted into all of it.
 */

export interface Lamp {
  room: number;
  at: THREE.Vector3;
  color: THREE.Color;
  /** Brightness, and how far it carries. */
  k: number;
  r: number;
}

export const WALL_H = 1.5;
const GAP = 1.24;

/** Wallpaper, panelling and floor for each room, in ROOMS order. */
const STYLE = [
  { paper: 0x8c2a38, panel: 0x5a2c22 },
  { paper: 0x2f4a86, panel: 0x4a2a22 },
  { paper: 0x2f6a4c, panel: 0x5a3020 },
  { paper: 0x6a3a8c, panel: 0x4a2a30 },
  { paper: 0x4a8a7a, panel: 0x8a8494 },
  { paper: 0xd0a24a, panel: 0x4a7a84 },
  { paper: 0x7a3a28, panel: 0x4a2618 },
  { paper: 0x4a6a78, panel: 0x4c4a58 },
  { paper: 0xb04a7a, panel: 0xc8b48c },
];
const OUTSIDE = { paper: 0x7a7388, panel: 0x5f5a70 };

// ------------------------------------------------------------------ baked lamplight

/**
 * The shared surface plus lamplight stored per vertex, so a room can hold a
 * dozen candles at no cost per frame. The floor version also lays the
 * carpet runner that marks the way, from a map of distances.
 */
class LampMaterial extends SurfaceMaterial {
  constructor(private carpet: Carpet | null, side: THREE.Side) {
    super({ color: 0xffffff, vertexColors: true, surf: true, side });
  }

  override onBeforeCompile(shader: THREE.WebGLProgramParametersWithUniforms): void {
    super.onBeforeCompile(shader);
    shader.uniforms.uTime = clock;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 lamp;\nvarying vec3 vLamp;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvLamp = lamp;');
    let f = shader.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vLamp;\nuniform float uTime;\n${this.carpet ? CARPET_PARS : ''}`);
    f = f.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * vLamp * (1.0 + 0.045 * sin(uTime * 8.0 + vDetailPos.x * 0.7) + 0.03 * sin(uTime * 19.0 + vDetailPos.z));\nCARPET_GLOW'.replace('CARPET_GLOW', this.carpet ? 'totalEmissiveRadiance += carpetGlow;' : ''));
    if (this.carpet) {
      Object.assign(shader.uniforms, this.carpet.uniforms);
      f = f.replace('diffuseColor.rgb *= detailTint;', `diffuseColor.rgb *= detailTint;\n${CARPET}`);
      f = f.replace('roughnessFactor = vSurf.y;', 'roughnessFactor = mix(vSurf.y, 0.92, carpetOn);');
    }
    shader.fragmentShader = f;
  }

  override customProgramCacheKey(): string {
    return this.carpet ? 'manor-floor' : 'manor-lamp';
  }
}

const CARPET_PARS = /* glsl */ `
uniform sampler2D uPaths;
uniform vec3 uOpen;
uniform vec4 uHaunt;
uniform float uHaunted;
uniform vec3 uHue0, uHue1, uHue2;
vec3 carpetGlow = vec3(0.0);
float carpetOn = 0.0;
`;

const CARPET = /* glsl */ `
{
  vec2 fp = vDetailPos.xz;
  vec4 d4 = texture2D(uPaths, fp / vec2(56.0, 35.0) + 0.5) * 4.0;
  vec3 hd = d4.gba + (1.0 - uOpen) * 5.0;
  float hue = min(hd.x, min(hd.y, hd.z));
  float d = min(d4.r, hue);
  vec3 hueCol = hd.x <= hue ? uHue0 : hd.y <= hue ? uHue1 : uHue2;
  float secret = step(hue + 0.02, d4.r);
  carpetOn = 1.0 - smoothstep(1.16, 1.19, d);
  float band = smoothstep(0.93, 0.95, d) * (1.0 - smoothstep(1.05, 1.07, d));
  float thin = smoothstep(0.8, 0.815, d) * (1.0 - smoothstep(0.85, 0.865, d));
  // A woven diamond pattern down the middle.
  vec2 w = abs(fract(vec2(fp.x + fp.y, fp.x - fp.y) * 0.8) - 0.5);
  float motif = smoothstep(0.085, 0.06, abs(w.x + w.y - 0.42)) * (1.0 - smoothstep(0.66, 0.72, d));
  vec3 pile = mix(vec3(0.21, 0.018, 0.035), vec3(0.4, 0.045, 0.06), 0.5 + 0.5 * detailTint - 0.3);
  pile = mix(pile, vec3(0.46, 0.13, 0.05), motif * 0.65);
  vec3 trim = mix(vec3(0.75, 0.42, 0.1), hueCol, secret);
  pile = mix(pile, trim, max(band, thin * 0.8));
  pile *= 0.86 + 0.14 * sin(fp.x * 90.0) * sin(fp.y * 90.0);
  diffuseColor.rgb = mix(diffuseColor.rgb * (1.0 - 0.45 * (1.0 - smoothstep(1.17, 1.42, d))), pile, carpetOn);
  carpetGlow += hueCol * secret * band * (0.55 + 0.25 * sin(uTime * 2.5));
  // Ghost light pools wherever the Lodger is.
  vec2 hq = abs(fp - uHaunt.xy) - uHaunt.zw;
  float inRoom = 1.0 - smoothstep(-0.9, 0.0, max(hq.x, hq.y));
  float curl = 0.5 + 0.5 * sin(fp.x * 1.3 + sin(fp.y * 1.1 + uTime * 0.7) * 2.0 + uTime * 0.9);
  carpetGlow += vec3(0.035, 0.4, 0.27) * uHaunted * inRoom * (0.35 + 0.65 * curl) * (diffuseColor.g * 1.6 + 0.12);
}
`;

/** Where the runner lies, and which secret doors and which room are lit. */
export class Carpet {
  readonly uniforms: { uPaths: { value: THREE.Texture }; uOpen: { value: THREE.Vector3 }; uHaunt: { value: THREE.Vector4 }; uHaunted: { value: number }; uHue0: { value: THREE.Color }; uHue1: { value: THREE.Color }; uHue2: { value: THREE.Color } };

  /** `links[0]` are the lasting ways through; 1 to 3 belong to the secret doors. */
  constructor(links: [THREE.Vector3, THREE.Vector3][][]) {
    const [W, H] = [840, 525];
    const data = new Uint8Array(W * H * 4).fill(255);
    links.forEach((set, ch) => {
      for (const [a, b] of set) {
        // Only the pixels within reach of this stretch.
        const px = (x: number) => Math.round((x / 56 + 0.5) * W);
        const pz = (z: number) => Math.round((z / 35 + 0.5) * H);
        const [dx, dz] = [b.x - a.x, b.z - a.z];
        const l2 = dx * dx + dz * dz;
        for (let j = Math.max(0, pz(Math.min(a.z, b.z) - 2)); j < Math.min(H, pz(Math.max(a.z, b.z) + 2)); j++) {
          for (let i = Math.max(0, px(Math.min(a.x, b.x) - 2)); i < Math.min(W, px(Math.max(a.x, b.x) + 2)); i++) {
            const x = ((i + 0.5) / W - 0.5) * 56;
            const z = ((j + 0.5) / H - 0.5) * 35;
            const t = Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / l2));
            const d = Math.hypot(x - a.x - dx * t, z - a.z - dz * t);
            const o = (j * W + i) * 4 + ch;
            data[o] = Math.min(data[o], (d / 4) * 255);
          }
        }
      }
    });
    const tex = new THREE.DataTexture(data, W, H, THREE.RGBAFormat);
    tex.magFilter = tex.minFilter = THREE.LinearFilter;
    tex.needsUpdate = true;
    const hue = (i: number) => ({ value: new THREE.Color(HUES[i].color) });
    this.uniforms = { uPaths: { value: tex }, uOpen: { value: new THREE.Vector3() }, uHaunt: { value: new THREE.Vector4() }, uHaunted: { value: 0 }, uHue0: hue(0), uHue1: hue(1), uHue2: hue(2) };
  }
}

/** Works out the lamplight falling on every vertex of `geo` (already in world space). */
function light(geo: THREE.BufferGeometry, lamps: Lamp[], gain: number): void {
  const pos = geo.getAttribute('position');
  const nor = geo.getAttribute('normal');
  const out = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const [x, y, z] = [pos.getX(i), pos.getY(i), pos.getZ(i)];
    for (const l of lamps) {
      const dx = l.at.x - x;
      const dy = l.at.y - y;
      const dz = l.at.z - z;
      const d2 = dx * dx + dy * dy + dz * dz;
      if (d2 > l.r * l.r) continue;
      const d = Math.sqrt(d2) || 1;
      const face = 0.22 + 0.78 * Math.max(0, (nor.getX(i) * dx + nor.getY(i) * dy + nor.getZ(i) * dz) / d);
      const fall = (1 - d / l.r) ** 2 * (1.6 / (0.6 + d * 0.32));
      const k = l.k * face * fall;
      out[i * 3] += l.color.r * k;
      out[i * 3 + 1] += l.color.g * k;
      out[i * 3 + 2] += l.color.b * k;
    }
  }
  // Roll off next to the flames, so nothing burns out to plain white.
  for (let i = 0; i < out.length; i += 3) {
    const k = 1.5 / (1.5 + Math.max(out[i], out[i + 1], out[i + 2]));
    for (let c = 0; c < 3; c++) out[i + c] *= k * gain;
  }
  geo.setAttribute('lamp', new THREE.BufferAttribute(out, 3));
}

/**
 * Merges every model under `root` into one mesh per material side, lit by
 * `lamps`. Everything here is standing still.
 */
export function settleRoom(root: THREE.Object3D, lamps: Lamp[], carpet: Carpet | null = null): THREE.Group {
  root.updateMatrixWorld(true);
  const out = new THREE.Group();
  const sides = new Map<THREE.Side, THREE.Mesh[]>();
  root.traverse((o) => {
    if (!(o instanceof THREE.Mesh) || !o.geometry.getAttribute('surf')) return;
    const side = (o.material as THREE.Material).side;
    sides.set(side, [...(sides.get(side) ?? []), o]);
  });
  for (const [side, meshes] of sides) {
    let [nv, ni] = [0, 0];
    for (const m of meshes) {
      nv += m.geometry.getAttribute('position').count;
      ni += m.geometry.index!.count;
    }
    const arr = { position: new Float32Array(nv * 3), normal: new Float32Array(nv * 3), color: new Float32Array(nv * 3), surf: new Float32Array(nv * 4) };
    const index = new Uint32Array(ni);
    let [v, k] = [0, 0];
    const p = V(0, 0, 0);
    const nm = new THREE.Matrix3();
    for (const m of meshes) {
      const g = m.geometry;
      const [gp, gn] = [g.getAttribute('position'), g.getAttribute('normal')];
      nm.getNormalMatrix(m.matrixWorld);
      for (let i = 0; i < gp.count; i++) {
        p.fromBufferAttribute(gp, i).applyMatrix4(m.matrixWorld).toArray(arr.position, (v + i) * 3);
        p.fromBufferAttribute(gn, i).applyMatrix3(nm).normalize().toArray(arr.normal, (v + i) * 3);
      }
      arr.color.set(g.getAttribute('color').array as Float32Array, v * 3);
      arr.surf.set(g.getAttribute('surf').array as Float32Array, v * 4);
      const idx = g.index!.array;
      for (let i = 0; i < idx.length; i++) index[k + i] = idx[i] + v;
      v += gp.count;
      k += idx.length;
    }
    const geo = new THREE.BufferGeometry();
    for (const [name, a] of Object.entries(arr)) geo.setAttribute(name, new THREE.BufferAttribute(a, name === 'surf' ? 4 : 3));
    geo.setIndex(new THREE.BufferAttribute(index, 1));
    light(geo, lamps, carpet ? 0.95 : 1.25);
    const mesh = new THREE.Mesh(geo, new LampMaterial(carpet, side));
    mesh.castShadow = !carpet;
    mesh.receiveShadow = true;
    out.add(mesh);
  }
  return out;
}

// ------------------------------------------------------------------ floors

type Pick = (x: number, z: number, i: number, j: number) => number;

function tiles(box: readonly number[], size: number, color: Pick, finish: Finish, roughness: number, gap = 0.02, grain: 'x' | 'z' = 'z'): THREE.Object3D {
  const s = new Scraps(finish, { roughness, grain });
  const [x0, z0, x1, z1] = box;
  const [nx, nz] = [Math.round((x1 - x0) / size), Math.round((z1 - z0) / size)];
  const [w, d] = [(x1 - x0) / nx, (z1 - z0) / nz];
  const up = V(0, 1, 0);
  s.quad(V(x0, -0.012, z1), V(x1, -0.012, z1), V(x1, -0.012, z0), V(x0, -0.012, z0), 0x1c1620, up);
  for (let j = 0; j < nz; j++) {
    for (let i = 0; i < nx; i++) {
      const [x, z] = [x0 + i * w, z0 + j * d];
      s.quad(V(x + gap, 0, z + d - gap), V(x + w - gap, 0, z + d - gap), V(x + w - gap, 0, z + gap), V(x + gap, 0, z + gap), color(x + w / 2, z + d / 2, i, j), up);
    }
  }
  return new THREE.Mesh(s.geometry(), new THREE.Material());
}

/** Fringed rug with a border and medallion, woven from small cells. */
function rug(cx: number, cz: number, w: number, d: number, [field, edge, spot]: [number, number, number], rand: Rand): THREE.Object3D {
  const c = 0.2;
  const mesh = tiles([cx - w / 2, cz - d / 2, cx + w / 2, cz + d / 2], c, (x, z) => {
    const m = Math.min(w / 2 - Math.abs(x - cx), d / 2 - Math.abs(z - cz));
    const star = Math.hypot((x - cx) / (w * 0.26), (z - cz) / (d * 0.26)) + 0.16 * Math.cos(Math.atan2(z - cz, x - cx) * 8);
    const pick = m < 0.2 ? edge : m < 0.42 ? field : m < 0.62 ? spot : star < 0.5 ? edge : star < 1 ? spot : (Math.round(x / c) + Math.round(z / c)) % 4 === 0 && Math.round(x / c) % 2 === 0 ? edge : field;
    return jitter(pick, rand, 0.07);
  }, 'fabric', 0.95, 0);
  mesh.position.y = 0.012;
  return mesh;
}

function floors(rand: Rand): THREE.Object3D[] {
  const j = (c: number, a = 0.1) => jitter(c, rand, a);
  const parquet = (a: number, b: number): Pick => (_x, _z, i, k) => j((i + k * 2) % 4 < 2 ? a : b, 0.16);
  const [foyer, hall, dining, music, glass, kitchen, library, lab, ball] = ROOMS.map((r) => r.box);
  return [
    tiles(foyer, 0.95, (_x, _z, i, k) => j((i + k) % 2 ? 0xe8ddd0 : 0x3a3444, 0.07), 'plain', 0.16),
    tiles(hall, 0.95, (x, z, i, k) => {
      const r = Math.hypot(x + 0.3, z + 0.6);
      const ray = Math.cos(Math.atan2(z + 0.6, x + 0.3) * 8);
      return j(r < 4.1 ? (ray > 0.1 ? 0xd8a24a : 0x24386a) : r < 4.7 ? 0xe8ddd0 : (i + k) % 2 ? 0x6f7fa8 : 0xb8b4cc, 0.07);
    }, 'plain', 0.14),
    tiles(dining, 0.52, parquet(0x8a5230, 0x6f3f26), 'wood', 0.52, 0.008),
    rug(-18.9, 11.5, 9, 3.4, [0x1f5a48, 0xc89a48, 0x7a2430], rand),
    tiles(music, 0.52, parquet(0x7a4a34, 0x94603c), 'wood', 0.52, 0.008, 'x'),
    rug(-18.7, 0.9, 6, 2.8, [0x4a2a7a, 0xd0a04a, 0x2f7a8c], rand),
    tiles(glass, 0.72, (_x, _z, i, k) => j([0xb06a48, 0xa05a3c, 0xc07a54][(i * 3 + k * 5) % 3], 0.12), 'plaster', 0.6, 0.03),
    tiles(kitchen, 0.63, (_x, _z, i, k) => j((i + k) % 2 ? 0xf0e4c8 : 0x4a96a0, 0.07), 'plain', 0.2),
    tiles(library, 0.42, parquet(0x5f3422, 0x74432a), 'wood', 0.55, 0.006),
    rug(18, -10.6, 7.4, 2.7, [0x6a1f2c, 0xc89a48, 0x24485a], rand),
    tiles(lab, 1.15, () => j([0x6a6e80, 0x5c6074, 0x7c7e8c][Math.floor(rand() * 3)], 0.12), 'stone', 0.55, 0.03),
    tiles(ball, 0.6, (x, z, i, k) => {
      const [dx, dz] = [x - 18.4, z - 10.8];
      const r = Math.hypot(dx, dz);
      const a = Math.atan2(dz, dx);
      if (r < 3.4) return j(Math.cos(a * 6 + r * 1.1) > 0 ? 0xf6dfa8 : 0xc0466f, 0.05);
      return j(r < 3.95 ? 0xd8a24a : (i + k) % 2 ? 0xf0e2d4 : 0xe0bcc0, 0.05);
    }, 'plain', 0.1),
  ];
}

// ------------------------------------------------------------------ walls

type Side = { paper: number; panel: number };

/** One stretch of wall along x from the origin, a different room on either side. */
function stretch(m: Model, x0: number, z0: number, len: number, alongZ: boolean, plus: Side, minus: Side): void {
  const at = (a: number, y: number, o: number): [number, number, number] => (alongZ ? [x0 + o, y, z0 + a] : [x0 + a, y, z0 + o]);
  const box = (w: number, h: number, d: number) => (alongZ ? bx(d, h, w) : bx(w, h, d));
  const mid = len / 2;
  for (const [f, side] of [[1, plus], [-1, minus]] as const) {
    m.add(box(len, WALL_H, 0.2), side.paper, { at: at(mid, WALL_H / 2, f * 0.1), finish: 'plaster' });
    m.add(box(len, 0.13, 0.08), side.panel, { at: at(mid, 0.07, f * 0.23), finish: 'wood', grain: alongZ ? 'z' : 'x' });
    m.add(box(len, 0.07, 0.07), side.panel, { at: at(mid, 0.62, f * 0.225), finish: 'wood', grain: alongZ ? 'z' : 'x' });
    const n = Math.max(1, Math.round(len / 0.85));
    const w = len / n;
    m.add(box(len, 0.5, 0.03), side.panel, { at: at(mid, 0.36, f * 0.205), finish: 'wood' });
    for (let i = 0; i < n; i++) {
      m.add(box(w - 0.2, 0.34, 0.035), side.panel, { at: at((i + 0.5) * w, 0.35, f * 0.225), finish: 'wood', paint: (c) => void c.multiplyScalar(1.25) });
      // Stripes in the wallpaper.
      for (const q of [0.25, 0.75]) m.add(box(w * 0.2, 0.8, 0.012), side.paper, { at: at((i + q) * w, 1.06, f * 0.202), finish: 'plaster', paint: (c) => void c.multiplyScalar(1.32) });
    }
  }
  m.add(box(len + 0.02, 0.1, 0.56), 0x3a2430, { at: at(mid, WALL_H + 0.02, 0), finish: 'wood', grain: alongZ ? 'z' : 'x' });
  m.add(box(len + 0.02, 0.035, 0.2), 0xc8923a, { at: at(mid, WALL_H + 0.08, 0), metalness: 0.7, roughness: 0.3 });
}

const LINES: { along: 'x' | 'z'; at: number; from: number; to: number }[] = [
  { along: 'x', at: 7, from: -10, to: 9 },
  { along: 'x', at: -8, from: -10, to: 9 },
  { along: 'x', at: 6, from: -27, to: -10 },
  { along: 'x', at: -4, from: -27, to: -10 },
  { along: 'x', at: -5, from: 9, to: 27 },
  { along: 'x', at: 4.5, from: 9, to: 27 },
  { along: 'x', at: 16.5, from: -27.2, to: 27.2 },
  { along: 'x', at: -16.5, from: -10, to: 27.2 },
  { along: 'z', at: -10, from: -16.5, to: 16.5 },
  { along: 'z', at: 9, from: -16.5, to: 16.5 },
  { along: 'z', at: -27, from: -4, to: 16.5 },
  { along: 'z', at: 27, from: -16.5, to: 16.5 },
];

function walls(): THREE.Object3D {
  return kitMesh('walls', () => {
    const m = new Model();
    const style = (x: number, z: number) => STYLE[roomOf({ x, z })] ?? OUTSIDE;
    for (const l of LINES) {
      const gaps = DOORS.filter((d) => d.along === l.along && Math.abs((l.along === 'x' ? d.z : d.x) - l.at) < 0.01).map((d) => (l.along === 'x' ? d.x : d.z)).filter((c) => c > l.from && c < l.to);
      // The front door.
      if (l.at === 16.5) gaps.push(0);
      // Break wherever a wall meets it from the side, so each stretch faces one room.
      const joins = LINES.filter((o) => o.along !== l.along && o.at > l.from + 0.5 && o.at < l.to - 0.5 && l.at >= o.from - 0.5 && l.at <= o.to + 0.5).map((o) => o.at);
      const cuts = [l.from, ...joins, l.to].sort((a, b) => a - b);
      for (let i = 0; i + 1 < cuts.length; i++) {
        let a = cuts[i];
        const ends = [...gaps.filter((g) => g > cuts[i] && g < cuts[i + 1]).sort((p, q) => p - q), Infinity];
        for (const g of ends) {
          const b = Math.min(cuts[i + 1], g - GAP);
          const c = (a + b) / 2;
          const [p, q] = l.along === 'x' ? [style(c, l.at + 0.6), style(c, l.at - 0.6)] : [style(l.at + 0.6, c), style(l.at - 0.6, c)];
          if (b - a > 0.05) stretch(m, l.along === 'x' ? a : l.at, l.along === 'x' ? l.at : a, b - a, l.along === 'z', p, q);
          a = g + GAP;
        }
      }
      // Newels where walls meet.
      for (const c of cuts) {
        const [x, z] = l.along === 'x' ? [c, l.at] : [l.at, c];
        m.add(bx(0.62, WALL_H + 0.26, 0.62), F.Wood.dark, { at: [x, WALL_H / 2 + 0.13, z], finish: 'wood' }).add(new THREE.SphereGeometry(0.2, 16, 11), 0xffc53d, { at: [x, WALL_H + 0.42, z], metalness: 0.7, roughness: 0.25, glow: 0.1 });
      }
    }
    // Stone footing round the outside.
    const r = seeded(4);
    for (const [w, x, z, ry] of [[55, 0, 17.05, 0], [55, 0, -17.05, 0], [34, -27.55, 0, 1], [34, 27.55, 0, 1]]) {
      for (let a = -w / 2; a < w / 2; a += 0.8) {
        if (!ry && Math.abs((ry ? z : x) + a) < 1.6 && z > 0) continue;
        if (z < 0 && !ry && (Math.abs(a + 18.2) < 1.6 || Math.abs(a - 13.6) < 1.6)) continue;
        m.add(bx(0.78, 0.4, 0.42), jitter(Tone.stoneDark, r, 0.22), { at: [ry ? x : a + 0.4, 0.1, ry ? a + 0.4 : z], rot: [0, ry ? Math.PI / 2 : 0, (r() - 0.5) * 0.04], finish: 'stone' });
      }
    }
    return m.geometry();
  });
}

// ------------------------------------------------------------------ furnishing

const Q = Math.PI / 2;

export interface Interior {
  group: THREE.Group;
  lamps: Lamp[];
  carpet: Carpet;
  /** A secret door each, in DOORS order. */
  secrets: { hue: number; wall: THREE.Object3D; gems: THREE.Object3D[]; at: THREE.Vector3 }[];
  jaws: THREE.Group[];
}

export function buildInterior(links: [THREE.Vector3, THREE.Vector3][][]): Interior {
  const rand = seeded(0x13);
  const group = new THREE.Group();
  const lamps: Lamp[] = [];
  const rooms = ROOMS.map(() => new THREE.Group());
  const all = links.flat();

  /** Puts a piece in whichever room it falls, and complains if it blocks a path. */
  const put = (o: THREE.Object3D, x: number, z: number, ry = 0, size = 0.45, y = 0, s = 1): void => {
    o.position.set(x, y, z);
    o.rotation.y = ry;
    o.scale.setScalar(s);
    rooms[roomOf({ x, z })].add(o);
    if (!import.meta.env.DEV || y > 0.3) return;
    const p = V(x, 0, z);
    const near = Math.min(...all.map(([a, b]) => new THREE.Line3(a, b).closestPointToPoint(p, true, V(0, 0, 0)).distanceTo(p)));
    if (near < size + 0.75) console.warn(`[manor] piece at ${x},${z} is ${near.toFixed(2)} from a path`);
  };
  const lamp = (x: number, y: number, z: number, color: number, k: number, r: number, room = roomOf({ x, z })) => lamps.push({ room, at: V(x, y, z), color: new THREE.Color(color), k, r });
  const WARM = 0xff9a45;
  const lit = (x: number, z: number, k = 1.5) => {
    put(F.candelabra(), x, z, rand() * 3, 0.3);
    lamp(x, 2.0, z, WARM, k, 7.5);
  };

  // Foyer
  put(F.console_(), -6.8, 7.75, 0, 0.5);
  put(F.armour(), 0, 7.95);
  lit(0, 10.3);
  lit(-8.9, 13);
  put(F.palm(0x8c2a38), -9.1, 8.3, 0);
  put(F.palm(0x2f6f8c), 4.4, 12, 1);
  put(F.palm(0x2f6f8c), -1.9, 15.8, 1, 0.3);
  put(F.palm(0x2f6f8c), 1.9, 15.8, 2, 0.3);
  put(F.grandfather(), 8, 15.5, -Q, 0.3);
  lamp(4, 2.4, 9, WARM, 1.2, 8);

  // Great Hall
  put(F.greatClock(), -0.3, -0.6, 0, 2);
  lamp(-0.3, 3.4, 3.2, 0xffc070, 1.7, 9);
  for (const [x, z] of [[-4.2, -2.7], [3.7, -2.7], [-4.2, 1.6], [3.6, 1.6]]) put(F.armour(), x, z, x < 0 ? 0.35 : -0.35);
  lit(-9.05, 1.1);
  lit(8.2, 0);
  put(F.grandfather(), 8.3, 5.4, -Q, 0.4);
  put(F.palm(0x24386a), -8.8, 5.7);
  lamp(0, 2.2, -6.6, WARM, 1.2, 7);

  // Dining Room
  put(F.banquet(), -18.9, 11.5, 0, 0.95);
  for (let i = 0; i < 5; i++) for (const s of [-1, 1]) put(F.chair(), -21.3 + i * 1.2, 11.5 + s * 1.22, s > 0 ? Math.PI : 0, 0.3);
  put(F.chair(0x2f6b58), -22.75, 11.5, Q, 0.3);
  for (const x of [-20.7, -18.3, -16.5]) lamp(x, 2.1, 11.5, WARM, 1.35, 6);
  put(F.hearth(), -26.3, 11.3, Q, 0.6);
  lamp(-25.3, 0.9, 11.3, 0xff6a20, 2.6, 6.5);
  put(F.armour(), -18.6, 6.85, 0, 0.35);
  put(F.armour(), -15.6, 6.8, 0, 0.35);
  put(F.grandfather(), -24.9, 6.65, 0, 0.4);
  put(F.palm(0x7a2430), -26.1, 15.6);
  lit(-11.1, 12.95, 1);

  // Music Room
  put(F.piano(), -18.5, 0.95, Q, 0.75);
  put(F.harp(), -15, 0.95, -0.5, 0.45);
  put(F.gramophone(), -26, 4.7, 0.7);
  put(F.sofa(), -26.2, -1.6, Q, 0.7);
  put(F.armchair(0x8f2436), -24.2, 4.7, Math.PI - 0.3, 0.5);
  put(F.palm(0x4a2a7a), -11.1, 5.05, 0, 0.3);
  put(F.palm(0x4a2a7a), -11.1, -3.1, 0, 0.3);
  lit(-11.05, 1.1);
  lit(-20.9, 0.9, 1.6);
  lit(-26, 2.3, 1.2);
  lamp(-15, 2.2, -2.9, WARM, 1, 6);

  // Glasshouse
  put(F.planter(1.95), -18.3, -10.3, 0, 1.95);
  put(F.flowerbed(1.3, 3, 0x5fd8ff), -26.05, -7.2, 0, 0.6);
  put(F.flowerbed(1.3, 3.4, 0xc07aff), -26.05, -13.4, 0, 0.6);
  put(F.flowerbed(3, 1, 0xff7ac0), -22.4, -15.75, 0, 0.5);
  put(F.flowerbed(3.6, 1, 0x5fd8ff), -13.6, -15.75, 0, 0.5);
  put(F.flowerbed(3.6, 0.8, 0xffb04a), -17.6, -4.75, 0, 0.4);
  put(F.palm(0xb0603a), -21.4, -9.9, 0, 0.4, 0, 1.2);
  put(F.palm(0x2f6f8c), -11.1, -14.4, 1);
  put(F.palm(0xb0603a), -25.8, -4.95, 2, 0.4);
  lamp(-18.3, 1.3, -10.3, 0x5dffc0, 1.5, 7);
  lamp(-25.6, 1.4, -7.2, 0x5fb8ff, 1.3, 5);
  lamp(-25.6, 1.4, -13.4, 0xb47aff, 1.3, 5);
  lamp(-22.4, 1.4, -15.4, 0xff6ab0, 1.1, 5);
  lamp(-13.6, 1.4, -15.4, 0x5fb8ff, 1.2, 5);
  lamp(-17.6, 1.3, -5, 0xffa040, 1.2, 5);
  const jaws: THREE.Group[] = [];
  put(F.trapStalk(), -15.3, -9.6, 0.5, 0.5);
  {
    const jaw = new THREE.Group();
    jaw.position.set(-15.25, 1.75, -9.5);
    jaw.rotation.set(0.35, 0.5, 0);
    for (const s of [1, -1]) {
      const lip = F.trapJaw();
      if (s < 0) lip.scale.y = -1;
      (lip.material as THREE.Material).side = THREE.DoubleSide;
      const hinge = new THREE.Group();
      hinge.position.z = -0.35;
      lip.position.z = 0.35;
      hinge.add(lip);
      hinge.userData.side = s;
      jaw.add(hinge);
    }
    group.add(jaw);
    jaws.push(jaw);
  }

  // Kitchen
  put(F.range(), 1.2, -15.9, 0, 0.5);
  lamp(0.45, 2, -15.1, 0x7aff5a, 1.6, 5);
  lamp(1.9, 0.6, -14.9, 0xff6a20, 2, 5);
  put(F.dresser(), -7.6, -16, 0, 0.35);
  put(F.larder(), -6.4, -9.1, 0, 0.6);
  put(F.larder(), 5.3, -9, Math.PI, 0.6);
  for (const [x, z] of [[-4.9, -15.7], [-4, -15.95], [-3.1, -15.7], [8.2, -8.9], [7.3, -15.9]]) put(F.barrel(), x, z, x, 0.4);
  lamp(-5, 2.4, -11, 0xffb060, 1.7, 8);
  lamp(5, 2.4, -12, 0xffb060, 1.7, 8);

  // Library
  put(F.bookcase(6, 1.55, true), 18.2, -12.15, 0, 0.35);
  put(F.desk(), 17.6, -10.2, 0, 0.6);
  put(F.chair(0x1f5a48), 17.6, -11.15, 0, 0.3);
  lamp(16.9, 1.5, -10, 0xffd070, 2, 5.5);
  put(F.globe(), 20.4, -10.1, 0, 0.5);
  put(F.armchair(), 14.3, -10.7, 0.6, 0.6);
  for (const x of [17.4, 20.5, 23.6]) put(F.bookcase(2.9), x, -16.02, 0, 0.3);
  put(F.bookcase(1.9), 10.6, -16.02, 0, 0.3);
  for (const z of [-14.4, -11.4, -8.4]) put(F.bookcase(2.8), 26.5, z, -Q, 0.3);
  lit(10.1, -12.85);
  lit(25.7, -6);
  lamp(20, 2.3, -13.6, WARM, 1.3, 7);
  lamp(14, 2.3, -8.6, WARM, 1.2, 6);

  // Laboratory
  put(F.bench(), 17.4, -0.35, 0, 0.5);
  lamp(17.4, 1.7, 0.2, 0xa0ffb0, 1.6, 6);
  put(F.coils(), 25, 3.45, -0.2, 0.6);
  lamp(25, 2.2, 3, 0x6fb8ff, 2.2, 7);
  put(F.vat(0x4dff6a), 10.5, -4.1, 0, 0.5);
  put(F.vat(0xff4fa0), 12.6, -4.15, 1.6, 0.5);
  put(F.vat(0x4fc8ff), 13.5, 0.1, 2.4, 0.5);
  lamp(10.8, 1, -3.4, 0x4dff6a, 1.7, 5);
  lamp(12.8, 1, -3.3, 0xff4fa0, 1.5, 5);
  lamp(13.5, 1.1, 0.6, 0x4fc8ff, 1.5, 5);
  put(F.vat(0xffb02e), 20.4, -0.5, 0.7, 0.5);
  lamp(20.4, 1, 0, 0xffb02e, 1.6, 5);
  put(F.telescope(), 25.9, -3.5, -0.7, 0.5);
  lamp(22, 2.4, -3.4, 0x9fb8ff, 1, 6);

  // Ballroom
  for (const [x, z] of [[14.9, 9.9], [22, 9.9], [14.9, 12.1], [22, 12.1]]) {
    put(F.column(), x, z, 0, 0.45);
    put(F.palm(0xc0466f), x, z, x, 0.2, 1.74, 0.62);
  }
  put(F.sofa(0xb04a7a), 26.3, 10.5, -Q, 0.45);
  put(F.console_(), 13.9, 5.1, 0, 0.4);
  put(F.armour(), 21.8, 5.25, 0, 0.4);
  for (const [x, z] of [[26, 5.5], [26, 15.5], [10.2, 15.7], [10.1, 5.4]]) lit(x, z, 1.9);
  lamp(18.4, 2.8, 10.8, 0xffb878, 2.1, 9);

  // Ancestors along every wall that faces us.
  const hang = (x: number, z: number, who: number) => put(F.portrait(who, 0.72, 0.6), x, z + 0.27, 0, 0, 1.0);
  [[-7.6, -8], [-5.6, -8], [-3.4, -8], [2.6, -8], [4.9, -8], [7, -8], [-8.6, 7], [-5, 7], [0.9, 7], [-13.4, 6], [-23.2, 6], [-13, -4], [-15, -4], [-19.6, -4], [-25.2, -4], [11, -5], [18, -5], [24.6, -5], [26, -5], [11.8, 4.5], [15.6, 4.5], [23.8, 4.5]].forEach(([x, z], i) => hang(x, z, i % 4));
  for (const x of [-5.2, 4, 6]) put(F.wallWindow(), x, -16.24, 0, 0, 0.32);

  // Shell: floors with the runner, walls, door frames.
  const carpet = new Carpet(links);
  const floor = floors(rand);
  const roomFloors = ROOMS.map(() => new THREE.Group());
  for (const f of floor) {
    const p = (f as THREE.Mesh).geometry.getAttribute('position');
    // The base quad's corners give the middle of the floor.
    roomFloors[roomOf({ x: (p.getX(0) + p.getX(1)) / 2, z: (p.getZ(0) + p.getZ(2)) / 2 })].add(f);
  }
  roomFloors.forEach((g, i) => group.add(settleRoom(g, lamps.filter((l) => l.room === i), carpet)));

  const shell = new THREE.Group();
  shell.add(walls());
  const secrets: Interior['secrets'] = [];
  for (const d of DOORS) {
    const ry = d.along === 'x' ? 0 : Q;
    const frame = F.doorFrame(d.hue ?? null);
    frame.position.set(d.x, 0, d.z);
    frame.rotation.y = ry;
    shell.add(frame);
    if (d.hue === undefined) continue;
    const holder = new THREE.Group();
    const wall = F.falseWall(d.guise!);
    wall.rotation.y = ry;
    wall.position.set(d.x, 0, d.z);
    holder.add(wall);
    const settled = settleRoom(holder, lamps.filter((l) => l.at.distanceTo(V(d.x, 1, d.z)) < l.r));
    group.add(settled);
    const gems = [-1, 1].map((s) => {
      const gem = F.doorGem(HUES[d.hue!].color);
      gem.position.set(d.x + (ry ? 0 : s * 1.36), 2.36, d.z + (ry ? s * 1.36 : 0));
      gem.castShadow = false;
      group.add(gem);
      return gem;
    });
    secrets.push({ hue: d.hue, wall: settled, gems, at: V(d.x, 0, d.z) });
  }
  // The front door's frame, and glass round the glasshouse.
  const front = F.doorFrame(null);
  front.position.set(0, 0, 16.5);
  shell.add(front);
  const pane = (w: number, x: number, z: number, ry: number) => {
    const g = F.glazing(w);
    g.position.set(x, 0, z);
    g.rotation.y = ry;
    shell.add(g);
    const glass = new THREE.Mesh(once(`manor:pane:${w}`, () => new THREE.PlaneGeometry(w, 1.7)), glassMaterial());
    glass.position.set(x, 1.36, z);
    glass.rotation.y = ry;
    glass.renderOrder = 5;
    group.add(glass);
  };
  pane(7.5, -23.2, -16.5, 0);
  pane(6.9, -13.45, -16.5, 0);
  pane(12.5, -27, -10.25, Q);
  group.add(settleRoom(shell, lamps));
  rooms.forEach((g, i) => group.add(settleRoom(g, lamps.filter((l) => l.room === i))));
  return { group, lamps, carpet, secrets, jaws };
}

let glass: THREE.MeshStandardMaterial | null = null;
const glassMaterial = () => (glass ??= new THREE.MeshStandardMaterial({ color: 0x9fe8d8, transparent: true, opacity: 0.16, roughness: 0.05, metalness: 0.2, depthWrite: false, side: THREE.DoubleSide }));
