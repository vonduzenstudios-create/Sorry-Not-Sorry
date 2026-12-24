import type { AudioEngine } from './engine';
import { isPercussion, MUSIC_TRIM, noteToFreq, playVoice, type Instrument } from './synth';

/**
 * Songs are written as text patterns, one token per step:
 *   "C5"  play a note       "."  rest       "-"  hold the previous note
 *   "x"   hit (drum tracks, pitch ignored)
 *   "C4+E4+G4"  a chord     "x!" / "C5!" accent     "x?" ghost note
 * Bars are just whitespace; the pattern loops over the song length.
 *
 * Most songs are written with the arranger in compose/, which turns chord
 * charts and melodies into these patterns.
 */
export interface Track {
  instrument: Instrument;
  volume: number;
  pattern: string;
  /** -1 (left) to 1 (right). */
  pan?: number;
  /** Send to the hall reverb, 0-1. */
  reverb?: number;
  /** Send to the ping-pong echo, 0-1. */
  delay?: number;
}

export interface Song {
  name: string;
  bpm: number;
  /** Steps per beat (4 = sixteenth notes). */
  stepsPerBeat: number;
  tracks: Track[];
  /** Delays every second step by this fraction of a step (0.33 = triplet swing). */
  swing?: number;
  /** Step the song jumps back to when it loops, so an intro plays once. */
  loopStart?: number;
  /** How hard melodic tracks dip on each kick, 0-1. */
  duck?: number;
}

interface CompiledNote {
  step: number;
  length: number;
  freqs: number[];
  vel: number;
}

interface CompiledTrack {
  instrument: Instrument;
  volume: number;
  notes: CompiledNote[][];
  length: number;
  input: GainNode;
  nodes: AudioNode[];
}

function parse(tok: string): { freqs: number[]; vel: number } {
  let vel = 1;
  if (tok.endsWith('!')) {
    vel = 1.3;
    tok = tok.slice(0, -1);
  } else if (tok.endsWith('?')) {
    vel = 0.45;
    tok = tok.slice(0, -1);
  }
  if (tok === 'x') return { freqs: [0], vel };
  return { freqs: tok.split('+').map(noteToFreq), vel };
}

/** Pattern text -> notes indexed by step. Exported for the preview tool and tests. */
export function compilePattern(pattern: string): { notes: CompiledNote[][]; length: number } {
  const tokens = pattern.trim().split(/\s+/);
  const byStep: CompiledNote[][] = tokens.map(() => []);
  let last: CompiledNote | null = null;
  tokens.forEach((tok, step) => {
    if (tok === '.') {
      last = null;
      return;
    }
    if (tok === '-') {
      if (last && last.step + last.length === step) last.length++;
      return;
    }
    const { freqs, vel } = parse(tok);
    last = { step, length: 1, freqs, vel };
    byStep[step].push(last);
  });
  return { notes: byStep, length: tokens.length };
}

const LOOKAHEAD = 0.12;
const TICK_MS = 25;

/** Look-ahead scheduler: a timer queues notes slightly ahead of the audio clock. */
export class Sequencer {
  private timer: number | null = null;
  private tracks: CompiledTrack[] = [];
  private song: Song | null = null;
  private stepDur = 0;
  private songLength = 1;
  private loopStart = 0;
  private nextStep = 0;
  private nextTime = 0;

  constructor(private engine: AudioEngine) {}

  play(song: Song, startAt?: number): void {
    this.stop();
    const engine = this.engine;
    const ctx = engine.ctx!;
    this.song = song;
    this.tracks = song.tracks.map((t) => {
      const { notes, length } = compilePattern(t.pattern);
      // Channel strip: volume -> pan -> bus, with reverb and echo sends.
      const input = ctx.createGain();
      const pan = ctx.createStereoPanner();
      pan.pan.value = t.pan ?? 0;
      input.connect(pan).connect(isPercussion(t.instrument) ? engine.drumBus : engine.duck);
      const nodes: AudioNode[] = [input, pan];
      for (const [amount, bus] of [[t.reverb, engine.reverbIn], [t.delay, engine.delayIn]] as const) {
        if (!amount) continue;
        const send = ctx.createGain();
        send.gain.value = amount;
        pan.connect(send).connect(bus);
        nodes.push(send);
      }
      return { instrument: t.instrument, volume: t.volume * (MUSIC_TRIM[t.instrument] ?? 1), notes, length, input, nodes };
    });
    this.songLength = Math.max(...this.tracks.map((t) => t.length));
    this.loopStart = Math.min(song.loopStart ?? 0, this.songLength - 1);
    this.stepDur = 60 / song.bpm / song.stepsPerBeat;
    engine.setTempo(song.bpm);
    engine.duck.gain.cancelScheduledValues(0);
    engine.duck.gain.setValueAtTime(1, ctx.currentTime);
    this.nextStep = 0;
    // Minigames that sync to the beat (Boogie Stomp) count on this 0.05 s offset.
    this.nextTime = startAt ?? ctx.currentTime + 0.05;
    if (typeof window !== 'undefined' && startAt === undefined) this.timer = window.setInterval(() => this.scheduleUntil(ctx.currentTime + LOOKAHEAD), TICK_MS);
  }

  stop(): void {
    if (this.timer !== null) window.clearInterval(this.timer);
    this.timer = null;
    const old = this.tracks;
    this.tracks = [];
    this.song = null;
    // Let ringing notes and reverb tails finish before unplugging the strips.
    if (old.length) setTimeout(() => old.forEach((t) => t.nodes.forEach((n) => n.disconnect())), 4000);
  }

  /** Queues every step that starts before the given audio time. */
  scheduleUntil(until: number): void {
    const song = this.song;
    if (!song) return;
    const engine = this.engine;
    const swing = song.stepsPerBeat % 2 === 0 ? (song.swing ?? 0) : 0;
    while (this.nextTime < until) {
      const step = this.nextStep;
      const time = this.nextTime + (step % 2 === 1 ? swing * this.stepDur : 0);
      for (const track of this.tracks) {
        const notes = track.notes[step % track.length];
        if (!notes) continue;
        for (const n of notes) {
          const vol = track.volume * n.vel * (0.95 + Math.random() * 0.1);
          if (track.instrument === 'kick' && song.duck) this.duck(time, song.duck);
          for (const freq of n.freqs) {
            playVoice(engine, track.input, {
              instrument: track.instrument,
              freq,
              time,
              duration: n.length * this.stepDur * 0.94,
              volume: n.freqs.length > 1 ? vol * 0.7 : vol,
            });
          }
        }
      }
      this.nextStep = step + 1 >= this.songLength ? this.loopStart : step + 1;
      this.nextTime += this.stepDur;
    }
  }

  private duck(time: number, amount: number): void {
    const p = this.engine.duck.gain;
    p.setTargetAtTime(1 - amount, time, 0.004);
    p.setTargetAtTime(1, time + 0.03, (this.stepDur * 4) / 5);
  }
}
