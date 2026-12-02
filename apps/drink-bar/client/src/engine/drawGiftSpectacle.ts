import { GIFT_SPECTACLE_LADDER, GIFT_SPECTACLE_RULES, STAGE_METRICS } from '@shared/config';
import type { GiftSpectacle } from '@shared/types';

/** Big-gift show layers: golden light behind the barista, confetti in front (party ranks only). */
const SPECTACLE_FX = {
  WASH_COLOR: '#FFC440',
  WASH_ALPHA: 0.08,
  RAY_COLORS_GOLD: ['#FFE08A', '#FFF1C2'],
  RAY_COLORS_PARTY: ['#FFE08A', '#FFC2D6'],
  RAY_COUNT: 9,
  RAY_HALF_WIDTH_RAD: 0.07,
  RAY_LENGTH_PX: 1250,
  RAY_ALPHA: 0.2,
  RAY_SPIN_RAD_PER_SEC: 0.12,
  RAY_ORIGIN_Y: -60,
  CONFETTI_COUNT: 30,
  CONFETTI_COLORS: ['#FFD24A', '#FF7EB6', '#70D6FF', '#A8E06C', '#FFFFFF'],
  CONFETTI_FALL_PX_PER_SEC: 150,
  CONFETTI_SWAY_PX: 26,
  CONFETTI_W: 8,
  CONFETTI_H: 4.5,
} as const;

// Per-piece random traits generated once, so the per-frame code allocates nothing.
const CONFETTI_FIELDS = 4; // x, phase, speed, spin
const CONFETTI_SEEDS = new Float32Array(SPECTACLE_FX.CONFETTI_COUNT * CONFETTI_FIELDS);
for (let i = 0; i < CONFETTI_SEEDS.length; i += 1) {
  const h = Math.sin(i * 91.7 + 13.3) * 43758.5453;
  CONFETTI_SEEDS[i] = h - Math.floor(h);
}

function resolveSpectacleRank(spectacle: GiftSpectacle): number {
  for (let i = 0; i < GIFT_SPECTACLE_LADDER.length; i += 1) {
    if (GIFT_SPECTACLE_LADDER[i].kind === spectacle.kind) return i + 1;
  }
  return 0;
}

/** 0..1 visibility of the show (fades in after it starts and out before it ends); 0 when not running. */
export function resolveSpectacleAlpha(spectacle: GiftSpectacle | null | undefined, now: number): number {
  if (!spectacle || now >= spectacle.until || now < spectacle.startedAt) return 0;
  const fade = GIFT_SPECTACLE_RULES.FADE_MS;
  return Math.min(1, (now - spectacle.startedAt) / fade, (spectacle.until - now) / fade);
}

/** Crown, gold apron and confetti belong to the party ranks (shop party, honorary owner). */
export function isPartySpectacleActive(spectacle: GiftSpectacle | null | undefined, now: number): boolean {
  if (!spectacle || resolveSpectacleAlpha(spectacle, now) <= 0) return false;
  return resolveSpectacleRank(spectacle) >= GIFT_SPECTACLE_RULES.PARTY_MIN_RANK;
}

/** Warm golden wash plus slowly turning light rays from above, drawn behind the barista. */
export function drawGiftSpectacleBackdrop(
  ctx: CanvasRenderingContext2D,
  spectacle: GiftSpectacle | null | undefined,
  now: number,
  elapsedSec: number
): void {
  const alpha = resolveSpectacleAlpha(spectacle, now);
  if (alpha <= 0 || !spectacle) return;
  const F = SPECTACLE_FX;
  const rayColors = resolveSpectacleRank(spectacle) >= GIFT_SPECTACLE_RULES.PARTY_MIN_RANK ? F.RAY_COLORS_PARTY : F.RAY_COLORS_GOLD;
  const cx = STAGE_METRICS.WIDTH * 0.5;

  ctx.save();
  ctx.globalAlpha = alpha * F.WASH_ALPHA;
  ctx.fillStyle = F.WASH_COLOR;
  ctx.fillRect(0, 0, STAGE_METRICS.WIDTH, STAGE_METRICS.HEIGHT);

  ctx.globalAlpha = alpha * F.RAY_ALPHA;
  const spin = elapsedSec * F.RAY_SPIN_RAD_PER_SEC;
  for (let i = 0; i < F.RAY_COUNT; i += 1) {
    // Fan the rays over the lower half-circle (pointing down into the shop)
    const a = Math.PI * (0.08 + (0.84 * i) / (F.RAY_COUNT - 1)) + Math.sin(spin + i) * 0.05;
    ctx.fillStyle = rayColors[i % rayColors.length];
    ctx.beginPath();
    ctx.moveTo(cx, F.RAY_ORIGIN_Y);
    ctx.lineTo(cx + Math.cos(a - F.RAY_HALF_WIDTH_RAD) * F.RAY_LENGTH_PX, F.RAY_ORIGIN_Y + Math.sin(a - F.RAY_HALF_WIDTH_RAD) * F.RAY_LENGTH_PX);
    ctx.lineTo(cx + Math.cos(a + F.RAY_HALF_WIDTH_RAD) * F.RAY_LENGTH_PX, F.RAY_ORIGIN_Y + Math.sin(a + F.RAY_HALF_WIDTH_RAD) * F.RAY_LENGTH_PX);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

/** Falling confetti in front of everything, party ranks only. */
export function drawGiftSpectacleConfetti(
  ctx: CanvasRenderingContext2D,
  spectacle: GiftSpectacle | null | undefined,
  now: number,
  elapsedSec: number
): void {
  if (!isPartySpectacleActive(spectacle, now)) return;
  const alpha = resolveSpectacleAlpha(spectacle, now);
  const F = SPECTACLE_FX;
  const span = STAGE_METRICS.HEIGHT + 80;

  ctx.save();
  ctx.globalAlpha = alpha;
  for (let i = 0; i < F.CONFETTI_COUNT; i += 1) {
    const base = i * CONFETTI_FIELDS;
    const seedX = CONFETTI_SEEDS[base];
    const phase = CONFETTI_SEEDS[base + 1];
    const speed = 0.7 + CONFETTI_SEEDS[base + 2] * 0.6;
    const spin = (CONFETTI_SEEDS[base + 3] - 0.5) * 8;
    const fall = (elapsedSec * F.CONFETTI_FALL_PX_PER_SEC * speed + phase * span) % span;
    const x = seedX * STAGE_METRICS.WIDTH + Math.sin(elapsedSec * 1.3 + phase * 9) * F.CONFETTI_SWAY_PX;
    const y = fall - 60;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(elapsedSec * spin);
    // Squash on one axis so each piece flutters as it turns
    ctx.scale(1, Math.cos(elapsedSec * (3 + speed * 2) + phase * 6));
    ctx.fillStyle = F.CONFETTI_COLORS[i % F.CONFETTI_COLORS.length];
    ctx.fillRect(-F.CONFETTI_W * 0.5, -F.CONFETTI_H * 0.5, F.CONFETTI_W, F.CONFETTI_H);
    ctx.restore();
  }
  ctx.restore();
}
