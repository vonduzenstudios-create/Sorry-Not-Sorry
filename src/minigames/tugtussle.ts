import * as THREE from 'three';
import { tugTheme } from '../audio/songs/minigameThemes';
import { cachedModel, Model } from '../render/model';
import { css } from '../render/palette';
import { bevelBox, bevelCylinder } from '../render/refine';
import { ellipsoid, ripple, type Sdf } from '../render/sculpt';
import { cpuMash, scorePanel } from './common';
import { barrel, bunting, Bursts, bush, copies, crate, flowers, grassTuft, ground, leafTree, Motes, noise2, rock, smooth, spots, stage } from './setdressing';
import { Minigame, type MinigameDef, type MinigamePlayer } from './types';

/** Rope travel that wins the match. */
const WIN = 2.2;
const PIT = 1.1;
const TUG = 0.16;
const DRAG = 2.6;
/** How far each teammate stands from the rope's middle. */
const GRIP = [1.8, 3];

const RED = 0xa8342c;
const TRIM = 0xf2e4cc;
const STRAW = 0xdcae4e;

/** Three-strand rope along X with a scarlet ribbon knotted at the middle. */
function ropeModel(): THREE.Mesh {
  return cachedModel('tu-rope', () => {
    const m = new Model();
    const half = 4.5;
    for (let s = 0; s < 3; s++) {
      const pts = Array.from({ length: 181 }, (_, i) => {
        const k = i / 180;
        const a = k * 88 + (s / 3) * Math.PI * 2;
        return new THREE.Vector3(-half + k * half * 2, Math.cos(a) * 0.04, Math.sin(a) * 0.04);
      });
      m.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 540, 0.044, 7), s === 1 ? 0xc99a56 : 0xe0b872, { finish: 'fabric' });
    }
    for (const x of [-half, half]) {
      m.add(new THREE.SphereGeometry(0.13, 18, 12), 0xd0a25e, { at: [x, 0, 0], finish: 'fabric' });
      for (let i = 0; i < 7; i++) m.add(new THREE.ConeGeometry(0.03, 0.34, 6), 0xe0b872, { at: [x + Math.sign(x) * 0.2, Math.sin(i) * 0.05, Math.cos(i) * 0.05], rot: [0, 0, -Math.sign(x) * (Math.PI / 2 + Math.sin(i * 3) * 0.3)] });
    }
    // Ribbon: a knot, two loops and two tails.
    m.add(new THREE.SphereGeometry(0.13, 20, 14), 0xd8283a, { scale: [0.8, 1, 1], roughness: 0.6 });
    for (const s of [-1, 1]) {
      m.add(new THREE.TorusGeometry(0.13, 0.05, 10, 28), 0xd8283a, { at: [s * 0.2, 0.13, 0.03], rot: [0, 0, s * 0.6], scale: [1.2, 0.75, 0.9], roughness: 0.6 });
      const tail = new THREE.BoxGeometry(0.17, 0.85, 0.025, 4, 16, 1).translate(0, -0.42, 0);
      const pos = tail.getAttribute('position');
      for (let i = 0; i < pos.count; i++) {
        const y = pos.getY(i);
        pos.setZ(i, pos.getZ(i) + Math.sin(y * 7 + s) * 0.05);
        if (y < -0.75) pos.setY(i, y + (0.085 - Math.abs(pos.getX(i))) * 1.3);
      }
      tail.computeVertexNormals();
      m.add(tail, 0xe23b4a, { at: [s * 0.05, -0.05, 0.08], rot: [0, 0, s * 0.2], roughness: 0.65 });
    }
    return m;
  });
}

/** Gambrel barn: board walls, white trim, crossed doors and a hayloft. */
function barn(): THREE.Mesh {
  return cachedModel('tu-barn', () => {
    const m = new Model();
    const [w, d, h] = [6, 7.5, 3.4];
    const roof: [number, number][] = [[-w / 2 - 0.35, h - 0.15], [-w / 2 + 0.75, h + 1.75], [0, h + 2.75], [w / 2 - 0.75, h + 1.75], [w / 2 + 0.35, h - 0.15]];
    const face = new THREE.Shape([[-w / 2, 0], [-w / 2, h], [-w / 2 + 0.9, h + 1.65], [0, h + 2.6], [w / 2 - 0.9, h + 1.65], [w / 2, h], [w / 2, 0]].map(([x, y]) => new THREE.Vector2(x, y)));
    m.add(new THREE.ExtrudeGeometry(face, { depth: d, bevelEnabled: false }).translate(0, 0, -d / 2), RED, { finish: 'wood' });
    for (let i = 0; i < 4; i++) {
      const [[x0, y0], [x1, y1]] = [roof[i], roof[i + 1]];
      const len = Math.hypot(x1 - x0, y1 - y0);
      const rows = Math.round(len / 0.36);
      for (let r = 0; r < rows; r++) {
        const k = (r + 0.5) / rows;
        m.add(bevelBox(len / rows + 0.1, 0.12, d + 0.7, 0.03, 1), r % 2 ? 0x5a5f70 : 0x4c5162, { at: [x0 + (x1 - x0) * k, y0 + (y1 - y0) * k + 0.1, 0], rot: [0, 0, Math.atan2(y1 - y0, x1 - x0) + (i < 2 ? 0.05 : -0.05)], finish: 'wood', grain: 'z' });
      }
      m.add(bevelBox(len + 0.1, 0.2, 0.14, 0.03), TRIM, { at: [(x0 + x1) / 2, (y0 + y1) / 2, d / 2 + 0.3], rot: [0, 0, Math.atan2(y1 - y0, x1 - x0)] });
    }
    const z = d / 2 + 0.06;
    for (const s of [-1, 1]) {
      m.add(bevelBox(1.35, 2.5, 0.1, 0.03), 0x8f2a24, { at: [s * 0.7, 1.25, z], finish: 'wood' });
      for (const [x, y, bw, bh, r] of [[0, 0.1, 1.35, 0.14, 0], [0, 2.42, 1.35, 0.14, 0], [-0.61, 1.25, 0.14, 2.5, 0], [0.61, 1.25, 0.14, 2.5, 0], [0, 1.25, 0.12, 2.65, 0.46], [0, 1.25, 0.12, 2.65, -0.46]]) m.add(bevelBox(bw, bh, 0.08, 0.02, 1), TRIM, { at: [s * 0.7 + x, y, z + 0.07], rot: [0, 0, r] });
      m.add(bevelBox(0.16, h, 0.16, 0.03), TRIM, { at: [s * (w / 2), h / 2, z - 0.03] });
      m.add(bevelBox(0.8, 0.8, 0.1, 0.03), TRIM, { at: [s * 2.15, 1.8, z] });
      m.add(bevelBox(0.6, 0.6, 0.08, 0.02, 1), 0xffd890, { at: [s * 2.15, 1.8, z + 0.04], glow: 0.7 });
      m.add(new THREE.BoxGeometry(0.06, 0.6, 0.1), TRIM, { at: [s * 2.15, 1.8, z + 0.05] });
    }
    m.add(bevelBox(1.5, 1.3, 0.1, 0.03), TRIM, { at: [0, h + 0.95, z] });
    m.add(new THREE.BoxGeometry(1.2, 1, 0.1), 0x3a2228, { at: [0, h + 0.95, z + 0.03] });
    m.add(new THREE.SphereGeometry(0.55, 24, 14), STRAW, { at: [0, h + 0.62, z - 0.02], scale: [1, 0.55, 0.6], finish: 'fur' });
    return m;
  });
}

/** Round hay bale lying on its side. */
function bale(): THREE.Mesh {
  return cachedModel('tu-bale', () => {
    const m = new Model();
    const shape: Sdf = ripple((x, y, z) => { const e = [Math.hypot(y - 0.62, z) - 0.55, Math.abs(x) - 0.45]; return Math.hypot(Math.max(e[0], 0), Math.max(e[1], 0)) + Math.min(Math.max(...e), 0) - 0.08; }, (x, y, z) => (noise2(Math.atan2(y - 0.62, z) * 14 + 60, x * 14 + 40) - 0.5) * 0.045);
    const dark = new THREE.Color(0xa87830);
    m.sculpt(shape, STRAW, { cell: 0.065, min: [-0.6, -0.06, -0.7], max: [0.6, 1.32, 0.7], finish: 'fur', paint: (c, x, y, z) => void (Math.abs(x) > 0.42 && c.lerp(dark, 0.35 + 0.35 * Math.sin(Math.hypot(y - 0.62, z) * 42 + Math.atan2(y - 0.62, z)))) });
    for (const x of [-0.24, 0.24]) m.add(new THREE.TorusGeometry(0.645, 0.022, 8, 48).rotateY(Math.PI / 2), 0xb8432f, { at: [x, 0.62, 0] });
    return m;
  });
}

function pumpkin(): THREE.Mesh {
  return cachedModel('tu-pumpkin', () => {
    const shape: Sdf = ripple(ellipsoid([0, 0.3, 0], [0.4, 0.3, 0.4]), (x, _y, z) => (Math.abs(Math.cos(Math.atan2(z, x) * 5)) - 0.6) * 0.07);
    const deep = new THREE.Color(0xb8480f);
    const m = new Model().sculpt(shape, 0xf08a24, { cell: 0.045, min: [-0.46, -0.05, -0.46], max: [0.46, 0.66, 0.46], roughness: 0.45, paint: (c, x, _y, z) => void c.lerp(deep, 0.6 * (1 - Math.abs(Math.cos(Math.atan2(z, x) * 5)))) });
    const stem = new THREE.CatmullRomCurve3([new THREE.Vector3(0, 0.5, 0), new THREE.Vector3(0.02, 0.68, 0), new THREE.Vector3(0.12, 0.8, 0.02)]);
    return m.add(new THREE.TubeGeometry(stem, 8, 0.045, 8), 0x6a7a3a, { finish: 'wood' });
  });
}

/** Tapered stone-and-timber windmill body; the sails turn separately. */
function millTower(): THREE.Mesh {
  return cachedModel('tu-mill', () => {
    const m = new Model();
    m.add(bevelCylinder(1.15, 1.8, 5.4, 40, 0.05), TRIM, { at: [0, 2.7, 0], finish: 'plaster' });
    for (let i = 0; i < 5; i++) m.add(new THREE.TorusGeometry(1.76 - i * 0.135, 0.06, 8, 48).rotateX(Math.PI / 2), 0x7a5138, { at: [0, 0.3 + i * 1.12, 0], finish: 'wood' });
    m.add(new THREE.ConeGeometry(1.5, 1.6, 40), 0xb8482f, { at: [0, 6.15, 0], finish: 'wood' });
    m.add(new THREE.SphereGeometry(0.16, 16, 10), 0xf0b53e, { at: [0, 7, 0], finish: 'metal' });
    m.add(bevelBox(0.95, 1.7, 0.3, 0.05), 0x5c3c2a, { at: [0, 0.85, 1.66], finish: 'wood' });
    for (const y of [2.5, 4]) m.add(bevelBox(0.55, 0.7, 0.3, 0.05), 0xffd080, { at: [0, y, 1.52 - (y - 2.5) * 0.12], glow: 0.7 });
    return m;
  });
}

function millSails(): THREE.Mesh {
  return cachedModel('tu-sails', () => {
    const m = new Model();
    m.add(new THREE.SphereGeometry(0.26, 24, 14), 0x7a5138, { finish: 'wood' });
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2;
      const at = (x: number, y: number, z = 0): [number, number, number] => [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a), z];
      m.add(bevelBox(0.13, 3.5, 0.12, 0.03, 1), 0x7a5138, { at: at(0, 1.75), rot: [0, 0, a], finish: 'wood' });
      m.add(bevelBox(0.8, 2.6, 0.04, 0.015, 1), i % 2 ? 0xd8583c : 0xf4e8d0, { at: at(0.46, 2.1, 0.03), rot: [0, 0.12, a], finish: 'fabric' });
      for (let k = 0; k < 6; k++) m.add(bevelBox(0.88, 0.05, 0.07, 0.015, 1), 0x7a5138, { at: at(0.44, 0.85 + k * 0.5, 0.07), rot: [0, 0, a], finish: 'wood', grain: 'x' });
    }
    return m;
  });
}

/** Striped hot-air balloon with a wicker basket. */
function balloon(a: number, b: number): THREE.Mesh {
  return cachedModel(`tu-balloon:${a}`, () => {
    const m = new Model();
    const pts = Array.from({ length: 25 }, (_, i) => {
      const k = (i / 24) * Math.PI;
      return new THREE.Vector2(Math.max(0.28 * (i > 20 ? 1 : 0), Math.sin(k) * 2 * (k > Math.PI / 2 ? 1 - (k - Math.PI / 2) * 0.12 : 1)), Math.cos(k) * (k > Math.PI / 2 ? 2.7 : 2.05));
    }).reverse();
    const other = new THREE.Color(b);
    const cream = new THREE.Color(0xfff0d0);
    const geo = new THREE.LatheGeometry(pts, 96);
    const pos = geo.getAttribute('position');
    for (let i = 0; i < pos.count; i++) {
      const k = 1 + Math.abs(Math.sin(Math.atan2(pos.getZ(i), pos.getX(i)) * 8)) * 0.045;
      pos.setXYZ(i, pos.getX(i) * k, pos.getY(i), pos.getZ(i) * k);
    }
    geo.computeVertexNormals();
    m.add(geo, a, { roughness: 0.6, paint: (c, x, y, z) => void (Math.abs(y - 0.1) < 0.34 ? c.copy(cream) : Math.sin(Math.atan2(z, x) * 8) > 0 && c.copy(other)) });
    for (let i = 0; i < 4; i++) m.add(new THREE.CylinderGeometry(0.02, 0.02, 1.1, 6), 0x5a4030, { at: [Math.cos(i * 1.57 + 0.78) * 0.32, -3.1, Math.sin(i * 1.57 + 0.78) * 0.32] });
    m.add(bevelBox(0.75, 0.6, 0.75, 0.12, 3), 0xb98448, { at: [0, -3.85, 0], finish: 'fabric' });
    m.add(bevelBox(0.82, 0.1, 0.82, 0.04), 0x7a5138, { at: [0, -3.54, 0] });
    return m;
  });
}

const DOWN = new THREE.Vector3(0, -1, 0);

/**
 * 2 vs 2 tug of war over a mud pit. Mash A to pull: drag the flag past your
 * line and the other team goes for a swim.
 */
class TugTussle extends Minigame {
  readonly timeLimit = 25;
  /** Rope middle along X. Team 0 pulls toward -X, team 1 toward +X. */
  private x = 0;
  private vel = 0;
  private rope = new THREE.Group();
  private board!: HTMLDivElement;
  private teamColors: number[] = [];
  private done = false;
  private bubbles: THREE.Mesh[] = [];
  private balloons: THREE.Mesh[] = [];
  private sails!: THREE.Mesh;
  private motes!: Motes;
  private bursts = new Bursts(this.scene);

  protected setup(): void {
    this.buildFair();
    this.rope.add(ropeModel());
    this.rope.position.y = 0.8;
    this.scene.add(this.rope);

    this.teamColors = [0, 1].map((t) => this.players.find((p) => p.team === t)!.character.def.colors.accent);
    for (const team of [0, 1]) {
      this.players
        .filter((p) => p.team === team)
        .forEach((p, i) => {
          p.data.grip = GRIP[i] * (team === 0 ? -1 : 1);
          p.data.rate = 5.8 + this.game.rng.next() * 2.2;
          p.data.pull = 0;
          // Yaw first so the lean tips each puller back along the rope.
          p.character.rotation.order = 'YXZ';
          p.character.rotation.y = team === 0 ? Math.PI / 2 : -Math.PI / 2;
          p.character.position.z = (i - 0.5) * 0.2;
        });
    }
    this.place();
    this.camera.position.set(0, 5.2, 12.8);
    this.camera.lookAt(0, 1.25, 0);
    this.board = scorePanel(this.overlay);
    this.renderScore();
  }

  /** Harvest fair on a farm: the pit, the crowd-side trimmings and rolling fields behind. */
  private buildFair(): void {
    const s = this.scene;
    stage(s, { sky: [0x3a8fe0, 0xf8e0b8], sun: 0xffe4b8, power: 3.2, from: [-8, 11, 8], fill: [0xcfe4ff, 0xb09050, 0.5], extent: 15, fog: [0xd8dcc0, 50, 190] });
    // The pit: vertical sides at x = +-PIT, rounded off at both ends.
    const pit = (x: number, z: number) => Math.max(Math.abs(x) - PIT, Math.abs(z) - 3.1);
    const height = (x: number, z: number) => {
      return smooth(-z, 8, 34) * (noise2(x * 0.06 + 9, z * 0.06 + 3) * 3.6 - 1) + smooth(-z, 34, 95) * (noise2(x * 0.035 + 2, z * 0.03) * 13 + 1) + (noise2(x * 0.9, z * 0.9) - 0.5) * 0.12 * smooth(Math.abs(z), 2, 4);
    };
    const dirt = new THREE.Color(0x9a6c40);
    const lush = new THREE.Color(0x8fbe48);
    const wheat = new THREE.Color(0xe0b850);
    s.add(ground({
      size: [150, 110], at: [0, -44], cell: 0.9, height: (x, z) => height(x, z) - (Math.hypot(x, z) < 13 ? 0.6 : 0), color: 0x5f9a3c, finish: 'foliage',
      // Patchwork of crops on the far hills.
      paint: (c, x, _y, z) => {
        const patch = Math.floor(noise2(Math.round(x / 9) * 3.7, Math.round(z / 8) * 2.9) * 4);
        const far = smooth(-z, 18, 26);
        c.lerp(patch === 0 ? wheat : patch === 1 ? lush : patch === 2 ? new THREE.Color(0x3f8040) : c, far * 0.85);
        if (patch < 3) c.multiplyScalar(1 - far * 0.12 * (0.5 + 0.5 * Math.sin((x + z * 0.4) * 3)));
      },
    }));
    // The green around the pit in finer detail, with worn patches where feet dig in.
    s.add(ground({
      size: [28, 22], at: [0, -1.5], cell: 0.11, color: 0x5a9a38, finish: 'foliage',
      height: (x, z) => (pit(x, z) < 0 ? -1.2 : height(x, z)),
      paint: (c, x, _y, z) => {
        c.lerp(lush, smooth(noise2(x * 0.8, z * 0.8), 0.3, 0.8) * 0.65);
        const worn = 1 - smooth(Math.abs(z) + (noise2(x * 1.6, z * 1.6) - 0.5) * 1.3, 0.5, 1.4);
        c.lerp(dirt, Math.max(worn * smooth(6.5 - Math.abs(x), 0, 1.5), 1 - smooth(pit(x, z) + noise2(x * 3, z * 3) * 0.2, 0.05, 0.4)) * 0.85);
        const line = Math.abs(Math.abs(x) - WIN);
        if (line < 0.09 && Math.abs(z) < 3) c.setHex(0xfff6e4);
      },
    }));

    const set = new Model();
    // Timber shoring round the mud.
    for (const side of [-1, 1]) {
      for (let i = 0; i < 9; i++) set.add(bevelCylinder(0.13, 0.13, 1.1 + ((i * 7) % 3) * 0.06, 18, 0.05), i % 2 ? 0x8a5c38 : 0x744a2c, { at: [side * (PIT + 0.02), -0.52, -3 + i * 0.75], finish: 'wood' });
      set.add(bevelBox(0.16, 0.2, 6.4, 0.05), 0x8a5c38, { at: [side * (PIT + 0.05), -0.14, 0], finish: 'wood', grain: 'z' });
      set.add(bevelBox(PIT * 2 + 0.3, 0.55, 0.2, 0.06), 0x7e5232, { at: [0, -0.24, side * 3.1], finish: 'wood', grain: 'x' });
      // Finish-line posts with pennants.
      for (const z of [-1.9, 2.8]) {
        for (let k = 0; k < 5; k++) set.add(new THREE.CylinderGeometry(0.075, 0.075, 0.27, 18), k % 2 ? 0xfff0d8 : 0xd8383c, { at: [side * WIN, 0.13 + k * 0.27, z], roughness: 0.5 });
        set.add(new THREE.SphereGeometry(0.12, 18, 12), 0xf0b53e, { at: [side * WIN, 1.42, z], metalness: 0.75, roughness: 0.22 });
      }
    }
    // Bunting strung between tall poles behind the pullers.
    const poles = [-9.4, -4.7, 0, 4.7, 9.4];
    poles.forEach((x, i) => {
      set.add(bevelCylinder(0.08, 0.11, 3.6, 18, 0.03), 0xf2e4cc, { at: [x, 1.8, -4.4], roughness: 0.6 });
      set.add(new THREE.SphereGeometry(0.17, 20, 12), 0xf0b53e, { at: [x, 3.68, -4.4], metalness: 0.75, roughness: 0.22 });
      if (i) bunting(set, [poles[i - 1], 3.5, -4.4], [x, 3.5, -4.4], [0xd8383c, 0xf0b030, 0x2f8f8a, 0xf4e8d0, 0x3f62b8], 0.75, 0.42);
    });
    // Post-and-rail fence along the back of the green.
    for (let i = 0; i < 13; i++) {
      const x = -13.2 + i * 2.2;
      set.add(bevelBox(0.2, 1.15, 0.2, 0.05), TRIM, { at: [x, 0.5, -7], rot: [0, 0, Math.sin(i * 3) * 0.03], finish: 'wood' });
      for (const y of [0.42, 0.85]) if (i) set.add(bevelBox(2.2, 0.14, 0.08, 0.025, 1), TRIM, { at: [x - 1.1, y, -6.94], finish: 'wood', grain: 'x' });
    }
    s.add(set.mesh());

    // Thick, slowly heaving mud.
    const mud = ground({
      size: [PIT * 2 + 0.1, 6.2], cell: 0.07, color: 0x5e3820, roughness: 0.16, finish: 'plain',
      height: (x, z) => -0.42 + (noise2(x * 2.2 + 4, z * 2.2) - 0.5) * 0.14 + Math.sin(x * 7 + z * 3) * 0.012,
      paint: (c, x, _y, z) => void c.multiplyScalar(0.8 + noise2(x * 2.6, z * 2.6) * 0.5),
    });
    s.add(mud);
    for (let i = 0; i < 9; i++) {
      const b = cachedModel('tu-bubble', () => new Model().add(new THREE.SphereGeometry(0.17, 22, 14), 0x7a4c2c, { roughness: 0.08 }));
      b.position.set(((i * 0.77) % 1.7) - 0.85, -0.42, -2.7 + i * 0.66);
      s.add(b);
      this.bubbles.push(b);
    }

    const put = (mesh: THREE.Mesh, x: number, z: number, ry = 0, k = 1, y = height(x, z)) => {
      mesh.position.set(x, y, z);
      mesh.rotation.y = ry;
      mesh.scale.setScalar(k);
      s.add(mesh);
      return mesh;
    };
    put(barn(), -9.8, -16, 0.38, 1.15);
    put(millTower(), 10.5, -19, -0.2, 1.2);
    this.sails = put(millSails(), 10.5 - 0.42, -19 + 2.1, -0.2, 1.2, height(10.5, -19) + 5.9);
    for (const [x, z, ry, k] of [[-6.6, -5.7, 0.3, 1], [-5.2, -5.9, -0.2, 1], [6.4, -5.8, 1.2, 1.05], [8.2, 4.4, 0.8, 0.95], [-8.4, 4, -0.6, 1], [-16, -11, 0.4, 1.2], [3, -13, 1.1, 1.2], [18, -12, 0.2, 1.2]]) put(bale(), x, z, ry, k);
    put(bale(), -5.9, -5.8, 0.1, 0.95, 1.12);
    s.add(copies(pumpkin(), [[-7.4, 5.1, 1], [-6.7, 5.6, 0.7], [7.1, 5.3, 1.1], [6.3, 5.8, 0.7], [7.8, 6, 0.85], [5.3, -5.6, 1], [4.7, -5.3, 0.65], [-3.9, -5.6, 0.9], [-3.3, -5.3, 0.6], [9.6, -5.4, 1.2]].map(([x, z, k], i) => ({ x, z, s: k, ry: i * 2.1 })), true, height));
    put(crate(0.45, 0.7, 0xc08a4e, 0x8a5c38), 7.6, -5.7, 0.3);
    put(barrel(), 8.8, -5.9);
    put(rock(1, 0x9a94a0, 0x7fae4c), -9.8, 5.2, 0, 0.6);
    const open = (x: number, z: number) => Math.abs(z) > 2.6 && Math.hypot(x + 9.8, z + 16) > 6 && Math.hypot(x - 10.5, z + 19) > 4;
    s.add(copies(leafTree(1, 0x4f8f3c, 0xb0cc50), spots(61, 9, [22, 5], (x, z) => open(x, z) && Math.abs(x) > 3, [1, 1.5], [0, -13]), true, height));
    s.add(copies(leafTree(2, 0xb8662a, 0xf0b440), spots(62, 7, [22, 5], (x, z) => open(x, z) && Math.abs(x) > 3, [1, 1.4], [0, -13]), true, height));
    s.add(copies(leafTree(1, 0x4f8f3c, 0xb0cc50, true), spots(63, 60, [62, 28], open, [1.3, 2.2], [0, -50]), false, height));
    s.add(copies(leafTree(2, 0xb8662a, 0xf0b440, true), spots(64, 34, [62, 28], open, [1.3, 2], [0, -50]), false, height));
    s.add(copies(bush(1, 0x4a8a3a, 0xa8cc50, 0xd8383c), spots(65, 12, [12, 0.5], () => true, [0.9, 1.4], [0, -7.8]), true, height));
    s.add(copies(grassTuft(0x4f8f34, 0xc0d860), spots(66, 420, [13, 8], (x, z) => Math.abs(z) > 1.7 && pit(x, z) > 0.25 && (z < 0 || Math.abs(x) > 2.8 || z > 4.6), [0.7, 1.4], [0, 0]), false, height));
    s.add(copies(flowers(0xfff4e0), spots(67, 34, [12, 7], open, [0.9, 1.5]), false, height), copies(flowers(0xf0687a), spots(68, 28, [12, 7], open, [0.9, 1.4]), false, height));
    for (const [a, b, x, y, z] of [[0xd8383c, 0xf0b030, -3.5, 9.5, -50], [0x2f8f8a, 0x3f62b8, 24, 13, -66]]) this.balloons.push(put(balloon(a, b), x, z, 0.4, 1.3, y));
    this.motes = new Motes(4, 70, [11, 2, 6], [0, 0, 0], 0xffe8a0, 0.08, 0.2);
    s.add(this.motes.points);
  }

  private place(): void {
    this.rope.position.x = this.x;
    for (const p of this.players) {
      const c = p.character;
      c.position.x = this.x + (p.data.grip as number);
      // Lean back while heaving.
      c.rotation.x = -(0.12 + (p.data.pull as number) * 0.2);
    }
  }

  private renderScore(): void {
    // A little gauge: where the flag sits between the two lines.
    const pct = Math.round(((this.x + WIN) / (WIN * 2)) * 100);
    this.board.innerHTML = `<span style="color:${css(this.teamColors[0])}">◀</span><span style="font-size:18px">${'▬'.repeat(Math.max(0, Math.round(pct / 10)))}⚑${'▬'.repeat(Math.max(0, 10 - Math.round(pct / 10)))}</span><span style="color:${css(this.teamColors[1])}">▶</span>`;
  }

  play(dt: number): void {
    if (this.done) return;
    for (const p of this.players) {
      const pulled = p.controller ? p.controller.pressed('a') : cpuMash(p, p.data.rate as number, dt);
      p.data.pull = Math.max(0, (p.data.pull as number) - dt * 5);
      if (pulled) {
        this.vel += p.team === 0 ? -TUG : TUG;
        p.data.tugs = ((p.data.tugs as number | undefined) ?? 0) + 1;
        p.data.pull = 1;
        p.character.pose = 'walk';
        p.character.moveSpeed = 1;
      } else if ((p.data.pull as number) <= 0) p.character.pose = 'idle';
      p.character.setExpression('determined');
    }
    this.vel *= Math.exp(-DRAG * dt);
    this.x += this.vel * dt;
    this.place();
    this.renderScore();
    if (Math.abs(this.x) >= WIN) {
      const winTeam = this.x < 0 ? 0 : 1;
      this.done = true;
      for (const p of this.players) {
        const won = p.team === winTeam;
        p.character.pose = won ? 'cheer' : 'sulk';
        p.character.setExpression(won ? 'happy' : 'surprised');
        p.character.rotation.x = 0;
        // The losers land in the mud.
        if (!won) p.character.position.set(Math.sign(this.x) * -0.3 + (p.data.grip as number) * 0.15, -0.55, p.character.position.z);
      }
      this.bursts.add(new THREE.Vector3(0, -0.3, 0), [0x5e3820, 0x7a4c2c, 0x47291a], 2.4, 0.9, 44);
      this.game.audio.play('boom');
      this.finish(this.players.filter((p) => p.team === winTeam));
    }
  }

  animate(dt: number): void {
    super.animate(dt);
    this.sails.rotation.z = this.t * 0.5;
    this.balloons.forEach((b, i) => (b.position.y += Math.sin(this.t * 0.6 + i * 2) * dt * 0.3));
    this.bubbles.forEach((b, i) => {
      // Swell, then pop flat and start over.
      const k = (this.t * (0.25 + (i % 3) * 0.08) + i * 0.37) % 1;
      b.scale.set(1, k < 0.92 ? 0.9 : 0.2, 1).multiplyScalar(0.15 + k * 0.85);
    });
    this.motes.update(this.t);
    this.bursts.update(dt);
    if (this.done) return;
    // Both fists on the rope.
    const aim = new THREE.Vector3();
    for (const p of this.players) {
      const { armL, armR, elbowL, elbowR } = p.character.rig;
      const tug = p.data.pull as number;
      armR.quaternion.setFromUnitVectors(DOWN, aim.set(-0.3, -1.5 + tug * 0.2, 1).normalize());
      armL.quaternion.setFromUnitVectors(DOWN, aim.set(0.3, -1.5 + tug * 0.2, 1).normalize());
      for (const e of [elbowL, elbowR]) if (e) e.rotation.x = -0.15 - tug * 0.7;
    }
  }

  protected standing(p: MinigamePlayer): number | number[] {
    return [p.team === 0 ? -this.x : this.x, (p.data.tugs as number | undefined) ?? 0];
  }

  timeout(): number[] {
    if (Math.abs(this.x) < 0.15) return [];
    const team = this.x < 0 ? 0 : 1;
    return this.players.filter((p) => p.team === team).map((p) => p.seat);
  }
}

export const tugTussle: MinigameDef = {
  id: 'tugtussle',
  name: 'Tug Tussle',
  kind: '2v2',
  song: tugTheme,
  rules: 'Mash A to haul on the rope. Pull the flag past your line to drag the other team into the mud!',
  controls: 'A: pull (mash!)',
  create: () => new TugTussle(),
};
