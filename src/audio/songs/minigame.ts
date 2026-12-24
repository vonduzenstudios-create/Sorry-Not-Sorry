import { arrange } from '../compose/arrange';
import { styles } from '../compose/styles';

/** Free-for-all fallback: a bright, driving pop-rock chase in G. */
export const chaseTheme = arrange({
  name: 'Minigame (FFA)',
  bpm: 150,
  key: 'G major',
  style: styles.chase,
  intro: 'G D',
  form: 'ABAB',
  sections: {
    A: {
      chords: 'G D Em C G D C,D G',
      melody: ['D5 - G5 - B5 - A5 G5', 'A5 - - - F#5 - D5 -', 'E5 - G5 - B5 - G5 -', 'C6 - - - B5 - G5 -', 'D5 - G5 - B5 - D6 -', 'D6 - C6 - A5 - F#5 -', 'E5 - G5 - F#5 - A5 -', 'G5 - - - . . . .'].join(' | '),
    },
    B: {
      chords: 'C G Am Em C G Am D',
      melody: ['E5 - G5 - C6 - - -', 'B5 - - - G5 - D5 -', 'C6 - - B5 A5 - E5 -', 'G5 - - - - - . .', 'E5 - G5 - C6 - E6 -', 'D6 - - - B5 - G5 -', 'A5 - C6 - E6 - C6 -', 'D6 - - - F#5 - A5 -'].join(' | '),
    },
  },
});

/** Team fallback: a tense minor charge in A with horns, pizzicato and taiko. */
export const tenseTheme = arrange({
  name: 'Minigame (teams)',
  bpm: 138,
  key: 'A harmonic',
  style: styles.tense,
  intro: 'Am E',
  form: 'ABAB',
  sections: {
    A: {
      chords: 'Am Am F E Am Am Dm E',
      melody: ['A4 - - - C5 - B4 -', 'A4 - E5 - - - D5 -', 'C5 - - - A4 - C5 -', 'B4 - - - G#4 - - -', 'A4 - - - C5 - E5 -', 'A5 - - - G5 - E5 -', 'F5 - - - D5 - A4 -', 'G#4 - - - B4 - E5 -'].join(' | '),
    },
    B: {
      chords: 'F G Am Am F G E E',
      melody: ['F5 - - - E5 - C5 -', 'D5 - - - B4 - G4 -', 'C5 - - - E5 - A5 -', 'A5 - - - - - - -', 'A5 - - - G5 - F5 -', 'G5 - - - D5 - B4 -', 'B4 - - - E5 - G#5 -', 'B5 - - - - - - -'].join(' | '),
    },
  },
});
