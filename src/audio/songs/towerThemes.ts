import { arrange } from '../compose/arrange';
import { styles } from '../compose/styles';

/** Themes for Hammer Drop and Sniper Tower. */

/** Hammer Drop: a heavy G minor boom-bap, every snare an anvil. */
export const hammerTheme = arrange({
  name: 'Hammer Drop',
  bpm: 100,
  key: 'G minor',
  style: styles.hiphop,
  intro: 'Gm7 D7',
  form: 'ABAB',
  sections: {
    A: {
      chords: 'Gm7 Gm7 Ebmaj7 D7 Gm7 Gm7 Cm7 D7',
      melody: [
        'G5 - - - D5 - G5 Bb5',
        'A5 - - G5 - - . .',
        'G5 - - - Bb5 - D6 -',
        'C6 - - - A5 - F#5 -',
        'G5 - - - D6 - Bb5 -',
        'F5 - - - D5 - Bb4 -',
        'Eb5 - - G5 - - Bb5 -',
        'A5 - - - F#5 - D5 -',
      ].join(' | '),
    },
    B: {
      chords: 'Ebmaj7 F Dm7 Gm7 Cm7 F Bb D7',
      melody: [
        'Bb5 - - G5 - - Eb5 -',
        'A5 - - F5 - - C5 -',
        'D5 - - F5 - - A5 -',
        'Bb5 - - - - - . .',
        'C6 - - Bb5 - - G5 -',
        'A5 - - - F5 - C6 -',
        'D6 - - - Bb5 - F5 -',
        'F#5 - - - A5 - C6 -',
      ].join(' | '),
    },
  },
});

/** Sniper Tower: a stealthy A minor spy-lounge with flute and rim clicks. */
export const sniperTheme = arrange({
  name: 'Sniper Tower',
  bpm: 108,
  key: 'A dorian',
  style: styles.lounge,
  intro: 'Am E7',
  form: 'ABAB',
  sections: {
    A: {
      chords: 'Am Am6 Am7 Am6 Dm6 E7 Am E7',
      melody: [
        'E5 - - - A5 - - -',
        'F#5 - - - - - E5 -',
        'G5 - - - E5 - C5 -',
        'F#5 - - - - - . .',
        'F5 - - - A5 - B5 -',
        'G#5 - - - B5 - D6 -',
        'C6 - - - A5 - E5 -',
        'G#5 - - - - - . .',
      ].join(' | '),
    },
    B: {
      chords: 'Fmaj7 E7 Fmaj7 E7 Dm7 Am F E7',
      melody: [
        'A5 - - C6 - - E6 -',
        'D6 - - B5 - - G#5 -',
        'A5 - - C6 - - E6 -',
        'E6 - - - - - . .',
        'F5 - - - A5 - C6 -',
        'C6 - - - A5 - E5 -',
        'F5 - - - A5 - C6 -',
        'B5 - - - G#5 - E5 -',
      ].join(' | '),
    },
  },
});
