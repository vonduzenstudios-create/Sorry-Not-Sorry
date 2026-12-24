import { arrange } from '../compose/arrange';
import { styles } from '../compose/styles';

/** Themes for Graveyard Shift and Sword Spin. */

/** Graveyard Shift: a spooky-silly A minor swing, organ out front. */
export const graveTheme = arrange({
  name: 'Graveyard Shift',
  bpm: 132,
  key: 'A harmonic',
  style: { ...styles.swing, lead: { instrument: 'organ', volume: 0.36, reverb: 0.35 }, double: { instrument: 'whistle', volume: 0.14, octave: 1, pan: 0.35, reverb: 0.45 } },
  intro: 'Am E7',
  form: 'ABAB',
  sections: {
    A: {
      chords: 'Am Am Dm Dm Am E7 Am E7',
      melody: [
        'A4 - C5 - E5 - G5 -',
        'A5 - - - E5 - - -',
        'F5 - A5 - D6 - C6 -',
        'A5 - - - F5 - - -',
        'E5 - A5 - C6 - E6 -',
        'D6 - B5 - G#5 - E5 -',
        'A5 - C6 - B5 - A5 -',
        'G#5 - - - E5 - - -',
      ].join(' | '),
    },
    B: {
      chords: 'F7 E7 F7 E7 Dm Am B7 E7',
      melody: [
        'A5 - - C6 - - Eb6 -',
        'D6 - - B5 - - G#5 -',
        'A5 - - C6 - - Eb6 -',
        'E6 - - - - - . .',
        'F5 - - A5 - - D6 -',
        'C6 - - A5 - - E5 -',
        'D#5 - - F#5 - - A5 -',
        'G#5 - - - B5 - - -',
      ].join(' | '),
    },
  },
});

/** Sword Spin: a heroic D major brass gallop with timpani. */
export const swordTheme = arrange({
  name: 'Sword Spin',
  bpm: 150,
  key: 'D major',
  style: styles.fanfare,
  intro: 'D A',
  form: 'ABAB',
  sections: {
    A: {
      chords: 'D D G A D Bm G,A D',
      melody: [
        'A4 - D5 - F#5 - A5 -',
        'D6 - - - A5 - F#5 -',
        'G5 - B5 - D6 - B5 -',
        'A5 - - - E5 - C#5 -',
        'D5 - F#5 - A5 - D6 -',
        'D6 - B5 - F#5 - B5 -',
        'B5 - G5 - C#6 - E6 -',
        'D6 - - - . . . .',
      ].join(' | '),
    },
    B: {
      chords: 'Bm G D A Bm G Em A',
      melody: [
        'F#5 - - - B5 - D6 -',
        'D6 - - - B5 - G5 -',
        'A5 - - - F#5 - D5 -',
        'E5 - - - - - - -',
        'B5 - - - D6 - F#6 -',
        'D6 - - - B5 - G5 -',
        'G5 - - - B5 - E6 -',
        'C#6 - - - A5 - E5 -',
      ].join(' | '),
    },
  },
});
