import type { Song } from '../../src/audio/sequencer';

/** Every exported song in src/audio/songs, keyed by its name. */
const modules = import.meta.glob('../../src/audio/songs/*.ts', { eager: true }) as Record<string, Record<string, unknown>>;
export const SONGS: Record<string, Song> = {};
for (const mod of Object.values(modules)) {
  for (const value of Object.values(mod)) {
    if (value && typeof value === 'object' && 'tracks' in value && 'bpm' in value) SONGS[(value as Song).name] = value as Song;
    // The overrides map holds songs too.
    else if (value && typeof value === 'object') for (const v of Object.values(value)) if (v && typeof v === 'object' && 'tracks' in v) SONGS[(v as Song).name] = v as Song;
  }
}
