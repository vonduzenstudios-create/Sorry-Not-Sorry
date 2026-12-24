import * as THREE from 'three';

/*
 * Models built once and drawn by many scenes (characters, sculpted props,
 * refined primitives) live as long as the game does. Throwaway scenes, like
 * the minigame preview and practice rounds, must leave them on the GPU.
 */

const kept = new WeakSet<THREE.BufferGeometry>();

/** Marks geometry held in a cache, so freeing a scene that draws it leaves it alone. */
export function keep<T extends THREE.BufferGeometry>(geo: T): T {
  kept.add(geo);
  return geo;
}

/** Frees the GPU memory of a scene that will not be drawn again. */
export function releaseScene(renderer: THREE.WebGLRenderer, scene: THREE.Scene): void {
  scene.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return;
    if (!kept.has(o.geometry)) o.geometry.dispose();
    for (const m of [o.material].flat()) m.dispose();
  });
  // three.js uploads a geometry at most once per frame number, and a shadow
  // pass shares its number with the start of the next render. Freed geometry
  // that another scene still draws would be taken for uploaded there and stay
  // invisible for good, so move on to a fresh number.
  renderer.info.render.frame++;
}
