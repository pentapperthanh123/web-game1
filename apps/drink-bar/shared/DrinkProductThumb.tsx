import React from 'react';
import { FRUIT_ART_SEEDS, getFruitArt, type FruitArtSpec } from '@shared/fruitArt';
import { RECIPE_MAP } from '@shared/recipes';
import type { FruitGarnishType, RecipeId } from '@shared/types';

const ICE_CUBES: readonly { x: number; y: number; r: number }[] = [
  { x: 16, y: 24, r: -10 },
  { x: 25, y: 23, r: 12 },
  { x: 20, y: 29, r: -6 },
  { x: 16, y: 34, r: 14 },
  { x: 26, y: 33, r: -12 },
];

const BOBA_PEARLS: readonly { cx: number; cy: number }[] = [
  { cx: 18, cy: 44.5 },
  { cx: 23, cy: 45 },
  { cx: 28, cy: 44.5 },
  { cx: 20.5, cy: 40.5 },
  { cx: 25.5, cy: 40.5 },
];

const SODA_BUBBLES: readonly { cx: number; cy: number; r: number }[] = [
  { cx: 19, cy: 36, r: 1.1 },
  { cx: 26, cy: 32, r: 0.9 },
  { cx: 22, cy: 27, r: 1.2 },
  { cx: 27, cy: 38, r: 1.0 },
];

/** Rim garnish for fruits defined in FRUIT_ART (same shapes as the canvas renderer, ~9px across). */
const ThumbFruitArt: React.FC<{ art: FruitArtSpec }> = ({ art }) => {
  const outline = { stroke: '#3B2820', strokeWidth: 1.3, strokeLinejoin: 'round' as const };
  switch (art.shape) {
    case 'slice':
      return (
        <g transform="translate(32.5, 18)">
          <path d="M-4.6 0 A4.6 4.6 0 0 1 4.6 0 Z" fill={art.skin} {...outline} />
          <path d="M-3.4 0 A3.4 3.4 0 0 1 3.4 0 Z" fill={art.flesh} />
          {art.seed &&
            FRUIT_ART_SEEDS.slice(0, 3).map(([sx, sy], idx) => (
              <circle key={idx} cx={sx * 2.6} cy={sy * 2.4} r="0.45" fill={art.seed} />
            ))}
        </g>
      );
    case 'wheel':
      return (
        <g transform="translate(32.5, 17)">
          <circle r="4.1" fill={art.skin} {...outline} />
          <circle r="2.9" fill={art.flesh} />
          {art.seed &&
            FRUIT_ART_SEEDS.map(([sx, sy], idx) => <circle key={idx} cx={sx * 2.3} cy={sy * 2.3} r="0.45" fill={art.seed} />)}
        </g>
      );
    case 'leaf':
      return (
        <g transform="translate(32, 16.5)">
          <ellipse cx="-1.2" cy="0.6" rx="3.8" ry="1.9" transform="rotate(-32 -1.2 0.6)" fill={art.skin} {...outline} />
          <ellipse cx="1.8" cy="-1.2" rx="3" ry="1.6" transform="rotate(34 1.8 -1.2)" fill={art.flesh} {...outline} />
        </g>
      );
    case 'cluster':
      return (
        <g transform="translate(32.5, 17)">
          {(
            [
              [0, 2.4],
              [-1.6, 0.6],
              [1.6, 0.6],
              [0, -1.2],
            ] as const
          ).map(([bx, by], idx) => (
            <circle key={idx} cx={bx} cy={by} r="1.6" fill={idx % 2 === 0 ? art.skin : art.flesh} stroke="#3B2820" strokeWidth="0.9" />
          ))}
        </g>
      );
  }
};

const ThumbGarnish: React.FC<{ fruitType: FruitGarnishType; accentColor: string }> = ({
  fruitType,
  accentColor,
}) => {
  switch (fruitType) {
    case 'peach':
      return (
        <path
          d="M28 17 C31 11, 38 13, 36 19 Z"
          fill="#FF9D5C"
          stroke="#3B2820"
          strokeWidth="1.5"
          strokeLinejoin="round"
        />
      );
    case 'lime':
      return (
        <g transform="translate(32.5, 17)">
          <circle r="4.1" fill="#7FB86B" stroke="#3B2820" strokeWidth="1.4" />
          <circle r="2.6" fill="#D9F0C7" />
        </g>
      );
    case 'orange':
      return (
        <g transform="translate(32.5, 17)">
          <circle r="4.2" fill="#FF6E14" stroke="#3B2820" strokeWidth="1.4" />
          <circle r="2.7" fill="#FFE0A3" />
        </g>
      );
    case 'watermelon':
      return (
        <g transform="translate(32, 17.5)">
          <path d="M-4.5 1.5 L4.5 1.5 L0 -5 Z" fill="#FF5C6C" stroke="#3B2820" strokeWidth="1.3" strokeLinejoin="round" />
          <path d="M-4.5 1.5 L4.5 1.5" stroke="#4E9A46" strokeWidth="2.1" strokeLinecap="round" />
        </g>
      );
    case 'avocado':
      return (
        <g transform="translate(32.5, 17)">
          <circle r="4" fill="#679938" stroke="#3B2820" strokeWidth="1.4" />
          <circle r="2.5" fill="#C7E896" />
        </g>
      );
    case 'mango':
      return (
        <path
          d="M28 17.5 C31 11, 38 12.5, 36 18.5 Z"
          fill="#FFB838"
          stroke="#3B2820"
          strokeWidth="1.4"
          strokeLinejoin="round"
        />
      );
    case 'berry':
      return (
        <g transform="translate(32.5, 16.8)">
          <circle r="3.6" fill={accentColor} stroke="#3B2820" strokeWidth="1.3" />
          <ellipse cx="2.5" cy="-3.2" rx="2" ry="1.1" fill="#7FB86B" stroke="#3B2820" strokeWidth="0.9" />
        </g>
      );
    case 'blueberry':
      return (
        <g transform="translate(32, 16.8)">
          <circle cx="-1.5" cy="0.5" r="2.6" fill="#5042A8" stroke="#3B2820" strokeWidth="1.2" />
          <circle cx="2" cy="0.2" r="2.6" fill="#6E8CE8" stroke="#3B2820" strokeWidth="1.2" />
          <ellipse cx="1.8" cy="-3" rx="2" ry="1.1" fill="#7FB86B" stroke="#3B2820" strokeWidth="0.9" />
        </g>
      );
    case 'passion':
      return (
        <g transform="translate(32.5, 17)">
          <circle r="4.1" fill="#6B385C" stroke="#3B2820" strokeWidth="1.3" />
          <circle r="2.7" fill="#F7C948" />
          <circle cx="-0.8" cy="-0.4" r="0.6" fill="#3B2820" />
          <circle cx="0.9" cy="0.6" r="0.6" fill="#3B2820" />
        </g>
      );
    case 'lychee':
      return (
        <g transform="translate(32.5, 17)">
          <circle r="3.9" fill="#FFFDF9" stroke="#3B2820" strokeWidth="1.3" />
          <circle cx="-1" cy="-0.5" r="1.4" fill="#FDE4EC" />
          <ellipse cx="2.5" cy="-3.2" rx="1.9" ry="1.0" fill="#7FB86B" stroke="#3B2820" strokeWidth="0.9" />
        </g>
      );
    case 'guava':
      return (
        <g transform="translate(32.5, 17)">
          <circle r="4.1" fill="#7FB86B" stroke="#3B2820" strokeWidth="1.3" />
          <circle r="2.8" fill="#F9A8B8" />
        </g>
      );
    default: {
      const art = getFruitArt(fruitType);
      return art ? <ThumbFruitArt art={art} /> : null;
    }
  }
};

export const DetailedDrinkCupSvg: React.FC<{
  recipeId: RecipeId;
  className?: string;
  tight?: boolean;
}> = ({ recipeId, className = 'w-full h-full', tight = false }) => {
  const recipe = RECIPE_MAP[recipeId];
  const clipId = `drink-thumb-clip-${recipeId}${tight ? '-tight' : ''}`;
  const { layers } = recipe;
  const hasTwoLayers = Boolean(layers.topColor);
  const bottomFrac = layers.bottomRatio ?? 0.45;
  const liquidTopY = 19;
  const liquidBottomY = 50;
  const liquidSpan = liquidBottomY - liquidTopY;
  const splitY = liquidBottomY - liquidSpan * bottomFrac;

  return (
    <svg
      viewBox={tight ? '9 7 30 46' : '0 0 46 54'}
      className={`${className} overflow-visible select-none`}
      aria-hidden="true"
    >
      <defs>
        <clipPath id={clipId}>
          <path d="M12 18 H34 L31 46 Q30 49 26 49 H20 Q16 49 15 46 Z" />
        </clipPath>
      </defs>

      {/* Wooden coaster base */}
      <ellipse
        cx="23"
        cy="49.5"
        rx="12.5"
        ry="2.6"
        fill="#E8B584"
        stroke="#3B2820"
        strokeWidth="1.6"
      />

      {/* Glass backdrop */}
      <path
        d="M12 18 H34 L31 46 Q30 49 26 49 H20 Q16 49 15 46 Z"
        fill="#FFFDF9"
      />

      {/* Clipped liquid layers, tiger stripes, boba, fizz, and floating ice cubes */}
      <g clipPath={`url(#${clipId})`}>
        {hasTwoLayers ? (
          <>
            <rect x="10" y={splitY - 1} width="26" height={liquidBottomY - splitY + 2} fill={layers.bottomColor} />
            <rect x="10" y={liquidTopY} width="26" height={Math.max(2, splitY - liquidTopY)} fill={layers.topColor} />
            {layers.foamColor && (
              <rect x="10" y="18" width="26" height="4.2" fill={layers.foamColor} />
            )}
          </>
        ) : (
          <>
            <rect x="10" y="19" width="26" height="31" fill={layers.bottomColor} />
            <rect
              x="10"
              y="39"
              width="26"
              height="11"
              fill={recipe.accentColor}
              fillOpacity="0.28"
            />
            {recipe.hasCreamCap && (
              <rect
                x="10"
                y="18"
                width="26"
                height="5.2"
                fill={layers.foamColor ?? recipe.secondaryColor}
              />
            )}
          </>
        )}

        {/* Brown sugar top rim collar & crisscrossing tiger-stripe drips */}
        {recipe.hasTigerStripe && (
          <g>
            <path
              d="M11 21 H35 V26 Q30 29 27 25 Q23 30 19 25 Q15 29 11 26 Z"
              fill="#7A3812"
              fillOpacity="0.88"
            />
            <g fill="none" stroke="#9B4C1A" strokeWidth="2.8" strokeLinecap="round" opacity="0.38">
              <path d="M14 25 C17 31, 13 37, 15 44" />
              <path d="M19 25 C25 32, 18 37, 21 45" />
              <path d="M26 25 C21 32, 27 38, 24 46" />
              <path d="M32 25 C29 31, 32 37, 30 44" />
            </g>
            <g fill="none" stroke="#682C0C" strokeWidth="1.6" strokeLinecap="round" opacity="0.9">
              <path d="M14 25 C17 31, 13 37, 15 44" />
              <path d="M19 25 C25 32, 18 37, 21 45" />
              <path d="M26 25 C21 32, 27 38, 24 46" />
              <path d="M32 25 C29 31, 32 37, 30 44" />
            </g>
            <rect x="10" y="42" width="26" height="8" fill="#7A3812" fillOpacity="0.38" />
          </g>
        )}

        {/* Soda sparkling bubbles */}
        {recipe.recipeType === 'soda' &&
          SODA_BUBBLES.map((b, i) => (
            <circle
              key={i}
              cx={b.cx}
              cy={b.cy}
              r={b.r}
              fill="#FFFFFF"
              fillOpacity="0.85"
            />
          ))}

        {/* Floating crystal ice cubes (omitted on creamy smoothies for smooth blend silhouette) */}
        {!recipe.isSmoothie &&
          ICE_CUBES.map((cube, idx) => (
            <g
              key={idx}
              transform={`translate(${cube.x}, ${cube.y}) rotate(${cube.r})`}
            >
              <rect
                x="-2.3"
                y="-2.3"
                width="4.6"
                height="4.6"
                rx="1.1"
                fill="rgba(255, 255, 255, 0.56)"
                stroke="rgba(59, 40, 32, 0.28)"
                strokeWidth="0.7"
              />
            </g>
          ))}

        {/* Glossy boba pearls */}
        {recipe.hasBoba &&
          BOBA_PEARLS.map((p, idx) => (
            <circle
              key={idx}
              cx={p.cx}
              cy={p.cy}
              r="2.1"
              fill="#3B2318"
              stroke="#24140E"
              strokeWidth="0.6"
            />
          ))}
      </g>

      {/* Rim fruit garnish */}
      {recipe.hasFruitGarnish && (
        <ThumbGarnish fruitType={recipe.fruitType} accentColor={recipe.accentColor} />
      )}

      {/* Vertical glass reflection */}
      <rect x="15" y="22" width="2.2" height="21" rx="1.1" fill="rgba(255, 255, 255, 0.52)" />

      {/* Cup outline */}
      <path
        d="M12 18 H34 L31 46 Q30 49 26 49 H20 Q16 49 15 46 Z"
        fill="none"
        stroke="#3B2820"
        strokeWidth="1.9"
        strokeLinejoin="round"
      />

      {/* Clear dome lid & snap rim */}
      <path
        d="M12 18 A11 9.5 0 0 1 34 18 Z"
        fill="rgba(255, 253, 249, 0.58)"
        stroke="#3B2820"
        strokeWidth="1.8"
      />
      <path
        d="M15.5 14 A7.5 6 0 0 1 23 10.5"
        fill="none"
        stroke="rgba(255, 255, 255, 0.85)"
        strokeWidth="1.2"
        strokeLinecap="round"
      />
      <rect
        x="10.8"
        y="16.8"
        width="24.4"
        height="2.8"
        rx="1.4"
        fill="#FFFDF9"
        stroke="#3B2820"
        strokeWidth="1.6"
      />
    </svg>
  );
};

export const DrinkProductThumb: React.FC<{
  recipeId: RecipeId;
  alt?: string;
  className?: string;
  tight?: boolean;
}> = ({ recipeId, className = 'w-full h-full', tight = false }) => {
  return <DetailedDrinkCupSvg recipeId={recipeId} className={className} tight={tight} />;
};
