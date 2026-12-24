import { arrange } from '../compose/arrange';
import { styles } from '../compose/styles';

/**
 * Frostbite Peak: a brisk alpine polka in F. Brass melody with a
 * glockenspiel twinkle on top, accordion stabs and tuba oom-pahs, sleigh
 * bells all the way, and a flute-led bridge for gliding over the ice.
 */
export const frostbiteTheme = arrange({
  name: 'Frostbite Peak',
  bpm: 152,
  key: 'F major',
  style: styles.polka,
  intro: 'F C7',
  form: 'ABACAB',
  sections: {
    A: {
      chords: 'F C7 F C7 F Bb C7 F',
      melody: ['C5 - F5 - A5 - F5 -', 'G5 - E5 - C5 - E5 -', 'A5 - C6 - A5 - F5 -', 'G5 - Bb5 - G5 - E5 -', 'C5 - F5 - A5 - C6 -', 'D6 - Bb5 - F5 - D5 -', 'C5 - E5 - G5 - Bb5 -', 'A5 - - - F5 - . .'].join(' | '),
    },
    B: {
      chords: 'Bb F C7 F Bb F G7 C7',
      melody: ['D6 - - Bb5 F5 - - -', 'C6 - - A5 F5 - - -', 'E5 - G5 - Bb5 - G5 -', 'A5 - - - - - . .', 'D6 - C6 Bb5 F5 - Bb5 -', 'A5 - G5 F5 C5 - F5 -', 'B4 - D5 - F5 - G5 -', 'E5 - - - G5 - Bb5 -'].join(' | '),
    },
    C: {
      feel: 'light',
      chords: 'Dm Am Bb F Dm Am Bb C7',
      melody: ['A5 - - - F5 - - -', 'E5 - - - C5 - - -', 'D5 - - - F5 - - -', 'C5 - - - - - - -', 'D6 - - - A5 - - -', 'C6 - - - E5 - - -', 'F5 - - - D5 - - -', 'E5 - - - G5 - - -'].join(' | '),
    },
  },
});
