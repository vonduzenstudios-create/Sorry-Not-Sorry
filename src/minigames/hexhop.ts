import * as THREE from 'three';
import { css } from '../render/palette';
import { face, fall, knockOut, moveAnim, ring, separate, stick } from './common';
import { buildHive, glaze, HONEY_Y, waxCup, type Hive } from './sets/hive';
import { Sparks } from './sets/stagecraft';
import { Minigame, type MinigameDef, type MinigamePlayer } from './types';

const HEX = 1.25;
const RINGS = 3;
const SPEED = 5.2;
const RISE_TIME = 0.8;
/** Where dropped hexes rest, well under the honey. */
const SUNK_Y = -9;
const COLORS = [
  { name: 'Mint', hex: 0x16a672 },
  { name: 'Peach', hex: 0xff6f45 },
  { name: 'Lavender', hex: 0x7a45e6 },
  { name: 'Butter', hex: 0xffd21a },
];

interface Tile {
  mesh: THREE.Group;
  cap: THREE.Mesh;
  home: THREE.Vector3;
  color: number;
  /** Height a hex starts its rise from. */
  from: number;
}

type Phase = 'call' | 'drop' | 'rise';

/** A color is called; every hex of another color drops. Stand on the right one! */
class HexHop extends Minigame {
  readonly timeLimit = 50;
  private tiles: Tile[] = [];
  private phase: Phase = 'rise';
  private phaseTime = 1;
  private called = 0;
  private round = 0;
  private sign!: HTMLDivElement;
  private hive!: Hive;
  private splash = new Sparks(320);
  private glazes: THREE.BufferGeometry[] = [];

  protected setup(): void {
    this.hive = buildHive(this.scene, HEX);
    this.scene.add(this.splash);
    this.glazes = COLORS.map((c, i) => glaze(HEX, c.hex, i).geometry);
    for (let q = -RINGS; q <= RINGS; q++) {
      for (let r = -RINGS; r <= RINGS; r++) {
        if (Math.abs(q + r) > RINGS) continue;
        // Pointy-top along Z.
        const x = HEX * Math.sqrt(3) * (q + r / 2);
        const z = HEX * 1.5 * r;
        const mesh = new THREE.Group();
        const cap = glaze(HEX, COLORS[0].hex, 0);
        mesh.add(waxCup(HEX), cap);
        mesh.position.set(x, -0.25, z);
        this.scene.add(mesh);
        this.tiles.push({ mesh, cap, home: mesh.position.clone(), color: 0, from: 0 });
      }
    }
    this.paint();
    ring(this.players, 3.5);
    this.camera.position.set(0, 16, 13);
    this.camera.lookAt(0, 0, 0.8);
    this.sign = document.createElement('div');
    this.sign.className = 'mg-score panel';
    this.overlay.appendChild(this.sign);
    this.sign.style.display = 'none';
  }

  /** Random colors, but every color appears a fair number of times. */
  private paint(now = true): void {
    const order = this.tiles.map((_, i) => i % COLORS.length);
    for (let i = order.length - 1; i > 0; i--) {
      const j = this.game.rng.int(0, i);
      [order[i], order[j]] = [order[j], order[i]];
    }
    this.tiles.forEach((t, i) => {
      t.color = order[i];
      // Standing hexes change glaze halfway through their flip.
      if (now || t.from < -0.5) t.cap.geometry = this.glazes[t.color];
    });
  }

  private tileUnder(pos: THREE.Vector3): Tile | null {
    let best: Tile | null = null;
    let bestD = HEX;
    for (const t of this.tiles) {
      const d = Math.hypot(t.home.x - pos.x, t.home.z - pos.z);
      if (d < bestD) {
        bestD = d;
        best = t;
      }
    }
    return best;
  }

  private cpuIntent(p: MinigamePlayer): THREE.Vector3 {
    const pos = p.character.position;
    if (this.phase === 'drop') return new THREE.Vector3();
    if (this.phase === 'rise') {
      // Drift toward the middle between calls.
      return new THREE.Vector3(-pos.x, 0, -pos.z).multiplyScalar(0.08);
    }
    // React after a short, per-CPU delay; sometimes misread the color.
    const callAge = this.phaseLength() - this.phaseTime;
    if (callAge < 0.35 + (p.seat % 3) * 0.2) return new THREE.Vector3();
    if (p.data.goalRound !== this.round) {
      p.data.goalRound = this.round;
      const color = this.game.rng.next() < 0.12 ? this.game.rng.int(0, COLORS.length - 1) : this.called;
      let best: Tile | null = null;
      let bestD = Infinity;
      for (const t of this.tiles) {
        if (t.color !== color) continue;
        const d = Math.hypot(t.home.x - pos.x, t.home.z - pos.z);
        if (d < bestD) {
          bestD = d;
          best = t;
        }
      }
      p.data.goal = best?.home.clone();
    }
    const goal = p.data.goal as THREE.Vector3 | undefined;
    if (!goal) return new THREE.Vector3();
    const v = goal.clone().sub(pos).setY(0);
    return v.length() < 0.3 ? new THREE.Vector3() : v.normalize();
  }

  /** Calls get quicker as rounds go on. */
  private phaseLength(): number {
    return Math.max(1.4, 3.2 - this.round * 0.25);
  }

  play(dt: number): void {
    this.phaseTime -= dt;
    if (this.phaseTime <= 0) this.nextPhase();
    if (this.phase === 'call') {
      // Wrong tiles shake as a warning in the last second.
      const shake = this.phaseTime < 1 ? Math.sin(this.t * 60) * 0.05 : 0;
      for (const t of this.tiles) t.mesh.position.x = t.home.x + (t.color === this.called ? 0 : shake);
    } else if (this.phase === 'drop') {
      for (const t of this.tiles) {
        if (t.color === this.called) continue;
        const was = t.mesh.position.y;
        // Sinks out of sight in the honey and waits there to come back up.
        t.mesh.position.y = Math.max(SUNK_Y, was - 18 * dt);
        if (was > HONEY_Y && t.mesh.position.y <= HONEY_Y) this.plop(t.home, 5);
      }
    } else {
      // Sunk hexes float back up with their new glaze; the rest flip over to show theirs.
      const k = 1 - Math.max(0, this.phaseTime) / RISE_TIME;
      const ease = 1 - (1 - k) ** 3;
      for (const t of this.tiles) {
        if (t.from < -0.5) {
          const was = t.mesh.position.y;
          t.mesh.position.y = t.from + (t.home.y - t.from) * ease;
          if (was <= HONEY_Y && t.mesh.position.y > HONEY_Y) this.plop(t.home, 4);
        } else {
          t.cap.scale.setScalar(Math.max(0.05, Math.abs(Math.cos(Math.min(1, k * 2.5) * Math.PI))));
          if (k * 2.5 >= 0.5 && t.cap.geometry !== this.glazes[t.color]) t.cap.geometry = this.glazes[t.color];
        }
      }
    }

    for (const p of this.alive) {
      const dir = p.controller ? stick(p) : this.cpuIntent(p);
      p.character.position.addScaledVector(dir, SPEED * dt);
      face(p, dir, dt);
      moveAnim(p, dir.length());
      p.character.position.y = 0;
    }
    separate(this.alive, 0.4);
    for (const p of this.players) {
      if (p.alive) continue;
      const was = p.character.position.y;
      fall(p, dt);
      if (was > HONEY_Y && p.character.position.y <= HONEY_Y) this.plop(p.character.position, 26);
    }

    // Anyone off the grid falls too.
    for (const p of this.alive) {
      const t = this.tileUnder(p.character.position);
      if (!t || (this.phase === 'drop' && t.mesh.position.y < -0.8)) this.drop(p);
    }
    if (this.alive.length <= 1 && this.players.length > 1) this.finish(this.alive);
  }

  /** Thick honey thrown up where something lands in it. */
  private plop(at: THREE.Vector3, count: number): void {
    this.splash.burst(at.clone().setY(HONEY_Y + 0.1), { count, colors: [0xffa11c, 0xffc84a, 0xe87a08], speed: 3.2, up: 5.5, life: 1, size: 0.2, gravity: 13 });
  }

  animate(dt: number): void {
    super.animate(dt);
    this.hive.tick(this.t);
    this.splash.tick(dt);
  }

  private drop(p: MinigamePlayer): void {
    knockOut(p, new THREE.Vector3(0, -4, 0));
    this.game.audio.play('back');
  }

  private nextPhase(): void {
    if (this.phase === 'rise') {
      this.phase = 'call';
      this.round++;
      this.called = this.game.rng.int(0, COLORS.length - 1);
      this.phaseTime = this.phaseLength();
      const c = COLORS[this.called];
      this.sign.style.display = '';
      this.sign.innerHTML = `Stand on <span style="color:${css(c.hex)};-webkit-text-stroke:1px #2b2440">${c.name}</span>!`;
      this.game.audio.play('select');
    } else if (this.phase === 'call') {
      this.phase = 'drop';
      this.phaseTime = 1.4;
      this.sign.style.display = 'none';
      this.game.audio.play('boom');
      for (const t of this.tiles) {
        t.mesh.position.x = t.home.x;
        if (t.color !== this.called) t.mesh.position.y -= 0.01;
      }
    } else {
      this.phase = 'rise';
      this.phaseTime = RISE_TIME;
      for (const t of this.tiles) t.from = t.mesh.position.y;
      this.paint(false);
    }
  }

  timeout(): number[] {
    return this.alive.map((p) => p.seat);
  }
}

export const hexHop: MinigameDef = {
  id: 'hexhop',
  name: 'Hex Hop',
  kind: 'ffa',
  duel: true,
  rules: 'A color is called. Get onto a hex of that color before the rest drop away!',
  controls: 'Stick: move',
  create: () => new HexHop(),
};
