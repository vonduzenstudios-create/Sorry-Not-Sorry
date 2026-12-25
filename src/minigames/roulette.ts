import type { Game } from '../core/game';
import type { Tasks } from '../core/tasks';
import type { MinigameDef } from './types';

/** Seconds the reel spins before it settles on the pick. */
const SPIN = 3.1;
/** Fewest rows on the reel, so even a short list makes a proper spin. */
const MIN_ROWS = 28;
const DOT_COLORS = ['#ff7a7a', '#a98bff', '#5fd39a', '#ffd23f', '#7cc8ff', '#ff9ed2'];

/**
 * The minigame slot reel: the names of every game that could come up flick
 * past a marker, slow down and stop on the one already picked. The pick is
 * made beforehand from the shared random stream; the reel only decides what
 * passes by on the way, so it never touches `game.rng` (online play relies
 * on that stream) and runs for the same number of frames on every peer.
 *
 * Driven by the caller's `tasks`, so it pauses and speeds up with the board.
 * Returns the panel, still on screen; the caller removes it once the
 * minigame's loading curtain covers it.
 */
export async function spinRoulette(game: Game, tasks: Tasks, label: string, pool: MinigameDef[], pick: MinigameDef): Promise<HTMLDivElement> {
  const names = pool.length ? pool : [pick];
  const rows = reelRows(names, pick);
  const last = rows.length - 2;
  const root = game.ui.add(
    'mg-roulette',
    `<div class="mgr-panel panel">
       <div class="mgr-title">Minigame Roulette!</div>
       <div class="mgr-kind">${label}</div>
       <div class="mgr-window"><div class="mgr-reel">${rows.map(rowHtml).join('')}</div><div class="mgr-marker"></div></div>
     </div>`,
  );
  const panel = root.querySelector('.mgr-panel') as HTMLDivElement;
  const win = root.querySelector('.mgr-window') as HTMLDivElement;
  const reel = root.querySelector('.mgr-reel') as HTMLDivElement;
  const rowH = (reel.firstElementChild as HTMLElement).offsetHeight || 58;
  // Row `c` sits under the marker (the middle of three visible rows).
  const place = (c: number) => (reel.style.transform = `translateY(${(-(c - 1) * rowH).toFixed(1)}px)`);
  place(1);

  await tasks.tween(0.25, (k) => (root.style.opacity = String(k)));
  let shown = 1;
  await tasks.tween(
    SPIN,
    (k) => {
      const c = 1 + (last - 1) * reelEase(k) + nudge(k);
      place(c);
      const now = Math.round(c);
      if (now !== shown) {
        shown = now;
        game.audio.play('tick');
      }
    },
    (k) => k,
  );
  place(last);
  win.classList.add('landed');
  panel.classList.add('landed');
  game.audio.play('confirm');
  await tasks.sleep(1.1);
  return root;
}

/** Fast start, then a long slow-down. */
function reelEase(k: number): number {
  return 1 - Math.pow(1 - k, 4);
}

/** Rows past the line at the very end, easing back, like a real reel settling. */
function nudge(k: number): number {
  const u = (k - 0.84) / 0.16;
  return u <= 0 || u >= 1 ? 0 : 0.32 * Math.sin(Math.PI * u) * (1 - u * 0.3);
}

/** The pool in a shuffled loop, with the pick on the second-to-last row and different games beside it. */
function reelRows(pool: MinigameDef[], pick: MinigameDef): MinigameDef[] {
  const order = [...pool];
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  const count = Math.max(MIN_ROWS, order.length * 2 + 2);
  const rows: MinigameDef[] = [];
  for (let i = 0; i < count; i++) rows.push(order[i % order.length]);
  const at = count - 2;
  rows[at] = pick;
  if (order.length > 1) {
    const others = order.filter((m) => m !== pick);
    for (const i of [at - 1, at + 1]) if (rows[i] === pick) rows[i] = others[i % others.length];
  }
  return rows;
}

function rowHtml(m: MinigameDef): string {
  let h = 0;
  for (const ch of m.id) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return `<div class="mgr-row"><i style="--c:${DOT_COLORS[h % DOT_COLORS.length]}"></i>${m.name}</div>`;
}
