import * as THREE from 'three';
import type { Song } from '../audio/sequencer';
import { css } from '../render/palette';
import { fall, knockOut, ring, scorePanel, stick } from './common';
import { Sparks } from './sets/stagecraft';
import { buildHobbyHorse, buildLance, buildShield, buildTiltyard, type Tiltyard } from './sets/tiltyard';
import type { MinigameDef, MinigamePlayer } from './types';
import { Minigame } from './types';

const RADIUS = 9;
const COATS = [0xf2d6ae, 0x8a5634, 0xb9b4c4, 0x5a4048];
const HP = 3;
const TROT = 4.2;
const TURN = 3.2;
const CHARGE_TURN = 1.1;
const CHARGE_SPEED = 11;
const CHARGE_TIME = 0.65;
const COOLDOWN = 2;
/** Lance tip distance ahead of the rider. */
const REACH = 2;
const HIT_R = 0.6;
const STUN = 0.5;
const SAFE = 1.6;
const BODY = 0.55;
/** How squarely you must face a charge to block it (dot product). */
const SHIELD = 0.55;

/** Knight Joust: a galloping D major fanfare in triplets. */
const joustTheme: Song = {
  name: 'Knight Joust',
  bpm: 126,
  stepsPerBeat: 3,
  tracks: [
    {
      instrument: 'reed',
      volume: 0.18,
      pattern: [
        'D5 . D5 D5 . A4 D5 . F#5 A5 - -',
        'G5 . F#5 E5 . D5 E5 - - A4 . .',
        'B4 . D5 G5 . F#5 E5 . D5 C#5 . A4',
        'D5 . F#5 E5 . C#5 D5 - - . . .',
      ].join(' '),
    },
    {
      instrument: 'square',
      volume: 0.07,
      pattern: [
        'A4 . A4 A4 . F#4 A4 . A4 D5 . .',
        'B4 . B4 G4 . G4 A4 . . E4 . .',
        'G4 . G4 D5 . D5 C#5 . B4 A4 . E4',
        'F#4 . A4 G4 . E4 F#4 . . . . .',
      ].join(' '),
    },
    {
      instrument: 'bass',
      volume: 0.42,
      pattern: [
        'D2 . . A2 . . D2 . . A2 . .',
        'G2 . . D2 . . A2 . . E2 . .',
        'G2 . . D3 . . A2 . . E2 . .',
        'D2 . . A1 . . D2 . . D2 . .',
      ].join(' '),
    },
    // Hoofbeats.
    { instrument: 'kick', volume: 0.5, pattern: 'x . x x . . x . x x . .' },
    { instrument: 'hat', volume: 0.1, pattern: 'x . x x . x x . x x . x' },
    { instrument: 'snare', volume: 0.16, pattern: '. . . x . . . . . x . .' },
  ],
};

interface Knight {
  heading: number;
  speed: number;
  charge: number;
  cool: number;
  stun: number;
  safe: number;
  hp: number;
  knock: THREE.Vector3;
  lance: THREE.Group;
  horse: THREE.Group;
}

const fwd = (h: number) => new THREE.Vector3(Math.sin(h), 0, Math.cos(h));
const wrapAngle = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

/**
 * Hobby-horse jousting in a round tiltyard. Steer your steed, press A to
 * lower your lance and charge. Spear a rival and they lose a heart; lose all
 * three and you're unhorsed. Facing a charge blocks it on your shield, and
 * lances meeting head on just clang apart. Last knight riding wins.
 */
class KnightJoust extends Minigame {
  readonly timeLimit = 50;
  private knights = new Map<MinigamePlayer, Knight>();
  private board!: HTMLDivElement;
  private lastHud = '';
  private sparks = new Sparks(360);
  private yard!: Tiltyard;
  private hype = 0.2;

  protected setup(): void {
    this.yard = buildTiltyard(this.scene, RADIUS);
    this.scene.add(this.sparks);

    ring(this.players, 6);
    for (const p of this.players) {
      const color = p.character.def.colors.accent;
      const horse = buildHobbyHorse(color, COATS[p.seat % COATS.length]);
      const lance = buildLance(color);
      const shield = buildShield(color);
      p.character.add(horse, lance, shield);
      p.character.scale.setScalar(0.95);
      p.data.skill = 0.86 + this.game.rng.next() * 0.1;
      this.knights.set(p, {
        heading: p.character.rotation.y,
        speed: 0,
        charge: 0,
        cool: 0.6 + p.seat * 0.15,
        stun: 0,
        safe: 0,
        hp: HP,
        knock: new THREE.Vector3(),
        lance,
        horse,
      });
    }

    this.camera.position.set(0, 23, 13.5);
    this.camera.lookAt(0, 0, 0.4);
    this.board = scorePanel(this.overlay);
    this.renderHud();
  }

  private tip(p: MinigamePlayer, k: Knight): THREE.Vector3 {
    return p.character.position.clone().addScaledVector(fwd(k.heading), REACH);
  }

  /** CPUs line up on the weakest nearby rival, charge when lined up, and sidestep incoming lances. */
  private cpu(p: MinigamePlayer, k: Knight, dt: number): { dir: THREE.Vector3; charge: boolean } {
    const pos = p.character.position;
    let target: MinigamePlayer | null = null;
    let best = Infinity;
    for (const o of this.alive) {
      if (o === p) continue;
      const ok = this.knights.get(o)!;
      const d = o.character.position.distanceTo(pos) + ok.hp * 1.5 + ((o.seat + p.seat) % 3) * 0.8;
      if (d < best) {
        best = d;
        target = o;
      }
    }
    if (!target) return { dir: new THREE.Vector3(), charge: false };
    // A rival charging straight at us: turn to take it on the shield, or sidestep.
    for (const o of this.alive) {
      if (o === p) continue;
      const ok = this.knights.get(o)!;
      if (ok.charge <= 0) continue;
      const to = pos.clone().sub(o.character.position);
      const d = to.length();
      if (d < 6 && fwd(ok.heading).dot(to.normalize()) > 0.7) {
        if ((p.seat + o.seat + Math.floor(this.t / 4)) % 2 === 0) return { dir: to.negate(), charge: false };
        const side = new THREE.Vector3(to.z, 0, -to.x);
        if (p.seat % 2) side.negate();
        return { dir: side, charge: false };
      }
    }
    const to = target.character.position.clone().sub(pos);
    const d = to.length();
    // Too close to couch a lance: ride off on a fixed line for a run-up. Steering
    // away from a rival who is doing the same just has the two circle forever.
    const back = (p.data.backT as number | undefined) ?? 0;
    if (back > 0) {
      p.data.backT = back - dt;
      return { dir: (p.data.backDir as THREE.Vector3).clone(), charge: false };
    }
    if (d < REACH + 0.9 && k.charge <= 0) {
      const away = to.clone().normalize().negate().applyAxisAngle(new THREE.Vector3(0, 1, 0), p.seat % 2 ? 0.6 : -0.6);
      // Never off into the fence: lean the line toward the middle.
      away.addScaledVector(pos.clone().normalize(), -Math.max(0, pos.length() - (RADIUS - 4)) * 0.5);
      p.data.backDir = away.normalize();
      p.data.backT = 0.7;
      return { dir: away, charge: false };
    }
    // Circle in from a little to the side, then straighten for the charge.
    const aim = to.clone().normalize();
    if (d > 4) aim.applyAxisAngle(new THREE.Vector3(0, 1, 0), Math.sin(this.t * 0.8 + p.seat * 2) * 0.5);
    // Stay off the fence.
    if (pos.length() > RADIUS - 1.5) aim.addScaledVector(pos.clone().normalize(), -1).normalize();
    const facing = fwd(k.heading).dot(to.normalize());
    const skill = p.data.skill as number;
    // A beat of hesitation before couching the lance, so charges aren't frame-perfect.
    const lined = d < 4.5 + skill && facing > skill && k.cool <= 0;
    return { dir: aim, charge: lined && this.game.rng.next() < 0.05 };
  }

  play(dt: number): void {
    for (const p of this.players) {
      const k = this.knights.get(p)!;
      const c = p.character;
      if (!p.alive) {
        fall(p, dt);
        continue;
      }
      k.cool = Math.max(0, k.cool - dt);
      k.safe = Math.max(0, k.safe - dt);
      k.charge = Math.max(0, k.charge - dt);

      // Knockback slides off whatever else is going on.
      c.position.addScaledVector(k.knock, dt);
      k.knock.multiplyScalar(Math.exp(-5 * dt));

      if (k.stun > 0) {
        k.stun -= dt;
        k.speed = 0;
        k.charge = 0;
        c.pose = 'sulk';
        this.keepIn(c.position, k);
        continue;
      }

      let dir: THREE.Vector3;
      let charge: boolean;
      if (p.controller) {
        dir = stick(p);
        charge = p.controller.pressed('a');
      } else {
        ({ dir, charge } = this.cpu(p, k, dt));
      }

      if (charge && k.cool <= 0 && k.charge <= 0) {
        k.charge = CHARGE_TIME;
        k.cool = COOLDOWN;
        this.game.audio.note('reed', 'A5', 0.1, 0.18);
        this.game.audio.note('reed', 'D6', 0.2, 0.18);
      }

      const want = dir.lengthSq() > 0.04;
      if (want) {
        const diff = wrapAngle(Math.atan2(dir.x, dir.z) - k.heading);
        const rate = k.charge > 0 ? CHARGE_TURN : TURN;
        k.heading += THREE.MathUtils.clamp(diff, -rate * dt, rate * dt);
      }
      const target = k.charge > 0 ? CHARGE_SPEED : want ? TROT * Math.min(1, dir.length()) : 0;
      k.speed += (target - k.speed) * Math.min(1, dt * (k.charge > 0 ? 10 : 5));
      c.position.addScaledVector(fwd(k.heading), k.speed * dt);
      this.keepIn(c.position, k);
      c.rotation.y = k.heading;
      c.pose = k.speed > 0.4 ? 'walk' : 'idle';
      c.moveSpeed = Math.min(1, k.speed / TROT);
      c.setExpression(k.charge > 0 ? 'determined' : 'happy');
    }

    this.collide();
    this.strikes();
    this.renderHud();
    if (this.alive.length <= 1) this.finish(this.alive);
  }

  /** The fence turns you back toward the middle. */
  private keepIn(pos: THREE.Vector3, k: Knight): void {
    const r = Math.hypot(pos.x, pos.z);
    if (r <= RADIUS - 0.4) return;
    pos.multiplyScalar((RADIUS - 0.4) / r);
    const inward = Math.atan2(-pos.x, -pos.z);
    if (k.charge > 0) {
      k.charge = 0;
      k.speed *= 0.3;
    }
    k.heading += wrapAngle(inward - k.heading) * 0.15;
  }

  private collide(): void {
    const live = this.alive;
    for (let i = 0; i < live.length; i++) {
      for (let j = i + 1; j < live.length; j++) {
        const a = live[i].character.position;
        const b = live[j].character.position;
        const n = new THREE.Vector3(b.x - a.x, 0, b.z - a.z);
        const d = n.length();
        if (d === 0 || d > BODY * 2) continue;
        n.multiplyScalar((BODY * 2 - d) / d / 2);
        a.sub(n);
        b.add(n);
      }
    }
  }

  /** Charging lance tips against rival bodies, and lance against lance. */
  private strikes(): void {
    const live = this.alive;
    for (const p of live) {
      const k = this.knights.get(p)!;
      if (k.charge <= 0 || !p.alive) continue;
      const tip = this.tip(p, k);
      for (const o of live) {
        if (o === p || !o.alive) continue;
        const ok = this.knights.get(o)!;
        // Head-on: both charging and facing each other, tips cross.
        const apart = o.character.position.distanceTo(p.character.position);
        if (ok.charge > 0 && fwd(k.heading).dot(fwd(ok.heading)) < -0.75 && (tip.distanceTo(this.tip(o, ok)) < 1.4 || apart < REACH + 0.6)) {
          this.clang(p, k, o, ok);
          break;
        }
        if (ok.safe > 0) continue;
        // Anywhere along the lance counts, so a point-blank charge doesn't reach straight past.
        const body = o.character.position.clone().setY(0);
        const lance = new THREE.Line3(p.character.position.clone().setY(0).addScaledVector(fwd(k.heading), BODY), tip.setY(0));
        if (lance.closestPointToPoint(body, true, new THREE.Vector3()).distanceTo(body) > HIT_R + BODY * 0.6) continue;
        // Facing the charge takes it on the shield.
        const toAttacker = p.character.position.clone().sub(o.character.position).setY(0).normalize();
        if (ok.stun <= 0 && fwd(ok.heading).dot(toAttacker) > SHIELD) this.block(p, k, ok);
        else this.hit(p, k, o, ok);
        break;
      }
    }
  }

  private clang(p: MinigamePlayer, k: Knight, o: MinigamePlayer, ok: Knight): void {
    for (const [who, kn, other] of [
      [p, k, o],
      [o, ok, p],
    ] as const) {
      kn.charge = 0;
      kn.speed = 0;
      kn.stun = 0.35;
      kn.knock.copy(who.character.position.clone().sub(other.character.position).setY(0).normalize().multiplyScalar(7));
    }
    const mid = this.tip(p, k).lerp(this.tip(o, ok), 0.5);
    this.spark(mid, 0xffd45a);
    this.game.audio.note('bell', 'E6', 0.25, 0.3);
    this.game.audio.note('bell', 'B6', 0.3, 0.2);
  }

  private block(p: MinigamePlayer, k: Knight, ok: Knight): void {
    k.charge = 0;
    k.speed = 0;
    k.stun = 0.6;
    k.knock.copy(fwd(k.heading).multiplyScalar(-8));
    ok.knock.copy(fwd(k.heading).multiplyScalar(3));
    this.spark(this.tip(p, k).setY(1), 0xfff0d2);
    this.game.audio.note('bell', 'G5', 0.2, 0.3);
    this.game.audio.play('jump');
  }

  private hit(p: MinigamePlayer, k: Knight, o: MinigamePlayer, ok: Knight): void {
    const push = fwd(k.heading).multiplyScalar(9);
    k.charge = 0;
    k.speed *= 0.3;
    ok.hp--;
    ok.stun = STUN;
    ok.safe = SAFE;
    ok.knock.copy(push);
    o.character.setExpression('surprised');
    this.spark(this.tip(p, k).setY(1.2), o.character.def.colors.accent);
    if (ok.hp <= 0) {
      ok.lance.visible = false;
      knockOut(o, push.clone().multiplyScalar(0.6));
      this.game.audio.play('boom');
    } else {
      this.game.audio.play('pop');
    }
  }

  private spark(at: THREE.Vector3, color: number): void {
    this.hype = 1;
    const from = at.clone().setY(Math.max(at.y, 1));
    this.sparks.burst(from, { count: 26, colors: [0xffd45a, 0xfff3c8], speed: 8, up: 2, life: 0.5, size: 0.075, gravity: 12, glow: 2.4 });
    this.sparks.burst(from, { count: 16, colors: [color, 0xb06f38], speed: 5, up: 3, life: 0.9, size: 0.1, gravity: 14 });
  }

  private renderHud(): void {
    const html = this.players
      .map((p) => {
        const hp = this.knights.get(p)!.hp;
        const plumes = hp > 0 ? '♥'.repeat(hp) + '♡'.repeat(HP - hp) : '✖';
        return `<span style="color:${css(p.character.def.colors.accent)}">${plumes}</span>`;
      })
      .join('');
    if (html !== this.lastHud) {
      this.board.innerHTML = html;
      this.lastHud = html;
    }
  }

  animate(dt: number): void {
    super.animate(dt);
    for (const p of this.players) {
      const k = this.knights.get(p)!;
      if (!p.alive) continue;
      // Gallop bounce, lance dips while charging, blink when just hit.
      const bounce = Math.abs(Math.sin(this.t * (6 + k.speed))) * Math.min(1, k.speed / TROT) * 0.18;
      p.character.position.y = bounce;
      k.horse.rotation.x = Math.sin(this.t * (6 + k.speed)) * 0.08 * Math.min(1, k.speed / TROT);
      const lower = k.charge > 0 ? 1 : 0;
      k.lance.rotation.x += ((lower ? 0.08 : -0.35) - k.lance.rotation.x) * Math.min(1, dt * 12);
      k.lance.position.x += ((lower ? 0.15 : 0.4) - k.lance.position.x) * Math.min(1, dt * 12);
      if (dt > 0 && k.speed > 3 && Math.sin(this.t * (6 + k.speed)) > 0.8) {
        const heel = p.character.position.clone().addScaledVector(fwd(k.heading), -0.7).setY(0.12);
        this.sparks.burst(heel, { count: k.charge > 0 ? 3 : 1, colors: [0xd9a866, 0xc08f52], speed: 1.4, up: 1.2, life: 0.6, size: 0.12, gravity: 2.5, drag: 2 });
      }
      p.character.visible = k.safe <= 0 || Math.floor(k.safe * 14) % 2 === 0;
    }
    this.hype += (0.2 - this.hype) * Math.min(1, dt * 1.2);
    this.yard.tick(this.t, this.hype);
    this.sparks.tick(dt);
  }

  protected standing(p: MinigamePlayer): number | number[] {
    return this.knights.get(p)!.hp;
  }

  timeout(): number[] {
    // Most plumes left among those still riding.
    const live = this.alive;
    const best = Math.max(...live.map((p) => this.knights.get(p)!.hp));
    return live.filter((p) => this.knights.get(p)!.hp === best).map((p) => p.seat);
  }
}

export const knightJoust: MinigameDef = {
  id: 'knightjoust',
  name: 'Knight Joust',
  kind: 'ffa',
  duel: true,
  song: joustTheme,
  rules: 'Saddle up your hobby horse! Press A to lower your lance and charge. Face a charge to block it with your shield, so strike from the side. Each hit costs a heart; lose all three and you’re unhorsed. Last knight riding wins.',
  controls: 'Stick: steer · A: charge',
  create: () => new KnightJoust(),
};
