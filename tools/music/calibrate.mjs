// Prints each instrument's loudness at volume 1, for the trim table in synth.ts.
import { createServer } from 'vite';
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const server = await createServer({ server: { port: 5197, hmr: false, watch: null }, logLevel: 'error' });
await server.listen();
const browser = await chromium.launch();
const page = await browser.newPage();
page.on('pageerror', (e) => console.error('page error:', e.message));
await page.goto('http://localhost:5197/tools/music/index.html');
await page.waitForFunction(() => typeof window.calibrate === 'function');
const src = (await import('node:fs')).readFileSync('src/audio/synth.ts', 'utf8');
const union = src.slice(src.indexOf('export type Instrument'), src.indexOf('| DrumName;'));
const names = [...union.matchAll(/\| '([a-z]+)'/g)].map((m) => m[1]).concat(['kick', 'snare', 'hat', 'openhat', 'clap', 'crash', 'ride', 'shaker', 'tambourine', 'rim', 'cowbell', 'woodblock', 'brush', 'sleigh']);
const r = await page.evaluate((n) => window.calibrate(n), names);
console.log(JSON.stringify(r));
await browser.close();
await server.close();
