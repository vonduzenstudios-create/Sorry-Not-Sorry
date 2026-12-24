import { arrange } from '../compose/arrange';
import { styles } from '../compose/styles';

/** Themes for Chomp Chase and Wall Smash. */

/** Chomp Chase: a sneaky C minor big-band chase with muted brass. */
export const chompTheme = arrange({
  name: 'Chomp Chase',
  bpm: 152,
  key: 'C harmonic',
  style: { ...styles.swing, lead: { instrument: 'brass', volume: 0.4, reverb: 0.25 }, double: { instrument: 'vibes', volume: 0.16, octave: 0, pan: 0.3 } },
  intro: 'Cm G7',
  form: 'ABAB',
  sections: {
    A: {
      chords: 'Cm Cm Fm G7 Cm Cm Ab7 G7',
      melody: [
        'C5 - Eb5 - G5 - Eb5 -',
        'C5 - - - . . G4 -',
        'Ab4 - C5 - F5 - Ab5 -',
        'G5 - - - F5 - D5 -',
        'C5 - Eb5 - G5 - C6 -',
        'Bb5 - G5 - Eb5 - C5 -',
        'Eb5 - Gb5 - C6 - Ab5 -',
        'B4 - D5 - F5 - G5 -',
      ].join(' | '),
    },
    B: {
      chords: 'Fm7 Bb7 Ebmaj7 Abmaj7 Dm7b5 G7 Cm G7',
      melody: [
        'Ab5 - - F5 - - C5 -',
        'D5 - - F5 - - Ab5 -',
        'G5 - - - Bb5 - - -',
        'C6 - - - G5 - - -',
        'F5 - Ab5 - C6 - Ab5 -',
        'B5 - - - G5 - F5 -',
        'Eb5 - G5 - C6 - G5 -',
        'D5 - - - B4 - - -',
      ].join(' | '),
    },
  },
});

/** Wall Smash: a clanking E minor boom-bap with a brass hook. */
export const wallTheme = arrange({
  name: 'Wall Smash',
  bpm: 96,
  key: 'E minor',
  style: styles.hiphop,
  intro: 'Em7 B7',
  form: 'ABAB',
  sections: {
    A: {
      chords: 'Em7 Em7 Cmaj7 B7 Em7 Em7 Am7 B7',
      melody: [
        'E5 - - - G5 - E5 D5',
        'E5 - - - - - . .',
        'G5 - - - E5 - G5 B5',
        'A5 - - - F#5 - D#5 -',
        'E5 - - - G5 - B5 -',
        'D6 - - - B5 - G5 -',
        'C6 - - - A5 - E5 -',
        'F#5 - - - D#5 - B4 -',
      ].join(' | '),
    },
    B: {
      chords: 'Am7 D7 Gmaj7 Cmaj7 Am7 B7 Em7 B7',
      melody: [
        'A5 - - C6 - - E6 -',
        'D6 - - - C6 - A5 -',
        'B5 - - - D6 - - -',
        'E6 - - - - - . .',
        'C6 - - - A5 - E5 -',
        'D#5 - - - F#5 - A5 -',
        'G5 - - - E5 - B4 -',
        'B4 - - - - - . .',
      ].join(' | '),
    },
  },
});
