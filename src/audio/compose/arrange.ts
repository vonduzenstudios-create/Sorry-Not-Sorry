import type { Song, Track } from '../sequencer';
import { noteToMidi, type Instrument } from '../synth';

/**
 * The arranger: a theme is a chord chart, a melody and a style. The style
 * says how a band plays it (drum grooves, bass lines, comping rhythm, which
 * instruments); the arranger lays that out bar by bar into sequencer tracks,
 * with intros, fills, crashes into new sections, voice-led chords, and a
 * second voice and harmony the second time a section comes round.
 */

/** One instrument in the band. */
export interface Part {
  instrument: Instrument;
  volume: number;
  pan?: number;
  reverb?: number;
  delay?: number;
}

/** A role that plays from a rhythm template, one template per bar. */
export interface PatternPart extends Part {
  /** One template per bar, cycled; or per feel. See tokens in the bass/comp builders. */
  pattern: string[];
  /** Templates used in 'light' and 'break' sections; falls back to pattern. */
  light?: string[];
}

export interface ChordPart extends PatternPart {
  /** MIDI range the voicing stays in. */
  range: [number, number];
  /** Notes per voicing (3 or 4). */
  voices?: number;
}

export interface DrumPart {
  instrument: Instrument;
  volume: number;
  pan?: number;
  reverb?: number;
  /** Per-bar pattern(s) for full sections, cycled through bars. */
  main: string[];
  /** Pattern(s) for 'light' sections and intros. Missing = silent there. */
  light?: string[];
  /** Pattern for the last bar of a section. Missing = keep main. */
  fill?: string;
  /** Pattern for 'break' sections. Missing = silent. */
  break?: string[];
  /** Drum note for pitched drums, e.g. 'G2' for a tom. */
  note?: string;
}

export interface Style {
  /** 4 = 4/4, 3 = 3/4, 6 = 6/8. */
  meter: 4 | 3 | 6;
  lead: Part & { octave?: number };
  /** Doubles the lead on repeated sections. */
  double?: Part & { octave?: number };
  /** Harmony a third-ish below the lead on repeated sections. */
  harmony?: Part;
  /** Plays a section's counter-melody, if it has one. */
  counter?: Part & { octave?: number };
  bass: PatternPart & { low?: number };
  comp?: ChordPart;
  pad?: Part & { range: [number, number]; voices?: number };
  arp?: ChordPart;
  drums: DrumPart[];
  crash?: Part;
  swing?: number;
  duck?: number;
}

export type Feel = 'full' | 'light' | 'break';

export interface Section {
  /** Chords, one per bar ("Am F C G"); two in a bar join with a comma ("F,G"). "N" = no chord. */
  chords: string;
  /** Melody bars split by "|"; one token per unit (default an eighth). "C5_D5" splits a unit. */
  melody?: string;
  counter?: string;
  feel?: Feel;
}

export interface Theme {
  name: string;
  bpm: number;
  style: Style;
  /** Scale for harmony lines, e.g. 'A minor', 'D dorian', 'G major'. */
  key: string;
  sections: Record<string, Section>;
  /** Section letters in order, e.g. "AABA". The whole form loops (after the intro). */
  form: string;
  /** Chords for a band-only intro that plays once. */
  intro?: string;
  /** Steps per melody token (default 2 = eighths). */
  unit?: number;
  swing?: number;
  duck?: number;
  /** Raw tracks appended as written. */
  extra?: Track[];
}

// ---------- Theory ----------

const QUALITIES: Record<string, number[]> = {
  '': [0, 4, 7],
  m: [0, 3, 7],
  '7': [0, 4, 7, 10],
  maj7: [0, 4, 7, 11],
  m7: [0, 3, 7, 10],
  mmaj7: [0, 3, 7, 11],
  dim: [0, 3, 6],
  dim7: [0, 3, 6, 9],
  m7b5: [0, 3, 6, 10],
  aug: [0, 4, 8],
  sus4: [0, 5, 7],
  sus2: [0, 2, 7],
  '7sus4': [0, 5, 7, 10],
  '6': [0, 4, 7, 9],
  m6: [0, 3, 7, 9],
  '9': [0, 4, 10, 14],
  m9: [0, 3, 10, 14],
  maj9: [0, 4, 11, 14],
  add9: [0, 4, 7, 14],
  '5': [0, 7],
};

const PC: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

function pitchClass(name: string): number {
  const m = /^([A-G])([#b]?)$/.exec(name);
  if (!m) throw new Error(`Bad pitch: ${name}`);
  return (PC[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0) + 12) % 12;
}

export interface Chord {
  root: number;
  bass: number;
  /** Intervals above the root. */
  tones: number[];
}

export function parseChord(sym: string): Chord | null {
  if (sym === 'N') return null;
  const m = /^([A-G][#b]?)([^/]*)(?:\/([A-G][#b]?))?$/.exec(sym);
  if (!m || !(m[2] in QUALITIES)) throw new Error(`Bad chord: ${sym}`);
  const root = pitchClass(m[1]);
  return { root, bass: m[3] ? pitchClass(m[3]) : root, tones: QUALITIES[m[2]] };
}

const MODES: Record<string, number[]> = {
  major: [0, 2, 4, 5, 7, 9, 11],
  minor: [0, 2, 3, 5, 7, 8, 10],
  harmonic: [0, 2, 3, 5, 7, 8, 11],
  dorian: [0, 2, 3, 5, 7, 9, 10],
  mixolydian: [0, 2, 4, 5, 7, 9, 10],
  phrygian: [0, 1, 3, 5, 7, 8, 10],
  lydian: [0, 2, 4, 6, 7, 9, 11],
};

function scaleOf(key: string): number[] {
  const [tonic, mode] = key.split(' ');
  const base = pitchClass(tonic);
  const steps = MODES[mode];
  if (!steps) throw new Error(`Bad key: ${key}`);
  return steps.map((s) => (s + base) % 12);
}

const NAMES = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
export const midiName = (m: number): string => `${NAMES[((m % 12) + 12) % 12]}${Math.floor(m / 12) - 1}`;

/** Nearest MIDI note with this pitch class at or above `low`. */
const atOrAbove = (pc: number, low: number) => low + ((pc - low) % 12 + 12) % 12;

// ---------- Grid ----------

interface Grid {
  barSteps: number;
  stepsPerBeat: number;
}

function gridOf(style: Style): Grid {
  return style.meter === 4 ? { barSteps: 16, stepsPerBeat: 4 } : style.meter === 3 ? { barSteps: 12, stepsPerBeat: 4 } : { barSteps: 12, stepsPerBeat: 6 };
}

/** A bar's chords spread over its steps. */
function chordSteps(chords: string, barSteps: number): (Chord | null)[][] {
  return chords
    .trim()
    .split(/\s+/)
    .map((bar) => {
      const parts = bar.split(',').map(parseChord);
      const per = barSteps / parts.length;
      return Array.from({ length: barSteps }, (_, s) => parts[Math.floor(s / per)]);
    });
}

interface Note {
  step: number;
  len: number;
  midi: number[];
  accent?: '!' | '?';
}

/** Lays notes into a token array. */
function render(notes: Note[], total: number): string {
  const tok: string[] = Array(total).fill('.');
  for (const n of notes) {
    if (n.step >= total) continue;
    tok[n.step] = n.midi.length ? n.midi.map(midiName).join('+') + (n.accent ?? '') : 'x' + (n.accent ?? '');
    for (let i = 1; i < n.len && n.step + i < total; i++) tok[n.step + i] = '-';
  }
  return tok.join(' ');
}

/** Template token run lengths: a token followed by '-' holds. */
function templateNotes(tpl: string, barSteps: number, where: string): { step: number; len: number; tok: string }[] {
  const tokens = tpl.trim().split(/\s+/);
  if (tokens.length !== barSteps) throw new Error(`${where}: template has ${tokens.length} steps, needs ${barSteps}: "${tpl}"`);
  const out: { step: number; len: number; tok: string }[] = [];
  tokens.forEach((t, i) => {
    if (t === '.') return;
    if (t === '-') {
      const last = out[out.length - 1];
      if (last && last.step + last.len === i) last.len++;
      return;
    }
    out.push({ step: i, len: 1, tok: t });
  });
  return out;
}

function parseMelody(text: string, barSteps: number, unit: number, transpose: number, where: string): Note[][] {
  const bars = text.split('|').map((b) => b.trim());
  const per = barSteps / unit;
  return bars.map((bar, bi) => {
    const toks = bar.split(/\s+/).filter(Boolean);
    if (toks.length !== per) throw new Error(`${where} bar ${bi + 1}: ${toks.length} units, needs ${per}: "${bar}"`);
    const notes: Note[] = [];
    let last: Note | null = null;
    const put = (tok: string, step: number, len: number) => {
      if (tok === '.') {
        last = null;
        return;
      }
      if (tok === '-') {
        if (last) last.len += len;
        return;
      }
      let accent: '!' | '?' | undefined;
      if (tok.endsWith('!') || tok.endsWith('?')) {
        accent = tok.slice(-1) as '!' | '?';
        tok = tok.slice(0, -1);
      }
      last = { step, len, midi: tok.split('+').map((n) => noteToMidi(n) + transpose), accent };
      notes.push(last);
    };
    toks.forEach((tok, i) => {
      const subs = tok.split('_');
      const sl = unit / subs.length;
      if (!Number.isInteger(sl)) throw new Error(`${where} bar ${bi + 1}: "${tok}" doesn't split evenly`);
      subs.forEach((s, j) => put(s, i * unit + j * sl, sl));
    });
    return notes;
  });
}

// ---------- Voicing ----------

function voice(chord: Chord, range: [number, number], count: number, prev: number[] | null): number[] {
  let pcs = chord.tones.map((t) => (t + chord.root) % 12);
  // Thin out big chords: drop the fifth first, then the root.
  while (pcs.length > count) {
    const five = pcs.indexOf((chord.root + 7) % 12);
    pcs.splice(five > 0 ? five : 0, 1);
  }
  const [lo, hi] = range;
  const options: number[][] = [];
  const walk = (i: number, acc: number[]) => {
    if (i === pcs.length) {
      const s = [...acc].sort((a, b) => a - b);
      if (s[s.length - 1] - s[0] <= 14) options.push(s);
      return;
    }
    for (let m = atOrAbove(pcs[i], lo); m <= hi; m += 12) if (!acc.includes(m)) walk(i + 1, [...acc, m]);
  };
  walk(0, []);
  if (!options.length) return pcs.map((pc) => atOrAbove(pc, lo));
  const centre = (lo + hi) / 2;
  const cost = (v: number[]) => {
    const mean = v.reduce((a, b) => a + b, 0) / v.length;
    if (!prev) return Math.abs(mean - centre);
    const p = [...prev].sort((a, b) => a - b);
    let c = 0;
    for (let i = 0; i < v.length; i++) c += Math.abs(v[i] - p[Math.min(i, p.length - 1)]);
    return c + Math.abs(mean - centre) * 0.3;
  };
  options.sort((a, b) => cost(a) - cost(b));
  return options[0];
}

// ---------- The band ----------

interface Bar {
  chords: (Chord | null)[];
  feel: Feel;
  /** Index of this bar inside its section. */
  index: number;
  sectionLength: number;
  repeat: boolean;
  intro: boolean;
  melody: Note[] | null;
  counter: Note[] | null;
}

function bassNote(tok: string, chord: Chord, next: Chord | null, low: number): number[] | null {
  const root = atOrAbove(chord.bass, low);
  const r = atOrAbove(chord.root, low);
  const third = chord.tones.find((t) => t === 3 || t === 4) ?? chord.tones[1] ?? 7;
  const seventh = chord.tones.find((t) => t === 10 || t === 11) ?? 10;
  switch (tok) {
    case 'R':
      return [root];
    case '8':
      return [root + 12];
    case '5':
      return [r + 7 > low + 14 ? r - 5 : r + 7];
    case 'L':
      return [r + 7 - 12 >= low - 5 ? r - 5 : r + 7];
    case '3':
      return [r + third];
    case '7':
      return [r + seventh - 12 >= low ? r + seventh - 12 : r + seventh];
    case '6':
      return [r + 9];
    case 'A': {
      if (!next) return [root];
      const target = atOrAbove(next.bass, low);
      return [target > root ? target - 1 : target + 1];
    }
    case 'x':
      return [];
    default:
      throw new Error(`Bad bass token ${tok}`);
  }
}

function chordTones(tok: string, v: number[], chord: Chord, range: [number, number]): number[] | null {
  if (tok === 'x') return v;
  if (tok === 'h') return v.slice(-2);
  if (tok === 'l') return v.slice(0, 1);
  if (tok === 'r') return [atOrAbove(chord.root, range[0])];
  const d = Number(tok);
  if (Number.isInteger(d) && d >= 1 && d <= 9) {
    // Arpeggio index into the voicing, climbing octaves past the top.
    const i = d - 1;
    return [v[i % v.length] + 12 * Math.floor(i / v.length)];
  }
  throw new Error(`Bad chord token ${tok}`);
}

function harmonyBelow(midi: number, chord: Chord | null, scale: number[]): number {
  if (chord) {
    const pcs = chord.tones.map((t) => (t + chord.root) % 12);
    if (pcs.includes(midi % 12)) {
      for (let d = 3; d <= 9; d++) if (pcs.includes((midi - d + 120) % 12)) return midi - d;
    }
  }
  // Passing note: a diatonic third below.
  let m = midi - 1;
  let steps = 0;
  while (steps < 2 && m > midi - 6) {
    if (scale.includes(m % 12)) steps++;
    if (steps < 2) m--;
  }
  return m;
}

/** Melody notes on a beat that rub a semitone against the chord (read by tools/music). */
export const ARRANGE_WARNINGS: string[] = [];

function lintMelody(name: string, letter: string, bars: Note[][], chords: (Chord | null)[][], stepsPerBeat: number): void {
  bars.forEach((notes, bi) => {
    for (const n of notes) {
      const chord = chords[bi][n.step];
      if (!chord || n.step % stepsPerBeat !== 0 || n.len < 2) continue;
      const pcs = chord.tones.map((t) => (t + chord.root) % 12);
      const pc = n.midi[0] % 12;
      if (pcs.includes(pc)) continue;
      // A semitone above a chord tone (the classic avoid note) rubs; a semitone below is a colour.
      if (pcs.some((c) => (pc - c + 12) % 12 === 1)) {
        ARRANGE_WARNINGS.push(`${name} ${letter} bar ${bi + 1}: ${midiName(n.midi[0])} over chord root ${NAMES[chord.root]}`);
      }
    }
  });
}

export function arrange(theme: Theme): Song {
  const { style } = theme;
  const grid = gridOf(style);
  const unit = theme.unit ?? 2;
  const scale = scaleOf(theme.key);
  const bars: Bar[] = [];
  const where = (s: string) => `${theme.name} ${s}`;

  if (theme.intro) {
    const cs = chordSteps(theme.intro, grid.barSteps);
    cs.forEach((chords, index) => bars.push({ chords, feel: 'light', index, sectionLength: cs.length, repeat: false, intro: true, melody: null, counter: null }));
  }
  const introSteps = bars.length * grid.barSteps;
  const seen: Record<string, number> = {};
  for (const letter of theme.form) {
    const sec = theme.sections[letter];
    if (!sec) throw new Error(where(`form uses missing section ${letter}`));
    const cs = chordSteps(sec.chords, grid.barSteps);
    const mel = sec.melody ? parseMelody(sec.melody, grid.barSteps, unit, (style.lead.octave ?? 0) * 12, where(`section ${letter}`)) : null;
    const ctr = sec.counter ? parseMelody(sec.counter, grid.barSteps, unit, (style.counter?.octave ?? 0) * 12, where(`counter ${letter}`)) : null;
    if (mel && mel.length !== cs.length) throw new Error(where(`section ${letter}: ${mel.length} melody bars vs ${cs.length} chord bars`));
    if (mel && !seen[letter]) lintMelody(theme.name, letter, mel, cs, grid.stepsPerBeat);
    const repeat = (seen[letter] = (seen[letter] ?? 0) + 1) > 1;
    cs.forEach((chords, index) =>
      bars.push({ chords, feel: sec.feel ?? 'full', index, sectionLength: cs.length, repeat, intro: false, melody: mel?.[index] ?? null, counter: ctr?.[index % ctr.length] ?? null }),
    );
  }

  const total = bars.length * grid.barSteps;
  const tracks: Track[] = [];
  const push = (part: Part, notes: Note[]) => {
    if (!notes.length) return;
    tracks.push({ instrument: part.instrument, volume: part.volume, pan: part.pan, reverb: part.reverb, delay: part.delay, pattern: render(notes, total) });
  };
  const chordAt = (barIdx: number, step: number) => bars[barIdx]?.chords[step] ?? null;
  const nextChord = (barIdx: number, step: number): Chord | null => {
    const here = chordAt(barIdx, step);
    for (let s = step + 1; s < grid.barSteps; s++) {
      const c = chordAt(barIdx, s);
      if (c && c !== here) return c;
    }
    return chordAt((barIdx + 1) % bars.length, 0) ?? (theme.intro ? null : chordAt(0, 0));
  };

  // Lead, its double, its harmony, and counter-melodies.
  const lead: Note[] = [], double: Note[] = [], harmony: Note[] = [], counter: Note[] = [];
  bars.forEach((bar, bi) => {
    const at = bi * grid.barSteps;
    for (const n of bar.melody ?? []) {
      const placed = { ...n, step: at + n.step };
      lead.push(placed);
      if (bar.repeat && bar.feel === 'full') {
        if (style.double) double.push({ ...placed, midi: n.midi.map((m) => m + 12 * (style.double!.octave ?? -1)) });
        if (style.harmony && n.len >= Math.min(2, unit)) harmony.push({ ...placed, midi: [harmonyBelow(n.midi[0], chordAt(bi, n.step), scale)] });
      }
    }
    for (const n of bar.counter ?? []) counter.push({ ...n, step: at + n.step });
  });
  push(style.lead, lead);
  if (style.double) push(style.double, double);
  if (style.harmony) push(style.harmony, harmony);
  if (style.counter) push(style.counter, counter);

  // Bass.
  const bass: Note[] = [];
  const low = style.bass.low ?? 36;
  bars.forEach((bar, bi) => {
    const tpls = bar.feel === 'full' && !bar.intro ? style.bass.pattern : style.bass.light ?? style.bass.pattern;
    const tpl = tpls[bar.index % tpls.length];
    for (const n of templateNotes(tpl, grid.barSteps, where('bass'))) {
      const chord = chordAt(bi, n.step);
      if (!chord) continue;
      const accent = n.tok.endsWith('!') ? '!' : n.tok.endsWith('?') ? '?' : undefined;
      const tok = accent ? n.tok.slice(0, -1) : n.tok;
      const midi = bassNote(tok, chord, nextChord(bi, n.step), low);
      if (midi) bass.push({ step: bi * grid.barSteps + n.step, len: n.len, midi, accent });
    }
  });
  push(style.bass, bass);

  // Comping and arpeggios share the template engine.
  for (const part of [style.comp, style.arp]) {
    if (!part) continue;
    const isArp = part === style.arp;
    const notes: Note[] = [];
    let prev: number[] | null = null;
    let prevChord: Chord | null = null;
    let v: number[] = [];
    bars.forEach((bar, bi) => {
      if (isArp && (bar.feel !== 'full' || bar.intro)) return;
      if (!isArp && bar.feel === 'break') return;
      const tpls = bar.feel === 'full' && !bar.intro ? part.pattern : part.light ?? part.pattern;
      const tpl = tpls[bar.index % tpls.length];
      for (const n of templateNotes(tpl, grid.barSteps, where(isArp ? 'arp' : 'comp'))) {
        const chord = chordAt(bi, n.step);
        if (!chord) continue;
        if (chord !== prevChord) {
          v = voice(chord, part.range, part.voices ?? 3, prev);
          prev = v;
          prevChord = chord;
        }
        const accent = n.tok.endsWith('!') ? '!' : n.tok.endsWith('?') ? '?' : undefined;
        const tok = accent ? n.tok.slice(0, -1) : n.tok;
        const midi = chordTones(tok, v, chord, part.range);
        if (midi?.length) notes.push({ step: bi * grid.barSteps + n.step, len: n.len, midi, accent });
      }
    });
    push(part, notes);
  }

  // Pad: one sustained voicing per chord.
  if (style.pad) {
    const notes: Note[] = [];
    let prev: number[] | null = null;
    let run: Note | null = null;
    let runChord: Chord | null = null;
    bars.forEach((bar, bi) => {
      for (let s = 0; s < grid.barSteps; s++) {
        const c = bar.chords[s];
        const step = bi * grid.barSteps + s;
        if (c !== runChord || s === 0 && bar.index === 0) {
          runChord = c;
          if (!c) {
            run = null;
            continue;
          }
          const v = voice(c, style.pad!.range, style.pad!.voices ?? 3, prev);
          prev = v;
          run = { step, len: 1, midi: v };
          notes.push(run);
        } else if (run) run.len++;
      }
    });
    push(style.pad, notes);
  }

  // Drums.
  for (const d of style.drums) {
    const notes: Note[] = [];
    const midi = d.note ? [noteToMidi(d.note)] : [];
    bars.forEach((bar, bi) => {
      let tpls: string[] | undefined;
      if (bar.feel === 'break') tpls = d.break;
      else if (bar.intro || bar.feel === 'light') tpls = d.light;
      else tpls = d.main;
      const last = bar.index === bar.sectionLength - 1 && bar.sectionLength >= 4;
      let tpl = tpls?.[bar.index % tpls.length];
      if (last && d.fill && bar.feel === 'full' && !bar.intro) tpl = d.fill;
      // Into the loop point from an intro: fill there too.
      if (bar.intro && bar.index === bar.sectionLength - 1 && d.fill) tpl = d.fill;
      if (!tpl) return;
      for (const n of templateNotes(tpl, grid.barSteps, where(`drum ${d.instrument}`))) {
        const accent = n.tok.endsWith('!') ? '!' : n.tok.endsWith('?') ? '?' : undefined;
        const tok = accent ? n.tok.slice(0, -1) : n.tok;
        const m = tok === 'x' ? midi : [noteToMidi(tok)];
        notes.push({ step: bi * grid.barSteps + n.step, len: n.len, midi: m, accent });
      }
    });
    tracks.push({ instrument: d.instrument, volume: d.volume, pan: d.pan, reverb: d.reverb, pattern: render(notes, total) });
  }

  // A cymbal into each full section.
  if (style.crash) {
    const notes: Note[] = [];
    bars.forEach((bar, bi) => {
      if (bar.index === 0 && bar.feel === 'full' && !bar.intro) notes.push({ step: bi * grid.barSteps, len: 1, midi: [] });
    });
    push(style.crash, notes);
  }

  for (const t of theme.extra ?? []) tracks.push(t);

  return {
    name: theme.name,
    bpm: theme.bpm,
    stepsPerBeat: grid.stepsPerBeat,
    tracks,
    swing: theme.swing ?? style.swing,
    duck: theme.duck ?? style.duck,
    loopStart: introSteps,
  };
}

/** Repeats a bar template string n times, for raw tracks. */
export const bars = (bar: string, n: number): string => Array(n).fill(bar).join(' ');
