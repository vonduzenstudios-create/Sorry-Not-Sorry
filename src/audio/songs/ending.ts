import { arrange } from '../compose/arrange';
import { styles } from '../compose/styles';
import type { Song } from '../sequencer';

/** Results: a proud brass-and-timpani fanfare in F for the awards and podium. */
export const endingTheme = arrange({
  name: 'Results',
  bpm: 112,
  key: 'F major',
  style: styles.fanfare,
  intro: 'F C',
  form: 'ABAB',
  sections: {
    A: {
      chords: 'F Bb Gm C F Bb C F',
      melody: ['C5 - F5 - A5 - - -', 'Bb5 - - - D6 - Bb5 -', 'G5 - - - D5 - G5 -', 'E5 - G5 - C6 - - -', 'C6 - - A5 F5 - A5 -', 'D6 - - Bb5 F5 - D6 -', 'C6 - - - E5 - G5 -', 'F5 - - - - - . .'].join(' | '),
    },
    B: {
      chords: 'Dm Bb F C Dm Bb Gm,C F',
      melody: ['A5 - - - F5 - A5 -', 'Bb5 - - - D6 - - -', 'C6 - - - A5 - F5 -', 'G5 - - - - - - -', 'A5 - D6 - - - A5 -', 'Bb5 - F5 - D5 - F5 -', 'G5 - Bb5 - E5 - G5 -', 'F5 - - - - - - -'].join(' | '),
      counter: ['F5 - - - - - - -', 'F5 - - - - - - -', 'F5 - - - - - - -', 'E5 - - - - - - -'].join(' | '),
    },
  },
});

/** "And the winner is...": a snare roll swelling over a timpani roll, 32nd notes at 120. */
const roll = (pre: string, n: number) => Array.from({ length: n }, (_, i) => (i < n / 3 ? 'x?' : i < (2 * n) / 3 ? 'x' : 'x!')).join(' ').replace(/^/, pre);
export const drumroll: Song = {
  name: 'Drumroll',
  bpm: 120,
  stepsPerBeat: 8,
  tracks: [
    { instrument: 'snare', volume: 0.22, pan: 0.1, reverb: 0.3, pattern: roll('', 40) },
    { instrument: 'timpani', volume: 0.22, reverb: 0.3, pattern: Array.from({ length: 40 }, (_, i) => (i % 2 ? '.' : i < 20 ? 'F2?' : 'F2')).join(' ') },
    { instrument: 'crash', volume: 0.05, reverb: 0.4, pattern: ['x?', ...Array(15).fill('.'), 'x?', ...Array(15).fill('.'), 'x', ...Array(7).fill('.')].join(' ') },
  ],
};
