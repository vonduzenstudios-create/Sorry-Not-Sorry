import { arrange } from '../compose/arrange';
import { styles } from '../compose/styles';

/** Themes for Ghost Hunt and Bridge Burn. */

/** Ghost Hunt: a creeping E minor music-box waltz. */
export const ghostTheme = arrange({
  name: 'Ghost Hunt',
  bpm: 132,
  key: 'E harmonic',
  style: { ...styles.spookyWaltz, lead: { instrument: 'musicbox', volume: 0.42, reverb: 0.45, delay: 0.15 } },
  intro: 'Em B7',
  form: 'ABAB',
  sections: {
    A: {
      chords: 'Em B7 Em Am Em C B7 Em',
      melody: [
        'B4 - E5 - G5 -',
        'F#5 - D#5 - A5 -',
        'G5 - - - E5 -',
        'C6 - B5 - A5 -',
        'B5 - G5 - E5 -',
        'E5 - G5 - C6 -',
        'B5 - A5 - F#5 -',
        'E5 - - - - -',
      ].join(' | '),
    },
    B: {
      chords: 'Am Em Am B7 C Am B7 B7',
      melody: [
        'A5 - - - C6 -',
        'B5 - - - G5 -',
        'E5 - - - A5 -',
        'D#5 - - - - -',
        'G5 - - - C6 -',
        'E6 - - - C6 -',
        'B5 - A5 - F#5 -',
        'D#5 - - - - -',
      ].join(' | '),
    },
  },
});

/** Bridge Burn: a galloping A minor scramble, fiddle racing the flames. */
export const bridgeTheme = arrange({
  name: 'Bridge Burn',
  bpm: 170,
  key: 'A harmonic',
  style: { ...styles.chase, lead: { instrument: 'fiddle', volume: 0.4, reverb: 0.2 } },
  intro: 'Am E',
  form: 'ABAB',
  sections: {
    A: {
      chords: 'Am G F E Am G F,G Am',
      melody: [
        'A5 - E5 - A5 - C6 -',
        'B5 - G5 - D5 - G5 -',
        'A5 - F5 - C5 - F5 -',
        'G#5 - - - E5 - - -',
        'A5 - C6 - E6 - C6 -',
        'D6 - B5 - G5 - B5 -',
        'C6 - A5 - B5 - D6 -',
        'A5 - - - . . . .',
      ].join(' | '),
    },
    B: {
      chords: 'Dm Am E Am Dm Am F E',
      melody: [
        'F5 - A5 - D6 - A5 -',
        'E5 - A5 - C6 - A5 -',
        'G#5 - B5 - E6 - B5 -',
        'A5 - - - - - . .',
        'D6 - - - A5 - F5 -',
        'C6 - - - A5 - E5 -',
        'F5 - A5 - C6 - F6 -',
        'E6 - - - B5 - G#5 -',
      ].join(' | '),
    },
  },
});
