import * as THREE from 'three';
import { glowSprite } from '../board/decor';
import { cachedModel, Model } from '../render/model';
import { makeStar } from '../render/props';
import { bevelBox, bevelCylinder } from '../render/refine';

/*
 * The results show's stage: a round wooden stage with a brass rim, deep
 * curtains behind, an arch of marquee bulbs with the big star on top, and
 * podium blocks in gold, silver and bronze. All built in code like the rest
 * of the game, one draw call per piece.
 */

export const ARCH_RADIUS = 4.7;
export const ARCH_Z = -3.6;
/** Where the arch's star sits; bonus stars fly out of it. */
export const ARCH_STAR = new THREE.Vector3(0, ARCH_RADIUS + 0.75, ARCH_Z);

const BRASS = 0xd9a441;
const VELVET = 0x8e1f45;
const VELVET_DEEP = 0x5a1230;

/** Podium spots by finishing place: x, block height and how far forward. */
export const PODIUM = [
  { x: 0, h: 1.8, z: 0 },
  { x: -2.5, h: 1.2, z: 0.1 },
  { x: 2.5, h: 0.75, z: 0.1 },
  { x: 4.75, h: 0.3, z: 0.7 },
];
const PODIUM_COLORS = [0xf5c242, 0xd7dce8, 0xd8925a];

export interface EndingStage {
  root: THREE.Group;
  /** The three medal blocks plus the 4th-place step, raised in the reveal. */
  podium: THREE.Group;
  /** The marquee bulbs, for chasing lights. */
  bulbs: THREE.Sprite[];
  star: THREE.Mesh;
}

export function buildEndingStage(): EndingStage {
  const root = new THREE.Group();

  root.add(
    cachedModel('ending:stage', () => {
      const m = new Model();
      // Stage deck in two steps with a brass lip.
      m.add(bevelCylinder(9, 9.3, 0.5, 96, 0.08, 3), 0x9a6440, { at: [0, -0.25, 0], finish: 'wood', grain: 'x' });
      m.add(bevelCylinder(10.2, 10.5, 0.35, 96, 0.06, 2), 0x5b3b8c, { at: [0, -0.6, 0], finish: 'plaster' });
      m.add(new THREE.TorusGeometry(9.05, 0.09, 12, 120), BRASS, { at: [0, 0, 0], rot: [Math.PI / 2, 0, 0], finish: 'metal', roughness: 0.25 });
      // A spotlight circle painted on the deck where the winner stands.
      m.add(new THREE.CircleGeometry(2.1, 64), 0xfff0c8, { at: [0, 0.006, 0.1], rot: [-Math.PI / 2, 0, 0], roughness: 0.6, glow: 0.12 });
      return m;
    }),
  );

  // Curtains: a curved wall of soft folds, running up out of shot.
  root.add(
    cachedModel('ending:curtain', () => {
      const m = new Model();
      const folds = 64;
      for (let i = 0; i < folds; i++) {
        const a = (i / (folds - 1) - 0.5) * 3.3;
        const r = 9.6;
        const x = Math.sin(a) * r;
        const z = -Math.cos(a) * r + 2.2;
        const shade = i % 2 ? VELVET : VELVET_DEEP;
        m.add(new THREE.CylinderGeometry(0.42, 0.5, 11, 14, 1, true), shade, { at: [x, 5, z], finish: 'fabric', roughness: 0.85 });
      }
      return m;
    }),
  );

  // Marquee arch with bulbs.
  root.add(
    cachedModel('ending:arch', () => {
      const m = new Model();
      m.add(new THREE.TorusGeometry(ARCH_RADIUS, 0.34, 20, 96, Math.PI), 0xe8578a, { at: [0, 0, ARCH_Z], roughness: 0.35 });
      m.add(new THREE.TorusGeometry(ARCH_RADIUS + 0.38, 0.07, 10, 96, Math.PI), BRASS, { at: [0, 0, ARCH_Z + 0.05], finish: 'metal' });
      m.add(new THREE.TorusGeometry(ARCH_RADIUS - 0.38, 0.07, 10, 96, Math.PI), BRASS, { at: [0, 0, ARCH_Z + 0.05], finish: 'metal' });
      // Feet so it stands on the deck.
      for (const s of [-1, 1]) m.add(bevelCylinder(0.55, 0.65, 0.5, 32), BRASS, { at: [s * ARCH_RADIUS, 0.25, ARCH_Z], finish: 'metal' });
      for (let i = 0; i < 15; i++) {
        const a = (i / 14) * Math.PI;
        m.add(new THREE.SphereGeometry(0.15, 16, 10), 0xfff4d6, { at: [Math.cos(a) * ARCH_RADIUS, Math.sin(a) * ARCH_RADIUS, ARCH_Z + 0.32], roughness: 0.2, glow: 1.4 });
      }
      return m;
    }),
  );
  const bulbs: THREE.Sprite[] = [];
  for (let i = 0; i < 15; i++) {
    const a = (i / 14) * Math.PI;
    const b = glowSprite(0xffd98a, 0.9, 0.5);
    b.position.set(Math.cos(a) * ARCH_RADIUS, Math.sin(a) * ARCH_RADIUS, ARCH_Z + 0.4);
    root.add(b);
    bulbs.push(b);
  }

  const star = makeStar(0.95);
  star.position.copy(ARCH_STAR);
  root.add(star);

  // Podium: rises out of the deck in the reveal.
  const podium = new THREE.Group();
  PODIUM.forEach((spot, i) => {
    const block = cachedModel(`ending:podium:${i}`, () => {
      const m = new Model();
      const w = i === 3 ? 1.5 : 2.1;
      const color = PODIUM_COLORS[i] ?? 0x8a7bbd;
      m.add(bevelBox(w, spot.h, 1.9, 0.1, 3), i === 3 ? 0x7a68b8 : color, { at: [0, spot.h / 2, 0], finish: i === 3 ? 'plaster' : 'metal', roughness: 0.32, metalness: i === 3 ? 0 : 0.55 });
      // Velvet top and a brass trim band.
      m.add(bevelBox(w - 0.1, 0.08, 1.8, 0.03, 2), VELVET, { at: [0, spot.h + 0.04, 0], finish: 'fabric' });
      if (spot.h > 0.5) m.add(bevelBox(w + 0.04, 0.1, 1.94, 0.03, 2), BRASS, { at: [0, spot.h - 0.18, 0], finish: 'metal' });
      return m;
    });
    block.position.set(spot.x, 0, spot.z);
    podium.add(block);
    if (i < 3) {
      const plate = numberPlate(i + 1);
      plate.position.set(spot.x, spot.h * 0.42, spot.z + 0.96);
      podium.add(plate);
    }
  });
  podium.scale.set(1, 0.01, 1);
  podium.visible = false;
  root.add(podium);

  return { root, podium, bulbs, star };
}

/** Big painted place number for the front of a podium block. */
function numberPlate(n: number): THREE.Mesh {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d')!;
  g.font = '900 190px ui-rounded, system-ui, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.lineJoin = 'round';
  g.lineWidth = 22;
  g.strokeStyle = '#2b2440';
  g.strokeText(String(n), 128, 140);
  g.fillStyle = '#fff6e6';
  g.fillText(String(n), 128, 140);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.9), new THREE.MeshBasicMaterial({ map: tex, transparent: true, toneMapped: false }));
}
