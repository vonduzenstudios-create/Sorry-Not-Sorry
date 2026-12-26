import * as THREE from 'three';
import { giantTheme } from '../audio/songs/minigameThemes';
import { glowSprite } from '../board/decor';
import { cachedModel, Model } from '../render/model';
import { bevelBox, bevelCylinder } from '../render/refine';
import { face, fall, knockOut, moveAnim, scorePanel, stick } from './common';
import { bead, boulder, Bursts, copies, fbm2, firTree, fling, grass, gable, inWind, lamp, landscape, LeafFall, leafTree, motes, noise2, type Placement, ropeGeometry, sag, scatterRing, sceneryClock, setMood, smooth, strut, tint, waterSheet } from './scenery';
import { Minigame, type MinigameDef, type MinigamePlayer } from './types';

const RADIUS = 7.2;
const DRAG = 2.4;
const DASH_COOLDOWN = 1.3;
const DASH_TIME = 0.3;
const BOUNCE = 0.7;
/** Knockback lives in its own vector so the walking speed cap can't erase it. */
const KNOCK_DRAG = 3;
/** Knockback speed (and hit strength) that causes a stagger. */
const STAGGER_AT = 3;

interface Body {
  vel: THREE.Vector3;
  mass: number;
  r: number;
  accel: number;
  max: number;
  dashPower: number;
  dash: number;
  cool: number;
  /** Knockback velocity from hits; decays on its own, never capped by `max`. */
  push: THREE.Vector3;
  /** Most knockback this body can take in one go. */
  maxPush: number;
  /** Stagger time left: steering and charging are weakened. */
  stun: number;
  /** How much a hit staggers this body (the giant shrugs hits off faster). */
  grit: number;
}

const WATER_Y = -9;
const LACQUER = 0x8a1f24;
const BRASS = { metalness: 0.75, roughness: 0.24, glow: 0.05 } as const;

/** One comma-shaped flame of the drum's emblem, flat in XY, curling out from the center. */
function flamePatch(turn: number): THREE.BufferGeometry {
  const pts: THREE.Vector2[] = [];
  const back: THREE.Vector2[] = [];
  const n = 60;
  for (let i = 0; i <= n; i++) {
    const r = 0.36 + (i / n) * 2.5;
    const half = 0.88 * smooth(r, 0.2, 0.9) * Math.sqrt(1 - (i / n) ** 5);
    const mid = turn - r * 0.42;
    pts.push(new THREE.Vector2(Math.cos(mid - half) * r, Math.sin(mid - half) * r));
    back.push(new THREE.Vector2(Math.cos(mid + half) * r, Math.sin(mid + half) * r));
  }
  return new THREE.ShapeGeometry(new THREE.Shape([...pts, ...back.reverse()]));
}

/** The arena: a festival drum the size of a house, hide pulled tight over a lacquered shell. */
function drum(): THREE.Mesh {
  return cachedModel('shove-drum', () => {
    const m = new Model();
    // The skin, painted with three swirling flames in a double ring.
    const skin = new THREE.RingGeometry(0.001, RADIUS + 0.1, 96, 24).rotateX(-Math.PI / 2);
    m.add(skin, 0xe6c591, {
      roughness: 0.55,
      paint: (c, x, _y, z) => {
        const r = Math.hypot(x, z);
        c.multiplyScalar(0.86 + fbm2(x * 0.9 + 3, z * 0.9) * 0.28);
        tint(c, 0xa8743c, smooth(r, 4.8, RADIUS) * 0.5);
        // Worn pale where everyone lands.
        tint(c, 0xf6e2ba, (1 - smooth(r, 0.5, 4.5)) * 0.35);
      },
    });
    // Three flames swirling in a double ring, inlaid so their outlines stay crisp.
    const ink = { roughness: 0.6, paint: (c: THREE.Color, x: number, _y: number, z: number) => void c.multiplyScalar(0.82 + fbm2(x * 1.7, z * 1.7 + 4) * 0.36) };
    const lay = (g: THREE.BufferGeometry, color: number) => m.add(g.rotateX(-Math.PI / 2).translate(0, 0.008, 0), color, ink);
    for (let k = 0; k < 3; k++) lay(flamePatch((k * Math.PI * 2) / 3), 0x8a2024);
    for (const [r, half] of [[3.15, 0.1], [3.45, 0.035], [6.45, 0.11]]) lay(new THREE.RingGeometry(r - half, r + half, 160, 2), 0x8a2024);
    // Dashes between the rings show where the edge is coming.
    for (let k = 0; k < 36; k++) lay(new THREE.RingGeometry(6, 6.1, 5, 1, (k * Math.PI) / 18, Math.PI / 36), 0x2a4a5a);
    // Rolled hoop, brass studs and the barrel.
    m.add(new THREE.TorusGeometry(RADIUS + 0.12, 0.2, 16, 120), 0xd8b078, { at: [0, -0.16, 0], rot: [Math.PI / 2, 0, 0], roughness: 0.5 });
    const side = [[RADIUS - 0.5, -4.6], [RADIUS - 0.1, -4.55], [RADIUS + 0.5, -3.6], [RADIUS + 0.75, -2.4], [RADIUS + 0.6, -1.2], [RADIUS + 0.2, -0.2], [RADIUS, -0.15]].map(([x, y]) => new THREE.Vector2(x, y));
    m.add(new THREE.LatheGeometry(new THREE.SplineCurve(side).getPoints(28), 120), LACQUER, { roughness: 0.16, paint: (c, x, y, z) => {
      const a = Math.atan2(z, x);
      c.multiplyScalar(0.8 + 0.25 * Math.abs(Math.sin(a * 24)) ** 0.3);
      if (Math.abs(y + 2.4) < 0.11) c.setHex(0xe0a93a);
    } });
    m.add(new THREE.TorusGeometry(RADIUS - 0.2, 0.22, 12, 96), 0xd8b078, { at: [0, -4.6, 0], rot: [Math.PI / 2, 0, 0] });
    for (let i = 0; i < 64; i++) {
      const a = (i / 64) * Math.PI * 2;
      m.add(bead(0.12, 2), 0xf0c050, { ...BRASS, at: [Math.cos(a) * (RADIUS + 0.31), -0.14, Math.sin(a) * (RADIUS + 0.31)] });
    }
    // Zig-zag lacing.
    const n = 44;
    for (let i = 0; i < n; i++) {
      const at = (k: number, up: boolean): [number, number, number] => {
        const a = (k / n) * Math.PI * 2;
        const r = up ? RADIUS + 0.36 : RADIUS + 0.86;
        return [Math.cos(a) * r, up ? -0.34 : -2.35, Math.sin(a) * r];
      };
      strut(m, at(i, true), at(i + 0.5, false), 0.055, 0xf0e0bc, { finish: 'fabric' }, 7);
      strut(m, at(i + 0.5, false), at(i + 1, true), 0.055, 0xf0e0bc, { finish: 'fabric' }, 7);
    }
    // Timber cradle.
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + 0.39;
      strut(m, [Math.cos(a) * (RADIUS + 0.9), -3.3, Math.sin(a) * (RADIUS + 0.9)], [Math.cos(a) * (RADIUS + 1.8), -9.6, Math.sin(a) * (RADIUS + 1.8)], 0.32, 0x5f3a22, { finish: 'wood' }, 14);
      m.add(bevelBox(1.5, 0.5, 0.7, 0.08), 0x6f4629, { at: [Math.cos(a) * (RADIUS + 0.7), -3.5, Math.sin(a) * (RADIUS + 0.7)], rot: [0, -a, 0], finish: 'wood' });
    }
    m.add(new THREE.TorusGeometry(RADIUS + 1.25, 0.2, 8, 8), 0x5f3a22, { at: [0, -6.2, 0], rot: [Math.PI / 2, 0, 0.39], finish: 'wood' });
    return m;
  });
}

/** Silk lantern: ribbed, glowing from inside, with a tassel. */
function silkLantern(color: number): THREE.Mesh {
  return cachedModel(`shove-lantern:${color}`, () => {
    const m = new Model();
    m.add(new THREE.SphereGeometry(0.42, 48, 40), color, { scale: [1, 1.15, 1], glow: 0.95, roughness: 0.6, paint: (c, _x, y) => { c.multiplyScalar(0.75 + 0.3 * Math.abs(Math.sin(y * 34))); tint(c, 0xffe9a8, (1 - smooth(Math.abs(y), 0, 0.3)) * 0.45); } });
    for (const s of [-1, 1]) m.add(bevelCylinder(0.19, 0.19, 0.09, 24), 0x2a2030, { at: [0, s * 0.48, 0] });
    m.add(new THREE.TorusGeometry(0.1, 0.02, 8, 20), 0xe0a93a, { ...BRASS, at: [0, 0.6, 0] });
    m.add(bead(0.06, 2), 0xe0a93a, { ...BRASS, at: [0, -0.58, 0] });
    for (let i = 0; i < 7; i++) m.add(new THREE.CapsuleGeometry(0.014, 0.28, 2, 6), color, { at: [Math.cos(i * 0.9) * 0.035, -0.78, Math.sin(i * 0.9) * 0.035] });
    return m;
  });
}

/** Two-tier timber lodge with sweeping eaves, for the hillside. */
function lodge(): THREE.Mesh {
  return cachedModel('shove-lodge', () => {
    const m = new Model();
    m.add(bevelBox(6.4, 1.2, 4.6, 0.1), 0x8a8088, { at: [0, 0, 0], finish: 'stone' });
    for (const [w, d, h, y] of [[5.2, 3.6, 2.2, 0.6], [3.4, 2.4, 1.5, 4.3]]) {
      m.add(new THREE.BoxGeometry(w, h, d), 0xf0dcb8, { at: [0, y + h / 2, 0], finish: 'plaster' });
      const n = Math.round(w / 0.85);
      for (let i = 0; i <= n; i++) for (const s of [-1, 1]) m.add(bevelBox(0.17, h, 0.17, 0.03, 1), 0x5a2f22, { at: [-w / 2 + (w * i) / n, y + h / 2, (s * d) / 2], finish: 'wood' });
      for (const k of [0.12, 0.88]) m.add(bevelBox(w + 0.2, 0.16, d + 0.2, 0.03, 1), 0x5a2f22, { at: [0, y + h * k, 0], finish: 'wood' });
      for (let i = 0; i < n; i++) if (i % 2 === 0) m.add(new THREE.BoxGeometry(w / n - 0.24, h * 0.5, 0.08), 0xffc468, { at: [-w / 2 + (w * (i + 0.5)) / n, y + h * 0.5, d / 2 + 0.03], glow: 0.9 });
      // Curved roof in overlapping courses.
      const steps = 9;
      for (let r = 0; r < steps; r++) {
        const t = r / steps;
        const flare = (1 - t) ** 2.2;
        const rw = (w + 2.2) * (1 - t * 0.55) - 0.2;
        const rd = (d + 2) * (1 - t);
        m.add(bevelBox(rw, 0.2, rd, 0.06, 1), r % 2 ? 0x2f5560 : 0x3a6672, { at: [0, y + h + 0.05 + t * 1.75 - flare * 0.1, 0], finish: 'wood', grain: 'z' });
      }
      m.add(bevelBox((w + 2) * 0.47, 0.22, 0.24, 0.06), 0xe0a93a, { ...BRASS, at: [0, y + h + 1.75, 0] });
    }
    m.add(gable(1.8, 0.7, 0.7), 0x2f5560, { at: [0, 2.6, 2.2], finish: 'wood' });
    return m;
  });
}

/**
 * 1 vs 3 sumo. The solo player is a giant: heavy and hard to move. The other
 * three work together to shove them out of the ring, while the giant tries to
 * sweep them off. A dashes. If the giant's still in at the end, the giant wins.
 */
class GiantShove extends Minigame {
  readonly timeLimit = 25;
  private bodies = new Map<MinigamePlayer, Body>();
  private board!: HTMLDivElement;
  private leaves = new LeafFall(90, [0xd8402a, 0xf08a2a, 0xf6b93a, 0xb82f2a], [15, 12, 12], 0.24);
  private dust = new Bursts(130, 'soft');
  private stars = new Bursts(80, 'glow');
  private splash = new Bursts(90, 'soft');
  private lanterns: { mesh: THREE.Object3D; phase: number }[] = [];

  private get solo(): MinigamePlayer {
    return this.players.find((p) => p.team === 0)!;
  }

  private get runners(): MinigamePlayer[] {
    return this.players.filter((p) => p.team === 1);
  }

  protected setup(): void {
    this.buildGorge();

    const solo = this.solo;
    solo.character.scale.setScalar(1.7);
    solo.character.position.set(0, 0, -1.5);
    solo.character.rotation.y = 0;
    this.bodies.set(solo, { vel: new THREE.Vector3(), mass: 3, r: 0.85, accel: 14, max: 4.8, dashPower: 9.5, dash: 0, cool: 0, push: new THREE.Vector3(), maxPush: 5, stun: 0, grit: 0.5 });
    this.runners.forEach((p, i) => {
      const a = Math.PI / 2 + (i - 1) * 0.8;
      p.character.position.set(Math.cos(a) * 4.5, 0, Math.sin(a) * 4.5);
      p.character.rotation.y = Math.PI;
      this.bodies.set(p, { vel: new THREE.Vector3(), mass: 1, r: 0.45, accel: 17, max: 5.6, dashPower: 8, dash: 0, cool: 0, push: new THREE.Vector3(), maxPush: 15, stun: 0, grit: 1 });
    });
    this.camera.position.set(0, 13.4, 15.4);
    this.camera.lookAt(0, 0, -0.1);
    this.board = scorePanel(this.overlay);
    this.renderScore();
  }

  /** The drum stands in a mountain gorge at the height of autumn. */
  private buildGorge(): void {
    setMood(this.scene, {
      sky: [0x4f8fd0, 0xffd9a8],
      clouds: 1,
      sun: [9, 12, 6],
      sunColor: 0xffdca0,
      sunPower: 3.1,
      fill: [0xc8dcff, 0xd89a60, 0.55],
      fog: [0xf0c8a0, 30, 92],
      reach: 16,
    });
    const height = (x: number, z: number) => {
      // The river runs front to back, bending round the drum.
      const off = Math.abs(x - Math.sin(z * 0.12) * 1.5) + (noise2(x * 0.3, z * 0.3) - 0.5) * 2.5;
      const cliff = smooth(off, 9.2, 13.5) * 7.4 + smooth(off, 14, 34) * 9;
      const back = smooth(-z, 17, 24) * 7.5 + smooth(-z, 26, 50) * 12;
      return WATER_Y - 1.4 + Math.max(cliff, back) + fbm2(x * 0.22, z * 0.22) * 2.2 * smooth(Math.max(off - 9, -z - 16), 0, 6);
    };
    this.scene.add(
      drum(),
      waterSheet({ half: 40, y: WATER_Y, deep: 0x1a6a80, shallow: 0x6fc0b8, shore: (x, z) => 1 - (WATER_Y - height(x, z)) / 1.3, choppy: 1.2 }),
      landscape({
        half: 58,
        height,
        color: 0x7f8a3a,
        finish: 'foliage',
        roughness: 0.95,
        cut: WATER_Y - 1.2,
        segments: 190,
        paint: (c, x, y, z) => {
          const slope = Math.abs(height(x + 0.5, z) - height(x - 0.5, z)) + Math.abs(height(x, z + 0.5) - height(x, z - 0.5));
          tint(c, 0xc0762f, smooth(fbm2(x * 0.32 + 7, z * 0.32), 0.42, 0.62) * 0.85);
          tint(c, 0x7c7078, smooth(slope, 0.8, 1.5));
          tint(c, 0x4f4a48, (1 - smooth(y, WATER_Y, WATER_Y + 0.8)) * 0.8);
        },
      }),
    );
    const maples: Placement[][] = [[], [], []];
    const firs: Placement[] = [];
    for (const [x, z, r] of scatterRing(5, 52, 13.5, 34, (x, z) => z < 7 && (Math.abs(x) > 13.5 || z < -20) && !(Math.abs(x) < 6 && z > -25))) {
      const y = height(x, z);
      if (y < WATER_Y + 1.5) continue;
      if (r() < 0.36) firs.push({ at: [x, y - 0.15, z], scale: 1.1 + r() * 0.8, turn: r() * 6 });
      else maples[Math.floor(r() * 3)].push({ at: [x, y - 0.15, z], scale: 0.85 + r() * 0.6, turn: r() * 6 });
    }
    const pal: [number, number, number][] = [[0x7a1a1e, 0xc4302a, 0xff7a3a], [0x9a4214, 0xe0761e, 0xffc24a], [0x8f6a14, 0xd8a324, 0xffe27a]];
    maples.forEach((list, k) => this.scene.add(copies(leafTree({ kind: k, bark: 0x54392c, leaves: pal[k] }), list)));
    // Only the nearest trees reach the drum with their shadows.
    const near = (p: Placement) => Math.hypot(p.at[0], p.at[2]) < 21;
    const fir = firTree(1, [0x123a34, 0x23604a, 0x6a9f5a]);
    const far = copies(fir, firs.filter((p) => !near(p)));
    far.castShadow = false;
    this.scene.add(copies(fir, firs.filter(near)), far);
    this.scene.add(copies(boulder(4, 0x8a8088, 0x7a8a3a), scatterRing(7, 42, 9.5, 21, (_x, z) => z < 9).map(([x, z, r]) => ({ at: [x, Math.max(height(x, z), WATER_Y - 0.5) - 0.3, z], scale: 0.5 + r() * 1.1, turn: r() * 6 }))));
    this.scene.add(grass(scatterRing(9, 900, 12.5, 24, (x, z) => z < 9 && height(x, z) > WATER_Y + 1).map(([x, z, r]) => ({ at: [x, height(x, z) - 0.04, z], scale: 0.9 + r(), turn: r() * 6 })), 0x8a7a2a, 0xe8c05a));

    const house = lodge();
    house.position.set(0, height(0, -21.5) + 0.2, -21.5);
    this.scene.add(house);

    // Lantern masts on the drum's cradle, strung together with pennants.
    const mast = new Model();
    const tops: [number, number, number][] = [];
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + Math.PI / 6;
      const front = Math.sin(a) > 0.4;
      const h = front ? 1.7 : 4.4;
      const [x, z] = [Math.cos(a) * (RADIUS + 1.5), Math.sin(a) * (RADIUS + 1.5)];
      strut(mast, [x, -4.2, z], [x, h, z], 0.13, LACQUER, { roughness: 0.25 }, 16);
      for (const y of [-0.6, h - 0.3]) mast.add(bevelCylinder(0.18, 0.18, 0.2, 20), 0xe0a93a, { ...BRASS, at: [x, y, z] });
      mast.add(new THREE.SphereGeometry(0.2, 20, 14), 0xe0a93a, { ...BRASS, at: [x, h + 0.12, z] });
      const inX = x * 0.93;
      strut(mast, [x, h - 0.15, z], [x * 1.13, h - 0.15, z * 1.1], 0.06, LACQUER, {}, 10);
      const lan = silkLantern(i % 2 ? 0xf0a01e : 0xe8382a);
      const hang = new THREE.Group();
      lan.position.y = -0.75;
      hang.add(lan, glowSprite(i % 2 ? 0xffb84a : 0xff6a3a, 2.6, 0.35).translateY(-0.75));
      hang.position.set(x * 1.12, h - 0.15, z * 1.09);
      this.lanterns.push({ mesh: hang, phase: i * 1.7 });
      this.scene.add(hang);
      if (!front) {
        tops.push([x, h, z]);
        this.scene.add(lamp(i % 2 ? 0xffb84a : 0xff6a3a, 4, 6, [inX, h - 0.8, z * 0.93]));
      }
    }
    tops.sort((a, b) => a[0] - b[0]);
    const flagColors = [0xe8382a, 0xf6b93a, 0xfaf0dc, 0x2f7f8f];
    const bunting = new Model();
    for (let i = 1; i < tops.length; i++) {
      const line = sag(tops[i - 1], tops[i], 0.7, 16);
      mast.add(ropeGeometry(line, 0.03, 40), 0xf0e0bc, { finish: 'fabric' });
      line.slice(1, -1).forEach((p, k) => {
        const tri = new THREE.Shape([new THREE.Vector2(-0.18, 0), new THREE.Vector2(0.18, 0), new THREE.Vector2(0, -0.48)]);
        bunting.add(new THREE.ExtrudeGeometry(tri, { depth: 0.015, bevelEnabled: false }), flagColors[k % 4], { at: [p[0], p[1], p[2]], finish: 'fabric' });
      });
    }
    this.scene.add(mast.mesh(), inWind(bunting.mesh(), 0.006));
    this.scene.add(this.leaves.mesh, this.dust.mesh, this.stars.mesh, this.splash.mesh, motes({ count: 80, color: 0xffe6b0, size: 0.06, box: [13, 4, 10], at: [0, 3, -2], drift: [0.3, 0.05, 0.1], glow: 1.2, blink: 0.5 }));
  }

  private renderScore(): void {
    this.board.textContent = `In the ring: ${this.runners.filter((r) => r.alive).length} vs ${this.solo.alive ? 'the Giant' : '—'}`;
  }

  private cpuGiant(): { dir: THREE.Vector3; dash: boolean } {
    const pos = this.solo.character.position;
    const r = Math.hypot(pos.x, pos.z);
    if (r > RADIUS - 2) return { dir: new THREE.Vector3(-pos.x, 0, -pos.z).normalize(), dash: false };
    let target: MinigamePlayer | null = null;
    let best = Infinity;
    for (const o of this.runners) {
      if (!o.alive) continue;
      // Prefer runners near the edge: easier to finish off.
      const op = o.character.position;
      const s = op.distanceTo(pos) - Math.hypot(op.x, op.z) * 0.4;
      if (s < best) {
        best = s;
        target = o;
      }
    }
    if (!target) return { dir: new THREE.Vector3(), dash: false };
    const dir = target.character.position.clone().sub(pos).setY(0);
    const d = dir.length();
    return { dir: dir.normalize(), dash: d < 2.4 };
  }

  /** Runners circle around behind the giant (away from the edge it's closest to) and shove outward. */
  private cpuRunner(p: MinigamePlayer): { dir: THREE.Vector3; dash: boolean } {
    const pos = p.character.position;
    const r = Math.hypot(pos.x, pos.z);
    if (r > RADIUS - 1.5) return { dir: new THREE.Vector3(-pos.x, 0, -pos.z).normalize(), dash: false };
    const g = this.solo.character.position;
    const gr = Math.hypot(g.x, g.z);
    const out = gr > 0.6 ? new THREE.Vector3(g.x, 0, g.z).divideScalar(gr) : new THREE.Vector3(Math.cos(p.seat * 2.1), 0, Math.sin(p.seat * 2.1));
    // Fan the three out a little so they don't stack.
    const spread = (this.runners.indexOf(p) - 1) * 0.6;
    const behind = out.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), spread).multiplyScalar(-2.1).add(g).setY(0);
    const toSpot = behind.clone().sub(pos);
    const toGiant = g.clone().sub(pos).setY(0);
    const dist = toGiant.length();
    // Each runner waits its own beat before charging, so they don't hit as one.
    p.data.wait = Math.max(0, ((p.data.wait as number | undefined) ?? 0) - 1 / 60);
    if (toSpot.length() < 1.1 && dist < 2.8 && (p.data.wait as number) <= 0) {
      p.data.wait = this.game.rng.next() * 0.15;
      return { dir: toGiant.normalize(), dash: true };
    }
    const dir = toSpot.normalize();
    // Too close and on the wrong side: skirt around the giant.
    if (dist < 2) {
      const tangent = new THREE.Vector3(-toGiant.z, 0, toGiant.x).normalize();
      if (tangent.dot(toSpot) < 0) tangent.negate();
      dir.add(tangent.multiplyScalar(1.5)).addScaledVector(toGiant.normalize(), -0.8).normalize();
    }
    return { dir: dir.multiplyScalar(0.95), dash: false };
  }

  play(dt: number): void {
    for (const p of this.alive) {
      const b = this.bodies.get(p)!;
      const c = p.character;
      b.cool = Math.max(0, b.cool - dt);
      b.dash = Math.max(0, b.dash - dt);
      if (b.stun > 0) {
        b.stun = Math.max(0, b.stun - dt);
        if (b.stun === 0) c.setExpression('neutral');
      }
      let dir: THREE.Vector3;
      let dash: boolean;
      if (p.controller) {
        dir = stick(p);
        dash = p.controller.pressed('a');
      } else ({ dir, dash } = p === this.solo ? this.cpuGiant() : this.cpuRunner(p));
      if (dash && b.cool <= 0 && b.stun <= 0) {
        const d = dir.lengthSq() > 0.01 ? dir.clone().normalize() : new THREE.Vector3(Math.sin(c.rotation.y), 0, Math.cos(c.rotation.y));
        b.vel.addScaledVector(d, b.dashPower);
        b.dash = DASH_TIME;
        b.cool = DASH_COOLDOWN;
        this.game.audio.play('jump');
        this.dust.emit([c.position.x, 0.12, c.position.z], { count: p === this.solo ? 14 : 7, color: [0xf0dcb0, 0xd8b880], size: p === this.solo ? 0.8 : 0.45, speed: 2.5, lift: 0.8, gravity: 0, life: 0.5 });
      }
      b.vel.addScaledVector(dir, b.accel * dt * (b.stun > 0 ? 0.3 : 1));
      b.vel.multiplyScalar(Math.exp(-DRAG * dt));
      // Ease back down to walking speed after a charge rather than stopping dead.
      const cap = b.dash > 0 ? b.max + b.dashPower : b.max;
      const speed = b.vel.length();
      if (speed > cap) b.vel.setLength(Math.max(cap, speed - 30 * dt));
      b.push.multiplyScalar(Math.exp(-KNOCK_DRAG * dt));
    }

    // Mass-weighted bumps; dashing hits land harder.
    const live = this.alive;
    for (let i = 0; i < live.length; i++) {
      for (let j = i + 1; j < live.length; j++) {
        const pa = live[i];
        const pb = live[j];
        const a = this.bodies.get(pa)!;
        const b = this.bodies.get(pb)!;
        const n = pb.character.position.clone().sub(pa.character.position).setY(0);
        const d = n.length();
        const min = a.r + b.r;
        if (d === 0 || d > min) continue;
        n.divideScalar(d);
        const overlap = min - d;
        const wa = b.mass / (a.mass + b.mass);
        pa.character.position.addScaledVector(n, -overlap * wa);
        pb.character.position.addScaledVector(n, overlap * (1 - wa));
        const rel = a.vel.clone().add(a.push).sub(b.vel).sub(b.push).dot(n);
        if (rel <= 0) continue;
        const punch = a.dash > 0 || b.dash > 0 ? 1.6 : 1;
        const jImp = ((1 + BOUNCE) * rel * punch) / (1 / a.mass + 1 / b.mass);
        // Each side's walking velocity into the other stops; the hit goes into knockback.
        this.absorb(a, n, true);
        this.absorb(b, n, false);
        this.knock(pa, a, n.clone().negate(), jImp / a.mass);
        this.knock(pb, b, n, jImp / b.mass);
        if (punch > 1) {
          this.game.audio.play('pop');
          const mid = pa.character.position.clone().addScaledVector(n, a.r).setY(0.9);
          this.stars.emit(mid, { count: 14, color: [0xffe08a, 0xffffff, 0xff8a4a], size: 0.15, speed: 5, lift: 5, life: 0.5 });
          this.dust.emit(mid.setY(0.12), { count: 9, color: [0xf0dcb0, 0xd8b880], size: 0.55, speed: 3, lift: 0.8, gravity: 0, life: 0.5 });
        }
      }
    }

    for (const p of this.players) {
      const c = p.character;
      if (!p.alive) continue;
      const b = this.bodies.get(p)!;
      c.position.addScaledVector(b.vel, dt).addScaledVector(b.push, dt);
      face(p, b.vel, dt);
      moveAnim(p, b.vel.length() / b.max);
      if (Math.hypot(c.position.x, c.position.z) > RADIUS + 0.1) {
        const away = b.vel.clone().add(b.push).multiplyScalar(0.6);
        knockOut(p, away);
        fling(p, c.position.clone().setY(0).normalize().multiplyScalar(2).add(away), RADIUS + 3.4, 8);
        this.game.audio.play(p === this.solo ? 'boom' : 'back');
        this.renderScore();
      }
    }

    if (!this.solo.alive) this.finish(this.runners);
    else if (this.runners.every((r) => !r.alive)) this.finish([this.solo]);
  }

  /** Removes the part of a body's walking velocity heading into the contact. */
  private absorb(b: Body, n: THREE.Vector3, towardN: boolean): void {
    const into = b.vel.dot(n) * (towardN ? 1 : -1);
    if (into > 0) b.vel.addScaledVector(n, towardN ? -into : into);
  }

  private knock(p: MinigamePlayer, b: Body, dir: THREE.Vector3, amount: number): void {
    b.push.addScaledVector(dir, amount);
    if (b.push.length() > b.maxPush) b.push.setLength(b.maxPush);
    if (amount > STAGGER_AT) {
      b.stun = Math.max(b.stun, Math.min(0.45, 0.12 + amount * 0.03) * b.grit);
      p.character.setExpression('surprised');
    }
  }

  animate(dt: number): void {
    super.animate(dt);
    sceneryClock.value = this.t;
    this.leaves.update(this.t);
    this.dust.update(dt);
    this.stars.update(dt);
    this.splash.update(dt);
    for (const l of this.lanterns) l.mesh.rotation.set(Math.sin(this.t * 1.3 + l.phase) * 0.07, 0, Math.cos(this.t * 1.1 + l.phase) * 0.09);
    for (const p of this.players) {
      if (p.alive) continue;
      const pos = p.character.position;
      const was = pos.y;
      fall(p, dt);
      if (was > WATER_Y && pos.y <= WATER_Y) this.splash.emit(pos, { count: p === this.solo ? 60 : 30, color: [0xe8fbff, 0x9fdce0], size: p === this.solo ? 1 : 0.6, speed: 4, lift: 13, gravity: 14, life: 1, spread: 0.6 });
    }
  }

  timeout(): number[] {
    return this.solo.alive ? [this.solo.seat] : this.runners.map((r) => r.seat);
  }
}

export const giantShove: MinigameDef = {
  id: 'giantshove',
  name: 'Giant Shove',
  kind: '1v3',
  song: giantTheme,
  rules: 'One player is a heavy giant! The other three team up to shove them out of the ring. The giant wins by knocking everyone out or lasting until time runs out.',
  controls: 'Stick: move · A: charge',
  create: () => new GiantShove(),
};
