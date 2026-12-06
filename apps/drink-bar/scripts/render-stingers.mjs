// Renders the gift reward stings (GIFT_REWARD_LADDER R4..R9) into shared/audio/stinger-<id>.mp3.
// Synthesized in-house (no third-party recordings, no license to track). Each sting builds up to one "hit"
// at a fixed time (hitSec below = GIFT_STINGERS hitMs) where the show banner pops; the file length is the
// sting length. Loudness is normalized to -14 LUFS so the stings sit level with the dance tracks.
// Usage: node apps/drink-bar/scripts/render-stingers.mjs   (needs ffmpeg on PATH)
// Check: PYTHONUTF8=1 python -I apps/drink-bar/scripts/analyze-audio.py --stingers
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import {
  DRINK_BAR_AUDIO_DIR, N, applyTailFade, bell, boom, brass, createTrack, exportMp3, noiseHit, pad, riser, shimmer,
  timpaniRoll,
} from './synthKit.mjs';

const STINGERS = {
  // R4 Doughnut: quick sparkle arpeggio up to a bright top note (hit), glitter tail
  sparkle: {
    durationSec: 2.0,
    hitSec: 0.28,
    render(track, hit) {
      shimmer(track, 0.0, [N.C6, N.E6, N.G6], 0.07, 0.22, 0.35);
      bell(track, hit, N.C7, 0.32, 0.7);
      bell(track, hit, N.C6, 0.18, 0.9);
      noiseHit(track, hit, 0.05, 0.35, 11, 0.95);
      shimmer(track, hit + 0.18, [N.G6, N.E6, N.C7, N.G6], 0.12, 0.08, 0.4);
    },
  },
  // R5 Golden hour: warm riser into a sunny major-9 chord with a cymbal swell and bells
  golden: {
    durationSec: 3.0,
    hitSec: 0.8,
    render(track, hit) {
      riser(track, 0, hit, 0.35, 21);
      shimmer(track, 0.2, [N.G5, N.A5, N.B5, N.D6], 0.14, 0.025, 0.3);
      boom(track, hit, 0.8, 0.4);
      noiseHit(track, hit, 0.22, 0.9, 22, 0.9);
      pad(track, hit, [N.C4, N.E4, N.G4, N.B4, N.D5], 0.28, 1.2, 1.0);
      bell(track, hit, N.E6, 0.22, 1.1);
      bell(track, hit + 0.12, N.G6, 0.16, 1.0);
      bell(track, hit + 0.24, N.D6, 0.14, 1.0);
    },
  },
  // R6 Shop party: snare fill into a chord stab + clap, then two more stabs on the beat (120 BPM)
  party: {
    durationSec: 4.0,
    hitSec: 1.0,
    render(track, hit) {
      for (let i = 0; i < 8; i += 1) noiseHit(track, 0.5 + i * 0.0625, 0.02 + i * 0.012, 0.07, 31 + i, 0.6);
      const stab = [N.C4, N.E4, N.G4, N.C5];
      [0, 0.5, 1.0].forEach((offset, idx) => {
        const t = hit + offset;
        boom(track, t, idx === 0 ? 0.8 : 0.45, 0.3);
        noiseHit(track, t, idx === 0 ? 0.3 : 0.16, 0.12, 40 + idx, 0.5);
        stab.forEach((f) => brass(track, t, f, 0.05, idx === 2 ? 1.1 : 0.18, idx === 2 ? 0.9 : 0.12));
      });
      noiseHit(track, hit, 0.1, 1.0, 45, 0.92);
      shimmer(track, hit + 1.2, [N.C6, N.G5, N.E6, N.C6, N.G6], 0.09, 0.07, 0.5);
    },
  },
  // R7 Honorary owner: timpani roll into a royal brass fanfare (dotted rhythm) and a long final chord
  crown: {
    durationSec: 5.0,
    hitSec: 1.2,
    render(track, hit) {
      timpaniRoll(track, 0, hit, 0.22, 98);
      riser(track, 0.4, hit, 0.18, 51);
      boom(track, hit, 0.85, 0.6, 110, 49);
      noiseHit(track, hit, 0.26, 1.4, 52, 0.92);
      brass(track, hit, N.C5, 0.07, 0.28, 0.1);
      brass(track, hit + 0.4, N.E5, 0.07, 0.12, 0.08);
      brass(track, hit + 0.55, N.G5, 0.07, 0.38, 0.1);
      const finalAt = hit + 1.05;
      boom(track, finalAt, 0.3, 0.7, 110, 49);
      noiseHit(track, finalAt, 0.05, 1.6, 53, 0.92);
      [N.C4, N.G4, N.C5, N.E5, N.G5].forEach((f) => brass(track, finalAt, f, 0.045, 1.6, 1.0));
      shimmer(track, finalAt + 0.2, [N.C6, N.E6, N.G6, N.C7], 0.11, 0.08, 0.8);
    },
  },
  // R8 Galaxy / star night: long glittering sweep into a deep boom, big chord and a descending star cascade
  galaxy: {
    durationSec: 6.0,
    hitSec: 1.8,
    render(track, hit) {
      riser(track, 0, hit, 0.3, 61);
      shimmer(track, 0.1, [N.C5, N.D5, N.E5, N.G5, N.A5, N.C6, N.D6, N.E6, N.G6, N.C7], 0.165, 0.018, 0.5);
      boom(track, hit, 0.9, 0.9, 100, 36);
      noiseHit(track, hit, 0.28, 1.8, 62, 0.94);
      pad(track, hit, [N.C3, N.G3, N.E4, N.B4, N.D5, N.G5], 0.32, 2.4, 1.6);
      [N.C4, N.G4, N.E5].forEach((f) => brass(track, hit, f, 0.035, 1.8, 1.2));
      shimmer(track, hit + 0.15, [N.C7, N.G6, N.E6, N.D6, N.C6, N.G5, N.E5, N.C5], 0.17, 0.1, 1.0);
    },
  },
  // R9 Lion / legend: timpani roll + riser, a first hit, a fanfare, then a huge final chord with a long tail
  legend: {
    durationSec: 8.0,
    hitSec: 2.2,
    render(track, hit) {
      // Roll and sweep stop just before the hit: the short gap makes the impact land
      timpaniRoll(track, 0, hit - 0.12, 0.2, 87);
      riser(track, 0.6, hit - 0.06, 0.26, 71);
      boom(track, hit, 0.95, 0.8, 100, 34);
      noiseHit(track, hit, 0.3, 1.4, 72, 0.93);
      [N.F3, N.C4, N.F4, N.A4, N.C5].forEach((f) => brass(track, hit, f, 0.06, 0.5, 0.25));
      bell(track, hit, N.F5, 0.2, 0.9);
      const fanfareAt = hit + 0.8;
      [[N.C5, 0.18], [N.C5, 0.1], [N.F5, 0.3], [N.A5, 0.18], [N.C6, 0.55]].reduce((t, [f, len]) => {
        brass(track, t, f, 0.065, len * 0.85, 0.08);
        return t + len;
      }, fanfareAt);
      const finalAt = hit + 2.4;
      boom(track, finalAt, 0.4, 1.2, 100, 32);
      noiseHit(track, finalAt, 0.07, 2.2, 73, 0.94);
      [N.F3, N.C4, N.F4, N.A4, N.C5, N.F5].forEach((f) => brass(track, finalAt, f, 0.026, 2.2, 1.6));
      pad(track, finalAt, [N.F3, N.C4, N.A4, N.C5, N.E5], 0.16, 2.4, 1.8);
      shimmer(track, finalAt + 0.3, [N.C7, N.A5, N.F5, N.C6, N.A5, N.C7], 0.2, 0.08, 1.1);
    },
  },
};

const workDir = mkdtempSync(path.join(tmpdir(), 'drink-bar-stingers-'));
try {
  for (const [id, spec] of Object.entries(STINGERS)) {
    const track = createTrack(spec.durationSec);
    spec.render(track, spec.hitSec);
    applyTailFade(track);
    exportMp3(track, DRINK_BAR_AUDIO_DIR, `stinger-${id}.mp3`, workDir);
    console.log(`stinger-${id}.mp3  ${spec.durationSec}s  hit ${Math.round(spec.hitSec * 1000)} ms`);
  }
} finally {
  rmSync(workDir, { recursive: true, force: true });
}
