import { arrange } from '../compose/arrange';
import { styles } from '../compose/styles';

/**
 * Star Station: dreamy space-age synth funk in E minor. A gliding lead with
 * long echoes over e-piano chords, sparkling sixteenth arpeggios and a
 * pumping synth bass; the bridge drops the drums to float in zero-g.
 */
export const spaceTheme = arrange({
  name: 'Star Station',
  bpm: 108,
  key: 'E dorian',
  style: styles.space,
  intro: 'Em7 Cmaj7',
  form: 'ABACAB',
  sections: {
    A: {
      chords: 'Em7 Cmaj7 Am7 D Em7 Cmaj7 Am7 B7',
      melody: ['B4 - E5 - G5 - F#5 E5', 'G5 - - - - - E5 -', 'C6 - B5 A5 - - G5 -', 'F#5 - - - - - D5 E5', 'B4 - E5 - G5 - B5 -', 'B5 - - - G5 - E5 -', 'A5 - G5 - E5 - C5 -', 'D#5 - - - F#5 - - -'].join(' | '),
    },
    B: {
      chords: 'Cmaj7 D Bm7 Em7 Cmaj7 D B7 B7',
      melody: ['E5 - G5 - B5 - - -', 'A5 - - F#5 - - D5 -', 'D5 - F#5 - A5 - - -', 'G5 - - - - - . .', 'E5 - G5 - C6 - B5 -', 'A5 - F#5 - D6 - - -', 'D#6 - - - B5 - A5 -', 'F#5 - - - - - - -'].join(' | '),
      counter: ['G5 - - - - - - -', 'F#5 - - - - - - -', 'D5 - - - - - - -', 'E5 - - - - - - -', 'G5 - - - - - - -', 'A5 - - - - - - -', 'B5 - - - - - - -', 'A5 - - - - - - -'].join(' | '),
    },
    C: {
      feel: 'break',
      chords: 'Am7 Em7 Am7 Bm7 Cmaj7 G Am7 B7',
      melody: ['E6 - - - - - - -', 'D6 - - - B5 - - -', 'C6 - - - - - A5 -', 'B5 - - - - - - -', 'G5 - - - - - E5 -', 'D5 - - - G5 - - -', 'A5 - - - C6 - - -', 'B5 - - - - - - -'].join(' | '),
    },
  },
});
