import { FROG_MASCOT } from '@shared/config';
import { loadFrogMascotEnabled, type FrogMascotMode, type FrogMascotTestMode } from '@shared/frogMascot';
import type { GiftTier } from '@shared/types';

/** Overlay-side mascot state: on/off (from the Admin, kept in localStorage) and a short Admin test override. */
const frogState: {
  enabled: boolean;
  testMode: FrogMascotTestMode | null;
  testStartedAt: number;
  testUntil: number;
  cupidHitAt: number;
} = {
  enabled: loadFrogMascotEnabled(),
  testMode: null,
  testStartedAt: 0,
  testUntil: 0,
  cupidHitAt: 0,
};

/** Cupid arrow hit swoon animation playing now (one cached object, mutated per frame). */
export interface FrogCupidHitFrame {
  elapsedMs: number;
  durationMs: number;
}

const cupidHitFrame: FrogCupidHitFrame = { elapsedMs: 0, durationMs: FROG_MASCOT.CUPID_HIT.DURATION_MS };

/** Gift / dance cheer playing now (one cached object, mutated per frame). */
export interface FrogCheerFrame {
  tier: GiftTier;
  elapsedMs: number;
  durationMs: number;
  /** Barista dance beat (0..1, one bounce per beat) while dancing; null = the frog hops on its own rhythm. */
  beatPulse: number | null;
  /** Audio-locked dance beat phase (rad) while dancing; null otherwise. */
  beatPhase: number | null;
}

const cheerFrame: FrogCheerFrame = { tier: 'SMALL', elapsedMs: 0, durationMs: 0, beatPulse: null, beatPhase: null };

const GIFT_TIER_ORDER: readonly GiftTier[] = ['SMALL', 'MEDIUM', 'LARGE', 'SUPER'];

function higherTier(a: GiftTier, b: GiftTier): GiftTier {
  return GIFT_TIER_ORDER.indexOf(a) >= GIFT_TIER_ORDER.indexOf(b) ? a : b;
}

/** Barista dance on the synced state (gift dance, Admin dance test or like milestone). */
export interface FrogDanceInput {
  startedAt: number;
  until: number;
  tier: GiftTier;
  beatPulse: number;
  beatPhase: number;
}

export function isFrogMascotEnabled(): boolean {
  return frogState.enabled;
}

export function setFrogMascotEnabled(enabled: boolean): void {
  frogState.enabled = enabled;
}

export function triggerFrogCupidHit(nowEpoch: number = Date.now()): void {
  if (!frogState.enabled) return;
  frogState.cupidHitAt = nowEpoch;
}

/** Active Cupid swoon frame (null when expired or when the mascot is hidden). */
export function resolveFrogCupidHit(nowEpoch: number): FrogCupidHitFrame | null {
  if (!frogState.enabled || frogState.cupidHitAt <= 0) return null;
  const durationMs = FROG_MASCOT.CUPID_HIT.DURATION_MS;
  const elapsedMs = nowEpoch - frogState.cupidHitAt;
  if (elapsedMs < 0 || elapsedMs >= durationMs) return null;
  cupidHitFrame.elapsedMs = elapsedMs;
  cupidHitFrame.durationMs = durationMs;
  return cupidHitFrame;
}

export function startFrogMascotTest(mode: FrogMascotTestMode, nowEpoch: number = Date.now()): void {
  frogState.testMode = mode;
  frogState.testStartedAt = nowEpoch;
  frogState.testUntil =
    nowEpoch +
    (mode === 'CHEER' ? FROG_MASCOT.CHEER.DURATION_MS[FROG_MASCOT.CHEER.TEST_TIER] : FROG_MASCOT.TEST_DURATION_MS);
}

/** The Admin test running right now (null when none, or when the mascot is hidden). */
export function getActiveFrogMascotTest(nowEpoch: number): FrogMascotTestMode | null {
  if (!frogState.enabled || !frogState.testMode || nowEpoch >= frogState.testUntil) return null;
  return frogState.testMode;
}

function fillCheerFrame(
  tier: GiftTier,
  startedAt: number,
  endsAt: number,
  nowEpoch: number,
  beatPulse: number | null,
  beatPhase: number | null
): FrogCheerFrame | null {
  const elapsedMs = nowEpoch - startedAt;
  const durationMs = endsAt - startedAt;
  if (elapsedMs < 0 || elapsedMs >= durationMs) return null;
  cheerFrame.tier = tier;
  cheerFrame.elapsedMs = elapsedMs;
  cheerFrame.durationMs = durationMs;
  cheerFrame.beatPulse = beatPulse;
  cheerFrame.beatPhase = beatPhase;
  return cheerFrame;
}

/**
 * Cheer to draw now: the Admin cheer test first; otherwise the last gift and/or the barista's dance.
 * When both overlap they merge into one continuous cheer (earliest start, latest end, higher tier) so the
 * arms never drop and rise again mid-celebration; while the barista dances the frog hops on her beat.
 */
export function resolveFrogCheer(
  nowEpoch: number,
  giftCheerAt: number | undefined,
  giftCheerTier: GiftTier | undefined,
  dance: FrogDanceInput,
  giftCheerDurationMs?: number
): FrogCheerFrame | null {
  if (!frogState.enabled) return null;
  if (getActiveFrogMascotTest(nowEpoch) === 'CHEER') {
    const tier = FROG_MASCOT.CHEER.TEST_TIER;
    const endsAt = frogState.testStartedAt + FROG_MASCOT.CHEER.DURATION_MS[tier];
    return fillCheerFrame(tier, frogState.testStartedAt, endsAt, nowEpoch, null, null);
  }

  let tier: GiftTier | null = null;
  let startedAt = 0;
  let endsAt = 0;
  if (giftCheerAt && giftCheerTier) {
    // Gift cheers last whole beats of the music (giftCheerDurationMs); older snapshots fall back to the tier length
    const giftEndsAt = giftCheerAt + (giftCheerDurationMs ?? FROG_MASCOT.CHEER.DURATION_MS[giftCheerTier]);
    if (nowEpoch >= giftCheerAt && nowEpoch < giftEndsAt) {
      tier = giftCheerTier;
      startedAt = giftCheerAt;
      endsAt = giftEndsAt;
    }
  }
  const isDancing = dance.startedAt > 0 && nowEpoch >= dance.startedAt && nowEpoch < dance.until;
  if (isDancing) {
    tier = tier ? higherTier(tier, dance.tier) : dance.tier;
    startedAt = startedAt > 0 ? Math.min(startedAt, dance.startedAt) : dance.startedAt;
    endsAt = Math.max(endsAt, dance.until);
  }
  if (!tier) return null;
  return fillCheerFrame(
    tier,
    startedAt,
    endsAt,
    nowEpoch,
    isDancing ? dance.beatPulse : null,
    isDancing ? dance.beatPhase : null
  );
}

/**
 * Admin test first; then a gift cheer; otherwise the frog shakes only while the shaker machine shakes
 * (frantic on turbo / mishap).
 */
export function resolveFrogMascotMode(
  testMode: FrogMascotTestMode | null,
  isShakerShaking: boolean,
  isFrantic: boolean,
  isCheering: boolean
): FrogMascotMode {
  if (testMode) return testMode;
  if (isCheering) return 'CHEER';
  if (!isShakerShaking) return 'IDLE';
  return isFrantic ? 'FRANTIC' : 'SHAKING';
}
