// Re-measures every instrument and rewrites the MUSIC_TRIM table in src/audio/synth.ts.
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
const out = execFileSync('node', ['tools/music/calibrate.mjs'], { encoding: 'utf8' });
const levels = JSON.parse(out.trim().split('\n').pop());
const kit = ['kick', 'snare', 'hat', 'openhat', 'clap', 'crash', 'ride', 'shaker', 'tambourine', 'rim', 'cowbell', 'woodblock', 'brush', 'sleigh'];
const line = (k) => `  ${k}: ${Math.pow(10, (-8 - levels[k]) / 20).toFixed(2)},`;
const melodic = Object.keys(levels).filter((k) => !kit.includes(k));
const table = `export const MUSIC_TRIM: Partial<Record<Instrument, number>> = {\n${melodic.map(line).join('\n')}\n  // Drum kit.\n${kit.map(line).join('\n')}\n};`;
const path = 'src/audio/synth.ts';
const src = readFileSync(path, 'utf8');
const start = src.indexOf('export const MUSIC_TRIM');
const end = src.indexOf('\n};', start) + 3;
writeFileSync(path, src.slice(0, start) + table + src.slice(end));
console.log('updated', Object.keys(levels).length, 'trims');
