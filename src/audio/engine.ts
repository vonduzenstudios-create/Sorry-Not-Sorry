import { buildDrumKit, buildImpulse, type DrumKit } from './drums';
import { Sequencer, type Song } from './sequencer';
import { playSfx, type SfxName } from './sfx';
import { noteToFreq, playVoice, type Instrument } from './synth';
import { SOUNDTRACK_OVERRIDES } from './songs/overrides';

/**
 * WebAudio front door. Everything audible is synthesized: there are no
 * sample files. The mix:
 *
 *   music tracks -> channel strip (pan, sends) -> duck -> music bus --+
 *   drum tracks  -> channel strip (pan, sends) ----------> music bus --+-> master EQ -> glue comp -> limiter
 *   sends        -> hall reverb / ping-pong echo -------> music bus --+
 *   sfx          ---------------------------------------------------- +
 *
 * "duck" dips the melodic tracks on each kick (sidechain pumping) when a song asks for it.
 */
export class AudioEngine {
  ctx: AudioContext | null = null;
  master!: GainNode;
  music!: GainNode;
  sfx!: GainNode;
  noise!: AudioBuffer;
  kit!: DrumKit;
  /** Melodic tracks feed this; it ducks under the kick. */
  duck!: GainNode;
  /** Drum tracks feed this; it never ducks. */
  drumBus!: GainNode;
  reverbIn!: GainNode;
  delayIn!: GainNode;
  private delayL!: DelayNode;
  private delayR!: DelayNode;
  private sequencer: Sequencer | null = null;
  private queuedSong: Song | null = null;

  /** Must run inside a user gesture the first time. Safe to call repeatedly. */
  unlock(): void {
    if (!this.ctx) {
      const ctx = new AudioContext({ latencyHint: 'interactive' });
      this.ctx = ctx;
      this.buildGraph(ctx);
      this.sequencer = new Sequencer(this);
      if (this.queuedSong) this.sequencer.play(this.queuedSong);
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume();
  }

  /** Builds the mixer on any context. Offline renders (preview tool) reuse this. */
  buildGraph(ctx: AudioContext): void {
    this.ctx = ctx;
    // Master: gentle smile EQ, glue compression, then a brick-wall-ish limiter.
    this.master = ctx.createGain();
    this.master.gain.value = 0.8;
    const low = ctx.createBiquadFilter();
    low.type = 'lowshelf';
    low.frequency.value = 110;
    low.gain.value = 2;
    const high = ctx.createBiquadFilter();
    high.type = 'highshelf';
    high.frequency.value = 9000;
    high.gain.value = 1.5;
    const glue = ctx.createDynamicsCompressor();
    glue.threshold.value = -16;
    glue.knee.value = 8;
    glue.ratio.value = 2.5;
    glue.attack.value = 0.02;
    glue.release.value = 0.25;
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -3;
    limiter.knee.value = 0;
    limiter.ratio.value = 20;
    limiter.attack.value = 0.002;
    limiter.release.value = 0.1;
    this.master.connect(low).connect(high).connect(glue).connect(limiter).connect(ctx.destination);

    this.music = ctx.createGain();
    this.music.gain.value = 0.55;
    this.music.connect(this.master);
    this.sfx = ctx.createGain();
    this.sfx.gain.value = 0.8;
    this.sfx.connect(this.master);

    this.duck = ctx.createGain();
    this.duck.connect(this.music);
    this.drumBus = ctx.createGain();
    this.drumBus.connect(this.music);

    // Hall reverb.
    this.reverbIn = ctx.createGain();
    const verb = ctx.createConvolver();
    verb.buffer = buildImpulse(ctx, 2.4, 3.2);
    const verbHp = ctx.createBiquadFilter();
    verbHp.type = 'highpass';
    verbHp.frequency.value = 220;
    const verbOut = ctx.createGain();
    verbOut.gain.value = 0.9;
    this.reverbIn.connect(verbHp).connect(verb).connect(verbOut).connect(this.music);

    // Ping-pong echo with a darkening feedback loop.
    this.delayIn = ctx.createGain();
    this.delayL = ctx.createDelay(2);
    this.delayR = ctx.createDelay(2);
    const fb = ctx.createGain();
    fb.gain.value = 0.38;
    const tone = ctx.createBiquadFilter();
    tone.type = 'lowpass';
    tone.frequency.value = 3200;
    const merge = ctx.createChannelMerger(2);
    const delayOut = ctx.createGain();
    delayOut.gain.value = 0.7;
    this.delayIn.connect(tone).connect(this.delayL);
    this.delayL.connect(this.delayR);
    this.delayR.connect(fb).connect(tone);
    this.delayL.connect(merge, 0, 0);
    this.delayR.connect(merge, 0, 1);
    merge.connect(delayOut).connect(this.music);
    this.setTempo(120);

    this.noise = whiteNoise(ctx);
    this.kit = buildDrumKit(ctx);
  }

  /** Echo time follows the song: a dotted eighth. */
  setTempo(bpm: number): void {
    if (!this.ctx) return;
    const d = Math.min(1.5, (60 / bpm) * 0.75);
    this.delayL.delayTime.setValueAtTime(d, this.ctx.currentTime);
    this.delayR.delayTime.setValueAtTime(d, this.ctx.currentTime);
  }

  get ready(): boolean {
    return this.ctx !== null && this.ctx.state === 'running';
  }

  play(name: SfxName): void {
    if (this.ready) playSfx(this, name);
  }

  /** One synth note on the SFX bus, for games that play tunes (call-and-response, rhythm). */
  note(instrument: Instrument, note: string, duration = 0.15, volume = 0.3): void {
    if (this.ready) playVoice(this, this.sfx, { instrument, freq: noteToFreq(note), time: this.ctx!.currentTime, duration, volume });
  }

  /** Starts a song now, or as soon as audio is unlocked. */
  playSong(song: Song): void {
    // A few minigames still define their old theme inline; their new
    // arrangement lives in songs/overrides.ts under the same name.
    const s = SOUNDTRACK_OVERRIDES[song.name] ?? song;
    this.queuedSong = s;
    this.sequencer?.play(s);
  }

  stopSong(): void {
    this.queuedSong = null;
    this.sequencer?.stop();
  }

  setVolume(bus: 'master' | 'music' | 'sfx', value: number): void {
    if (this.ctx) this[bus].gain.value = value;
  }
}

function whiteNoise(ctx: BaseAudioContext): AudioBuffer {
  const buf = ctx.createBuffer(1, ctx.sampleRate * 1, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  return buf;
}
