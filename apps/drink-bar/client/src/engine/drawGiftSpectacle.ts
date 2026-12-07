import { GIFT_SPECTACLE_LADDER, GIFT_SPECTACLE_RULES, STAGE_METRICS } from '@shared/config';
import { resolveSpectacleHitMs } from '@shared/giftStingers';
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
  /** Star night (rank 4+): night tint, twinkling stars and soft fireworks over the upper stage. */
  STAR_RANK: 4,
  NIGHT_TINT: '#1B1446',
  NIGHT_TINT_ALPHA: 0.16,
  STAR_COUNT: 36,
  STAR_COLOR: '#FFF6C8',
  STAR_AREA_H_SHARE: 0.42,
  STAR_TWINKLE_HZ: 1.4,
  STAR_MAX_R: 2.4,
  FIREWORK_INTERVAL_SEC: 1.6,
  FIREWORK_LIFE_SEC: 1.3,
  FIREWORK_SPARKS: 16,
  FIREWORK_RADIUS_PX: 70,
  FIREWORK_COLORS: ['#FFD24A', '#FF7EB6', '#70D6FF', '#C9A7F5'],
  /** Legend (rank 5): pulsing gold frame around the whole stage. */
  LEGEND_RANK: 5,
  FRAME_COLOR: '#FFD24A',
  FRAME_WIDTH_PX: 10,
  FRAME_PULSE_HZ: 0.8,
} as const;

// Per-piece random traits generated once, so the per-frame code allocates nothing.
const CONFETTI_FIELDS = 4; // x, phase, speed, spin
const CONFETTI_SEEDS = new Float32Array(SPECTACLE_FX.CONFETTI_COUNT * CONFETTI_FIELDS);
for (let i = 0; i < CONFETTI_SEEDS.length; i += 1) {
  const h = Math.sin(i * 91.7 + 13.3) * 43758.5453;
  CONFETTI_SEEDS[i] = h - Math.floor(h);
}

// Star positions (x, y share of the star area, size, twinkle phase), generated once.
const STAR_FIELDS = 4;
const STAR_SEEDS = new Float32Array(SPECTACLE_FX.STAR_COUNT * STAR_FIELDS);
for (let i = 0; i < STAR_SEEDS.length; i += 1) {
  const h = Math.sin(i * 57.31 + 4.7) * 24634.6345;
  STAR_SEEDS[i] = h - Math.floor(h);
}

/** Stable 0..1 pseudo-random value for firework slot `slot` and field `field` (no allocation, no state). */
function slotRandom(slot: number, field: number): number {
  const h = Math.sin(slot * 12.9898 + field * 78.233) * 43758.5453;
  return h - Math.floor(h);
}

function resolveSpectacleRank(spectacle: GiftSpectacle): number {
  for (let i = 0; i < GIFT_SPECTACLE_LADDER.length; i += 1) {
    if (GIFT_SPECTACLE_LADDER[i].kind === spectacle.kind) return i + 1;
  }
  return 0;
}

/**
 * 0..1 visibility of the show; 0 when not running. It fades in from its sting's hit (so the light lands on the
 * impact) and out before it ends.
 */
export function resolveSpectacleAlpha(spectacle: GiftSpectacle | null | undefined, now: number): number {
  if (!spectacle || now >= spectacle.until) return 0;
  const visibleFrom = spectacle.startedAt + resolveSpectacleHitMs(spectacle.kind);
  if (now < visibleFrom) return 0;
  const fade = GIFT_SPECTACLE_RULES.FADE_MS;
  return Math.min(1, (now - visibleFrom) / fade, (spectacle.until - now) / fade);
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

  const rank = resolveSpectacleRank(spectacle);
  if (rank >= F.STAR_RANK) drawStarNight(ctx, alpha, elapsedSec);
}

/** Night tint, twinkling stars and soft fireworks over the upper stage (behind the barista). */
function drawStarNight(ctx: CanvasRenderingContext2D, alpha: number, elapsedSec: number): void {
  const F = SPECTACLE_FX;
  const areaH = STAGE_METRICS.HEIGHT * F.STAR_AREA_H_SHARE;
  ctx.save();
  ctx.globalAlpha = alpha * F.NIGHT_TINT_ALPHA;
  ctx.fillStyle = F.NIGHT_TINT;
  ctx.fillRect(0, 0, STAGE_METRICS.WIDTH, areaH);

  ctx.fillStyle = F.STAR_COLOR;
  for (let i = 0; i < F.STAR_COUNT; i += 1) {
    const base = i * STAR_FIELDS;
    const twinkle = 0.5 + 0.5 * Math.sin(elapsedSec * Math.PI * 2 * F.STAR_TWINKLE_HZ + STAR_SEEDS[base + 3] * 6.28);
    ctx.globalAlpha = alpha * (0.35 + 0.65 * twinkle);
    ctx.beginPath();
    ctx.arc(
      STAR_SEEDS[base] * STAGE_METRICS.WIDTH,
      STAR_SEEDS[base + 1] * areaH,
      0.8 + STAR_SEEDS[base + 2] * F.STAR_MAX_R,
      0,
      Math.PI * 2
    );
    ctx.fill();
  }

  // One firework per slot at a stable random spot; the previous slot can still be fading
  const slotNow = Math.floor(elapsedSec / F.FIREWORK_INTERVAL_SEC);
  for (let slot = slotNow - 1; slot <= slotNow; slot += 1) {
    const age = elapsedSec - slot * F.FIREWORK_INTERVAL_SEC;
    if (age < 0 || age >= F.FIREWORK_LIFE_SEC) continue;
    const t = age / F.FIREWORK_LIFE_SEC;
    const cx = (0.15 + 0.7 * slotRandom(slot, 1)) * STAGE_METRICS.WIDTH;
    const cy = (0.25 + 0.5 * slotRandom(slot, 2)) * areaH;
    const radius = F.FIREWORK_RADIUS_PX * (1 - (1 - t) * (1 - t));
    ctx.globalAlpha = alpha * (1 - t);
    ctx.fillStyle = F.FIREWORK_COLORS[slot & 3];
    for (let k = 0; k < F.FIREWORK_SPARKS; k += 1) {
      const a = (Math.PI * 2 * k) / F.FIREWORK_SPARKS;
      ctx.beginPath();
      ctx.arc(cx + Math.cos(a) * radius, cy + Math.sin(a) * radius + t * t * 18, 2.2 * (1 - t * 0.5), 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

/** Legend: pulsing gold frame around the whole stage, in front of everything. */
export function drawGiftSpectacleFrame(
  ctx: CanvasRenderingContext2D,
  spectacle: GiftSpectacle | null | undefined,
  now: number,
  elapsedSec: number
): void {
  const alpha = resolveSpectacleAlpha(spectacle, now);
  if (alpha <= 0 || !spectacle || resolveSpectacleRank(spectacle) < SPECTACLE_FX.LEGEND_RANK) return;
  const F = SPECTACLE_FX;
  const pulse = 0.6 + 0.4 * Math.sin(elapsedSec * Math.PI * 2 * F.FRAME_PULSE_HZ);
  ctx.save();
  ctx.globalAlpha = alpha * pulse;
  ctx.strokeStyle = F.FRAME_COLOR;
  ctx.lineWidth = F.FRAME_WIDTH_PX;
  const inset = F.FRAME_WIDTH_PX * 0.5;
  ctx.strokeRect(inset, inset, STAGE_METRICS.WIDTH - F.FRAME_WIDTH_PX, STAGE_METRICS.HEIGHT - F.FRAME_WIDTH_PX);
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
