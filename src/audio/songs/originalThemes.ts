import { arrange } from '../compose/arrange';
import { styles } from '../compose/styles';
import type { Song } from '../sequencer';

/**
 * Themes for the first ten minigames, which used to share the two fallback
 * themes. The runner looks these up by minigame id.
 */

/** Bumper Brawl: a strutting E minor funk with brass stabs. */
export const bumperTheme = arrange({
  name: 'Bumper Brawl',
  bpm: 116,
  key: 'E dorian',
  style: styles.funk,
  intro: 'Em7',
  form: 'ABAB',
  sections: {
    A: {
      chords: 'Em7 Em7 A7 A7 Em7 Em7 C7 B7',
      melody: ['E5 - . G5 . A5 B5 -', 'D5 - . E5 - - . .', 'C#5 - . E5 . G5 A5 -', 'G5 - . E5 - - . .', 'E5 - . G5 . A5 B5 -', 'D6 - B5 - A5 - G5 -', 'E5 - G5 - Bb5 - G5 -', 'F#5 - - D#5 - - B4 -'].join(' | '),
    },
    B: {
      chords: 'Cmaj7 Bm7 Am7 B7 Cmaj7 Bm7 Am7 B7',
      melody: ['G5 - - E5 G5 - B5 -', 'A5 - - F#5 - - D5 -', 'E5 - - C5 E5 - G5 -', 'F#5 - - - D#5 - - -', 'G5 - - E5 G5 - B5 -', 'D6 - - B5 - - A5 -', 'C6 - - A5 - - E5 -', 'D#5 - - F#5 - - B5 -'].join(' | '),
    },
  },
});

/** Hex Hop: a hot-footed chiptune scramble in A minor. */
export const hexHopTheme = arrange({
  name: 'Hex Hop',
  bpm: 150,
  key: 'A minor',
  style: styles.chip,
  intro: 'Am E',
  form: 'ABAB',
  sections: {
    A: {
      chords: 'Am F G Em Am F G E',
      melody: ['A5 - E5 - A5 - C6 -', 'A5 - - - F5 - C5 -', 'B5 - G5 - D5 - G5 -', 'E5 - - - B4 - - -', 'A5 - E5 - A5 - C6 -', 'C6 - A5 - F5 - A5 -', 'D6 - B5 - G5 - B5 -', 'G#5 - - - E5 - . .'].join(' | '),
    },
    B: {
      chords: 'F G Em Am F G E E',
      melody: ['C6 - D6 - C6 - A5 -', 'B5 - D6 - B5 - G5 -', 'G5 - B5 - G5 - E5 -', 'A5 - - - - - - -', 'A5 - C6 - F6 - C6 -', 'B5 - D6 - G6 - D6 -', 'G#5 - B5 - E6 - B5 -', 'G#5 - - - - - . .'].join(' | '),
    },
  },
});

/** Bomb Drop: a fizzing G minor ska with offbeat skanks. */
export const bombDropTheme = arrange({
  name: 'Bomb Drop',
  bpm: 160,
  key: 'G minor',
  style: styles.ska,
  intro: 'Gm D',
  form: 'ABAB',
  sections: {
    A: {
      chords: 'Gm Gm Cm D Gm Gm Eb D',
      melody: ['G4 - Bb4 - D5 - G5 -', 'F5 - D5 - Bb4 - - -', 'Eb5 - G5 - C5 - Eb5 -', 'D5 - - - F#5 - A5 -', 'G5 - Bb5 - G5 - D5 -', 'Bb4 - D5 - G5 - Bb5 -', 'G5 - - Eb5 - - Bb4 -', 'A4 - - - D5 - . .'].join(' | '),
    },
    B: {
      chords: 'Eb F Gm Gm Eb F D D',
      melody: ['G5 - - - Bb5 - G5 -', 'A5 - - - C6 - A5 -', 'Bb5 - A5 - G5 - D5 -', 'G5 - - - - - . .', 'Eb5 - G5 - Bb5 - G5 -', 'F5 - A5 - C6 - A5 -', 'F#5 - A5 - D6 - A5 -', 'F#5 - - - - - . .'].join(' | '),
    },
  },
});

/** Puck Rush: an arena-sized F minor electro anthem. */
export const puckRushTheme = arrange({
  name: 'Puck Rush',
  bpm: 128,
  key: 'F minor',
  style: styles.electro,
  intro: 'Fm Db',
  form: 'ABAB',
  sections: {
    A: {
      chords: 'Fm Db Ab Eb Fm Db Ab C',
      melody: ['C5 - F5 - Ab5 - G5 F5', 'F5 - - - Ab5 - - -', 'Eb5 - Ab5 - C6 - Bb5 Ab5', 'G5 - - - Bb5 - - -', 'C6 - - Ab5 F5 - C6 -', 'Db6 - - Ab5 F5 - Db6 -', 'C6 - - Ab5 Eb5 - C6 -', 'E5 - - - G5 - C6 -'].join(' | '),
    },
    B: {
      chords: 'Db Eb Fm Fm Db Eb C C',
      melody: ['F5 - Ab5 - Db6 - C6 -', 'Bb5 - - - G5 - Eb5 -', 'Ab5 - - - C6 - F6 -', 'C6 - - - - - - -', 'F5 - Ab5 - Db6 - F6 -', 'Eb6 - - - Bb5 - G5 -', 'G5 - C6 - E6 - C6 -', 'E6 - - - - - - -'].join(' | '),
    },
  },
});

/** Rolling Rock: a pounding D minor escape with horns and taiko. */
export const rollingRockTheme = arrange({
  name: 'Rolling Rock',
  bpm: 144,
  key: 'D harmonic',
  style: styles.tense,
  intro: 'Dm A',
  form: 'ABAB',
  sections: {
    A: {
      chords: 'Dm Dm Bb A Dm Dm Gm A',
      melody: ['D5 - - - A4 - D5 -', 'F5 - - - E5 - D5 -', 'D5 - - - F5 - D5 -', 'C#5 - - - E5 - A5 -', 'D5 - - - A4 - D5 -', 'F5 - E5 - D5 - F5 -', 'G5 - - - Bb5 - G5 -', 'A5 - - - - - . .'].join(' | '),
    },
    B: {
      chords: 'Bb C Dm Dm Bb C A A',
      melody: ['F5 - - - D5 - Bb4 -', 'G5 - - - E5 - C5 -', 'A5 - - - F5 - D5 -', 'D5 - - - - - - -', 'Bb5 - - - F5 - D5 -', 'C6 - - - G5 - E5 -', 'C#6 - - - A5 - E5 -', 'A5 - - - - - - -'].join(' | '),
    },
  },
});

/** Trace Race: a quick, finger-snapping Bb swing for careful cutting. */
export const traceRaceTheme = arrange({
  name: 'Trace Race',
  bpm: 168,
  key: 'Bb major',
  style: styles.swing,
  intro: 'Bbmaj7 F7',
  form: 'ABAB',
  sections: {
    A: {
      chords: 'Bbmaj7 Gm7 Cm7 F7 Bbmaj7 Gm7 Cm7,F7 Bbmaj7',
      melody: ['D5 - F5 - A5 - F5 -', 'Bb5 - - - G5 - D5 -', 'Eb5 - G5 - Bb5 - G5 -', 'A5 - - - Eb5 - C5 -', 'D5 - F5 - A5 - D6 -', 'D6 - Bb5 - G5 - F5 -', 'Eb5 - G5 - A5 - C6 -', 'Bb5 - - - . . . .'].join(' | '),
    },
    B: {
      chords: 'Ebmaj7 Dm7 Gm7 C7 Cm7 F7 Dm7,G7 Cm7,F7',
      melody: ['G5 - Bb5 - D6 - Bb5 -', 'A5 - - - F5 - D5 -', 'Bb5 - - G5 - - D5 -', 'E5 - G5 - Bb5 - - -', 'Eb5 - G5 - C6 - Bb5 -', 'A5 - - - F5 - Eb5 -', 'D5 - F5 - B4 - D5 -', 'Eb5 - G5 - F5 - A5 -'].join(' | '),
    },
  },
});

/** Coin Shower: a sunny C major calypso, steel drums raining notes. */
export const coinShowerTheme = arrange({
  name: 'Coin Shower',
  bpm: 128,
  key: 'C major',
  style: styles.calypso,
  intro: 'C G',
  form: 'ABAB',
  sections: {
    A: {
      chords: 'C Am F G C Am Dm,G C',
      melody: ['E5 G5 - C6 - G5 E5 -', 'A5 - - E5 - C5 - -', 'F5 - A5 - C6 - A5 -', 'G5 - - D5 - - B4 -', 'E5 G5 - C6 - E6 C6 -', 'A5 - C6 - E6 - - -', 'F5 - A5 - B5 - D6 -', 'C6 - - - - - . .'].join(' | '),
    },
    B: {
      chords: 'F G Em Am Dm G C G',
      melody: ['A5 - C6 - - A5 F5 -', 'B5 - D6 - - B5 G5 -', 'G5 - B5 - - G5 E5 -', 'A5 - - - E5 - C5 -', 'D5 - F5 - A5 - D6 -', 'B5 - - - G5 - D5 -', 'E5 - G5 - C6 - E6 -', 'D6 - - - B5 - G5 -'].join(' | '),
    },
  },
});

/** Quick Draw: a dusty A minor standoff with a lonely whistle and twangy guitar. */
export const quickDrawTheme = arrange({
  name: 'Quick Draw',
  bpm: 96,
  key: 'A harmonic',
  style: {
    ...styles.western,
    lead: { instrument: 'whistle', volume: 0.38, reverb: 0.5, delay: 0.25 },
    double: { instrument: 'guitar', volume: 0.16, octave: -1, pan: -0.3, reverb: 0.45 },
    harmony: { instrument: 'horn', volume: 0.12, pan: 0.3, reverb: 0.4 },
    swing: 0,
  },
  intro: 'Am E',
  form: 'ABAB',
  sections: {
    A: {
      chords: 'Am Am G G F F E E',
      melody: ['A4 - - E5 - - A5 -', 'E5 - - - - - - -', 'D5 - - G5 - - B5 -', 'D6 - - - - - - -', 'C6 - - A5 - - F5 -', 'A5 - - - - - - -', 'G#5 - - B5 - - E6 -', 'E6 - - - - - - -'].join(' | '),
    },
    B: {
      chords: 'Dm Am Dm E Dm Am F E',
      melody: ['F5 - - - D5 - A4 -', 'C5 - - - E5 - A5 -', 'D6 - - - A5 - F5 -', 'G#5 - - - - - - -', 'A5 - - D6 - - A5 -', 'C6 - - - E5 - - -', 'F5 - - A5 - - C6 -', 'B5 - - - G#5 - E5 -'].join(' | '),
    },
  },
});

/** Cannon Volley: a swaggering D major brass-band march for the gun crews. */
export const cannonVolleyTheme = arrange({
  name: 'Cannon Volley',
  bpm: 120,
  key: 'D major',
  style: styles.march,
  intro: 'D A',
  form: 'ABAB',
  sections: {
    A: {
      chords: 'D G D A D G A D',
      melody: ['D5 - - A4 D5 - F#5 -', 'G5 - - - B5 - G5 -', 'F#5 - - D5 F#5 - A5 -', 'A5 - - - E5 - C#5 -', 'D5 - - A4 D5 - F#5 -', 'B5 - - G5 D6 - B5 -', 'A5 - - - C#6 - E6 -', 'D6 - - - - - . .'].join(' | '),
    },
    B: {
      chords: 'Bm F#m G D G D Em,A D',
      melody: ['F#5 - - - D5 - B4 -', 'C#5 - - - A4 - F#4 -', 'B4 - - - D5 - G5 -', 'F#5 - - - - - - -', 'G5 - B5 - D6 - B5 -', 'A5 - F#5 - D5 - F#5 -', 'G5 - E5 - C#5 - E5 -', 'D5 - - - - - . .'].join(' | '),
    },
  },
});

/** Beam Me Up: a spacey C minor groove for the saucer pilot. */
export const beamMeUpTheme = arrange({
  name: 'Beam Me Up',
  bpm: 116,
  key: 'C minor',
  style: styles.space,
  intro: 'Cm7 G7',
  form: 'ABAB',
  sections: {
    A: {
      chords: 'Cm7 Abmaj7 Fm7 G7 Cm7 Abmaj7 Fm7 G7',
      melody: ['G5 - Eb5 - C5 - Eb5 G5', 'C6 - - - - - G5 -', 'Ab5 - F5 - C5 - Eb5 F5', 'D5 - - - B4 - - -', 'G5 - Eb5 - C5 - Eb5 G5', 'Eb6 - - - C6 - Ab5 -', 'F5 - Ab5 - C6 - Eb6 -', 'D6 - - - B5 - - -'].join(' | '),
    },
    B: {
      chords: 'Ebmaj7 Bb Fm7 Cm7 Abmaj7 Bb G7 G7',
      melody: ['G5 - Bb5 - D6 - - -', 'F5 - - - D5 - Bb4 -', 'C5 - Eb5 - Ab5 - - -', 'G5 - - - - - . .', 'C6 - Eb6 - G6 - - -', 'F6 - - - D6 - Bb5 -', 'B5 - D6 - F6 - D6 -', 'B5 - - - G5 - - -'].join(' | '),
    },
  },
});

/** Minigame id -> theme, for the minigames that don't name a song themselves. */
export const ORIGINAL_THEMES: Record<string, Song> = {
  bumper: bumperTheme,
  hexhop: hexHopTheme,
  bombdrop: bombDropTheme,
  puckrush: puckRushTheme,
  rollingrock: rollingRockTheme,
  tracerace: traceRaceTheme,
  coinshower: coinShowerTheme,
  quickdraw: quickDrawTheme,
  cannonvolley: cannonVolleyTheme,
  beammeup: beamMeUpTheme,
};
