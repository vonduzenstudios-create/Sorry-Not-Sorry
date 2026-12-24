import { arrange } from '../compose/arrange';
import { styles } from '../compose/styles';

/**
 * Title: a big, sunny party anthem in D. Brass sings the hook over strings,
 * guitar stabs and a bouncing bass; the second time round the strings double
 * it and the horns harmonise.
 */
export const titleTheme = arrange({
  name: 'Title',
  bpm: 128,
  key: 'D major',
  style: styles.anthem,
  intro: 'D G,A',
  form: 'ABAB',
  sections: {
    A: {
      chords: 'D A/C# Bm G D A/C# G,A D',
      melody: [
        'A4 D5 F#5 A5 - - F#5 E5',
        'E5 - - - C#5 D5 E5 -',
        'F#5 - D5 - B4 - D5 F#5',
        'G5 - - F#5 E5 - D5 E5',
        'A4 D5 F#5 A5 - - B5 A5',
        'A5 - G5 - F#5 - E5 -',
        'D5 - E5 - F#5 - E5_F#5 E5',
        'D5 - - - . . . .',
      ].join(' | '),
    },
    B: {
      chords: 'G A F#m Bm G A Bm,A G,A',
      melody: [
        'B5 - A5 G5 - - D5 -',
        'C#6 - B5 A5 - - E5 -',
        'A5 - E5 F#5 - - C#5 -',
        'D5 - E5 F#5 - - - -',
        'B5 - A5 G5 - - B5 C#6',
        'C#6 - B5 A5 - - E5 -',
        'F#5 - B5 - A5 - C#6 -',
        'B5 - - - A5 - - -',
      ].join(' | '),
      counter: [
        'D6 - - - B5 - - -',
        'E6 - - - C#6 - - -',
        'C#6 - - - A5 - - -',
        'F#6 - - - D6 - - -',
      ].join(' | '),
    },
  },
});
