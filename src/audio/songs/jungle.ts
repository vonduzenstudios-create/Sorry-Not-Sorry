import { arrange } from '../compose/arrange';
import { styles } from '../compose/styles';

/**
 * Jade Temple: an adventurous temple march in A minor. Bamboo flute over
 * koto arpeggios and low strings, with taiko drums and a gong at every new
 * section; the bridge drops to a hushed, mysterious chant.
 */
export const jungleTheme = arrange({
  name: 'Jade Temple',
  bpm: 112,
  key: 'A minor',
  style: styles.temple,
  intro: 'Am E',
  form: 'ABACAB',
  sections: {
    A: {
      chords: 'Am G F G Am G F E',
      melody: ['E5 - - D5 E5 - G5 A5', 'G5 - - - D5 - - -', 'C5 - - D5 C5 - A4 -', 'D5 - - - G4 - - -', 'E5 - - D5 E5 - G5 A5', 'B5 - - A5 G5 - D5 -', 'C6 - - A5 G5 - E5 -', 'E5 - - - - - . .'].join(' | '),
    },
    B: {
      chords: 'F G Am Am F G E E',
      melody: ['A5 - - - C6 - A5 -', 'B5 - - - D6 - B5 -', 'C6 - B5 - A5 - E5 -', 'A5 - - - - - - -', 'A5 - - - C6 - D6 -', 'D6 - - - B5 - G5 -', 'G#5 - - - B5 - E6 -', 'E6 - - - - - - -'].join(' | '),
    },
    C: {
      feel: 'break',
      chords: 'Dm Am Dm E Dm Am F E',
      melody: ['F5 - - - - - E5 -', 'E5 - - - - - C5 -', 'D5 - - - F5 - A5 -', 'G#5 - - - - - - -', 'A5 - - - - - F5 -', 'E5 - - - - - A5 -', 'C6 - - - A5 - F5 -', 'E5 - - - B4 - G#4 -'].join(' | '),
    },
  },
});
