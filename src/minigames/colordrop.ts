import * as THREE from 'three';
import { colorDropTheme } from '../audio/songs/dropClimbThemes';
import { cachedModel, Model } from '../render/model';
import { css, Palette } from '../render/palette';
import { starShape } from '../render/props';
import { bevelBox, bevelCylinder } from '../render/refine';
import { type SurfaceMaterial, toon } from '../render/toon';
import { face, fall, knockOut, moveAnim, ring, separate, stick } from './common';
import { bead, Bursts, cloudSea, copies, flame, gear, lamp, motes, type Placement, sceneryClock, setMood, weather } from './scenery';
import { Minigame, type MinigameDef, type MinigamePlayer } from './types';

const GRID = 6;
const TILE = 1.7;
const HALF = (GRID * TILE) / 2;
const SPEED = 5;
const DASH_SPEED = 12;
const DASH_TIME = 0.22;
const DASH_COOLDOWN = 1.1;
const SHOVE = 9;
/** Tiles that never come back after each drop, so the floor shrinks. */
const MIN_TILES = 10;
const COLORS = [
  { name: 'Cherry', hex: 0xf02a45 },
  { name: 'Sky', hex: 0x1f9dff },
  { name: 'Lime', hex: 0x22c455 },
  { name: 'Lemon', hex: 0xffc414 },
  { name: 'Grape', hex: 0x8a3df0 },
];
const BRASS = { metalness: 0.75, roughness: 0.24, glow: 0.05 } as const;

interface Tile {
  mesh: THREE.Group;
  glass: SurfaceMaterial;
  /** One inlay per color, so the colors can also be told apart by shape. */
  signs: THREE.Mesh[];
  home: THREE.Vector3;
  color: number;
  gone: boolean;
}

type Phase = 'roll' | 'call' | 'drop' | 'rise';

const emblemMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.3, transparent: true, opacity: 0.72 });

/** White inlay for each color: berries, cloud, leaf, sun and gem. */
function emblem(kind: number): THREE.BufferGeometry {
  const shapes: THREE.Shape[] = [];
  const disc = (x: number, y: number, r: number) => {
    const s = new THREE.Shape();
    s.absarc(x, y, r, 0, Math.PI * 2, false);
    shapes.push(s);
  };
  if (kind === 0) {
    disc(-0.19, -0.13, 0.17);
    disc(0.19, -0.18, 0.17);
    const stem = new THREE.Shape();
    stem.moveTo(-0.2, 0.05).quadraticCurveTo(-0.1, 0.3, 0.12, 0.4).quadraticCurveTo(0.24, 0.2, 0.22, 0).lineTo(0.17, 0).quadraticCurveTo(0.17, 0.2, 0.1, 0.32).quadraticCurveTo(-0.06, 0.22, -0.15, 0.04);
    shapes.push(stem);
  } else if (kind === 1) {
    const c = new THREE.Shape();
    c.moveTo(-0.3, -0.2).bezierCurveTo(-0.56, -0.2, -0.5, 0.12, -0.28, 0.08).bezierCurveTo(-0.26, 0.36, 0.1, 0.38, 0.14, 0.14).bezierCurveTo(0.42, 0.26, 0.56, -0.2, 0.28, -0.2).lineTo(-0.3, -0.2);
    shapes.push(c);
  } else if (kind === 2) {
    const l = new THREE.Shape();
    l.moveTo(-0.34, -0.34).bezierCurveTo(-0.46, 0.2, 0, 0.44, 0.4, 0.38).bezierCurveTo(0.46, 0, 0.18, -0.42, -0.34, -0.34);
    shapes.push(l);
  } else if (kind === 3) shapes.push(starShape(0.44, 0.62, 10));
  else {
    const g = new THREE.Shape();
    g.moveTo(0, -0.42).lineTo(0.42, 0.1).lineTo(0.24, 0.34).lineTo(-0.24, 0.34).lineTo(-0.42, 0.1).lineTo(0, -0.42);
    shapes.push(g);
  }
  return new THREE.ShapeGeometry(shapes, 16).rotateX(-Math.PI / 2);
}
const emblems = [0, 1, 2, 3, 4].map(emblem);

/** Brass tray that holds a pane of glass, on a piston. */
function tray(): THREE.Mesh {
  return cachedModel('kaleido-tray', () => {
    const m = new Model();
    const w = TILE * 0.94;
    for (const s of [-1, 1]) {
      m.add(bevelBox(w, 0.5, 0.1, 0.03), 0xc48d36, { ...BRASS, at: [0, -0.02, s * (w / 2 - 0.05)] });
      m.add(bevelBox(0.1, 0.5, w, 0.03), 0xc48d36, { ...BRASS, at: [s * (w / 2 - 0.05), -0.02, 0] });
      for (const t of [-1, 1]) m.add(bead(0.075, 2), 0xf4cf74, { ...BRASS, at: [s * (w / 2 - 0.06), 0.23, t * (w / 2 - 0.06)], scale: [1, 0.55, 1] });
    }
    m.add(bevelBox(w - 0.06, 0.16, w - 0.06, 0.04), 0x4a3340, { at: [0, -0.24, 0], finish: 'metal' });
    m.add(new THREE.CylinderGeometry(0.34, 0.24, 0.3, 24), 0x8a5a2a, { at: [0, -0.45, 0], finish: 'metal' });
    m.add(new THREE.CylinderGeometry(0.1, 0.1, 5, 14), 0xb9bccb, { at: [0, -3, 0], finish: 'metal', roughness: 0.18 });
    return m;
  });
}

/** Ring gallery around the machine: walkway, rail posts, lens towers. */
function gallery(): THREE.Mesh {
  return cachedModel('kaleido-gallery', () => {
    const m = new Model();
    const inner = HALF + 0.35;
    const wide = 1.5;
    const mid = inner + wide / 2;
    for (let s = 0; s < 4; s++) {
      const a = (s * Math.PI) / 2;
      const put = (x: number, y: number, z: number): [number, number, number] => [x * Math.cos(a) + z * Math.sin(a), y, -x * Math.sin(a) + z * Math.cos(a)];
      const n = 9;
      for (let i = 0; i < n; i++) {
        const w = (inner * 2) / n;
        m.add(bevelBox(w - 0.04, 0.24, wide, 0.04), i % 2 ? 0x31466b : 0x3b5480, { at: put(-inner + w * (i + 0.5), -0.5, mid), rot: [0, a, 0], finish: 'stone', paint: weather(0.12) });
      }
      m.add(bevelBox(inner * 2, 0.3, 0.14, 0.05), 0xc48d36, { ...BRASS, at: put(0, -0.46, inner + 0.03), rot: [0, a, 0] });
      m.add(bevelBox(inner * 2 + wide * 2, 0.34, 0.16, 0.05), 0xc48d36, { ...BRASS, at: put(0, -0.48, inner + wide), rot: [0, a, 0] });
      m.add(bevelBox(inner * 2 + wide * 2, 1.2, 0.3, 0.05), 0x2a2f4e, { at: put(0, -1.2, inner + wide - 0.2), rot: [0, a, 0], finish: 'metal', roughness: 0.5 });
      for (let i = 0; i < 13; i++) m.add(bead(0.09, 2), 0xf4cf74, { ...BRASS, at: put(-inner - 0.9 + (i * (inner * 2 + 1.8)) / 12, -1.1, inner + wide - 0.02) });
      // Corner drum with a glass-domed lamp.
      const [cx, , cz] = put(mid, 0, mid);
      m.add(bevelCylinder(1.05, 1.2, 1, 48, 0.08), 0x2a2f4e, { at: [cx, -0.7, cz], finish: 'metal', roughness: 0.45 });
      m.add(new THREE.TorusGeometry(1.06, 0.1, 12, 48), 0xc48d36, { ...BRASS, at: [cx, -0.22, cz], rot: [Math.PI / 2, 0, 0] });
      m.add(new THREE.CylinderGeometry(0.62, 0.8, 0.5, 32), 0xa8702a, { ...BRASS, at: [cx, 0.02, cz] });
      m.add(new THREE.TorusGeometry(0.64, 0.07, 10, 40), 0xf4cf74, { ...BRASS, at: [cx, 0.28, cz], rot: [Math.PI / 2, 0, 0] });
      m.add(new THREE.CylinderGeometry(1.1, 0.3, 2.4, 32), 0x232744, { at: [cx, -2.4, cz], finish: 'metal' });
    }
    // Drum of the machine underneath.
    m.add(new THREE.CylinderGeometry(HALF * 0.9, HALF * 0.55, 2.2, 48), 0x232744, { at: [0, -5.8, 0], finish: 'metal' });
    m.add(new THREE.TorusGeometry(HALF * 0.9, 0.3, 14, 64), 0xa8702a, { ...BRASS, at: [0, -4.8, 0], rot: [Math.PI / 2, 0, 0] });
    return m;
  });
}

const paneGeo = bevelBox(TILE * 0.94 - 0.18, 0.5, TILE * 0.94 - 0.18, 0.07, 4);

/** Brass brazier for the lamps beside the caller. */
function burner(): THREE.Mesh {
  return cachedModel('kaleido-burner', () => {
    const pts = [[0, 0], [0.4, 0], [0.42, 0.08], [0.14, 0.2], [0.1, 0.5], [0.16, 0.62], [0.42, 0.8], [0.5, 1.02], [0.46, 1.04], [0.34, 0.9], [0, 0.86]].map(([x, y]) => new THREE.Vector2(x, y));
    return new Model().add(new THREE.LatheGeometry(pts, 32), 0xb87c30, BRASS);
  });
}

/** The caller: a brass projector whose big round lens shows the color. */
function caller(): THREE.Mesh {
  return cachedModel('kaleido-caller', () => {
    const m = new Model();
    m.add(new THREE.TorusGeometry(1.32, 0.2, 18, 72), 0xc48d36, BRASS);
    m.add(new THREE.TorusGeometry(1.56, 0.1, 12, 72), 0x8a5a2a, { ...BRASS, at: [0, 0, -0.1] });
    m.add(new THREE.CylinderGeometry(1.5, 1.1, 0.7, 48), 0x2a2f4e, { at: [0, 0, -0.42], rot: [Math.PI / 2, 0, 0], finish: 'metal' });
    m.add(new THREE.CylinderGeometry(0.75, 0.55, 0.9, 40), 0xa8702a, { ...BRASS, at: [0, 0, -1], rot: [Math.PI / 2, 0, 0] });
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      m.add(new THREE.CylinderGeometry(0.09, 0.09, 0.12, 16), 0x8a5a2a, { ...BRASS, at: [Math.cos(a) * 1.56, Math.sin(a) * 1.56, 0], rot: [Math.PI / 2, 0, 0] });
      m.add(bead(0.09, 2), 0xffe3a0, { at: [Math.cos(a) * 1.56, Math.sin(a) * 1.56, 0.1], glow: 1.6 });
    }
    // Yoke and stand.
    m.add(new THREE.TorusGeometry(1.85, 0.12, 12, 64, Math.PI), 0x2a2f4e, { at: [0, 0, -0.3], rot: [0, 0, Math.PI], finish: 'metal' });
    m.pair(new THREE.SphereGeometry(0.2, 24, 16), 0xf4cf74, { ...BRASS, at: [1.82, 0, -0.3] });
    m.add(new THREE.CylinderGeometry(0.22, 0.4, 1.2, 28), 0xa8702a, { ...BRASS, at: [0, -2.4, -0.3] });
    return m;
  });
}

/**
 * A spinning sign rolls through colors and lands on one; every other tile
 * falls into the sea. A few tiles never come back, and A shoves rivals off.
 */
class ColorDrop extends Minigame {
  readonly timeLimit = 60;
  private tiles: Tile[] = [];
  private phase: Phase = 'rise';
  private phaseTime = 1;
  private called = 0;
  private round = 0;
  private sign!: HTMLDivElement;
  private board!: SurfaceMaterial;
  private boardSigns: THREE.Mesh[] = [];
  private lamps: SurfaceMaterial[] = [];
  private spill!: THREE.PointLight;
  private gears: THREE.Mesh[] = [];
  private shards = new Bursts(120, 'chip');
  private puffs = new Bursts(80, 'soft');

  protected setup(): void {
    setMood(this.scene, {
      sky: [0x2b3a8f, 0xff9e8a],
      clouds: 0.8,
      sun: [-8, 12, 7],
      sunColor: 0xffd2a4,
      sunPower: 2.7,
      fill: [0xb9c4ff, 0xd87a9a, 0.6],
      fog: [0xc98aa8, 32, 90],
    });
    this.scene.add(cloudSea(11, 74, -7, 5, 42, [0xffd9d2, 0x7f62a8], 2.9), gallery());
    for (let i = 0; i < GRID; i++) {
      for (let j = 0; j < GRID; j++) {
        const mesh = new THREE.Group();
        const glass = toon(0xffffff, { roughness: 0.1 });
        const pane = new THREE.Mesh(paneGeo, glass);
        pane.castShadow = pane.receiveShadow = true;
        pane.position.y = 0.05;
        const signs = emblems.map((g) => {
          const s = new THREE.Mesh(g, emblemMat);
          s.position.y = 0.306;
          s.visible = false;
          mesh.add(s);
          return s;
        });
        mesh.add(tray(), pane);
        mesh.position.set(-HALF + TILE * (i + 0.5), -0.3, -HALF + TILE * (j + 0.5));
        this.scene.add(mesh);
        this.tiles.push({ mesh, glass, signs, home: mesh.position.clone(), color: 0, gone: false });
      }
    }
    this.paint();

    // The caller, on its pedestal behind the floor.
    const rig = new THREE.Group();
    this.board = toon(Palette.cream, { roughness: 0.1 });
    const lens = new THREE.Mesh(new THREE.SphereGeometry(1.3, 56, 28, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.24, 1).rotateX(Math.PI / 2), this.board);
    this.boardSigns = emblems.map((g) => {
      const s = new THREE.Mesh(g, emblemMat);
      s.rotation.x = Math.PI / 2;
      s.scale.setScalar(1.7);
      s.position.z = 0.4;
      s.visible = false;
      rig.add(s);
      return s;
    });
    rig.add(caller(), lens);
    rig.position.set(0, 2.45, -HALF - 1.7);
    rig.rotation.x = -0.35;
    this.spill = lamp(0xffe8c0, 9, 9, [0, 1.6, -HALF - 0.4]);
    this.scene.add(rig, this.spill);

    // Lens lamps in the corners echo the called color.
    const dome = new THREE.SphereGeometry(0.58, 36, 20, 0, Math.PI * 2, 0, Math.PI / 2);
    const c = HALF + 1.1;
    for (const [x, z] of [[-c, -c], [c, -c], [-c, c], [c, c]]) {
      const mat = toon(Palette.cream, { roughness: 0.08 });
      const d = new THREE.Mesh(dome, mat);
      d.position.set(x, 0.28, z);
      this.lamps.push(mat);
      this.scene.add(d);
    }
    for (const [x, z, r, n] of [[-HALF - 2.6, -2.4, 1.5, 18], [-HALF - 2.6, 0.7, 1.1, 13], [HALF + 2.6, -1.6, 1.5, 18], [HALF + 2.6, 1.5, 1.1, 13]]) {
      const g = gear(r, n, 0xc48d36, 0.34);
      g.rotation.x = -Math.PI / 2;
      g.position.set(x, -0.9, z);
      this.gears.push(g);
      this.scene.add(g);
    }
    const burners: Placement[] = [];
    for (const [x, z] of [[-3.4, -HALF - 1.1], [3.4, -HALF - 1.1]]) {
      burners.push({ at: [x, -0.38, z] });
      const f = flame(1.15, 0xff8a2a);
      f.position.set(x, 0.58, z);
      this.scene.add(f, lamp(0xffa04a, 5, 6, [x, 1.3, z]));
    }
    this.scene.add(copies(burner(), burners));
    this.scene.add(motes({ count: 90, color: 0xffd0a0, size: 0.08, box: [11, 5, 10], at: [0, 4, -2], drift: [0.15, 0.3, 0], glow: 1.6, blink: 0.7 }), this.shards.mesh, this.puffs.mesh);
    this.light(null);

    ring(this.players, 2.6);
    for (const p of this.players) {
      p.data.dash = 0;
      p.data.cool = 0;
      p.data.push = new THREE.Vector3();
    }
    this.camera.position.set(0, 14.2, 13.4);
    this.camera.lookAt(0, 0, -0.35);
    this.sign = document.createElement('div');
    this.sign.className = 'mg-score panel';
    this.overlay.appendChild(this.sign);
    this.sign.style.display = 'none';
  }

  /** Lens, corner lamps and spill light take on the color being shown. */
  private light(color: number | null): void {
    const hex = color === null ? Palette.cream : COLORS[color].hex;
    for (const m of [this.board, ...this.lamps]) {
      m.color.setHex(hex);
      m.emissive.setHex(hex);
      m.emissiveIntensity = color === null ? 0.08 : 0.75;
    }
    this.spill.color.setHex(hex);
    this.boardSigns.forEach((s, i) => (s.visible = i === color));
  }

  private get present(): Tile[] {
    return this.tiles.filter((t) => !t.gone);
  }

  /** Shuffle colors over the remaining tiles, each color a fair share. */
  private paint(): void {
    const tiles = this.present;
    const order = tiles.map((_, i) => i % COLORS.length);
    for (let i = order.length - 1; i > 0; i--) {
      const j = this.game.rng.int(0, i);
      [order[i], order[j]] = [order[j], order[i]];
    }
    tiles.forEach((t, i) => {
      t.color = order[i];
      t.glass.color.setHex(COLORS[t.color].hex);
      t.signs.forEach((s, k) => (s.visible = k === t.color));
    });
  }

  /** Knock out a couple of tiles for good once the drop is over. */
  private crumble(): void {
    const n = Math.min(3, 1 + Math.floor(this.round / 2));
    // Never crumble a tile someone is standing on: falling for no reason isn't fair.
    const held = new Set(this.alive.map((p) => this.tileUnder(p.character.position)));
    for (let k = 0; k < n; k++) {
      const left = this.present;
      if (left.length <= MIN_TILES) return;
      const free = left.filter((t) => !held.has(t));
      if (!free.length) return;
      const t = free[this.game.rng.int(0, free.length - 1)];
      t.gone = true;
      t.mesh.visible = false;
      this.shards.emit(t.home, { count: 14, color: [COLORS[t.color].hex, 0xffffff, 0xc48d36], size: 0.26, speed: 3, lift: 5, life: 1, spread: 0.6 });
    }
  }

  private tileUnder(pos: THREE.Vector3): Tile | null {
    const i = Math.floor((pos.x + HALF) / TILE);
    const j = Math.floor((pos.z + HALF) / TILE);
    if (i < 0 || j < 0 || i >= GRID || j >= GRID) return null;
    const t = this.tiles[i * GRID + j];
    return t.gone ? null : t;
  }

  /** Calls get quicker as rounds go on. */
  private phaseLength(): number {
    return Math.max(1.3, 3 - this.round * 0.2);
  }

  private nearest(pos: THREE.Vector3, color: number | null): Tile | null {
    let best: Tile | null = null;
    let bestD = Infinity;
    for (const t of this.present) {
      if (color !== null && t.color !== color) continue;
      const d = Math.hypot(t.home.x - pos.x, t.home.z - pos.z);
      if (d < bestD) {
        bestD = d;
        best = t;
      }
    }
    return best;
  }

  private cpu(p: MinigamePlayer): { move: THREE.Vector3; dash: boolean } {
    const pos = p.character.position;
    const none = { move: new THREE.Vector3(), dash: false };
    if (this.phase === 'drop') return none;
    if (this.phase !== 'call') {
      // Wander toward the middle of the floor that's left.
      const t = this.nearest(new THREE.Vector3(), null);
      if (!t) return none;
      return { move: t.home.clone().sub(pos).setY(0).multiplyScalar(0.12), dash: false };
    }
    const rng = this.game.rng;
    if (p.data.reactRound !== this.round) {
      p.data.reactRound = this.round;
      p.data.react = 0.3 + rng.next() * 0.4;
    }
    if (this.phaseLength() - this.phaseTime < (p.data.react as number)) return none;
    if (p.data.goalRound !== this.round) {
      p.data.goalRound = this.round;
      const color = rng.next() < 0.1 ? rng.int(0, COLORS.length - 1) : this.called;
      p.data.goal = this.nearest(pos, color)?.home.clone();
      p.data.bully = rng.next() < 0.35;
    }
    const goal = p.data.goal as THREE.Vector3 | undefined;
    if (!goal) return none;
    // A bully, safe on its own tile, rushes a neighbour who isn't.
    if (p.data.bully && (p.data.cool as number) <= 0 && this.tileUnder(pos)?.color === this.called) {
      for (const o of this.alive) {
        if (o === p) continue;
        const d = o.character.position.clone().sub(pos).setY(0);
        if (d.length() < 1.6 && this.tileUnder(o.character.position)?.color === this.called) {
          return { move: d.normalize(), dash: true };
        }
      }
    }
    const v = goal.clone().sub(pos).setY(0);
    return { move: v.length() < 0.25 ? new THREE.Vector3() : v.normalize(), dash: false };
  }

  play(dt: number): void {
    this.phaseTime -= dt;
    if (this.phaseTime <= 0) this.nextPhase();
    if (this.phase === 'roll') {
      const flick = Math.floor(this.t * (8 + (1 - this.phaseTime) * 6)) % COLORS.length;
      this.light(flick);
    } else if (this.phase === 'call') {
      const shake = this.phaseTime < 0.9 ? Math.sin(this.t * 60) * 0.05 : 0;
      for (const t of this.tiles) t.mesh.position.x = t.home.x + (t.color === this.called ? 0 : shake);
    } else if (this.phase === 'drop') {
      for (const t of this.tiles) if (t.color !== this.called) t.mesh.position.y -= 18 * dt;
    } else if (this.phase === 'rise') {
      // The dropped tiles swing back up from below instead of blinking home.
      const k = THREE.MathUtils.smoothstep(1 - this.phaseTime / 0.8, 0, 0.55);
      for (const t of this.tiles) {
        const from = t.mesh.userData.from as number | undefined;
        if (from !== undefined) t.mesh.position.y = THREE.MathUtils.lerp(from, t.home.y, 1 - (1 - k) ** 3);
      }
    }

    for (const p of this.alive) {
      const c = p.character;
      let move: THREE.Vector3;
      let dash: boolean;
      if (p.controller) {
        move = stick(p);
        dash = p.controller.pressed('a');
      } else ({ move, dash } = this.cpu(p));
      p.data.cool = (p.data.cool as number) - dt;
      if (dash && (p.data.cool as number) <= 0) {
        p.data.dash = DASH_TIME;
        p.data.cool = DASH_COOLDOWN;
        if (move.lengthSq() > 0.01) face(p, move, 1);
        this.game.audio.play('jump');
      }
      const push = p.data.push as THREE.Vector3;
      if ((p.data.dash as number) > 0) {
        p.data.dash = (p.data.dash as number) - dt;
        const fwd = new THREE.Vector3(Math.sin(c.rotation.y), 0, Math.cos(c.rotation.y));
        c.position.addScaledVector(fwd, DASH_SPEED * dt);
        c.pose = 'jump';
        this.shoveFrom(p, fwd);
      } else {
        c.position.addScaledVector(move, SPEED * dt);
        face(p, move, dt);
        moveAnim(p, move.length());
      }
      c.position.addScaledVector(push, dt);
      push.multiplyScalar(Math.max(0, 1 - dt * 5));
      c.position.y = 0;
    }
    separate(this.alive, 0.4);

    const before = this.alive;
    for (const p of this.alive) {
      const t = this.tileUnder(p.character.position);
      // Rising tiles already count as floor; only a dropping one lets you fall.
      if (!t || (this.phase === 'drop' && t.mesh.position.y < -0.8)) this.drop(p);
    }
    // The last ones going down together share the win.
    if (this.alive.length <= 1 && this.players.length > 1) this.finish(this.alive.length ? this.alive : before);
  }

  private shoveFrom(p: MinigamePlayer, fwd: THREE.Vector3): void {
    for (const o of this.alive) {
      if (o === p || (o.data.hitBy === p.seat && (o.data.push as THREE.Vector3).length() > 1)) continue;
      const d = o.character.position.clone().sub(p.character.position).setY(0);
      if (d.length() > 0.95) continue;
      const dir = d.lengthSq() > 0.0001 ? d.normalize().add(fwd).normalize() : fwd.clone();
      (o.data.push as THREE.Vector3).copy(dir.multiplyScalar(SHOVE));
      o.data.hitBy = p.seat;
      p.data.dash = 0;
      o.character.setExpression('surprised');
      this.game.audio.play('pop');
    }
  }

  private drop(p: MinigamePlayer): void {
    knockOut(p, (p.data.push as THREE.Vector3).clone().multiplyScalar(0.3).add(new THREE.Vector3(0, -4, 0)));
    this.game.audio.play('back');
  }

  private nextPhase(): void {
    if (this.phase === 'rise') {
      this.phase = 'roll';
      this.round++;
      this.phaseTime = 1;
      this.sign.style.display = '';
      this.sign.textContent = 'Which color…?';
      this.game.audio.play('dice');
    } else if (this.phase === 'roll') {
      this.phase = 'call';
      // Only call a color that's still on the floor.
      const left = [...new Set(this.present.map((t) => t.color))];
      this.called = left[this.game.rng.int(0, left.length - 1)];
      this.phaseTime = this.phaseLength();
      const c = COLORS[this.called];
      this.light(this.called);
      this.sign.innerHTML = `<span style="color:${css(c.hex)};-webkit-text-stroke:1px #2b2440">${c.name}</span>!`;
      this.game.audio.play('select');
    } else if (this.phase === 'call') {
      this.phase = 'drop';
      this.phaseTime = 1.4;
      this.sign.style.display = 'none';
      this.game.audio.play('boom');
      for (const t of this.tiles) t.mesh.position.x = t.home.x;
    } else {
      this.phase = 'rise';
      this.phaseTime = 0.8;
      this.light(null);
      for (const t of this.tiles) {
        const y = t.mesh.position.y;
        t.mesh.position.copy(t.home);
        // Rise from wherever it fell to, so nothing blinks into place.
        t.mesh.userData.from = y < t.home.y - 0.01 ? Math.max(y, -14) : undefined;
        if (y < t.home.y - 0.01) t.mesh.position.y = t.mesh.userData.from as number;
      }
      this.crumble();
      this.paint();
    }
  }

  animate(dt: number): void {
    super.animate(dt);
    sceneryClock.value = this.t;
    this.shards.update(dt);
    this.puffs.update(dt);
    const spin = this.phase === 'roll' ? 5 : 0.5;
    this.gears.forEach((g, i) => (g.rotation.z += dt * spin * (i % 2 ? -1.35 : 1)));
    // Safe panes glow while the clock runs down.
    for (const t of this.tiles) {
      const on = (this.phase === 'call' || this.phase === 'drop') && t.color === this.called;
      const want = on ? 0.32 + 0.14 * Math.sin(this.t * 9) : 0.06;
      t.glass.emissive.copy(t.glass.color);
      t.glass.emissiveIntensity += (want - t.glass.emissiveIntensity) * Math.min(1, dt * 10);
    }
    for (const p of this.players) {
      if (p.alive) continue;
      const was = p.character.position.y;
      fall(p, dt);
      if (was > -6 && p.character.position.y <= -6) this.puffs.emit(p.character.position, { count: 14, color: [0xffe4dd, 0xe8b8c8], size: 1.4, speed: 3, lift: 4, gravity: 1, life: 1 });
    }
    for (const p of this.alive) if (p.character.pose === 'jump' && (p.data.dash as number) <= 0) p.character.pose = 'idle';
  }

  timeout(): number[] {
    return this.alive.map((p) => p.seat);
  }
}

export const colorDrop: MinigameDef = {
  id: 'colordrop',
  name: 'Color Drop',
  kind: 'ffa',
  duel: true,
  song: colorDropTheme,
  rules: 'The sign spins and lands on a color. Every other tile falls into the sea! Tiles crumble away for good each round, and A shoves rivals. Last one standing wins!',
  controls: 'Stick: move · A: shove',
  create: () => new ColorDrop(),
};
