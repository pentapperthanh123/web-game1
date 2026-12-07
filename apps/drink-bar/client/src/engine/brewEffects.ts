import { DRINK_BAR_PALETTE } from '@shared/config';
import { FRUIT_ART_SEEDS, getFruitArt, type FruitArtSpec } from '@shared/fruitArt';
import { getRecipeCreamSpec } from '@shared/ingredients';
import { TOP_LAYER_TOPPINGS } from '@shared/toppings';
import { RECIPE_BREW_PHASES, RECIPE_MAP } from '@shared/recipes';
import type { BrewToolType, FruitGarnishType, RecipeId } from '@shared/types';
import { roundedRectPath } from './drawBarScene';
import { drawCrownAndSplash, drawTaperedWavyPourStream } from './pourFx';
import { drawMatchaWhiskFoamFx, drawShakenShakerContents, drawShakerFrostAndMist } from './toolFx';

export const CUP1_CX = 360;
export const CUP2_CX = 360;
export const CUP_BOTTOM_Y = 672; // Coaster center remains anchored on counter
export const CUP_HEIGHT = 68; // Sleek compact cup keeping rim comfortably below barista chest
export const CUP_TOP_Y = CUP_BOTTOM_Y - CUP_HEIGHT; // 604
export const CUP_TOP_HALF_W = 23; // 46px rim width balanced with shorter cup height
export const CUP_BOTTOM_HALF_W = 16.5; // 33px sturdy base width
export const CUP_CORNER_R = 10;

export interface Point2D {
  x: number;
  y: number;
}

export interface LiquidFillSnapshot {
  surfaceY: number;
  layer1BottomY: number;
  layer1TopY: number;
  layer2TopY: number | null;
}

export interface PourPhysicsState {
  tiltFactor: number;
  streamHeadT: number;
  streamTailT: number;
  fillRatio: number;
  isStreamHittingSurface: boolean;
}

const POUR_PHYSICS_TIMING = {
  TILT_IN_END: 0.14,
  STREAM_SPAWN_AT: 0.08,
  STREAM_FALL_SPAN: 0.09,
  STREAM_ARRIVE_AT: 0.17,
  TILT_OUT_START: 0.84,
  CUTOFF_START: 0.85,
  CUTOFF_END: 0.94,
  TILT_OUT_END: 0.98,
  STEADY_FILL_SHARE: 0.90,
} as const;

const EMPTY_CUP_SURFACE_Y = CUP_BOTTOM_Y - 2;
const SODA_POUR_END_PROGRESS = 78;
const COCONUT_POUR_FIRST_START = 60;
const COCONUT_POUR_FIRST_END = 70;
const COCONUT_POUR_SECOND_START = 73;
const COCONUT_POUR_SECOND_END = 84;

function smoothstep01(t: number): number {
  const c = clamp01(t);
  return c * c * (3 - 2 * c);
}

/**
 * Computes frame-accurate pour tilt, falling stream head, top-down cutoff tail,
 * liquid rise, and splash contact flag strictly from a single step ratio (`0 -> 1`).
 */
export function resolvePourPhysicsState(
  rawRatio: number,
  out: PourPhysicsState = {
    tiltFactor: 0,
    streamHeadT: 0,
    streamTailT: 0,
    fillRatio: 0,
    isStreamHittingSurface: false,
  }
): PourPhysicsState {
  const r = clamp01(rawRatio);
  if (r <= 0) {
    out.tiltFactor = 0;
    out.streamHeadT = 0;
    out.streamTailT = 0;
    out.fillRatio = 0;
    out.isStreamHittingSurface = false;
    return out;
  }
  if (r >= 1) {
    out.tiltFactor = 0;
    out.streamHeadT = 1;
    out.streamTailT = 1;
    out.fillRatio = 1;
    out.isStreamHittingSurface = false;
    return out;
  }

  const T = POUR_PHYSICS_TIMING;
  if (r < T.TILT_IN_END) {
    out.tiltFactor = smoothstep01(r / T.TILT_IN_END);
  } else if (r <= T.TILT_OUT_START) {
    out.tiltFactor = 1;
  } else if (r < T.TILT_OUT_END) {
    out.tiltFactor = 1 - smoothstep01((r - T.TILT_OUT_START) / (T.TILT_OUT_END - T.TILT_OUT_START));
  } else {
    out.tiltFactor = 0;
  }

  if (r < T.STREAM_SPAWN_AT) {
    out.streamHeadT = 0;
  } else if (r < T.STREAM_ARRIVE_AT) {
    out.streamHeadT = Math.pow((r - T.STREAM_SPAWN_AT) / T.STREAM_FALL_SPAN, 1.35);
  } else {
    out.streamHeadT = 1;
  }

  const drainSpan = T.CUTOFF_END - T.CUTOFF_START;
  if (r < T.CUTOFF_START) {
    out.streamTailT = 0;
  } else if (r < T.CUTOFF_END) {
    out.streamTailT = Math.pow((r - T.CUTOFF_START) / drainSpan, 1.25);
  } else {
    out.streamTailT = 1;
  }

  if (r <= T.STREAM_ARRIVE_AT) {
    out.fillRatio = 0;
  } else if (r <= T.CUTOFF_START) {
    const flowT = (r - T.STREAM_ARRIVE_AT) / (T.CUTOFF_START - T.STREAM_ARRIVE_AT);
    out.fillRatio = flowT * T.STEADY_FILL_SHARE;
  } else if (r < T.CUTOFF_END) {
    const tailU = (r - T.CUTOFF_START) / drainSpan;
    const easeDrain = 1 - (1 - tailU) * (1 - tailU);
    out.fillRatio = T.STEADY_FILL_SHARE + (1 - T.STEADY_FILL_SHARE) * easeDrain;
  } else {
    out.fillRatio = 1;
  }

  out.isStreamHittingSurface = r >= T.STREAM_ARRIVE_AT && r < T.CUTOFF_END;
  return out;
}

interface DefaultPourSpec {
  effectiveStart: number;
  effectiveEnd: number;
  maxFillFrac: number;
}

function resolveDefaultPourSpec(recipeId: RecipeId): DefaultPourSpec {
  const recipe = RECIPE_MAP[recipeId];
  const pipeline = recipe.recipeType;
  const phases = RECIPE_BREW_PHASES[recipeId];
  const pourPhase = phases.find((p) => p.action === 'pour_mix');
  const pourStart = pourPhase?.minProgress ?? 56;
  let effectiveStart = pourStart;
  let effectiveEnd = pourPhase?.maxProgress ?? 84;
  let maxFillFrac = 0.90;

  if (pipeline === 'milktea_boba') {
    effectiveStart = SHAKER_LIFT_END_PROGRESS;
    effectiveEnd = THAI_TEA_POUR_END_PROGRESS;
    maxFillFrac = 0.84;
  } else if (pipeline === 'fruit_tea') {
    effectiveStart = recipe.usesShaker ? SHAKER_LIFT_END_PROGRESS : pourStart;
    effectiveEnd = 78;
    maxFillFrac = 0.88;
  } else if (pipeline === 'coffee' || pipeline === 'cacao') {
    if (recipe.shakesWhenCold) effectiveStart = Math.max(pourStart, SHAKER_LIFT_END_PROGRESS);
    effectiveEnd = 82;
    maxFillFrac = recipe.hasCreamCap ? 0.84 : 0.90;
  } else if (pipeline === 'juice_smoothie') {
    effectiveEnd = 78;
    maxFillFrac = recipe.hasCreamCap ? 0.84 : 0.88;
  }

  if (getRecipeCreamSpec(recipeId)) {
    effectiveEnd = CREAM_POUR_END_PROGRESS;
  }
  return { effectiveStart, effectiveEnd, maxFillFrac };
}

const reusableStagePhysics: PourPhysicsState = {
  tiltFactor: 0,
  streamHeadT: 0,
  streamTailT: 0,
  fillRatio: 0,
  isStreamHittingSurface: false,
};

const reusableDefaultPourPhysics: PourPhysicsState = {
  tiltFactor: 0,
  streamHeadT: 0,
  streamTailT: 0,
  fillRatio: 0,
  isStreamHittingSurface: false,
};

/**
 * Single source of truth for the currently active pour stage's physics on the main cup.
 * Ensures vessel tilt, falling stream, splash contact, and cup liquid level share one `stepProgress`.
 */
export function resolveActiveCupPourPhysics(
  recipeId: RecipeId,
  progress: number,
  out: PourPhysicsState = reusableDefaultPourPhysics
): PourPhysicsState {
  const recipe = RECIPE_MAP[recipeId];
  const pipeline = recipe.recipeType;
  const phases = RECIPE_BREW_PHASES[recipeId];
  const pourPhase = phases.find((p) => p.action === 'pour_mix');
  const pourStart = pourPhase?.minProgress ?? 56;
  const pourSpan = Math.max(10, (pourPhase?.maxProgress ?? 84) - pourStart);
  const pourRatio = clamp01((progress - pourStart) / pourSpan);

  if (pipeline === 'matcha') {
    if (progress < pourStart) return resolvePourPhysicsState(0, out);
    if (pourRatio <= MATCHA_MILK_SPLIT_RATIO) {
      return resolvePourPhysicsState(pourRatio / MATCHA_MILK_SPLIT_RATIO, out);
    }
    if (pourRatio <= MATCHA_SWAP_END_RATIO) {
      return resolvePourPhysicsState(1, out);
    }
    return resolvePourPhysicsState((pourRatio - MATCHA_SWAP_END_RATIO) / (1 - MATCHA_SWAP_END_RATIO), out);
  }

  if (pipeline === 'soda') {
    if (progress < pourStart) return resolvePourPhysicsState(0, out);
    const sodaPourRatio = clamp01((progress - pourStart) / Math.max(8, SODA_POUR_END_PROGRESS - pourStart));
    if (sodaPourRatio <= SODA_SYRUP_SPLIT_RATIO) {
      return resolvePourPhysicsState(sodaPourRatio / SODA_SYRUP_SPLIT_RATIO, out);
    }
    if (sodaPourRatio <= SODA_SWAP_END_RATIO) {
      return resolvePourPhysicsState(1, out);
    }
    return resolvePourPhysicsState((sodaPourRatio - SODA_SWAP_END_RATIO) / (1 - SODA_SWAP_END_RATIO), out);
  }

  if (recipe.milkFirstWhisk) {
    if (progress >= MILK_FIRST_MILK_POUR_START && progress < MILK_FIRST_MILK_POUR_END) {
      const stageRatio = (progress - MILK_FIRST_MILK_POUR_START) / (MILK_FIRST_MILK_POUR_END - MILK_FIRST_MILK_POUR_START);
      return resolvePourPhysicsState(stageRatio, out);
    }
    if (progress < MILK_FIRST_COFFEE_GRAB_END) return resolvePourPhysicsState(0, out);
    const coffeeEnd = pourPhase?.maxProgress ?? MILK_FIRST_COFFEE_GRAB_END;
    const stageRatio = (progress - MILK_FIRST_COFFEE_GRAB_END) / Math.max(4, coffeeEnd - MILK_FIRST_COFFEE_GRAB_END);
    return resolvePourPhysicsState(stageRatio, out);
  }

  if (recipeId === 'coconut_coffee') {
    if (progress < COCONUT_POUR_FIRST_START) return resolvePourPhysicsState(0, out);
    if (progress < COCONUT_POUR_FIRST_END) {
      return resolvePourPhysicsState((progress - COCONUT_POUR_FIRST_START) / (COCONUT_POUR_FIRST_END - COCONUT_POUR_FIRST_START), out);
    }
    if (progress < COCONUT_POUR_SECOND_START) return resolvePourPhysicsState(0, out);
    return resolvePourPhysicsState((progress - COCONUT_POUR_SECOND_START) / (COCONUT_POUR_SECOND_END - COCONUT_POUR_SECOND_START), out);
  }

  const { effectiveStart, effectiveEnd } = resolveDefaultPourSpec(recipeId);
  if (progress < effectiveStart) return resolvePourPhysicsState(0, out);
  const stageRatio = clamp01((progress - effectiveStart) / Math.max(6, effectiveEnd - effectiveStart));
  return resolvePourPhysicsState(stageRatio, out);
}

export function clamp01(value: number): number {
  return Math.max(0, Math.min(1, value));
}

/**
 * Exact 2D rigid-body transform matching canvas translate(tx, ty) + rotate(rad).
 */
export function transformRotatedAnchor(
  originX: number,
  originY: number,
  angleRad: number,
  localX: number,
  localY: number
): Point2D {
  const cos = Math.cos(angleRad);
  const sin = Math.sin(angleRad);
  return {
    x: originX + localX * cos - localY * sin,
    y: originY + localX * sin + localY * cos,
  };
}

/**
 * Single source of truth for liquid layer heights & current surface Y inside a cup.
 * Shared between cup liquid rendering, pour stream endpoints, and particle bounds.
 */
export function computeLiquidFillSnapshot(
  recipeId: RecipeId,
  progress: number
): LiquidFillSnapshot {
  const usableHeight = CUP_HEIGHT - 6; // Fills up to ~90% of interior by end of P4
  const recipe = RECIPE_MAP[recipeId];
  const pipeline = recipe.recipeType;
  const phases = RECIPE_BREW_PHASES[recipeId];
  const pourPhase = phases.find((p) => p.action === 'pour_mix');
  const pourStart = pourPhase?.minProgress ?? 56;
  const pourSpan = Math.max(10, (pourPhase?.maxProgress ?? 84) - pourStart);
  const pourRatio = clamp01((progress - pourStart) / pourSpan);

  if (pipeline === 'matcha') {
    if (progress < pourStart) {
      return {
        surfaceY: EMPTY_CUP_SURFACE_Y,
        layer1BottomY: CUP_BOTTOM_Y + 4,
        layer1TopY: CUP_BOTTOM_Y,
        layer2TopY: null,
      };
    }
    const bottomRatio = resolvePourPhysicsState(
      clamp01(pourRatio / MATCHA_MILK_SPLIT_RATIO),
      reusableStagePhysics
    ).fillRatio;
    const layer1H = bottomRatio * usableHeight * 0.48;
    const layer1TopY = CUP_BOTTOM_Y - layer1H;

    if (pourRatio > MATCHA_SWAP_END_RATIO) {
      const topRatio = resolvePourPhysicsState(
        clamp01((pourRatio - MATCHA_SWAP_END_RATIO) / (1 - MATCHA_SWAP_END_RATIO)),
        reusableStagePhysics
      ).fillRatio;
      const layer2H = topRatio * usableHeight * 0.42;
      const layer2TopY = layer1TopY - layer2H;
      return {
        surfaceY: layer2H > 0.5 ? layer2TopY : layer1TopY,
        layer1BottomY: CUP_BOTTOM_Y + 4,
        layer1TopY,
        layer2TopY: layer2H > 0.5 ? layer2TopY : null,
      };
    }

    return {
      surfaceY: layer1H > 0.5 ? layer1TopY : EMPTY_CUP_SURFACE_Y,
      layer1BottomY: CUP_BOTTOM_Y + 4,
      layer1TopY,
      layer2TopY: null,
    };
  }

  if (pipeline === 'soda') {
    if (progress < pourStart) {
      return {
        surfaceY: EMPTY_CUP_SURFACE_Y,
        layer1BottomY: CUP_BOTTOM_Y + 4,
        layer1TopY: CUP_BOTTOM_Y,
        layer2TopY: null,
      };
    }
    const sodaPourRatio = clamp01((progress - pourStart) / Math.max(8, SODA_POUR_END_PROGRESS - pourStart));
    const syrupRatio = resolvePourPhysicsState(
      clamp01(sodaPourRatio / SODA_SYRUP_SPLIT_RATIO),
      reusableStagePhysics
    ).fillRatio;
    const syrupH = syrupRatio * usableHeight * 0.28;
    const syrupTopY = CUP_BOTTOM_Y - syrupH;

    if (sodaPourRatio > SODA_SWAP_END_RATIO) {
      const sodaRatio = resolvePourPhysicsState(
        clamp01((sodaPourRatio - SODA_SWAP_END_RATIO) / (1 - SODA_SWAP_END_RATIO)),
        reusableStagePhysics
      ).fillRatio;
      const sodaH = sodaRatio * usableHeight * 0.62;
      const sodaTopY = syrupTopY - sodaH;
      return {
        surfaceY: sodaH > 0.5 ? sodaTopY : syrupTopY,
        layer1BottomY: CUP_BOTTOM_Y + 4,
        layer1TopY: syrupTopY,
        layer2TopY: sodaH > 0.5 ? sodaTopY : null,
      };
    }

    return {
      surfaceY: syrupH > 0.5 ? syrupTopY : EMPTY_CUP_SURFACE_Y,
      layer1BottomY: CUP_BOTTOM_Y + 4,
      layer1TopY: syrupTopY,
      layer2TopY: null,
    };
  }

  if (recipe.milkFirstWhisk) {
    const milkStage = clamp01((progress - MILK_FIRST_MILK_POUR_START) / (MILK_FIRST_MILK_POUR_END - MILK_FIRST_MILK_POUR_START));
    const milkRatio = resolvePourPhysicsState(milkStage, reusableStagePhysics).fillRatio;
    if (milkRatio <= 0) {
      return {
        surfaceY: EMPTY_CUP_SURFACE_Y,
        layer1BottomY: CUP_BOTTOM_Y + 4,
        layer1TopY: CUP_BOTTOM_Y,
        layer2TopY: null,
      };
    }
    const totalH = usableHeight * MILK_FIRST_MAX_FILL;
    const milkH = milkRatio * totalH * (recipe.layers.bottomRatio ?? 0.3);
    const layer1TopY = CUP_BOTTOM_Y - milkH;
    const coffeeEnd = pourPhase?.maxProgress ?? MILK_FIRST_COFFEE_GRAB_END;
    const coffeeStage = clamp01((progress - MILK_FIRST_COFFEE_GRAB_END) / Math.max(4, coffeeEnd - MILK_FIRST_COFFEE_GRAB_END));
    const coffeeRatio = resolvePourPhysicsState(coffeeStage, reusableStagePhysics).fillRatio;
    if (coffeeRatio <= 0) {
      return { surfaceY: layer1TopY, layer1BottomY: CUP_BOTTOM_Y + 4, layer1TopY, layer2TopY: null };
    }
    const layer2TopY = layer1TopY - coffeeRatio * (totalH - milkH);
    return { surfaceY: layer2TopY, layer1BottomY: CUP_BOTTOM_Y + 4, layer1TopY, layer2TopY };
  }

  if (recipeId === 'coconut_coffee') {
    if (progress < COCONUT_POUR_FIRST_START) {
      return {
        surfaceY: EMPTY_CUP_SURFACE_Y,
        layer1BottomY: CUP_BOTTOM_Y + 4,
        layer1TopY: CUP_BOTTOM_Y,
        layer2TopY: null,
      };
    }
    const coconutStage = clamp01((progress - COCONUT_POUR_FIRST_START) / (COCONUT_POUR_FIRST_END - COCONUT_POUR_FIRST_START));
    const coconutRatio = resolvePourPhysicsState(coconutStage, reusableStagePhysics).fillRatio;
    const coconutH = coconutRatio * usableHeight * 0.52;
    const layer1TopY = CUP_BOTTOM_Y - coconutH;
    if (progress < COCONUT_POUR_SECOND_START) {
      return {
        surfaceY: coconutH > 0.5 ? layer1TopY : EMPTY_CUP_SURFACE_Y,
        layer1BottomY: CUP_BOTTOM_Y + 4,
        layer1TopY,
        layer2TopY: null,
      };
    }
    const espressoStage = clamp01((progress - COCONUT_POUR_SECOND_START) / (COCONUT_POUR_SECOND_END - COCONUT_POUR_SECOND_START));
    const espressoRatio = resolvePourPhysicsState(espressoStage, reusableStagePhysics).fillRatio;
    const totalH = coconutH + espressoRatio * usableHeight * 0.36;
    const layer2TopY = CUP_BOTTOM_Y - totalH;
    return {
      surfaceY: espressoRatio > 0.01 ? layer2TopY : layer1TopY,
      layer1BottomY: CUP_BOTTOM_Y + 4,
      layer1TopY,
      layer2TopY: espressoRatio > 0.01 ? layer2TopY : null,
    };
  }

  const { effectiveStart, effectiveEnd, maxFillFrac } = resolveDefaultPourSpec(recipeId);
  if (progress < effectiveStart) {
    return {
      surfaceY: EMPTY_CUP_SURFACE_Y,
      layer1BottomY: CUP_BOTTOM_Y + 4,
      layer1TopY: CUP_BOTTOM_Y,
      layer2TopY: null,
    };
  }
  const effectiveSpan = Math.max(6, effectiveEnd - effectiveStart);
  const stageRatio = clamp01((progress - effectiveStart) / effectiveSpan);
  const effectiveRatio = resolvePourPhysicsState(stageRatio, reusableStagePhysics).fillRatio;
  if (effectiveRatio <= 0) {
    return {
      surfaceY: EMPTY_CUP_SURFACE_Y,
      layer1BottomY: CUP_BOTTOM_Y + 4,
      layer1TopY: CUP_BOTTOM_Y,
      layer2TopY: null,
    };
  }
  const fillH = effectiveRatio * usableHeight * maxFillFrac;
  const topY = CUP_BOTTOM_Y - fillH;
  return {
    surfaceY: topY,
    layer1BottomY: CUP_BOTTOM_Y + 4,
    layer1TopY: topY,
    layer2TopY: null,
  };
}

export const CUP_PICKUP_END_PROGRESS = 7;
export const TEA_URN_DISPENSE_END_PROGRESS = 11.5;
export const SYRUP_PUMP_END_PROGRESS = 15;
export const MATCHA_MILK_PREP_END_PROGRESS = 10.5;
export const MATCHA_GRAB_END_PROGRESS = 13;
export const MATCHA_SCOOP_END_PROGRESS = 17.5;
export const MATCHA_SHELF_END_PROGRESS = 20;
export const SUGAR_PRESS_START_PROGRESS = 15;
export const DISPENSE_END_PROGRESS = 20;
export const BOBA_SCOOP_START_PROGRESS = 42;
export const BOBA_SCOOP_END_PROGRESS = 49;
export const BROWN_SUGAR_COAT_START_PROGRESS = 42;
export const BROWN_SUGAR_COAT_END_PROGRESS = 47.5;
export const BROWN_SUGAR_BOBA_START_PROGRESS = 47.5;
export const BROWN_SUGAR_BOBA_END_PROGRESS = 52.5;
/** Length of the pearl scoop when it opens a recipe's own ice step (e.g. cà phê sữa adds ice last). */
const PEARL_SCOOP_SPAN = BOBA_SCOOP_END_PROGRESS - BOBA_SCOOP_START_PROGRESS;
const pearlScoopWindowCache = new Map<RecipeId, readonly [number, number]>();

/**
 * When pearls are ladled into the cup: right before the ice. Brown sugar milk does it after the wall coat;
 * cà phê sữa (milkFirstWhisk) whisks at 40–62% and adds ice last, so its pearls go in at the start of that ice step.
 */
export function resolvePearlScoopWindow(recipeId: RecipeId): readonly [number, number] {
  const cached = pearlScoopWindowCache.get(recipeId);
  if (cached) return cached;
  const recipe = RECIPE_MAP[recipeId];
  const [iceStart, iceEnd] = resolvePhaseRange(recipeId, 'add_ice');
  let window: readonly [number, number] = [BOBA_SCOOP_START_PROGRESS, BOBA_SCOOP_END_PROGRESS];
  if (recipe.hasTigerStripe) {
    window = [BROWN_SUGAR_BOBA_START_PROGRESS, BROWN_SUGAR_BOBA_END_PROGRESS];
  } else if (recipe.milkFirstWhisk) {
    window = [iceStart, iceStart + PEARL_SCOOP_SPAN];
  } else if (iceStart > BOBA_SCOOP_START_PROGRESS) {
    const clampedSpan = Math.min(PEARL_SCOOP_SPAN, Math.max(2.5, (iceEnd - iceStart) * 0.55));
    window = [iceStart, iceStart + clampedSpan];
  }
  pearlScoopWindowCache.set(recipeId, window);
  return window;
}

export const SCOOP_TIMING = {
  ARRIVE_T: 0.36,
  TILT_START_T: 0.40,
  RELEASE_T: 0.48,
  TILT_PEAK_T: 0.62,
  RETURN_START_T: 0.70,
  TILT_RETURN_SPAN: 0.14,
  DROP_SPAN_T: 0.44,
} as const;

export const SCOOP_TOOL_GEOMETRY = {
  ICE_CARRY_TILT_RAD: -0.28,
  ICE_DUMP_TILT_RAD: 0.84,
  ICE_ANCHOR_X: 15,
  ICE_ANCHOR_Y: -1,
  LADLE_CARRY_TILT_RAD: -0.28,
  LADLE_DUMP_TILT_RAD: 0.82,
  LADLE_ANCHOR_X: 18,
  LADLE_ANCHOR_Y: 1,
  SPOON_CARRY_TILT_RAD: -0.22,
  SPOON_DUMP_TILT_RAD: 0.76,
  SPOON_ANCHOR_X: 16,
  SPOON_ANCHOR_Y: 1,
} as const;

export const CUP_DROP_ANCHORS = {
  ICE_HOVER_X: CUP1_CX - 11,
  ICE_HOVER_Y: CUP_TOP_Y - 22,
  LADLE_HOVER_X: CUP1_CX - 12,
  LADLE_HOVER_Y: CUP_TOP_Y - 24,
  FLAN_HOVER_X: CUP1_CX + 8,
  FLAN_HOVER_Y: CUP_TOP_Y - 22,
} as const;

export interface ScoopMotionState {
  batchIndex: number;
  batchCount: number;
  stepProgress: number;
  cycleT: number;
  carryT: number;
  tipFactor: number;
  isLoaded: boolean;
}

/**
 * Progress-driven scoop cycle kinematics (zero per-frame heap allocation).
 * Moves scoop to cup mouth (`0..0.36`), hovers steadily and tilts (`0.40..0.62`),
 * releases batch at exact `RELEASE_T` (`0.48`), and returns smoothly (`0.70..1.00`).
 */
export function fillScoopMotionOut(
  progress: number,
  startProgress: number,
  endProgress: number,
  batchCount: number,
  out: ScoopMotionState
): ScoopMotionState {
  const count = Math.max(1, batchCount);
  const stepProgress = clamp01((progress - startProgress) / Math.max(0.5, endProgress - startProgress));
  const scaled = stepProgress * count;
  const batchIndex = Math.min(count - 1, Math.floor(scaled));
  const cycleT = stepProgress >= 1 ? 1 : clamp01(scaled - batchIndex);

  let carryT = 0;
  if (cycleT < SCOOP_TIMING.ARRIVE_T) {
    carryT = smoothstep01(cycleT / SCOOP_TIMING.ARRIVE_T);
  } else if (cycleT < SCOOP_TIMING.RETURN_START_T) {
    carryT = 1;
  } else {
    carryT = 1 - smoothstep01((cycleT - SCOOP_TIMING.RETURN_START_T) / (1 - SCOOP_TIMING.RETURN_START_T));
  }

  let tipFactor = 0;
  if (cycleT >= SCOOP_TIMING.TILT_START_T && cycleT < SCOOP_TIMING.TILT_PEAK_T) {
    tipFactor = smoothstep01(
      (cycleT - SCOOP_TIMING.TILT_START_T) / (SCOOP_TIMING.TILT_PEAK_T - SCOOP_TIMING.TILT_START_T)
    );
  } else if (cycleT >= SCOOP_TIMING.TILT_PEAK_T && cycleT < SCOOP_TIMING.RETURN_START_T) {
    tipFactor = 1;
  } else if (cycleT >= SCOOP_TIMING.RETURN_START_T) {
    tipFactor = Math.max(
      0,
      1 - clamp01((cycleT - SCOOP_TIMING.RETURN_START_T) / SCOOP_TIMING.TILT_RETURN_SPAN)
    );
  }

  out.batchIndex = batchIndex;
  out.batchCount = count;
  out.stepProgress = stepProgress;
  out.cycleT = cycleT;
  out.carryT = carryT;
  out.tipFactor = tipFactor;
  out.isLoaded = cycleT < SCOOP_TIMING.RELEASE_T;
  return out;
}

/**
 * Computes gravity drop progression (`< 0` before scoop tilts to `RELEASE_T`, `0..1` while falling, `1` settled)
 * for a given scoop batch using the shared `stepProgress`.
 */
export function resolveScoopBatchDropT(
  stepProgress: number,
  batchIndex: number,
  batchCount: number
): number {
  const count = Math.max(1, batchCount);
  const releaseProgress = (batchIndex + SCOOP_TIMING.RELEASE_T) / count;
  if (stepProgress < releaseProgress) return -1;
  const dropDuration = SCOOP_TIMING.DROP_SPAN_T / count;
  return clamp01((stepProgress - releaseProgress) / dropDuration);
}

/** Computes parabolic scoop arc coordinates from bin/tray to over-cup hover point. */
export function fillScoopArcPointOut(
  carryT: number,
  fromX: number,
  fromY: number,
  toX: number,
  toY: number,
  arcLiftPx: number,
  out: Point2D
): Point2D {
  out.x = fromX + (toX - fromX) * carryT;
  out.y = fromY + (toY - fromY) * carryT - Math.sin(carryT * Math.PI) * arcLiftPx;
  return out;
}

/** Rotated world tip (`scoopAnchor`) for ice scoop, ladle, or topping spoon. */
export function resolveScoopToolTipAnchor(
  handX: number,
  handY: number,
  dirToCup: -1 | 1,
  carryTiltRad: number,
  dumpTiltRad: number,
  tipFactor: number,
  localTipX: number,
  localTipY: number
): Point2D {
  const tiltRad = dirToCup * (carryTiltRad + (dumpTiltRad - carryTiltRad) * clamp01(tipFactor));
  return transformRotatedAnchor(handX, handY, tiltRad, dirToCup * localTipX, localTipY);
}

/**
 * Resolves exact release `scoopAnchor` above cup mouth for the active tool (`ice` vs `ladle`).
 * Both `drawDrinkCup.ts` and `drawBartender.ts` compute the exact same rotated world coordinate.
 */
export function resolveOverCupReleaseAnchor(tool: 'ice' | 'ladle'): Point2D {
  if (tool === 'ice') {
    return resolveScoopToolTipAnchor(
      CUP_DROP_ANCHORS.ICE_HOVER_X,
      CUP_DROP_ANCHORS.ICE_HOVER_Y,
      1,
      SCOOP_TOOL_GEOMETRY.ICE_CARRY_TILT_RAD,
      SCOOP_TOOL_GEOMETRY.ICE_DUMP_TILT_RAD,
      0.7,
      SCOOP_TOOL_GEOMETRY.ICE_ANCHOR_X,
      SCOOP_TOOL_GEOMETRY.ICE_ANCHOR_Y
    );
  }
  return resolveScoopToolTipAnchor(
    CUP_DROP_ANCHORS.LADLE_HOVER_X,
    CUP_DROP_ANCHORS.LADLE_HOVER_Y,
    1,
    SCOOP_TOOL_GEOMETRY.LADLE_CARRY_TILT_RAD,
    SCOOP_TOOL_GEOMETRY.LADLE_DUMP_TILT_RAD,
    0.7,
    SCOOP_TOOL_GEOMETRY.LADLE_ANCHOR_X,
    SCOOP_TOOL_GEOMETRY.LADLE_ANCHOR_Y
  );
}

/**
 * Shared cup interior clip path inset cleanly inside cup walls (`insetPx` from outer border),
 * extending optionally above `CUP_TOP_Y` (`ceilingY < CUP_TOP_Y`) so falling objects & surface splash
 * stay horizontally confined inside cup walls without clipping off just above the rim.
 */
export function buildCupInnerDropClipPath(
  ctx: CanvasRenderingContext2D,
  cupCx: number,
  ceilingY: number = CUP_TOP_Y,
  insetPx = 1.5
): void {
  const tl = cupCx - (CUP_TOP_HALF_W - insetPx);
  const tr = cupCx + (CUP_TOP_HALF_W - insetPx);
  const bl = cupCx - (CUP_BOTTOM_HALF_W - insetPx);
  const br = cupCx + (CUP_BOTTOM_HALF_W - insetPx);
  const bottomY = CUP_BOTTOM_Y - insetPx;
  const cornerR = Math.max(4, CUP_CORNER_R - insetPx);

  ctx.beginPath();
  if (ceilingY < CUP_TOP_Y) {
    ctx.moveTo(tl, ceilingY);
    ctx.lineTo(tr, ceilingY);
    ctx.lineTo(tr, CUP_TOP_Y);
  } else {
    ctx.moveTo(tl, CUP_TOP_Y);
    ctx.lineTo(tr, CUP_TOP_Y);
  }
  ctx.lineTo(br + 1.5, bottomY - cornerR);
  ctx.quadraticCurveTo(br, bottomY, br - cornerR, bottomY);
  ctx.lineTo(bl + cornerR, bottomY);
  ctx.quadraticCurveTo(bl, bottomY, bl - 1.5, bottomY - cornerR);
  if (ceilingY < CUP_TOP_Y) {
    ctx.lineTo(tl, CUP_TOP_Y);
  }
  ctx.closePath();
}
export const SHAKER_LIFT_END_PROGRESS = 60;
export const THAI_TEA_POUR_END_PROGRESS = 74;
export const LID_PICKUP_END_PROGRESS = 90;
/** Default lid pickup start; cups with top toppings start it after the top-topping scoop. */
export const LID_PICKUP_START_PROGRESS = 84;
/** Jelly / flan are spooned onto the drink in this window (before the lid). */
export const TOP_TOPPING_SCOOP_START_PROGRESS = 84;
export const TOP_TOPPING_SCOOP_END_PROGRESS = 87.5;
/** Top toppings appear on the drink when the first spoon tips over the cup. */
export const TOP_TOPPING_LAND_PROGRESS = 86;

/** Jelly / flan on top get their own scoop step (a "forgot topping" mishap does that scoop instead). */
export function hasTopToppingScoop(drink: { toppings: readonly string[]; mishap?: { kind: string } }): boolean {
  return drink.mishap?.kind !== 'forgot_topping' && TOP_LAYER_TOPPINGS.some((id) => drink.toppings.includes(id));
}

export function resolveLidPickupStartProgress(drink: { toppings: readonly string[]; mishap?: { kind: string } }): number {
  return hasTopToppingScoop(drink) ? TOP_TOPPING_SCOOP_END_PROGRESS : LID_PICKUP_START_PROGRESS;
}
export const LID_SNAP_MOMENT_PROGRESS = 93.5;
export const LID_SNAP_END_PROGRESS = 96;
export const STRAW_INSERT_START_PROGRESS = 96;
export const STRAW_INSERT_END_PROGRESS = 99.5;
/** Fraction of straw substep where barista hands off straw into dome lid aperture (avoids double straw). */
export const STRAW_HANDOFF_FRACTION = 0.4;

// Fridge-cream choreography (drinks with a RecipeCreamSpec), all inside pour_mix (56..84%):
// pour main liquid → walk to fridge → open door & take container → carry back → apply cream on the cup.
export const CREAM_POUR_END_PROGRESS = 67;
export const CREAM_FRIDGE_ARRIVE_PROGRESS = 69.5;
/** Container leaves its fridge slot at this moment (hand pulls it out). */
export const CREAM_FRIDGE_TAKE_PROGRESS = 71;
export const CREAM_FRIDGE_LEAVE_PROGRESS = 72.5;
export const CREAM_APPLY_START_PROGRESS = 75;
export const CREAM_APPLY_END_PROGRESS = 84;
/** Smoothies still need 81..84% for the fruit rim garnish after the whipped cream. */
export const SMOOTHIE_CREAM_APPLY_END_PROGRESS = 81;
/** Number of spoonfuls for scoop-style creams (salt cream). */
export const CREAM_SCOOP_COUNT = 2;

export function resolveCreamApplyEndProgress(recipeId: RecipeId): number {
  return RECIPE_MAP[recipeId].recipeType === 'juice_smoothie'
    ? SMOOTHIE_CREAM_APPLY_END_PROGRESS
    : CREAM_APPLY_END_PROGRESS;
}

/** Progress at which the main liquid pour finishes for coffee/cacao/milk-tea pour hands and fill levels. */
export function resolveMainPourEndProgress(recipeId: RecipeId): number {
  if (getRecipeCreamSpec(recipeId)) return CREAM_POUR_END_PROGRESS;
  const pipeline = RECIPE_MAP[recipeId].recipeType;
  if (pipeline === 'milktea_boba') return THAI_TEA_POUR_END_PROGRESS;
  if (RECIPE_MAP[recipeId].milkFirstWhisk) return resolvePhaseRange(recipeId, 'pour_mix')[1];
  if (pipeline === 'coffee' || pipeline === 'cacao') return 82;
  return 78;
}

// Cà phê sữa (milkFirstWhisk) choreography inside its own phases (see MILK_FIRST_WHISK_BREW_PHASES):
// 7..20% pour condensed milk into the cup while the espresso extracts (no sugar step: the milk is the sweetener),
// 20..23% fetch the coffee jug from the machine, 23..40% pour it over the milk, 40..62% whisk in the cup, 62..84% ice.
export const MILK_FIRST_MILK_POUR_START = 7;
export const MILK_FIRST_MILK_POUR_END = 20;
export const MILK_FIRST_COFFEE_GRAB_END = 23;
const MILK_FIRST_MAX_FILL = 0.86;

function resolvePhaseRange(recipeId: RecipeId, action: string): [number, number] {
  const phase = RECIPE_BREW_PHASES[recipeId].find((p) => p.action === action);
  return [phase?.minProgress ?? 0, phase?.maxProgress ?? 0];
}

/** Progress where step 2 (`tool_prep`, e.g. shaker spin) finishes (42% standard, 48% juice_smoothie). */
export function resolveShakerToolPrepEnd(recipeId: RecipeId): number {
  const [, toolPrepEnd] = resolvePhaseRange(recipeId, 'tool_prep');
  return toolPrepEnd > 0 ? toolPrepEnd : 42;
}

export function isMilkFirstMilkPourSubstep(recipeId: RecipeId, progress: number): boolean {
  return Boolean(RECIPE_MAP[recipeId].milkFirstWhisk) && progress >= MILK_FIRST_MILK_POUR_START && progress < MILK_FIRST_MILK_POUR_END;
}

export function isMilkFirstCoffeeGrabSubstep(recipeId: RecipeId, progress: number): boolean {
  const [pourStart] = resolvePhaseRange(recipeId, 'pour_mix');
  return Boolean(RECIPE_MAP[recipeId].milkFirstWhisk) && progress >= pourStart && progress < MILK_FIRST_COFFEE_GRAB_END;
}

/** Whisk step of a milkFirstWhisk drink: the frother is in the cup while milk and coffee blend. */
export function isStirSubstep(recipeId: RecipeId, progress: number): boolean {
  if (!RECIPE_MAP[recipeId].milkFirstWhisk) return false;
  const [start, end] = resolvePhaseRange(recipeId, 'tool_prep');
  return progress >= start && progress < end;
}

/** 0 = still layered, 1 = fully blended (eased; done a little before the whisk ends so the last beat shows the result). */
export function resolveStirBlend(recipeId: RecipeId, progress: number): number {
  if (!RECIPE_MAP[recipeId].milkFirstWhisk) return 0;
  const [start, end] = resolvePhaseRange(recipeId, 'tool_prep');
  const t = clamp01((progress - start) / ((end - start) * 0.8));
  return t * t * (3 - 2 * t);
}

export type CreamBeat = 'fetch' | 'apply';

/** 'fetch' = walking to the fridge, taking the container, carrying it back; 'apply' = cream going onto the cup. */
export function resolveCreamBeat(recipeId: RecipeId, progress: number): CreamBeat | null {
  if (!getRecipeCreamSpec(recipeId) || progress < CREAM_POUR_END_PROGRESS) return null;
  if (progress < CREAM_APPLY_START_PROGRESS) return 'fetch';
  return progress < resolveCreamApplyEndProgress(recipeId) ? 'apply' : null;
}

/** 0..1 amount of cream already on the cup; scoop creams grow in discrete spoonfuls. */
export function resolveCreamGrowRatio(recipeId: RecipeId, progress: number): number {
  const spec = getRecipeCreamSpec(recipeId);
  if (!spec || progress < CREAM_APPLY_START_PROGRESS) return 0;
  const applyEnd = resolveCreamApplyEndProgress(recipeId);
  const t = clamp01((progress - CREAM_APPLY_START_PROGRESS) / (applyEnd - CREAM_APPLY_START_PROGRESS));
  if (spec.style !== 'scoop') return t;
  // Each spoonful lands in the second half of its cycle
  const cycle = t * CREAM_SCOOP_COUNT;
  const landed = Math.floor(cycle);
  const landingT = clamp01(((cycle - landed) - 0.55) / 0.3);
  return clamp01((landed + landingT) / CREAM_SCOOP_COUNT);
}

export const MATCHA_MILK_SPLIT_RATIO = 0.36;
export const MATCHA_SWAP_END_RATIO = 0.48;
export const SODA_SYRUP_SPLIT_RATIO = 0.32;
export const SODA_SWAP_END_RATIO = 0.44;

export type PourVesselKind =
  | BrewToolType
  | 'oatside_milk'
  | 'measuring_jug'
  | 'steel_pitcher'
  | 'blender_jar';

export interface PourVesselParams {
  toolType: PourVesselKind;
  handX: number;
  handY: number;
  cupCx: number;
  side: -1 | 1; // -1 = barista hand pouring from left side of cup, +1 = pouring from right side
  liquidColor: string;
  accentColor: string;
  targetSurfaceY: number;
  isFastBoost: boolean;
  isSodaFizz: boolean;
  elapsedSec: number;
  vesselFillRatio?: number; // 0..1 remaining liquid inside tilted vessel (drains smoothly as cup fills!)
  tiltFactor?: number; // 0..1 smooth wrist tilt factor (1 = full pour tilt)
  streamHeadT?: number; // 0..1 stream falling front from spout
  streamTailT?: number; // 0..1 top-down cutoff tail from spout
  isStreamHittingSurface?: boolean; // true only while stream touches liquidSurfaceY
  clipInsideCup?: boolean; // clips lower stream + splash inside cup inner walls
}

interface PourVesselGeometry {
  tiltRad: number;
  spoutLocalX: number;
  spoutLocalY: number;
}

const POUR_VESSEL_GEOMETRY: Readonly<Record<PourVesselKind, PourVesselGeometry>> = {
  oatside_milk: { tiltRad: 1.02, spoutLocalX: 12, spoutLocalY: -22 },
  measuring_jug: { tiltRad: 0.90, spoutLocalX: 15, spoutLocalY: -17 },
  steel_pitcher: { tiltRad: 0.90, spoutLocalX: 15, spoutLocalY: -17 },
  chasen: { tiltRad: 0.72, spoutLocalX: 21, spoutLocalY: -2 },
  shaker: { tiltRad: 1.78, spoutLocalX: 0, spoutLocalY: -25 },
  coffee_machine: { tiltRad: 0.90, spoutLocalX: 15, spoutLocalY: -17 },
  juicer: { tiltRad: 0.90, spoutLocalX: 15, spoutLocalY: -17 },
  blender_jar: { tiltRad: 1.02, spoutLocalX: 13, spoutLocalY: -22 },
  soda_pour: { tiltRad: 1.82, spoutLocalX: 0, spoutLocalY: -27 },
};

/**
 * Shared physics-accurate pouring renderer:
 * 1. Uses exact P1-matched vessel & rotated spout anchor driven by `tiltFactor`.
 * 2. Renders partial stream segment `[streamTailT, streamHeadT]` so stream drops first and cuts off top-down.
 * 3. Only triggers impact splash while `isStreamHittingSurface` is true, clipped inside cup walls when `clipInsideCup`.
 */
export function drawPourLiquidEffect(
  ctx: CanvasRenderingContext2D,
  params: PourVesselParams
): void {
  const {
    toolType,
    handX,
    handY,
    cupCx,
    side,
    liquidColor,
    targetSurfaceY,
    isFastBoost,
    isSodaFizz,
    elapsedSec,
    vesselFillRatio = 0.85,
    tiltFactor = 1,
    streamHeadT = 1,
    streamTailT = 0,
    isStreamHittingSurface = true,
    clipInsideCup = false,
  } = params;

  const pourDir = -side;
  const geom = POUR_VESSEL_GEOMETRY[toolType];
  const tiltAngleRad = pourDir * geom.tiltRad * clamp01(tiltFactor);
  const spout = transformRotatedAnchor(
    handX,
    handY,
    tiltAngleRad,
    pourDir * geom.spoutLocalX,
    geom.spoutLocalY
  );

  const clampedTargetY = Math.max(
    CUP_TOP_Y + 9,
    Math.min(EMPTY_CUP_SURFACE_Y, targetSurfaceY)
  );
  const impactX = cupCx - pourDir * 2;
  const ctrlX = spout.x + (impactX - spout.x) * 0.55;
  const ctrlY = spout.y + (clampedTargetY - spout.y) * 0.32;
  const hasActiveStream = streamHeadT - streamTailT > 0.015;

  if (hasActiveStream) {
    if (clipInsideCup) {
      // A. Stream above open cup mouth (`y <= CUP_TOP_Y + 1.5`)
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, ctx.canvas.width, CUP_TOP_Y + 1.5);
      ctx.clip();
      drawTaperedWavyPourStream(
        ctx,
        spout.x,
        spout.y,
        ctrlX,
        ctrlY,
        impactX,
        clampedTargetY,
        liquidColor,
        isFastBoost,
        elapsedSec,
        streamTailT,
        streamHeadT
      );
      ctx.restore();

      // B. Stream inside cup (`y >= CUP_TOP_Y`), clipped cleanly inside inset glass trapezoid
      ctx.save();
      buildCupInnerDropClipPath(ctx, cupCx, CUP_TOP_Y, 1.5);
      ctx.clip();
      drawTaperedWavyPourStream(
        ctx,
        spout.x,
        spout.y,
        ctrlX,
        ctrlY,
        impactX,
        clampedTargetY,
        liquidColor,
        isFastBoost,
        elapsedSec,
        streamTailT,
        streamHeadT
      );
      ctx.restore();

      // C. Front cup lip rim arc (`0 .. Math.PI`) so poured stream enters visually behind the front rim edge
      ctx.save();
      ctx.beginPath();
      ctx.ellipse(cupCx, CUP_TOP_Y, CUP_TOP_HALF_W, 4.2, 0, 0, Math.PI);
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
      ctx.stroke();
      ctx.restore();
    } else {
      drawTaperedWavyPourStream(
        ctx,
        spout.x,
        spout.y,
        ctrlX,
        ctrlY,
        impactX,
        clampedTargetY,
        liquidColor,
        isFastBoost,
        elapsedSec,
        streamTailT,
        streamHeadT
      );
    }
  }

  // 2. Crown, concentric splash ripples & cup-bounded droplets only when stream touches surface
  if (isStreamHittingSurface) {
    if (clipInsideCup) {
      ctx.save();
      buildCupInnerDropClipPath(ctx, cupCx, CUP_TOP_Y - 14, 1.8);
      ctx.clip();
      drawSurfaceSplashAndFizz(
        ctx,
        impactX,
        clampedTargetY,
        cupCx,
        liquidColor,
        isSodaFizz,
        elapsedSec
      );
      ctx.restore();
    } else {
      drawSurfaceSplashAndFizz(
        ctx,
        impactX,
        clampedTargetY,
        cupCx,
        liquidColor,
        isSodaFizz,
        elapsedSec
      );
    }
  }

  // 3. Draw tilted P1-matched vessel in canonical local space (+X always faces toward cup)
  ctx.save();
  ctx.translate(handX, handY);
  ctx.rotate(tiltAngleRad);
  ctx.scale(pourDir, 1);

  drawTiltedPourVessel(ctx, toolType, liquidColor, pourDir, vesselFillRatio);
  ctx.restore();
}

function drawTiltedPourVessel(
  ctx: CanvasRenderingContext2D,
  toolType: PourVesselKind,
  liquidColor: string,
  pourDir: number,
  vesselFillRatio = 0.85
): void {
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;

  if (toolType === 'oatside_milk') {
    // Tall crisp white 1L OATSIDE Tetra Pak carton matching shelf carton & reference photo (screw cap at (+8, -22))
    const cartonX = -12;
    const cartonY = -19;
    const cartonW = 24;
    const cartonH = 38;
    const sideW = 6.5;

    // White twist screw cap on +X top corner (pouring spout aligned with spoutLocalX=12, spoutLocalY=-22)
    roundedRectPath(ctx, 4, -24, 7.5, 5.5, 2);
    ctx.fillStyle = '#FFFFFF';
    ctx.fill();
    ctx.stroke();

    // Main tall crisp white Tetra Pak carton body
    roundedRectPath(ctx, cartonX, cartonY, cartonW, cartonH, 2.5);
    ctx.fillStyle = '#FAFAFC';
    ctx.fill();
    ctx.stroke();

    // Shaded side panel with colorful mini comic blocks
    ctx.save();
    roundedRectPath(ctx, cartonX, cartonY, cartonW, cartonH, 2.5);
    ctx.clip();
    ctx.fillStyle = '#E4E8EE';
    ctx.fillRect(cartonX, cartonY, sideW, cartonH);

    // Top triangular fold crease
    ctx.beginPath();
    ctx.moveTo(cartonX, cartonY);
    ctx.lineTo(cartonX + sideW, cartonY);
    ctx.lineTo(cartonX + sideW * 0.5, cartonY + 6);
    ctx.closePath();
    ctx.fillStyle = '#D5DBE3';
    ctx.fill();

    const comicColors = ['#8ECAE6', '#A7D397', '#FFD166'];
    for (let i = 0; i < 3; i += 1) {
      ctx.fillStyle = comicColors[i];
      ctx.fillRect(cartonX + 1.4, cartonY + 9 + i * 8, sideW - 2.8, 5.8);
    }
    ctx.restore();

    // Outer crisp carton outline
    roundedRectPath(ctx, cartonX, cartonY, cartonW, cartonH, 2.5);
    ctx.stroke();

    // Tiny yellow diamond badge beside OATSIDE title
    const diaX = cartonX + cartonW - 3.8;
    const diaY = 0;
    ctx.beginPath();
    ctx.moveTo(diaX, diaY - 2.4);
    ctx.lineTo(diaX + 2.4, diaY);
    ctx.lineTo(diaX, diaY + 2.4);
    ctx.lineTo(diaX - 2.4, diaY);
    ctx.closePath();
    ctx.fillStyle = '#F7C95B';
    ctx.fill();

    // Bold vertical un-mirrored "OATSIDE" label text on crisp white front
    ctx.save();
    ctx.translate(cartonX + sideW + (cartonW - sideW) * 0.44, 1.5);
    ctx.rotate(-Math.PI / 2);
    ctx.scale(pourDir, 1);
    ctx.font = '900 5.8px "Fredoka", "Nunito", sans-serif';
    ctx.fillStyle = '#241D1B';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('OATSIDE', 0, 0);
    ctx.restore();
    return;
  }

  if (toolType === 'chasen') {
    // Matcha Ceramic Chawan bowl (matches P1 bowl proportions, +X is pouring lip)
    // Foot ring at bottom of bowl
    roundedRectPath(ctx, -9, 17, 18, 4.5, 2);
    ctx.fillStyle = '#EFE6DC';
    ctx.fill();
    ctx.stroke();

    // Smooth round ceramic bowl belly with gentle pouring lip on +X rim
    ctx.beginPath();
    ctx.moveTo(-19, -1);
    ctx.bezierCurveTo(-19, 15, -10, 19, 0, 19);
    ctx.bezierCurveTo(11, 19, 18, 13, 21, -2);
    ctx.lineTo(-19, -1);
    ctx.closePath();
    ctx.fillStyle = '#FFFDF9';
    ctx.fill();
    ctx.stroke();

    // Whisked liquid surface inside rim ellipse
    ctx.beginPath();
    ctx.ellipse(0.5, -1.5, 19, 5.2, 0, 0, Math.PI * 2);
    ctx.fillStyle = liquidColor;
    ctx.fill();
    ctx.stroke();

    // Soft creamy highlight on liquid surface
    ctx.beginPath();
    ctx.ellipse(-2, -1.5, 11, 2.2, 0, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
    ctx.fill();
    return;
  }

  if (toolType === 'shaker') {
    // Realistic 3-piece tapered 700ml boba shaker (cap removed for pouring, liquid visibly drains 0.94 -> 0.0)
    drawRealisticBobaShaker(ctx, {
      liquidColor,
      fillRatio: vesselFillRatio,
      isCapClosed: false,
      isPouringTilted: true,
      isShaking: false,
      elapsedSec: 0,
    });
    return;
  }

  if (toolType === 'soda_pour') {
    // Glass soda / berry syrup bottle with mouth centered at (0, -27)
    roundedRectPath(ctx, -9.5, -16, 19, 34, 6);
    ctx.fillStyle = liquidColor;
    ctx.fill();
    ctx.stroke();

    // Crisp cream bottle label
    roundedRectPath(ctx, -6.5, -9, 13, 16, 3);
    ctx.fillStyle = '#FFFDF9';
    ctx.fill();

    // Glass bottle neck & mouth at (0, -27)
    roundedRectPath(ctx, -4.8, -28, 9.6, 13, 3);
    ctx.fillStyle = '#E8F7FA';
    ctx.fill();
    ctx.stroke();
    return;
  }

  if (toolType === 'blender_jar') {
    // Tapered glass smoothie blender jar detached from MÁY XAY base, draining cleanly as it pours
    const clampedFill = clamp01(vesselFillRatio);

    // Side handle on -X
    ctx.beginPath();
    ctx.arc(-11.5, 1, 7.2, Math.PI * 0.5, Math.PI * 1.5, false);
    ctx.lineWidth = 2.6;
    ctx.stroke();

    // Glass jar silhouette matching counter blender jar proportions (+13, -22 spout)
    ctx.beginPath();
    ctx.moveTo(-11, -20);
    ctx.lineTo(13, -22);
    ctx.lineTo(10, 17);
    ctx.lineTo(-10, 17);
    ctx.closePath();
    ctx.fillStyle = 'rgba(255, 253, 249, 0.88)';
    ctx.fill();

    // Smoothly draining smoothie puree clipped inside blender jar
    if (clampedFill > 0.02) {
      ctx.save();
      ctx.clip();
      const fillH = clampedFill * 32;
      ctx.fillStyle = liquidColor;
      ctx.fillRect(-13, 17 - fillH, 26, fillH + 2);
      ctx.restore();
    }

    // Crisp outer glass stroke
    ctx.beginPath();
    ctx.moveTo(-11, -20);
    ctx.lineTo(13, -22);
    ctx.lineTo(10, 17);
    ctx.lineTo(-10, 17);
    ctx.closePath();
    ctx.lineWidth = 2.5;
    ctx.stroke();

    // Dark brown motor coupler collar at bottom of jar
    roundedRectPath(ctx, -10.5, 15, 21, 5, 2.2);
    ctx.fillStyle = '#4B3630';
    ctx.fill();
    ctx.stroke();

    // Glass sheen
    ctx.fillStyle = 'rgba(255, 255, 255, 0.52)';
    ctx.fillRect(3.5, -14, 2.8, 25);
    return;
  }

  if (toolType === 'measuring_jug' || toolType === 'juicer') {
    const clampedFill = clamp01(vesselFillRatio);
    // Clear graduated measuring jug (ca đong có vạch chia) with handle & pouring lip at (+15, -17)
    ctx.beginPath();
    ctx.arc(-11, 2, 7.2, Math.PI * 0.5, Math.PI * 1.5, false);
    ctx.lineWidth = 2.6;
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(-10, -16);
    ctx.lineTo(15, -17);
    ctx.lineTo(10.5, -9);
    ctx.lineTo(10.5, 14);
    ctx.quadraticCurveTo(10.5, 19, 5.5, 19);
    ctx.lineTo(-6, 19);
    ctx.quadraticCurveTo(-11, 19, -11, 14);
    ctx.lineTo(-10, -16);
    ctx.closePath();
    ctx.fillStyle = 'rgba(255, 253, 249, 0.9)';
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.stroke();

    // Liquid inside graduated measuring jug drains smoothly according to vesselFillRatio
    if (clampedFill > 0.02) {
      const liquidH = clampedFill * 25;
      roundedRectPath(ctx, -8.5, 16.5 - liquidH, 16.8, liquidH, 3.2);
      ctx.fillStyle = liquidColor;
      ctx.fill();
    }

    // Crisp ml graduation lines on measuring jug
    ctx.strokeStyle = 'rgba(59, 40, 32, 0.6)';
    ctx.lineWidth = 1.3;
    for (let tick = 0; tick < 4; tick += 1) {
      const ty = -8 + tick * 6.5;
      const tw = tick % 2 === 0 ? 7.5 : 4.5;
      ctx.beginPath();
      ctx.moveTo(-8, ty);
      ctx.lineTo(-8 + tw, ty);
      ctx.stroke();
    }

    // Glass sheen
    ctx.fillStyle = 'rgba(255, 255, 255, 0.52)';
    ctx.fillRect(3.5, -11, 2.8, 23);
    return;
  }

  // steel_pitcher & coffee_machine: Brushed stainless barista frothing pitcher (ca inox có mỏ rót)
  ctx.beginPath();
  ctx.arc(-11.5, 2, 7.5, Math.PI * 0.5, Math.PI * 1.5, false);
  ctx.lineWidth = 3.0;
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
  ctx.stroke();

  const steelGrad = ctx.createLinearGradient(-11, 0, 12, 0);
  steelGrad.addColorStop(0, '#CBD3DC');
  steelGrad.addColorStop(0.35, '#F5F8FA');
  steelGrad.addColorStop(0.75, '#DCE3EA');
  steelGrad.addColorStop(1, '#B8C2CC');

  ctx.beginPath();
  ctx.moveTo(-10.5, -16);
  ctx.lineTo(15, -17);
  ctx.lineTo(10.5, -9);
  ctx.lineTo(11.5, 14);
  ctx.quadraticCurveTo(11.5, 19, 6, 19);
  ctx.lineTo(-6, 19);
  ctx.quadraticCurveTo(-11.5, 19, -11.5, 14);
  ctx.lineTo(-10.5, -16);
  ctx.closePath();
  ctx.fillStyle = steelGrad;
  ctx.fill();
  ctx.lineWidth = 2.5;
  ctx.stroke();

  // Visible liquid crest inside stainless pitcher mouth
  ctx.beginPath();
  ctx.ellipse(0, -14.5, 9, 2.8, 0, 0, Math.PI * 2);
  ctx.fillStyle = liquidColor;
  ctx.fill();
  ctx.lineWidth = 1.6;
  ctx.stroke();

  // Metallic vertical specular streak
  ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
  ctx.fillRect(-5.5, -10, 3.2, 24);
}

export function drawSurfaceSplashAndFizz(
  ctx: CanvasRenderingContext2D,
  impactX: number,
  surfaceY: number,
  cupCx: number,
  accentColor: string,
  isSodaFizz: boolean,
  elapsedSec: number
): void {
  drawCrownAndSplash(ctx, impactX, surfaceY, cupCx, accentColor, isSodaFizz, elapsedSec);
}

export function drawMotionArcs(
  ctx: CanvasRenderingContext2D,
  radiusX: number,
  radiusY: number
): void {
  ctx.save();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
  ctx.lineCap = 'round';
  ctx.lineWidth = 2.6;

  // Inner + outer pair of crisp motion arcs on each side
  ctx.beginPath();
  ctx.arc(-radiusX, 0, radiusY, Math.PI * 0.72, Math.PI * 1.28);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(-radiusX - 6, 0, radiusY + 4, Math.PI * 0.8, Math.PI * 1.2);
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(radiusX, 0, radiusY, -Math.PI * 0.28, Math.PI * 0.28);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(radiusX + 6, 0, radiusY + 4, -Math.PI * 0.2, Math.PI * 0.2);
  ctx.stroke();
  ctx.restore();
}

export function drawRisingSteamWisps(
  ctx: CanvasRenderingContext2D,
  originX: number,
  originY: number,
  elapsedSec: number,
  intensityScale = 1.0
): void {
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  const wispCount = 4;
  const spreadX = 8.5;

  for (let i = 0; i < wispCount; i += 1) {
    // Stagger cycles so each wisp rises independently
    const cycle = (elapsedSec * 0.65 + i * 0.25) % 1;
    // Bell curve alpha: invisible at start, peaking around 0.35..0.6, fading to 0 as it dissipates
    const alpha = Math.sin(cycle * Math.PI) * 0.68 * intensityScale;
    if (alpha <= 0.02) continue;

    const lateralOffset = (i - 1.5) * spreadX;
    // Wisps expand slightly outward as they rise
    const driftOut = (lateralOffset * 0.4) * cycle;
    const xBase = originX + lateralOffset + driftOut;
    const riseHeight = (32 + i * 5) * intensityScale;
    const yStart = originY - cycle * 8;
    const yEnd = yStart - riseHeight;
    const midY1 = yStart - riseHeight * 0.35;
    const midY2 = yStart - riseHeight * 0.7;

    // Elegant S-curve sway with harmonic wave
    const sway1 = Math.sin(elapsedSec * 3.2 + i * 1.6) * (4.2 + cycle * 3.5);
    const sway2 = -Math.cos(elapsedSec * 2.8 + i * 1.4) * (5.5 + cycle * 4.0);

    // Outer soft glow line
    ctx.strokeStyle = `rgba(255, 252, 246, ${(alpha * 0.38).toFixed(2)})`;
    ctx.lineWidth = 3.6 * intensityScale;
    ctx.beginPath();
    ctx.moveTo(xBase, yStart);
    ctx.bezierCurveTo(xBase + sway1, midY1, xBase + sway2, midY2, xBase + sway1 * 0.6, yEnd);
    ctx.stroke();

    // Inner bright vapor core
    ctx.strokeStyle = `rgba(255, 255, 255, ${alpha.toFixed(2)})`;
    ctx.lineWidth = 1.8 * intensityScale;
    ctx.beginPath();
    ctx.moveTo(xBase, yStart);
    ctx.bezierCurveTo(xBase + sway1, midY1, xBase + sway2, midY2, xBase + sway1 * 0.6, yEnd);
    ctx.stroke();

    // Floating micro vapor puff near the peak of each wisp
    if (cycle > 0.25 && cycle < 0.85) {
      const puffT = (cycle - 0.25) / 0.6;
      const puffAlpha = Math.sin(puffT * Math.PI) * 0.45 * intensityScale;
      const puffX = xBase + sway2 * 0.8;
      const puffY = midY2 - puffT * 6;
      const puffRadius = (2.2 + puffT * 3.0) * intensityScale;

      ctx.fillStyle = `rgba(255, 254, 250, ${puffAlpha.toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(puffX, puffY, puffRadius, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  ctx.restore();
}

/**
 * Graduated transparent measuring cup (ca đong có vạch chia) resting on counter or held under spigot.
 */
export function drawGraduatedMeasuringCup(
  ctx: CanvasRenderingContext2D,
  cx: number,
  bottomY: number,
  liquidColor: string,
  fillRatio: number
): void {
  const w = 32;
  const h = 36;
  const leftX = cx - w * 0.5;
  const topY = bottomY - h;

  ctx.save();
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;

  // Clear plastic side handle on left
  ctx.beginPath();
  ctx.arc(leftX - 1, topY + 18, 7, Math.PI * 0.5, Math.PI * 1.5, false);
  ctx.stroke();

  // Tapered transparent measuring cup body with small pouring lip on right
  ctx.beginPath();
  ctx.moveTo(leftX, topY);
  ctx.lineTo(leftX + w + 4, topY - 1);
  ctx.lineTo(leftX + w - 1, topY + 7);
  ctx.lineTo(leftX + w - 3, bottomY - 4);
  ctx.quadraticCurveTo(leftX + w - 3, bottomY, leftX + w - 7, bottomY);
  ctx.lineTo(leftX + 7, bottomY);
  ctx.quadraticCurveTo(leftX + 3, bottomY, leftX + 3, bottomY - 4);
  ctx.closePath();
  ctx.fillStyle = 'rgba(255, 253, 249, 0.86)';
  ctx.fill();
  ctx.stroke();

  // Rising liquid level inside measuring cup
  const clampedFill = clamp01(fillRatio);
  if (clampedFill > 0.04) {
    const fillH = Math.max(4, (h - 7) * clampedFill);
    roundedRectPath(ctx, leftX + 5, bottomY - 2 - fillH, w - 10, fillH, 2.5);
    ctx.fillStyle = liquidColor;
    ctx.fill();
  }

  // Crisp ml graduation lines on front face
  ctx.strokeStyle = 'rgba(59, 40, 32, 0.65)';
  ctx.lineWidth = 1.4;
  for (let i = 0; i < 4; i += 1) {
    const ty = topY + 8 + i * 6.5;
    const tw = i % 2 === 0 ? 9 : 5.5;
    ctx.beginPath();
    ctx.moveTo(leftX + 6, ty);
    ctx.lineTo(leftX + 6 + tw, ty);
    ctx.stroke();
  }

  ctx.restore();
}

/**
 * Brushed stainless barista pitcher (ca inox có mỏ rót) + handheld electric frother wand (máy đánh tơi cầm tay).
 * Returns the world grip point (x, y) for the barista's hand holding the frother handle!
 */
export function drawStainlessPitcherWithFrother(
  ctx: CanvasRenderingContext2D,
  cx: number,
  bottomY: number,
  liquidColor: string,
  foamColor: string,
  elapsedSec: number,
  isFastBoost: boolean
): Point2D {
  const w = 36;
  const h = 40;
  const leftX = cx - w * 0.5;
  const topY = bottomY - h;

  ctx.save();
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;

  // Stainless handle on right side of pitcher
  ctx.beginPath();
  ctx.arc(leftX + w + 1, topY + 20, 8, -Math.PI * 0.5, Math.PI * 0.5, false);
  ctx.stroke();

  // Brushed stainless pitcher body with pouring beak on left
  const steelGrad = ctx.createLinearGradient(leftX, topY, leftX + w, topY);
  steelGrad.addColorStop(0, '#CBD3DC');
  steelGrad.addColorStop(0.35, '#F6F8FA');
  steelGrad.addColorStop(0.75, '#DCE3EA');
  steelGrad.addColorStop(1, '#B8C2CC');

  ctx.beginPath();
  ctx.moveTo(leftX - 4, topY - 1);
  ctx.lineTo(leftX + w, topY);
  ctx.lineTo(leftX + w - 2, bottomY - 5);
  ctx.quadraticCurveTo(leftX + w - 2, bottomY, leftX + w - 7, bottomY);
  ctx.lineTo(leftX + 7, bottomY);
  ctx.quadraticCurveTo(leftX + 2, bottomY, leftX + 2, bottomY - 5);
  ctx.lineTo(leftX + 1, topY + 7);
  ctx.closePath();
  ctx.fillStyle = steelGrad;
  ctx.fill();
  ctx.stroke();

  // Liquid & swirling micro-foam at pitcher mouth
  ctx.beginPath();
  ctx.ellipse(cx, topY + 1, 16, 4.5, 0, 0, Math.PI * 2);
  ctx.fillStyle = liquidColor;
  ctx.fill();
  ctx.stroke();

  const spin = elapsedSec * (isFastBoost ? 22 : 15);
  ctx.fillStyle = foamColor;
  ctx.beginPath();
  ctx.arc(cx + Math.cos(spin) * 7, topY + 1 + Math.sin(spin) * 1.8, 3.8, 0, Math.PI * 2);
  ctx.arc(cx + Math.cos(spin + 2.1) * 6, topY + 1 + Math.sin(spin + 2.1) * 1.6, 3.2, 0, Math.PI * 2);
  ctx.arc(cx + Math.sin(spin * 0.8) * 4, topY + 1, 2.8, 0, Math.PI * 2);
  ctx.fill();

  // Handheld electric milk frother held over the pitcher foam
  const vibX = Math.sin(spin * 1.6) * 2.2;
  const vibY = Math.cos(spin * 1.6) * 1.4;
  const gripX = cx + 11 + vibX;
  const gripY = topY - 28 + vibY;
  drawHandheldFrother(ctx, gripX, gripY, 0.28, spin);
  ctx.restore();

  return { x: gripX, y: gripY };
}

/** Distance from the frother grip point down to the centre of its whisk head (local, before tilt). */
export const FROTHER_WHISK_OFFSET_Y = 31;

/**
 * Handheld electric frother (máy đánh tơi cầm tay): white body, terracotta collar, steel shaft, spinning whisk.
 * (gripX, gripY) is the handle point the barista's hand holds; `spin` drives the whisk and vibration arcs.
 */
export function drawHandheldFrother(
  ctx: CanvasRenderingContext2D,
  gripX: number,
  gripY: number,
  tilt: number,
  spin: number
): void {
  ctx.save();
  ctx.translate(gripX, gripY);
  ctx.rotate(tilt);

  // Stainless steel shaft down to the whisk head
  ctx.strokeStyle = '#9BA7B4';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(0, 14);
  ctx.lineTo(0, FROTHER_WHISK_OFFSET_Y);
  ctx.stroke();

  // Spinning spiral ring whisk head at shaft tip
  const whiskSquash = 0.65 + Math.abs(Math.cos(spin * 1.8)) * 0.35;
  ctx.strokeStyle = '#7E8C9B';
  ctx.lineWidth = 1.9;
  ctx.beginPath();
  ctx.ellipse(0, FROTHER_WHISK_OFFSET_Y, 5.2 * whiskSquash, 2.2, 0, 0, Math.PI * 2);
  ctx.stroke();

  // Tapered terracotta/copper neck collar
  ctx.fillStyle = '#D68A6C';
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
  ctx.lineWidth = 2.0;
  ctx.beginPath();
  ctx.moveTo(-4, 10);
  ctx.lineTo(-2.2, 16);
  ctx.lineTo(2.2, 16);
  ctx.lineTo(4, 10);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // White ergonomic handheld frother body (Uniblend-style)
  ctx.beginPath();
  ctx.moveTo(-5.8, -14);
  ctx.quadraticCurveTo(-6.2, -2, -4.5, 11);
  ctx.lineTo(4.5, 11);
  ctx.quadraticCurveTo(6.2, -2, 5.8, -14);
  ctx.closePath();
  ctx.fillStyle = '#FFFDF9';
  ctx.fill();
  ctx.lineWidth = 2.2;
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
  ctx.stroke();

  // Soft body shading & terracotta top cap
  ctx.fillStyle = '#D68A6C';
  roundedRectPath(ctx, -5.8, -16, 11.6, 4.2, 2);
  ctx.fill();
  ctx.lineWidth = 1.8;
  ctx.stroke();

  // Side power switch & brand dot
  ctx.fillStyle = '#E8907C';
  roundedRectPath(ctx, 4.4, -3, 2.8, 6.5, 1.2);
  ctx.fill();
  ctx.lineWidth = 1.4;
  ctx.stroke();

  ctx.fillStyle = '#E8907C';
  ctx.beginPath();
  ctx.arc(0, -5, 1.8, 0, Math.PI * 2);
  ctx.fill();

  // Micro vibration arcs near frother whisk head
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.92)';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.arc(-9, 24, 5, Math.PI * 0.7, Math.PI * 1.3);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(9, 24, 5, -Math.PI * 0.3, Math.PI * 0.3);
  ctx.stroke();

  ctx.restore();
}

/**
 * Ceramic Matcha Chawan bowl + traditional Japanese bamboo Chasen whisk (chổi tre Chasen).
 * Animates authentic rapid W/M whisking strokes with flared bamboo tines & jade micro-foam.
 */
export function drawMatchaChawanWithFrother(
  ctx: CanvasRenderingContext2D,
  cx: number,
  bottomY: number,
  elapsedSec: number,
  isFastBoost: boolean
): Point2D {
  const topY = bottomY - 26;

  ctx.save();
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;

  // Ceramic chawan foot ring
  roundedRectPath(ctx, cx - 10, bottomY - 5, 20, 5, 2);
  ctx.fillStyle = '#EFE6DC';
  ctx.fill();
  ctx.stroke();

  // Smooth rounded cream ceramic chawan belly
  ctx.beginPath();
  ctx.moveTo(cx - 21, topY);
  ctx.bezierCurveTo(cx - 21, bottomY - 5, cx - 11, bottomY - 3, cx, bottomY - 3);
  ctx.bezierCurveTo(cx + 11, bottomY - 3, cx + 21, bottomY - 5, cx + 21, topY);
  ctx.closePath();
  ctx.fillStyle = '#FFFDF9';
  ctx.fill();
  ctx.stroke();

  // Vibrant green whisked matcha inside chawan mouth
  ctx.beginPath();
  ctx.ellipse(cx, topY, 21, 5.8, 0, 0, Math.PI * 2);
  ctx.fillStyle = '#8BC478';
  ctx.fill();
  ctx.stroke();

  // Lush jade micro-foam bubbles swirling with the W/M chasen strokes
  const strokeSpeed = elapsedSec * (isFastBoost ? 24 : 16);
  ctx.fillStyle = '#DCF0CE';
  ctx.beginPath();
  ctx.arc(cx + Math.cos(strokeSpeed) * 8.5, topY + Math.sin(strokeSpeed) * 2.0, 4.1, 0, Math.PI * 2);
  ctx.arc(cx + Math.cos(strokeSpeed + 2.1) * 7.2, topY + Math.sin(strokeSpeed + 2.1) * 1.8, 3.4, 0, Math.PI * 2);
  ctx.arc(cx + Math.sin(strokeSpeed * 0.9) * 5.0, topY, 3.1, 0, Math.PI * 2);
  ctx.fill();

  drawMatchaWhiskFoamFx(ctx, cx, topY, elapsedSec, isFastBoost);

  // Authentic W/M wrist stroke motion for bamboo Chasen whisk
  const whiskX = Math.sin(strokeSpeed) * 7.5;
  const whiskY = Math.sin(strokeSpeed * 2) * 1.8;
  const whiskTilt = Math.cos(strokeSpeed) * 0.14 + 0.08;
  const gripX = cx + whiskX + 2;
  const gripY = topY - 26 + whiskY;

  ctx.save();
  ctx.translate(gripX, gripY);
  ctx.rotate(whiskTilt);

  // 1. Flared bell-shaped cluster of fine curved bamboo tines dipping into matcha foam
  ctx.fillStyle = '#EAD09C';
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
  ctx.lineWidth = 2.0;
  ctx.beginPath();
  ctx.moveTo(-4.5, 4);
  ctx.quadraticCurveTo(-12.5, 16, -9.5, 27);
  ctx.quadraticCurveTo(0, 30, 9.5, 27);
  ctx.quadraticCurveTo(12.5, 16, 4.5, 4);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Individual fine curved bamboo prongs inside the bell crown
  ctx.strokeStyle = '#9C7338';
  ctx.lineWidth = 1.25;
  for (let i = -3; i <= 3; i += 1) {
    const spread = i * 2.6;
    const midSpread = i * 3.1;
    ctx.beginPath();
    ctx.moveTo(i * 1.1, 5);
    ctx.quadraticCurveTo(midSpread, 17, spread, 27);
    ctx.stroke();
  }

  // Green matcha foam coating on tips of tines
  ctx.fillStyle = 'rgba(167, 211, 151, 0.85)';
  ctx.beginPath();
  ctx.ellipse(0, 26.5, 8.8, 2.4, 0, 0, Math.PI * 2);
  ctx.fill();

  // 2. Cylindrical carved golden bamboo handle (with authentic bamboo node joint)
  ctx.lineWidth = 2.2;
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
  roundedRectPath(ctx, -5, -18, 10, 22, 3.8);
  const bambooGrad = ctx.createLinearGradient(-5, 0, 5, 0);
  bambooGrad.addColorStop(0, '#CFA05C');
  bambooGrad.addColorStop(0.42, '#F2DCAA');
  bambooGrad.addColorStop(1, '#C5924C');
  ctx.fillStyle = bambooGrad;
  ctx.fill();
  ctx.stroke();

  // Bamboo node ring & black silk binding thread at waist where tines flare
  ctx.strokeStyle = '#8F622C';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(-4.8, -8);
  ctx.lineTo(4.8, -8);
  ctx.stroke();

  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(-4.8, 3.5);
  ctx.lineTo(4.8, 3.5);
  ctx.stroke();

  // Crisp white whisking motion arcs beside bamboo tines
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.88)';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.arc(-13, 18, 5, Math.PI * 0.72, Math.PI * 1.28);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(13, 18, 5, -Math.PI * 0.28, Math.PI * 0.28);
  ctx.stroke();

  ctx.restore();
  ctx.restore();

  return { x: gripX, y: gripY - 8 };
}

/**
 * Shared sage-green "MATCHA" ceramic canister with warm bamboo airtight lid.
 * Drawn centered at (cx, cy) with height=50 and width=36 so shelf placement and counter pickup match 1:1.
 */
export function drawMatchaCanister(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  isLidOpen = false
): void {
  const w = 36;
  const h = 50;
  const x = cx - w * 0.5;
  const y = cy - h * 0.5;

  ctx.save();
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;

  // Sage-green ceramic matcha canister body
  roundedRectPath(ctx, x, y + 9, w, h - 9, 7);
  ctx.fillStyle = '#9FD28B';
  ctx.fill();
  ctx.stroke();

  if (isLidOpen) {
    // Open canister rim revealing vibrant emerald matcha powder inside
    ctx.beginPath();
    ctx.ellipse(cx, y + 10, w * 0.44, 4.4, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#5F9A49';
    ctx.fill();
    ctx.lineWidth = 2.1;
    ctx.stroke();
  } else {
    // Warm bamboo wooden airtight lid + round knob
    roundedRectPath(ctx, x - 2, y + 3, w + 4, 9, 4);
    ctx.fillStyle = '#E5B887';
    ctx.fill();
    ctx.stroke();

    roundedRectPath(ctx, cx - 5, y, 10, 4.5, 2);
    ctx.fillStyle = '#D49E6A';
    ctx.fill();
    ctx.stroke();
  }

  // Cream front label with green leaf dot & "MATCHA" text
  roundedRectPath(ctx, x + 3.5, y + 19, w - 7, 20, 4);
  ctx.fillStyle = '#FFFDF9';
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.fillStyle = '#5F9A49';
  ctx.beginPath();
  ctx.ellipse(cx, y + 24.5, 4.5, 2.6, -0.35, 0, Math.PI * 2);
  ctx.fill();

  ctx.font = '900 6.5px "Fredoka", "Nunito", sans-serif';
  ctx.fillStyle = DRINK_BAR_PALETTE.TEXT_PRIMARY;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('MATCHA', cx, y + 33.5);

  ctx.restore();
}

export interface RealisticBobaShakerOptions {
  liquidColor: string;
  fillRatio: number; // 0..1
  isCapClosed: boolean;
  isPouringTilted: boolean;
  isShaking: boolean;
  elapsedSec: number;
  /** Strainer lid and cap taken off (shaker being filled): only the open body is drawn. */
  isLidOff?: boolean;
  /** Froth colour on top of the drink (the recipe's prep foam); a milk-tea cream when not given. */
  foamColor?: string;
}

const SHAKER_DEFAULT_FOAM = 'rgba(255, 248, 232, 0.72)';

/**
 * Shared realistic 3-piece tapered 700ml boba-shop shaker (PC frosted body, ml ticks, ice/foam slosh, dome strainer lid).
 * Used identically across Shaker Machine (P2), Shaker Lift (P4a), and Tilted Pour (P4b).
 */
export function drawRealisticBobaShaker(
  ctx: CanvasRenderingContext2D,
  opts: RealisticBobaShakerOptions
): void {
  const {
    liquidColor,
    fillRatio,
    isCapClosed,
    isPouringTilted,
    isShaking,
    elapsedSec,
    isLidOff = false,
    foamColor = SHAKER_DEFAULT_FOAM,
  } = opts;
  const clampedFill = clamp01(fillRatio);

  ctx.save();
  ctx.lineWidth = 2.4;
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  // 1. Tapered polycarbonate 700ml shaker cup silhouette (wider top rim +-12.5, narrower sturdy base +-8.5)
  const buildBodyPath = () => {
    ctx.beginPath();
    ctx.moveTo(-12.5, -16);
    ctx.lineTo(12.5, -16);
    ctx.lineTo(9.2, 18);
    ctx.quadraticCurveTo(9.0, 21.5, 5.5, 21.5);
    ctx.lineTo(-5.5, 21.5);
    ctx.quadraticCurveTo(-9.0, 21.5, -9.2, 18);
    ctx.closePath();
  };

  // Frosted clear body backdrop
  buildBodyPath();
  const bodyGrad = ctx.createLinearGradient(-12, 0, 12, 0);
  bodyGrad.addColorStop(0, '#E9EEF2');
  bodyGrad.addColorStop(0.35, '#FFFDF9');
  bodyGrad.addColorStop(0.75, '#F2ECE7');
  bodyGrad.addColorStop(1, '#DCE2E8');
  ctx.fillStyle = bodyGrad;
  ctx.fill();

  // 2. Clipped interior liquid, sloshing foam & tumbling ice cubes
  ctx.save();
  buildBodyPath();
  ctx.clip();

  if (clampedFill > 0.03 && isShaking && !isPouringTilted) {
    drawShakenShakerContents(ctx, liquidColor, foamColor, 21 - Math.max(4, 35 * clampedFill), 22, elapsedSec);
  } else if (clampedFill > 0.03) {
    const innerHeight = 35;
    const fillH = Math.max(4, innerHeight * clampedFill);

    // When tilted pouring, liquid pools toward top mouth (-16); upright pools at bottom (+21)
    const liqTopY = isPouringTilted ? -16 : 21 - fillH;
    const liqBotY = isPouringTilted ? -16 + fillH : 22;

    ctx.beginPath();
    ctx.moveTo(-14, liqTopY);
    ctx.lineTo(14, liqTopY);
    ctx.lineTo(14, liqBotY);
    ctx.lineTo(-14, liqBotY);
    ctx.closePath();
    ctx.fillStyle = liquidColor;
    ctx.fill();

    // Froth head band in the drink's own foam colour
    if (!isPouringTilted) {
      ctx.fillStyle = foamColor;
      ctx.beginPath();
      ctx.moveTo(-14, liqTopY);
      ctx.lineTo(14, liqTopY);
      ctx.lineTo(14, liqTopY + 4.2);
      ctx.lineTo(-14, liqTopY + 4.2);
      ctx.closePath();
      ctx.fill();
    }

    // Translucent ice cubes tumbling inside shaker
    ctx.fillStyle = 'rgba(232, 248, 255, 0.72)';
    ctx.strokeStyle = 'rgba(59, 40, 32, 0.35)';
    ctx.lineWidth = 1.2;
    const iceBaseY = isPouringTilted ? -10 : liqTopY + 7;
    for (let i = 0; i < 2; i += 1) {
      const ix = i === 0 ? -4.5 : 3.5;
      const iy = iceBaseY + i * 4;
      ctx.save();
      ctx.translate(ix, iy);
      ctx.rotate(i === 0 ? -0.25 : 0.3);
      roundedRectPath(ctx, -3, -3, 6, 6, 1.5);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
  }

  // Glossy vertical polycarbonate reflection streak
  ctx.fillStyle = 'rgba(255, 255, 255, 0.58)';
  ctx.fillRect(-8.8, -14, 3.2, 33);
  ctx.restore();

  // Crisp outer body outline
  buildBodyPath();
  ctx.lineWidth = 2.4;
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
  ctx.stroke();

  // 3. Authentic printed ml graduation scale ticks on right side of shaker wall
  ctx.strokeStyle = 'rgba(59, 40, 32, 0.58)';
  ctx.lineWidth = 1.25;
  for (let i = 0; i < 4; i += 1) {
    const ty = -9 + i * 6.5;
    const tickW = i % 2 === 0 ? 5.2 : 3.2;
    ctx.beginPath();
    ctx.moveTo(9.4 - i * 0.55, ty);
    ctx.lineTo(9.4 - i * 0.55 - tickW, ty);
    ctx.stroke();
  }

  drawShakerFrostAndMist(ctx, isShaking, isLidOff, elapsedSec);

  if (isLidOff) {
    ctx.restore();
    return;
  }

  // 4. Stepped domed strainer shoulder lid (classic Cobbler / boba shaker collar)
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
  ctx.lineWidth = 2.3;
  const lidGrad = ctx.createLinearGradient(-13, -23, 13, -23);
  lidGrad.addColorStop(0, '#CBD4DD');
  lidGrad.addColorStop(0.4, '#F7F9FB');
  lidGrad.addColorStop(1, '#B8C3CE');

  // Rim snap ring
  roundedRectPath(ctx, -13.5, -18.5, 27, 4.2, 2);
  ctx.fillStyle = lidGrad;
  ctx.fill();
  ctx.stroke();

  // Domed strainer shoulder tapering to pouring spout
  ctx.beginPath();
  ctx.moveTo(-11.5, -18.5);
  ctx.quadraticCurveTo(-10.5, -24.5, -5.5, -25.5);
  ctx.lineTo(5.5, -25.5);
  ctx.quadraticCurveTo(10.5, -24.5, 11.5, -18.5);
  ctx.closePath();
  ctx.fillStyle = lidGrad;
  ctx.fill();
  ctx.stroke();

  // 5. Top jigger cap (closed during shaking/lifting, removed when pouring to expose strainer spout)
  if (isCapClosed) {
    roundedRectPath(ctx, -6.2, -31.5, 12.4, 6.8, 2.8);
    ctx.fillStyle = '#E4E9EE';
    ctx.fill();
    ctx.stroke();
    // Specular highlight on cap
    ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
    ctx.fillRect(-3.6, -30, 2.2, 4);
  } else {
    // Open strainer pouring spout centered at (0, -25.5)
    roundedRectPath(ctx, -5.2, -27.2, 10.4, 3.2, 1.5);
    ctx.fillStyle = clampedFill > 0.03 ? liquidColor : '#D4DCE3';
    ctx.fill();
    ctx.stroke();
  }

  ctx.restore();
}

/**
 * Config-driven fruit (FRUIT_ART) centred on the origin, about 12px across; callers translate / scale.
 * Same chibi language as the hand-drawn fruits: pastel fills, #3B2820 outline.
 */
export function drawFruitArtShape(ctx: CanvasRenderingContext2D, art: FruitArtSpec): void {
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
  ctx.lineJoin = 'round';
  switch (art.shape) {
    case 'slice': {
      ctx.beginPath();
      ctx.arc(0, 2, 12, Math.PI, 0, false);
      ctx.closePath();
      ctx.fillStyle = art.skin;
      ctx.fill();
      ctx.lineWidth = 2.3;
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 2, 9.2, Math.PI, 0, false);
      ctx.closePath();
      ctx.fillStyle = art.flesh;
      ctx.fill();
      if (art.seed) {
        ctx.fillStyle = art.seed;
        for (let i = 0; i < 3; i += 1) {
          const [sx, sy] = FRUIT_ART_SEEDS[i];
          ctx.beginPath();
          ctx.arc(sx * 7.5, 2 + sy * 6.5, 0.95, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      break;
    }
    case 'wheel': {
      ctx.beginPath();
      ctx.arc(0, 0, 10, 0, Math.PI * 2);
      ctx.fillStyle = art.skin;
      ctx.fill();
      ctx.lineWidth = 2.2;
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, 7.2, 0, Math.PI * 2);
      ctx.fillStyle = art.flesh;
      ctx.fill();
      if (art.seed) {
        ctx.fillStyle = art.seed;
        for (const [sx, sy] of FRUIT_ART_SEEDS) {
          ctx.beginPath();
          ctx.ellipse(sx * 6, sy * 6, 1.2, 0.8, sx, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      break;
    }
    case 'leaf': {
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(-3, 1, 8.6, 4.4, -0.55, 0, Math.PI * 2);
      ctx.fillStyle = art.skin;
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(4, -3, 7, 3.8, 0.6, 0, Math.PI * 2);
      ctx.fillStyle = art.flesh;
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255, 253, 249, 0.85)';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(-9, 5);
      ctx.lineTo(3, -2.5);
      ctx.stroke();
      break;
    }
    case 'cluster': {
      ctx.lineWidth = 1.5;
      const beads: readonly (readonly [number, number])[] = [
        [0, 6], [-3.6, 2.5], [3.6, 2.5], [-2.2, -1.5], [2.2, -1.5], [0, -4.6],
      ];
      for (let i = 0; i < beads.length; i += 1) {
        ctx.beginPath();
        ctx.arc(beads[i][0], beads[i][1], 3.3, 0, Math.PI * 2);
        ctx.fillStyle = i % 2 === 0 ? art.skin : art.flesh;
        ctx.fill();
        ctx.stroke();
      }
      ctx.strokeStyle = '#7FB86B';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(0, -7.5);
      ctx.lineTo(1.5, -11);
      ctx.stroke();
      break;
    }
  }
}

/**
 * Draws a distinct chibi fruit piece matching the fridge & cup garnish styles.
 * Reused across fridge grab, juicer feed/chamber, and rim garnish placement.
 */
export function drawChibiFruitPiece(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  scale: number,
  fruitType: FruitGarnishType = 'orange',
  accentColor?: string,
  rotationRad = 0
): void {
  ctx.save();
  ctx.translate(cx, cy);
  if (rotationRad !== 0) {
    ctx.rotate(rotationRad);
  }
  if (scale !== 1) {
    ctx.scale(scale, scale);
  }
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;

  // Fruits without a hand-drawn sprite come from the FRUIT_ART config
  const fruitArt = getFruitArt(fruitType);
  if (fruitArt) {
    drawFruitArtShape(ctx, fruitArt);
    ctx.restore();
    return;
  }

  switch (fruitType) {
    case 'berry': {
      ctx.beginPath();
      ctx.moveTo(0, 10.5);
      ctx.bezierCurveTo(-10, 8, -11, -3, -5.5, -7);
      ctx.quadraticCurveTo(0, -8.5, 5.5, -7);
      ctx.bezierCurveTo(11, -3, 10, 8, 0, 10.5);
      ctx.closePath();
      ctx.fillStyle = accentColor ?? '#F25C78';
      ctx.fill();
      ctx.lineWidth = 2.2;
      ctx.stroke();

      // Green leaf calyx
      ctx.beginPath();
      ctx.ellipse(-3.5, -7.8, 4.2, 2.2, -0.35, 0, Math.PI * 2);
      ctx.ellipse(3.5, -7.8, 4.2, 2.2, 0.35, 0, Math.PI * 2);
      ctx.fillStyle = '#7FB86B';
      ctx.fill();
      ctx.lineWidth = 1.6;
      ctx.stroke();

      // Tiny strawberry seeds
      ctx.fillStyle = '#FFF4D6';
      ctx.beginPath();
      ctx.arc(-3.2, -0.5, 1.0, 0, Math.PI * 2);
      ctx.arc(3.0, -0.5, 1.0, 0, Math.PI * 2);
      ctx.arc(0, 4.0, 1.0, 0, Math.PI * 2);
      ctx.fill();
      break;
    }

    case 'watermelon': {
      ctx.beginPath();
      ctx.moveTo(-11.5, 6);
      ctx.lineTo(11.5, 6);
      ctx.lineTo(0, -10.5);
      ctx.closePath();
      ctx.fillStyle = '#FF5C6C';
      ctx.fill();
      ctx.lineWidth = 2.2;
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(-11.5, 6);
      ctx.lineTo(11.5, 6);
      ctx.lineWidth = 3.6;
      ctx.strokeStyle = '#4E9A46';
      ctx.stroke();

      ctx.fillStyle = DRINK_BAR_PALETTE.OUTLINE;
      ctx.beginPath();
      ctx.arc(-2.5, 1.5, 1.0, 0, Math.PI * 2);
      ctx.arc(2.5, 1.5, 1.0, 0, Math.PI * 2);
      ctx.arc(0, -2.5, 0.9, 0, Math.PI * 2);
      ctx.fill();
      break;
    }

    case 'avocado': {
      ctx.beginPath();
      ctx.ellipse(0, 1, 8.6, 10.6, 0, 0, Math.PI * 2);
      ctx.fillStyle = '#679938';
      ctx.fill();
      ctx.lineWidth = 2.2;
      ctx.stroke();

      ctx.beginPath();
      ctx.ellipse(0, 1, 6.2, 8.0, 0, 0, Math.PI * 2);
      ctx.fillStyle = '#C7E896';
      ctx.fill();

      ctx.beginPath();
      ctx.arc(0, 3.2, 3.4, 0, Math.PI * 2);
      ctx.fillStyle = '#7A4B2E';
      ctx.fill();
      ctx.lineWidth = 1.5;
      ctx.stroke();
      break;
    }

    case 'mango': {
      ctx.beginPath();
      ctx.ellipse(0, 0.5, 10.5, 7.6, -0.25, 0, Math.PI * 2);
      ctx.fillStyle = '#FFB838';
      ctx.fill();
      ctx.lineWidth = 2.2;
      ctx.stroke();

      ctx.beginPath();
      ctx.ellipse(-1.5, -1, 6.2, 3.8, -0.25, 0, Math.PI * 2);
      ctx.fillStyle = '#FFD96B';
      ctx.fill();

      ctx.beginPath();
      ctx.ellipse(7.5, -6.5, 4.2, 2.2, 0.5, 0, Math.PI * 2);
      ctx.fillStyle = '#7FB86B';
      ctx.fill();
      ctx.lineWidth = 1.5;
      ctx.stroke();
      break;
    }

    case 'passion': {
      ctx.beginPath();
      ctx.arc(0, 0, 10.2, 0, Math.PI * 2);
      ctx.fillStyle = '#6B385C';
      ctx.fill();
      ctx.lineWidth = 2.2;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(0, 0, 7.2, 0, Math.PI * 2);
      ctx.fillStyle = '#F7C948';
      ctx.fill();

      ctx.fillStyle = DRINK_BAR_PALETTE.OUTLINE;
      ctx.beginPath();
      ctx.arc(-2.5, -1.8, 1.0, 0, Math.PI * 2);
      ctx.arc(2.2, -1.0, 1.0, 0, Math.PI * 2);
      ctx.arc(0, 2.5, 1.0, 0, Math.PI * 2);
      ctx.fill();
      break;
    }

    case 'blueberry': {
      ctx.beginPath();
      ctx.arc(-3.5, 1.5, 5.4, 0, Math.PI * 2);
      ctx.fillStyle = '#5042A8';
      ctx.fill();
      ctx.lineWidth = 2.0;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(4.0, 0.5, 5.2, 0, Math.PI * 2);
      ctx.fillStyle = '#6E8CE8';
      ctx.fill();
      ctx.stroke();

      ctx.beginPath();
      ctx.ellipse(3.5, -6.5, 4.0, 2.1, 0.5, 0, Math.PI * 2);
      ctx.fillStyle = '#7FB86B';
      ctx.fill();
      ctx.lineWidth = 1.5;
      ctx.stroke();
      break;
    }

    case 'leaf': {
      ctx.beginPath();
      ctx.ellipse(0, 0, 9.0, 4.8, -0.35, 0, Math.PI * 2);
      ctx.fillStyle = '#7FB86B';
      ctx.fill();
      ctx.lineWidth = 2.0;
      ctx.stroke();
      break;
    }

    case 'lychee': {
      ctx.beginPath();
      ctx.arc(0, 0.5, 9.2, 0, Math.PI * 2);
      ctx.fillStyle = '#FFFDF9';
      ctx.fill();
      ctx.lineWidth = 2.1;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(-2.0, -1.2, 4.2, 0, Math.PI * 2);
      ctx.fillStyle = '#FDE4EC';
      ctx.fill();

      ctx.beginPath();
      ctx.ellipse(5.5, -7.2, 3.8, 1.9, 0.45, 0, Math.PI * 2);
      ctx.fillStyle = '#7FB86B';
      ctx.fill();
      ctx.lineWidth = 1.5;
      ctx.stroke();
      break;
    }

    case 'guava': {
      ctx.beginPath();
      ctx.arc(0, 0.5, 9.8, 0, Math.PI * 2);
      ctx.fillStyle = '#7FB86B';
      ctx.fill();
      ctx.lineWidth = 2.1;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(0, 0.5, 7.0, 0, Math.PI * 2);
      ctx.fillStyle = '#F9A8B8';
      ctx.fill();

      ctx.fillStyle = '#FFF3D6';
      ctx.beginPath();
      ctx.arc(-2.2, -1.0, 0.9, 0, Math.PI * 2);
      ctx.arc(2.0, -0.8, 0.9, 0, Math.PI * 2);
      ctx.arc(0, 2.2, 0.9, 0, Math.PI * 2);
      ctx.fill();
      break;
    }

    default: {
      const isPeach = fruitType === 'peach';
      const isLime = fruitType === 'lime';
      let rindColor = '#FF7A1A';
      let fleshColor = '#FFA633';
      if (isPeach) {
        rindColor = '#F26D30';
        fleshColor = '#FFC27A';
      } else if (isLime) {
        rindColor = '#7FB86B';
        fleshColor = '#A7D397';
      }

      ctx.beginPath();
      ctx.arc(0, 2, 13, Math.PI, 0, false);
      ctx.closePath();
      ctx.fillStyle = rindColor;
      ctx.fill();
      ctx.lineWidth = 2.4;
      ctx.stroke();

      if (!isPeach) {
        ctx.beginPath();
        ctx.arc(0, 2, 10.4, Math.PI, 0, false);
        ctx.closePath();
        ctx.fillStyle = '#FFF8EE';
        ctx.fill();
      }

      ctx.beginPath();
      ctx.arc(0, 2, isPeach ? 9.8 : 9.0, Math.PI, 0, false);
      ctx.closePath();
      ctx.fillStyle = fleshColor;
      ctx.fill();

      if (!isPeach) {
        ctx.strokeStyle = '#FFF8EE';
        ctx.lineWidth = 1.3;
        for (let a = Math.PI * 0.2; a < Math.PI * 0.9; a += Math.PI * 0.22) {
          ctx.beginPath();
          ctx.moveTo(0, 2);
          ctx.lineTo(Math.cos(Math.PI - a) * 9.0, 2 - Math.sin(Math.PI - a) * 9.0);
          ctx.stroke();
        }
      }

      ctx.beginPath();
      ctx.ellipse(8.0, -10.5, 4.4, 2.3, 0.55, 0, Math.PI * 2);
      ctx.fillStyle = '#7FB86B';
      ctx.fill();
      ctx.lineWidth = 1.6;
      ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
      ctx.stroke();
      break;
    }
  }

  ctx.restore();
}
