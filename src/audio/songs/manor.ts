import { arrange } from '../compose/arrange';
import { styles } from '../compose/styles';

/**
 * Hollow Hill Manor: a tiptoeing haunted waltz in D minor. Celesta over a
 * tuba oom and harpsichord pah-pahs, a creeping bass that slides down the
 * stairs in the chorus, and a ghostly choir that rises in the bridge.
 */
export const manorTheme = arrange({
  name: 'Hollow Hill Manor',
  bpm: 150,
  key: 'D harmonic',
  style: styles.spookyWaltz,
  intro: 'Dm A7',
  form: 'ABACAB',
  sections: {
    A: {
      chords: 'Dm Gm A7 Dm Bb Gm E7 A',
      melody: ['A5 - F5 - D5 -', 'D6 - Bb5 - G5 -', 'C#6 - - - A5 -', 'F5 - E5 - D5 -', 'D6 - Bb5 - F5 -', 'G5 - Bb5 - D6 -', 'D6 - B5 - G#5 -', 'A5 - - - . .'].join(' | '),
    },
    B: {
      chords: 'Dm Dm/C Bb A7 Dm Dm/C Bb A7',
      melody: ['D5 - E5 - F5 -', 'A5 - - - G5 -', 'F5 - - - D5 -', 'E5 - - - C#5 -', 'D5 - E5 - F5 -', 'A5 - D6 - C6 -', 'Bb5 - - - F5 -', 'E5 - - - - -'].join(' | '),
    },
    C: {
      feel: 'light',
      chords: 'Gm Dm Gm A Gm Dm E7 A7',
      melody: ['Bb5 - - - - -', 'A5 - - - - -', 'G5 - - - Bb5 -', 'A5 - - - - -', 'D6 - - - - -', 'F5 - - - A5 -', 'G#5 - - - B5 -', 'A5 - - - - -'].join(' | '),
      counter: ['D5 - - - - -', 'D5 - - - - -', 'D5 - - - - -', 'C#5 - - - - -', 'D5 - - - - -', 'D5 - - - - -', 'D5 - - - - -', 'C#5 - - - - -'].join(' | '),
    },
  },
});
