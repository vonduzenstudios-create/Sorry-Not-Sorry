import { arrange } from '../compose/arrange';
import { styles } from '../compose/styles';

/** Themes for Kart Clash and Snack Attack. */

/** Kart Clash: revving A minor surf rock with tom rolls on every lap. */
export const kartTheme = arrange({
  name: 'Kart Clash',
  bpm: 158,
  key: 'A harmonic',
  style: styles.surf,
  intro: 'Am E',
  form: 'ABAB',
  sections: {
    A: {
      chords: 'Am Am C D Am Am F E',
      melody: [
        'A4 - - E5 A5 - - G5',
        'E5 - - - C5 - - -',
        'C5 - - E5 G5 - - E5',
        'F#5 - - - D5 - - -',
        'A4 - - E5 A5 - - C6',
        'B5 - - A5 G5 - E5 -',
        'F5 - A5 - C6 - A5 -',
        'G#5 - - - E5 - - -',
      ].join(' | '),
    },
    B: {
      chords: 'Dm Am Dm E Dm Am B E',
      melody: [
        'D5 - - F5 A5 - - D6',
        'C6 - - - A5 - - -',
        'F5 - - A5 D6 - - F6',
        'E6 - - - B5 - - -',
        'D6 - C6 - A5 - F5 -',
        'E5 - A5 - C6 - E6 -',
        'D#6 - - - B5 - F#5 -',
        'G#5 - - - B5 - E6 -',
      ].join(' | '),
    },
  },
});

/** Snack Attack: a sunny G major bluegrass picnic, banjo picking the tune. */
export const snackTheme = arrange({
  name: 'Snack Attack',
  bpm: 132,
  key: 'G major',
  style: { ...styles.western, lead: { instrument: 'banjo', volume: 0.46, reverb: 0.2 }, double: { instrument: 'fiddle', volume: 0.16, octave: 0, pan: -0.3, reverb: 0.25 } },
  intro: 'G D',
  form: 'ABAB',
  sections: {
    A: {
      chords: 'G C G D G C D7 G',
      melody: [
        'B4 D5 G5 - B5 - G5 -',
        'E5 G5 C6 - E6 - C6 -',
        'D6 - B5 - G5 - D5 -',
        'F#5 - A5 - D6 - - -',
        'B4 D5 G5 - B5 - D6 -',
        'E6 - C6 - G5 - E5 -',
        'F#5 - A5 - C6 - F#5 -',
        'G5 - - - . . . .',
      ].join(' | '),
    },
    B: {
      chords: 'Em C G D Em C D G',
      melody: [
        'E5 - G5 - B5 - G5 -',
        'C6 - - - G5 - E5 -',
        'D5 - G5 - B5 - D6 -',
        'A5 - - - - - . .',
        'B5 - - - E6 - B5 -',
        'C6 - - - E6 - C6 -',
        'A5 - F#5 - D5 - F#5 -',
        'G5 - - - - - . .',
      ].join(' | '),
    },
  },
});
