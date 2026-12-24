import { arrange } from '../compose/arrange';
import { styles } from '../compose/styles';

/** One theme per minigame for the second set of ten. */

/** Pump Pump Pop: a breakneck big-top galop in F, calliope and tuba. */
export const pumpTheme = arrange({
  name: 'Pump Pump Pop',
  bpm: 168,
  key: 'F major',
  style: styles.circus,
  intro: 'F C7',
  form: 'ABAB',
  sections: {
    A: {
      chords: 'F C7 F F C7 C7 F,C7 F',
      melody: ['A5 - G5 - F5 - C5 -', 'Bb4 - C5 - E5 - G5 -', 'A5 - G5 - F5 - A5 -', 'C6 - - - A5 - - -', 'G5 - Bb5 - G5 - E5 -', 'Bb5 - A5 - G5 - E5 -', 'F5 - A5 - G5 - E5 -', 'F5 - - - . . . .'].join(' | '),
    },
    B: {
      chords: 'Bb F C7 F Bb F G7 C7',
      melody: ['D6 - D6 - D6 - Bb5 -', 'C6 - C6 - C6 - A5 -', 'Bb5 - A5 - G5 - E5 -', 'F5 - A5 - C6 - - -', 'D6 - C6 - Bb5 - F5 -', 'A5 - G5 - F5 - C5 -', 'B4 - D5 - F5 - G5 -', 'E5 - G5 - Bb5 - C6 -'].join(' | '),
    },
  },
});

/** Parrot Says: a call-and-response jig in E minor, whistle and accordion. */
export const parrotTheme = arrange({
  name: 'Parrot Says',
  bpm: 100,
  key: 'E harmonic',
  style: { ...styles.shanty, lead: { instrument: 'whistle', volume: 0.38, reverb: 0.35 }, double: { instrument: 'reed', volume: 0.16, octave: -1, pan: -0.3, reverb: 0.25 } },
  intro: 'Em B',
  form: 'ABAB',
  sections: {
    A: {
      chords: 'Em D Em B Em D C,B Em',
      melody: ['B4 - E5 E5 F#5 G5', 'F#5 - D5 D5 E5 F#5', 'G5 - B5 A5 G5 F#5', 'F#5 - - D#5 - B4', 'B4 - E5 E5 F#5 G5', 'A5 - F#5 D5 E5 F#5', 'G5 - E5 F#5 - D#5', 'E5 - - E5 - .'].join(' | '),
    },
    B: {
      chords: 'G D Em B C G Am,B Em',
      melody: ['D6 - B5 G5 - B5', 'A5 - F#5 D5 - F#5', 'G5 - E5 B5 - G5', 'F#5 - - B5 - -', 'G5 - E5 C5 - E5', 'D5 - B4 G4 - B4', 'C5 - A4 B4 - D#5', 'E5 - - - - .'].join(' | '),
    },
  },
});

/** Paint Panic: a splashy A minor disco-funk with a chirpy synth lead. */
export const paintTheme = arrange({
  name: 'Paint Panic',
  bpm: 118,
  key: 'A dorian',
  style: { ...styles.funk, lead: { instrument: 'synthlead', volume: 0.36, reverb: 0.2, delay: 0.15 }, double: { instrument: 'brass', volume: 0.16, octave: 0, pan: 0.3 } },
  intro: 'Am7',
  form: 'ABAB',
  sections: {
    A: {
      chords: 'Am7 D7 Am7 D7 Am7 D7 Fmaj7 E7',
      melody: ['A5 - . C6 . A5 G5 -', 'F#5 - . A5 - - . .', 'E5 - . G5 . A5 C6 -', 'A5 - . F#5 - - D5 -', 'A5 - . C6 . D6 E6 -', 'D6 - C6 - A5 - F#5 -', 'E5 - F5 - A5 - C6 -', 'B5 - - G#5 - - E5 -'].join(' | '),
    },
    B: {
      chords: 'Dm7 G7 Cmaj7 Fmaj7 Dm7 G7 E7 E7',
      melody: ['F5 - - A5 - - C6 -', 'B5 - - G5 - - D5 -', 'E5 - - G5 - - B5 -', 'A5 - - - - - . .', 'F5 - A5 - C6 - D6 -', 'D6 - B5 - G5 - F5 -', 'E5 - G#5 - B5 - D6 -', 'B5 - - - - - . .'].join(' | '),
    },
  },
});

/** Sweep Leap: a sprinting A major pop-rock hop, hats everywhere. */
export const sweepTheme = arrange({
  name: 'Sweep Leap',
  bpm: 172,
  key: 'A major',
  style: styles.chase,
  intro: 'A E',
  form: 'ABAB',
  sections: {
    A: {
      chords: 'A E F#m D A E D,E A',
      melody: ['E5 - A5 - C#6 - B5 A5', 'B5 - - - G#5 - E5 -', 'F#5 - A5 - C#6 - A5 -', 'D6 - - - A5 - F#5 -', 'E5 - A5 - C#6 - E6 -', 'E6 - D6 - B5 - G#5 -', 'F#5 - A5 - G#5 - B5 -', 'A5 - - - . . . .'].join(' | '),
    },
    B: {
      chords: 'F#m D A E F#m D E E',
      melody: ['C#6 - - A5 F#5 - A5 -', 'D6 - - A5 F#5 - A5 -', 'C#6 - B5 A5 E5 - A5 -', 'B5 - - - - - . .', 'A5 - C#6 - F#6 - C#6 -', 'D6 - A5 - F#5 - A5 -', 'G#5 - B5 - E6 - B5 -', 'G#5 - - - E5 - G#5 -'].join(' | '),
    },
  },
});

/** Tug Tussle: a heavy, heaving C minor march. */
export const tugTheme = arrange({
  name: 'Tug Tussle',
  bpm: 108,
  key: 'C harmonic',
  style: styles.march,
  intro: 'Cm G',
  form: 'ABAB',
  sections: {
    A: {
      chords: 'Cm Cm Fm G Cm Cm Ab G',
      melody: ['C5 - - - G4 - C5 -', 'Eb5 - - - D5 - C5 -', 'F5 - - - Ab5 - F5 -', 'G5 - - - D5 - B4 -', 'C5 - Eb5 - G5 - C6 -', 'Bb5 - G5 - Eb5 - C5 -', 'C6 - - Ab5 Eb5 - C5 -', 'B4 - - - D5 - G5 -'].join(' | '),
    },
    B: {
      chords: 'Ab Bb Cm Cm Ab Bb G G',
      melody: ['Eb5 - - - Ab5 - C6 -', 'D6 - - - Bb5 - F5 -', 'Eb5 - - - G5 - C6 -', 'C6 - - - - - - -', 'C6 - - - Eb6 - C6 -', 'D6 - - - Bb5 - D6 -', 'B5 - - - G5 - D5 -', 'B4 - - - D5 - G5 -'].join(' | '),
    },
  },
});

/** Treasure Haul: reverb-drenched E minor surf rock for the beach dig. */
export const treasureTheme = arrange({
  name: 'Treasure Haul',
  bpm: 152,
  key: 'E harmonic',
  style: styles.surf,
  intro: 'Em B',
  form: 'ABAB',
  sections: {
    A: {
      chords: 'Em Em C D Em Em C B',
      melody: ['E5 - - B4 E5 - G5 -', 'B5 - - - A5 - G5 -', 'E5 - - - G5 - C6 -', 'D6 - - - A5 - F#5 -', 'E5 - - B4 E5 - G5 -', 'B5 - - - D6 - B5 -', 'C6 - B5 - G5 - E5 -', 'D#5 - - - F#5 - B5 -'].join(' | '),
    },
    B: {
      chords: 'Am Em Am B Am Em C B',
      melody: ['A5 - - - C6 - E6 -', 'E6 - - - B5 - G5 -', 'A5 - - - E5 - C5 -', 'D#5 - - - F#5 - - -', 'C6 - - - A5 - E5 -', 'G5 - - - B5 - E6 -', 'E6 - - - C6 - G5 -', 'F#5 - - - D#5 - B4 -'].join(' | '),
    },
  },
});

/** Hoop Troop: a laid-back F minor boom-bap with a smoky horn hook. */
export const hoopTheme = arrange({
  name: 'Hoop Troop',
  bpm: 92,
  key: 'F minor',
  style: styles.hiphop,
  intro: 'Fm7 C7',
  form: 'ABAB',
  sections: {
    A: {
      chords: 'Fm7 Bbm7 Eb7 Abmaj7 Fm7 Bbm7 Dbmaj7 C7',
      melody: ['C5 - - Eb5 - F5 - Ab5', 'Ab5 - - F5 - - Db5 -', 'G5 - - Eb5 - Bb4 - Db5', 'C5 - - - - - . .', 'C5 - - Eb5 - F5 - Ab5', 'Bb5 - - Ab5 - F5 - Db5', 'F5 - - Ab5 - C6 - -', 'Bb5 - - G5 - E5 - C5'].join(' | '),
    },
    B: {
      chords: 'Dbmaj7 C7 Fm7 Fm7 Dbmaj7 C7 Bbm7 C7',
      melody: ['F5 - Ab5 - C6 - - -', 'Bb5 - - - G5 - E5 -', 'Ab5 - - F5 - - C5 -', 'Eb5 - - - - - . .', 'Ab5 - - F5 - Db6 - -', 'C6 - - Bb5 - G5 - E5', 'F5 - - Db5 - Bb4 - Db5', 'E5 - - - G5 - - -'].join(' | '),
    },
  },
});

/** Peekaboo Panic: a creeping spy-lounge E minor with vibes and flute. */
export const peekabooTheme = arrange({
  name: 'Peekaboo Panic',
  bpm: 104,
  key: 'E harmonic',
  style: { ...styles.lounge, lead: { instrument: 'vibes', volume: 0.4, reverb: 0.35, delay: 0.12 }, double: { instrument: 'flute', volume: 0.16, octave: 0, pan: 0.3, reverb: 0.35 } },
  intro: 'Em B7',
  form: 'ABAB',
  sections: {
    A: {
      chords: 'Em Emmaj7 Em7 A7 Cmaj7 B7 Em B7',
      melody: ['B4 - - E5 - - G5 -', 'F#5 - - - D#5 - - -', 'D5 - - E5 - - G5 -', 'C#5 - - - - - . .', 'E5 - - G5 - - B5 -', 'A5 - - F#5 - - D#5 -', 'E5 - - G5 - - B5 -', 'A5 - - - F#5 - D#5 -'].join(' | '),
    },
    B: {
      chords: 'Am7 D7 Gmaj7 Cmaj7 Am7 B7 Em B7',
      melody: ['C6 - - A5 - - E5 -', 'F#5 - - A5 - - C6 -', 'B5 - - - - - D5 -', 'E5 - - - G5 - - -', 'A5 - - C6 - - E6 -', 'D#6 - - - B5 - A5 -', 'G5 - - - E5 - B4 -', 'D#5 - - - - - . .'].join(' | '),
    },
  },
});

/** Snowball Siege: a jingling C major winter galop, fiddle out front. */
export const snowTheme = arrange({
  name: 'Snowball Siege',
  bpm: 160,
  key: 'C major',
  style: { ...styles.polka, lead: { instrument: 'fiddle', volume: 0.38, reverb: 0.3 } },
  intro: 'C G7',
  form: 'ABAB',
  sections: {
    A: {
      chords: 'C G7 C G7 C F G7 C',
      melody: ['G5 - E5 - G5 - C6 -', 'B5 - G5 - F5 - D5 -', 'E5 - C5 - E5 - G5 -', 'F5 - - - D5 - - -', 'G5 - E5 - G5 - C6 -', 'A5 - C6 - F6 - C6 -', 'B5 - D6 - B5 - G5 -', 'C6 - - - . . . .'].join(' | '),
    },
    B: {
      chords: 'Am Em F C Am Em D7 G7',
      melody: ['E6 - - C6 A5 - - -', 'B5 - - G5 E5 - - -', 'C6 - - A5 F5 - - -', 'G5 - - - - - . .', 'A5 - C6 - E6 - C6 -', 'B5 - G5 - E5 - G5 -', 'F#5 - A5 - C6 - A5 -', 'B5 - - - D6 - F6 -'].join(' | '),
    },
  },
});

/** Giant Shove: a thunderous D minor taiko stomp with a big horn call. */
export const giantTheme = arrange({
  name: 'Giant Shove',
  bpm: 120,
  key: 'D minor',
  style: { ...styles.temple, lead: { instrument: 'horn', volume: 0.42, reverb: 0.4 }, double: { instrument: 'brass', volume: 0.16, octave: 0, pan: 0.3, reverb: 0.35 } },
  intro: 'Dm A',
  form: 'ABAB',
  sections: {
    A: {
      chords: 'Dm C Dm C Bb C Dm Dm',
      melody: ['D5 - - - - - A4 -', 'C5 - - - E5 - G5 -', 'F5 - - - E5 - D5 -', 'E5 - - - - - - -', 'D5 - - - F5 - Bb5 -', 'G5 - - - E5 - C5 -', 'D5 - - - A5 - F5 -', 'D5 - - - - - - -'].join(' | '),
    },
    B: {
      chords: 'Gm Dm Gm A Bb F Gm A',
      melody: ['G5 - - - Bb5 - D6 -', 'A5 - - - F5 - D5 -', 'G5 - - - D5 - Bb4 -', 'C#5 - - - E5 - A5 -', 'Bb5 - - - F5 - D5 -', 'C6 - - - A5 - F5 -', 'Bb5 - - - G5 - D5 -', 'A5 - - - - - - -'].join(' | '),
    },
  },
});
