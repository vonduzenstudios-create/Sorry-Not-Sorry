import * as THREE from 'three';
import { raftTheme } from '../audio/songs/volleyRaftThemes';
import { css, Palette } from '../render/palette';
import { toon } from '../render/toon';
import { scorePanel } from './common';
import { aimSun, boulder, Burst, daylight, Drift, scatterStrips, smooth, water, type Spot } from './landscape';
import { makeCamp, makeDrum, makeFinish, makeMill, makePaddle, makePennants, makeRaft, makeValley, makeWoods, type River } from './raftrallyProps';
import { Minigame, type MinigameDef, type MinigamePlayer } from './types';

/** River length; rafts start at z = 0 and race toward -Z. */
const COURSE = 150;
const LANE_X = 4;
/** How far a raft can drift from its lane's middle. */
const DRIFT = 2.2;
const RAFT_W = 1;
const RAFT_L = 1.4;
const ROCK_R = 0.55;
/** The drum beat: strokes on it, together, go fastest. */
const BEAT = 0.75;
const STROKE = 1.7;
const SYNC_BONUS = 2;
const SYNC_WINDOW = 0.22;
const COOLDOWN = 0.25;
const DRAG = 0.9;
const CURRENT = 1;
const STEER = 3.2;

interface Raft {
  team: number;
  group: THREE.Group;
  paddles: THREE.Group[];
  drum: THREE.Mesh;
  flash: THREE.Mesh;
  z: number;
  x: number;
  v: number;
  bump: number;
  hit: Set<number>;
  /** CPU crews decide once per rock whether they spot it in time. */
  dodge: Map<number, boolean>;
  crew: MinigamePlayer[];
}

/**
 * 2 vs 2 river race. Each teammate paddles one side of the raft: stroke with A
 * on the drum beat, and stroke together for a big surge. Steer around rocks.
 */
class RaftRally extends Minigame {
  readonly timeLimit = 40;
  private rafts: Raft[] = [];
  private rocks: { x: number; z: number }[] = [];
  private clock = 0;
  private lastBeat = -1;
  private board!: HTMLDivElement;
  private teamColors: number[] = [];
  private done = false;
  private sun!: THREE.DirectionalLight;
  private water!: THREE.Mesh;
  private wheel!: THREE.Mesh;
  private spray!: Burst;
  private probe = new THREE.PerspectiveCamera();
  private look = new THREE.Vector3(0, 0, -6);
  /** Autumn leaves blowing across the river, carried along with the camera. */
  private leaves = new Drift(90, [-13, 0, -22], [13, 8, 6], [1.1, -0.7, 0.4], { color: 0xffa23a, size: 0.13, opacity: 0.95 });

  protected setup(): void {
    this.sun = daylight(this.scene, { top: 0x4f9be8, bottom: 0xffe3c0, clouds: 1, sun: [9, 13, 5], sunColor: 0xffe9c4, intensity: 3, reach: 22, haze: [38, 120], fill: [0xd4e6ff, 0xc99a5e, 0.6] });
    const river: River = { spit: LANE_X - DRIFT - RAFT_W - 0.3, bank: LANE_X + DRIFT + RAFT_W + 0.3, end: -COURSE };
    this.scene.add(makeValley(river), makeWoods(river), makeCamp(river, 0), makeCamp(river, 2));
    const mill = makeMill();
    this.wheel = mill.wheel;
    this.scene.add(mill.group, mill.wheel, this.leaves.points);

    // Rocks: one layout, copied into both lanes so it's fair.
    const r = this.game.rng;
    for (let z = -16; z > -COURSE + 8; z -= r.range(9, 13)) {
      this.rocks.push({ x: r.range(-DRIFT + 0.6, DRIFT - 0.6), z });
    }
    const stones: Spot[] = [];
    for (const lane of [-1, 1]) for (const rock of this.rocks) stones.push({ at: [lane * LANE_X + rock.x, 0.08, rock.z], ry: rock.z * 7, s: [ROCK_R * 1.08, ROCK_R * 1.15, ROCK_R * 1.08] });
    this.scene.add(scatterStrips(boulder(2, 0x77717f, 0x6f8a3c), stones));

    // Water breaks white around every rock, trails downstream and laces the banks.
    this.water = water(null, {
      x: [-8.4, 8.4],
      z: [-COURSE - 58, 24],
      cells: [70, 900],
      y: -0.1,
      shallow: 0x2fb5b0,
      deep: 0x0d5f78,
      flow: [0, -2.6],
      chop: 0.3,
      foam: (x, z) => {
        const a = Math.abs(x);
        let f = Math.max(smooth(a, river.bank - 0.75, river.bank + 0.1) * 0.55, (1 - smooth(a, river.spit + 0.05, river.spit + 0.6)) * 0.5);
        for (const rock of this.rocks) {
          const dz = rock.z - z;
          if (dz < -1.6 || dz > 4.5) continue;
          const dx = a === x ? x - LANE_X - rock.x : x + LANE_X - rock.x;
          const ring = 1 - smooth(Math.hypot(dx, dz), ROCK_R * 0.9, ROCK_R + 0.55);
          const wake = dz > 0 ? (1 - smooth(Math.abs(Math.abs(dx) - 0.35 - dz * 0.12), 0.05, 0.5)) * (1 - smooth(dz, 0.8, 4.5)) * 0.85 : 0;
          f = Math.max(f, ring, wake);
        }
        return f;
      },
    });
    this.scene.add(this.water);

    const gate = makeFinish(LANE_X + 2.8);
    gate.position.z = -COURSE;
    this.scene.add(gate, makePennants(LANE_X + 2.8, -COURSE + 0.3));
    this.spray = new Burst(new THREE.IcosahedronGeometry(1, 1), toon(0xffffff, { roughness: 0.1 }), 160, 13, -0.15);
    this.scene.add(this.spray.mesh);

    this.teamColors = [0, 1].map((t) => this.players.find((p) => p.team === t)!.character.def.colors.accent);
    for (const team of [0, 1]) {
      const crew = this.players.filter((p) => p.team === team);
      const group = new THREE.Group();
      const drum = makeDrum(0xc23b36);
      drum.position.set(0, 0.42, -RAFT_L + 0.35);
      group.add(makeRaft(this.teamColors[team], RAFT_L), drum);
      const flash = new THREE.Mesh(new THREE.RingGeometry(1.6, 1.95, 64), new THREE.MeshBasicMaterial({ color: Palette.yellow, transparent: true, opacity: 0 }));
      flash.rotation.x = -Math.PI / 2;
      flash.position.y = 0.05;
      group.add(flash);

      const paddles: THREE.Group[] = [];
      crew.forEach((p, i) => {
        const sx = crew.length === 1 ? 0 : i === 0 ? -1 : 1;
        p.character.position.set(sx * 0.5, 0.25, 0.1);
        p.character.rotation.y = Math.PI;
        group.add(p.character);
        const paddle = new THREE.Group();
        paddle.add(makePaddle(this.teamColors[team]));
        paddle.position.set((sx || 1) * 1.15, 1.1, 0.1);
        paddle.rotation.z = (sx || 1) * 0.35;
        group.add(paddle);
        paddles.push(paddle);
        p.data.since = 9;
        p.data.swing = 0;
        p.data.next = BEAT + this.game.rng.range(-0.1, 0.1);
        p.data.jitter = this.game.rng.range(0.03, 0.16);
      });
      group.position.set(sideX(team), 0.15, 0);
      this.scene.add(group);
      this.rafts.push({ team, group, paddles, drum, flash, z: 0, x: 0, v: 0, bump: 0, hit: new Set(), dodge: new Map(), crew });
    }

    this.board = scorePanel(this.overlay);
    this.updateCamera(1);
    this.renderScore();
  }

  private renderScore(): void {
    this.board.innerHTML = this.rafts
      .map((raft) => {
        const pct = THREE.MathUtils.clamp(Math.round((-raft.z / COURSE) * 100), 0, 100);
        return `<span style="color:${css(this.teamColors[raft.team])};-webkit-text-stroke:1px #2b2440">⛵ ${pct}%</span>`;
      })
      .join('<span>·</span>');
  }

  private updateCamera(k: number): void {
    const lead = Math.min(...this.rafts.map((r) => r.z));
    const trail = Math.max(...this.rafts.map((r) => r.z));
    const mid = (lead + trail) / 2;
    const spread = trail - lead;
    // Pull back and up until the trailing raft and its crew stay in shot.
    const probe = this.probe.copy(this.camera);
    const back = this.rafts.find((r) => r.z === trail)!;
    const target = new THREE.Vector3();
    const look = new THREE.Vector3();
    const at = new THREE.Vector3();
    for (let extra = 0; extra < 30; extra += 1) {
      target.set(0, 8 + spread * 0.3 + extra * 0.6, mid + 11 + spread * 0.25 + extra);
      look.set(0, 0, target.z - 17 - spread * 0.1 - extra * 0.4);
      probe.position.copy(target);
      probe.lookAt(look);
      probe.updateMatrixWorld();
      at.set(back.group.position.x, 0, trail + RAFT_L).project(probe);
      if (at.y > -0.8) break;
    }
    this.camera.position.lerp(target, k);
    this.look.lerp(look, k);
    this.camera.lookAt(this.look);
  }

  private stroke(raft: Raft, p: MinigamePlayer): void {
    const power = THREE.MathUtils.clamp((p.data.since as number) / BEAT, 0.25, 1);
    p.data.since = 0;
    p.data.swing = 1;
    const side = p.character.position.x < 0 ? -1 : 1;
    this.splash(raft, side * 1.35, 0.3, 7);
    raft.v += STROKE * power;
    const mate = raft.crew.find((o) => o !== p);
    if (mate && (mate.data.since as number) < SYNC_WINDOW) {
      raft.v += SYNC_BONUS * power;
      (raft.flash.material as THREE.MeshBasicMaterial).opacity = 1;
      raft.flash.scale.setScalar(0.6);
      this.game.audio.play('coin');
      for (const c of raft.crew) c.character.setExpression('happy');
    } else {
      this.game.audio.play('select');
    }
  }

  /** Spray at a spot on the raft (raft-relative). */
  private splash(raft: Raft, x: number, z: number, n: number): void {
    const at = raft.group.position;
    this.spray.emit(new THREE.Vector3(at.x + x, 0, at.z + z), n, { color: [0xffffff, 0xbdf0f0], speed: 1.8, up: 3.2, size: 0.07, life: 0.7, spread: 0.18, push: [0, 0, -raft.v * 0.5] });
  }

  /** CPU crews steer away from the next rock in their path. */
  private cpuSteer(raft: Raft): number {
    const ahead = this.rocks
      .map((rock, i) => ({ rock, i }))
      .find(({ rock }) => rock.z < raft.z + RAFT_L && rock.z > raft.z - 12);
    if (!ahead) return THREE.MathUtils.clamp(-raft.x, -1, 1) * 0.3;
    const { rock, i } = ahead;
    if (!raft.dodge.has(i)) raft.dodge.set(i, this.game.rng.next() < 0.8);
    if (!raft.dodge.get(i)) return 0;
    const dx = raft.x - rock.x;
    if (Math.abs(dx) > RAFT_W + ROCK_R + 0.3) return 0;
    let dir = dx >= 0 ? 1 : -1;
    // Pinned against the bank: go round the other way.
    if (Math.abs(rock.x + dir * (RAFT_W + ROCK_R + 0.3)) > DRIFT) dir = -dir;
    return dir;
  }

  play(dt: number): void {
    if (this.done) return;
    this.clock += dt;
    const beat = Math.floor(this.clock / BEAT);
    if (beat !== this.lastBeat) {
      this.lastBeat = beat;
      for (const raft of this.rafts) raft.drum.scale.set(1.35, 1.6, 1.35);
      this.game.audio.note('triangle', 'D3', 0.08, 0.18);
    }

    for (const raft of this.rafts) {
      let steer = 0;
      let human = false;
      for (const p of raft.crew) {
        p.data.since = (p.data.since as number) + dt;
        let go: boolean;
        if (p.controller) {
          human = true;
          steer += p.controller.stickX;
          go = p.controller.pressed('a');
        } else {
          go = this.clock >= (p.data.next as number);
          if (go) {
            const j = p.data.jitter as number;
            p.data.next = (Math.floor(this.clock / BEAT) + 1) * BEAT + this.game.rng.range(-j, j);
          }
        }
        if (go && (p.data.since as number) >= COOLDOWN) this.stroke(raft, p);
      }
      if (!human) steer = this.cpuSteer(raft);
      steer = THREE.MathUtils.clamp(steer, -1, 1);

      raft.v *= Math.exp(-DRAG * dt);
      raft.bump = Math.max(0, raft.bump - dt);
      raft.z -= (raft.v + CURRENT) * dt;
      raft.x = THREE.MathUtils.clamp(raft.x + steer * STEER * dt, -DRIFT, DRIFT);

      this.rocks.forEach((rock, i) => {
        if (raft.hit.has(i)) return;
        if (Math.abs(rock.x - raft.x) < RAFT_W + ROCK_R && Math.abs(rock.z - raft.z) < RAFT_L + ROCK_R) {
          raft.hit.add(i);
          raft.v = -1.5;
          raft.bump = 0.6;
          this.game.audio.play('boom');
          this.splash(raft, rock.x - raft.x, rock.z - raft.z, 40);
          for (const c of raft.crew) c.character.setExpression('surprised');
        }
      });

      raft.group.position.x = sideX(raft.team) + raft.x;
      raft.group.position.z = raft.z;
      raft.group.rotation.y = -steer * 0.15 + Math.sin(raft.bump * 25) * raft.bump * 0.3;

      if (raft.z <= -COURSE) {
        this.done = true;
        this.game.audio.play('star');
        for (const p of this.players) {
          const won = p.team === raft.team;
          p.character.pose = won ? 'cheer' : 'sulk';
          p.character.setExpression(won ? 'happy' : 'sad');
        }
        this.finish(raft.crew);
        break;
      }
    }
    this.renderScore();
  }

  animate(dt: number): void {
    super.animate(dt);
    for (const raft of this.rafts) {
      raft.group.position.y = 0.15 + Math.sin(this.t * 3 + raft.team * 1.7) * 0.05;
      raft.group.rotation.z = Math.sin(this.t * 2.3 + raft.team) * 0.04;
      raft.drum.scale.lerp(new THREE.Vector3(1, 1, 1), Math.min(1, dt * 10));
      const fm = raft.flash.material as THREE.MeshBasicMaterial;
      fm.opacity = Math.max(0, fm.opacity - dt * 2.5);
      raft.flash.scale.multiplyScalar(1 + dt * 1.5);
      raft.crew.forEach((p, i) => {
        const swing = Math.max(0, (p.data.swing as number) - dt * 2.5);
        p.data.swing = swing;
        // Dig the blade in and sweep it back.
        raft.paddles[i].rotation.x = -Math.sin(swing * Math.PI) * 0.9;
        if (!this.done) p.character.pose = swing > 0 ? 'walk' : 'idle';
      });
    }
    this.updateCamera(Math.min(1, dt * 3));
    const z = this.camera.position.z;
    aimSun(this.sun, new THREE.Vector3(0, 0, z - 15));
    this.leaves.points.position.z = z - 8;
    this.leaves.update(dt);
    this.spray.update(dt);
    this.wheel.rotation.x -= dt * 0.8;
    (this.water.userData.time as { value: number }).value += dt;
  }

  protected standing(p: MinigamePlayer): number | number[] {
    return -this.rafts.find((r) => r.crew.includes(p))!.z;
  }

  timeout(): number[] {
    const [a, b] = this.rafts;
    if (Math.abs(a.z - b.z) < 0.5) return [];
    const lead = a.z < b.z ? a : b;
    return lead.crew.map((p) => p.seat);
  }
}

const sideX = (team: number) => (team === 0 ? -LANE_X : LANE_X);

export const raftRally: MinigameDef = {
  id: 'raftrally',
  name: 'Raft Rally',
  kind: '2v2',
  song: raftTheme,
  rules: 'Race your raft downriver! Press A to paddle on the drum beat, and stroke at the same time as your partner for a big surge. Steer around the rocks!',
  controls: 'A: paddle · Stick: steer',
  create: () => new RaftRally(),
};
