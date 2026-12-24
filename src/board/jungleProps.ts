import * as THREE from 'three';
import { Palette } from '../render/palette';
import { cachedModel, Model } from '../render/model';
import { bevelBox, bevelCylinder } from '../render/refine';
import { ball, blend, carve, ellipsoid, limb, lock, mirror, taper, type Sdf, type V3 } from '../render/sculpt';
import { glowSprite, seeded } from './decor';
import { blade, sweep } from './jungleFlora';

/* The explorers' camp, fire, and the animals of the Jade Temple. */

const WOOD = { finish: 'wood' } as const;
const CLOTH = { finish: 'fabric' } as const;

// ------------------------------------------------------------------ fire

/** Living flame: nested teardrops, hot enough to bloom. Scale and spin it to flicker. */
export function flame(size = 1): THREE.Group {
  const g = new THREE.Group();
  const drop = [[0, 0], [0.55, 0.12], [0.8, 0.42], [0.62, 0.85], [0.3, 1.35], [0.08, 1.85], [0, 2]].map(([x, y]) => new THREE.Vector2(x, y));
  const shape = new THREE.LatheGeometry(new THREE.SplineCurve(drop).getPoints(18).map((p) => p.setX(Math.max(0, p.x))), 20);
  ([[[2.3, 0.3, 0.02], 0.3, 0.42], [[2.8, 1, 0.05], 0.21, 0.31], [[3, 2.2, 0.55], 0.11, 0.19]] as [[number, number, number], number, number][]).forEach(([rgb, s, h], i) => {
    const m = new THREE.Mesh(shape, new THREE.MeshBasicMaterial({ color: new THREE.Color(...rgb), transparent: true, opacity: 0.88, depthWrite: false }));
    m.scale.set(s * size, h * size, s * size);
    // The hot core shows through the outer tongues.
    m.renderOrder = 3 + i;
    g.add(m);
  });
  return g;
}

export function fireGlow(size: number): THREE.Sprite {
  return glowSprite(0xff6a18, size, 0.3);
}

// ------------------------------------------------------------------ camp

/** Canvas ridge tent with the flaps tied back. */
export function tent(color: number, stripe: number): THREE.Mesh {
  return cachedModel(`jungle:tent:${color}`, () => {
    const m = new Model();
    const [L, W, H] = [2.9, 2.6, 1.95];
    const nu = 26;
    const nv = 40;
    const sheet = (inset: number, color2: number, inside: boolean) => {
      const pos: number[] = [];
      const idx: number[] = [];
      for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) {
        const z = (i / nu - 0.5) * L;
        const v = (j / nv) * 2 - 1;
        // The ridge sags between the poles and the sides belly inward.
        const ridge = H - 0.13 * (1 - (2 * z / L) ** 2) - inset;
        const y = ridge * (1 - Math.abs(v)) ** 1.12 + Math.sin(z * 8 + v * 3) * 0.012;
        const flare = 1 + 0.05 * Math.sin(z * 4.3) * Math.abs(v);
        pos.push(v * (W / 2 - inset) * flare, Math.max(0.015, y), z);
        if (i < nu && j < nv) {
          const a = i * (nv + 1) + j;
          const f = [a, a + nv + 1, a + 1, a + 1, a + nv + 1, a + nv + 2];
          idx.push(...(inside ? f.reverse() : f));
        }
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setIndex(idx);
      g.computeVertexNormals();
      const alt = new THREE.Color(stripe);
      m.add(g, color2, { ...CLOTH, paint: (c, _x, _y, z) => void (!inside && Math.abs((((z + 5) * 1.24) % 1) - 0.5) < 0.16 && c.copy(alt)) });
    };
    sheet(0, color, false);
    sheet(0.045, new THREE.Color(color).multiplyScalar(0.45).getHex(), true);
    // Rolled-back flaps, poles, guy ropes and pegs.
    for (const s of [-1, 1]) {
      m.add(sweep([[s * 0.1, 1.72, 1.47], [s * 0.62, 1.05, 1.52], [s * 1.0, 0.42, 1.5], [s * 1.24, 0.06, 1.47]], (t) => 0.07 + 0.045 * Math.sin(t * Math.PI), 18, 10), color, CLOTH);
      m.add(new THREE.TorusGeometry(0.11, 0.022, 8, 18), 0xe8c88a, { at: [s * 0.72, 0.9, 1.52], rot: [0, Math.PI / 2, 0.8] });
      m.add(sweep([[0, 1.95, s * 1.42], [0, 1.0, s * 2.1], [0, 0.04, s * 2.75]], () => 0.014, 8, 6), 0xe8d6a8, CLOTH);
      m.add(bevelCylinder(0.03, 0.02, 0.24, 8, 0.008, 1), 0x7a5232, { ...WOOD, at: [0, 0.06, s * 2.75], rot: [s * 0.4, 0, 0] });
      m.add(bevelCylinder(0.045, 0.05, 2.15, 14, 0.015), 0x8a5f3a, { ...WOOD, at: [0, 1.06, s * 1.42] });
      m.add(new THREE.SphereGeometry(0.07, 16, 12), 0xd9a23c, { at: [0, 2.16, s * 1.42], finish: 'metal' });
    }
    // Bedroll and a lamp inside.
    m.add(bevelBox(0.8, 0.14, 1.7, 0.06, 2), 0x35607a, { ...CLOTH, at: [-0.45, 0.09, 0.2] });
    m.add(bevelBox(0.6, 0.18, 0.4, 0.08, 3), 0xf2e2c2, { ...CLOTH, at: [-0.45, 0.22, -0.45] });
    m.add(new THREE.SphereGeometry(0.1, 18, 12), 0xffc76b, { at: [0.35, 0.2, 0.8], glow: 2 });
    return m;
  });
}

/** Slatted crate with iron corners. */
export function crate(): Model {
  const m = new Model();
  m.add(bevelBox(0.64, 0.64, 0.64, 0.02, 1), 0x6a4528, { ...WOOD, at: [0, 0.34, 0] });
  for (const yaw of [0, 1, 2, 3]) {
    const a = (yaw * Math.PI) / 2;
    const at = (x: number, y: number, z: number): V3 => [Math.cos(a) * x + Math.sin(a) * z, y, -Math.sin(a) * x + Math.cos(a) * z];
    for (let i = 0; i < 4; i++) m.add(bevelBox(0.66, 0.145, 0.05, 0.015, 1), i % 2 ? 0xb07a45 : 0xc08a52, { ...WOOD, grain: 'x', at: at(0, 0.1 + i * 0.16, 0.335), rot: [0, a, 0] });
    for (const x of [-0.3, 0.3]) m.add(bevelBox(0.1, 0.68, 0.04, 0.015, 1), 0x8a5a32, { ...WOOD, at: at(x, 0.34, 0.375), rot: [0, a, 0] });
  }
  for (let i = 0; i < 4; i++) m.add(bevelBox(0.7, 0.05, 0.16, 0.015, 1), 0xb98249, { ...WOOD, grain: 'x', at: [0, 0.68, -0.26 + i * 0.175] });
  return m;
}

/** Trestle table with a chart, a compass, books and a lantern. */
export function mapTable(): Model {
  const m = new Model();
  for (let i = 0; i < 5; i++) m.add(bevelBox(1.75, 0.07, 0.2, 0.02, 1), i % 2 ? 0xb07a45 : 0xa06c3a, { ...WOOD, grain: 'x', at: [0, 0.84, -0.42 + i * 0.21] });
  for (const x of [-0.68, 0.68]) for (const s of [-1, 1]) m.add(bevelBox(0.08, 0.98, 0.08, 0.02, 1), 0x7a5232, { ...WOOD, at: [x, 0.42, 0], rot: [s * 0.45, 0, 0] });
  m.add(bevelBox(1.12, 0.014, 0.72, 0.006, 1), 0xf0dcae, { at: [0.12, 0.886, 0.03], rot: [0, 0.12, 0], roughness: 0.9 });
  m.add(new THREE.CapsuleGeometry(0.035, 0.66, 6, 14), 0xe6cf98, { at: [0.69, 0.91, -0.04], rot: [Math.PI / 2, 0, -0.12] });
  // Inked river and an X.
  m.add(sweep([[-0.3, 0.9, -0.2], [-0.05, 0.9, 0.02], [0.18, 0.9, -0.08], [0.4, 0.9, 0.2]], () => 0.013, 20, 6), 0x2f8a94);
  for (const r of [0.7, -0.7]) m.add(bevelBox(0.2, 0.014, 0.045, 0.006, 1), 0xd23a2c, { at: [0.36, 0.898, -0.12], rot: [0, r, 0] });
  m.add(bevelCylinder(0.09, 0.09, 0.05, 28, 0.015), 0xd9a23c, { at: [-0.22, 0.92, 0.26], finish: 'metal' });
  for (let i = 0; i < 3; i++) m.add(bevelBox(0.34, 0.075, 0.25, 0.015, 1), [0x8e2f3c, 0x2c5f6e, 0xb8892f][i], { ...CLOTH, at: [-0.63, 0.92 + i * 0.078, -0.22], rot: [0, i * 0.3 - 0.2, 0] });
  lantern(m, [-0.62, 0.88, 0.25], 1);
  return m;
}

function lantern(m: Model, [x, y, z]: V3, s: number): void {
  const iron = { finish: 'metal', roughness: 0.45 } as const;
  m.add(bevelCylinder(0.1 * s, 0.12 * s, 0.05 * s, 24, 0.012), 0x4b4238, { ...iron, at: [x, y + 0.03 * s, z] });
  m.add(new THREE.SphereGeometry(0.085 * s, 22, 16), 0xffc058, { at: [x, y + 0.15 * s, z], glow: 2.4 });
  for (let i = 0; i < 4; i++) m.add(new THREE.CapsuleGeometry(0.009 * s, 0.18 * s, 3, 7), 0x4b4238, { ...iron, at: [x + Math.cos(i * 1.571) * 0.095 * s, y + 0.15 * s, z + Math.sin(i * 1.571) * 0.095 * s] });
  m.add(bevelCylinder(0.03 * s, 0.12 * s, 0.09 * s, 24, 0.012), 0x4b4238, { ...iron, at: [x, y + 0.29 * s, z] });
}

/** Campfire ring with a pot slung from a tripod and log seats. The flame is separate. */
export function campfire(): Model {
  const m = new Model();
  const rand = seeded(0xca3f);
  for (let i = 0; i < 11; i++) {
    const a = (i / 11) * Math.PI * 2;
    m.add(new THREE.IcosahedronGeometry(0.15 + rand() * 0.05, 1), [0x857b6c, 0x6f675c, 0x988b78][i % 3], { finish: 'stone', at: [Math.cos(a) * 0.6, 0.07, Math.sin(a) * 0.6], scale: [1, 0.75, 1.15], rot: [0, rand() * 3, 0] });
  }
  for (let i = 0; i < 5; i++) m.add(bevelCylinder(0.06, 0.075, 0.75, 12, 0.02), 0x4a2f20, { ...WOOD, at: [Math.cos(i * 1.257) * 0.16, 0.2, Math.sin(i * 1.257) * 0.16], rot: [Math.sin(i * 1.257) * -0.85, 0, Math.cos(i * 1.257) * 0.85] });
  for (let i = 0; i < 8; i++) m.add(new THREE.DodecahedronGeometry(0.07, 0), 0xff5a1c, { at: [Math.cos(i * 2.4) * 0.09 * Math.sqrt(i), 0.05, Math.sin(i * 2.4) * 0.09 * Math.sqrt(i)], glow: 2 });
  for (let i = 0; i < 3; i++) {
    const a = i * 2.094 + 0.5;
    m.add(sweep([[Math.cos(a) * 0.95, 0, Math.sin(a) * 0.95], [Math.cos(a) * -0.05, 1.85, Math.sin(a) * -0.05]], () => 0.035, 3, 9), 0x6f4a2c, WOOD);
  }
  m.add(new THREE.CapsuleGeometry(0.012, 0.6, 3, 7), 0x3a3632, { at: [0, 1.4, 0], finish: 'metal' });
  const pot = [[0, 0.02], [0.2, 0.03], [0.27, 0.14], [0.25, 0.27], [0.28, 0.3], [0.25, 0.31], [0.21, 0.27], [0, 0.26]].map(([x, y]) => new THREE.Vector2(x, y));
  m.add(new THREE.LatheGeometry(pot, 32), 0x3d3a42, { at: [0, 0.78, 0], metalness: 0.6, roughness: 0.45 });
  m.add(new THREE.TorusGeometry(0.25, 0.014, 8, 24, Math.PI), 0x3a3632, { at: [0, 1.06, 0], finish: 'metal' });
  for (const [a, l] of [[0.35, 1.3], [2.7, 1.2]]) {
    m.add(bevelCylinder(0.2, 0.22, l, 24, 0.04), 0x7d5636, { ...WOOD, at: [Math.cos(a) * 1.5, 0.2, Math.sin(a) * 1.5], rot: [Math.PI / 2, 0, a] });
  }
  return m;
}

/** Expedition packs, a rolled blanket, a pickaxe and a shovel leaning together. */
export function gear(): Model {
  const m = new Model();
  const pack = blend(0.08, ellipsoid([0, 0.38, 0], [0.32, 0.4, 0.22]), ellipsoid([0, 0.26, 0.2], [0.22, 0.2, 0.12]), mirror(ellipsoid([0.3, 0.26, 0.02], [0.1, 0.18, 0.13])));
  m.sculpt(pack, 0x9a5a34, { ...CLOTH, cell: 0.035, min: [-0.45, -0.05, -0.28], max: [0.45, 0.85, 0.38] });
  m.add(new THREE.CapsuleGeometry(0.12, 0.6, 8, 22), 0x2c7a6a, { ...CLOTH, at: [0, 0.86, 0], rot: [0, 0, Math.PI / 2] });
  for (const x of [-0.2, 0.2]) m.add(new THREE.TorusGeometry(0.128, 0.016, 8, 24), 0x5a3a22, { at: [x, 0.86, 0], rot: [0, Math.PI / 2, 0] });
  for (const x of [-0.12, 0.12]) m.add(bevelBox(0.05, 0.3, 0.03, 0.01, 1), 0x5a3a22, { at: [x, 0.44, 0.31], rot: [-0.25, 0, 0] });
  m.add(bevelBox(0.08, 0.07, 0.03, 0.01, 1), 0xe0ac3e, { at: [-0.12, 0.33, 0.345], finish: 'metal' });
  m.add(bevelBox(0.08, 0.07, 0.03, 0.01, 1), 0xe0ac3e, { at: [0.12, 0.33, 0.345], finish: 'metal' });
  m.add(bevelCylinder(0.03, 0.035, 1.35, 12, 0.01), 0xb07a45, { ...WOOD, at: [0.62, 0.62, -0.05], rot: [0.12, 0, 0.16] });
  m.add(sweep([[0.12, 1.16, -0.1], [0.5, 1.32, -0.11], [0.92, 1.24, -0.12]], (t) => 0.015 + 0.045 * Math.sin(t * Math.PI), 14, 8), 0x8a8f9a, { finish: 'metal' });
  return m;
}

/** Tall pole with the expedition's pennant; `cloth` waves. */
export function pennant(): { group: THREE.Group; cloth: THREE.Mesh } {
  const group = new THREE.Group();
  group.add(cachedModel('jungle:pole', () => new Model().add(bevelCylinder(0.045, 0.07, 4, 14, 0.02), 0x8a5f3a, { ...WOOD, at: [0, 2, 0] }).add(new THREE.SphereGeometry(0.1, 20, 14), 0xffc53d, { at: [0, 4.05, 0], metalness: 0.75, roughness: 0.2 })));
  const geo = new THREE.PlaneGeometry(1.5, 0.8, 18, 4);
  const pos = geo.getAttribute('position');
  for (let i = 0; i < pos.count; i++) {
    const k = pos.getX(i) / 1.5 + 0.5;
    pos.setXY(i, k * 1.5, pos.getY(i) * (1 - k * 0.75));
  }
  const cloth = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: 0xe04a34, side: THREE.DoubleSide, roughness: 0.85 }));
  cloth.position.set(0.05, 3.5, 0);
  cloth.castShadow = true;
  group.add(cloth);
  return { group, cloth };
}

/** Carved name board, gold on dark stone. */
export function nameplate(text: string, w: number, h: number): THREE.Mesh {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = Math.round((1024 * h) / w);
  const g = c.getContext('2d')!;
  g.font = `900 ${Math.round(c.height * 0.74)}px Georgia, 'Times New Roman', serif`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillStyle = 'rgba(30,16,8,0.9)';
  g.fillText(text, 512 + 5, c.height / 2 + 9, 980);
  const gold = g.createLinearGradient(0, c.height * 0.15, 0, c.height * 0.85);
  gold.addColorStop(0, '#fff0b0');
  gold.addColorStop(0.5, '#f4b93a');
  gold.addColorStop(1, '#c07a18');
  g.fillStyle = gold;
  g.fillText(text, 512, c.height / 2 + 3, 980);
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map, transparent: true, roughness: 0.4, emissive: 0xffc860, emissiveMap: map, emissiveIntensity: 0.25 }));
  m.receiveShadow = true;
  return m;
}

// ------------------------------------------------------------------ animals

/** Monkey hanging by one arm. The pivot sits at the top of its vine: swing it about z. */
export function monkey(fur: number, len: number): THREE.Group {
  const pivot = new THREE.Group();
  const body = cachedModel(`jungle:monkey:${fur}`, () => {
    const m = new Model();
    const skin = 0xe8b98c;
    const form = blend(
      0.09,
      ellipsoid([0, -0.72, 0], [0.24, 0.3, 0.2]),
      ball(0, -0.3, 0.03, 0.225),
      // One arm up on the vine, the other waving.
      lock([[0.14, -0.55, 0], [0.24, -0.3, 0], [0.1, -0.06, 0], [0.02, 0.12, 0]], () => 0.062),
      lock([[-0.16, -0.56, 0.02], [-0.38, -0.62, 0.1], [-0.5, -0.42, 0.16]], () => 0.058),
      lock([[0.12, -0.92, 0.04], [0.24, -1.06, 0.2], [0.2, -1.28, 0.14]], () => 0.072),
      lock([[-0.12, -0.92, 0.04], [-0.2, -1.1, 0.16], [-0.3, -1.28, 0.06]], () => 0.072),
      mirror(ball(0.22, -0.28, 0, 0.075)),
    );
    const tail = lock([[0, -0.95, -0.14], [0.05, -1.2, -0.36], [0.28, -1.3, -0.42], [0.42, -1.1, -0.36], [0.3, -0.98, -0.3]], taper(0.05, 0.6), 12);
    m.sculpt(blend(0.05, form, tail), fur, { finish: 'fur', cell: 0.034, min: [-0.62, -1.42, -0.52], max: [0.56, 0.2, 0.36] });
    const face = blend(0.05, mirror(ball(0.075, -0.24, 0.17, 0.095)), ellipsoid([0, -0.355, 0.2], [0.12, 0.085, 0.09]));
    m.sculpt(face, skin, { finish: 'skin', cell: 0.024, min: [-0.22, -0.48, 0.02], max: [0.22, -0.12, 0.34] });
    m.sculpt(ellipsoid([0, -0.74, 0.085], [0.16, 0.21, 0.13]), skin, { finish: 'fur', cell: 0.03, min: [-0.2, -1, -0.1], max: [0.2, -0.5, 0.26] });
    m.pair(new THREE.SphereGeometry(0.034, 16, 12), 0x1b1420, { at: [0.075, -0.24, 0.255], roughness: 0.08 });
    m.pair(new THREE.SphereGeometry(0.01, 8, 6), 0xffffff, { at: [0.086, -0.226, 0.286], glow: 0.6 });
    m.add(sweep([[-0.06, -0.375, 0.28], [0, -0.4, 0.292], [0.06, -0.375, 0.28]], () => 0.008, 8, 6), 0x6a3a2a);
    m.pair(new THREE.SphereGeometry(0.045, 14, 10), skin, { at: [0.235, -0.28, 0.035], scale: [0.6, 1, 0.8] });
    return m;
  });
  body.position.y = -len;
  const vine = cachedModel(`jungle:monkeyvine:${len}`, () => new Model().add(sweep([[0, 0, 0], [0.04, -len * 0.5, 0], [0, -len, 0], [0.02, -len - 0.5, 0]], () => 0.028, 12, 7), 0x5d6b30, { finish: 'foliage' }));
  pivot.add(vine, body);
  return pivot;
}

/** Crocodile cruising low in the water. Returns the tail joints so it can swim. */
export function crocodile(): { group: THREE.Group; tail: THREE.Object3D[] } {
  const green = 0x4f7a34;
  const belly = new THREE.Color(0xb9b06a);
  const paint = (c: THREE.Color, x: number, y: number, z: number) => void c.lerp(belly, 1 - THREE.MathUtils.smoothstep(y, -0.14, 0)).multiplyScalar(0.85 + 0.25 * Math.sin(z * 9 + Math.sin(x * 11)));
  const group = new THREE.Group();
  group.add(cachedModel('jungle:croc', () => {
    const m = new Model();
    const form = carve(0.02,
      blend(0.14, ellipsoid([0, 0, -0.15], [0.42, 0.22, 0.85]), ellipsoid([0, 0.05, 0.78], [0.29, 0.17, 0.36]), limb([0, 0.0, 0.95], [0, -0.02, 1.72], 0.19, 0.125), mirror(ball(0.13, 0.19, 0.74, 0.1)), mirror(ball(0.06, 0.07, 1.74, 0.055)), mirror(limb([0.33, -0.05, 0.4], [0.66, -0.12, 0.25], 0.1, 0.07)), mirror(limb([0.33, -0.05, -0.55], [0.68, -0.12, -0.75], 0.11, 0.07))),
      (x, y, z) => Math.max(Math.abs(y + 0.03 - Math.sin(z * 14) * 0.01) - 0.008, 0.95 - z, Math.abs(x) - 0.4));
    m.sculpt(form, green, { finish: 'stone', roughness: 0.42, cell: 0.042, min: [-0.8, -0.28, -1.05], max: [0.8, 0.34, 1.9], paint });
    for (let i = 0; i < 6; i++) m.pair(new THREE.ConeGeometry(0.06, 0.12, 8), 0x3c6428, { at: [0.11, 0.22 - Math.abs(i - 2.5) * 0.008, 0.4 - i * 0.24], roughness: 0.5 });
    m.pair(new THREE.SphereGeometry(0.062, 18, 12), 0xffc83a, { at: [0.165, 0.23, 0.78], glow: 0.5, roughness: 0.08 });
    m.pair(new THREE.SphereGeometry(0.03, 12, 8), 0x14100c, { at: [0.19, 0.235, 0.82], scale: [0.5, 1.3, 1], roughness: 0.08 });
    for (let i = 0; i < 5; i++) m.pair(new THREE.ConeGeometry(0.022, 0.07, 8), 0xfff4dc, { at: [0.165 - i * 0.01, -0.03, 1.12 + i * 0.13], rot: [Math.PI, 0, 0] });
    return m;
  }));
  const tail: THREE.Object3D[] = [];
  let parent: THREE.Object3D = group;
  for (let i = 0; i < 3; i++) {
    const joint = new THREE.Group();
    joint.position.z = i ? -0.52 : -0.9;
    const r = 0.23 - i * 0.065;
    joint.add(cachedModel(`jungle:croctail:${i}`, () => {
      const m = new Model();
      m.sculpt(limb([0, 0, 0], [0, 0, -0.55], r, r - 0.065), green, { finish: 'stone', roughness: 0.42, cell: 0.04, min: [-0.3, -0.3, -0.85], max: [0.3, 0.3, 0.3], paint });
      for (let k = 0; k < 3; k++) m.add(new THREE.ConeGeometry(0.05, 0.16, 8), 0x3c6428, { at: [0, r + 0.02 - k * 0.018, -0.05 - k * 0.18], scale: [0.6, 1, 1.4], roughness: 0.5 });
      return m;
    }));
    parent.add(joint);
    tail.push(joint);
    parent = joint;
  }
  return { group, tail };
}

/** Frog sitting on a lily pad. */
export function frog(color: number): THREE.Mesh {
  return cachedModel(`jungle:frog:${color}`, () => {
    const m = new Model();
    const form: Sdf = blend(0.03, ellipsoid([0, 0.1, 0], [0.12, 0.09, 0.14]), ellipsoid([0, 0.13, 0.1], [0.11, 0.07, 0.09]), mirror(ball(0.06, 0.2, 0.11, 0.042)), mirror(limb([0.1, 0.05, -0.05], [0.15, 0.06, 0.06], 0.045, 0.03)), mirror(limb([0.15, 0.04, 0.06], [0.13, 0.02, 0.14], 0.022, 0.026)));
    m.sculpt(form, color, { cell: 0.016, min: [-0.22, -0.01, -0.18], max: [0.22, 0.27, 0.22], roughness: 0.22, paint: (c, _x, y) => void c.lerp(new THREE.Color(0xf6eeb0), 1 - THREE.MathUtils.smoothstep(y, 0.03, 0.09)) });
    m.pair(new THREE.SphereGeometry(0.028, 14, 10), 0x15100e, { at: [0.068, 0.21, 0.14], roughness: 0.06 });
    return m;
  });
}

/** Butterfly with patterned wings on hinges. */
export function butterfly(color: number): { group: THREE.Group; wings: THREE.Object3D[] } {
  const group = new THREE.Group();
  const wings: THREE.Object3D[] = [];
  const rim = new THREE.Color(0x1c1222);
  for (const s of [-1, 1]) {
    const pivot = new THREE.Group();
    const wing = cachedModel(`jungle:wing:${color}:${s}`, () => {
      const m = new Model();
      const paint = (len: number) => (c: THREE.Color, x: number, _y: number, z: number) => void (z > len * 0.72 || Math.abs(x) > len * 0.42 ? c.copy(rim) : c.multiplyScalar(0.8 + z));
      for (const [len, w, yaw] of [[0.27, 0.13, 0.95], [0.2, 0.11, 2.05]]) {
        const g = blade({ len, rise: 0.05, droop: 0.1, fold: 0.05, steps: 8, across: 6, width: (t) => w * Math.sin(Math.min(1, t * 0.72 + 0.12) * Math.PI) ** 0.8 });
        m.add(g, color, { rot: [0, s * yaw, 0], paint: paint(len), glow: 0.25 });
        const back = g.clone();
        back.setIndex([...g.index!.array].reverse());
        back.computeVertexNormals();
        m.add(back, color, { rot: [0, s * yaw, 0], paint: paint(len), glow: 0.25 });
      }
      return m;
    });
    wing.receiveShadow = false;
    pivot.add(wing);
    pivot.userData.side = s;
    group.add(pivot);
    wings.push(pivot);
  }
  group.add(cachedModel('jungle:bug', () => new Model().add(new THREE.CapsuleGeometry(0.018, 0.15, 4, 10), Palette.ink, { rot: [Math.PI / 2, 0, 0], finish: 'fur' })));
  return { group, wings };
}
