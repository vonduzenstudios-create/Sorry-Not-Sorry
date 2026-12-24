import { arrange } from '../compose/arrange';
import { styles } from '../compose/styles';

/**
 * Coral Reef: a lazy, sun-dappled calypso in G. Steel drums carry the tune
 * over marimba ripples, strummed guitar, congas and clave; a flute drifts
 * above the chorus and the lagoon bridge lets the band breathe.
 */
export const reefTheme = arrange({
  name: 'Coral Reef',
  bpm: 104,
  key: 'G major',
  style: styles.calypso,
  intro: 'G D',
  form: 'ABACAB',
  sections: {
    A: {
      chords: 'G Em C D G Em Am,D G',
      melody: ['D5 G5 - B5 - A5 G5 -', 'E5 - G5 - - B5 - -', 'C6 - B5 - G5 - E5 -', 'F#5 - - D5 - - A5 -', 'D5 G5 - B5 - D6 B5 -', 'E6 - - D6 - B5 G5 -', 'A5 - C6 - F#5 - A5 -', 'G5 - - - - - . .'].join(' | '),
    },
    B: {
      chords: 'C D Bm Em Am D G D7',
      melody: ['E5 - G5 - C6 - - E5', 'F#5 - A5 - D6 - - -', 'D6 - - B5 - F#5 - -', 'G5 - - E5 - B4 - -', 'C5 - E5 - A5 - - C6', 'B5 - A5 - F#5 - D5 -', 'G5 - B5 - D6 - B5 -', 'C6 - - - A5 - F#5 -'].join(' | '),
      counter: ['G5 - - - - - - -', 'A5 - - - - - - -', 'F#5 - - - - - - -', 'G5 - - - - - - -', 'E5 - - - - - - -', 'F#5 - - - - - - -', 'D5 - - - - - - -', 'C5 - - - - - - -'].join(' | '),
    },
    C: {
      feel: 'light',
      chords: 'Em C G D Em C Am D',
      melody: ['B5 - - - - - G5 -', 'E5 - - - - - G5 -', 'D5 - - - - - B4 -', 'A4 - - - D5 - F#5 -', 'G5 - - - - - B5 -', 'C6 - - - - - E5 -', 'A5 - - - C6 - - -', 'A5 - - - F#5 - D5 -'].join(' | '),
    },
  },
});
