import { arrange } from '../compose/arrange';
import { styles } from '../compose/styles';

/** Themes for Rocket Rodeo and Lava Rise. */

/** Rocket Rodeo: a space-western A minor gallop, synth lead over banjo and brushes. */
export const rocketTheme = arrange({
  name: 'Rocket Rodeo',
  bpm: 150,
  key: 'A harmonic',
  style: { ...styles.western, lead: { instrument: 'synthlead', volume: 0.38, reverb: 0.25, delay: 0.2 }, double: { instrument: 'whistle', volume: 0.14, octave: 0, pan: 0.35, reverb: 0.4 }, swing: 0 },
  intro: 'Am E',
  form: 'ABAB',
  sections: {
    A: {
      chords: 'Am C G Am Am C E E',
      melody: [
        'A4 - C5 - E5 - A5 -',
        'G5 - - - E5 - C5 -',
        'D5 - G5 - B5 - G5 -',
        'A5 - - - E5 - - -',
        'A5 - C6 - E6 - C6 -',
        'G5 - - - C6 - E6 -',
        'E6 - D6 - B5 - G#5 -',
        'E5 - - - . . . .',
      ].join(' | '),
    },
    B: {
      chords: 'Dm F C G Dm F E E',
      melody: [
        'F5 - A5 - D6 - - -',
        'C6 - - - A5 - F5 -',
        'E5 - G5 - C6 - - -',
        'B5 - - - G5 - D5 -',
        'D6 - - - A5 - D6 -',
        'C6 - - - A5 - C6 -',
        'B5 - G#5 - E5 - G#5 -',
        'B5 - - - - - . .',
      ].join(' | '),
    },
  },
});

/** Lava Rise: a climbing E minor charge that steps up a semitone at a time. */
export const lavaTheme = arrange({
  name: 'Lava Rise',
  bpm: 132,
  key: 'E harmonic',
  style: styles.tense,
  intro: 'Em F',
  form: 'ABAB',
  sections: {
    A: {
      chords: 'Em F Em F G Ab G B',
      melody: [
        'E5 - - - B4 - E5 -',
        'F5 - - - C5 - F5 -',
        'G5 - - - E5 - G5 -',
        'A5 - - - F5 - A5 -',
        'B5 - - - G5 - D5 -',
        'C6 - - - Ab5 - Eb5 -',
        'D6 - - - B5 - G5 -',
        'D#6 - - - B5 - F#5 -',
      ].join(' | '),
    },
    B: {
      chords: 'Am Em Am Em C B C B',
      melody: [
        'E6 - - - C6 - A5 -',
        'B5 - - - G5 - E5 -',
        'C6 - - - E6 - A5 -',
        'G5 - - - - - . .',
        'E5 - G5 - C6 - E6 -',
        'D#6 - B5 - F#5 - D#5 -',
        'E5 - G5 - C6 - G5 -',
        'F#5 - - - D#5 - B4 -',
      ].join(' | '),
    },
  },
});
