import { arrange } from '../compose/arrange';
import { styles } from '../compose/styles';

/**
 * Dusty Gulch: a sunny cowboy two-step in A. Fiddle lead over a brushed
 * train beat, banjo rolls and a slapping upright bass; a lonesome whistle
 * answers in the chorus and the campfire bridge.
 */
export const westernTheme = arrange({
  name: 'Dusty Gulch',
  bpm: 138,
  key: 'A major',
  style: styles.western,
  intro: 'A E',
  form: 'ABACAB',
  sections: {
    A: {
      chords: 'A D A E A D E7 A',
      melody: ['E5 - C#5 E5 A5 - E5 -', 'F#5 - D5 F#5 A5 - F#5 E5', 'E5 - C#5 - A4 - C#5 E5', 'B4 - - - G#4 - B4 -', 'E5 - C#5 E5 A5 - B5 C#6', 'D6 - A5 - F#5 - A5 -', 'G#5 - E5 - B4 - D5 -', 'C#5 - - - A4 - . .'].join(' | '),
    },
    B: {
      chords: 'D A Bm E D A E A',
      melody: ['A5 - - F#5 D5 - F#5 A5', 'C#6 - - A5 E5 - C#5 -', 'D5 - F#5 - B5 - A5 F#5', 'E5 - - - G#5 - B5 -', 'A5 - F#5 A5 D6 - - -', 'C#6 - A5 - E5 - C#5 -', 'B4 - E5 - G#5 - B5 -', 'A5 - - - . . . .'].join(' | '),
      counter: ['A5 - - - - - - -', 'E5 - - - - - - -', 'F#5 - - - - - - -', 'G#5 - - - - - - -', 'A5 - - - - - - -', 'E5 - - - - - - -', 'E5 - - - - - - -', 'C#5 - - - - - - -'].join(' | '),
    },
    C: {
      feel: 'light',
      chords: 'F#m D A E F#m D E E7',
      melody: ['C#5 - - - A4 - C#5 -', 'D5 - - - F#5 - - -', 'E5 - - - C#5 - A4 -', 'B4 - - - - - - -', 'C#5 - - - F#5 - E5 -', 'F#5 - - - A5 - F#5 -', 'G#5 - - - B5 - - -', 'D6 - - - B5 - G#5 -'].join(' | '),
    },
  },
});
