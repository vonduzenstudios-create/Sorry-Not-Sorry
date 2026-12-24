import * as THREE from 'three';
import { addLights, skyDome } from '../render/environment';
import { toon } from '../render/toon';

/** Sky + lights + a glossy sea far below the arena (or matte ground, when it sits close). */
export function arenaBasics(scene: THREE.Scene, sky: [number, number], sea: number, seaY = -12): void {
  scene.add(skyDome(sky[0], sky[1]));
  addLights(scene);
  const water = new THREE.Mesh(new THREE.PlaneGeometry(600, 600), toon(sea, seaY < -2 ? { roughness: 0.22 } : { finish: 'earth' }));
  water.rotation.x = -Math.PI / 2;
  water.position.y = seaY;
  scene.add(water);
}
