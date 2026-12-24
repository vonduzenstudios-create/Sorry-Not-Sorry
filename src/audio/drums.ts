/**
 * Drum kit, synthesized once into AudioBuffers when audio unlocks. Rendering
 * the hits up front (rather than wiring oscillators per hit) gives fuller,
 * more detailed drums for almost no cost while the game runs.
 */
export type DrumName =
  | 'kick'
  | 'snare'
  | 'hat'
  | 'openhat'
  | 'clap'
  | 'crash'
  | 'ride'
  | 'shaker'
  | 'tambourine'
  | 'rim'
  | 'cowbell'
  | 'woodblock'
  | 'brush'
  | 'sleigh';

export type DrumKit = Record<DrumName, AudioBuffer>;

type Render = (t: number, i: number, sr: number) => number;

/** A deterministic noise source, so the kit sounds the same every session. */
function rng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return (s / 4294967296) * 2 - 1;
  };
}

/** RBJ biquad running over a Float32Array in place. */
function biquad(data: Float32Array, sr: number, type: 'lp' | 'hp' | 'bp', freq: number, q = 0.707): void {
  const w = (2 * Math.PI * freq) / sr;
  const cos = Math.cos(w);
  const alpha = Math.sin(w) / (2 * q);
  let b0: number, b1: number, b2: number;
  if (type === 'lp') {
    b0 = (1 - cos) / 2;
    b1 = 1 - cos;
    b2 = (1 - cos) / 2;
  } else if (type === 'hp') {
    b0 = (1 + cos) / 2;
    b1 = -(1 + cos);
    b2 = (1 + cos) / 2;
  } else {
    b0 = alpha;
    b1 = 0;
    b2 = -alpha;
  }
  const a0 = 1 + alpha;
  const a1 = -2 * cos;
  const a2 = 1 - alpha;
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = 0; i < data.length; i++) {
    const x = data[i];
    const y = (b0 * x + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2) / a0;
    x2 = x1;
    x1 = x;
    y2 = y1;
    y1 = y;
    data[i] = y;
  }
}

function render(ctx: BaseAudioContext, seconds: number, fn: Render, post?: (d: Float32Array, sr: number) => void): AudioBuffer {
  const sr = ctx.sampleRate;
  const len = Math.ceil(seconds * sr);
  const buf = ctx.createBuffer(1, len, sr);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = fn(i / sr, i, sr);
  post?.(d, sr);
  // Normalise to a common peak so volumes in songs mean the same thing.
  let peak = 0;
  for (let i = 0; i < len; i++) peak = Math.max(peak, Math.abs(d[i]));
  if (peak > 0) for (let i = 0; i < len; i++) d[i] *= 0.9 / peak;
  // Short fade at the end so nothing clicks.
  const fade = Math.min(len, Math.floor(sr * 0.005));
  for (let i = 0; i < fade; i++) d[len - 1 - i] *= i / fade;
  return buf;
}

/** Six detuned squares at inharmonic ratios: the classic metallic cymbal source. */
function metal(t: number, base: number): number {
  const ratios = [1, 1.4471, 1.6170, 1.9265, 2.5028, 2.6637];
  let s = 0;
  for (const r of ratios) s += Math.sin(2 * Math.PI * base * r * t) > 0 ? 1 : -1;
  return s / ratios.length;
}

export function buildDrumKit(ctx: BaseAudioContext): DrumKit {
  const n1 = rng(11), n2 = rng(23), n3 = rng(37), n4 = rng(41), n5 = rng(53), n6 = rng(67), n7 = rng(79), n8 = rng(97), n9 = rng(101);
  const env = (t: number, decay: number) => Math.exp(-t / decay);

  const kick = render(ctx, 0.5, (t) => {
    // Pitch falls fast from a punchy attack into a round sub.
    const phase = 2 * Math.PI * (48 * t + (130 * 0.035) * (1 - Math.exp(-t / 0.035)));
    const body = Math.sin(phase) * env(t, 0.22);
    const click = (t < 0.004 ? 1 - t / 0.004 : 0) * 0.5;
    return Math.tanh(1.8 * (body + click));
  });

  const snare = render(
    ctx,
    0.35,
    (t) => {
      const tone = (Math.sin(2 * Math.PI * 185 * t) * 0.6 + Math.sin(2 * Math.PI * 330 * t) * 0.35) * env(t, 0.06);
      const rattle = n1() * env(t, 0.13) * 0.85;
      return tone + rattle;
    },
    (d, sr) => biquad(d, sr, 'hp', 140),
  );

  const clap = render(
    ctx,
    0.4,
    (t) => {
      const bursts = [0, 0.011, 0.022, 0.031];
      let a = 0;
      for (const b of bursts) if (t >= b) a = Math.max(a, Math.exp(-(t - b) / 0.007));
      a = Math.max(a, t > 0.031 ? 0.6 * Math.exp(-(t - 0.031) / 0.12) : 0);
      return n2() * a;
    },
    (d, sr) => {
      biquad(d, sr, 'bp', 1300, 1.1);
      biquad(d, sr, 'hp', 500);
    },
  );

  const hatSrc = (decay: number, seed: () => number) => (t: number) => (metal(t, 410) * 0.75 + seed() * 0.35) * env(t, decay);
  const hatPost = (d: Float32Array, sr: number) => {
    biquad(d, sr, 'bp', 10000, 0.8);
    biquad(d, sr, 'hp', 7000);
  };
  const hat = render(ctx, 0.12, hatSrc(0.022, n3), hatPost);
  const openhat = render(ctx, 0.6, hatSrc(0.16, n4), hatPost);

  const crash = render(
    ctx,
    2.2,
    (t) => (metal(t, 320) * 0.4 + n5() * 0.8) * (t < 0.003 ? t / 0.003 : env(t, 0.55)),
    (d, sr) => {
      biquad(d, sr, 'hp', 3500);
      biquad(d, sr, 'lp', 13000);
    },
  );

  const ride = render(
    ctx,
    1.0,
    (t) => {
      const bell = (Math.sin(2 * Math.PI * 3150 * t) + 0.6 * Math.sin(2 * Math.PI * 4720 * t)) * 0.18 * env(t, 0.3);
      return (metal(t, 520) * 0.5 + n6() * 0.25) * env(t, 0.32) + bell;
    },
    (d, sr) => biquad(d, sr, 'hp', 2500),
  );

  const shaker = render(
    ctx,
    0.12,
    (t) => n7() * (t < 0.018 ? t / 0.018 : env(t - 0.018, 0.03)),
    (d, sr) => biquad(d, sr, 'hp', 6000),
  );

  const tambourine = render(
    ctx,
    0.3,
    (t) => {
      let a = 0;
      for (const b of [0, 0.008, 0.017]) if (t >= b) a = Math.max(a, env(t - b, 0.07));
      return (metal(t, 1210) * 0.6 + n8() * 0.5) * a;
    },
    (d, sr) => biquad(d, sr, 'hp', 5500),
  );

  const sleigh = render(
    ctx,
    0.35,
    (t) => {
      let a = 0;
      for (const b of [0, 0.02, 0.045, 0.06]) if (t >= b) a = Math.max(a, env(t - b, 0.05));
      return (Math.sin(2 * Math.PI * 5200 * t) * 0.4 + Math.sin(2 * Math.PI * 6900 * t) * 0.3 + n9() * 0.45) * a;
    },
    (d, sr) => biquad(d, sr, 'hp', 4000),
  );

  const rim = render(ctx, 0.06, (t) => (Math.sin(2 * Math.PI * 1720 * t) * 0.7 + Math.sin(2 * Math.PI * 510 * t) * 0.5) * env(t, 0.009));

  const cowbell = render(
    ctx,
    0.45,
    (t) => {
      const sq = (f: number) => (Math.sin(2 * Math.PI * f * t) > 0 ? 1 : -1);
      return (sq(562) + sq(845)) * 0.5 * (t < 0.02 ? env(t, 0.02) * 0.4 + 0.6 : 0.6 * env(t - 0.02, 0.13));
    },
    (d, sr) => biquad(d, sr, 'bp', 2600, 1.6),
  );

  const woodblock = render(ctx, 0.12, (t) => (Math.sin(2 * Math.PI * 1050 * t) + 0.4 * Math.sin(2 * Math.PI * 2440 * t)) * env(t, 0.025));

  const brush = render(
    ctx,
    0.3,
    (t) => n1() * (t < 0.03 ? t / 0.03 : env(t - 0.03, 0.08)),
    (d, sr) => biquad(d, sr, 'bp', 3200, 0.6),
  );

  return { kick, snare, hat, openhat, clap, crash, ride, shaker, tambourine, rim, cowbell, woodblock, brush, sleigh };
}

/** Stereo hall impulse: decaying noise that gets darker as it fades. */
export function buildImpulse(ctx: BaseAudioContext, seconds: number, decay: number): AudioBuffer {
  const sr = ctx.sampleRate;
  const len = Math.ceil(seconds * sr);
  const buf = ctx.createBuffer(2, len, sr);
  for (let ch = 0; ch < 2; ch++) {
    const r = rng(1000 + ch * 77);
    const d = buf.getChannelData(ch);
    let lp = 0;
    const pre = Math.floor(sr * 0.012);
    for (let i = 0; i < len; i++) {
      const t = i / sr;
      // Low-pass that closes over time: bright early reflections, warm tail.
      const k = 0.85 * Math.exp(-t / (seconds * 0.45)) + 0.08;
      lp += k * (r() - lp);
      d[i] = i < pre ? 0 : lp * Math.pow(1 - i / len, decay) * (i < pre * 3 ? 1.4 : 1);
    }
  }
  return buf;
}
