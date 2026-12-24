import { arrange } from '../compose/arrange';
import { styles } from '../compose/styles';

/** Themes for Pinball Panic and Magnet Mayhem. */

/** Pinball Panic: a flashing E major arcade chiptune. */
export const pinballTheme = arrange({
  name: 'Pinball Panic',
  bpm: 150,
  key: 'E major',
  style: styles.chip,
  intro: 'E B',
  form: 'ABAB',
  sections: {
    A: {
      chords: 'E C#m A B E C#m A,B E',
      melody: [
        'E5 G#5 B5 - E6 - B5 -',
        'C#6 - - - G#5 - E5 -',
        'A5 - C#6 - E6 - C#6 -',
        'B5 - - - F#5 - D#5 -',
        'G#5 B5 E6 - G#6 - E6 -',
        'E6 - C#6 - G#5 - C#6 -',
        'C#6 - A5 - D#6 - B5 -',
        'E6 - - - . . . .',
      ].join(' | '),
    },
    B: {
      chords: 'A B G#m C#m F#m B E B',
      melody: [
        'E6 - C#6 - A5 - C#6 -',
        'D#6 - B5 - F#5 - B5 -',
        'D#6 - B5 - G#5 - B5 -',
        'C#6 - - - - - . .',
        'A5 - C#6 - F#6 - C#6 -',
        'B5 - D#6 - F#6 - D#6 -',
        'E6 - B5 - G#5 - B5 -',
        'F#5 - - - D#5 - B4 -',
      ].join(' | '),
    },
  },
});

/** Magnet Mayhem: a junkyard C minor funk with a gritty organ lead. */
export const magnetTheme = arrange({
  name: 'Magnet Mayhem',
  bpm: 126,
  key: 'C minor',
  style: { ...styles.funk, lead: { instrument: 'organ', volume: 0.36, reverb: 0.2 } },
  intro: 'Cm7 G7',
  form: 'ABAB',
  sections: {
    A: {
      chords: 'Cm7 F7 Cm7 F7 Ab7 G7 Cm7 G7',
      melody: [
        'C5 - Eb5 - . G5 Bb5 -',
        'A5 - - - Eb5 - C5 -',
        'G5 - Bb5 - . C6 Eb6 -',
        'C6 - - - A5 - F5 -',
        'Eb5 - Gb5 - Ab5 - C6 -',
        'B5 - - - G5 - F5 -',
        'Eb5 - G5 - C6 - Bb5 -',
        'D5 - - - B4 - - -',
      ].join(' | '),
    },
    B: {
      chords: 'Fm7 Bb7 Ebmaj7 Ebmaj7 Abmaj7 Dm7b5 G7 G7',
      melody: [
        'F5 - Ab5 - C6 - Eb6 -',
        'D6 - - - Ab5 - F5 -',
        'G5 - Bb5 - D6 - Bb5 -',
        'G5 - - - - - . .',
        'C6 - Eb6 - G6 - Eb6 -',
        'F6 - - - D6 - Ab5 -',
        'G5 - B5 - D6 - F6 -',
        'D6 - - - B5 - G5 -',
      ].join(' | '),
    },
  },
});
