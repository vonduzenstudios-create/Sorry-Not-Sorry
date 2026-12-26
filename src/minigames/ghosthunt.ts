import * as THREE from 'three';
import { ghostTheme } from '../audio/songs/ghostBridgeThemes';
import { glowSprite } from '../board/decor';
import { cachedModel, Model } from '../render/model';
import { bevelBox, bevelCylinder } from '../render/refine';
import { ball, blend, carve, ellipsoid, limb, lock, overlap, plane, ripple } from '../render/sculpt';
import { keep } from '../render/release';
import { mixedSurface } from '../render/toon';
import { face, moveAnim, scorePanel, separate, stick } from './common';
import { bead, Bursts, copies, fbm2, flame, lamp, motes, noise2, type Placement, ropeGeometry, sag, sceneryClock, setMood, smooth, strut, tint, weather } from './scenery';
import { Minigame, type MinigameDef, type MinigamePlayer } from './types';

const HALF_X = 7.5;
const HALF_Z = 5.5;
const HUNTER_SPEED = 3.2;
const GHOST_SPEED = 5;
/** Flashlight beam: how far it reaches and its half-angle. */
const BEAM_RANGE = 5;
const BEAM_ANGLE = 0.34;
const ZAP_RANGE = 6;
const SPARK_SPEED = 11;
const SPARK_HIT = 0.75;
const ZAP_COOL = 1.4;
const BOO_RADIUS = 2.4;
const BOO_COOL = 3;
const STUN = 1.5;
/** Hunter turn speed, radians per second. */
const TURN = 3;
const HITS = 3;
/** Invulnerable flicker after a zap. */
const SAFE = 3;
/** The ghost drips ectoplasm every so often, a clue where it went. */
const DRIP = 2.2;
const FURNITURE: [number, number, number][] = [
  [-4.2, -2.6, 0.9],
  [3.6, -3, 0.8],
  [0.2, 0.4, 1.1],
  [-4.6, 3, 0.7],
  [4.4, 2.6, 0.9],
];

interface Drip {
  mesh: THREE.Mesh;
  age: number;
}

/** Flashlight haze: brightest at the lamp, gone by the end of its reach, soft at the rim. */
const beamMat = new THREE.ShaderMaterial({
  vertexShader: 'varying float vK; varying vec3 vN; varying vec3 vV; void main() { vK = position.z; vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }',
  fragmentShader: `varying float vK; varying vec3 vN; varying vec3 vV;
    void main() {
      float k = clamp(vK / ${BEAM_RANGE.toFixed(1)}, 0.0, 1.0);
      float soft = pow(abs(dot(normalize(vN), normalize(vV))), 1.6);
      gl_FragColor = vec4(vec3(1.0, 0.9, 0.62), soft * (1.0 - k) * (1.0 - k) * 0.42);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
  transparent: true,
  depthWrite: false,
  blending: THREE.AdditiveBlending,
  side: THREE.DoubleSide,
});
const boltGeo = keep(new THREE.IcosahedronGeometry(0.16, 1));
const boltMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.6, 3.4, 4.2) });
/** Splat of ectoplasm: a lobed puddle with a few stray drops. */
const dripGeo = keep((() => {
  const blob = (x: number, y: number, r: number, lobes: number) => {
    const s = new THREE.Shape();
    const n = 40;
    s.setFromPoints(Array.from({ length: n }, (_, i) => {
      const a = (i / n) * Math.PI * 2;
      const k = r * (0.8 + 0.2 * Math.sin(a * lobes) + 0.1 * Math.sin(a * 3 + 1));
      return new THREE.Vector2(x + Math.cos(a) * k, y + Math.sin(a) * k);
    }));
    return s;
  };
  return new THREE.ShapeGeometry([blob(0, 0, 0.3, 7), blob(0.34, 0.12, 0.06, 0), blob(-0.28, 0.24, 0.045, 0), blob(-0.12, -0.36, 0.05, 0)]);
})());
const BRASS = { metalness: 0.75, roughness: 0.28, glow: 0.03 } as const;
const OAK = 0x5a321f;

/** The manor's phantom host: a wisp-tailed spirit in a top hat, with a bow tie in the player's color. */
function ghostMesh(accent: number): THREE.Group {
  const g = new THREE.Group();
  const model = cachedModel(`hunt-phantom:${accent}`, () => {
    const m = new Model();
    const tail = lock([[0, 0.75, 0], [0.04, 0.38, -0.06], [-0.1, 0.12, -0.28], [0.08, 0.02, -0.62]], (t) => 0.36 * (1 - t) ** 0.8 + 0.03, 12);
    const arm = (s: number) => blend(0.05, limb([s * 0.4, 0.92, 0.08], [s * 0.7, 0.98, 0.34], 0.11, 0.085), ball(s * 0.74, 1.0, 0.4, 0.13), limb([s * 0.74, 1, 0.42], [s * 0.72, 1.1, 0.56], 0.045), limb([s * 0.76, 1, 0.42], [s * 0.83, 1.06, 0.55], 0.045));
    const face = [ellipsoid([-0.17, 1.3, 0.44], [0.095, 0.15, 0.1]), ellipsoid([0.17, 1.3, 0.44], [0.095, 0.15, 0.1]), ellipsoid([0, 1.04, 0.46], [0.13, 0.085, 0.1])];
    const body = blend(0.18, ball(0, 1.22, 0, 0.47), ellipsoid([0, 0.82, 0], [0.46, 0.4, 0.42]), tail);
    const folds = ripple(body, (x, y, z) => Math.sin(Math.atan2(z, x) * 7 + y * 3) * 0.022 * (1 - smooth(y, 0.5, 0.95)));
    m.sculpt(blend(0.06, carve(0.03, folds, ...face), arm(-1), arm(1)), 0xe4e6ff, {
      cell: 0.034,
      min: [-0.95, -0.05, -0.75],
      max: [0.95, 1.75, 0.65],
      roughness: 0.4,
      glow: 0.22,
      paint: (c, x, y, z) => {
        tint(c, 0x7fd0ff, 1 - smooth(y, 0, 0.8));
        if (face.some((f) => f(x, y, z) < 0.022)) c.setHex(0x0e0a22);
      },
    });
    for (const s of [-1, 1]) m.add(bead(0.034, 2), 0xffffff, { at: [s * 0.17 + 0.03, 1.35, 0.435], glow: 2 });
    // Hat, tipped to one side.
    const tilt: [number, number, number] = [-0.08, 0, -0.2];
    m.add(bevelCylinder(0.46, 0.46, 0.05, 40, 0.02), 0x2a2140, { at: [0.09, 1.62, -0.03], rot: tilt, finish: 'fabric' });
    m.add(bevelCylinder(0.33, 0.28, 0.42, 36, 0.03), 0x2a2140, { at: [0.135, 1.84, -0.05], rot: tilt, finish: 'fabric' });
    m.add(new THREE.CylinderGeometry(0.292, 0.288, 0.11, 36, 1, true), accent, { at: [0.105, 1.7, -0.035], rot: tilt, glow: 0.3 });
    m.pair(new THREE.SphereGeometry(0.1, 20, 14), accent, { at: [0.12, 0.86, 0.45], scale: [1.25, 0.85, 0.5], rot: [0, 0, 0.25], glow: 0.3 });
    m.add(new THREE.SphereGeometry(0.052, 16, 12), accent, { at: [0, 0.86, 0.48], glow: 0.4 });
    return m;
  });
  const mat = mixedSurface();
  mat.transparent = true;
  mat.depthWrite = false;
  g.add(new THREE.Mesh(model.geometry, mat));
  return g;
}

/** A dust sheet thrown over something round, `r` wide and `h` high, with folds to the floor. */
function dustSheet(m: Model, r: number, h: number, seed: number, color = 0xd8d2e2): void {
  const drape = ripple(
    blend(0.08, overlap(0.1, limb([0, -1, 0], [0, h, 0], r, r * 0.93), plane([0, 1, 0], h)), overlap(0.06, limb([0, -0.4, 0], [0, h * 0.6, 0], r * 1.05, r * 0.6), plane([0, 1, 0], h * 0.7))),
    (x, y, z) => {
      const a = Math.atan2(z, x);
      return Math.sin(a * 11 + seed + Math.sin(y * 4 + a * 2) * 0.7) * 0.05 * (1 - smooth(y, h * 0.55, h));
    },
  );
  m.sculpt(drape, color, { cell: 0.055, min: [-r * 1.3, 0, -r * 1.3], max: [r * 1.3, h + 0.05, r * 1.3], finish: 'fabric', paint: (c, x, y, z) => void c.multiplyScalar(0.72 + 0.3 * smooth(y, 0, h) + (noise2(x * 5, z * 5) - 0.5) * 0.1) });
}

/** The five pieces the hunters walk around. */
function furniture(kind: number, r: number): THREE.Mesh {
  return cachedModel(`hunt-furniture:${kind}`, () => {
    const m = new Model();
    const wood = { finish: 'wood', roughness: 0.32 } as const;
    if (kind === 0) {
      // Card table under a sheet, candelabrum on top.
      dustSheet(m, r * 0.96, 0.82, 1);
      candelabrum(m, 0.84);
    } else if (kind === 1) {
      // Library globe in a brass meridian.
      for (let i = 0; i < 4; i++) {
        const a = i * 1.571 + 0.785;
        m.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[0.62, 0, 0], [0.3, 0.25, 0], [0.42, 0.62, 0], [0.7, 0.82, 0]].map(([k, y]) => new THREE.Vector3(Math.cos(a) * k, y, Math.sin(a) * k))), 20, 0.055, 9), OAK, wood);
      }
      m.add(new THREE.TorusGeometry(0.72, 0.06, 10, 48), OAK, { ...wood, at: [0, 0.84, 0], rot: [Math.PI / 2, 0, 0] });
      m.add(new THREE.TorusGeometry(0.665, 0.03, 10, 56), 0xd9a441, { ...BRASS, at: [0, 0.9, 0], rot: [0, 0.5, 0.4] });
      m.add(new THREE.SphereGeometry(0.62, 64, 44), 0x3a6f86, { at: [0, 0.9, 0], roughness: 0.3, paint: (c, x, y, z) => { if (fbm2(x * 2.3 + z * 1.1 + 5, y * 2.6 - z * 1.4 + 8) > 0.54) c.setHex(0xc2a064); if (Math.abs(y) < 0.012) c.setHex(0x6a3a2a); } });
    } else if (kind === 2) {
      // Round borne settee with a potted fern rising from the middle.
      m.add(new THREE.LatheGeometry([[0, 0.12], [1, 0.12], [1.06, 0.2], [1.07, 0.36], [1.0, 0.46], [0.62, 0.48], [0.5, 0.56], [0.46, 0.98], [0.4, 1.06], [0, 1.06]].map(([x, y]) => new THREE.Vector2(x, y)), 72), 0x8a2440, { finish: 'fabric', roughness: 0.6, paint: (c, x, _y, z) => void c.multiplyScalar(0.72 + 0.34 * Math.abs(Math.sin(Math.atan2(z, x) * 8))) });
      m.add(new THREE.TorusGeometry(1.02, 0.045, 10, 72), 0xd9a441, { ...BRASS, at: [0, 0.15, 0], rot: [Math.PI / 2, 0, 0] });
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * Math.PI * 2;
        m.add(bead(0.035, 2), 0xd9a441, { ...BRASS, at: [Math.cos(a) * 0.485, 0.8, Math.sin(a) * 0.485] });
        if (i % 2) m.add(new THREE.CylinderGeometry(0.05, 0.03, 0.14, 12), OAK, { ...wood, at: [Math.cos(a) * 0.9, 0.06, Math.sin(a) * 0.9] });
      }
      m.add(new THREE.LatheGeometry([[0, 0], [0.2, 0], [0.3, 0.16], [0.24, 0.32], [0.32, 0.38], [0.3, 0.42], [0, 0.38]].map(([x, y]) => new THREE.Vector2(x, y)), 36), 0xc9b8d8, { at: [0, 1.06, 0], roughness: 0.2 });
      for (let i = 0; i < 15; i++) {
        const a = i * 2.4;
        const reach = 0.5 + (i % 4) * 0.1;
        const spine = Array.from({ length: 9 }, (_, k) => {
          const t = k / 8;
          return new THREE.Vector3(Math.cos(a) * reach * t, 1.42 + Math.sin(t * 2.5) * (0.36 + (i % 3) * 0.1), Math.sin(a) * reach * t);
        });
        m.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(spine), 14, 0.012, 5), 0x5f8a45);
        for (let k = 1; k < 9; k++) {
          const w = 0.13 * Math.sin((k / 9) * Math.PI * 0.8 + 0.5);
          for (const s of [-1, 1]) m.add(bead(1), k % 2 ? 0x3f8f4a : 0x57a84f, { at: [spine[k].x - Math.sin(a) * s * w, spine[k].y - 0.02, spine[k].z + Math.cos(a) * s * w], scale: [0.032, 0.012, w * 1.05], rot: [s * 0.35, -a + s * 0.45, 0] });
        }
      }
    } else if (kind === 3) {
      // Wing chair asleep under its sheet.
      const chair = blend(0.14, ellipsoid([0, 0.38, 0.08], [0.6, 0.42, 0.55]), ellipsoid([0, 0.86, -0.3], [0.52, 0.66, 0.26]), limb([0.48, 0.55, -0.1], [0.5, 0.5, 0.38], 0.15), limb([-0.48, 0.55, -0.1], [-0.5, 0.5, 0.38], 0.15), limb([0, -0.1, 0], [0, 0.18, 0], 0.62, 0.5));
      m.sculpt(ripple(chair, (x, y, z) => Math.sin(Math.atan2(z, x) * 10 + y * 3) * 0.035 * (1 - smooth(y, 0.3, 0.8))), 0xd8d2e2, { cell: 0.05, min: [-0.85, 0, -0.8], max: [0.85, 1.6, 0.8], finish: 'fabric', paint: (c, _x, y) => void c.multiplyScalar(0.7 + 0.32 * smooth(y, 0, 0.7)) });
    } else {
      // Fortune teller's table: fringed cloth, crystal ball, cards.
      dustSheet(m, r * 0.94, 0.78, 4, 0x3d2470);
      m.add(new THREE.TorusGeometry(r * 0.93, 0.035, 8, 56), 0xd9a441, { ...BRASS, at: [0, 0.77, 0], rot: [Math.PI / 2, 0, 0] });
      m.add(bevelCylinder(0.16, 0.24, 0.16, 28), 0xd9a441, { ...BRASS, at: [0, 0.86, 0] });
      m.add(new THREE.SphereGeometry(0.27, 40, 28), 0x7fd8ff, { at: [0, 1.18, 0], roughness: 0.05, glow: 0.8, paint: (c, x, y, z) => tint(c, 0xc07aff, fbm2(x * 6 + z * 3 + 4, y * 6 + 2) * 1.2 - 0.2) });
      for (let i = 0; i < 5; i++) m.add(bevelBox(0.2, 0.012, 0.3, 0.004, 1), i % 2 ? 0xf0e4d0 : 0xb03a4a, { at: [Math.sin(i * 0.5 - 1) * 0.55, 0.8 + i * 0.004, Math.cos(i * 0.5 - 1) * 0.55], rot: [0, i * 0.5 - 1, 0] });
    }
    return m;
  });
}

function candelabrum(m: Model, y: number): void {
  m.add(bevelCylinder(0.05, 0.18, 0.1, 24), 0xd9a441, { ...BRASS, at: [0, y + 0.05, 0] });
  strut(m, [0, y, 0], [0, y + 0.5, 0], 0.03, 0xd9a441, BRASS, 12);
  m.add(new THREE.TorusGeometry(0.24, 0.025, 10, 28, Math.PI), 0xd9a441, { ...BRASS, at: [0, y + 0.42, 0], rot: [0, 0, Math.PI] });
  for (const x of [-0.24, 0, 0.24]) {
    m.add(new THREE.CylinderGeometry(0.07, 0.04, 0.05, 16), 0xd9a441, { ...BRASS, at: [x, y + (x ? 0.44 : 0.52), 0] });
    m.add(new THREE.CylinderGeometry(0.035, 0.04, 0.2, 14), 0xf4e8cc, { at: [x, y + (x ? 0.56 : 0.64), 0], glow: 0.35 });
  }
}

/** Ballroom floor: marble squares in an oak border with a brass line. */
function ballroom(): THREE.Mesh {
  return cachedModel('hunt-floor', () => {
    const m = new Model();
    for (let x = 0; x < 15; x++) {
      for (let z = 0; z < 11; z++) {
        const dark = (x + z) % 2;
        m.add(bevelBox(0.985, 0.2, 0.985, 0.018, 1), dark ? 0x37304a : 0xb3a9b6, {
          at: [-7 + x, -0.1, -5 + z],
          finish: 'plaster',
          roughness: 0.16,
          paint: weather(0.16, 1.7),
        });
      }
    }
    m.add(new THREE.BoxGeometry(17, 0.2, 13), 0x1d1428, { at: [0, -0.12, 0] });
    for (const s of [-1, 1]) {
      m.add(bevelBox(16.6, 0.2, 0.75, 0.03), OAK, { at: [0, -0.095, s * 5.9], finish: 'wood', roughness: 0.3 });
      m.add(bevelBox(0.75, 0.2, 11, 0.03), OAK, { at: [s * 7.9, -0.095, 0], finish: 'wood', roughness: 0.3 });
      m.add(new THREE.BoxGeometry(15.1, 0.03, 0.05), 0xd9a441, { ...BRASS, at: [0, 0, s * 5.53] });
      m.add(new THREE.BoxGeometry(0.05, 0.03, 11.1), 0xd9a441, { ...BRASS, at: [s * 7.53, 0, 0] });
    }
    return m;
  });
}

/** Brass hand lamp with a crackling coil: flashlight and zapper in one. */
function torch(): THREE.Mesh {
  return cachedModel('hunt-torch', () => {
    const m = new Model();
    const flat: [number, number, number] = [Math.PI / 2, 0, 0];
    m.add(bevelCylinder(0.055, 0.055, 0.34, 20), 0x2f2a3c, { at: [0, 0, -0.05], rot: flat });
    m.add(bevelCylinder(0.13, 0.065, 0.16, 28), 0xd9a441, { ...BRASS, at: [0, 0, 0.17], rot: flat });
    m.add(new THREE.CylinderGeometry(0.11, 0.11, 0.02, 24), 0xfff2b0, { at: [0, 0, 0.26], rot: flat, glow: 3 });
    for (let i = 0; i < 4; i++) m.add(new THREE.TorusGeometry(0.068, 0.014, 8, 20), 0x7fe8ff, { at: [0, 0, -0.14 + i * 0.05], glow: 1.4 });
    return m;
  });
}

/** Painted ancestor in a carved gilt frame. */
function portrait(kind: number): THREE.Mesh {
  return cachedModel(`hunt-portrait:${kind}`, () => {
    const m = new Model();
    const [w, h] = [1.25, 1.55];
    m.add(bevelBox(w, h, 0.06, 0.02), [0x33264a, 0x26404a, 0x4a2a34][kind], { paint: (c, x, y) => tint(c, 0x8a6a70, Math.max(0, 0.5 - Math.hypot(x, y - 0.1))) });
    const skin = [0xb9c8b0, 0xc9b0c0, 0xb0b8d0][kind];
    m.add(new THREE.SphereGeometry(0.42, 28, 18), [0x1f2a4a, 0x5a2440, 0x2a3a30][kind], { at: [0, -0.62, 0.03], scale: [1, 0.95, 0.12] });
    m.add(new THREE.SphereGeometry(0.23, 28, 20), skin, { at: [0, 0.08, 0.04], scale: [0.85, 1.12, 0.2] });
    for (const s of [-1, 1]) {
      m.add(bead(0.034, 2), 0xffe9a0, { at: [s * 0.08, 0.12, 0.085], glow: 0.9 });
      m.add(bead(0.015), 0x14101e, { at: [s * 0.08, 0.12, 0.118] });
    }
    if (kind === 0) for (const s of [-1, 1]) m.add(new THREE.ConeGeometry(0.05, 0.24, 12), 0x3a2a24, { at: [s * 0.1, -0.05, 0.08], rot: [0, 0, s * 1.3], scale: [1, 1, 0.4] });
    if (kind === 1) m.add(new THREE.SphereGeometry(0.29, 24, 16), 0xd8d4e8, { at: [0, 0.33, 0.03], scale: [0.95, 0.9, 0.16] });
    if (kind === 2) m.add(bevelBox(0.62, 0.05, 0.05, 0.02), 0x1c1624, { at: [0, 0.32, 0.05] }).add(bevelBox(0.4, 0.34, 0.05, 0.03), 0x1c1624, { at: [0, 0.48, 0.05] });
    for (const s of [-1, 1]) {
      m.add(bevelBox(w + 0.34, 0.17, 0.16, 0.06, 3), 0xc9963a, { ...BRASS, at: [0, s * (h / 2 + 0.05), 0.02] });
      m.add(bevelBox(0.17, h + 0.3, 0.16, 0.06, 3), 0xc9963a, { ...BRASS, at: [s * (w / 2 + 0.07), 0, 0.02] });
      for (const t of [-1, 1]) m.add(new THREE.SphereGeometry(0.15, 20, 14), 0xe8b95a, { ...BRASS, at: [s * (w / 2 + 0.08), t * (h / 2 + 0.06), 0.06], scale: [1, 1, 0.55] });
      for (let i = -3; i <= 3; i++) m.add(bead(0.045, 2), 0xe8b95a, { ...BRASS, at: [i * 0.19, s * (h / 2 + 0.06), 0.11] });
    }
    return m;
  });
}

/**
 * 1 vs 3. The solo player is a ghost, nearly invisible in a dark manor.
 * The hunters sweep flashlights to reveal it and zap it; three zaps and they
 * win. The ghost can shout "Boo!" to stun hunters who get too close, and
 * wins if it lasts until time runs out.
 */
class GhostHunt extends Minigame {
  readonly timeLimit = 30;
  private ghost!: THREE.Group;
  private beams = new Map<MinigamePlayer, { light: THREE.SpotLight; cone: THREE.Mesh }>();
  private sparks: { mesh: THREE.Mesh; vel: THREE.Vector3; left: number; from: MinigamePlayer }[] = [];
  private drips: Drip[] = [];
  private booRing!: THREE.Mesh;
  private hits = 0;
  private safe = 0;
  private booCool = 1;
  private booFlash = 0;
  private dripT = 0;
  private lit = false;
  private ghostVel = new THREE.Vector3();
  /** What CPU hunters know: where the ghost was last seen, and how long ago. */
  private lastSeen = new THREE.Vector3();
  private seenAge = 99;
  private board!: HTMLDivElement;
  private zaps = new Bursts(150, 'glow');
  private flickers: { light: THREE.PointLight; base: number; seed: number }[] = [];

  private get solo(): MinigamePlayer {
    return this.players.find((p) => p.team === 0)!;
  }

  private get hunters(): MinigamePlayer[] {
    return this.players.filter((p) => p.team === 1);
  }

  protected setup(): void {
    this.buildManor();

    const solo = this.solo;
    solo.character.visible = false;
    solo.character.position.set(0, 0, -3.8);
    this.ghost = ghostMesh(solo.character.def.colors.accent);
    this.scene.add(this.ghost);
    this.booRing = new THREE.Mesh(new THREE.RingGeometry(0.9, 1, 32), new THREE.MeshBasicMaterial({ color: new THREE.Color(0x9fd8ff).multiplyScalar(2), transparent: true, opacity: 0, depthWrite: false }));
    this.booRing.rotation.x = -Math.PI / 2;
    this.booRing.position.y = 0.05;
    this.scene.add(this.booRing);

    this.hunters.forEach((p, i) => {
      p.character.position.set((i - 1) * 3.5, 0, HALF_Z - 0.5);
      p.character.rotation.y = Math.PI;
      p.data.stun = 0;
      p.data.zap = 0;
      p.data.lock = 0;
      p.data.react = 0.45 + i * 0.1;
      p.data.goal = new THREE.Vector3((i - 1) * 4, 0, 0);
      const light = new THREE.SpotLight(0xfff0b0, 5, BEAM_RANGE + 2, BEAM_ANGLE + 0.08, 0.4, 0);
      light.position.set(0.3, 0.9, 0.2);
      light.target.position.set(0.3, 0, BEAM_RANGE);
      if (this.game.renderer.quality === 'high' || this.game.renderer.quality === 'ultra') {
        light.castShadow = true;
        light.shadow.mapSize.set(1024, 1024);
        light.shadow.camera.near = 0.45;
        light.shadow.bias = -0.002;
        light.shadow.radius = 3;
      }
      p.character.add(light, light.target);
      const t = torch();
      t.position.set(0.3, 0.86, 0.34);
      p.character.add(t);
      const geo = new THREE.ConeGeometry(Math.tan(BEAM_ANGLE) * BEAM_RANGE, BEAM_RANGE, 24, 1, true);
      geo.rotateX(-Math.PI / 2);
      geo.translate(0, 0, BEAM_RANGE / 2);
      const cone = new THREE.Mesh(
        geo,
beamMat,
      );
      cone.position.set(0.3, 0.9, 0.2);
      cone.rotation.x = 0.12;
      p.character.add(cone);
      this.beams.set(p, { light, cone });
    });

    this.camera.position.set(0, 14.2, 13.3);
    this.camera.lookAt(0, 0, -0.2);
    this.board = scorePanel(this.overlay);
    this.renderScore();
  }

  /** The shut-up ballroom of an old house, lit by the moon and a few candles. */
  private buildManor(): void {
    setMood(this.scene, {
      sky: [0x0c0a22, 0x2a1f52],
      clouds: 0,
      sun: [-7, 11, 5],
      sunColor: 0x8fa4ff,
      sunPower: 0.75,
      fill: [0x8a80e0, 0x2a1840, 0.5],
      reach: 12,
    });
    this.scene.add(ballroom());
    const wall = new Model();
    const [bz, H] = [-HALF_Z - 1, 5.6];
    // Damask wallpaper over a panelled dado.
    const paper = (c: THREE.Color, x: number, y: number) => {
      const [u, v] = [x * 1.5, y * 1.1 + (Math.floor(x * 1.5) % 2) * 0.5];
      const [fu, fv] = [u - Math.floor(u) - 0.5, v - Math.floor(v) - 0.5];
      const motif = Math.cos(fu * Math.PI * 2) * 0.5 + Math.cos(fv * Math.PI * 2) * 0.5 + Math.cos(fu * 18) * Math.cos(fv * 14) * 0.3;
      tint(c, 0x8a5aa8, smooth(motif, 0.35, 0.5) * 0.6);
      c.multiplyScalar(0.8 + fbm2(x * 0.7, y * 0.7 + 4) * 0.4);
    };
    wall.add(new THREE.BoxGeometry(17.6, H, 0.4, 220, 80, 1), 0x4a2c66, { at: [0, H / 2 - 0.1, bz], finish: 'fabric', paint: paper });
    wall.add(new THREE.BoxGeometry(17.6, 0.3, 0.7), OAK, { at: [0, H - 0.1, bz + 0.1], finish: 'wood', roughness: 0.35 });
    const panel = (x: number, z: number, w: number, turn: number) => {
      const [cs, sn] = [Math.cos(turn), Math.sin(turn)];
      const put = (dx: number, y: number, dz: number): [number, number, number] => [x + dx * cs + dz * sn, y, z - dx * sn + dz * cs];
      wall.add(bevelBox(w, 1.3, 0.12, 0.03), OAK, { at: put(0, 0.62, 0), rot: [0, turn, 0], finish: 'wood', grain: 'y', roughness: 0.35 });
      wall.add(bevelBox(w - 0.36, 0.86, 0.12, 0.05, 3), 0x6f4229, { at: put(0, 0.62, 0.06), rot: [0, turn, 0], finish: 'wood', grain: 'y', roughness: 0.3 });
      wall.add(bevelBox(w, 0.13, 0.24, 0.05), 0x7a4a2c, { at: put(0, 1.3, 0.04), rot: [0, turn, 0], finish: 'wood', roughness: 0.3 });
      wall.add(bevelBox(w, 0.16, 0.2, 0.04), 0x43241a, { at: put(0, 0.08, 0.05), rot: [0, turn, 0], finish: 'wood', roughness: 0.35 });
    };
    for (let i = 0; i < 12; i++) if (i < 5 || i > 6) panel(-8.03 + i * 1.46, bz + 0.26, 1.44, 0);
    // Low side walls, so the camera can see in.
    for (const s of [-1, 1]) {
      wall.add(new THREE.BoxGeometry(0.36, 1.36, 13), 0x3a2050, { at: [s * (HALF_X + 0.95), 0.58, -0.3], finish: 'plaster' });
      wall.add(bevelBox(0.6, 0.14, 13.1, 0.05), 0x7a4a2c, { at: [s * (HALF_X + 0.95), 1.32, -0.3], finish: 'wood', roughness: 0.3 });
      for (let i = 0; i < 8; i++) panel(s * (HALF_X + 0.7), -5.4 + i * 1.5, 1.48, -s * Math.PI / 2);
    }
    // Moonlit windows in heavy curtains.
    for (const x of [-6.6, 6.6]) {
      wall.add(bevelBox(1.9, 3.1, 0.24, 0.05), 0x7a4a2c, { at: [x, 3.2, bz + 0.18], finish: 'wood' });
      wall.add(new THREE.BoxGeometry(1.56, 2.76, 0.2), 0x9fc0ff, { at: [x, 3.2, bz + 0.24], roughness: 0.1, glow: 0.9, paint: (c, _x, y) => void c.multiplyScalar(0.6 + 0.6 * smooth(y, -1.3, 1.3)) });
      for (const k of [-0.26, 0.26]) wall.add(new THREE.BoxGeometry(0.07, 2.76, 0.26), 0x5a321f, { at: [x + k * 1, 3.2, bz + 0.26] });
      for (const k of [-0.7, 0, 0.7]) wall.add(new THREE.BoxGeometry(1.56, 0.07, 0.26), 0x5a321f, { at: [x, 3.2 + k, bz + 0.26] });
      for (const s of [-1, 1]) {
        const cloth = new THREE.CylinderGeometry(0.42, 0.42, 3.6, 72, 28);
        const p = cloth.getAttribute('position');
        for (let i = 0; i < p.count; i++) {
          const [px, y, pz] = [p.getX(i), p.getY(i), p.getZ(i)];
          const a = Math.atan2(pz, px);
          const tie = 1 - 0.5 * Math.exp(-(((y + 0.55) / 0.42) ** 2));
          const k = (1 + 0.16 * Math.sin(a * 9 + y * 0.6)) * tie;
          p.setXYZ(i, px * k * 1.15 + s * (1 - tie) * 0.3, y, pz * k * 0.55);
        }
        cloth.computeVertexNormals();
        wall.add(cloth, 0x7f1f3a, { at: [x + s * 1.12, 3.1, bz + 0.52], finish: 'fabric', paint: (c, cx, _y, cz) => void c.multiplyScalar(0.62 + 0.5 * Math.abs(Math.sin(Math.atan2(cz, cx) * 4.5))) });
        wall.add(new THREE.TorusGeometry(0.27, 0.04, 10, 28), 0xd9a441, { ...BRASS, at: [x + s * 1.24, 2.52, bz + 0.52], rot: [Math.PI / 2, 0, 0], scale: [1.15, 0.6, 1] });
      }
      wall.add(new THREE.CylinderGeometry(0.06, 0.06, 3.6, 14), 0xd9a441, { ...BRASS, at: [x, 4.95, bz + 0.52], rot: [0, 0, Math.PI / 2] });
      wall.pair(new THREE.SphereGeometry(0.12, 18, 12), 0xd9a441, { ...BRASS, at: [Math.abs(x) + 1.85, 4.95, bz + 0.52] });
    }
    // Stone hearth in the middle.
    wall.add(bevelBox(3.1, 2.1, 0.7, 0.06), 0x6a6078, { at: [0, 1, bz + 0.45], finish: 'stone' });
    wall.add(bevelBox(1.7, 1.35, 0.5, 0.04), 0x120c16, { at: [0, 0.68, bz + 0.62] });
    wall.add(bevelBox(3.6, 0.2, 1, 0.06), 0x8a8098, { at: [0, 2.12, bz + 0.5], finish: 'stone' });
    wall.add(bevelBox(2.6, 0.12, 0.6, 0.05), 0x7a7088, { at: [0, 0.03, bz + 1.02], finish: 'stone' });
    for (const s of [-1, 1]) {
      wall.add(new THREE.CylinderGeometry(0.17, 0.2, 1.8, 24), 0x8a8098, { at: [s * 1.2, 0.95, bz + 0.86], finish: 'stone' });
      wall.add(new THREE.CylinderGeometry(0.1, 0.1, 0.9, 14), 0x5a3a26, { at: [s * 0.16, 0.2, bz + 0.9], rot: [Math.PI / 2, 0, s * 0.5 + Math.PI / 2], finish: 'wood', paint: (c, _x, y) => tint(c, 0xff5a1a, 0.6 - Math.abs(y)) , glow: 0.4 });
      const h = new Model();
      candelabrum(h, 0);
      const c = h.mesh();
      c.position.set(s * 1.35, 2.22, bz + 0.6);
      this.scene.add(c);
      for (const x of [-0.24, 0, 0.24]) this.candle(s * 1.35 + x, 2.22 + (x ? 0.66 : 0.74), bz + 0.6);
    }
    this.scene.add(wall.mesh());
    const fire = flame(1.15, 0xff6a1a);
    fire.position.set(0, 0.12, bz + 0.95);
    fire.scale.x = 1.5;
    this.scene.add(fire);
    this.glow(0xff7a2a, 9, 6.5, [0, 0.9, bz + 1.7]);
    this.glow(0xffa850, 3.5, 4.5, [-1.35, 3.1, bz + 1.2]);
    this.glow(0xffa850, 3.5, 4.5, [1.35, 3.1, bz + 1.2]);

    [-3.6, 0, 3.6].forEach((x, i) => {
      const p = portrait(i);
      p.position.set(x, i === 1 ? 3.95 : 3.3, bz + 0.28);
      p.rotation.z = [0.05, 0, -0.07][i];
      this.scene.add(p);
    });

    // Dusty furniture: hunters walk around it, the ghost floats right through.
    FURNITURE.forEach(([x, z, r], i) => {
      const f = furniture(i, r);
      f.position.set(x, 0, z);
      f.rotation.y = i * 0.9;
      this.scene.add(f);
      if (i === 0) {
        for (const k of [-0.24, 0, 0.24]) this.candle(x + k, 1.5 + (k ? 0 : 0.08), z);
        f.rotation.y = 0;
        this.glow(0xffa850, 3, 4, [x, 1.9, z]);
      }
      if (i === 4) this.glow(0x8a7aff, 2.6, 3.6, [x, 1.7, z]);
    });

    // Cobwebs and swags along the cornice, bookcases past the side walls.
    const trim = new Model();
    for (let i = 0; i < 6; i++) trim.add(ropeGeometry(sag([-8.4 + i * 2.8, H - 0.3, bz + 0.45], [-5.6 + i * 2.8, H - 0.3, bz + 0.45], 0.42), 0.045, 24), 0xd9a441, BRASS);
    for (const s of [-1, 1]) {
      for (let r = 0; r < 5; r++) strut(trim, [s * 8.4, H - 0.3, bz + 0.3], [s * (8.4 - Math.cos(r * 0.39) * 1.3), H - 0.3 - Math.sin(r * 0.39) * 1.3, bz + 0.34], 0.007, 0xc8c4e0, {}, 4);
      for (let k = 1; k < 5; k++) trim.add(new THREE.TorusGeometry(k * 0.27, 0.006, 4, 12, Math.PI / 2), 0xc8c4e0, { at: [s * 8.4, H - 0.3, bz + 0.33], rot: [0, 0, s > 0 ? Math.PI : -Math.PI / 2] });
    }
    this.scene.add(trim.mesh());
    const books: Placement[] = [];
    const cols = [0x8a2f3a, 0x2f5a7a, 0x3f6a45, 0xb0883a, 0x5a3a7a, 0x7a4a2a];
    const shelf = new Model();
    for (const s of [-1, 1]) {
      const x = s * (HALF_X + 2);
      for (let k = 0; k < 3; k++) {
        const z = -4.6 + k * 3.7;
        shelf.add(bevelBox(0.9, 2.3, 3.2, 0.04), 0x43241a, { at: [x + s * 0.14, 0.75, z], finish: 'wood' });
        for (let r = 0; r < 3; r++) {
          shelf.add(bevelBox(1, 0.07, 3.24, 0.02, 1), 0x6f4229, { at: [x, 0.02 + r * 0.72, z], finish: 'wood' });
        }
        // The top is what the camera sees: stacks of books and urns.
        for (let b = 0; b < 15; b++) {
          const n = noise2(b * 3.3 + k * 7, s * 5 + 9);
          books.push({ at: [x + s * 0.1, 1.98 + n * 0.12, z - 1.4 + b * 0.2], scale: [0.55, 0.42 + n * 0.3, 0.17], tint: cols[(b * 5 + k) % 6], rot: [b % 6 === 5 ? 0.3 : 0, 0, 0] });
        }
      }
    }
    this.scene.add(shelf.mesh(), copies(cachedModel('hunt-book', () => new Model().add(bevelBox(1, 1, 1, 0.08, 1), 0xffffff, { finish: 'fabric', paint: (c, _x, y) => { if (Math.abs(Math.abs(y) - 0.32) < 0.05) c.setHex(0xffd27a); } })), books));
    this.scene.add(
      motes({ count: 130, color: 0xb8c0ff, size: 0.045, box: [8, 2.4, 6], at: [0, 2.2, 0], drift: [0.08, 0.03, 0.05], glow: 0.8, blink: 0.5 }),
      this.zaps.mesh,
    );
  }

  private candle(x: number, y: number, z: number): void {
    const f = flame(0.26, 0xffa030);
    f.position.set(x, y, z);
    this.scene.add(f);
  }

  /** Candle and hearth light that wavers. */
  private glow(color: number, power: number, reach: number, at: [number, number, number]): void {
    const light = lamp(color, power, reach, at);
    this.flickers.push({ light, base: power, seed: at[0] * 3 + at[2] });
    this.scene.add(light);
  }

  private renderScore(): void {
    this.board.textContent = `Zaps: ${'⚡'.repeat(this.hits)}${'·'.repeat(HITS - this.hits)}`;
  }

  private forward(p: MinigamePlayer): THREE.Vector3 {
    const r = p.character.rotation.y;
    return new THREE.Vector3(Math.sin(r), 0, Math.cos(r));
  }

  /** Is the ghost inside this hunter's flashlight beam (within `range`)? */
  private inBeam(p: MinigamePlayer, range: number): boolean {
    if ((p.data.stun as number) > 0) return false;
    const d = this.solo.character.position.clone().sub(p.character.position).setY(0);
    const len = d.length();
    if (len > range) return false;
    if (len < 0.7) return true;
    return d.divideScalar(len).dot(this.forward(p)) > Math.cos(BEAM_ANGLE + 0.1);
  }

  /** Hunters swing their flashlights at a capped turn speed, so a darting ghost can slip out. */
  private turn(p: MinigamePlayer, dir: THREE.Vector3, dt: number): void {
    if (dir.lengthSq() < 0.01) return;
    const r = p.character.rotation;
    const diff = Math.atan2(Math.sin(Math.atan2(dir.x, dir.z) - r.y), Math.cos(Math.atan2(dir.x, dir.z) - r.y));
    r.y += THREE.MathUtils.clamp(diff, -TURN * dt, TURN * dt);
  }

  /** Fire a spark ball along the flashlight beam. */
  private zap(p: MinigamePlayer): void {
    p.data.zap = ZAP_COOL;
    // CPUs misjudge the lead a bit differently every shot.
    p.data.leadK = this.game.rng.range(-1, 1.2);
    const mesh = new THREE.Mesh(boltGeo, boltMat);
    mesh.add(glowSprite(0x6fdcff, 1.5, 0.9));
    mesh.position.copy(p.character.position).addScaledVector(this.forward(p), 0.6).setY(0.9);
    this.scene.add(mesh);
    this.sparks.push({ mesh, vel: this.forward(p).multiplyScalar(SPARK_SPEED), left: ZAP_RANGE / SPARK_SPEED, from: p });
    this.game.audio.play('pop');
  }

  private moveSparks(dt: number): void {
    const g = this.solo.character.position;
    for (const s of [...this.sparks]) {
      s.mesh.position.addScaledVector(s.vel, dt);
      s.left -= dt;
      const hit = this.safe <= 0 && Math.hypot(s.mesh.position.x - g.x, s.mesh.position.z - g.z) < SPARK_HIT;
      this.zaps.emit(s.mesh.position, { count: hit ? 40 : 1, color: [0x8fe8ff, 0xffffff, 0xb89aff], size: hit ? 0.16 : 0.08, speed: hit ? 6 : 0.6, lift: hit ? 6 : 0.6, gravity: hit ? 10 : 1, life: hit ? 0.7 : 0.3 });
      if (hit) {
        this.hits++;
        s.from.data.zaps = ((s.from.data.zaps as number | undefined) ?? 0) + 1;
        this.safe = SAFE;
        this.renderScore();
        this.solo.character.setExpression('surprised');
        this.game.audio.play('boom');
        // Knocked back along the spark's path.
        this.solo.data.knock = s.vel.clone().setY(0).normalize().multiplyScalar(7);
        if (this.hits >= HITS) this.finish(this.hunters);
      }
      if (hit || s.left <= 0) {
        this.scene.remove(s.mesh);
        this.sparks.splice(this.sparks.indexOf(s), 1);
      }
    }
  }

  /** Where a spark from this hunter would meet the ghost if it keeps going (what CPUs aim at). */
  private leadPoint(p: MinigamePlayer): THREE.Vector3 {
    const g = this.solo.character.position;
    const t = g.distanceTo(p.character.position) / SPARK_SPEED;
    return g.clone().addScaledVector(this.ghostVel, t * ((p.data.leadK as number | undefined) ?? 0.6));
  }

  /** CPU ghost: drift away from hunters, dodge beams, Boo anyone who corners it. */
  private cpuGhost(): { dir: THREE.Vector3; boo: boolean } {
    const g = this.solo.character.position;
    const dir = new THREE.Vector3(Math.sin(this.t * 0.9) * 0.4, 0, Math.cos(this.t * 0.7) * 0.4);
    let boo = false;
    for (const h of this.hunters) {
      const away = g.clone().sub(h.character.position).setY(0);
      const d = Math.max(0.3, away.length());
      const stunned = (h.data.stun as number) > 0;
      if (stunned) continue;
      let w = 4 / (d * d);
      if (this.inBeam(h, BEAM_RANGE)) {
        w *= 3;
        // Slip sideways out of the beam rather than straight down it.
        const side = new THREE.Vector3(-away.z, 0, away.x).normalize();
        if (side.dot(new THREE.Vector3(-g.x, 0, -g.z)) < 0) side.negate();
        dir.addScaledVector(side, 1.2);
      }
      dir.addScaledVector(away.normalize(), w);
      if (d < BOO_RADIUS - 0.4) boo = true;
    }
    // Sidestep sparks flying this way.
    for (const s of this.sparks) {
      const to = g.clone().sub(s.mesh.position).setY(0);
      const d = to.length();
      if (d > 3.5 || to.dot(s.vel) <= 0) continue;
      const side = new THREE.Vector3(-s.vel.z, 0, s.vel.x).normalize();
      if (side.dot(to) < 0) side.negate();
      dir.addScaledVector(side, 3 / Math.max(0.8, d));
    }
    // Walls are dead ends: pull back toward the middle near the edges.
    if (Math.abs(g.x) > HALF_X - 2) dir.x -= Math.sign(g.x) * (Math.abs(g.x) - (HALF_X - 2)) * 1.2;
    if (Math.abs(g.z) > HALF_Z - 1.6) dir.z -= Math.sign(g.z) * (Math.abs(g.z) - (HALF_Z - 1.6)) * 1.2;
    const len = dir.length();
    return { dir: len > 1 ? dir.divideScalar(len) : dir, boo };
  }

  /** CPU hunter: chase the last sighting or clue, otherwise sweep the room. */
  private cpuHunter(p: MinigamePlayer, dt: number): { dir: THREE.Vector3; fire: boolean } {
    const pos = p.character.position;
    const goal = p.data.goal as THREE.Vector3;
    let target: THREE.Vector3;
    if (this.seenAge < 1.5) {
      // Fan out around the sighting instead of piling up in one spot.
      const k = this.hunters.indexOf(p) - 1;
      target = this.lastSeen.clone().add(new THREE.Vector3(k * 2.2, 0, Math.abs(k) * 0.8));
    } else {
      if (pos.distanceTo(goal) < 1) goal.set(this.game.rng.range(-HALF_X + 1, HALF_X - 1), 0, this.game.rng.range(-HALF_Z + 1, HALF_Z - 1));
      target = goal;
    }
    const to = target.clone().sub(pos).setY(0);
    const d = to.length();
    const dir = d > 0.01 ? to.divideScalar(d) : to;
    // Close in to zapping range, then mostly just turn to aim.
    if (this.seenAge < 1.5 && d < ZAP_RANGE - 1) dir.multiplyScalar(0.15);
    for (const [x, z, r] of FURNITURE) {
      const away = new THREE.Vector3(pos.x - x, 0, pos.z - z);
      const ad = away.length();
      if (ad < r + 0.9) dir.addScaledVector(away.normalize(), (r + 0.9 - ad) * 1.5);
    }
    // Hold the ghost in the beam a moment before zapping (reaction time).
    p.data.lock = this.inBeam(p, ZAP_RANGE) && this.safe <= 0 ? (p.data.lock as number) + dt : 0;
    const lead = this.leadPoint(p).sub(pos).setY(0).normalize();
    const fire = (p.data.lock as number) > (p.data.react as number) && lead.dot(this.forward(p)) > Math.cos(0.15);
    return { dir, fire };
  }

  play(dt: number): void {
    const solo = this.solo;
    const g = solo.character.position;
    this.safe = Math.max(0, this.safe - dt);
    this.booCool = Math.max(0, this.booCool - dt);

    let gdir: THREE.Vector3;
    let boo: boolean;
    if (solo.controller) {
      gdir = stick(solo);
      boo = solo.controller.pressed('a');
    } else ({ dir: gdir, boo } = this.cpuGhost());
    const knock = solo.data.knock as THREE.Vector3 | undefined;
    if (knock) {
      g.addScaledVector(knock, dt);
      knock.multiplyScalar(Math.max(0, 1 - dt * 5));
      if (knock.length() < 0.2) solo.data.knock = undefined;
    }
    const before = g.clone();
    g.addScaledVector(gdir, GHOST_SPEED * dt);
    g.x = THREE.MathUtils.clamp(g.x, -HALF_X, HALF_X);
    g.z = THREE.MathUtils.clamp(g.z, -HALF_Z, HALF_Z);
    if (dt > 0) this.ghostVel.copy(g).sub(before).divideScalar(dt);
    face(solo, gdir, dt);
    if (boo && this.booCool <= 0) {
      this.booCool = BOO_COOL;
      this.booFlash = 0.5;
      this.game.audio.play('jump');
      for (const h of this.hunters) {
        if (h.character.position.distanceTo(g) < BOO_RADIUS) {
          h.data.stun = STUN;
          h.character.setExpression('surprised');
        }
      }
    }
    this.dripT += dt;
    if (this.dripT >= DRIP) {
      this.dripT = 0;
      const mesh = new THREE.Mesh(dripGeo, new THREE.MeshBasicMaterial({ color: new THREE.Color(0x5affa0).multiplyScalar(1.5), transparent: true, opacity: 0.8, depthWrite: false }));
      mesh.rotation.x = -Math.PI / 2;
      mesh.position.set(g.x, 0.03, g.z);
      this.scene.add(mesh);
      this.drips.push({ mesh, age: 0 });
      // A fresh drip tells CPU hunters roughly where to look.
      if (this.seenAge > 1) {
        this.lastSeen.set(g.x, 0, g.z);
        this.seenAge = 1;
      }
    }

    for (const h of this.hunters) {
      const c = h.character;
      h.data.zap = Math.max(0, (h.data.zap as number) - dt);
      if ((h.data.stun as number) > 0) {
        h.data.stun = (h.data.stun as number) - dt;
        c.rotation.y += dt * 10;
        c.pose = 'sulk';
        continue;
      }
      let dir: THREE.Vector3;
      let fire: boolean;
      if (h.controller) {
        dir = stick(h);
        fire = h.controller.pressed('a');
      } else ({ dir, fire } = this.cpuHunter(h, dt));
      c.position.addScaledVector(dir, HUNTER_SPEED * dt);
      c.position.x = THREE.MathUtils.clamp(c.position.x, -HALF_X, HALF_X);
      c.position.z = THREE.MathUtils.clamp(c.position.z, -HALF_Z, HALF_Z);
      for (const [x, z, r] of FURNITURE) {
        const away = new THREE.Vector3(c.position.x - x, 0, c.position.z - z);
        if (away.length() < r + 0.35) c.position.set(x, 0, z).addScaledVector(away.normalize(), r + 0.35);
      }
      // CPUs turn toward a ghost they can see even while standing still.
      const aim = !h.controller && this.seenAge < 1.5 ? (this.lit ? this.leadPoint(h) : this.lastSeen.clone()).sub(c.position).setY(0).normalize() : dir;
      this.turn(h, aim, dt);
      moveAnim(h, dir.length());
      c.setExpression('determined');
      if (fire && (h.data.zap as number) <= 0) {
        this.zap(h);
      }
    }
    separate(this.hunters, 0.42);
    this.moveSparks(dt);
    if (this.winners) return;

    // Right after a zap the ghost slips away unseen.
    this.lit = this.safe <= 0 && this.hunters.some((h) => this.inBeam(h, BEAM_RANGE));
    this.seenAge += dt;
    if (this.lit) {
      this.lastSeen.set(g.x, 0, g.z);
      this.seenAge = 0;
    }
  }

  animate(dt: number): void {
    super.animate(dt);
    sceneryClock.value = this.t;
    this.scene.environmentIntensity = 0.22;
    this.zaps.update(dt);
    for (const f of this.flickers) f.light.intensity = f.base * (0.86 + 0.1 * Math.sin(this.t * 11 + f.seed) + 0.08 * Math.sin(this.t * 23.7 + f.seed * 2));
    const solo = this.solo;
    const g = solo.character.position;
    this.ghost.position.set(g.x, 0.15 + Math.sin(this.t * 3) * 0.12, g.z);
    this.ghost.rotation.y = solo.character.rotation.y;
    this.booFlash = Math.max(0, this.booFlash - dt);
    // Faint shimmer in the dark; plain as day in a flashlight; flickers when zapped.
    const finished = solo.character.visible;
    let target = this.lit || this.booFlash > 0 ? 0.92 : 0.06;
    if (this.safe > SAFE - 0.5) target = Math.sin(this.t * 40) > 0 ? 0.9 : 0.2;
    this.ghost.visible = !finished;
    this.ghost.traverse((o) => {
      if (o instanceof THREE.Mesh) {
        const m = o.material as THREE.Material;
        m.opacity += (target - m.opacity) * Math.min(1, dt * 10);
      }
    });
    const k = this.booFlash / 0.5;
    (this.booRing.material as THREE.MeshBasicMaterial).opacity = k * 0.8;
    this.booRing.scale.setScalar(BOO_RADIUS * (1 - k * 0.6));
    this.booRing.position.set(g.x, 0.05, g.z);
    for (const h of this.hunters) {
      const b = this.beams.get(h)!;
      const on = (h.data.stun as number) <= 0;
      b.light.visible = on;
      b.cone.visible = on;
    }
    for (const s of this.sparks) s.mesh.scale.setScalar((1 + Math.sin(this.t * 50) * 0.25) * Math.max(0.05, Math.min(1, s.left / 0.15)));
    for (const d of [...this.drips]) {
      d.age += dt;
      (d.mesh.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 0.8 - d.age * 0.3);
      if (d.age > 2.7) {
        this.scene.remove(d.mesh);
        this.drips.splice(this.drips.indexOf(d), 1);
      }
    }
  }

  protected standing(p: MinigamePlayer): number | number[] {
    return (p.data.zaps as number | undefined) ?? 0;
  }

  timeout(): number[] {
    return [this.solo.seat];
  }
}

export const ghostHunt: MinigameDef = {
  id: 'ghosthunt',
  name: 'Ghost Hunt',
  kind: '1v3',
  song: ghostTheme,
  rules: 'Ghost: you are nearly invisible! Dodge the flashlights and Boo hunters who get close until time runs out. Hunters: sweep your flashlights to reveal the ghost and zap it 3 times to win.',
  controls: 'Ghost: stick to float, A to Boo · Hunters: stick to walk and aim, A to zap',
  create: () => new GhostHunt(),
};
