import { arrange } from '../compose/arrange';
import { styles } from '../compose/styles';

/** Themes for Beam Hop and Hot Fuse. */

/** Beam Hop: a laser-lab D minor electro rush. */
export const beamHopTheme = arrange({
  name: 'Beam Hop',
  bpm: 138,
  key: 'D minor',
  style: styles.electro,
  intro: 'Dm A',
  form: 'ABAB',
  sections: {
    A: {
      chords: 'Dm Bb F C Dm Bb Gm A',
      melody: [
        'A4 - D5 - F5 - E5 D5',
        'D5 - - - Bb4 - F5 -',
        'C5 - F5 - A5 - G5 F5',
        'E5 - - - G5 - C5 -',
        'A4 - D5 - F5 - A5 -',
        'Bb5 - F5 - D5 - F5 -',
        'G5 - Bb5 - D6 - Bb5 -',
        'C#6 - - - A5 - E5 -',
      ].join(' | '),
    },
    B: {
      chords: 'Bb C Dm Dm Bb C A A',
      melody: [
        'F5 - Bb5 - D6 - Bb5 -',
        'G5 - C6 - E6 - C6 -',
        'A5 - D6 - F6 - D6 -',
        'D6 - - - - - . .',
        'D6 - - - Bb5 - F5 -',
        'E6 - - - C6 - G5 -',
        'C#6 - E6 - A5 - C#6 -',
        'A5 - - - E5 - C#5 -',
      ].join(' | '),
    },
  },
});

/** Hot Fuse: a frantic G major ragtime romp, marimba ticking like a fuse. */
export const hotFuseTheme = arrange({
  name: 'Hot Fuse',
  bpm: 184,
  key: 'G major',
  style: { ...styles.swing, lead: { instrument: 'marimba', volume: 0.44, reverb: 0.25 }, double: { instrument: 'pizz', volume: 0.16, octave: 0, pan: 0.3 } },
  intro: 'G D7',
  form: 'ABAB',
  sections: {
    A: {
      chords: 'G E7 A7 D7 G E7 A7,D7 G',
      melody: [
        'B4 D5 G5 B5 - - A5 G5',
        'G#5 - - - E5 - D5 -',
        'C#5 - E5 - G5 - A5 -',
        'F#5 - - - C5 - A4 -',
        'B4 D5 G5 B5 - - D6 B5',
        'G#5 - B5 - D6 - B5 -',
        'A5 - G5 - F#5 - C6 -',
        'B5 - - - G5 - . .',
      ].join(' | '),
    },
    B: {
      chords: 'C C#dim7 G/D E7 A7 D7 G D7',
      melody: [
        'E5 - G5 - C6 - - -',
        'Bb5 - - - G5 - E5 -',
        'D5 - G5 - B5 - - -',
        'G#5 - - - B5 - D6 -',
        'C#6 - - - A5 - E5 -',
        'F#5 - A5 - C6 - A5 -',
        'G5 - B5 - D6 - B5 -',
        'A5 - - - F#5 - D5 -',
      ].join(' | '),
    },
  },
});
