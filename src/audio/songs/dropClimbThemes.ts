import { arrange } from '../compose/arrange';
import { styles } from '../compose/styles';

/** Themes for Color Drop and Crate Climb. */

/** Color Drop: a bright A major game-show bounce. */
export const colorDropTheme = arrange({
  name: 'Color Drop',
  bpm: 144,
  key: 'A major',
  style: styles.chip,
  intro: 'A E',
  form: 'ABAB',
  sections: {
    A: {
      chords: 'A F#m D E A F#m D,E A',
      melody: [
        'C#6 - A5 - E5 - A5 -',
        'C#6 - - - A5 - F#5 -',
        'F#5 - A5 - D6 - F#6 -',
        'E6 - - - B5 - G#5 -',
        'C#6 - A5 - E5 - A5 -',
        'F#6 - E6 - C#6 - A5 -',
        'A5 - F#5 - G#5 - B5 -',
        'A5 - - - . . . .',
      ].join(' | '),
    },
    B: {
      chords: 'D E C#m F#m Bm E A E',
      melody: [
        'A5 - - F#5 - - D6 -',
        'B5 - - G#5 - - E6 -',
        'E6 - - C#6 - - G#5 -',
        'A5 - - - - - . .',
        'D6 - - B5 - - F#5 -',
        'E6 - - B5 - - G#5 -',
        'A5 - C#6 - E6 - C#6 -',
        'B5 - - - G#5 - E5 -',
      ].join(' | '),
    },
  },
});

/** Crate Climb: a stomping E minor dockyard work song, accordion leading the crew. */
export const crateClimbTheme = arrange({
  name: 'Crate Climb',
  bpm: 132,
  key: 'E harmonic',
  style: { ...styles.march, lead: { instrument: 'reed', volume: 0.42, reverb: 0.25 } },
  intro: 'Em B',
  form: 'ABAB',
  sections: {
    A: {
      chords: 'Em Em Am B Em Em C,B Em',
      melody: [
        'E5 - - E5 G5 - - E5',
        'B4 - - - - - . .',
        'A4 - - A4 C5 - E5 -',
        'D#5 - - - F#5 - - -',
        'E5 - - E5 G5 - B5 -',
        'B5 - - - G5 - E5 -',
        'E5 - G5 - F#5 - D#5 -',
        'E5 - - - - - . .',
      ].join(' | '),
    },
    B: {
      chords: 'C D G Em C D B B',
      melody: [
        'G5 - - - E5 - C5 -',
        'A5 - - - F#5 - D5 -',
        'B5 - - - G5 - D5 -',
        'E5 - - - - - - -',
        'C6 - - - G5 - E5 -',
        'D6 - - - A5 - F#5 -',
        'D#6 - - - B5 - F#5 -',
        'F#5 - - - D#5 - B4 -',
      ].join(' | '),
    },
  },
});
