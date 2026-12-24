import { arrange } from '../compose/arrange';
import { styles } from '../compose/styles';

/** Themes for Jump Rope Jam and Balloon Bounce. */

/** Jump Rope Jam: a skipping G major playground tune with a chiming bell lead. */
export const jumpRopeTheme = arrange({
  name: 'Jump Rope Jam',
  bpm: 150,
  key: 'G major',
  style: { ...styles.chip, lead: { instrument: 'bell', volume: 0.4, reverb: 0.25 }, double: { instrument: 'pulse', volume: 0.12, octave: -1, pan: 0.3 } },
  intro: 'G D',
  form: 'ABAB',
  sections: {
    A: {
      chords: 'G Em C D G Em C,D G',
      melody: [
        'G5 - B5 - D6 - B5 -',
        'E5 - G5 - B5 - - -',
        'C6 - B5 - G5 - E5 -',
        'D5 - F#5 - A5 - - -',
        'G5 - B5 - D6 - G6 -',
        'E6 - D6 - B5 - G5 -',
        'E5 - G5 - F#5 - A5 -',
        'G5 - - - . . . .',
      ].join(' | '),
    },
    B: {
      chords: 'C D Bm Em C D G G',
      melody: [
        'E6 - - - C6 - G5 -',
        'D6 - - - A5 - F#5 -',
        'D6 - - - B5 - F#5 -',
        'E5 - G5 - B5 - - -',
        'C6 - - - E6 - C6 -',
        'A5 - - - D6 - A5 -',
        'B5 - D6 - G6 - D6 -',
        'B5 - - - G5 - D5 -',
      ].join(' | '),
    },
  },
});

/** Balloon Bounce: a floaty Eb waltz with a bouncing kalimba. */
export const balloonTheme = arrange({
  name: 'Balloon Bounce',
  bpm: 132,
  key: 'Eb major',
  style: { ...styles.airy, lead: { instrument: 'kalimba', volume: 0.46, reverb: 0.4, delay: 0.15 } },
  intro: 'Eb Bb',
  form: 'ABAB',
  sections: {
    A: {
      chords: 'Eb Bb Cm Ab Eb Bb Ab Bb',
      melody: [
        'Bb4 - Eb5 - G5 -',
        'F5 - - - D5 -',
        'Eb5 - G5 - C6 -',
        'C6 - - - Ab5 -',
        'G5 - Bb5 - Eb6 -',
        'D6 - - - Bb5 -',
        'C6 - Ab5 - Eb5 -',
        'F5 - - - - -',
      ].join(' | '),
    },
    B: {
      chords: 'Cm Ab Eb Bb Cm Ab Fm Bb',
      melody: [
        'G5 - - - Eb5 -',
        'C6 - - - Ab5 -',
        'Bb5 - - - G5 -',
        'F5 - - - D5 -',
        'Eb6 - - - C6 -',
        'Ab5 - C6 - Eb6 -',
        'C6 - Ab5 - F5 -',
        'D5 - - - F5 -',
      ].join(' | '),
    },
  },
});
