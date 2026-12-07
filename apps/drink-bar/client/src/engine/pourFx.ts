import { DRINK_BAR_PALETTE, POUR_FX } from '@shared/config';
import {
  CUP_BOTTOM_HALF_W,
  CUP_BOTTOM_Y,
  CUP_TOP_Y,
  clamp01,
} from './brewEffects';
import { cupHalfWidthAtY, cupSeedUnit, getCupSeed } from './cupGlassFx';

/**
 * Pouring visuals: tapered wavy stream, impact splash crown, milk swirl clouds, and soda fizz.
 * All geometry buffers are pre-allocated in typed arrays so per-frame drawing allocates nothing.
 */

const SAMPLE_COUNT = POUR_FX.STREAM_SAMPLES + 1;
const streamCenterX = new Float32Array(SAMPLE_COUNT);
const streamCenterY = new Float32Array(SAMPLE_COUNT);
const streamNormalX = new Float32Array(SAMPLE_COUNT);
const streamNormalY = new Float32Array(SAMPLE_COUNT);
const streamHalfW = new Float32Array(SAMPLE_COUNT);

/**
 * Draws a tapered, wavy pour ribbon along normalized Bezier parameter span `[tStart, tEnd]`
 * (`0 = spout`, `1 = target liquid surface`), with cartoon outline and glossy sheen.
 */
export function drawTaperedWavyPourStream(
  ctx: CanvasRenderingContext2D,
  spoutX: number,
  spoutY: number,
  ctrlX: number,
  ctrlY: number,
  impactX: number,
  impactY: number,
  liquidColor: string,
  isFastBoost: boolean,
  elapsedSec: number,
  tStart = 0,
  tEnd = 1
): void {
  const clampedStart = clamp01(tStart);
  const clampedEnd = clamp01(tEnd);
  if (clampedEnd - clampedStart <= 0.015) return;

  const n = POUR_FX.STREAM_SAMPLES;
  const startHalfW = isFastBoost ? POUR_FX.SPOUT_HALF_W_FAST : POUR_FX.SPOUT_HALF_W;
  const endHalfW = isFastBoost ? POUR_FX.IMPACT_HALF_W_FAST : POUR_FX.IMPACT_HALF_W;
  const waveSpeed = isFastBoost ? 24 : 17;
  const span = clampedEnd - clampedStart;
  const isFallingHead = clampedEnd < 0.995;
  const isDetachedTail = clampedStart > 0.015;

  for (let i = 0; i <= n; i += 1) {
    const localU = i / n;
    const t = clampedStart + localU * span;
    const omt = 1 - t;
    const bx = omt * omt * spoutX + 2 * omt * t * ctrlX + t * t * impactX;
    const by = omt * omt * spoutY + 2 * omt * t * ctrlY + t * t * impactY;

    // Quadratic Bezier tangent vector for perpendicular normal
    const tx = 2 * omt * (ctrlX - spoutX) + 2 * t * (impactX - ctrlX);
    const ty = 2 * omt * (ctrlY - spoutY) + 2 * t * (impactY - ctrlY);
    const len = Math.hypot(tx, ty) || 1;
    const nx = -ty / len;
    const ny = tx / len;

    // Traveling sine wave along the stream, damped near the spout and impact
    const envelope = Math.sin(t * Math.PI);
    const waveOffset = Math.sin(t * 9 - elapsedSec * waveSpeed) * POUR_FX.WAVE_AMP_PX * envelope;

    let halfW = startHalfW + (endHalfW - startHalfW) * t;
    if (isDetachedTail && localU < 0.22) {
      halfW *= 0.35 + (localU / 0.22) * 0.65;
    }
    if (isFallingHead && localU > 0.85) {
      halfW *= 1 - ((localU - 0.85) / 0.15) * 0.45;
    }

    streamCenterX[i] = bx + nx * waveOffset;
    streamCenterY[i] = by + ny * waveOffset;
    streamNormalX[i] = nx;
    streamNormalY[i] = ny;
    streamHalfW[i] = halfW;
  }

  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  // Build closed tapered ribbon polygon (left edge down, right edge up)
  ctx.beginPath();
  for (let i = 0; i <= n; i += 1) {
    const lx = streamCenterX[i] - streamNormalX[i] * streamHalfW[i];
    const ly = streamCenterY[i] - streamNormalY[i] * streamHalfW[i];
    if (i === 0) ctx.moveTo(lx, ly);
    else ctx.lineTo(lx, ly);
  }
  for (let i = n; i >= 0; i -= 1) {
    const rx = streamCenterX[i] + streamNormalX[i] * streamHalfW[i];
    const ry = streamCenterY[i] + streamNormalY[i] * streamHalfW[i];
    ctx.lineTo(rx, ry);
  }
  ctx.closePath();

  ctx.fillStyle = liquidColor;
  ctx.fill();
  ctx.lineWidth = 2.1;
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
  ctx.stroke();

  // Inner specular highlight along the ribbon centerline
  ctx.beginPath();
  for (let i = 0; i <= n; i += 1) {
    const hx = streamCenterX[i] - streamNormalX[i] * (streamHalfW[i] * 0.28);
    const hy = streamCenterY[i] - streamNormalY[i] * (streamHalfW[i] * 0.28);
    if (i === 0) ctx.moveTo(hx, hy);
    else ctx.lineTo(hx, hy);
  }
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.72)';
  ctx.stroke();

  // Glossy downward-moving bead dashes
  ctx.setLineDash([5, 9]);
  ctx.lineDashOffset = -(elapsedSec * (isFastBoost ? 110 : 72));
  ctx.lineWidth = 1.8;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.92)';
  ctx.stroke();
  ctx.restore();
}

/**
 * Draws a liquid crown, concentric ripples, meniscus bulge, and cup-bounded splash droplets at impact.
 */
export function drawCrownAndSplash(
  ctx: CanvasRenderingContext2D,
  impactX: number,
  surfaceY: number,
  cupCx: number,
  accentColor: string,
  isSodaFizz: boolean,
  elapsedSec: number
): void {
  const wallHalfW = Math.max(CUP_BOTTOM_HALF_W - 3.5, cupHalfWidthAtY(surfaceY) - 3.5);
  const minX = cupCx - wallHalfW;
  const maxX = cupCx + wallHalfW;
  const clampX = (x: number) => Math.max(minX, Math.min(maxX, x));

  ctx.save();

  // 1. Expanding concentric surface ripples
  for (let r = 0; r < 2; r += 1) {
    const cycle = (elapsedSec * 2.2 + r * 0.5) % 1;
    const rippleR = 3.2 + cycle * 10.5;
    const alpha = (1 - cycle) * 0.78;
    ctx.beginPath();
    ctx.ellipse(impactX, surfaceY, rippleR, 1.8 + cycle * 1.1, 0, 0, Math.PI * 2);
    ctx.strokeStyle = `rgba(255, 255, 255, ${alpha.toFixed(2)})`;
    ctx.lineWidth = 1.4;
    ctx.stroke();
  }

  // 2. Small liquid crown at the impact point
  const crownW = 5.4 + Math.sin(elapsedSec * 15) * 0.8;
  const crownH = (isSodaFizz ? 6.2 : 4.8) + Math.cos(elapsedSec * 17) * 0.9;
  ctx.beginPath();
  ctx.moveTo(clampX(impactX - crownW), surfaceY + 0.5);
  const petals = POUR_FX.CROWN_PETALS;
  for (let p = 0; p < petals; p += 1) {
    const frac = (p + 0.5) / petals;
    const tipX = clampX(impactX - crownW + frac * crownW * 2);
    const tipY = surfaceY - crownH * (0.65 + 0.35 * Math.sin(p * 1.7 + elapsedSec * 14));
    const valleyX = clampX(impactX - crownW + ((p + 1) / petals) * crownW * 2);
    ctx.lineTo(tipX, tipY);
    ctx.lineTo(valleyX, p === petals - 1 ? surfaceY + 0.5 : surfaceY - 1.2);
  }
  ctx.closePath();
  ctx.fillStyle = isSodaFizz ? 'rgba(232, 247, 250, 0.92)' : accentColor;
  ctx.fill();
  ctx.lineWidth = 1.1;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
  ctx.stroke();

  // 3. Micro splash droplets arcing strictly inside the cup width
  const count = isSodaFizz ? 7 : 5;
  for (let i = 0; i < count; i += 1) {
    const phase = (elapsedSec * 4.8 + i * 0.21) % 1;
    const dir = i % 2 === 0 ? -1 : 1;
    const spread = dir * (2.6 + i * 1.7) * phase;
    const arcY = Math.max(
      CUP_TOP_Y + 4,
      surfaceY - Math.sin(phase * Math.PI) * (isSodaFizz ? 12.0 : 8.2)
    );
    const radius = (isSodaFizz ? 2.0 : 1.65) * (1 - phase * 0.35);
    ctx.beginPath();
    ctx.arc(clampX(impactX + spread), arcY, radius, 0, Math.PI * 2);
    ctx.fillStyle = isSodaFizz ? '#E8F7FA' : accentColor;
    ctx.fill();
  }

  ctx.restore();
}

/**
 * Draws expanding/dissolving milk-swirl clouds when a second liquid pours into a two-color drink.
 * Must be called inside the cup clip path.
 */
export function drawMilkSwirlClouds(
  ctx: CanvasRenderingContext2D,
  cupCx: number,
  orderId: string,
  surfaceY: number,
  cloudColor: string,
  pourStartProgress: number,
  progress: number,
  elapsedSec: number
): void {
  const age = progress - pourStartProgress;
  if (age <= 0 || age >= POUR_FX.MILK_SWIRL_PROGRESS_SPAN) return;
  if (surfaceY >= CUP_BOTTOM_Y - 6) return;

  const life = clamp01(age / POUR_FX.MILK_SWIRL_PROGRESS_SPAN);
  // Clouds billow out quickly, then dissolve smoothly into the blended drink
  const alpha = Math.sin(Math.min(1, life * 1.4) * Math.PI * 0.5) * (1 - life) * 0.72;
  if (alpha <= 0.02) return;

  const seed = getCupSeed(orderId);
  const liquidDepth = Math.max(8, CUP_BOTTOM_Y - surfaceY);

  ctx.save();
  for (let i = 0; i < POUR_FX.MILK_SWIRL_COUNT; i += 1) {
    const driftY = surfaceY + 4 + (0.15 + 0.65 * cupSeedUnit(seed, i, 21)) * liquidDepth * (0.4 + 0.6 * life);
    const halfW = Math.max(6, cupHalfWidthAtY(driftY) - 4);
    const baseOx = (cupSeedUnit(seed, i, 22) * 2 - 1) * halfW * 0.65;
    const swirlX = cupCx + baseOx + Math.sin(elapsedSec * 3.2 + i * 1.8) * (2.5 + life * 3.2);
    const radius = (4.2 + cupSeedUnit(seed, i, 23) * 3.8) * (0.65 + life * 0.85);

    ctx.globalAlpha = alpha * (0.75 + 0.25 * cupSeedUnit(seed, i, 24));
    ctx.beginPath();
    ctx.arc(swirlX, driftY, radius, 0, Math.PI * 2);
    ctx.fillStyle = cloudColor;
    ctx.fill();
  }
  ctx.restore();
}

/**
 * Draws rising soda fizz bubbles (2x density while actively pouring soda, plus a thin surface fizz rim).
 */
export function drawEnhancedFizzBubbles(
  ctx: CanvasRenderingContext2D,
  cupCx: number,
  topY: number,
  bottomY: number,
  isPouringSoda: boolean,
  elapsedSec: number
): void {
  const span = Math.max(14, bottomY - topY);
  const count = isPouringSoda ? POUR_FX.FIZZ_COUNT_POURING : POUR_FX.FIZZ_COUNT_IDLE;
  const speed = isPouringSoda ? 1.35 : 0.92;

  ctx.save();
  for (let i = 0; i < count; i += 1) {
    const cycle = (elapsedSec * speed + i * (1 / count)) % 1;
    const bx = cupCx - 17 + ((i * 11) % 34) + Math.sin(elapsedSec * 4.5 + i) * 1.8;
    const by = bottomY - cycle * span;
    const r = (isPouringSoda ? 1.55 : 1.35) + (i % 3) * 0.65;
    ctx.beginPath();
    ctx.arc(bx, by, r, 0, Math.PI * 2);
    ctx.fillStyle = i % 3 === 0 ? 'rgba(255, 255, 255, 0.88)' : 'rgba(232, 247, 250, 0.74)';
    ctx.fill();
    if (i % 3 === 0) {
      ctx.lineWidth = 0.8;
      ctx.strokeStyle = 'rgba(78, 162, 184, 0.45)';
      ctx.stroke();
    }
  }

  // Thin fizzy foam band at the surface while soda is pouring
  if (isPouringSoda) {
    const rx = Math.max(8, cupHalfWidthAtY(topY) - 2);
    ctx.beginPath();
    ctx.ellipse(cupCx, topY, rx, 2.4, 0, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
    ctx.fill();
  }
  ctx.restore();
}
