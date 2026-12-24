import { arrange } from '../compose/arrange';
import { styles } from '../compose/styles';

/** Themes for Volley Bash and Raft Rally. */

/** Volley Bash: a sunny A major beach calypso. */
export const volleyTheme = arrange({
  name: 'Volley Bash',
  bpm: 150,
  key: 'A major',
  style: styles.calypso,
  intro: 'A E',
  form: 'ABAB',
  sections: {
    A: {
      chords: 'A F#m Bm E A F#m Bm,E A',
      melody: [
        'C#5 E5 - A5 - E5 C#5 -',
        'F#5 - A5 - - C#6 - -',
        'D6 - C#6 - B5 - F#5 -',
        'G#5 - - E5 - - B4 -',
        'C#5 E5 - A5 - C#6 A5 -',
        'F#5 - - A5 - C#6 - -',
        'B5 - D6 - B5 - G#5 -',
        'A5 - - - - - . .',
      ].join(' | '),
    },
    B: {
      chords: 'D E C#m F#m D E A E',
      melody: [
        'F#5 - A5 - D6 - - F#5',
        'G#5 - B5 - E6 - - -',
        'E6 - - C#6 - G#5 - -',
        'A5 - - F#5 - C#5 - -',
        'D5 - F#5 - A5 - - D6',
        'B5 - G#5 - E5 - B5 -',
        'A5 - C#6 - E6 - C#6 -',
        'B5 - - - G#5 - E5 -',
      ].join(' | '),
    },
  },
});

/** Raft Rally: a hearty D major rowing song in 6/8, every stroke on the drum. */
export const raftTheme = arrange({
  name: 'Raft Rally',
  bpm: 96,
  key: 'D major',
  style: styles.shanty,
  intro: 'D A',
  form: 'ABAB',
  sections: {
    A: {
      chords: 'D A D G D A G,A D',
      melody: [
        'D5 - - F#5 - A5',
        'E5 - - C#5 - A4',
        'F#5 - - A5 - D6',
        'B5 - - G5 - -',
        'A5 - - F#5 - D5',
        'E5 - - A5 - C#6',
        'B5 - G5 A5 - E5',
        'D5 - - - - .',
      ].join(' | '),
    },
    B: {
      chords: 'G D Em A G D A D',
      melody: [
        'G5 - B5 D6 - B5',
        'A5 - F#5 D5 - F#5',
        'G5 - E5 B4 - E5',
        'C#5 - - E5 - -',
        'D6 - B5 G5 - B5',
        'A5 - F#5 D5 - A5',
        'C#6 - A5 E5 - C#5',
        'D5 - - - - .',
      ].join(' | '),
    },
  },
});
