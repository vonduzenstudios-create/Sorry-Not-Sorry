import * as THREE from 'three';
import { volleyTheme } from '../audio/songs/volleyRaftThemes';
import { cachedModel, Model } from '../render/model';
import { css, Palette } from '../render/palette';
import { bevelBox, bevelCylinder } from '../render/refine';
import { face, moveAnim, scorePanel, stick } from './common';
import { bulbs, Bursts, bush, copies, crate, deepen, grassTuft, ground, lamp, Motes, noise2, palm, rectDist, rock, smooth, spots, stage, water, type Water } from './setdressing';
import { Minigame, type MinigameDef, type MinigamePlayer } from './types';

/** Court half length (X, either side of the net) and half width (Z). */
const HX = 6;
const HZ = 3.8;
const NET_H = 2.3;
const BALL_R = 0.3;
const GRAV = 14;
const SPEED = 6;
const JUMP_V = 7.5;
const PLAYER_GRAV = 22;
/** Highest point a standing player can still touch the ball. */
const REACH = 2.3;
const HIT_R = 1.05;
const WIN_SCORE = 5;
const BUMP_Y = 1;
const SPIKE_Y = 2.9;

/** Team 0 plays on -X, team 1 on +X. */
const sideOf = (team: number) => (team === 0 ? -1 : 1);

const CREAM = 0xf6ead2;
const TEAK = 0x9a6438;

/** Match ball: three-panel swirls in cream, amber and teal with sunken seams. */
function ballModel(): THREE.Mesh {
  return cachedModel('vb-ball', () => {
    const geo = new THREE.SphereGeometry(BALL_R, 72, 48);
    const pos = geo.getAttribute('position');
    // Each cube face carries three parallel strips; neighbors run crosswise.
    const strip = (x: number, y: number, z: number): [seam: number, id: number] => {
      const [ax, ay, az] = [Math.abs(x), Math.abs(y), Math.abs(z)];
      const m = Math.max(ax, ay, az);
      const [u, v, f] = m === ax ? [y / m, z / m, 0] : m === ay ? [z / m, x / m, 1] : [x / m, y / m, 2];
      const k = (u + 1) * 1.5;
      return [Math.min(Math.abs(k - 1) / 1.5, Math.abs(k - 2) / 1.5, 1 - Math.abs(u), 1 - Math.abs(v)), f === 0 ? Math.floor(k) % 2 : f === 1 ? 2 + (Math.floor(k) % 2) : 4];
    };
    for (let i = 0; i < pos.count; i++) {
      const [x, y, z] = [pos.getX(i), pos.getY(i), pos.getZ(i)];
      const k = 0.965 + 0.045 * smooth(strip(x, y, z)[0], 0, 0.12);
      pos.setXYZ(i, x * k, y * k, z * k);
    }
    geo.computeVertexNormals();
    const colors = [CREAM, 0xf0a020, CREAM, 0x1f8f98, 0xe8503c].map((c) => new THREE.Color(c));
    const seam = new THREE.Color(0x6a4a3a);
    return new Model().add(geo, CREAM, { roughness: 0.42, paint: (c, x, y, z) => {
      const [d, id] = strip(x, y, z);
      c.copy(colors[id]).lerp(seam, 1 - smooth(d, 0.015, 0.07));
    } });
  });
}

/** Knotted cord net with taped edges, lying in the YZ plane, centred at its middle. */
function netModel(width: number, height: number): THREE.Mesh {
  return cachedModel('vb-net', () => {
    const m = new Model();
    const cord = 0x3a3a50;
    const [nz, ny] = [36, 5];
    for (let i = 0; i <= nz; i++) m.add(new THREE.CylinderGeometry(0.012, 0.012, height, 5), cord, { at: [0, 0, -width / 2 + (i / nz) * width] });
    for (let j = 1; j < ny; j++) m.add(new THREE.CylinderGeometry(0.012, 0.012, width, 5).rotateX(Math.PI / 2), cord, { at: [0, -height / 2 + (j / ny) * height, 0] });
    m.add(bevelBox(0.09, 0.2, width, 0.03), CREAM, { at: [0, height / 2, 0], finish: 'fabric' });
    m.add(bevelBox(0.07, 0.11, width, 0.03), CREAM, { at: [0, -height / 2, 0], finish: 'fabric' });
    for (const s of [-1, 1]) {
      m.add(bevelBox(0.07, height, 0.1, 0.03), CREAM, { at: [0, 0, s * (width / 2 - 0.05)], finish: 'fabric' });
      // Striped side antennae.
      for (let k = 0; k < 6; k++) m.add(new THREE.CylinderGeometry(0.028, 0.028, 0.22, 12), k % 2 ? CREAM : 0xe8503c, { at: [0, height / 2 - 0.9 + k * 0.22 + 0.3, s * HZ], roughness: 0.4 });
    }
    return m;
  });
}

/** Surf shack: driftwood boards, thatch, a serving hatch and a sign board. */
function shack(): THREE.Mesh {
  return cachedModel('vb-shack', () => {
    const m = new Model();
    const [w, h, d] = [5, 2.7, 3];
    for (let i = 0; i < 9; i++) {
      const y = 0.65 + i * 0.3;
      const tone = [0x2f8f98, 0x37a0a4, 0x2a838e][i % 3];
      m.add(bevelBox(w, 0.28, 0.14, 0.03), tone, { at: [0, y, -d / 2], finish: 'wood', grain: 'x' });
      for (const x of [-1, 1]) m.add(bevelBox(0.14, 0.28, d, 0.03), tone, { at: [x * (w / 2), y, 0], finish: 'wood', grain: 'z' });
      // The hatch leaves a gap in the front wall.
      if (y < 1.4 || y > 2.75) m.add(bevelBox(w, 0.28, 0.14, 0.03), tone, { at: [0, y, d / 2], finish: 'wood', grain: 'x' });
      else for (const x of [-1, 1]) m.add(bevelBox(0.8, 0.28, 0.14, 0.03), tone, { at: [x * 2.1, y, d / 2], finish: 'wood', grain: 'x' });
    }
    m.add(new THREE.BoxGeometry(w - 0.3, 2.4, d - 0.4), 0x5a3426, { at: [0, 1.7, -0.25], glow: 0.35 });
    m.add(bevelBox(3.8, 0.14, 0.75, 0.04), 0xc98a50, { at: [0, 1.4, d / 2 + 0.25], finish: 'wood', grain: 'x' });
    // Bottles and cups on the counter.
    for (let i = 0; i < 6; i++) m.add(bevelCylinder(0.07, 0.09, 0.32, 18, 0.02), [0xf0a020, 0xe8503c, 0x7fd8d0, 0xe85a90][i % 4], { at: [-1.4 + i * 0.55, 1.63, d / 2 + 0.2], roughness: 0.1 });
    // Shaggy thatch in three courses.
    for (let row = 0; row < 3; row++) {
      for (const s of [-1, 1]) {
        for (let i = 0; i < 30; i++) {
          const x = -w / 2 - 0.4 + (i / 29) * (w + 0.8);
          const k = 0.35 + row * 0.75;
          m.add(new THREE.ConeGeometry(0.19, 1.25, 6), [0xd8a850, 0xc8963e, 0xe6bc68][(i * 7 + row) % 3], { at: [x, h + 1.75 - k * 0.72, s * k], rot: [s * (0.92 + Math.sin(i * 5 + row) * 0.07), 0, Math.sin(i * 3.3) * 0.12], scale: [1, 1, 0.6], finish: 'fur' });
        }
      }
    }
    m.add(new THREE.CapsuleGeometry(0.17, w + 0.9, 6, 16).rotateZ(Math.PI / 2), 0xb88438, { at: [0, h + 1.85, 0], finish: 'fur' });
    for (const x of [-1, 1]) for (const z of [-1, 1]) m.add(bevelCylinder(0.13, 0.15, 3.3, 16, 0.04), TEAK, { at: [x * (w / 2 + 0.02), 1.5, z * (d / 2 + 0.02)], finish: 'wood' });
    m.add(bevelBox(w + 1, 0.3, d + 1.4, 0.06), 0xb88454, { at: [0, 0.32, 0.3], finish: 'wood', grain: 'x' });
    // Sign: a painted wave and sun.
    m.add(bevelBox(2.4, 0.85, 0.12, 0.06), CREAM, { at: [0, 3.35, d / 2 + 0.75], rot: [-0.12, 0, 0], finish: 'wood', grain: 'x' });
    m.add(new THREE.CircleGeometry(0.26, 28), 0xf0a020, { at: [0.6, 3.42, d / 2 + 0.84], rot: [-0.12, 0, 0] });
    for (let i = 0; i < 3; i++) m.add(new THREE.TorusGeometry(0.2, 0.055, 8, 24, Math.PI), 0x1f8f98, { at: [-0.75 + i * 0.36, 3.2, d / 2 + 0.83], rot: [-0.12, 0, 0] });
    return m;
  });
}

function surfboard(color: number, stripe: number): THREE.Mesh {
  return cachedModel(`vb-board:${color}`, () => {
    const s = new THREE.Color(stripe);
    const pale = new THREE.Color(CREAM);
    const m = new Model();
    m.add(new THREE.SphereGeometry(1, 40, 60), color, { at: [0, 1.25, 0], scale: [0.32, 1.35, 0.055], roughness: 0.15, paint: (c, x, y) => {
      if (Math.abs(x) < 0.1) c.copy(pale);
      if (Math.abs(y - 0.25) < 0.16 || Math.abs(y + 0.15) < 0.06) c.copy(s);
    } });
    m.add(new THREE.ConeGeometry(0.09, 0.26, 4), stripe, { at: [0, 0.35, -0.14], rot: [-Math.PI / 2, 0, 0], scale: [0.25, 1, 1] });
    return m;
  });
}

/** Beach umbrella over a towel and a cooler. */
function sunshade(a: number, b: number): THREE.Mesh {
  return cachedModel(`vb-shade:${a}`, () => {
    const m = new Model();
    const canopy = new THREE.SphereGeometry(1.7, 64, 12, 0, Math.PI * 2, 0, Math.PI * 0.36);
    const pos = canopy.getAttribute('position');
    for (let i = 0; i < pos.count; i++) {
      const [x, y, z] = [pos.getX(i), pos.getY(i), pos.getZ(i)];
      const scallop = Math.abs(Math.sin(Math.atan2(z, x) * 4)) * 0.16 * smooth(Math.hypot(x, z), 0.6, 1.55);
      pos.setY(i, y * 0.75 + scallop - 0.1);
    }
    canopy.computeVertexNormals();
    const other = new THREE.Color(b);
    const tilt: [number, number, number] = [0.12, 0, 0.2];
    m.add(canopy, a, { at: [-0.2, 1.35, 0], rot: tilt, finish: 'fabric', paint: (c, x, _y, z) => void (Math.floor((Math.atan2(z, x) / Math.PI) * 4 + 8) % 2 && c.copy(other)) });
    m.add(new THREE.CylinderGeometry(0.045, 0.045, 2.7, 14), CREAM, { at: [0, 1.15, 0], rot: tilt, roughness: 0.4 });
    m.add(new THREE.SphereGeometry(0.09, 16, 10), 0xf0b53e, { at: [-0.29, 2.5, 0.12], metalness: 0.75, roughness: 0.22 });
    m.add(bevelBox(1.1, 0.05, 2.3, 0.02, 1), b, { at: [0.75, 0.04, 0.5], rot: [0, 0.3, 0], finish: 'fabric', paint: (c, _x, _y, z) => void (Math.floor(z / 0.29 + 10) % 3 === 0 && c.setHex(a)) });
    m.add(bevelBox(0.75, 0.5, 0.5, 0.09), 0xe8503c, { at: [-0.95, 0.25, 0.6], rot: [0, 0.4, 0], roughness: 0.3 });
    m.add(bevelBox(0.8, 0.14, 0.55, 0.05), CREAM, { at: [-0.95, 0.56, 0.6], rot: [0, 0.4, 0], roughness: 0.3 });
    return m;
  });
}

/** Lighthouse on a rocky point, lamp lit. */
function lighthouse(): THREE.Mesh {
  return cachedModel('vb-light', () => {
    const m = new Model();
    const band = new THREE.Color(0xd8483c);
    m.add(new THREE.CylinderGeometry(0.85, 1.4, 7, 48, 28), CREAM, { at: [0, 3.5, 0], finish: 'plaster', paint: (c, _x, y) => void (Math.floor((y + 3.5) / 1.4) % 2 && c.copy(band)) });
    m.add(bevelCylinder(1.2, 1.05, 0.3, 48, 0.06), 0x4a4a60, { at: [0, 7.1, 0], finish: 'metal' });
    m.add(new THREE.CylinderGeometry(0.62, 0.62, 1, 12), 0xffe08a, { at: [0, 7.7, 0], glow: 2.2 });
    for (let i = 0; i < 12; i++) m.add(new THREE.CylinderGeometry(0.025, 0.025, 0.55, 6), 0x4a4a60, { at: [Math.cos((i / 12) * Math.PI * 2) * 1.1, 7.5, Math.sin((i / 12) * Math.PI * 2) * 1.1] });
    m.add(new THREE.TorusGeometry(1.1, 0.03, 8, 40).rotateX(Math.PI / 2), 0x4a4a60, { at: [0, 7.78, 0] });
    m.add(new THREE.ConeGeometry(0.95, 0.9, 40), 0xd8483c, { at: [0, 8.65, 0], roughness: 0.4 });
    return m;
  });
}

/** Little sailing boat for the horizon. */
function sailboat(color: number): THREE.Mesh {
  return cachedModel(`vb-boat:${color}`, () => {
    const m = new Model();
    m.add(new THREE.SphereGeometry(1, 32, 16, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), TEAK, { at: [0, 0.35, 0], scale: [1.9, 0.75, 0.6], finish: 'wood', grain: 'x' });
    m.add(new THREE.CircleGeometry(1, 32).rotateX(-Math.PI / 2), 0xc98a50, { at: [0, 0.35, 0], scale: [1.9, 1, 0.6] });
    m.add(new THREE.CylinderGeometry(0.05, 0.06, 4, 10), CREAM, { at: [0, 2.2, 0] });
    for (const [pts, c] of [[[[0.12, 0.8], [1.8, 0.9], [0.12, 4.1]], color], [[[-0.12, 0.8], [-0.12, 3.6], [-1.6, 0.8]], CREAM]] as [number[][], number][]) m.add(new THREE.ExtrudeGeometry(new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y))), { depth: 0.04, bevelEnabled: false }), c, { finish: 'fabric' });
    return m;
  });
}

/**
 * 2 vs 2 beach volleyball. Players bump the ball automatically when they get
 * under it: the first touch sets it up for your partner, the second sends it
 * over. Jump with A near the net to spike it down hard. First to 5 points wins.
 */
class VolleyBash extends Minigame {
  readonly timeLimit = 60;
  private ball = new THREE.Group();
  private vel = new THREE.Vector3();
  private shadow!: THREE.Mesh;
  private ring!: THREE.Mesh;
  private land = new THREE.Vector3();
  private score = [0, 0];
  private teamColors: number[] = [];
  private board!: HTMLDivElement;
  /** Team that touched the ball last, how many touches in a row, and who. */
  private lastTeam = 0;
  private touches = 0;
  private lastToucher: MinigamePlayer | null = null;
  private cooldown = 0;
  /** Ball in play; otherwise counting down to the next serve. */
  private live = false;
  private pause = 0;
  private server = 0;
  private serveTeam = 0;
  private done = false;
  private sea!: Water;
  private boats: THREE.Mesh[] = [];
  private motes!: Motes;
  private bursts = new Bursts(this.scene);

  protected setup(): void {
    this.teamColors = [0, 1].map((t) => this.players.find((p) => p.team === t)!.character.def.colors.accent);
    this.buildBeach();
    this.ball.add(ballModel());
    this.scene.add(this.ball);
    this.shadow = new THREE.Mesh(new THREE.CircleGeometry(BALL_R, 20), new THREE.MeshBasicMaterial({ color: Palette.ink, transparent: true, opacity: 0.3 }));
    this.shadow.rotation.x = -Math.PI / 2;
    this.shadow.position.y = 0.02;
    this.ring = new THREE.Mesh(new THREE.RingGeometry(0.45, 0.6, 28), new THREE.MeshBasicMaterial({ color: 0xff4a30, transparent: true, opacity: 0.85 }));
    this.ring.rotation.x = -Math.PI / 2;
    this.ring.position.y = 0.025;
    this.scene.add(this.shadow, this.ring);

    for (const team of [0, 1]) {
      this.players
        .filter((p) => p.team === team)
        .forEach((p, i) => {
          p.data.home = new THREE.Vector3(sideOf(team) * (i === 0 ? 2.2 : 4.4), 0, i === 0 ? -1.4 : 1.4);
          p.data.vy = 0;
          p.data.err = new THREE.Vector3();
          p.data.react = 0;
          p.data.spike = false;
        });
    }

    this.camera.position.set(0, 9, 14.8);
    this.camera.lookAt(0, 1.95, 0);
    this.board = scorePanel(this.overlay);
    this.renderScore();
    this.serveTeam = this.game.rng.int(0, 1);
    this.startServe();
  }

  /** Golden hour on the bay: surf shack, umbrellas, a lighthouse on the point. */
  private buildBeach(): void {
    const s = this.scene;
    stage(s, { sky: [0x3f6fc8, 0xffb884], clouds: 0.9, sun: 0xffdcb8, power: 3.1, from: [-9, 9.5, 5], fill: [0xbcd0ff, 0xd89868, 0.6], extent: 16, fog: [0xf0b494, 60, 210] });
    const line = (x: number) => -11.6 + Math.sin(x * 0.18 + 1) * 1.1 + Math.sin(x * 0.43) * 0.4;
    const height = (x: number, z: number) => {
      const court = rectDist(x, z, HX + 1.5, HZ + 1.4, 1);
      const dune = smooth(court, 0.5, 4) * (noise2(x * 0.4, z * 0.4) - 0.35) * 0.45 + smooth(Math.abs(x), 13, 20) * noise2(x * 0.3, z * 0.3) * 1.2 * smooth(z, -9, -4);
      const scuffs = (noise2(x * 2.1, z * 2.1) * 0.6 + noise2(x * 4.7, z * 4.7) * 0.4 - 0.75) * 0.075;
      return dune + scuffs - smooth(line(x) + 1.6 - z, 0, 6) * 2;
    };
    const deep = new THREE.Color(0xb88448);
    const pale = new THREE.Color(0xf2deba);
    s.add(ground({
      size: [60, 32], at: [0, -5], cell: 0.17, height, color: 0xdcbc8c,
      paint: (c, x, y, z) => {
        c.lerp(pale, smooth(noise2(x * 0.7, z * 0.7), 0.3, 0.8) * 0.55);
        const court = rectDist(x, z, HX, HZ);
        if (court < 0) c.lerp(pale, 0.4);
        c.multiplyScalar(0.94 + 0.12 * noise2(x * 2.1, z * 2.1));
        c.lerp(deep, 1 - smooth(z - line(x), -0.1, 1.1));
        if (y < -0.5) c.lerp(deep, 0.5);
      },
    }));
    this.sea = water({ shallow: 0x4fc8c0, deep: 0x1f5fa8, shelf: 14, y: -0.32, size: 420, shore: '(-12.2 + sin(p.x * 0.18 + 1.0) * 1.1 + sin(p.x * 0.43) * 0.4 - p.y)' });
    s.add(this.sea);

    const set = new Model();
    // Court lines: webbing pegged into the sand.
    const tape = (w: number, d: number, x: number, z: number) => set.add(bevelBox(w, 0.035, d, 0.012, 1), 0x2f62b0, { at: [x, 0.012, z], finish: 'fabric' });
    for (const z of [-HZ, HZ]) tape(HX * 2 + 0.12, 0.12, 0, z);
    for (const x of [-HX, HX]) {
      tape(0.12, HZ * 2, x, 0);
      for (const z of [-HZ, HZ]) set.add(new THREE.SphereGeometry(0.11, 18, 10), 0xf0b53e, { at: [x, 0.03, z], scale: [1, 0.5, 1], metalness: 0.75, roughness: 0.22 });
    }
    // Net posts, padded in each team's color and guyed to pegs.
    const team = this.teamColors.map((c) => deepen(c));
    for (const side of [-1, 1]) {
      const z = side * (HZ + 0.4);
      set.add(bevelCylinder(0.1, 0.12, NET_H + 0.35, 24, 0.04), 0xb87c48, { at: [0, (NET_H + 0.35) / 2, z], finish: 'wood' });
      for (const [k, x] of [[0, -0.09], [1, 0.09]]) set.add(new THREE.CapsuleGeometry(0.13, 1.1, 8, 20), team[k], { at: [x, 0.85, z], finish: 'fabric' });
      set.add(new THREE.SphereGeometry(0.15, 20, 12), 0xf0b53e, { at: [0, NET_H + 0.42, z], metalness: 0.75, roughness: 0.22 });
      const guy = new THREE.LineCurve3(new THREE.Vector3(0, NET_H, z), new THREE.Vector3(0, 0, z + side * 1.5));
      set.add(new THREE.TubeGeometry(guy, 1, 0.02, 6), CREAM);
      set.add(bevelCylinder(0.05, 0.03, 0.3, 12, 0.01), TEAK, { at: [0, 0.08, z + side * 1.5], rot: [side * 0.4, 0, 0] });
      // Team flags at the far corners.
      const x = side * (HX + 1.3);
      set.add(bevelCylinder(0.05, 0.06, 3.2, 16, 0.02), CREAM, { at: [x, 1.6, -HZ - 1], roughness: 0.5 });
      const cloth = new THREE.BoxGeometry(0.75, 1.9, 0.025, 12, 20, 1).translate(0.4, 0, 0);
      const pos = cloth.getAttribute('position');
      for (let i = 0; i < pos.count; i++) pos.setZ(i, pos.getZ(i) + Math.sin(pos.getX(i) * 6 + pos.getY(i) * 1.4) * 0.09 * smooth(pos.getX(i), 0, 0.3));
      cloth.computeVertexNormals();
      set.add(cloth, team[side < 0 ? 0 : 1], { at: [x, 2.15, -HZ - 1], rot: [0, side < 0 ? Math.PI : 0, 0], finish: 'fabric', paint: (c, px, py) => void (Math.hypot(px - 0.4, py - 0.35) < 0.2 && c.setHex(CREAM)) });
    }
    // Strings of lights between torches along the back.
    const torches = [-13, -6.5, 0, 6.5, 13];
    torches.forEach((x, i) => {
      set.add(bevelCylinder(0.07, 0.09, 2.7, 14, 0.02), TEAK, { at: [x, 1.3, -7.2], finish: 'wood' });
      set.add(bevelCylinder(0.17, 0.09, 0.32, 20, 0.04), 0x4a3428, { at: [x, 2.75, -7.2] });
      for (let k = 0; k < 4; k++) set.add(new THREE.ConeGeometry(k ? 0.07 : 0.11, k ? 0.3 : 0.5, 10, 4), 0xffa21c, { at: [x + Math.cos(k * 2.1) * (k ? 0.07 : 0), 3.05 + (k ? 0 : 0.1), -7.2 + Math.sin(k * 2.1) * (k ? 0.07 : 0)], glow: 0.5, paint: (c, _x, y) => void c.lerp(new THREE.Color(0xe83a10), smooth(y, -0.1, 0.2)) });
      if (i % 2) lamp(s, 0xff9a40, 12, 7, [x, 2.9, -6.8]);
      if (i) bulbs(set, [torches[i - 1], 2.6, -7.2], [x, 2.6, -7.2], [0xffd890, 0xff9a6a, 0xa8e0d8], 0.7, 1.4);
    });
    s.add(set.mesh());
    const net = netModel(HZ * 2 + 0.8, 1.1);
    net.position.set(0, NET_H - 0.55, 0);
    s.add(net);

    const put = (mesh: THREE.Mesh, x: number, z: number, ry = 0, k = 1, y = height(x, z)) => {
      mesh.position.set(x, y, z);
      mesh.rotation.y = ry;
      mesh.scale.setScalar(k);
      s.add(mesh);
      return mesh;
    };
    put(shack(), -11.4, -8.6, 0.45);
    lamp(s, 0xffb060, 14, 7, [-10.6, 2.6, -6.2]);
    put(surfboard(0xe8503c, 0xf0a020), -7.6, -8.6, 0.2, 1, height(-7.6, -8.6) - 0.1);
    put(surfboard(0x1f8f98, 0xe8503c), -6.8, -8.9, -0.15, 1.05, height(-6.8, -8.9) - 0.1);
    put(surfboard(0xf0a020, 0x2f62b0), -6, -8.7, 0.1, 0.95, height(-6, -8.7) - 0.1);
    put(sunshade(0xe8503c, CREAM), 10.4, -7.6, 0.4);
    put(sunshade(0x1f8f98, 0xf4d070), 14.2, -5.2, -0.5);
    put(sunshade(0xf0a020, CREAM), 3.4, -9.4, 0.8, 0.9);
    put(sunshade(0x8a4fb0, CREAM), -13.6, -1.6, 1.6, 0.95);
    put(crate(0.42, 0.7, 0xc08a4e, 0x8a5c38), 8, -6.4, 0.4);
    for (const [seed, h, lean, x, z, ry] of [[0, 5, 1.3, 12.6, -9.2, 2.7], [1, 4.2, 0.9, 13.9, -8, 3.6], [2, 5.4, 1.2, -15.2, -8, 0.5], [3, 4.4, 0.8, -8.3, -9.8, 0.2], [1, 4.2, 0.9, 15.2, -1.4, 2.8]]) put(palm(seed, h, lean), x, z, ry);
    const edge = (x: number, z: number) => rectDist(x, z, HX + 2.4, HZ + 2, 1) > 0 && z > line(x) + 2.5;
    s.add(copies(grassTuft(0x7f9a48, 0xe0d080), spots(71, 170, [18, 9], (x, z) => edge(x, z) && Math.abs(x) > 9 - noise2(x, z) * 2, [1, 2]), false, height));
    s.add(copies(bush(2, 0x4a8f4a, 0xb8cc58, 0xe85a90), spots(72, 9, [17, 6], (x, z) => edge(x, z) && Math.abs(x) > 14, [1, 1.7]), true, height));
    s.add(copies(rock(2, 0xb09488), spots(73, 13, [22, 3], (x, z) => Math.abs(x) > 7 && z < line(x) + 1.5, [0.4, 1.1], [0, -12]), true, (x, z) => Math.max(-0.4, height(x, z))));

    // The bay: headlands, lighthouse and sails.
    for (const [x, z, k, c, seed] of [[-52, -70, 13, 0x7a6a80, 1], [-34, -78, 9, 0x6f7a80, 3], [44, -62, 9, 0x8a7078, 2], [58, -72, 14, 0x756a86, 4], [30, -64, 4.5, 0x8a7078, 5]]) {
      const head = rock(seed, c, 0x7f9a58);
      put(head, x, z, seed, k, -1.2);
      head.scale.set(k * 1.6, k * 0.55, k);
      head.castShadow = false;
    }
    put(lighthouse(), 30, -64, 0, 1, 1.4).castShadow = false;
    for (const [c, x, z] of [[0xe8503c, -13, -38], [0xf0a020, 9, -48], [0x1f8f98, -3, -62]]) {
      const b = put(sailboat(c), x, z, 0.3, 1.25, -0.5);
      b.castShadow = false;
      this.boats.push(b);
    }
    this.motes = new Motes(6, 60, [13, 2, 7], [0, 0, -1], 0xffd8a0, 0.08, 0.2);
    s.add(this.motes.points);
  }

  private renderScore(): void {
    this.board.innerHTML = [0, 1]
      .map((t) => `<span style="color:${css(this.teamColors[t])};-webkit-text-stroke:1px #2b2440">${this.score[t]}</span>`)
      .join('<span>–</span>');
  }

  private startServe(): void {
    this.live = false;
    this.pause = 1.1;
    for (const p of this.players) {
      p.character.position.copy(p.data.home as THREE.Vector3);
      p.character.rotation.y = p.team === 0 ? Math.PI / 2 : -Math.PI / 2;
      p.data.vy = 0;
    }
    const servers = this.players.filter((p) => p.team === this.serveTeam);
    const s = servers[this.server++ % servers.length];
    s.character.position.set(sideOf(this.serveTeam) * (HX - 0.4), 0, s.character.position.z);
    this.lastToucher = s;
    this.lastTeam = this.serveTeam;
    this.touches = 1;
    this.ball.position.copy(s.character.position).setY(2.4);
    this.vel.set(0, 0, 0);
    this.ring.visible = false;
  }

  /** Throws the ball from where it is so it lands on `to`, clearing the net if it has to cross. */
  private launch(to: THREE.Vector3, apex: number, spike = false): void {
    const from = this.ball.position;
    let h = Math.max(apex, from.y + 0.15);
    for (let tries = 0; tries < 12; tries++) {
      const vy = Math.sqrt(2 * GRAV * (h - from.y));
      const t = vy / GRAV + Math.sqrt((2 * (h - BALL_R)) / GRAV);
      this.vel.set((to.x - from.x) / t, vy, (to.z - from.z) / t);
      if (Math.sign(from.x) === Math.sign(to.x) || this.vel.x === 0) break;
      const tc = -from.x / this.vel.x;
      if (from.y + vy * tc - 0.5 * GRAV * tc * tc > NET_H + 0.4) break;
      h += 0.4;
    }
    this.land.set(to.x, 0, to.z);
    this.ring.visible = true;
    this.ring.position.x = to.x;
    this.ring.position.z = to.z;
    // CPUs read the new shot with a little error and a reaction delay.
    for (const p of this.players) {
      const r = this.game.rng;
      // Now and then a CPU misjudges badly, more often against spikes.
      const e = r.next() < (spike ? 0.55 : 0.25) ? 2 : 0.55;
      (p.data.err as THREE.Vector3).set(r.range(-e, e), 0, r.range(-e, e));
      p.data.react = spike ? r.range(0.2, 0.42) : r.range(0.08, 0.3);
      p.data.spike = r.next() < 0.7;
    }
  }

  /** Where the ball will be when it next falls through height `h`. */
  private predictAt(h: number): THREE.Vector3 {
    const y0 = this.ball.position.y;
    const vy = this.vel.y;
    const disc = vy * vy + 2 * GRAV * (y0 - h);
    const t = disc > 0 ? (vy + Math.sqrt(disc)) / GRAV : 0;
    return new THREE.Vector3(this.ball.position.x + this.vel.x * t, 0, this.ball.position.z + this.vel.z * t);
  }

  /** A spot on `team`'s sand, picked from a few tries as far from its players as possible. */
  private randomTarget(team: number): THREE.Vector3 {
    const r = this.game.rng;
    const defenders = this.players.filter((p) => p.team === team);
    let best = new THREE.Vector3();
    let bestGap = -1;
    for (let i = 0; i < 3; i++) {
      const v = new THREE.Vector3(sideOf(team) * r.range(1.8, HX - 0.6), BALL_R, r.range(-HZ + 0.6, HZ - 0.6));
      const gap = Math.min(...defenders.map((p) => Math.hypot(p.character.position.x - v.x, p.character.position.z - v.z)));
      if (gap > bestGap) {
        bestGap = gap;
        best = v;
      }
    }
    return best;
  }

  private hit(p: MinigamePlayer): void {
    const side = sideOf(p.team);
    if (this.lastTeam !== p.team) this.touches = 0;
    this.touches++;
    this.lastTeam = p.team;
    this.lastToucher = p;
    this.cooldown = 0.2;
    const airborne = p.character.position.y > 0.35;
    const mate = this.players.find((o) => o.team === p.team && o !== p);
    if (airborne && Math.abs(p.character.position.x) < 3.2 && this.ball.position.y > 2.1) {
      this.bursts.add(this.ball.position, [0xfff0c0, 0xffb040, 0xff6a3a], 0.7, 0.4, 14);
      this.launch(this.randomTarget(1 - p.team), 0, true);
      this.game.audio.play('boom');
      p.character.setExpression('determined');
    } else if (this.touches === 1 && mate) {
      // Set it up near the net for the partner.
      const z = THREE.MathUtils.clamp(mate.character.position.z, -HZ + 1, HZ - 1);
      this.launch(new THREE.Vector3(side * 1.7, BALL_R, z), 5.2);
      this.game.audio.play('pop');
    } else {
      this.launch(this.randomTarget(1 - p.team), this.game.rng.range(4, 5.2));
      this.game.audio.play('select');
    }
  }

  private point(team: number): void {
    this.score[team]++;
    this.renderScore();
    this.game.audio.play('star');
    for (const p of this.players) {
      p.character.pose = p.team === team ? 'cheer' : 'sulk';
      p.character.setExpression(p.team === team ? 'happy' : 'sad');
    }
    this.ring.visible = false;
    this.live = false;
    if (this.score[team] >= WIN_SCORE) {
      this.done = true;
      this.finish(this.players.filter((p) => p.team === team));
      return;
    }
    this.serveTeam = team;
    this.pause = -1.5;
  }

  /** CPU: who on each side goes for the ball, the rest drift home. */
  private cpuIntent(p: MinigamePlayer): { dir: THREE.Vector3; jump: boolean } {
    const pos = p.character.position;
    let target = p.data.home as THREE.Vector3;
    let jump = false;
    const mine = Math.sign(this.land.x) === sideOf(p.team);
    if (this.live && mine) {
      const mates = this.players.filter((o) => o.team === p.team);
      const allowed = mates.filter((o) => !(this.lastTeam === p.team && o === this.lastToucher));
      const chaser = allowed.reduce((a, b) => (a.character.position.distanceTo(this.land) <= b.character.position.distanceTo(this.land) ? a : b));
      if (chaser === p) {
        const second = this.lastTeam === p.team && this.touches === 1;
        const spike = second && (p.data.spike as boolean) && Math.abs(this.land.x) < 2.8;
        target = this.predictAt(spike ? SPIKE_Y : BUMP_Y).add(p.data.err as THREE.Vector3);
        if (spike) {
          const b = this.ball.position;
          const near = Math.hypot(b.x - pos.x, b.z - pos.z) < 1.4;
          jump = near && this.vel.y < 0 && b.y < SPIKE_Y + 1.1;
        }
        if ((p.data.react as number) > 0) target = pos;
      }
    }
    const v = target.clone().sub(pos).setY(0);
    const len = v.length();
    return { dir: len > 0.15 ? v.divideScalar(Math.max(len, 0.6)) : new THREE.Vector3(), jump };
  }

  play(dt: number): void {
    if (this.done) return;
    if (!this.live) {
      if (this.pause < 0) {
        // After a point: celebrate, then line up for the next serve.
        this.pause += dt;
        if (this.pause >= 0) this.startServe();
        return;
      }
      this.pause -= dt;
      if (this.pause <= 0) {
        this.live = true;
        this.launch(this.randomTarget(1 - this.serveTeam), 5);
        this.game.audio.play('pop');
      }
    }

    this.cooldown -= dt;
    for (const p of this.players) {
      p.data.react = (p.data.react as number) - dt;
      const pos = p.character.position;
      let dir: THREE.Vector3;
      let jump: boolean;
      if (p.controller) {
        dir = stick(p);
        jump = p.controller.pressed('a');
      } else {
        ({ dir, jump } = this.cpuIntent(p));
      }
      const grounded = pos.y <= 0;
      if (jump && grounded) {
        p.data.vy = JUMP_V;
        this.game.audio.play('jump');
      }
      const side = sideOf(p.team);
      pos.addScaledVector(dir, SPEED * dt * (grounded ? 1 : 0.7));
      pos.x = side < 0 ? THREE.MathUtils.clamp(pos.x, -HX - 1.2, -0.45) : THREE.MathUtils.clamp(pos.x, 0.45, HX + 1.2);
      pos.z = THREE.MathUtils.clamp(pos.z, -HZ - 1, HZ + 1);
      let vy = p.data.vy as number;
      if (vy !== 0 || pos.y > 0) {
        vy -= PLAYER_GRAV * dt;
        pos.y += vy * dt;
        if (pos.y <= 0) {
          pos.y = 0;
          vy = 0;
        }
        p.data.vy = vy;
      }
      if (dir.lengthSq() > 0.01) face(p, dir, dt);
      else face(p, new THREE.Vector3(-side, 0, 0), dt);
      if (pos.y > 0) p.character.pose = 'jump';
      else moveAnim(p, dir.length());

      // Touch the ball when it comes down within reach on your own side.
      if (!this.live || this.cooldown > 0) continue;
      if (this.lastTeam === p.team && this.lastToucher === p) continue;
      const b = this.ball.position;
      if (Math.sign(b.x) !== side) continue;
      if (Math.hypot(b.x - pos.x, b.z - pos.z) > HIT_R) continue;
      if (b.y < 0.35 || b.y > REACH + pos.y) continue;
      if (this.vel.y > 0 && pos.y <= 0.35) continue;
      if (this.lastTeam === p.team && this.touches >= 3) continue;
      this.hit(p);
    }

    if (!this.live) return;
    const b = this.ball.position;
    const prevX = b.x;
    this.vel.y -= GRAV * dt;
    b.addScaledVector(this.vel, dt);
    // A ball that crosses under the top of the net is a fault.
    if (Math.sign(prevX) !== Math.sign(b.x) && b.y < NET_H) {
      this.point(1 - this.lastTeam);
      return;
    }
    if (b.y <= BALL_R) {
      b.y = BALL_R;
      const out = Math.abs(b.x) > HX + 0.3 || Math.abs(b.z) > HZ + 0.3;
      // Out: the hitter loses the point. In: whoever's sand it hit loses it.
      const team = out ? 1 - this.lastTeam : b.x < 0 ? 1 : 0;
      this.bursts.add(b.clone().setY(0.05), [0xe8c080, 0xd0a060, 0xf8e0b0], 0.8, 0.55, 18);
      this.point(team);
    }
  }

  animate(dt: number): void {
    super.animate(dt);
    this.sea.tick(this.t);
    this.motes.update(this.t);
    this.bursts.update(dt);
    this.boats.forEach((o, i) => {
      o.position.x += dt * 0.25 * (i % 2 ? 1 : -1);
      o.rotation.z = Math.sin(this.t * 0.9 + i * 2) * 0.05;
    });
    const b = this.ball.position;
    this.ball.rotation.x += dt * 6;
    this.ball.rotation.z += dt * 3;
    this.shadow.position.x = b.x;
    this.shadow.position.z = b.z;
    const s = THREE.MathUtils.clamp(1.4 - b.y * 0.12, 0.6, 1.4);
    this.shadow.scale.setScalar(s);
    this.ring.scale.setScalar(1 + Math.sin(this.t * 10) * 0.08);
  }

  protected standing(p: MinigamePlayer): number | number[] {
    return this.score[p.team];
  }

  timeout(): number[] {
    if (this.score[0] === this.score[1]) return [];
    const team = this.score[0] > this.score[1] ? 0 : 1;
    return this.players.filter((p) => p.team === team).map((p) => p.seat);
  }
}

export const volleyBash: MinigameDef = {
  id: 'volleybash',
  name: 'Volley Bash',
  kind: '2v2',
  song: volleyTheme,
  rules: 'Beach volleyball! Run under the ball to bump it: the first touch sets up your partner, the next sends it over. Jump near the net to spike! First to 5 wins.',
  controls: 'Stick: run · A: jump / spike',
  create: () => new VolleyBash(),
};
