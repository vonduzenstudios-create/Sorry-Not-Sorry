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

/**
 * Frees the GPU memory of a scene that will not be drawn again.
 * `keepMaterials` leaves compiled shader programs alive, so the next scene
 * that uses the same kinds of material doesn't stall compiling them again;
 * textures are still freed (three uploads them again if anything reuses one).
 */
export function releaseScene(renderer: THREE.WebGLRenderer, scene: THREE.Scene, opts: { keepMaterials?: boolean } = {}): void {
  const textures = new Set<THREE.Texture>();
  const take = (v: unknown) => {
    if (v instanceof THREE.Texture && !(v as THREE.Texture & { isRenderTargetTexture?: boolean }).isRenderTargetTexture) textures.add(v);
  };
  scene.traverse((o) => {
    // Every sun casting shadows owns a shadow map (64 MB at 4096 square); a
    // scene that is never drawn again would otherwise keep it on the GPU.
    const shadow = (o as THREE.Object3D & { shadow?: THREE.LightShadow }).shadow;
    if (shadow?.map) shadow.dispose();
    // Meshes, instanced meshes, points, lines and sprites all carry geometry and materials.
    const drawn = o as THREE.Object3D & { geometry?: THREE.BufferGeometry; material?: THREE.Material | THREE.Material[] };
    if (drawn.geometry instanceof THREE.BufferGeometry && !kept.has(drawn.geometry)) drawn.geometry.dispose();
    if (!drawn.material) return;
    for (const m of [drawn.material].flat()) {
      // Disposing a material leaves its textures behind, so they are always gathered.
      for (const v of Object.values(m)) take(v);
      const uniforms = (m as THREE.ShaderMaterial).uniforms;
      if (uniforms) for (const u of Object.values(uniforms)) take(u?.value);
      if (!opts.keepMaterials) m.dispose();
    }
  });
  if (scene.background instanceof THREE.Texture && !scene.background.isRenderTargetTexture) textures.add(scene.background);
  // The sky light comes from the shared environment cache; never free it here.
  if (scene.environment) textures.delete(scene.environment);
  for (const t of textures) t.dispose();
  // three.js uploads a geometry at most once per frame number, and a shadow
  // pass shares its number with the start of the next render. Freed geometry
  // that another scene still draws would be taken for uploaded there and stay
  // invisible for good, so move on to a fresh number.
  renderer.info.render.frame++;
}
