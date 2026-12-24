import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { FINISHES, type Finish } from './detail';
import { refineGeometry } from './refine';
import { keep } from './release';
import { occlusion, sculpt, type Sdf, type SculptOptions, type V3 } from './sculpt';
import { finishCode, mixedSurface } from './toon';

export interface PartOptions {
  at?: V3;
  rot?: V3;
  scale?: V3 | number;
  finish?: Finish;
  grain?: 'x' | 'y' | 'z';
  roughness?: number;
  metalness?: number;
  /** Self-illumination, as a multiple of the part's own color. Above 1 it blooms. */
  glow?: number;
  /** Repaints vertices in place: gradients, blush, stripes. Gets the vertex position before `at`/`rot`. */
  paint?: (c: THREE.Color, x: number, y: number, z: number) => void;
}

export interface SculptPart extends PartOptions, SculptOptions {
  /** Darken creases. Pass a field to also catch shade from neighboring parts. */
  shade?: Sdf;
}

const tmp = new THREE.Color();

/**
 * Collects parts of any shape, color and finish and returns them as a single
 * mesh: one draw call however detailed the model is.
 *
 *   new Model().add(geo, 0xff0000, { finish: 'metal' }).sculpt(sdf, 0xffd9c2, {...}).mesh()
 */
export class Model {
  private parts: THREE.BufferGeometry[] = [];

  add(source: THREE.BufferGeometry, color: number, o: PartOptions = {}): this {
    return this.push(refineGeometry(source), color, o);
  }

  /** The same part mirrored to -x as well. */
  pair(source: THREE.BufferGeometry, color: number, o: PartOptions): this {
    const [x, y, z] = o.at ?? [0, 0, 0];
    const [rx, ry, rz] = o.rot ?? [0, 0, 0];
    this.add(source, color, o);
    return this.add(source, color, { ...o, at: [-x, y, z], rot: [rx, -ry, -rz] });
  }

  sculpt(sdf: Sdf, color: number, o: SculptPart): this {
    const geo = sculpt(sdf, o);
    const pos = geo.getAttribute('position');
    const nor = geo.getAttribute('normal');
    const field = o.shade ?? sdf;
    const ao = new Float32Array(pos.count);
    for (let i = 0; i < pos.count; i++) ao[i] = occlusion(field, pos.getX(i), pos.getY(i), pos.getZ(i), nor.getX(i), nor.getY(i), nor.getZ(i));
    return this.push(geo, color, o, ao);
  }

  private push(source: THREE.BufferGeometry, color: number, o: PartOptions, ao?: Float32Array): this {
    const src = source.index ? source : indexed(source);
    const g = new THREE.BufferGeometry();
    const pos = src.getAttribute('position');
    g.setAttribute('position', pos.clone());
    g.setAttribute('normal', src.getAttribute('normal').clone());
    g.setIndex(src.index!.clone());
    const spec = FINISHES[o.finish ?? 'plain'];
    const surf = [finishCode(o.finish ?? 'plain', o.grain), o.roughness ?? spec.roughness, o.metalness ?? spec.metalness, o.glow ?? 0];
    const col = new Float32Array(pos.count * 3);
    const sur = new Float32Array(pos.count * 4);
    for (let i = 0; i < pos.count; i++) {
      tmp.setHex(color);
      o.paint?.(tmp, pos.getX(i), pos.getY(i), pos.getZ(i));
      if (ao) {
        // Creases go darker and richer rather than gray.
        const k = 0.42 + 0.58 * ao[i];
        tmp.setRGB(tmp.r * Math.sqrt(k) * Math.sqrt(k) ** 0.8, tmp.g * k, tmp.b * k);
      }
      tmp.toArray(col, i * 3);
      sur.set(surf, i * 4);
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.setAttribute('surf', new THREE.BufferAttribute(sur, 4));
    const s = o.scale ?? 1;
    const m = new THREE.Matrix4().compose(
      new THREE.Vector3(...(o.at ?? [0, 0, 0])),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(...(o.rot ?? [0, 0, 0]))),
      typeof s === 'number' ? new THREE.Vector3(s, s, s) : new THREE.Vector3(...s),
    );
    g.applyMatrix4(m);
    this.parts.push(g);
    return this;
  }

  geometry(): THREE.BufferGeometry {
    const geo = mergeGeometries(this.parts);
    for (const p of this.parts) p.dispose();
    this.parts = [];
    return geo;
  }

  mesh(): THREE.Mesh {
    return modelMesh(this.geometry());
  }
}

/** Wraps geometry made by `Model` in a shadow-casting mesh. */
export function modelMesh(geo: THREE.BufferGeometry): THREE.Mesh {
  const mesh = new THREE.Mesh(geo, mixedSurface());
  mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
}

function indexed(geo: THREE.BufferGeometry): THREE.BufferGeometry {
  const g = geo.clone();
  g.setIndex([...Array(geo.getAttribute('position').count).keys()]);
  return g;
}

const cache = new Map<string, THREE.BufferGeometry>();

/**
 * A model built once and shared by every copy. Use for anything sculpted:
 * building takes milliseconds, reusing it takes none.
 */
export function cachedModel(key: string, build: () => Model): THREE.Mesh {
  let geo = cache.get(key);
  if (!geo) cache.set(key, (geo = keep(build().geometry())));
  return modelMesh(geo);
}
