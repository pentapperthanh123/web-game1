import { DRINK_BAR_PALETTE, FROG_MASCOT } from '@shared/config';
import type { FrogMascotMode } from '@shared/frogMascot';
import type { GiftTier } from '@shared/types';
import type { FrogCheerFrame } from './frogMascotState';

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
  HEART_EYE: '#FF4F7B',
  STAR_EYE: '#FFD43B',
  OPEN_MOUTH: '#8A2F3B',
  TONGUE: '#FF8FA3',
  CHEEK_BRIGHT: 'rgba(255, 110, 145, 0.75)',
  GLOW: '#FFF3A6',
} as const;

/** Floating hearts during a gift cheer: x offsets from the head and colors (index-matched, no allocation). */
const CHEER_HEART_X: readonly number[] = [-30, 27, -15, 37, 8];
const CHEER_HEART_COLORS: readonly string[] = ['#FF6F91', '#FF4F7B', '#FFA3BE', '#FF6F91', '#FF89A8'];
/** Confetti burst for big gifts: launch angles (up = -PI/2), colors and spin speeds. */
const CONFETTI_ANGLES: readonly number[] = [
  -3.0, -2.75, -2.5, -2.25, -2.0, -1.75, -1.4, -1.15, -0.9, -0.65, -0.4, -0.15,
];
const CONFETTI_COLORS: readonly string[] = ['#FF6F91', '#FFD43B', '#7CC4FF', '#9BD67A', '#C792EA', '#FFA94D'];
const CONFETTI_SPIN: readonly number[] = [7, -9, 6, -8, 10, -6, 8, -7, 9, -10, 6, -8];

function isBigCheerTier(tier: GiftTier): boolean {
  return tier === 'LARGE' || tier === 'SUPER';
}

function smoothstep01(x: number): number {
  const t = x <= 0 ? 0 : x >= 1 ? 1 : x;
  return t * t * (3 - 2 * t);
}

/** 0 -> 1 as the cheer starts, back to 0 as it ends (arms blend between the shaker grip and raised). */
function resolveCheerBlend(cheer: FrogCheerFrame): number {
  const { RAMP_IN_MS, RAMP_OUT_MS } = FROG_MASCOT.CHEER;
  const rampIn = smoothstep01(cheer.elapsedMs / RAMP_IN_MS);
  const rampOut = smoothstep01((cheer.durationMs - cheer.elapsedMs) / RAMP_OUT_MS);
  return Math.min(rampIn, rampOut);
}

/** Heart path centered on (x, y), `s` = about half its width. */
function traceHeart(ctx: CanvasRenderingContext2D, x: number, y: number, s: number): void {
  ctx.beginPath();
  ctx.moveTo(x, y + s * 0.9);
  ctx.bezierCurveTo(x - s * 1.45, y - s * 0.1, x - s * 0.6, y - s * 1.15, x, y - s * 0.38);
  ctx.bezierCurveTo(x + s * 0.6, y - s * 1.15, x + s * 1.45, y - s * 0.1, x, y + s * 0.9);
  ctx.closePath();
}

/** Four-point twinkle path. */
function traceSparkle(ctx: CanvasRenderingContext2D, x: number, y: number, r: number): void {
  ctx.beginPath();
  ctx.moveTo(x, y - r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.quadraticCurveTo(x, y, x, y + r);
  ctx.quadraticCurveTo(x, y, x - r, y);
  ctx.quadraticCurveTo(x, y, x, y - r);
}

/** Five-point star path. */
function traceStar(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  outerR: number,
  innerR: number,
  rot: number
): void {
  ctx.beginPath();
  for (let i = 0; i < 10; i += 1) {
    const r = i % 2 === 0 ? outerR : innerR;
    const a = rot - Math.PI / 2 + (i * Math.PI) / 5;
    const px = x + Math.cos(a) * r;
    const py = y + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
}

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

/** Gift-cheer eye: a pulsing heart (small gifts) or a twinkling gold star (big gifts). */
function drawCheerEye(ctx: CanvasRenderingContext2D, x: number, y: number, isStar: boolean, pulse: number): void {
  ctx.save();
  ctx.lineWidth = 1.6;
  if (isStar) {
    traceStar(ctx, x, y, 6.2 + pulse * 0.9, 2.8, pulse * 0.25);
    fillAndOutline(ctx, FROG_COLORS.STAR_EYE);
  } else {
    traceHeart(ctx, x, y, 5 + pulse * 0.8);
    fillAndOutline(ctx, FROG_COLORS.HEART_EYE);
  }
  // Tiny shine
  ctx.beginPath();
  ctx.arc(x - 1.6, y - 1.6, 1.1, 0, TAU);
  ctx.fillStyle = FROG_COLORS.EYE_WHITE;
  ctx.fill();
  ctx.restore();
}

function drawHead(
  ctx: CanvasRenderingContext2D,
  hx: number,
  hy: number,
  mode: FrogMascotMode,
  spin: number,
  isStarEyes: boolean,
  eyePulse: number
): void {
  const L = FROG_LAYOUT;
  ctx.beginPath();
  ctx.ellipse(hx, hy + 1, L.HEAD_RX, L.HEAD_RY, 0, 0, TAU);
  fillAndOutline(ctx, FROG_COLORS.SKIN);

  if (mode === 'CHEER') {
    drawCheerEye(ctx, hx - L.EYE_X, hy + L.EYE_Y, isStarEyes, eyePulse);
    drawCheerEye(ctx, hx + L.EYE_X, hy + L.EYE_Y, isStarEyes, eyePulse);
  } else if (mode === 'FRANTIC') {
    drawDizzyEye(ctx, hx - L.EYE_X, hy + L.EYE_Y, spin);
    drawDizzyEye(ctx, hx + L.EYE_X, hy + L.EYE_Y, -spin);
  } else {
    drawSleepyEye(ctx, hx - L.EYE_X, hy + L.EYE_Y);
    drawSleepyEye(ctx, hx + L.EYE_X, hy + L.EYE_Y);
  }

  ctx.fillStyle = mode === 'CHEER' ? FROG_COLORS.CHEEK_BRIGHT : FROG_COLORS.CHEEK;
  ctx.beginPath();
  ctx.ellipse(hx - 12, hy + 4, 3.4, 2.2, 0, 0, TAU);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(hx + 12, hy + 4, 3.4, 2.2, 0, 0, TAU);
  ctx.fill();

  // Small coral smile (a round "oh!" when frantic, a big open grin with tongue when cheering)
  ctx.lineWidth = 2;
  if (mode === 'CHEER') {
    ctx.beginPath();
    ctx.moveTo(hx - 7.5, hy + 5);
    ctx.quadraticCurveTo(hx, hy + 17, hx + 7.5, hy + 5);
    ctx.closePath();
    fillAndOutline(ctx, FROG_COLORS.OPEN_MOUTH);
    ctx.beginPath();
    ctx.ellipse(hx, hy + 10.6, 3.6, 2.3, 0, 0, TAU);
    ctx.fillStyle = FROG_COLORS.TONGUE;
    ctx.fill();
    ctx.lineWidth = OUTLINE_WIDTH;
    return;
  }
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
  traceSparkle(ctx, sx, sy, r);
  ctx.fillStyle = FROG_COLORS.SPARK;
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

/** Soft gold halo behind the sunflower hood (big gifts). */
function drawCheerGlow(ctx: CanvasRenderingContext2D, hx: number, hy: number, blend: number, cheerSec: number): void {
  const pulse = 0.75 + Math.sin(cheerSec * TAU * 1.4) * 0.25;
  ctx.save();
  ctx.fillStyle = FROG_COLORS.GLOW;
  ctx.globalAlpha = FROG_MASCOT.CHEER.GLOW_RING_ALPHA * blend * pulse;
  ctx.beginPath();
  ctx.arc(hx, hy, 44, 0, TAU);
  ctx.fill();
  ctx.globalAlpha = FROG_MASCOT.CHEER.GLOW_RING_ALPHA * 1.6 * blend * pulse;
  ctx.beginPath();
  ctx.arc(hx, hy, 36, 0, TAU);
  ctx.fill();
  ctx.restore();
}

/** Hearts rising from the head one after another, plus twinkles at the hood for medium+ gifts. */
function drawCheerHearts(
  ctx: CanvasRenderingContext2D,
  hx: number,
  hy: number,
  blend: number,
  cheerSec: number,
  tier: GiftTier
): void {
  const { HEART_COUNT, HEART_CYCLE_SEC, HEART_RISE_PX } = FROG_MASCOT.CHEER;
  ctx.save();
  ctx.lineWidth = 1.5;
  for (let i = 0; i < HEART_COUNT; i += 1) {
    const startSec = (i * HEART_CYCLE_SEC) / HEART_COUNT;
    if (cheerSec < startSec) continue;
    const t = ((cheerSec - startSec) % HEART_CYCLE_SEC) / HEART_CYCLE_SEC;
    const fade = t < 0.15 ? t / 0.15 : 1 - (t - 0.15) / 0.85;
    const x = hx + CHEER_HEART_X[i] + Math.sin(t * TAU + i) * 4;
    const y = hy - 16 - t * HEART_RISE_PX;
    ctx.globalAlpha = blend * fade;
    traceHeart(ctx, x, y, 4.6 + t * 2.6);
    fillAndOutline(ctx, CHEER_HEART_COLORS[i]);
  }
  if (tier !== 'SMALL') {
    for (let i = 0; i < 2; i += 1) {
      const side = i === 0 ? -1 : 1;
      const twinkle = Math.abs(Math.sin(cheerSec * TAU * 1.2 + i * 1.7));
      ctx.globalAlpha = blend * (0.35 + twinkle * 0.65);
      traceSparkle(ctx, hx + side * 30, hy - 30 + i * 6, 3 + twinkle * 4);
      fillAndOutline(ctx, FROG_COLORS.SPARK);
    }
  }
  ctx.restore();
}

/** One confetti burst out of the hood at the start of a big-gift cheer (falls back down as it fades). */
function drawCheerConfetti(ctx: CanvasRenderingContext2D, hx: number, hy: number, cheerSec: number): void {
  const { CONFETTI_BURST_SEC, CONFETTI_RADIUS_PX } = FROG_MASCOT.CHEER;
  const t = cheerSec / CONFETTI_BURST_SEC;
  if (t >= 1) return;
  const travel = 1 - (1 - t) * (1 - t);
  ctx.save();
  ctx.globalAlpha = 1 - t * t;
  for (let i = 0; i < CONFETTI_ANGLES.length; i += 1) {
    const angle = CONFETTI_ANGLES[i];
    const reach = CONFETTI_RADIUS_PX * (0.75 + (i % 3) * 0.15) * travel;
    const x = hx + Math.cos(angle) * reach;
    const y = hy - 6 + Math.sin(angle) * reach + t * t * 34;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(cheerSec * CONFETTI_SPIN[i]);
    ctx.fillStyle = CONFETTI_COLORS[i % CONFETTI_COLORS.length];
    ctx.fillRect(-3.2, -1.9, 6.4, 3.8);
    ctx.restore();
  }
  ctx.restore();
}

/**
 * Sunflower frog sitting on top of the tea shaker machine, legs hanging down its sides, hands gripping the
 * left clamp and the shaker cap. IDLE sits perfectly still. SHAKING follows the machine's shaker
 * (`shakerDy` = the shaker's current vertical offset, `shakePhase` = its oscillator phase) so frog and
 * bottle move in sync; FRANTIC (turbo / mishap) doubles the body jolt, spins the petals and goes dizzy.
 * CHEER (a viewer's gift) lets go of the shakers, waves both arms overhead, hops, and shows heart eyes with
 * floating hearts; big gifts get star eyes, a gold halo, spinning petals and a confetti burst.
 */
export function drawFrogMascot(
  ctx: CanvasRenderingContext2D,
  seatX: number,
  seatBaseY: number,
  mode: FrogMascotMode,
  elapsedSec: number,
  shakerDy: number,
  shakePhase: number,
  cheer: FrogCheerFrame | null
): void {
  const L = FROG_LAYOUT;
  const { SHAKING, FRANTIC, CHEER } = FROG_MASCOT;
  // A cheer with no frame left (e.g. the mascot was just hidden) falls back to sitting still
  const activeMode: FrogMascotMode = mode === 'CHEER' && !cheer ? 'IDLE' : mode;
  const isShaking = activeMode === 'SHAKING' || activeMode === 'FRANTIC';
  const ampMult = activeMode === 'FRANTIC' ? FRANTIC.AMP_MULT : 1;
  const cheerBlend = activeMode === 'CHEER' && cheer ? resolveCheerBlend(cheer) : 0;
  const cheerSec = cheer ? cheer.elapsedMs / 1000 : 0;
  const isBigCheer = cheer !== null && isBigCheerTier(cheer.tier);

  // Body follows the shaker in phase; the head lags a little (inertia). Cheering hops on its own beat.
  // While the barista dances the frog bounces on her beat; otherwise on its own hop rhythm
  const hopPulse =
    cheer && cheer.beatPulse !== null ? cheer.beatPulse : Math.abs(Math.sin(cheerSec * Math.PI * CHEER.HOP_HZ));
  const hop = cheerBlend * hopPulse * CHEER.HOP_PX;
  const bodyDy = (isShaking ? shakerDy * SHAKING.BODY_FOLLOW * ampMult : 0) - hop;
  const bodyDx = isShaking ? Math.cos(shakePhase) * SHAKING.BODY_SWAY_PX * ampMult : 0;
  const headDy = isShaking ? Math.sin(shakePhase - SHAKING.HEAD_LAG_RAD) * SHAKING.HEAD_JOLT_PX * ampMult : 0;
  const headDx = isShaking
    ? Math.cos(shakePhase - SHAKING.HEAD_LAG_RAD) * SHAKING.HEAD_JOLT_PX * 0.5 * ampMult
    : Math.sin(cheerSec * TAU * 1.1) * 2 * cheerBlend;
  const legSwing = isShaking
    ? Math.sin(shakePhase * 0.5) * SHAKING.LEG_SWING_PX * ampMult
    : Math.sin(cheerSec * Math.PI * CHEER.HOP_HZ) * CHEER.LEG_KICK_PX * cheerBlend;
  let petalSpin = 0;
  if (activeMode === 'FRANTIC') petalSpin = elapsedSec * FRANTIC.PETAL_SPIN_RAD_PER_SEC;
  else if (isShaking) petalSpin = Math.sin(shakePhase - SHAKING.HEAD_LAG_RAD) * SHAKING.PETAL_JITTER_RAD;
  else if (cheerBlend > 0) {
    petalSpin = isBigCheer
      ? cheerSec * CHEER.PETAL_SPIN_RAD_PER_SEC * cheerBlend
      : Math.sin(cheerSec * TAU * 1.5) * CHEER.PETAL_WOBBLE_RAD * cheerBlend;
  }

  ctx.save();
  ctx.translate(seatX, seatBaseY);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.lineWidth = OUTLINE_WIDTH;
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;

  const hx = bodyDx + headDx;
  const hy = L.HEAD_Y + bodyDy + headDy;
  // Halo sits behind the whole frog so it never washes out the shirt
  if (isBigCheer && cheerBlend > 0) drawCheerGlow(ctx, hx, hy, cheerBlend, cheerSec);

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

  drawSunflowerHood(ctx, hx, hy, petalSpin);
  const eyePulse = Math.abs(Math.sin(cheerSec * TAU * 1.6));
  drawHead(ctx, hx, hy, activeMode, elapsedSec * 6, isBigCheer, eyePulse);

  if (isShaking) drawMotionArcs(ctx, bodyDx, bodyDy, shakePhase);

  // Hands hold the shaker caps and move with them; a cheer lifts them overhead and waves them in turn
  for (let i = 0; i < 2; i += 1) {
    const side: -1 | 1 = i === 0 ? -1 : 1;
    const gripX = side < 0 ? FROG_MASCOT.LEFT_GRIP_X : FROG_MASCOT.RIGHT_GRIP_X;
    const gripY = (side < 0 ? FROG_MASCOT.LEFT_GRIP_Y : FROG_MASCOT.RIGHT_GRIP_Y) + shakerDy;
    let handX = gripX;
    let handY = gripY;
    if (cheerBlend > 0) {
      const wave = cheerSec * TAU * CHEER.WAVE_HZ + (side > 0 ? Math.PI : 0);
      const raisedX = side * CHEER.HAND_RAISE_X + Math.sin(wave) * CHEER.WAVE_PX + bodyDx;
      const raisedY = CHEER.HAND_RAISE_Y + Math.cos(wave) * 2.5 + bodyDy;
      handX = gripX + (raisedX - gripX) * cheerBlend;
      handY = gripY + (raisedY - gripY) * cheerBlend;
    }
    drawArm(ctx, side, bodyDx, bodyDy, handX, handY);
    drawHand(ctx, handX, handY);
  }

  if (activeMode === 'FRANTIC') drawFranticExtras(ctx, hx, hy, elapsedSec);
  if (cheerBlend > 0 && cheer) {
    drawCheerHearts(ctx, hx, hy, cheerBlend, cheerSec, cheer.tier);
    if (isBigCheer) drawCheerConfetti(ctx, hx, hy, cheerSec);
  }

  ctx.restore();
}
