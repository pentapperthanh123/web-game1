import { DRINK_BAR_PALETTE, FINALE_FX } from '@shared/config';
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
