// Sanity checks over the whole soundtrack: every song arranges, no melody clashes,
// and Boogie Stomp keeps a kick on every beat from step 0.
import { createServer } from 'vite';
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const server = await createServer({ server: { port: 5196, hmr: false, watch: null }, logLevel: 'error' });
await server.listen();
const browser = await chromium.launch();
const page = await browser.newPage();
let failed = false;
page.on('pageerror', (e) => { console.error('page error:', e.message); failed = true; });
page.on('console', (m) => { if (m.text().startsWith('clash:')) { console.error(m.text()); failed = true; } });
await page.goto('http://localhost:5196/tools/music/index.html');
await page.waitForFunction(() => typeof window.songJson === 'function', null, { timeout: 60000 });
const names = await page.evaluate(() => window.songNames());
console.log(names.length, 'songs');
const stomp = await page.evaluate(() => window.songJson('Boogie Stomp'));
const kick = stomp.tracks.find((t) => t.instrument === 'kick').pattern.split(/\s+/);
const beatsOk = stomp.bpm === 120 && stomp.stepsPerBeat === 4 && (stomp.loopStart ?? 0) === 0 && kick.every((tok, i) => i % 4 !== 0 || tok.startsWith('x'));
console.log('Boogie Stomp beat sync:', beatsOk ? 'ok' : 'BROKEN');
if (!beatsOk) failed = true;
await browser.close();
await server.close();
process.exit(failed ? 1 : 0);
