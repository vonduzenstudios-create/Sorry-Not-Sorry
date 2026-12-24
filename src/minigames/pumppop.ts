import * as THREE from 'three';
import { pumpTheme } from '../audio/songs/minigameThemes';
import { css } from '../render/palette';
import { toon } from '../render/toon';
import { cpuMash, scorePanel, topScorers } from './common';
import { Burst, daylight, scatter } from './landscape';
import { makeBalloon, makeFootlight, makeKnot, makeNeedle, makePlunger, makePump, makeStageCloud, makeStageSun, makeTheatre, makeWings } from './pumppopProps';
import { Minigame, type MinigameDef, type MinigamePlayer } from './types';

/** Pumps needed to pop a balloon. */
const FULL = 32;
/** Air lost per second, so steady pumping beats bursts. */
const LEAK = 2.2;
const SPACING = 3.4;

interface Rig {
  balloon: THREE.Mesh;
  plunger: THREE.Mesh;
  knot: THREE.Mesh;
  needle: THREE.Mesh;
  /** Plunger travel animation, 1 right after a pump. */
  push: number;
  popped: boolean;
}

/**
 * Mash A to work the pump and blow up your balloon. It leaks a little, so
 * don't stop! First balloon to pop wins.
 */
class PumpPumpPop extends Minigame {
  readonly timeLimit = 25;
  private rigs = new Map<MinigamePlayer, Rig>();
  private board!: HTMLDivElement;
  private sun = makeStageSun();
  private clouds: THREE.Mesh[] = [];
  private shreds!: Burst;
  private confetti!: Burst;

  protected setup(): void {
    daylight(this.scene, { top: 0x2a1b4a, bottom: 0x6b3a5e, clouds: 0, sun: [5, 11, 12], sunColor: 0xffe2b8, intensity: 2.7, reach: 13, fill: [0xffd9b0, 0x7a3a50, 0.55] });
    this.scene.add(makeTheatre(), makeWings());
    this.sun.position.set(0, 3.1, -5.35);
    this.sun.scale.setScalar(1.25);
    this.scene.add(this.sun);
    [[-5.6, 5.2, -4.7, 0], [-2.7, 6.1, -4.95, 1], [3.3, 5.9, -4.95, 0], [6.1, 4.7, -4.7, 1]].forEach(([x, y, z, kind]) => {
      const cloud = makeStageCloud(kind);
      cloud.position.set(x, y, z);
      cloud.userData.x = x;
      this.scene.add(cloud);
      this.clouds.push(cloud);
    });
    this.scene.add(scatter(makeFootlight(), Array.from({ length: 13 }, (_, i) => ({ at: [-9.6 + i * 1.6, 0, 3.75] }))));
    // The footlights' warmth, gathered into two cheap lamps.
    for (const x of [-4.5, 4.5]) {
      const lamp = new THREE.PointLight(0xffb060, 5, 12, 1.6);
      lamp.position.set(x, 0.9, 4.3);
      this.scene.add(lamp);
    }
    this.shreds = new Burst(new THREE.TetrahedronGeometry(1).scale(1, 0.18, 0.6), toon(0xffffff, { roughness: 0.2 }), 120, 16, 0.04);
    this.confetti = new Burst(new THREE.BoxGeometry(1, 0.06, 0.6), toon(0xffffff, { roughness: 0.4 }), 160, 5, 0.03, 1.6);
    this.scene.add(this.shreds.mesh, this.confetti.mesh);

    const n = this.players.length;
    this.players.forEach((p, i) => {
      const x = (i - (n - 1) / 2) * SPACING;
      p.character.position.set(x - 0.6, 0, 1.2);
      p.character.rotation.y = 0.5;
      p.data.air = 0;
      // CPUs mash at their own pace for the whole game.
      p.data.rate = 6 + this.game.rng.next() * 2.6;

      const color = p.character.def.colors.accent;
      const pump = makePump(color);
      pump.position.set(x + 0.4, 0, 1.2);
      const plunger = makePlunger(color);
      plunger.position.set(x + 0.4, 1.1, 1.2);
      const needle = makeNeedle();
      needle.position.set(x + 0.4, 0.72, 1.565);
      const balloon = makeBalloon(color);
      balloon.position.set(x + 1.4, 1, 0.8);
      const knot = makeKnot(color);
      knot.position.set(x + 1.4, 0.22, 0.8);
      this.scene.add(pump, plunger, needle, balloon, knot);
      this.rigs.set(p, { balloon, plunger, knot, needle, push: 0, popped: false });
      this.size(p);
    });

    this.camera.position.set(0, 4.5, 13);
    this.camera.lookAt(0, 1.8, 0);
    this.board = scorePanel(this.overlay);
    this.renderScore();
  }

  private size(p: MinigamePlayer): void {
    const rig = this.rigs.get(p)!;
    const s = 0.25 + (p.data.air as number) / FULL;
    rig.balloon.scale.set(s, s * 1.12, s);
    rig.balloon.position.y = 0.25 + s * 1.12;
    rig.needle.rotation.z = 2.2 - Math.min(1, (p.data.air as number) / FULL) * 4.4;
  }

  private renderScore(): void {
    this.board.innerHTML = this.players
      .map((p) => `<span style="color:${css(p.character.def.colors.accent)}">${Math.min(100, Math.round(((p.data.air as number) / FULL) * 100))}%</span>`)
      .join('');
  }

  private pop(p: MinigamePlayer): void {
    const rig = this.rigs.get(p)!;
    rig.popped = true;
    rig.balloon.visible = false;
    rig.knot.visible = false;
    this.game.audio.play('pop');
    this.game.audio.play('boom');
    const color = p.character.def.colors.accent;
    const at = rig.balloon.position;
    this.shreds.emit(at, 70, { color: [color, new THREE.Color(color).multiplyScalar(0.55).getHex()], speed: 9, up: 3, size: 0.2, life: 1.8, spread: 0.7 });
    this.confetti.emit(at, 110, { color: [0xffd25a, 0xff5b6e, 0x3fc7c0, 0xfff6e2, color], speed: 7, up: 5, size: 0.13, life: 3.4, spread: 0.5 });
  }

  play(dt: number): void {
    for (const p of this.players) {
      const rig = this.rigs.get(p)!;
      const pumped = p.controller ? p.controller.pressed('a') : cpuMash(p, p.data.rate as number, dt);
      let air = Math.max(0, (p.data.air as number) - LEAK * dt);
      if (pumped) {
        air += 1;
        rig.push = 1;
        p.character.pose = 'jump';
        this.game.audio.note('square', ['C5', 'E5', 'G5'][Math.floor(air) % 3], 0.04, 0.08);
      }
      p.data.air = air;
      this.size(p);
      if (air >= FULL && !rig.popped) {
        this.pop(p);
        for (const o of this.players) {
          o.character.pose = o === p ? 'cheer' : 'sulk';
          o.character.setExpression(o === p ? 'happy' : 'surprised');
        }
        this.finish([p]);
        return;
      }
      // Wobble harder the closer it gets to popping.
      const nerves = air / FULL;
      rig.balloon.rotation.z = Math.sin(this.t * (8 + nerves * 30)) * 0.05 * nerves;
      p.character.setExpression(nerves > 0.75 ? 'surprised' : 'determined');
    }
    this.renderScore();
  }

  animate(dt: number): void {
    super.animate(dt);
    for (const [p, rig] of this.rigs) {
      rig.push = Math.max(0, rig.push - dt * 7);
      rig.plunger.position.y = 1.1 - rig.push * 0.45;
      if (rig.push < 0.4 && p.character.pose === 'jump') p.character.pose = 'idle';
    }
    this.sun.rotation.z += dt * 0.12;
    this.clouds.forEach((c, i) => void (c.position.x = (c.userData.x as number) + Math.sin(this.t * 0.4 + i * 1.9) * 0.35));
    this.shreds.update(dt);
    this.confetti.update(dt);
  }

  protected standing(p: MinigamePlayer): number | number[] {
    return p.data.air as number;
  }

  timeout(): number[] {
    return topScorers(this.players, (p) => Math.round(p.data.air as number), 0);
  }
}

export const pumpPumpPop: MinigameDef = {
  id: 'pumppop',
  name: 'Pump Pump Pop',
  kind: 'ffa',
  duel: true,
  song: pumpTheme,
  rules: 'Mash A to pump up your balloon. It leaks, so keep going! First balloon to pop wins.',
  controls: 'A: pump (mash!)',
  create: () => new PumpPumpPop(),
};
