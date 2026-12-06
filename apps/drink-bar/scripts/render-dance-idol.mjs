// Renders the "Vũ Đạo Idol" (super_spin) dance track into shared/audio/dance-super_spin.mp3.
// Original composition, synthesized in-house (no license to track). Exactly one routine long: 48 beats at
// 160 BPM = 18.0 s, beat 1 at t = 0, so the catalog needs no start offset and loops the whole file.
// Two sections follow the two acts of the choreography (DANCE_CUES.IDOL):
//   A (counts 0-11, beats 0-23): bright J-pop idol, F-G-Em-Am, star-wink chimes, a "pew" on the point,
//      wotagei claps, a riser into the spin, a crash on the heart crown and a snare fill into B.
//   B (counts 12-23, beats 24-47): kawaii music box over pizzicato bass and a light bounce, a drum break on the
//      shy peekaboo (count 15), heart blips on the kiss / finger hearts, a C major sparkle finale.
// Usage: node apps/drink-bar/scripts/render-dance-idol.mjs   (needs ffmpeg on PATH)
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import {
  DRINK_BAR_AUDIO_DIR, applyTailFade, bell, blip, boom, brass, createTrack, exportMp3, noiseHit, pad, pluck, riser,
  shimmer,
} from './synthKit.mjs';

const BPM = 160;
const BEAT = 60 / BPM;
const TOTAL_BEATS = 48;
const SECTION_B_BEAT = 24;
const BEATS_PER_BAR = 4;

/** MIDI note -> Hz. */
const hz = (midi) => 440 * Math.pow(2, (midi - 69) / 12);
const at = (beat) => beat * BEAT;

/** Chords per bar: [bass root, voicing...] (MIDI). */
const CHORD = {
  F: [41, 53, 57, 60],
  G: [43, 55, 59, 62],
  Em: [40, 52, 55, 59],
  Am: [45, 57, 60, 64],
  C: [48, 60, 64, 67],
};
const SECTION_A_BARS = ['F', 'G', 'Em', 'Am', 'F', 'G'];
const SECTION_B_BARS = ['C', 'Am', 'F', 'G', 'F', 'C'];

/** Eighth-note melodies, one row per bar (0 = rest). */
const LEAD_A = [
  [72, 74, 76, 0, 77, 76, 74, 72],
  [74, 0, 71, 74, 79, 0, 77, 76],
  [76, 0, 79, 76, 83, 81, 79, 76],
  [81, 0, 79, 76, 72, 0, 76, 0],
  [77, 77, 76, 77, 81, 0, 79, 77],
  [79, 0, 0, 0, 83, 0, 86, 0],
];
const MUSIC_BOX_B = [
  [84, 0, 88, 91, 88, 0, 84, 0],
  [84, 0, 81, 84, 88, 0, 86, 0],
  [81, 0, 84, 0, 89, 88, 86, 84],
  [86, 0, 83, 86, 91, 0, 89, 0],
  [89, 88, 86, 84, 81, 0, 84, 86],
  [88, 0, 84, 0, 0, 0, 0, 0],
];

function renderSectionA(track) {
  SECTION_A_BARS.forEach((name, bar) => {
    const [root, ...voicing] = CHORD[name];
    for (let beatInBar = 0; beatInBar < BEATS_PER_BAR; beatInBar += 1) {
      const b = bar * BEATS_PER_BAR + beatInBar;
      const isFillBeat = b >= 22;
      if (!isFillBeat) boom(track, at(b), 0.55, 0.18, 150, 48);
      if (beatInBar % 2 === 1 && !isFillBeat) {
        noiseHit(track, at(b), 0.2, 0.07, 100 + b, 0.5);
        noiseHit(track, at(b) + 0.012, 0.12, 0.06, 300 + b, 0.55);
      }
      noiseHit(track, at(b + 0.5), 0.07, 0.025, 500 + b, 0.95);
      noiseHit(track, at(b + 0.25), 0.025, 0.015, 700 + b, 0.97);
      noiseHit(track, at(b + 0.75), 0.025, 0.015, 900 + b, 0.97);
      // Driving octave bass on 8ths
      pluck(track, at(b), hz(root), 0.2, 0.13);
      pluck(track, at(b + 0.5), hz(root + 12), 0.14, 0.1);
      // Offbeat chord stabs one octave up
      voicing.forEach((note) => brass(track, at(b + 0.5), hz(note + 12), 0.018, 0.07, 0.06));
    }
    LEAD_A[bar].forEach((note, eighth) => {
      if (!note) return;
      const t = at(bar * BEATS_PER_BAR + eighth * 0.5);
      brass(track, t, hz(note), 0.045, BEAT * 0.38, 0.05);
      bell(track, t, hz(note + 12), 0.025, 0.25);
    });
  });

  // Count 0-1 star wink: sparkle chimes
  [0, 2].forEach((b) => shimmer(track, at(b), [hz(96), hz(100), hz(103)], 0.05, 0.07, 0.35));
  // Count 2 point: "pew"
  blip(track, at(4), 1800, 700, 0.12, 0.16);
  // Counts 4-6 wotagei: gang claps and a fan-call stab on every other beat
  for (let b = 8; b < 14; b += 1) noiseHit(track, at(b), 0.12, 0.05, 1100 + b, 0.45);
  [8, 10, 12].forEach((b) => [57, 64].forEach((note) => brass(track, at(b), hz(note), 0.04, 0.12, 0.08)));
  // Riser into the count 8 spin, swirl up on the spin
  riser(track, at(14), at(16), 0.22, 1301);
  shimmer(track, at(16), [72, 76, 79, 84, 88, 91].map(hz), BEAT / 3, 0.05, 0.3);
  // Count 10 heart crown: crash, boom and a held chord
  noiseHit(track, at(20), 0.16, 0.9, 1401, 0.92);
  boom(track, at(20), 0.6, 0.35, 120, 42);
  CHORD.G.slice(1).forEach((note) => brass(track, at(20), hz(note + 12), 0.03, BEAT * 1.6, 0.25));
  // Count 11: snare fill into section B
  for (let i = 0; i < 8; i += 1) noiseHit(track, at(22 + i * 0.25), 0.06 + i * 0.022, 0.06, 1500 + i, 0.55);
}

function renderSectionB(track) {
  const shyBreak = new Set([30, 31]);
  SECTION_B_BARS.forEach((name, barIdx) => {
    const bar = SECTION_B_BEAT / BEATS_PER_BAR + barIdx;
    const [root, ...voicing] = CHORD[name];
    const isFinalBar = barIdx === SECTION_B_BARS.length - 1;
    if (!isFinalBar) pad(track, at(bar * BEATS_PER_BAR), voicing.map(hz), 0.06, BEAT * 3.6, BEAT * 0.4);
    for (let beatInBar = 0; beatInBar < BEATS_PER_BAR; beatInBar += 1) {
      const b = bar * BEATS_PER_BAR + beatInBar;
      if (b >= 46) continue;
      if (!shyBreak.has(b)) {
        if (beatInBar % 2 === 0) boom(track, at(b), 0.42, 0.14, 140, 50);
        if (beatInBar === 3) boom(track, at(b + 0.5), 0.25, 0.1, 140, 50);
        if (beatInBar % 2 === 1) noiseHit(track, at(b), 0.13, 0.05, 2100 + b, 0.5);
        noiseHit(track, at(b + 0.5), 0.03, 0.02, 2300 + b, 0.98);
      }
      // Pizzicato bass: root / fifth
      pluck(track, at(b), hz(root + (beatInBar % 2 === 0 ? 0 : 7)), 0.17, 0.11);
    }
    MUSIC_BOX_B[barIdx].forEach((note, eighth) => {
      if (!note) return;
      bell(track, at(bar * BEATS_PER_BAR + eighth * 0.5), hz(note), 0.1, 0.45);
    });
  });

  // Count 12 bunny hop and count 18 side hop: "bwip" on each beat
  [24, 25, 36, 37].forEach((b) => blip(track, at(b), 420, 1250, 0.07, 0.09));
  // Count 15 shy peekaboo: drums drop out, a sparkle on the peek
  shimmer(track, at(31), [hz(96), hz(100)], 0.06, 0.06, 0.3);
  // Count 17 blown kiss: soft falling "mwah"
  blip(track, at(34), 1300, 620, 0.07, 0.22);
  // Count 21 finger hearts: a high pop on every beat
  [42, 43].forEach((b, i) => blip(track, at(b), 1700 + i * 300, 2300 + i * 300, 0.06, 0.06));
  // Count 23 finale: C major sparkle chord ringing to the end
  noiseHit(track, at(46), 0.1, 0.6, 2901, 0.93);
  boom(track, at(46), 0.45, 0.3, 120, 44);
  [60, 64, 67, 72, 76].forEach((note) => bell(track, at(46), hz(note + 12), 0.07, 0.7));
  pad(track, at(46), CHORD.C.slice(1).map(hz), 0.08, BEAT * 1.6, BEAT * 0.4);
  shimmer(track, at(46.5), [84, 88, 91, 96].map(hz), 0.07, 0.05, 0.4);
}

const track = createTrack(TOTAL_BEATS * BEAT);
renderSectionA(track);
renderSectionB(track);
applyTailFade(track, 0.1);

const workDir = mkdtempSync(path.join(tmpdir(), 'drink-bar-dance-idol-'));
try {
  exportMp3(track, DRINK_BAR_AUDIO_DIR, 'dance-super_spin.mp3', workDir);
  console.log(`dance-super_spin.mp3  ${TOTAL_BEATS} beats @ ${BPM} BPM = ${(TOTAL_BEATS * BEAT).toFixed(2)} s`);
} finally {
  rmSync(workDir, { recursive: true, force: true });
}
