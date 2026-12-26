import * as THREE from 'three';
import { stompTheme } from '../audio/songs/fuseStompThemes';
import type { Button } from '../input/input';
import { css, Palette } from '../render/palette';
import { scorePanel, topScorers } from './common';
import { buildDisco, dancePad, noteBoard, type Disco } from './sets/disco';
import { Bits } from './scenic';
import { Minigame, type MinigameDef, type MinigamePlayer } from './types';

const BPM = 120;
const BEAT = 60 / BPM;
/** The sequencer starts this long after play does. */
const OFFSET = 0.05;
const FIRST_BEAT = 4;
const LAST_BEAT = 76;
/** Seconds a note takes to fall from the top of the lane to the hit ring. */
const LEAD = 1.3;
const PERFECT = 0.07;
const GOOD = 0.16;
const LANE_TOP = 7.4;
const HIT_Y = 2.8;
const SPACING = 3;

type Key = 'a' | 'b' | 'x' | 'y';
const KEYS: readonly Key[] = ['a', 'b', 'x', 'y'];
const KEY_COLORS: Record<Key, number> = { a: 0x1fbf5a, b: 0xf03a3a, x: 0x2f86ff, y: 0xffb310 };
const KEY_NOTES: Record<Key, string> = { a: 'A5', b: 'C6', x: 'E6', y: 'G6' };

type Judgement = 'perfect' | 'good' | 'miss';

interface Note {
  at: number;
  key: Key;
}

interface Lane {
  sprites: THREE.Sprite[];
  judged: (Judgement | null)[];
  /** Index of the first note not yet judged. */
  next: number;
  pad: THREE.Mesh;
  flash: number;
  label: THREE.Sprite;
  labelLife: number;
  ring: THREE.Sprite;
  /** CPU plan: press time and button per note (null = freeze up). */
  plan: { at: number; key: Key | null }[];
}

/** Draws at twice the given size, so the art stays crisp on big screens. */
function canvasTexture(draw: (g: CanvasRenderingContext2D) => void, w = 128, h = 128): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = w * 2;
  canvas.height = h * 2;
  const ctx = canvas.getContext('2d')!;
  ctx.scale(2, 2);
  draw(ctx);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function buttonTexture(key: Key): THREE.CanvasTexture {
  return canvasTexture((g) => {
    // Domed arcade button: dark collar, colored cap lit from above, glossy highlight.
    const disc = (r: number, fill: string | CanvasGradient, y = 64) => {
      g.fillStyle = fill;
      g.beginPath();
      g.arc(64, y, r, 0, Math.PI * 2);
      g.fill();
    };
    disc(62, '#fff4dc');
    disc(57, '#1b1330');
    const cap = g.createRadialGradient(64, 42, 6, 64, 64, 54);
    cap.addColorStop(0, css(new THREE.Color(KEY_COLORS[key]).lerp(new THREE.Color(0xffffff), 0.35).getHex()));
    cap.addColorStop(0.55, css(KEY_COLORS[key]));
    cap.addColorStop(1, css(new THREE.Color(KEY_COLORS[key]).multiplyScalar(0.4).getHex()));
    disc(51, cap);
    g.fillStyle = 'rgba(255,255,255,0.32)';
    g.beginPath();
    g.ellipse(64, 34, 31, 14, 0, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = 'rgba(20,10,40,0.55)';
    g.font = '900 64px system-ui, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(key.toUpperCase(), 64, 72);
    g.fillStyle = css(Palette.cream);
    g.font = '900 64px system-ui, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(key.toUpperCase(), 64, 68);
  });
}

function ringTexture(): THREE.CanvasTexture {
  return canvasTexture((g) => {
    g.lineWidth = 10;
    g.strokeStyle = css(Palette.ink);
    g.beginPath();
    g.arc(64, 64, 56, 0, Math.PI * 2);
    g.stroke();
    g.lineWidth = 5;
    g.strokeStyle = css(Palette.cream);
    g.stroke();
  });
}

function wordTexture(word: string, color: number): THREE.CanvasTexture {
  return canvasTexture(
    (g) => {
      g.font = '900 46px system-ui, sans-serif';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.lineWidth = 12;
      g.lineJoin = 'round';
      g.strokeStyle = css(Palette.ink);
      g.strokeText(word, 128, 40);
      g.fillStyle = css(color);
      g.fillText(word, 128, 40);
    },
    256,
    80,
  );
}

/** One shared note chart: sparse quarter notes that build into eighths. */
function makeChart(rand: () => number): Note[] {
  const notes: Note[] = [];
  let last: Key = 'a';
  for (let b = FIRST_BEAT; b < LAST_BEAT; b++) {
    const progress = (b - FIRST_BEAT) / (LAST_BEAT - FIRST_BEAT);
    const onBeat = progress < 0.2 ? b % 2 === 0 : rand() < 0.75 + progress * 0.2;
    const offBeat = progress > 0.35 && rand() < (progress - 0.3) * 0.7;
    for (const [hit, half] of [
      [onBeat, 0],
      [offBeat, 0.5],
    ] as const) {
      if (!hit) continue;
      // Mostly change buttons, sometimes repeat for a double tap.
      const key: Key = rand() < 0.25 ? last : KEYS[Math.floor(rand() * 4)];
      last = key;
      notes.push({ at: OFFSET + (b + half) * BEAT, key });
    }
  }
  return notes;
}

/**
 * Button notes fall down each dancer's lane in time with the disco beat.
 * Press the matching button as it crosses the ring: Perfect scores 3, Good
 * scores 1, and a streak of ten adds a bonus. Best score when the song ends wins.
 */
class BoogieStomp extends Minigame {
  readonly timeLimit = 42;
  private chart: Note[] = [];
  private lanes = new Map<MinigamePlayer, Lane>();
  private board!: HTMLDivElement;
  private disco!: Disco;
  private sparks!: Bits;
  private clock = 0;
  private beat = -1;
  private readonly words: Record<Judgement, THREE.CanvasTexture> = {
    perfect: wordTexture('PERFECT!', Palette.yellow),
    good: wordTexture('GOOD', Palette.mint),
    miss: wordTexture('MISS', Palette.rose),
  };

  protected setup(): void {
    this.disco = buildDisco(this.scene);
    this.sparks = new Bits(this.scene, 160, { glow: 3, gravity: 8 });

    const rng = this.game.rng;
    this.chart = makeChart(() => rng.next());
    const ringTex = ringTexture();
    const btnTex = Object.fromEntries(KEYS.map((k) => [k, buttonTexture(k)])) as Record<Key, THREE.CanvasTexture>;
    const n = this.players.length;
    this.players.forEach((p, i) => {
      const x = (i - (n - 1) / 2) * SPACING;
      p.character.position.set(x, 0, 0);
      p.character.rotation.y = 0;
      p.character.setExpression('determined');
      p.data.score = 0;
      p.data.combo = 0;
      p.data.hop = 0;
      p.data.vy = 0;

      const accent = p.character.def.colors.accent;
      const boardH = LANE_TOP - HIT_Y + 1.6;
      const strip = noteBoard(boardH, HIT_Y - (LANE_TOP + HIT_Y) / 2, accent);
      strip.position.set(x, (LANE_TOP + HIT_Y) / 2, -1.6);
      const pad = dancePad(accent);
      pad.position.set(x, 0.04, 0);
      const ring = new THREE.Sprite(new THREE.SpriteMaterial({ map: ringTex, depthWrite: false }));
      ring.position.set(x, HIT_Y, -1.4);
      ring.scale.setScalar(1.15);
      const label = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.words.good, transparent: true, depthTest: false }));
      label.scale.set(2.2, 0.69, 1);
      label.position.set(x, HIT_Y - 0.9, -1);
      label.visible = false;
      label.renderOrder = 5;
      this.scene.add(strip, pad, ring, label);

      const sprites = this.chart.map((note) => {
        const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: btnTex[note.key], transparent: true }));
        s.scale.setScalar(0.85);
        s.visible = false;
        s.position.set(x, LANE_TOP, -1.35);
        this.scene.add(s);
        return s;
      });

      // CPUs get a skill level and plan every press up front, from the shared rng.
      const skill = rng.range(0.42, 0.6);
      const plan = this.chart.map((note) => {
        const roll = rng.next();
        if (roll < skill) return { at: note.at + rng.range(-0.05, 0.05), key: note.key };
        if (roll < 0.86) return { at: note.at + rng.range(0.08, 0.14) * (rng.next() < 0.5 ? -1 : 1), key: note.key };
        if (roll < 0.94) return { at: note.at + rng.range(-0.03, 0.03), key: KEYS[(KEYS.indexOf(note.key) + rng.int(1, 3)) % 4] };
        return { at: note.at, key: null };
      });
      this.lanes.set(p, { sprites, judged: this.chart.map(() => null), next: 0, pad, flash: 0, label, labelLife: 0, ring, plan });
    });

    this.camera.position.set(0, 4.6, 13.5);
    this.camera.lookAt(0, 3.6, 0);
    this.board = scorePanel(this.overlay);
    // The lanes fill the top of the screen, so the scores sit below the stage.
    this.board.style.top = 'auto';
    this.board.style.bottom = '16px';
    this.renderScore();
  }

  private renderScore(): void {
    this.board.innerHTML = this.players
      .map((p) => {
        const c = css(p.character.def.colors.accent);
        const combo = p.data.combo as number;
        return `<span style="color:${c}">${p.data.score as number}${combo >= 5 ? `<small style="font-size:14px"> ×${combo}</small>` : ''}</span>`;
      })
      .join('');
  }

  private judge(p: MinigamePlayer, lane: Lane, idx: number, j: Judgement): void {
    lane.judged[idx] = j;
    lane.sprites[idx].visible = false;
    lane.label.visible = true;
    lane.label.material.map = this.words[j];
    lane.label.material.needsUpdate = true;
    lane.label.scale.set(2.6, 0.81, 1);
    lane.labelLife = 0.45;
    const c = p.character;
    if (j === 'miss') {
      p.data.combo = 0;
      c.setExpression('sad');
      c.pose = 'sulk';
      p.data.sulk = 0.4;
      return;
    }
    const combo = (p.data.combo as number) + 1;
    p.data.combo = combo;
    p.data.score = (p.data.score as number) + (j === 'perfect' ? 3 : 1) + (combo % 10 === 0 ? 5 : 0);
    lane.flash = 1;
    this.sparks.burst(lane.ring.position, [KEY_COLORS[this.chart[idx].key], 0xffffff], j === 'perfect' ? 18 : 7, { speed: 3.2, up: 4, life: 0.5, size: 0.07 });
    c.setExpression('happy');
    c.pose = 'jump';
    p.data.vy = 4.5;
    p.data.sulk = 0;
    // Only the local players' hits ring out, or four CPUs would drown the song.
    if (p.controller) this.game.audio.note('bell', KEY_NOTES[this.chart[idx].key], 0.12, 0.18);
  }

  private press(p: MinigamePlayer, lane: Lane, key: Key): void {
    const idx = lane.next;
    if (idx >= this.chart.length) return;
    const off = this.clock - this.chart[idx].at;
    // Presses well ahead of the next note are ignored rather than punished.
    if (off < -GOOD) return;
    lane.next++;
    if (key !== this.chart[idx].key) this.judge(p, lane, idx, 'miss');
    else this.judge(p, lane, idx, Math.abs(off) <= PERFECT ? 'perfect' : 'good');
  }

  play(dt: number): void {
    this.clock += dt;
    const beat = Math.floor((this.clock - OFFSET) / BEAT);
    if (beat !== this.beat) {
      this.beat = beat;
      this.disco.step(beat);
    }

    for (const p of this.players) {
      const lane = this.lanes.get(p)!;
      if (p.controller) {
        for (const k of KEYS) if (p.controller.pressed(k as Button)) this.press(p, lane, k);
      } else {
        while (lane.next < this.chart.length) {
          const step = lane.plan[lane.next];
          if (!step.key || this.clock < step.at) break;
          this.press(p, lane, step.key);
        }
      }
      // Anything that slid past the ring unanswered is a miss.
      while (lane.next < this.chart.length && this.clock - this.chart[lane.next].at > GOOD) {
        this.judge(p, lane, lane.next, 'miss');
        lane.next++;
      }
      for (let i = lane.next; i < this.chart.length; i++) {
        const until = this.chart[i].at - this.clock;
        const s = lane.sprites[i];
        if (until > LEAD) break;
        s.visible = true;
        s.position.y = HIT_Y + (until / LEAD) * (LANE_TOP - HIT_Y);
        // Notes swell in at the top of the lane instead of blinking on.
        s.scale.setScalar(0.85 * Math.min(1, (LEAD - until) / 0.18));
      }
      // Missed notes slide on past the ring and fade out.
      for (let i = lane.next - 1; i >= 0 && lane.judged[i] === 'miss'; i--) {
        const late = this.clock - this.chart[i].at;
        const s = lane.sprites[i];
        const k = (late - GOOD) / 0.3;
        if (k >= 1) {
          s.visible = false;
          break;
        }
        s.visible = true;
        s.position.y = HIT_Y + (-late / LEAD) * (LANE_TOP - HIT_Y);
        s.material.opacity = 1 - Math.max(0, k);
      }
    }
    this.renderScore();

    const end = this.chart[this.chart.length - 1].at + 1;
    if (this.clock >= end) this.finish(this.players.filter((p) => topScorers(this.players, (q) => q.data.score as number, 0).includes(p.seat)));
  }

  animate(dt: number): void {
    super.animate(dt);
    const pulse = 1 - Math.min(1, (((this.clock - OFFSET) % BEAT) + BEAT) % BEAT / 0.15);
    for (const p of this.players) {
      const lane = this.lanes.get(p)!;
      const c = p.character;
      lane.flash = Math.max(0, lane.flash - dt * 4);
      lane.pad.scale.setScalar(1 + lane.flash * 0.25);
      lane.ring.scale.setScalar(1.15 + pulse * 0.12 + lane.flash * 0.3);
      lane.labelLife -= dt;
      lane.label.scale.lerp(new THREE.Vector3(2.2, 0.69, 1), Math.min(1, dt * 10));
      if (lane.labelLife <= 0) lane.label.visible = false;
      // Stomp hop on a hit, bob to the beat otherwise.
      p.data.vy = (p.data.vy as number) - 26 * dt;
      c.position.y = Math.max(0, c.position.y + (p.data.vy as number) * dt);
      if (c.position.y === 0 && c.pose === 'jump') {
        c.land();
        c.pose = 'idle';
      }
      p.data.sulk = Math.max(0, ((p.data.sulk as number) ?? 0) - dt);
      if (c.pose === 'sulk' && (p.data.sulk as number) === 0 && !this.winners) {
        c.pose = 'idle';
        c.setExpression('determined');
      }
      if (c.pose === 'idle') c.scale.set(1 + pulse * 0.04, 1 - pulse * 0.06, 1 + pulse * 0.04);
      else c.scale.setScalar(1);
    }
    this.disco.update(this.t, pulse);
    this.sparks.update(dt);
  }

  protected standing(p: MinigamePlayer): number | number[] {
    return p.data.score as number;
  }

  timeout(): number[] {
    return topScorers(this.players, (p) => p.data.score as number, 0);
  }
}

export const boogieStomp: MinigameDef = {
  id: 'boogiestomp',
  name: 'Boogie Stomp',
  kind: 'ffa',
  duel: true,
  song: stompTheme,
  rules: 'Button notes fall down your lane to the beat. Press the matching button as each one hits the ring! Perfect timing scores big, and streaks earn bonuses. Top score wins!',
  controls: 'A / B / X / Y: hit the notes (keyboard J / K / U / I)',
  create: () => new BoogieStomp(),
};
