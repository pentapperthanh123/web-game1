import { DRINK_BAR_PALETTE } from '@shared/config';
import { buildStrawBodyPath, strokeStrawOutline } from './strawPath';

/**
 * Noel cup decor (theme slot `cupDecor: 'noel'`): candy-cane straw, gingerbread coaster with pine sprigs, and a
 * whipped cream cap with festive sprinkles on cups with toppings. Plain paths only (no particles, no per-frame
 * allocations); geometry matches the default straw / coaster so the cup and its name pill never move.
 */
const OUTLINE = DRINK_BAR_PALETTE.OUTLINE;
const OUTLINE_W = 2.5;

const NOEL_CUP = {
  STRAW_TILT_RAD: -0.16,
  STRAW_W: 5.6,
  STRAW_TOP_Y: -22,
  STRAW_LEN: 38,
  STRAW_STRIPE_GAP: 7,
  STRAW_RED: '#F0788C',
  STRAW_CREAM: '#FFF8EE',
  BOW_Y: -15,
  BOW_RED: '#E8506A',
  /** Same ellipse as the default coaster (cup bottom stays put). */
  COASTER_RX: 26,
  COASTER_RY: 5.8,
  COOKIE_FILL: '#C98A55',
  COOKIE_ICING: '#FFFDF9',
  ICING_DOTS: 10,
  PINE_GREEN: '#4F9A6B',
  PINE_DARK: '#3E7F57',
  BERRY_RED: '#E8506A',
  CREAM_FILL: '#FFFDF9',
  CREAM_SHADE: '#F1E6DA',
} as const;

/** Whipped cream cap puffs: x offset (share of the cup half width) and radius. */
const CREAM_PUFFS: readonly { x: number; r: number; dy: number }[] = [
  { x: -0.62, r: 5.2, dy: 0.5 },
  { x: -0.28, r: 6.4, dy: -1.2 },
  { x: 0.1, r: 7, dy: -2 },
  { x: 0.46, r: 6, dy: -0.8 },
  { x: 0.72, r: 4.6, dy: 0.8 },
];

/** Festive sprinkles on the cream: x share of the half width, y offset, angle, color. */
const SPRINKLES: readonly { x: number; dy: number; a: number; color: string }[] = [
  { x: -0.55, dy: -3, a: 0.6, color: '#E8506A' },
  { x: -0.3, dy: -6, a: -0.4, color: '#4F9A6B' },
  { x: -0.05, dy: -8, a: 1.1, color: '#F7D774' },
  { x: 0.2, dy: -6.5, a: -0.9, color: '#E8506A' },
  { x: 0.42, dy: -4.5, a: 0.3, color: '#4F9A6B' },
  { x: 0.62, dy: -2, a: -0.2, color: '#F7D774' },
  { x: 0.05, dy: -3.5, a: -1.3, color: '#4F9A6B' },
  { x: -0.18, dy: -2.2, a: 0.2, color: '#F7D774' },
];

/** Candy-cane straw (same placement and spring insert as the default takeaway straw) with a little bow. */
export function drawNoelCandyCaneStraw(
  ctx: CanvasRenderingContext2D,
  cupCx: number,
  rimY: number,
  slideOffsetY: number
): void {
  const C = NOEL_CUP;
  const halfW = C.STRAW_W * 0.5;
  ctx.save();
  ctx.translate(cupCx + 1, rimY - 4 + slideOffsetY);
  ctx.rotate(C.STRAW_TILT_RAD);

  buildStrawBodyPath(ctx, halfW, C.STRAW_TOP_Y, C.STRAW_LEN, 2.6);
  ctx.fillStyle = C.STRAW_CREAM;
  ctx.fill();
  ctx.save();
  ctx.clip();
  ctx.fillStyle = C.STRAW_RED;
  for (let y = C.STRAW_TOP_Y - 4; y < C.STRAW_TOP_Y + C.STRAW_LEN; y += C.STRAW_STRIPE_GAP) {
    ctx.beginPath();
    ctx.moveTo(-halfW - 2, y);
    ctx.lineTo(halfW + 2, y + 4);
    ctx.lineTo(halfW + 2, y + 7.4);
    ctx.lineTo(-halfW - 2, y + 3.4);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
  // Outline down the sides and around the bottom only: no ring at the straw tip
  ctx.lineWidth = OUTLINE_W;
  ctx.strokeStyle = OUTLINE;
  strokeStrawOutline(ctx, halfW, C.STRAW_TOP_Y, C.STRAW_LEN, 2.6);

  // Shine along the edge
  ctx.beginPath();
  ctx.moveTo(halfW - 1.3, C.STRAW_TOP_Y + 2);
  ctx.lineTo(halfW - 1.3, C.STRAW_TOP_Y + C.STRAW_LEN - 8);
  ctx.lineWidth = 1;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.75)';
  ctx.stroke();

  drawStrawBow(ctx, 0, C.BOW_Y);
  ctx.restore();
}

function drawStrawBow(ctx: CanvasRenderingContext2D, x: number, y: number): void {
  const C = NOEL_CUP;
  ctx.fillStyle = C.BOW_RED;
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 1.6;
  // Loops
  for (let side = -1; side <= 1; side += 2) {
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + side * 9, y - 6, x + side * 7.5, y + 1);
    ctx.quadraticCurveTo(x + side * 5, y + 3, x, y);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
  // Tails
  ctx.beginPath();
  ctx.moveTo(x - 1, y + 1);
  ctx.lineTo(x - 4, y + 7);
  ctx.moveTo(x + 1, y + 1);
  ctx.lineTo(x + 4.5, y + 6.5);
  ctx.lineWidth = 2;
  ctx.strokeStyle = C.BOW_RED;
  ctx.stroke();
  // Knot: plain red dot (no outline ring at the straw tip)
  ctx.beginPath();
  ctx.arc(x, y, 1.9, 0, Math.PI * 2);
  ctx.fillStyle = C.BOW_RED;
  ctx.fill();
}

/** Gingerbread cookie coaster (same ellipse as the default one) with white icing dots and pine sprigs. */
export function drawNoelCoaster(ctx: CanvasRenderingContext2D, cupCx: number, coasterY: number): void {
  const C = NOEL_CUP;
  // Pine sprigs peeking out on both sides, behind the cookie
  for (let side = -1; side <= 1; side += 2) {
    drawPineSprig(ctx, cupCx + side * (C.COASTER_RX - 2), coasterY + 0.5, side);
  }

  ctx.beginPath();
  ctx.ellipse(cupCx, coasterY, C.COASTER_RX, C.COASTER_RY, 0, 0, Math.PI * 2);
  ctx.fillStyle = C.COOKIE_FILL;
  ctx.fill();
  ctx.lineWidth = 2.4;
  ctx.strokeStyle = OUTLINE;
  ctx.stroke();

  // Icing ring of dots along the front rim
  ctx.fillStyle = C.COOKIE_ICING;
  for (let i = 0; i < C.ICING_DOTS; i += 1) {
    const a = Math.PI * (0.08 + (0.84 * i) / (C.ICING_DOTS - 1));
    ctx.beginPath();
    ctx.arc(cupCx + Math.cos(a) * (C.COASTER_RX - 4), coasterY + Math.sin(a) * (C.COASTER_RY - 1.8), 1.3, 0, Math.PI * 2);
    ctx.fill();
  }

  // Holly berries on the front
  for (let i = -1; i <= 1; i += 1) {
    ctx.beginPath();
    ctx.arc(cupCx + 15 + i * 2.6, coasterY + 3.4 - Math.abs(i) * 0.8, 1.7, 0, Math.PI * 2);
    ctx.fillStyle = C.BERRY_RED;
    ctx.fill();
    ctx.lineWidth = 1;
    ctx.strokeStyle = OUTLINE;
    ctx.stroke();
  }
}

function drawPineSprig(ctx: CanvasRenderingContext2D, x: number, y: number, side: number): void {
  const C = NOEL_CUP;
  ctx.lineWidth = 1.4;
  ctx.strokeStyle = OUTLINE;
  for (let i = 0; i < 3; i += 1) {
    const lx = x + side * (2 + i * 3.4);
    const ly = y - 1.5 + i * 1.6;
    ctx.beginPath();
    ctx.ellipse(lx, ly, 4.2, 1.9, side * (0.35 - i * 0.25), 0, Math.PI * 2);
    ctx.fillStyle = i % 2 === 0 ? C.PINE_GREEN : C.PINE_DARK;
    ctx.fill();
    ctx.stroke();
  }
}

/**
 * Whipped cream cap on the drink surface (skipped when the recipe already has its own cream: `withCap` false)
 * and festive sprinkles, marking a cup with toppings. `halfW` = cup half width at `surfaceY`.
 */
export function drawNoelToppingCream(
  ctx: CanvasRenderingContext2D,
  cupCx: number,
  surfaceY: number,
  halfW: number,
  alpha: number,
  withCap: boolean
): void {
  const C = NOEL_CUP;
  ctx.save();
  ctx.globalAlpha *= alpha;
  if (withCap) {
    // Shade base + fluffy puffs
    ctx.beginPath();
    ctx.ellipse(cupCx, surfaceY + 1.5, halfW - 2, 3.4, 0, 0, Math.PI * 2);
    ctx.fillStyle = C.CREAM_SHADE;
    ctx.fill();
    ctx.beginPath();
    for (const puff of CREAM_PUFFS) {
      const px = cupCx + puff.x * (halfW - 3);
      ctx.moveTo(px + puff.r, surfaceY + puff.dy);
      ctx.arc(px, surfaceY + puff.dy, puff.r, 0, Math.PI * 2);
    }
    // Outline first, fill on top: only the outer silhouette of the puffs keeps a line
    ctx.lineWidth = 2.4;
    ctx.strokeStyle = 'rgba(59, 40, 32, 0.45)';
    ctx.stroke();
    ctx.fillStyle = C.CREAM_FILL;
    ctx.fill();
  }
  ctx.lineCap = 'round';
  ctx.lineWidth = 1.9;
  for (const s of SPRINKLES) {
    const sx = cupCx + s.x * (halfW - 4);
    const sy = surfaceY + s.dy * (withCap ? 1 : 0.6);
    const dx = Math.cos(s.a) * 1.8;
    const dy = Math.sin(s.a) * 1.8;
    ctx.beginPath();
    ctx.moveTo(sx - dx, sy - dy);
    ctx.lineTo(sx + dx, sy + dy);
    ctx.strokeStyle = s.color;
    ctx.stroke();
  }
  ctx.restore();
}
