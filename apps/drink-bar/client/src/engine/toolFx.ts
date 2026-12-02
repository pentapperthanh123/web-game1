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
    // Soft frost sheen over the lower chilled body
    ctx.fillStyle = 'rgba(225, 245, 255, 0.28)';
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
