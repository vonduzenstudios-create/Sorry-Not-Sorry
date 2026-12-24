
export function decode(b64) {
  const b = Buffer.from(b64, 'base64');
  return new Int16Array(b.buffer, b.byteOffset, b.length / 2);
}
/** RMS in dB after a 2-pole 100 Hz high-pass, a rough stand-in for loudness weighting. */
export function loudness(chs) {
  let sum = 0, n = 0, peak = 0;
  for (const ch of chs) {
    let lp1 = 0, lp2 = 0;
    const a = 1 - Math.exp(-2 * Math.PI * 100 / 44100);
    for (const x of ch) {
      const v = x / 32767;
      peak = Math.max(peak, Math.abs(v));
      lp1 += a * (v - lp1); lp2 += a * (lp1 - lp2);
      const hp = v - lp2;
      sum += hp * hp; n++;
    }
  }
  return { db: 20 * Math.log10(Math.sqrt(sum / n) + 1e-9), peak };
}
