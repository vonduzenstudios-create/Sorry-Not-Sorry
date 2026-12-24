import { arrange } from '../compose/arrange';
import { styles } from '../compose/styles';
import type { Song } from '../sequencer';

/**
 * New arrangements for themes that a few minigames still define inline in
 * their own files. AudioEngine.playSong swaps these in by song name, so the
 * minigame code doesn't need to change.
 */

/** Spike Roller: a pounding E minor rock chase. */
const spike = arrange({
  name: 'Spike Roller',
  bpm: 150,
  key: 'E minor',
  style: styles.chase,
  intro: 'Em B',
  form: 'ABAB',
  sections: {
    A: {
      chords: 'Em G D A Em G C B',
      melody: [
        'E5 - G5 - B5 - G5 -',
        'D6 - - - B5 - G5 -',
        'A5 - F#5 - D5 - F#5 -',
        'E5 - - - C#5 - - -',
        'E5 - G5 - B5 - E6 -',
        'D6 - B5 - G5 - B5 -',
        'C6 - G5 - E5 - G5 -',
        'F#5 - - - D#5 - - -',
      ].join(' | '),
    },
    B: {
      chords: 'C D Em Em C D B B',
      melody: [
        'E6 - - - C6 - G5 -',
        'D6 - - - A5 - F#5 -',
        'G5 - - - B5 - E6 -',
        'E6 - - - - - . .',
        'C6 - E6 - C6 - G5 -',
        'D6 - F#6 - D6 - A5 -',
        'D#6 - - - B5 - F#5 -',
        'D#5 - - - F#5 - B5 -',
      ].join(' | '),
    },
  },
});

/** Knight Joust: a royal C major tournament fanfare. */
const joust = arrange({
  name: 'Knight Joust',
  bpm: 126,
  key: 'C major',
  style: styles.fanfare,
  intro: 'C G',
  form: 'ABAB',
  sections: {
    A: {
      chords: 'C G Am F C G F,G C',
      melody: [
        'C5 - - G4 C5 - E5 -',
        'D5 - - - G5 - - -',
        'E5 - - C5 E5 - A5 -',
        'A5 - - - F5 - - -',
        'G5 - - E5 G5 - C6 -',
        'B5 - - - D6 - B5 -',
        'A5 - C6 - B5 - D6 -',
        'C6 - - - - - . .',
      ].join(' | '),
    },
    B: {
      chords: 'Am Em F C Dm Am F,G C',
      melody: [
        'E5 - - - A5 - C6 -',
        'B5 - - - G5 - E5 -',
        'A5 - - - C6 - F6 -',
        'E6 - - - - - - -',
        'D6 - - - A5 - F5 -',
        'E5 - - - A5 - C6 -',
        'C6 - A5 - B5 - D6 -',
        'C6 - - - - - . .',
      ].join(' | '),
    },
  },
});

/** Platform Pop: a bouncy F major chiptune hop. */
const platform = arrange({
  name: 'Platform Pop',
  bpm: 140,
  key: 'F major',
  style: styles.chip,
  intro: 'F C',
  form: 'ABAB',
  sections: {
    A: {
      chords: 'F Dm Bb C F Dm Bb,C F',
      melody: [
        'C6 - A5 - F5 - A5 -',
        'D6 - - - A5 - F5 -',
        'F5 - Bb5 - D6 - Bb5 -',
        'C6 - - - G5 - E5 -',
        'A5 - C6 - F6 - C6 -',
        'D6 - A5 - F5 - D6 -',
        'D6 - Bb5 - E6 - C6 -',
        'F6 - - - . . . .',
      ].join(' | '),
    },
    B: {
      chords: 'Bb C Am Dm Gm C F C',
      melody: [
        'D6 - - Bb5 - - F5 -',
        'E6 - - C6 - - G5 -',
        'C6 - - A5 - - E5 -',
        'F5 - - - - - . .',
        'G5 - Bb5 - D6 - Bb5 -',
        'C6 - E6 - G6 - E6 -',
        'F6 - C6 - A5 - C6 -',
        'G5 - - - E5 - C5 -',
      ].join(' | '),
    },
  },
});

/** Archer Alley: a merry G major 6/8 folk dance, fiddle and flute. */
const archer = arrange({
  name: 'Archer Alley',
  bpm: 104,
  key: 'G major',
  style: { ...styles.shanty, lead: { instrument: 'fiddle', volume: 0.4, reverb: 0.3 }, double: { instrument: 'flute', volume: 0.16, octave: 0, pan: 0.3, reverb: 0.3 } },
  intro: 'G D',
  form: 'ABAB',
  sections: {
    A: {
      chords: 'G C G D G C D7 G',
      melody: [
        'D5 - G5 B5 - G5',
        'E5 - G5 C6 - G5',
        'B5 - A5 G5 - D5',
        'F#5 - - A5 - -',
        'D5 - G5 B5 - D6',
        'E6 - C6 G5 - E5',
        'F#5 - A5 D6 - C6',
        'B5 - - G5 - .',
      ].join(' | '),
    },
    B: {
      chords: 'Em Bm C D Em Bm C,D G',
      melody: [
        'E5 - G5 B5 - G5',
        'F#5 - B5 D6 - B5',
        'C6 - G5 E5 - G5',
        'A5 - - F#5 - -',
        'B5 - E6 B5 - G5',
        'D6 - B5 F#5 - D5',
        'E5 - G5 F#5 - A5',
        'G5 - - - - .',
      ].join(' | '),
    },
  },
});

/** Hover Race: a high-speed B minor electro race. */
const hover = arrange({
  name: 'Hover Race',
  bpm: 150,
  key: 'B harmonic',
  style: styles.electro,
  intro: 'Bm F#',
  form: 'ABAB',
  sections: {
    A: {
      chords: 'Bm G D A Bm G Em F#',
      melody: [
        'F#5 - B5 - D6 - C#6 B5',
        'B5 - - - G5 - D5 -',
        'A5 - D6 - F#6 - E6 D6',
        'C#6 - - - E6 - A5 -',
        'B5 - D6 - F#6 - D6 -',
        'D6 - B5 - G5 - B5 -',
        'E6 - B5 - G5 - E6 -',
        'C#6 - - - A#5 - F#5 -',
      ].join(' | '),
    },
    B: {
      chords: 'G A F#m Bm G A F# F#',
      melody: [
        'D6 - - - B5 - G5 -',
        'E6 - - - C#6 - A5 -',
        'C#6 - - - A5 - F#5 -',
        'B5 - - - - - . .',
        'G5 - B5 - D6 - G6 -',
        'E6 - C#6 - A5 - C#6 -',
        'A#5 - C#6 - F#6 - C#6 -',
        'A#5 - - - - - . .',
      ].join(' | '),
    },
  },
});

/** Dodge Dash: a jittery C minor rock dash. */
const dodge = arrange({
  name: 'Dodge Dash',
  bpm: 152,
  key: 'C harmonic',
  style: styles.chase,
  intro: 'Cm G',
  form: 'ABAB',
  sections: {
    A: {
      chords: 'Cm Ab Eb Bb Cm Ab Bb,G Cm',
      melody: [
        'G5 - C6 - Eb6 - D6 C6',
        'C6 - - - Ab5 - Eb5 -',
        'Bb5 - G5 - Eb5 - G5 -',
        'F5 - - - D5 - Bb4 -',
        'C5 - Eb5 - G5 - C6 -',
        'Eb6 - C6 - Ab5 - C6 -',
        'D6 - Bb5 - B5 - D6 -',
        'C6 - - - . . . .',
      ].join(' | '),
    },
    B: {
      chords: 'Fm Cm Ab Eb Fm Cm G G',
      melody: [
        'F5 - Ab5 - C6 - Ab5 -',
        'G5 - - - Eb5 - C5 -',
        'Ab5 - C6 - Eb6 - C6 -',
        'Bb5 - - - G5 - - -',
        'C6 - - - Ab5 - F5 -',
        'Eb5 - G5 - C6 - Eb6 -',
        'D6 - - - B5 - G5 -',
        'B5 - - - D6 - - -',
      ].join(' | '),
    },
  },
});

/** Pipe Puzzle: a thoughtful F major jazz tune, vibes over brushes and walking bass. */
const pipe = arrange({
  name: 'Pipe Puzzle',
  bpm: 124,
  key: 'F major',
  style: styles.swing,
  intro: 'Fmaj7 C7',
  form: 'ABAB',
  sections: {
    A: {
      chords: 'Fmaj7 Dm7 Gm7 C7 Am7 D7 Gm7,C7 Fmaj7',
      melody: [
        'C5 - F5 - A5 - G5 -',
        'F5 - - - D5 - A4 -',
        'Bb4 - D5 - F5 - A5 -',
        'G5 - - - E5 - - -',
        'C5 - E5 - G5 - C6 -',
        'A5 - - - F#5 - C6 -',
        'Bb5 - G5 - E5 - G5 -',
        'F5 - - - . . . .',
      ].join(' | '),
    },
    B: {
      chords: 'Bbmaj7 Bbm6 Am7 D7 Gm7 C7 Fmaj7 C7',
      melody: [
        'D5 - F5 - A5 - - -',
        'Db5 - F5 - G5 - - -',
        'C6 - - - A5 - E5 -',
        'F#5 - - - - - . .',
        'Bb5 - - - G5 - D5 -',
        'E5 - G5 - Bb5 - - -',
        'A5 - - - F5 - C5 -',
        'G5 - - - E5 - C5 -',
      ].join(' | '),
    },
  },
});

/** Memory Match: a gentle G major bossa with flute and vibes. */
const memory = arrange({
  name: 'Memory Match',
  bpm: 116,
  key: 'G major',
  style: styles.lounge,
  intro: 'Gmaj7 D7',
  form: 'ABAB',
  sections: {
    A: {
      chords: 'Gmaj7 Em7 Am7 D7 Gmaj7 Em7 Am7,D7 Gmaj7',
      melody: [
        'B4 - D5 - F#5 - - -',
        'G5 - - - E5 - B4 -',
        'C5 - E5 - G5 - - -',
        'F#5 - - - - - . .',
        'B5 - - - A5 - G5 -',
        'B5 - G5 - E5 - - -',
        'C6 - A5 - F#5 - D5 -',
        'D5 - - - . . . .',
      ].join(' | '),
    },
    B: {
      chords: 'Cmaj7 Cm6 Bm7 E7 Am7 D7 Gmaj7 D7',
      melody: [
        'E5 - G5 - B5 - - -',
        'Eb5 - G5 - A5 - - -',
        'D5 - F#5 - A5 - - -',
        'G#5 - - - - - . .',
        'C6 - - - A5 - E5 -',
        'F#5 - - - A5 - C6 -',
        'B5 - - - G5 - D5 -',
        'A5 - - - F#5 - - -',
      ].join(' | '),
    },
  },
});

export const SOUNDTRACK_OVERRIDES: Record<string, Song> = Object.fromEntries([spike, joust, platform, archer, hover, dodge, pipe, memory].map((s) => [s.name, s]));
