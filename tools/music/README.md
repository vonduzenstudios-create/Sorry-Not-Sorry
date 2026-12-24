# Soundtrack tools

All music is synthesized in code (`src/audio`). Themes are written as chord
charts and melodies in `src/audio/songs/*.ts` and arranged by
`src/audio/compose/arrange.ts` using the band styles in `compose/styles.ts`.

These scripts run the real audio engine in headless Chromium:

- `npm run music:check` – arranges every song, fails on melody notes that rub
  against their chord, and checks Boogie Stomp still has a kick on every beat.
- `npm run music:preview -- /tmp/music 40 "pirate" "title"` – renders songs
  (filtered by name) to WAV and MP3 and prints loudness. `SOLO=3` renders one track.
- `node tools/music/stems.mjs "Title" 20` – loudness of each track on its own.
- `npm run music:trim` – re-measures every instrument and rewrites the
  `MUSIC_TRIM` table in `src/audio/synth.ts` after a voice changes.
