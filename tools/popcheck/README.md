# Pop checker

Finds things on a board that pop in, vanish or jump while the camera can see them, instead of
moving, fading or leaving the view. Needs the dev server (`npx vite`, or set `PORT`) and a
Playwright install (`NODE_PATH=$(npm root -g)` for a global one). No GPU needed.

- `scenery.mjs <board> [seconds]`: steps the scenery clock only. Checks the overview and the play camera over every space.
- `play.mjs <board> [minutes]`: plays a whole CPU game and checks the real camera every frame. Catches rule animations (train, Lodger, star).
- `film.mjs <board> shots.json outDir`: renders stills at set times, to look at a motion frame by frame (about 7 s a frame on CPU).

Reading the output: each line is an object path, what happened and up to four examples with time,
turn and position. Expected noise: blinking lights (regular appear/vanish pairs), path arrows and
menus removed after a choice, players warping (they shrink first, so they should not show).
Particles that fade to zero opacity are not reported.

Don't edit `src` while it runs against the same dev server: the reload kills the run.
