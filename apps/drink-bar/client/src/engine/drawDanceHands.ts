import { DRINK_BAR_PALETTE } from '@shared/config';
import type { DanceHandShape } from './danceChoreography';
import { roundedRectPath } from './drawBarScene';

const OUTLINE = DRINK_BAR_PALETTE.OUTLINE;
const SKIN = DRINK_BAR_PALETTE.SKIN;
const HAND_RADIUS = 7.2;
const FINGER_HEART_TILT_RAD = 0.2;
const FINGER_HEART_HAND_SCALE = 1.18;
const FINGER_HEART_TRAIL_COUNT = 3;
const STARBURST_POINTS = 12;
const LIGHTSTICK_LEFT = { star: '#FF7EB6', glow: 'rgba(255, 126, 182, 0.35)' } as const;
const LIGHTSTICK_RIGHT = { star: '#70D6FF', glow: 'rgba(112, 214, 255, 0.35)' } as const;

export function drawFloatingHeart(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  size: number,
  color = '#F0788C'
): void {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.beginPath();
  ctx.moveTo(0, size * 0.35);
  ctx.bezierCurveTo(-size, -size * 0.3, -size * 0.9, -size * 1.1, 0, -size * 0.45);
  ctx.bezierCurveTo(size * 0.9, -size * 1.1, size, -size * 0.3, 0, size * 0.35);
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
  ctx.lineWidth = 2.0;
  ctx.strokeStyle = OUTLINE;
  ctx.stroke();
  ctx.restore();
}

export function drawDanceSparkleStar(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  color: string
): void {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.beginPath();
  ctx.moveTo(0, -r);
  ctx.quadraticCurveTo(r * 0.2, -r * 0.2, r, 0);
  ctx.quadraticCurveTo(r * 0.2, r * 0.2, 0, r);
  ctx.quadraticCurveTo(-r * 0.2, r * 0.2, -r, 0);
  ctx.quadraticCurveTo(-r * 0.2, -r * 0.2, 0, -r);
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
  ctx.lineWidth = 1.8;
  ctx.strokeStyle = OUTLINE;
  ctx.stroke();
  ctx.restore();
}

/** Comic "shout" starburst outline (fill / stroke it after calling). */
export function traceStarburst(ctx: CanvasRenderingContext2D, x: number, y: number, outerR: number, innerR: number): void {
  ctx.beginPath();
  for (let i = 0; i < STARBURST_POINTS * 2; i += 1) {
    const r = i % 2 === 0 ? outerR : innerR;
    const a = (i * Math.PI) / STARBURST_POINTS - Math.PI / 2;
    const px = x + Math.cos(a) * r;
    const py = y + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
}

/** Yellow comic burst with a short shout word ("HÂY!", "APT!"), scaled by `scale`. */
export function drawShoutBubble(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  scale: number,
  text: string,
  fill: string,
  textColor: string
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  traceStarburst(ctx, 0, 0, 30, 22);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.lineWidth = 2.4;
  ctx.strokeStyle = OUTLINE;
  ctx.stroke();
  ctx.font = '900 15px "Fredoka", "Nunito", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = 3.2;
  ctx.strokeStyle = '#FFFDF9';
  ctx.strokeText(text, 0, 1);
  ctx.fillStyle = textColor;
  ctx.fillText(text, 0, 1);
  ctx.restore();
}

function strokeOutlinedFinger(ctx: CanvasRenderingContext2D, x0: number, y0: number, x1: number, y1: number): void {
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.lineTo(x1, y1);
  ctx.lineWidth = 6.4;
  ctx.strokeStyle = OUTLINE;
  ctx.stroke();
  ctx.lineWidth = 3.8;
  ctx.strokeStyle = SKIN;
  ctx.stroke();
}

/** Curled fist in local coordinates (knuckles on top), outline included. */
function fillFist(ctx: CanvasRenderingContext2D): void {
  roundedRectPath(ctx, -7.6, -6.4, 15.2, 13.4, 5.2);
  ctx.fillStyle = SKIN;
  ctx.fill();
  ctx.lineWidth = 2.3;
  ctx.strokeStyle = OUTLINE;
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-3.2, -6.2);
  ctx.lineTo(-3.2, -2.6);
  ctx.moveTo(0.6, -6.2);
  ctx.lineTo(0.6, -2.6);
  ctx.moveTo(4.2, -6);
  ctx.lineTo(4.2, -2.8);
  ctx.lineWidth = 1.3;
  ctx.stroke();
}

function drawRoundHand(ctx: CanvasRenderingContext2D, x: number, y: number): void {
  ctx.beginPath();
  ctx.arc(x, y, HAND_RADIUS, 0, Math.PI * 2);
  ctx.fillStyle = SKIN;
  ctx.fill();
  ctx.lineWidth = 2.4;
  ctx.strokeStyle = OUTLINE;
  ctx.stroke();
}

/**
 * K-pop finger heart (bắn tim): small fist facing the viewer with thumb & index crossed at the tips,
 * a mini heart popping out above them. `side` -1 = left hand, 1 = right; `pop` 0..1 is the beat flick.
 */
function drawFingerHeartHand(ctx: CanvasRenderingContext2D, side: -1 | 1, pop: number): void {
  ctx.rotate(-side * FINGER_HEART_TILT_RAD);
  ctx.scale(FINGER_HEART_HAND_SCALE, FINGER_HEART_HAND_SCALE);
  roundedRectPath(ctx, -7.6, -5.4, 15.2, 12.8, 5.2);
  ctx.fillStyle = SKIN;
  ctx.fill();
  ctx.lineWidth = 2.3;
  ctx.strokeStyle = OUTLINE;
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-3.4, 1.2);
  ctx.lineTo(-3.4, 4.6);
  ctx.moveTo(0.4, 1.6);
  ctx.lineTo(0.4, 5);
  ctx.lineWidth = 1.4;
  ctx.stroke();
  // Index finger, then thumb drawn on top so the tips visibly cross
  strokeOutlinedFinger(ctx, -3.6, -4.2, 1.8, -12.6);
  strokeOutlinedFinger(ctx, 3.8, -3.8, -1.6, -12.2);
  drawFloatingHeart(ctx, 0, -18 - pop * 5, 4.4 + pop * 2.8);
}

/** Small hearts drifting up and outward from a finger heart, staggered and fading as they rise. */
export function drawRisingFingerHearts(
  ctx: CanvasRenderingContext2D,
  hx: number,
  hy: number,
  side: -1 | 1,
  phase: number,
  alpha: number
): void {
  const prevAlpha = ctx.globalAlpha;
  const cycle = phase / (Math.PI * 2);
  for (let k = 0; k < FINGER_HEART_TRAIL_COUNT; k += 1) {
    const raw = cycle + k / FINGER_HEART_TRAIL_COUNT;
    const t = raw - Math.floor(raw);
    const x = hx + side * (10 + t * 22) + Math.sin(t * Math.PI * 2 + k) * 2.5;
    const y = hy - 32 - t * 48;
    // Fade in quickly (so trail hearts never stack on the fingertip heart) and fade out while rising
    const fadeIn = Math.min(1, t * 5);
    ctx.globalAlpha = prevAlpha * alpha * fadeIn * (1 - t);
    drawFloatingHeart(ctx, x, y, 3.2 + (1 - t) * 2.4);
  }
  ctx.globalAlpha = prevAlpha;
}

/** Idol light stick in local coordinates (handle in the fist, glowing star on top). */
function drawLightstick(ctx: CanvasRenderingContext2D, starColor: string, glowColor: string): void {
  roundedRectPath(ctx, -2.5, -14, 5, 18, 2.5);
  ctx.fillStyle = '#FFFDF9';
  ctx.fill();
  ctx.lineWidth = 2.0;
  ctx.strokeStyle = OUTLINE;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, -18, 12, 0, Math.PI * 2);
  ctx.fillStyle = glowColor;
  ctx.fill();
  drawDanceSparkleStar(ctx, 0, -18, 8.5, starColor);
}

/** Tip of a light stick held at (hx, hy) with the forearm pointing along `forearmRad` (for trails). */
export function resolveLightstickTip(hx: number, hy: number, forearmRad: number, out: { x: number; y: number }): void {
  out.x = hx + Math.cos(forearmRad) * 18;
  out.y = hy + Math.sin(forearmRad) * 18;
}

/**
 * Draws one dance hand. `forearmRad` is the elbow -> wrist direction (pointing fingers and light sticks follow
 * the arm), `side` -1 = screen-left hand, 1 = screen-right hand, `pop` 0..1 is a beat flick.
 */
export function drawDanceHand(
  ctx: CanvasRenderingContext2D,
  shape: DanceHandShape,
  x: number,
  y: number,
  forearmRad: number,
  side: -1 | 1,
  pop: number
): void {
  if (shape === 'round') {
    drawRoundHand(ctx, x, y);
    return;
  }
  ctx.save();
  ctx.translate(x, y);
  ctx.lineCap = 'round';
  switch (shape) {
    case 'fist':
    case 'bow':
      ctx.rotate(side * 0.12);
      fillFist(ctx);
      break;
    case 'thumb':
      // Fist with the thumb sticking straight up (Pikki Pikki), popping up on the beat
      ctx.translate(0, -pop * 3);
      ctx.rotate(-side * 0.1);
      strokeOutlinedFinger(ctx, side * -4.6, -4, side * -4.6, -15 - pop * 2);
      fillFist(ctx);
      break;
    case 'point':
      // Index finger along the forearm, jabbing out on the beat
      ctx.rotate(forearmRad + Math.PI / 2);
      strokeOutlinedFinger(ctx, 0, -5, 0, -17 - pop * 3);
      fillFist(ctx);
      break;
    case 'v_sign':
      ctx.rotate(-side * 0.2);
      strokeOutlinedFinger(ctx, -2.4, -5, -6.4, -17);
      strokeOutlinedFinger(ctx, 2.4, -5, 6.4, -17);
      fillFist(ctx);
      break;
    case 'palm': {
      ctx.rotate(side * 0.25);
      for (let i = 0; i < 4; i += 1) {
        const a = -Math.PI / 2 + (i - 1.5) * 0.32;
        strokeOutlinedFinger(ctx, Math.cos(a) * 3, Math.sin(a) * 3, Math.cos(a) * 12, Math.sin(a) * 12);
      }
      ctx.beginPath();
      ctx.arc(0, 1, HAND_RADIUS + 0.6, 0, Math.PI * 2);
      ctx.fillStyle = SKIN;
      ctx.fill();
      ctx.lineWidth = 2.3;
      ctx.strokeStyle = OUTLINE;
      ctx.stroke();
      break;
    }
    case 'finger_heart':
      drawFingerHeartHand(ctx, side, pop);
      break;
    case 'lightstick': {
      const colors = side < 0 ? LIGHTSTICK_LEFT : LIGHTSTICK_RIGHT;
      ctx.rotate(forearmRad + Math.PI / 2);
      drawLightstick(ctx, colors.star, colors.glow);
      fillFist(ctx);
      break;
    }
    case 'clone_seal':
      // Shadow-clone seal: index + middle fingers of both hands crossed into a "+"
      if (side < 0) {
        strokeOutlinedFinger(ctx, 0, -4, 0, -20);
        strokeOutlinedFinger(ctx, 3, -4, 3, -19);
      } else {
        strokeOutlinedFinger(ctx, -2, -7, -18, -7);
        strokeOutlinedFinger(ctx, -2, -10, -17, -10);
      }
      fillFist(ctx);
      break;
    default:
      break;
  }
  ctx.restore();
}
