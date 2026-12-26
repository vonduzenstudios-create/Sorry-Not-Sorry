import * as THREE from 'three';
import { peekabooTheme } from '../audio/songs/minigameThemes';
import { css } from '../render/palette';
import { blend, block, ellipsoid, limb, ripple, type V3 } from '../render/sculpt';
import { DIRS, dirPressed, scorePanel, type Dir } from './common';
import { arrowSign, brass, BRASS, buildSet, Bursts, bumps, dice, glowLight, iron, IRON, lantern, light, Motes, pine, rich, terrain, tintArrow, type Stage } from './stagecraft';
import { Minigame, type MinigameDef, type MinigamePlayer } from './types';

const ROUNDS = 5;
const PICK_TIME = 2.4;
const REVEAL_TIME = 2.2;
const ROT: Record<Dir, number> = { up: 0, right: -Math.PI / 2, down: Math.PI, left: Math.PI / 2 };
const FACE: Record<Dir, number> = { up: Math.PI, right: Math.PI / 2, down: 0, left: -Math.PI / 2 };

type Phase = 'pick' | 'reveal';

/** Clipped hedge block with a soft leafy surface. */
function hedge(m: Stage, x: number, z: number, w: number, h: number, d: number, seed: number, turn = 0): void {
  const lit = new THREE.Color(0x5aa66a);
  const s = ripple(block([0, h / 2 - 0.2, 0], [w / 2, h / 2 + 0.2, d / 2], 0.22), (a, b, c) => (Math.sin(a * 6 + seed) * Math.sin(b * 6.4) * Math.sin(c * 6 - seed) + Math.sin(a * 11 + c * 9 + b * 7) * 0.45) * 0.05);
  m.sculpt(s, 0x1f5a45, { cell: 0.11, min: [-w / 2 - 0.1, -0.1, -d / 2 - 0.1], max: [w / 2 + 0.1, h + 0.1, d / 2 + 0.1], at: [x, 0, z], rot: [0, turn, 0], finish: 'foliage', paint: (c, _a, b) => void c.lerp(lit, THREE.MathUtils.smoothstep(b / h, 0.55, 1) * 0.6) });
}

/** Topiary owl keeping watch, 2.4 tall. */
function owl(m: Stage): void {
  m.add(new THREE.CylinderGeometry(0.55, 0.42, 0.7, 32), 0x9a5a48, { at: [0, 0.35, 0], finish: 'stone' });
  m.add(new THREE.TorusGeometry(0.56, 0.07, 12, 36), 0xb06a54, { at: [0, 0.68, 0], rot: [Math.PI / 2, 0, 0], finish: 'stone' });
  const shape = ripple(
    blend(0.12, ellipsoid([0, 1.3, 0], [0.55, 0.72, 0.5]), ellipsoid([0, 2, 0.03], [0.5, 0.42, 0.45]), limb([-0.3, 2.25, 0], [-0.44, 2.62, 0], 0.13, 0.03), limb([0.3, 2.25, 0], [0.44, 2.62, 0], 0.13, 0.03), ellipsoid([-0.5, 1.3, -0.02], [0.17, 0.5, 0.32]), ellipsoid([0.5, 1.3, -0.02], [0.17, 0.5, 0.32])),
    (x, y, z) => (Math.sin(x * 13) * Math.sin(y * 13) * Math.sin(z * 13) + Math.sin(x * 23 + y * 17)) * 0.018,
  );
  m.sculpt(shape, 0x2f7a52, { cell: 0.055, min: [-0.75, 0.55, -0.6], max: [0.75, 2.7, 0.6], finish: 'foliage' });
  for (const s of [-1, 1]) {
    m.add(new THREE.SphereGeometry(0.17, 26, 18), 0xffd55a, { at: [s * 0.19, 2.04, 0.39], scale: [1, 1, 0.45], glow: 1.1 });
    m.add(new THREE.SphereGeometry(0.08, 20, 14), 0x141026, { at: [s * 0.18, 2.04, 0.455], scale: [1, 1, 0.4], roughness: 0.05 });
  }
  m.add(new THREE.ConeGeometry(0.075, 0.2, 16), 0xf0a030, { at: [0, 1.9, 0.5], rot: [Math.PI * 0.85, 0, 0], roughness: 0.3 });
}

/** Wrought-iron lamp post, 3.2 tall. */
function lampPost(m: Stage): void {
  m.add(new THREE.CylinderGeometry(0.2, 0.27, 0.28, 28), IRON, { at: [0, 0.14, 0], ...iron });
  m.add(new THREE.CylinderGeometry(0.055, 0.085, 2.4, 20), IRON, { at: [0, 1.45, 0], ...iron });
  for (const y of [0.45, 1.3, 2.35]) m.add(new THREE.SphereGeometry(0.11, 20, 14), IRON, { at: [0, y, 0], scale: [1, 0.55, 1], ...iron });
  for (const s of [-1, 1]) m.tube([[0, 2.1, 0], [s * 0.26, 2.25, 0], [s * 0.3, 2.5, 0], [s * 0.18, 2.52, 0]], 0.024, IRON, iron);
  m.put([0, 2.6, 0], 0.4, 1.25, () => lantern(m, 0xffa940));
}

/** Sawn log to stand on: ringed top, bark sides. Radius 0.86, 0.3 tall. */
function stump(m: Stage, seed: number): void {
  const bark = ripple((x, y, z) => {
    const d = Math.hypot(x, z) - (0.86 - y * 0.12);
    return Math.max(d, y - 0.27, -y - 0.12);
  }, (x, y, z) => {
    const a = Math.atan2(z, x);
    return y > 0.24 ? 0 : (Math.abs(Math.sin(a * 13 + seed + Math.sin(y * 9) * 0.3)) - 0.6) * 0.07 + Math.max(0, Math.sin(a * 5 + seed)) * Math.max(0, 0.2 - y) * 0.5;
  });
  m.sculpt(bark, 0x6a4632, { cell: 0.045, min: [-1.08, -0.15, -1.08], max: [1.08, 0.32, 1.08], finish: 'wood' });
  const dark = new THREE.Color(0xb57a42);
  const disc = new THREE.RingGeometry(0.001, 0.8, 64, 40);
  m.rough(disc, 0xe8bc7c, { at: [0, 0.296, 0], rot: [-Math.PI / 2, 0, 0], roughness: 0.6, paint: (c, x, y) => void c.lerp(dark, 0.75 * THREE.MathUtils.smoothstep(Math.sin((Math.hypot(x - 0.06, y) + Math.sin(Math.atan2(y, x) * 5 + seed) * 0.012) * 62), 0.1, 0.9)) });
  // Night mushrooms at the foot.
  const r = dice(seed + 30);
  for (let i = 0; i < 6; i++) {
    const a = r(0, 6.28);
    m.put([Math.cos(a) * 1.02, 0, Math.sin(a) * 1.02], 0, r(0.5, 1), () => glowcap(m));
  }
}

function glowcap(m: Stage): void {
  m.add(new THREE.CylinderGeometry(0.035, 0.05, 0.26, 12), 0xe8e4ff, { at: [0, 0.13, 0], glow: 0.25 });
  m.add(new THREE.SphereGeometry(0.15, 22, 12, 0, Math.PI * 2, 0, Math.PI * 0.55), 0x36d6d0, { at: [0, 0.23, 0], scale: [1, 0.8, 1], glow: 0.85 });
  for (let i = 0; i < 5; i++) m.rough(new THREE.SphereGeometry(0.022, 8, 6), 0xeaffff, { at: [Math.cos(i * 1.257) * 0.085, 0.325, Math.sin(i * 1.257) * 0.085], glow: 1.2 });
}

/** The lookout's perch: a carved plinth, 1.2 tall and 1.2 across the top. */
function plinth(m: Stage): void {
  const tone = (i: number) => [0x8d86ac, 0x7f789e, 0x9a93b8][i % 3];
  for (let row = 0; row < 3; row++) {
    for (let i = 0; i < 12; i++) {
      const a = ((i + (row % 2) * 0.5) / 12) * Math.PI * 2;
      const R = 1.2 - row * 0.05;
      m.add(new THREE.BoxGeometry(0.6, 0.31, 0.4), tone(i * 2 + row), { at: [Math.sin(a) * (R - 0.12), 0.2 + row * 0.33, Math.cos(a) * (R - 0.12)], rot: [0, a, 0], finish: 'stone' });
    }
  }
  m.add(new THREE.CylinderGeometry(1.42, 1.5, 0.14, 48), 0x6d668e, { at: [0, 0.06, 0], finish: 'stone' });
  m.add(new THREE.CylinderGeometry(1.24, 1.16, 0.16, 48), 0xa9a2c8, { at: [0, 1.12, 0], finish: 'stone' });
  // A compass inlaid on top and lanterns round the foot.
  for (let i = 0; i < 4; i++) m.rough(new THREE.ConeGeometry(0.17, 0.62, 4), i % 2 ? 0xf0b040 : 0x8c5cf0, { at: [Math.sin((i * Math.PI) / 2) * 0.62, 1.2, Math.cos((i * Math.PI) / 2) * 0.62], rot: [Math.PI / 2, 0, (-i * Math.PI) / 2], scale: [1, 1, 0.05], roughness: 0.2, glow: 0.4 });
  for (const a of [-0.75, 0.75]) m.put([Math.sin(a) * 1.7, 0, Math.cos(a) * 1.7], a, 0.85, () => lantern(m, 0xffa940, BRASS));
  bushy(m, -1.15, -0.4, 0.5);
}

const bushy = (m: Stage, x: number, z: number, s: number) => m.sculpt(ripple(ellipsoid([0, 0.1, 0], [s, s * 0.6, s * 0.7]), (a, b, c) => Math.sin(a * 11) * Math.sin(b * 12) * Math.sin(c * 11) * 0.05), 0x3a7a58, { cell: 0.06, min: [-s - 0.1, -0.1, -s], max: [s + 0.1, s, s], at: [x, 0, z], finish: 'foliage' });

/** Moonlit hedge garden with a flagstone court in the middle. */
function gardenSet(m: Stage): void {
  const court = (x: number, z: number) => Math.hypot(x / 7.2, (z - 0.2) / 4.3) + bumps(x, z) * 0.035;
  const path = new THREE.Color(0x3e3560);
  const ground = terrain(70, 50, 0.32, (x, z) => (court(x, z - 9) > 1.05 ? bumps(x * 0.5, z * 0.5) * 0.12 : 0) - 0.03 + Math.max(0, Math.hypot(x, z - 3) - 17) ** 1.3 * 0.12);
  m.rough(ground, 0x2f6a52, { at: [0, 0, -9], finish: 'foliage', paint: (c, x, _y, z) => void c.lerp(path, 1 - THREE.MathUtils.smoothstep(court(x, z - 9), 0.96, 1.06)) });
  // Crazy paving.
  const r = dice(12);
  const shades = [0x766e9c, 0x827aa8, 0x6a628f, 0x8d85b2];
  for (let i = -8; i <= 8; i++) {
    for (let j = -5; j <= 5; j++) {
      const x = i * 0.92 + (j % 2) * 0.46 + r(-0.06, 0.06);
      const z = j * 0.84 + 0.2 + r(-0.05, 0.05);
      if (court(x, z) > 0.95) continue;
      const n = 6 + Math.floor(r(0, 3));
      const s = new THREE.Shape(Array.from({ length: n }, (_, k) => {
        const a = (k / n) * Math.PI * 2 + r(-0.18, 0.18);
        return new THREE.Vector2(Math.cos(a) * 0.45 * r(0.88, 1.05), Math.sin(a) * 0.41 * r(0.88, 1.05));
      }));
      m.rough(new THREE.ExtrudeGeometry(s, { depth: 0.02, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 2 }), shades[Math.floor(r(0, 4))], { at: [x, -0.045, z], rot: [-Math.PI / 2, 0, 0], finish: 'stone', roughness: 0.6 });
    }
  }
  // Hedge walls stepping back toward the gate.
  hedge(m, -4.6, -4.7, 5.2, 1.9, 1.1, 1);
  hedge(m, 4.6, -4.7, 5.2, 1.9, 1.1, 2);
  hedge(m, -8.3, -2.6, 1.2, 1.7, 5.2, 3, 0.12);
  hedge(m, 8.3, -2.6, 1.2, 1.7, 5.2, 4, -0.12);
  hedge(m, -6.4, -8.4, 7.6, 2.9, 1.3, 5);
  hedge(m, 6.4, -8.4, 7.6, 2.9, 1.3, 6);
  hedge(m, -13, -6.4, 7, 2.6, 1.4, 7, 0.4);
  hedge(m, 13, -6.4, 7, 2.6, 1.4, 8, -0.4);
  // Clipped globes on the hedge ends.
  for (const [x, z, y] of [[-2.4, -4.7, 1.9], [2.4, -4.7, 1.9], [-7, -4.7, 1.9], [7, -4.7, 1.9], [-3, -8.4, 2.9], [3, -8.4, 2.9]]) {
    m.sculpt(ripple(ellipsoid([0, 0, 0], [0.52, 0.52, 0.52]), (a, b, c) => Math.sin(a * 13) * Math.sin(b * 13) * Math.sin(c * 13) * 0.035), 0x34805a, { cell: 0.06, min: [-0.6, -0.6, -0.6], max: [0.6, 0.6, 0.6], at: [x, y + 0.36, z], finish: 'foliage' });
  }
  m.put([-5.6, 0, -2.3], 0.45, 1, () => owl(m));
  m.put([5.6, 0, -2.3], -0.45, 1, () => owl(m));
  m.put([-7.1, 0, 1.7], 0.3, 1, () => lampPost(m));
  m.put([7.1, 0, 1.7], -0.3, 1, () => lampPost(m));
  // Gate between the back hedges.
  for (const s of [-1, 1]) {
    for (let i = 0; i < 6; i++) m.add(new THREE.BoxGeometry(0.72 - (i % 2) * 0.05, 0.56, 0.72 - (i % 2) * 0.05), [0x847ca6, 0x776f99][i % 2], { at: [s * 2.0, 0.28 + i * 0.56, -8.4], finish: 'stone' });
    m.add(new THREE.BoxGeometry(0.95, 0.16, 0.95), 0x9d95be, { at: [s * 2, 3.43, -8.4], finish: 'stone' });
    m.put([s * 2, 3.5, -8.4], 0, 1.2, () => lantern(m, 0xffa940));
    for (let i = 0; i < 6; i++) {
      const x = s * (0.14 + i * 0.27);
      const h = 2.35 + Math.sin(((i + 1) / 7) * Math.PI) * 0.3 - i * 0.06;
      m.add(new THREE.CylinderGeometry(0.025, 0.025, h, 10), IRON, { at: [x, h / 2, -8.4], ...iron });
      m.add(new THREE.ConeGeometry(0.06, 0.2, 12), BRASS, { at: [x, h + 0.08, -8.4], ...brass });
    }
    for (const y of [0.35, 1.7]) m.add(new THREE.BoxGeometry(1.6, 0.06, 0.06), IRON, { at: [s * 0.85, y, -8.4], ...iron });
    m.add(new THREE.TorusGeometry(0.3, 0.025, 8, 30), IRON, { at: [s * 0.82, 1.05, -8.4], ...iron });
  }
  // Woods and hills beyond.
  for (let i = 0; i < 26; i++) {
    const a = -Math.PI * 0.98 + (i / 25) * Math.PI * 0.96;
    const R = 19 + (i % 3) * 2.6;
    // Leave a gap for the moon.
    if (Math.abs(Math.cos(a) * R * 1.15 - 9.5) < 2.6) continue;
    m.put([Math.cos(a) * R * 1.15, 0.2, -4 + Math.sin(a) * R * 0.85], i, 1.4 + r(0, 0.9), () => pine(m, i, 0x24506a));
  }
}

/**
 * 1 vs 3. Everyone secretly points a direction. When the lookout reveals
 * theirs, any runner pointing the same way is caught. The lookout wins by
 * catching all three in five rounds.
 */
class PeekabooPanic extends Minigame {
  readonly timeLimit = 40;
  private phase: Phase = 'pick';
  private timer = 0;
  private round = 0;
  private arrows = new Map<MinigamePlayer, THREE.Mesh>();
  private lamps: THREE.PointLight[] = [];
  private flies!: Motes;
  private puffs!: Bursts;
  /** The first round's call waits for the game to start, so it isn't shown over the preview. */
  private started = false;
  private eyes: THREE.Mesh[] = [];
  private board!: HTMLDivElement;
  private callout!: HTMLDivElement;
  private judged = false;

  private get solo(): MinigamePlayer {
    return this.players.find((p) => p.team === 0)!;
  }

  private get runners(): MinigamePlayer[] {
    return this.players.filter((p) => p.team === 1);
  }

  protected setup(): void {
    light(this.scene, { sky: [0x0d1440, 0x5a4a9c], clouds: 0.35, sun: 0xb9ccff, sunPower: 2.3, from: [-6, 11, 8], fill: [0x8c9cff, 0x4a3a78, 0.75], reach: 14, fog: [0x3d3a80, 22, 70] });
    this.scene.add(buildSet('peek:garden', gardenSet));
    // Moonlight from behind picks everyone out against the hedges.
    const back = new THREE.DirectionalLight(0x9fb8ff, 1.4);
    back.position.set(6, 9, -14);
    this.scene.add(back);
    const moon = buildSet('peek:moon', (m) => {
      const mare = new THREE.Color(0xe0cf96);
      m.rough(new THREE.SphereGeometry(4.4, 64, 48), 0xfff3c8, { roughness: 1, glow: 1, paint: (c, x, y, z) => void c.lerp(mare, THREE.MathUtils.smoothstep(bumps(x * 0.9 + 4, y * 0.9 + z), 0.15, 0.4) * 0.8) });
    });
    moon.castShadow = false;
    (moon.material as THREE.MeshStandardMaterial).fog = false;
    moon.position.set(20, 6.5, -62);
    this.scene.add(moon);
    this.lamps = [[-7.1, 3, 1.7], [7.1, 3, 1.7]].map((at) => glowLight(this.scene, at as unknown as V3, 0xffa850, 16, 11));
    this.lamps.push(glowLight(this.scene, [0, 1.1, 0.1], 0xffa850, 5, 6));
    this.puffs = new Bursts(this.scene, 140);
    this.flies = new Motes(this.scene, 46, 0xd8ff7a, { min: [-9, 0.3, -7], max: [9, 3.6, 5] }, 0.08, 0.045);

    // Somebody is always peeking out of the hedges.
    for (const [x, y, z, s] of [[-3.7, 1.2, -4.1, 1], [5.4, 1.35, -4.1, 0.85], [-5.6, 2.1, -7.7, 1.1], [4.4, 2.2, -7.7, 1], [7.7, 0.9, -1.2, 0.8]]) {
      const eyes = buildSet('peek:eyes', (m) => {
        for (const k of [-1, 1]) {
          m.add(new THREE.SphereGeometry(0.1, 20, 14), 0xf8ffd0, { at: [k * 0.14, 0, 0], scale: [0.9, 1.15, 0.5], glow: 1.3 });
          m.add(new THREE.SphereGeometry(0.045, 14, 10), 0x0c0a1c, { at: [k * 0.125, 0, 0.05], scale: [1, 1.3, 0.4] });
        }
      });
      eyes.castShadow = false;
      eyes.position.set(x, y, z);
      eyes.scale.setScalar(s);
      eyes.userData.size = s;
      this.eyes.push(eyes);
      this.scene.add(eyes);
    }

    const stage = buildSet('peek:plinth', plinth);
    stage.position.set(0, 0, -2.4);
    this.scene.add(stage);
    const solo = this.solo;
    solo.character.position.set(0, 1.2, -2.4);
    solo.character.rotation.y = 0;
    this.addArrow(solo, new THREE.Vector3(0, 3.95, -2.3), 0.55);

    this.runners.forEach((p, i) => {
      const x = (i - 1) * 3.4;
      const pad = buildSet(`peek:stump:${i}`, (m) => stump(m, i * 2));
      pad.position.set(x, 0, 1.6);
      this.scene.add(pad);
      p.character.position.set(x, 0.3, 1.6);
      this.addArrow(p, new THREE.Vector3(x, 2.5, 1.6), 0.4);
    });

    this.camera.position.set(0, 5.5, 11);
    this.camera.lookAt(0, 1.6, -0.4);
    this.board = scorePanel(this.overlay);
    this.callout = document.createElement('div');
    this.callout.className = 'mg-callout';
    this.overlay.appendChild(this.callout);
    this.newRound();
    this.callout.textContent = '';
  }

  private addArrow(p: MinigamePlayer, at: THREE.Vector3, size: number): void {
    const a = arrowSign(size);
    tintArrow(a, rich(p.character.def.colors.accent));
    a.position.copy(at);
    a.visible = false;
    this.scene.add(a);
    this.arrows.set(p, a);
  }

  private newRound(): void {
    this.round++;
    this.phase = 'pick';
    this.timer = 0;
    this.judged = false;
    for (const p of this.players) {
      if (!p.alive) continue;
      // Everyone starts with a random pick, so sitting still is still a gamble.
      p.data.choice = this.game.rng.pick(DIRS);
      p.data.locked = false;
      p.data.lockAt = 0.4 + this.game.rng.next() * (PICK_TIME - 0.8);
      this.arrows.get(p)!.visible = false;
      p.character.pose = 'idle';
      p.character.setExpression('determined');
    }
    this.callout.textContent = `Round ${this.round} of ${ROUNDS}: pick a direction!`;
    this.renderScore();
  }

  private renderScore(): void {
    this.board.innerHTML = this.players
      .map((p) => {
        const c = css(p.character.def.colors.accent);
        if (!p.alive) return `<span style="color:${c};opacity:.4">${p.character.def.name} ✕</span>`;
        const mark = this.phase === 'pick' ? (p.data.locked ? '✓' : '…') : '';
        return `<span style="color:${c}">${p.character.def.name}${p === this.solo ? ' ★' : ''} ${mark}</span>`;
      })
      .join('');
  }

  play(dt: number): void {
    if (!this.started) {
      this.started = true;
      this.callout.textContent = `Round ${this.round} of ${ROUNDS}: pick a direction!`;
    }
    this.timer += dt;
    if (this.phase === 'pick') {
      let changed = false;
      for (const p of this.players) {
        if (!p.alive) continue;
        if (p.controller) {
          const d = dirPressed(p);
          if (d) {
            p.data.choice = d;
            if (!p.data.locked) changed = true;
            p.data.locked = true;
            this.game.audio.play('select');
          }
        } else if (!p.data.locked && this.timer >= (p.data.lockAt as number)) {
          p.data.locked = true;
          changed = true;
        }
        // Spin while picking so nobody can peek.
        p.character.rotation.y += dt * (p.data.locked ? 4 : 9);
      }
      if (changed) this.renderScore();
      if (this.timer >= PICK_TIME) this.reveal();
      return;
    }

    if (!this.judged && this.timer > 0.7) this.judge();
    if (this.timer >= REVEAL_TIME) {
      const left = this.runners.filter((r) => r.alive);
      if (left.length === 0) return this.finish([this.solo]);
      if (this.round >= ROUNDS) return this.runnersWin();
      this.newRound();
    }
  }

  private reveal(): void {
    this.phase = 'reveal';
    this.timer = 0;
    for (const p of this.players) {
      if (!p.alive) continue;
      const d = p.data.choice as Dir;
      const a = this.arrows.get(p)!;
      a.visible = true;
      a.rotation.z = ROT[d];
      a.scale.setScalar(1.4);
      p.character.rotation.y = FACE[d];
    }
    this.callout.textContent = 'Peekaboo!';
    this.game.audio.play('confirm');
    this.renderScore();
  }

  private judge(): void {
    this.judged = true;
    const look = this.solo.data.choice as Dir;
    const caught = this.runners.filter((r) => r.alive && r.data.choice === look);
    for (const r of caught) {
      r.alive = false;
      r.character.pose = 'jump';
      r.character.setExpression('surprised');
      r.data.zap = 0;
    }
    if (caught.length) {
      this.game.audio.play('boom');
      this.solo.character.pose = 'cheer';
      this.callout.textContent = `Caught ${caught.map((r) => r.character.def.name).join(' & ')}!`;
    } else {
      this.game.audio.play('back');
      this.solo.character.setExpression('sad');
      this.callout.textContent = 'Nobody caught!';
      for (const r of this.runners) if (r.alive) r.character.pose = 'cheer';
    }
    this.renderScore();
  }

  animate(dt: number): void {
    super.animate(dt);
    for (const a of this.arrows.values()) a.scale.lerp(new THREE.Vector3(1, 1, 1), Math.min(1, dt * 8));
    // Caught runners shrink into a puff.
    for (const r of this.runners) {
      if (r.alive || r.data.zap === undefined) continue;
      const z = (r.data.zap as number) + dt;
      r.data.zap = z;
      r.character.position.y = 0.3 + z * 2;
      r.character.rotation.y += dt * 10;
      r.character.scale.setScalar(Math.max(0.01, 1 - z * 1.2));
      this.arrows.get(r)!.visible = false;
      if (z > 0.85 && r.character.visible) {
        // Gone in a puff of smoke and glitter, not just blinked out.
        r.character.visible = false;
        this.puff(r.character.position.clone().setY(r.character.position.y + 0.6), r);
      }
    }
    this.lamps.forEach((l, i) => (l.intensity = (i < 2 ? 16 : 5) * (1 + Math.sin(this.t * 7 + i * 2) * 0.05 + Math.sin(this.t * 17 + i) * 0.03)));
    this.flies.update(dt);
    this.puffs.update(dt);
    this.eyes.forEach((e, i) => {
      const beat = (this.t * 0.45 + i * 0.37) % 1;
      const blink = Math.min(1, Math.abs(beat - 0.5) * 30);
      e.scale.y = (e.userData.size as number) * Math.max(0.06, blink);
      e.rotation.y = Math.sin(this.t * 0.6 + i * 2) * 0.4;
    });
  }

  private puff(at: THREE.Vector3, p: MinigamePlayer): void {
    this.puffs.fire(at, [0xe9e4f5, 0xcfc8e6, 0xb3abd0], 22, 3.2, 0.2);
    this.puffs.fire(at, [rich(p.character.def.colors.accent), 0xfff2b0], 12, 4.5, 0.08);
  }

  protected finish(winners: MinigamePlayer[]): void {
    this.callout.textContent = '';
    super.finish(winners);
  }

  /** The whole team wins together; caught runners pop back for the victory pose. */
  private runnersWin(): void {
    for (const r of this.runners) {
      if (r.alive) continue;
      r.data.zap = undefined;
      r.character.scale.setScalar(1);
      r.character.position.y = 0.3;
      r.character.rotation.y = 0;
      r.character.visible = true;
      this.puff(r.character.position.clone().setY(0.9), r);
    }
    this.finish(this.runners);
  }

  timeout(): number[] {
    this.callout.textContent = '';
    if (!this.runners.some((r) => r.alive)) return [this.solo.seat];
    this.runnersWin();
    return this.runners.map((r) => r.seat);
  }
}

export const peekabooPanic: MinigameDef = {
  id: 'peekaboo',
  name: 'Peekaboo Panic',
  kind: '1v3',
  song: peekabooTheme,
  rules: 'Everyone secretly picks a direction. Runners pointing the same way as the lookout get caught! The lookout wins by catching all three in 5 rounds.',
  controls: 'Stick / d-pad: pick a direction',
  create: () => new PeekabooPanic(),
};
