import * as THREE from 'three';
import { magnetTheme } from '../audio/songs/pinballMagnetThemes';
import { css } from '../render/palette';
import { face, moveAnim, ring, scorePanel, separate, stick, topScorers } from './common';
import { buildBucket, buildScrap, buildYard, buildZone, type Yard } from './sets/scrapyard';
import { Sparks } from './sets/stagecraft';
import { Minigame, type MinigameDef, type MinigamePlayer } from './types';

const RADIUS = 9;
const SPEED = 5.5;
const DASH_SPEED = 12;
const DASH_TIME = 0.25;
const DASH_COOLDOWN = 1.3;
const STUN = 0.8;
const GRAB = 0.75;
const PULL = 4.5;
const MAGNET_SPEED = 2.6;
const HOVER = 4.2;
const ZAP = 2.6;
const MIN_SCRAP = 26;
const MAX_SCRAP = 44;

type Phase = 'roam' | 'warn' | 'surge';

interface Scrap {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  /** Can't be grabbed while > 0 (just knocked loose). */
  cool: number;
  state: 'floor' | 'air' | 'lifted';
  /** Fixed offset in the clump under the magnet while lifted. */
  slot: THREE.Vector3;
}

const METALS = 4;

/**
 * A giant magnet roams the junkyard dragging loose scrap into piles. Grab the
 * most scrap, but get clear when it surges: anyone underneath gets zapped and
 * drops some. Dash into rivals to knock scrap out of their hands.
 */
class MagnetMayhem extends Minigame {
  readonly timeLimit = 35;
  private scraps: Scrap[] = [];
  private grabbed: { mesh: THREE.Mesh; by: MinigamePlayer; t: number }[] = [];
  private count: number[] = [];
  private yard!: Yard;
  private zone!: ReturnType<typeof buildZone>;
  private sparks = new Sparks(400);
  private hype = 0.2;
  private alert = 0;
  private magPos = new THREE.Vector3();
  private magTarget = new THREE.Vector3();
  private phase: Phase = 'roam';
  private phaseT = 4;
  private spawnT = 0;
  private board!: HTMLDivElement;
  private callout!: HTMLDivElement;

  protected setup(): void {
    this.yard = buildYard(this.scene, RADIUS);
    this.zone = buildZone(PULL);
    this.scene.add(this.zone, this.sparks);

    const rng = this.game.rng;
    this.magPos.set(0, 0, 0);
    this.pickTarget();
    for (let i = 0; i < MIN_SCRAP; i++) {
      const a = rng.next() * Math.PI * 2;
      const d = 1.5 + Math.sqrt(rng.next()) * (RADIUS - 2.3);
      this.spawn(new THREE.Vector3(Math.cos(a) * d, 0.1, Math.sin(a) * d), 'floor');
    }

    ring(this.players, 6);
    for (const p of this.players) {
      p.data.dash = 0;
      p.data.cool = 0;
      p.data.stun = 0;
      this.count.push(0);
      p.character.add(buildBucket(p.character.def.colors.accent));
    }
    this.camera.position.set(0, 21, 16);
    this.camera.lookAt(0, 0, -0.3);
    this.board = scorePanel(this.overlay);
    this.callout = document.createElement('div');
    this.callout.className = 'mg-callout';
    this.overlay.appendChild(this.callout);
    this.renderScore();
  }

  private spawn(pos: THREE.Vector3, state: Scrap['state'], vel = new THREE.Vector3()): Scrap {
    const rng = this.game.rng;
    const mesh = buildScrap(rng.int(0, 2), rng.int(0, METALS - 1));
    mesh.position.copy(pos);
    mesh.rotation.y = rng.next() * Math.PI * 2;
    this.scene.add(mesh);
    const s: Scrap = { mesh, vel, cool: state === 'air' ? 0.35 : 0, state, slot: new THREE.Vector3() };
    this.scraps.push(s);
    return s;
  }

  /** Out of play at once, but the piece still zips into the player's arms before it goes. */
  private take(s: Scrap, p: MinigamePlayer): void {
    this.scraps.splice(this.scraps.indexOf(s), 1);
    this.grabbed.push({ mesh: s.mesh, by: p, t: 0 });
  }

  private pickTarget(): void {
    const rng = this.game.rng;
    const a = rng.next() * Math.PI * 2;
    const d = rng.range(1, RADIUS - 3);
    this.magTarget.set(Math.cos(a) * d, 0, Math.sin(a) * d);
  }

  /** Knocks up to `n` scrap out of a player's hands, flying outward. */
  private drop(p: MinigamePlayer, n: number, away: THREE.Vector3): void {
    const i = this.players.indexOf(p);
    const k = Math.min(n, this.count[i]);
    if (k <= 0) return;
    this.count[i] -= k;
    const rng = this.game.rng;
    for (let j = 0; j < k; j++) {
      const dir = away.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), rng.range(-1, 1)).setY(0);
      if (dir.lengthSq() < 0.01) dir.set(Math.cos(j * 2.1), 0, Math.sin(j * 2.1));
      dir.normalize().multiplyScalar(rng.range(2.5, 4.5));
      dir.y = rng.range(5, 7);
      this.spawn(p.character.position.clone().setY(0.6), 'air', dir);
    }
    this.renderScore();
  }

  private renderScore(): void {
    this.board.innerHTML = this.players
      .map((p, i) => `<span style="color:${css(p.character.def.colors.accent)}">⚙ ${this.count[i]}</span>`)
      .join('');
  }

  /** CPUs flee a charging magnet, shove nearby rich rivals, else go for scrap. */
  private cpu(p: MinigamePlayer, i: number): { dir: THREE.Vector3; dash: boolean } {
    const pos = p.character.position;
    const toMag = new THREE.Vector3(pos.x - this.magPos.x, 0, pos.z - this.magPos.z);
    if (this.phase !== 'roam' && toMag.length() < ZAP + 1.2) {
      if (toMag.lengthSq() < 0.01) toMag.set(1, 0, 0);
      // Run away, but bend toward the middle near the rim.
      const dir = toMag.normalize().addScaledVector(pos.clone().setY(0).normalize(), Math.hypot(pos.x, pos.z) > RADIUS - 2 ? -1.2 : 0);
      return { dir: dir.normalize(), dash: false };
    }
    for (const o of this.players) {
      if (o === p || (o.data.stun as number) > 0) continue;
      const oi = this.players.indexOf(o);
      const d = o.character.position.distanceTo(pos);
      if (d < 2 && this.count[oi] >= 3 && this.count[oi] >= this.count[i] && (p.data.cool as number) <= 0) {
        return { dir: o.character.position.clone().sub(pos).setY(0).normalize(), dash: true };
      }
    }
    let best: Scrap | null = null;
    let bestScore = -Infinity;
    for (const s of this.scraps) {
      if (s.state !== 'floor') continue;
      const sp = s.mesh.position;
      const nearMag = Math.hypot(sp.x - this.magPos.x, sp.z - this.magPos.z);
      // Piles under the magnet are tempting, unless it's about to surge.
      const score = -sp.distanceTo(pos) + (this.phase === 'roam' && this.phaseT > 2 && nearMag < PULL ? 1.2 : 0) + Math.sin(i * 3.1 + sp.x) * 0.5;
      if (score > bestScore) {
        bestScore = score;
        best = s;
      }
    }
    if (!best) return { dir: this.magPos.clone().sub(pos).setY(0).normalize().multiplyScalar(0.5), dash: false };
    const dir = best.mesh.position.clone().sub(pos).setY(0);
    const d = dir.length();
    if (d > 0.05) dir.divideScalar(d);
    return { dir: dir.multiplyScalar(0.88), dash: false };
  }

  play(dt: number): void {
    const rng = this.game.rng;

    // The magnet cycles: roam and drag scrap, warn, then surge.
    this.phaseT -= dt;
    if (this.phaseT <= 0) {
      if (this.phase === 'roam') {
        this.phase = 'warn';
        this.phaseT = 1.1;
        this.callout.textContent = 'Magnet surge!';
        this.game.audio.play('dice');
      } else if (this.phase === 'warn') {
        this.phase = 'surge';
        this.phaseT = 1.3;
        this.surge();
      } else {
        this.phase = 'roam';
        this.phaseT = rng.range(4.5, 6.5);
        this.callout.textContent = '';
        this.release();
      }
    }
    if (this.phase === 'roam') {
      const to = this.magTarget.clone().sub(this.magPos);
      const d = to.length();
      if (d < 0.3) this.pickTarget();
      else this.magPos.addScaledVector(to, Math.min(1, (MAGNET_SPEED * dt) / d));
    }

    for (const s of [...this.scraps]) {
      const pos = s.mesh.position;
      s.cool = Math.max(0, s.cool - dt);
      if (s.state === 'lifted') {
        pos.lerp(this.magPos.clone().add(s.slot), Math.min(1, dt * 8));
        continue;
      }
      if (s.state === 'air') {
        s.vel.y -= 22 * dt;
        pos.addScaledVector(s.vel, dt);
        if (pos.y <= 0.1) {
          pos.y = 0.1;
          s.vel.set(s.vel.x * 0.3, 0, s.vel.z * 0.3);
          s.state = 'floor';
        }
      } else {
        const to = new THREE.Vector3(this.magPos.x - pos.x, 0, this.magPos.z - pos.z);
        const d = to.length();
        if (this.phase === 'roam' && d < PULL && d > 0.4) s.vel.addScaledVector(to.divideScalar(d), (1.5 + 6 * (1 - d / PULL)) * dt);
        s.vel.multiplyScalar(Math.exp(-2.5 * dt));
        pos.addScaledVector(s.vel, dt);
      }
      // The yard's rim stops loose scrap rather than letting it blink out past the edge.
      const r = Math.hypot(pos.x, pos.z);
      if (r > RADIUS - 0.25 && s.state === 'floor') {
        pos.multiplyScalar((RADIUS - 0.25) / r);
        const out = s.vel.x * pos.x + s.vel.z * pos.z;
        if (out > 0) s.vel.addScaledVector(new THREE.Vector3(pos.x, 0, pos.z), (-out / ((RADIUS - 0.25) ** 2)) * 1.5);
      }
    }

    // Keep the yard stocked: fresh scrap drops in from above.
    this.spawnT -= dt;
    if (this.spawnT <= 0 && this.scraps.length < MAX_SCRAP) {
      this.spawnT = this.scraps.length < MIN_SCRAP ? 0.25 : 0.7;
      const a = rng.next() * Math.PI * 2;
      const d = Math.sqrt(rng.next()) * (RADIUS - 1.2);
      this.spawn(new THREE.Vector3(Math.cos(a) * d, 9, Math.sin(a) * d), 'air', new THREE.Vector3(0, -2, 0));
    }

    let changed = false;
    this.players.forEach((p, i) => {
      const c = p.character;
      p.data.cool = Math.max(0, (p.data.cool as number) - dt);
      if ((p.data.stun as number) > 0) {
        p.data.stun = (p.data.stun as number) - dt;
        c.rotation.y += dt * 14;
        c.pose = 'sulk';
        if ((p.data.stun as number) <= 0) c.setExpression('happy');
        return;
      }
      let move: THREE.Vector3;
      let dash: boolean;
      if (p.controller) {
        move = stick(p);
        dash = p.controller.pressed('a');
      } else {
        ({ dir: move, dash } = this.cpu(p, i));
      }
      if (dash && (p.data.cool as number) <= 0 && (p.data.dash as number) <= 0) {
        p.data.dash = DASH_TIME;
        p.data.cool = DASH_COOLDOWN;
        p.data.dashDir = move.lengthSq() > 0.01 ? move.clone().normalize() : new THREE.Vector3(Math.sin(c.rotation.y), 0, Math.cos(c.rotation.y));
        this.game.audio.play('jump');
      }
      if ((p.data.dash as number) > 0) {
        p.data.dash = (p.data.dash as number) - dt;
        const dd = p.data.dashDir as THREE.Vector3;
        c.position.addScaledVector(dd, DASH_SPEED * dt);
        moveAnim(p, 1);
        face(p, dd, dt);
        for (const o of this.players) {
          if (o === p || (o.data.stun as number) > 0 || (o.data.dash as number) > 0) continue;
          if (o.character.position.distanceTo(c.position) < 0.9) {
            o.data.stun = STUN;
            o.character.setExpression('surprised');
            o.character.position.addScaledVector(dd, 0.8);
            this.hype = Math.max(this.hype, 0.7);
            this.sparks.burst(o.character.position.clone().setY(0.9), { count: 18, colors: [0xffd45a, 0xfff3c8], speed: 5, up: 2, life: 0.45, size: 0.07, gravity: 10, glow: 2.2 });
            this.drop(o, 2, dd);
            this.game.audio.play('pop');
          }
        }
      } else {
        c.position.addScaledVector(move, SPEED * dt);
        face(p, move, dt);
        moveAnim(p, move.length());
      }
      const r = Math.hypot(c.position.x, c.position.z);
      if (r > RADIUS - 0.4) c.position.multiplyScalar((RADIUS - 0.4) / r);
      c.position.y = 0;

      for (const s of [...this.scraps]) {
        if (s.state !== 'floor' || s.cool > 0) continue;
        const sp = s.mesh.position;
        if (Math.hypot(sp.x - c.position.x, sp.z - c.position.z) < GRAB) {
          this.sparks.burst(sp, { count: 7, colors: [0xffe08a, 0xffffff], speed: 3, up: 2.5, life: 0.4, size: 0.05, gravity: 8, glow: 2.4 });
          this.take(s, p);
          this.count[i]++;
          changed = true;
          this.game.audio.play('coin');
        }
      }
    });
    separate(this.players, 0.4);
    if (changed) this.renderScore();
  }

  /** Lifts nearby scrap into a clump and zaps anyone underneath. */
  private surge(): void {
    const rng = this.game.rng;
    for (const s of this.scraps) {
      if (s.state !== 'floor') continue;
      const p = s.mesh.position;
      if (Math.hypot(p.x - this.magPos.x, p.z - this.magPos.z) > PULL) continue;
      s.state = 'lifted';
      s.slot.set(rng.range(-0.9, 0.9), HOVER - 1 - rng.range(0, 0.7), rng.range(-0.5, 0.5));
    }
    for (const p of this.players) {
      const pos = p.character.position;
      const away = new THREE.Vector3(pos.x - this.magPos.x, 0, pos.z - this.magPos.z);
      if (away.length() > ZAP) continue;
      p.data.stun = 1;
      p.data.dash = 0;
      p.character.setExpression('surprised');
      this.sparks.burst(pos.clone().setY(0.9), { count: 30, colors: [0x8fe8ff, 0xffffff], speed: 6, up: 2, life: 0.5, size: 0.07, gravity: 6, glow: 3 });
      this.drop(p, 3, away);
    }
    this.hype = 1;
    this.game.audio.play('boom');
  }

  /** The surge ends and the clump rains back down around the magnet. */
  private release(): void {
    const rng = this.game.rng;
    for (const s of this.scraps) {
      if (s.state !== 'lifted') continue;
      s.state = 'air';
      s.cool = 0.2;
      const a = rng.next() * Math.PI * 2;
      s.vel.set(Math.cos(a), 0, Math.sin(a)).multiplyScalar(rng.range(1.5, 5));
      s.vel.y = rng.range(2, 5);
    }
  }

  animate(dt: number): void {
    super.animate(dt);
    this.grabbed = this.grabbed.filter((g) => {
      g.t += dt;
      const k = Math.min(1, g.t / 0.18);
      g.mesh.position.lerp(g.by.character.position.clone().setY(1.1), k);
      g.mesh.scale.setScalar(Math.max(0.01, 1 - k * 0.9));
      if (k < 1) return true;
      this.scene.remove(g.mesh);
      return false;
    });
    const shake = this.phase === 'warn' ? Math.sin(this.t * 60) * 0.12 : 0;
    const dip = this.phase === 'surge' ? -0.8 : 0;
    const magnet = this.yard.magnet;
    magnet.position.set(this.magPos.x + shake, HOVER + dip + Math.sin(this.t * 2) * 0.1, this.magPos.z);
    magnet.rotation.y += dt * (this.phase === 'roam' ? 0.6 : 3);
    this.alert += ((this.phase === 'roam' ? 0 : 1) - this.alert) * Math.min(1, dt * 8);
    this.hype += (0.2 - this.hype) * Math.min(1, dt);
    this.yard.charge(this.alert * (this.phase === 'warn' ? 0.6 + 0.4 * Math.sin(this.t * 24) : 1));
    this.yard.tick(this.t, this.hype);
    if (dt > 0 && this.phase === 'surge') {
      const a = this.t * 23;
      const at = new THREE.Vector3(this.magPos.x + Math.cos(a) * ZAP * 0.8, 0.2, this.magPos.z + Math.sin(a) * ZAP * 0.8);
      this.sparks.burst(at, { count: 4, colors: [0x8fe8ff, 0xffffff, 0xff8a6a], speed: 1.2, up: 9, life: 0.4, size: 0.07, gravity: -4, glow: 3 });
    }
    this.sparks.tick(dt);
    this.zone.position.set(this.magPos.x, 0.03, this.magPos.z);
    this.zone.rotation.y -= dt * (this.phase === 'roam' ? 0.35 : 2);
    this.zone.material.opacity = this.phase === 'roam' ? 0.6 : 0.75 + Math.sin(this.t * 30) * 0.25;
    this.zone.material.color.setHex(this.phase === 'roam' ? 0x58d0ff : 0xff4a34);
    for (const s of this.scraps) {
      if (s.state === 'floor') s.mesh.rotation.y += s.vel.length() * dt * 2;
      else s.mesh.rotation.y += dt * 6;
    }
  }

  protected standing(p: MinigamePlayer): number | number[] {
    return this.count[this.players.indexOf(p)];
  }

  timeout(): number[] {
    return topScorers(this.players, (p) => this.count[this.players.indexOf(p)], 0);
  }
}

export const magnetMayhem: MinigameDef = {
  id: 'magnet',
  name: 'Magnet Mayhem',
  kind: 'ffa',
  duel: true,
  song: magnetTheme,
  rules: 'A giant magnet drags scrap into piles. Grab the most! Get clear when it surges or you drop your haul. Dash into rivals to knock scrap loose.',
  controls: 'Stick: run · A: dash',
  create: () => new MagnetMayhem(),
};
