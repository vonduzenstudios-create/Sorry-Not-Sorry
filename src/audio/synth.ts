import type { DrumName } from './drums';
import type { AudioEngine } from './engine';

/**
 * Synth voices shared by music and SFX. Each voice schedules itself at an
 * exact AudioContext time and cleans up after it ends. Drum hits play from
 * the pre-rendered kit in drums.ts; everything else is built from
 * oscillators, filters and envelopes here.
 */
export type Instrument =
  // The original chip-style set (still used by SFX and minigame cues).
  | 'reed'
  | 'square'
  | 'pulse'
  | 'triangle'
  | 'saw'
  | 'pluck'
  | 'bell'
  | 'bass'
  | 'pad'
  // Keys and mallets.
  | 'epiano'
  | 'organ'
  | 'harpsichord'
  | 'clav'
  | 'marimba'
  | 'vibes'
  | 'glock'
  | 'celesta'
  | 'musicbox'
  | 'kalimba'
  | 'steel'
  | 'calliope'
  // Strings, winds, brass.
  | 'strings'
  | 'pizz'
  | 'fiddle'
  | 'harp'
  | 'guitar'
  | 'banjo'
  | 'koto'
  | 'flute'
  | 'whistle'
  | 'brass'
  | 'horn'
  | 'tuba'
  | 'choir'
  // Synths and basses.
  | 'supersaw'
  | 'synthlead'
  | 'synthbass'
  | 'upright'
  | 'sub'
  // Pitched percussion.
  | 'tom'
  | 'conga'
  | 'timpani'
  | 'taiko'
  | 'gong'
  // Drum kit samples.
  | DrumName;

const DRUMS = new Set<string>(['kick', 'snare', 'hat', 'openhat', 'clap', 'crash', 'ride', 'shaker', 'tambourine', 'rim', 'cowbell', 'woodblock', 'brush', 'sleigh']);
const PERCUSSION = new Set<string>([...DRUMS, 'tom', 'conga', 'timpani', 'taiko', 'gong']);

/** True for unpitched kit pieces and pitched drums: they bypass sidechain ducking. */
export function isPercussion(i: Instrument): boolean {
  return PERCUSSION.has(i);
}

/**
 * Music-only level trims (measured by tools/music/calibrate.mjs) so that a
 * track volume means about the same loudness on every melodic instrument.
 * SFX and one-off minigame cues play voices untrimmed.
 */
export const MUSIC_TRIM: Partial<Record<Instrument, number>> = {
  reed: 1.02,
  square: 0.75,
  pulse: 0.75,
  triangle: 1.18,
  saw: 1.29,
  pluck: 2.05,
  bell: 1.02,
  bass: 0.56,
  pad: 2.01,
  epiano: 0.86,
  organ: 1.11,
  harpsichord: 1.78,
  clav: 3.09,
  marimba: 1.75,
  vibes: 0.77,
  glock: 0.86,
  celesta: 0.88,
  musicbox: 1.14,
  kalimba: 1.27,
  steel: 1.14,
  calliope: 0.76,
  strings: 1.57,
  pizz: 1.45,
  fiddle: 1.15,
  harp: 1.11,
  guitar: 1.56,
  banjo: 1.86,
  koto: 1.03,
  flute: 0.70,
  whistle: 0.81,
  brass: 1.41,
  horn: 1.50,
  tuba: 0.64,
  choir: 1.49,
  supersaw: 1.70,
  synthlead: 1.09,
  synthbass: 0.84,
  upright: 0.54,
  sub: 0.57,
  tom: 1.78,
  conga: 2.32,
  timpani: 1.12,
  taiko: 1.42,
  gong: 1.27,
  // Drum kit.
  kick: 0.94,
  snare: 2.72,
  hat: 10.09,
  openhat: 5.03,
  clap: 2.89,
  crash: 1.24,
  ride: 1.91,
  shaker: 3.79,
  tambourine: 3.19,
  rim: 6.13,
  cowbell: 3.86,
  woodblock: 4.31,
  brush: 2.54,
  sleigh: 2.30,
};

export interface Voice {
  instrument: Instrument;
  freq: number;
  time: number;
  duration: number;
  volume: number;
}

const NOTE_INDEX: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

/** "C4", "F#5", "Bb3" -> MIDI number. */
export function noteToMidi(note: string): number {
  const m = /^([A-G])([#b]?)(-?\d)$/.exec(note);
  if (!m) throw new Error(`Bad note: ${note}`);
  const semis = NOTE_INDEX[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0);
  return semis + (Number(m[3]) + 1) * 12;
}

export const midiToFreq = (midi: number): number => 440 * Math.pow(2, (midi - 69) / 12);

/** "C4", "F#5", "Bb3" -> Hz (A4 = 440). */
export function noteToFreq(note: string): number {
  return midiToFreq(noteToMidi(note));
}

/** ADSR on a gain param. Times are absolute. */
function adsr(p: AudioParam, t: number, attack: number, peak: number, decay: number, sustain: number, end: number, release: number): number {
  const s = Math.max(0.0001, sustain);
  p.setValueAtTime(0.0001, t);
  p.linearRampToValueAtTime(peak, t + attack);
  if (end > t + attack) {
    p.setTargetAtTime(s, t + attack, decay / 3);
    p.setValueAtTime(s, end);
  }
  p.setTargetAtTime(0.0001, Math.max(end, t + attack), release / 4);
  return Math.max(end, t + attack) + release + 0.05;
}

/** Percussive envelope: instant attack, exponential fall. */
function strike(p: AudioParam, t: number, peak: number, decay: number, attack = 0.002): number {
  p.setValueAtTime(0.0001, t);
  p.linearRampToValueAtTime(peak, t + attack);
  p.setTargetAtTime(0.0001, t + attack, decay / 4);
  return t + attack + decay + 0.05;
}

export function playVoice(engine: AudioEngine, out: AudioNode, v: Voice): void {
  const ctx = engine.ctx!;
  const t = Math.max(v.time, ctx.currentTime);
  const end = t + Math.max(0.02, v.duration);
  const f = v.freq;
  const vol = v.volume;

  if (DRUMS.has(v.instrument)) {
    const src = ctx.createBufferSource();
    src.buffer = engine.kit[v.instrument as DrumName];
    // A hair of pitch drift per hit keeps repeated hats and snares alive.
    src.playbackRate.value = 1 + (Math.random() - 0.5) * 0.02;
    const g = ctx.createGain();
    g.gain.value = vol;
    src.connect(g).connect(out);
    src.start(t);
    src.onended = () => g.disconnect();
    return;
  }

  const g = ctx.createGain();
  g.gain.value = 0;
  g.connect(out);
  const sources: AudioScheduledSourceNode[] = [];
  let stopAt = end + 0.2;

  const osc = (type: OscillatorType, freq: number, detune = 0, dest: AudioNode = g): OscillatorNode => {
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    o.detune.value = detune;
    o.connect(dest);
    sources.push(o);
    return o;
  };
  const gain = (value: number, dest: AudioNode = g): GainNode => {
    const n = ctx.createGain();
    n.gain.value = value;
    n.connect(dest);
    return n;
  };
  const filter = (type: BiquadFilterType, freq: number, q = 0.7, dest: AudioNode = g): BiquadFilterNode => {
    const n = ctx.createBiquadFilter();
    n.type = type;
    n.frequency.value = Math.min(freq, ctx.sampleRate * 0.45);
    n.Q.value = q;
    n.connect(dest);
    return n;
  };
  const noise = (dest: AudioNode): AudioBufferSourceNode => {
    const n = ctx.createBufferSource();
    n.buffer = engine.noise;
    n.loop = true;
    n.loopStart = Math.random() * 0.5;
    n.connect(dest);
    sources.push(n);
    return n;
  };
  /** Delayed vibrato on the given oscillators, for sustained notes. */
  const vibrato = (targets: OscillatorNode[], rate: number, cents: number, delay = 0.18) => {
    if (end - t < delay + 0.05) return;
    const lfo = ctx.createOscillator();
    lfo.frequency.value = rate;
    const depth = ctx.createGain();
    depth.gain.setValueAtTime(0, t);
    depth.gain.setValueAtTime(0, t + delay);
    depth.gain.linearRampToValueAtTime(cents, t + delay + 0.25);
    lfo.connect(depth);
    for (const o of targets) depth.connect(o.detune);
    sources.push(lfo);
  };
  /** Amplitude wobble: returns a node to feed that wobbles into the voice gain. */
  const tremolo = (rate: number, depth: number): GainNode => {
    const n = gain(1);
    const lfo = ctx.createOscillator();
    lfo.frequency.value = rate;
    const d = ctx.createGain();
    d.gain.value = depth;
    lfo.connect(d).connect(n.gain);
    sources.push(lfo);
    return n;
  };
  /** Filter cutoff that opens on the attack and settles: the "wah" of brass and synths. */
  const nyquist = ctx.sampleRate * 0.45;
  const sweep = (p: AudioParam, from: number, peak: number, settle: number, time: number) => {
    p.setValueAtTime(Math.min(from, nyquist), t);
    p.linearRampToValueAtTime(Math.min(peak, nyquist), t + time);
    p.setTargetAtTime(Math.min(settle, nyquist), t + time, 0.12);
  };

  switch (v.instrument) {
    // ---- Original chip set, cleaned up ----
    case 'square':
    case 'triangle':
    case 'saw': {
      const lp = filter('lowpass', v.instrument === 'saw' ? 2600 : 5200);
      const o = osc(v.instrument === 'saw' ? 'sawtooth' : v.instrument, f, 0, lp);
      vibrato([o], 5.5, 8, 0.25);
      stopAt = adsr(g.gain, t, 0.004, vol, 0.08, vol * 0.6, end, 0.06);
      break;
    }
    case 'pulse': {
      const lp = filter('lowpass', 4200);
      const a = osc('square', f, -7, lp);
      const b = osc('square', f, 7, lp);
      vibrato([a, b], 5.8, 10, 0.22);
      stopAt = adsr(g.gain, t, 0.004, vol * 0.6, 0.1, vol * 0.42, end, 0.06);
      break;
    }
    case 'reed': {
      // Accordion: three reeds (one an octave down) through a nasal band.
      const bp = filter('peaking', 1400, 1.2);
      bp.gain.value = 5;
      const lp = filter('lowpass', 3000, 0.8, bp);
      const a = osc('sawtooth', f, -11, lp);
      const b = osc('sawtooth', f, 11, lp);
      const c = osc('square', f / 2, 0, gain(0.35, lp));
      vibrato([a, b, c], 5.2, 7, 0.1);
      stopAt = adsr(g.gain, t, 0.03, vol * 0.5, 0.15, vol * 0.42, end, 0.08);
      break;
    }
    case 'pluck': {
      const lp = filter('lowpass', 1, 1.5);
      sweep(lp.frequency, f * 10, f * 10, f * 2, 0.001);
      osc('triangle', f, 0, lp);
      osc('square', f * 2, 0, gain(0.18, lp));
      stopAt = strike(g.gain, t, vol, Math.min(0.5, 0.18 + v.duration * 0.5));
      break;
    }
    case 'bell': {
      const carrier = osc('sine', f);
      const mod = ctx.createOscillator();
      mod.frequency.value = f * 3.5;
      const mg = ctx.createGain();
      mg.gain.setValueAtTime(f * 2.2, t);
      mg.gain.setTargetAtTime(f * 0.1, t, 0.2);
      mod.connect(mg).connect(carrier.frequency);
      sources.push(mod);
      osc('sine', f * 2.01, 0, gain(0.12));
      stopAt = strike(g.gain, t, vol, 1.1);
      break;
    }
    case 'bass': {
      // Fingered bass: saw + sine sub through a plucked low-pass.
      const lp = filter('lowpass', 1, 1.2);
      sweep(lp.frequency, f * 8, f * 8, f * 3, 0.002);
      osc('sawtooth', f, 0, gain(0.55, lp));
      osc('sine', f, 0, gain(0.9, lp));
      osc('triangle', f / 2, 0, gain(0.25, lp));
      stopAt = adsr(g.gain, t, 0.004, vol, 0.25, vol * 0.65, end, 0.05);
      break;
    }
    case 'pad': {
      const lp = filter('lowpass', 1, 0.6);
      sweep(lp.frequency, 500, 1800, 1300, Math.min(0.6, v.duration * 0.6));
      const os = [-12, 0, 12].map((d) => osc('sawtooth', f, d, lp));
      vibrato(os, 0.4, 6, 0);
      stopAt = adsr(g.gain, t, 0.35, vol * 0.32, 0.4, vol * 0.28, end, 0.7);
      break;
    }

    // ---- Keys and mallets ----
    case 'epiano': {
      // Two-op FM tine with a soft bell attack and a gentle tremolo.
      const out = tremolo(4.5, 0.12);
      const carrier = osc('sine', f, 0, out);
      const mod = ctx.createOscillator();
      mod.frequency.value = f;
      const mg = ctx.createGain();
      mg.gain.setValueAtTime(f * 1.6, t);
      mg.gain.setTargetAtTime(f * 0.25, t, 0.25);
      mod.connect(mg).connect(carrier.frequency);
      sources.push(mod);
      const bellG = gain(0, out);
      osc('sine', f * 4, 0, bellG);
      strike(bellG.gain, t, 0.12, 0.12);
      stopAt = adsr(g.gain, t, 0.003, vol, 1.2, vol * 0.25, end, 0.35);
      break;
    }
    case 'organ': {
      // Drawbars 16', 8', 5 1/3', 4', 2' with a rotary-speaker wobble.
      const bars: [number, number][] = [[0.5, 0.5], [1, 1], [1.5, 0.55], [2, 0.6], [4, 0.3]];
      const os = bars.map(([m, a]) => osc('sine', f * m, 0, gain(a * 0.38)));
      vibrato(os, 6.4, 9, 0);
      const click = gain(0);
      noise(filter('bandpass', 2500, 1, click));
      strike(click.gain, t, 0.2, 0.01);
      stopAt = adsr(g.gain, t, 0.006, vol, 0.05, vol, end, 0.05);
      break;
    }
    case 'calliope': {
      // Steam-organ pipes: breathy and a little out of tune.
      const lp = filter('lowpass', 3200);
      const os = [osc('triangle', f, 8, lp), osc('sine', f * 2, -6, gain(0.4, lp)), osc('square', f, 0, gain(0.12, lp))];
      vibrato(os, 7, 18, 0.05);
      const air = gain(0.05);
      noise(filter('bandpass', f * 2, 2, air));
      stopAt = adsr(g.gain, t, 0.02, vol, 0.08, vol * 0.85, end, 0.06);
      break;
    }
    case 'harpsichord': {
      const hp = filter('highpass', 200);
      const lp = filter('lowpass', 1, 1, hp);
      sweep(lp.frequency, 9000, 9000, 2500, 0.001);
      osc('sawtooth', f, -4, lp);
      osc('square', f * 2, 4, gain(0.3, lp));
      stopAt = strike(g.gain, t, vol * 0.7, Math.min(1.2, 0.5 + v.duration));
      break;
    }
    case 'clav': {
      const bp = filter('bandpass', 1, 2.5);
      sweep(bp.frequency, f * 9, f * 9, f * 3, 0.001);
      osc('square', f, 0, bp);
      osc('sawtooth', f, 5, gain(0.6, bp));
      stopAt = adsr(g.gain, t, 0.002, vol * 1.3, 0.12, vol * 0.4, end, 0.04);
      break;
    }
    case 'marimba': {
      osc('sine', f);
      osc('sine', f * 3.93, 0, gain(0.16));
      osc('sine', f * 9.2, 0, gain(0.04));
      const knock = gain(0);
      noise(filter('bandpass', f * 2, 3, knock));
      strike(knock.gain, t, 0.15, 0.015);
      stopAt = strike(g.gain, t, vol, Math.max(0.18, 0.55 - f / 2600));
      break;
    }
    case 'vibes': {
      const out = tremolo(5, 0.35);
      osc('sine', f, 0, out);
      osc('sine', f * 4, 0, gain(0.12, out));
      stopAt = strike(g.gain, t, vol, 1.6);
      break;
    }
    case 'glock':
    case 'celesta':
    case 'musicbox': {
      const bright = v.instrument === 'glock' ? 1 : v.instrument === 'celesta' ? 0.6 : 0.35;
      osc('sine', f);
      osc('sine', f * 2.76, 0, gain(0.25 * bright));
      osc('sine', f * 5.4, 0, gain(0.12 * bright));
      osc('sine', f * 8.93, 0, gain(0.05 * bright));
      stopAt = strike(g.gain, t, vol, v.instrument === 'musicbox' ? 0.9 : 1.4);
      break;
    }
    case 'kalimba': {
      osc('sine', f);
      osc('sine', f * 5.95, 0, gain(0.15));
      const thump = gain(0);
      osc('triangle', f * 0.5, 0, thump);
      strike(thump.gain, t, 0.3, 0.04);
      stopAt = strike(g.gain, t, vol, 0.7);
      break;
    }
    case 'steel': {
      // Steelpan: strong second and third partials, slightly sharp.
      osc('sine', f);
      osc('sine', f * 2.005, 0, gain(0.55));
      osc('sine', f * 3.02, 0, gain(0.18));
      const ping = gain(0);
      osc('sine', f * 4.1, 0, ping);
      strike(ping.gain, t, 0.15, 0.05);
      stopAt = adsr(g.gain, t, 0.004, vol, 0.25, vol * 0.25, Math.min(end, t + 0.4), 0.35);
      break;
    }

    // ---- Strings, winds and brass ----
    case 'strings': {
      const lp = filter('lowpass', 1, 0.5);
      sweep(lp.frequency, 900, 3800, 2800, Math.min(0.35, v.duration * 0.5));
      const os = [-9, 2, 10].map((d) => osc('sawtooth', f, d, lp));
      vibrato(os, 5.3, 9, 0.2);
      stopAt = adsr(g.gain, t, Math.min(0.18, v.duration * 0.4), vol * 0.38, 0.2, vol * 0.34, end, 0.35);
      break;
    }
    case 'pizz': {
      const lp = filter('lowpass', 1, 1);
      sweep(lp.frequency, f * 6, f * 6, f * 1.5, 0.001);
      osc('sawtooth', f, -5, lp);
      osc('triangle', f, 5, lp);
      stopAt = strike(g.gain, t, vol, 0.3);
      break;
    }
    case 'fiddle': {
      const body = filter('peaking', 2800, 1.5);
      body.gain.value = 6;
      const lp = filter('lowpass', 5200, 0.7, body);
      const os = [osc('sawtooth', f, -4, lp), osc('sawtooth', f, 5, lp)];
      vibrato(os, 6, 16, 0.12);
      const bow = gain(0.04);
      noise(filter('bandpass', 3500, 1, bow));
      stopAt = adsr(g.gain, t, 0.03, vol * 0.5, 0.1, vol * 0.42, end, 0.1);
      break;
    }
    case 'harp': {
      osc('triangle', f);
      osc('sine', f * 2, 0, gain(0.3));
      osc('sine', f * 3, 0, gain(0.08));
      stopAt = strike(g.gain, t, vol, 1.2);
      break;
    }
    case 'guitar':
    case 'banjo': {
      // The body resonance is folded into the filter's Q to keep strums cheap.
      const banjo = v.instrument === 'banjo';
      const lp = filter('lowpass', 1, banjo ? 3 : 2);
      sweep(lp.frequency, f * (banjo ? 14 : 8), f * (banjo ? 14 : 8), f * (banjo ? 3 : 2.2), 0.001);
      osc('sawtooth', f, -3, gain(0.7, lp));
      osc('triangle', f, 3, gain(0.7, lp));
      stopAt = strike(g.gain, t, vol, banjo ? 0.35 : Math.min(0.9, 0.25 + v.duration * 0.7));
      break;
    }
    case 'koto': {
      const lp = filter('lowpass', 1, 2);
      sweep(lp.frequency, f * 12, f * 12, f * 3, 0.001);
      const o = osc('sawtooth', f, 0, gain(0.5, lp));
      const o2 = osc('triangle', f, 0, lp);
      // The player's left hand presses the string: a small bend up into long notes.
      if (v.duration > 0.35) for (const x of [o, o2]) x.detune.setTargetAtTime(35, t + 0.12, 0.06);
      stopAt = strike(g.gain, t, vol, Math.min(1.4, 0.5 + v.duration));
      break;
    }
    case 'flute':
    case 'whistle': {
      const whistle = v.instrument === 'whistle';
      const o = osc('sine', f);
      osc('triangle', f, 0, gain(whistle ? 0.1 : 0.35));
      vibrato([o], whistle ? 5.8 : 5, whistle ? 14 : 10, 0.15);
      const breath = gain(whistle ? 0.04 : 0.09);
      noise(filter('bandpass', f * 1.5, 1.4, breath));
      stopAt = adsr(g.gain, t, whistle ? 0.02 : 0.05, vol * 0.8, 0.1, vol * 0.7, end, 0.09);
      break;
    }
    case 'brass':
    case 'horn': {
      const horn = v.instrument === 'horn';
      const lp = filter('lowpass', 1, horn ? 0.7 : 1.4);
      sweep(lp.frequency, f * 1.2, f * (horn ? 3.5 : 7), f * (horn ? 2.5 : 4.5), 0.06);
      const os = [osc('sawtooth', f, -6, lp), osc('sawtooth', f, 6, lp)];
      // A small scoop up into the note, like a real player.
      for (const o of os) {
        o.detune.setValueAtTime(o.detune.value - 40, t);
        o.detune.linearRampToValueAtTime(o.detune.value, t + 0.04);
      }
      vibrato(os, 5.4, 9, 0.25);
      stopAt = adsr(g.gain, t, 0.03, vol * 0.5, 0.15, vol * 0.4, end, 0.08);
      break;
    }
    case 'tuba': {
      const lp = filter('lowpass', 1, 0.8);
      sweep(lp.frequency, f * 2, f * 5, f * 3, 0.05);
      osc('sawtooth', f, 0, lp);
      osc('sine', f, 0, gain(0.8, lp));
      stopAt = adsr(g.gain, t, 0.025, vol * 0.7, 0.1, vol * 0.55, end, 0.06);
      break;
    }
    case 'choir': {
      // "Aah": detuned saws through three vowel formants.
      const formants = ([[730, 8, 1], [1090, 9, 0.5], [2440, 10, 0.25]] as const).map(([ff, q, a]) => filter('bandpass', ff, q, gain(a * 3)));
      const os = [-10, 0, 10].map((d) => {
        const o = osc('sawtooth', f, d, formants[0]);
        o.connect(formants[1]);
        o.connect(formants[2]);
        return o;
      });
      vibrato(os, 5, 12, 0.2);
      stopAt = adsr(g.gain, t, 0.25, vol * 0.5, 0.3, vol * 0.45, end, 0.5);
      break;
    }

    // ---- Synths and basses ----
    case 'supersaw': {
      const lp = filter('lowpass', 1, 0.9);
      sweep(lp.frequency, 1800, 6500, 4200, 0.05);
      const os = [-20, -8, 8, 20].map((d) => osc('sawtooth', f, d, gain(0.28, lp)));
      os.push(osc('sawtooth', f / 2, 0, gain(0.18, lp)));
      vibrato(os, 5.5, 7, 0.3);
      stopAt = adsr(g.gain, t, 0.008, vol, 0.2, vol * 0.75, end, 0.12);
      break;
    }
    case 'synthlead': {
      const lp = filter('lowpass', 1, 3);
      sweep(lp.frequency, f * 2, f * 10, f * 5, 0.04);
      const a = osc('sawtooth', f, -5, lp);
      const b = osc('square', f, 5, gain(0.6, lp));
      // Quick glide in from below.
      a.frequency.setValueAtTime(f * 0.97, t);
      a.frequency.exponentialRampToValueAtTime(f, t + 0.03);
      vibrato([a, b], 5.6, 14, 0.2);
      stopAt = adsr(g.gain, t, 0.005, vol * 0.6, 0.15, vol * 0.5, end, 0.08);
      break;
    }
    case 'synthbass': {
      const lp = filter('lowpass', 1, 6);
      sweep(lp.frequency, f * 14, f * 14, f * 2.5, 0.002);
      osc('sawtooth', f, 0, gain(0.6, lp));
      osc('square', f, 6, gain(0.3, lp));
      osc('sine', f / 2, 0, gain(0.6));
      stopAt = adsr(g.gain, t, 0.003, vol, 0.15, vol * 0.7, end, 0.04);
      break;
    }
    case 'upright': {
      const lp = filter('lowpass', 1, 0.8);
      sweep(lp.frequency, f * 6, f * 6, f * 2, 0.001);
      osc('sine', f, 0, lp);
      osc('triangle', f, 0, gain(0.6, lp));
      const thump = gain(0);
      noise(filter('lowpass', 400, 1, thump));
      strike(thump.gain, t, 0.25, 0.03);
      stopAt = adsr(g.gain, t, 0.003, vol * 1.1, 0.25, vol * 0.45, end, 0.1);
      break;
    }
    case 'sub': {
      osc('sine', f);
      osc('triangle', f * 2, 0, gain(0.08));
      stopAt = adsr(g.gain, t, 0.006, vol, 0.1, vol * 0.9, end, 0.05);
      break;
    }

    // ---- Pitched percussion ----
    case 'tom':
    case 'conga':
    case 'taiko': {
      const base = f || (v.instrument === 'tom' ? 110 : v.instrument === 'conga' ? 220 : 70);
      const o = osc('sine', base * 1.6);
      o.frequency.setTargetAtTime(base, t, v.instrument === 'conga' ? 0.008 : 0.025);
      const skin = gain(0);
      noise(filter('bandpass', base * 6, 1, skin));
      strike(skin.gain, t, v.instrument === 'conga' ? 0.4 : 0.3, 0.03);
      stopAt = strike(g.gain, t, vol, v.instrument === 'taiko' ? 0.6 : v.instrument === 'conga' ? 0.22 : 0.38);
      break;
    }
    case 'timpani': {
      const base = f || 98;
      osc('sine', base);
      osc('sine', base * 1.5, 0, gain(0.35));
      osc('sine', base * 1.99, 0, gain(0.2));
      const skin = gain(0);
      noise(filter('lowpass', 900, 1, skin));
      strike(skin.gain, t, 0.35, 0.05);
      stopAt = strike(g.gain, t, vol, Math.max(0.7, v.duration + 0.4));
      break;
    }
    case 'gong': {
      const base = f || 82;
      for (const [m, a] of [[1, 1], [1.48, 0.5], [2.03, 0.35], [2.74, 0.25], [3.6, 0.15]] as const) osc('sine', base * m, (Math.random() - 0.5) * 10, gain(a * 0.4));
      const wash = gain(0);
      noise(filter('bandpass', 1800, 0.5, wash));
      wash.gain.setValueAtTime(0.0001, t);
      wash.gain.linearRampToValueAtTime(0.08, t + 0.3);
      wash.gain.setTargetAtTime(0.0001, t + 0.3, 0.6);
      stopAt = strike(g.gain, t, vol, 3.5, 0.01);
      break;
    }
  }

  for (const s of sources) {
    s.start(t);
    s.stop(stopAt + 0.1);
  }
  const last = sources[0];
  if (last) last.onended = () => g.disconnect();
}
