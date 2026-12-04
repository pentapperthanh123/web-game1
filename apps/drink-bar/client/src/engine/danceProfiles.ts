import { LANG_LA_DANCE } from '@shared/config';
import { DANCE_BEATS_PER_COUNT, DANCE_CATALOG_MAP, getDanceRoutineMs } from '@shared/danceCatalog';
import type { DanceStyle } from '@shared/types';
import type { DanceMotion, PoseMove } from './danceChoreography';

/**
 * Pure audio-locked beat clock snapshot (seconds from audio.currentTime / AudioContext.currentTime).
 */
export interface DanceBeatClock {
  danceLocalSec: number;
  bpm: number;
  beatPos: number;
  beatIndex: number;
  beatFrac: number;
  beatPhase: number;
  beatSin: number;
  beatCos: number;
  halfBeatSin: number;
  doubleSin: number;
  doubleCos: number;
  /** Downbeat-locked transient (1.0 at exact drum downbeat beatFrac = 0, exponential rebound). */
  downbeatSnap: number;
  /** Unified musical pulse peaked right on downbeats (0..1) for body, frog, maneki & theme hats. */
  beatPulse: number;
}

const CHOREO_TUNING = {
  DOWNBEAT_DECAY: 4.2,
  DOWNBEAT_WEIGHT: 0.65,
  COS_WEIGHT: 0.35,
  APT_STACK_ARC_X_PX: 16,
  APT_STACK_LAND_PX: 5,
  APT_PUNCH_SNAP_PX: 15,
  APT_HEAD_SHAKE_RAD: 0.25,
  HORSE_LASSO_RX: 18,
  HORSE_LASSO_RY: 9,
  HORSE_REIN_BOUNCE_PX: 8,
  HORSE_DOUBLE_HOP_PX: 10,
  IDOL_WOTA_SWEEP_PX: 38,
  IDOL_WOTA_ARC_LIFT_PX: 14,
  IDOL_WOTA_CIRCLE_RX: 26,
  IDOL_WOTA_CIRCLE_RY: 20,
  IDOL_WINK_HEAD_RAD: 0.14,
  LANGLA_SEAL_SNAP_PX: 6,
  LANGLA_DROP_HEAD_RAD: 0.13,
  LANGLA_FLUTTER_PX: 4.5,
} as const;

const HORSE_TROT_LEG_SIGNS: readonly number[] = [-1, 1, -1, -1, 1, -1, 1, 1];

export function clampDanceUnit(value: number): number {
  if (value <= 0) return 0;
  if (value >= 1) return 1;
  return value;
}

/**
 * Computes BPM beat clock directly from the active music playback timestamp (`audioCurrentTimeSec`),
 * eliminating drift between visual frames and audio output.
 */
export function resolveDanceBeatClock(
  danceStyle: DanceStyle,
  audioCurrentTimeSec: number | null,
  danceStartedAt: number,
  fallbackElapsedSec: number
): DanceBeatClock {
  const bpm = DANCE_CATALOG_MAP[danceStyle]?.bpm ?? 120;
  const wallSec = danceStartedAt > 0 ? Math.max(0, (Date.now() - danceStartedAt) / 1000) : fallbackElapsedSec;
  const danceLocalSec = audioCurrentTimeSec !== null ? Math.max(0, audioCurrentTimeSec) : wallSec;

  const beatPos = danceLocalSec * (bpm / 60);
  const beatIndex = Math.floor(beatPos);
  const beatFrac = beatPos - beatIndex;
  const beatPhase = beatPos * Math.PI;
  const beatSin = Math.sin(beatPhase);
  const beatCos = Math.cos(beatPhase);
  const halfBeatSin = Math.sin(beatPhase * 0.5);
  const doubleSin = Math.sin(beatPhase * 2);
  const doubleCos = Math.cos(beatPhase * 2);
  const downbeatSnap = Math.exp(-beatFrac * CHOREO_TUNING.DOWNBEAT_DECAY);
  const beatPulse =
    downbeatSnap * CHOREO_TUNING.DOWNBEAT_WEIGHT +
    Math.pow(Math.abs(beatCos), 1.4) * CHOREO_TUNING.COS_WEIGHT;

  return {
    danceLocalSec,
    bpm,
    beatPos,
    beatIndex,
    beatFrac,
    beatPhase,
    beatSin,
    beatCos,
    halfBeatSin,
    doubleSin,
    doubleCos,
    downbeatSnap,
    beatPulse,
  };
}

/**
 * Gangnam-style 8-step horse trot cadence ("Left, Right, Left-Left, Right, Left, Right-Right")
 * quantized on half-beats so hooves and crossed reins snap together cleanly at 132 BPM.
 */
function resolveHorseTrotLegWave(beatPos: number): number {
  const stepIdx = Math.floor(beatPos * 2) % HORSE_TROT_LEG_SIGNS.length;
  const nextStepIdx = (stepIdx + 1) % HORSE_TROT_LEG_SIGNS.length;
  const stepFrac = (beatPos * 2) % 1;
  const smooth = stepFrac * stepFrac * (3 - 2 * stepFrac);
  const a = HORSE_TROT_LEG_SIGNS[stepIdx];
  const b = HORSE_TROT_LEG_SIGNS[nextStepIdx];
  return a + (b - a) * smooth;
}

export interface LangLaFrameOutput {
  ninjaPhase: number;
  ninjaCloneSeal: number;
  ninjaPoof: number;
  ninjaPhase3Sec: number;
  leftHandShape: DanceMotion['leftHandShape'];
  rightHandShape: DanceMotion['rightHandShape'];
  turnScaleX: number;
  spinProgress: number;
  bodyLeanRad: number;
  swayX: number;
  bounceY: number;
  headTiltRad: number;
  hipShakeX: number;
  hipTiltRad: number;
  legBeatOffset: number;
  leftHandX: number;
  leftHandY: number;
  rightHandX: number;
  rightHandY: number;
  elbowOutX: number;
  elbowDownY: number;
}

/**
 * Choreography evaluator for "Vũ Điệu Làng Lá":
 * 6 unique non-repeating chapters across the full 20s song:
 * 1. Kết Ấn Nhẫn Giả -> 2. Naruto Dash Run -> 3. "+" Clone Seal -> 4. Cyclone Hooks -> 5. Kunai X-Slash -> 6. 360° Typhoon Spin & Finale!
 */
export function evaluateLangLaChoreography(
  clock: DanceBeatClock,
  centerX: number,
  torsoBaseY: number,
  amp: number,
  out: LangLaFrameOutput
): void {
  const L = LANG_LA_DANCE;
  const routineSec = getDanceRoutineMs('lang_la') / 1000;
  const progress = clampDanceUnit(clock.danceLocalSec / routineSec);

  out.ninjaPhase = 0;
  out.ninjaCloneSeal = 0;
  out.ninjaPoof = 0;
  out.ninjaPhase3Sec = 0;
  out.leftHandShape = 'round';
  out.rightHandShape = 'round';
  out.turnScaleX = 1;
  out.spinProgress = -1;

  // Chapter 1: Crisp shinobi hand seals flipping strictly on downbeat
  if (progress < L.SEAL_END) {
    out.ninjaPhase = 1;
    out.bodyLeanRad = 0;
    out.swayX = clock.halfBeatSin * 3.5 * amp;
    out.bounceY = (L.SEAL_CROUCH_PX - clock.downbeatSnap * L.SEAL_BOUNCE_PX) * amp;
    out.headTiltRad = clock.halfBeatSin * 0.06 * amp;
    out.hipShakeX = 0;
    out.hipTiltRad = 0;
    out.legBeatOffset = clock.beatSin * L.SEAL_KNEE_PX * amp;
    const cx = centerX + out.swayX;
    const torsoY = torsoBaseY + out.bounceY;
    const flip = clock.beatIndex % 2 === 0 ? 1 : -1;
    const snapBoost = clock.downbeatSnap * CHOREO_TUNING.LANGLA_SEAL_SNAP_PX;
    const sealY = torsoY + L.SEAL_HAND_Y;
    out.leftHandX = cx + flip * (L.SEAL_CROSS_PX + snapBoost * 0.35);
    out.leftHandY = sealY - (flip > 0 ? 5 + snapBoost * 0.4 : 0);
    out.rightHandX = cx - flip * (L.SEAL_CROSS_PX + snapBoost * 0.35);
    out.rightHandY = sealY - (flip < 0 ? 5 + snapBoost * 0.4 : 0);
    out.elbowOutX = 18;
    out.elbowDownY = 8;
    return;
  }

  // Chapter 3: Upright "+" Shadow-Clone Seal holding chakra charge into smoke poof
  if (progress >= L.CLONE_SEAL_START && progress < L.RUN_END) {
    out.ninjaPhase = 2;
    out.ninjaCloneSeal = clampDanceUnit((progress - L.CLONE_SEAL_START) / (L.RUN_END - L.CLONE_SEAL_START));
    out.leftHandShape = 'clone_seal';
    out.rightHandShape = 'clone_seal';
    out.bodyLeanRad = 0;
    out.swayX = Math.sin(clock.beatPhase * 6) * 1.4 * out.ninjaCloneSeal;
    out.bounceY = (L.SEAL_CROUCH_PX - clock.downbeatSnap * 2.5) * amp;
    out.headTiltRad = -0.04 * out.ninjaCloneSeal;
    out.hipShakeX = 0;
    out.hipTiltRad = 0;
    out.legBeatOffset = 0;
    const cx = centerX + out.swayX;
    const torsoY = torsoBaseY + out.bounceY;
    out.leftHandX = cx - L.CLONE_SEAL_HAND_DX;
    out.leftHandY = torsoY + L.CLONE_SEAL_HAND_Y;
    out.rightHandX = cx + L.CLONE_SEAL_HAND_DX;
    out.rightHandY = torsoY + L.CLONE_SEAL_HAND_Y;
    out.elbowOutX = 20;
    out.elbowDownY = 10;
    return;
  }

  // Chapter 2: Full forward-lean Ninja Run synchronized with 16th-note drum strides
  if (progress < L.RUN_END) {
    out.ninjaPhase = 2;
    const stepPhase = clock.beatPhase * L.RUN_STEPS_PER_BEAT;
    const flutter = Math.sin(stepPhase) * CHOREO_TUNING.LANGLA_FLUTTER_PX;
    out.bodyLeanRad = L.RUN_LEAN_RAD;
    out.swayX = 0;
    out.bounceY = -Math.abs(Math.sin(stepPhase)) * L.RUN_BOB_PX * amp;
    out.headTiltRad = -0.11;
    out.hipShakeX = 0;
    out.hipTiltRad = 0;
    out.legBeatOffset = Math.sin(stepPhase) * L.RUN_LEG_KICK_PX * amp;
    const torsoY = torsoBaseY + out.bounceY;
    out.leftHandX = centerX + L.RUN_BACK_HAND_FAR_X;
    out.leftHandY = torsoY + L.RUN_BACK_HAND_FAR_Y + flutter;
    out.rightHandX = centerX + L.RUN_BACK_HAND_NEAR_X;
    out.rightHandY = torsoY + L.RUN_BACK_HAND_NEAR_Y - flutter;
    out.elbowOutX = 4;
    out.elbowDownY = 2;
    return;
  }

  // Chapters 4-6 after Smoke Poof (each drops distinct unique choreography until finale!)
  const phase3Sec = clock.danceLocalSec - L.RUN_END * routineSec;
  out.ninjaPhase = 3;
  out.ninjaPhase3Sec = phase3Sec;
  out.ninjaPoof = clampDanceUnit(phase3Sec / L.POOF_SEC);
  const dropProgress = clampDanceUnit((progress - L.RUN_END) / (1 - L.RUN_END));

  // Chapter 4 (first third of drop): Cyclone Hooks — heavy alternating kunai uppercuts + bass shoulder groove
  if (dropProgress < 0.34) {
    out.leftHandShape = 'fist';
    out.rightHandShape = 'fist';
    out.bodyLeanRad = 0;
    out.swayX = Math.sin(clock.beatPhase * 2) * L.BASS_SHOULDER_PX * amp;
    out.bounceY = -clock.downbeatSnap * L.BASS_BOUNCE_PX * amp;
    out.headTiltRad = clock.beatSin * CHOREO_TUNING.LANGLA_DROP_HEAD_RAD * amp;
    out.hipShakeX = clock.halfBeatSin * L.BASS_HIP_PX * amp;
    out.hipTiltRad = clock.halfBeatSin * 0.12 * amp;
    out.legBeatOffset = clock.beatSin * L.BASS_LEG_PX * amp;
    const cx = centerX + out.swayX;
    const torsoY = torsoBaseY + out.bounceY;
    const leftSwing = clock.beatSin > 0 ? Math.pow(clock.beatSin, 0.72) : 0;
    const rightSwing = clock.beatSin < 0 ? Math.pow(-clock.beatSin, 0.72) : 0;
    out.leftHandX = cx - L.BASS_ARM_X - leftSwing * 5;
    out.leftHandY = torsoY + L.BASS_ARM_Y - leftSwing * (L.BASS_ARM_SWING_PX + 4);
    out.rightHandX = cx + L.BASS_ARM_X + rightSwing * 5;
    out.rightHandY = torsoY + L.BASS_ARM_Y - rightSwing * (L.BASS_ARM_SWING_PX + 4);
    out.elbowOutX = 16;
    out.elbowDownY = 12;
    return;
  }

  // Chapter 5 (middle third of drop): Shuriken X-Slash — crisscrossing diagonal strikes & dynamic side-steps
  if (dropProgress < 0.68) {
    out.leftHandShape = 'v_sign';
    out.rightHandShape = 'v_sign';
    const slashWave = clock.beatSin;
    out.bodyLeanRad = 0;
    out.swayX = clock.halfBeatSin * 11 * amp;
    out.bounceY = -clock.downbeatSnap * (L.BASS_BOUNCE_PX + 2) * amp;
    out.headTiltRad = -slashWave * 0.14 * amp;
    out.hipShakeX = clock.halfBeatSin * 10 * amp;
    out.hipTiltRad = clock.halfBeatSin * 0.14 * amp;
    out.legBeatOffset = clock.doubleSin * 7 * amp;
    const cx = centerX + out.swayX;
    const torsoY = torsoBaseY + out.bounceY;
    // Left and right hands cross diagonally in front of chest, whipping wide on alternate beats
    const spread = 12 + Math.abs(slashWave) * 34;
    out.leftHandX = cx + (slashWave > 0 ? 18 : -spread);
    out.leftHandY = torsoY + 14 - Math.max(0, slashWave) * 44;
    out.rightHandX = cx + (slashWave < 0 ? -18 : spread);
    out.rightHandY = torsoY + 14 - Math.max(0, -slashWave) * 44;
    out.elbowOutX = 18;
    out.elbowDownY = 8;
    return;
  }

  // Chapter 6a (68%..84% of drop): 360° Ninja Typhoon Spin with low-crouch kunai sweep
  if (dropProgress < 0.84) {
    const spinT = (dropProgress - 0.68) / 0.16;
    const rawSpin = Math.cos(spinT * Math.PI * 2);
    out.turnScaleX = Math.abs(rawSpin) < 0.45 ? Math.sign(rawSpin || 1) * 0.45 : rawSpin;
    out.spinProgress = spinT;
    out.leftHandShape = 'fist';
    out.rightHandShape = 'fist';
    out.bodyLeanRad = 0;
    out.swayX = 0;
    out.bounceY = -Math.sin(spinT * Math.PI) * 14 * amp;
    out.headTiltRad = out.turnScaleX * 0.1;
    out.hipShakeX = 0;
    out.hipTiltRad = 0;
    out.legBeatOffset = clock.doubleSin * 6 * amp;
    const torsoY = torsoBaseY + out.bounceY;
    out.leftHandX = centerX - 60 * out.turnScaleX;
    out.leftHandY = torsoY - 12;
    out.rightHandX = centerX + 60 * out.turnScaleX;
    out.rightHandY = torsoY - 12;
    out.elbowOutX = 16;
    out.elbowDownY = 6;
    return;
  }

  // Chapter 6b (final 16% of drop): Shinobi Power Finale — soaring V-fists overhead + victory jump
  out.leftHandShape = 'v_sign';
  out.rightHandShape = 'v_sign';
  out.bodyLeanRad = 0;
  out.swayX = clock.halfBeatSin * 4 * amp;
  out.bounceY = -clock.downbeatSnap * 15 * amp;
  out.headTiltRad = clock.beatSin * 0.1 * amp;
  out.hipShakeX = clock.halfBeatSin * 6 * amp;
  out.hipTiltRad = clock.halfBeatSin * 0.1 * amp;
  out.legBeatOffset = clock.beatSin * 8 * amp;
  const cx = centerX + out.swayX;
  const torsoY = torsoBaseY + out.bounceY;
  const victoryJab = clock.downbeatSnap * 14;
  out.leftHandX = cx - 48 - victoryJab * 0.3;
  out.leftHandY = torsoY - 66 - victoryJab;
  out.rightHandX = cx + 48 + victoryJab * 0.3;
  out.rightHandY = torsoY - 66 - victoryJab;
  out.elbowOutX = 18;
  out.elbowDownY = 10;
}

export interface SignatureMoveMutableState {
  lx: number;
  ly: number;
  rx: number;
  ry: number;
  headTilt: number;
  swayExtra: number;
  hipLean: number;
  leftHandPop: number;
  rightHandPop: number;
  customLegWave: number | null;
  customBobPulse: number | null;
}

/**
 * Evaluates micro-moves on held key poses using downbeat-locked BPM timing.
 * Returns true if handled as one of the upgraded signature choreography routines.
 */
export function applySignatureMoveMotion(
  move: PoseMove,
  clock: DanceBeatClock,
  beatInCount: number,
  amp: number,
  m: number,
  state: SignatureMoveMutableState
): boolean {
  switch (move) {
    case 'stack': {
      // APT. fist-stacking game: incoming hand hops outward briefly before snapping onto the top floor on beat 1
      const jumpCurve = Math.sin(clock.beatFrac * Math.PI);
      const landImpact = clock.downbeatSnap * CHOREO_TUNING.APT_STACK_LAND_PX * m;
      if (beatInCount === 1) {
        if (state.ly > state.ry) {
          state.ly = state.ry - 16;
          state.lx -= jumpCurve * CHOREO_TUNING.APT_STACK_ARC_X_PX * m;
        } else {
          state.ry = state.ly - 16;
          state.rx += jumpCurve * CHOREO_TUNING.APT_STACK_ARC_X_PX * m;
        }
      }
      state.ly += landImpact;
      state.ry += landImpact;
      state.customBobPulse = clock.downbeatSnap;
      return true;
    }

    case 'head_shake':
      // APT. groove break: crisp playful multi-beat head tilt + bouncy torso sway
      state.headTilt += Math.sin(clock.beatPhase * 3) * CHOREO_TUNING.APT_HEAD_SHAKE_RAD * m;
      state.swayExtra += clock.halfBeatSin * 4 * m;
      state.customBobPulse = clock.downbeatSnap;
      return true;

    case 'punch': {
      // Beat-locked punch snap (e.g. "APT!" skyward fist pump) hitting peak right on downbeat
      const jab = clock.downbeatSnap * CHOREO_TUNING.APT_PUNCH_SNAP_PX * m;
      if (state.ly < 0) {
        state.ly -= jab;
        state.lx -= clock.downbeatSnap * 4 * m;
      } else {
        state.lx += clock.downbeatSnap * 5 * m;
      }
      if (state.ry < 0) {
        state.ry -= jab;
        state.rx += clock.downbeatSnap * 4 * m;
      } else {
        state.rx -= clock.downbeatSnap * 5 * m;
      }
      state.customBobPulse = clock.downbeatSnap;
      return true;
    }

    case 'gallop': {
      // Gangnam Style double-time crossed-wrist reins trot + authentic 1-2-1,2 asymmetric footwork
      const reinPulse = Math.pow(Math.abs(clock.doubleSin), 0.78);
      const rein = reinPulse * CHOREO_TUNING.HORSE_REIN_BOUNCE_PX * m;
      state.ly += rein;
      state.ry += rein;
      state.headTilt += clock.beatSin * 0.06 * amp;
      state.customLegWave = resolveHorseTrotLegWave(clock.beatPos);
      state.customBobPulse = reinPulse;
      return true;
    }

    case 'lasso': {
      // Cowboy lasso circling smoothly once per beat overhead while left hand bounces the reins
      const lassoAngle = clock.beatPhase * 2;
      const reinPulse = Math.pow(Math.abs(clock.doubleSin), 0.78);
      state.rx += Math.cos(lassoAngle) * CHOREO_TUNING.HORSE_LASSO_RX * m;
      state.ry += (Math.sin(lassoAngle) * CHOREO_TUNING.HORSE_LASSO_RY - Math.cos(lassoAngle) * 2.5) * m;
      state.ly += reinPulse * CHOREO_TUNING.HORSE_REIN_BOUNCE_PX * m;
      state.headTilt += Math.cos(lassoAngle) * 0.05 * amp;
      state.customLegWave = resolveHorseTrotLegWave(clock.beatPos);
      state.customBobPulse = reinPulse;
      return true;
    }

    case 'wota': {
      // YOASOBI Idol Wotagei: twin glowsticks trace a full overhead crescent arch on every 2-beat sweep
      const sweep = Math.sin(clock.beatPhase) * CHOREO_TUNING.IDOL_WOTA_SWEEP_PX * m;
      const arcLift = Math.abs(Math.cos(clock.beatPhase)) * CHOREO_TUNING.IDOL_WOTA_ARC_LIFT_PX * m;
      state.lx += sweep;
      state.rx += sweep;
      state.ly -= arcLift;
      state.ry -= arcLift;
      state.headTilt += Math.sin(clock.beatPhase) * CHOREO_TUNING.IDOL_WINK_HEAD_RAD * m;
      state.customBobPulse = clock.downbeatSnap;
      return true;
    }

    case 'wota_circle':
      // Twin counter-rotating wotagei glowstick circles locked to 160 BPM beats
      state.lx += Math.cos(clock.beatPhase) * CHOREO_TUNING.IDOL_WOTA_CIRCLE_RX * m;
      state.ly += Math.sin(clock.beatPhase) * CHOREO_TUNING.IDOL_WOTA_CIRCLE_RY * m;
      state.rx -= Math.cos(clock.beatPhase) * CHOREO_TUNING.IDOL_WOTA_CIRCLE_RX * m;
      state.ry += Math.sin(clock.beatPhase) * CHOREO_TUNING.IDOL_WOTA_CIRCLE_RY * m;
      state.customBobPulse = clock.downbeatSnap;
      return true;

    case 'cheeks':
      state.lx += clock.downbeatSnap * 4 * m;
      state.rx -= clock.downbeatSnap * 4 * m;
      state.headTilt += clock.halfBeatSin * 0.13 * m;
      state.customBobPulse = clock.downbeatSnap;
      return true;

    case 'point': {
      const pop = clock.downbeatSnap;
      if (Math.abs(state.rx) > Math.abs(state.lx)) {
        state.rx += Math.sign(state.rx || 1) * pop * 8 * m;
      } else {
        state.lx += Math.sign(state.lx || -1) * pop * 8 * m;
      }
      state.leftHandPop = pop;
      state.rightHandPop = pop;
      state.customBobPulse = pop;
      return true;
    }

    default:
      return false;
  }
}

export const DANCE_BEATS_COUNT = DANCE_BEATS_PER_COUNT;

