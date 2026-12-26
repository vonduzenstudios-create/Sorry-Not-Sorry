import * as THREE from 'three';
import { tankTheme } from '../audio/songs/sledTank';
import { cachedModel, Model } from '../render/model';
import { css } from '../render/palette';
import { bevelBox, bevelCylinder } from '../render/refine';
import { blend, block, carve, limb, overlap, plane, type Sdf } from '../render/sculpt';
import { mixedSurface } from '../render/toon';
import { stick } from './common';
import { barrel, Bursts, copies, crate, deepen, grassTuft, ground, Motes, noise2, rectDist, rock, smooth, spots, stage } from './setdressing';
import { Minigame, type MinigameDef, type MinigamePlayer } from './types';

const HALF_X = 12;
const HALF_Z = 8;
const TANK_R = 1.1;
const DRIVE = 4.6;
const TURN = 2.4;
const AIM = 2.6;
const SHELL_SPEED = 15;
const RELOAD = 1.1;
const HP = 5;
/** Crates as [x, z, half size]: a mirrored layout so neither side has the edge. */
const CRATES: [number, number, number][] = [
  [0, 0, 1],
  [-5, -4, 0.8],
  [5, 4, 0.8],
  [-5, 4, 0.8],
  [5, -4, 0.8],
  [0, -6, 0.7],
  [0, 6, 0.7],
];

interface Tank {
  team: number;
  driver: MinigamePlayer;
  gunner: MinigamePlayer;
  hull: THREE.Group;
  turret: THREE.Group;
  /** Hull yaw and turret aim, both in world space. */
  yaw: number;
  aim: number;
  vel: THREE.Vector3;
  hp: number;
  reload: number;
  flash: number;
  /** CPU gunner's aim error for the next shot. */
  miss: number;
  /** CPU driver's preferred circling direction. */
  orbit: number;
  treads: Tread[];
  lastYaw: number;
}

interface Tread {
  links: THREE.InstancedMesh;
  side: number;
  /** Distance rolled. */
  roll: number;
}

interface Shell {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  team: number;
}

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
/** Yaw that points a +Z-facing object along a direction. */
const yawOf = (x: number, z: number) => Math.atan2(x, z);
const turnToward = (from: number, to: number, max: number) => from + THREE.MathUtils.clamp(wrap(to - from), -max, max);

const GUNMETAL = 0x59606f;
const BRASS = 0xe0a63c;
const HAZARD = 0xf2c230;

/** Tread loop: two half circles joined by straights. Radius, half length, link count. */
const LOOP_R = 0.27;
const LOOP_L = 0.86;
const LINKS = 26;
const LOOP = LOOP_L * 4 + LOOP_R * Math.PI * 2;

/** Sculpted armor: sloped nose, rounded deck, an open driver's hatch, fenders over the treads. */
function hullModel(color: number): THREE.Mesh {
  return cachedModel(`tt-hull:${color}`, () => {
    const m = new Model();
    const body: Sdf = carve(
      0.05,
      overlap(0.12, block([0, 0.6, 0], [0.68, 0.33, 1.06], 0.14), plane([0, 0.75, 0.66], 1.03), plane([0, -0.6, 0.8], 0.72), plane([0, 0.7, -0.7], 1.06)),
      limb([0, 0.75, 0.55], [0, 1.3, 0.55], 0.33),
    );
    const dark = new THREE.Color(color).multiplyScalar(0.62);
    const stripe = new THREE.Color(0xfff0d4);
    m.sculpt(body, color, {
      cell: 0.045, min: [-0.75, 0.2, -1.15], max: [0.75, 1.0, 1.15], roughness: 0.42,
      paint: (c, x, y) => {
        if (y < 0.42) c.lerp(dark, 0.8);
        if (Math.abs(Math.abs(x) - 0.46) < 0.05 && y > 0.7) c.copy(stripe);
      },
    });
    m.add(new THREE.TorusGeometry(0.34, 0.045, 12, 40).rotateX(Math.PI / 2), GUNMETAL, { at: [0, 0.93, 0.55], finish: 'metal' });
    for (const s of [-1, 1]) {
      // Fenders, side skirts and rivets.
      m.add(bevelBox(0.5, 0.07, 2.36, 0.03), color, { at: [s * 0.92, 0.68, 0], roughness: 0.42 });
      m.add(bevelBox(0.3, 0.03, 0.62, 0.012, 1), 0xfff0d4, { at: [s * 0.92, 0.715, 0.78], roughness: 0.5 });
      m.add(bevelBox(0.34, 0.16, 0.7, 0.05), dark.getHex(), { at: [s * 0.92, 0.78, -0.55], roughness: 0.5 });
      m.add(bevelBox(0.1, 0.05, 0.08, 0.02, 1), BRASS, { at: [s * 0.92, 0.87, -0.55], finish: 'metal' });
      m.add(bevelBox(0.07, 0.18, 1.8, 0.03), dark.getHex(), { at: [s * 1.14, 0.6, 0], roughness: 0.5 });
      for (let i = 0; i < 6; i++) m.add(new THREE.SphereGeometry(0.03, 10, 7), BRASS, { at: [s * 1.18, 0.6, -0.75 + i * 0.3], finish: 'metal' });
      // Headlamps with brass rims.
      m.add(bevelCylinder(0.13, 0.1, 0.16, 28, 0.03).rotateX(Math.PI / 2), BRASS, { at: [s * 0.5, 0.7, 1.05], finish: 'metal', roughness: 0.25 });
      m.add(new THREE.SphereGeometry(0.1, 20, 12), 0xfff3c0, { at: [s * 0.5, 0.7, 1.12], scale: [1, 1, 0.45], glow: 1.5 });
      // Twin exhausts at the back.
      m.add(new THREE.CapsuleGeometry(0.075, 0.5, 6, 18), GUNMETAL, { at: [s * 0.42, 1.0, -0.98], rot: [-0.25, 0, 0], finish: 'metal' });
      m.add(new THREE.TorusGeometry(0.075, 0.02, 8, 24).rotateX(Math.PI / 2), BRASS, { at: [s * 0.42, 1.28, -1.05], finish: 'metal' });
      // Road wheels.
      for (let i = 0; i < 4; i++) {
        const r = i === 0 || i === 3 ? 0.2 : 0.17;
        m.add(bevelCylinder(r, r, 0.36, 28, 0.03).rotateZ(Math.PI / 2), 0x3a3f4c, { at: [s * 0.92, 0.28, -0.8 + i * 0.533], roughness: 0.6 });
        m.add(bevelCylinder(r * 0.55, r * 0.6, 0.42, 24, 0.03).rotateZ(Math.PI / 2), color, { at: [s * 0.92, 0.28, -0.8 + i * 0.533], roughness: 0.4 });
        m.add(new THREE.SphereGeometry(0.04, 12, 8), BRASS, { at: [s * 1.14, 0.28, -0.8 + i * 0.533], finish: 'metal' });
      }
    }
    // Engine grille, tow hook, stowed bedroll and jerrycan.
    for (let i = 0; i < 5; i++) m.add(bevelBox(0.62, 0.035, 0.05, 0.012, 1), 0x2f333f, { at: [0, 0.95, -0.98 + i * 0.09], finish: 'metal' });
    m.add(new THREE.CapsuleGeometry(0.11, 0.7, 6, 18).rotateZ(Math.PI / 2), 0xc9a46a, { at: [0, 0.68, -1.2], finish: 'fabric' });
    for (const x of [-0.22, 0.22]) m.add(new THREE.TorusGeometry(0.115, 0.018, 8, 24).rotateY(Math.PI / 2), 0x5a3a28, { at: [x, 0.68, -1.2] });
    m.add(new THREE.TorusGeometry(0.09, 0.03, 10, 24), GUNMETAL, { at: [0, 0.42, 1.06], finish: 'metal' });
    return m;
  });
}

function turretModel(color: number): THREE.Mesh {
  return cachedModel(`tt-turret:${color}`, () => {
    const m = new Model();
    m.add(bevelCylinder(0.62, 0.68, 0.12, 48, 0.03), GUNMETAL, { at: [0, 0.03, 0], finish: 'metal' });
    // A low dome with a cheek block for the gun, and a well the gunner stands in.
    const dome: Sdf = carve(0.05, overlap(0.06, blend(0.16, (x, y, z) => (Math.sqrt((x / 0.62) ** 2 + ((y - 0.05) / 0.42) ** 2 + (z / 0.62) ** 2) - 1) * 0.42, block([0, 0.24, 0.5], [0.26, 0.17, 0.24], 0.08)), (_x, y) => 0.06 - y), limb([0, 0.25, -0.25], [0, 0.9, -0.25], 0.3));
    m.sculpt(dome, color, { cell: 0.04, min: [-0.7, 0.02, -0.7], max: [0.7, 0.5, 0.82], roughness: 0.42 });
    m.add(new THREE.TorusGeometry(0.31, 0.04, 12, 40).rotateX(Math.PI / 2), GUNMETAL, { at: [0, 0.42, -0.25], rot: [0.12, 0, 0], finish: 'metal' });
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2 + 0.3;
      m.add(new THREE.SphereGeometry(0.028, 10, 7), BRASS, { at: [Math.cos(a) * 0.62, 0.13, Math.sin(a) * 0.62], finish: 'metal' });
    }
    // Stepped barrel with a flared brass muzzle.
    const pts = [[0, 0], [0.17, 0], [0.18, 0.12], [0.13, 0.16], [0.12, 0.62], [0.15, 0.65], [0.15, 0.74], [0.115, 0.78], [0.11, 1.02], [0.15, 1.05], [0.19, 1.2], [0.18, 1.26], [0.12, 1.26], [0.1, 1.1], [0, 1.1]].map(([x, y]) => new THREE.Vector2(x, y));
    m.add(new THREE.LatheGeometry(pts, 36).rotateX(Math.PI / 2), 0x4b5262, { at: [0, 0.25, 0.44], finish: 'metal', paint: (c, _x, _y, z) => void ((z > 1.03 || (z > 0.63 && z < 0.76)) && c.setHex(BRASS)) });
    // Pennant whip.
    m.add(new THREE.CylinderGeometry(0.012, 0.018, 1, 8), 0x2f333f, { at: [-0.45, 0.65, -0.38], rot: [-0.15, 0, 0.1] });
    const flag = new THREE.Shape([new THREE.Vector2(0, 0), new THREE.Vector2(-0.42, 0.13), new THREE.Vector2(0, 0.26)]);
    m.add(new THREE.ExtrudeGeometry(flag, { depth: 0.015, bevelEnabled: false }), 0xfff0d4, { at: [-0.5, 0.88, -0.45], finish: 'fabric' });
    return m;
  });
}

const linkModel = () =>
  cachedModel('tt-link', () => {
    const m = new Model();
    m.add(bevelBox(0.42, 0.06, 0.17, 0.02, 1), 0x2f333d, { roughness: 0.7 });
    m.add(bevelBox(0.38, 0.05, 0.05, 0.015, 1), 0x4a505e, { at: [0, 0.045, 0], finish: 'metal', roughness: 0.5 });
    return m;
  });

/** Iron-banded shot with a glowing core seam. */
const shellModel = () =>
  cachedModel('tt-shell', () => {
    const m = new Model();
    m.add(new THREE.SphereGeometry(0.22, 28, 18), 0x3a3f4d, { finish: 'metal', roughness: 0.3 });
    m.add(new THREE.TorusGeometry(0.215, 0.035, 10, 36), 0xff8a2a, { glow: 1.6 });
    m.add(new THREE.TorusGeometry(0.215, 0.03, 10, 36).rotateY(Math.PI / 2), BRASS, { finish: 'metal' });
    return m;
  });

/** Ribbed desert cactus with arms and blossoms. */
function cactus(seed: number): THREE.Mesh {
  return cachedModel(`tt-cactus:${seed}`, () => {
    const m = new Model();
    const arm = (pts: [number, number, number][], r: number) => {
      const curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)));
      const geo = new THREE.TubeGeometry(curve, 14, r, 32);
      const pos = geo.getAttribute('position');
      const nor = geo.getAttribute('normal');
      const uv = geo.getAttribute('uv');
      for (let i = 0; i < pos.count; i++) {
        const k = -Math.abs(Math.sin(uv.getY(i) * Math.PI * 8)) * r * 0.2;
        pos.setXYZ(i, pos.getX(i) + nor.getX(i) * k, pos.getY(i) + nor.getY(i) * k, pos.getZ(i) + nor.getZ(i) * k);
      }
      geo.computeVertexNormals();
      m.add(geo, 0x4f9150, { roughness: 0.7 });
      const end = pts[pts.length - 1];
      m.add(new THREE.SphereGeometry(r * 0.94, 24, 14), 0x62a65a, { at: end, scale: [1, 0.8, 1], roughness: 0.7 });
      m.add(new THREE.IcosahedronGeometry(r * 0.35, 1), 0xf0567a, { at: [end[0], end[1] + r * 0.8, end[2]] });
    };
    arm([[0, -0.2, 0], [0.02, 1, 0], [0, 2.1, 0]], 0.3);
    arm([[0.1, 0.9, 0], [0.62, 0.95, 0], [0.72, 1.25, 0], [0.72, 1.75, 0]], 0.18);
    if (seed) arm([[-0.1, 0.65, 0], [-0.55, 0.7, 0.05], [-0.65, 0.95, 0.05], [-0.65, 1.3, 0.05]], 0.16);
    return m;
  });
}

/** Canvas field tent. */
function tent(color: number): THREE.Mesh {
  return cachedModel(`tt-tent:${color}`, () => {
    const m = new Model();
    const sheet = new THREE.Shape([new THREE.Vector2(-1.5, 0), new THREE.Vector2(0, 1.9), new THREE.Vector2(1.5, 0), new THREE.Vector2(1.3, 0), new THREE.Vector2(0, 1.68), new THREE.Vector2(-1.3, 0)]);
    const pale = new THREE.Color(0xf2e2c0);
    m.add(new THREE.ExtrudeGeometry(sheet, { depth: 2.6, bevelEnabled: false, steps: 24 }), color, { at: [0, 0, -1.3], finish: 'fabric', paint: (c, _x, _y, z) => void (Math.floor(z / 0.44) % 2 && c.copy(pale)) });
    m.add(new THREE.CapsuleGeometry(0.06, 3, 4, 14).rotateX(Math.PI / 2), 0x7a5030, { at: [0, 1.92, 0], finish: 'wood', grain: 'z' });
    for (const z of [-1.35, 1.35]) m.add(new THREE.CylinderGeometry(0.05, 0.05, 1.95, 12), 0x7a5030, { at: [0, 0.95, z], finish: 'wood' });
    m.add(bevelBox(1.1, 0.25, 1.9, 0.1), 0x55708a, { at: [0, 0.15, 0], finish: 'fabric' });
    return m;
  });
}

/**
 * 2 vs 2 tank duel. Each team shares one tank: one player drives, the other
 * swings the turret and fires. Knock out the other tank's armor to win.
 */
class TankTangle extends Minigame {
  readonly timeLimit = 50;
  private tanks: Tank[] = [];
  private shells: Shell[] = [];
  private bursts = new Bursts(this.scene);
  private motes!: Motes;
  private board!: HTMLDivElement;
  private teamColors: number[] = [];

  protected setup(): void {
    this.buildCanyon();

    this.teamColors = [0, 1].map((t) => this.players.find((p) => p.team === t)!.character.def.colors.accent);
    for (const team of [0, 1]) {
      const [driver, gunner] = this.players.filter((p) => p.team === team);
      const tank = this.buildTank(team, driver, gunner);
      this.tanks.push(tank);
    }
    // Set a little low in the frame, so the score strip doesn't hide the far crates.
    this.camera.position.set(0, 22, 14.4);
    this.camera.lookAt(0, 0, -0.3);
    this.board = document.createElement('div');
    this.board.className = 'mg-score panel';
    this.overlay.appendChild(this.board);
    this.renderScore();
  }

  /** A proving ground on the floor of a red rock canyon. */
  private buildCanyon(): void {
    const s = this.scene;
    stage(s, { sky: [0x3f9ad8, 0xffdca8], sun: 0xffe6c0, power: 3.3, from: [-7, 13, 7], fill: [0xc8e0ff, 0xc07a4a, 0.55], extent: 17, fog: [0xe8b080, 45, 130] });
    const out = (x: number, z: number) => rectDist(x, z, HALF_X + 0.6, HALF_Z + 0.6, 0.5);
    const height = (x: number, z: number) => {
      const d = out(x, z);
      if (d < 0) return 0;
      // Terraced cliffs on three sides; the camera side stays low.
      const open = 1 - smooth(z, 3, 9);
      const wander = noise2(x * 0.22 + 4, z * 0.22) * 3.4;
      const up = smooth(d + wander, 3.6, 10) * 6.5 * open;
      const terrace = Math.floor(up / 1.3) * 1.3 + smooth(up % 1.3, 0.9, 1.3) * 1.3;
      return terrace + noise2(x * 0.8, z * 0.8) * 0.35 * smooth(d, 0, 1.5) - 0.02;
    };
    const bands = [0xc8623a, 0xe08a52, 0xb04a34, 0xeaa868, 0xd0704a].map((c) => new THREE.Color(c));
    const sand = new THREE.Color(0xe0a868);
    s.add(ground({
      size: [64, 44], at: [0, -6], cell: 0.24, height, color: 0xd99a5c, finish: 'stone',
      paint: (c, x, y, z) => {
        const wob = y + noise2(x * 0.7, z * 0.7) * 0.4;
        c.lerp(sand, noise2(x * 0.9, z * 0.9) * 0.6);
        if (y > 0.5) c.lerp(bands[Math.floor(Math.max(0, wob) / 0.42) % 5], 0.85);
      },
    }));
    // The arena floor: hard-packed sand with old tread marks.
    const rut = new THREE.Color(0xa8713f);
    const pale = new THREE.Color(0xecd2a4);
    const track = (x: number, z: number, cx: number, cz: number, rx: number, rz: number) => {
      const r = Math.hypot((x - cx) / rx, (z - cz) / rz);
      const off = Math.abs(Math.abs((r - 1) * Math.min(rx, rz)) - 0.75);
      return off < 0.2 && Math.sin(Math.atan2(z - cz, x - cx) * Math.max(rx, rz) * 14) > -0.35;
    };
    s.add(ground({
      size: [HALF_X * 2 + 0.6, HALF_Z * 2 + 0.6], cell: 0.085, color: 0xd9b27e,
      height: (x, z) => 0.035 + (track(x, z, 0, 0, 8.6, 5.6) || track(x, z, -3, 0.5, 5, 3) ? -0.02 : 0),
      paint: (c, x, _y, z) => {
        c.lerp(pale, smooth(noise2(x * 0.45, z * 0.45), 0.35, 0.85) * 0.6);
        if (track(x, z, 0, 0, 8.6, 5.6) || track(x, z, -3, 0.5, 5, 3)) c.lerp(rut, 0.5);
        c.lerp(rut, smooth(rectDist(x, z, HALF_X, HALF_Z), -1.4, 0) * 0.4);
      },
    }));

    // Ramparts of squared stone with sandbag nests at the corners.
    const wall = new Model();
    const brick = (x: number, z: number, w: number, d: number, i: number) => {
      const h = 0.72 + ((i * 5) % 4) * 0.05;
      wall.add(bevelBox(w - 0.03, h, d, 0.07, 2), [0xb8683f, 0xc87c4c, 0xa85a38][i % 3], { at: [x, h / 2, z], finish: 'stone' });
      if (i % 4 === 0) wall.add(bevelBox(w * 0.8, 0.12, d * 0.8, 0.05, 1), 0xe0a068, { at: [x, h + 0.05, z], finish: 'stone' });
    };
    for (const side of [-1, 1]) {
      for (let i = 0; i < 24; i++) brick(-HALF_X + 0.5 + i, side * (HALF_Z + 0.32), 1, 0.62, i + (side > 0 ? 2 : 0));
      for (let i = 0; i < 16; i++) brick(side * (HALF_X + 0.32), -HALF_Z + 0.5 + i, 0.62, 1, i + (side > 0 ? 1 : 0));
      for (const z of [-1, 1]) {
        for (let k = 0; k < 9; k++) {
          const [row, n] = k < 5 ? [0, k] : [1, k - 4.5];
          const a = (n / 4) * (Math.PI / 2);
          wall.add(new THREE.CapsuleGeometry(0.2, 0.42, 6, 16).rotateZ(Math.PI / 2), k % 2 ? 0xd8bc84 : 0xc8a870, { at: [side * (HALF_X + 0.9 - Math.cos(a) * 1.2), 0.2 + row * 0.32, z * (HALF_Z + 0.9 - Math.sin(a) * 1.2)], rot: [0, side * z * (Math.PI / 2 - a), 0], scale: [1, 0.85, 1.15], finish: 'fabric' });
        }
        // Striped corner beacons.
        const at = [side * (HALF_X + 0.75), z * (HALF_Z + 0.75)];
        for (let k = 0; k < 5; k++) wall.add(new THREE.CylinderGeometry(0.17, 0.17, 0.36, 24), k % 2 ? 0x2f333d : HAZARD, { at: [at[0], 0.6 + k * 0.36, at[1]], roughness: 0.45 });
        wall.add(new THREE.SphereGeometry(0.24, 24, 14), 0xff5a30, { at: [at[0], 2.42, at[1]], glow: 1.4 });
      }
    }
    s.add(wall.mesh());

    CRATES.forEach(([x, z, h], i) => {
      const c = i === 0 ? crate(h, h * 1.6, 0x4e7f86, 0x35565f, BRASS) : crate(h, h * 1.6, 0xc08a4e, 0x80522e, GUNMETAL);
      c.position.set(x, 0.02, z);
      s.add(c);
    });

    // Camp gear outside the walls.
    for (const [mesh, x, z, ry] of [
      [tent(0x4f8f8a), -14.6, -4.6, 1.2], [tent(0xc2513c), 14.8, 2.6, -1.3], [barrel(0xb8432f, GUNMETAL), 14.1, -2.2, 0], [barrel(0x3f6f8a, GUNMETAL), 14.9, -1.4, 0], [barrel(0xb8432f, GUNMETAL), -14.2, 1.8, 0],
      [crate(0.5, 0.9, 0xc08a4e, 0x80522e, GUNMETAL), -14.6, 3.3, 0.4], [crate(0.42, 0.8, 0x4e7f86, 0x35565f, BRASS), 14.2, 5.6, 0.7],
    ] as const) {
      mesh.position.set(x, height(x, z), z);
      mesh.rotation.y = ry;
      s.add(mesh);
    }
    const clear = (x: number, z: number) => out(x, z) > 1.3 && Math.hypot(x + 14.6, z + 4.6) > 2.6 && Math.hypot(x - 14.8, z - 2.6) > 2.6;
    s.add(copies(cactus(0), spots(41, 13, [19, 14], clear, [0.6, 1], [0, -3]), true, height), copies(cactus(1), spots(42, 11, [19, 14], clear, [0.6, 1.1], [0, -3]), true, height));
    s.add(copies(rock(1, 0xc06a44), spots(43, 26, [19, 14], clear, [0.35, 1.1], [0, -3]), true, height), copies(rock(3, 0xd8905a), spots(44, 18, [19, 14], clear, [0.3, 0.8], [0, -3]), true, height));
    s.add(copies(grassTuft(0xa88a3c, 0xe8d080), spots(45, 120, [19, 13], (x, z) => out(x, z) > 1, [0.9, 1.8], [0, -2]), false, height));
    this.motes = new Motes(8, 70, [14, 2, 9], [0, 0, 0], 0xffe0a8, 0.1, 0.2);
    s.add(this.motes.points);
  }

  private buildTank(team: number, driver: MinigamePlayer, gunner: MinigamePlayer): Tank {
    const color = deepen(this.teamColors[team]);
    const hull = new THREE.Group();
    hull.add(hullModel(color));
    const treads = [-1, 1].map((side): Tread => {
      const links = new THREE.InstancedMesh(linkModel().geometry, mixedSurface(), LINKS);
      links.castShadow = links.receiveShadow = true;
      links.frustumCulled = false;
      hull.add(links);
      return { links, side, roll: 0 };
    });
    const turret = new THREE.Group();
    turret.add(turretModel(color));
    turret.position.set(0, 0.94, -0.2);
    hull.add(turret);

    // Driver pokes out of the front hatch, gunner rides the turret.
    driver.character.scale.setScalar(0.55);
    driver.character.position.set(0, 0.6, 0.6);
    hull.add(driver.character);
    gunner.character.scale.setScalar(0.55);
    gunner.character.position.set(0, 0.3, -0.25);
    turret.add(gunner.character);
    for (const p of [driver, gunner]) {
      p.character.rotation.set(0, 0, 0);
      p.character.setExpression('determined');
    }

    const x = team === 0 ? -HALF_X + 2.5 : HALF_X - 2.5;
    hull.position.set(x, 0, 0);
    const yaw = team === 0 ? Math.PI / 2 : -Math.PI / 2;
    this.scene.add(hull);
    return { team, driver, gunner, hull, turret, yaw, aim: yaw, vel: new THREE.Vector3(), hp: HP, reload: 1, flash: 0, miss: 0, orbit: team === 0 ? 1 : -1, treads, lastYaw: yaw };
  }

  private renderScore(): void {
    this.board.innerHTML = this.tanks
      .map((t) => {
        const name = (p: MinigamePlayer) => p.character.def.name;
        return `<span style="color:${css(this.teamColors[t.team])}">${'♥'.repeat(t.hp)}${'♡'.repeat(HP - t.hp)}<small style="display:block;font-size:11px">🚜 ${name(t.driver)} · 🎯 ${name(t.gunner)}</small></span>`;
      })
      .join('<span>vs</span>');
  }

  /** Does a straight line between two points clear every crate? */
  private clearShot(a: THREE.Vector3, b: THREE.Vector3): boolean {
    for (let k = 0.05; k < 1; k += 0.05) {
      const x = a.x + (b.x - a.x) * k;
      const z = a.z + (b.z - a.z) * k;
      if (CRATES.some(([cx, cz, h]) => Math.abs(x - cx) < h + 0.25 && Math.abs(z - cz) < h + 0.25)) return false;
    }
    return true;
  }

  /** CPU driver: hold a middling range, circle, slip sideways from shells, steer off crates. */
  private cpuDrive(t: Tank, foe: Tank): THREE.Vector3 {
    const pos = t.hull.position;
    const to = foe.hull.position.clone().sub(pos).setY(0);
    const dist = to.length();
    to.normalize();
    const side = new THREE.Vector3(-to.z, 0, to.x).multiplyScalar(t.orbit);
    const want = side.multiplyScalar(0.8).addScaledVector(to, THREE.MathUtils.clamp((dist - 9) * 0.25, -1, 1));
    for (const s of this.shells) {
      if (s.team === t.team) continue;
      const rel = pos.clone().sub(s.mesh.position).setY(0);
      const along = rel.dot(s.vel) / SHELL_SPEED;
      if (along <= 0 || along > 7) continue;
      const perp = rel.clone().addScaledVector(s.vel, -along / SHELL_SPEED);
      if (perp.length() < 1.6) want.addScaledVector(perp.lengthSq() > 0.01 ? perp.normalize() : side, 1.6);
    }
    for (const [cx, cz, h] of CRATES) {
      const away = new THREE.Vector3(pos.x - cx, 0, pos.z - cz);
      const d = away.length() - h - TANK_R;
      if (d < 1.8) want.addScaledVector(away.normalize(), (1.8 - d) * 0.9);
    }
    want.x += THREE.MathUtils.clamp((HALF_X - 2.5 - Math.abs(pos.x)) * 0.5, -1, 0) * Math.sign(pos.x);
    want.z += THREE.MathUtils.clamp((HALF_Z - 2.5 - Math.abs(pos.z)) * 0.5, -1, 0) * Math.sign(pos.z);
    // Switch circling direction now and then, when boxed in.
    if (Math.abs(pos.z) > HALF_Z - 2.2 && this.game.rng.next() < 0.02) t.orbit = -t.orbit;
    if (want.lengthSq() > 1) want.normalize();
    return want;
  }

  /** CPU gunner: lead the target a little, with a fresh wobble each shot. */
  private cpuAim(t: Tank, foe: Tank): { aim: number; fire: boolean } {
    const from = t.hull.position;
    const dist = foe.hull.position.distanceTo(from);
    const lead = foe.hull.position.clone().addScaledVector(foe.vel, (dist / SHELL_SPEED) * 0.8);
    const aim = yawOf(lead.x - from.x, lead.z - from.z) + t.miss;
    const ready = t.reload <= 0 && Math.abs(wrap(aim - t.aim)) < 0.06;
    return { aim, fire: ready && this.clearShot(from, foe.hull.position) };
  }

  private fire(t: Tank): void {
    const dir = new THREE.Vector3(Math.sin(t.aim), 0, Math.cos(t.aim));
    const mesh = shellModel();
    mesh.position.copy(t.hull.position).addScaledVector(dir, 1.7).setY(1.2);
    this.scene.add(mesh);
    this.bursts.add(mesh.position, [0xffd27a, 0xff8a3a, 0x9a8878], 0.55, 0.35, 10);
    this.shells.push({ mesh, vel: dir.multiplyScalar(SHELL_SPEED), team: t.team });
    t.reload = RELOAD;
    t.miss = (this.game.rng.next() * 2 - 1) * 0.16;
    t.gunner.character.pose = 'jump';
    this.game.audio.play('boom');
  }

  private blast(at: THREE.Vector3, big: boolean): void {
    this.bursts.add(at, big ? [0xff8a2a, 0xffc040, 0x5a4a4a, 0xff5a2a] : [0xe0b070, 0xc08a50, 0xf0d8a0], big ? 1.5 : 0.8, big ? 0.7 : 0.5, big ? 26 : 14);
  }

  /** Lays the links around the loop, shifted by how far each side has rolled. */
  private rollTreads(t: Tank, dt: number): void {
    const forward = t.vel.x * Math.sin(t.yaw) + t.vel.z * Math.cos(t.yaw);
    const spin = dt > 0 ? wrap(t.yaw - t.lastYaw) / dt : 0;
    t.lastYaw = t.yaw;
    const o = new THREE.Object3D();
    const bend = LOOP_R * Math.PI;
    for (const tr of t.treads) {
      tr.roll += (forward - spin * tr.side * 0.92) * dt;
      for (let i = 0; i < LINKS; i++) {
        let d = ((((i / LINKS) * LOOP - tr.roll) % LOOP) + LOOP) % LOOP;
        // Bottom run, back curve, top run, front curve.
        if (d < LOOP_L * 2) {
          o.position.set(0, 0, LOOP_L - d);
          o.rotation.x = Math.PI;
        } else if ((d -= LOOP_L * 2) < bend) {
          const a = d / LOOP_R;
          o.position.set(0, LOOP_R - Math.cos(a) * LOOP_R, -LOOP_L - Math.sin(a) * LOOP_R);
          o.rotation.x = Math.PI + a;
        } else if ((d -= bend) < LOOP_L * 2) {
          o.position.set(0, LOOP_R * 2, d - LOOP_L);
          o.rotation.x = 0;
        } else {
          const a = (d - LOOP_L * 2) / LOOP_R;
          o.position.set(0, LOOP_R + Math.cos(a) * LOOP_R, LOOP_L + Math.sin(a) * LOOP_R);
          o.rotation.x = a;
        }
        o.position.x = tr.side * 0.92;
        o.position.y += 0.05;
        o.updateMatrix();
        tr.links.setMatrixAt(i, o.matrix);
      }
      tr.links.instanceMatrix.needsUpdate = true;
    }
  }

  play(dt: number): void {
    const [a, b] = this.tanks;
    for (const t of this.tanks) {
      const foe = t === a ? b : a;
      t.reload -= dt;
      t.flash = Math.max(0, t.flash - dt);

      const drive = t.driver.controller ? stick(t.driver) : this.cpuDrive(t, foe);
      const mag = drive.length();
      let speed = 0;
      if (mag > 0.2) {
        const want = yawOf(drive.x, drive.z);
        // Tanks can back up: steer to whichever end is nearer the stick.
        const fwd = Math.abs(wrap(want - t.yaw)) <= Math.PI * 0.6;
        t.yaw = turnToward(t.yaw, fwd ? want : want + Math.PI, TURN * dt);
        speed = Math.max(0, Math.cos(wrap((fwd ? want : want + Math.PI) - t.yaw))) * mag * DRIVE * (fwd ? 1 : -0.7);
      }
      t.vel.set(Math.sin(t.yaw) * speed, 0, Math.cos(t.yaw) * speed);
      const pos = t.hull.position;
      pos.addScaledVector(t.vel, dt);
      pos.x = THREE.MathUtils.clamp(pos.x, -HALF_X + TANK_R, HALF_X - TANK_R);
      pos.z = THREE.MathUtils.clamp(pos.z, -HALF_Z + TANK_R, HALF_Z - TANK_R);
      for (const [cx, cz, h] of CRATES) {
        // Push out of the crate's box, rounded by the tank's radius.
        const nx = THREE.MathUtils.clamp(pos.x, cx - h, cx + h);
        const nz = THREE.MathUtils.clamp(pos.z, cz - h, cz + h);
        const d = Math.hypot(pos.x - nx, pos.z - nz);
        if (d < TANK_R && d > 0) {
          pos.x = nx + ((pos.x - nx) / d) * TANK_R;
          pos.z = nz + ((pos.z - nz) / d) * TANK_R;
        }
      }
      t.hull.rotation.y = t.yaw;
      t.driver.character.pose = speed !== 0 ? 'walk' : 'idle';
      t.driver.character.moveSpeed = Math.abs(speed) / DRIVE;

      let fire: boolean;
      if (t.gunner.controller) {
        const s = stick(t.gunner);
        if (s.length() > 0.3) t.aim = turnToward(t.aim, yawOf(s.x, s.z), AIM * dt);
        fire = t.gunner.controller.pressed('a');
      } else {
        const ai = this.cpuAim(t, foe);
        t.aim = turnToward(t.aim, ai.aim, AIM * 0.85 * dt);
        fire = ai.fire;
      }
      t.turret.rotation.y = t.aim - t.yaw;
      if (fire && t.reload <= 0) this.fire(t);
      else if (t.reload < RELOAD - 0.3) t.gunner.character.pose = 'idle';
    }
    // Tanks shove each other apart.
    const gap = b.hull.position.clone().sub(a.hull.position).setY(0);
    const d = gap.length();
    if (d < TANK_R * 2 && d > 0) {
      gap.multiplyScalar((TANK_R * 2 - d) / d / 2);
      a.hull.position.sub(gap);
      b.hull.position.add(gap);
    }

    for (const s of [...this.shells]) {
      s.mesh.position.addScaledVector(s.vel, dt);
      const p = s.mesh.position;
      let gone = Math.abs(p.x) > HALF_X || Math.abs(p.z) > HALF_Z || CRATES.some(([cx, cz, h]) => Math.abs(p.x - cx) < h && Math.abs(p.z - cz) < h);
      const hit = this.tanks.find((t) => t.team !== s.team && Math.hypot(t.hull.position.x - p.x, t.hull.position.z - p.z) < TANK_R);
      if (hit) {
        hit.hp--;
        hit.flash = 0.3;
        for (const c of [hit.driver, hit.gunner]) c.character.setExpression('surprised');
        this.game.audio.play('pop');
        this.renderScore();
        gone = true;
      }
      if (gone) {
        this.blast(p, !!hit);
        this.scene.remove(s.mesh);
        this.shells.splice(this.shells.indexOf(s), 1);
      }
    }
    for (const t of this.tanks) {
      if (t.flash <= 0) for (const c of [t.driver, t.gunner]) c.character.setExpression('determined');
    }

    const dead = this.tanks.find((t) => t.hp <= 0);
    if (dead) {
      this.blast(dead.hull.position.clone().setY(1), true);
      this.game.audio.play('boom');
      dead.hull.rotation.z = 0.25;
      const win = this.tanks.find((t) => t !== dead)!;
      for (const p of [win.driver, win.gunner]) {
        p.character.pose = 'cheer';
        p.character.setExpression('happy');
      }
      for (const p of [dead.driver, dead.gunner]) {
        p.character.pose = 'sulk';
        p.character.setExpression('sad');
      }
      this.finish([win.driver, win.gunner]);
    }
  }

  animate(dt: number): void {
    super.animate(dt);
    this.bursts.update(dt);
    this.motes.update(this.t);
    for (const t of this.tanks) this.rollTreads(t, dt);
    for (const s of this.shells) s.mesh.rotation.x += dt * 14;
    // Hit tanks blink.
    for (const t of this.tanks) t.hull.visible = t.flash <= 0 || Math.floor(t.flash * 20) % 2 === 0;
  }

  protected standing(p: MinigamePlayer): number | number[] {
    return this.tanks.find((t) => t.driver === p || t.gunner === p)!.hp;
  }

  timeout(): number[] {
    const [a, b] = this.tanks;
    if (a.hp === b.hp) return [];
    const win = a.hp > b.hp ? a : b;
    return [win.driver.seat, win.gunner.seat];
  }
}

export const tankTangle: MinigameDef = {
  id: 'tanktangle',
  name: 'Tank Tangle',
  kind: '2v2',
  song: tankTheme,
  rules: 'Each team shares one tank. The first player drives, the second turns the turret and fires. Blast the other tank five times to win!',
  controls: 'Driver: stick to drive · Gunner: stick to aim, A to fire',
  create: () => new TankTangle(),
};
