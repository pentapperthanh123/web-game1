import { DRINK_BAR_PALETTE, GIFT_COMBO_RULES } from '@shared/config';
import type { GiftBurst } from '@shared/types';
import { roundedRectPath } from './drawBarScene';

/** Combo counter ("Lan x12") under the barista's speech banner while a gift combo is running. */
const COMBO_BADGE = {
  CENTER_X: 360,
  CENTER_Y: 142,
  HEIGHT: 25,
  PAD_X: 12,
  GAP_PX: 6,
  RADIUS: 13,
  NAME_MAX_CHARS: 14,
  NAME_FONT: '800 11px "Nunito", "Fredoka", sans-serif',
  COUNT_FONT: '900 16px "Fredoka", "Nunito", sans-serif',
  FILL: '#FFE36E',
  NAME_COLOR: '#3B2820',
  COUNT_COLOR: '#E8335E',
  /** Each new gift in the combo pops the badge for POP_MS. */
  POP_MS: 260,
  POP_SCALE: 0.22,
} as const;

/** Label and text widths are rebuilt only when the shown combo or its count changes (not every frame). */
const badgeCache = {
  startedAt: -1,
  userId: '',
  count: -1,
  nameText: '',
  countText: '',
  nameWidth: 0,
  countWidth: 0,
  poppedAt: 0,
};

/** Most recent combo worth showing: at least BADGE_MIN_COUNT gifts, still ticking or just finished. */
function findShownBurst(bursts: readonly GiftBurst[] | undefined, now: number): GiftBurst | null {
  if (!bursts) return null;
  const visibleMs = GIFT_COMBO_RULES.BURST_WINDOW_MS + GIFT_COMBO_RULES.BADGE_LINGER_MS;
  for (let i = bursts.length - 1; i >= 0; i -= 1) {
    const b = bursts[i];
    if (b.count < GIFT_COMBO_RULES.BADGE_MIN_COUNT) continue;
    const sinceLastTick = now - b.lastTickAt;
    const limit = b.isFinal ? GIFT_COMBO_RULES.BADGE_LINGER_MS : visibleMs;
    if (sinceLastTick <= limit) return b;
  }
  return null;
}

function refreshBadgeCache(ctx: CanvasRenderingContext2D, burst: GiftBurst, now: number): void {
  const isSameBurst = badgeCache.startedAt === burst.startedAt && badgeCache.userId === burst.userId;
  if (isSameBurst && badgeCache.count === burst.count) return;
  if (!isSameBurst) {
    const name = burst.nickname.trim();
    badgeCache.nameText =
      name.length > COMBO_BADGE.NAME_MAX_CHARS ? `${name.slice(0, COMBO_BADGE.NAME_MAX_CHARS - 1)}…` : name;
    ctx.font = COMBO_BADGE.NAME_FONT;
    badgeCache.nameWidth = ctx.measureText(badgeCache.nameText).width;
    badgeCache.startedAt = burst.startedAt;
    badgeCache.userId = burst.userId;
  }
  badgeCache.count = burst.count;
  badgeCache.countText = `x${burst.count}`;
  ctx.font = COMBO_BADGE.COUNT_FONT;
  badgeCache.countWidth = ctx.measureText(badgeCache.countText).width;
  badgeCache.poppedAt = now;
}

export function drawGiftComboBadge(
  ctx: CanvasRenderingContext2D,
  bursts: readonly GiftBurst[] | undefined,
  now: number
): void {
  const burst = findShownBurst(bursts, now);
  if (!burst) return;
  refreshBadgeCache(ctx, burst, now);

  const B = COMBO_BADGE;
  const popT = Math.min(1, (now - badgeCache.poppedAt) / B.POP_MS);
  const scale = 1 + B.POP_SCALE * (1 - popT) * (1 - popT);
  const sinceLastTick = now - burst.lastTickAt;
  const fadeStart = burst.isFinal ? 0 : GIFT_COMBO_RULES.BURST_WINDOW_MS;
  const alpha = 1 - Math.max(0, Math.min(1, (sinceLastTick - fadeStart) / GIFT_COMBO_RULES.BADGE_LINGER_MS));
  if (alpha <= 0) return;

  const w = B.PAD_X * 2 + badgeCache.nameWidth + B.GAP_PX + badgeCache.countWidth;
  const left = -w * 0.5;
  const top = -B.HEIGHT * 0.5;

  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.translate(B.CENTER_X, B.CENTER_Y);
  ctx.scale(scale, scale);
  roundedRectPath(ctx, left, top + 2, w, B.HEIGHT, B.RADIUS);
  ctx.fillStyle = 'rgba(59, 40, 32, 0.14)';
  ctx.fill();
  roundedRectPath(ctx, left, top, w, B.HEIGHT, B.RADIUS);
  ctx.fillStyle = B.FILL;
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
  ctx.stroke();

  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.font = B.NAME_FONT;
  ctx.fillStyle = B.NAME_COLOR;
  ctx.fillText(badgeCache.nameText, left + B.PAD_X, 0.5);
  ctx.font = B.COUNT_FONT;
  ctx.fillStyle = B.COUNT_COLOR;
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#FFFDF9';
  const countX = left + B.PAD_X + badgeCache.nameWidth + B.GAP_PX;
  ctx.strokeText(badgeCache.countText, countX, 1);
  ctx.fillText(badgeCache.countText, countX, 1);
  ctx.restore();
}
