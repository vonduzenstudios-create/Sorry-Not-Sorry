import * as THREE from 'three';
import { kartTheme } from '../audio/songs/kartSnackThemes';
import { css } from '../render/palette';
import { scorePanel, stick, topScorers } from './common';
import { buildFair, buildKart, type Fair } from './sets/fairground';
import { Sparks } from './sets/stagecraft';
import { Minigame, type MinigameDef, type MinigamePlayer } from './types';

const RADIUS = 11;
const KART = 0.95;
const ACCEL = 17;
const DRAG = 1.6;
const GRIP = 6;
const TURN = 3.6;
const BOOST = 9;
const BOOST_COOLDOWN = 2;
const LAMPS = 3;
const SAFE = 2;

interface Kart {
  group: THREE.Group;
  body: THREE.Mesh;
  /** Big bulbs on the arch behind the seat, one per life. */
  lamps: THREE.Group[];
  heading: number;
  vel: THREE.Vector3;
  cooldown: number;
  /** Seconds of invulnerability after losing a bulb. */
  safe: number;
}

const forward = (h: number) => new THREE.Vector3(Math.sin(h), 0, Math.cos(h));
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

/**
 * Bumper karts at the fair. Each kart runs on three big light bulbs; ram a
 * rival harder than they ram you to smash one. Lose them all and you're out.
 */
class KartClash extends Minigame {
  readonly timeLimit = 45;
  private karts = new Map<MinigamePlayer, Kart>();
  private fair!: Fair;
  private hype = 0.2;
  private sparks = new Sparks(300);
  private board!: HTMLDivElement;

  protected setup(): void {
    this.fair = buildFair(this.scene, RADIUS);
    this.scene.add(this.sparks);
    this.players.forEach((p, i) => {
      const a = (i / this.players.length) * Math.PI * 2 + Math.PI / 2;
      const kart = this.makeKart(p);
      kart.group.position.set(Math.cos(a) * 7.5, 0, Math.sin(a) * 7.5);
      kart.heading = Math.atan2(-kart.group.position.x, -kart.group.position.z);
      this.karts.set(p, kart);
      p.data.lamps = LAMPS;
      // Each CPU driver gets its own rhythm, so CPU-only rounds don't replay the same way every time.
      p.data.phase = this.game.rng.next() * Math.PI * 2;
      p.data.throttle = 0.74 + this.game.rng.next() * 0.12;
      p.character.scale.setScalar(0.7);
    });
    this.syncRiders(0);

    this.camera.position.set(0, 25, 21);
    this.camera.lookAt(0, 0, 0.8);
    this.board = scorePanel(this.overlay);
    this.renderScore();
  }

  private makeKart(p: MinigamePlayer): Kart {
    const group = new THREE.Group();
    const { body, lamps } = buildKart(p.character.def.colors.accent, LAMPS);
    group.add(body, ...lamps);
    this.scene.add(group);
    return { group, body, lamps, heading: 0, vel: new THREE.Vector3(), cooldown: 0, safe: 0 };
  }

  private renderScore(): void {
    this.board.innerHTML = this.players
      .map((p) => {
        const n = p.data.lamps as number;
        return `<span style="color:${css(p.character.def.colors.accent)}">${n > 0 ? '●'.repeat(n) : '✕'}</span>`;
      })
      .join('');
  }

  /** Stick steers toward that direction; A boosts. CPUs return the same. */
  private intent(p: MinigamePlayer, kart: Kart): { dir: THREE.Vector3; boost: boolean } {
    if (p.controller) return { dir: stick(p), boost: p.controller.pressed('a') };
    const pos = kart.group.position;
    let target: THREE.Vector3 | null = null;
    let best = Infinity;
    for (const o of this.alive) {
      if (o === p) continue;
      const k = this.karts.get(o)!;
      // Aim behind rivals, where they can't ram back.
      const aim = k.group.position.clone().addScaledVector(forward(k.heading), -1.5);
      const d = aim.distanceTo(pos) + (k.safe > 0 ? 6 : 0) + (o.data.lamps as number) * 0.5;
      if (d < best) {
        best = d;
        target = aim;
      }
    }
    const dir = target ? target.sub(pos).setY(0) : new THREE.Vector3(-pos.x, 0, -pos.z);
    if (dir.lengthSq() > 0.001) dir.normalize();
    const phase = p.data.phase as number;
    dir.applyAxisAngle(new THREE.Vector3(0, 1, 0), Math.sin(this.t * 1.7 + phase) * 0.35);
    const flat = Math.hypot(pos.x, pos.z);
    if (flat > RADIUS - 2.5) dir.addScaledVector(new THREE.Vector3(-pos.x, 0, -pos.z).normalize(), 1.2);
    if (dir.lengthSq() > 1) dir.normalize();
    // CPUs cruise a little under full throttle so humans can outrun them.
    dir.multiplyScalar(p.data.throttle as number);
    const aligned = Math.abs(wrap(Math.atan2(dir.x, dir.z) - kart.heading)) < 0.3;
    return { dir, boost: aligned && best < 4.5 && kart.cooldown <= 0 && Math.sin(this.t * 0.9 + phase * 1.3) > 0 && flat < RADIUS - 3 };
  }

  private pop(p: MinigamePlayer, by: MinigamePlayer): void {
    const kart = this.karts.get(p)!;
    const n = (p.data.lamps as number) - 1;
    p.data.lamps = n;
    const lamp = kart.lamps[n];
    const at = lamp.getWorldPosition(new THREE.Vector3());
    at.y += 0.5;
    lamp.visible = false;
    this.hype = 1;
    this.sparks.burst(at, { count: 40, colors: [p.character.def.colors.accent, 0xfff3c0, 0xffffff], speed: 7, up: 3, life: 0.9, size: 0.09, gravity: 14, glow: 2.4 });
    kart.safe = SAFE;
    this.game.audio.play('pop');
    by.character.setExpression('happy');
    p.character.setExpression(n > 0 ? 'surprised' : 'sad');
    if (n <= 0) {
      p.alive = false;
      p.character.pose = 'sulk';
      ((kart.body.material as THREE.MeshStandardMaterial).color as THREE.Color).lerp(new THREE.Color(0x888899), 0.6);
      this.game.audio.play('back');
    }
    this.renderScore();
  }

  play(dt: number): void {
    for (const p of this.players) {
      const kart = this.karts.get(p)!;
      kart.cooldown = Math.max(0, kart.cooldown - dt);
      kart.safe = Math.max(0, kart.safe - dt);
      const f = forward(kart.heading);
      if (p.alive) {
        const { dir, boost } = this.intent(p, kart);
        const mag = Math.min(1, dir.length());
        if (mag > 0.15) {
          const diff = wrap(Math.atan2(dir.x, dir.z) - kart.heading);
          kart.heading += THREE.MathUtils.clamp(diff, -TURN * dt, TURN * dt);
          kart.vel.addScaledVector(f, ACCEL * mag * (Math.cos(diff) > 0 ? 1 : 0.35) * dt);
        }
        if (boost && kart.cooldown <= 0) {
          kart.vel.addScaledVector(f, BOOST);
          kart.cooldown = BOOST_COOLDOWN;
          this.game.audio.play('jump');
        }
      }
      // Tyres grip: sideways slide bleeds off quickly.
      const along = kart.vel.dot(f);
      const lateral = kart.vel.clone().addScaledVector(f, -along);
      kart.vel.addScaledVector(lateral, -Math.min(1, GRIP * dt));
      kart.vel.multiplyScalar(Math.exp(-(p.alive ? DRAG : DRAG * 2.5) * dt));
      kart.group.position.addScaledVector(kart.vel, dt);

      const pos = kart.group.position;
      const flat = Math.hypot(pos.x, pos.z);
      if (flat > RADIUS - KART) {
        const n = new THREE.Vector3(pos.x / flat, 0, pos.z / flat);
        pos.x = n.x * (RADIUS - KART);
        pos.z = n.z * (RADIUS - KART);
        const vn = kart.vel.dot(n);
        if (vn > 0) {
          kart.vel.addScaledVector(n, -vn * 1.6);
          if (vn > 4) this.game.audio.play('select');
        }
      }
    }

    // Kart-vs-kart: the one driving harder into the other smashes a bulb.
    for (let i = 0; i < this.players.length; i++) {
      for (let j = i + 1; j < this.players.length; j++) {
        const pa = this.players[i];
        const pb = this.players[j];
        const a = this.karts.get(pa)!;
        const b = this.karts.get(pb)!;
        const n = b.group.position.clone().sub(a.group.position).setY(0);
        const d = n.length();
        if (d === 0 || d > KART * 2) continue;
        n.divideScalar(d);
        const overlap = KART * 2 - d;
        a.group.position.addScaledVector(n, -overlap / 2);
        b.group.position.addScaledVector(n, overlap / 2);
        const hitA = a.vel.dot(n);
        const hitB = -b.vel.dot(n);
        const rel = hitA + hitB;
        if (rel <= 0) continue;
        const impulse = rel * 0.8 + 2;
        a.vel.addScaledVector(n, -impulse);
        b.vel.addScaledVector(n, impulse);
        this.game.audio.play('jump');
        if (!pa.alive || !pb.alive) continue;
        if (hitA > 5 && hitA > hitB + 2.5 && b.safe <= 0) this.pop(pb, pa);
        else if (hitB > 5 && hitB > hitA + 2.5 && a.safe <= 0) this.pop(pa, pb);
      }
    }

    this.syncRiders(dt);
    if (this.alive.length <= 1) this.finish(this.alive);
  }

  /** Riders sit in their karts; bulbs rattle and invulnerable karts blink. */
  private syncRiders(dt: number): void {
    for (const p of this.players) {
      const kart = this.karts.get(p)!;
      kart.group.rotation.y = kart.heading;
      kart.group.visible = kart.safe <= 0 || Math.floor(kart.safe * 12) % 2 === 0;
      kart.lamps.forEach((l, i) => {
        l.rotation.x = Math.sin(this.t * 17 + i * 2 + p.seat) * Math.min(0.09, kart.vel.length() * 0.012);
      });
      const c = p.character;
      c.visible = kart.group.visible;
      c.position.copy(kart.group.position).addScaledVector(forward(kart.heading), -0.1).setY(0.65);
      c.rotation.y = kart.heading;
      if (p.alive) c.pose = 'idle';
    }
    if (dt <= 0) return;
    // Sparks off the floor plates under a kart that is really moving.
    for (const p of this.alive) {
      const kart = this.karts.get(p)!;
      if (kart.vel.length() < 8) continue;
      const at = kart.group.position.clone().addScaledVector(forward(kart.heading), -1).setY(0.12);
      this.sparks.burst(at, { count: 2, colors: [0xffd27a, 0xff9a3a], speed: 2, up: 1.4, life: 0.4, size: 0.05, gravity: 9, glow: 3 });
    }
  }

  animate(dt: number): void {
    super.animate(dt);
    this.hype += (0.2 - this.hype) * Math.min(1, dt);
    this.fair.tick(this.t, this.hype);
    this.sparks.tick(dt);
  }

  protected standing(p: MinigamePlayer): number | number[] {
    return p.data.lamps as number;
  }

  timeout(): number[] {
    return topScorers(this.players, (p) => p.data.lamps as number, 0);
  }
}

export const kartClash: MinigameDef = {
  id: 'kartclash',
  name: 'Kart Clash',
  kind: 'ffa',
  duel: true,
  rules: 'Ram rivals harder than they ram you to smash the bulbs that power their karts. Lose all three and you are out. Last kart rolling wins!',
  controls: 'Stick: steer · A: boost',
  song: kartTheme,
  create: () => new KartClash(),
};
