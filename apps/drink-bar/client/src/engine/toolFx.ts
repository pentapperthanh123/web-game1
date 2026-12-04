import { TOOL_FX } from '@shared/config';

/**
 * Tool-station visual polish: matcha whisk foam droplets, juicer pitcher splashes,
 * and shaker frost/condensation + cold mist wisps. Allocation-free per frame.
 */

/**
 * Draws popping micro-bubbles on the matcha foam surface and small green/white foam droplets
 * flying out of the chawan rim and falling back.
 */
export function drawMatchaWhiskFoamFx(
  ctx: CanvasRenderingContext2D,
  cx: number,
  topY: number,
  elapsedSec: number,
  isFastBoost: boolean
): void {
  const speed = isFastBoost ? 3.2 : 2.2;
  ctx.save();

  // Popping micro-bubbles on the chawan foam surface
  for (let i = 0; i < TOOL_FX.MATCHA_BUBBLE_COUNT; i += 1) {
    const cycle = (elapsedSec * 1.9 + i * 0.25) % 1;
    const bx = cx - 12 + i * 8 + Math.sin(elapsedSec * 3 + i) * 1.5;
    const by = topY - 0.5 + (i % 2 === 0 ? -1.2 : 1.2);
    const r = 1.2 + cycle * 2.1;
    ctx.globalAlpha = (1 - cycle) * 0.85;
    ctx.beginPath();
    ctx.arc(bx, by, r, 0, Math.PI * 2);
    ctx.strokeStyle = '#F2FAE9';
    ctx.lineWidth = 1.1;
    ctx.stroke();
  }

  // Tiny foam droplets arcing up from the whisk and falling back into the bowl
  for (let i = 0; i < TOOL_FX.MATCHA_DROPLET_COUNT; i += 1) {
    const phase = (elapsedSec * speed + i * 0.19) % 1;
    const dir = i % 2 === 0 ? -1 : 1;
    const spread = dir * (4 + i * 3.1) * phase;
    const arcY = topY - 2 - Math.sin(phase * Math.PI) * (9 + (i % 3) * 2.5);
    const r = (1.6 - phase * 0.5) * (i % 2 === 0 ? 1 : 0.85);
    ctx.globalAlpha = 0.9 * (1 - phase * 0.3);
    ctx.beginPath();
    ctx.arc(cx + spread, arcY, r, 0, Math.PI * 2);
    ctx.fillStyle = i % 2 === 0 ? '#E8F7DC' : '#9FD48B';
    ctx.fill();
  }

  ctx.restore();
}

/**
 * Draws fruit-colored splash droplets and a pulsing surface ripple in the juicer's measuring pitcher.
 */
export function drawJuicerSplashFx(
  ctx: CanvasRenderingContext2D,
  catchX: number,
  catchY: number,
  accentColor: string,
  elapsedSec: number
): void {
  ctx.save();

  // Pulsing surface ripple inside the pitcher
  const rippleCycle = (elapsedSec * 2.6) % 1;
  ctx.globalAlpha = (1 - rippleCycle) * 0.78;
  ctx.beginPath();
  ctx.ellipse(catchX, catchY, 2.5 + rippleCycle * 6.5, 1.3 + rippleCycle * 0.9, 0, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.9)';
  ctx.lineWidth = 1.3;
  ctx.stroke();

  // Fruit-colored splash droplets hopping out of the pitcher rim
  for (let i = 0; i < TOOL_FX.JUICER_SPLASH_COUNT; i += 1) {
    const phase = (elapsedSec * 3.8 + i * 0.2) % 1;
    const dir = i % 2 === 0 ? -1 : 1;
    const dx = dir * (2.2 + i * 1.4) * phase;
    const dy = -Math.sin(phase * Math.PI) * (6.5 + (i % 2) * 2.2);
    ctx.globalAlpha = 0.92 * (1 - phase * 0.35);
    ctx.beginPath();
    ctx.arc(catchX + dx, catchY + dy, 1.45 * (1 - phase * 0.3), 0, Math.PI * 2);
    ctx.fillStyle = accentColor;
    ctx.fill();
  }

  ctx.restore();
}

/**
 * Draws a frosted chill mist & condensation droplets on the shaker body while shaking,
 * and rising cold mist wisps when the shaker lid is opened.
 */
export function drawShakerFrostAndMist(
  ctx: CanvasRenderingContext2D,
  isShaking: boolean,
  isLidOff: boolean,
  elapsedSec: number
): void {
  ctx.save();

  if (isShaking) {
    // Faint frost sheen: light enough that the drink keeps its own colour (a red juice must not turn pink)
    ctx.fillStyle = 'rgba(225, 245, 255, 0.12)';
    ctx.fillRect(-11, -6, 22, 26);

    // Chilled condensation beads on the shaker wall
    for (let i = 0; i < TOOL_FX.SHAKER_DROP_COUNT; i += 1) {
      const dx = -7.5 + i * 3.8;
      const dy = -2 + ((i * 7) % 16);
      ctx.beginPath();
      ctx.arc(dx, dy, 1.15, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
      ctx.fill();
    }
  }

  if (isLidOff) {
    // Rising cold mist wisps escaping from the open shaker mouth
    ctx.lineCap = 'round';
    ctx.lineWidth = 2.0;
    for (let i = 0; i < TOOL_FX.SHAKER_MIST_WISPS; i += 1) {
      const cycle = (elapsedSec * 0.95 + i * 0.33) % 1;
      const alpha = Math.sin(cycle * Math.PI) * 0.62;
      if (alpha <= 0.05) continue;
      const mx = (i - 1) * 6 + Math.sin(elapsedSec * 3.5 + i) * 2.2;
      const my = -18 - cycle * 16;
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = 'rgba(235, 248, 255, 0.95)';
      ctx.beginPath();
      ctx.moveTo(mx, my + 5);
      ctx.quadraticCurveTo(mx + 2.5, my, mx - 1.5, my - 5);
      ctx.stroke();
    }
  }

  ctx.restore();
}

/** Shaker body interior (shaker-local px): wall half-width that the clip trims, sloshing wave, froth, ice. */
const SHAKEN = {
  HALF_W: 14,
  WAVE_STEP_PX: 3.5,
  TILT_PX: 3.5,
  TILT_RAD_PER_SEC: 24,
  RIPPLE_PX: 1.4,
  RIPPLE_PER_PX: 0.45,
  RIPPLE_RAD_PER_SEC: 30,
  FOAM_PX: 5,
  FOAM_PULSE_PX: 0.8,
  OUTLINE: 'rgba(59, 40, 32, 0.35)',
  ICE_FILL: 'rgba(232, 248, 255, 0.78)',
  SWIRL: 'rgba(255, 255, 255, 0.3)',
  SPEED_LINE_DARK: 'rgba(59, 40, 32, 0.55)',
  SPEED_LINE_LIGHT: 'rgba(255, 255, 255, 0.9)',
} as const;

function shakenSurfaceY(x: number, surfaceY: number, elapsedSec: number): number {
  const tilt = Math.sin(elapsedSec * SHAKEN.TILT_RAD_PER_SEC) * SHAKEN.TILT_PX * (x / SHAKEN.HALF_W);
  const ripple = Math.sin(x * SHAKEN.RIPPLE_PER_PX + elapsedSec * SHAKEN.RIPPLE_RAD_PER_SEC) * SHAKEN.RIPPLE_PX;
  return surfaceY - tilt + ripple;
}

/** Wavy surface from left to right, shifted down by `offsetY`; the path is left open for the caller to close. */
function traceShakenSurface(ctx: CanvasRenderingContext2D, surfaceY: number, offsetY: number, elapsedSec: number): void {
  ctx.moveTo(-SHAKEN.HALF_W, shakenSurfaceY(-SHAKEN.HALF_W, surfaceY, elapsedSec) + offsetY);
  for (let x = -SHAKEN.HALF_W + SHAKEN.WAVE_STEP_PX; x <= SHAKEN.HALF_W; x += SHAKEN.WAVE_STEP_PX) {
    ctx.lineTo(x, shakenSurfaceY(x, surfaceY, elapsedSec) + offsetY);
  }
}

/**
 * Inside of a shaker being shaken (call with the body clipped): the drink in its own colour with a sloshing,
 * rippling surface, a swirl and air bubbles churning through it, a band of froth in the drink's foam colour
 * and ice cubes tumbling on top. `surfaceY` is the resting surface, `bottomY` the inside of the base.
 */
export function drawShakenShakerContents(
  ctx: CanvasRenderingContext2D,
  liquidColor: string,
  foamColor: string,
  surfaceY: number,
  bottomY: number,
  elapsedSec: number
): void {
  ctx.save();
  const depth = bottomY - surfaceY;

  ctx.beginPath();
  traceShakenSurface(ctx, surfaceY, 0, elapsedSec);
  ctx.lineTo(SHAKEN.HALF_W, bottomY);
  ctx.lineTo(-SHAKEN.HALF_W, bottomY);
  ctx.closePath();
  ctx.fillStyle = liquidColor;
  ctx.fill();

  // Swirl churning through the drink
  const swirl = Math.sin(elapsedSec * 18) * 3;
  ctx.beginPath();
  ctx.moveTo(-7, surfaceY + depth * 0.35);
  ctx.bezierCurveTo(-2 + swirl, surfaceY + depth * 0.15, 3 - swirl, surfaceY + depth * 0.75, 7, surfaceY + depth * 0.55);
  ctx.strokeStyle = SHAKEN.SWIRL;
  ctx.lineWidth = 1.6;
  ctx.lineCap = 'round';
  ctx.stroke();

  // Air bubbles rising through the drink
  ctx.fillStyle = '#FFFFFF';
  for (let i = 0; i < TOOL_FX.SHAKER_AIR_BUBBLE_COUNT; i += 1) {
    const cycle = (elapsedSec * 1.7 + i * 0.23) % 1;
    ctx.globalAlpha = 0.75 * (1 - cycle * 0.6);
    ctx.beginPath();
    ctx.arc(-8 + i * 4 + Math.sin(elapsedSec * 6 + i) * 1.2, bottomY - 2 - cycle * (depth - 5), 0.8 + (i % 2) * 0.45, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // Froth whipped up on top, following the wave
  const foamPx = SHAKEN.FOAM_PX + Math.sin(elapsedSec * 11) * SHAKEN.FOAM_PULSE_PX;
  ctx.beginPath();
  traceShakenSurface(ctx, surfaceY, 0, elapsedSec);
  for (let x = SHAKEN.HALF_W; x >= -SHAKEN.HALF_W; x -= SHAKEN.WAVE_STEP_PX) {
    ctx.lineTo(x, shakenSurfaceY(x, surfaceY, elapsedSec) + foamPx);
  }
  ctx.closePath();
  ctx.fillStyle = foamColor;
  ctx.fill();
  ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
  for (let i = 0; i < TOOL_FX.SHAKER_FOAM_BUBBLE_COUNT; i += 1) {
    const cycle = (elapsedSec * 2.4 + i * 0.17) % 1;
    const bx = -10 + i * 4;
    ctx.globalAlpha = 1 - cycle;
    ctx.beginPath();
    ctx.arc(bx, shakenSurfaceY(bx, surfaceY, elapsedSec) + 1.2 + (i % 2) * 1.6, 0.6 + cycle * 0.9, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // Ice cubes tumbling around the top of the drink
  ctx.fillStyle = SHAKEN.ICE_FILL;
  ctx.strokeStyle = SHAKEN.OUTLINE;
  ctx.lineWidth = 1.1;
  for (let i = 0; i < TOOL_FX.SHAKER_ICE_COUNT; i += 1) {
    ctx.save();
    ctx.translate(
      Math.sin(elapsedSec * 26 + i * 2.1) * 5.5 + (i - 1) * 3,
      surfaceY + 5 + i * 5 + Math.cos(elapsedSec * 22 + i * 1.7) * 3
    );
    ctx.rotate(elapsedSec * 7 + i * 1.3);
    ctx.beginPath();
    ctx.roundRect(-2.7, -2.7, 5.4, 5.4, 1.4);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  ctx.restore();
}

/**
 * Speed lines for a shaker bouncing up and down (shaker-local px): short streaks either side that trail behind the
 * motion, above it while it drops and below it while it rises. Dark-cored so they read on the light counter.
 */
export function drawShakerSpeedLines(ctx: CanvasRenderingContext2D, shakePhase: number): void {
  const trail = Math.cos(shakePhase) > 0 ? -1 : 1;
  const strength = Math.abs(Math.cos(shakePhase));
  if (strength < 0.25) return;
  ctx.save();
  ctx.lineCap = 'round';
  ctx.globalAlpha = strength;
  for (let pass = 0; pass < 2; pass += 1) {
    ctx.strokeStyle = pass === 0 ? SHAKEN.SPEED_LINE_LIGHT : SHAKEN.SPEED_LINE_DARK;
    ctx.lineWidth = pass === 0 ? 3.4 : 1.5;
    ctx.beginPath();
    for (let side = -1; side <= 1; side += 2) {
      ctx.moveTo(side * 17, trail * 4);
      ctx.lineTo(side * 17, trail * 15);
      ctx.moveTo(side * 21.5, trail * 8);
      ctx.lineTo(side * 21.5, trail * 15);
    }
    ctx.stroke();
  }
  ctx.restore();
}
