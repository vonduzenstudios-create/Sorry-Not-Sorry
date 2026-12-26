import * as THREE from 'three';
import { css, Palette } from '../render/palette';
import { face, moveAnim, separate } from './common';
import { buildCove, handCannon, ironShot, targetBalloon } from './sets/ships';
import { Bits, scrap } from './scenic';
import { Minigame, type MinigameDef, type MinigamePlayer } from './types';

const HALF_W = 7;
const LINE_Z = 4.5;
const BALLOON_Z = 8;
const BALLOON_X = [-6, -3, 0, 3, 6];
const SPEED = 5.5;
const BALL_SPEED = 11;
const COOLDOWN = 0.9;
const TEAM_COLORS = [Palette.coral, Palette.violet];
/** Deeper versions of the same two for paint, sails and balloons. */
const PAINT = [0xe03238, 0x6a3ce0];

interface Ball {
  mesh: THREE.Mesh;
  /** +1 flies toward team 0's side (+z), -1 toward team 1's. */
  dir: number;
  team: number;
  /** Seconds in flight; CPUs need a beat to notice a new shot. */
  age: number;
  /** Missed everything: now just sailing on to splash down behind the balloons. */
  spent?: number;
}

interface Balloon {
  mesh: THREE.Group;
  team: number;
  popped: boolean;
}

/**
 * 2 vs 2. Each team guards five balloons behind its line. Slide along your
 * line and fire cannonballs straight across; your body blocks shots coming
 * the other way. Pop all of the other team's balloons to win.
 */
class CannonVolley extends Minigame {
  readonly timeLimit = 45;
  private balls: Ball[] = [];
  private balloons: Balloon[] = [];
  /** Shots each team has stopped with a body, and when each team last popped one: the tiebreaks. */
  private blocks = [0, 0];
  private lastPop = [0, 0];
  private board!: HTMLDivElement;
  private scenery!: (t: number) => void;
  private smoke!: Bits;
  private sparks!: Bits;
  private scraps!: Bits;

  protected setup(): void {
    this.scenery = buildCove(this.scene, PAINT);
    this.smoke = new Bits(this.scene, 90, { geo: new THREE.IcosahedronGeometry(1, 2), smoke: true, gravity: -1.2, drag: 2 });
    this.sparks = new Bits(this.scene, 80, { glow: 3, gravity: 8 });
    this.scraps = new Bits(this.scene, 80, { geo: scrap() });
    for (const team of [0, 1]) {
      const side = team === 0 ? 1 : -1;
      for (const x of BALLOON_X) {
        const b = targetBalloon(PAINT[team]);
        b.position.set(x, 0, side * BALLOON_Z);
        this.scene.add(b);
        this.balloons.push({ mesh: b, team, popped: false });
      }
    }

    for (const team of [0, 1]) {
      const side = team === 0 ? 1 : -1;
      this.players
        .filter((p) => p.team === team)
        .forEach((p, i) => {
          p.character.position.set(i === 0 ? -3 : 3, 0, side * LINE_Z);
          p.character.rotation.y = team === 0 ? Math.PI : 0;
          p.data.cooldown = 0.5;
          p.data.role = i;
          p.data.react = 0.18 + this.game.rng.next() * 0.3;
          p.data.whim = this.game.rng.next() * 6.28;
          const cannon = handCannon(PAINT[team]);
          cannon.rotation.x = Math.PI / 2;
          cannon.position.set(0.4, 0.9, 0.35);
          p.character.add(cannon);
        });
    }
    this.camera.position.set(0, 20, 15);
    this.camera.lookAt(0, 0, 1.6);
    this.board = document.createElement('div');
    this.board.className = 'mg-score panel';
    this.overlay.appendChild(this.board);
    this.renderScore();
  }

  private left(team: number): number {
    return this.balloons.filter((b) => b.team === team && !b.popped).length;
  }

  private renderScore(): void {
    this.board.innerHTML = [0, 1]
      .map((t) => `<span style="color:${css(TEAM_COLORS[t])}">${'●'.repeat(this.left(t))}${'○'.repeat(BALLOON_X.length - this.left(t))}</span>`)
      .join('<span>vs</span>');
  }

  private fire(p: MinigamePlayer): void {
    const side = p.team === 0 ? 1 : -1;
    const mesh = ironShot();
    mesh.position.set(p.character.position.x, 0.9, p.character.position.z - side * 0.8);
    this.scene.add(mesh);
    this.sparks.burst(mesh.position, [0xffc04a, 0xfff0c0], 12, { speed: 3, life: 0.35, size: 0.07 });
    this.smoke.burst(mesh.position, [0xffffff, 0xd8d4e4], 6, { speed: 1.4, up: 1, life: 0.7, size: 0.3 });
    this.balls.push({ mesh, dir: -side, team: p.team, age: 0 });
    p.data.cooldown = COOLDOWN;
    this.game.audio.play('boom');
  }

  /** Attacker CPUs line up on an enemy balloon; defenders shadow incoming shots. */
  private cpu(p: MinigamePlayer): { x: number; shoot: boolean } {
    // Every so often a CPU changes its mind about which balloon to go for.
    if (this.game.rng.next() < 1 / 150) p.data.whim = this.game.rng.next() * 6.28;
    const side = p.team === 0 ? 1 : -1;
    const x = p.character.position.x;
    const incoming = this.balls
      .filter((b) => b.spent === undefined && b.team !== p.team && b.dir === side && b.age > (p.data.react as number))
      .sort((a, b) => Math.abs(a.mesh.position.z - side * LINE_Z) - Math.abs(b.mesh.position.z - side * LINE_Z));
    const defend = incoming.find((b) => this.balloons.some((bl) => bl.team === p.team && !bl.popped && Math.abs(bl.mesh.position.x - b.mesh.position.x) < 0.9));
    if (defend && ((p.data.role as number) === 1 || Math.abs(defend.mesh.position.x - x) < 2.5)) {
      return { x: defend.mesh.position.x, shoot: false };
    }
    const enemies = this.players.filter((o) => o.team !== p.team);
    const targets = this.balloons.filter((b) => b.team !== p.team && !b.popped);
    let best = x;
    let score = -Infinity;
    for (const t of targets) {
      const tx = t.mesh.position.x;
      const blocked = enemies.some((e) => Math.abs(e.character.position.x - tx) < 0.8);
      const s = -Math.abs(tx - x) * 0.4 - (blocked ? 4 : 0) + Math.sin((p.data.whim as number) + tx) * 0.9;
      if (s > score) {
        score = s;
        best = tx;
      }
    }
    const aligned = Math.abs(best - x) < 0.35;
    const clear = !enemies.some((e) => Math.abs(e.character.position.x - x) < 0.7);
    return { x: best, shoot: aligned && (clear || this.game.rng.next() < 0.02) };
  }

  play(dt: number): void {
    for (const p of this.players) {
      const c = p.character;
      p.data.cooldown = (p.data.cooldown as number) - dt;
      let vx = 0;
      let shoot = false;
      if (p.controller) {
        vx = p.controller.stickX;
        shoot = p.controller.pressed('a');
      } else {
        const ai = this.cpu(p);
        const dx = ai.x - c.position.x;
        vx = Math.abs(dx) < 0.1 ? 0 : THREE.MathUtils.clamp(dx * 2, -0.9, 0.9);
        shoot = ai.shoot;
      }
      c.position.x = THREE.MathUtils.clamp(c.position.x + vx * SPEED * dt, -HALF_W, HALF_W);
      moveAnim(p, Math.abs(vx));
      face(p, new THREE.Vector3(0, 0, p.team === 0 ? -1 : 1), dt);
      if (shoot && (p.data.cooldown as number) <= 0) this.fire(p);
    }
    separate(this.players, 0.45);

    for (const b of [...this.balls]) {
      b.age += dt;
      b.mesh.position.z += b.dir * BALL_SPEED * dt;
      if (b.spent !== undefined) {
        // A miss sails on over the stern and drops into the sea.
        if (Math.abs(b.mesh.position.z) > BALLOON_Z + 3) b.mesh.position.y -= (b.age - b.spent) * 22 * dt;
        if (b.mesh.position.y < -0.3) {
          this.scraps.burst(b.mesh.position.clone().setY(0), [0xffffff, 0xcfefff, 0x8fd0e8], 14, { speed: 2.5, up: 6, size: 0.12, life: 0.7, spread: 0.3 });
          this.game.audio.play('splash');
          this.scene.remove(b.mesh);
          this.balls.splice(this.balls.indexOf(b), 1);
        }
        continue;
      }
      let gone = false;
      // Blocked by a body on the receiving side.
      for (const p of this.players) {
        if (p.team === b.team) continue;
        const d = Math.hypot(p.character.position.x - b.mesh.position.x, p.character.position.z - b.mesh.position.z);
        if (d < 0.75) {
          gone = true;
          this.blocks[p.team]++;
          p.character.setExpression('surprised');
          this.sparks.burst(b.mesh.position, [0xffd98a, 0xffffff], 16, { speed: 4, life: 0.45, size: 0.07 });
          this.game.audio.play('jump');
          break;
        }
      }
      // Reached the balloons.
      if (!gone && Math.abs(b.mesh.position.z) >= BALLOON_Z) {
        const hit = this.balloons.find((bl) => bl.team !== b.team && !bl.popped && Math.abs(bl.mesh.position.x - b.mesh.position.x) < 0.75);
        if (hit) {
          hit.popped = true;
          this.lastPop[b.team] = this.t;
          hit.mesh.visible = false;
          this.scraps.burst(hit.mesh.position.clone().setY(2), [PAINT[hit.team], 0xfff4dc], 26, { speed: 5, sphere: true, size: 0.15, life: 1.2 });
          this.game.audio.play('star');
          this.renderScore();
          gone = true;
        } else b.spent = b.age;
      }
      if (gone) {
        this.scene.remove(b.mesh);
        this.balls.splice(this.balls.indexOf(b), 1);
      }
    }

    for (const bl of this.balloons) if (!bl.popped) bl.mesh.position.y = Math.sin(this.t * 2 + bl.mesh.position.x) * 0.15;

    for (const team of [0, 1]) {
      if (this.left(team) === 0) {
        this.finish(this.players.filter((p) => p.team !== team));
        return;
      }
    }
  }

  animate(dt: number): void {
    super.animate(dt);
    this.scenery(this.t);
    for (const b of this.balls) {
      b.mesh.rotation.x += b.dir * dt * 7;
      if (Math.random() < 0.5) this.smoke.burst(b.mesh.position, [0xf4f0fa], 1, { speed: 0.2, up: 0.4, life: 0.5, size: 0.2 });
    }
    this.smoke.update(dt);
    this.sparks.update(dt);
    this.scraps.update(dt);
  }

  protected standing(p: MinigamePlayer): number | number[] {
    return this.left(p.team);
  }

  timeout(): number[] {
    const a = this.left(0);
    const b = this.left(1);
    let team = a > b ? 0 : 1;
    if (a === b) {
      // Level on balloons: the side that blocked more shots wins, then the side that got its last pop in first.
      const [k0, k1] = this.blocks;
      if (k0 !== k1) team = k0 > k1 ? 0 : 1;
      else if (a < BALLOON_X.length && this.lastPop[0] !== this.lastPop[1]) team = this.lastPop[0] < this.lastPop[1] ? 0 : 1;
      else return [];
    }
    return this.players.filter((p) => p.team === team).map((p) => p.seat);
  }
}

export const cannonVolley: MinigameDef = {
  id: 'cannonvolley',
  name: 'Cannon Volley',
  kind: '2v2',
  rules: "Fire cannonballs across the water to pop the other team's balloons. Stand in the way of shots to block them!",
  controls: 'Stick: slide · A: fire',
  create: () => new CannonVolley(),
};
