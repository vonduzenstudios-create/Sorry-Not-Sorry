import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { mixedSurface, SurfaceMaterial } from './toon';

/** Strips a geometry down to what a baked mesh needs, with colors and finish per vertex. */
function flatten(mesh: THREE.Mesh, mat: SurfaceMaterial | THREE.MeshBasicMaterial): THREE.BufferGeometry {
  const src = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', src.getAttribute('position').clone());
  if (src.getAttribute('normal')) g.setAttribute('normal', src.getAttribute('normal').clone());
  else g.computeVertexNormals();
  g.applyMatrix4(mesh.matrixWorld);
  const n = g.getAttribute('position').count;
  const own = mat.vertexColors ? src.getAttribute('color') : null;
  const col = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    col[i * 3] = mat.color.r * (own ? own.getX(i) : 1);
    col[i * 3 + 1] = mat.color.g * (own ? own.getY(i) : 1);
    col[i * 3 + 2] = mat.color.b * (own ? own.getZ(i) : 1);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  if (mat instanceof SurfaceMaterial) {
    const surf = src.getAttribute('surf');
    const s = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) {
      if (surf) s.set([surf.getX(i), surf.getY(i), surf.getZ(i), surf.getW(i)], i * 4);
      else s.set([mat.finish, mat.roughness, mat.metalness, 0], i * 4);
    }
    g.setAttribute('surf', new THREE.BufferAttribute(s, 4));
  }
  return g;
}

/**
 * Merges every static, opaque, untextured mesh under `root` into a handful of
 * draws, keeping each piece's color and finish per vertex. Textured,
 * transparent and instanced pieces, sprites, and anything marked
 * `userData.noBake` (with its whole subtree) move across untouched.
 */
export function bake(root: THREE.Object3D): THREE.Group {
  root.updateMatrixWorld(true);
  const out = new THREE.Group();
  const keep: THREE.Object3D[] = [];
  const buckets = new Map<string, { emissive: number; basic: boolean; side: THREE.Side; shadow: boolean; geos: THREE.BufferGeometry[] }>();

  const walk = (o: THREE.Object3D) => {
    if (o !== root && o.userData.noBake) {
      keep.push(o);
      return;
    }
    if (o instanceof THREE.Mesh && !(o instanceof THREE.InstancedMesh)) {
      const mat = o.material as THREE.Material | THREE.Material[];
      const known = mat instanceof SurfaceMaterial || mat instanceof THREE.MeshBasicMaterial;
      if (!known || mat.map || mat.transparent || !o.visible) {
        keep.push(o);
        return;
      }
      const basic = mat instanceof THREE.MeshBasicMaterial;
      const emissive = basic ? 0 : mat.emissive.clone().multiplyScalar(mat.emissiveIntensity).getHex();
      const shadow = !basic && o.castShadow;
      const key = `${basic}:${emissive}:${mat.side}:${shadow}`;
      let b = buckets.get(key);
      if (!b) buckets.set(key, (b = { emissive, basic, side: mat.side, shadow, geos: [] }));
      b.geos.push(flatten(o, mat));
    } else if (o !== root && !(o instanceof THREE.Group) && o.type !== 'Object3D') {
      keep.push(o);
      return;
    }
    for (const c of o.children) walk(c);
  };
  walk(root);

  for (const b of buckets.values()) {
    const geo = mergeGeometries(b.geos);
    for (const g of b.geos) g.dispose();
    const mat = b.basic ? new THREE.MeshBasicMaterial({ vertexColors: true }) : mixedSurface(b.emissive);
    mat.side = b.side;
    const mesh = new THREE.Mesh(geo, mat);
    mesh.castShadow = b.shadow;
    mesh.receiveShadow = !b.basic;
    out.add(mesh);
  }
  for (const k of keep) out.attach(k);
  return out;
}
