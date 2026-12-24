import { arrange } from '../compose/arrange';
import { styles } from '../compose/styles';

/** Themes for Sky Glider and Mole Bonk. */

/** Sky Glider: an airy G major waltz, flute over harp and strings. */
export const gliderTheme = arrange({
  name: 'Sky Glider',
  bpm: 120,
  key: 'G major',
  style: styles.airy,
  intro: 'G D',
  form: 'ABAB',
  sections: {
    A: {
      chords: 'G D/F# Em C G D/F# C D',
      melody: [
        'D5 - G5 - B5 -',
        'A5 - - - F#5 -',
        'G5 - - - E5 -',
        'E5 - - - - -',
        'D5 - G5 - B5 -',
        'D6 - - - A5 -',
        'G5 - E5 - C5 -',
        'D5 - - - - -',
      ].join(' | '),
    },
    B: {
      chords: 'Em Bm C G Em Bm C D',
      melody: [
        'B5 - - - G5 -',
        'F#5 - - - D5 -',
        'E5 - G5 - C6 -',
        'B5 - - - - -',
        'E6 - - - B5 -',
        'D6 - - - F#5 -',
        'G5 - - - E5 -',
        'F#5 - - - A5 -',
      ].join(' | '),
    },
  },
});

/** Mole Bonk: a cheeky C major oom-pah with a bonking marimba lead. */
export const moleTheme = arrange({
  name: 'Mole Bonk',
  bpm: 150,
  key: 'C major',
  style: { ...styles.circus, lead: { instrument: 'marimba', volume: 0.46, reverb: 0.2 }, double: { instrument: 'calliope', volume: 0.12, octave: 0, pan: 0.3 } },
  intro: 'C G7',
  form: 'ABAB',
  sections: {
    A: {
      chords: 'C G C F C G G7 C',
      melody: [
        'E5 - G5 - C6 - G5 -',
        'D5 - G5 - B5 - G5 -',
        'E5 - G5 - C6 - E6 -',
        'F5 - A5 - C6 - A5 -',
        'G5 - E5 - C5 - E5 -',
        'D5 - B4 - G4 - B4 -',
        'F5 - D5 - B4 - D5 -',
        'C5 - - - . . . .',
      ].join(' | '),
    },
    B: {
      chords: 'F C G C F C D7 G7',
      melody: [
        'A5 - - - F5 - A5 -',
        'G5 - - - E5 - G5 -',
        'D6 - - - B5 - G5 -',
        'C6 - - - - - . .',
        'C6 - A5 - F5 - A5 -',
        'G5 - E5 - C5 - E5 -',
        'F#5 - A5 - C6 - A5 -',
        'B5 - - - G5 - - -',
      ].join(' | '),
    },
  },
});
