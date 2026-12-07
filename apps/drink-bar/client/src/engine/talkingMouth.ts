import { DRINK_BAR_PALETTE } from '@shared/config';

/**
 * Lip-sync mouth shared by every barista face (default, expressions, dance faces), so she visibly talks
 * whatever she is doing while the voice plays: a donate thank-you over the happy / dance face included.
 *
 * One mouth outline whose shape glides between visemes instead of swapping drawings: a wide laughing "a",
 * a toothy "e", a round "o", a small pursed "u". Each syllable eases from the previous shape to its own and the
 * jaw closes a little between syllables, so the mouth reads as talking even at the small on-stream size
 * (the face is ~50 px tall in OBS: thin outline, no separate corner strokes that would smear into a blot).
 * Head-local coordinates, mouth centred at (0, 13.5). Allocation-free (called every frame).
 */
export type TalkingTone = 'cheerful' | 'flustered';

const MOUTH = {
  /** Below this openness (quiet frames between words) the face keeps its own mouth. */
  MIN_OPEN: 0.06,
  /** Corners of the mouth sit on this line; the jaw opens downward from it. */
  CORNER_Y: 12.5,
  INNER: '#C9566F',
  TONGUE: '#F28AA3',
  TEETH: '#FFFFFF',
  LINE_WIDTH: 1.9,
  /** One mouth shape per syllable: a new shape about every this many ms. */
  SYLLABLE_MS: 150,
  /** Share of a syllable spent gliding from the previous shape to this one. */
  BLEND_SHARE: 0.4,
  /** The jaw closes to this share of its height at the edges of a syllable. */
  JAW_MIN: 0.7,
  /** Openness that counts as a stressed (loud) syllable / a soft one. */
  LOUD_OPEN: 0.55,
  SOFT_OPEN: 0.25,
  /** Cheerful corners are lifted this much: she talks with a smile. */
  SMILE_LIFT: 1.1,
  FLUSTER_WOBBLE_HZ: 9,
  FLUSTER_WOBBLE_PX: 0.8,
  /** Bezier control offset for a quarter ellipse. */
  KAPPA: 1.33,
} as const;

/** "a" laugh, "e" grin, "o" round, "u" pout. */
type Viseme = 'a' | 'e' | 'o' | 'u';

interface VisemeShape {
  /** Half width at openness 0 / added at openness 1. */
  halfW: number;
  halfWGain: number;
  /** Jaw depth below the corners at openness 0 / added at openness 1. */
  jaw: number;
  jawGain: number;
  /** Upper lip rise above the corners, as a share of the jaw (round mouths are round on top too). */
  upper: number;
  /** 0..1: how much of a top-teeth strip shows. */
  teeth: number;
  /** 0..1: how much tongue shows at the bottom. */
  tongue: number;
}

const SHAPES: Readonly<Record<Viseme, Readonly<VisemeShape>>> = {
  a: { halfW: 4.6, halfWGain: 1.8, jaw: 3.4, jawGain: 4.6, upper: 0.12, teeth: 1, tongue: 1 },
  e: { halfW: 5.4, halfWGain: 1.4, jaw: 2.6, jawGain: 2.2, upper: 0.1, teeth: 1, tongue: 0.3 },
  o: { halfW: 2.9, halfWGain: 1.2, jaw: 2.8, jawGain: 3.4, upper: 0.85, teeth: 0, tongue: 0.6 },
  u: { halfW: 2.3, halfWGain: 0.6, jaw: 2.1, jawGain: 1.4, upper: 0.8, teeth: 0, tongue: 0 },
};

/** Loud syllables laugh ("a") or grin ("e"), mid ones round off ("o" / "e"), soft ones purse ("u" / "o"). */
const LOUD_VISEMES: readonly Viseme[] = ['a', 'e', 'a', 'o'];
const MID_VISEMES: readonly Viseme[] = ['o', 'e', 'a', 'e'];
const SOFT_VISEMES: readonly Viseme[] = ['u', 'o', 'e', 'u'];
/** The flustered faces (panicked, dizzy, exhausted, straining) gasp in "o"s and wobble. */
const FLUSTERED_VISEMES: readonly Viseme[] = ['o', 'a', 'o', 'u'];

/** Stable pseudo-random index for a syllable (integer hash with full avalanche). */
function hashSyllable(syllable: number, size: number): number {
  let hash = Math.imul(syllable ^ 0x5bd1e995, 0x9e3779b1);
  hash ^= hash >>> 15;
  hash = Math.imul(hash, 0x85ebca6b);
  hash ^= hash >>> 13;
  return (hash >>> 0) % size;
}

/** Shape for a syllable; never the same shape as the syllable before, so the mouth keeps moving. */
function pickViseme(list: readonly Viseme[], syllable: number): Viseme {
  const index = hashSyllable(syllable, list.length);
  const previous = list[hashSyllable(syllable - 1, list.length)];
  const viseme = list[index];
  return viseme === previous ? list[(index + 1) % list.length] : viseme;
}

function visemeList(open: number, tone: TalkingTone): readonly Viseme[] {
  if (tone === 'flustered') return FLUSTERED_VISEMES;
  if (open >= MOUTH.LOUD_OPEN) return LOUD_VISEMES;
  if (open >= MOUTH.SOFT_OPEN) return MID_VISEMES;
  return SOFT_VISEMES;
}

function mix(from: number, to: number, t: number): number {
  return from + (to - from) * t;
}

/** Lens-shaped mouth: corners at (±halfW, cornerY), upper lip `upperH` above them, jaw `jawH` below. */
function traceMouth(
  ctx: CanvasRenderingContext2D,
  halfW: number,
  cornerY: number,
  upperH: number,
  jawH: number
): void {
  const k = MOUTH.KAPPA;
  ctx.beginPath();
  ctx.moveTo(-halfW, cornerY);
  ctx.bezierCurveTo(-halfW * 0.9, cornerY - upperH * k, halfW * 0.9, cornerY - upperH * k, halfW, cornerY);
  ctx.bezierCurveTo(halfW, cornerY + jawH * k, -halfW, cornerY + jawH * k, -halfW, cornerY);
  ctx.closePath();
}

/**
 * Draws the talking mouth when the voice is loud enough this frame and returns true;
 * returns false (draws nothing) so the caller draws the face's own resting mouth.
 */
export function drawTalkingMouth(
  ctx: CanvasRenderingContext2D,
  mouthOpen: number,
  elapsedSec: number,
  tone: TalkingTone = 'cheerful'
): boolean {
  if (mouthOpen <= MOUTH.MIN_OPEN) return false;
  const open = mouthOpen > 1 ? 1 : mouthOpen;

  const syllableClock = (elapsedSec * 1000) / MOUTH.SYLLABLE_MS;
  const syllable = Math.floor(syllableClock);
  const syllableT = syllableClock - syllable;
  const list = visemeList(open, tone);
  const from = SHAPES[pickViseme(list, syllable - 1)];
  const to = SHAPES[pickViseme(list, syllable)];
  const glide = syllableT >= MOUTH.BLEND_SHARE ? 1 : syllableT / MOUTH.BLEND_SHARE;
  const blend = glide * glide * (3 - 2 * glide);
  const jawPulse = MOUTH.JAW_MIN + (1 - MOUTH.JAW_MIN) * Math.sin(syllableT * Math.PI);

  const halfW = mix(from.halfW + from.halfWGain * open, to.halfW + to.halfWGain * open, blend);
  const jawH = mix(from.jaw + from.jawGain * open, to.jaw + to.jawGain * open, blend) * jawPulse;
  const upperH = jawH * mix(from.upper, to.upper, blend);
  const teeth = mix(from.teeth, to.teeth, blend) * (open >= MOUTH.SOFT_OPEN ? 1 : 0);
  const tongue = mix(from.tongue, to.tongue, blend);

  ctx.save();
  if (tone === 'flustered') {
    ctx.translate(Math.sin(elapsedSec * Math.PI * 2 * MOUTH.FLUSTER_WOBBLE_HZ) * MOUTH.FLUSTER_WOBBLE_PX, 0);
  }
  const cornerY = tone === 'cheerful' ? MOUTH.CORNER_Y - MOUTH.SMILE_LIFT : MOUTH.CORNER_Y;

  traceMouth(ctx, halfW, cornerY, upperH, jawH);
  ctx.fillStyle = MOUTH.INNER;
  ctx.fill();
  if (teeth > 0.05 || tongue > 0.05) {
    ctx.save();
    ctx.clip();
    if (tongue > 0.05) {
      ctx.fillStyle = MOUTH.TONGUE;
      ctx.beginPath();
      ctx.ellipse(0, cornerY + jawH, halfW * 0.6, jawH * 0.45 * tongue, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    if (teeth > 0.05) {
      ctx.fillStyle = MOUTH.TEETH;
      const teethH = Math.min(1.8, jawH * 0.35) * teeth;
      ctx.fillRect(-halfW, cornerY - upperH - 1, halfW * 2, upperH + 1 + teethH);
    }
    ctx.restore();
  }
  traceMouth(ctx, halfW, cornerY, upperH, jawH);
  ctx.lineWidth = MOUTH.LINE_WIDTH;
  ctx.lineJoin = 'round';
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
  ctx.stroke();
  ctx.restore();
  return true;
}
