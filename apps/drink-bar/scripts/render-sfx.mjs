// Renders the drink-bar character SFX (ready bell, yawn, startled cue) into small mp3 files
// in admin/public/audio, which the stage preloads once and replays from memory.
// Synthesized in-house (no third-party recordings, no license to track). To swap in a real recording,
// replace the mp3 with the same file name.
// Usage: node apps/drink-bar/scripts/render-sfx.mjs   (needs ffmpeg on PATH)
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const SAMPLE_RATE = 44100;
const OUTPUT_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../admin/public/audio');
const MP3_BITRATE = '96k';
const TWO_PI = Math.PI * 2;

/** Deterministic noise so re-rendering gives identical files. */
function createNoise(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return (((t ^ (t >>> 14)) >>> 0) / 4294967296) * 2 - 1;
  };
}

/** RBJ biquad with retunable coefficients (band-pass = 0 dB peak, low-pass). */
function createBiquad() {
  let b0 = 0, b1 = 0, b2 = 0, a1 = 0, a2 = 0;
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  return {
    setBandPass(freq, q) {
      const w0 = (TWO_PI * Math.min(freq, SAMPLE_RATE * 0.45)) / SAMPLE_RATE;
      const alpha = Math.sin(w0) / (2 * q);
      const a0 = 1 + alpha;
      b0 = alpha / a0; b1 = 0; b2 = -alpha / a0;
      a1 = (-2 * Math.cos(w0)) / a0; a2 = (1 - alpha) / a0;
    },
    setLowPass(freq, q = 0.707) {
      const w0 = (TWO_PI * Math.min(freq, SAMPLE_RATE * 0.45)) / SAMPLE_RATE;
      const alpha = Math.sin(w0) / (2 * q);
      const cosW = Math.cos(w0);
      const a0 = 1 + alpha;
      b0 = (1 - cosW) / 2 / a0; b1 = (1 - cosW) / a0; b2 = b0;
      a1 = (-2 * cosW) / a0; a2 = (1 - alpha) / a0;
    },
    process(x) {
      const y = b0 * x + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2;
      x2 = x1; x1 = x; y2 = y1; y1 = y;
      return y;
    },
  };
}

const clamp01 = (v) => Math.max(0, Math.min(1, v));
const lerp = (a, b, t) => a + (b - a) * t;
/** Piecewise-linear curve over [time, value] points. */
function curve(points, t) {
  if (t <= points[0][0]) return points[0][1];
  for (let i = 1; i < points.length; i += 1) {
    const [t1, v1] = points[i];
    const [t0, v0] = points[i - 1];
    if (t <= t1) return lerp(v0, v1, (t - t0) / (t1 - t0));
  }
  return points[points.length - 1][1];
}
const smoothBump = (u) => (u <= 0 || u >= 1 ? 0 : Math.sin(Math.PI * u));

function normalize(samples, peak) {
  let max = 0;
  for (const s of samples) max = Math.max(max, Math.abs(s));
  const gain = max > 0 ? peak / max : 0;
  for (let i = 0; i < samples.length; i += 1) samples[i] *= gain;
  // 8 ms fade-in/out so file edges never click
  const fade = Math.floor(SAMPLE_RATE * 0.008);
  for (let i = 0; i < fade; i += 1) {
    samples[i] *= i / fade;
    samples[samples.length - 1 - i] *= i / fade;
  }
  return samples;
}

/** Glottal-like voice source: band-limited harmonic sum with a natural spectral tilt. */
function createVoiceSource() {
  let phase = 0;
  return (f0) => {
    phase = (phase + f0 / SAMPLE_RATE) % 1;
    const harmonics = Math.min(40, Math.floor(5200 / f0));
    let sum = 0;
    for (let n = 1; n <= harmonics; n += 1) sum += Math.sin(TWO_PI * n * phase) / Math.pow(n, 1.15);
    return sum * 0.35;
  };
}

/** Three parallel formant band-passes (vowel colour), retuned every block. */
function createFormantBank() {
  const filters = [createBiquad(), createBiquad(), createBiquad()];
  return {
    tune(formants) {
      formants.forEach(([freq, bandwidth], i) => filters[i].setBandPass(freq, freq / bandwidth));
    },
    process(x, gains) {
      return filters[0].process(x) * gains[0] + filters[1].process(x) * gains[1] + filters[2].process(x) * gains[2];
    },
  };
}

const RETUNE_BLOCK = 32;

/** "Ting ting" — two strikes of a small service bell (inharmonic partials + a slow beat for shimmer). */
function renderReadyBell() {
  const duration = 1.45;
  const out = new Float64Array(Math.floor(duration * SAMPLE_RATE));
  const noise = createNoise(11);
  const fundamental = 1975;
  const partials = [
    [1, 1, 0.95],
    [1.0042, 0.45, 0.9],
    [2.71, 0.22, 0.24],
    [5.15, 0.1, 0.1],
    [8.21, 0.05, 0.06],
  ];
  const strikes = [[0, 1], [0.17, 0.88]];
  for (const [startSec, strikeAmp] of strikes) {
    const start = Math.floor(startSec * SAMPLE_RATE);
    let prevNoise = 0;
    for (let i = start; i < out.length; i += 1) {
      const t = (i - start) / SAMPLE_RATE;
      const attack = clamp01(t / 0.0015);
      let v = 0;
      for (const [ratio, amp, decay] of partials) {
        v += Math.sin(TWO_PI * fundamental * ratio * t) * amp * Math.exp(-t / decay);
      }
      // Hammer click: differentiated noise, a few ms long
      const n = noise();
      const click = t < 0.006 ? (n - prevNoise) * 0.22 * (1 - t / 0.006) : 0;
      prevNoise = n;
      out[i] += (v * attack + click) * strikeAmp;
    }
  }
  return normalize(out, 0.8);
}

/** Cute sleepy yawn: breathy "h-aaah" rising, gliding down through "aw", closing on a soft "mm". */
function renderYawn() {
  const duration = 1.95;
  const out = new Float64Array(Math.floor(duration * SAMPLE_RATE));
  const noise = createNoise(37);
  const voice = createVoiceSource();
  const formants = createFormantBank();
  const breath = createBiquad();
  const hum = createBiquad();
  hum.setLowPass(420);
  const pitch = [[0.22, 300], [0.55, 365], [0.95, 320], [1.5, 215], [1.9, 175]];
  const voicedAmp = [[0.22, 0], [0.42, 0.85], [0.95, 1], [1.3, 0.7], [1.52, 0.18], [1.62, 0]];
  const breathAmp = [[0, 0], [0.18, 0.3], [0.32, 0.12], [0.5, 0.05], [1.55, 0.03], [1.95, 0]];
  const softener = createBiquad();
  softener.setLowPass(3400);
  const humAmp = [[1.4, 0], [1.55, 0.5], [1.8, 0.28], [1.95, 0]];
  // Vowel morph a → aw → u (formant centre, bandwidth)
  const f1 = [[0.22, 850], [0.7, 780], [1.2, 560], [1.6, 330]];
  const f2 = [[0.22, 1300], [0.7, 1150], [1.2, 880], [1.6, 720]];
  const f3 = [[0.22, 2850], [1.6, 2500]];
  for (let i = 0; i < out.length; i += 1) {
    const t = i / SAMPLE_RATE;
    if (i % RETUNE_BLOCK === 0) {
      formants.tune([[curve(f1, t), 110], [curve(f2, t), 140], [curve(f3, t), 220]]);
      breath.setBandPass(curve(f1, t) + 300, 1.6);
    }
    const vibrato = 1 + 0.012 * Math.sin(TWO_PI * 5.5 * t);
    const f0 = curve(pitch, t) * vibrato;
    const source = voice(f0);
    const n = noise();
    const aspirated = source * 0.9 + n * 0.08;
    let v = formants.process(aspirated, [1, 0.55, 0.2]) * curve(voicedAmp, t);
    v += breath.process(n) * curve(breathAmp, t);
    v += hum.process(source) * curve(humAmp, t) * 0.6;
    out[i] = softener.process(v);
  }
  return normalize(out, 0.7);
}

/**
 * Startled "!" cue (anime style, no voice): a fast upward "fwip" slide, then a bright two-note "ti-ting"
 * accent with a soft air puff. Instrument-like on purpose: synthesized voices sound fake.
 */
function renderStartledCue() {
  const duration = 0.6;
  const out = new Float64Array(Math.floor(duration * SAMPLE_RATE));
  const noise = createNoise(53);
  const puff = createBiquad();
  puff.setBandPass(3200, 1.1);
  // 1. "Fwip": triangle-ish slide 520 → 1500 Hz over 85 ms
  let slidePhase = 0;
  const slideEnd = 0.085;
  // 2. "Ti-ting": two short bell pings a fourth apart
  const pings = [[0.075, 1568, 0.85], [0.135, 2093, 1]];
  for (let i = 0; i < out.length; i += 1) {
    const t = i / SAMPLE_RATE;
    let v = 0;
    if (t < slideEnd + 0.02) {
      const u = clamp01(t / slideEnd);
      const freq = 520 * Math.pow(1500 / 520, u * u);
      slidePhase = (slidePhase + freq / SAMPLE_RATE) % 1;
      const tri = 1 - 4 * Math.abs(slidePhase - 0.5);
      const env = clamp01(t / 0.006) * (t < slideEnd ? 1 : 1 - (t - slideEnd) / 0.02);
      v += tri * 0.42 * env;
    }
    for (const [start, freq, amp] of pings) {
      const pt = t - start;
      if (pt < 0) continue;
      const env = clamp01(pt / 0.002) * Math.exp(-pt / 0.09);
      v += (Math.sin(TWO_PI * freq * pt) + 0.3 * Math.sin(TWO_PI * freq * 2.76 * pt) * Math.exp(-pt / 0.03)) * amp * env * 0.55;
    }
    // Soft air puff under the slide ("startle" breath without a voice)
    v += puff.process(noise()) * 0.16 * smoothBump(t / 0.12);
    out[i] = v;
  }
  return normalize(out, 0.72);
}

function writeWav(filePath, samples) {
  const data = Buffer.alloc(samples.length * 2);
  samples.forEach((s, i) => data.writeInt16LE(Math.round(Math.max(-1, Math.min(1, s)) * 32767), i * 2));
  const header = Buffer.alloc(44);
  header.write('RIFF', 0);
  header.writeUInt32LE(36 + data.length, 4);
  header.write('WAVEfmt ', 8);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(1, 22);
  header.writeUInt32LE(SAMPLE_RATE, 24);
  header.writeUInt32LE(SAMPLE_RATE * 2, 28);
  header.writeUInt16LE(2, 32);
  header.writeUInt16LE(16, 34);
  header.write('data', 36);
  header.writeUInt32LE(data.length, 40);
  writeFileSync(filePath, Buffer.concat([header, data]));
}

const RENDERS = [
  ['sfx-ready-bell.mp3', renderReadyBell],
  ['sfx-yawn.mp3', renderYawn],
  ['sfx-startled.mp3', renderStartledCue],
];

const workDir = mkdtempSync(path.join(tmpdir(), 'drinkbar-sfx-'));
try {
  for (const [fileName, render] of RENDERS) {
    const wavPath = path.join(workDir, fileName.replace(/\.mp3$/, '.wav'));
    writeWav(wavPath, render());
    const outPath = path.join(OUTPUT_DIR, fileName);
    execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', '-i', wavPath, '-ac', '1', '-b:a', MP3_BITRATE, outPath]);
    console.log(`rendered ${outPath}`);
  }
} finally {
  rmSync(workDir, { recursive: true, force: true });
}
