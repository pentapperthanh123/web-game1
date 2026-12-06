// Shared offline synth kit for the drink-bar audio renderers (stings, in-house dance tracks).
// Deterministic (seeded noise) so re-rendering gives identical files. Export: mono 44.1 kHz mp3 at -14 LUFS.
import { execFileSync, spawnSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const SAMPLE_RATE = 44100;
const MP3_BITRATE = '128k';
const TWO_PI = Math.PI * 2;
const TARGET_LUFS = -14;

/** Note frequencies (Hz). */
const N = {
  C3: 130.81, G3: 196.0, C4: 261.63, E4: 329.63, G4: 392.0, A4: 440.0, B4: 493.88,
  C5: 523.25, D5: 587.33, E5: 659.25, G5: 783.99, A5: 880.0, B5: 987.77,
  C6: 1046.5, D6: 1174.66, E6: 1318.51, G6: 1567.98, C7: 2093.0,
  F3: 174.61, F4: 349.23, F5: 698.46, A3: 220.0, D4: 293.66, Bb3: 233.08, Bb4: 466.16,
};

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

function createTrack(durationSec) {
  return new Float32Array(Math.ceil(durationSec * SAMPLE_RATE));
}

/** Exponential-decay envelope with a short linear attack. */
function env(t, attack, decay) {
  if (t < 0) return 0;
  if (t < attack) return t / attack;
  return Math.exp(-(t - attack) / decay);
}

/** Bell / mallet: sine partials with inharmonic overtones. */
function bell(track, start, freq, gain, decay = 0.9) {
  const len = Math.min(track.length, Math.ceil((start + decay * 6) * SAMPLE_RATE));
  const partials = [[1, 1], [2.0, 0.45], [3.01, 0.22], [4.2, 0.12]];
  for (let i = Math.floor(start * SAMPLE_RATE); i < len; i += 1) {
    const t = i / SAMPLE_RATE - start;
    let v = 0;
    for (const [ratio, amp] of partials) v += Math.sin(TWO_PI * freq * ratio * t) * amp * Math.exp(-t / (decay / ratio));
    track[i] += v * gain * Math.min(1, t / 0.004);
  }
}

/** Brass-like tone: band-limited saw (6 harmonics) with a swelling then decaying envelope and slight vibrato. */
function brass(track, start, freq, gain, holdSec, releaseSec = 0.35) {
  const end = start + holdSec + releaseSec;
  const len = Math.min(track.length, Math.ceil(end * SAMPLE_RATE));
  for (let i = Math.floor(start * SAMPLE_RATE); i < len; i += 1) {
    const t = i / SAMPLE_RATE - start;
    const vib = 1 + Math.sin(TWO_PI * 5.2 * t) * 0.004 * Math.min(1, t / 0.3);
    let v = 0;
    for (let h = 1; h <= 6; h += 1) v += Math.sin(TWO_PI * freq * h * vib * t) / h;
    const a = Math.min(1, t / 0.04);
    const r = t > holdSec ? Math.max(0, 1 - (t - holdSec) / releaseSec) : 1;
    track[i] += v * gain * a * r * (0.75 + 0.25 * Math.exp(-t / 0.15));
  }
}

/** Soft pad: detuned sines with slow attack. */
function pad(track, start, freqs, gain, holdSec, releaseSec = 1.2) {
  const len = Math.min(track.length, Math.ceil((start + holdSec + releaseSec) * SAMPLE_RATE));
  for (let i = Math.floor(start * SAMPLE_RATE); i < len; i += 1) {
    const t = i / SAMPLE_RATE - start;
    const a = Math.min(1, t / 0.25);
    const r = t > holdSec ? Math.max(0, 1 - (t - holdSec) / releaseSec) : 1;
    let v = 0;
    for (const f of freqs) v += Math.sin(TWO_PI * f * t) + Math.sin(TWO_PI * f * 1.004 * t) * 0.6;
    track[i] += (v / freqs.length) * gain * a * r;
  }
}

/** Sub boom: pitch-dropping sine (kick / impact). */
function boom(track, start, gain, decay = 0.45, fromHz = 120, toHz = 42) {
  const len = Math.min(track.length, Math.ceil((start + decay * 6) * SAMPLE_RATE));
  let phase = 0;
  for (let i = Math.floor(start * SAMPLE_RATE); i < len; i += 1) {
    const t = i / SAMPLE_RATE - start;
    const f = toHz + (fromHz - toHz) * Math.exp(-t / 0.06);
    phase += (TWO_PI * f) / SAMPLE_RATE;
    track[i] += Math.sin(phase) * gain * env(t, 0.002, decay);
  }
}

/** Noise hit, one-pole high-passed: cymbal (long decay) or snare / clap (short). */
function noiseHit(track, start, gain, decay, seed, brightness = 0.85) {
  const noise = createNoise(seed);
  const len = Math.min(track.length, Math.ceil((start + decay * 6) * SAMPLE_RATE));
  let prev = 0;
  for (let i = Math.floor(start * SAMPLE_RATE); i < len; i += 1) {
    const t = i / SAMPLE_RATE - start;
    const x = noise();
    const hp = x - prev * brightness;
    prev = x;
    track[i] += hp * gain * env(t, 0.002, decay);
  }
}

/** Rising white-noise sweep that ends exactly at `end` (builds tension into the hit). */
function riser(track, start, end, gain, seed) {
  const noise = createNoise(seed);
  let lp = 0;
  for (let i = Math.floor(start * SAMPLE_RATE); i < Math.min(track.length, Math.floor(end * SAMPLE_RATE)); i += 1) {
    const u = (i / SAMPLE_RATE - start) / (end - start);
    const cutoff = 300 + 9000 * u * u;
    const k = 1 - Math.exp((-TWO_PI * cutoff) / SAMPLE_RATE);
    lp += (noise() - lp) * k;
    track[i] += lp * gain * u * u;
  }
}

/** Timpani-like roll: fast repeated low booms swelling up to `end`. */
function timpaniRoll(track, start, end, gain, freq = 98) {
  for (let t = start; t < end; t += 0.055) {
    const u = (t - start) / (end - start);
    boom(track, t, gain * (0.25 + 0.75 * u), 0.12, freq * 1.3, freq);
  }
}

/** Shimmer: a run of soft bells over a scale, used for glittery tails. */
function shimmer(track, start, notes, step, gain, decay = 0.6) {
  notes.forEach((f, idx) => bell(track, start + idx * step, f, gain, decay));
}

/** Gentle fade at the very end so a sting never clicks off. */
function applyTailFade(track, fadeSec = 0.25) {
  const fadeLen = Math.floor(fadeSec * SAMPLE_RATE);
  for (let i = 0; i < fadeLen; i += 1) track[track.length - 1 - i] *= i / fadeLen;
}

function writeWav(filePath, track) {
  let peak = 0;
  for (const v of track) peak = Math.max(peak, Math.abs(v));
  const scale = peak > 0 ? 0.89 / peak : 1;
  const data = Buffer.alloc(track.length * 2);
  for (let i = 0; i < track.length; i += 1) data.writeInt16LE(Math.round(Math.max(-1, Math.min(1, track[i] * scale)) * 32767), i * 2);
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

/**
 * Two-pass loudnorm: measure first, then normalize with one static gain (linear=true). Single-pass loudnorm
 * rides the gain like a compressor and would flatten the build-up against the hit.
 */
function measureLoudnormArgs(wavPath) {
  const base = `I=${TARGET_LUFS}:TP=-1.5:LRA=20`;
  const result = spawnSync('ffmpeg', ['-hide_banner', '-i', wavPath, '-af', `loudnorm=${base}:print_format=json`, '-f', 'null', '-'], {
    encoding: 'utf8',
  });
  const jsonText = result.stderr.slice(result.stderr.lastIndexOf('{'));
  const json = JSON.parse(jsonText.slice(0, jsonText.indexOf('}') + 1));
  return `${base}:measured_I=${json.input_i}:measured_TP=${json.input_tp}:measured_LRA=${json.input_lra}:measured_thresh=${json.input_thresh}:offset=${json.target_offset}:linear=true`;
}

/** Writes `track` as `<outputDir>/<fileName>` (mp3, loudness-normalized), using `workDir` for the temp wav. */
function exportMp3(track, outputDir, fileName, workDir) {
  const wavPath = path.join(workDir, `${fileName}.wav`);
  writeWav(wavPath, track);
  execFileSync('ffmpeg', [
    '-y', '-loglevel', 'error', '-i', wavPath,
    '-af', `loudnorm=${measureLoudnormArgs(wavPath)}`,
    '-ar', String(SAMPLE_RATE), '-ac', '1', '-b:a', MP3_BITRATE, path.join(outputDir, fileName),
  ]);
}

/** Plucked tone (bass / pizzicato): harmonics that die out faster the higher they are. */
function pluck(track, start, freq, gain, decay = 0.25, harmonics = 5) {
  const len = Math.min(track.length, Math.ceil((start + decay * 6) * SAMPLE_RATE));
  for (let i = Math.floor(start * SAMPLE_RATE); i < len; i += 1) {
    const t = i / SAMPLE_RATE - start;
    let v = 0;
    for (let h = 1; h <= harmonics; h += 1) v += (Math.sin(TWO_PI * freq * h * t) / h) * Math.exp(-t / (decay / h));
    track[i] += v * gain * Math.min(1, t / 0.003);
  }
}

/** Short pitch-sweeping sine blip ("pew", "bwip", "pop"). */
function blip(track, start, fromHz, toHz, gain, durSec) {
  const len = Math.min(track.length, Math.ceil((start + durSec) * SAMPLE_RATE));
  let phase = 0;
  for (let i = Math.floor(start * SAMPLE_RATE); i < len; i += 1) {
    const u = (i / SAMPLE_RATE - start) / durSec;
    phase += (TWO_PI * (fromHz * Math.pow(toHz / fromHz, u))) / SAMPLE_RATE;
    track[i] += Math.sin(phase) * gain * Math.min(1, u * 40) * (1 - u);
  }
}

export const DRINK_BAR_AUDIO_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../shared/audio');

export {
  SAMPLE_RATE, N, createNoise, createTrack, env, bell, brass, pad, boom, noiseHit, riser, timpaniRoll, shimmer,
  pluck, blip, applyTailFade, exportMp3,
};
