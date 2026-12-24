import { arrange } from '../compose/arrange';
import { styles } from '../compose/styles';

/**
 * Pirate Cove: a rollicking 6/8 jig in D minor. Accordion sings the tune
 * over an oom-pah tuba, strummed guitar and a bodhran-style hand drum; the
 * fiddle joins in on the repeats and a tin whistle floats over the bridge.
 */
export const pirateTheme = arrange({
  name: 'Pirate Cove',
  bpm: 108,
  key: 'D dorian',
  style: styles.shanty,
  intro: 'Dm A',
  form: 'ABACAB',
  sections: {
    A: {
      chords: 'Dm C Dm A Dm C Bb,C Dm',
      melody: ['A4 - D5 D5 E5 F5', 'E5 - C5 C5 D5 E5', 'F5 - A5 G5 F5 E5', 'E5 - - C#5 - A4', 'A4 - D5 D5 E5 F5', 'G5 - E5 C5 D5 E5', 'F5 - D5 E5 - C5', 'D5 - - D5 - .'].join(' | '),
    },
    B: {
      chords: 'F C Dm A F C Bb,A Dm',
      melody: ['C6 - A5 F5 - A5', 'G5 - E5 C5 - E5', 'F5 - D5 A5 - F5', 'E5 - - A5 - -', 'C6 - A5 F5 G5 A5', 'G5 - E5 C5 D5 E5', 'F5 - D5 C#5 - E5', 'D5 - - - - .'].join(' | '),
    },
    C: {
      feel: 'light',
      chords: 'Bb F C Dm Bb F Gm A',
      melody: ['D5 - - F5 - -', 'C5 - - A4 - -', 'E5 - - G5 - -', 'F5 - - - - -', 'D5 - - F5 - D5', 'C5 - - F5 - A5', 'G5 - - Bb5 - G5', 'A5 - - E5 - C#5'].join(' | '),
      counter: ['Bb5 - - - - -', 'A5 - - - - -', 'G5 - - - - -', 'A5 - - - - -'].join(' | '),
    },
  },
});
