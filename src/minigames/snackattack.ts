import * as THREE from 'three';
import { snackTheme } from '../audio/songs/kartSnackThemes';
import { css, Palette } from '../render/palette';
import { toon } from '../render/toon';
import { face, moveAnim, ring, scorePanel, separate, stick, topScorers } from './common';
import { blobGeometry, Burst, daylight, dotTexture, Drift, glow } from './landscape';
import { JUICE, makeBasket, makeBlanket, makeFlies, makeFruit, makeOrchard, makePicnic, type FruitKind } from './snackattackProps';
import { Minigame, type MinigameDef, type MinigamePlayer } from './types';

const HALF = 7;
const SPEED = 6.2;
const STINK_SPEED = 2.8;
const CATCH = 0.85;
const BASKET_Y = 2.15;
const FRENZY = 10;

const VALUES: Record<FruitKind, number> = { apple: 1, orange: 1, banana: 1, grapes: 1, golden: 3, rotten: -2 };

interface Fruit {
  mesh: THREE.Object3D;
  shadow: THREE.Mesh;
  kind: FruitKind;
  vy: number;
  spin: number;
  /** Rotates which CPU backs off when two are equally close. */
  id: number;
}

interface Splat {
  mesh: THREE.Mesh;
  life: number;
}

/**
 * Snacks drop from a giant tree. Catch them in the basket on your head before
 * they splat: golden fruit is worth 3, rotten fruit costs 2 and leaves you
 * stinky and slow. Most snacks when time runs out wins.
 */
class SnackAttack extends Minigame {
  readonly timeLimit = 35;
  private fruit: Fruit[] = [];
  private splats: Splat[] = [];
  private spawn = 0.4;
  private dropped = 0;
  private board!: HTMLDivElement;
  private shadowGeo = new THREE.CircleGeometry(0.62, 24);
  private shadowMat = new THREE.MeshBasicMaterial({ map: dotTexture(), color: Palette.ink, transparent: true, opacity: 0.6, depthWrite: false });
  private juice!: Burst;
  private petals = new Drift(50, [-14, 0, -13], [14, 9, 9], [0.7, -0.6, 0.3], { color: 0xffc0d4, size: 0.13, opacity: 0.95 });

  protected setup(): void {
    daylight(this.scene, { top: 0x4aa0ec, bottom: 0xe6f6d8, clouds: 1, sun: [7, 14, 6], sunColor: 0xfff0c8, intensity: 3, reach: 15, center: [0, 0, -2], fill: [0xd4ecff, 0x9ac070, 0.6] });
    this.scene.add(makeOrchard(HALF), makeBlanket(HALF), makePicnic(HALF), this.petals.points);
    this.juice = new Burst(new THREE.IcosahedronGeometry(1, 1), toon(0xffffff, { roughness: 0.12 }), 180, 15, 0.05);
    this.scene.add(this.juice.mesh);

    ring(this.players, 3.5);
    for (const p of this.players) {
      p.data.snacks = 0;
      p.data.stink = 0;
      const basket = makeBasket(p.character.def.colors.accent);
      basket.position.y = BASKET_Y;
      p.character.add(basket);
      p.data.basket = basket;
    }
    this.camera.position.set(0, 16, 13.5);
    this.camera.lookAt(0, 0.6, 0.4);
    this.board = scorePanel(this.overlay);
    this.renderScore();
  }

  private renderScore(): void {
    this.board.innerHTML = this.players
      .map((p) => `<span style="color:${css(p.character.def.colors.accent)}">● ${p.data.snacks as number}</span>`)
      .join('');
  }

  private drop(): void {
    const rng = this.game.rng;
    const r = rng.next();
    const frenzy = this.timeLimit - this.t < FRENZY;
    const kind: FruitKind =
      r < (frenzy ? 0.3 : 0.22) ? 'rotten' : r < (frenzy ? 0.4 : 0.3) ? 'golden' : rng.pick(['apple', 'orange', 'banana', 'grapes'] as const);
    const mesh: THREE.Mesh = makeFruit(kind);
    if (kind === 'rotten') {
      const flies = makeFlies();
      flies.name = 'flies';
      mesh.add(flies);
    }
    if (kind === 'golden') mesh.add(glow(0xffc23a, 1.5, 0.45));
    mesh.position.set(rng.range(-HALF + 0.7, HALF - 0.7), 11 + rng.next() * 2, rng.range(-HALF + 0.7, HALF - 0.7));
    const shadow = new THREE.Mesh(this.shadowGeo, this.shadowMat);
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.set(mesh.position.x, 0.06, mesh.position.z);
    this.scene.add(mesh, shadow);
    this.fruit.push({ mesh, shadow, kind, vy: -2 - rng.next() * 2, spin: rng.range(-3, 3), id: this.dropped++ });
  }

  private remove(f: Fruit): void {
    this.scene.remove(f.mesh, f.shadow);
    this.fruit.splice(this.fruit.indexOf(f), 1);
  }

  private splat(f: Fruit): void {
    const color = JUICE[f.kind];
    const mesh = new THREE.Mesh(blobGeometry(f.id % 5, 0.05), toon(color, { transparent: true, roughness: 0.1 }));
    mesh.scale.set(0.68, 1, 0.68);
    mesh.rotation.y = f.id;
    mesh.receiveShadow = true;
    mesh.position.set(f.mesh.position.x, 0.035, f.mesh.position.z);
    this.juice.emit(f.mesh.position, 14, { color, speed: 3, up: 3, size: 0.075, life: 0.7 });
    this.scene.add(mesh);
    this.splats.push({ mesh, life: 1.5 });
  }

  /** Seconds until a fruit falls to basket height. */
  private eta(f: Fruit): number {
    const h = f.mesh.position.y - BASKET_Y;
    if (h <= 0) return 0;
    // Solve h = -vy*t + 4.5*t^2 for t (gravity 9).
    const v = -f.vy;
    return (-v + Math.sqrt(v * v + 18 * h)) / 9;
  }

  /** CPUs pick the best snack they can get under in time, and steer around rotten ones. */
  private cpu(p: MinigamePlayer): THREE.Vector3 {
    const pos = p.character.position;
    const speed = (p.data.stink as number) > 0 ? STINK_SPEED : SPEED;
    let best: Fruit | null = null;
    let score = -Infinity;
    for (const f of this.fruit) {
      if (f.kind === 'rotten') continue;
      const dist = Math.hypot(f.mesh.position.x - pos.x, f.mesh.position.z - pos.z);
      const eta = this.eta(f);
      // Hopeless if it'll land before we get there.
      if (dist / speed > eta + 0.15) continue;
      const rivalCloser = this.players.some((o) => {
        if (o === p) return false;
        const od = Math.hypot(f.mesh.position.x - o.character.position.x, f.mesh.position.z - o.character.position.z);
        return od < dist - 0.4 || (od < dist + 0.4 && (o.seat + f.id) % 4 < (p.seat + f.id) % 4);
      });
      const s = VALUES[f.kind] * 2.5 - dist * 0.6 - eta * 0.8 - (rivalCloser ? 5 : 0) + Math.sin(p.seat * 2.3 + f.mesh.position.z) * 0.7;
      if (s > score) {
        score = s;
        best = f;
      }
    }
    const dir = best ? new THREE.Vector3(best.mesh.position.x - pos.x, 0, best.mesh.position.z - pos.z) : new THREE.Vector3(-pos.x * 0.3, 0, -pos.z * 0.3);
    if (dir.length() < 0.15) dir.set(0, 0, 0);
    else dir.normalize();
    for (const f of this.fruit) {
      if (f.kind !== 'rotten' || this.eta(f) > 1.2) continue;
      const away = new THREE.Vector3(pos.x - f.mesh.position.x, 0, pos.z - f.mesh.position.z);
      const d = away.length();
      if (d < 1.6) dir.addScaledVector(away.normalize(), 2.5 / Math.max(0.3, d));
    }
    if (dir.lengthSq() < 0.02) return new THREE.Vector3();
    return dir.lengthSq() > 1 ? dir.normalize().multiplyScalar(0.9) : dir.multiplyScalar(0.9);
  }

  play(dt: number): void {
    const frenzy = this.timeLimit - this.t < FRENZY;
    this.spawn -= dt;
    if (this.spawn <= 0) {
      this.drop();
      this.spawn = frenzy ? 0.16 : 0.26;
    }

    for (const p of this.players) {
      const c = p.character;
      const stink = p.data.stink as number;
      if (stink > 0) p.data.stink = Math.max(0, stink - dt);
      const move = p.controller ? stick(p) : this.cpu(p);
      c.position.addScaledVector(move, (stink > 0 ? STINK_SPEED : SPEED) * dt);
      c.position.x = THREE.MathUtils.clamp(c.position.x, -HALF + 0.4, HALF - 0.4);
      c.position.z = THREE.MathUtils.clamp(c.position.z, -HALF + 0.4, HALF - 0.4);
      face(p, move, dt);
      moveAnim(p, move.length());
      if (stink > 0) c.pose = move.length() > 0.08 ? 'walk' : 'sulk';
    }
    separate(this.players, 0.5);

    for (const f of [...this.fruit]) {
      f.vy -= 9 * dt;
      f.mesh.position.y += f.vy * dt;
      f.mesh.rotation.y += f.spin * dt;
      f.shadow.scale.setScalar(Math.max(0.3, 1 - f.mesh.position.y / 13));
      if (f.mesh.position.y < 0.3) {
        this.splat(f);
        this.remove(f);
        continue;
      }
      // Into the basket: fruit near basket height and over a player.
      const y = f.mesh.position.y;
      if (y > BASKET_Y + 0.5 || y < BASKET_Y - 0.6) continue;
      // Closest basket gets it, so crowding under one fruit is fair.
      let p: MinigamePlayer | null = null;
      let near = CATCH * CATCH;
      for (const o of this.players) {
        const dx = o.character.position.x - f.mesh.position.x;
        const dz = o.character.position.z - f.mesh.position.z;
        if (dx * dx + dz * dz > near) continue;
        near = dx * dx + dz * dz;
        p = o;
      }
      if (p) {
        p.data.snacks = Math.max(0, (p.data.snacks as number) + VALUES[f.kind]);
        if (f.kind === 'rotten') {
          p.data.stink = 1.6;
          p.character.setExpression('sad');
          this.game.audio.play('back');
          this.splat(f);
        } else {
          p.character.setExpression('happy');
          this.juice.emit(f.mesh.position, f.kind === 'golden' ? 22 : 8, { color: f.kind === 'golden' ? [0xffd23f, 0xfff0b8] : JUICE[f.kind], speed: 2.5, up: 3, size: 0.06, life: 0.6 });
          this.game.audio.play(f.kind === 'golden' ? 'star' : 'coin');
        }
        this.renderScore();
        this.remove(f);
      }
    }
  }

  animate(dt: number): void {
    super.animate(dt);
    this.petals.update(dt);
    this.juice.update(dt);
    for (const f of this.fruit) {
      const flies = f.mesh.getObjectByName('flies');
      if (flies) flies.rotation.y = this.t * 9;
    }
    for (const p of this.players) {
      // Stinky players wobble their basket.
      const basket = p.data.basket as THREE.Mesh;
      basket.rotation.z = (p.data.stink as number) > 0 ? Math.sin(this.t * 20) * 0.15 : 0;
    }
    for (const s of [...this.splats]) {
      s.life -= dt;
      (s.mesh.material as THREE.MeshStandardMaterial).opacity = Math.min(1, s.life);
      if (s.life <= 0) {
        this.scene.remove(s.mesh);
        this.splats.splice(this.splats.indexOf(s), 1);
      }
    }
  }

  protected standing(p: MinigamePlayer): number | number[] {
    return p.data.snacks as number;
  }

  timeout(): number[] {
    return topScorers(this.players, (p) => p.data.snacks as number, 0);
  }
}

export const snackAttack: MinigameDef = {
  id: 'snackattack',
  name: 'Snack Attack',
  kind: 'ffa',
  duel: true,
  rules: 'Catch falling fruit in your basket before it splats. Golden fruit is worth 3. Rotten fruit costs 2 and makes you stinky and slow. Most snacks wins!',
  controls: 'Stick: run',
  song: snackTheme,
  create: () => new SnackAttack(),
};
