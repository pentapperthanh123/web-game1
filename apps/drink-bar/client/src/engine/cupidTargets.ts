import { FROG_MASCOT } from '@shared/config';

/**
 * Bắn Tim (Cupid) arrow targets. Each routine aims at one target:
 * - a gift dance whose donor stands on the floor shoots the donor (IS_DONOR_GUEST_TARGET_ENABLED, off for now);
 * - otherwise the frog mascot or the maneki-neko cat, picked from the dance start + routine index, so every
 *   synced stage (OBS + Admin preview) picks the same one.
 * The barista turns her bow toward the target (aimSign), and the target reacts when the arrow lands.
 */
export type CupidTargetKind = 'frog' | 'cat' | 'guest';

export interface CupidAim {
  kind: CupidTargetKind;
  /** Arrowhead impact point (stage px). Guests are re-read every frame while they walk. */
  targetX: number;
  targetY: number;
  /** -1: target left of the barista (bow in the left hand), 1: right (pose mirrored, bow in the right hand). */
  aimSign: -1 | 1;
  /** Donor guest key when kind is 'guest'. */
  userKey: string | null;
}

export const CUPID_TARGET_RULES = {
  /** Temporarily off: gift dances also shoot the cat or the frog instead of the donor on the floor. */
  IS_DONOR_GUEST_TARGET_ENABLED: false,
  /** How long the cat / a guest shows the "hit by Cupid" reaction. */
  HIT_REACTION_MS: 2800,
  /** Arrow lands on a guest's face: offset below the top of their floor slot (avatar head), scaled with them. */
  GUEST_HEAD_OFFSET_Y: 40,
  /** Cat impact point relative to its bell anchor. */
  CAT_HEAD_OFFSET_Y: -18,
  BARISTA_CENTER_X: 360,
  /**
   * The bow stays close to the authored horizontal draw pose: it tilts toward the target at most this far (rad)
   * down / up, and the arrow's flight curve covers the rest (guests on the floor sit far below the hands).
   */
  AIM_MAX_DOWN_RAD: 0.3,
  AIM_MAX_UP_RAD: 0.45,
} as const;

interface GuestAnchor {
  x: number;
  y: number;
}

/** Floor position of every guest on stage (stage px), written by WaitingGuestsStrip after each layout. */
const guestAnchors = new Map<string, GuestAnchor>();

export function setGuestStageAnchors(entries: readonly { userKey: string; x: number; y: number }[]): void {
  guestAnchors.clear();
  for (const entry of entries) guestAnchors.set(entry.userKey, { x: entry.x, y: entry.y });
}

const aim: CupidAim = { kind: 'frog', targetX: 0, targetY: 0, aimSign: -1, userKey: null };
let aimRoutineKey = -1;

function routineRandom(routineKey: number): number {
  const h = Math.sin(routineKey * 12.9898 + 78.233) * 43758.5453;
  return h - Math.floor(h);
}

/**
 * Target for the current routine (`routineKey` = dance start + routine index, a number so no per-frame strings).
 * The kind is chosen once per routine; positions are refreshed on every call.
 */
export function updateCupidAim(
  routineKey: number,
  donorUserKey: string | null,
  isFrogEnabled: boolean,
  catX: number,
  catBellY: number
): CupidAim {
  if (routineKey !== aimRoutineKey) {
    aimRoutineKey = routineKey;
    if (CUPID_TARGET_RULES.IS_DONOR_GUEST_TARGET_ENABLED && donorUserKey && guestAnchors.has(donorUserKey)) {
      aim.kind = 'guest';
      aim.userKey = donorUserKey;
    } else {
      aim.kind = isFrogEnabled && routineRandom(routineKey) < 0.5 ? 'frog' : 'cat';
      aim.userKey = null;
    }
  }
  const guest = aim.kind === 'guest' && aim.userKey ? guestAnchors.get(aim.userKey) : undefined;
  if (aim.kind === 'guest' && !guest) {
    // The donor left the floor mid-routine: the cat takes the arrow
    aim.kind = 'cat';
    aim.userKey = null;
  }
  if (guest) {
    aim.targetX = guest.x;
    aim.targetY = guest.y;
  } else if (aim.kind === 'frog') {
    aim.targetX = FROG_MASCOT.SEAT_X + FROG_MASCOT.CUPID_HIT.ARROW_HIT_OFFSET_X;
    aim.targetY = FROG_MASCOT.SEAT_BASE_Y + FROG_MASCOT.CUPID_HIT.ARROW_HIT_OFFSET_Y;
  } else {
    aim.targetX = catX;
    aim.targetY = catBellY + CUPID_TARGET_RULES.CAT_HEAD_OFFSET_Y;
  }
  aim.aimSign = aim.targetX < CUPID_TARGET_RULES.BARISTA_CENTER_X ? -1 : 1;
  return aim;
}

/** Aim of the routine playing now (last updateCupidAim result); read by the pose and the arrow drawing. */
export function getCupidAim(): CupidAim {
  return aim;
}

/** Angle wrapped to [-PI, PI]. */
export function wrapAngleRad(a: number): number {
  let wrapped = a;
  while (wrapped > Math.PI) wrapped -= Math.PI * 2;
  while (wrapped < -Math.PI) wrapped += Math.PI * 2;
  return wrapped;
}

/**
 * Bow direction (rad, canvas: 0 = right, PI/2 = down) from (fromX, fromY) toward the current target, kept on the
 * aimSign side and within AIM_MAX_DOWN_RAD / AIM_MAX_UP_RAD of horizontal.
 */
export function resolveCupidAimAngle(fromX: number, fromY: number): number {
  const sign = aim.aimSign;
  const base = sign > 0 ? 0 : Math.PI;
  const deviation = wrapAngleRad(Math.atan2(aim.targetY - fromY, aim.targetX - fromX) - base);
  // Positive = below horizontal on either side
  const downDeviation = deviation * sign;
  const clamped = Math.max(-CUPID_TARGET_RULES.AIM_MAX_UP_RAD, Math.min(CUPID_TARGET_RULES.AIM_MAX_DOWN_RAD, downDeviation));
  return base + clamped * sign;
}

// --- Hit reactions -----------------------------------------------------------------------------------------

let catHitAt = 0;

export function triggerCatCupidHit(nowEpoch: number): void {
  catHitAt = nowEpoch;
}

/** 0..1 progress of the cat's hit reaction, or -1 when none is playing. */
export function resolveCatCupidHitT(nowEpoch: number): number {
  if (catHitAt <= 0) return -1;
  const t = (nowEpoch - catHitAt) / CUPID_TARGET_RULES.HIT_REACTION_MS;
  return t >= 0 && t < 1 ? t : -1;
}

export interface GuestCupidHit {
  userKey: string;
  at: number;
}

let guestHit: GuestCupidHit | null = null;
const guestHitListeners = new Set<() => void>();

export function triggerGuestCupidHit(userKey: string, nowEpoch: number): void {
  guestHit = { userKey, at: nowEpoch };
  guestHitListeners.forEach((listener) => listener());
}

/** useSyncExternalStore source for the guest strip (one subscription for the whole strip). */
export function subscribeGuestCupidHit(listener: () => void): () => void {
  guestHitListeners.add(listener);
  return () => {
    guestHitListeners.delete(listener);
  };
}

export function getGuestCupidHit(): GuestCupidHit | null {
  return guestHit;
}
