import * as THREE from 'three';
import { treasureTheme } from '../audio/songs/minigameThemes';
import { cachedModel, Model } from '../render/model';
import { css } from '../render/palette';
import { bevelBox, bevelCylinder } from '../render/refine';
import { ball, blend, ellipsoid, limb, ripple, type Sdf } from '../render/sculpt';
import { face, moveAnim, scorePanel, separate, stick } from './common';
import { barrel, Bursts, bush, copies, crate, deepen, grassTuft, ground, hex, lamp, noise2, painted, palm, rectDist, rock, sag, smooth, spots, stage, water, type Water } from './setdressing';
import { Minigame, type MinigameDef, type MinigamePlayer } from './types';

const HALF_X = 8;
const HALF_Z = 4.6;
const CHEST_X = 6.8;
const SPEED = 5.2;
const CARRY_SPEED = 4.2;
const DASH_SPEED = 11;
const DASH_TIME = 0.25;
const DASH_COOLDOWN = 1.2;
const MAX_GEMS = 5;

interface Gem {
  mesh: THREE.Mesh;
  value: number;
  holder: MinigamePlayer | null;
  /** Can't be picked up again until this runs out (just dropped). */
  cool: number;
}

const GOLD = 0xf0b53e;
const gold = { metalness: 0.75, roughness: 0.22, glow: 0.08 } as const;

/** Brilliant-cut gem, flat facets all round. The big one sits in a gold crown. */
function gemModel(color: number, big: boolean): THREE.Mesh {
  return cachedModel(`th-gem:${color}:${big}`, () => {
    const r = big ? 0.42 : 0.3;
    const m = new Model();
    const n = 8;
    const pos: number[] = [];
    const at = (rad: number, y: number, k: number): number[] => [Math.cos((k / n) * Math.PI * 2) * rad * r, y * r, Math.sin((k / n) * Math.PI * 2) * rad * r];
    const tri = (...v: number[][]) => pos.push(...v.flat());
    for (let i = 0; i < n; i++) {
      tri([0, 0.62 * r, 0], at(0.58, 0.62, i + 1), at(0.58, 0.62, i));
      tri(at(0.58, 0.62, i), at(0.58, 0.62, i + 1), at(1, 0.2, i + 0.5));
      tri(at(1, 0.2, i + 0.5), at(0.58, 0.62, i + 1), at(1, 0.2, i + 1.5));
      tri(at(1, 0.2, i + 0.5), at(1, 0.2, i + 1.5), at(0.55, -0.42, i + 1));
      tri(at(0.55, -0.42, i + 1), at(0.55, -0.42, i), at(1, 0.2, i + 0.5));
      tri(at(0.55, -0.42, i), at(0.55, -0.42, i + 1), [0, -1 * r, 0]);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
    geo.computeVertexNormals();
    const pale = new THREE.Color(0xffffff);
    m.add(geo, color, { roughness: 0.05, metalness: 0.1, glow: 0.35, paint: (c, x, y, z) => void c.lerp(pale, Math.max(0, Math.sin(x * 23 + y * 17 + z * 31)) * 0.28) });
    if (big) {
      m.add(new THREE.TorusGeometry(r * 1.03, 0.035, 10, 40).rotateX(Math.PI / 2), GOLD, { at: [0, r * 0.2, 0], ...gold });
      for (let i = 0; i < 8; i++) m.add(new THREE.SphereGeometry(0.05, 14, 10), GOLD, { at: [Math.cos((i / 8) * Math.PI * 2) * r * 1.05, r * 0.24, Math.sin((i / 8) * Math.PI * 2) * r * 1.05], ...gold });
    }
    return m;
  });
}

/** Open sea chest spilling coins. Front faces +Z. */
function chestModel(team: number): THREE.Mesh {
  return cachedModel(`th-chest:${team}`, () => {
    const m = new Model();
    const [w, h, d] = [1.4, 0.72, 1];
    for (let i = 0; i < 4; i++) m.add(bevelBox(w - 0.06, h / 4 - 0.01, d - 0.06, 0.025), 0x8a5230, { at: [0, (i + 0.5) * (h / 4), 0], finish: 'wood', grain: 'x', paint: (c) => void c.multiplyScalar(0.9 + (i % 2) * 0.16) });
    // Lid thrown back on its hinges.
    const lid: Sdf = (x, y, z) => {
      const r = Math.hypot(y, z);
      return Math.max(Math.abs(r - 0.46) - 0.05, -y - 0.02, Math.abs(x) - 0.69);
    };
    m.sculpt(lid, 0x9a6038, { cell: 0.045, min: [-0.72, -0.05, -0.54], max: [0.72, 0.54, 0.54], at: [0, h + 0.38, -0.33], rot: [-1.15, 0, 0], finish: 'wood', grain: 'x' });
    const lidPart = (geo: THREE.BufferGeometry, x: number, color: number, o = {}) => m.add(geo, color, { at: [x, h + 0.38, -0.33], rot: [-1.15, 0, 0], ...o });
    for (const x of [-0.6, 0, 0.6]) lidPart(new THREE.TorusGeometry(0.5, 0.05, 10, 32, Math.PI).rotateY(Math.PI / 2), x, x ? GOLD : team, x ? gold : { roughness: 0.4 });
    for (const x of [-1, 1]) lidPart(new THREE.CircleGeometry(0.47, 32, 0, Math.PI).rotateY((x * Math.PI) / 2), x * 0.68, 0x7a4628, { finish: 'wood' });
    // Gold corner straps, team sash, lock plate and ring handles.
    for (const x of [-1, 1]) {
      for (const z of [-1, 1]) m.add(bevelBox(0.16, h + 0.02, 0.16, 0.04), GOLD, { at: [x * (w / 2 - 0.06), h / 2, z * (d / 2 - 0.06)], ...gold });
      m.add(new THREE.TorusGeometry(0.13, 0.03, 10, 28).rotateY(Math.PI / 2), GOLD, { at: [x * (w / 2 + 0.03), 0.42, 0], ...gold });
    }
    m.add(bevelBox(w + 0.03, 0.17, d + 0.03, 0.03), team, { at: [0, 0.4, 0], roughness: 0.4 });
    m.add(bevelBox(0.28, 0.34, 0.08, 0.04), GOLD, { at: [0, 0.48, d / 2 + 0.02], ...gold });
    m.add(new THREE.SphereGeometry(0.045, 14, 10), 0x2a2030, { at: [0, 0.5, d / 2 + 0.065], scale: [1, 1.5, 0.4] });
    // The hoard.
    m.add(new THREE.SphereGeometry(0.6, 32, 16), GOLD, { at: [0, h - 0.16, 0.02], scale: [1.02, 0.42, 0.7], ...gold });
    for (let i = 0; i < 46; i++) {
      const a = i * 2.4;
      const r = Math.sqrt(i / 46);
      const spill = i > 38;
      const at: [number, number, number] = spill ? [Math.cos(a) * 0.9, 0.04, 0.62 + ((i * 7) % 5) * 0.09] : [Math.cos(a) * r * 0.56, h + 0.1 - r * r * 0.15, Math.sin(a) * r * 0.38];
      m.add(new THREE.CylinderGeometry(0.095, 0.095, 0.026, 16, 2), i % 3 ? GOLD : 0xffd978, { at, rot: spill ? [0, 0, 0] : [Math.sin(i * 5) * 0.7, 0, Math.cos(i * 3) * 0.7], ...gold });
    }
    for (const [x, z, c] of [[-0.3, 0.12, 0xe23b4e], [0.28, 0.2, 0x35b8d8], [0.08, -0.1, 0x46c878]]) m.add(new THREE.OctahedronGeometry(0.1), c, { at: [x, h + 0.17, z], rot: [0.4, x * 9, 0], roughness: 0.05, glow: 0.35 });
    return m;
  });
}

/** Round woven mat under a chest, in the team's color. */
function drawMat(g: CanvasRenderingContext2D, team: number): void {
  const ring = (r: number, c: string) => {
    g.fillStyle = c;
    g.beginPath();
    g.arc(0, 0, r, 0, Math.PI * 2);
    g.fill();
  };
  ring(1.4, '#efdcb0');
  ring(1.32, hex(team));
  ring(1.08, '#efdcb0');
  ring(1.0, hex(team));
  g.fillStyle = '#efdcb0';
  for (let i = 0; i < 24; i++) {
    g.save();
    g.rotate((i / 24) * Math.PI * 2);
    g.beginPath();
    g.moveTo(1.12, 0);
    g.lineTo(1.2, 0.07);
    g.lineTo(1.28, 0);
    g.lineTo(1.2, -0.07);
    g.fill();
    g.restore();
  }
  // Braid of the weave.
  g.strokeStyle = 'rgba(60,30,30,.2)';
  g.lineWidth = 0.012;
  for (let r = 0.05; r < 1.4; r += 0.05) {
    g.beginPath();
    g.arc(0, 0, r, 0, Math.PI * 2);
    g.setLineDash([0.06, 0.03]);
    g.stroke();
  }
}

/** Starfish lying on the sand. */
function starfish(color: number): THREE.Mesh {
  return cachedModel(`th-star:${color}`, () => {
    const arms = Array.from({ length: 5 }, (_, i) => {
      const a = (i / 5) * Math.PI * 2;
      return limb([0, 0.02, 0], [Math.cos(a) * 0.26, 0, Math.sin(a) * 0.26], 0.085, 0.03);
    });
    const m = new Model().sculpt(blend(0.07, ...arms), color, { cell: 0.032, min: [-0.32, -0.08, -0.32], max: [0.32, 0.13, 0.32], roughness: 0.7 });
    for (let i = 0; i < 5; i++) for (let k = 0; k < 4; k++) m.add(new THREE.IcosahedronGeometry(0.016, 1), 0xfff0d0, { at: [Math.cos((i / 5) * Math.PI * 2) * (0.05 + k * 0.055), 0.102 - k * 0.016, Math.sin((i / 5) * Math.PI * 2) * (0.05 + k * 0.055)] });
    return m;
  });
}

/** Fan-ribbed scallop shell. */
function scallop(color: number): THREE.Mesh {
  return cachedModel(`th-shell:${color}`, () => {
    const pale = new THREE.Color(0xfff2e0);
    const shape: Sdf = ripple(ellipsoid([0, 0, 0], [0.2, 0.08, 0.18]), (x, _y, z) => Math.abs(Math.sin(Math.atan2(x, z + 0.2) * 9)) * 0.018);
    return new Model()
      .sculpt(blend(0.03, shape, ball(0, 0, -0.18, 0.05)), color, { cell: 0.024, min: [-0.24, -0.11, -0.25], max: [0.24, 0.12, 0.22], roughness: 0.35, paint: (c, x, _y, z) => void c.lerp(pale, 0.5 + 0.5 * Math.sin(Math.hypot(x, z + 0.2) * 55)) });
  });
}

/** Branching coral that breaks the surface. */
function coral(color: number, seed: number): THREE.Mesh {
  return cachedModel(`th-coral:${color}:${seed}`, () => {
    const parts: Sdf[] = [ball(0, 0, 0, 0.26)];
    for (let i = 0; i < 7; i++) {
      const a = i * 2.4 + seed;
      const mid: [number, number, number] = [Math.cos(a) * 0.3, 0.45 + (i % 3) * 0.12, Math.sin(a) * 0.3];
      parts.push(limb([0, 0, 0], mid, 0.13, 0.09));
      for (const s of [-0.5, 0.5]) parts.push(limb(mid, [mid[0] + Math.cos(a + s) * 0.22, mid[1] + 0.3, mid[2] + Math.sin(a + s) * 0.22], 0.085, 0.055));
    }
    const pale = new THREE.Color(color).lerp(new THREE.Color(0xffffff), 0.6);
    return new Model().sculpt(blend(0.06, ...parts), color, { cell: 0.055, min: [-0.75, -0.25, -0.75], max: [0.75, 1.15, 0.75], roughness: 0.8, paint: (c, _x, y) => void c.lerp(pale, smooth(y, 0.5, 1.05)) });
  });
}

/** Bow half of a wreck, ribs showing, run aground behind the beach. */
function wreck(): THREE.Mesh {
  return cachedModel('th-wreck', () => {
    const m = new Model();
    // Hull width narrows toward the bow at -x.
    const half = (k: number) => 1.9 * Math.sin(Math.min(1, k * 1.25) * Math.PI * 0.5) ** 0.7;
    const L = 7;
    for (const s of [-1, 1]) {
      for (let row = 0; row < 6; row++) {
        const y = 0.2 + row * 0.42;
        const lean = 0.62 + (row / 6) * 0.42;
        const end = 1 - [0.1, 0.32, 0.05, 0.22, 0.38, 0.16][(row + (s > 0 ? 2 : 0)) % 6];
        if (row === 3 && s > 0) continue;
        const pts = Array.from({ length: 9 }, (_, i) => new THREE.Vector3((i / 8) * end * L, y + (1 - i / 8) ** 2 * 0.7, s * half((i / 8) * end) * lean));
        const curve = new THREE.CatmullRomCurve3(pts);
        const n = 16;
        for (let i = 0; i < n; i++) {
          const [p, q] = [curve.getPoint(i / n), curve.getPoint((i + 1) / n)];
          m.add(bevelBox(p.distanceTo(q) + 0.04, 0.39, 0.12, 0.03, 1), row % 2 ? 0x7a5138 : 0x8c6044, { at: [(p.x + q.x) / 2, (p.y + q.y) / 2, (p.z + q.z) / 2], rot: [s * -0.22, -Math.atan2(q.z - p.z, q.x - p.x), Math.atan2(q.y - p.y, q.x - p.x)], finish: 'wood', grain: 'x' });
        }
      }
      for (let i = 1; i < 8; i++) {
        const k = i / 8;
        const rib = new THREE.CatmullRomCurve3([[0, 0], [0.6, 0.35], [1, 1.5], [1.1, 2.9 - (i % 3) * 0.3]].map(([z, y]) => new THREE.Vector3(k * L, y, s * half(k) * z)));
        m.add(new THREE.TubeGeometry(rib, 14, 0.1, 10), 0x5c3c2a, { finish: 'wood' });
      }
    }
    const stem = new THREE.CatmullRomCurve3([new THREE.Vector3(6.6, 0, 0), new THREE.Vector3(1, 0, 0), new THREE.Vector3(-0.1, 1.2, 0), new THREE.Vector3(-0.6, 3.4, 0)]);
    m.add(new THREE.TubeGeometry(stem, 26, 0.17, 12), 0x5c3c2a, { finish: 'wood' });
    m.add(new THREE.CylinderGeometry(0.1, 0.15, 3.4, 14), 0x7a5138, { at: [-1.7, 3.5, 0], rot: [0, 0, 1.15], finish: 'wood' });
    // Broken mast with a torn sail.
    m.add(new THREE.CylinderGeometry(0.15, 0.2, 5, 18), 0x7a5138, { at: [3.6, 2.6, 0.2], rot: [0.1, 0, -0.22], finish: 'wood' });
    m.add(new THREE.CylinderGeometry(0.08, 0.08, 3.2, 12), 0x7a5138, { at: [3.95, 4.3, 0.35], rot: [Math.PI / 2 - 0.2, 0.3, 0], finish: 'wood' });
    const sail = new THREE.BoxGeometry(0.04, 1.9, 2.6, 1, 16, 20);
    const pos = sail.getAttribute('position');
    for (let i = 0; i < pos.count; i++) {
      const [y, z] = [pos.getY(i), pos.getZ(i)];
      pos.setX(i, pos.getX(i) + Math.cos(z * 1.1) * Math.cos(y * 1.2) * 0.35);
      if (y < -0.3) pos.setY(i, y + Math.abs(Math.sin(z * 4.2)) * 0.55 * smooth(-y, 0.3, 0.95));
    }
    sail.computeVertexNormals();
    const stripe = new THREE.Color(0xb84a3c);
    m.add(sail, 0xeadcc0, { at: [4.1, 3.35, 0.35], rot: [-0.2, 0.3, 0], finish: 'fabric', paint: (c, _x, _y, z) => void (Math.floor(z / 0.43 + 20) % 2 && c.copy(stripe)) });
    return m;
  });
}

/**
 * 2 vs 2. Gems wash up in the middle of the beach. Grab one and carry it to
 * your team's chest. Shove a carrier with A to make them drop it. Most gems wins.
 */
class TreasureHaul extends Minigame {
  /** Gems on their way into a chest, purely for show. */
  private stowing: { mesh: THREE.Mesh; from: THREE.Vector3; to: THREE.Vector3; t: number }[] = [];
  readonly timeLimit = 35;
  private gems: Gem[] = [];
  private spawn = 0;
  private score = [0, 0];
  private teamColors: number[] = [];
  private chests: THREE.Group[] = [];
  private board!: HTMLDivElement;
  private sea!: Water;
  private bursts = new Bursts(this.scene);

  protected setup(): void {
    this.buildCove();

    this.teamColors = [0, 1].map((t) => this.players.find((p) => p.team === t)!.character.def.colors.accent);
    for (const team of [0, 1]) {
      const side = team === 0 ? -1 : 1;
      const color = deepen(this.teamColors[team]);
      const chest = new THREE.Group();
      chest.add(chestModel(color));
      chest.position.set(side * CHEST_X, 0, 0);
      chest.rotation.y = -side * Math.PI / 2;
      this.scene.add(chest);
      this.chests.push(chest);
      const mat = painted(`th-mat:${color}`, new THREE.CircleGeometry(1.4, 64), [2.8, 2.8], (g) => drawMat(g, color), { finish: 'fabric' }, 512);
      mat.position.set(side * CHEST_X, 0.02, 0);
      this.scene.add(mat);
      this.players
        .filter((p) => p.team === team)
        .forEach((p, i) => {
          p.character.position.set(side * (CHEST_X - 1.6), 0, (i - 0.5) * 2.4);
          p.character.rotation.y = -side * Math.PI / 2;
          p.data.carry = null;
          p.data.stun = 0;
          p.data.dash = 0;
          p.data.cool = 0;
        });
    }
    this.camera.position.set(0, 14, 12.5);
    this.camera.lookAt(0, 0, 0.6);
    this.board = scorePanel(this.overlay);
    this.renderScore();
    for (let i = 0; i < 3; i++) this.addGem();
  }

  /** A sandy cove in a turquoise lagoon, with a wreck run aground at the back. */
  private buildCove(): void {
    const s = this.scene;
    stage(s, { sky: [0x2f94e0, 0xbfeaf4], sun: 0xfff0d0, power: 3.2, from: [-7, 13, 6], fill: [0xd0ecff, 0xd8b080, 0.5], extent: 17, fog: [0xa8dcee, 45, 150] });
    const beach = (x: number, z: number) => rectDist(x, z, 9.4, 5.9, 2.2) + (noise2(x * 0.35 + 7, z * 0.35) - 0.5) * 1.3 * smooth(rectDist(x, z, HALF_X, HALF_Z), 0, 1.5);
    const height = (x: number, z: number) => {
      const d = beach(x, z);
      return -smooth(d, -0.2, 5.5) * 2.4 + (noise2(x * 1.4, z * 1.4) - 0.6) * 0.07 * smooth(rectDist(x, z, HALF_X, HALF_Z), -0.6, 0.5) + smooth(-z, 6.2, 9) * (1 - smooth(Math.abs(x - 1.5), 3.5, 7)) * 0.9;
    };
    const wet = new THREE.Color(0xa87c4a);
    const pale = new THREE.Color(0xf6e2b0);
    s.add(ground({
      size: [46, 34], at: [0, -2], cell: 0.16, height, color: 0xe8c684,
      paint: (c, x, y, z) => {
        c.lerp(pale, smooth(noise2(x * 0.6, z * 0.6), 0.3, 0.8) * 0.65);
        // Wind ripples in the sand, and a damp tide line.
        c.multiplyScalar(0.97 + 0.06 * Math.sin(z * 5 + x * 0.8 + noise2(x * 0.5, z * 0.5) * 9));
        c.lerp(wet, 1 - smooth(y, -0.4, -0.12));
      },
    }));
    this.sea = water({ shallow: 0x3fd0c8, deep: 0x0d6fb0, shelf: 10, y: -0.3, shore: '(length(max(abs(p) - vec2(7.2, 3.7), 0.0)) - 3.15)' });
    s.add(this.sea);

    const ship = wreck();
    ship.position.set(-1.6, -0.25, -8.6);
    ship.rotation.set(0.16, -0.12, 0.05);
    s.add(ship);
    // Palms lean out over the beach from the corners.
    for (const [seed, h, lean, x, z, ry] of [[0, 4.4, 0.9, -9.6, -5.6, 0.5], [1, 3.4, 0.7, -8.3, -6.6, -0.6], [2, 4.7, 1.1, 9.4, -5.8, 2.6], [3, 3.6, 0.6, 10.3, -4.3, 3.6], [0, 4.4, 0.9, 7.6, -7.4, 1.4]]) {
      const p = palm(seed, h, lean);
      p.position.set(x, height(x, z) - 0.1, z);
      p.rotation.y = ry;
      s.add(p);
    }
    const free = (x: number, z: number) => rectDist(x, z, HALF_X + 0.1, HALF_Z + 0.2) > 0 && beach(x, z) < 0.5;
    s.add(copies(rock(1, 0xa89a94, 0x7fa860), [[-10.4, -3.4, 0.9], [10.6, -6.4, 1.2], [-11, -5.8, 1.3], [4.9, -7.6, 0.8], [-5.8, -7.4, 1], [10.9, 3.4, 0.7]].map(([x, z, k], i) => ({ x, z, s: k, ry: i * 1.9 })), true, height));
    s.add(copies(rock(4, 0x8f8690), spots(51, 22, [18, 11], (x, z) => beach(x, z) > 2.4 && z < 3, [0.4, 1.2], [0, -4]), true, (x, z) => Math.max(height(x, z), -0.5)));
    s.add(copies(bush(3, 0x3f9a50, 0xa8d860, 0xff7a5a), spots(52, 12, [10, 7], (x, z) => free(x, z) && z < -4, [0.7, 1.2]), true, height));
    s.add(copies(grassTuft(0x6a9f42, 0xd0d870), spots(53, 90, [10.5, 7.2], (x, z) => free(x, z) && (z < -4.6 || Math.abs(x) > 8.6), [0.9, 1.7]), false, height));
    s.add(copies(starfish(0xe8603c), [[-6.2, 4.9], [2.4, 5.1], [8.9, 2.6]].map(([x, z], i) => ({ x, z, ry: i * 2 })), true, (x, z) => height(x, z) + 0.03));
    s.add(copies(starfish(0x9a5ac0), [[5.6, 5.0], [-8.9, 3.0]].map(([x, z], i) => ({ x, z, s: 0.85, ry: i + 0.6 })), true, (x, z) => height(x, z) + 0.03));
    s.add(copies(scallop(0xe88a8a), spots(54, 9, [9.4, 5.8], free, [0.8, 1.3]), true, (x, z) => height(x, z) + 0.03));
    s.add(copies(scallop(0xe8a860), spots(55, 8, [9.4, 5.8], free, [0.7, 1.2]), true, (x, z) => height(x, z) + 0.03));
    const reef = (x: number, z: number) => beach(x, z) > 2 && beach(x, z) < 7;
    [0xf0506a, 0xf0902c, 0xa050d0].forEach((c, i) => s.add(copies(coral(c, i), spots(56 + i, 7, [17, 9], reef, [0.8, 1.3], [0, 0]), false, () => -0.95)));

    // Landing gear: barrels, a crate and a rope fence along the back of the sand.
    for (const [mesh, x, z, ry] of [[barrel(), 6, -5.7, 0.4], [barrel(0x7a4a2a), 5.2, -6.2, 0], [crate(0.42, 0.78, 0xb5783f, 0x7d4e2a, GOLD), -4.4, -5.8, 0.5]] as const) {
      mesh.position.set(x, height(x, z), z);
      mesh.rotation.y = ry;
      s.add(mesh);
    }
    const trim = new Model();
    const posts = [-3.4, -1.5, 0.4, 2.3, 4.2];
    posts.forEach((x, i) => {
      trim.add(bevelCylinder(0.1, 0.13, 0.95, 18, 0.04), 0x8c6044, { at: [x, 0.35, -5.35], rot: [0, 0, Math.sin(i * 4) * 0.12], finish: 'wood' });
      trim.add(new THREE.TorusGeometry(0.115, 0.03, 8, 24).rotateX(Math.PI / 2), 0xe8d3a0, { at: [x, 0.6, -5.35], finish: 'fabric' });
      if (i) trim.add(new THREE.TubeGeometry(sag([posts[i - 1], 0.6, -5.35], [x, 0.6, -5.35], 0.22), 16, 0.035, 8), 0xe8d3a0, { finish: 'fabric' });
    });
    s.add(trim.mesh());
    lamp(s, 0xffc060, 6, 4, [-CHEST_X, 1.5, 0]);
    lamp(s, 0xffc060, 6, 4, [CHEST_X, 1.5, 0]);
  }

  private renderScore(): void {
    this.board.innerHTML = [0, 1].map((t) => `<span style="color:${css(this.teamColors[t])}">◆ ${this.score[t]}</span>`).join('');
  }

  private addGem(): void {
    const rng = this.game.rng;
    const big = rng.next() < 0.18;
    const mesh = gemModel(big ? 0xf0283c : [0x2f8ff0, 0x22c48a, 0x9a4af0][rng.int(0, 2)], big);
    mesh.position.set(rng.range(-3.5, 3.5), 0.4, rng.range(-HALF_Z + 1, HALF_Z - 1));
    // Washes up small and swells to size rather than popping in.
    mesh.scale.setScalar(0.05);
    this.scene.add(mesh);
    this.gems.push({ mesh, value: big ? 3 : 1, holder: null, cool: 0 });
  }

  private chestPos(team: number): THREE.Vector3 {
    return new THREE.Vector3(team === 0 ? -CHEST_X : CHEST_X, 0, 0);
  }

  private cpu(p: MinigamePlayer): { dir: THREE.Vector3; dash: boolean } {
    const pos = p.character.position;
    const carry = p.data.carry as Gem | null;
    const to = (v: THREE.Vector3) => v.clone().sub(pos).setY(0);
    if (carry) {
      const dir = to(this.chestPos(p.team));
      // Sidestep a nearby enemy who is charging in.
      for (const o of this.players) {
        if (o.team === p.team) continue;
        const away = pos.clone().sub(o.character.position).setY(0);
        if (away.length() < 1.8) dir.addScaledVector(new THREE.Vector3(-away.z, 0, away.x).normalize(), 1.2);
      }
      return { dir: dir.normalize(), dash: false };
    }
    // Go after an enemy carrier if one's close.
    for (const o of this.players) {
      if (o.team === p.team || !o.data.carry || (o.data.stun as number) > 0) continue;
      const d = to(o.character.position);
      if (d.length() < 4.5) return { dir: d.clone().normalize(), dash: d.length() < 2.4 };
    }
    const mate = this.players.find((o) => o !== p && o.team === p.team);
    let best: Gem | null = null;
    let bestD = Infinity;
    for (const g of this.gems) {
      if (g.holder) continue;
      let d = g.mesh.position.distanceTo(pos) - g.value * 1.2;
      if (mate && mate.data.target === g) d += 4;
      if (d < bestD) {
        bestD = d;
        best = g;
      }
    }
    p.data.target = best;
    if (!best) return { dir: to(new THREE.Vector3(0, 0, 0)).normalize().multiplyScalar(0.5), dash: false };
    return { dir: to(best.mesh.position).normalize().multiplyScalar(0.92), dash: false };
  }

  private drop(p: MinigamePlayer): void {
    const g = p.data.carry as Gem | null;
    if (!g) return;
    g.holder = null;
    g.cool = 0.5;
    g.mesh.position.set(p.character.position.x, 0.4, p.character.position.z);
    p.data.carry = null;
  }

  play(dt: number): void {
    this.spawn -= dt;
    if (this.spawn <= 0 && this.gems.length < MAX_GEMS) {
      this.addGem();
      this.spawn = 1.1;
    }

    for (const p of this.players) {
      const c = p.character;
      p.data.cool = Math.max(0, (p.data.cool as number) - dt);
      if ((p.data.stun as number) > 0) {
        p.data.stun = (p.data.stun as number) - dt;
        c.rotation.y += dt * 12;
        c.pose = 'sulk';
        continue;
      }
      let dir: THREE.Vector3;
      let dash: boolean;
      if (p.controller) {
        dir = stick(p);
        dash = p.controller.pressed('a');
      } else ({ dir, dash } = this.cpu(p));

      if (dash && (p.data.cool as number) <= 0) {
        p.data.dash = DASH_TIME;
        p.data.cool = DASH_COOLDOWN;
        p.data.dashDir = dir.lengthSq() > 0.01 ? dir.clone().normalize() : new THREE.Vector3(Math.sin(c.rotation.y), 0, Math.cos(c.rotation.y));
        this.game.audio.play('jump');
      }
      if ((p.data.dash as number) > 0) {
        p.data.dash = (p.data.dash as number) - dt;
        const dd = p.data.dashDir as THREE.Vector3;
        c.position.addScaledVector(dd, DASH_SPEED * dt);
        face(p, dd, dt);
        moveAnim(p, 1);
        for (const o of this.players) {
          if (o.team === p.team || (o.data.stun as number) > 0) continue;
          if (o.character.position.distanceTo(c.position) < 0.9) {
            o.data.stun = 0.8;
            o.character.setExpression('surprised');
            this.drop(o);
            o.character.position.addScaledVector(dd, 0.7);
            this.game.audio.play('pop');
          }
        }
      } else {
        c.position.addScaledVector(dir, (p.data.carry ? CARRY_SPEED : SPEED) * dt);
        face(p, dir, dt);
        moveAnim(p, dir.length());
      }
      c.position.x = THREE.MathUtils.clamp(c.position.x, -HALF_X + 0.4, HALF_X - 0.4);
      c.position.z = THREE.MathUtils.clamp(c.position.z, -HALF_Z + 0.3, HALF_Z - 0.3);
      // Keep out of the chests themselves.
      for (const ch of this.chests) {
        const away = c.position.clone().sub(ch.position).setY(0);
        if (away.length() < 0.9) c.position.copy(ch.position).addScaledVector(away.normalize(), 0.9);
      }
    }
    separate(this.players, 0.42);

    for (const g of [...this.gems]) {
      g.cool = Math.max(0, g.cool - dt);
      if (g.holder) {
        const h = g.holder;
        g.mesh.position.set(h.character.position.x, 2.1, h.character.position.z);
        if (h.character.position.distanceTo(this.chestPos(h.team)) < 1.5) {
          this.score[h.team] += g.value;
          h.data.carry = null;
          this.bursts.add(this.chestPos(h.team).setY(1), [0xffd050, 0xffb020, 0xfff0a0], 0.9, 0.6, 18);
          h.character.setExpression('happy');
          // The gem hops off the carrier's head into the chest instead of vanishing.
          this.stowing.push({ mesh: g.mesh, from: g.mesh.position.clone(), to: this.chestPos(h.team).setY(0.7), t: 0 });
          this.gems.splice(this.gems.indexOf(g), 1);
          this.game.audio.play('coin');
          this.renderScore();
        }
        continue;
      }
      if (g.cool > 0) continue;
      for (const p of this.players) {
        if (p.data.carry || (p.data.stun as number) > 0) continue;
        const d = Math.hypot(p.character.position.x - g.mesh.position.x, p.character.position.z - g.mesh.position.z);
        if (d < 0.8) {
          g.holder = p;
          p.data.carry = g;
          this.game.audio.play('select');
          break;
        }
      }
    }
  }

  animate(dt: number): void {
    super.animate(dt);
    this.sea.tick(this.t);
    this.bursts.update(dt);
    for (const g of this.gems) {
      g.mesh.rotation.y += dt * 3;
      if (g.mesh.scale.x < 1) g.mesh.scale.setScalar(Math.min(1, g.mesh.scale.x + dt * 3.5));
      if (!g.holder) g.mesh.position.y = 0.45 + Math.sin(this.t * 4 + g.mesh.position.x) * 0.1;
    }
    for (const p of this.players) if (p.data.carry && (p.data.stun as number) <= 0 && p.character.pose === 'idle') p.character.pose = 'jump';
    for (const s of [...this.stowing]) {
      s.t = Math.min(1, s.t + dt / 0.35);
      s.mesh.position.lerpVectors(s.from, s.to, s.t);
      s.mesh.position.y += Math.sin(s.t * Math.PI) * 1.1;
      s.mesh.rotation.y += dt * 9;
      s.mesh.scale.setScalar(1 - s.t * s.t * 0.85);
      if (s.t >= 1) {
        this.scene.remove(s.mesh);
        this.stowing.splice(this.stowing.indexOf(s), 1);
      }
    }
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

export const treasureHaul: MinigameDef = {
  id: 'treasurehaul',
  name: 'Treasure Haul',
  kind: '2v2',
  song: treasureTheme,
  rules: 'Grab gems from the middle of the beach and carry them to your chest. Red gems are worth 3! Shove a carrier with A to make them drop it. Most gems wins!',
  controls: 'Stick: run · A: shove',
  create: () => new TreasureHaul(),
};
