import * as THREE from 'three';
import { crateClimbTheme } from '../audio/songs/dropClimbThemes';
import { bird, type Bird, flyBird, glowSprite } from '../board/decor';
import { cachedModel, Model } from '../render/model';
import { makeStar } from '../render/props';
import { bevelBox, bevelCylinder } from '../render/refine';
import { carve, ellipsoid, overlap, ripple } from '../render/sculpt';
import { face, moveAnim, stick } from './common';
import { bead, boulder, Bursts, copies, fbm2, gable, lamp, landscape, motes, type Placement, ropeGeometry, sag, sceneryClock, setMood, smooth, softSpot, strut, tint, truss, waterSheet, weather } from './scenery';
import { Minigame, type MinigameDef, type MinigamePlayer } from './types';

const COLS = 9;
const CRATE = 1.2;
/** Stand on a stack this many crates tall to win. */
const GOAL = 8;
const SPEED = 4.2;
const JUMP_V = 9.2;
const GRAVITY = 30;
/** Half the player's width along X. */
const W = 0.28;
/** Head height: a crate falling below this (and above the feet) bonks. */
const HEAD = 1.5;
const FALL_SPEED = 8;
const SPAWN_Y = 16;
const DROP_EVERY = 0.3;
const TOPPLE_EVERY = 5;
const STUN = 1.1;
/** Seconds of shrugging off crates after a stun wears off. */
const GUARD = 1;
const KNOCK = 7;
const WOODS = [0xb97a3c, 0x9c5f30, 0xcf9650, 0x86512c];
const WATER_Y = -1.5;
const DOCK_W = COLS * CRATE + 3;
const IRON = 0x4a4658;

const colX = (c: number) => (c - (COLS - 1) / 2) * CRATE;
const colAt = (x: number) => Math.round(x / CRATE + (COLS - 1) / 2);

interface Falling {
  mesh: THREE.Mesh;
  col: number;
  /** Bottom of the crate. */
  y: number;
  /** Where it started sliding from, for toppled crates. */
  fromX: number;
  slide: number;
  /** Looks only: 0 to 1 as a fresh crate swings out from under the trolley. */
  grow: number;
  marker: THREE.Mesh;
  /** Seats it already bonked. */
  hit: Set<number>;
}

/** Cargo crate: planked faces in a heavy frame, cross-braced, with iron corners. */
function cargo(kind: number): THREE.Mesh {
  return cachedModel(`dock-crate:${kind}`, () => {
    const m = new Model();
    const [w, d] = [CRATE * 0.98, CRATE * 1.6];
    const wood = WOODS[kind];
    const dark = new THREE.Color(wood).multiplyScalar(0.62).getHex();
    m.add(bevelBox(w - 0.1, w - 0.1, d - 0.1, 0.03, 1), dark, { finish: 'wood', grain: 'y' });
    const face = (at: [number, number, number], rot: [number, number, number], fw: number) => {
      const e = new THREE.Euler(...rot);
      const put = (x: number, y: number, z: number): [number, number, number] => {
        const v = new THREE.Vector3(x, y, z).applyEuler(e);
        return [at[0] + v.x, at[1] + v.y, at[2] + v.z];
      };
      for (let i = 0; i < 4; i++) {
        const k = 0.86 + ((i * 3 + kind) % 4) * 0.08;
        m.add(bevelBox(fw / 4 - 0.045, w - 0.16, 0.05, 0.015, 1), wood, { at: put(-fw / 2 + (fw / 4) * (i + 0.5), 0, -0.035), rot, finish: 'wood', paint: (c) => void c.multiplyScalar(k) });
      }
      const len = Math.hypot(fw - 0.3, w - 0.3);
      m.add(bevelBox(len, 0.15, 0.05, 0.015, 1), wood, { at: put(0, 0, 0), rot: [rot[0], rot[1], Math.atan2(w - 0.3, fw - 0.3) * (kind % 2 ? 1 : -1)], finish: 'wood', grain: 'x' });
    };
    face([0, 0, d / 2 - 0.03], [0, 0, 0], w);
    m.add(bevelBox(w - 0.2, 0.05, d - 0.2, 0.015, 1), wood, { at: [0, w / 2 - 0.05, 0], finish: 'wood', grain: 'z' });
    // Frame.
    const f = 0.15;
    for (const s of [-1, 1]) {
      for (const t of [-1, 1]) {
        m.add(bevelBox(w, f, f, 0.025, 1), wood, { at: [0, s * (w / 2 - f / 2), t * (d / 2 - f / 2)], finish: 'wood', grain: 'x' });
        m.add(bevelBox(f, w - f * 2, f, 0.025, 1), wood, { at: [s * (w / 2 - f / 2), 0, t * (d / 2 - f / 2)], finish: 'wood', grain: 'y' });
        m.add(bevelBox(f, f, d - f * 2, 0.025, 1), wood, { at: [s * (w / 2 - f / 2), t * (w / 2 - f / 2), 0], finish: 'wood', grain: 'z' });
        m.add(bevelBox(0.24, 0.24, 0.03, 0.01, 1), IRON, { at: [s * (w / 2 - 0.115), t * (w / 2 - 0.115), d / 2 + 0.005], finish: 'metal' });
        m.add(bead(0.03), 0xb9bccb, { at: [s * (w / 2 - 0.115), t * (w / 2 - 0.115), d / 2 + 0.025], finish: 'metal' });
      }
    }
    return m;
  });
}

/** Brick warehouse with a stepped roofline, lit windows and a hoist. */
function warehouse(kind: number): THREE.Mesh {
  return cachedModel(`dock-warehouse:${kind}`, () => {
    const m = new Model();
    const [wall, roof, trim] = [[0xa84f3c, 0x3f4a63, 0xf0dcc0], [0xd9a05a, 0x7a3f38, 0xfff0d8], [0x4f7f8c, 0x51405a, 0xf4e6cc], [0xc8705a, 0x3a5a5a, 0xf6e4c8]][kind];
    const h = 5.2 + (kind % 2) * 1.3;
    const w = 5;
    m.add(new THREE.BoxGeometry(w, h, 5), wall, { at: [0, h / 2, 0], finish: 'plaster', paint: (c, x, y) => {
      // Brick courses.
      const row = Math.floor((y + 50) / 0.16);
      c.multiplyScalar(0.92 + (Math.sin(row * 12.9 + Math.floor((x + (row % 2) * 0.2) / 0.4) * 78.2) * 0.5 + 0.5) * 0.14);
      c.multiplyScalar(0.75 + 0.3 * smooth(y, -h / 2, 0));
    } });
    m.add(gable(w, 2.1, 5), wall, { at: [0, h, 0], finish: 'plaster' });
    for (const s of [-1, 1]) {
      const a = Math.atan2(2.1, w / 2);
      const len = Math.hypot(2.1, w / 2) + 0.4;
      for (let r = 0; r < 6; r++) {
        const t = (r + 0.5) / 6;
        m.add(new THREE.BoxGeometry(len / 6 + 0.08, 0.1, 5.5), roof, { at: [s * (w / 2 + 0.16) * (1 - t) + 0, h - 0.13 + (2.1 + 0.26) * t + 0.08, 0], rot: [0, 0, -s * (a - 0.07)], finish: 'wood', grain: 'x' });
      }
    }
    for (const [x, y] of [[-1.5, 0], [0, 0], [1.5, 0], [-1.5, 1.7], [1.5, 1.7]]) {
      const wy = h - 1.5 - y;
      m.add(new THREE.BoxGeometry(0.96, 1.24, 0.12), trim, { at: [x, wy, 2.5], finish: 'plaster' });
      m.add(new THREE.BoxGeometry(0.74, 1, 0.1), 0xffc46a, { at: [x, wy, 2.54], glow: 0.75, roughness: 0.2 });
      m.add(new THREE.BoxGeometry(0.06, 1, 0.12), trim, { at: [x, wy, 2.56] });
      m.add(new THREE.BoxGeometry(0.74, 0.06, 0.12), trim, { at: [x, wy + 0.1, 2.56] });
      m.add(new THREE.BoxGeometry(1.1, 0.12, 0.3), trim, { at: [x, wy - 0.68, 2.58], finish: 'plaster' });
    }
    m.add(new THREE.BoxGeometry(1.7, 2.2, 0.14), 0x5a3826, { at: [0, 1.1, 2.52], finish: 'wood', grain: 'y' });
    for (const s of [-1, 1]) m.add(new THREE.BoxGeometry(0.14, 2.3, 0.24), trim, { at: [s * 0.92, 1.15, 2.54], finish: 'wood' });
    m.add(new THREE.BoxGeometry(2.1, 0.2, 0.26), trim, { at: [0, 2.36, 2.54], finish: 'wood' });
    m.add(new THREE.CylinderGeometry(0.42, 0.42, 0.14, 28), trim, { at: [0, h + 0.75, 2.5], rot: [Math.PI / 2, 0, 0] });
    m.add(new THREE.CylinderGeometry(0.32, 0.32, 0.16, 28), 0xffc46a, { at: [0, h + 0.75, 2.52], rot: [Math.PI / 2, 0, 0], glow: 0.8 });
    m.add(new THREE.BoxGeometry(0.16, 0.16, 1.4), 0x5a3826, { at: [0, h + 1.6, 3], finish: 'wood' });
    strut(m, [0, h + 1.5, 3.55], [0, h - 0.4, 3.55], 0.03, 0xc9b48a);
    m.add(new THREE.BoxGeometry(0.7, 1.4, 0.7), 0x8a5a4a, { at: [1.4, h + 1.7, -1.2], finish: 'stone' });
    return m;
  });
}

/** Moored trading ship seen side on, sails furled. */
function ship(kind: number): THREE.Mesh {
  return cachedModel(`dock-ship:${kind}`, () => {
    const m = new Model();
    const hull = kind ? 0x2f5f6f : 0x7a3a30;
    const shape = ripple(
      carve(0.05, overlap(0.12, ellipsoid([0, 1.1, 0], [5.2, 2.2, 1.35]), (x, y) => y - (0.95 + 0.055 * x * x * 0.42)), ellipsoid([0, 1.5, 0], [4.7, 1.1, 1.05])),
      (_x, y) => Math.max(0, Math.sin(y * 17)) * 0.03,
    );
    m.sculpt(shape, hull, { cell: 0.13, min: [-5.4, -1.2, -1.5], max: [5.4, 2.4, 1.5], finish: 'wood', paint: (c, x, y) => {
      if (y > 0.62 + 0.023 * x * x) tint(c, 0xe0b060, 1);
      else if (y < 0) tint(c, 0x33222c, 0.7);
    } });
    for (const [x, h] of [[-2.2, 7.6], [0.5, 9.2], [2.9, 7]]) {
      m.add(new THREE.CylinderGeometry(0.08, 0.17, h, 12), 0x8a5f3a, { at: [x, h / 2 + 0.3, 0], finish: 'wood' });
      for (const k of [0.45, 0.72, 0.92]) {
        const span = (1.1 - k) * 4.6 + 0.8;
        m.add(new THREE.CylinderGeometry(0.06, 0.06, span, 10), 0x8a5f3a, { at: [x, h * k + 0.3, 0.12], rot: [0, 0, Math.PI / 2], finish: 'wood' });
        // Furled canvas, bunched by its ties.
        const roll = new THREE.CylinderGeometry(0.17, 0.17, span * 0.92, 14, 24);
        const p = roll.getAttribute('position');
        for (let i = 0; i < p.count; i++) {
          const s = 0.72 + 0.3 * Math.abs(Math.sin(p.getY(i) * 5));
          p.setX(i, p.getX(i) * s);
          p.setZ(i, p.getZ(i) * s);
        }
        roll.computeVertexNormals();
        m.add(roll, 0xf2e4cc, { at: [x, h * k + 0.14, 0.16], rot: [0, 0, Math.PI / 2], finish: 'fabric' });
      }
      m.add(new THREE.BoxGeometry(0.75, 0.4, 0.03), kind ? 0xf0b13c : 0x2f7f9f, { at: [x + 0.42, h + 0.15, 0], finish: 'fabric' });
      for (const s of [-1, 1]) for (const z of [-1, 1]) strut(m, [x, h * 0.9, 0], [x + s * 1.5, 1.1, z * 1.05], 0.022, 0x4a3a30);
    }
    strut(m, [4.6, 1.6, 0], [7, 2.7, 0], 0.09, 0x8a5f3a, { finish: 'wood' }, 10);
    strut(m, [2.9, 6.8, 0], [6.9, 2.7, 0], 0.022, 0x4a3a30);
    for (let i = -3; i <= 3; i++) m.add(new THREE.BoxGeometry(0.34, 0.34, 0.08), 0x1f1a26, { at: [i * 1.05, 0.5, 1.33 - i * i * 0.022] });
    return m;
  });
}

/** Banded lighthouse on its rock. */
function lighthouse(): THREE.Mesh {
  return cachedModel('dock-lighthouse', () => {
    const m = new Model();
    m.add(new THREE.CylinderGeometry(0.85, 1.5, 9, 40, 24), 0xf6ece0, { at: [0, 4.5, 0], finish: 'plaster', paint: (c, _x, y) => { if (Math.floor((y + 4.5) / 1.8) % 2) c.setHex(0xc43c3c); } });
    m.add(bevelCylinder(1.35, 1.1, 0.35, 40), 0x3a3550, { at: [0, 9.15, 0], finish: 'metal' });
    m.add(new THREE.TorusGeometry(1.25, 0.05, 8, 40), 0x3a3550, { at: [0, 9.85, 0], rot: [Math.PI / 2, 0, 0], finish: 'metal' });
    for (let i = 0; i < 14; i++) strut(m, [Math.cos(i * 0.449) * 1.25, 9.3, Math.sin(i * 0.449) * 1.25], [Math.cos(i * 0.449) * 1.25, 9.85, Math.sin(i * 0.449) * 1.25], 0.035, 0x3a3550);
    m.add(new THREE.CylinderGeometry(0.62, 0.62, 1.3, 28), 0xffdf90, { at: [0, 9.95, 0], glow: 2.2 });
    for (let i = 0; i < 8; i++) strut(m, [Math.cos(i * 0.785) * 0.66, 9.3, Math.sin(i * 0.785) * 0.66], [Math.cos(i * 0.785) * 0.66, 10.6, Math.sin(i * 0.785) * 0.66], 0.045, 0x3a3550);
    m.add(new THREE.ConeGeometry(0.95, 1.1, 32), 0xc43c3c, { at: [0, 11.1, 0] });
    m.add(new THREE.SphereGeometry(0.13, 16, 12), 0xf0c050, { at: [0, 11.75, 0], finish: 'metal' });
    return m;
  });
}

/** Timber pier on piles, with bollards, lamps and coiled rope. */
function pier(): THREE.Mesh {
  return cachedModel('dock-pier', () => {
    const m = new Model();
    const n = Math.round(DOCK_W / 0.46);
    for (let i = 0; i < n; i++) {
      const w = DOCK_W / n;
      const k = 0.82 + ((i * 7) % 5) * 0.07;
      m.add(bevelBox(w - 0.03, 0.18, 5 + ((i * 3) % 4) * 0.06, 0.03, 1), 0x9a6a42, { at: [-DOCK_W / 2 + w * (i + 0.5), -0.09, 0], finish: 'wood', grain: 'z', paint: (c, x, y, z) => { c.multiplyScalar(k); weather(0.12, 1.2)(c, x + i, y, z); } });
      for (const z of [-2.2, 2.2]) m.add(bead(0.035), 0x3f3a4a, { at: [-DOCK_W / 2 + w * (i + 0.5), 0.005, z], finish: 'metal' });
    }
    for (const z of [-2.1, 2.1]) m.add(new THREE.BoxGeometry(DOCK_W + 0.2, 0.34, 0.26), 0x6f4629, { at: [0, -0.35, z], finish: 'wood' });
    for (let i = 0; i <= 6; i++) {
      for (const z of [-2.3, 2.5]) {
        const x = -DOCK_W / 2 + 0.3 + (i * (DOCK_W - 0.6)) / 6;
        m.add(new THREE.CylinderGeometry(0.2, 0.24, 4, 16), 0x5f3d26, { at: [x, -2.3, z], finish: 'wood', paint: (c, _x, y) => tint(c, 0x3f5a30, (1 - smooth(y, 0.5, 1)) * 0.7) });
        m.add(new THREE.TorusGeometry(0.22, 0.045, 8, 20), 0xd8c190, { at: [x, -0.62, z], rot: [Math.PI / 2, 0, 0], finish: 'fabric' });
      }
    }
    const e = DOCK_W / 2 - 0.4;
    for (const s of [-1, 1]) {
      const pts = [[0, 0], [0.24, 0], [0.24, 0.05], [0.14, 0.1], [0.13, 0.34], [0.23, 0.42], [0.23, 0.52], [0.15, 0.57], [0, 0.57]].map(([x, y]) => new THREE.Vector2(x, y));
      m.add(new THREE.LatheGeometry(pts, 24), 0x34304a, { at: [s * e, 0, 1.7], finish: 'metal' });
      m.add(new THREE.TorusGeometry(0.17, 0.05, 8, 24), 0xd8c190, { at: [s * e, 0.22, 1.7], rot: [Math.PI / 2, 0, 0], finish: 'fabric' });
      for (let i = 0; i < 4; i++) m.add(new THREE.TorusGeometry(0.34 - i * 0.05, 0.05, 8, 28), 0xd8c190, { at: [s * (e - 0.1), 0.05 + i * 0.07, 0.55], rot: [Math.PI / 2, 0, 0], finish: 'fabric' });
    }
    return m;
  });
}

function buoyMesh(): THREE.Mesh {
  return cachedModel('dock-buoy', () =>
    new Model()
      .add(new THREE.SphereGeometry(0.42, 24, 16), 0xe8443a, { roughness: 0.3 })
      .add(new THREE.CylinderGeometry(0.44, 0.44, 0.18, 24), 0xfff3e0)
      .add(new THREE.ConeGeometry(0.2, 0.8, 16), 0xe8443a, { at: [0, 0.6, 0] })
      .add(bead(0.09, 2), 0xffe08a, { at: [0, 1.08, 0], glow: 2 }),
  );
}

/** Oak barrel, 1 tall. */
function barrel(): THREE.Mesh {
  return cachedModel('dock-barrel', () => {
    const pts = [[0, 0], [0.34, 0], [0.42, 0.25], [0.45, 0.5], [0.42, 0.75], [0.34, 1], [0.3, 1], [0.3, 0.95], [0, 0.95]].map(([x, y]) => new THREE.Vector2(x, y));
    const m = new Model().add(new THREE.LatheGeometry(pts, 48), 0x96602f, { finish: 'wood', paint: (c, x, _y, z) => void c.multiplyScalar(Math.abs(Math.sin(Math.atan2(z, x) * 8)) < 0.12 ? 0.5 : 1) });
    for (const [y, r] of [[0.14, 0.39], [0.36, 0.445], [0.64, 0.445], [0.86, 0.39]]) m.add(new THREE.CylinderGeometry(r + 0.012, r + 0.012, 0.075, 36, 1, true), IRON, { at: [0, y, 0], finish: 'metal' });
    return m;
  });
}

/**
 * Crates rain from the crane onto the dock. Hop from stack to stack and be the
 * first to stand eight crates high. A crate on the head stuns you, and every
 * few seconds the tallest stack sheds its top crate.
 */
class CrateClimb extends Minigame {
  readonly timeLimit = 55;
  private stacks: THREE.Mesh[][] = [];
  private falling: Falling[] = [];
  private dropT = 0.6;
  private toppleT = TOPPLE_EVERY;
  private dust = new Bursts(150, 'soft');
  private chips = new Bursts(90, 'chip');
  private gulls: Bird[] = [];
  private boats: THREE.Object3D[] = [];
  private trolley = new THREE.Group();
  private trolleyX = 0;

  protected setup(): void {
    for (let c = 0; c < COLS; c++) this.stacks.push([]);
    this.buildHarbor();

    // A few low stacks to start on.
    for (let c = 0; c < COLS; c++) {
      const h = c % 2 ? this.game.rng.int(0, 1) : this.game.rng.int(0, 2);
      for (let k = 0; k < h; k++) this.place(c, this.crate());
    }

    const spread = [1, 3, 5, 7];
    this.players.forEach((p, i) => {
      const c = this.players.length === 2 ? [2, 6][i] : spread[i];
      p.character.position.set(colX(c), this.top(c), -0.45 + i * 0.3);
      p.character.rotation.y = 0;
      p.data.vy = 0;
      p.data.stun = 0;
      p.data.guard = 0;
      p.data.kx = 0;
      p.data.think = 0;
      p.data.target = c;
    });
    this.camera.position.set(0, 9, 27);
    this.camera.lookAt(0, 6.8, 0);
  }

  /** An old harbor at sunrise, with a gantry crane straddling the pier. */
  private buildHarbor(): void {
    setMood(this.scene, {
      sky: [0x3f7fce, 0xffcf94],
      clouds: 1,
      sun: [-7, 10, 11],
      sunColor: 0xffdcaa,
      sunPower: 3,
      fill: [0xbcd8ff, 0xd89a78, 0.6],
      fog: [0xf6c9a0, 45, 150],
      reach: 17,
    });
    const quay = (x: number, z: number) => (z < -19 ? 0.6 + smooth(-z, 32, 80) * (5 + fbm2(x * 0.045, z * 0.045) * 17) : -4);
    this.scene.add(
      waterSheet({ half: 90, y: WATER_Y, deep: 0x17607e, shallow: 0x3f9a9c, shore: (_x, z) => (z > -19 ? 1 - (z + 19) / 5 : 0), choppy: 1.3 }),
      landscape({ half: 110, height: quay, color: 0x5f8f4a, finish: 'foliage', cut: -2, segments: 130, paint: (c, x, y, z) => { tint(c, 0xa58f7c, 1 - smooth(-z, 30, 35)); tint(c, 0x3f7040, fbm2(x * 0.2, z * 0.2) * smooth(-z, 32, 40)); tint(c, 0x8f9ab0, smooth(y, 9, 16) * 0.6); } }),
      pier(),
    );
    for (const [i, x] of [-27, -21.4, -15.6, -9.8, -4, 2, 7.8, 13.6, 19.4, 25.4].entries()) {
      const w = warehouse((i * 3 + 1) % 4);
      w.position.set(x, 0.6, -24 - (i % 3) * 0.9);
      this.scene.add(w);
    }
    const wall = new Model().add(new THREE.BoxGeometry(80, 3.4, 1), 0x8a7a78, { at: [0, -0.95, -19], finish: 'stone' }).add(new THREE.BoxGeometry(80, 0.3, 1.4), 0xb8a598, { at: [0, 0.72, -19], finish: 'stone' });
    this.scene.add(wall.mesh());
    for (const [k, x, z, s] of [[0, -13.5, -12, 0.9], [1, 13.8, -14, 1]]) {
      const g = ship(k);
      g.position.set(x, WATER_Y + 0.4, z);
      g.scale.setScalar(s);
      g.rotation.y = k ? Math.PI + 0.12 : 0.1;
      this.boats.push(g);
      this.scene.add(g);
    }
    const light = lighthouse();
    light.position.set(27, 0.2, -13);
    const rock = boulder(2, 0x7a6a72, 0x5f7f45, true);
    rock.scale.set(4.2, 2.6, 3.6);
    rock.position.set(27, -2, -13);
    const glow = glowSprite(0xffd98a, 6, 0.8);
    glow.position.set(27, 10.2, -12);
    this.scene.add(light, rock, glow);

    // Gantry crane.
    const x0 = COLS * CRATE * 0.5 + 1.6;
    const m = new Model();
    for (const s of [-1, 1]) {
      truss(m, [s * x0, 0, -1.6], 0.72, SPAWN_Y + 1, 0xd8452f, 13);
      m.add(new THREE.BoxGeometry(1.2, 0.3, 1.5), IRON, { at: [s * x0, 0.12, -1.6], finish: 'metal' });
    }
    truss(m, [-x0 - 1.4, SPAWN_Y + 0.9, -1.6], 0.9, x0 * 2 + 2.8, 0xd8452f, 15, true);
    // Driver's cab.
    m.add(new THREE.BoxGeometry(1.5, 1.5, 1.5), 0xf0b13c, { at: [-x0 - 0.1, 11.6, -1.1], finish: 'metal', roughness: 0.45, metalness: 0.2 });
    m.add(new THREE.BoxGeometry(1.2, 0.75, 1.54), 0x9fdcf0, { at: [-x0 - 0.1, 11.8, -1.09], roughness: 0.08, glow: 0.12 });
    m.add(new THREE.BoxGeometry(1.7, 0.14, 1.7), 0xd8452f, { at: [-x0 - 0.1, 12.4, -1.1] });
    this.scene.add(m.mesh());
    const hook = new Model();
    hook.add(new THREE.BoxGeometry(1.3, 0.45, 1.2), IRON, { finish: 'metal' });
    for (const x of [-0.3, 0.3]) strut(hook, [x, 0, 0], [x * 0.4, -1.6, 0], 0.03, 0x2f2a3c);
    hook.add(new THREE.BoxGeometry(0.46, 0.46, 0.34), 0xf0b13c, { at: [0, -1.8, 0], finish: 'metal' });
    hook.add(new THREE.TorusGeometry(0.2, 0.065, 10, 24, Math.PI * 1.4), 0xb9bccb, { at: [0, -2.25, 0], rot: [0, 0, 2.4], finish: 'metal' });
    this.trolley.add(hook.mesh());
    this.trolley.position.set(0, SPAWN_Y + 0.7, -1.4);
    this.scene.add(this.trolley);

    // Goal line: a garland of stars and pennants strung between lantern posts.
    const goal = new Model();
    const [gy, gz, gx] = [GOAL * CRATE, -1.45, COLS * CRATE * 0.5 + 0.7];
    const line = sag([-gx, gy + 0.1, gz], [gx, gy + 0.1, gz], 0.16, 24);
    goal.add(ropeGeometry(line, 0.045, 72), 0xf6e2b8, { finish: 'fabric' });
    const flags = [0xe8443a, 0xffc02e, 0x2f9fd8, 0x35b56a];
    for (let i = 0; i < 26; i++) {
      const x = -gx + 0.3 + (i * (gx * 2 - 0.6)) / 25;
      const tri = new THREE.Shape([new THREE.Vector2(-0.19, 0), new THREE.Vector2(0.19, 0), new THREE.Vector2(0, -0.46)]);
      goal.add(new THREE.ExtrudeGeometry(tri, { depth: 0.02, bevelEnabled: false }), flags[i % 4], { at: [x, gy + 0.08 - Math.sin(((x + gx) / (gx * 2)) * Math.PI) * 0.16, gz], rot: [Math.sin(i * 2) * 0.12, 0, 0], finish: 'fabric', glow: 0.12 });
    }
    this.scene.add(goal.mesh());
    for (let c = -1; c <= COLS; c++) {
      const star = makeStar(0.28);
      star.position.set(colX(c), GOAL * CRATE + 0.62, -1.4);
      this.scene.add(star);
    }

    // Quayside clutter, buoys and little boats.
    const casks: Placement[] = [[-7.35, 0, -1.4], [-7.5, 0, -0.3], [7.45, 0, -1.1], [7.3, 0, -2.1]].map(([x, y, z], i): Placement => ({ at: [x * 0.93, y, z], scale: 0.85, turn: i }));
    for (let i = 0; i < 22; i++) casks.push({ at: [-30 + i * 2.9 + Math.sin(i * 5), 0.75, -20.3 - (i % 3) * 0.5], scale: 1.1, turn: i });
    this.scene.add(copies(barrel(), casks));
    for (let k = 0; k < 4; k++) this.scene.add(copies(cargo(k), [0, 1, 2].map((i): Placement => ({ at: [-24 + k * 13 + i * 1.35, 1.4 + (i === 1 ? 1.2 : 0), -20.6 - k * 0.2], scale: 1.05, turn: i * 0.2 }))));
    for (const [x, z] of [[-10.5, 3], [11, 1.5], [-16, -5]]) {
      const b = buoyMesh();
      b.position.set(x, WATER_Y + 0.1, z);
      this.boats.push(b);
      this.scene.add(b);
    }
    this.scene.add(lamp(0xffb35a, 14, 14, [-9, 4, 3]), motes({ count: 60, color: 0xffe0b0, size: 0.1, box: [16, 8, 8], at: [0, 8, -4], drift: [0.3, 0.1, 0], glow: 1.1, blink: 0.4 }), this.dust.mesh, this.chips.mesh);
    for (let i = 0; i < 4; i++) {
      const g = bird(0xffffff, 0xdfe6f5);
      this.gulls.push(g);
      this.scene.add(g.group);
    }
  }

  private crate(): THREE.Mesh {
    const g = cargo(this.game.rng.int(0, WOODS.length - 1));
    this.scene.add(g);
    return g;
  }

  private place(c: number, g: THREE.Mesh): void {
    g.position.set(colX(c), this.stacks[c].length * CRATE + CRATE / 2, 0);
    this.stacks[c].push(g);
  }

  private height(c: number): number {
    return c < 0 || c >= COLS ? Infinity : this.stacks[c].length;
  }

  private top(c: number): number {
    return this.height(c) * CRATE;
  }

  /** Columns a player at `x` overlaps. */
  private under(x: number): number[] {
    const a = colAt(x - W);
    const b = colAt(x + W);
    return a === b ? [a] : [a, b];
  }

  private ground(x: number): number {
    return Math.max(...this.under(x).map((c) => this.top(c)));
  }

  private spawn(col: number, y: number, fromX = colX(col), mesh = this.crate()): void {
    const marker = softSpot(0.66, 0x1a1026, 0.6);
    this.scene.add(marker);
    mesh.position.set(fromX, y + CRATE / 2, 0);
    this.falling.push({ mesh, col, y, fromX, slide: Math.abs(fromX - colX(col)) < 1e-6 ? 1 : 0, grow: y >= SPAWN_Y ? 0 : 1, marker, hit: new Set() });
  }

  /** Where the next crate goes: usually the lower of two picks, sometimes right onto a climber. */
  private dropCrate(): void {
    const rng = this.game.rng;
    let col: number;
    const alive = this.players;
    if (rng.next() < 0.15) {
      col = THREE.MathUtils.clamp(colAt(alive[rng.int(0, alive.length - 1)].character.position.x), 0, COLS - 1);
    } else {
      const a = rng.int(0, COLS - 1);
      const b = rng.int(0, COLS - 1);
      col = this.stacks[a].length <= this.stacks[b].length ? a : b;
    }
    if (this.stacks[col].length >= GOAL + 1) return;
    // Released from wherever the trolley's hook is, sliding over to its column.
    this.spawn(col, SPAWN_Y, this.trolley.position.x);
    this.trolleyX = colX(col);
  }

  /** The tallest stack sheds its top crate onto a lower neighbour. */
  private topple(): void {
    let best = -1;
    for (let c = 0; c < COLS; c++) if (this.stacks[c].length >= 3 && (best < 0 || this.stacks[c].length > this.stacks[best].length)) best = c;
    if (best < 0) return;
    const l = this.height(best - 1);
    const r = this.height(best + 1);
    const to = l === r ? best + (this.game.rng.next() < 0.5 ? -1 : 1) : l < r ? best - 1 : best + 1;
    const mesh = this.stacks[best].pop()!;
    this.spawn(to, this.stacks[best].length * CRATE, colX(best), mesh);
    this.game.audio.play('back');
  }

  /** Best column to head for: tall, near, and reachable a crate at a time. */
  private plan(p: MinigamePlayer): number {
    const here = THREE.MathUtils.clamp(colAt(p.character.position.x), 0, COLS - 1);
    let best = here;
    let bestScore = this.height(here);
    for (const dir of [-1, 1]) {
      let h = this.height(here);
      for (let c = here + dir; c >= 0 && c < COLS; c += dir) {
        const ch = this.height(c);
        if (ch > h + 1) break;
        h = ch;
        const score = ch - Math.abs(c - here) * 0.3;
        if (score > bestScore + 0.2) {
          bestScore = score;
          best = c;
        }
      }
    }
    return best;
  }

  /** A crate is about to land on this column at about head height. */
  private threat(c: number, feet: number): boolean {
    return this.falling.some((f) => f.col === c && f.y > feet && (f.y - feet - HEAD) / FALL_SPEED < 0.55);
  }

  private cpu(p: MinigamePlayer, dt: number): { move: number; jump: boolean } {
    const pos = p.character.position;
    const here = THREE.MathUtils.clamp(colAt(pos.x), 0, COLS - 1);
    p.data.think = (p.data.think as number) - dt;
    if ((p.data.think as number) <= 0) {
      p.data.think = 0.3 + (p.seat % 3) * 0.08;
      const rng = this.game.rng;
      let target = this.plan(p);
      // Step aside from a crate overhead (most of the time).
      if (this.threat(here, pos.y) && rng.next() < 0.8) {
        const sides = [here - 1, here + 1].filter((c) => this.height(c) <= this.height(here) + 1);
        if (sides.length) target = sides[rng.int(0, sides.length - 1)];
      }
      p.data.target = target;
    }
    const target = p.data.target as number;
    const dx = colX(target) - pos.x;
    const move = Math.abs(dx) < 0.12 ? 0 : Math.sign(dx);
    const next = here + Math.sign(dx);
    const wall = move !== 0 && this.top(next) > pos.y + 0.05 && Math.abs(colX(here) - pos.x) < CRATE * 0.45;
    return { move, jump: wall };
  }

  play(dt: number): void {
    this.dropT -= dt;
    if (this.dropT <= 0) {
      this.dropT = DROP_EVERY;
      this.dropCrate();
    }
    this.toppleT -= dt;
    if (this.toppleT <= 0) {
      this.toppleT = TOPPLE_EVERY;
      this.topple();
    }

    for (const p of this.players) {
      const c = p.character;
      const pos = c.position;
      let move = 0;
      let jump = false;
      const stunned = (p.data.stun as number) > 0;
      if (stunned) {
        p.data.stun = (p.data.stun as number) - dt;
        if ((p.data.stun as number) <= 0) {
          c.setExpression('determined');
          p.data.guard = GUARD;
        }
      } else if (p.controller) {
        p.data.guard = (p.data.guard as number) - dt;
        move = stick(p).x;
        if (Math.abs(move) < 0.2) move = 0;
        jump = p.controller.pressed('a');
      } else {
        p.data.guard = (p.data.guard as number) - dt;
        ({ move, jump } = this.cpu(p, dt));
      }

      // Sideways, stopping at any stack taller than our feet.
      const kx = p.data.kx as number;
      p.data.kx = kx * Math.max(0, 1 - dt * 4);
      const vx = move * SPEED + kx;
      let nx = pos.x + vx * dt;
      if (vx > 0) {
        const edge = colAt(nx + W);
        if (this.top(edge) > pos.y + 0.05) nx = Math.min(nx, colX(edge) - CRATE / 2 - W - 0.001);
      } else if (vx < 0) {
        const edge = colAt(nx - W);
        if (this.top(edge) > pos.y + 0.05) nx = Math.max(nx, colX(edge) + CRATE / 2 + W + 0.001);
      }
      pos.x = nx;
      face(p, new THREE.Vector3(move, 0, move === 0 ? 1 : 0), dt);

      const floor = this.ground(pos.x);
      const grounded = pos.y <= floor + 0.001 && (p.data.vy as number) <= 0;
      if (grounded && jump) {
        p.data.vy = JUMP_V;
        c.pose = 'jump';
        this.game.audio.play('jump');
      }
      if (!grounded || (p.data.vy as number) > 0) {
        p.data.vy = (p.data.vy as number) - GRAVITY * dt;
        pos.y += (p.data.vy as number) * dt;
        if (pos.y <= floor) {
          pos.y = floor;
          p.data.vy = 0;
          c.land();
          if (c.pose === 'jump') c.pose = 'idle';
        }
      } else {
        pos.y = floor;
        if (!stunned) moveAnim(p, Math.abs(move));
      }
    }

    this.updateFalling(dt);

    const winners = this.players.filter((p) => p.character.position.y >= GOAL * CRATE - 0.01 && (p.data.vy as number) === 0);
    if (winners.length) this.finish(winners);
  }

  private updateFalling(dt: number): void {
    for (const f of [...this.falling]) {
      f.y -= FALL_SPEED * dt;
      f.slide = Math.min(1, f.slide + dt * 4);
      const x = THREE.MathUtils.lerp(f.fromX, colX(f.col), f.slide);
      const land = this.top(f.col);
      f.marker.position.set(colX(f.col), land + 0.03, 0.4);
      // The shadow swells and darkens as the crate comes down on it.
      f.marker.scale.setScalar(THREE.MathUtils.clamp(1.15 - (f.y - land) / 18, 0.35, 1));
      f.mesh.position.set(x, Math.max(f.y, land) + CRATE / 2, 0);
      if (f.grow < 1) {
        f.grow = Math.min(1, f.grow + dt * 6);
        f.mesh.scale.setScalar(0.35 + 0.65 * f.grow);
      }

      // Bonk anyone it comes down on: stunned and knocked toward the lower side.
      for (const p of this.players) {
        const pos = p.character.position;
        if (f.hit.has(p.seat) || Math.abs(pos.x - x) > CRATE / 2 + W - 0.08) continue;
        if (f.y > pos.y + 0.3 && f.y < pos.y + HEAD) {
          f.hit.add(p.seat);
          const here = colAt(pos.x);
          const l = this.height(here - 1);
          const r = this.height(here + 1);
          p.data.kx = (l === r ? Math.sign(pos.x - x) || 1 : l < r ? -1 : 1) * KNOCK;
          p.data.vy = 5;
          this.game.audio.play('pop');
          this.chips.emit([pos.x, pos.y + HEAD, 0.5], { count: 12, color: WOODS, size: 0.16, speed: 3, lift: 4 });
          if ((p.data.stun as number) > 0 || (p.data.guard as number) > 0) continue;
          p.data.stun = STUN;
          p.character.pose = 'sulk';
          p.character.setExpression('surprised');
        }
      }
      if (f.y <= land) {
        this.remove(f);
        this.place(f.col, f.mesh);
        this.game.audio.play('boom');
        for (const s of [-1, 1]) this.dust.emit([colX(f.col) + s * 0.5, land + 0.1, 0.8], { count: 5, color: [0xe8cfa8, 0xcfae84], size: 0.42, speed: 2, lift: 1, gravity: 0, life: 0.5 });
        // Anyone it couldn't knock clear gets squeezed up on top.
        const top = this.top(f.col);
        for (const p of this.players) {
          const pos = p.character.position;
          if (pos.y < top - 0.05 && Math.abs(pos.x - colX(f.col)) < CRATE / 2 + W - 0.02) {
            pos.y = top;
            p.data.vy = 0;
          }
        }
      }
    }
  }

  private remove(f: Falling): void {
    this.falling.splice(this.falling.indexOf(f), 1);
    this.scene.remove(f.marker);
  }

  animate(dt: number): void {
    super.animate(dt);
    sceneryClock.value = this.t;
    this.dust.update(dt);
    this.chips.update(dt);
    this.trolley.position.x += (this.trolleyX - this.trolley.position.x) * Math.min(1, dt * 7);
    this.boats.forEach((b, i) => {
      b.rotation.z = Math.sin(this.t * 0.8 + i * 2) * (i < 2 ? 0.018 : 0.14);
      b.position.y = WATER_Y + (i < 2 ? 0.4 : 0.1) + Math.sin(this.t * 1.1 + i) * 0.07;
    });
    this.gulls.forEach((g, i) => flyBird(g, this.t, i * 5 - 7, -13, 6 + i * 2, 11 + i * 0.9, 0.35, i * 1.7));
    for (const p of this.players) {
      if ((p.data.stun as number) > 0) p.character.rotation.y += dt * 10;
      else if (p.character.pose === 'sulk') p.character.pose = 'idle';
    }
  }

  /** Highest climbers win when time runs out. */
  protected standing(p: MinigamePlayer): number | number[] {
    return Math.round(p.character.position.y / CRATE);
  }

  timeout(): number[] {
    const h = (p: MinigamePlayer) => Math.round(p.character.position.y / CRATE);
    const best = Math.max(...this.players.map(h));
    return this.players.filter((p) => h(p) === best).map((p) => p.seat);
  }
}

export const crateClimb: MinigameDef = {
  id: 'crateclimb',
  name: 'Crate Climb',
  kind: 'ffa',
  duel: true,
  song: crateClimbTheme,
  rules: 'Crates rain onto the dock! Hop from stack to stack and be first to stand eight crates high. A crate on the head stuns you, and tall stacks topple.',
  controls: 'Stick: move · A: jump',
  create: () => new CrateClimb(),
};
