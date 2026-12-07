import type { DanceSfxKind, SfxKind } from './types';

const DANCE_SFX_KIND_SET: ReadonlySet<string> = new Set<DanceSfxKind>([
  'dance_sparkle',
  'dance_heart_pop',
  'dance_heart_crack',
  'dance_bow_draw',
  'dance_bow_shoot',
  'dance_frog_hit',
  'dance_punch_whoosh',
  'dance_boing_hop',
  'dance_swish',
  'dance_clap',
  'dance_shutter',
  'dance_spin_magic',
  'dance_confetti_pop',
  'dance_chakra_charge',
  'dance_shuriken',
  'dance_hoof_clop',
  'dance_whip_crack',
  'dance_glint_shine',
  'dance_stack_slap',
  'dance_wobble_shake',
  'dance_meow',
  'dance_bubble_rub',
  'dance_chop_thud',
  'dance_crowd_cheer',
  'dance_crowd_applause',
  'dance_party_horn',
]);

export function isDanceSfxKind(kind: SfxKind): kind is DanceSfxKind {
  return DANCE_SFX_KIND_SET.has(kind);
}

/** Per-context cached white-noise buffer (0.6s) so bursts never allocate PCM arrays on every beat. */
const noiseBufferCache = new WeakMap<AudioContext, AudioBuffer>();
const NOISE_BUFFER_SEC = 0.6;

function getNoiseBuffer(ctx: AudioContext): AudioBuffer {
  const cached = noiseBufferCache.get(ctx);
  if (cached) return cached;
  const len = Math.floor(ctx.sampleRate * NOISE_BUFFER_SEC);
  const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i += 1) {
    data[i] = Math.random() * 2 - 1;
  }
  noiseBufferCache.set(ctx, buffer);
  return buffer;
}

function clampPitch(scale: number): number {
  if (!Number.isFinite(scale) || scale <= 0) return 1;
  return Math.max(0.6, Math.min(1.8, scale));
}

function playToneSweep(
  ctx: AudioContext,
  dest: AudioNode,
  startAt: number,
  duration: number,
  type: OscillatorType,
  freqStart: number,
  freqEnd: number,
  peakGain: number,
  attackSec = 0.008
): void {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(Math.max(30, freqStart), startAt);
  osc.frequency.exponentialRampToValueAtTime(Math.max(30, freqEnd), startAt + duration);

  gain.gain.setValueAtTime(0.0008, startAt);
  gain.gain.linearRampToValueAtTime(peakGain, startAt + Math.min(attackSec, duration * 0.4));
  gain.gain.exponentialRampToValueAtTime(0.0008, startAt + duration);

  osc.connect(gain);
  gain.connect(dest);
  osc.onended = () => {
    osc.disconnect();
    gain.disconnect();
  };
  osc.start(startAt);
  osc.stop(startAt + duration + 0.02);
}

function playFilteredNoise(
  ctx: AudioContext,
  dest: AudioNode,
  startAt: number,
  duration: number,
  filterType: BiquadFilterType,
  freqStart: number,
  freqEnd: number,
  q: number,
  peakGain: number,
  attackSec = 0.01
): void {
  const src = ctx.createBufferSource();
  src.buffer = getNoiseBuffer(ctx);
  const filter = ctx.createBiquadFilter();
  filter.type = filterType;
  filter.Q.setValueAtTime(q, startAt);
  filter.frequency.setValueAtTime(Math.max(80, freqStart), startAt);
  filter.frequency.exponentialRampToValueAtTime(Math.max(80, freqEnd), startAt + duration);

  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.0008, startAt);
  gain.gain.linearRampToValueAtTime(peakGain, startAt + Math.min(attackSec, duration * 0.4));
  gain.gain.exponentialRampToValueAtTime(0.0008, startAt + duration);

  src.connect(filter);
  filter.connect(gain);
  gain.connect(dest);
  src.onended = () => {
    src.disconnect();
    filter.disconnect();
    gain.disconnect();
  };
  src.start(startAt, 0, Math.min(NOISE_BUFFER_SEC, duration + 0.02));
}

const SPARKLE_NOTES: readonly number[] = [1567.98, 2093.0, 2637.02];
const SPIN_GLISS_NOTES: readonly number[] = [783.99, 987.77, 1174.66, 1567.98, 1975.53, 2349.32];
const CONFETTI_CHIME_NOTES: readonly number[] = [1046.5, 1318.51, 1567.98, 2093.0];
const CROWD_APPLAUSE_CLAPS: readonly [number, number, number][] = [
  [0, 1450, 0.14],
  [0.065, 1950, 0.17],
  [0.135, 1620, 0.18],
  [0.21, 2150, 0.16],
  [0.295, 1720, 0.14],
  [0.38, 2050, 0.1],
];
const PARTY_HORN_CHORD_HZ: readonly number[] = [440, 554.37, 659.25];

/**
 * Synthesizes cute, crisp, TikTok/chibi dance sound effects routed to `dest` (balanced to complement
 * both built-in synth music and custom MP3 tracks without overpowering TTS).
 */
export function playDanceSfx(
  ctx: AudioContext,
  dest: AudioNode,
  kind: DanceSfxKind,
  rawPitchScale = 1
): void {
  const now = ctx.currentTime;
  const p = clampPitch(rawPitchScale);

  switch (kind) {
    case 'dance_sparkle':
      for (let i = 0; i < SPARKLE_NOTES.length; i += 1) {
        playToneSweep(ctx, dest, now + i * 0.045, 0.22, 'sine', SPARKLE_NOTES[i] * p, SPARKLE_NOTES[i] * p * 1.02, 0.14);
      }
      break;

    case 'dance_heart_pop':
      // Cute bubbly rising kiss-pop ("chụt-pop!")
      playToneSweep(ctx, dest, now, 0.095, 'sine', 520 * p, 1420 * p, 0.22, 0.006);
      playToneSweep(ctx, dest, now + 0.045, 0.11, 'triangle', 1180 * p, 1680 * p, 0.12, 0.005);
      break;

    case 'dance_heart_crack':
      // Tiny crisp snap + comical soft slide-down boing for broken heart
      playFilteredNoise(ctx, dest, now, 0.055, 'highpass', 2600, 1400, 1.5, 0.16, 0.004);
      playToneSweep(ctx, dest, now + 0.03, 0.26, 'triangle', 640 * p, 240 * p, 0.19, 0.01);
      break;

    case 'dance_bow_draw':
      // Subtle rising taut string tension
      playToneSweep(ctx, dest, now, 0.34, 'triangle', 220 * p, 410 * p, 0.11, 0.05);
      playFilteredNoise(ctx, dest, now + 0.04, 0.28, 'bandpass', 900, 1900, 4.5, 0.06, 0.05);
      break;

    case 'dance_bow_shoot':
      // Vibrant bowstring twang + bright pastel arrow whoosh ("Tưng + Vút!")
      playToneSweep(ctx, dest, now, 0.24, 'triangle', 320 * p, 165 * p, 0.24, 0.004);
      playToneSweep(ctx, dest, now + 0.01, 0.2, 'sine', 1550 * p, 520 * p, 0.17, 0.008);
      playFilteredNoise(ctx, dest, now + 0.015, 0.22, 'bandpass', 3600, 950, 1.8, 0.2, 0.008);
      break;

    case 'dance_frog_hit':
      // Comic impact bonk + cute cartoon boing + swooning slide-whistle + dizzy twinkle
      playToneSweep(ctx, dest, now, 0.13, 'sine', 210 * p, 72 * p, 0.28, 0.004);
      playToneSweep(ctx, dest, now + 0.02, 0.22, 'triangle', 260 * p, 560 * p, 0.2, 0.01);
      playToneSweep(ctx, dest, now + 0.14, 0.36, 'sine', 960 * p, 340 * p, 0.16, 0.012);
      playToneSweep(ctx, dest, now + 0.24, 0.18, 'sine', 1760 * p, 2349 * p, 0.1, 0.01);
      break;

    case 'dance_punch_whoosh':
      // Snappy air-punch whoosh + soft comic punch thump
      playFilteredNoise(ctx, dest, now, 0.14, 'bandpass', 2400, 680, 1.4, 0.2, 0.008);
      playToneSweep(ctx, dest, now + 0.03, 0.11, 'sine', 190 * p, 68 * p, 0.24, 0.004);
      break;

    case 'dance_boing_hop':
      // Playful rubbery chibi bounce
      playToneSweep(ctx, dest, now, 0.16, 'sine', 290 * p, 720 * p, 0.2, 0.008);
      playToneSweep(ctx, dest, now + 0.07, 0.12, 'triangle', 580 * p, 440 * p, 0.1, 0.006);
      break;

    case 'dance_swish':
      // Silky rhythmic air swish (wipers, lightsticks, lasso, leaves)
      playFilteredNoise(ctx, dest, now, 0.18, 'bandpass', 1100 * p, 3200 * p, 2.0, 0.17, 0.025);
      break;

    case 'dance_clap':
      // Tight double hand-clap / ninja hand-seal snap
      playFilteredNoise(ctx, dest, now, 0.065, 'bandpass', 2100 * p, 1400 * p, 1.3, 0.24, 0.003);
      playFilteredNoise(ctx, dest, now + 0.014, 0.075, 'bandpass', 1500 * p, 1100 * p, 1.2, 0.18, 0.004);
      break;

    case 'dance_shutter':
      // Idol camera shutter 2-click + sparkle chime ("Tách + Ting!")
      playFilteredNoise(ctx, dest, now, 0.03, 'highpass', 3400, 2600, 1.0, 0.22, 0.002);
      playFilteredNoise(ctx, dest, now + 0.055, 0.035, 'highpass', 3000, 2200, 1.0, 0.19, 0.002);
      playToneSweep(ctx, dest, now + 0.07, 0.24, 'sine', 2093 * p, 2637 * p, 0.13, 0.006);
      break;

    case 'dance_spin_magic':
      // Magical 360 ribbon spin glissando + airy swirl
      playFilteredNoise(ctx, dest, now, 0.4, 'bandpass', 900, 3400, 2.2, 0.15, 0.06);
      for (let i = 0; i < SPIN_GLISS_NOTES.length; i += 1) {
        playToneSweep(ctx, dest, now + i * 0.055, 0.2, 'sine', SPIN_GLISS_NOTES[i] * p, SPIN_GLISS_NOTES[i] * p * 1.03, 0.11);
      }
      break;

    case 'dance_confetti_pop':
      // Party popper cannon pop + sparkling confetti shimmer
      playToneSweep(ctx, dest, now, 0.1, 'sine', 240 * p, 70 * p, 0.28, 0.003);
      playFilteredNoise(ctx, dest, now + 0.01, 0.32, 'highpass', 4200, 1800, 0.9, 0.2, 0.006);
      for (let i = 0; i < CONFETTI_CHIME_NOTES.length; i += 1) {
        playToneSweep(ctx, dest, now + 0.03 + i * 0.035, 0.24, 'triangle', CONFETTI_CHIME_NOTES[i] * p, CONFETTI_CHIME_NOTES[i] * p, 0.09);
      }
      break;

    case 'dance_chakra_charge':
      // Rising ninja focus hum + bright focus ping before clone poof
      playToneSweep(ctx, dest, now, 0.42, 'sine', 330 * p, 660 * p, 0.16, 0.08);
      playToneSweep(ctx, dest, now, 0.42, 'triangle', 495 * p, 990 * p, 0.1, 0.08);
      playToneSweep(ctx, dest, now + 0.34, 0.16, 'sine', 1320 * p, 1760 * p, 0.14, 0.006);
      break;

    case 'dance_shuriken':
      // Metallic shuriken spin-zing + shadow-clone pop
      playToneSweep(ctx, dest, now, 0.18, 'triangle', 2200 * p, 1480 * p, 0.15, 0.005);
      playFilteredNoise(ctx, dest, now, 0.14, 'bandpass', 4800, 2200, 3.0, 0.16, 0.006);
      playToneSweep(ctx, dest, now + 0.09, 0.1, 'sine', 420 * p, 980 * p, 0.16, 0.006);
      break;

    case 'dance_hoof_clop':
      // Hollow two-tone wooden clip-clop
      playToneSweep(ctx, dest, now, 0.055, 'triangle', 420 * p, 240 * p, 0.2, 0.003);
      playToneSweep(ctx, dest, now + 0.11, 0.06, 'triangle', 540 * p, 310 * p, 0.22, 0.003);
      break;

    case 'dance_whip_crack':
      // Lasso swoosh snapping into a crisp whip crack
      playFilteredNoise(ctx, dest, now, 0.14, 'bandpass', 1000, 3800, 2.0, 0.15, 0.02);
      playFilteredNoise(ctx, dest, now + 0.12, 0.055, 'highpass', 3600, 1800, 1.2, 0.26, 0.002);
      break;

    case 'dance_glint_shine':
      // Iconic anime glasses / X-cross glint ("SHING!")
      playToneSweep(ctx, dest, now, 0.28, 'sine', 2349.32 * p, 3520 * p, 0.16, 0.005);
      playToneSweep(ctx, dest, now + 0.045, 0.32, 'triangle', 3135.96 * p, 4186.01 * p, 0.11, 0.005);
      break;

    case 'dance_stack_slap':
      // APT hand-stack palm thump + bright rising marimba pop
      playFilteredNoise(ctx, dest, now, 0.045, 'bandpass', 1600, 900, 1.4, 0.16, 0.003);
      playToneSweep(ctx, dest, now, 0.16, 'triangle', 523.25 * p, 535 * p, 0.22, 0.004);
      break;

    case 'dance_wobble_shake':
      // Playful cartoon wiggle / head-shake rattle
      playToneSweep(ctx, dest, now, 0.075, 'sine', 520 * p, 760 * p, 0.15, 0.006);
      playToneSweep(ctx, dest, now + 0.075, 0.075, 'sine', 760 * p, 480 * p, 0.15, 0.006);
      playToneSweep(ctx, dest, now + 0.15, 0.08, 'sine', 480 * p, 720 * p, 0.13, 0.006);
      break;

    case 'dance_meow':
      // Cute chibi kitten meow
      playToneSweep(ctx, dest, now, 0.11, 'triangle', 680 * p, 1140 * p, 0.18, 0.02);
      playToneSweep(ctx, dest, now + 0.1, 0.17, 'triangle', 1140 * p, 760 * p, 0.16, 0.01);
      break;

    case 'dance_bubble_rub':
      // Soapy hand-wash bubble pop cluster
      playToneSweep(ctx, dest, now, 0.06, 'sine', 460 * p, 980 * p, 0.16, 0.005);
      playToneSweep(ctx, dest, now + 0.065, 0.065, 'sine', 620 * p, 1280 * p, 0.15, 0.005);
      break;

    case 'dance_chop_thud':
      // Crisp wooden chopping-board tap
      playToneSweep(ctx, dest, now, 0.06, 'triangle', 340 * p, 130 * p, 0.22, 0.003);
      playFilteredNoise(ctx, dest, now, 0.04, 'bandpass', 1800, 900, 1.5, 0.14, 0.003);
      break;

    case 'dance_crowd_cheer':
      // Chibi excited crowd "WOO!/YAY!" cheer + warm airy swell
      playToneSweep(ctx, dest, now, 0.22, 'triangle', 430 * p, 720 * p, 0.14, 0.025);
      playToneSweep(ctx, dest, now + 0.04, 0.24, 'sine', 580 * p, 920 * p, 0.13, 0.03);
      playToneSweep(ctx, dest, now + 0.18, 0.22, 'triangle', 700 * p, 560 * p, 0.09, 0.02);
      playFilteredNoise(ctx, dest, now + 0.02, 0.36, 'bandpass', 1200, 2600, 1.8, 0.09, 0.06);
      break;

    case 'dance_crowd_applause':
      // Multi-fan rhythmic chorus applause using cached noise bursts
      for (const [offsetSec, centerFreq, peak] of CROWD_APPLAUSE_CLAPS) {
        playFilteredNoise(ctx, dest, now + offsetSec, 0.075, 'bandpass', centerFreq * p, centerFreq * 0.72 * p, 1.2, peak, 0.004);
      }
      break;

    case 'dance_party_horn':
      // Bright celebratory mini party-horn chord scoop at dance climax/finale
      for (const baseFreq of PARTY_HORN_CHORD_HZ) {
        playToneSweep(ctx, dest, now, 0.34, 'sawtooth', baseFreq * 0.94 * p, baseFreq * 1.02 * p, 0.065, 0.014);
        playToneSweep(ctx, dest, now + 0.01, 0.36, 'triangle', baseFreq * p, baseFreq * 1.01 * p, 0.07, 0.012);
      }
      playFilteredNoise(ctx, dest, now, 0.09, 'highpass', 3200, 2200, 1.1, 0.11, 0.004);
      break;
  }
}

