import React from 'react';
import { DRINK_BAR_PALETTE } from '@shared/config';
import { FLAVOR_SHOT_MAP } from '@shared/flavors';
import { RECIPE_MAP } from '@shared/recipes';
import { resolveCupPearls, TOPPING_SWATCH } from '@shared/toppings';
import type { FinishedDrink, ToppingId } from '@shared/types';

const MINI_JELLY_TOPPINGS: readonly ToppingId[] = ['pudding_jelly', 'coffee_jelly'];
/** [x, y] of jelly cubes on the mini cup surface. */
const MINI_JELLY_SLOTS: readonly (readonly [number, number])[] = [
  [32, 24], [41, 23], [50, 24], [36, 18], [46, 18],
];
const MINI_JELLY_SLOTS_WITH_FLAN: readonly (readonly [number, number])[] = [
  [25, 24], [57, 24], [28, 18], [54, 18],
];

interface MiniDrinkSvgProps {
  drink: FinishedDrink;
  /** Tailwind size classes for the svg box (default shelf size). */
  sizeClassName?: string;
}

export const MiniDrinkSvg: React.FC<MiniDrinkSvgProps> = ({ drink, sizeClassName = 'w-[74px] h-[76px]' }) => {
  const recipe = RECIPE_MAP[drink.recipeId];
  const { layers } = recipe;
  // Whisked cà phê sữa is served one even colour, not layered
  const hasTwoLayers = Boolean(layers.topColor) && !recipe.milkFirstWhisk;
  const singleBodyColor = layers.whiskedColor ?? layers.bottomColor;
  const bottomFrac = layers.bottomRatio ?? 0.45;
  const liquidTopY = 28;
  const liquidBottomY = 89;
  const splitY = liquidBottomY - (liquidBottomY - liquidTopY) * bottomFrac;

  const pearls = resolveCupPearls(Boolean(recipe.hasBoba) && !drink.noBuiltInPearls, drink.toppings);
  const hasBoba = pearls.length > 0;
  const pearlFill = hasBoba ? TOPPING_SWATCH[pearls[0]].fill : TOPPING_SWATCH.boba_pearls.fill;
  const hasInnerFoam = Boolean(recipe.hasCreamCap || recipe.milkFirstWhisk);
  const hasFruit = Boolean(recipe.hasFruitGarnish);
  // Jelly cubes & flan sit on top of the drink (same as the big cup)
  const topJellies = MINI_JELLY_TOPPINGS.filter((id) => drink.toppings.includes(id));
  const hasFlan = drink.toppings.includes('egg_pudding');
  const jellySlots = hasFlan ? MINI_JELLY_SLOTS_WITH_FLAN : MINI_JELLY_SLOTS;
  const hasSparkle = drink.isSignature || Boolean(drink.isGlowUpgraded);
  const clipId = `mini-cup-clip-${drink.orderId}`;

  return (
    <svg
      viewBox="0 0 88 92"
      className={`${sizeClassName} overflow-visible shrink-0`}
      aria-hidden="true"
    >
      <defs>
        <clipPath id={clipId}>
          <path d="M21 26 H67 L61 78 Q60 85 52 85 H36 Q28 85 27 78 Z" />
        </clipPath>
      </defs>

      {hasSparkle && (
        <>
          <circle
            cx="44"
            cy="54"
            r="36"
            fill={drink.isSignature ? 'rgba(247, 201, 91, 0.34)' : 'rgba(255, 241, 194, 0.45)'}
          />
          {drink.isSignature && (
            <circle
              cx="44"
              cy="54"
              r="27"
              fill="rgba(255, 249, 214, 0.55)"
            />
          )}
        </>
      )}

      {/* Cup glass base (no straw, no handle) */}
      <path
        d="M21 26 H67 L61 78 Q60 85 52 85 H36 Q28 85 27 78 Z"
        fill="#FFFDF9"
      />

      {/* Layered drink fills matching exact recipe definition */}
      <g clipPath={`url(#${clipId})`}>
        {hasTwoLayers ? (
          <>
            <rect x="18" y={splitY} width="52" height={liquidBottomY - splitY} fill={layers.bottomColor} />
            <rect x="18" y={liquidTopY} width="52" height={Math.max(4, splitY - liquidTopY + 2)} fill={layers.topColor} />
          </>
        ) : (
          <>
            <rect x="18" y={liquidTopY} width="52" height={liquidBottomY - liquidTopY} fill={singleBodyColor} />
            <rect x="18" y="66" width="52" height="23" fill={recipe.accentColor} fillOpacity="0.25" />
          </>
        )}

        {drink.flavorShot && (
          <rect x="18" y="72" width="52" height="17" fill={FLAVOR_SHOT_MAP[drink.flavorShot].pureeColor} />
        )}

        {hasInnerFoam && (
          <rect
            x="18"
            y="26"
            width="52"
            height="10"
            fill={layers.foamColor ?? recipe.secondaryColor}
          />
        )}

        {recipe.hasTigerStripe && (
          <g>
            <path
              d="M18 33 H70 V42 Q61 48 54 41 Q44 50 34 41 Q26 48 18 42 Z"
              fill="#7A3812"
              fillOpacity="0.86"
            />
            <g fill="none" stroke="#682C0C" strokeWidth="3.2" strokeLinecap="round" opacity="0.88">
              <path d="M24 41 C29 52, 23 62, 27 75" />
              <path d="M36 41 C45 53, 35 64, 41 77" />
              <path d="M51 41 C42 54, 53 64, 47 78" />
              <path d="M64 41 C58 53, 64 63, 60 75" />
            </g>
          </g>
        )}

        {hasBoba && (
          <g fill={pearlFill} stroke={DRINK_BAR_PALETTE.OUTLINE} strokeWidth="1.2">
            <circle cx="33" cy="79" r="3.6" />
            <circle cx="44" cy="80" r="3.6" />
            <circle cx="55" cy="79" r="3.6" />
            <circle cx="39" cy="73" r="3.3" />
            <circle cx="49" cy="73" r="3.3" />
          </g>
        )}
      </g>

      {/* Top toppings: jelly cubes & flan on the drink surface */}
      {topJellies.length > 0 && (
        <g stroke={DRINK_BAR_PALETTE.OUTLINE} strokeWidth="1.2">
          {jellySlots.map(([x, y], i) => (
            <rect
              key={`${x}-${y}`}
              x={x}
              y={y}
              width="7"
              height="7"
              rx="1.8"
              fill={TOPPING_SWATCH[topJellies[i % topJellies.length]].fill}
            />
          ))}
        </g>
      )}
      {hasFlan && (
        <g stroke={DRINK_BAR_PALETTE.OUTLINE} strokeWidth="1.4" strokeLinejoin="round">
          <path d="M34 30 L36.5 19 Q44 16.5 51.5 19 L54 30 Z" fill={TOPPING_SWATCH.egg_pudding.fill} />
          <path d="M36.5 19 Q44 16.5 51.5 19 L52 22.5 Q48 24 44 22.8 Q40 24 36 22.5 Z" fill={TOPPING_SWATCH.egg_pudding.shade} />
        </g>
      )}

      {/* Fruit garnish */}
      {hasFruit && (
        <circle
          cx="65"
          cy="25"
          r="8"
          fill={recipe.accentColor}
          stroke={DRINK_BAR_PALETTE.OUTLINE}
          strokeWidth="2.2"
        />
      )}

      {/* Glass reflections */}
      <rect x="27" y="33" width="5" height="40" rx="2.5" fill="rgba(255,255,255,0.42)" />

      {/* Cup outline & fitted dome lid */}
      <path
        d="M21 26 H67 L61 78 Q60 85 52 85 H36 Q28 85 27 78 Z"
        fill="none"
        stroke={DRINK_BAR_PALETTE.OUTLINE}
        strokeWidth="2.8"
        strokeLinejoin="round"
      />
      <path
        d="M21 24 A 23 20 0 0 1 67 24 Z"
        fill="rgba(255, 253, 249, 0.58)"
        stroke={DRINK_BAR_PALETTE.OUTLINE}
        strokeWidth="2.4"
        strokeLinejoin="round"
      />
      <rect
        x="18"
        y="23"
        width="52"
        height="6"
        rx="3"
        fill="#FFFDF9"
        stroke={DRINK_BAR_PALETTE.OUTLINE}
        strokeWidth="2.4"
      />
    </svg>
  );
};
