import { DRINK_BAR_PALETTE, FROG_MASCOT, STAGE_METRICS } from '@shared/config';
import { DANCE_CUES } from '@shared/danceCatalog';
import type { DanceFace, DanceMotion } from './danceChoreography';
import { drawDanceSparkleStar, drawFloatingHeart, drawShoutBubble } from './drawDanceHands';
import { isFrogMascotEnabled } from './frogMascotState';
import { drawTalkingMouth } from './talkingMouth';

const OUTLINE = DRINK_BAR_PALETTE.OUTLINE;

/** Signature moments come from DANCE_CUES (shared with the choreography and the music). */
const CUPID_FX = {
  /** Arrow flight distance (px) and its heart trail. */
  ARROW_FLIGHT_PX: 300,
  ARROW_TRAIL_HEARTS: 5,
  BOW_HALF_HEIGHT: 30,
  BOW_BULGE: 16,
  HEART_COLORS: ['#F0788C', '#FF5E7E', '#FF8FA3'],
} as const;

const IDOL_FX = {
  RIBBON_COLORS: ['#FF7EB6', '#70D6FF'],
  STAR_COLORS: ['#FFD166', '#FF7EB6', '#70D6FF'],
} as const;

const HORSE_FX = {
  ROPE: '#C8893E',
  DUST: 'rgba(230, 205, 170, 0.9)',
  LOOP_RX: 30,
  LOOP_RY: 9,
} as const;

const APT_FX = {
  FLOOR_COLORS: ['#FF4F8B', '#FFD23F', '#3DDBD9', '#9B7BFF'],
} as const;

const FACE = {
  BLUSH: 'rgba(244, 139, 163, 0.55)',
  IDOL_BLUSH: 'rgba(255, 118, 162, 0.72)',
  MOUTH: '#E47B92',
  /** Eye centers (head-local) and the mouth line. */
  EYE_X: 14,
  EYE_Y: 5,
  MOUTH_Y: 14,
} as const;

function fillBlush(ctx: CanvasRenderingContext2D, color: string, scale: number): void {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.ellipse(-20, 12, 7.5 * scale, 4.2 * scale, 0, 0, Math.PI * 2);
  ctx.ellipse(20, 12, 7.5 * scale, 4.2 * scale, 0, 0, Math.PI * 2);
  ctx.fill();
}

function strokeHappyEye(ctx: CanvasRenderingContext2D, x: number): void {
  ctx.beginPath();
  ctx.arc(x, FACE.EYE_Y, 5.5, Math.PI * 1.15, Math.PI * 1.85, false);
  ctx.stroke();
}

/** ">" wink on the screen-right eye. */
function strokeWinkEye(ctx: CanvasRenderingContext2D): void {
  ctx.beginPath();
  ctx.moveTo(19, 2);
  ctx.lineTo(10, 5.5);
  ctx.lineTo(19, 9);
  ctx.stroke();
}

function fillOpenSmile(ctx: CanvasRenderingContext2D, width: number): void {
  ctx.beginPath();
  ctx.arc(0, FACE.MOUTH_Y, width, 0, Math.PI, false);
  ctx.closePath();
  ctx.fillStyle = FACE.MOUTH;
  ctx.fill();
  ctx.lineWidth = 2.2;
  ctx.strokeStyle = OUTLINE;
  ctx.stroke();
}

/** Big sparkly eye with a pink star in the pupil (the "Idol" star eye). */
function drawStarEye(ctx: CanvasRenderingContext2D, x: number, twinkle: number): void {
  ctx.beginPath();
  ctx.ellipse(x, FACE.EYE_Y, 6, 6.8, 0, 0, Math.PI * 2);
  ctx.fillStyle = '#4B3227';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = OUTLINE;
  ctx.stroke();
  drawDanceSparkleStar(ctx, x, FACE.EYE_Y + 0.5, 4 + twinkle * 0.8, '#FF7EB6');
  ctx.beginPath();
  ctx.arc(x - 2.4, FACE.EYE_Y - 3, 1.5, 0, Math.PI * 2);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
}

function drawSunglasses(ctx: CanvasRenderingContext2D): void {
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(-36, 2);
  ctx.lineTo(-24, 3);
  ctx.moveTo(24, 3);
  ctx.lineTo(36, 2);
  ctx.moveTo(-5, 3);
  ctx.quadraticCurveTo(0, 0, 5, 3);
  ctx.stroke();
  ctx.fillStyle = '#2B2230';
  for (const side of [-1, 1] as const) {
    ctx.beginPath();
    ctx.moveTo(side * 4, -1);
    ctx.lineTo(side * 25, -1);
    ctx.quadraticCurveTo(side * 25, 12, side * 15, 12);
    ctx.quadraticCurveTo(side * 4, 12, side * 4, -1);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
  // Lens glare
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.7)';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(-21, 2);
  ctx.lineTo(-17, 7);
  ctx.moveTo(8, 2);
  ctx.lineTo(12, 7);
  ctx.stroke();
}

/**
 * Signature dance faces in head-local coordinates (eyes at ±14, 5; mouth at 0, 14): Idol star eye + wink,
 * wink, Pikki Pikki deadpan, Gangnam sunglasses smirk, Cupid broken-heart pout, self-hug blush.
 */
export function drawDanceFace(
  ctx: CanvasRenderingContext2D,
  face: DanceFace,
  elapsedSec: number,
  /** Voice loudness 0..1: a thank-you spoken mid-dance still moves the mouth. */
  mouthOpen = 0
): void {
  ctx.save();
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 2.6;
  switch (face) {
    case 'idol':
      fillBlush(ctx, FACE.IDOL_BLUSH, 1.1);
      drawStarEye(ctx, -FACE.EYE_X, Math.sin(elapsedSec * 9));
      ctx.strokeStyle = OUTLINE;
      ctx.lineWidth = 2.6;
      strokeWinkEye(ctx);
      if (!drawTalkingMouth(ctx, mouthOpen, elapsedSec)) fillOpenSmile(ctx, 6.5);
      break;
    case 'wink':
      fillBlush(ctx, FACE.BLUSH, 1);
      strokeHappyEye(ctx, -FACE.EYE_X);
      strokeWinkEye(ctx);
      if (!drawTalkingMouth(ctx, mouthOpen, elapsedSec)) fillOpenSmile(ctx, 6.5);
      break;
    case 'deadpan':
      // Cute playful ":3" cat-smile with sparkling eyes and soft rosy cheeks (never grumpy)
      fillBlush(ctx, FACE.IDOL_BLUSH, 1.08);
      for (const side of [-1, 1] as const) {
        const ex = side * FACE.EYE_X;
        ctx.beginPath();
        ctx.arc(ex, FACE.EYE_Y, 4.6, 0, Math.PI * 2);
        ctx.fillStyle = OUTLINE;
        ctx.fill();
        ctx.beginPath();
        ctx.arc(ex - 1.5, FACE.EYE_Y - 1.5, 1.7, 0, Math.PI * 2);
        ctx.arc(ex + 1.6, FACE.EYE_Y + 1.4, 0.9, 0, Math.PI * 2);
        ctx.fillStyle = '#FFFFFF';
        ctx.fill();
      }
      if (!drawTalkingMouth(ctx, mouthOpen, elapsedSec)) {
        ctx.beginPath();
        ctx.moveTo(-6, FACE.MOUTH_Y);
        ctx.quadraticCurveTo(-3, FACE.MOUTH_Y + 4.5, 0, FACE.MOUTH_Y + 0.5);
        ctx.quadraticCurveTo(3, FACE.MOUTH_Y + 4.5, 6, FACE.MOUTH_Y);
        ctx.lineWidth = 2.3;
        ctx.strokeStyle = OUTLINE;
        ctx.stroke();
      }
      break;
    case 'shades':
      fillBlush(ctx, FACE.IDOL_BLUSH, 1.05);
      drawSunglasses(ctx);
      if (!drawTalkingMouth(ctx, mouthOpen, elapsedSec)) fillOpenSmile(ctx, 5.8);
      break;
    case 'pout':
      // Cute glossy puppy eyes and sweet shy "o" mouth (no grumpy furrowed brows)
      fillBlush(ctx, FACE.IDOL_BLUSH, 1.12);
      for (const side of [-1, 1] as const) {
        ctx.beginPath();
        ctx.arc(side * FACE.EYE_X, FACE.EYE_Y, 4.8, 0, Math.PI * 2);
        ctx.fillStyle = OUTLINE;
        ctx.fill();
        ctx.beginPath();
        ctx.arc(side * FACE.EYE_X - 1.6, FACE.EYE_Y - 1.7, 1.9, 0, Math.PI * 2);
        ctx.arc(side * FACE.EYE_X + 1.6, FACE.EYE_Y + 1.5, 1.1, 0, Math.PI * 2);
        ctx.fillStyle = '#FFFFFF';
        ctx.fill();
      }
      if (!drawTalkingMouth(ctx, mouthOpen, elapsedSec)) {
        ctx.beginPath();
        ctx.ellipse(0, FACE.MOUTH_Y + 1.5, 3.2, 3.6, 0, 0, Math.PI * 2);
        ctx.fillStyle = FACE.MOUTH;
        ctx.fill();
        ctx.lineWidth = 2.1;
        ctx.strokeStyle = OUTLINE;
        ctx.stroke();
      }
      break;
    case 'blush':
      fillBlush(ctx, FACE.IDOL_BLUSH, 1.25);
      strokeHappyEye(ctx, -FACE.EYE_X);
      strokeHappyEye(ctx, FACE.EYE_X);
      if (!drawTalkingMouth(ctx, mouthOpen, elapsedSec)) fillOpenSmile(ctx, 5);
      break;
    default:
      break;
  }
  ctx.restore();
}

function isCount(list: readonly number[], count: number): boolean {
  return list.includes(count);
}

function easeOutCubic(t: number): number {
  const u = 1 - t;
  return 1 - u * u * u;
}

/** Bow held in the left hand, string pulled to the right hand (or straight once released), arrow on the string. */
function drawCupidBowAndArrow(ctx: CanvasRenderingContext2D, dance: DanceMotion, released: boolean, flightT: number): void {
  const F = CUPID_FX;
  const bx = dance.leftHandX;
  const by = dance.leftHandY;
  const topX = bx + 5;
  const topY = by - F.BOW_HALF_HEIGHT;
  const botY = by + F.BOW_HALF_HEIGHT;
  // String (twangs vibrantly right after release instead of snapping flat)
  ctx.lineCap = 'round';
  ctx.strokeStyle = '#FFFDF9';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(topX, topY);
  if (released) {
    const twangDecay = Math.max(0, 1 - flightT * 2.2);
    const twangX = Math.sin(flightT * 44) * 10 * twangDecay;
    ctx.quadraticCurveTo(topX + twangX, by, topX, botY);
  } else {
    ctx.lineTo(dance.rightHandX, dance.rightHandY);
    ctx.lineTo(topX, botY);
  }
  ctx.stroke();
  // Bow wood: pink arc bulging away from the archer
  ctx.beginPath();
  ctx.moveTo(topX, topY);
  ctx.quadraticCurveTo(bx - F.BOW_BULGE, by, topX, botY);
  ctx.lineWidth = 7;
  ctx.strokeStyle = OUTLINE;
  ctx.stroke();
  ctx.lineWidth = 4;
  ctx.strokeStyle = '#FF6F91';
  ctx.stroke();
  drawFloatingHeart(ctx, topX, topY - 2, 4.4, '#FFD166');
  drawFloatingHeart(ctx, topX, botY + 4, 4.4, '#FFD166');

  // Arrow: nocked on the string, or flying smoothly to hit the frog mascot with a heart + energy trail
  const frogTargetActive = isFrogMascotEnabled();
  const impactFlightT = FROG_MASCOT.CUPID_HIT.ARROW_IMPACT_FLIGHT_T;
  const hasImpactedFrog = released && frogTargetActive && flightT >= impactFlightT;
  const travelT = frogTargetActive ? Math.min(1, flightT / impactFlightT) : flightT;
  const startTipX = bx - 22;
  const targetTipX = frogTargetActive
    ? FROG_MASCOT.SEAT_X + FROG_MASCOT.CUPID_HIT.ARROW_HIT_OFFSET_X
    : topX - F.ARROW_FLIGHT_PX - 64;
  const targetTipY = frogTargetActive
    ? FROG_MASCOT.SEAT_BASE_Y + FROG_MASCOT.CUPID_HIT.ARROW_HIT_OFFSET_Y
    : by;

  const tipX = released ? startTipX + (targetTipX - startTipX) * travelT : startTipX;
  const tipY = released ? by + (targetTipY - by) * travelT : by;
  const nockX = released ? tipX + 64 : dance.rightHandX;
  const nockY = released ? tipY + (by - targetTipY) * 0.15 : dance.rightHandY;

  // Muzzle release burst right in front of the bow when the shot fires
  if (released && flightT < 0.45) {
    const burstT = flightT / 0.45;
    const muzzleX = bx - 16;
    ctx.save();
    ctx.globalAlpha *= (1 - burstT) * 0.92;
    ctx.beginPath();
    ctx.ellipse(muzzleX - burstT * 10, by, 6 + burstT * 12, 16 + burstT * 20, 0, 0, Math.PI * 2);
    ctx.lineWidth = 3.2 * (1 - burstT * 0.5);
    ctx.strokeStyle = '#FF7EA8';
    ctx.stroke();
    // Forward comic speed lines snapping off the bow
    ctx.lineCap = 'round';
    ctx.lineWidth = 2.4;
    ctx.strokeStyle = '#FFD166';
    for (let i = -1; i <= 1; i += 1) {
      const sy = by + i * 14;
      const sx = muzzleX - 8 - burstT * 26;
      ctx.beginPath();
      ctx.moveTo(sx + 16, sy);
      ctx.lineTo(sx - 8, sy + i * 4);
      ctx.stroke();
    }
    drawDanceSparkleStar(ctx, muzzleX - 10 - burstT * 16, by - 16 - burstT * 8, 5.5 * (1 - burstT * 0.4), '#FFD166');
    drawDanceSparkleStar(ctx, muzzleX - 12 - burstT * 18, by + 16 + burstT * 8, 4.8 * (1 - burstT * 0.4), '#FF8FA3');
    ctx.restore();
  }

  if (released) {
    const postImpactFade = hasImpactedFrog
      ? Math.max(0, 1 - (flightT - impactFlightT) / (1 - impactFlightT))
      : 1;
    // Glowing pink-gold kinetic speed ribbon behind the arrow
    const streakStartT = Math.max(0, travelT - 0.52);
    const streakStartX = startTipX + (targetTipX - startTipX) * streakStartT + 20;
    const streakStartY = by + (targetTipY - by) * streakStartT;
    ctx.save();
    ctx.globalAlpha *= 0.65 * postImpactFade;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(streakStartX, streakStartY);
    ctx.lineTo(tipX + 18, tipY);
    ctx.lineWidth = 10;
    ctx.strokeStyle = 'rgba(255, 126, 168, 0.45)';
    ctx.stroke();
    ctx.lineWidth = 3.4;
    ctx.strokeStyle = '#FFF5B8';
    ctx.stroke();
    ctx.restore();

    for (let i = 1; i <= F.ARROW_TRAIL_HEARTS; i += 1) {
      const lag = i * 0.06;
      const trailProgress = travelT - lag;
      if (trailProgress <= 0) continue;
      const hx = startTipX + (targetTipX - startTipX) * trailProgress + 16;
      const hy = by + (targetTipY - by) * trailProgress;
      ctx.save();
      ctx.globalAlpha *= (1 - i / (F.ARROW_TRAIL_HEARTS + 1)) * postImpactFade;
      if (i % 2 === 1) {
        drawFloatingHeart(ctx, hx, hy + Math.sin(i * 1.7) * 6, 4.4 + i * 0.4, F.HEART_COLORS[i % F.HEART_COLORS.length]);
      } else {
        drawDanceSparkleStar(ctx, hx, hy - Math.sin(i * 1.7) * 6, 4.2 + i * 0.3, '#FFD166');
      }
      ctx.restore();
    }
  }
  if (!hasImpactedFrog) {
    ctx.save();
    ctx.globalAlpha *= released ? 1 - Math.max(0, flightT - 0.8) * 5 : 1;
    ctx.beginPath();
    ctx.moveTo(nockX, nockY);
    ctx.lineTo(tipX + 6, tipY);
    ctx.lineWidth = 5;
    ctx.strokeStyle = OUTLINE;
    ctx.stroke();
    ctx.lineWidth = 2.6;
    ctx.strokeStyle = '#FFE6A8';
    ctx.stroke();
    // Fletching
    ctx.fillStyle = '#FF8FA3';
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(nockX, nockY);
    ctx.lineTo(nockX + 8, nockY - 6);
    ctx.lineTo(nockX + 4, nockY);
    ctx.lineTo(nockX + 8, nockY + 6);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.save();
    ctx.translate(tipX, tipY);
    ctx.rotate(-Math.PI / 2);
    drawFloatingHeart(ctx, 0, 0, 8.5, '#FF5E7E');
    ctx.restore();
    ctx.restore();
  }
  if (!released) {
    // Pulsing pastel pink charge glow & sparkles around the nocked heart arrowhead
    ctx.save();
    ctx.globalAlpha *= 0.32 + dance.beatPulse * 0.28;
    ctx.beginPath();
    ctx.arc(tipX, tipY, 12 + dance.beatPulse * 5, 0, Math.PI * 2);
    ctx.fillStyle = '#FF8FA3';
    ctx.fill();
    ctx.restore();
    drawDanceSparkleStar(ctx, tipX - 10, tipY - 10, 4.5 + dance.beatPulse * 3.2, '#FFD166');
    drawDanceSparkleStar(ctx, tipX - 8, tipY + 12, 3.2 + dance.beatPulse * 2.4, '#FF7EB6');
  }
}

/** Heart cracked in two halves that drift apart and droop (count 2: "break the heart"). */
function drawBrokenHeart(ctx: CanvasRenderingContext2D, cx: number, cy: number, t: number): void {
  const spread = easeOutCubic(t) * 26;
  const drop = t * t * 18;
  ctx.save();
  ctx.globalAlpha *= 1 - Math.max(0, t - 0.7) / 0.3;
  for (const side of [-1, 1] as const) {
    ctx.save();
    ctx.translate(cx + side * spread, cy + drop);
    ctx.rotate(side * t * 0.5);
    ctx.beginPath();
    ctx.rect(side < 0 ? -20 : 0, -20, 20, 30);
    ctx.clip();
    drawFloatingHeart(ctx, side * 1.5, 0, 16, '#F0788C');
    ctx.restore();
  }
  // Zigzag crack sparkle at the split
  if (t < 0.35) {
    ctx.beginPath();
    ctx.moveTo(cx, cy - 8);
    ctx.lineTo(cx - 3, cy - 2);
    ctx.lineTo(cx + 3, cy + 2);
    ctx.lineTo(cx, cy + 7);
    ctx.lineWidth = 2;
    ctx.strokeStyle = OUTLINE;
    ctx.stroke();
  }
  ctx.restore();
}

/**
 * Bắn Tim ("Cupid" challenge) overlays: broken heart, self-hug hearts, bow & arrow shot with a heart trail,
 * and a heart that zooms toward the camera on the last count.
 */
export function drawCupidEffects(ctx: CanvasRenderingContext2D, dance: DanceMotion, cx: number, headY: number): void {
  const F = CUPID_FX;
  const Q = DANCE_CUES.CUPID;
  const count = dance.poseCount;
  if (count === Q.BREAK_COUNT) {
    drawBrokenHeart(ctx, cx, headY - 58, Math.min(1, dance.countFrac * 1.6));
    return;
  }
  if (count === Q.HUG_COUNT) {
    for (let i = 0; i < 4; i += 1) {
      const t = (dance.countFrac + i * 0.25) % 1;
      const side = i % 2 === 0 ? -1 : 1;
      ctx.save();
      ctx.globalAlpha *= Math.min(1, t * 4) * (1 - t);
      drawFloatingHeart(ctx, cx + side * (46 + t * 16), headY + 30 - t * 70, 5 + (i % 2) * 2, F.HEART_COLORS[i % 3]);
      ctx.restore();
    }
    return;
  }
  if (count === Q.DRAW_COUNT || count === Q.RELEASE_COUNT) {
    const isReleased = count === Q.RELEASE_COUNT && dance.countFrac >= Q.RELEASE_AT;
    const flightT = isReleased ? Math.min(1, (dance.countFrac - Q.RELEASE_AT) / (1 - Q.RELEASE_AT)) : 0;
    drawCupidBowAndArrow(ctx, dance, isReleased, flightT);
    return;
  }
  if (count === Q.CAMERA_HEART_COUNT) {
    // Heart launched from the finger heart, growing as it "flies at the viewer" (drifts away from the face)
    const t = dance.countFrac;
    ctx.save();
    ctx.globalAlpha *= Math.min(1, t * 5) * (1 - t * t);
    drawFloatingHeart(ctx, dance.rightHandX + 30 + t * 40, dance.rightHandY - 20 - t * 40, 8 + easeOutCubic(t) * 30);
    ctx.restore();
  }
}

/** Two pastel ribbons twirling around the waist while the idol spins. */
function drawSpinRibbons(ctx: CanvasRenderingContext2D, cx: number, cy: number, spin: number): void {
  const a = spin * Math.PI * 2;
  ctx.save();
  ctx.lineCap = 'round';
  for (let i = 0; i < IDOL_FX.RIBBON_COLORS.length; i += 1) {
    const start = a + i * Math.PI;
    ctx.beginPath();
    ctx.ellipse(cx, cy + i * 18, 70 - i * 6, 18, 0, start, start + Math.PI * 1.1);
    ctx.lineWidth = 7;
    ctx.strokeStyle = OUTLINE;
    ctx.stroke();
    ctx.lineWidth = 4.4;
    ctx.strokeStyle = IDOL_FX.RIBBON_COLORS[i];
    ctx.stroke();
    const sx = cx + Math.cos(start + Math.PI * 1.1) * (70 - i * 6);
    const sy = cy + i * 18 + Math.sin(start + Math.PI * 1.1) * 18;
    drawDanceSparkleStar(ctx, sx, sy, 5.5, IDOL_FX.STAR_COLORS[i]);
  }
  ctx.restore();
}

/**
 * Vũ Đạo Idol (YOASOBI "Idol") overlays: twinkling stars at the V-sign wink, a star burst from the pointing
 * finger, cheek hearts, ribbons while spinning, a gold star on the heart crown.
 */
export function drawIdolEffects(ctx: CanvasRenderingContext2D, dance: DanceMotion, cx: number, headY: number): void {
  const Q = DANCE_CUES.IDOL;
  const count = dance.poseCount;
  const twinkle = 1 - dance.beatFrac;
  if (isCount(Q.V_WINK_COUNTS, count)) {
    for (let i = 0; i < 3; i += 1) {
      const a = -0.9 + i * 0.7 + dance.countFrac * 0.6;
      drawDanceSparkleStar(
        ctx,
        dance.rightHandX + Math.cos(a) * (24 + i * 4),
        dance.rightHandY - 10 + Math.sin(a) * 20,
        3 + twinkle * 3 * ((i + dance.beatIndex) % 2 === 0 ? 1 : 0.5),
        IDOL_FX.STAR_COLORS[i]
      );
    }
  } else if (isCount(Q.POINT_COUNTS, count)) {
    const dx = dance.rightHandX - cx;
    for (let i = 0; i < 4; i += 1) {
      const t = (dance.beatFrac + i * 0.25) % 1;
      ctx.save();
      ctx.globalAlpha *= 1 - t;
      drawDanceSparkleStar(ctx, dance.rightHandX + Math.sign(dx) * (14 + t * 46), dance.rightHandY - 8 - t * 16 + (i - 1.5) * 6, 3 + t * 3, IDOL_FX.STAR_COLORS[i % 3]);
      ctx.restore();
    }
  } else if (count === Q.CHEEK_COUNT) {
    const pop = twinkle;
    drawFloatingHeart(ctx, cx - 56, headY - 6 - pop * 8, 5 + pop * 3);
    drawFloatingHeart(ctx, cx + 56, headY - 6 - pop * 8, 5 + pop * 3);
  }
  if (dance.spinProgress >= 0) {
    drawSpinRibbons(ctx, cx, headY + 70, dance.spinProgress);
  }
}

/** Little dust clouds under the trotting feet (left / right alternate on every half beat). */
function drawGallopDust(ctx: CanvasRenderingContext2D, cx: number, dance: DanceMotion): void {
  const halfBeat = dance.beatFrac < 0.5 ? 0 : 1;
  const t = (dance.beatFrac * 2) % 1;
  const side = (dance.beatIndex + halfBeat) % 2 === 0 ? -1 : 1;
  const baseY = STAGE_METRICS.COUNTER_TOP_Y - 4;
  ctx.save();
  ctx.globalAlpha *= 1 - t;
  ctx.fillStyle = HORSE_FX.DUST;
  ctx.strokeStyle = 'rgba(59, 40, 32, 0.35)';
  ctx.lineWidth = 1.4;
  for (let i = 0; i < 3; i += 1) {
    ctx.beginPath();
    ctx.arc(cx + side * (24 + i * 10 + t * 14), baseY - i * 3 - t * 8, 5 + t * 6 - i, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();
}

/** Rope from the raised fist to a spinning lasso loop above it. */
function drawLasso(ctx: CanvasRenderingContext2D, dance: DanceMotion): void {
  const hx = dance.rightHandX;
  const hy = dance.rightHandY;
  const loopY = hy - 22;
  const a = dance.beatPhase * 2;
  const knotX = hx + Math.cos(a) * HORSE_FX.LOOP_RX;
  const knotY = loopY + Math.sin(a) * HORSE_FX.LOOP_RY;
  ctx.save();
  ctx.lineCap = 'round';
  for (const [w, color] of [[5.6, OUTLINE], [3, HORSE_FX.ROPE]] as const) {
    ctx.lineWidth = w;
    ctx.strokeStyle = color;
    ctx.beginPath();
    ctx.ellipse(hx, loopY, HORSE_FX.LOOP_RX, HORSE_FX.LOOP_RY, 0, 0, Math.PI * 2);
    ctx.moveTo(hx, hy - 4);
    ctx.quadraticCurveTo(hx + Math.cos(a) * 8, hy - 14, knotX, knotY);
    ctx.stroke();
  }
  // Swoosh lines trailing the loop
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.ellipse(hx, loopY, HORSE_FX.LOOP_RX + 9, HORSE_FX.LOOP_RY + 5, 0, a - 1.2, a - 0.3);
  ctx.stroke();
  ctx.restore();
}

/** Cưỡi Ngựa ("Gangnam Style") overlays: trot dust, spinning lasso, sunglasses glint, "HEY!" burst. */
export function drawHorseRideEffects(
  ctx: CanvasRenderingContext2D,
  dance: DanceMotion,
  cx: number,
  headY: number,
  shout: string
): void {
  const Q = DANCE_CUES.HORSE;
  const count = dance.poseCount;
  if (isCount(Q.GALLOP_COUNTS, count) || isCount(Q.LASSO_COUNTS, count)) {
    drawGallopDust(ctx, cx, dance);
  }
  if (isCount(Q.LASSO_COUNTS, count) && dance.countFrac > 0.15) {
    drawLasso(ctx, dance);
  }
  if (isCount(Q.SHADES_COUNTS, count) && dance.countFrac > 0.35) {
    const glint = Math.sin(Math.min(1, (dance.countFrac - 0.35) / 0.4) * Math.PI);
    drawDanceSparkleStar(ctx, cx - 16, headY - 4, 2 + glint * 7, '#FFFFFF');
  }
  if (isCount(Q.HEY_COUNTS, count)) {
    const pop = 1 - dance.beatFrac;
    ctx.save();
    ctx.globalAlpha *= Math.min(1, pop * 1.6);
    drawShoutBubble(ctx, cx, Math.min(dance.leftHandY, dance.rightHandY) - 30 - dance.beatFrac * 10, 0.9 + pop * 0.3, shout, '#FFE066', '#E8335E');
    ctx.restore();
  }
}

/**
 * Chồng Tay APT overlays: floor numbers popping beside the top fist as the fists stack up (the "apateu" game),
 * "APT!" bursts, head-shake motion arcs, an X flash on the crossed arms, sparkles off the pointing finger.
 */
export function drawAptEffects(ctx: CanvasRenderingContext2D, dance: DanceMotion, cx: number, headY: number, shout: string): void {
  const Q = DANCE_CUES.APT;
  const count = dance.poseCount;
  const pop = 1 - dance.beatFrac;
  if (isCount(Q.STACK_COUNTS, count)) {
    const isTopLeft = dance.leftHandY < dance.rightHandY;
    const topX = isTopLeft ? dance.leftHandX : dance.rightHandX;
    const topY = Math.min(dance.leftHandY, dance.rightHandY);
    // Floors 1..4 over the two stacking counts (one new floor per beat)
    const isFirstStackCount = !isCount(Q.STACK_COUNTS, count - 1);
    const floor = (isFirstStackCount ? 1 : 3) + Math.floor(dance.countFrac * 2);
    const color = APT_FX.FLOOR_COLORS[(floor - 1) % APT_FX.FLOOR_COLORS.length];
    ctx.save();
    ctx.globalAlpha *= Math.min(1, pop * 2);
    ctx.beginPath();
    ctx.arc(topX, topY, 12 + (1 - pop) * 14, 0, Math.PI * 2);
    ctx.lineWidth = 3;
    ctx.strokeStyle = color;
    ctx.stroke();
    const bx = topX + 34;
    const by = topY - 6 - (1 - pop) * 8;
    ctx.beginPath();
    ctx.arc(bx, by, 11 + pop * 2, 0, Math.PI * 2);
    ctx.fillStyle = color;
    ctx.fill();
    ctx.lineWidth = 2.2;
    ctx.strokeStyle = OUTLINE;
    ctx.stroke();
    ctx.font = '900 14px "Fredoka", "Nunito", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#FFFDF9';
    ctx.lineWidth = 3;
    ctx.strokeText(String(floor), bx, by + 1);
    ctx.fillText(String(floor), bx, by + 1);
    ctx.restore();
    return;
  }
  if (isCount(Q.SHOUT_COUNTS, count)) {
    ctx.save();
    ctx.globalAlpha *= Math.min(1, pop * 1.6);
    drawShoutBubble(ctx, cx, Math.min(dance.leftHandY, dance.rightHandY) - 32 - dance.beatFrac * 10, 0.9 + pop * 0.3, shout, '#FFD23F', '#E0306E');
    ctx.restore();
    return;
  }
  if (isCount(Q.HEAD_SHAKE_COUNTS, count)) {
    ctx.save();
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = 2.4;
    ctx.lineCap = 'round';
    for (const side of [-1, 1] as const) {
      for (let i = 0; i < 2; i += 1) {
        ctx.beginPath();
        ctx.arc(cx, headY - 4, 48 + i * 8, side < 0 ? Math.PI - 0.35 : -0.35, side < 0 ? Math.PI + 0.35 : 0.35);
        ctx.stroke();
      }
    }
    ctx.restore();
    return;
  }
  if (isCount(Q.CROSS_COUNTS, count) && dance.countFrac > 0.3) {
    const t = Math.min(1, (dance.countFrac - 0.3) / 0.3);
    ctx.save();
    ctx.globalAlpha *= 1 - Math.max(0, dance.countFrac - 0.75) * 4;
    ctx.lineCap = 'round';
    const midX = (dance.leftHandX + dance.rightHandX) / 2;
    const midY = (dance.leftHandY + dance.rightHandY) / 2 - 4;
    const r = 18 + t * 22;
    for (const [w, color] of [[7, OUTLINE], [4, '#FFD23F']] as const) {
      ctx.lineWidth = w;
      ctx.strokeStyle = color;
      ctx.beginPath();
      ctx.moveTo(midX - r, midY - r);
      ctx.lineTo(midX - r * 0.55, midY - r * 0.55);
      ctx.moveTo(midX + r, midY - r);
      ctx.lineTo(midX + r * 0.55, midY - r * 0.55);
      ctx.stroke();
    }
    ctx.restore();
    return;
  }
  if (isCount(Q.POINT_COUNTS, count)) {
    drawDanceSparkleStar(ctx, dance.rightHandX + 22, dance.rightHandY - 14, 3 + pop * 4, '#FFD23F');
  }
}
