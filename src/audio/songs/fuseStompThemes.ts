import { arrange } from '../compose/arrange';
import { styles } from '../compose/styles';

/** Themes for Fuse Frenzy and Boogie Stomp. */

/** Fuse Frenzy: a breakneck E minor ska with offbeat skanks. */
export const fuseTheme = arrange({
  name: 'Fuse Frenzy',
  bpm: 168,
  key: 'E harmonic',
  style: styles.ska,
  intro: 'Em B',
  form: 'ABAB',
  sections: {
    A: {
      chords: 'Em C Em D Em C Am,B Em',
      melody: [
        'E5 - G5 - B5 - A5 G5',
        'G5 - E5 - C5 - - -',
        'B4 - E5 - G5 - B5 -',
        'A5 - - - F#5 - D5 -',
        'E5 - G5 - B5 - E6 -',
        'E6 - D6 - C6 - G5 -',
        'A5 - C6 - B5 - D#5 -',
        'E5 - - - . . . .',
      ].join(' | '),
    },
    B: {
      chords: 'Am D G Em Am B Em B',
      melody: [
        'C6 - - A5 E5 - A5 -',
        'D6 - - A5 F#5 - A5 -',
        'B5 - - G5 D5 - G5 -',
        'E5 - - - - - . .',
        'A5 - C6 - E6 - C6 -',
        'B5 - D#6 - F#6 - D#6 -',
        'E6 - B5 - G5 - E5 -',
        'F#5 - - - D#5 - B4 -',
      ].join(' | '),
    },
  },
});

/**
 * Boogie Stomp: four-on-the-floor disco in A minor at 120 BPM. No intro and
 * a kick on every beat from the first step, because the minigame lines its
 * notes up with the sequencer's start time (see OFFSET in boogiestomp.ts).
 */
export const stompTheme = arrange({
  name: 'Boogie Stomp',
  bpm: 120,
  key: 'A dorian',
  style: styles.disco,
  form: 'ABAB',
  sections: {
    A: {
      chords: 'Am7 D7 Am7 D7 Fmaj7 Em7 Dm7 E7',
      melody: [
        'E5 - A5 - C6 - B5 A5',
        'F#5 - - - A5 - - -',
        'E5 - A5 - C6 - E6 -',
        'D6 - - - C6 - A5 -',
        'A5 - C6 - E6 - C6 -',
        'B5 - - - G5 - E5 -',
        'F5 - A5 - C6 - A5 -',
        'G#5 - - - B5 - D6 -',
      ].join(' | '),
    },
    B: {
      chords: 'Fmaj7 G Em7 Am7 Fmaj7 G E7 E7',
      melody: [
        'C6 - - A5 - - F5 -',
        'D6 - - B5 - - G5 -',
        'E6 - - B5 - - G5 -',
        'A5 - - - - - . .',
        'A5 - C6 - F6 - E6 -',
        'D6 - B5 - G5 - D6 -',
        'E6 - D6 - B5 - G#5 -',
        'B5 - - - - - . .',
      ].join(' | '),
    },
  },
});
