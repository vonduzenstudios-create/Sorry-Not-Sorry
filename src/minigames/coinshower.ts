import * as THREE from 'three';
import { cachedModel, Model } from '../render/model';
import { css } from '../render/palette';
import { makeCoin, starShape } from '../render/props';
import { bevelCylinder } from '../render/refine';
import { face, moveAnim, ring, separate, stick } from './common';
import { baluster, bead, Bursts, clothBanner, cloudSea, copies, gear, motes, pillar, type Placement, scatterRing, sceneryClock, setMood, slab, softSpot, tint, weather } from './scenery';
import { Minigame, type MinigameDef, type MinigamePlayer } from './types';

const RADIUS = 7.5;
const SPEED = 6;
const GRAB = 0.9;

interface Drop {
  mesh: THREE.Object3D;
  shadow: THREE.Mesh;
  vy: number;
  /** 1 or 5 for coins, 0 for a spiky bomb. */
  value: number;
  landed: number;
}

const MARBLE = 0xe2d3c0;
const GOLD = { metalness: 0.75, roughness: 0.22, glow: 0.06 } as const;

/** Round marble terrace: rings of paving with gold inlay around a compass star. */
function terrace(): THREE.Mesh {
  return cachedModel('mint-terrace', () => {
    const m = new Model();
    m.add(new THREE.CylinderGeometry(RADIUS + 0.55, RADIUS - 0.4, 1.1, 72), 0x8a6a78, { at: [0, -0.7, 0], finish: 'stone' });
    const rings: [number, number, number, number, number][] = [
      [1.55, 2.6, 8, 0x3f6f8f, 0x345f7e],
      [2.72, 4.1, 16, MARBLE, 0xd0bca6],
      [4.1, 5.5, 22, 0xd8c6b2, MARBLE],
      [5.62, 6.35, 32, 0x7d3f4e, 0x8d4a58],
      [6.47, 7.62, 28, MARBLE, 0xcdb9a4],
    ];
    for (const [r0, r1, n, a, b] of rings) {
      for (let i = 0; i < n; i++) {
        const w = (Math.PI * 2) / n;
        const k = 0.9 + ((i * 7) % 5) * 0.035;
        m.add(slab(r0, r1, i * w, (i + 1) * w, 0.22, 0.016), i % 2 ? a : b, { finish: 'plaster', roughness: 0.32, paint: (c, x, y, z) => { c.multiplyScalar(k); weather(0.1, 2)(c, x, y, z); } });
      }
    }
    for (const r of [1.48, 2.66, 5.56, 6.41]) m.add(new THREE.TorusGeometry(r, 0.055, 8, 96), 0xe0a93a, { ...GOLD, at: [0, -0.035, 0], rot: [Math.PI / 2, 0, 0] });
    m.add(slab(0, 1.44, 0, Math.PI * 2 - 1e-3, 0.2, 0), 0x2a5676, { roughness: 0.25, finish: 'plaster' });
    const star = new THREE.ExtrudeGeometry(starShape(1.36, 0.36, 8), { depth: 0.02, bevelEnabled: true, bevelSize: 0.015, bevelThickness: 0.012, bevelSegments: 2 }).rotateX(-Math.PI / 2);
    m.add(star, 0xe8b040, { ...GOLD, at: [0, -0.024, 0] });
    // Curb with a gold bead along the lip.
    m.add(new THREE.TorusGeometry(RADIUS + 0.3, 0.27, 14, 96), 0xf0e4d2, { at: [0, -0.1, 0], rot: [Math.PI / 2, 0, 0], scale: [1, 1, 0.8], finish: 'plaster' });
    m.add(new THREE.TorusGeometry(RADIUS + 0.62, 0.07, 10, 96), 0xe0a93a, { ...GOLD, at: [0, -0.2, 0], rot: [Math.PI / 2, 0, 0] });
    for (let i = 0; i < 48; i++) {
      const a = (i / 48) * Math.PI * 2;
      m.add(new THREE.BoxGeometry(0.34, 0.5, 0.3), 0xd8c4ae, { at: [Math.cos(a) * (RADIUS + 0.42), -0.62, Math.sin(a) * (RADIUS + 0.42)], rot: [0, -a, 0], finish: 'plaster' });
    }
    return m;
  });
}

/** The cloud mint: a brass hopper that flings coins into the sky. */
function mint(): THREE.Mesh {
  return cachedModel('mint-machine', () => {
    const m = new Model();
    m.add(new THREE.BoxGeometry(6.4, 2.6, 2.6), 0x8d4a58, { at: [0, 0.9, 0], finish: 'plaster' });
    m.add(new THREE.BoxGeometry(6.9, 0.35, 3), MARBLE, { at: [0, 2.3, 0], finish: 'plaster' });
    m.add(new THREE.BoxGeometry(7.2, 0.5, 3.2), 0xd0bca6, { at: [0, -0.2, 0], finish: 'plaster' });
    m.pair(new THREE.BoxGeometry(0.5, 2.6, 0.3), 0xe0a93a, { at: [2.9, 0.95, 1.3], ...GOLD });
    m.pair(new THREE.BoxGeometry(0.5, 2.6, 0.3), 0xe0a93a, { at: [1.5, 0.95, 1.3], ...GOLD });
    // Vault door.
    m.add(bevelCylinder(1.05, 1.05, 0.36, 48), 0x59667c, { at: [0, 1, 1.36], rot: [Math.PI / 2, 0, 0], finish: 'metal' });
    m.add(new THREE.TorusGeometry(1.08, 0.13, 12, 56), 0xe0a93a, { ...GOLD, at: [0, 1, 1.42] });
    for (let i = 0; i < 10; i++) m.add(bead(0.09, 2), 0xf4cd6a, { ...GOLD, at: [Math.cos(i * 0.628) * 0.84, 1 + Math.sin(i * 0.628) * 0.84, 1.56] });
    for (let i = 0; i < 3; i++) m.add(new THREE.CapsuleGeometry(0.05, 0.9, 4, 10), 0xe0a93a, { ...GOLD, at: [0, 1, 1.72], rot: [0, 0, (i * Math.PI) / 3] });
    // Hopper bowl and twin stacks.
    const bowl = [[0.35, 0], [0.55, 0.1], [0.6, 0.35], [1.2, 0.8], [1.9, 1.7], [2.05, 1.8], [2.02, 1.95], [1.85, 1.95], [1.1, 1], [0.3, 0.75]].map(([x, y]) => new THREE.Vector2(x, y));
    m.add(new THREE.LatheGeometry(bowl, 56), 0xd39a34, { ...GOLD, at: [0, 2.45, -0.1] });
    for (let i = 0; i < 16; i++) m.add(bead(0.1, 2), 0xf4cd6a, { ...GOLD, at: [Math.cos(i * 0.3927) * 1.96, 4.25, -0.1 + Math.sin(i * 0.3927) * 1.96] });
    m.pair(new THREE.CylinderGeometry(0.26, 0.34, 2.4, 24), 0xc58a34, { ...GOLD, at: [2.7, 3.6, -0.3] });
    m.pair(new THREE.TorusGeometry(0.3, 0.08, 10, 24), 0x8d4a58, { at: [2.7, 4.8, -0.3], rot: [Math.PI / 2, 0, 0] });
    return m;
  });
}

/** Plain minted disc for the heaps, light enough to pile up by the hundred. */
function looseCoin(): THREE.Mesh {
  return cachedModel('mint-coin', () => {
    const pts = [[0, 0.035], [0.19, 0.035], [0.21, 0.055], [0.26, 0.055], [0.28, 0.035], [0.28, -0.035], [0.26, -0.055], [0.21, -0.055], [0.19, -0.035], [0, -0.035]].reverse().map(([x, y]) => new THREE.Vector2(x, y));
    return new Model().add(new THREE.LatheGeometry(pts, 20), 0xffbe33, { metalness: 0.75, roughness: 0.22, glow: 0.12 });
  });
}

/** Storm burr: a cracked iron seed bristling with hot crystal spikes. */
function stormBurr(): THREE.Mesh {
  return cachedModel('mint-burr', () => {
    const m = new Model();
    m.add(new THREE.IcosahedronGeometry(0.4, 1), 0x2a2436, { finish: 'metal', roughness: 0.45, paint: (c, x, y, z) => tint(c, 0xff4a2a, Math.max(0, Math.sin(x * 17) * Math.sin(y * 15) * Math.sin(z * 16)) * 1.5) });
    const up = new THREE.Vector3(0, 1, 0);
    const e = new THREE.Euler();
    for (let i = 0; i < 22; i++) {
      const y = 1 - (i + 0.5) / 11;
      const a = i * 2.39996;
      const r = Math.sqrt(1 - y * y);
      const d = new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r);
      e.setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(up, d));
      const rot: [number, number, number] = [e.x, e.y, e.z];
      m.add(new THREE.CylinderGeometry(0.07, 0.1, 0.1, 6), 0x59506e, { at: [d.x * 0.4, d.y * 0.4, d.z * 0.4], rot, finish: 'metal' });
      m.add(new THREE.ConeGeometry(0.066, 0.34, 6), 0xff3b3b, { at: [d.x * 0.58, d.y * 0.58, d.z * 0.58], rot, roughness: 0.12, glow: 0.7, paint: (c, _x, py) => tint(c, 0xffc06a, py * 3) });
    }
    return m;
  });
}

/**
 * Coins rain from the sky. Run under them to collect: silver is 1, gold is 5.
 * Spiky balls stun you for a moment. Most coins when time runs out wins.
 */
class CoinShower extends Minigame {
  readonly timeLimit = 30;
  private drops: Drop[] = [];
  private spawn = 0;
  private board!: HTMLDivElement;
  private sparks = new Bursts(200, 'glow');
  private puffs = new Bursts(70, 'soft');
  private gears: THREE.Mesh[] = [];

  protected setup(): void {
    this.buildSky();
    ring(this.players, 3.5);
    for (const p of this.players) {
      p.data.coins = 0;
      p.data.stun = 0;
    }
    this.camera.position.set(0, 13.6, 14.4);
    this.camera.lookAt(0, 0, -0.5);
    this.board = document.createElement('div');
    this.board.className = 'mg-score panel';
    this.overlay.appendChild(this.board);
    this.renderScore();
  }

  /** The mint's terrace, high in the clouds at golden hour. */
  private buildSky(): void {
    setMood(this.scene, {
      sky: [0x4a7fd0, 0xffc79a],
      clouds: 1,
      sun: [9, 11, 6],
      sunColor: 0xffd59a,
      sunPower: 3.1,
      fill: [0xcfe0ff, 0xf0a888, 0.6],
      fog: [0xf3c3a6, 34, 95],
      reach: 15,
    });
    this.scene.add(terrace(), cloudSea(3, 74, -5.5, 5, 42, [0xffeadb, 0xb87a9c], 2.9));
    // Balustrade, open at the back where the mint stands.
    const posts: Placement[] = [];
    const R = RADIUS + 0.32;
    const gap = 0.36;
    for (let i = 0; i <= 78; i++) {
      const a = -Math.PI / 2 + gap + (i / 78) * (Math.PI * 2 - gap * 2);
      posts.push({ at: [Math.cos(a) * R, 0.08, Math.sin(a) * R] });
    }
    const rail = new Model();
    rail.add(new THREE.TorusGeometry(R, 0.11, 12, 120, Math.PI * 2 - gap * 2), 0xf2e6d4, { at: [0, 0.82, 0], rot: [Math.PI / 2, 0, Math.PI / 2 - gap], scale: [1, 1, 0.7], finish: 'plaster' });
    for (let i = 0; i <= 8; i++) {
      const a = -Math.PI / 2 + gap + (i / 8) * (Math.PI * 2 - gap * 2);
      const at = (y: number): [number, number, number] => [Math.cos(a) * R, y, Math.sin(a) * R];
      rail.add(new THREE.BoxGeometry(0.42, 0.95, 0.42), MARBLE, { at: at(0.48), rot: [0, -a, 0], finish: 'plaster' });
      rail.add(new THREE.BoxGeometry(0.52, 0.1, 0.52), 0xf2e6d4, { at: at(0.98), rot: [0, -a, 0], finish: 'plaster' });
      rail.add(new THREE.SphereGeometry(0.19, 24, 16), 0xe8b040, { ...GOLD, at: at(1.2) });
    }
    this.scene.add(copies(baluster(), posts), rail.mesh());

    // Back terrace: the mint, its gears, columns and heaps of fresh coin.
    const back = new Model();
    back.add(new THREE.BoxGeometry(17, 1, 6), 0x8a6a78, { at: [0, -0.62, -11.3], finish: 'stone' });
    back.add(new THREE.BoxGeometry(17.3, 0.2, 6.2), 0xdcc9b4, { at: [0, -0.1, -11.3], finish: 'plaster' });
    back.pair(new THREE.CylinderGeometry(2.6, 1, 3.4, 24), 0x7a5a6a, { at: [5.4, -2.7, -11.3], finish: 'stone' });
    this.scene.add(back.mesh());
    const machine = mint();
    machine.position.set(0, 0.25, -11.4);
    this.scene.add(machine);
    for (const [x, y, r, n] of [[-2.35, 2.95, 0.95, 14], [2.35, 2.95, 0.95, 14], [-3.65, 1.75, 0.7, 11], [3.65, 1.75, 0.7, 11]]) {
      const g = gear(r, n);
      g.position.set(x, y + 0.2, -9.95);
      this.gears.push(g);
      this.scene.add(g);
    }
    this.scene.add(copies(pillar(4.6, MARBLE), [-7.6, -5.4, 5.4, 7.6].map((x): Placement => ({ at: [x, 0, -12.4] }))));
    for (const x of [-6.5, 6.5]) {
      const lintel = new Model().add(new THREE.BoxGeometry(3.6, 0.5, 1.2), MARBLE, { finish: 'plaster' }).add(new THREE.BoxGeometry(3.9, 0.16, 1.4), 0xe0a93a, { ...GOLD, at: [0, 0.3, 0] }).mesh();
      lintel.position.set(x, 4.85, -12.4);
      const flag = clothBanner(1.3, 2.6, 0x2a5f8f, 0xe8b040, (m) => m.add(bevelCylinder(0.34, 0.34, 0.06, 32), 0xf0bb48, { ...GOLD, at: [0, -1, 0.07], rot: [Math.PI / 2, 0, 0] }));
      flag.position.set(x, 4.5, -12.2);
      this.scene.add(lintel, flag);
    }
    const heaps: Placement[] = [];
    for (const [hx, hz, hr] of [[-4.9, -10, 1.3], [4.9, -10, 1.3], [-7.4, -9.6, 0.8], [7.4, -9.6, 0.8]]) {
      for (const [x, z, r] of scatterRing(Math.round(hx * 10 + 80), 46, 0, hr)) {
        const up = (1 - Math.hypot(x, z) / hr) * hr * 0.62;
        heaps.push({ at: [hx + x, up * r() + 0.05, hz + z], rot: [(r() - 0.5) * 1.1, r() * 6, (r() - 0.5) * 1.1] });
      }
    }
    this.scene.add(copies(looseCoin(), heaps));
    this.scene.add(motes({ count: 120, color: 0xffd98a, size: 0.09, box: [12, 6, 10], at: [0, 5, -3], drift: [0.1, -0.5, 0], glow: 1.8, blink: 0.8 }), this.sparks.mesh, this.puffs.mesh);
  }

  private renderScore(): void {
    this.board.innerHTML = this.players
      .map((p) => `<span style="color:${css(p.character.def.colors.accent)}">● ${p.data.coins as number}</span>`)
      .join('');
  }

  private drop(): void {
    const rng = this.game.rng;
    const r = rng.next();
    const value = r < 0.12 ? 0 : r < 0.27 ? 5 : 1;
    let mesh: THREE.Object3D;
    if (value === 0) mesh = stormBurr();
    else mesh = makeCoin(value === 5 ? 0.55 : 0.4, value === 1 ? 'silver' : 'gold');
    const a = rng.next() * Math.PI * 2;
    const d = Math.sqrt(rng.next()) * (RADIUS - 0.8);
    mesh.position.set(Math.cos(a) * d, 12 + rng.next() * 4, Math.sin(a) * d);
    const shadow = softSpot(0.62);
    shadow.position.set(mesh.position.x, 0.03, mesh.position.z);
    this.scene.add(mesh, shadow);
    this.drops.push({ mesh, shadow, vy: -4, value, landed: 0 });
  }

  private remove(d: Drop): void {
    this.scene.remove(d.mesh, d.shadow);
    this.drops.splice(this.drops.indexOf(d), 1);
  }

  /** CPUs go for the best coin they can reach, and steer clear of spikes. */
  private cpu(p: MinigamePlayer): THREE.Vector3 {
    const pos = p.character.position;
    // Each CPU has its own taste in coins, and changes its mind now and then.
    if (p.data.whim === undefined || this.game.rng.next() < 1 / 90) p.data.whim = this.game.rng.next() * 6.28;
    let best: Drop | null = null;
    let score = -Infinity;
    for (const d of this.drops) {
      if (d.value === 0) continue;
      const dist = Math.hypot(d.mesh.position.x - pos.x, d.mesh.position.z - pos.z);
      // Don't bother racing a rival who is already closer.
      const beaten = this.players.some(
        (o) => o !== p && Math.hypot(d.mesh.position.x - o.character.position.x, d.mesh.position.z - o.character.position.z) < dist - 0.5,
      );
      const s = d.value * 2 - dist - (beaten ? 4 : 0) - Math.max(0, d.mesh.position.y) * 0.15 + Math.sin((p.data.whim as number) + d.mesh.position.x * 1.3 + d.mesh.position.z) * 1.2;
      if (s > score) {
        score = s;
        best = d;
      }
    }
    const dir = best ? new THREE.Vector3(best.mesh.position.x - pos.x, 0, best.mesh.position.z - pos.z) : new THREE.Vector3(-pos.x, 0, -pos.z);
    for (const d of this.drops) {
      if (d.value !== 0 || d.mesh.position.y > 5) continue;
      const away = new THREE.Vector3(pos.x - d.mesh.position.x, 0, pos.z - d.mesh.position.z);
      const dist = away.length();
      if (dist < 2) dir.addScaledVector(away.normalize(), 6 / Math.max(0.3, dist));
    }
    if (dir.lengthSq() < 0.05) return new THREE.Vector3();
    return dir.normalize().multiplyScalar(0.85);
  }

  play(dt: number): void {
    this.spawn -= dt;
    if (this.spawn <= 0) {
      this.drop();
      this.spawn = 0.22;
    }

    // Everyone decides from the same snapshot before anyone moves, so seat order is no edge.
    const moves = new Map(this.players.map((p) => [p, (p.data.stun as number) > 0 ? null : p.controller ? stick(p) : this.cpu(p)]));
    for (const p of this.players) {
      const c = p.character;
      const stun = p.data.stun as number;
      if (stun > 0) {
        p.data.stun = stun - dt;
        c.rotation.y += dt * 12;
        c.pose = 'sulk';
        continue;
      }
      const move = moves.get(p)!;
      c.position.addScaledVector(move, SPEED * dt);
      const flat = Math.hypot(c.position.x, c.position.z);
      if (flat > RADIUS - 0.5) c.position.multiplyScalar((RADIUS - 0.5) / flat);
      face(p, move, dt);
      moveAnim(p, move.length());
    }
    separate(this.players, 0.45);

    for (const d of [...this.drops]) {
      d.vy -= 9 * dt;
      d.mesh.position.y = Math.max(0.4, d.mesh.position.y + d.vy * dt);
      d.mesh.rotation.y += dt * 4;
      const s = Math.max(0.3, 1 - d.mesh.position.y / 14);
      d.shadow.scale.setScalar(s);
      if (d.mesh.position.y <= 0.4) {
        d.landed += dt;
        // Coins on the ground blink away after a moment.
        d.mesh.visible = d.landed < 1.5 || Math.floor(d.landed * 10) % 2 === 0;
        if (d.landed > 2.2) {
          this.remove(d);
          continue;
        }
      }
      if (d.mesh.position.y > 2.2) continue;
      // Whoever is closest gets it, so a crowd around one coin isn't won by seat order.
      let taker: MinigamePlayer | null = null;
      let near = GRAB * GRAB;
      for (const p of this.players) {
        if ((p.data.stun as number) > 0) continue;
        const dx = p.character.position.x - d.mesh.position.x;
        const dz = p.character.position.z - d.mesh.position.z;
        if (dx * dx + dz * dz > near) continue;
        near = dx * dx + dz * dz;
        taker = p;
      }
      for (const p of taker ? [taker] : []) {
        if (d.value === 0) {
          p.data.stun = 1.2;
          p.character.setExpression('surprised');
          this.game.audio.play('boom');
          this.sparks.emit(d.mesh.position, { count: 26, color: [0xff5a3a, 0xffb04a], size: 0.16, speed: 5, lift: 6 });
          this.puffs.emit(d.mesh.position, { count: 8, color: [0x4a3f5a, 0x7a6a80], size: 0.7, speed: 2, lift: 1.5, gravity: -1 });
        } else {
          p.data.coins = (p.data.coins as number) + d.value;
          p.character.setExpression('happy');
          this.game.audio.play('coin');
          this.sparks.emit(d.mesh.position, { count: d.value === 5 ? 18 : 9, color: d.value === 5 ? [0xffc53d, 0xfff0b0] : [0xdfe8ff, 0xffffff], size: 0.11, speed: 2.4, lift: 5, gravity: 11, life: 0.55 });
          this.renderScore();
        }
        this.remove(d);
        break;
      }
    }
  }

  animate(dt: number): void {
    super.animate(dt);
    sceneryClock.value = this.t;
    this.sparks.update(dt);
    this.puffs.update(dt);
    this.gears.forEach((g, i) => (g.rotation.z = this.t * (i % 2 ? -0.7 : 0.7) * (i > 1 ? 1.3 : 1)));
    for (const d of this.drops) if (d.value === 0) d.mesh.rotation.x += dt * 3;
  }

  protected standing(p: MinigamePlayer): number | number[] {
    return p.data.coins as number;
  }

  timeout(): number[] {
    const best = Math.max(...this.players.map((p) => p.data.coins as number));
    return this.players.filter((p) => p.data.coins === best).map((p) => p.seat);
  }
}

export const coinShower: MinigameDef = {
  id: 'coinshower',
  name: 'Coin Shower',
  kind: 'ffa',
  duel: true,
  rules: 'Coins rain down! Silver is worth 1, gold is worth 5. Dodge the spiky balls. Most coins wins!',
  controls: 'Stick: run',
  create: () => new CoinShower(),
};
