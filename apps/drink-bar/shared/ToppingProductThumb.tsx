import React from 'react';
import type { ToppingId } from '@shared/types';

export const ToppingProductThumb: React.FC<{
  toppingId: ToppingId;
  className?: string;
  alt?: string;
}> = ({ toppingId, className = 'w-full h-full' }) => {
  return (
    <svg
      viewBox="0 0 38 38"
      className={`${className} overflow-visible select-none`}
      aria-hidden="true"
    >
      {toppingId === 'boba_pearls' && (
        <g>
          {/* Dessert Saucer */}
          <ellipse cx="19" cy="30" rx="14" ry="4" fill="#EBD6C0" stroke="#3B2820" strokeWidth="1.6" />
          {/* Glass Bowl */}
          <path
            d="M8 20 Q8 29 19 29 Q30 29 30 20 Z"
            fill="#FFFDF9"
            stroke="#3B2820"
            strokeWidth="1.8"
          />
          {/* Brown sugar syrup layer */}
          <path d="M10 22 Q10 28 19 28 Q28 28 28 22 Z" fill="#8B481E" fillOpacity="0.35" />
          {/* Glossy boba pearls */}
          <circle cx="13.5" cy="21.5" r="3.2" fill="#3B2318" stroke="#24140E" strokeWidth="1.2" />
          <circle cx="12.5" cy="20.5" r="0.9" fill="#FFFFFF" fillOpacity="0.8" />

          <circle cx="19" cy="22" r="3.4" fill="#3B2318" stroke="#24140E" strokeWidth="1.2" />
          <circle cx="18" cy="21" r="0.9" fill="#FFFFFF" fillOpacity="0.8" />

          <circle cx="24.5" cy="21.5" r="3.2" fill="#3B2318" stroke="#24140E" strokeWidth="1.2" />
          <circle cx="23.5" cy="20.5" r="0.9" fill="#FFFFFF" fillOpacity="0.8" />

          <circle cx="16" cy="17" r="3.2" fill="#4A2E23" stroke="#24140E" strokeWidth="1.2" />
          <circle cx="15" cy="16" r="0.9" fill="#FFFFFF" fillOpacity="0.8" />

          <circle cx="22" cy="17" r="3.2" fill="#4A2E23" stroke="#24140E" strokeWidth="1.2" />
          <circle cx="21" cy="16" r="0.9" fill="#FFFFFF" fillOpacity="0.8" />

          {/* Glass bowl rim reflection */}
          <path d="M10 20 Q19 22 28 20" stroke="#FFFFFF" strokeWidth="1.4" strokeLinecap="round" fill="none" />
        </g>
      )}

      {toppingId === 'jelly_cubes' && (
        <g>
          {/* Dessert Saucer */}
          <ellipse cx="19" cy="30" rx="14" ry="4" fill="#FFE5C7" stroke="#3B2820" strokeWidth="1.6" />
          {/* Glass Bowl */}
          <path
            d="M8 20 Q8 29 19 29 Q30 29 30 20 Z"
            fill="#FFFDF9"
            stroke="#3B2820"
            strokeWidth="1.8"
          />
          {/* Rainbow Jelly Cubes */}
          {/* Pink strawberry cube */}
          <rect x="10.5" y="18" width="6.5" height="6.5" rx="1.5" fill="#FFB6C1" stroke="#3B2820" strokeWidth="1.2" />
          <path d="M11.5 19.5 H13" stroke="#FFFFFF" strokeWidth="1" strokeLinecap="round" />

          {/* Yellow mango cube */}
          <rect x="21" y="18" width="6.5" height="6.5" rx="1.5" fill="#FFE680" stroke="#3B2820" strokeWidth="1.2" />
          <path d="M22 19.5 H23.5" stroke="#FFFFFF" strokeWidth="1" strokeLinecap="round" />

          {/* Green melon cube */}
          <rect x="15.8" y="20.5" width="6.5" height="6.5" rx="1.5" fill="#B4F0B4" stroke="#3B2820" strokeWidth="1.2" />
          <path d="M16.8 22 H18.3" stroke="#FFFFFF" strokeWidth="1" strokeLinecap="round" />

          {/* Blue coconut cube on top */}
          <rect x="15" y="14" width="7" height="7" rx="1.6" fill="#C8EBFF" stroke="#3B2820" strokeWidth="1.2" />
          <path d="M16.2 15.8 H18" stroke="#FFFFFF" strokeWidth="1.2" strokeLinecap="round" />
        </g>
      )}

      {toppingId === 'egg_pudding' && (
        <g>
          {/* Plate */}
          <ellipse cx="19" cy="29" rx="15" ry="4.5" fill="#FFFDF9" stroke="#3B2820" strokeWidth="1.8" />
          {/* Caramel pool */}
          <ellipse cx="19" cy="27" rx="12" ry="3" fill="#8B481E" fillOpacity="0.45" />

          {/* Golden Custard Dome */}
          <path
            d="M10 27 Q9 19 14 16 Q19 15 24 16 Q29 19 28 27 Z"
            fill="#FFDD6B"
            stroke="#3B2820"
            strokeWidth="1.8"
          />

          {/* Rich Caramel Cap on top */}
          <path
            d="M14 16 Q19 15 24 16 Q26 19 24 20 Q21 19 19 20 Q17 19 14 20 Q12 18 14 16 Z"
            fill="#8B481E"
            stroke="#3B2820"
            strokeWidth="1.4"
          />

          {/* Glossy highlight */}
          <ellipse cx="16" cy="18" rx="1.8" ry="1.2" fill="#FFFFFF" fillOpacity="0.85" />
          <circle cx="19" cy="23" r="1.1" fill="#FFFFFF" fillOpacity="0.7" />
        </g>
      )}

      {toppingId === 'aloe_chia' && (
        <g>
          {/* Saucer */}
          <ellipse cx="19" cy="30" rx="14" ry="4" fill="#D9F0F6" stroke="#3B2820" strokeWidth="1.6" />
          {/* Glass Bowl */}
          <path
            d="M8 20 Q8 29 19 29 Q30 29 30 20 Z"
            fill="#FFFDF9"
            stroke="#3B2820"
            strokeWidth="1.8"
          />
          {/* Translucent aloe cubes */}
          <rect x="11" y="19" width="6.5" height="6.5" rx="1.5" fill="#D5F5E3" stroke="#2D6A4F" strokeWidth="1.2" />
          <path d="M12 20.5 H14" stroke="#FFFFFF" strokeWidth="1" strokeLinecap="round" />

          <rect x="20.5" y="19" width="6.5" height="6.5" rx="1.5" fill="#D5F5E3" stroke="#2D6A4F" strokeWidth="1.2" />
          <path d="M21.5 20.5 H23.5" stroke="#FFFFFF" strokeWidth="1" strokeLinecap="round" />

          <rect x="15.5" y="15" width="7" height="7" rx="1.6" fill="#E8F8F0" stroke="#2D6A4F" strokeWidth="1.2" />
          <path d="M16.8 17 H19" stroke="#FFFFFF" strokeWidth="1.2" strokeLinecap="round" />

          {/* Chia seeds */}
          <circle cx="12" cy="16.5" r="1.1" fill="#2A1810" />
          <circle cx="26" cy="17" r="1.0" fill="#2A1810" />
          <circle cx="18" cy="24" r="1.1" fill="#2A1810" />
          <circle cx="24" cy="23.5" r="1.0" fill="#2A1810" />
          <circle cx="14.5" cy="22.5" r="0.9" fill="#2A1810" />
        </g>
      )}

      {toppingId === 'choco_drizzle' && (
        <g>
          {/* Saucer */}
          <ellipse cx="19" cy="30" rx="14" ry="4" fill="#E2C7B8" stroke="#3B2820" strokeWidth="1.6" />
          {/* Glass Bowl */}
          <path
            d="M8 20 Q8 29 19 29 Q30 29 30 20 Z"
            fill="#FFFDF9"
            stroke="#3B2820"
            strokeWidth="1.8"
          />
          {/* Vanilla scoop base */}
          <ellipse cx="19" cy="21" rx="9" ry="7" fill="#FFFDF7" stroke="#3B2820" strokeWidth="1.5" />

          {/* Chocolate Drizzle ribbons */}
          <path
            d="M11 20 Q15 16 19 20 Q23 15 27 21"
            fill="none"
            stroke="#3E1C12"
            strokeWidth="3.2"
            strokeLinecap="round"
          />
          <path
            d="M13 23 Q16 20 20 24 Q23 21 25 24"
            fill="none"
            stroke="#3E1C12"
            strokeWidth="2.4"
            strokeLinecap="round"
          />
          {/* Glossy chocolate highlight */}
          <path
            d="M12 19.5 Q15 16.5 18 19.5"
            fill="none"
            stroke="#7A3D22"
            strokeWidth="1.4"
            strokeLinecap="round"
          />
          <circle cx="20" cy="15" r="1.2" fill="#FFFFFF" fillOpacity="0.8" />
        </g>
      )}

      {toppingId === 'cream_swirl' && (
        <g>
          {/* Coaster */}
          <ellipse cx="19" cy="30" rx="14" ry="4" fill="#FFF4D6" stroke="#3B2820" strokeWidth="1.6" />

          {/* Swirl Base Tier */}
          <path
            d="M10 27 Q8 24 12 23 Q19 22 26 23 Q30 24 28 27 Z"
            fill="#FFF9E8"
            stroke="#3B2820"
            strokeWidth="1.8"
          />

          {/* Middle Swirl Tier */}
          <path
            d="M12 23 Q10 19 14 18 Q19 17 24 18 Q28 19 26 23 Z"
            fill="#FFFDF7"
            stroke="#3B2820"
            strokeWidth="1.8"
          />

          {/* Top Peak */}
          <path
            d="M14 18 Q19 9 20 12 Q21 15 24 18 Z"
            fill="#FFFFFF"
            stroke="#3B2820"
            strokeWidth="1.8"
          />

          {/* Cute Strawberry or Cherry on Top */}
          <circle cx="19" cy="10" r="2.8" fill="#FF5C77" stroke="#3B2820" strokeWidth="1.2" />
          <path d="M19 7.5 Q18 5.5 21 5" fill="none" stroke="#4D8B31" strokeWidth="1.2" strokeLinecap="round" />
        </g>
      )}

      {toppingId === 'fruit_slice' && (
        <g>
          {/* Saucer */}
          <ellipse cx="19" cy="30" rx="14" ry="4" fill="#FFE1C6" stroke="#3B2820" strokeWidth="1.6" />

          {/* Juicy Orange Slice */}
          <g transform="translate(13, 21)">
            {/* Orange rind */}
            <path d="M-8 0 A8 8 0 0 1 8 0 Z" fill="#FF7B25" stroke="#3B2820" strokeWidth="1.4" />
            {/* Orange pith */}
            <path d="M-6.8 0 A6.8 6.8 0 0 1 6.8 0 Z" fill="#FFE6B3" />
            {/* Orange pulp */}
            <path d="M-5.8 0 A5.8 5.8 0 0 1 5.8 0 Z" fill="#FFA500" stroke="#3B2820" strokeWidth="1" />
            {/* Spokes */}
            <line x1="0" y1="0" x2="-3.5" y2="-4" stroke="#FFE6B3" strokeWidth="0.9" />
            <line x1="0" y1="0" x2="0" y2="-5.5" stroke="#FFE6B3" strokeWidth="0.9" />
            <line x1="0" y1="0" x2="3.5" y2="-4" stroke="#FFE6B3" strokeWidth="0.9" />
          </g>

          {/* Peach Slice leaning behind */}
          <path
            d="M20 23 C22 13 30 15 28 23 Z"
            fill="#FFAA80"
            stroke="#3B2820"
            strokeWidth="1.4"
            strokeLinejoin="round"
          />
          <path
            d="M21 21 C23 15 27 16 26 21 Z"
            fill="#FFD2B8"
          />

          {/* Fresh Green Mint Leaf */}
          <path
            d="M17 14 C19 10 23 11 22 15 C20 16 17 15 17 14 Z"
            fill="#6BCB77"
            stroke="#3B2820"
            strokeWidth="1.2"
          />
        </g>
      )}

      {toppingId === 'sparkle_aura' && (
        <g>
          {/* Glowing Aura Ring */}
          <ellipse cx="19" cy="28" rx="14" ry="4" fill="#FFE8A3" stroke="#3B2820" strokeWidth="1.6" />

          {/* Golden VIP Crown */}
          <path
            d="M11 25 L10 16 L14.5 19 L19 13 L23.5 19 L28 16 L27 25 Z"
            fill="#FFD700"
            stroke="#3B2820"
            strokeWidth="1.6"
            strokeLinejoin="round"
          />
          <circle cx="10" cy="15.5" r="1.3" fill="#FF5C77" stroke="#3B2820" strokeWidth="0.9" />
          <circle cx="19" cy="12.5" r="1.6" fill="#48CAE4" stroke="#3B2820" strokeWidth="0.9" />
          <circle cx="28" cy="15.5" r="1.3" fill="#FF5C77" stroke="#3B2820" strokeWidth="0.9" />

          {/* Sparkles */}
          <path
            d="M7 14 L8 10 L12 9 L8 8 L7 4 L6 8 L2 9 L6 10 Z"
            fill="#FFF"
            stroke="#3B2820"
            strokeWidth="0.8"
          />
          <path
            d="M31 15 L32 12 L35 11 L32 10 L31 7 L30 10 L27 11 L30 12 Z"
            fill="#FFF"
            stroke="#3B2820"
            strokeWidth="0.8"
          />
        </g>
      )}
    </svg>
  );
};
