import { DRINK_BAR_PALETTE, FINALE_FX } from '@shared/config';
import type { RecipePipelineType } from '@shared/types';
import {
  CUP_BOTTOM_HALF_W,
  CUP_BOTTOM_Y,
  CUP_TOP_HALF_W,
  CUP_TOP_Y,
  clamp01,
} from './brewEffects';

/**
 * Finale animations (90..100% and SHOWCASE): lid pop overshoot, straw spring bounce,
 * full-cup+lid shine sweep, and gentle showcase rock with orbiting sparkles.
 */

/** Computes vertical Y offset for the dome lid drop with a crisp snap overshoot at impact. */
export function resolveLidPopOffsetY(dropFactor: number): number {
  const t = clamp01(dropFactor);
  const eased = t * t * (3 - 2 * t);
  const overshoot = Math.sin(t * Math.PI) * FINALE_FX.LID_POP_OVERSHOOT_PX * t;
  return -(1 - eased) * FINALE_FX.LID_DROP_HEIGHT_PX + overshoot;
}

/** Computes vertical Y offset for the straw insertion with 2-3 damped spring bounces. */
export function resolveStrawSpringOffsetY(insertProgress: number): number {
  const t = clamp01(insertProgress);
  if (t >= 1) return 0;
  // Fast plunge in first 45%, then 2.5 decaying bounces around 0
  if (t < 0.45) {
    const p = t / 0.45;
    return -(1 - p * p) * FINALE_FX.STRAW_SLIDE_PX;
  }
  const bounceT = (t - 0.45) / 0.55;
  const decay = (1 - bounceT) * (1 - bounceT);
  return -Math.abs(Math.sin(bounceT * Math.PI * FINALE_FX.STRAW_BOUNCE_FREQ)) * 6.5 * decay;
}

/** Draws a diagonal shine sweep across both the cup body and dome lid, plus a rim edge glint. */
export function drawCupAndLidShineSweep(
  ctx: CanvasRenderingContext2D,
  cupCx: number,
  sweepRatio: number
): void {
  const t = clamp01(sweepRatio);
  const shineX = cupCx - CUP_TOP_HALF_W - 6 + t * (CUP_TOP_HALF_W * 2 + 28);

  ctx.save();
  // Clip to cup + dome lid silhouette so the shine sweeps seamlessly over both
  ctx.beginPath();
  ctx.arc(cupCx, CUP_TOP_Y - 1, CUP_TOP_HALF_W + 1, Math.PI, 0, false);
  ctx.lineTo(cupCx + CUP_BOTTOM_HALF_W + 1, CUP_BOTTOM_Y);
  ctx.lineTo(cupCx - CUP_BOTTOM_HALF_W - 1, CUP_BOTTOM_Y);
  ctx.closePath();
  ctx.clip();

  ctx.fillStyle = 'rgba(255, 255, 255, 0.36)';
  ctx.beginPath();
  ctx.moveTo(shineX - 8, CUP_TOP_Y - 24);
  ctx.lineTo(shineX + 5, CUP_TOP_Y - 24);
  ctx.lineTo(shineX - 15, CUP_BOTTOM_Y + 2);
  ctx.lineTo(shineX - 28, CUP_BOTTOM_Y + 2);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // Crisp 4-point glint star on the lid rim edge near peak of sweep
  const glintAlpha = Math.sin(t * Math.PI);
  if (glintAlpha > 0.15) {
    const gx = cupCx + CUP_TOP_HALF_W - 2;
    const gy = CUP_TOP_Y - 3;
    const r = 4.6 * glintAlpha;
    ctx.save();
    ctx.globalAlpha = glintAlpha;
    ctx.fillStyle = '#FFFDF5';
    ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(gx, gy - r);
    ctx.quadraticCurveTo(gx, gy, gx + r, gy);
    ctx.quadraticCurveTo(gx, gy, gx, gy + r);
    ctx.quadraticCurveTo(gx, gy, gx - r, gy);
    ctx.quadraticCurveTo(gx, gy, gx, gy - r);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }
}

/** Gentle +-4 deg showcase rocking angle (0 during catalog capture so menu thumbnails stay upright). */
export function resolveShowcaseRockRad(isShowcase: boolean, isCatalogCapture: boolean, elapsedSec: number): number {
  if (!isShowcase || isCatalogCapture) return 0;
  return Math.sin(elapsedSec * FINALE_FX.SHOWCASE_ROCK_SPEED) * FINALE_FX.SHOWCASE_ROCK_RAD;
}

/** Draws subtle orbiting 4-point sparkles around a raised SHOWCASE cup. */
export function drawShowcaseSparkles(
  ctx: CanvasRenderingContext2D,
  cupCx: number,
  elapsedSec: number
): void {
  ctx.save();
  ctx.fillStyle = '#FFE99A';
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
  ctx.lineWidth = 1.0;

  for (let i = 0; i < FINALE_FX.SHOWCASE_SPARKLE_COUNT; i += 1) {
    const cycle = (elapsedSec * 1.15 + i * 0.25) % 1;
    const alpha = Math.sin(cycle * Math.PI) * 0.9;
    if (alpha <= 0.1) continue;
    const side = i % 2 === 0 ? -1 : 1;
    const sx = cupCx + side * (CUP_TOP_HALF_W + 6 + (i < 2 ? 2 : 7));
    const sy = CUP_TOP_Y + 8 + i * 11 - cycle * 8;
    const r = 2.8 * Math.sin(cycle * Math.PI);

    ctx.globalAlpha = alpha;
    ctx.beginPath();
    ctx.moveTo(sx, sy - r);
    ctx.quadraticCurveTo(sx, sy, sx + r, sy);
    ctx.quadraticCurveTo(sx, sy, sx, sy + r);
    ctx.quadraticCurveTo(sx, sy, sx - r, sy);
    ctx.quadraticCurveTo(sx, sy, sx, sy - r);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();
}

const SHOWCASE_AURA_PALETTE = {
  SIGNATURE_HALO_INNER: 'rgba(255, 224, 120, 0.42)',
  SIGNATURE_HALO_OUTER: 'rgba(255, 224, 120, 0)',
  STEAM_COLOR: '#FFF6EA',
  COFFEE_HEART: '#F48BA3',
  SODA_BUBBLES: ['#70D6FF', '#FF7EB6', '#FFD166'] as readonly string[],
  MIST_COLOR: '#EAF9FF',
  CITRUS_DROPS: ['#FFD166', '#FF8FA3', '#A8E06C'] as readonly string[],
} as const;

function drawMiniShowcaseHeart(ctx: CanvasRenderingContext2D, cx: number, cy: number, s: number, color: string): void {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(cx, cy + s * 0.35);
  ctx.bezierCurveTo(cx - s * 0.65, cy - s * 0.2, cx - s * 0.35, cy - s * 0.8, cx, cy - s * 0.35);
  ctx.bezierCurveTo(cx + s * 0.35, cy - s * 0.8, cx + s * 0.65, cy - s * 0.2, cx, cy + s * 0.35);
  ctx.fill();
}

function drawCoffeeAromaShowcase(ctx: CanvasRenderingContext2D, cupCx: number, elapsedSec: number, isHot: boolean): void {
  const count = isHot ? 4 : 3;
  for (let i = 0; i < count; i += 1) {
    const cycle = (elapsedSec * 0.85 + i * 0.28) % 1;
    const alpha = Math.sin(cycle * Math.PI) * 0.72;
    if (alpha <= 0.08) continue;
    const baseX = cupCx + (i - (count - 1) * 0.5) * 14 + Math.sin(elapsedSec * 4 + i) * 3;
    const baseY = CUP_TOP_Y - 10 - cycle * 26;
    ctx.globalAlpha = alpha;
    if (i === 1) {
      drawMiniShowcaseHeart(ctx, baseX, baseY, 7.5, SHOWCASE_AURA_PALETTE.COFFEE_HEART);
    } else {
      ctx.strokeStyle = SHOWCASE_AURA_PALETTE.STEAM_COLOR;
      ctx.lineWidth = 2.2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(baseX, baseY + 6);
      ctx.quadraticCurveTo(baseX - 4, baseY, baseX + 2, baseY - 6);
      ctx.stroke();
    }
  }
}

function drawSodaFizzShowcase(ctx: CanvasRenderingContext2D, cupCx: number, elapsedSec: number): void {
  const colors = SHOWCASE_AURA_PALETTE.SODA_BUBBLES;
  for (let i = 0; i < 6; i += 1) {
    const cycle = (elapsedSec * 1.45 + i * 0.19) % 1;
    const alpha = Math.sin(cycle * Math.PI) * 0.85;
    if (alpha <= 0.08) continue;
    const side = i % 2 === 0 ? -1 : 1;
    const bx = cupCx + side * (CUP_TOP_HALF_W + 4 + (i % 3) * 5) + Math.sin(cycle * 6 + i) * 3;
    const by = CUP_TOP_Y + 42 - cycle * 58;
    ctx.globalAlpha = alpha;
    ctx.fillStyle = colors[i % colors.length];
    ctx.beginPath();
    ctx.arc(bx, by, 2.2 + (i % 2) * 1.2, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawChilledMistShowcase(ctx: CanvasRenderingContext2D, cupCx: number, elapsedSec: number): void {
  for (let i = 0; i < 4; i += 1) {
    const cycle = (elapsedSec * 0.7 + i * 0.25) % 1;
    const alpha = Math.sin(cycle * Math.PI) * 0.55;
    if (alpha <= 0.06) continue;
    const side = i % 2 === 0 ? -1 : 1;
    const mx = cupCx + side * (CUP_TOP_HALF_W + 6 + (i % 2) * 4);
    const my = CUP_TOP_Y + 26 + i * 10 - cycle * 14;
    ctx.globalAlpha = alpha;
    ctx.fillStyle = SHOWCASE_AURA_PALETTE.MIST_COLOR;
    ctx.beginPath();
    ctx.ellipse(mx, my, 7 + cycle * 4, 4 + cycle * 2, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawFruitSplashShowcase(ctx: CanvasRenderingContext2D, cupCx: number, elapsedSec: number): void {
  const colors = SHOWCASE_AURA_PALETTE.CITRUS_DROPS;
  for (let i = 0; i < 5; i += 1) {
    const cycle = (elapsedSec * 1.25 + i * 0.2) % 1;
    const alpha = Math.sin(cycle * Math.PI) * 0.85;
    if (alpha <= 0.08) continue;
    const angle = -Math.PI * 0.82 + (i / 4) * Math.PI * 0.64;
    const dist = 24 + cycle * 18;
    const dx = cupCx + Math.cos(angle) * dist;
    const dy = CUP_TOP_Y + 6 + Math.sin(angle) * dist;
    ctx.globalAlpha = alpha;
    ctx.fillStyle = colors[i % colors.length];
    ctx.beginPath();
    ctx.arc(dx, dy, 2.4, 0, Math.PI * 2);
    ctx.fill();
  }
}

/** Recipe-themed aura around a completed SHOWCASE cup (steam hearts, fizz bubbles, chilled mist, or citrus drops). */
export function drawRecipeShowcaseAura(
  ctx: CanvasRenderingContext2D,
  cupCx: number,
  recipeType: RecipePipelineType,
  isHot: boolean,
  isSignature: boolean,
  elapsedSec: number
): void {
  ctx.save();
  if (isSignature) {
    const pulse = 0.92 + 0.08 * Math.sin(elapsedSec * 4.5);
    const halo = ctx.createRadialGradient(cupCx, CUP_TOP_Y + 34, 8, cupCx, CUP_TOP_Y + 34, 52 * pulse);
    halo.addColorStop(0, SHOWCASE_AURA_PALETTE.SIGNATURE_HALO_INNER);
    halo.addColorStop(1, SHOWCASE_AURA_PALETTE.SIGNATURE_HALO_OUTER);
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(cupCx, CUP_TOP_Y + 34, 52 * pulse, 0, Math.PI * 2);
    ctx.fill();
  }

  switch (recipeType) {
    case 'coffee':
    case 'cacao':
      drawCoffeeAromaShowcase(ctx, cupCx, elapsedSec, isHot);
      break;
    case 'soda':
      drawSodaFizzShowcase(ctx, cupCx, elapsedSec);
      break;
    case 'matcha':
    case 'milktea_boba':
      drawChilledMistShowcase(ctx, cupCx, elapsedSec);
      break;
    case 'fruit_tea':
    case 'juice_smoothie':
      drawFruitSplashShowcase(ctx, cupCx, elapsedSec);
      break;
  }
  ctx.restore();
}
