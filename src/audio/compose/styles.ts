import type { DrumPart, Style } from './arrange';

/**
 * House bands. Each style is a full arrangement recipe; themes pick one and
 * may spread-override any part ({ ...styles.funk, lead: { ... } }).
 *
 * Template tokens (one per sixteenth; 16 per 4/4 bar, 12 per 3/4 or 6/8 bar):
 *   bass:  R root (or slash bass)  5 fifth  L fifth below  8 octave  3 third
 *          7 seventh  6 sixth  A approach note into the next chord
 *   chord: x whole voicing  h top two notes  l lowest note  r root
 *          1-9 single voicing notes (arpeggio, climbing octaves)
 *   drums: x hit
 *   all:   - hold   . rest   ! accent   ? ghost
 */

const kit = (instrument: DrumPart['instrument'], volume: number, rest: Omit<DrumPart, 'instrument' | 'volume'>): DrumPart => ({ instrument, volume, ...rest });

// ---------- Shared grooves ----------

const ROCK_KICK = 'x . . . . . . . x . x . . . . .';
const BACKBEAT = '. . . . x . . . . . . . x . . .';
const SNARE_FILL = '. . . . x . . . x . x x x! x x x!';
const EIGHTHS = 'x! . x . x! . x . x! . x . x! . x .';
const SIXTEENTHS = 'x! x? x x? x! x? x x? x! x? x x? x! x? x x?';
const OFFBEAT_8 = '. . x . . . x . . . x . . . x .';
const FOUR_FLOOR = 'x . . . x . . . x . . . x . . .';

export const styles = {
  /** Big bright pop-orchestral anthem: brass melody, strings, punchy drums. */
  anthem: {
    meter: 4,
    lead: { instrument: 'brass', volume: 0.4, pan: 0.05, reverb: 0.25 },
    double: { instrument: 'strings', volume: 0.14, octave: 0, pan: -0.25, reverb: 0.35 },
    harmony: { instrument: 'horn', volume: 0.12, pan: 0.3, reverb: 0.3 },
    counter: { instrument: 'glock', volume: 0.16, pan: 0.35, reverb: 0.35, delay: 0.15 },
    bass: { instrument: 'bass', volume: 0.36, pattern: ['R . . R 8 . R . . R . . 8 . 5 .', 'R . . R 8 . R . . R . 8 . 5 A .'], light: ['R - - - - - - - 5 - - - - - - -'] },
    comp: { instrument: 'guitar', volume: 0.11, range: [55, 72], pan: -0.4, reverb: 0.15, pattern: ['. . x . . x . . . . x . . x . x'], light: ['x - - - - - - - x - - - - - - -'] },
    pad: { instrument: 'strings', volume: 0.09, range: [55, 74], voices: 4, pan: 0.2, reverb: 0.4 },
    arp: { instrument: 'pluck', volume: 0.08, range: [67, 84], pan: 0.45, delay: 0.25, pattern: ['1 . 2 . 3 . 4 . 1 . 2 . 3 . 4 .'] },
    drums: [
      kit('kick', 0.321, { main: ['x . . . . . x . x . . . . . . .', 'x . . . . . x . x . x . . . . .'], light: ['x . . . . . . . x . . . . . . .'], fill: 'x . . . . . x . x . . . x . . .' }),
      kit('snare', 0.312, { main: [BACKBEAT], fill: SNARE_FILL }),
      kit('clap', 0.17, { main: [BACKBEAT], pan: 0.1 }),
      kit('hat', 0.074, { main: [SIXTEENTHS], light: [EIGHTHS], pan: 0.3 }),
      kit('openhat', 0.108, { main: ['. . . . . . . . . . . . . . x .'], pan: 0.3 }),
      kit('tom', 0.232, { main: [], fill: '. . . . . . . . . . . . G2 . E2 D2', pan: -0.2 }),
    ],
    crash: { instrument: 'crash', volume: 0.194, pan: -0.3, reverb: 0.2 },
  },

  /** Ceremonial brass fanfare with timpani and snare. */
  fanfare: {
    meter: 4,
    lead: { instrument: 'brass', volume: 0.4, reverb: 0.35 },
    double: { instrument: 'strings', volume: 0.14, octave: 1, pan: -0.3, reverb: 0.4 },
    harmony: { instrument: 'horn', volume: 0.12, pan: 0.3, reverb: 0.35 },
    counter: { instrument: 'horn', volume: 0.16, pan: -0.25, reverb: 0.35 },
    bass: { instrument: 'tuba', volume: 0.36, pattern: ['R - - - 5 - - - R - - - 5 - - -'], light: ['R - - - - - - - - - - - - - - -'] },
    comp: { instrument: 'horn', volume: 0.11, range: [53, 69], pan: 0.35, reverb: 0.3, pattern: ['x - . x x - . . x - . x x - . .'], light: ['x - - - - - - - x - - - - - - -'] },
    pad: { instrument: 'strings', volume: 0.09, range: [55, 76], voices: 4, pan: -0.15, reverb: 0.45 },
    arp: { instrument: 'harp', volume: 0.08, range: [62, 86], pan: 0.4, reverb: 0.4, pattern: ['1 2 3 4 5 6 5 4 1 2 3 4 5 6 5 4'] },
    drums: [
      kit('timpani', 0.28, { main: ['x . . . . . . . x . . . . . . .'], light: ['x . . . . . . . . . . . . . . .'], fill: 'x . . . x . . . x . x x x x x x', reverb: 0.3 }),
      kit('snare', 0.225, { main: ['x . x x x . x . x . x x x . x .'], light: ['. . . . x . . . . . . . x . . .'], fill: 'x x x x x x x x x x x x x! . x! .', pan: -0.1 }),
      kit('kick', 0.214, { main: ['x . . . . . . . x . . . . . . .'] }),
    ],
    crash: { instrument: 'crash', volume: 0.219, reverb: 0.3 },
  },

  /** Driving pop-rock chase: synth lead, power-chord guitar, 8th-note bass. */
  chase: {
    meter: 4,
    lead: { instrument: 'synthlead', volume: 0.4, reverb: 0.15, delay: 0.12 },
    double: { instrument: 'square', volume: 0.14, octave: 1, pan: 0.3 },
    harmony: { instrument: 'synthlead', volume: 0.12, pan: -0.35, delay: 0.1 },
    counter: { instrument: 'glock', volume: 0.16, pan: 0.4, delay: 0.2 },
    bass: { instrument: 'bass', volume: 0.36, pattern: ['R . R . R . R . R . R . R . A .'], light: ['R - - - R - - - R - - - R - - -'] },
    comp: { instrument: 'guitar', volume: 0.11, range: [50, 64], voices: 3, pan: -0.45, pattern: ['x . x . x . x . x . x . x . x .'], light: ['x - - - - - - - x - - - - - - -'] },
    pad: { instrument: 'pad', volume: 0.09, range: [60, 76], pan: 0.3, reverb: 0.3 },
    drums: [
      kit('kick', 0.321, { main: [ROCK_KICK, 'x . . . . . . x x . x . . . . .'], light: [FOUR_FLOOR], fill: 'x . . . . . . . x . . . x . x .' }),
      kit('snare', 0.3, { main: [BACKBEAT], fill: SNARE_FILL }),
      kit('hat', 0.069, { main: [EIGHTHS], light: [OFFBEAT_8], pan: 0.3 }),
      kit('tom', 0.243, { main: [], fill: '. . . . . . . . . . . . A2 F2 D2 C2' }),
    ],
    crash: { instrument: 'crash', volume: 0.182, pan: -0.3 },
  },

  /** Tense minor ostinato: staccato strings, horn calls, taiko pulse. */
  tense: {
    meter: 4,
    lead: { instrument: 'horn', volume: 0.4, reverb: 0.35 },
    double: { instrument: 'strings', volume: 0.14, octave: 1, pan: -0.25, reverb: 0.35 },
    counter: { instrument: 'fiddle', volume: 0.16, pan: 0.3, reverb: 0.3 },
    bass: { instrument: 'synthbass', volume: 0.36, pattern: ['R R R R R R R R R R R R R R R R'], light: ['R . R . R . R . R . R . R . R .'] },
    arp: { instrument: 'pizz', volume: 0.08, range: [57, 74], pan: 0.4, reverb: 0.2, pattern: ['1 . 2 . 3 . 2 . 1 . 2 . 3 . 4 .'] },
    pad: { instrument: 'strings', volume: 0.09, range: [50, 67], pan: -0.2, reverb: 0.45 },
    drums: [
      kit('taiko', 0.3, { main: ['x . . x . . x . x . . . x . . .'], light: ['x . . . . . . . x . . . . . . .'], fill: 'x . x . x . x . x x x x x! . x! .', reverb: 0.25 }),
      kit('snare', 0.2, { main: [BACKBEAT], fill: 'x x x x x x x x x x x x x x x x' }),
      kit('hat', 0.055, { main: [SIXTEENTHS], light: [OFFBEAT_8], pan: 0.3 }),
      kit('kick', 0.236, { main: [ROCK_KICK] }),
    ],
    crash: { instrument: 'crash', volume: 0.158, reverb: 0.25 },
  },

  /** Tight funk: clav, slap-ish bass, brass lead, 16th hats with ghost snares. */
  funk: {
    meter: 4,
    lead: { instrument: 'brass', volume: 0.4, reverb: 0.18 },
    double: { instrument: 'synthlead', volume: 0.14, octave: 0, pan: 0.3 },
    harmony: { instrument: 'brass', volume: 0.12, pan: -0.3, reverb: 0.2 },
    counter: { instrument: 'epiano', volume: 0.16, pan: -0.3, reverb: 0.2 },
    bass: { instrument: 'bass', volume: 0.36, pattern: ['R! . . 8 . . R . . R . 8 . 7 5 .', 'R! . . 8 . . R . R . . 8 . 5 A .'], light: ['R . . . . . . . R . . . . . . .'] },
    comp: { instrument: 'clav', volume: 0.11, range: [60, 74], pan: -0.4, pattern: ['. x . x? . . x . . x . x? . . x .'], light: ['x . . . . . . . . . . . . . . .'] },
    pad: { instrument: 'organ', volume: 0.09, range: [55, 71], pan: 0.35, reverb: 0.2 },
    drums: [
      kit('kick', 0.321, { main: ['x . . x . . . . . . x . . x . .', 'x . . x . . . . . . x . . . . x'], light: ['x . . . . . . . x . . . . . . .'], fill: 'x . . x . . . . x . . . x . . .' }),
      kit('snare', 0.3, { main: ['. . . . x . . x? . x? . . x . . x?'], fill: '. . . . x . . x? . x? x x x! x x x!' }),
      kit('hat', 0.06, { main: [SIXTEENTHS], light: [EIGHTHS], pan: 0.3 }),
      kit('openhat', 0.1, { main: ['. . . . . . . . . . . . . . x .'], pan: 0.3 }),
      kit('cowbell', 0.1, { main: ['. . . . . . . . . . . . . . . .', 'x . . . . . x . . . x . . . . .'], pan: -0.4 }),
    ],
    crash: { instrument: 'crash', volume: 0.17 },
    swing: 0.08,
  },

  /** Disco: four on the floor, octave bass, string stabs, offbeat open hats. */
  disco: {
    meter: 4,
    lead: { instrument: 'strings', volume: 0.4, reverb: 0.3 },
    double: { instrument: 'brass', volume: 0.14, octave: 0, pan: 0.3, reverb: 0.2 },
    harmony: { instrument: 'strings', volume: 0.12, pan: -0.3, reverb: 0.3 },
    counter: { instrument: 'epiano', volume: 0.16, pan: -0.25, reverb: 0.2 },
    bass: { instrument: 'synthbass', volume: 0.36, pattern: ['R . 8 . R . 8 . R . 8 . R . 8 .'], light: ['R . . . R . . . R . . . R . . .'] },
    comp: { instrument: 'guitar', volume: 0.11, range: [62, 76], pan: -0.45, pattern: ['. x? x . . x? x . . x? x . . x? x .'] },
    pad: { instrument: 'pad', volume: 0.09, range: [57, 74], voices: 4, pan: 0.25, reverb: 0.35 },
    arp: { instrument: 'pluck', volume: 0.08, range: [69, 86], pan: 0.45, delay: 0.25, pattern: ['1 2 3 4 1 2 3 4 1 2 3 4 1 2 3 4'] },
    drums: [
      kit('kick', 0.343, { main: [FOUR_FLOOR], light: [FOUR_FLOOR] }),
      kit('clap', 0.204, { main: [BACKBEAT], light: [BACKBEAT] }),
      kit('snare', 0.156, { main: [BACKBEAT], fill: '. . . . x . . . x . x . x x x x' }),
      kit('openhat', 0.117, { main: [OFFBEAT_8], light: [OFFBEAT_8], pan: 0.3 }),
      kit('hat', 0.041, { main: [SIXTEENTHS], pan: 0.35 }),
      kit('tambourine', 0.08, { main: ['. . . . x . . . . . . . x . . .'], pan: -0.4 }),
    ],
    crash: { instrument: 'crash', volume: 0.17 },
    duck: 0.25,
  },

  /** Ska: guitar and organ skanks on the off-beats, walking bass, brass lead. */
  ska: {
    meter: 4,
    lead: { instrument: 'brass', volume: 0.4, reverb: 0.2 },
    double: { instrument: 'brass', volume: 0.14, octave: -1, pan: -0.25 },
    harmony: { instrument: 'horn', volume: 0.12, pan: 0.3 },
    counter: { instrument: 'organ', volume: 0.16, pan: 0.3 },
    bass: { instrument: 'bass', volume: 0.36, pattern: ['R . 3 . 5 . 6 . 8 . 6 . 5 . A .'], light: ['R . . . 5 . . . R . . . 5 . . .'] },
    comp: { instrument: 'guitar', volume: 0.11, range: [60, 72], pan: -0.4, pattern: ['. . x . . . x . . . x . . . x .'] },
    arp: { instrument: 'organ', volume: 0.08, range: [60, 74], pan: 0.4, pattern: ['. . h . . . h . . . h . . . h .'] },
    drums: [
      kit('kick', 0.3, { main: ['x . . . . . . . x . . . . . . .'], light: ['x . . . . . . . . . . . . . . .'], fill: 'x . . . . . . . x . . . x . . .' }),
      kit('snare', 0.287, { main: [BACKBEAT], fill: '. . . . x . . . x x . x x x! x x!' }),
      kit('hat', 0.069, { main: [EIGHTHS], light: [OFFBEAT_8], pan: 0.3 }),
      kit('rim', 0.086, { main: ['. . . . . . . x . . . . . . . .'], pan: -0.2 }),
    ],
    crash: { instrument: 'crash', volume: 0.17 },
  },

  /** 6/8 sea shanty: accordion and fiddle, oom-pah bass and strummed chords. */
  shanty: {
    meter: 6,
    lead: { instrument: 'reed', volume: 0.4, pan: -0.1, reverb: 0.25 },
    double: { instrument: 'fiddle', volume: 0.14, octave: 0, pan: 0.3, reverb: 0.3 },
    harmony: { instrument: 'reed', volume: 0.12, pan: -0.35, reverb: 0.25 },
    counter: { instrument: 'whistle', volume: 0.16, pan: 0.35, reverb: 0.35 },
    bass: { instrument: 'tuba', volume: 0.36, pattern: ['R - - - - - 5 - - - - -', 'R - - - - - L - - - A -'], light: ['R - - - - - - - - - - -'] },
    comp: { instrument: 'guitar', volume: 0.11, range: [55, 69], pan: -0.4, reverb: 0.15, pattern: ['. . x . x . . . x . x .'], light: ['x - - - - - x - - - - -'] },
    pad: { instrument: 'reed', volume: 0.09, range: [52, 67], pan: 0.3, reverb: 0.3 },
    drums: [
      kit('taiko', 0.25, { main: ['x . . . . . x . . . x .'], light: ['x . . . . . x . . . . .'], fill: 'x . x . x . x . x . x x', reverb: 0.2 }),
      kit('tambourine', 0.12, { main: ['. . x . x . . . x . x .'], pan: 0.35 }),
      kit('snare', 0.125, { main: ['. . . . . . x . . . . .'], fill: '. . . . . . x x x x x! .' }),
    ],
    crash: { instrument: 'crash', volume: 0.121, reverb: 0.3 },
  },

  /** Cowboy two-step: train-beat brushes, banjo rolls, upright bass, fiddle lead. */
  western: {
    meter: 4,
    lead: { instrument: 'fiddle', volume: 0.4, reverb: 0.25 },
    double: { instrument: 'reed', volume: 0.14, octave: 0, pan: 0.3, reverb: 0.2 },
    harmony: { instrument: 'fiddle', volume: 0.12, pan: -0.35, reverb: 0.25 },
    counter: { instrument: 'whistle', volume: 0.16, pan: 0.35, reverb: 0.4, delay: 0.15 },
    bass: { instrument: 'upright', volume: 0.36, pattern: ['R . . . 5 . . . R . . . 5 . . .', 'R . . . 5 . . . R . . . 5 . A .'], light: ['R . . . . . . . 5 . . . . . . .'] },
    comp: { instrument: 'guitar', volume: 0.11, range: [52, 67], pan: -0.4, pattern: ['. . . . x . x . . . . . x . x .'], light: ['x - - - - - - - x - - - - - - -'] },
    arp: { instrument: 'banjo', volume: 0.08, range: [62, 79], pan: 0.45, pattern: ['1 3 5 1 3 5 1 3 2 4 6 2 4 6 2 4'] },
    drums: [
      kit('kick', 0.257, { main: ['x . . . . . . . x . . . . . . .'], light: ['x . . . . . . . x . . . . . . .'] }),
      kit('brush', 0.204, { main: ['x x? x x? x! x? x x? x x? x x? x! x? x x?'], light: ['x . x . x! . x . x . x . x! . x .'], fill: 'x x x x x! x x x x! x x x x! x! x! x!', pan: 0.1 }),
      kit('snare', 0.137, { main: [BACKBEAT] }),
      kit('woodblock', 0.089, { main: ['. . . . . . . . . . . . . . . .', '. . . . . . . . . . . . . . x .'], pan: -0.4 }),
    ],
    crash: { instrument: 'ride', volume: 0.125, pan: -0.3 },
    swing: 0.12,
  },

  /** Space-age synth funk: delay-drenched lead, e-piano, sixteenth arps, sidechain. */
  space: {
    meter: 4,
    lead: { instrument: 'synthlead', volume: 0.4, reverb: 0.3, delay: 0.3 },
    double: { instrument: 'vibes', volume: 0.14, octave: 0, pan: 0.3, reverb: 0.3 },
    harmony: { instrument: 'synthlead', volume: 0.12, pan: -0.4, delay: 0.25 },
    counter: { instrument: 'vibes', volume: 0.16, pan: 0.3, reverb: 0.35, delay: 0.2 },
    bass: { instrument: 'synthbass', volume: 0.36, pattern: ['R . R 8 . R . 8 R . R 8 . R 7 8', 'R . R 8 . R . 8 R . R 8 . 5 A .'], light: ['R - - - - - - - R - - - - - - -'] },
    comp: { instrument: 'epiano', volume: 0.11, range: [57, 72], voices: 4, pan: -0.3, reverb: 0.25, pattern: ['x - - . . . x - . . x - - . . .'], light: ['x - - - - - - - - - - - - - - -'] },
    pad: { instrument: 'pad', volume: 0.09, range: [55, 74], voices: 4, pan: 0.2, reverb: 0.5 },
    arp: { instrument: 'pluck', volume: 0.08, range: [67, 84], pan: 0.45, delay: 0.35, reverb: 0.2, pattern: ['1 2 3 4 2 3 4 5 1 2 3 4 2 3 4 5'] },
    drums: [
      kit('kick', 0.321, { main: ['x . . . . . . . x . x . . . . .', 'x . . . . . . . x . . . . . x .'], light: ['x . . . . . . . . . . . . . . .'] }),
      kit('clap', 0.193, { main: [BACKBEAT], fill: '. . . . x . . . . . x . x . x x', reverb: 0.3 }),
      kit('hat', 0.06, { main: [SIXTEENTHS], light: [OFFBEAT_8], pan: 0.35 }),
      kit('shaker', 0.089, { main: [OFFBEAT_8], light: [OFFBEAT_8], pan: -0.4 }),
    ],
    crash: { instrument: 'crash', volume: 0.134, reverb: 0.4 },
    duck: 0.3,
  },

  /** Spooky 3/4 waltz: tuba oom, harpsichord pah-pahs, celesta lead, choir. */
  spookyWaltz: {
    meter: 3,
    lead: { instrument: 'celesta', volume: 0.4, reverb: 0.4, delay: 0.1 },
    double: { instrument: 'organ', volume: 0.14, octave: -1, pan: -0.3, reverb: 0.3 },
    harmony: { instrument: 'musicbox', volume: 0.12, pan: 0.35, reverb: 0.4 },
    counter: { instrument: 'choir', volume: 0.16, pan: -0.2, reverb: 0.5 },
    bass: { instrument: 'tuba', volume: 0.36, pattern: ['R - - - . . . . . . . .', '5 - - - . . . . . . . .'], light: ['R - - - - - - - - - - -'] },
    comp: { instrument: 'harpsichord', volume: 0.11, range: [57, 72], pan: 0.35, reverb: 0.25, pattern: ['. . . . x . . . x . . .'] },
    pad: { instrument: 'choir', volume: 0.09, range: [57, 72], pan: -0.25, reverb: 0.5 },
    drums: [
      kit('kick', 0.193, { main: ['x . . . . . . . . . . .'], light: ['x . . . . . . . . . . .'] }),
      kit('rim', 0.086, { main: ['. . . . x . . . x . . .'], pan: 0.2, reverb: 0.3 }),
      kit('shaker', 0.062, { main: ['. . x . . . x . . . x .'], pan: -0.35 }),
      kit('tom', 0.203, { main: [], fill: '. . . . . . x . x . x .', note: 'D2', reverb: 0.3 }),
    ],
    crash: { instrument: 'gong', volume: 0.104, reverb: 0.5 },
  },

  /** Alpine polka: oom-pah on 1 and 3, accordion stabs, sleigh bells, glockenspiel. */
  polka: {
    meter: 4,
    lead: { instrument: 'brass', volume: 0.4, reverb: 0.3 },
    double: { instrument: 'glock', volume: 0.14, octave: 1, pan: 0.35, reverb: 0.35 },
    harmony: { instrument: 'horn', volume: 0.12, pan: -0.3, reverb: 0.3 },
    counter: { instrument: 'flute', volume: 0.16, pan: 0.3, reverb: 0.35 },
    bass: { instrument: 'tuba', volume: 0.36, pattern: ['R - . . . . . . 5 - . . . . . .', 'R - . . . . . . L - . . A - . .'], light: ['R - - - - - - - 5 - - - - - - -'] },
    comp: { instrument: 'reed', volume: 0.11, range: [57, 72], pan: -0.4, pattern: ['. . . . x - . . . . . . x - . .'], light: ['x - - - - - - - x - - - - - - -'] },
    pad: { instrument: 'strings', volume: 0.09, range: [60, 76], pan: 0.2, reverb: 0.4 },
    drums: [
      kit('kick', 0.236, { main: ['x . . . . . . . x . . . . . . .'], light: ['x . . . . . . . x . . . . . . .'] }),
      kit('snare', 0.187, { main: [BACKBEAT], fill: '. . . . x . . . x . x . x x x! x!' }),
      kit('sleigh', 0.13, { main: ['x . x . x . x . x . x . x . x .'], light: ['x . . . x . . . x . . . x . . .'], pan: 0.35 }),
      kit('hat', 0.037, { main: [OFFBEAT_8], pan: -0.3 }),
    ],
    crash: { instrument: 'crash', volume: 0.146, reverb: 0.3 },
  },

  /** Calypso: steel drum lead, marimba, strummed guitar, congas and clave. */
  calypso: {
    meter: 4,
    lead: { instrument: 'steel', volume: 0.4, reverb: 0.25, delay: 0.1 },
    double: { instrument: 'marimba', volume: 0.14, octave: -1, pan: -0.3, reverb: 0.2 },
    harmony: { instrument: 'steel', volume: 0.12, pan: 0.35, reverb: 0.25 },
    counter: { instrument: 'flute', volume: 0.16, pan: 0.35, reverb: 0.35 },
    bass: { instrument: 'bass', volume: 0.36, pattern: ['R - - 5 - - R - . . 5 - R - A -'], light: ['R - - - - - - - 5 - - - - - - -'] },
    comp: { instrument: 'guitar', volume: 0.11, range: [57, 71], pan: -0.4, pattern: ['x . . x . . x . . x . x . x . .'] },
    arp: { instrument: 'marimba', volume: 0.08, range: [62, 79], pan: 0.4, reverb: 0.2, pattern: ['1 . 3 . 2 . 3 . 1 . 3 . 2 . 4 .'] },
    pad: { instrument: 'pad', volume: 0.09, range: [57, 72], reverb: 0.4 },
    drums: [
      kit('kick', 0.257, { main: ['x . . x . . . . x . . x . . . .'], light: ['x . . . . . . . x . . . . . . .'] }),
      kit('conga', 0.17, { main: ['. . G3 . . . D3 D3 . . G3 . . . D3 .'], light: ['. . . . . . D3 . . . . . . . D3 .'], fill: 'G3 . G3 . D3 . D3 . G3 G3 D3 D3 G3 D3 C3 C3', pan: -0.3 }),
      kit('rim', 0.086, { main: ['x . . x . . x . . . x . x . . .'], pan: 0.25 }),
      kit('shaker', 0.089, { main: [SIXTEENTHS], light: [OFFBEAT_8], pan: 0.4 }),
      kit('snare', 0.125, { main: [BACKBEAT] }),
    ],
    crash: { instrument: 'crash', volume: 0.109, reverb: 0.3 },
    swing: 0.1,
  },

  /** Temple adventure: bamboo flute, koto, taiko and gong, strings underneath. */
  temple: {
    meter: 4,
    lead: { instrument: 'flute', volume: 0.4, reverb: 0.45, delay: 0.12 },
    double: { instrument: 'strings', volume: 0.14, octave: -1, pan: -0.3, reverb: 0.45 },
    harmony: { instrument: 'koto', volume: 0.12, pan: 0.35, reverb: 0.35 },
    counter: { instrument: 'koto', volume: 0.16, pan: 0.35, reverb: 0.35 },
    bass: { instrument: 'upright', volume: 0.36, pattern: ['R . . . . . R . 5 . . . . . . .', 'R . . . . . R . 5 . . . 8 . A .'], light: ['R - - - - - - - - - - - - - - -'] },
    arp: { instrument: 'koto', volume: 0.08, range: [62, 81], pan: 0.4, reverb: 0.3, pattern: ['1 . 2 . 3 . 4 . 3 . 2 . 4 . 5 .'] },
    pad: { instrument: 'strings', volume: 0.09, range: [52, 69], pan: -0.2, reverb: 0.5 },
    drums: [
      kit('taiko', 0.31, { main: ['x . . . . . x . x . . . . . . .', 'x . . . . . x . x . . . x . x .'], light: ['x . . . . . . . . . . . . . . .'], fill: 'x . . x . . x . x . x . x x x! x!', reverb: 0.35 }),
      kit('tom', 0.174, { main: ['. . . . x . . . . . . . x . . .'], note: 'A2', reverb: 0.3 }),
      kit('shaker', 0.089, { main: [OFFBEAT_8], light: [OFFBEAT_8], pan: 0.35 }),
      kit('woodblock', 0.089, { main: ['. . . . . . . . . . . . . . x .'], pan: -0.35, reverb: 0.3 }),
    ],
    crash: { instrument: 'gong', volume: 0.173, reverb: 0.5 },
  },

  /** Modern chiptune: pulse leads and fast arps over a real drum kit. */
  chip: {
    meter: 4,
    lead: { instrument: 'pulse', volume: 0.4, reverb: 0.12, delay: 0.12 },
    double: { instrument: 'square', volume: 0.14, octave: 1, pan: 0.35 },
    harmony: { instrument: 'triangle', volume: 0.12, pan: -0.35 },
    counter: { instrument: 'bell', volume: 0.16, pan: 0.35, reverb: 0.3 },
    bass: { instrument: 'bass', volume: 0.36, pattern: ['R . 8 . R . 8 . R . 8 . 5 . 8 .', 'R . 8 . R . 8 . R . 8 . 5 . A .'], light: ['R . . . . . . . R . . . . . . .'] },
    arp: { instrument: 'square', volume: 0.08, range: [64, 81], pan: -0.4, delay: 0.2, pattern: ['1 2 3 4 1 2 3 4 1 2 3 4 1 2 3 4'] },
    pad: { instrument: 'pad', volume: 0.09, range: [57, 72], pan: 0.25, reverb: 0.35 },
    drums: [
      kit('kick', 0.309, { main: [ROCK_KICK, 'x . . . . . . x x . . . . . . .'], light: ['x . . . . . . . x . . . . . . .'] }),
      kit('snare', 0.275, { main: [BACKBEAT], fill: SNARE_FILL }),
      kit('hat', 0.065, { main: [EIGHTHS], light: [OFFBEAT_8], pan: 0.3 }),
      kit('openhat', 0.083, { main: ['. . . . . . . . . . . . . . x .'], pan: 0.3 }),
    ],
    crash: { instrument: 'crash', volume: 0.146 },
  },

  /** Surf rock: twangy reverb guitar lead, organ, driving bass and tom rolls. */
  surf: {
    meter: 4,
    lead: { instrument: 'guitar', volume: 0.4, reverb: 0.45, delay: 0.12 },
    double: { instrument: 'organ', volume: 0.14, octave: 0, pan: 0.35 },
    harmony: { instrument: 'guitar', volume: 0.12, pan: -0.4, reverb: 0.4 },
    counter: { instrument: 'organ', volume: 0.16, pan: 0.35, reverb: 0.2 },
    bass: { instrument: 'bass', volume: 0.36, pattern: ['R . R . 5 . 5 . 8 . 8 . 5 . 5 .', 'R . R . 5 . 5 . 8 . 5 . 3 . A .'], light: ['R . . . . . . . R . . . . . . .'] },
    comp: { instrument: 'organ', volume: 0.11, range: [57, 72], pan: -0.35, pattern: ['. . x . . . x . . . x . . . x .'] },
    drums: [
      kit('kick', 0.3, { main: ['x . . . . . . . x . x . . . . .'], light: ['x . . . . . . . x . . . . . . .'] }),
      kit('snare', 0.281, { main: [BACKBEAT], fill: '. . . . x . . . . . . . . . . .' }),
      kit('tom', 0.243, { main: ['. . . . . . . . . . . . . . . .', '. . . . . . . . . . . . . . G2 F2'], fill: 'x x A2 A2 G2 G2 F2 F2 E2 E2 D2 D2 C2 C2 C2 C2', note: 'A2', reverb: 0.2 }),
      kit('ride', 0.088, { main: [EIGHTHS], light: [EIGHTHS], pan: 0.35 }),
      kit('tambourine', 0.1, { main: [BACKBEAT], pan: -0.4 }),
    ],
    crash: { instrument: 'crash', volume: 0.17 },
  },

  /** Swing combo: walking upright bass, ride, brushes, e-piano comping, vibes. */
  swing: {
    meter: 4,
    lead: { instrument: 'vibes', volume: 0.4, reverb: 0.3 },
    double: { instrument: 'flute', volume: 0.14, octave: 0, pan: 0.3, reverb: 0.3 },
    harmony: { instrument: 'horn', volume: 0.12, pan: -0.35, reverb: 0.3 },
    counter: { instrument: 'horn', volume: 0.16, pan: -0.3, reverb: 0.3 },
    bass: { instrument: 'upright', volume: 0.36, pattern: ['R - - - 3 - - - 5 - - - A - - -', 'R - - - 5 - - - 6 - - - A - - -'], light: ['R - - - - - - - 5 - - - - - - -'] },
    comp: { instrument: 'epiano', volume: 0.11, range: [55, 70], voices: 4, pan: -0.3, reverb: 0.2, pattern: ['x - - . . . x . . . . . . . . .', '. . . . . . x - . . . . x . . .'] },
    drums: [
      kit('ride', 0.112, { main: ['x . . . x . x . x . . . x . x .'], light: ['x . . . x . x . x . . . x . x .'], pan: 0.35 }),
      kit('hat', 0.055, { main: [BACKBEAT], light: [BACKBEAT], pan: 0.3 }),
      kit('brush', 0.136, { main: ['x . . . x? . . . x . . . x? . . .'], pan: -0.1 }),
      kit('kick', 0.15, { main: ['x . . . . . . . . . . . . . . .', '. . . . . . . . . . . . . . x .'] }),
      kit('snare', 0.125, { main: [], fill: '. . . . . . x . . . x . x . x .' }),
    ],
    crash: { instrument: 'ride', volume: 0.138, pan: 0.35 },
    swing: 0.33,
  },

  /** Brass-band march: snare rudiments, tuba, horns. */
  march: {
    meter: 4,
    lead: { instrument: 'brass', volume: 0.4, reverb: 0.25 },
    double: { instrument: 'horn', volume: 0.14, octave: -1, pan: -0.3, reverb: 0.25 },
    harmony: { instrument: 'brass', volume: 0.12, pan: 0.3, reverb: 0.25 },
    counter: { instrument: 'flute', volume: 0.16, pan: 0.35, reverb: 0.3 },
    bass: { instrument: 'tuba', volume: 0.36, pattern: ['R - . . 5 - . . R - . . 5 - . .', 'R - . . 5 - . . R - . . A - . .'], light: ['R - - - - - - - 5 - - - - - - -'] },
    comp: { instrument: 'horn', volume: 0.11, range: [55, 69], pan: 0.35, pattern: ['. . x . . . x . . . x . . . x .'] },
    pad: { instrument: 'strings', volume: 0.09, range: [55, 72], reverb: 0.4 },
    drums: [
      kit('kick', 0.257, { main: ['x . . . x . . . x . . . x . . .'], light: ['x . . . . . . . x . . . . . . .'] }),
      kit('snare', 0.237, { main: ['x . x x x . x . x . x x x! . x .'], light: ['. . . . x . . . . . . . x . . .'], fill: 'x x x x x x x x x x x x x! . x! .' }),
      kit('crash', 0.061, { main: ['. . . . x . . . . . . . x . . .'], pan: 0.3 }),
    ],
    crash: { instrument: 'crash', volume: 0.182 },
  },

  /** Big-room electro: supersaw lead, sidechained everything, plucky arps. */
  electro: {
    meter: 4,
    lead: { instrument: 'supersaw', volume: 0.4, reverb: 0.25, delay: 0.2 },
    double: { instrument: 'pluck', volume: 0.14, octave: 1, pan: 0.35, delay: 0.25 },
    harmony: { instrument: 'supersaw', volume: 0.12, pan: -0.35, reverb: 0.25 },
    counter: { instrument: 'pluck', volume: 0.16, pan: -0.35, delay: 0.3 },
    bass: { instrument: 'synthbass', volume: 0.36, pattern: ['. . R . . . R . . . R . . . R .', '. . R . . . R . . . R . . . 8 .'], light: ['R - - - - - - - R - - - - - - -'] },
    arp: { instrument: 'pluck', volume: 0.08, range: [64, 84], pan: 0.4, delay: 0.3, pattern: ['1 2 3 1 2 3 1 2 3 1 2 3 4 3 2 1'] },
    pad: { instrument: 'pad', volume: 0.09, range: [55, 74], voices: 4, pan: -0.2, reverb: 0.5 },
    drums: [
      kit('kick', 0.364, { main: [FOUR_FLOOR], light: ['x . . . . . . . x . . . . . . .'], fill: 'x . . . x . . . x . x . x x x x' }),
      kit('clap', 0.204, { main: [BACKBEAT], fill: '. . . . x . . . x . x . x x x x', reverb: 0.3 }),
      kit('openhat', 0.1, { main: [OFFBEAT_8], pan: 0.3 }),
      kit('hat', 0.046, { main: [SIXTEENTHS], light: [OFFBEAT_8], pan: -0.35 }),
    ],
    crash: { instrument: 'crash', volume: 0.158, reverb: 0.3 },
    duck: 0.5,
  },

  /** Bossa lounge spy: nylon guitar, flute, rim clave, upright. */
  lounge: {
    meter: 4,
    lead: { instrument: 'flute', volume: 0.4, reverb: 0.35, delay: 0.1 },
    double: { instrument: 'vibes', volume: 0.14, octave: 0, pan: 0.35, reverb: 0.3 },
    harmony: { instrument: 'flute', volume: 0.12, pan: -0.35, reverb: 0.3 },
    counter: { instrument: 'vibes', volume: 0.16, pan: 0.35, reverb: 0.35 },
    bass: { instrument: 'upright', volume: 0.36, pattern: ['R - - 5 - - - - R - - 5 - - - -', 'R - - 5 - - - - R - - 5 - - A -'], light: ['R - - - - - - - 5 - - - - - - -'] },
    comp: { instrument: 'guitar', volume: 0.11, range: [52, 67], voices: 4, pan: -0.35, reverb: 0.2, pattern: ['x . . x . . x . . . x . . x . .'] },
    pad: { instrument: 'strings', volume: 0.09, range: [57, 74], reverb: 0.5 },
    drums: [
      kit('rim', 0.114, { main: ['x . . x . . x . . . x . x . . .', '. . x . x . . . x . . x . . x .'], light: ['x . . x . . x . . . x . x . . .'], pan: 0.2 }),
      kit('shaker', 0.08, { main: [SIXTEENTHS], light: [SIXTEENTHS], pan: 0.4 }),
      kit('kick', 0.171, { main: ['x . . x x . . . x . . x x . . .'] }),
      kit('hat', 0.037, { main: [BACKBEAT], pan: -0.3 }),
    ],
    crash: { instrument: 'ride', volume: 0.1, pan: 0.3 },
  },

  /** Circus oom-pah: calliope, tuba, cymbal crashes. */
  circus: {
    meter: 4,
    lead: { instrument: 'calliope', volume: 0.4, reverb: 0.25 },
    double: { instrument: 'glock', volume: 0.14, octave: 1, pan: 0.35, reverb: 0.3 },
    harmony: { instrument: 'calliope', volume: 0.12, pan: -0.35, reverb: 0.25 },
    counter: { instrument: 'brass', volume: 0.16, pan: -0.3, reverb: 0.25 },
    bass: { instrument: 'tuba', volume: 0.36, pattern: ['R - . . . . . . 5 - . . . . . .', 'R - . . . . . . L - . . A - . .'], light: ['R - - - - - - - 5 - - - - - - -'] },
    comp: { instrument: 'calliope', volume: 0.11, range: [57, 72], pan: 0.3, pattern: ['. . . . x - . . . . . . x - . .'] },
    drums: [
      kit('kick', 0.236, { main: ['x . . . . . . . x . . . . . . .'], light: ['x . . . . . . . x . . . . . . .'] }),
      kit('snare', 0.2, { main: [BACKBEAT], fill: 'x . x x x . x x x . x x x! x x x!' }),
      kit('crash', 0.049, { main: [BACKBEAT], pan: 0.3 }),
      kit('woodblock', 0.111, { main: ['. . x . . . x . . . x . . . x .'], pan: -0.35 }),
    ],
    crash: { instrument: 'crash', volume: 0.17 },
  },

  /** Laid-back hip-hop: swung boom-bap, e-piano chords, sub bass, horn hook. */
  hiphop: {
    meter: 4,
    lead: { instrument: 'brass', volume: 0.4, reverb: 0.25 },
    double: { instrument: 'synthlead', volume: 0.14, octave: 0, pan: 0.35, delay: 0.2 },
    harmony: { instrument: 'horn', volume: 0.12, pan: -0.3 },
    counter: { instrument: 'epiano', volume: 0.16, pan: 0.3, reverb: 0.25 },
    bass: { instrument: 'sub', volume: 0.36, pattern: ['R - - - - - - R - - R - - - - -', 'R - - - - - - R - - 5 - - - A -'], light: ['R - - - - - - - - - - - - - - -'] },
    comp: { instrument: 'epiano', volume: 0.11, range: [55, 72], voices: 4, pan: -0.3, reverb: 0.25, pattern: ['x - - - - - . . . . x - - - . .'] },
    drums: [
      kit('kick', 0.343, { main: ['x . . . . . . x . . x . . . . .', 'x . . x . . . . . . x . . . . .'], light: ['x . . . . . . . . . x . . . . .'] }),
      kit('snare', 0.312, { main: [BACKBEAT], fill: '. . . . x . . . . . . . x . x x' }),
      kit('clap', 0.113, { main: [BACKBEAT], pan: 0.15 }),
      kit('hat', 0.069, { main: ['x . x . x . x x? x . x . x . x .'], light: [EIGHTHS], pan: 0.3 }),
      kit('shaker', 0.053, { main: [OFFBEAT_8], pan: -0.4 }),
    ],
    crash: { instrument: 'crash', volume: 0.121 },
    swing: 0.22,
  },

  /** Floaty 3/4: flute over harp arpeggios and soft strings. */
  airy: {
    meter: 3,
    lead: { instrument: 'flute', volume: 0.4, reverb: 0.45, delay: 0.15 },
    double: { instrument: 'celesta', volume: 0.14, octave: 1, pan: 0.35, reverb: 0.4 },
    harmony: { instrument: 'strings', volume: 0.12, pan: -0.3, reverb: 0.45 },
    counter: { instrument: 'celesta', volume: 0.16, pan: 0.35, reverb: 0.45 },
    bass: { instrument: 'upright', volume: 0.36, pattern: ['R - - - . . . . 5 - - -', 'R - - - . . . . 8 - - -'], light: ['R - - - - - - - - - - -'] },
    arp: { instrument: 'harp', volume: 0.08, range: [57, 79], pan: 0.35, reverb: 0.4, pattern: ['1 . 2 . 3 . 4 . 5 . 4 .', '1 . 3 . 5 . 6 . 5 . 3 .'] },
    pad: { instrument: 'strings', volume: 0.09, range: [55, 72], pan: -0.2, reverb: 0.5 },
    drums: [
      kit('kick', 0.171, { main: ['x . . . . . . . . . . .'], light: ['x . . . . . . . . . . .'] }),
      kit('shaker', 0.071, { main: ['. . x . x . . . x . . .'], pan: 0.35 }),
      kit('tambourine', 0.06, { main: ['. . . . x . . . x . . .'], pan: -0.35 }),
    ],
    crash: { instrument: 'crash', volume: 0.085, reverb: 0.5 },
  },
} satisfies Record<string, Style>;
