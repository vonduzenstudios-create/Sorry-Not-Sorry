// Renders soundtrack previews to WAV (and MP3 if ffmpeg is installed) and
// prints loudness stats per song.
//   node tools/music/preview.mjs [outDir] [seconds] [name filter...]
import { createServer } from 'vite';
import { createRequire } from 'node:module';
import { decode, loudness } from './lib.mjs';
const { chromium } = createRequire(import.meta.url)('playwright');
import { mkdirSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';

const [outDir = '/tmp/music', secondsArg = '40', ...filters] = process.argv.slice(2);
const seconds = Number(secondsArg);
mkdirSync(outDir, { recursive: true });

const server = await createServer({ server: { port: 5199, hmr: false, watch: null }, logLevel: 'error' });
await server.listen();
const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage();
page.on('pageerror', (e) => console.error('page error:', e.message));
page.on('console', (m) => ['error', 'warning'].includes(m.type()) && console.error(m.text()));
await page.goto('http://localhost:5199/tools/music/index.html');
await page.waitForFunction(() => typeof window.renderSong === 'function');
const names = (await page.evaluate(() => window.songNames())).filter((n) => !filters.length || filters.some((f) => n.toLowerCase().includes(f.toLowerCase())));

function wav(left, right, sr) {
  const n = left.length;
  const buf = Buffer.alloc(44 + n * 4);
  buf.write('RIFF', 0); buf.writeUInt32LE(36 + n * 4, 4); buf.write('WAVE', 8); buf.write('fmt ', 12);
  buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(2, 22); buf.writeUInt32LE(sr, 24);
  buf.writeUInt32LE(sr * 4, 28); buf.writeUInt16LE(4, 32); buf.writeUInt16LE(16, 34); buf.write('data', 36); buf.writeUInt32LE(n * 4, 40);
  for (let i = 0; i < n; i++) { buf.writeInt16LE(left[i], 44 + i * 4); buf.writeInt16LE(right[i], 46 + i * 4); }
  return buf;
}

console.log('song'.padEnd(24), 'loud dB', 'peak');
for (const name of names) {
  const solo = process.env.SOLO === undefined ? undefined : Number(process.env.SOLO);
  const r = await page.evaluate(([n, s, so]) => window.renderSong(n, s, so ?? undefined), [name, seconds, solo ?? null]);
  if (!r) continue;
  const left = decode(r.left), right = decode(r.right);
  const { db, peak } = loudness([left, right]);
  console.log(name.padEnd(24), db.toFixed(1).padStart(8), peak.toFixed(2));
  const file = join(outDir, name.replace(/[^a-z0-9]+/gi, '-').toLowerCase());
  writeFileSync(file + '.wav', wav(left, right, r.sampleRate));
  try { execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', file + '.wav', '-b:a', '160k', file + '.mp3']); } catch {}
}
await browser.close();
await server.close();
