import * as THREE from 'three';
import { bake } from '../render/bake';
import { toon, toonMesh } from '../render/toon';
import { glowSprite, Smoke, textTexture } from './decor';

/* Small helpers and camp furniture shared by several boards' scenery. */

const WOOD = 0xc99a6b;
const WOOD_DARK = 0xa97a54;
const IRON = 0x6b6488;

export { bake };

/** Toon box with an outline. */
export function box(w: number, h: number, d: number, color: number, outline: number | false = 0.02): THREE.Mesh {
  return toonMesh(new THREE.BoxGeometry(w, h, d), color, { outline });
}

export function cyl(rt: number, rb: number, h: number, color: number, seg = 10, outline: number | false = 0.02): THREE.Mesh {
  return toonMesh(new THREE.CylinderGeometry(rt, rb, h, seg), color, { outline });
}

/** Place an object in a parent and hand it back. */
export function put<T extends THREE.Object3D>(parent: THREE.Object3D, o: T, x = 0, y = 0, z = 0, ry = 0): T {
  o.position.set(x, y, z);
  if (ry) o.rotation.y = ry;
  parent.add(o);
  return o;
}

/** Mark a subtree as animated so `bake` leaves it alone. */
export function live<T extends THREE.Object3D>(o: T): T {
  o.userData.noBake = true;
  return o;
}

export function signPlane(text: string, w: number, h: number, bg = '#fff6e6', fg = '#2b2440', fontPx = 40): THREE.Mesh {
  const pw = 256;
  const ph = Math.max(48, Math.round((pw * h) / w));
  return new THREE.Mesh(
    new THREE.PlaneGeometry(w, h),
    new THREE.MeshBasicMaterial({ map: textTexture(text, bg, fg, pw, ph, `900 ${fontPx}px system-ui, sans-serif`) }),
  );
}

export function bench(): THREE.Group {
  const g = new THREE.Group();
  put(g, box(1.6, 0.08, 0.4, WOOD, 0.012), 0, 0.42, 0);
  put(g, box(1.6, 0.4, 0.06, WOOD, 0.012), 0, 0.68, -0.18);
  for (const x of [-0.7, 0.7]) put(g, box(0.08, 0.42, 0.36, WOOD_DARK, false), x, 0.21, 0);
  return g;
}

/** Campfire: ring of stones, crossed logs, flickering flame. */
export function campfire(): { group: THREE.Group; flame: THREE.Object3D; glow: THREE.Sprite; smoke: Smoke } {
  const g = new THREE.Group();
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    put(g, toonMesh(new THREE.DodecahedronGeometry(0.16, 0), 0xb8b0c8, { outline: 0.012 }), Math.cos(a) * 0.55, 0.08, Math.sin(a) * 0.55);
  }
  for (let i = 0; i < 3; i++) {
    const log = put(g, cyl(0.08, 0.08, 0.8, WOOD_DARK, 6, 0.012), 0, 0.15, 0);
    log.rotation.set(Math.PI / 2 - 0.3, (i / 3) * Math.PI, 0);
  }
  const flame = live(new THREE.Group());
  put(g, flame, 0, 0.1, 0);
  for (const [c, s, y] of [
    [0xff8a4a, 0.32, 0.3],
    [0xffd23f, 0.2, 0.32],
  ] as const) {
    const f = put(flame, new THREE.Mesh(new THREE.ConeGeometry(s, s * 3, 6), toon(c, { emissive: c })), 0, y, 0);
    f.castShadow = false;
  }
  const glow = live(glowSprite(0xff9040, 2, 0.6));
  put(g, glow, 0, 0.5, 0);
  const smoke = new Smoke(5, 0.25, 3, 0.4, 0xe0d8ec, new THREE.Vector3(0.3, 0, -0.2));
  live(put(g, smoke.group, 0, 0.9, 0));
  // Logs to sit on and a coffee pot.
  for (const a of [0.4, 2.6]) {
    const seat = put(g, new THREE.Group(), Math.cos(a) * 1.4, 0.2, Math.sin(a) * 1.4, -a - Math.PI / 2);
    put(seat, cyl(0.2, 0.2, 1.3, WOOD_DARK, 8, 0.015), 0, 0, 0).rotation.z = Math.PI / 2;
  }
  put(g, cyl(0.1, 0.14, 0.25, IRON, 8, 0.01), 0.45, 0.28, 0.2);
  return { group: g, flame, glow, smoke };
}
