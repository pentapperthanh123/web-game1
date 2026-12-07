import { HOUSE_PICK_BADGE } from '@shared/quickOrder';
import { getFruitArt } from '@shared/fruitArt';
import { CUP_FX, DRINK_BAR_PALETTE, GAMEPLAY_LIMITS, POUR_FX } from '@shared/config';
import { getMessages } from '@shared/i18n';
import { FLAVOR_SHOT_MAP } from '@shared/flavors';
import { getRecipeCreamSpec } from '@shared/ingredients';
import { isMishapHolding } from '@shared/mishaps';
import { resolveCupBottomToppings, resolveCupPearls, resolveCupSinkingJellies, TOPPING_SWATCH } from '@shared/toppings';
import {
  drinkUsesShaker,
  formatBrewStepBadge,
  isHotDrinkOrder,
  RECIPE_BREW_PHASES,
  RECIPE_MAP,
  resolveShakerMachineStartProgress,
} from '@shared/recipes';
import type { ActiveDrink, FruitGarnishType, IceLevel, Language, RecipeId, ToppingId } from '@shared/types';
import type {
  DrinkRecipe,
  JuiceFloatingBitsKind,
  JuiceRimStyle,
  JuiceTopGarnishKind,
  JuiceWallSliceKind,
} from '@shared/recipes';
import {
  BROWN_SUGAR_COAT_END_PROGRESS,
  BROWN_SUGAR_COAT_START_PROGRESS,
  resolvePearlScoopWindow,
  clamp01,
  computeLiquidFillSnapshot,
  type LiquidFillSnapshot,
  type PourPhysicsState,
  type ScoopMotionState,
  CUP1_CX,
  CUP2_CX,
  CUP_BOTTOM_HALF_W,
  CUP_BOTTOM_Y,
  CUP_CORNER_R,
  CUP_DROP_ANCHORS,
  CUP_HEIGHT,
  CREAM_APPLY_START_PROGRESS,
  TOP_TOPPING_LAND_PROGRESS,
  TOP_TOPPING_SCOOP_END_PROGRESS,
  TOP_TOPPING_SCOOP_START_PROGRESS,
  CUP_PICKUP_END_PROGRESS,
  CUP_TOP_HALF_W,
  CUP_TOP_Y,
  buildCupInnerDropClipPath,
  drawRisingSteamWisps,
  fillScoopMotionOut,
  resolveActiveCupPourPhysics,
  resolveCreamApplyEndProgress,
  resolveCreamGrowRatio,
  resolveOverCupReleaseAnchor,
  resolveScoopBatchDropT,
  resolveShakerToolPrepEnd,
  resolveStirBlend,
  SCOOP_TIMING,
  LID_PICKUP_END_PROGRESS,
  LID_SNAP_END_PROGRESS,
  LID_SNAP_MOMENT_PROGRESS,
  STRAW_HANDOFF_FRACTION,
  STRAW_INSERT_END_PROGRESS,
  STRAW_INSERT_START_PROGRESS,
  drawFruitArtShape,
} from './brewEffects';
import { roundedRectPath } from './drawBarScene';
import { drawNoelCandyCaneStraw, drawNoelCoaster, drawNoelToppingCream } from './cupNoelDecor';
import { buildStrawBodyPath, strokeStrawOutline } from './strawPath';
import type { ThemeCupDecorVariant } from '@shared/themes';
import {
  drawCupCondensation,
  drawGlassSheen,
  drawLiquidDepthAndSurface,
  drawRimLight,
  fillRadialUnitGradientCircle,
  fillRadialUnitGradientEllipse,
  fillVerticalColorFade,
  fillVerticalUnitGradient,
  getCupSeed,
} from './cupGlassFx';
import { drawEnhancedFizzBubbles, drawMilkSwirlClouds } from './pourFx';
import { drawUnderCupNamePill } from './cupNameSticker';
import {
  drawCupAndLidShineSweep,
  drawRecipeShowcaseAura,
  drawShowcaseSparkles,
  resolveLidPopOffsetY,
  resolveShowcaseRockRad,
  resolveStrawSpringOffsetY,
} from './cupFinaleFx';

export { CUP1_CX, CUP2_CX, CUP_TOP_Y, CUP_BOTTOM_Y };

export const SHOWCASE_HANDOFF_MS = 680;
const SHOWCASE_TRANSFER_MS = 180;
const SHOWCASE_SLIDE_Y_PX = 28;
const SHOWCASE_SCALE_BONUS = 0.06;
const FRUIT_GARNISH_LAND_PROGRESS = 79.5;
const FRIDGE_GARNISH_LAND_PROGRESS = 81;
const CUP_DROP_CLIP_CEILING_PX = 38;
const ICE_BATCH_THRESHOLD = 4;

const reusableCupPourPhysics: PourPhysicsState = {
  tiltFactor: 0,
  streamHeadT: 0,
  streamTailT: 0,
  fillRatio: 0,
  isStreamHittingSurface: false,
};

const reusableCupScoopMotion: ScoopMotionState = {
  batchIndex: 0,
  batchCount: 1,
  stepProgress: 0,
  cycleT: 0,
  carryT: 0,
  tipFactor: 0,
  isLoaded: false,
};

export function computeShowcaseSlideFactor(drink: ActiveDrink | null): number {
  if (!drink || drink.phase !== 'SHOWCASE') {
    return 0;
  }
  const elapsedMs = Math.max(0, GAMEPLAY_LIMITS.SHOWCASE_DURATION_MS - drink.showcaseRemainingMs);
  const linearT = clamp01(elapsedMs / SHOWCASE_HANDOFF_MS);
  // Smooth ease-out cubic slide toward the front edge of the counter
  return 1 - Math.pow(1 - linearT, 3);
}

function computeShowcaseTransferRatio(drink: ActiveDrink | null): number {
  if (!drink || drink.phase !== 'SHOWCASE') {
    return 0;
  }
  const elapsedMs = Math.max(0, GAMEPLAY_LIMITS.SHOWCASE_DURATION_MS - drink.showcaseRemainingMs);
  if (elapsedMs <= SHOWCASE_HANDOFF_MS) return 0;
  return clamp01((elapsedMs - SHOWCASE_HANDOFF_MS) / SHOWCASE_TRANSFER_MS);
}

function buildCupInteriorPath(ctx: CanvasRenderingContext2D, cupCx: number): void {
  const tl = cupCx - CUP_TOP_HALF_W;
  const tr = cupCx + CUP_TOP_HALF_W;
  const bl = cupCx - CUP_BOTTOM_HALF_W;
  const br = cupCx + CUP_BOTTOM_HALF_W;

  ctx.beginPath();
  ctx.moveTo(tl, CUP_TOP_Y);
  ctx.lineTo(tr, CUP_TOP_Y);
  ctx.lineTo(br + 2, CUP_BOTTOM_Y - CUP_CORNER_R);
  ctx.quadraticCurveTo(br, CUP_BOTTOM_Y, br - CUP_CORNER_R, CUP_BOTTOM_Y);
  ctx.lineTo(bl + CUP_CORNER_R, CUP_BOTTOM_Y);
  ctx.quadraticCurveTo(bl, CUP_BOTTOM_Y, bl - 2, CUP_BOTTOM_Y - CUP_CORNER_R);
  ctx.closePath();
}

export function drawBarDrinkCups(
  ctx: CanvasRenderingContext2D,
  activeSlots: readonly [ActiveDrink | null, ActiveDrink | null],
  language: Language,
  elapsedSec: number,
  isDancing = false,
  cupDecor: ThemeCupDecorVariant = 'none'
): void {
  // Single primary central barista station at CUP1_CX (360)
  drawDrinkCupAtStation(ctx, CUP1_CX, activeSlots[0], language, elapsedSec, isDancing, false, cupDecor);
}

export function drawFinishedDrinkProduct(
  ctx: CanvasRenderingContext2D,
  recipeId: RecipeId,
  canvasWidth: number,
  canvasHeight: number
): void {
  const finishedSample: ActiveDrink = {
    orderId: `catalog_${recipeId}`,
    user: { id: 'catalog', nickname: 'Menu' },
    recipeId,
    toppings: [],
    sugarLevel: 'NORMAL',
    iceLevel: 'NORMAL',
    isVip: false,
    isSignature: false,
    isGlowUpgraded: false,
    createdAt: 0,
    progress: 100,
    phase: 'SHOWCASE',
    showcaseRemainingMs: GAMEPLAY_LIMITS.SHOWCASE_DURATION_MS,
    lastUpdatedAt: 0,
  };

  // Frame cup cleanly centered inside thumbnail canvas with generous room for dome lid & fruit garnish
  const scale = Math.min(canvasWidth / 90, canvasHeight / 124);
  const cupVisualCenterY = (CUP_TOP_Y - 22 + CUP_BOTTOM_Y + 8) * 0.5;

  ctx.clearRect(0, 0, canvasWidth, canvasHeight);
  ctx.save();
  ctx.translate(canvasWidth * 0.5, canvasHeight * 0.5);
  ctx.scale(scale, scale);
  ctx.translate(-CUP1_CX, -cupVisualCenterY);
  drawDrinkCupAtStation(ctx, CUP1_CX, finishedSample, 'VI', 1.25, false, true);
  ctx.restore();
}

function drawDrinkCupAtStation(
  ctx: CanvasRenderingContext2D,
  cupCx: number,
  drink: ActiveDrink | null,
  language: Language,
  elapsedSec: number,
  isDancing: boolean,
  hideProgressPill = false,
  cupDecor: ThemeCupDecorVariant = 'none'
): void {
  const isNoelDecor = cupDecor === 'noel';
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // 1. Stationary coaster & soft drop shadow anchored on counter (never squashes or doubles during P5 bounce!)
  ctx.beginPath();
  ctx.ellipse(cupCx, CUP_BOTTOM_Y + 3.5, 30, 6.5, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(59, 40, 32, 0.16)';
  ctx.fill();

  // Active glowing coaster halo when order is running on this station
  if (drink && drink.phase === 'BREWING') {
    const pulse = 0.88 + Math.sin(elapsedSec * 4.5) * 0.12;
    const glowR = 29 * pulse;
    fillRadialUnitGradientEllipse(
      ctx,
      drink.isSignature ? 'COASTER_GLOW_GOLD' : 'COASTER_GLOW',
      cupCx,
      CUP_BOTTOM_Y + 1,
      glowR + 8,
      glowR + 6,
      (glowR + 6) * 0.22
    );

    // Soft glowing outer ring
    ctx.beginPath();
    ctx.ellipse(cupCx, CUP_BOTTOM_Y + 1, 28, 6.2, 0, 0, Math.PI * 2);
    ctx.lineWidth = 1.6;
    ctx.strokeStyle = drink.isSignature ? 'rgba(247, 201, 91, 0.85)' : 'rgba(255, 242, 190, 0.9)';
    ctx.stroke();
  }

  if (isNoelDecor) {
    drawNoelCoaster(ctx, cupCx, CUP_BOTTOM_Y + 1);
  } else {
    ctx.beginPath();
    ctx.ellipse(cupCx, CUP_BOTTOM_Y + 1, 26, 5.8, 0, 0, Math.PI * 2);
    ctx.fillStyle = drink?.isSignature ? '#F7C95B' : '#E8B584';
    ctx.fill();
    ctx.lineWidth = 2.4;
    ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
    ctx.stroke();
  }

  if (!drink) {
    ctx.restore();
    return;
  }

  // Smooth forward handover slide (0..680ms) then quick transfer into customer's hand (680..860ms)
  const transferT = computeShowcaseTransferRatio(drink);
  if (!hideProgressPill && transferT >= 1) {
    ctx.restore();
    return;
  }

  const slideFactor = computeShowcaseSlideFactor(drink);
  const slideDx = 16 * transferT;
  const slideDy = SHOWCASE_SLIDE_Y_PX * slideFactor + 14 * transferT;
  let scaleX = 1 + SHOWCASE_SCALE_BONUS * slideFactor - 0.16 * transferT;
  let scaleY = 1 + SHOWCASE_SCALE_BONUS * slideFactor - 0.16 * transferT;

  if (
    drink.phase === 'BREWING' &&
    drink.progress >= LID_SNAP_MOMENT_PROGRESS &&
    drink.progress < LID_SNAP_END_PROGRESS + 1.2
  ) {
    const bounceT = clamp01(
      (drink.progress - LID_SNAP_MOMENT_PROGRESS) /
        (LID_SNAP_END_PROGRESS + 1.2 - LID_SNAP_MOMENT_PROGRESS)
    );
    // Damped elastic squash -> spring rebound anchored cleanly at cup base (zero coaster stretch!)
    const dampedWave = Math.sin(bounceT * Math.PI * 1.5) * (1 - bounceT);
    scaleX += dampedWave * 0.068;
    scaleY -= dampedWave * 0.078;
  }

  const rockRad = resolveShowcaseRockRad(drink.phase === 'SHOWCASE', hideProgressPill, elapsedSec);

  ctx.save();
  if (!hideProgressPill && transferT > 0) {
    ctx.globalAlpha = 1 - transferT;
  }
  if (slideFactor > 0 || scaleX !== 1 || scaleY !== 1 || rockRad !== 0) {
    ctx.translate(cupCx + slideDx, CUP_BOTTOM_Y + slideDy);
    if (rockRad !== 0) {
      ctx.rotate(rockRad);
    }
    ctx.scale(scaleX, scaleY);
    ctx.translate(-cupCx, -CUP_BOTTOM_Y);
  }

  // Sub-step 0..CUP_PICKUP_END_PROGRESS: Cup is being carried from Cup Stack onto center coaster by barista
  if (drink.phase === 'BREWING' && drink.progress < CUP_PICKUP_END_PROGRESS) {
    ctx.restore();
    drawUnderCupLabels(ctx, cupCx, drink, language);
    ctx.restore();
    return;
  }

  const recipe = RECIPE_MAP[drink.recipeId];
  const progress = Math.max(0, Math.min(100, drink.progress));
  const hasSparkle = drink.isSignature || drink.isGlowUpgraded;

  // 2. Signature / gift-glow aura behind cup (finished cups no longer get a halo of their own)
  if (hasSparkle) {
    drawSparkleAura(ctx, cupCx, elapsedSec, drink.isSignature);
  }

  // 3. Glass backdrop tint & open cup back rim (so dropping ice/toppings/streams pass inside cup mouth!)
  buildCupInteriorPath(ctx, cupCx);
  ctx.fillStyle = 'rgba(255, 253, 249, 0.48)';
  ctx.fill();
  if (progress < LID_PICKUP_END_PROGRESS) {
    drawOpenCupBackRim(ctx, cupCx);
  }

  // 4. Liquid layers clipped strictly inside interior glass silhouette
  const pourPhase = RECIPE_BREW_PHASES[drink.recipeId].find((p) => p.action === 'pour_mix');
  const pourPhysics = resolveActiveCupPourPhysics(drink.recipeId, progress, reusableCupPourPhysics);
  const isPourHittingDrink = drink.phase === 'BREWING' && pourPhysics.isStreamHittingSurface;
  const iceSwayPx = isPourHittingDrink ? CUP_FX.ICE_SWAY_PX : 0;

  ctx.save();
  buildCupInteriorPath(ctx, cupCx);
  ctx.clip();

  const liquidSurfaceY = drawLiquidLayersByRecipe(
    ctx,
    cupCx,
    drink.recipeId,
    progress,
    elapsedSec,
    isPourHittingDrink
  );

  // Milk-swirl clouds when pouring second liquid into two-color drinks (tea+milk, coffee+milk, matcha latte)
  const swirlCloudColor = recipe.layers.topColor ?? recipe.secondaryColor ?? null;
  if (
    swirlCloudColor &&
    pourPhase &&
    (recipe.recipeType === 'milktea_boba' || recipe.recipeType === 'coffee' || recipe.recipeType === 'matcha')
  ) {
    drawMilkSwirlClouds(
      ctx,
      cupCx,
      drink.orderId,
      liquidSurfaceY,
      swirlCloudColor,
      pourPhase.minProgress,
      progress,
      elapsedSec
    );
  }

  // Flavour mix ("matcha dâu"): fruit purée settled at the bottom of the drink
  if (drink.flavorShot) {
    drawFlavorPureeLayer(ctx, cupCx, liquidSurfaceY, FLAVOR_SHOT_MAP[drink.flavorShot].pureeColor, elapsedSec);
  }

  // Depth shading, fresh juice wall slices/pulp/foam, and lit surface (all clipped cleanly inside glass walls)
  drawLiquidDepthAndSurface(ctx, cupCx, liquidSurfaceY);
  if (recipe.decorStyle) {
    drawJuiceInsideDecor(ctx, cupCx, liquidSurfaceY, recipe.decorStyle, progress, elapsedSec);
  }
  ctx.restore();

  // 5. Dropping & interior contents (ice, sinking pearls/jellies, sugar coat, foam):
  // visible above rim while falling from scoopAnchor, and tightly clipped inside cup walls below CUP_TOP_Y
  ctx.save();
  buildCupInnerDropClipPath(ctx, cupCx, CUP_TOP_Y - CUP_DROP_CLIP_CEILING_PX, 1.5);
  ctx.clip();

  const isShakerOrder = drinkUsesShaker(drink);
  const [basePearlStart, basePearlEnd] = resolvePearlScoopWindow(drink.recipeId);
  const hasBuiltInBoba = Boolean(recipe.hasBoba) && !drink.noBuiltInPearls;
  const isToppingForgotten = drink.mishap?.kind === 'forgot_topping' && isMishapHolding(drink);
  const effectiveToppings = isToppingForgotten ? [] : drink.toppings;
  const cupPearls = resolveCupPearls(hasBuiltInBoba, effectiveToppings);
  const cupJellies = resolveCupSinkingJellies(effectiveToppings);
  const allOrderedBottomToppings = resolveCupBottomToppings(hasBuiltInBoba, drink.toppings);
  const activeBottomToppings = [...cupPearls, ...cupJellies];
  const reserveBottomForToppings = allOrderedBottomToppings.length > 0;
  const hasLiquidYet = liquidSurfaceY < CUP_BOTTOM_Y - 2.5;

  // Keep ice cubes dropping from scoopAnchor & floating buoyantly with liquidSurfaceY
  drawIceDropAndFloatingCubes(
    ctx,
    cupCx,
    drink.orderId,
    drink.recipeId,
    drink.iceLevel,
    progress,
    liquidSurfaceY,
    reserveBottomForToppings,
    elapsedSec,
    iceSwayPx,
    isShakerOrder
  );

  // Sinking bottom toppings (black/white/golden pearls & pudding/coffee jellies)
  if (activeBottomToppings.length > 0) {
    drawBottomSinkingToppings(
      ctx,
      cupCx,
      drink.recipeId,
      progress,
      basePearlStart,
      basePearlEnd,
      liquidSurfaceY,
      elapsedSec,
      hasLiquidYet,
      cupPearls,
      cupJellies,
      isPourHittingDrink,
      isShakerOrder,
      drink.iceLevel !== 'NONE',
      drink.phase === 'SHOWCASE'
    );
  }

  // Brown-sugar coat sits on the cup wall, so it reads in front of the milk and pearls
  if (recipe.hasTigerStripe) {
    drawBrownSugarWallCoat(
      ctx,
      cupCx,
      clamp01((progress - BROWN_SUGAR_COAT_START_PROGRESS) / (BROWN_SUGAR_COAT_END_PROGRESS - BROWN_SUGAR_COAT_START_PROGRESS))
    );
  }

  // Fridge creams (scoop / pour / swirl) land only after the barista brings the container back (>= 75%);
  // other foams (matcha) and the gifted Cream Swirl topping keep the classic 78% start.
  const creamSpec = getRecipeCreamSpec(recipe.id);
  const creamStartProgress = creamSpec ? CREAM_APPLY_START_PROGRESS : 78;
  const creamEndProgress = creamSpec ? resolveCreamApplyEndProgress(recipe.id) : 84;
  const creamSpan = Math.max(4, creamEndProgress - creamStartProgress);
  const usePlushCream = creamSpec?.style === 'swirl';
  const creamGrow = creamSpec
    ? resolveCreamGrowRatio(recipe.id, progress)
    : clamp01((progress - creamStartProgress) / creamSpan);

  if (!usePlushCream && progress >= creamStartProgress) {
    const foamGrow = creamGrow;
    if (creamSpec?.style === 'scoop') {
      if (foamGrow > 0) drawSaltedCoffeeCreamCap(ctx, cupCx, liquidSurfaceY, foamGrow);
    } else if (recipe.hasCreamCap) {
      drawInnerFoamLayer(
        ctx,
        cupCx,
        liquidSurfaceY,
        recipe.layers.foamColor ?? recipe.secondaryColor,
        foamGrow
      );
    } else if (recipe.recipeType === 'matcha') {
      drawInnerFoamLayer(
        ctx,
        cupCx,
        liquidSurfaceY,
        recipe.layers.foamColor ?? recipe.secondaryColor,
        foamGrow
      );
      drawMatchaDustingOnFoam(ctx, cupCx, liquidSurfaceY - 3, foamGrow);
    }
  }

  // Floating white lychee pulp pieces land only after the barista finishes fetching & decorates the poured cup
  const garnishLandProgress =
    recipe.id === 'strawberry_milk_tea' || recipe.id === 'lychee_tea'
      ? FRIDGE_GARNISH_LAND_PROGRESS
      : FRUIT_GARNISH_LAND_PROGRESS;
  if (recipe.fruitType === 'lychee' && progress >= garnishLandProgress) {
    const floatBob = Math.sin(elapsedSec * 3.2) * 0.9;
    ctx.save();
    ctx.lineWidth = 1.6;
    ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
    for (const [lx, ly] of [
      [cupCx - 7, liquidSurfaceY + 4 + floatBob],
      [cupCx + 6, liquidSurfaceY + 5 - floatBob],
    ]) {
      ctx.beginPath();
      ctx.arc(lx, ly, 4.6, 0, Math.PI * 2);
      ctx.fillStyle = '#FFFDF9';
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(lx - 1.1, ly - 1.0, 1.8, 0, Math.PI * 2);
      ctx.fillStyle = '#FDE4EC';
      ctx.fill();
    }
    ctx.restore();
  }

  ctx.restore();

  // 6. Plush cream cheese / piped whipped cream rising smoothly to fill dome lid (strictly after main pour!)
  if (usePlushCream && progress >= creamStartProgress) {
    drawCreamSwirl(
      ctx,
      cupCx,
      Math.max(CUP_TOP_Y + 4, liquidSurfaceY + 2),
      recipe.accentColor,
      creamGrow,
      recipe.recipeType === 'milktea_boba'
    );
  }

  // 6b. Floating flan (bánh flan) drops gently from tilted flan cup onto exact liquidSurfaceY (84–87.5%) before the lid.
  const hasTopFlan = drink.toppings.includes('egg_pudding');
  const isNoelTopForgotten = drink.mishap?.kind === 'forgot_topping' && isMishapHolding(drink);
  // Noel theme: cups with toppings get a whipped cream cap + festive sprinkles (on the recipe's own cream if any)
  if (isNoelDecor && drink.toppings.length > 0 && progress >= TOP_TOPPING_LAND_PROGRESS && !isNoelTopForgotten) {
    const noelAlpha = drink.phase === 'SHOWCASE' ? 1 : clamp01((progress - TOP_TOPPING_LAND_PROGRESS) / TOP_TOPPING_FADE_PROGRESS);
    const noelCreamLift = usePlushCream
      ? TOP_TOPPING_CREAM_REST_PX * (CREAM_SWIRL_MIN_SCALE + (1 - CREAM_SWIRL_MIN_SCALE) * creamGrow)
      : 0;
    const noelSurfaceY = Math.max(CUP_TOP_Y + 5, liquidSurfaceY + 1) - noelCreamLift;
    drawNoelToppingCream(ctx, cupCx, noelSurfaceY, cupHalfWidthAt(noelSurfaceY), noelAlpha, !usePlushCream);
  }
  if (hasTopFlan && !isNoelTopForgotten && (drink.phase === 'SHOWCASE' || progress >= TOP_TOPPING_SCOOP_START_PROGRESS)) {
    const creamLift = usePlushCream ? TOP_TOPPING_CREAM_REST_PX * (CREAM_SWIRL_MIN_SCALE + (1 - CREAM_SWIRL_MIN_SCALE) * creamGrow) : 0;
    const topBaseY = Math.max(CUP_TOP_Y + 5, liquidSurfaceY + 3) - creamLift;
    drawFloatingTopFlan(ctx, cupCx, topBaseY, progress, drink.phase === 'SHOWCASE', elapsedSec);
  }

  // 7. Fresh fruit garnish (or juice-specific rim & dome-safe top decor)
  if (recipe.decorStyle?.rimStyle && recipe.decorStyle.rimStyle !== 'none' && progress >= 75) {
    drawJuiceRimDecor(ctx, cupCx, recipe.decorStyle.rimStyle);
  }
  const showFruitGarnish = Boolean(recipe.hasFruitGarnish);
  if (showFruitGarnish && progress >= garnishLandProgress) {
    if (recipe.decorStyle?.topGarnish) {
      drawJuiceTopGarnish(ctx, cupCx, recipe.decorStyle.topGarnish);
    } else {
      drawFruitGarnish(ctx, cupCx, recipe.fruitType, recipe.accentColor);
    }
  }

  // 7b. Customer name sticker slapped onto the cup body (under glass reflections)

  // 8. Glass vertical specular reflections + condensation
  drawGlassSheen(ctx, cupCx);
  const isColdCup = !isHotDrinkOrder(drink);
  if (isColdCup) {
    const iceEndProgress = RECIPE_BREW_PHASES[drink.recipeId].find((p) => p.action === 'add_ice')?.maxProgress ?? 56;
    drawCupCondensation(ctx, cupCx, drink.orderId, progress, iceEndProgress, drink.iceLevel !== 'NONE', elapsedSec);
  }

  // 9. Crisp rounded cup outline: OPEN mouth until lid is carried over (>= LID_PICKUP_END_PROGRESS), then dome lid seals!
  buildCupInteriorPath(ctx, cupCx);
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
  ctx.stroke();

  const isHotOrder = isHotDrinkOrder(drink);
  // Warm aromatic steam wisps for hot drinks (stays visible after sealing) or while hot coffee/cacao is in the
  // cup; cà phê sữa gets its ice at the end, so its steam stops when the ice goes in
  const phases = RECIPE_BREW_PHASES[drink.recipeId];
  const steamStart = phases.find((p) => p.action === 'pour_mix')?.minProgress ?? 56;
  const steamEnd = recipe.milkFirstWhisk
    ? (phases.find((p) => p.action === 'add_ice')?.minProgress ?? LID_PICKUP_END_PROGRESS)
    : LID_PICKUP_END_PROGRESS;
  if (
    (isHotOrder && progress >= steamStart) ||
    (recipe.hasSteam && progress >= steamStart && progress < steamEnd)
  ) {
    drawRisingSteamWisps(ctx, cupCx, CUP_TOP_Y - (isHotOrder ? 10 : 2), elapsedSec);
  }

  if (progress >= LID_PICKUP_END_PROGRESS) {
    const lidDrop = clamp01(
      (progress - LID_PICKUP_END_PROGRESS) /
        (LID_SNAP_MOMENT_PROGRESS - LID_PICKUP_END_PROGRESS)
    );
    const easeDrop = lidDrop * lidDrop * (3 - 2 * lidDrop);
    drawDomeSealingLid(ctx, cupCx, easeDrop);
    // Crisp radial snap ring & sparkle burst right as dome lid clicks flush onto rim (93.5..97.5%)
    if (progress >= LID_SNAP_MOMENT_PROGRESS && progress < LID_SNAP_END_PROGRESS + 2) {
      const snapT = clamp01(
        (progress - LID_SNAP_MOMENT_PROGRESS) /
          (LID_SNAP_END_PROGRESS + 2 - LID_SNAP_MOMENT_PROGRESS)
      );
      drawLidSnapGleam(ctx, cupCx, CUP_TOP_Y, snapT);
    }

    // 9b. Clean Takeaway Straw inserted strictly after lid seal & barista carry handoff (avoids double straw)
    if (!isHotOrder && (drink.phase === 'SHOWCASE' || progress >= STRAW_INSERT_START_PROGRESS)) {
      const strawT =
        drink.phase === 'SHOWCASE'
          ? 1
          : clamp01(
              (progress - STRAW_INSERT_START_PROGRESS) /
                (STRAW_INSERT_END_PROGRESS - STRAW_INSERT_START_PROGRESS)
            );
      if (strawT >= STRAW_HANDOFF_FRACTION) {
        const insertT = clamp01(
          (strawT - STRAW_HANDOFF_FRACTION) / (1 - STRAW_HANDOFF_FRACTION)
        );
        if (isNoelDecor) {
          drawNoelCandyCaneStraw(ctx, cupCx, CUP_TOP_Y, resolveStrawSpringOffsetY(insertT));
        } else {
          drawTakeawayStraw(ctx, cupCx, CUP_TOP_Y, insertT, recipe.accentColor);
        }
      }
    }
  } else {
    drawOpenCupFrontRim(ctx, cupCx);
    drawRimLight(ctx, cupCx);
  }

  // 10. Diagonal completion shine sweep across cup + lid (94..100%) and showcase sparkles
  if (progress >= 94) {
    drawCupAndLidShineSweep(ctx, cupCx, clamp01((progress - 94) / 6));
  }
  if (drink.phase === 'SHOWCASE' && !hideProgressPill) {
    drawRecipeShowcaseAura(
      ctx,
      cupCx,
      recipe.recipeType,
      Boolean(drink.isHot),
      Boolean(drink.isSignature),
      elapsedSec
    );
    drawShowcaseSparkles(ctx, cupCx, elapsedSec);
  }

  // Restore cup handover transform so progress pill remains cleanly anchored above waiting guests
  ctx.restore();

  // 11. Labels under the coaster: "done" pill, VIP tag, mishap tag (anchored, not moving with the cup handover)
  if (!hideProgressPill) {
    drawUnderCupLabels(ctx, cupCx, drink, language);
  }

  ctx.restore();
}

function drawOpenCupBackRim(ctx: CanvasRenderingContext2D, cupCx: number): void {
  ctx.save();
  ctx.beginPath();
  ctx.ellipse(cupCx, CUP_TOP_Y, CUP_TOP_HALF_W, 4.2, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255, 253, 249, 0.22)';
  ctx.fill();

  ctx.beginPath();
  ctx.ellipse(cupCx, CUP_TOP_Y, CUP_TOP_HALF_W, 4.2, 0, Math.PI, Math.PI * 2);
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
  ctx.stroke();
  ctx.restore();
}

function drawOpenCupFrontRim(ctx: CanvasRenderingContext2D, cupCx: number): void {
  ctx.save();
  ctx.beginPath();
  ctx.ellipse(cupCx, CUP_TOP_Y, CUP_TOP_HALF_W, 4.2, 0, 0, Math.PI);
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
  ctx.stroke();
  ctx.restore();
}

function drawDomeSealingLid(
  ctx: CanvasRenderingContext2D,
  cupCx: number,
  dropFactor: number
): void {
  const dropOffsetY = resolveLidPopOffsetY(dropFactor);
  ctx.save();
  ctx.translate(0, dropOffsetY);
  ctx.beginPath();
  ctx.arc(cupCx, CUP_TOP_Y - 1, CUP_TOP_HALF_W, Math.PI, 0, false);
  ctx.closePath();
  ctx.fillStyle = 'rgba(255, 253, 249, 0.58)';
  ctx.fill();
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
  ctx.stroke();

  // Subtle curved specular shine inside dome lid
  ctx.beginPath();
  ctx.arc(cupCx, CUP_TOP_Y - 1, CUP_TOP_HALF_W - 5, Math.PI * 1.15, Math.PI * 1.48, false);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.8)';
  ctx.lineWidth = 2.0;
  ctx.stroke();

  // Flush snap-on rim band sized 100% to reduced CUP_TOP_HALF_W (23px, no overhang, no straw!)
  roundedRectPath(
    ctx,
    cupCx - CUP_TOP_HALF_W - 2.2,
    CUP_TOP_Y - 3.6,
    (CUP_TOP_HALF_W + 2.2) * 2,
    7.2,
    3.6
  );
  ctx.fillStyle = 'rgba(255, 253, 249, 0.92)';
  ctx.fill();
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
  ctx.stroke();
  ctx.restore();
}

function drawLidSnapGleam(
  ctx: CanvasRenderingContext2D,
  cupCx: number,
  rimY: number,
  snapT: number
): void {
  const alpha = Math.sin(snapT * Math.PI) * 0.95;
  if (alpha <= 0.04) return;

  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.lineCap = 'round';

  // 1. Expanding golden-cream snap ring around sealed lid rim
  const ringRx = CUP_TOP_HALF_W + 6 + snapT * 18;
  const ringRy = 5.0 + snapT * 5.2;
  ctx.beginPath();
  ctx.ellipse(cupCx, rimY, ringRx, ringRy, 0, 0, Math.PI * 2);
  ctx.strokeStyle = '#FFF5C2';
  ctx.lineWidth = 2.2 * (1 - snapT * 0.5);
  ctx.stroke();

  // 2. Crisp radial snap ticks + micro 4-point sparkles at left & right rim edges
  const burstSpread = 4 + snapT * 11;
  const leftX = cupCx - CUP_TOP_HALF_W - 5;
  const rightX = cupCx + CUP_TOP_HALF_W + 5;
  ctx.strokeStyle = '#FFFDF9';
  ctx.lineWidth = 2.1;
  ctx.beginPath();
  ctx.moveTo(leftX - burstSpread, rimY - 4);
  ctx.lineTo(leftX - burstSpread * 0.4, rimY - 1);
  ctx.moveTo(leftX - burstSpread * 0.85, rimY + 4);
  ctx.lineTo(leftX - burstSpread * 0.35, rimY + 2);
  ctx.moveTo(rightX + burstSpread, rimY - 4);
  ctx.lineTo(rightX + burstSpread * 0.4, rimY - 1);
  ctx.moveTo(rightX + burstSpread * 0.85, rimY + 4);
  ctx.lineTo(rightX + burstSpread * 0.35, rimY + 2);
  ctx.stroke();

  // Tiny 4-point golden sparkles popping upward from the snap rim
  const starR = 3.8 * Math.sin(snapT * Math.PI);
  const starRise = snapT * 10;
  ctx.fillStyle = '#F7C95B';
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
  ctx.lineWidth = 1.2;
  for (let s = -1; s <= 1; s += 2) {
    const sx = cupCx + s * (CUP_TOP_HALF_W + 2 + snapT * 6);
    const sy = rimY - 6 - starRise;
    ctx.beginPath();
    ctx.moveTo(sx, sy - starR);
    ctx.quadraticCurveTo(sx, sy, sx + starR, sy);
    ctx.quadraticCurveTo(sx, sy, sx, sy + starR);
    ctx.quadraticCurveTo(sx, sy, sx - starR, sy);
    ctx.quadraticCurveTo(sx, sy, sx, sy - starR);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  ctx.restore();
}

function drawTakeawayStraw(
  ctx: CanvasRenderingContext2D,
  cupCx: number,
  rimY: number,
  insertProgress: number,
  accentColor: string
): void {
  const slideOffsetY = resolveStrawSpringOffsetY(insertProgress);
  const strawTiltRad = -0.16;
  const strawW = 5.2;

  ctx.save();
  ctx.translate(cupCx + 1, rimY - 4 + slideOffsetY);
  ctx.rotate(strawTiltRad);

  // Straw body: clean pastel cream cylinder, open flat top (no outline ring at the tip), rounded bottom
  const halfW = strawW * 0.5;
  buildStrawBodyPath(ctx, halfW, -22, 38, 2.4);
  ctx.fillStyle = '#FFFDF9';
  ctx.fill();
  ctx.lineWidth = 2.4;
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
  strokeStrawOutline(ctx, halfW, -22, 38, 2.4);

  // Subtle recipe-colored spiral rings / bands on straw
  buildStrawBodyPath(ctx, halfW, -22, 38, 2.4);
  ctx.save();
  ctx.clip();
  ctx.fillStyle = accentColor;
  for (let y = -18; y < 16; y += 9) {
    ctx.beginPath();
    ctx.moveTo(-halfW - 2, y);
    ctx.lineTo(halfW + 2, y + 4);
    ctx.lineTo(halfW + 2, y + 7);
    ctx.lineTo(-halfW - 2, y + 3);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  // Specular shine along edge
  ctx.beginPath();
  ctx.moveTo(halfW - 1.2, -20);
  ctx.lineTo(halfW - 1.2, 14);
  ctx.lineWidth = 1.0;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.7)';
  ctx.stroke();

  ctx.restore();
}

function resolveIceCubeCount(iceLevel: IceLevel): number {
  switch (iceLevel) {
    case 'NONE':
      return 0;
    case 'LESS':
      return 5;
    case 'EXTRA':
      return 13;
    case 'NORMAL':
    default:
      return 9;
  }
}

const FLAVOR_PUREE_HEIGHT = 20;
const FLAVOR_PUREE_BLEED = 22;

/** Fruit purée layer at the cup bottom with a soft bleed up into the drink (only once there is liquid). */
function drawFlavorPureeLayer(
  ctx: CanvasRenderingContext2D,
  cupCx: number,
  liquidSurfaceY: number,
  pureeColor: string,
  elapsedSec: number
): void {
  const depth = CUP_BOTTOM_Y - liquidSurfaceY;
  if (depth < 4) return;
  const pureeTopY = CUP_BOTTOM_Y - Math.min(depth, FLAVOR_PUREE_HEIGHT);
  drawWavyLiquidBand(ctx, cupCx, pureeTopY, CUP_BOTTOM_Y + 4, pureeColor, elapsedSec, 1.4, 0.8);
  const bleedTopY = Math.max(liquidSurfaceY, pureeTopY - FLAVOR_PUREE_BLEED);
  if (bleedTopY >= pureeTopY) return;
  ctx.save();
  ctx.globalAlpha = 0.5;
  fillVerticalColorFade(
    ctx,
    pureeColor,
    cupCx - CUP_TOP_HALF_W,
    bleedTopY,
    CUP_TOP_HALF_W * 2,
    pureeTopY + 2 - bleedTopY
  );
  ctx.restore();
}

/** Brown-sugar streaks on the cup wall: [x as fraction of the half width, length factor, wobble phase]. */
const BROWN_SUGAR_STREAKS: readonly (readonly [number, number, number])[] = [
  [-0.84, 1, 0.3],
  [-0.46, 0.86, 1.9],
  [-0.06, 0.95, 3.4],
  [0.36, 0.8, 4.6],
  [0.76, 1, 5.8],
];
const BROWN_SUGAR_SEGMENTS = 6;

function cupHalfWidthAt(y: number): number {
  const t = clamp01((y - CUP_TOP_Y) / CUP_HEIGHT);
  return CUP_TOP_HALF_W + (CUP_BOTTOM_HALF_W - CUP_TOP_HALF_W) * t;
}

/**
 * "Tiger" brown-sugar syrup brushed onto the inside of the cup wall: streaks run down from the rim while the
 * barista coats the cup (coatT 0..1), then stay on the wall in front of the milk and pearls.
 */
function drawBrownSugarWallCoat(ctx: CanvasRenderingContext2D, cupCx: number, coatT: number): void {
  if (coatT <= 0) return;
  const topY = CUP_TOP_Y + 4;
  const floorY = CUP_BOTTOM_Y - 5;
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (let pass = 0; pass < 2; pass += 1) {
    // Pass 0: thick caramel body, pass 1: glossy amber core
    ctx.lineWidth = pass === 0 ? 4.6 : 1.8;
    ctx.strokeStyle = pass === 0 ? 'rgba(110, 58, 24, 0.82)' : 'rgba(196, 128, 62, 0.75)';
    ctx.beginPath();
    for (const [xFrac, lengthFactor, phase] of BROWN_SUGAR_STREAKS) {
      const endY = topY + (floorY - topY) * Math.min(1, coatT * 1.15) * lengthFactor;
      for (let i = 0; i <= BROWN_SUGAR_SEGMENTS; i += 1) {
        const y = topY + ((endY - topY) * i) / BROWN_SUGAR_SEGMENTS;
        const x = cupCx + xFrac * cupHalfWidthAt(y) + Math.sin(phase + i * 1.1) * 1.8;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
    }
    ctx.stroke();
  }
  // Syrup drop gathering at the tip of each streak
  ctx.fillStyle = 'rgba(110, 58, 24, 0.85)';
  ctx.beginPath();
  for (const [xFrac, lengthFactor, phase] of BROWN_SUGAR_STREAKS) {
    const endY = topY + (floorY - topY) * Math.min(1, coatT * 1.15) * lengthFactor;
    const x = cupCx + xFrac * cupHalfWidthAt(endY) + Math.sin(phase + BROWN_SUGAR_SEGMENTS * 1.1) * 1.8;
    ctx.moveTo(x + 2.8, endY);
    ctx.arc(x, endY, 2.8, 0, Math.PI * 2);
  }
  ctx.fill();
  ctx.restore();
}

function drawLiquidLayersByRecipe(
  ctx: CanvasRenderingContext2D,
  cupCx: number,
  recipeId: RecipeId,
  progress: number,
  elapsedSec: number,
  isPourHittingDrink = false
): number {
  const recipe = RECIPE_MAP[recipeId];
  const fill = computeLiquidFillSnapshot(recipeId, progress);

  if (recipe.recipeType === 'matcha') {
    if (fill.layer1TopY < CUP_BOTTOM_Y - 1) {
      drawWavyLiquidBand(
        ctx,
        cupCx,
        fill.layer1TopY,
        fill.layer1BottomY,
        recipe.layers.bottomColor,
        elapsedSec,
        2.4,
        0
      );
    }
    if (fill.layer2TopY !== null) {
      drawWavyLiquidBand(
        ctx,
        cupCx,
        fill.layer2TopY,
        fill.layer1TopY + 8,
        recipe.layers.topColor ?? recipe.baseColor,
        elapsedSec,
        2.2,
        1.5
      );
    }
    return fill.surfaceY;
  }

  if (recipeId === 'coconut_coffee') {
    if (fill.layer1TopY < CUP_BOTTOM_Y - 1) {
      drawWavyLiquidBand(
        ctx,
        cupCx,
        fill.layer1TopY,
        fill.layer1BottomY,
        recipe.layers.bottomColor,
        elapsedSec,
        2.0,
        0
      );
    }
    if (fill.layer2TopY !== null) {
      drawWavyLiquidBand(
        ctx,
        cupCx,
        fill.layer2TopY,
        fill.layer1TopY + 7,
        recipe.layers.topColor ?? recipe.baseColor,
        elapsedSec,
        1.8,
        1.4
      );
    }
    return fill.surfaceY;
  }

  if (recipe.recipeType === 'soda') {
    if (fill.layer1TopY < CUP_BOTTOM_Y - 1) {
      drawWavyLiquidBand(
        ctx,
        cupCx,
        fill.layer1TopY,
        fill.layer1BottomY,
        recipe.layers.bottomColor,
        elapsedSec,
        1.6,
        0.3
      );
    }
    if (fill.layer2TopY !== null) {
      drawWavyLiquidBand(
        ctx,
        cupCx,
        fill.layer2TopY,
        fill.layer1TopY + 6,
        recipe.layers.topColor ?? recipe.baseColor,
        elapsedSec,
        2.0,
        1.4
      );
      drawEnhancedFizzBubbles(ctx, cupCx, fill.layer2TopY + 5, CUP_BOTTOM_Y - 6, isPourHittingDrink, elapsedSec);
    }
    return fill.surfaceY;
  }

  if (recipe.milkFirstWhisk) {
    drawMilkFirstWhiskLayers(ctx, cupCx, recipe, fill, progress, elapsedSec);
    return fill.surfaceY;
  }

  if (recipe.recipeType === 'coffee' || recipe.recipeType === 'cacao') {
    if (fill.layer1TopY < CUP_BOTTOM_Y - 1) {
      if (recipe.layers.topColor && recipe.layers.bottomRatio) {
        const filledHeight = Math.max(0, CUP_BOTTOM_Y - fill.layer1TopY);
        const splitY = CUP_BOTTOM_Y - filledHeight * recipe.layers.bottomRatio;
        drawWavyLiquidBand(
          ctx,
          cupCx,
          fill.layer1TopY,
          fill.layer1BottomY,
          recipe.layers.topColor,
          elapsedSec,
          1.5,
          1.2
        );
        drawWavyLiquidBand(
          ctx,
          cupCx,
          splitY,
          fill.layer1BottomY,
          recipe.layers.bottomColor,
          elapsedSec,
          1.2,
          0.4
        );
      } else {
        const baseHex = recipe.layers.bottomColor;
        drawWavyLiquidBand(
          ctx,
          cupCx,
          fill.layer1TopY,
          fill.layer1BottomY,
          baseHex,
          elapsedSec,
          1.5,
          1.2
        );
        fillVerticalUnitGradient(
          ctx,
          recipe.recipeType === 'cacao' ? 'ROAST_CACAO' : 'ROAST_COFFEE',
          cupCx - CUP_TOP_HALF_W,
          fill.layer1TopY,
          CUP_TOP_HALF_W * 2,
          Math.max(0, CUP_BOTTOM_Y - fill.layer1TopY + 2)
        );
      }
    }
    return fill.surfaceY;
  }

  // Uniform single-layer drinks: milkteas, fruit teas, juices & smoothies
  if (fill.layer1TopY < CUP_BOTTOM_Y - 1) {
    drawWavyLiquidBand(
      ctx,
      cupCx,
      fill.layer1TopY,
      fill.layer1BottomY,
      recipe.layers.bottomColor,
      elapsedSec,
      1.8,
      0.6
    );
    if (recipeId === 'thai_tea') {
      fillVerticalUnitGradient(ctx, 'SUGAR_BOTTOM', cupCx - CUP_TOP_HALF_W, CUP_BOTTOM_Y - 24, CUP_TOP_HALF_W * 2, 26);
    } else if (
      recipeId === 'blue_citrus' ||
      recipeId === 'peach_tea' ||
      recipeId === 'lime_tea' ||
      recipeId === 'strawberry_tea'
    ) {
      drawFreshCitrusPulp(ctx, cupCx, fill.layer1TopY, fill.layer1BottomY, elapsedSec);
    }
  }
  return fill.surfaceY;
}

const STIR_COLOR_STEPS = 24;

interface StirColors {
  /** Index k = blend k / STIR_COLOR_STEPS (precomputed so the stir never builds colour strings per frame). */
  top: string[];
  bottom: string[];
  mixed: string;
  /** Milk streaks drawn while stirring. */
  swirl: string;
}

const stirColorCache = new Map<RecipeId, StirColors>();

function parseHexColor(hex: string): [number, number, number] {
  const value = Number.parseInt(hex.replace('#', ''), 16);
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255];
}

function mixRgb(a: readonly number[], b: readonly number[], t: number): [number, number, number] {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}

function toRgbString(rgb: readonly number[]): string {
  return `rgb(${Math.round(rgb[0])}, ${Math.round(rgb[1])}, ${Math.round(rgb[2])})`;
}

/** Layer colours for a stirred drink: each layer fades to the volume-weighted mix of milk and coffee. */
function getStirColors(recipe: DrinkRecipe): StirColors {
  const cached = stirColorCache.get(recipe.id);
  if (cached) return cached;
  const top = parseHexColor(recipe.layers.topColor ?? recipe.baseColor);
  const bottom = parseHexColor(recipe.layers.bottomColor);
  const mixed = recipe.layers.whiskedColor
    ? parseHexColor(recipe.layers.whiskedColor)
    : mixRgb(top, bottom, recipe.layers.bottomRatio ?? 0.3);
  const colors: StirColors = { top: [], bottom: [], mixed: toRgbString(mixed), swirl: toRgbString(mixRgb(mixed, bottom, 0.55)) };
  for (let k = 0; k <= STIR_COLOR_STEPS; k += 1) {
    colors.top.push(toRgbString(mixRgb(top, mixed, k / STIR_COLOR_STEPS)));
    colors.bottom.push(toRgbString(mixRgb(bottom, mixed, k / STIR_COLOR_STEPS)));
  }
  stirColorCache.set(recipe.id, colors);
  return colors;
}

/**
 * Cà phê sữa in the cup: condensed milk at the bottom, coffee poured on top, both fading to one even
 * brown while the frother whisks (resolveStirBlend), then a single blended colour.
 */
function drawMilkFirstWhiskLayers(
  ctx: CanvasRenderingContext2D,
  cupCx: number,
  recipe: DrinkRecipe,
  fill: LiquidFillSnapshot,
  progress: number,
  elapsedSec: number
): void {
  if (fill.surfaceY >= CUP_BOTTOM_Y - 1 || fill.layer1TopY >= CUP_BOTTOM_Y - 1) return;
  const stirBlend = resolveStirBlend(recipe.id, progress);
  const colors = getStirColors(recipe);
  if (stirBlend >= 1) {
    drawWavyLiquidBand(ctx, cupCx, fill.surfaceY, fill.layer1BottomY, colors.mixed, elapsedSec, 1.5, 1.2);
    // Lighter just under the froth, deeper caramel toward the bottom (like a real iced glass)
    fillVerticalUnitGradient(
      ctx,
      'ICED_CARAMEL_DEPTH',
      cupCx - CUP_TOP_HALF_W,
      fill.surfaceY,
      CUP_TOP_HALF_W * 2,
      CUP_BOTTOM_Y - fill.surfaceY + 2
    );
    drawInnerFoamLayer(ctx, cupCx, fill.surfaceY, recipe.layers.foamColor ?? recipe.secondaryColor, 1);
    return;
  }
  const colorStep = Math.round(stirBlend * STIR_COLOR_STEPS);
  drawWavyLiquidBand(ctx, cupCx, fill.layer1TopY, fill.layer1BottomY, colors.bottom[colorStep], elapsedSec, 1.2, 0.4);
  if (fill.layer2TopY !== null) {
    drawWavyLiquidBand(ctx, cupCx, fill.layer2TopY, fill.layer1TopY + 6, colors.top[colorStep], elapsedSec, 1.5, 1.2);
  }
  if (stirBlend > 0) {
    drawStirSwirl(ctx, cupCx, fill.surfaceY, colors.swirl, stirBlend, elapsedSec);
    // Froth head builds up as the whisk works
    const froth = clamp01((stirBlend - 0.35) / 0.65);
    if (froth > 0) {
      drawInnerFoamLayer(ctx, cupCx, fill.surfaceY, recipe.layers.foamColor ?? recipe.secondaryColor, froth);
    }
  }
}

/** Spinning milk streaks inside the coffee while the frother stirs; they fade out as the colour evens. */
function drawStirSwirl(
  ctx: CanvasRenderingContext2D,
  cupCx: number,
  surfaceY: number,
  swirlColor: string,
  stirBlend: number,
  elapsedSec: number
): void {
  const depth = CUP_BOTTOM_Y - surfaceY;
  if (depth < 8) return;
  ctx.save();
  ctx.globalAlpha = 0.75 * (1 - stirBlend);
  ctx.strokeStyle = swirlColor;
  ctx.lineCap = 'round';
  const spin = elapsedSec * 9;
  for (let ring = 0; ring < 3; ring += 1) {
    const ringY = surfaceY + depth * (0.28 + ring * 0.24);
    const radiusX = 6 + ring * 4.5;
    const start = spin + ring * 2.1;
    ctx.lineWidth = 2.6 - ring * 0.5;
    ctx.beginPath();
    ctx.ellipse(cupCx, ringY, radiusX, 2.4 + ring * 0.6, 0, start, start + Math.PI * 1.1);
    ctx.stroke();
  }
  ctx.restore();
}

function drawFreshCitrusPulp(
  ctx: CanvasRenderingContext2D,
  cupCx: number,
  topY: number,
  bottomY: number,
  elapsedSec: number
): void {
  const span = Math.max(10, bottomY - topY);
  ctx.save();
  ctx.fillStyle = 'rgba(255, 240, 205, 0.45)';
  for (let i = 0; i < 6; i += 1) {
    const phase = (elapsedSec * 1.5 + i * 0.18) % 1;
    const px = cupCx + ((i % 2 === 0 ? -1 : 1) * (4 + i * 2.2)) + Math.sin(elapsedSec * 3 + i) * 1.6;
    const py = bottomY - phase * (span - 6);
    ctx.beginPath();
    ctx.ellipse(px, py, 1.8, 1.0, 0.3, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function seededIceUnit(cupSeed: number, index: number, channel: number): number {
  let x = cupSeed ^ Math.imul(index + 1, 0x9e3779b1) ^ Math.imul(channel + 1, 0x85ebca6b);
  x = Math.imul(x ^ (x >>> 15), 0xc2b2ae35);
  return ((x ^ (x >>> 13)) >>> 0) / 4294967296;
}

function computeTaperedMaxIceX(cubeY: number, cubeSize: number): number {
  const t = clamp01((cubeY - CUP_TOP_Y) / CUP_HEIGHT);
  const wallHalfW = CUP_TOP_HALF_W * (1 - t) + CUP_BOTTOM_HALF_W * t;
  const cornerMargin = cubeSize * 0.72 + 2.4;
  return Math.max(4, wallHalfW - cornerMargin);
}

function drawFloatingImpactRipple(
  ctx: CanvasRenderingContext2D,
  x: number,
  surfaceY: number,
  radius: number,
  alpha: number
): void {
  if (alpha <= 0.04) return;
  ctx.save();
  ctx.beginPath();
  ctx.ellipse(x, surfaceY, radius, radius * 0.34, 0, 0, Math.PI * 2);
  ctx.strokeStyle = `rgba(255, 255, 255, ${alpha.toFixed(2)})`;
  ctx.lineWidth = 1.3;
  ctx.stroke();
  ctx.restore();
}

function drawIceDropAndFloatingCubes(
  ctx: CanvasRenderingContext2D,
  cupCx: number,
  cupOrderId: string,
  recipeId: RecipeId,
  iceLevel: IceLevel,
  progress: number,
  liquidSurfaceY: number,
  reserveBottomForBoba: boolean,
  elapsedSec: number,
  swayPx = 0,
  isShakerOrder = false
): void {
  const cubeCount = resolveIceCubeCount(iceLevel);
  if (cubeCount <= 0) return;

  // Coconut coffee blends ice in the shaker during step 1, then pours chilled coconut foam at 60..70%
  if (recipeId === 'coconut_coffee') {
    if (progress < 62) return;
  }

  const phases = RECIPE_BREW_PHASES[recipeId];
  const icePhase = phases.find((p) => p.action === 'add_ice');
  const postBobaIceStart = reserveBottomForBoba
    ? resolvePearlScoopWindow(recipeId)[1]
    : (icePhase?.minProgress ?? 42);
  const iceEnd = recipeId === 'coconut_coffee' ? 70 : (icePhase?.maxProgress ?? 56);
  const shakerStart = isShakerOrder ? resolveShakerMachineStartProgress(recipeId) : postBobaIceStart;
  const shakerToolPrepEnd = isShakerOrder ? resolveShakerToolPrepEnd(recipeId) : postBobaIceStart;
  let shakerIceStart = postBobaIceStart;
  if (isShakerOrder) {
    shakerIceStart = reserveBottomForBoba ? (shakerStart + shakerToolPrepEnd) * 0.5 : shakerStart;
  }

  let earliestIceStart = postBobaIceStart;
  if (isShakerOrder) {
    earliestIceStart = shakerIceStart;
  } else if (recipeId === 'coconut_coffee') {
    earliestIceStart = 62;
  }

  if (progress < earliestIceStart) {
    return;
  }

  const cupSeed = getCupSeed(cupOrderId);
  const seedBaseFrac = seededIceUnit(cupSeed, 0, 0);
  const floorOffset = reserveBottomForBoba ? 20 : 7;
  const cupFloorY = CUP_BOTTOM_Y - floorOffset;
  const liquidDepth = Math.max(0, CUP_BOTTOM_Y - liquidSurfaceY);
  const buoyancyBlend = clamp01((liquidDepth - 8) / 20);
  const batchCount = cubeCount >= ICE_BATCH_THRESHOLD ? 2 : 1;
  const scoopAnchor = resolveOverCupReleaseAnchor('ice');
  const stepProgress = clamp01(
    (progress - postBobaIceStart) / Math.max(0.5, iceEnd - postBobaIceStart)
  );
  const shakerStepProgress = isShakerOrder
    ? clamp01((progress - shakerIceStart) / Math.max(0.5, shakerToolPrepEnd - shakerIceStart))
    : 0;

  for (let i = 0; i < cubeCount; i += 1) {
    const size = 6.6 + seededIceUnit(cupSeed, i, 4) * 0.9;
    const half = size * 0.5;
    const rot = (seededIceUnit(cupSeed, i, 3) - 0.5) * 0.72;

    const goldenU = ((seedBaseFrac + i * 0.6180339887) % 1) * 2 - 1;
    const jitterX = (seededIceUnit(cupSeed, i, 1) - 0.5) * 0.14;
    const normX = Math.max(-0.86, Math.min(0.86, goldenU * 0.8 + jitterX));

    const jitterY = (seededIceUnit(cupSeed, i, 2) - 0.5) * 0.28;
    const depthFrac = clamp01((i + 0.35 + jitterY) / Math.max(1, cubeCount));

    const absoluteMaxY = cupFloorY - half;
    const clampedMinBuoyantY = Math.min(
      absoluteMaxY,
      Math.max(CUP_TOP_Y + half + 5, liquidSurfaceY + size * 0.72 + 2)
    );
    const maxSafeY = Math.min(absoluteMaxY, clampedMinBuoyantY + Math.min(liquidDepth * 0.65, 26));
    const floatingSpan = Math.max(0, maxSafeY - clampedMinBuoyantY);

    const dryPileY = Math.max(
      CUP_TOP_Y + 10,
      cupFloorY - size * 0.55 - (1 - depthFrac) * Math.min(16, cubeCount * 1.6)
    );
    const buoyantY = clampedMinBuoyantY + depthFrac * floatingSpan;

    let cubeY = dryPileY * (1 - buoyancyBlend) + buoyantY * buoyancyBlend;
    const bobOffset =
      Math.sin(elapsedSec * 2.2 + i * 1.4 + seedBaseFrac * 6.28) * (0.65 * buoyancyBlend);
    cubeY = Math.max(CUP_TOP_Y + half + 4, Math.min(absoluteMaxY, cubeY + bobOffset));
    if (buoyancyBlend > 0.05) {
      const smoothMinY = dryPileY * (1 - buoyancyBlend) + clampedMinBuoyantY * buoyancyBlend;
      const smoothMaxY = absoluteMaxY * (1 - buoyancyBlend) + maxSafeY * buoyancyBlend;
      cubeY = Math.max(smoothMinY, Math.min(smoothMaxY, cubeY));
    }
    let cubeX = cupCx + normX * computeTaperedMaxIceX(cubeY, size);
    let isInAirDrop = false;

    const batchIdx = i % batchCount;
    let rawBatchDropT = 1;
    if (recipeId === 'coconut_coffee') {
      rawBatchDropT = clamp01((progress - 62) / 6);
    } else if (isShakerOrder) {
      if (batchIdx === 0) {
        rawBatchDropT =
          progress >= shakerToolPrepEnd
            ? 1
            : resolveScoopBatchDropT(shakerStepProgress, 0, 1);
      } else {
        rawBatchDropT =
          progress < postBobaIceStart
            ? -1
            : resolveScoopBatchDropT(stepProgress, 0, 1);
      }
    } else {
      fillScoopMotionOut(progress, postBobaIceStart, iceEnd, batchCount, reusableCupScoopMotion);
      rawBatchDropT = resolveScoopBatchDropT(reusableCupScoopMotion.stepProgress, batchIdx, batchCount);
    }

    if (rawBatchDropT < 0) {
      continue;
    }

    // Intra-batch micro stagger so cubes peel crisply out of the tilted scoop mouth
    const intraIndex = Math.floor(i / batchCount);
    const staggerDelay = intraIndex * 0.14;
    const localT = clamp01((rawBatchDropT - staggerDelay) / Math.max(0.4, 1 - staggerDelay));
    if (localT <= 0.01) {
      continue;
    }

    if (localT < 1) {
      isInAirDrop = true;
      const targetY = dryPileY * (1 - buoyancyBlend) + buoyantY * buoyancyBlend;
      const targetMaxX = computeTaperedMaxIceX(targetY, size);
      const settledX = cupCx + normX * targetMaxX;
      const startX = scoopAnchor.x + (intraIndex - 0.5) * 3;
      const startY = scoopAnchor.y;

      if (localT < 0.72) {
        const fallT = localT / 0.72;
        const gravT = fallT * fallT;
        cubeX = startX + (settledX - startX) * fallT;
        cubeY = startY + (targetY - startY) * gravT;
      } else {
        const bounceT = (localT - 0.72) / 0.28;
        const bounceAmp = buoyancyBlend > 0.3 ? 2.6 : 4.2;
        const bounceOffset = Math.sin(bounceT * Math.PI) * bounceAmp * (1 - bounceT);
        cubeX = settledX;
        cubeY = targetY - bounceOffset;
        if (buoyancyBlend > 0.3 && bounceT < 0.65) {
          drawFloatingImpactRipple(
            ctx,
            settledX,
            liquidSurfaceY,
            3.5 + bounceT * 7.5,
            (1 - bounceT / 0.65) * 0.68
          );
        }
      }
    }

    const maxSafeX = computeTaperedMaxIceX(cubeY, size);
    cubeX = Math.max(cupCx - maxSafeX, Math.min(cupCx + maxSafeX, cubeX));

    const sway = !isInAirDrop && swayPx > 0 ? Math.sin(elapsedSec * 9 + i * 1.9) * swayPx : 0;
    ctx.save();
    ctx.translate(cubeX + sway, cubeY);
    ctx.rotate(rot + (isInAirDrop ? (1 - localT) * 0.45 : sway * 0.12));
    roundedRectPath(ctx, -half, -half, size, size, 2.2);
    ctx.fillStyle = isInAirDrop ? 'rgba(255, 255, 255, 0.78)' : 'rgba(255, 255, 255, 0.34)';
    ctx.fill();
    ctx.lineWidth = 1.15;
    ctx.strokeStyle = isInAirDrop ? 'rgba(59, 40, 32, 0.44)' : 'rgba(59, 40, 32, 0.26)';
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(-half + 1.6, -half + 3.8);
    ctx.lineTo(-half + 1.6, -half + 1.6);
    ctx.lineTo(-half + 3.8, -half + 1.6);
    ctx.lineWidth = 1.2;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.9)';
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(half - 1.8, half - 1.8, 0.7, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.75)';
    ctx.fill();

    ctx.restore();
  }
}

function drawWavyLiquidBand(
  ctx: CanvasRenderingContext2D,
  cupCx: number,
  topY: number,
  bottomY: number,
  fillColor: string,
  elapsedSec: number,
  amplitude: number,
  phaseOffset: number
): void {
  const leftX = cupCx - CUP_TOP_HALF_W - 4;
  const rightX = cupCx + CUP_TOP_HALF_W + 4;
  const midX = cupCx;
  const waveA = Math.sin(elapsedSec * 4.2 + phaseOffset) * amplitude;
  const waveB = Math.cos(elapsedSec * 3.8 + phaseOffset) * amplitude;

  ctx.beginPath();
  ctx.moveTo(leftX, topY + waveA);
  ctx.quadraticCurveTo(cupCx - 14, topY - waveB, midX, topY + waveA * 0.5);
  ctx.quadraticCurveTo(cupCx + 14, topY + waveB, rightX, topY - waveA);
  ctx.lineTo(rightX, bottomY);
  ctx.lineTo(leftX, bottomY);
  ctx.closePath();
  ctx.fillStyle = fillColor;
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(leftX + 3, topY + waveA);
  ctx.quadraticCurveTo(cupCx - 14, topY - waveB, midX, topY + waveA * 0.5);
  ctx.quadraticCurveTo(cupCx + 14, topY + waveB, rightX - 3, topY - waveA);
  ctx.lineWidth = 1.6;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.52)';
  ctx.stroke();
}

// Bottom-settled pearl bed stacked neatly inside lower cup walls [offsetX, offsetYFromBottom, radius]
const BOBA_PEARL_LAYOUT: readonly (readonly [number, number, number])[] = [
  [-11, -5.8, 3.2],
  [-3.8, -5.6, 3.3],
  [3.6, -5.8, 3.3],
  [10.8, -6.2, 3.1],
  [-9.5, -11.4, 3.2],
  [-1.5, -11.2, 3.3],
  [6.4, -11.8, 3.2],
  [12.2, -13.2, 3.0],
  [-11.8, -17.0, 3.1],
  [-4.2, -17.2, 3.2],
  [3.8, -17.6, 3.1],
  [9.6, -19.2, 3.0],
];

// Sinking jelly cubes nestled in the lower cup bed [offsetX, offsetYFromBottom, rotation]
const BOTTOM_JELLY_LAYOUT: readonly (readonly [number, number, number])[] = [
  [-9.5, -7.2, 0.16],
  [0.5, -7.8, -0.14],
  [9.8, -7.5, 0.2],
  [-5.5, -14.8, -0.18],
  [5.2, -15.2, 0.14],
  [-10.5, -20.5, 0.12],
  [0.2, -21.2, -0.1],
];

const BOTTOM_JELLY_SIZE = 6.2;

function resolveBottomToppingItemDropT(
  progress: number,
  recipeId: RecipeId,
  baseStart: number,
  baseEnd: number,
  itemBatch: number,
  batchCount: number,
  isShakerOrder: boolean,
  hasIce: boolean
): number {
  if (progress >= baseEnd) return 1;
  if (!isShakerOrder) {
    const stepProgress = clamp01((progress - baseStart) / Math.max(0.5, baseEnd - baseStart));
    return resolveScoopBatchDropT(stepProgress, itemBatch, batchCount);
  }
  const shakerStart = resolveShakerMachineStartProgress(recipeId);
  const shakerToolPrepEnd = resolveShakerToolPrepEnd(recipeId);
  const shakerBottomEnd = hasIce ? (shakerStart + shakerToolPrepEnd) * 0.5 : shakerToolPrepEnd;
  if (itemBatch === 0) {
    if (progress < shakerStart) return -1;
    if (progress >= shakerBottomEnd) return 1;
    const shakerProgress = clamp01((progress - shakerStart) / Math.max(0.5, shakerBottomEnd - shakerStart));
    return resolveScoopBatchDropT(shakerProgress, 0, 1);
  }
  if (progress < baseStart) return -1;
  const remainingBatches = Math.max(1, batchCount - 1);
  const postStep = clamp01((progress - baseStart) / Math.max(0.5, baseEnd - baseStart));
  return resolveScoopBatchDropT(postStep, Math.min(remainingBatches - 1, itemBatch - 1), remainingBatches);
}

function drawBottomSinkingToppings(
  ctx: CanvasRenderingContext2D,
  cupCx: number,
  recipeId: RecipeId,
  progress: number,
  baseStart: number,
  baseEnd: number,
  liquidSurfaceY: number,
  elapsedSec: number,
  hasLiquidYet: boolean,
  pearlKinds: readonly ToppingId[],
  jellyKinds: readonly ToppingId[],
  isPourHittingDrink: boolean,
  isShakerOrder: boolean,
  hasIce: boolean,
  isShowcase: boolean
): void {
  const totalKinds = pearlKinds.length + jellyKinds.length;
  if (totalKinds <= 0) return;

  const batchCount = totalKinds >= 2 ? totalKinds : 2;
  const ladleAnchor = resolveOverCupReleaseAnchor('ladle');

  ctx.save();

  // 1. Sinking boba pearls (black / white / golden)
  if (pearlKinds.length > 0) {
    for (let i = 0; i < BOBA_PEARL_LAYOUT.length; i += 1) {
      const [ox, dy, r] = BOBA_PEARL_LAYOUT[i];
      const settledX = cupCx + ox;
      const settledY = CUP_BOTTOM_Y + dy;

      let localT = 1;
      if (!isShowcase) {
        const kindSlot = pearlKinds.length >= 2 ? (i % pearlKinds.length) : 0;
        const itemBatch = totalKinds === 1 ? (i % 2) : kindSlot;
        const batchDropT = resolveBottomToppingItemDropT(
          progress,
          recipeId,
          baseStart,
          baseEnd,
          itemBatch,
          batchCount,
          isShakerOrder,
          hasIce
        );
        if (batchDropT < 0) continue;
        const intraIdx = Math.floor(i / batchCount);
        const stagger = intraIdx * 0.08;
        localT = clamp01((batchDropT - stagger) / Math.max(0.35, 1 - stagger));
        if (localT <= 0.01) continue;
      }

      let px = settledX;
      let py = settledY;
      if (localT < 1) {
        const startX = ladleAnchor.x + ((i % 3) - 1) * 2.5;
        const startY = ladleAnchor.y;
        const gravFrac = localT < 0.8 ? Math.pow(localT / 0.8, 1.55) : 1;
        px = startX + (settledX - startX) * Math.min(1, localT / 0.78);
        py = startY + (settledY - startY) * gravFrac;
        if (localT >= 0.8) {
          const bounceT = (localT - 0.8) / 0.2;
          py -= Math.sin(bounceT * Math.PI) * 2.4 * (1 - bounceT);
        } else if (hasLiquidYet && Math.abs(py - liquidSurfaceY) < 4) {
          drawFloatingImpactRipple(ctx, px, liquidSurfaceY, 4.5, 0.55);
        }
      } else {
        const baseBounce = hasLiquidYet ? Math.sin(elapsedSec * 2.8 + i * 1.15) * 0.45 : 0;
        const impactFactor =
          isPourHittingDrink && Math.abs(ox) < 9 ? Math.max(0, Math.sin(elapsedSec * 12 + i * 1.7)) : 0;
        py += baseBounce - impactFactor * POUR_FX.BOBA_POUR_BOUNCE_PX;
      }

      const kind = pearlKinds[i % pearlKinds.length];
      ctx.beginPath();
      ctx.arc(px, py, r, 0, Math.PI * 2);
      ctx.fillStyle = TOPPING_SWATCH[kind].fill;
      ctx.fill();
      ctx.lineWidth = 1.4;
      ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(px - 0.9, py - 0.9, 0.95, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.65)';
      ctx.fill();
    }
  }

  // 2. Sinking jelly cubes (pudding_jelly / coffee_jelly)
  if (jellyKinds.length > 0) {
    const half = BOTTOM_JELLY_SIZE * 0.5;
    const baseJellyOffsetY = pearlKinds.length > 0 ? -5.5 : 0;
    for (let i = 0; i < BOTTOM_JELLY_LAYOUT.length; i += 1) {
      const [ox, dy, rot] = BOTTOM_JELLY_LAYOUT[i];
      const settledX = cupCx + ox;
      const settledY = CUP_BOTTOM_Y + dy + baseJellyOffsetY;

      let localT = 1;
      if (!isShowcase) {
        const kindSlot = pearlKinds.length + (i % jellyKinds.length);
        const itemBatch = totalKinds === 1 ? (i % 2) : kindSlot;
        const batchDropT = resolveBottomToppingItemDropT(
          progress,
          recipeId,
          baseStart,
          baseEnd,
          itemBatch,
          batchCount,
          isShakerOrder,
          hasIce
        );
        if (batchDropT < 0) continue;
        const intraIdx = Math.floor(i / Math.max(1, batchCount));
        const stagger = intraIdx * 0.09;
        localT = clamp01((batchDropT - stagger) / Math.max(0.35, 1 - stagger));
        if (localT <= 0.01) continue;
      }

      let jx = settledX;
      let jy = settledY;
      let jRot = rot;
      if (localT < 1) {
        const startX = ladleAnchor.x + ((i % 3) - 1) * 2.5;
        const startY = ladleAnchor.y;
        const gravFrac = localT < 0.8 ? Math.pow(localT / 0.8, 1.55) : 1;
        jx = startX + (settledX - startX) * Math.min(1, localT / 0.78);
        jy = startY + (settledY - startY) * gravFrac;
        jRot = rot + (1 - localT) * 0.6;
        if (localT >= 0.8) {
          const bounceT = (localT - 0.8) / 0.2;
          jy -= Math.sin(bounceT * Math.PI) * 2.4 * (1 - bounceT);
        } else if (hasLiquidYet && Math.abs(jy - liquidSurfaceY) < 4) {
          drawFloatingImpactRipple(ctx, jx, liquidSurfaceY, 4.5, 0.55);
        }
      } else {
        const baseBounce = hasLiquidYet ? Math.sin(elapsedSec * 2.5 + i * 1.3) * 0.4 : 0;
        const impactFactor =
          isPourHittingDrink && Math.abs(ox) < 9 ? Math.max(0, Math.sin(elapsedSec * 12 + i * 1.5)) : 0;
        jy += baseBounce - impactFactor * (POUR_FX.BOBA_POUR_BOUNCE_PX * 0.8);
      }

      const kind = jellyKinds[i % jellyKinds.length];
      const { fill, shade } = TOPPING_SWATCH[kind];
      ctx.save();
      ctx.translate(jx, jy);
      ctx.rotate(jRot);
      roundedRectPath(ctx, -half, -half, BOTTOM_JELLY_SIZE, BOTTOM_JELLY_SIZE, 1.8);
      ctx.fillStyle = fill;
      ctx.fill();
      ctx.lineWidth = 1.25;
      ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
      ctx.stroke();
      ctx.fillStyle = shade;
      ctx.fillRect(-half + 0.8, half - 1.8, BOTTOM_JELLY_SIZE - 1.6, 1.2);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.82)';
      ctx.fillRect(-half + 1.0, -half + 1.0, 1.3, 1.8);
      ctx.restore();
    }
  }

  ctx.restore();
}

const TOP_TOPPING_FADE_PROGRESS = 1.2;
/** Height of the cream swirl's middle tier (unscaled); top toppings rest there. */
const TOP_TOPPING_CREAM_REST_PX = 21;
const CREAM_SWIRL_MIN_SCALE = 0.35;
const TOP_FLAN_W = 24;
const TOP_FLAN_H = 13;

/** Floating caramel flan dropped gently from the tilted flan cup directly onto `liquidSurfaceY`. */
function drawFloatingTopFlan(
  ctx: CanvasRenderingContext2D,
  cupCx: number,
  baseY: number,
  progress: number,
  isShowcase: boolean,
  elapsedSec: number
): void {
  if (!isShowcase && progress < TOP_TOPPING_SCOOP_START_PROGRESS) return;

  const beatT = isShowcase
    ? 1
    : clamp01(
        (progress - TOP_TOPPING_SCOOP_START_PROGRESS) /
          Math.max(0.5, TOP_TOPPING_SCOOP_END_PROGRESS - TOP_TOPPING_SCOOP_START_PROGRESS)
      );

  if (beatT < SCOOP_TIMING.RELEASE_T) {
    return;
  }

  const dropT = isShowcase
    ? 1
    : clamp01((beatT - SCOOP_TIMING.RELEASE_T) / (0.9 - SCOOP_TIMING.RELEASE_T));
  const releaseX = CUP_DROP_ANCHORS.FLAN_HOVER_X - 2;
  const releaseY = CUP_DROP_ANCHORS.FLAN_HOVER_Y + 6;
  const targetY = baseY + 2;

  let flanX = cupCx;
  let flanY = targetY;
  let squash = 0;

  if (dropT < 1) {
    const fallFrac = dropT < 0.78 ? Math.pow(dropT / 0.78, 1.6) : 1;
    flanX = releaseX + (cupCx - releaseX) * Math.min(1, dropT / 0.72);
    flanY = releaseY + (targetY - releaseY) * fallFrac;
    if (dropT >= 0.78) {
      const bounceU = (dropT - 0.78) / 0.22;
      flanY -= Math.sin(bounceU * Math.PI) * 2.5 * (1 - bounceU);
      squash = Math.sin(bounceU * Math.PI * 1.5) * 0.1 * (1 - bounceU);
    }
  }

  ctx.save();
  buildCupInnerDropClipPath(ctx, cupCx, CUP_TOP_Y - CUP_DROP_CLIP_CEILING_PX, 0.6);
  ctx.clip();
  ctx.translate(flanX, flanY);
  if (squash !== 0) {
    ctx.scale(1 + squash, 1 - squash * 0.85);
  }
  drawEggPudding(ctx, 0, 0, TOP_FLAN_W, TOP_FLAN_H, elapsedSec);
  ctx.restore();
}

/** Flan (bánh plan) dome with caramel top, standing on `baseY`. */
function drawEggPudding(
  ctx: CanvasRenderingContext2D,
  cupCx: number,
  baseY: number,
  w: number,
  h: number,
  elapsedSec: number
): void {
  ctx.save();
  const bounce = Math.sin(elapsedSec * 2.2) * 0.4;

  ctx.save();
  ctx.translate(cupCx, baseY + bounce);

  // Pudding base dome
  ctx.beginPath();
  ctx.moveTo(-w * 0.5, 0);
  ctx.lineTo(w * 0.5, 0);
  ctx.quadraticCurveTo(w * 0.48, -h * 0.75, w * 0.35, -h);
  ctx.quadraticCurveTo(0, -h - 1.5, -w * 0.35, -h);
  ctx.quadraticCurveTo(-w * 0.48, -h * 0.75, -w * 0.5, 0);
  ctx.closePath();

  ctx.fillStyle = '#FFDD6B';
  ctx.fill();
  ctx.lineWidth = 1.3;
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
  ctx.stroke();

  // Caramel layer on top
  ctx.beginPath();
  ctx.moveTo(-w * 0.35, -h);
  ctx.quadraticCurveTo(0, -h - 1.5, w * 0.35, -h);
  ctx.quadraticCurveTo(w * 0.28, -h + 2.5, 0, -h + 2.2);
  ctx.quadraticCurveTo(-w * 0.28, -h + 2.5, -w * 0.35, -h);
  ctx.closePath();
  ctx.fillStyle = '#8B481E';
  ctx.fill();

  // Soft gloss
  ctx.beginPath();
  ctx.arc(-w * 0.15, -h * 0.45, 1.8, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.75)';
  ctx.fill();

  ctx.restore();
  ctx.restore();
}

function drawCreamSwirl(
  ctx: CanvasRenderingContext2D,
  cupCx: number,
  surfaceY: number,
  accentColor: string,
  grow: number,
  isMilkTeaPlush = false
): void {
  const scale = CREAM_SWIRL_MIN_SCALE + grow * (1 - CREAM_SWIRL_MIN_SCALE);
  ctx.save();
  // Anchor base directly on liquid surface so cream rises smoothly up to fill dome lid with zero empty gap
  ctx.translate(cupCx, surfaceY);
  ctx.scale(scale, scale);

  const baseFill = isMilkTeaPlush ? '#FFF7E2' : '#FFFDF7';
  const midFill = isMilkTeaPlush ? '#FFFDF7' : '#FFF8EE';

  // Bottom cream cheese layer resting flush on liquid surface (scaled to ~70% dome cavity)
  roundedRectPath(ctx, -23, -11, 46, 14, 6.5);
  ctx.fillStyle = baseFill;
  ctx.fill();
  ctx.lineWidth = 2.1;
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
  ctx.stroke();

  // Middle swirl tier filling lower dome cavity
  roundedRectPath(ctx, -18, -21, 36, 12.5, 6);
  ctx.fillStyle = midFill;
  ctx.fill();
  ctx.stroke();

  // Top whipped peak filling cleanly inside upper dome arch
  ctx.beginPath();
  ctx.moveTo(-11, -19);
  ctx.quadraticCurveTo(0, -34, 11, -19);
  ctx.closePath();
  ctx.fillStyle = '#FFFDF9';
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = accentColor;
  ctx.beginPath();
  ctx.arc(-6, -13, 1.6, 0, Math.PI * 2);
  ctx.arc(6.5, -11.5, 1.7, 0, Math.PI * 2);
  ctx.arc(0.5, -22, 1.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawMatchaDustingOnFoam(
  ctx: CanvasRenderingContext2D,
  cupCx: number,
  surfaceY: number,
  grow: number
): void {
  const specks: readonly [number, number, number][] = [
    [-15, -1.5, 1.4],
    [-8, 0, 1.2],
    [0, -2, 1.5],
    [8.5, -1, 1.3],
    [15, -1.5, 1.3],
    [-4, 1.5, 1.1],
    [5.5, 1.5, 1.2],
  ];
  ctx.save();
  ctx.globalAlpha = grow;
  ctx.fillStyle = '#5F9A49';
  for (const [ox, oy, r] of specks) {
    ctx.beginPath();
    ctx.arc(cupCx + ox, surfaceY + oy, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawSaltedCoffeeCreamCap(
  ctx: CanvasRenderingContext2D,
  cupCx: number,
  surfaceY: number,
  grow: number
): void {
  const capH = 10.5 * grow;
  const topY = surfaceY - capH;
  ctx.save();

  ctx.fillStyle = '#C99A72';
  ctx.fillRect(cupCx - CUP_TOP_HALF_W, surfaceY - 3 * grow, CUP_TOP_HALF_W * 2, 6);

  ctx.fillStyle = '#FFF6E8';
  ctx.beginPath();
  ctx.moveTo(cupCx - CUP_TOP_HALF_W, surfaceY + 1);
  ctx.lineTo(cupCx - CUP_TOP_HALF_W, topY + 2.5);
  ctx.quadraticCurveTo(cupCx - 11, topY - 3, cupCx, topY + 1.5);
  ctx.quadraticCurveTo(cupCx + 12, topY - 3, cupCx + CUP_TOP_HALF_W, topY + 2.5);
  ctx.lineTo(cupCx + CUP_TOP_HALF_W, surfaceY + 1);
  ctx.closePath();
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(cupCx - CUP_TOP_HALF_W + 2, topY + 2.5);
  ctx.quadraticCurveTo(cupCx - 11, topY - 3, cupCx, topY + 1.5);
  ctx.quadraticCurveTo(cupCx + 12, topY - 3, cupCx + CUP_TOP_HALF_W - 2, topY + 2.5);
  ctx.lineWidth = 1.4;
  ctx.strokeStyle = 'rgba(111, 71, 50, 0.35)';
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(cupCx - 15, topY + 2.5);
  ctx.quadraticCurveTo(cupCx - 8, topY - 1, cupCx - 2, topY + 1.5);
  ctx.lineWidth = 1.8;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.88)';
  ctx.stroke();

  ctx.globalAlpha = grow * 0.85;
  ctx.strokeStyle = '#6F4732';
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.moveTo(cupCx - 13, topY + 4);
  ctx.quadraticCurveTo(cupCx - 3, topY + 1, cupCx + 4, topY + 4);
  ctx.quadraticCurveTo(cupCx + 11, topY + 5.5, cupCx + 15, topY + 3);
  ctx.stroke();

  ctx.fillStyle = '#8C593C';
  ctx.beginPath();
  ctx.arc(cupCx - 7, topY + 2.5, 1.1, 0, Math.PI * 2);
  ctx.arc(cupCx + 2, topY + 3, 1.1, 0, Math.PI * 2);
  ctx.arc(cupCx + 9, topY + 2, 1.0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawInnerFoamLayer(
  ctx: CanvasRenderingContext2D,
  cupCx: number,
  surfaceY: number,
  foamColor: string,
  grow: number
): void {
  const foamH = 8.5 * grow;
  const topY = surfaceY - foamH;
  ctx.save();
  ctx.globalAlpha = 0.94;
  ctx.fillStyle = foamColor;
  ctx.beginPath();
  ctx.moveTo(cupCx - CUP_TOP_HALF_W, surfaceY + 3);
  ctx.lineTo(cupCx - CUP_TOP_HALF_W, topY + 2.5);
  ctx.quadraticCurveTo(cupCx - 14, topY - 3, cupCx, topY + 1.5);
  ctx.quadraticCurveTo(cupCx + 14, topY - 3, cupCx + CUP_TOP_HALF_W, topY + 2.5);
  ctx.lineTo(cupCx + CUP_TOP_HALF_W, surfaceY + 3);
  ctx.closePath();
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(cupCx - CUP_TOP_HALF_W + 3, topY + 2.5);
  ctx.quadraticCurveTo(cupCx - 14, topY - 3, cupCx, topY + 1.5);
  ctx.quadraticCurveTo(cupCx + 14, topY - 3, cupCx + CUP_TOP_HALF_W - 3, topY + 2.5);
  ctx.lineWidth = 1.4;
  ctx.strokeStyle = 'rgba(59, 40, 32, 0.25)';
  ctx.stroke();
  ctx.restore();
}

const JUICE_BIT_OFFSETS: readonly (readonly [number, number])[] = [
  [-13, 10],
  [12, 14],
  [-6, 26],
  [9, 30],
  [-15, 40],
  [6, 46],
  [15, 22],
];

const JUICE_RIM_DOT_OFFSETS: readonly number[] = [-19, -13, -7, -1, 5, 11, 17];

function drawJuiceWallSlice(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  kind: JuiceWallSliceKind,
  flipX: boolean
): void {
  if (kind === 'none') return;
  ctx.save();
  ctx.translate(x, y);
  if (flipX) ctx.scale(-1, 1);
  ctx.globalAlpha = 0.86;
  ctx.lineWidth = 1.4;
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;

  if (kind === 'orange' || kind === 'lime') {
    const rind = kind === 'orange' ? '#FF7A1A' : '#65A30D';
    const pulp = kind === 'orange' ? '#FFA93A' : '#A3E635';
    ctx.beginPath();
    ctx.arc(0, 0, 10.5, -Math.PI * 0.5, Math.PI * 0.5, false);
    ctx.closePath();
    ctx.fillStyle = rind;
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, 7.6, -Math.PI * 0.5, Math.PI * 0.5, false);
    ctx.closePath();
    ctx.fillStyle = pulp;
    ctx.fill();
  } else if (kind === 'pineapple') {
    ctx.beginPath();
    ctx.moveTo(-1, -10);
    ctx.lineTo(10, -4);
    ctx.lineTo(8, 8);
    ctx.lineTo(-1, 10);
    ctx.closePath();
    ctx.fillStyle = '#FFE055';
    ctx.fill();
    ctx.stroke();
  } else if (kind === 'strawberry' || kind === 'kiwi') {
    ctx.beginPath();
    ctx.ellipse(3, 0, 6.5, 9, 0.15, 0, Math.PI * 2);
    ctx.fillStyle = kind === 'kiwi' ? '#84CC16' : '#FB7185';
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();
}

function drawJuiceFloatingBits(
  ctx: CanvasRenderingContext2D,
  cupCx: number,
  surfaceY: number,
  kind: JuiceFloatingBitsKind,
  elapsedSec: number
): void {
  if (kind === 'none') return;
  ctx.save();
  for (let i = 0; i < JUICE_BIT_OFFSETS.length; i += 1) {
    const [dx, dy] = JUICE_BIT_OFFSETS[i];
    const bob = Math.sin(elapsedSec * 2.1 + i * 1.1) * 1.2;
    const px = cupCx + dx;
    const py = Math.min(CUP_BOTTOM_Y - 8, surfaceY + dy + bob);
    if (py <= surfaceY + 2) continue;

    if (kind === 'watermelon_seeds') {
      ctx.fillStyle = '#2B1B15';
      ctx.beginPath();
      ctx.ellipse(px, py, 1.4, 2.2, (i % 3) * 0.4, 0, Math.PI * 2);
      ctx.fill();
    } else if (kind === 'chia_seeds') {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
      ctx.beginPath();
      ctx.arc(px, py, 2.1, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#3B2820';
      ctx.beginPath();
      ctx.arc(px, py, 1.1, 0, Math.PI * 2);
      ctx.fill();
    } else if (kind === 'citrus_pulp') {
      ctx.fillStyle = 'rgba(255, 248, 220, 0.72)';
      ctx.beginPath();
      ctx.ellipse(px, py, 2.4, 1.1, i * 0.6, 0, Math.PI * 2);
      ctx.fill();
    } else if (kind === 'mint_bits') {
      ctx.fillStyle = '#4D8B31';
      ctx.beginPath();
      ctx.ellipse(px, py, 2.2, 1.3, i * 0.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

function drawJuiceInsideDecor(
  ctx: CanvasRenderingContext2D,
  cupCx: number,
  surfaceY: number,
  decor: NonNullable<DrinkRecipe['decorStyle']>,
  progress: number,
  elapsedSec: number
): void {
  const liquidDepth = CUP_BOTTOM_Y - surfaceY;
  if (liquidDepth >= 24) {
    if (decor.insideWallSlices && decor.insideWallSlices !== 'none') {
      const leftY = Math.min(CUP_BOTTOM_Y - 14, surfaceY + 18);
      const rightY = Math.min(CUP_BOTTOM_Y - 12, surfaceY + 28);
      drawJuiceWallSlice(ctx, cupCx - cupHalfWidthAt(leftY) + 1.5, leftY, decor.insideWallSlices, false);
      drawJuiceWallSlice(ctx, cupCx + cupHalfWidthAt(rightY) - 1.5, rightY, decor.insideWallSlices, true);
    }
    if (decor.floatingBits && decor.floatingBits !== 'none') {
      drawJuiceFloatingBits(ctx, cupCx, surfaceY, decor.floatingBits, elapsedSec);
    }
  }
  if (decor.foamColor && progress >= 75) {
    const foamFade = clamp01((progress - 75) / 8);
    ctx.save();
    ctx.globalAlpha = 0.88 * foamFade;
    ctx.fillStyle = decor.foamColor;
    ctx.beginPath();
    ctx.ellipse(cupCx, surfaceY + 1, CUP_TOP_HALF_W - 2, 3.8, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    for (let i = -3; i <= 3; i += 1) {
      ctx.beginPath();
      ctx.arc(cupCx + i * 5.2, surfaceY + (i % 2) * 1.1, 1.4, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}

function drawJuiceRimDecor(ctx: CanvasRenderingContext2D, cupCx: number, rimStyle: JuiceRimStyle): void {
  ctx.save();
  const isChili = rimStyle === 'chili_salt';
  ctx.fillStyle = isChili ? '#D9381E' : '#FFFDF9';
  ctx.strokeStyle = isChili ? '#8A1C0E' : '#E2D4C0';
  ctx.lineWidth = 0.8;
  for (let i = 0; i < JUICE_RIM_DOT_OFFSETS.length; i += 1) {
    const dx = JUICE_RIM_DOT_OFFSETS[i];
    const dy = (i % 2 === 0 ? -0.8 : 1.0);
    ctx.beginPath();
    ctx.arc(cupCx + dx, CUP_TOP_Y + dy, 1.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();
}

function drawMiniMintLeaf(ctx: CanvasRenderingContext2D, x: number, y: number, angle: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.beginPath();
  ctx.ellipse(0, 0, 5.2, 2.7, 0, 0, Math.PI * 2);
  ctx.fillStyle = '#68B04D';
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
  ctx.stroke();
  ctx.restore();
}

/** Dome-lid-safe top garnish tucked neatly above CUP_TOP_Y inside the dome cavity. */
function drawJuiceTopGarnish(
  ctx: CanvasRenderingContext2D,
  cupCx: number,
  kind: JuiceTopGarnishKind
): void {
  ctx.save();
  ctx.translate(cupCx + 6, CUP_TOP_Y - 4);
  ctx.lineWidth = 1.8;
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;

  if (kind === 'watermelon_skewer') {
    // Wooden skewer + triangular watermelon wedge with a thin pale rind and black seeds (no leaves)
    ctx.beginPath();
    ctx.moveTo(-6, 3);
    ctx.lineTo(10, -13);
    ctx.strokeStyle = '#A67B5B';
    ctx.stroke();

    ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
    ctx.beginPath();
    ctx.moveTo(-4, -2);
    ctx.lineTo(9, -11);
    ctx.lineTo(10, 1);
    ctx.closePath();
    ctx.fillStyle = '#FF5C6C';
    ctx.fill();
    ctx.stroke();
    // Rind along the wedge's outer edge
    ctx.beginPath();
    ctx.moveTo(9, -11);
    ctx.lineTo(10, 1);
    ctx.lineWidth = 2.2;
    ctx.strokeStyle = '#FBE9D0';
    ctx.stroke();
    ctx.fillStyle = '#2B2230';
    ctx.beginPath();
    ctx.ellipse(4, -4, 0.9, 1.4, 0.5, 0, Math.PI * 2);
    ctx.ellipse(6.5, -1.5, 0.9, 1.4, 0.5, 0, Math.PI * 2);
    ctx.fill();
  } else if (kind === 'rosemary_citrus') {
    // Aromatic rosemary sprig + bright citrus mini wheel
    ctx.beginPath();
    ctx.moveTo(-4, 2);
    ctx.lineTo(6, -13);
    ctx.strokeStyle = '#4A7C38';
    ctx.stroke();
    for (let i = 0; i < 4; i += 1) {
      drawMiniMintLeaf(ctx, -1 + i * 2, -2 - i * 3, i % 2 === 0 ? -0.7 : 0.7);
    }
    ctx.beginPath();
    ctx.arc(8, -4, 5.5, 0, Math.PI * 2);
    ctx.fillStyle = '#FFA633';
    ctx.fill();
    ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
    ctx.stroke();
  } else if (kind === 'pineapple_leaves') {
    // Pointed pineapple crown leaves + golden chunk
    for (const [ang, lx] of [[-0.45, -4], [0.25, 2]] as const) {
      ctx.save();
      ctx.translate(lx, -5);
      ctx.rotate(ang);
      ctx.beginPath();
      ctx.moveTo(0, -9);
      ctx.lineTo(3.2, 4);
      ctx.lineTo(-3.2, 4);
      ctx.closePath();
      ctx.fillStyle = '#5CA042';
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
    ctx.beginPath();
    ctx.roundRect(-2, -5, 11, 8, 2);
    ctx.fillStyle = '#FFD94A';
    ctx.fill();
    ctx.stroke();
  } else if (kind === 'chili_skewer_mint') {
    ctx.beginPath();
    ctx.moveTo(-5, 2);
    ctx.lineTo(10, -12);
    ctx.strokeStyle = '#A67B5B';
    ctx.stroke();
    ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
    ctx.fillStyle = '#F472B6';
    ctx.beginPath();
    ctx.roundRect(-1, -6, 6, 6, 1.5);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#A3E635';
    ctx.beginPath();
    ctx.roundRect(4, -11, 6, 6, 1.5);
    ctx.fill();
    ctx.stroke();
    drawMiniMintLeaf(ctx, -6, -4, -0.4);
  } else if (kind === 'apple_fan_mint') {
    for (const [dx, rot] of [[-2, -0.3], [4, 0.25]] as const) {
      ctx.save();
      ctx.translate(dx, -4);
      ctx.rotate(rot);
      ctx.beginPath();
      ctx.arc(0, 0, 6.2, Math.PI, 0, false);
      ctx.closePath();
      ctx.fillStyle = '#FFF5D6';
      ctx.fill();
      ctx.strokeStyle = '#E04338';
      ctx.stroke();
      ctx.restore();
    }
    drawMiniMintLeaf(ctx, -7, -6, -0.5);
  } else if (kind === 'carrot_curl_mint') {
    ctx.beginPath();
    ctx.arc(2, -6, 5.5, 0.2, Math.PI * 1.65);
    ctx.lineWidth = 3.2;
    ctx.strokeStyle = '#FF7A1A';
    ctx.stroke();
    drawMiniMintLeaf(ctx, -5, -5, -0.4);
  } else {
    // berry_mint
    ctx.beginPath();
    ctx.arc(2, -4, 5.5, 0, Math.PI * 2);
    ctx.fillStyle = '#FB7185';
    ctx.fill();
    ctx.stroke();
    drawMiniMintLeaf(ctx, -5, -6, -0.5);
  }
  ctx.restore();
}

function drawFruitGarnish(
  ctx: CanvasRenderingContext2D,
  cupCx: number,
  fruitType: FruitGarnishType,
  accentColor: string
): void {
  const gx = cupCx + CUP_TOP_HALF_W - 3;
  const gy = CUP_TOP_Y - 2;

  ctx.save();
  ctx.translate(gx, gy);
  ctx.rotate(0.28);

  if (fruitType === 'leaf') {
    ctx.beginPath();
    ctx.ellipse(0, -5, 7.5, 4, -0.4, 0, Math.PI * 2);
    ctx.fillStyle = '#7FB86B';
    ctx.fill();
    ctx.lineWidth = 2.0;
    ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
    ctx.stroke();
  } else if (fruitType === 'berry') {
    ctx.beginPath();
    ctx.arc(0, -2.5, 6.2, 0, Math.PI * 2);
    ctx.fillStyle = '#F0788C';
    ctx.fill();
    ctx.lineWidth = 2.0;
    ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
    ctx.stroke();
  } else if (fruitType === 'orange' || fruitType === 'lime') {
    // Crisp citrus half-wheel garnish scaled to ~70% cup rim
    ctx.beginPath();
    ctx.arc(0, 0, 10.5, Math.PI, 0, false);
    ctx.closePath();
    ctx.fillStyle = fruitType === 'orange' ? '#FF7A1A' : '#7FB86B';
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(0, 0, 8.4, Math.PI, 0, false);
    ctx.closePath();
    ctx.fillStyle = '#FFF8EE';
    ctx.fill();

    ctx.beginPath();
    ctx.arc(0, 0, 7.2, Math.PI, 0, false);
    ctx.closePath();
    ctx.fillStyle = fruitType === 'orange' ? '#FFA633' : '#A7D397';
    ctx.fill();

    ctx.strokeStyle = '#FFF8EE';
    ctx.lineWidth = 1.2;
    for (let a = Math.PI * 0.2; a < Math.PI * 0.9; a += Math.PI * 0.22) {
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(Math.cos(Math.PI - a) * 7.2, -Math.sin(Math.PI - a) * 7.2);
      ctx.stroke();
    }

    ctx.beginPath();
    ctx.ellipse(6.5, -9.5, 3.8, 2.1, 0.6, 0, Math.PI * 2);
    ctx.fillStyle = '#7FB86B';
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
    ctx.stroke();
  } else if (fruitType === 'peach') {
    // Blushing coral-gold peach wedge garnish + fresh mint leaf
    ctx.beginPath();
    ctx.arc(0, 0, 10.2, Math.PI, 0, false);
    ctx.closePath();
    ctx.fillStyle = '#F26D30';
    ctx.fill();
    ctx.lineWidth = 2.4;
    ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(0, 0, 7.8, Math.PI, 0, false);
    ctx.closePath();
    ctx.fillStyle = '#FFC27A';
    ctx.fill();

    ctx.beginPath();
    ctx.ellipse(6.2, -9.2, 3.8, 2.0, 0.6, 0, Math.PI * 2);
    ctx.fillStyle = '#7FB86B';
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
    ctx.stroke();
  } else if (fruitType === 'lychee') {
    ctx.beginPath();
    ctx.arc(0, -1.5, 6.4, 0, Math.PI * 2);
    ctx.fillStyle = '#FFFDF9';
    ctx.fill();
    ctx.lineWidth = 2.0;
    ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(-1.6, -2.8, 2.8, 0, Math.PI * 2);
    ctx.fillStyle = '#FDE4EC';
    ctx.fill();

    ctx.beginPath();
    ctx.ellipse(4.4, -7.8, 3.5, 1.8, 0.5, 0, Math.PI * 2);
    ctx.fillStyle = '#7FB86B';
    ctx.fill();
    ctx.lineWidth = 1.4;
    ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
    ctx.stroke();
  } else if (fruitType === 'guava') {
    ctx.beginPath();
    ctx.arc(0, 0, 10.2, Math.PI, 0, false);
    ctx.closePath();
    ctx.fillStyle = '#7FB86B';
    ctx.fill();
    ctx.lineWidth = 2.3;
    ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(0, 0, 7.4, Math.PI, 0, false);
    ctx.closePath();
    ctx.fillStyle = '#F9A8B8';
    ctx.fill();

    ctx.fillStyle = '#FFF3D6';
    ctx.beginPath();
    ctx.arc(-2.5, -2.5, 0.85, 0, Math.PI * 2);
    ctx.arc(2.4, -2.3, 0.85, 0, Math.PI * 2);
    ctx.arc(0, -4.4, 0.85, 0, Math.PI * 2);
    ctx.fill();
  } else if (getFruitArt(fruitType)) {
    ctx.scale(0.85, 0.85);
    drawFruitArtShape(ctx, getFruitArt(fruitType)!);
  } else {
    ctx.beginPath();
    ctx.arc(0, 0, 9, Math.PI, 0, false);
    ctx.closePath();
    ctx.fillStyle = accentColor;
    ctx.fill();
    ctx.lineWidth = 2.0;
    ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
    ctx.stroke();
  }

  ctx.restore();
}

function drawSparkleAura(
  ctx: CanvasRenderingContext2D,
  cupCx: number,
  elapsedSec: number,
  isSignature: boolean
): void {
  const pulse = 0.94 + Math.sin(elapsedSec * 4.5) * 0.06;
  const radius = (isSignature ? 54 : 44) * pulse;
  const cy = (CUP_TOP_Y + CUP_BOTTOM_Y) * 0.5;
  fillRadialUnitGradientCircle(ctx, isSignature ? 'AURA_GOLD' : 'AURA_SOFT', cupCx, cy, radius);
}

const VIP_BADGE_W = 46;
const VIP_BADGE_H = 13;

/** Gold "★ VIP" tag (top edge at topY), drawn under the cup so it never covers the drink. */
function drawVipCupBadge(ctx: CanvasRenderingContext2D, cupCx: number, topY: number): void {
  ctx.save();
  roundedRectPath(ctx, cupCx - VIP_BADGE_W * 0.5, topY, VIP_BADGE_W, VIP_BADGE_H, VIP_BADGE_H * 0.5);
  ctx.fillStyle = '#FFF1C2';
  ctx.fill();
  ctx.lineWidth = 1.8;
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
  ctx.stroke();

  ctx.font = '900 7px "Nunito", sans-serif';
  ctx.fillStyle = '#8A5200';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('★ VIP', cupCx, topY + VIP_BADGE_H * 0.5 + 0.5);
  ctx.restore();
}

/**
 * Labels under the cup: the "done" pill (served cups only: the stage shows no step / percent while brewing) with the
 * VIP tag on its left and the bar's-pick tag on its right, then the funny mishap tag below. While brewing the VIP tag
 * stacks under the cup instead.
 */
function drawUnderCupLabels(
  ctx: CanvasRenderingContext2D,
  cupCx: number,
  drink: ActiveDrink,
  language: Language
): void {
  let nextTopY = CUP_BOTTOM_Y + UNDER_CUP_FIRST_GAP_Y;
  if (drink.phase === 'SHOWCASE') {
    drawReadyPill(ctx, cupCx, nextTopY, drink, language);
    // Quick random order: "🎲 Quán chọn giúp" rides on the ready pill's row (right side) so the stack stays short
    if (drink.isHousePick) {
      drawServeTagAt(
        ctx,
        cupCx + READY_PILL_W * 0.5 + HOUSE_PICK_TAG_GAP_X,
        nextTopY + (READY_PILL_H - MISHAP_TAG_HEIGHT) * 0.5,
        HOUSE_PICK_BADGE[language],
        HOUSE_PICK_TAG_FILL,
        HOUSE_PICK_TAG_TEXT,
        'left'
      );
    }
    // VIP tag rides on the ready pill's row too (left side): a served cup never stacks more than two rows,
    // so the labels stay clear of the counter bulletin
    if (drink.isSignature) {
      drawVipCupBadge(
        ctx,
        cupCx - READY_PILL_W * 0.5 - HOUSE_PICK_TAG_GAP_X - VIP_BADGE_W * 0.5,
        nextTopY + (READY_PILL_H - VIP_BADGE_H) * 0.5
      );
    }
    nextTopY += READY_PILL_H + UNDER_CUP_STACK_GAP_Y;
  } else {
    const namePillH = drawUnderCupNamePill(ctx, cupCx, nextTopY, drink, language);
    if (namePillH > 0) {
      nextTopY += namePillH + UNDER_CUP_STACK_GAP_Y;
    } else if (drink.isSignature) {
      drawVipCupBadge(ctx, cupCx, nextTopY);
      nextTopY += VIP_BADGE_H + UNDER_CUP_STACK_GAP_Y;
    }
  }
  // Funny mishap tag on the served cup (e.g. "✨ Quên topping -> Bù x2")
  const servedMishap = drink.mishap;
  if (drink.phase === 'SHOWCASE' && servedMishap?.startedAt !== undefined) {
    const msg = getMessages(language);
    drawMishapServeTag(ctx, cupCx, nextTopY, `✨ ${msg.mishapTags[servedMishap.kind]}`);
  }
}

const UNDER_CUP_FIRST_GAP_Y = 7;
const UNDER_CUP_STACK_GAP_Y = 4;
const READY_PILL_W = 122;
const READY_PILL_H = 22;

function drawReadyPill(
  ctx: CanvasRenderingContext2D,
  cupCx: number,
  py: number,
  drink: ActiveDrink,
  language: Language
): void {
  const msg = getMessages(language);
  const badge = formatBrewStepBadge(drink, language, msg.readyLabel);
  const pillW = READY_PILL_W;
  const pillH = READY_PILL_H;
  const px = cupCx - pillW * 0.5;

  roundedRectPath(ctx, px, py, pillW, pillH, 11);
  ctx.fillStyle = '#FFF1C2';
  ctx.fill();
  ctx.lineWidth = 2.3;
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
  ctx.stroke();

  ctx.font = '900 10.5px "Fredoka", "Nunito", sans-serif';
  ctx.fillStyle = DRINK_BAR_PALETTE.TEXT_PRIMARY;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(badge.pillText, cupCx, py + pillH * 0.5 + 0.5);
}

const MISHAP_TAG_HEIGHT = 18;
const MISHAP_TAG_PAD_X = 9;
const MISHAP_TAG_FILL = '#E3F6EC';
const MISHAP_TAG_TEXT = '#1E6A54';

const HOUSE_PICK_TAG_FILL = '#E6EEFF';
const HOUSE_PICK_TAG_TEXT = '#2F4A8A';
const HOUSE_PICK_TAG_GAP_X = 5;

/** Small pastel pill under the ready badge naming the mishap that happened while brewing. */
function drawMishapServeTag(ctx: CanvasRenderingContext2D, cupCx: number, topY: number, text: string): void {
  drawServeTagAt(ctx, cupCx, topY, text, MISHAP_TAG_FILL, MISHAP_TAG_TEXT, 'center');
}

/** Pastel tag pill; `anchorX` is its center ('center') or its left edge ('left'). */
function drawServeTagAt(
  ctx: CanvasRenderingContext2D,
  anchorX: number,
  topY: number,
  text: string,
  fill: string,
  textColor: string,
  align: 'center' | 'left'
): void {
  ctx.save();
  ctx.font = '800 9.5px "Nunito", "Fredoka", sans-serif';
  const w = ctx.measureText(text).width + MISHAP_TAG_PAD_X * 2;
  const cupCx = align === 'center' ? anchorX : anchorX + w * 0.5;
  roundedRectPath(ctx, cupCx - w * 0.5, topY, w, MISHAP_TAG_HEIGHT, MISHAP_TAG_HEIGHT * 0.5);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.lineWidth = 1.8;
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
  ctx.stroke();
  ctx.fillStyle = textColor;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, cupCx, topY + MISHAP_TAG_HEIGHT * 0.5 + 0.5);
  ctx.restore();
}
