import { DRINK_BAR_PALETTE, FROG_MASCOT } from '@shared/config';
import type { FrogMascotMode } from '@shared/frogMascot';

const OUTLINE_WIDTH = 2.5;
const TAU = Math.PI * 2;

const FROG_COLORS = {
  SKIN: '#9BD67A',
  SKIN_SHADE: '#7DBE5E',
  SHIRT: '#7FB2E5',
  SHIRT_SHADE: '#6198D0',
  PETAL: '#FFD84D',
  PETAL_CORE: '#F4B63A',
  EYE_WHITE: '#FFFDF6',
  PUPIL: '#3B2820',
  MOUTH: '#F28B5B',
  CHEEK: 'rgba(255, 143, 163, 0.45)',
  MOTION_WHITE: '#FFFFFF',
  MOTION_BLUE: '#7CC4FF',
  SWEAT: '#8FD3FF',
  SPARK: '#FFE27A',
} as const;

/** Body layout (px, origin = seat center on the machine top, y up is negative). */
const FROG_LAYOUT = {
  HIP_X: 13,
  HIP_Y: -4,
  LEG_WIDTH: 7,
  FOOT_R: 5.5,
  BODY_Y: -16,
  BODY_RX: 19,
  BODY_RY: 16,
  SHOULDER_X: 14,
  SHOULDER_Y: -22,
  ARM_WIDTH: 5.5,
  HAND_R: 4.2,
  HEAD_Y: -46,
  HEAD_RX: 18,
  HEAD_RY: 15,
  PETAL_COUNT: 8,
  PETAL_RING_X: 23,
  PETAL_RING_Y: 20,
  PETAL_RX: 8,
  PETAL_RY: 6,
  HOOD_R: 19,
  EYE_X: 7,
  EYE_Y: -4,
  EYE_RX: 5.5,
  EYE_RY: 4.5,
  MOTION_ARC_X: 25,
  MOTION_ARC_Y: -30,
  MOTION_ARC_R: 15,
} as const;

/** Thick limb: outline stroke under a colored stroke (one path, two strokes). */
function strokeLimb(ctx: CanvasRenderingContext2D, width: number, color: string): void {
  ctx.lineWidth = width + OUTLINE_WIDTH * 2;
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
  ctx.stroke();
  ctx.lineWidth = width;
  ctx.strokeStyle = color;
  ctx.stroke();
  ctx.lineWidth = OUTLINE_WIDTH;
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
}

function fillAndOutline(ctx: CanvasRenderingContext2D, color: string): void {
  ctx.fillStyle = color;
  ctx.fill();
  ctx.stroke();
}

/** Long leg hanging down one side of the machine; `swingPx` nudges the foot sideways while shaking. */
function drawLeg(ctx: CanvasRenderingContext2D, side: -1 | 1, swingPx: number): void {
  const L = FROG_LAYOUT;
  const footX = side * FROG_MASCOT.LEG_HANG_X + swingPx;
  const footY = FROG_MASCOT.LEG_FOOT_Y;
  ctx.beginPath();
  ctx.moveTo(side * L.HIP_X, L.HIP_Y);
  ctx.quadraticCurveTo(side * (FROG_MASCOT.LEG_HANG_X + 1), L.HIP_Y - 2, footX, footY);
  strokeLimb(ctx, L.LEG_WIDTH, FROG_COLORS.SKIN);
  ctx.beginPath();
  ctx.ellipse(footX + side * 1.5, footY + 1, L.FOOT_R + 1, L.FOOT_R, 0, 0, TAU);
  fillAndOutline(ctx, FROG_COLORS.SKIN);
}

/** Arm from the shoulder to a hand point. */
function drawArm(
  ctx: CanvasRenderingContext2D,
  side: -1 | 1,
  bodyDx: number,
  bodyDy: number,
  handX: number,
  handY: number
): void {
  const L = FROG_LAYOUT;
  const shoulderX = side * L.SHOULDER_X + bodyDx;
  const shoulderY = L.SHOULDER_Y + bodyDy;
  ctx.beginPath();
  ctx.moveTo(shoulderX, shoulderY);
  ctx.quadraticCurveTo(side * (L.SHOULDER_X + 9) + bodyDx, (shoulderY + handY) * 0.5, handX, handY);
  strokeLimb(ctx, L.ARM_WIDTH, FROG_COLORS.SKIN);
}

function drawHand(ctx: CanvasRenderingContext2D, x: number, y: number): void {
  ctx.beginPath();
  ctx.arc(x, y, FROG_LAYOUT.HAND_R, 0, TAU);
  fillAndOutline(ctx, FROG_COLORS.SKIN);
}

/** Speed streaks on both sides of the shaking body. */
function drawMotionArcs(ctx: CanvasRenderingContext2D, cx: number, cy: number, phase: number): void {
  const L = FROG_LAYOUT;
  const sweep = 0.5 + Math.abs(Math.sin(phase)) * 0.35;
  ctx.save();
  ctx.globalAlpha = FROG_MASCOT.SHAKING.MOTION_ARC_ALPHA;
  ctx.lineCap = 'round';
  for (let i = 0; i < 2; i += 1) {
    const side = i === 0 ? -1 : 1;
    const base = side > 0 ? 0 : Math.PI;
    const ax = cx + side * L.MOTION_ARC_X;
    const ay = cy + L.MOTION_ARC_Y;
    ctx.lineWidth = 3;
    ctx.strokeStyle = FROG_COLORS.MOTION_WHITE;
    ctx.beginPath();
    ctx.arc(ax - side * 12, ay, L.MOTION_ARC_R, base - sweep, base + sweep * 0.3);
    ctx.stroke();
    ctx.lineWidth = 2.2;
    ctx.strokeStyle = FROG_COLORS.MOTION_BLUE;
    ctx.beginPath();
    ctx.arc(ax - side * 12, ay, L.MOTION_ARC_R + 5, base - sweep * 0.3, base + sweep);
    ctx.stroke();
  }
  ctx.restore();
}

function drawSleepyEye(ctx: CanvasRenderingContext2D, x: number, y: number): void {
  const L = FROG_LAYOUT;
  ctx.beginPath();
  ctx.ellipse(x, y, L.EYE_RX, L.EYE_RY, 0, 0, TAU);
  fillAndOutline(ctx, FROG_COLORS.EYE_WHITE);
  // Pupil sits low, the heavy lid covers the top half ("chill" look)
  ctx.beginPath();
  ctx.arc(x + 0.5, y + 1.4, 2, 0, TAU);
  ctx.fillStyle = FROG_COLORS.PUPIL;
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(x, y, L.EYE_RX, L.EYE_RY, 0, Math.PI, TAU);
  ctx.closePath();
  ctx.fillStyle = FROG_COLORS.SKIN_SHADE;
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(x - L.EYE_RX, y);
  ctx.lineTo(x + L.EYE_RX, y);
  ctx.stroke();
}

/** Dizzy swirl eye (@_@). */
function drawDizzyEye(ctx: CanvasRenderingContext2D, x: number, y: number, spin: number): void {
  const L = FROG_LAYOUT;
  ctx.beginPath();
  ctx.ellipse(x, y, L.EYE_RX, L.EYE_RY + 0.8, 0, 0, TAU);
  fillAndOutline(ctx, FROG_COLORS.EYE_WHITE);
  ctx.save();
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.arc(x, y, 3.4, spin, spin + Math.PI * 1.5);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(x, y, 1.6, spin + Math.PI, spin + Math.PI * 2.4);
  ctx.stroke();
  ctx.restore();
}

function drawSunflowerHood(ctx: CanvasRenderingContext2D, hx: number, hy: number, spin: number): void {
  const L = FROG_LAYOUT;
  for (let i = 0; i < L.PETAL_COUNT; i += 1) {
    const angle = (i / L.PETAL_COUNT) * TAU + spin;
    ctx.beginPath();
    ctx.ellipse(
      hx + Math.cos(angle) * L.PETAL_RING_X,
      hy + Math.sin(angle) * L.PETAL_RING_Y,
      L.PETAL_RX,
      L.PETAL_RY,
      angle,
      0,
      TAU
    );
    fillAndOutline(ctx, FROG_COLORS.PETAL);
  }
  ctx.beginPath();
  ctx.arc(hx, hy, L.HOOD_R, 0, TAU);
  fillAndOutline(ctx, FROG_COLORS.PETAL_CORE);
}

function drawHead(ctx: CanvasRenderingContext2D, hx: number, hy: number, mode: FrogMascotMode, spin: number): void {
  const L = FROG_LAYOUT;
  ctx.beginPath();
  ctx.ellipse(hx, hy + 1, L.HEAD_RX, L.HEAD_RY, 0, 0, TAU);
  fillAndOutline(ctx, FROG_COLORS.SKIN);

  if (mode === 'FRANTIC') {
    drawDizzyEye(ctx, hx - L.EYE_X, hy + L.EYE_Y, spin);
    drawDizzyEye(ctx, hx + L.EYE_X, hy + L.EYE_Y, -spin);
  } else {
    drawSleepyEye(ctx, hx - L.EYE_X, hy + L.EYE_Y);
    drawSleepyEye(ctx, hx + L.EYE_X, hy + L.EYE_Y);
  }

  ctx.fillStyle = FROG_COLORS.CHEEK;
  ctx.beginPath();
  ctx.ellipse(hx - 12, hy + 4, 3.4, 2.2, 0, 0, TAU);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(hx + 12, hy + 4, 3.4, 2.2, 0, 0, TAU);
  ctx.fill();

  // Small coral smile (or a round "oh!" when frantic)
  ctx.lineWidth = 2;
  ctx.beginPath();
  if (mode === 'FRANTIC') {
    ctx.ellipse(hx, hy + 8, 3.4, 4, 0, 0, TAU);
  } else {
    ctx.moveTo(hx - 6, hy + 6);
    ctx.quadraticCurveTo(hx, hy + 12, hx + 6, hy + 6);
    ctx.quadraticCurveTo(hx, hy + 8.4, hx - 6, hy + 6);
    ctx.closePath();
  }
  fillAndOutline(ctx, FROG_COLORS.MOUTH);
  ctx.lineWidth = OUTLINE_WIDTH;
}

/** Two sweat drops and a star flying off the head while frantic (looping, no allocation). */
function drawFranticExtras(ctx: CanvasRenderingContext2D, hx: number, hy: number, elapsedSec: number): void {
  const { SWEAT_CYCLE_SEC, SPARK_CYCLE_SEC } = FROG_MASCOT.FRANTIC;
  ctx.save();
  ctx.lineWidth = 1.6;
  for (let i = 0; i < 2; i += 1) {
    const side = i === 0 ? -1 : 1;
    const t = ((elapsedSec + i * SWEAT_CYCLE_SEC * 0.5) % SWEAT_CYCLE_SEC) / SWEAT_CYCLE_SEC;
    const x = hx + side * (22 + t * 10);
    const y = hy - 10 + t * 8 - Math.sin(t * Math.PI) * 6;
    ctx.globalAlpha = 1 - t * 0.6;
    ctx.beginPath();
    ctx.moveTo(x, y - 7);
    ctx.quadraticCurveTo(x + 5, y, x, y + 4.5);
    ctx.quadraticCurveTo(x - 5, y, x, y - 7);
    ctx.fillStyle = FROG_COLORS.SWEAT;
    ctx.fill();
    ctx.stroke();
  }
  const s = (elapsedSec % SPARK_CYCLE_SEC) / SPARK_CYCLE_SEC;
  const sx = hx + 26 + s * 8;
  const sy = hy - 26 - s * 10;
  const r = 7 * (1 - s * 0.4);
  ctx.globalAlpha = 1 - s * 0.7;
  ctx.beginPath();
  ctx.moveTo(sx, sy - r);
  ctx.quadraticCurveTo(sx, sy, sx + r, sy);
  ctx.quadraticCurveTo(sx, sy, sx, sy + r);
  ctx.quadraticCurveTo(sx, sy, sx - r, sy);
  ctx.quadraticCurveTo(sx, sy, sx, sy - r);
  ctx.fillStyle = FROG_COLORS.SPARK;
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

/**
 * Sunflower frog sitting on top of the tea shaker machine, legs hanging down its sides, hands gripping the
 * left clamp and the shaker cap. IDLE sits perfectly still. SHAKING follows the machine's shaker
 * (`shakerDy` = the shaker's current vertical offset, `shakePhase` = its oscillator phase) so frog and
 * bottle move in sync; FRANTIC (turbo / mishap) doubles the body jolt, spins the petals and goes dizzy.
 */
export function drawFrogMascot(
  ctx: CanvasRenderingContext2D,
  seatX: number,
  seatBaseY: number,
  mode: FrogMascotMode,
  elapsedSec: number,
  shakerDy: number,
  shakePhase: number
): void {
  const L = FROG_LAYOUT;
  const { SHAKING, FRANTIC } = FROG_MASCOT;
  const isShaking = mode !== 'IDLE';
  const ampMult = mode === 'FRANTIC' ? FRANTIC.AMP_MULT : 1;

  // Body follows the shaker in phase; the head lags a little (inertia)
  const bodyDy = isShaking ? shakerDy * SHAKING.BODY_FOLLOW * ampMult : 0;
  const bodyDx = isShaking ? Math.cos(shakePhase) * SHAKING.BODY_SWAY_PX * ampMult : 0;
  const headDy = isShaking ? Math.sin(shakePhase - SHAKING.HEAD_LAG_RAD) * SHAKING.HEAD_JOLT_PX * ampMult : 0;
  const headDx = isShaking ? Math.cos(shakePhase - SHAKING.HEAD_LAG_RAD) * SHAKING.HEAD_JOLT_PX * 0.5 * ampMult : 0;
  const legSwing = isShaking ? Math.sin(shakePhase * 0.5) * SHAKING.LEG_SWING_PX * ampMult : 0;
  let petalSpin = 0;
  if (mode === 'FRANTIC') petalSpin = elapsedSec * FRANTIC.PETAL_SPIN_RAD_PER_SEC;
  else if (isShaking) petalSpin = Math.sin(shakePhase - SHAKING.HEAD_LAG_RAD) * SHAKING.PETAL_JITTER_RAD;

  ctx.save();
  ctx.translate(seatX, seatBaseY);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.lineWidth = OUTLINE_WIDTH;
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;

  drawLeg(ctx, -1, legSwing);
  drawLeg(ctx, 1, -legSwing);

  // Round blue T-shirt body
  ctx.beginPath();
  ctx.ellipse(bodyDx, L.BODY_Y + bodyDy, L.BODY_RX, L.BODY_RY, 0, 0, TAU);
  fillAndOutline(ctx, FROG_COLORS.SHIRT);
  ctx.beginPath();
  ctx.arc(bodyDx, L.BODY_Y + bodyDy - L.BODY_RY + 2, 6, 0.15 * Math.PI, 0.85 * Math.PI);
  ctx.strokeStyle = FROG_COLORS.SHIRT_SHADE;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.lineWidth = OUTLINE_WIDTH;
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;

  const hx = bodyDx + headDx;
  const hy = L.HEAD_Y + bodyDy + headDy;
  drawSunflowerHood(ctx, hx, hy, petalSpin);
  drawHead(ctx, hx, hy, mode, elapsedSec * 6);

  if (isShaking) drawMotionArcs(ctx, bodyDx, bodyDy, shakePhase);

  // Both hands hold the shaker caps and move with them
  drawArm(ctx, -1, bodyDx, bodyDy, FROG_MASCOT.LEFT_GRIP_X, FROG_MASCOT.LEFT_GRIP_Y + shakerDy);
  drawHand(ctx, FROG_MASCOT.LEFT_GRIP_X, FROG_MASCOT.LEFT_GRIP_Y + shakerDy);
  drawArm(ctx, 1, bodyDx, bodyDy, FROG_MASCOT.RIGHT_GRIP_X, FROG_MASCOT.RIGHT_GRIP_Y + shakerDy);
  drawHand(ctx, FROG_MASCOT.RIGHT_GRIP_X, FROG_MASCOT.RIGHT_GRIP_Y + shakerDy);

  if (mode === 'FRANTIC') drawFranticExtras(ctx, hx, hy, elapsedSec);

  ctx.restore();
}
