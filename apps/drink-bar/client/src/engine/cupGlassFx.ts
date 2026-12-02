import { CUP_FX } from '@shared/config';
import {
  CUP_BOTTOM_HALF_W,
  CUP_BOTTOM_Y,
  CUP_HEIGHT,
  CUP_TOP_HALF_W,
  CUP_TOP_Y,
  clamp01,
} from './brewEffects';

/**
 * Glass, liquid depth and condensation layers of the brewing cup. Everything here is allocation-free per frame:
 * gradients are built once (unit gradients scaled with the canvas transform), random traits come from a cached
 * per-order seed, and no strings are built while drawing.
 */

// ---------------------------------------------------------------------------------------------------------------
// Cached unit gradients (drawn with translate + scale so one gradient serves every size and position)
// ---------------------------------------------------------------------------------------------------------------

export type UnitGradientKind =
  | 'LIQUID_DEPTH'
  | 'ROAST_COFFEE'
  | 'ROAST_CACAO'
  | 'SUGAR_BOTTOM'
  | 'ICED_CARAMEL_DEPTH'
  | 'AURA_GOLD'
  | 'AURA_SOFT'
  | 'COASTER_GLOW'
  | 'COASTER_GLOW_GOLD';

const unitGradientCache = new Map<UnitGradientKind, CanvasGradient>();
const colorFadeGradientCache = new Map<string, CanvasGradient>();
let scratchCtx: CanvasRenderingContext2D | null = null;

function getScratchCtx(): CanvasRenderingContext2D | null {
  if (scratchCtx) return scratchCtx;
  if (typeof document === 'undefined') return null;
  scratchCtx = document.createElement('canvas').getContext('2d');
  return scratchCtx;
}

function buildUnitGradient(kind: UnitGradientKind): CanvasGradient | null {
  const g = getScratchCtx();
  if (!g) return null;
  switch (kind) {
    case 'LIQUID_DEPTH': {
      // Vertical 0 (surface) .. 1 (cup floor): clear at the top, darker and warmer toward the bottom
      const grad = g.createLinearGradient(0, 0, 0, 1);
      grad.addColorStop(0, 'rgba(255, 255, 255, 0.10)');
      grad.addColorStop(0.18, 'rgba(255, 255, 255, 0)');
      grad.addColorStop(1, `rgba(59, 40, 32, ${CUP_FX.DEPTH_BOTTOM_ALPHA})`);
      return grad;
    }
    case 'ROAST_COFFEE': {
      const grad = g.createLinearGradient(0, 0, 0, 1);
      grad.addColorStop(0, 'rgba(138, 86, 48, 0.22)');
      grad.addColorStop(1, 'rgba(42, 20, 10, 0.36)');
      return grad;
    }
    case 'ROAST_CACAO': {
      const grad = g.createLinearGradient(0, 0, 0, 1);
      grad.addColorStop(0, 'rgba(168, 108, 72, 0.24)');
      grad.addColorStop(1, 'rgba(66, 30, 14, 0.38)');
      return grad;
    }
    case 'SUGAR_BOTTOM': {
      const grad = g.createLinearGradient(0, 0, 0, 1);
      grad.addColorStop(0, 'rgba(116, 66, 36, 0)');
      grad.addColorStop(1, 'rgba(116, 66, 36, 0.34)');
      return grad;
    }
    case 'ICED_CARAMEL_DEPTH': {
      const grad = g.createLinearGradient(0, 0, 0, 1);
      grad.addColorStop(0, 'rgba(255, 236, 210, 0.14)');
      grad.addColorStop(1, 'rgba(88, 48, 20, 0.26)');
      return grad;
    }
    case 'AURA_GOLD': {
      const grad = g.createRadialGradient(0, 0, 10 / 54, 0, 0, 1);
      grad.addColorStop(0, 'rgba(247, 201, 91, 0.42)');
      grad.addColorStop(1, 'rgba(247, 201, 91, 0)');
      return grad;
    }
    case 'AURA_SOFT': {
      const grad = g.createRadialGradient(0, 0, 10 / 44, 0, 0, 1);
      grad.addColorStop(0, 'rgba(255, 249, 214, 0.34)');
      grad.addColorStop(1, 'rgba(255, 249, 214, 0)');
      return grad;
    }
    case 'COASTER_GLOW': {
      const grad = g.createRadialGradient(0, 0, 12 / 37, 0, 0, 1);
      grad.addColorStop(0, 'rgba(255, 235, 170, 0.52)');
      grad.addColorStop(1, 'rgba(255, 235, 170, 0)');
      return grad;
    }
    case 'COASTER_GLOW_GOLD': {
      const grad = g.createRadialGradient(0, 0, 12 / 37, 0, 0, 1);
      grad.addColorStop(0, 'rgba(247, 201, 91, 0.45)');
      grad.addColorStop(1, 'rgba(255, 235, 170, 0)');
      return grad;
    }
  }
}

function getUnitGradient(kind: UnitGradientKind): CanvasGradient | null {
  const cached = unitGradientCache.get(kind);
  if (cached) return cached;
  const built = buildUnitGradient(kind);
  if (built) unitGradientCache.set(kind, built);
  return built;
}

/** Fills a rectangle with a cached vertical unit gradient stretched to (x, y, w, h). */
export function fillVerticalUnitGradient(
  ctx: CanvasRenderingContext2D,
  kind: UnitGradientKind,
  x: number,
  y: number,
  w: number,
  h: number
): void {
  const grad = getUnitGradient(kind);
  if (!grad || h <= 0) return;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(1, h);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, 1);
  ctx.restore();
}

/** Fills a rectangle with a cached vertical fade from transparent (top) to `color` (bottom). */
export function fillVerticalColorFade(
  ctx: CanvasRenderingContext2D,
  color: string,
  x: number,
  y: number,
  w: number,
  h: number
): void {
  if (h <= 0) return;
  let grad = colorFadeGradientCache.get(color);
  if (!grad) {
    const g = getScratchCtx();
    if (!g) return;
    grad = g.createLinearGradient(0, 0, 0, 1);
    grad.addColorStop(0, 'rgba(255, 255, 255, 0)');
    grad.addColorStop(1, color);
    colorFadeGradientCache.set(color, grad);
  }
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(1, h);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, 1);
  ctx.restore();
}

/** Fills a flattened ellipse (rx x ry) at (cx, cy) with a cached radial unit gradient of radius `radius`. */
export function fillRadialUnitGradientEllipse(
  ctx: CanvasRenderingContext2D,
  kind: UnitGradientKind,
  cx: number,
  cy: number,
  radius: number,
  rx: number,
  ry: number
): void {
  const grad = getUnitGradient(kind);
  if (!grad || radius <= 0) return;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(radius, radius);
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.ellipse(0, 0, rx / radius, ry / radius, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/** Fills a circle with a cached radial unit gradient. */
export function fillRadialUnitGradientCircle(
  ctx: CanvasRenderingContext2D,
  kind: UnitGradientKind,
  cx: number,
  cy: number,
  radius: number
): void {
  fillRadialUnitGradientEllipse(ctx, kind, cx, cy, radius, radius, radius);
}

// ---------------------------------------------------------------------------------------------------------------
// Per-order random traits
// ---------------------------------------------------------------------------------------------------------------

let cachedSeedOrderId = '';
let cachedSeed = 0;

/** Stable 32-bit seed of an order id (hashed once per order, not once per frame). */
export function getCupSeed(orderId: string): number {
  if (orderId === cachedSeedOrderId) return cachedSeed;
  let h = 2166136261;
  for (let i = 0; i < orderId.length; i += 1) {
    h ^= orderId.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  cachedSeedOrderId = orderId;
  cachedSeed = h >>> 0;
  return cachedSeed;
}

/** Deterministic 0..1 value for (seed, index, channel). */
export function cupSeedUnit(seed: number, index: number, channel: number): number {
  let x = seed ^ Math.imul(index + 1, 0x9e3779b1) ^ Math.imul(channel + 1, 0x85ebca6b);
  x = Math.imul(x ^ (x >>> 15), 0xc2b2ae35);
  return ((x ^ (x >>> 13)) >>> 0) / 4294967296;
}

/** Half width of the cup's inside at height `y`. */
export function cupHalfWidthAtY(y: number): number {
  const t = clamp01((y - CUP_TOP_Y) / CUP_HEIGHT);
  return CUP_TOP_HALF_W + (CUP_BOTTOM_HALF_W - CUP_TOP_HALF_W) * t;
}

// ---------------------------------------------------------------------------------------------------------------
// Liquid: depth shading and a lit surface (call inside the cup clip, after the liquid layers, before ice)
// ---------------------------------------------------------------------------------------------------------------

export function drawLiquidDepthAndSurface(ctx: CanvasRenderingContext2D, cupCx: number, surfaceY: number): void {
  if (surfaceY >= CUP_BOTTOM_Y - 2) return;
  fillVerticalUnitGradient(
    ctx,
    'LIQUID_DEPTH',
    cupCx - CUP_TOP_HALF_W - 2,
    surfaceY,
    CUP_TOP_HALF_W * 2 + 4,
    CUP_BOTTOM_Y - surfaceY + 2
  );

  // Surface plane seen slightly from above: a pale ellipse with a bright lip on its front edge
  const rx = cupHalfWidthAtY(surfaceY) - 1.5;
  ctx.save();
  ctx.beginPath();
  ctx.ellipse(cupCx, surfaceY, rx, CUP_FX.SURFACE_RY, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.16)';
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(cupCx, surfaceY, rx, CUP_FX.SURFACE_RY, 0, 0.15, Math.PI - 0.15);
  ctx.lineWidth = 1.2;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.62)';
  ctx.stroke();
  ctx.restore();
}

// ---------------------------------------------------------------------------------------------------------------
// Glass: curved highlights, rim light and a base reflection (drawn over the drink)
// ---------------------------------------------------------------------------------------------------------------

export function drawGlassSheen(ctx: CanvasRenderingContext2D, cupCx: number): void {
  ctx.save();
  ctx.lineCap = 'round';

  // Long curved highlight on the left wall
  ctx.beginPath();
  ctx.moveTo(cupCx - CUP_TOP_HALF_W + 6, CUP_TOP_Y + 8);
  ctx.quadraticCurveTo(cupCx - CUP_TOP_HALF_W + 2.5, CUP_TOP_Y + CUP_HEIGHT * 0.5, cupCx - CUP_BOTTOM_HALF_W + 4.5, CUP_BOTTOM_Y - 10);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.46)';
  ctx.lineWidth = 3.6;
  ctx.stroke();
  // Short dash under it: the break in a real reflection
  ctx.beginPath();
  ctx.moveTo(cupCx - CUP_TOP_HALF_W + 7.5, CUP_TOP_Y + 4);
  ctx.lineTo(cupCx - CUP_TOP_HALF_W + 7, CUP_TOP_Y + 6.5);
  ctx.lineWidth = 2.4;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.7)';
  ctx.stroke();

  // Thin highlight on the right wall
  ctx.beginPath();
  ctx.moveTo(cupCx + CUP_TOP_HALF_W - 5.5, CUP_TOP_Y + 12);
  ctx.quadraticCurveTo(cupCx + CUP_TOP_HALF_W - 3, CUP_TOP_Y + CUP_HEIGHT * 0.55, cupCx + CUP_BOTTOM_HALF_W - 5, CUP_BOTTOM_Y - 14);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.34)';
  ctx.lineWidth = 1.8;
  ctx.stroke();

  // Soft light along the base
  ctx.beginPath();
  ctx.ellipse(cupCx, CUP_BOTTOM_Y - 3.2, CUP_BOTTOM_HALF_W - 5, 1.6, 0, Math.PI * 1.05, Math.PI * 1.95);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.4)';
  ctx.lineWidth = 1.4;
  ctx.stroke();
  ctx.restore();
}

/** Bright back arc of an open cup mouth: the rim catching light. */
export function drawRimLight(ctx: CanvasRenderingContext2D, cupCx: number): void {
  ctx.save();
  ctx.beginPath();
  ctx.ellipse(cupCx, CUP_TOP_Y, CUP_TOP_HALF_W - 2, 3.2, 0, Math.PI * 1.08, Math.PI * 1.92);
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.78)';
  ctx.stroke();
  ctx.restore();
}

// ---------------------------------------------------------------------------------------------------------------
// Condensation: droplets sweating on a cold cup, sliding slowly down the glass
// ---------------------------------------------------------------------------------------------------------------

/**
 * @param startProgress progress where the cup starts to sweat (right after the ice)
 * @param isIced        iced cups sweat more than cold drinks served without ice
 */
export function drawCupCondensation(
  ctx: CanvasRenderingContext2D,
  cupCx: number,
  orderId: string,
  progress: number,
  startProgress: number,
  isIced: boolean,
  elapsedSec: number
): void {
  const fade = clamp01((progress - startProgress) / CUP_FX.DROP_FADE_IN_PROGRESS);
  if (fade <= 0.02) return;
  const seed = getCupSeed(orderId);
  const count = isIced ? CUP_FX.DROP_COUNT_ICED : CUP_FX.DROP_COUNT_PLAIN;
  const trackTop = CUP_TOP_Y + 9;
  const trackSpan = CUP_HEIGHT - 20;

  ctx.save();
  for (let i = 0; i < count; i += 1) {
    const r = CUP_FX.DROP_MIN_R + cupSeedUnit(seed, i, 10) * (CUP_FX.DROP_MAX_R - CUP_FX.DROP_MIN_R);
    const startFrac = cupSeedUnit(seed, i, 11);
    const speed = 0.35 + cupSeedUnit(seed, i, 12) * 0.9;
    // Each drop sits still for a while, then slides down (its cycle is split into rest and glide)
    const cycle = (startFrac + (elapsedSec * speed * CUP_FX.DROP_SLIDE_PX_PER_SEC) / trackSpan) % 1;
    const glide = clamp01((cycle - 0.55) / 0.45);
    const y = trackTop + (cycle < 0.55 ? cycle / 0.55 : 1) * trackSpan * 0.55 + glide * trackSpan * 0.45;
    const wall = cupHalfWidthAtY(y) - 3.2;
    const x = cupCx + (cupSeedUnit(seed, i, 13) * 2 - 1) * wall;
    const stretch = 1 + glide * 1.2;

    ctx.globalAlpha = fade * (0.55 + 0.4 * cupSeedUnit(seed, i, 14));
    ctx.beginPath();
    ctx.ellipse(x, y, r, r * 1.25 * stretch, 0, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.3)';
    ctx.fill();
    ctx.lineWidth = 0.8;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(x - r * 0.35, y - r * 0.4 * stretch, r * 0.32, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
    ctx.fill();
  }
  ctx.restore();
}
