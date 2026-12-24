/**
 * Offline renderer for the soundtrack preview tool (tools/music/preview.mjs).
 * Builds the real mixer on an OfflineAudioContext and runs the sequencer
 * against it, so the preview sounds exactly like the game.
 */
import { AudioEngine } from '../../src/audio/engine';
import { Sequencer, type Song } from '../../src/audio/sequencer';
import { SONGS } from './songs';
import { ARRANGE_WARNINGS } from '../../src/audio/compose/arrange';

declare global {
  interface Window {
    renderSong(name: string, seconds: number, solo?: number): Promise<{ left: string; right: string; sampleRate: number } | null>;
    songNames(): string[];
    trackList(name: string): string[];
  }
}

window.songNames = () => {
  for (const w of ARRANGE_WARNINGS) console.warn('clash:', w);
  return Object.keys(SONGS);
};
window.trackList = (name: string) => SONGS[name]?.tracks.map((t) => t.instrument) ?? [];

window.renderSong = async (name: string, seconds: number, solo?: number) => {
  let song: Song | undefined = SONGS[name];
  if (!song) return null;
  if (solo !== undefined) song = { ...song, tracks: [song.tracks[solo]] };
  const sampleRate = 44100;
  const ctx = new OfflineAudioContext(2, Math.ceil(seconds * sampleRate), sampleRate);
  const engine = new AudioEngine();
  engine.buildGraph(ctx as unknown as AudioContext);
  const seq = new Sequencer(engine);
  seq.play(song, 0.05);
  const t0 = performance.now();
  seq.scheduleUntil(seconds);
  console.warn(`schedule ms per second of music: ${((performance.now() - t0) / seconds).toFixed(2)}`);
  const r0 = performance.now();
  const buf = await ctx.startRendering();
  console.warn(`render realtime factor: ${(seconds / ((performance.now() - r0) / 1000)).toFixed(1)}x`);
  // Downsample transfer to 16-bit ints to keep the page->node hop small.
  const pack = (d: Float32Array) => {
    const i16 = new Int16Array(d.length);
    for (let i = 0; i < d.length; i++) i16[i] = Math.round(Math.max(-1, Math.min(1, d[i])) * 32767);
    let bin = '';
    const bytes = new Uint8Array(i16.buffer);
    for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    return btoa(bin);
  };
  return { left: pack(buf.getChannelData(0)), right: pack(buf.getChannelData(1)), sampleRate };
};

declare global {
  interface Window {
    calibrate(instruments: string[]): Promise<Record<string, number>>;
  }
}

/** Loudness (roughly K-weighted RMS, dB) of each instrument playing a phrase at volume 1. */
window.calibrate = async (instruments: string[]) => {
  const out: Record<string, number> = {};
  const low = new Set(['bass', 'synthbass', 'upright', 'sub', 'tuba']);
  for (const inst of instruments) {
    const sampleRate = 44100;
    const ctx = new OfflineAudioContext(1, sampleRate * 4, sampleRate);
    const engine = new AudioEngine();
    engine.buildGraph(ctx as unknown as AudioContext);
    // Measure the raw voice: straight into a K-ish weighting filter, no bus.
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 60;
    const shelf = ctx.createBiquadFilter();
    shelf.type = 'highshelf';
    shelf.frequency.value = 1500;
    shelf.gain.value = 4;
    hp.connect(shelf).connect(ctx.destination);
    const { playVoice, noteToFreq } = await import('../../src/audio/synth');
    const notes = low.has(inst) ? ['A2', 'D2', 'E2', 'A2'] : ['A4', 'D4', 'E5', 'A4'];
    for (let i = 0; i < 8; i++) playVoice(engine, hp, { instrument: inst as never, freq: noteToFreq(notes[i % 4]), time: 0.05 + i * 0.45, duration: 0.4, volume: 1 });
    const buf = await ctx.startRendering();
    const d = buf.getChannelData(0);
    let sum = 0;
    for (const x of d) sum += x * x;
    out[inst] = 20 * Math.log10(Math.sqrt(sum / d.length) + 1e-9);
  }
  return out;
};

declare global {
  interface Window {
    songJson(name: string): Song | undefined;
  }
}
window.songJson = (name: string) => SONGS[name];
