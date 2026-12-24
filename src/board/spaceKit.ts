import * as THREE from 'three';
import { Model, modelMesh, type PartOptions, type SculptPart } from '../render/model';
import { bevelBox } from '../render/refine';
import type { Sdf, V3 } from '../render/sculpt';

/*
 * Star Station's building kit: its palette, a Model that can be assembled in
 * nested local frames, and the board's glass, hologram and sign materials.
 */

export const C = {
  deck: 0x323d68,
  graphite: 0x23263c,
  steel: 0x8791b4,
  hull: 0x56628f,
  ivory: 0xe6dac8,
  copper: 0xd8763a,
  marigold: 0xf29a1c,
  coral: 0xe2473c,
  teal: 0x128f96,
  leaf: 0x2fa060,
  /** Light colors: always used with a glow. */
  cyan: 0x37d8ee,
  lamp: 0xffcf7d,
  pink: 0xff5fb0,
} as const;

/** Surface presets, so the whole station is made of the same few materials. */
export const CERAMIC: PartOptions = { roughness: 0.34, metalness: 0.05 };
export const SATIN: PartOptions = { finish: 'metal', roughness: 0.42, metalness: 0.55 };
export const SHINY: PartOptions = { finish: 'metal', roughness: 0.22, metalness: 0.8, glow: 0.06 };

const euler = new THREE.Euler();
const quat = new THREE.Quaternion();
const UP = new THREE.Vector3(0, 1, 0);

function matrix(at: V3, q: THREE.Quaternion, scale: V3 | number): THREE.Matrix4 {
  const s = typeof scale === 'number' ? new THREE.Vector3(scale, scale, scale) : new THREE.Vector3(...scale);
  return new THREE.Matrix4().compose(new THREE.Vector3(...at), q, s);
}

/** A Model whose parts can be placed inside nested local frames. */
export class Kit extends Model {
  private frame: THREE.Matrix4 | null = null;

  /** Builds `fn`'s parts at `at`, turned by yaw, then pitch, then roll. */
  within(at: V3, [pitch, yaw, roll]: V3, fn: () => void, scale = 1): this {
    const prev = this.frame;
    const local = matrix(at, quat.setFromEuler(euler.set(pitch, yaw, roll, 'YXZ')), scale);
    this.frame = prev ? prev.clone().multiply(local) : local;
    fn();
    this.frame = prev;
    return this;
  }

  /** Repeats `fn` n times round the Y axis; +z points outward each time. */
  around(n: number, fn: (i: number, a: number) => void, from = 0): this {
    for (let i = 0; i < n; i++) {
      const a = from + (i / n) * Math.PI * 2;
      this.within([0, 0, 0], [0, a, 0], () => fn(i, a));
    }
    return this;
  }

  /** Thin round bar from a to b. */
  strut(a: V3, b: V3, r: number, color: number, o: PartOptions = SATIN, sides = 8): this {
    const from = new THREE.Vector3(...a);
    const d = new THREE.Vector3(...b).sub(from);
    const e = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, d.clone().normalize()));
    const mid = from.addScaledVector(d, 0.5);
    return this.add(new THREE.CylinderGeometry(r, r, d.length(), sides, 1, true), color, { ...o, at: [mid.x, mid.y, mid.z], rot: [e.x, e.y, e.z] });
  }

  /** Bent pipe through points. */
  pipe(pts: V3[], r: number, color: number, o: PartOptions = SATIN): this {
    const curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)), false, 'centripetal');
    return this.add(new THREE.TubeGeometry(curve, pts.length * 8, r, 10), color, o);
  }

  /** Bevelled box, cheap enough to use by the hundred. */
  box(size: V3, color: number, o: PartOptions = CERAMIC, bevel?: number): this {
    return this.add(bevelBox(size[0], size[1], size[2], bevel ?? Math.min(0.05, Math.min(...size) * 0.25), 1), color, o);
  }

  override add(source: THREE.BufferGeometry, color: number, o: PartOptions = {}): this {
    return super.add(source, color, this.local(o));
  }

  override sculpt(sdf: Sdf, color: number, o: SculptPart): this {
    return super.sculpt(sdf, color, this.local(o));
  }

  private local<T extends PartOptions>(o: T): T {
    if (!this.frame) return o;
    const m = this.frame.clone().multiply(matrix(o.at ?? [0, 0, 0], new THREE.Quaternion().setFromEuler(new THREE.Euler(...(o.rot ?? [0, 0, 0]))), o.scale ?? 1));
    const p = new THREE.Vector3();
    const q = new THREE.Quaternion();
    const s = new THREE.Vector3();
    m.decompose(p, q, s);
    const e = new THREE.Euler().setFromQuaternion(q);
    return { ...o, at: [p.x, p.y, p.z], rot: [e.x, e.y, e.z], scale: [s.x, s.y, s.z] };
  }
}

/**
 * Solid of revolution through [radius, y] points listed bottom to top, with
 * every corner rounded off so it catches the light.
 */
export function turned(pts: [number, number][], seg = 48, round = 0.05): THREE.BufferGeometry {
  const v = pts.map(([x, y]) => new THREE.Vector2(x, y));
  const out: THREE.Vector2[] = [v[0]];
  for (let i = 1; i < v.length - 1; i++) {
    const [a, b, c] = [v[i - 1], v[i], v[i + 1]];
    const la = a.distanceTo(b);
    const lb = c.distanceTo(b);
    const p = b.clone().lerp(a, Math.min(round, la * 0.4) / la);
    const q = b.clone().lerp(c, Math.min(round, lb * 0.4) / lb);
    // Support rings beside each fillet keep the flats flat.
    out.push(p.clone().lerp(a, 0.04), p, p.clone().add(q).multiplyScalar(0.25).addScaledVector(b, 0.5), q, q.clone().lerp(c, 0.04));
  }
  out.push(v[v.length - 1]);
  return new THREE.LatheGeometry(out, seg);
}

/** Smooth solid of revolution for a radius given as a function of height. */
export function shell(radius: (y: number) => number, y0: number, y1: number, steps = 8, seg = 48): THREE.BufferGeometry {
  return new THREE.LatheGeometry(
    Array.from({ length: steps + 1 }, (_, i) => {
      const y = y0 + ((y1 - y0) * i) / steps;
      return new THREE.Vector2(radius(y), y);
    }),
    seg,
  );
}

/** Flat shape with thickness and bevelled edges, centred on z = 0. */
export function cut(pts: [number, number][], depth: number, bevel = 0.02, smooth = false): THREE.BufferGeometry {
  const v = pts.map(([x, y]) => new THREE.Vector2(x, y));
  const shape = new THREE.Shape(smooth ? new THREE.SplineCurve([...v, v[0]]).getPoints(v.length * 6) : v);
  const geo = new THREE.ExtrudeGeometry(shape, { depth: depth - bevel * 2, bevelEnabled: true, bevelSize: bevel, bevelOffset: -bevel, bevelThickness: bevel, bevelSegments: 2 });
  return geo.translate(0, 0, -(depth - bevel * 2) / 2);
}

/**
 * Bevelled slab lying flat, cut to an outline of [x, z] points. Its top is at
 * y = 0. Only the faces a camera above can see are made.
 */
export function slab(points: [number, number][], thick: number, bevel: number): THREE.BufferGeometry {
  const area = points.reduce((s, [x, z], i) => {
    const [qx, qz] = points[(i + 1) % points.length];
    return s + x * qz - qx * z;
  }, 0);
  const outline = area < 0 ? points : [...points].reverse();
  const n = outline.length;
  const pos: number[] = [];
  const nor: number[] = [];
  const index: number[] = [];
  const inner: [number, number][] = [];
  const out: [number, number][] = [];
  for (let i = 0; i < n; i++) {
    const [px, pz] = outline[(i + n - 1) % n];
    const [x, z] = outline[i];
    const [qx, qz] = outline[(i + 1) % n];
    const l1 = Math.hypot(x - px, z - pz) || 1;
    const l2 = Math.hypot(qx - x, qz - z) || 1;
    // Outward normals of both edges, then the mitred corner between them.
    const n1 = [-(z - pz) / l1, (x - px) / l1];
    const n2 = [-(qz - z) / l2, (qx - x) / l2];
    const k = Math.max(0.4, 1 + n1[0] * n2[0] + n1[1] * n2[1]);
    const m = [(n1[0] + n2[0]) / k, (n1[1] + n2[1]) / k];
    inner.push([x - m[0] * bevel, z - m[1] * bevel]);
    const l = Math.hypot(m[0], m[1]) || 1;
    out.push([m[0] / l, m[1] / l]);
  }
  const c = inner.reduce((a, p) => [a[0] + p[0] / n, a[1] + p[1] / n], [0, 0]);
  pos.push(c[0], 0, c[1]);
  nor.push(0, 1, 0);
  const ring = (pts: [number, number][], y: number, side: number, up: number): number => {
    const at = pos.length / 3;
    pts.forEach(([x, z], i) => {
      pos.push(x, y, z);
      nor.push(out[i][0] * side, up, out[i][1] * side);
    });
    return at;
  };
  const top = ring(inner, 0, 0, 1);
  const rings = [ring(inner, 0, 0.5, 0.87), ring(outline, -bevel, 0.87, 0.5), ring(outline, -bevel, 1, 0), ring(outline, -thick, 1, 0)];
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    index.push(0, top + i, top + j);
    for (const [a, b] of [[rings[0], rings[1]], [rings[2], rings[3]]]) index.push(a + i, b + i, b + j, a + i, b + j, a + j);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  geo.setIndex(index);
  return geo;
}

/** One draw call for many copies of a finished model. */
export function copies(source: THREE.Mesh, items: { p: THREE.Vector3; ry?: number; s?: number }[], shadow = true): THREE.InstancedMesh {
  const mesh = new THREE.InstancedMesh(source.geometry, modelMesh(source.geometry).material, items.length);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const s = new THREE.Vector3();
  items.forEach((it, i) => mesh.setMatrixAt(i, m.compose(it.p, q.setFromAxisAngle(UP, it.ry ?? 0), s.setScalar(it.s ?? 1))));
  mesh.castShadow = shadow;
  mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  return mesh;
}

/** Unlit color bright enough to bloom. */
export function light(color: number, power = 1.8): THREE.MeshBasicMaterial {
  const m = new THREE.MeshBasicMaterial({ color });
  m.color.multiplyScalar(power);
  return m;
}

export function lamp(r: number, color: number, power = 2): THREE.Mesh {
  return new THREE.Mesh(new THREE.SphereGeometry(r, 16, 12), light(color, power));
}

/** Clear glass: see-through face on, reflective at grazing angles. */
export function glass(tint: number, opacity = 0.1): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({ color: tint, roughness: 0.05, metalness: 0, transparent: true, opacity, depthWrite: false });
  mat.onBeforeCompile = (s) => {
    s.fragmentShader = s.fragmentShader.replace(
      '#include <opaque_fragment>',
      /* glsl */ `
      float edge = pow(1.0 - abs(dot(normal, normalize(vViewPosition))), 2.5);
      vec3 shine = reflectedLight.directSpecular + reflectedLight.indirectSpecular * 1.6;
      diffuseColor.a = clamp(opacity + edge * 0.5 + max(shine.r, max(shine.g, shine.b)), 0.0, 1.0);
      outgoingLight = diffuse * (0.35 + edge * 0.7) + shine;
      #include <opaque_fragment>`,
    );
  };
  mat.customProgramCacheKey = () => 'station-glass';
  return mat;
}

/** Shared time for the board's animated materials. */
export const clock = { value: 0 };

/** Projected light: bright edges, drifting scan lines, a little flicker. */
export function hologram(color: number, power = 1): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { time: clock, tint: { value: new THREE.Color(color).multiplyScalar(power) } },
    vertexShader: /* glsl */ `
      varying vec3 vN, vV, vW;
      void main() {
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vN = normalMatrix * normal; vV = -mv.xyz; vW = (modelMatrix * vec4(position, 1.0)).xyz;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      uniform float time; uniform vec3 tint;
      varying vec3 vN, vV, vW;
      void main() {
        float edge = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 1.6);
        float scan = 0.62 + 0.38 * sin(vW.y * 46.0 - time * 5.0);
        float flick = 0.92 + 0.08 * sin(time * 31.0 + vW.y * 2.0);
        gl_FragColor = vec4(tint * (0.16 + edge * 1.1) * scan * flick, 1.0);
        #include <colorspace_fragment>
      }`,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
  });
}

/** Glowing lettering on a clear background, for neon and hologram signs. */
export function neonSign(text: string, w: number, h: number, color: string, power = 1.7): THREE.Mesh {
  const c = document.createElement('canvas');
  c.height = 128;
  c.width = Math.round((128 * w) / h);
  const g = c.getContext('2d')!;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = '900 84px "Trebuchet MS", system-ui, sans-serif';
  const fit = Math.min(1, (c.width * 0.9) / g.measureText(text).width);
  g.translate(c.width / 2, 68);
  g.scale(fit, fit);
  g.shadowColor = color;
  g.shadowBlur = 22;
  g.fillStyle = color;
  g.fillText(text, 0, 0);
  g.shadowBlur = 0;
  g.fillStyle = 'rgba(255,255,255,0.55)';
  g.fillText(text, 0, 0);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending });
  mat.color.setScalar(power);
  return new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
}

let poolTex: THREE.CanvasTexture | null = null;
/** Flat pool of light lying on the floor. */
export function lightPool(color: number, r: number, opacity = 0.35): THREE.Mesh {
  if (!poolTex) {
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const g = c.getContext('2d')!;
    const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    for (let i = 0; i <= 8; i++) grad.addColorStop(i / 8, `rgba(255,255,255,${((1 - i / 8) ** 2).toFixed(3)})`);
    g.fillStyle = grad;
    g.fillRect(0, 0, 128, 128);
    poolTex = new THREE.CanvasTexture(c);
  }
  const m = new THREE.Mesh(
    new THREE.PlaneGeometry(r * 2, r * 2),
    new THREE.MeshBasicMaterial({ map: poolTex, color, transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending }),
  );
  m.rotation.x = -Math.PI / 2;
  return m;
}
