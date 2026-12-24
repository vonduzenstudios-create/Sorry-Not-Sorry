// Loudness of each track of one song on its own: node tools/music/stems.mjs "Song Name" [seconds]
import { createServer } from 'vite';
import { createRequire } from 'node:module';
import { decode, loudness } from './lib.mjs';
const { chromium } = createRequire(import.meta.url)('playwright');
const [name, secondsArg = '20'] = process.argv.slice(2);
const server = await createServer({ server: { port: 5198, hmr: false, watch: null }, logLevel: 'error' });
await server.listen();
const browser = await chromium.launch();
const page = await browser.newPage();
page.on('pageerror', (e) => console.error('page error:', e.message));
page.on('console', (m) => m.text().startsWith('render') && console.error(m.text()));
await page.goto('http://localhost:5198/tools/music/index.html');
await page.waitForFunction(() => typeof window.renderSong === 'function');
const tracks = await page.evaluate((n) => window.trackList(n), name);
for (let i = 0; i < tracks.length; i++) {
  const r = await page.evaluate(([n, s, i]) => window.renderSong(n, s, i), [name, Number(secondsArg), i]);
  const { db, peak } = loudness([decode(r.left), decode(r.right)]);
  console.log(String(i).padStart(2), tracks[i].padEnd(12), db.toFixed(1).padStart(7), peak.toFixed(2));
}
await browser.close();
await server.close();
