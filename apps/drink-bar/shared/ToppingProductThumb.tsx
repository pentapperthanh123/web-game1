import React from 'react';
import { TOPPING_SWATCH } from '@shared/toppings';
import type { ToppingId } from '@shared/types';

const OUTLINE = '#3B2820';
const SW = 1.7;

/** Glossy pearls piled in a little glass cup with syrup; color per pearl variant. */
const PearlCupArt: React.FC<{ fill: string; shine: string }> = ({ fill, shine }) => (
  <g>
    <path d="M7 15 L9.5 33 Q20 36.5 30.5 33 L33 15 Z" fill="#FFF8F0" stroke={OUTLINE} strokeWidth={SW} strokeLinejoin="round" />
    <path d="M8.6 26 L9.5 33 Q20 36.5 30.5 33 L31.4 26 Q20 29 8.6 26 Z" fill="#C9874E" fillOpacity="0.4" />
    {[
      [13, 28.5], [20, 30], [27, 28.5], [16.5, 23.5], [23.5, 23.5], [13, 18.5], [20, 18], [27, 18.5], [20, 12.5],
    ].map(([cx, cy]) => (
      <g key={`${cx}-${cy}`}>
        <circle cx={cx} cy={cy} r="3.6" fill={fill} stroke={OUTLINE} strokeWidth="1.2" />
        <circle cx={cx - 1.2} cy={cy - 1.2} r="1.1" fill={shine} fillOpacity="0.9" />
      </g>
    ))}
    <ellipse cx="20" cy="15" rx="13" ry="2.4" fill="none" stroke={OUTLINE} strokeWidth="1.2" strokeOpacity="0.45" />
  </g>
);

const BlackPearlsArt: React.FC = () => <PearlCupArt fill={TOPPING_SWATCH.boba_pearls.fill} shine="#FFFFFF" />;
const WhitePearlsArt: React.FC = () => <PearlCupArt fill={TOPPING_SWATCH.white_pearls.fill} shine="#FFFFFF" />;
const GoldenPearlsArt: React.FC = () => (
  <g>
    <PearlCupArt fill={TOPPING_SWATCH.golden_pearls.fill} shine="#FFF6D6" />
    <path d="M33 5 Q33.6 8.4 37 9 Q33.6 9.6 33 13 Q32.4 9.6 29 9 Q32.4 8.4 33 5 Z" fill="#FFD166" stroke={OUTLINE} strokeWidth="1" />
  </g>
);

/** Soft jelly cubes in a small cup; color per jelly topping. */
const JellyCupArt: React.FC<{ jelly: ToppingId }> = ({ jelly }) => (
  <g strokeLinejoin="round">
    <path d="M6 18 L8.5 33 Q20 36.5 31.5 33 L34 18 Z" fill="#FFF8F0" stroke={OUTLINE} strokeWidth={SW} />
    {[
      { x: 9.5, y: 22 },
      { x: 20, y: 22.5 },
      { x: 14.5, y: 11.5 },
    ].map(({ x, y }) => (
      <g key={`${x}-${y}`}>
        <rect x={x} y={y} width="11" height="11" rx="2.6" fill={TOPPING_SWATCH[jelly].fill} stroke={OUTLINE} strokeWidth="1.5" />
        <rect x={x + 1.2} y={y + 7.2} width="8.6" height="2.2" rx="1.1" fill={TOPPING_SWATCH[jelly].shade} fillOpacity="0.7" />
        <rect x={x + 1.8} y={y + 1.8} width="2.4" height="3.6" rx="1.1" fill="#FFFFFF" fillOpacity="0.85" />
      </g>
    ))}
  </g>
);

const PuddingJellyArt: React.FC = () => <JellyCupArt jelly="pudding_jelly" />;
const CoffeeJellyArt: React.FC = () => <JellyCupArt jelly="coffee_jelly" />;

/** Classic flan (bánh plan): custard body, glossy caramel top with drips, on a little plate. */
const FlanArt: React.FC = () => (
  <g strokeLinejoin="round">
    <ellipse cx="20" cy="33" rx="15.5" ry="3.6" fill="#F3E3D3" stroke={OUTLINE} strokeWidth={SW} />
    <path d="M10 31 L12.5 14 Q20 11 27.5 14 L30 31 Q20 34 10 31 Z" fill={TOPPING_SWATCH.egg_pudding.fill} stroke={OUTLINE} strokeWidth={SW} />
    <path
      d="M12.5 14 Q20 11 27.5 14 L28.2 18.5 Q26.6 21 25.6 18.6 Q24 22.6 22.2 18.8 Q20.6 20.6 19 18.9 Q17.4 22.4 15.6 18.8 Q14 21 12 18.2 Z"
      fill={TOPPING_SWATCH.egg_pudding.shade}
      stroke={OUTLINE}
      strokeWidth="1.4"
    />
    <ellipse cx="20" cy="13.6" rx="7.5" ry="1.8" fill="#C97236" />
    <rect x="13.5" y="22" width="2.4" height="6" rx="1.2" fill="#FFFFFF" fillOpacity="0.7" />
  </g>
);

const TOPPING_ART: Readonly<Record<ToppingId, React.FC>> = {
  boba_pearls: BlackPearlsArt,
  white_pearls: WhitePearlsArt,
  golden_pearls: GoldenPearlsArt,
  pudding_jelly: PuddingJellyArt,
  coffee_jelly: CoffeeJellyArt,
  egg_pudding: FlanArt,
};

/** Chibi-style topping icon (pastel fills, cocoa outline) used on the topping board and in admin. */
export const ToppingProductThumb: React.FC<{
  toppingId: ToppingId;
  className?: string;
  alt?: string;
}> = ({ toppingId, className = 'w-full h-full', alt }) => {
  const Art = TOPPING_ART[toppingId];
  return (
    <svg
      viewBox="0 0 40 40"
      className={`${className} overflow-visible select-none`}
      role={alt ? 'img' : undefined}
      aria-label={alt || undefined}
      aria-hidden={alt ? undefined : true}
    >
      <Art />
    </svg>
  );
};
