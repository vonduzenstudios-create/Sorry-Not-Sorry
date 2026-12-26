import * as THREE from 'three';
import { face, moveAnim, separate, stick } from './common';
import { buildFarm, buildSaucer, type Saucer } from './sets/farm';
import { Bits } from './scenic';
import { Minigame, type MinigameDef, type MinigamePlayer } from './types';

const RADIUS = 8;
const RUN_SPEED = 5.2;
const UFO_SPEED = 6.3;
/** The beam slows the saucer down while it's on. */
const BEAM_SPEED = 3;
const BEAM_R = 1.3;
/** Seconds inside the beam before a runner is lifted away. */
const LIFT_TIME = 1.0;
const UFO_Y = 5;
/** Runners in the beam move at this share of their speed. */
const BEAM_DRAG = 0.8;

/**
 * 1 vs 3. The solo player flies a saucer and holds A to switch on the tractor
 * beam; anyone caught in it long enough gets beamed up. Runners win if anyone
 * is still on the ground when time runs out.
 */
class BeamMeUp extends Minigame {
  readonly timeLimit = 25;
  private ufo = new THREE.Group();
  private saucer!: Saucer;
  private shadow!: THREE.Mesh;
  private motes!: Bits;
  private scenery!: (t: number) => void;
  private beamOn = false;
  private chasing: MinigamePlayer | null = null;
  private wobble = new THREE.Vector3();
  private wobbleIn = 0;
  /** Looks only: the beam widens on and narrows off instead of blinking. */
  private beamK = 0;
  private board!: HTMLDivElement;

  private get solo(): MinigamePlayer {
    return this.players.find((p) => p.team === 0)!;
  }

  private get runners(): MinigamePlayer[] {
    return this.players.filter((p) => p.team === 1);
  }

  protected setup(): void {
    this.scenery = buildFarm(this.scene, RADIUS);
    this.saucer = buildSaucer(this.ufo, UFO_Y, BEAM_R);
    this.saucer.beam.visible = false;
    // Shows who the saucer is over even with the beam off.
    this.shadow = new THREE.Mesh(new THREE.RingGeometry(BEAM_R - 0.07, BEAM_R, 64), new THREE.MeshBasicMaterial({ color: 0x9affc8, transparent: true, opacity: 0.35, depthWrite: false }));
    this.shadow.rotation.x = -Math.PI / 2;
    this.scene.add(this.shadow);
    this.motes = new Bits(this.scene, 60, { glow: 2.5, gravity: -9 });
    this.ufo.position.set(0, UFO_Y, -5);
    this.scene.add(this.ufo);

    const solo = this.solo;
    solo.character.scale.setScalar(0.55);
    solo.character.position.set(0, 0.2, 0);
    solo.character.rotation.y = 0;
    this.ufo.add(solo.character);

    this.runners.forEach((p, i) => {
      p.character.position.set((i - 1) * 3, 0, 3);
      p.data.caught = 0;
      p.data.vel = new THREE.Vector3();
      // How close CPU runners let the saucer come before they bolt.
      p.data.nerve = 5.5 + this.game.rng.next() * 2.5;
    });
    // Steep enough that the hovering saucer doesn't hide whoever is under it.
    this.camera.position.set(0, 26, 12.5);
    this.camera.lookAt(0, 0.5, -1.2);
    this.board = document.createElement('div');
    this.board.className = 'mg-score panel';
    this.overlay.appendChild(this.board);
    this.renderScore();
  }

  private renderScore(): void {
    const left = this.runners.filter((p) => p.alive).length;
    this.board.textContent = `On the ground: ${left}`;
  }

  /**
   * CPU saucer picks the easiest runner (close, and pinned near the fence),
   * sticks with one it has half lifted, leads by their real movement, and
   * keeps the beam on while they are still under it.
   */
  private cpuSaucer(): { dir: THREE.Vector3; beam: boolean } {
    const at = new THREE.Vector3(this.ufo.position.x, 0, this.ufo.position.z);
    let target: MinigamePlayer | null = null;
    let best = Infinity;
    for (const r of this.runners) {
      if (!r.alive) continue;
      const pos = r.character.position;
      const d = Math.hypot(pos.x - at.x, pos.z - at.z);
      const edge = Math.hypot(pos.x, pos.z) / RADIUS;
      const score = d - edge * 2 - (r.data.caught as number) * 6 - (r === this.chasing ? 1.5 : 0);
      if (score < best) {
        best = score;
        target = r;
      }
    }
    this.chasing = target;
    if (!target) return { dir: new THREE.Vector3(), beam: false };
    const pos = target.character.position;
    const dist = Math.hypot(pos.x - at.x, pos.z - at.z);
    const lead = (target.data.vel as THREE.Vector3).clone().multiplyScalar(Math.min(0.5, dist / UFO_SPEED));
    // A CPU pilot's hand wobbles: it re-reads where to aim every so often.
    this.wobbleIn -= 1 / 60;
    if (this.wobbleIn <= 0) {
      const rng = this.game.rng;
      this.wobbleIn = 0.5 + rng.next() * 0.8;
      const a = rng.next() * Math.PI * 2;
      const m = rng.next() * 0.9;
      this.wobble.set(Math.cos(a) * m, 0, Math.sin(a) * m);
    }
    const dir = pos.clone().add(lead).add(this.wobble).sub(at).setY(0);
    const beam = dist < BEAM_R * (this.beamOn ? 1.05 : 0.8);
    return { dir: dir.length() > 0.15 ? dir.normalize().multiplyScalar(Math.min(1, dir.length() * 2)) : new THREE.Vector3(), beam };
  }

  /** CPU runners flee from the saucer's shadow, and slip along the fence instead of pinning themselves to it. */
  private cpuRunner(p: MinigamePlayer): THREE.Vector3 {
    const pos = p.character.position;
    const away = new THREE.Vector3(pos.x - this.ufo.position.x, 0, pos.z - this.ufo.position.z);
    const d = away.length();
    away.divideScalar(Math.max(d, 0.01));
    const flat = Math.hypot(pos.x, pos.z);
    const out = new THREE.Vector3(pos.x, 0, pos.z).divideScalar(Math.max(flat, 0.01));
    const tangent = new THREE.Vector3(-out.z, 0, out.x);
    if (tangent.dot(away) < 0) tangent.negate();
    // Out by the fence, running straight away just pins you: run along it, curling back in.
    const pin = THREE.MathUtils.smoothstep(flat, RADIUS - 4, RADIUS - 1.2) * Math.max(0, away.dot(out));
    const dir = away.clone().multiplyScalar(1 - pin).addScaledVector(tangent, pin * 1.2).addScaledVector(out, -pin * 0.35);
    // Calm when the saucer is far: amble back toward the open middle.
    const fear = THREE.MathUtils.smoothstep((p.data.nerve as number) - d, 0, 3);
    if (dir.lengthSq() > 0) dir.normalize();
    dir.multiplyScalar(fear);
    if (flat > 3) dir.addScaledVector(out, -(1 - fear) * 0.35);
    if (dir.lengthSq() > 1) dir.normalize();
    return dir.multiplyScalar(0.92);
  }

  play(dt: number): void {
    const solo = this.solo;
    let dir: THREE.Vector3;
    if (solo.controller) {
      dir = stick(solo);
      this.beamOn = solo.controller.down('a');
    } else {
      const ai = this.cpuSaucer();
      dir = ai.dir;
      this.beamOn = ai.beam;
    }
    this.ufo.position.addScaledVector(dir, (this.beamOn ? BEAM_SPEED : UFO_SPEED) * dt);
    const flat = Math.hypot(this.ufo.position.x, this.ufo.position.z);
    if (flat > RADIUS) {
      this.ufo.position.x *= RADIUS / flat;
      this.ufo.position.z *= RADIUS / flat;
    }
    this.ufo.rotation.y += dt * 2;
    this.ufo.position.y = UFO_Y + Math.sin(this.t * 3) * 0.15;
    solo.character.pose = this.beamOn ? 'cheer' : 'idle';

    for (const r of this.runners) {
      const c = r.character;
      if (!r.alive) {
        // Floating up into the saucer.
        if (c.visible) {
          c.position.lerp(new THREE.Vector3(this.ufo.position.x, this.ufo.position.y - 0.4, this.ufo.position.z), Math.min(1, dt * 3));
          c.rotation.y += dt * 8;
          c.scale.multiplyScalar(1 - dt * 1.5);
          if (c.scale.x < 0.15) c.visible = false;
        }
        continue;
      }
      const move = r.controller ? stick(r) : this.cpuRunner(r);
      // The tractor beam drags at your feet, so getting out takes a moment.
      const held = this.beamOn && Math.hypot(c.position.x - this.ufo.position.x, c.position.z - this.ufo.position.z) < BEAM_R;
      const was = c.position.clone();
      c.position.addScaledVector(move, RUN_SPEED * (held ? BEAM_DRAG : 1) * dt);
      const f = Math.hypot(c.position.x, c.position.z);
      if (f > RADIUS - 0.6) c.position.multiplyScalar((RADIUS - 0.6) / f);
      r.data.vel = c.position.clone().sub(was).setY(0).divideScalar(Math.max(dt, 1e-4));
      face(r, move, dt);
      moveAnim(r, move.length());

      const inBeam = this.beamOn && Math.hypot(c.position.x - this.ufo.position.x, c.position.z - this.ufo.position.z) < BEAM_R;
      r.data.caught = inBeam ? (r.data.caught as number) + dt : Math.max(0, (r.data.caught as number) - dt * 1.2);
      c.position.y = Math.min(1.2, (r.data.caught as number) * 1.3);
      if (inBeam) c.setExpression('surprised');
      if ((r.data.caught as number) >= LIFT_TIME) {
        r.alive = false;
        r.data.ground = c.position.clone().setY(0);
        c.pose = 'jump';
        this.game.audio.play('star');
        this.renderScore();
      }
    }
    separate(this.runners.filter((r) => r.alive), 0.45);

    if (this.runners.every((r) => !r.alive)) this.finish([solo]);
  }

  animate(dt: number): void {
    super.animate(dt);
    this.scenery(this.t);
    this.saucer.update(this.t, this.beamOn);
    const on = this.beamOn && !this.winners;
    this.beamK = on ? Math.min(1, this.beamK + dt * 12) : Math.max(0, this.beamK - dt * 9);
    this.saucer.beam.visible = this.beamK > 0.02;
    this.saucer.beam.scale.set(this.beamK, 1, this.beamK);
    this.shadow.position.set(this.ufo.position.x, 0.06, this.ufo.position.z);
    // Bits of straw float up the beam.
    if (this.beamOn && !this.winners) this.motes.burst(this.shadow.position, [0xffe08a, 0xb0ffd8], 1, { speed: 0.3, up: 1, life: 0.9, size: 0.05, spread: BEAM_R });
    this.motes.update(dt);
  }

  /** Time's up with someone still down there: the whole runner team wins. */
  timeout(): number[] {
    for (const r of this.runners) {
      if (r.alive) continue;
      // Beam the caught ones back down for the victory pose.
      r.character.position.copy(r.data.ground as THREE.Vector3);
      r.character.scale.setScalar(1);
      r.character.rotation.set(0, 0, 0);
    }
    return this.runners.map((r) => r.seat);
  }
}

export const beamMeUp: MinigameDef = {
  id: 'beammeup',
  name: 'Beam Me Up',
  kind: '1v3',
  rules: 'The saucer pilot holds A to fire a tractor beam and lift the runners away. Runners win if anyone is still on the ground at the end!',
  controls: 'Pilot: stick to fly, hold A to beam · Runners: stick to run',
  create: () => new BeamMeUp(),
};
