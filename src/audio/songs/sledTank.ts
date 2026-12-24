import { arrange } from '../compose/arrange';
import { styles } from '../compose/styles';

/** Themes for Chilly Chute and Tank Tangle. */

/** Chilly Chute: a breakneck A major sleigh-bell gallop. */
export const chuteTheme = arrange({
  name: 'Chilly Chute',
  bpm: 176,
  key: 'A major',
  style: { ...styles.polka, lead: { instrument: 'glock', volume: 0.44, reverb: 0.3 }, double: { instrument: 'fiddle', volume: 0.18, octave: -1, pan: -0.3 } },
  intro: 'A E',
  form: 'ABAB',
  sections: {
    A: {
      chords: 'A E A E A D E A',
      melody: [
        'E5 - A5 - C#6 - A5 -',
        'B5 - G#5 - E5 - G#5 -',
        'A5 - C#6 - E6 - C#6 -',
        'B5 - - - - - . .',
        'E5 - A5 - C#6 - E6 -',
        'D6 - F#5 - A5 - D6 -',
        'B5 - G#5 - E5 - B5 -',
        'A5 - - - . . . .',
      ].join(' | '),
    },
    B: {
      chords: 'D A E A D A B E',
      melody: [
        'F#5 - - - A5 - D6 -',
        'C#6 - - - A5 - E5 -',
        'G#5 - - - B5 - E6 -',
        'C#6 - - - - - . .',
        'D6 - A5 - F#5 - A5 -',
        'E5 - A5 - C#6 - E6 -',
        'D#6 - - - B5 - F#5 -',
        'E5 - - - G#5 - B5 -',
      ].join(' | '),
    },
  },
});

/** Tank Tangle: a stomping A minor brass-band march. */
export const tankTheme = arrange({
  name: 'Tank Tangle',
  bpm: 128,
  key: 'A harmonic',
  style: styles.march,
  intro: 'Am E',
  form: 'ABAB',
  sections: {
    A: {
      chords: 'Am Am Dm E Am Am F E',
      melody: [
        'A4 - - - E5 - A5 -',
        'C6 - - - B5 - A5 -',
        'F5 - - - A5 - D6 -',
        'B5 - - - G#5 - E5 -',
        'A5 - - - C6 - E6 -',
        'E6 - D6 - C6 - A5 -',
        'C6 - - - A5 - F5 -',
        'E5 - - - - - . .',
      ].join(' | '),
    },
    B: {
      chords: 'Dm G C F Dm E Am E',
      melody: [
        'D6 - - - A5 - F5 -',
        'B5 - - - G5 - D5 -',
        'C6 - - - G5 - E5 -',
        'A5 - - - - - . .',
        'F5 - A5 - D6 - F6 -',
        'E6 - - - B5 - G#5 -',
        'A5 - C6 - E6 - C6 -',
        'B5 - - - G#5 - E5 -',
      ].join(' | '),
    },
  },
});
