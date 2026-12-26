import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { fuseTheme } from '../audio/songs/fuseStompThemes';
import { glowSprite } from '../board/decor';
import { cachedModel, Model, modelMesh } from '../render/model';
import { bevelBox } from '../render/refine';
import { keep } from '../render/release';
import { face, fall, knockOut, moveAnim, ring, separate, stick } from './common';
import { blast, boulder, Bursts, copies, fbm2, flame, lamp, landscape, lavaFall, lavaSheet, motes, noise2, type Placement, scatterRing, sceneryClock, setBlast, setMood, smooth, tint } from './scenery';
import { Minigame, type MinigameDef, type MinigamePlayer } from './types';

const TILE = 1.2;
const RADIUS = 7.4;
const SPEED = 4.6;
const GRAVITY = 24;
const COOLDOWN = 1.1;
const FUSE = 1.7;
const THROW_SPEED = 8;
const THROW_VY = 7;
const BLAST = 2.6;
/** Tiles within this of a blast take a hit; two hits and they crumble. */
const CRACK = 1.3;
const SHRINK_AT = 16;
const SHRINK_EVERY = 3;
const MIN_RING = 2.4;

interface Tile {
  mesh: THREE.Mesh;
  x: number;
  z: number;
  hp: number;
  /** Seconds left shaking before it drops; -1 when solid. */
  crumble: number;
  gone: boolean;
  vy: number;
}

interface Bomb {
  group: THREE.Group;
  marker: THREE.Mesh;
  vel: THREE.Vector3;
  fuse: number;
  landed: boolean;
}

interface Blast {
  mesh: THREE.Mesh;
  t: number;
}

const LAVA_Y = -7.5;
const STONES = [0x6f5a62, 0x9c7a62];

/** Arena stone with a ragged underside. Cracked ones glow from within. */
function forgeTile(kind: number, shape: number, cracked: boolean): THREE.BufferGeometry {
  const w = TILE * 0.95;
  return cachedModel(`forge-tile:${kind}:${shape}:${cracked}`, () => {
    const m = new Model();
    const wear = (c: THREE.Color, x: number, _y: number, z: number) => {
      c.multiplyScalar(0.82 + fbm2(x * 2.4 + shape * 7, z * 2.4 + kind * 3) * 0.36);
      // Bevelled inner panel, chiselled line around it.
      const e = Math.max(Math.abs(x), Math.abs(z));
      c.multiplyScalar(1 - 0.45 * (1 - smooth(Math.abs(e - w * 0.37), 0.012, 0.04)));
      if (!cracked) return;
      const v = Math.abs(noise2(x * 3.1 + shape * 5 + 20, z * 3.1 + 7) - 0.5);
      tint(c, 0x2a1216, 1 - smooth(v, 0.02, 0.1));
    };
    const top = new THREE.BoxGeometry(w, 0.3, w, cracked ? 34 : 24, 1, cracked ? 34 : 24);
    m.add(top, STONES[kind], { at: [0, 0.1, 0], finish: 'stone', paint: wear });
    if (cracked) {
      // Molten seams just proud of the stone.
      const vein: number[] = [];
      const n = 44;
      const at = (i: number) => (i / n - 0.5) * w * 0.98;
      for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
        if (Math.abs(noise2(at(i) * 3.1 + shape * 5 + 20, at(j) * 3.1 + 7) - 0.5) > 0.026) continue;
        const [x0, x1, z0, z1] = [at(i), at(i + 1), at(j), at(j + 1)];
        vein.push(x0, 0.253, z0, x0, 0.253, z1, x1, 0.253, z0, x1, 0.253, z0, x0, 0.253, z1, x1, 0.253, z1);
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(vein), 3));
      g.computeVertexNormals();
      m.add(g, 0xff7a1f, { glow: 2.6 });
    }
    m.add(bevelBox(w, 0.24, w, 0.05), 0x4a3a44, { at: [0, -0.1, 0], finish: 'stone' });
    const under = new THREE.BoxGeometry(w * 0.94, 0.9, w * 0.94, 3, 3, 3);
    const p = under.getAttribute('position');
    for (let i = 0; i < p.count; i++) {
      const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)];
      const d = 0.45 - y;
      const k = 1 - d * 0.62;
      p.setXYZ(i, x * k + Math.sin(x * 9 + shape + y * 4) * 0.07 * d, y - (y < -0.4 ? noise2(x * 3 + shape * 9, z * 3) * 0.5 : 0), z * k + Math.sin(z * 8 - shape + y * 5) * 0.07 * d);
    }
    const jag = under.toNonIndexed();
    jag.computeVertexNormals();
    m.add(jag, 0x3f2f3a, { at: [0, -0.62, 0], finish: 'stone' });
    return m;
  }).geometry;
}

/** Powder pot: a glazed clay jar in its owner's color, corked, with a lit fuse. */
function makeBomb(color: number): THREE.Group {
  const g = new THREE.Group();
  const pot = cachedModel(`forge-pot:${color}`, () => {
    const m = new Model();
    const pts = [[0, -0.32], [0.17, -0.32], [0.2, -0.28], [0.31, -0.13], [0.35, 0.03], [0.31, 0.18], [0.19, 0.27], [0.15, 0.31], [0.21, 0.36], [0.2, 0.4], [0.13, 0.4], [0.12, 0.34], [0, 0.34]].map(([x, y]) => new THREE.Vector2(x, y));
    const clay = 0x6a3a2a;
    m.add(new THREE.LatheGeometry(new THREE.SplineCurve(pts).getPoints(40), 40), color, {
      roughness: 0.16,
      // Glaze runs down over bare clay in drips.
      paint: (c, x, y, z) => {
        const drip = -0.12 - 0.09 * Math.max(0, Math.sin(Math.atan2(z, x) * 7)) ** 2;
        if (y < drip) c.setHex(clay);
        else if (Math.abs(y - 0.13) < 0.022) c.setHex(0xfff0cc);
      },
    });
    for (const s of [-1, 1]) m.add(new THREE.TorusGeometry(0.09, 0.03, 10, 20), clay, { at: [s * 0.3, 0.2, 0], rot: [0, 0, 0.3 * s] });
    m.add(new THREE.CylinderGeometry(0.13, 0.11, 0.14, 20), 0xd2a468, { at: [0, 0.42, 0], finish: 'plaster' });
    m.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[0, 0.46, 0], [0.02, 0.56, 0], [0.1, 0.62, 0.02], [0.12, 0.7, 0]].map((p) => new THREE.Vector3(...p))), 12, 0.022, 7), 0xe8d8b0, { finish: 'fabric' });
    return m;
  });
  const spark = new THREE.Group();
  spark.add(new THREE.Mesh(sparkGeo, sparkMat), glowSprite(0xff9a30, 0.55, 0.9));
  spark.position.set(0.12, 0.72, 0);
  spark.name = 'spark';
  g.add(pot, spark);
  return g;
}
const sparkGeo = keep(new THREE.OctahedronGeometry(0.07, 0));
const sparkMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(4, 2.6, 1) });

/** Six-sided basalt columns, 1 tall and 1 across. */
function basalt(): THREE.Mesh {
  return cachedModel('forge-basalt', () => new Model().add(bevelHex(), 0x4a3d4c, { finish: 'stone', paint: (c, _x, y) => { tint(c, 0x8a5a4a, smooth(y, 0.46, 0.5) * 0.35); tint(c, 0xd8401a, (1 - smooth(y, -0.5, -0.28)) * 0.55); } }));
}

/** Dashed warning ring as wide as a blast. */
const warnGeo = keep((() => {
  const parts: THREE.BufferGeometry[] = [new THREE.RingGeometry(BLAST * 0.95, BLAST, 64)];
  for (let i = 0; i < 16; i++) parts.push(new THREE.RingGeometry(BLAST * 0.8, BLAST * 0.9, 6, 1, (i / 16) * Math.PI * 2, 0.24));
  return mergeGeometries(parts);
})());

function bevelHex(): THREE.BufferGeometry {
  const pts = [[0, 0.5], [0.42, 0.5], [0.47, 0.485], [0.5, 0.46], [0.5, -0.28], [0.5, -0.5], [0, -0.5]].reverse().map(([x, y]) => new THREE.Vector2(x, y));
  const g = new THREE.LatheGeometry(pts, 6).toNonIndexed();
  g.computeVertexNormals();
  return g;
}

/** Heavy chain between two points. */
function chain(a: [number, number, number], b: [number, number, number]): THREE.Mesh {
  const m = new Model();
  const [p, q] = [new THREE.Vector3(...a), new THREE.Vector3(...b)];
  const n = Math.round(p.distanceTo(q) / 0.24);
  const aim = Math.atan2(q.x - p.x, q.z - p.z);
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const at = p.clone().lerp(q, t);
    m.add(new THREE.TorusGeometry(0.13, 0.04, 8, 16), 0x544c60, { at: [at.x, at.y - Math.sin(t * Math.PI) * 0.35, at.z], rot: [0, aim + Math.PI / 2, i % 2 ? Math.PI / 2 : 0], scale: [1.35, 1, 1], finish: 'metal' });
  }
  return m.mesh();
}

/** Iron fire basket on a claw stand. */
function brazier(): THREE.Mesh {
  return cachedModel('forge-brazier', () => {
    const m = new Model();
    const iron = 0x3a3444;
    for (let i = 0; i < 3; i++) {
      const a = i * 2.094;
      m.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[0.62, 0, 0], [0.4, 0.12, 0], [0.12, 0.8, 0], [0.42, 1.3, 0], [0.6, 1.75, 0]].map(([r, y]) => new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r))), 24, 0.055, 9), iron, { finish: 'metal' });
    }
    m.add(new THREE.SphereGeometry(0.55, 32, 16, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), iron, { at: [0, 1.62, 0], finish: 'metal' });
    for (const y of [1.62, 1.8]) m.add(new THREE.TorusGeometry(0.56, 0.05, 10, 36), 0xb87a3a, { at: [0, y, 0], rot: [Math.PI / 2, 0, 0], metalness: 0.75, roughness: 0.3 });
    for (let i = 0; i < 12; i++) m.add(new THREE.DodecahedronGeometry(0.15), i % 3 ? 0xff6a1a : 0x2a1a1c, { at: [Math.cos(i * 2.4) * 0.12 * Math.sqrt(i), 1.62 + (i % 2) * 0.08, Math.sin(i * 2.4) * 0.12 * Math.sqrt(i)], glow: i % 3 ? 1.7 : 0 });
    return m;
  });
}

/**
 * Everyone carries an endless supply of bombs. Lob them at your rivals: blasts
 * knock players flying and crack the tiles, and the arena crumbles from the
 * edge in. Last one standing wins.
 */
class FuseFrenzy extends Minigame {
  private lastStanding: MinigamePlayer[] = [];
  readonly timeLimit = 50;
  private tiles: Tile[] = [];
  private grid = new Map<string, Tile>();
  private bombs: Bomb[] = [];
  private blasts: Blast[] = [];
  private sparks = new Bursts(260, 'glow');
  private rubble = new Bursts(160, 'chip');
  private smoke = new Bursts(110, 'soft');
  private flash!: THREE.PointLight;
  private held = new Map<MinigamePlayer, THREE.Group>();
  private clock = 0;
  private ringR = RADIUS;
  private nextShrink = SHRINK_AT;

  protected setup(): void {
    this.buildCrater();
    const n = Math.ceil(RADIUS / TILE);
    for (let i = -n; i <= n; i++) {
      for (let j = -n; j <= n; j++) {
        const x = i * TILE;
        const z = j * TILE;
        if (Math.hypot(x, z) > RADIUS) continue;
        const [kind, shape] = [Math.abs(i + j) % 2, Math.abs(i * 5 + j * 3) % 3];
        const mesh = modelMesh(forgeTile(kind, shape, false));
        mesh.userData.cracked = [kind, shape];
        mesh.position.set(x, -0.25, z);
        this.scene.add(mesh);
        const tile: Tile = { mesh, x, z, hp: 2, crumble: -1, gone: false, vy: 0 };
        this.tiles.push(tile);
        this.grid.set(`${i},${j}`, tile);
      }
    }

    ring(this.players, 4.2);
    for (const p of this.players) {
      p.data.vel = new THREE.Vector3();
      p.data.vy = 0;
      p.data.cd = 0.6;
      p.data.stun = 0;
      p.data.aim = 0;
      // CPU personality, rolled fresh each game so no seat has an edge.
      const rng = this.game.rng;
      p.data.range = rng.range(4.2, 5.4);
      p.data.orbit = rng.range(0.2, 0.45) * (rng.next() < 0.5 ? -1 : 1);
      p.data.react = rng.range(0.3, 0.7);
      p.data.patience = rng.int(5, 16);
      const bomb = makeBomb(p.character.def.colors.accent);
      this.scene.add(bomb);
      this.held.set(p, bomb);
    }
    this.camera.position.set(0, 15.8, 14.6);
    this.camera.lookAt(0, 0, 0.4);
  }

  /** The heart of a volcano: the arena hangs over a lake of lava inside the crater. */
  private buildCrater(): void {
    setMood(this.scene, {
      sky: [0x1a1030, 0x7a2a2a],
      clouds: 0.5,
      sun: [-7, 13, 6],
      sunColor: 0xffd0a8,
      sunPower: 2.7,
      fill: [0x9a8ad8, 0xff6a30, 0.75],
      fog: [0x4a1a26, 26, 80],
      reach: 15,
    });
    const height = (x: number, z: number) => {
      const r = Math.hypot(x, z * 1.12) + (noise2(x * 0.22 + 4, z * 0.22) - 0.5) * 7;
      const terrace = smooth(r, 15.5, 17.5) * 4.2 + smooth(r, 21, 23.5) * 5 + smooth(r, 28, 44) * 13;
      return LAVA_Y - 0.9 + terrace + (fbm2(x * 0.5, z * 0.5) - 0.5) * 1.5 * smooth(r, 13, 17);
    };
    this.scene.add(
      lavaSheet(46, LAVA_Y),
      landscape({
        half: 52,
        height,
        color: 0x3a2a36,
        finish: 'stone',
        cut: LAVA_Y - 0.4,
        paint: (c, x, y, z) => {
          tint(c, 0x6a4048, fbm2(x * 0.3, z * 0.3) * smooth(y, LAVA_Y + 1, 2) * 0.9);
          tint(c, 0xe0481a, (1 - smooth(y, LAVA_Y - 0.1, LAVA_Y + 0.9)) * 0.9);
          c.multiplyScalar(0.9 + Math.sin(y * 3.2) * 0.12);
        },
      }),
    );
    // The spire holding up the middle of the arena, and columns ringing the shore.
    const cols: Placement[] = [];
    for (const [x, z, r] of scatterRing(2, 60, 0, 2.5)) {
      const d = Math.hypot(x, z);
      const top = -1.35 - d * d * 0.38 - r() * 0.6;
      cols.push({ at: [x, (top + LAVA_Y - 1) / 2, z], scale: [0.95, top - LAVA_Y + 1, 0.95] });
    }
    for (const [x, z, r] of scatterRing(6, 150, 12.4, 22, (x, z) => z < 9 || Math.abs(x) > 9)) {
      const clump = noise2(x * 0.42 + 30, z * 0.42);
      if (clump < 0.47) continue;
      const h = 1.2 + (clump - 0.45) * 12 + r() * 1.3;
      const s = 1 + r() * 0.5;
      cols.push({ at: [x, Math.max(LAVA_Y, height(x, z)) - 0.8 + h / 2, z], scale: [s, h, s], turn: 0.1 });
    }
    this.scene.add(copies(basalt(), cols));
    const rocks = scatterRing(8, 46, 9.4, 17, (x, z) => z < 10 || Math.abs(x) > 8).map(([x, z, r]): Placement => ({ at: [x, LAVA_Y - 0.25, z], scale: 0.5 + r() * 1.1, turn: r() * 6 }));
    this.scene.add(copies(boulder(3, 0x3a2c36), rocks));

    // Lava pouring in from the rim.
    for (const [x, z, w] of [[-10.5, -15, 3], [9.2, -16, 3.6], [-18.2, -3, 2.8], [18.8, -2, 3]]) {
      const f = lavaFall(w, 14);
      f.position.set(x, 6, z);
      f.rotation.y = Math.atan2(-x, -z);
      this.scene.add(f, lamp(0xff6a20, 26, 15, [x * 0.86, -4.5, z * 0.86]));
    }
    // Four pylons: fire baskets on column tops, chained to the arena.
    const stands: Placement[] = [];
    for (const [x, z] of [[-9.7, -6.6], [9.7, -6.6], [-10.6, 4.6], [10.6, 4.6]]) {
      for (const [dx, dz, h] of [[0, 0, 0], [0.86, 0.5, -0.5], [-0.86, 0.5, -0.9], [0, -1, -0.7], [0.86, -0.5, -1.3], [-0.86, -0.5, -0.4], [0, 1, -1.1]]) {
        const top = -1.1 + h;
        stands.push({ at: [x + dx, (top + LAVA_Y - 1) / 2, z + dz], scale: [1, top - LAVA_Y + 1, 1], turn: Math.PI / 6 });
      }
      const fire = flame(1.7);
      fire.position.set(x, 0.45, z);
      this.scene.add(fire, lamp(0xff8a3a, 12, 9, [x * 0.93, 1.6, z * 0.93]), chain([x * 0.93, -0.95, z * 0.93], [x * 0.7, -0.6, z * 0.7]));
    }
    this.scene.add(copies(basalt(), stands), copies(brazier(), [[-9.7, -6.6], [9.7, -6.6], [-10.6, 4.6], [10.6, 4.6]].map(([x, z]): Placement => ({ at: [x, -1.15, z] }))));
    this.scene.add(lamp(0xff5a1a, 40, 16, [0, -4.4, 5]), lamp(0xff5a1a, 40, 16, [0, -4.4, -6]));
    this.flash = lamp(0xffb060, 0, 12, [0, 2, 0]);
    this.scene.add(
      this.flash,
      motes({ count: 260, color: 0xff7a2a, size: 0.09, box: [16, 8, 13], at: [0, 1, -2], drift: [0.3, 1.1, 0.1], glow: 3, blink: 0.5 }),
      this.sparks.mesh, this.rubble.mesh, this.smoke.mesh,
    );
  }

  private tileAt(x: number, z: number): Tile | undefined {
    const t = this.grid.get(`${Math.round(x / TILE)},${Math.round(z / TILE)}`);
    return t && !t.gone ? t : undefined;
  }

  private startCrumble(t: Tile, delay: number): void {
    if (t.crumble < 0 && !t.gone) t.crumble = delay;
  }

  private throwBomb(p: MinigamePlayer): void {
    const r = p.character.rotation.y;
    const dir = new THREE.Vector3(Math.sin(r), 0, Math.cos(r));
    const group = makeBomb(p.character.def.colors.accent);
    group.position.copy(p.character.position).add(dir.clone().multiplyScalar(0.5)).setY(p.character.position.y + 1.9);
    // Where it will come down, shown as a warning ring.
    const flight = (THROW_VY + Math.sqrt(THROW_VY * THROW_VY + 2 * GRAVITY * (group.position.y - 0.3))) / GRAVITY;
    const marker = new THREE.Mesh(
      warnGeo,
      new THREE.MeshBasicMaterial({ color: new THREE.Color(0xff4030).multiplyScalar(1.6), transparent: true, opacity: 0.35, depthWrite: false }),
    );
    marker.rotation.x = -Math.PI / 2;
    marker.position.copy(group.position).addScaledVector(dir, THROW_SPEED * flight).setY(0.03);
    this.scene.add(group, marker);
    this.bombs.push({ group, marker, vel: dir.multiplyScalar(THROW_SPEED).setY(THROW_VY), fuse: FUSE, landed: false });
    p.data.cd = COOLDOWN;
    p.data.patience = this.game.rng.int(5, 16);
    this.game.audio.note('pluck', 'G4', 0.08, 0.25);
  }

  private explode(b: Bomb): void {
    this.scene.remove(b.group, b.marker);
    const at = b.group.position.clone().setY(0);
    const mesh = blast(BLAST);
    this.sparks.emit([at.x, 0.4, at.z], { count: 44, color: [0xffd060, 0xff7a2a, 0xff4a2a], size: 0.17, speed: 9, lift: 9, life: 0.8 });
    this.rubble.emit([at.x, 0.2, at.z], { count: 20, color: STONES, size: 0.26, speed: 5, lift: 9, spread: 0.9, life: 0.9 });
    this.smoke.emit([at.x, 0.6, at.z], { count: 16, color: [0x5a4650, 0x3a2c38], size: 1.5, speed: 3, lift: 3, gravity: -2, spread: 1, life: 1.1 });
    this.flash.position.set(at.x, 1.8, at.z);
    this.flash.intensity = 60;
    mesh.position.copy(at);
    this.scene.add(mesh);
    this.blasts.push({ mesh, t: 0 });
    this.game.audio.play('boom');
    for (const p of this.alive) {
      const d = p.character.position.clone().setY(0).sub(at);
      const len = d.length();
      if (len > BLAST) continue;
      if (len < 0.05) d.set(this.game.rng.range(-1, 1), 0, this.game.rng.range(-1, 1));
      d.setY(0).normalize();
      (p.data.vel as THREE.Vector3).addScaledVector(d, 5 + 11 * (1 - len / BLAST));
      p.data.vy = 5.5;
      p.data.stun = 0.55;
      p.character.pose = 'jump';
      p.character.setExpression('surprised');
    }
    for (const t of this.tiles) {
      if (t.gone || Math.hypot(t.x - at.x, t.z - at.z) > CRACK) continue;
      t.hp--;
      if (t.hp <= 0) this.startCrumble(t, 0.6);
      else {
        const [kind, shape] = t.mesh.userData.cracked as [number, number];
        t.mesh.geometry = forgeTile(kind, shape, true);
      }
    }
  }

  /** Is there floor a little way along this direction? */
  private safe(pos: THREE.Vector3, dir: THREE.Vector3, ahead: number): boolean {
    const t = this.tileAt(pos.x + dir.x * ahead, pos.z + dir.z * ahead);
    return !!t && t.crumble < 0;
  }

  /** CPUs keep throwing range on the nearest rival, dodge warning rings and stay off crumbling floor. */
  private cpu(p: MinigamePlayer): { move: THREE.Vector3; aim: THREE.Vector3 | null; fire: boolean } {
    const pos = p.character.position;
    const rivals = this.alive.filter((o) => o !== p);
    let target: MinigamePlayer | null = null;
    let best = Infinity;
    for (const o of rivals) {
      const d = o.character.position.distanceTo(pos);
      if (d < best) {
        best = d;
        target = o;
      }
    }
    const want = new THREE.Vector3();
    let aim: THREE.Vector3 | null = null;
    if (target) {
      const to = target.character.position.clone().sub(pos).setY(0);
      aim = to.clone().normalize();
      const range = p.data.range as number;
      want.addScaledVector(aim, THREE.MathUtils.clamp((best - range) * 0.6, -1, 1));
      // Circle a little so fights don't freeze in place.
      want.add(new THREE.Vector3(-aim.z, 0, aim.x).multiplyScalar(p.data.orbit as number));
    }
    const react = p.data.react as number;
    for (const b of this.bombs) {
      const d = pos.clone().sub(b.marker.position).setY(0);
      const len = d.length();
      if (len < BLAST + 0.6 && b.fuse < FUSE - react) want.addScaledVector(d.normalize(), (BLAST + 0.6 - len) * 1.6);
    }
    // Drift back toward the middle when near the edge of what's left.
    const home = new THREE.Vector3(-pos.x, 0, -pos.z);
    if (home.length() > this.ringR - 2.2) want.addScaledVector(home.normalize(), 1);
    let move = want.lengthSq() > 1 ? want.normalize() : want;
    if (move.lengthSq() > 0.01 && !this.safe(pos, move.clone().normalize(), 0.9)) {
      // Try nearby headings and take the first that has floor.
      const base = Math.atan2(move.x, move.z);
      move = new THREE.Vector3();
      for (const off of [0.5, -0.5, 1.1, -1.1, 1.7, -1.7, Math.PI]) {
        const d = new THREE.Vector3(Math.sin(base + off), 0, Math.cos(base + off));
        if (this.safe(pos, d, 0.9)) {
          move = d.multiplyScalar(0.8);
          break;
        }
      }
    }
    let fire = false;
    if (aim && (p.data.cd as number) <= 0 && best > 2.6 && best < 6.8) {
      const r = p.character.rotation.y;
      const facing = Math.atan2(aim.x, aim.z);
      const off = Math.abs(Math.atan2(Math.sin(facing - r), Math.cos(facing - r)));
      p.data.aim = off < 0.3 ? (p.data.aim as number) + 1 : 0;
      fire = (p.data.aim as number) > (p.data.patience as number);
    }
    return { move, aim, fire };
  }

  play(dt: number): void {
    // Whoever was still in at the top of the frame: if they all go down together, they share the win.
    this.lastStanding = this.alive;
    this.clock += dt;
    if (this.clock >= this.nextShrink && this.ringR > MIN_RING) {
      this.nextShrink += SHRINK_EVERY;
      this.ringR -= TILE;
      for (const t of this.tiles) if (Math.hypot(t.x, t.z) > this.ringR) this.startCrumble(t, 1.2);
    }

    for (const t of this.tiles) {
      if (t.gone) {
        if (t.mesh.visible) {
          t.vy -= GRAVITY * dt;
          t.mesh.position.y += t.vy * dt;
          t.mesh.rotation.x += dt * 1.5;
          if (t.mesh.position.y < -20) t.mesh.visible = false;
        }
        continue;
      }
      if (t.crumble < 0) continue;
      t.crumble -= dt;
      t.mesh.position.x = t.x + Math.sin(this.clock * 60 + t.z) * 0.05;
      if (t.crumble <= 0) t.gone = true;
    }

    for (const b of [...this.bombs]) {
      b.fuse -= dt;
      const pos = b.group.position;
      if (!b.landed) {
        b.vel.y -= GRAVITY * dt;
        pos.addScaledVector(b.vel, dt);
        b.group.rotation.x += dt * 8;
        if (pos.y <= 0.3 && b.vel.y < 0 && this.tileAt(pos.x, pos.z)) {
          pos.y = 0.3;
          b.landed = true;
          b.vel.set(b.vel.x * 0.25, 0, b.vel.z * 0.25);
          b.group.rotation.x = 0;
          b.marker.position.set(pos.x, 0.03, pos.z);
        }
      } else {
        pos.addScaledVector(b.vel, dt);
        b.vel.multiplyScalar(Math.exp(-5 * dt));
        b.marker.position.set(pos.x, 0.03, pos.z);
        if (!this.tileAt(pos.x, pos.z)) b.landed = false;
      }
      const pulse = 1 + Math.max(0, 0.6 - b.fuse) * Math.abs(Math.sin(b.fuse * 30)) * 0.5;
      b.group.scale.setScalar(pulse);
      (b.marker.material as THREE.MeshBasicMaterial).opacity = 0.25 + (1 - b.fuse / FUSE) * 0.45;
      if (pos.y < -4) {
        this.bombs.splice(this.bombs.indexOf(b), 1);
        this.scene.remove(b.group, b.marker);
      } else if (b.fuse <= 0) {
        this.bombs.splice(this.bombs.indexOf(b), 1);
        this.explode(b);
      }
    }
    for (const bl of [...this.blasts]) {
      bl.t += dt * 2;
      setBlast(bl.mesh, bl.t);
      if (bl.t >= 1) {
        this.blasts.splice(this.blasts.indexOf(bl), 1);
        this.scene.remove(bl.mesh);
      }
    }

    for (const p of this.alive) {
      const c = p.character;
      const vel = p.data.vel as THREE.Vector3;
      p.data.cd = (p.data.cd as number) - dt;
      p.data.stun = (p.data.stun as number) - dt;
      let move = new THREE.Vector3();
      let fire = false;
      if (p.controller) {
        move = stick(p);
        fire = p.controller.pressed('a');
        face(p, move, dt);
      } else {
        const intent = this.cpu(p);
        move = intent.move;
        fire = intent.fire;
        face(p, intent.aim && move.lengthSq() < 0.5 ? intent.aim : move.lengthSq() > 0.01 ? move : (intent.aim ?? move), dt);
      }
      const stunned = (p.data.stun as number) > 0;
      if (stunned) move.set(0, 0, 0);
      if (fire && !stunned && (p.data.cd as number) <= 0) this.throwBomb(p);

      c.position.addScaledVector(move, SPEED * dt).addScaledVector(vel, dt);
      vel.multiplyScalar(Math.exp(-3.2 * dt));
      const floor = this.tileAt(c.position.x, c.position.z);
      const vy = p.data.vy as number;
      if (c.position.y > 0 || vy > 0 || !floor) {
        p.data.vy = vy - GRAVITY * dt;
        c.position.y += (p.data.vy as number) * dt;
        if (c.position.y <= 0 && floor) {
          c.position.y = 0;
          p.data.vy = 0;
          c.land();
          c.pose = 'idle';
          c.setExpression('determined');
        } else if (c.position.y < -0.4) {
          knockOut(p, vel.clone().setY(0));
          this.game.audio.play('back');
        }
      } else moveAnim(p, move.length());
    }
    separate(this.alive.filter((p) => p.character.position.y >= 0), 0.42);

    if (this.alive.length <= 1) this.finish(this.alive.length ? this.alive : this.lastStanding);
  }

  animate(dt: number): void {
    super.animate(dt);
    sceneryClock.value = this.t;
    // Once it's decided, bombs still lying about fizzle out in a puff instead of hanging there.
    if (this.winners && this.bombs.length) {
      for (const b of this.bombs) {
        const at = b.group.position;
        this.smoke.emit([at.x, at.y + 0.4, at.z], { count: 6, color: [0x5a4650, 0x8a7a80], size: 0.8, speed: 1.5, lift: 1.5, gravity: -2, spread: 0.4, life: 0.8 });
        this.scene.remove(b.group, b.marker);
      }
      this.bombs = [];
    }
    this.sparks.update(dt);
    this.rubble.update(dt);
    this.smoke.update(dt);
    this.flash.intensity *= Math.exp(-dt * 9);
    for (const p of this.players) {
      if (p.alive) continue;
      const was = p.character.position.y;
      fall(p, dt);
      if (was > LAVA_Y && p.character.position.y <= LAVA_Y) this.splash(p.character.position.x, p.character.position.z, 34);
    }
    for (const t of this.tiles) {
      if (!t.gone || t.mesh.userData.sunk || t.mesh.position.y > LAVA_Y) continue;
      t.mesh.userData.sunk = true;
      this.splash(t.x, t.z, 9);
    }
    for (const [p, bomb] of this.held) {
      const ready = p.alive && ((p.data.cd as number) ?? 0) <= 0 && p.character.visible;
      bomb.visible = ready;
      if (ready) bomb.position.copy(p.character.position).setY(p.character.position.y + 2.25 + Math.sin(this.t * 6) * 0.04);
    }
    for (const b of this.bombs) {
      const spark = b.group.getObjectByName('spark');
      if (spark) spark.scale.setScalar(0.7 + Math.abs(Math.sin(this.t * 25)) * 0.8);
    }
  }

  private splash(x: number, z: number, count: number): void {
    this.sparks.emit([x, LAVA_Y + 0.2, z], { count, color: [0xffa030, 0xff5a1a], size: 0.34, speed: 3, lift: 11, gravity: 16, spread: 0.6, life: 1.1 });
  }

  timeout(): number[] {
    return this.alive.map((p) => p.seat);
  }
}

export const fuseFrenzy: MinigameDef = {
  id: 'fusefrenzy',
  name: 'Fuse Frenzy',
  kind: 'ffa',
  duel: true,
  song: fuseTheme,
  rules: 'Lob bombs at your rivals! Blasts send players flying and crack the floor, and the arena crumbles from the edge in. Last one standing wins!',
  controls: 'Stick: move · A: throw a bomb',
  create: () => new FuseFrenzy(),
};
