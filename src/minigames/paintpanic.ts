import * as THREE from 'three';
import { paintTheme } from '../audio/songs/minigameThemes';
import { css } from '../render/palette';
import { bevelBox } from '../render/refine';
import { blend, ellipsoid, limb } from '../render/sculpt';
import { toon } from '../render/toon';
import { face, moveAnim, scorePanel, separate, stick, topScorers } from './common';
import { boards, brass, buildSet, bumps, Bursts, crate, dice, light, rich, scatter, terrain, type Stage } from './stagecraft';
import { Minigame, type MinigameDef, type MinigamePlayer } from './types';

const N = 11;
const TILE = 1.1;
const HALF = (N * TILE) / 2;
const SPEED = 5;
const DASH_SPEED = 11;
const DASH_TIME = 0.28;
const DASH_COOLDOWN = 1.4;
const STUN = 0.9;

const tint = new THREE.Color();
const at = new THREE.Object3D();

/** Long-handled roller in a player's color, held out in front. The sleeve is the second child so it can spin. */
function makeRoller(color: number): THREE.Group {
  const g = new THREE.Group();
  const frame = buildSet(`paint:frame:${color}`, (m) => {
    m.tube([[0.44, 0.17, 0.62], [0.5, 0.17, 0.62], [0.5, 0.26, 0.6], [0.3, 0.32, 0.56], [0, 0.36, 0.54], [0, 0.5, 0.5]], 0.022, 0xb8bfcc, { metalness: 0.7, roughness: 0.25 }, 10, 40);
    m.add(new THREE.CapsuleGeometry(0.045, 0.5, 6, 16), 0xb5743c, { at: [0, 0.7, 0.41], rot: [-0.42, 0, 0], finish: 'wood' });
    m.add(new THREE.CapsuleGeometry(0.056, 0.14, 6, 16), new THREE.Color(color).multiplyScalar(0.55).getHex(), { at: [0, 0.58, 0.465], rot: [-0.42, 0, 0], roughness: 0.6 });
  });
  const sleeve = buildSet(`paint:sleeve:${color}`, (m) => {
    m.add(new THREE.CylinderGeometry(0.17, 0.17, 0.78, 32), color, { rot: [0, 0, Math.PI / 2], finish: 'fur', roughness: 0.35 });
    for (const s of [-1, 1]) {
      m.add(new THREE.CylinderGeometry(0.1, 0.1, 0.05, 24), 0xeceff5, { at: [s * 0.4, 0, 0], rot: [0, 0, Math.PI / 2], roughness: 0.3 });
      for (let i = 0; i < 5; i++) m.rough(new THREE.SphereGeometry(0.018, 8, 6), 0x6a7080, { at: [s * 0.425, Math.cos(i * 1.257) * 0.06, Math.sin(i * 1.257) * 0.06] });
    }
  });
  sleeve.position.set(0, 0.17, 0.62);
  g.add(frame, sleeve);
  return g;
}

const PAINTS = [0xe8433f, 0x7a4cf0, 0x22a866, 0xf5b61c, 0x2a86e0, 0xf0608c];

/** Spilled paint: a glossy puddle with runs and satellite drops. */
function spill(m: Stage, x: number, y: number, z: number, r: number, color: number, seed: number): void {
  const rnd = dice(seed);
  const blob = (cx: number, cz: number, size: number, wild: number) => {
    const k = rnd(0, 6);
    const pts = Array.from({ length: 40 }, (_, i) => {
      const a = (i / 40) * Math.PI * 2;
      const d = size * (1 + wild * (Math.max(0, Math.sin(a * 5 + k)) ** 3 * 0.7 + Math.sin(a * 3 + k * 2) * 0.16 + Math.sin(a * 8 - k) * 0.08));
      return new THREE.Vector2(Math.cos(a) * d, Math.sin(a) * d);
    });
    const geo = new THREE.ExtrudeGeometry(new THREE.Shape(new THREE.SplineCurve([...pts, pts[0]]).getPoints(70)), { depth: 0.006, bevelEnabled: true, bevelSize: Math.min(0.05, size * 0.2), bevelThickness: 0.022, bevelSegments: 3 });
    m.rough(geo, color, { at: [cx, y, cz], rot: [-Math.PI / 2, 0, 0], roughness: 0.1 });
  };
  blob(x, z, r, 1);
  for (let i = 0; i < 6; i++) {
    const a = rnd(0, 6.28);
    const d = r * rnd(1.5, 2.2);
    blob(x + Math.cos(a) * d, z + Math.sin(a) * d, r * rnd(0.06, 0.2), 0.3);
  }
}

/** Open tin of paint, 1 unit tall, with drips down the side and a wire handle. */
function paintTin(m: Stage, color: number, seed: number): void {
  const tin = { metalness: 0.7, roughness: 0.28 } as const;
  m.add(new THREE.CylinderGeometry(0.45, 0.45, 0.94, 40), 0xc2c8d4, { at: [0, 0.47, 0], ...tin });
  m.rough(new THREE.CylinderGeometry(0.455, 0.455, 0.5, 40, 1, true), 0xf4efe4, { at: [0, 0.46, 0], roughness: 0.5, paint: (c, x, y, z) => void (Math.abs(y + Math.sin(Math.atan2(z, x) * 2 + seed) * 0.06) < 0.13 && c.setHex(color)) });
  for (const y of [0.05, 0.93]) m.add(new THREE.TorusGeometry(0.455, 0.028, 10, 40), 0xd6dbe4, { at: [0, y, 0], rot: [Math.PI / 2, 0, 0], ...tin });
  m.rough(new THREE.CylinderGeometry(0.42, 0.42, 0.02, 40), color, { at: [0, 0.945, 0], roughness: 0.06 });
  // Drips run over the lip.
  const r = dice(seed);
  const a0 = r(0, 6);
  const drips = blend(0.05, ...Array.from({ length: 5 }, (_, i) => {
    const a = a0 + i * 0.24;
    const [x, z] = [Math.cos(a) * 0.46, Math.sin(a) * 0.46];
    return limb([x, 0.95, z], [x, 0.95 - r(0.18, 0.62), z], 0.045, 0.055);
  }));
  m.sculpt(drips, color, { cell: 0.028, min: [-0.56, 0.2, -0.56], max: [0.56, 1.02, 0.56], roughness: 0.08 });
  const h = a0 + 2.6;
  m.put([0, 0, 0], -h, 1, () => m.tube([[0, 0.8, 0.47], [0.38, 0.62, 0.3], [0.52, 0.55, 0], [0.38, 0.62, -0.3], [0, 0.8, -0.47]], 0.014, 0x8a90a0, tin, 6, 30));
}

/** Flat brush lying along x, bristles at +x. */
function brush(m: Stage, len: number, color: number, handle: number): void {
  const shape = blend(0.06, limb([-len / 2, 0.09, 0], [0, 0.09, 0], 0.06, 0.11), ellipsoid([len * 0.12, 0.1, 0], [len * 0.2, 0.09, 0.2]));
  m.sculpt(shape, handle, { cell: 0.035, min: [-len / 2 - 0.1, -0.02, -0.24], max: [len * 0.34, 0.24, 0.24], roughness: 0.22 });
  m.add(new THREE.BoxGeometry(0.28, 0.17, 0.46), 0xc9ced8, { at: [len * 0.32, 0.1, 0], metalness: 0.7, roughness: 0.25 });
  const straw = new THREE.Color(0xe0c08a);
  for (let i = 0; i < 26; i++) m.rough(new THREE.CapsuleGeometry(0.024, 0.55 + Math.sin(i * 9) * 0.06, 3, 6), color, { at: [len * 0.32 + 0.38, 0.06 + (i % 2) * 0.075, -0.2 + (i / 25) * 0.4], rot: [0, 0, Math.PI / 2], roughness: 0.2, paint: (c, _x, y) => void (y > -0.02 && c.lerp(straw, 0.9)) });
}

function stepladder(m: Stage): void {
  for (const s of [-1, 1]) {
    m.add(new THREE.BoxGeometry(0.1, 3.3, 0.14), 0xd99a4a, { at: [s * 0.55, 1.6, 0.42], rot: [-0.26, 0, -s * 0.06], finish: 'wood' });
    m.add(new THREE.BoxGeometry(0.08, 3.2, 0.1), 0xb87a36, { at: [s * 0.5, 1.55, -0.42], rot: [0.26, 0, -s * 0.06], finish: 'wood' });
  }
  for (let i = 0; i < 5; i++) m.add(new THREE.BoxGeometry(1.12 - i * 0.05, 0.07, 0.26), 0xe0a658, { at: [0, 0.45 + i * 0.58, 0.72 - i * 0.155], finish: 'wood' });
  m.add(new THREE.BoxGeometry(1.05, 0.1, 0.5), 0xe0a658, { at: [0, 3.2, 0], finish: 'wood' });
}

/** Easel with a big abstract canvas on it. */
function easel(m: Stage, seed: number): void {
  for (const s of [-1, 1]) m.add(new THREE.BoxGeometry(0.12, 3.6, 0.12), 0x9a6236, { at: [s * 0.7, 1.7, 0], rot: [-0.12, 0, s * 0.13], finish: 'wood' });
  m.add(new THREE.BoxGeometry(0.1, 3.3, 0.1), 0x7d4d2a, { at: [0, 1.55, -0.75], rot: [0.3, 0, 0], finish: 'wood' });
  m.add(new THREE.BoxGeometry(2.7, 0.12, 0.34), 0x9a6236, { at: [0, 1.0, 0.22], finish: 'wood' });
  m.put([0, 2.15, 0.1], [-0.12, 0, 0], 1, () => {
    m.add(new THREE.BoxGeometry(2.9, 2.2, 0.12), 0xf6f0e4, { finish: 'fabric' });
    const r = dice(seed);
    for (let i = 0; i < 9; i++) {
      const w = r(0.3, 0.75);
      const c = PAINTS[(i + seed) % 6];
      m.rough(new THREE.SphereGeometry(1, 28, 12), c, { at: [r(-1.02, 1.02), r(-0.7, 0.7), 0.06 + i * 0.004], scale: [w * r(0.5, 1), w * r(0.4, 0.8), 0.03], rot: [0, 0, r(0, 3)], roughness: 0.18, finish: 'plaster' });
    }
  });
}

/** A mural studio: scaffold floor for the tiles, with a painter's clutter all around. */
function studioSet(m: Stage): void {
  const y = -1.05;
  boards(m, { x: [-24, 24], z: [-19, 11], y, along: 'x', width: 1.15, thick: 0.2, colors: [0x8d6a52, 0x977259, 0x84614a, 0x9c7a60], seed: 8, nails: 0x4a3a34 });
  // Drop cloth, rumpled and well used.
  const W = 9.6;
  const cloth = terrain(W * 2, W * 2 - 1.4, 0.16, (x, z) => y + 0.05 + Math.max(0, bumps(x * 1.6, z * 1.4) * 0.05 + Math.sin((x + z) * 2.2 + bumps(x, z) * 2) * 0.03));
  m.rough(cloth, 0xd8cdb8, { finish: 'fabric', at: [0, 0, 0.2] });
  // Platform: crossbeams, side boards and steel corners.
  const L = HALF + 0.36;
  m.add(new THREE.BoxGeometry(L * 2 - 0.3, 0.9, L * 2 - 0.3), 0x4a3540, { at: [0, -0.58, 0] });
  for (const s of [-1, 1]) {
    for (const [k, h] of [[0, 0.42], [1, 0.42]]) {
      m.add(new THREE.BoxGeometry(L * 2, h, 0.2), k ? 0x2f8f9a : 0x277a86, { at: [0, -0.2 - k * 0.45, s * L], finish: 'wood', roughness: 0.4 });
      m.add(new THREE.BoxGeometry(0.2, h, L * 2), k ? 0x2f8f9a : 0x277a86, { at: [s * L, -0.2 - k * 0.45, 0], finish: 'wood', roughness: 0.4 });
    }
    for (const q of [-1, 1]) {
      m.add(new THREE.BoxGeometry(0.42, 1.12, 0.42), 0xf0b040, { at: [s * L, -0.5, q * L], ...brass });
      for (const h of [-0.15, -0.75]) m.add(new THREE.SphereGeometry(0.05, 14, 10), 0x6a4a1c, { at: [s * L, h, q * L + 0.22], scale: [1, 1, 0.5] });
    }
  }
  // Grout under the tiles.
  m.rough(new THREE.BoxGeometry(HALF * 2 + 0.55, 0.06, HALF * 2 + 0.55), 0x9c93a0, { at: [0, -0.08, 0], finish: 'stone' });

  const r = dice(5);
  const spots: [number, number, number][] = [[-8.6, -3.4, 0.7], [8.8, 1.8, 0.8], [-9.4, 5.3, 0.6], [8.4, -7.4, 0.55], [2.4, 7.9, 0.55], [-4.4, 8, 0.4], [-2.2, -8.6, 0.6], [11.4, 5, 0.6], [-13, -0.4, 0.8], [13, -4, 0.7], [4.6, -9.8, 0.5]];
  spots.forEach(([x, z, s], i) => spill(m, x, y + 0.12, z, s, PAINTS[i % 6], i + 2));
  // Paint tins in the corners and in stacks.
  const tins: [number, number, number, number][] = [[-7.9, -7.6, 0, 0], [-8.9, -6.9, 0, 4], [-8.2, -7.3, 1, 3], [7.7, -8, 0, 1], [8.7, -8.4, 0, 5], [-8.6, 6.7, 0, 2], [8.5, 6.6, 0, 3], [9.5, 6.1, 0, 0], [-12.2, 3.2, 0, 1], [12.2, -0.2, 0, 2], [-9.2, 1.4, 0, 5]];
  tins.forEach(([x, z, up, c], i) => m.put([x, y + 0.08 + up * 1.18, z], r(0, 6), 1.2, () => paintTin(m, PAINTS[c], i + 1)));
  m.put([8.9, y + 0.1, 3.9], 0.5, 1, () => brush(m, 2.3, PAINTS[4], 0xc4352c));
  m.put([-8.9, y + 0.1, 3.7], 2.2, 1, () => brush(m, 2.1, PAINTS[1], 0x2f8f9a));
  m.put([-12.4, y, -7.4], 0.55, 1, () => easel(m, 2));
  m.put([12.4, y, -7.8], -0.5, 1, () => easel(m, 5));
  m.put([4.2, y, -9.7], -0.12, 1, () => stepladder(m));
  m.put([-3.4, y, -10.4], 0.1, 1, () => easel(m, 8));
  // Rolled canvases in a crate.
  m.put([-12.7, y, 0], 0.3, 1.3, () => {
    crate(m, 0xa8743e);
    for (let i = 0; i < 6; i++) m.add(new THREE.CylinderGeometry(0.1, 0.1, 1.5, 20), [0xf2e8d4, 0xe8d8b8, 0xd8e4ec][i % 3], { at: [-0.25 + (i % 3) * 0.25, 1.4, -0.15 + Math.floor(i / 3) * 0.3], rot: [r(-0.15, 0.15), 0, r(-0.15, 0.15)], finish: 'fabric' });
  });
  m.put([12.9, y, 2.4], -0.4, 1.25, () => crate(m, 0xb8804a));
  // Fan of color swatches on the floor.
  for (let i = 0; i < 9; i++) m.add(new THREE.BoxGeometry(0.32, 0.03, 1.5), new THREE.Color().setHSL(i / 9, 0.75, 0.5).getHex(), { at: [10.6 + Math.sin(-0.8 + i * 0.2) * 0.8, y + 0.02 + i * 0.012, 0.9 - Math.cos(-0.8 + i * 0.2) * 0.8], rot: [0, 0.8 - i * 0.2, 0], roughness: 0.4 });
}

/**
 * Every tile you run over turns your color. Dash with A to cover ground fast,
 * or ram a rival to make them drop their roller. Most tiles at the end wins.
 */
class PaintPanic extends Minigame {
  readonly timeLimit = 30;
  private cells: THREE.Vector3[] = [];
  private coat!: THREE.InstancedMesh;
  /** 1 just painted, easing to 0 as the coat settles. */
  private splash: number[] = [];
  private bits!: Bursts;
  private owner: number[] = [];
  private count: number[] = [];
  private board!: HTMLDivElement;

  protected setup(): void {
    light(this.scene, { sky: [0x7fb0e8, 0xffe6c8], clouds: 0, sun: 0xffe6c0, sunPower: 3, from: [8, 13, 4], fill: [0xdfeaff, 0xc09a80, 0.55], reach: 18 });
    this.scene.add(buildSet('paint:studio', studioSet));
    for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) this.cells.push(new THREE.Vector3(-HALF + (c + 0.5) * TILE, -0.05, -HALF + (r + 0.5) * TILE));
    this.owner = this.cells.map(() => -1);
    this.splash = this.cells.map(() => 0);
    this.scene.add(
      scatter(
        'paint:tile',
        (m) => {
          m.add(new THREE.BoxGeometry(TILE * 0.95, 0.12, TILE * 0.95), 0xe9e2d4, { roughness: 0.16 });
          m.rough(new THREE.TorusGeometry(TILE * 0.3, 0.012, 6, 4), 0xc9bfae, { at: [0, 0.056, 0], rot: [Math.PI / 2, 0, 0], roughness: 0.2 });
        },
        this.cells.map((p, i) => ({ at: [p.x, p.y, p.z], tint: [0xffffff, 0xf6f2ec, 0xefeae2][(i * 7) % 3] })),
      ),
    );
    // One coat of wet paint per tile, hidden until somebody rolls over it.
    this.coat = new THREE.InstancedMesh(bevelBox(TILE * 1.01, 0.07, TILE * 1.01, 0.034, 3), toon(0xffffff, { finish: 'plaster', roughness: 0.13 }), this.cells.length);
    this.coat.castShadow = this.coat.receiveShadow = true;
    this.coat.frustumCulled = false;
    this.cells.forEach((_, i) => {
      this.coat.setColorAt(i, tint.setHex(0xffffff));
      this.layCoat(i);
    });
    this.scene.add(this.coat);
    this.bits = new Bursts(this.scene, 120);
    const corners = [
      [-1, -1],
      [1, 1],
      [1, -1],
      [-1, 1],
    ];
    this.players.forEach((p, i) => {
      const [x, z] = corners[i];
      p.character.position.set(x * (HALF - 1), 0, z * (HALF - 1));
      p.character.rotation.y = Math.atan2(-x, -z);
      p.data.dash = 0;
      p.data.cool = 0;
      p.data.stun = 0;
      p.data.target = -1;
      p.data.retarget = 0;
      const roller = makeRoller(rich(p.character.def.colors.accent));
      p.character.add(roller);
      p.data.roller = roller;
      this.count.push(0);
    });
    this.camera.position.set(0, 18, 12.5);
    this.camera.lookAt(0, 0, 0.3);
    this.board = scorePanel(this.overlay);
    this.renderScore();
  }

  private tileAt(pos: THREE.Vector3): number {
    const c = Math.floor((pos.x + HALF) / TILE);
    const r = Math.floor((pos.z + HALF) / TILE);
    if (c < 0 || r < 0 || c >= N || r >= N) return -1;
    return r * N + c;
  }

  private renderScore(): void {
    this.board.innerHTML = this.players
      .map((p, i) => `<span style="color:${css(p.character.def.colors.accent)}">■ ${this.count[i]}</span>`)
      .join('');
  }

  /** CPUs head for unpainted or rival tiles nearby, preferring the leader's. */
  private cpu(p: MinigamePlayer, i: number, dt: number): { dir: THREE.Vector3; dash: boolean } {
    const pos = p.character.position;
    p.data.retarget = (p.data.retarget as number) - dt;
    let target = p.data.target as number;
    if ((p.data.retarget as number) <= 0 || target < 0 || this.owner[target] === i) {
      p.data.retarget = 0.5;
      const leader = this.count.indexOf(Math.max(...this.count));
      let best = -Infinity;
      for (let t = 0; t < this.cells.length; t++) {
        const o = this.owner[t];
        if (o === i) continue;
        const tp = this.cells[t];
        const d = Math.hypot(tp.x - pos.x, tp.z - pos.z);
        const s = -d + (o === -1 ? 1 : 0.4) + (o === leader ? 1.2 : 0) + Math.sin(t * 1.7 + i * 2.3) * 0.6;
        if (s > best) {
          best = s;
          target = t;
        }
      }
      p.data.target = target;
    }
    if (target < 0) return { dir: new THREE.Vector3(), dash: false };
    const tp = this.cells[target];
    const dir = new THREE.Vector3(tp.x - pos.x, 0, tp.z - pos.z);
    const d = dir.length();
    if (d > 0.05) dir.divideScalar(d);
    return { dir: dir.multiplyScalar(0.9), dash: d > 3.5 };
  }

  play(dt: number): void {
    this.players.forEach((p, i) => {
      const c = p.character;
      const roller = p.data.roller as THREE.Group;
      p.data.cool = Math.max(0, (p.data.cool as number) - dt);
      if ((p.data.stun as number) > 0) {
        p.data.stun = (p.data.stun as number) - dt;
        c.rotation.y += dt * 14;
        c.pose = 'sulk';
        // Knocked loose: the roller flips up out of their hands until they recover (see animate).
        roller.userData.down = true;
        return;
      }
      roller.userData.down = false;
      let move: THREE.Vector3;
      let dash: boolean;
      if (p.controller) {
        move = stick(p);
        dash = p.controller.pressed('a');
      } else {
        ({ dir: move, dash } = this.cpu(p, i, dt));
      }
      if (dash && (p.data.cool as number) <= 0 && (p.data.dash as number) <= 0) {
        p.data.dash = DASH_TIME;
        p.data.cool = DASH_COOLDOWN;
        // Dash the way you face if the stick is idle.
        p.data.dashDir = move.lengthSq() > 0.01 ? move.clone().normalize() : new THREE.Vector3(Math.sin(c.rotation.y), 0, Math.cos(c.rotation.y));
        this.game.audio.play('jump');
      }
      if ((p.data.dash as number) > 0) {
        p.data.dash = (p.data.dash as number) - dt;
        c.position.addScaledVector(p.data.dashDir as THREE.Vector3, DASH_SPEED * dt);
        moveAnim(p, 1);
        face(p, p.data.dashDir as THREE.Vector3, dt);
        // Ram anyone in the way.
        for (const o of this.players) {
          if (o === p || (o.data.stun as number) > 0 || (o.data.dash as number) > 0) continue;
          if (o.character.position.distanceTo(c.position) < 0.85) {
            o.data.stun = STUN;
            o.character.setExpression('surprised');
            o.character.position.addScaledVector(p.data.dashDir as THREE.Vector3, 0.8);
            this.bits.fire(o.character.position.clone().setY(0.5), [o.character.def.colors.accent, c.def.colors.accent], 26, 4, 0.1);
            this.game.audio.play('pop');
          }
        }
      } else {
        c.position.addScaledVector(move, SPEED * dt);
        face(p, move, dt);
        moveAnim(p, move.length());
      }
      const lim = HALF - 0.3;
      c.position.x = THREE.MathUtils.clamp(c.position.x, -lim, lim);
      c.position.z = THREE.MathUtils.clamp(c.position.z, -lim, lim);
    });
    separate(this.players, 0.4);

    let changed = false;
    this.players.forEach((p, i) => {
      if ((p.data.stun as number) > 0) return;
      const t = this.tileAt(p.character.position);
      if (t < 0 || this.owner[t] === i) return;
      if (this.owner[t] >= 0) this.count[this.owner[t]]--;
      this.owner[t] = i;
      this.count[i]++;
      this.coat.setColorAt(t, tint.setHex(rich(p.character.def.colors.accent)));
      this.coat.instanceColor!.needsUpdate = true;
      this.splash[t] = 1;
      changed = true;
    });
    if (changed) this.renderScore();
  }

  animate(dt: number): void {
    super.animate(dt);
    this.bits.update(dt);
    this.splash.forEach((s, i) => {
      if (s <= 0) return;
      this.splash[i] = Math.max(0, s - dt * 4);
      this.layCoat(i);
    });
    for (const p of this.players) {
      const { rig, moveSpeed, pose } = p.character;
      const roller = p.data.roller as THREE.Group;
      const drop = (roller.userData.drop as number | undefined) ?? 0;
      const k = Math.min(1, dt * (roller.userData.down ? 12 : 8));
      roller.userData.drop = drop + ((roller.userData.down ? 1 : 0) - drop) * k;
      roller.rotation.x = -roller.userData.drop * 2.4;
      roller.position.y = roller.userData.drop * 0.8;
      if (roller.userData.down || pose === 'cheer') continue;
      if (pose === 'walk') roller.children[1].rotation.x += dt * (4 + moveSpeed * 12);
      // Both fists on the handle.
      rig.armR.rotation.set(-0.85, 0, -0.32);
      rig.armL.rotation.set(-0.85, 0, 0.32);
    }
  }

  /** Spreads the paint on one tile: it wells up in the middle and settles outward. */
  private layCoat(i: number): void {
    const s = this.splash[i];
    const k = this.owner[i] < 0 ? 0 : 1 - s;
    const spread = k <= 0 ? 0 : 1 - (1 - k) ** 3 * 0.75;
    at.position.set(this.cells[i].x, -0.012 + Math.sin(s * Math.PI) * 0.05, this.cells[i].z);
    at.scale.set(spread || 1e-4, spread ? 1 + Math.sin(s * Math.PI) * 1.6 : 1e-4, spread || 1e-4);
    at.updateMatrix();
    this.coat.setMatrixAt(i, at.matrix);
    this.coat.instanceMatrix.needsUpdate = true;
  }

  protected standing(p: MinigamePlayer): number | number[] {
    return this.count[this.players.indexOf(p)];
  }

  timeout(): number[] {
    return topScorers(this.players, (p) => this.count[this.players.indexOf(p)], 0);
  }
}

export const paintPanic: MinigameDef = {
  id: 'paintpanic',
  name: 'Paint Panic',
  kind: 'ffa',
  duel: true,
  song: paintTheme,
  rules: 'Roll over tiles to paint them your color. Dash into rivals to knock their roller away. Most tiles wins!',
  controls: 'Stick: run · A: dash',
  create: () => new PaintPanic(),
};
