import React, { useEffect, useState } from 'react';
import { MessageCircle, Music, UserPlus, type LucideIcon } from 'lucide-react';
import { GIFT_TIER_THRESHOLDS, MENU_ORDER_SPOTLIGHT_MS, MENU_TAB_CYCLE_MS } from '@shared/config';
import { DrinkProductThumb } from '@shared/DrinkProductThumb';
import { getMessages } from '@shared/i18n';
import { DRINK_CATEGORIES, getRecipesByCategory, RECIPE_MAP } from '@shared/recipes';
import { ToppingProductThumb } from '@shared/ToppingProductThumb';
import { TOPPING_LIST } from '@shared/toppings';
import type { RecipeId } from '@shared/types';
import { useDrinkBarStore } from '../store/drinkBarStore';
// Real TikTok gift icons (1 / 5 / 10 / 20 coins), bundled so the stage never depends on TikTok's CDN
import GIFT_IMAGE_ROSE from '@shared/assets/gifts/rose.webp';
import GIFT_IMAGE_FINGER_HEART from '@shared/assets/gifts/finger-heart.webp';
import GIFT_IMAGE_ROSA from '@shared/assets/gifts/rosa.webp';
import GIFT_IMAGE_PERFUME from '@shared/assets/gifts/perfume.webp';

interface DanceGuideRow {
  labelKey: 'btnDanceSmall' | 'btnDanceMedium' | 'btnDanceLarge' | 'btnDanceSuper';
  /** Coin value that unlocks this dance (the tier minimum). */
  minValue: number;
  /** Real TikTok gift sold at exactly `minValue` coins, so viewers can picture what to send. */
  giftImage: string;
  giftNameKey: 'giftRoseName' | 'giftFingerHeartName' | 'giftRosaName' | 'giftPerfumeName';
  rowClass: string;
}

const DANCE_GUIDE_ROWS: readonly DanceGuideRow[] = [
  { labelKey: 'btnDanceSmall', minValue: GIFT_TIER_THRESHOLDS.SMALL_MIN, giftImage: GIFT_IMAGE_ROSE, giftNameKey: 'giftRoseName', rowClass: 'bg-[#FFF2F6] text-[#9E3A5A]' },
  { labelKey: 'btnDanceMedium', minValue: GIFT_TIER_THRESHOLDS.MEDIUM_MIN, giftImage: GIFT_IMAGE_FINGER_HEART, giftNameKey: 'giftFingerHeartName', rowClass: 'bg-[#E8F6FA] text-[#1E6A7E]' },
  { labelKey: 'btnDanceLarge', minValue: GIFT_TIER_THRESHOLDS.LARGE_MIN, giftImage: GIFT_IMAGE_ROSA, giftNameKey: 'giftRosaName', rowClass: 'bg-[#FFF4C8] text-[#8A5200]' },
  { labelKey: 'btnDanceSuper', minValue: GIFT_TIER_THRESHOLDS.SUPER_MIN, giftImage: GIFT_IMAGE_PERFUME, giftNameKey: 'giftPerfumeName', rowClass: 'bg-[#F9ECFF] text-[#802078]' },
];

const BOARD_OUTLINE = '#3B2820';
/** Pastel background of the MENU pill that was just ordered. */
const MENU_SPOTLIGHT_PILL_BG = '#FFE3EC';

interface WallSignHangerProps {
  width?: number;
  height?: number;
}

/** Nail + V-string that hangs a board from the wall. */
const WallSignHanger: React.FC<WallSignHangerProps> = ({ width = 42, height = 10 }) => (
  <svg
    width={width}
    height={height}
    viewBox="0 0 46 11"
    fill="none"
    aria-hidden="true"
    className="mx-auto -mb-[2px] block overflow-visible"
  >
    <path
      d="M10 10 L23 2.5 L36 10"
      stroke={BOARD_OUTLINE}
      strokeWidth="2.2"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <circle cx="23" cy="3" r="3" fill="#F7C95B" stroke={BOARD_OUTLINE} strokeWidth="2" />
  </svg>
);

interface BoardLinkStringsProps {
  /** Horizontal inset of each string from the lower board's edges. */
  insetPx: number;
  /** Visible string length between the two boards. */
  lengthPx: number;
}

const EYELET_CLASS = 'w-[7px] h-[7px] rounded-full bg-[#F7C95B] border-[1.6px] border-[#3B2820] shrink-0';

/** Two short strings with eyelets that hang a lower board from the bottom edge of the board above it. */
const BoardLinkStrings: React.FC<BoardLinkStringsProps> = ({ insetPx, lengthPx }) => (
  <div aria-hidden="true" className="relative w-full -my-[4px] z-20" style={{ height: lengthPx + 8 }}>
    {(['left', 'right'] as const).map((side) => (
      <span
        key={side}
        className="absolute top-0 bottom-0 flex flex-col items-center w-[7px]"
        style={{ [side]: insetPx }}
      >
        <span className={EYELET_CLASS} />
        <span className="flex-1 w-[2px] bg-[#3B2820] -my-[1px]" />
        <span className={EYELET_CLASS} />
      </span>
    ))}
  </div>
);

interface CafeBoardProps {
  title: string;
  Icon: LucideIcon;
  iconClass: string;
  /** Top and bottom colors of the header strip gradient. */
  headerFrom: string;
  headerTo: string;
  size?: 'sm' | 'md';
  /** Tight body: thinner padding and no stitched inner border (for boards whose rows carry their own outline). */
  isCompactBody?: boolean;
  children: React.ReactNode;
}

/** Shared café wall-board look: cream body, colored header strip, stitched inner border, cartoon outline. */
const CafeBoard: React.FC<CafeBoardProps> = ({
  title,
  Icon,
  iconClass,
  headerFrom,
  headerTo,
  size = 'md',
  isCompactBody = false,
  children,
}) => {
  const isSmall = size === 'sm';
  return (
    <div className="relative z-10 rounded-[14px] border-[2.2px] border-[#3B2820] bg-gradient-to-b from-[#FFFDF8] to-[#FFF4F7] shadow-[0_3px_0_#3B2820,0_8px_14px_rgba(181,115,120,0.22)] overflow-hidden">
      <div
        className={`relative flex items-center justify-center border-b-[2px] border-[#3B2820] ${
          isSmall ? 'gap-1 px-1 py-[4px]' : 'gap-1.5 px-2 py-[5px]'
        }`}
        style={{ backgroundImage: `linear-gradient(180deg, ${headerFrom}, ${headerTo})` }}
      >
        <span
          className={`rounded-full bg-[#FFFDF9] border-[1.6px] border-[#3B2820] flex items-center justify-center shrink-0 ${
            isSmall ? 'w-3.5 h-3.5' : 'w-[18px] h-[18px]'
          }`}
        >
          <Icon className={`${isSmall ? 'w-2 h-2' : 'w-3 h-3'} ${iconClass}`} strokeWidth={2.8} />
        </span>
        <span
          className={`font-display font-black text-[#3B2820] leading-none whitespace-nowrap ${
            isSmall ? 'text-[9px] tracking-tight' : 'text-[11.5px] tracking-wide'
          }`}
        >
          {title}
        </span>
        {/* Stitched seam along the header bottom */}
        <span className="pointer-events-none absolute left-1.5 right-1.5 bottom-[2px] border-b-[1.2px] border-dashed border-white/80" />
      </div>
      <div className={`relative ${isCompactBody ? 'p-[4px]' : 'p-[6px]'}`}>
        {!isCompactBody && (
          <span className="pointer-events-none absolute inset-[2.5px] rounded-[10px] border-[1.2px] border-dashed border-[#F7C6D7]" />
        )}
        <div className="relative">{children}</div>
      </div>
    </div>
  );
};

export const LeftCtaGuidePanel: React.FC = () => {
  const language = useDrinkBarStore((s) => s.config.language);
  const orderSpotlight = useDrinkBarStore((s) => s.menuOrderSpotlight);
  const [slideIndex, setSlideIndex] = useState<number>(0);
  const [spotlightRecipeId, setSpotlightRecipeId] = useState<RecipeId | null>(null);
  const msg = getMessages(language);

  // A fresh order (chat or Admin) jumps to its category tab and lights its pill
  useEffect(() => {
    if (!orderSpotlight) return undefined;
    const categoryIndex = DRINK_CATEGORIES.findIndex(
      (category) => category.id === RECIPE_MAP[orderSpotlight.recipeId]?.category
    );
    if (categoryIndex >= 0) setSlideIndex(categoryIndex);
    setSpotlightRecipeId(orderSpotlight.recipeId);
    const timerId = window.setTimeout(() => setSpotlightRecipeId(null), MENU_ORDER_SPOTLIGHT_MS);
    return () => window.clearTimeout(timerId);
  }, [orderSpotlight]);

  // Auto-flip through the tabs; paused while a pill is lit, restarted after every flip or jump
  useEffect(() => {
    if (spotlightRecipeId) return undefined;
    const timerId = window.setTimeout(() => {
      setSlideIndex((prev) => (prev + 1) % DRINK_CATEGORIES.length);
    }, MENU_TAB_CYCLE_MS);
    return () => window.clearTimeout(timerId);
  }, [slideIndex, spotlightRecipeId]);

  const activeCategory = DRINK_CATEGORIES[slideIndex] ?? DRINK_CATEGORIES[0];
  const categoryRecipes = getRecipesByCategory(activeCategory.id);
  const slideTitle = language === 'EN' ? activeCategory.slideTitleEn : activeCategory.slideTitleVi;

  return (
    <div aria-label="Order menu and dance guide" className="pointer-events-none">
      {/* Left column: Menu board on a wall nail; Topping board hangs from the Menu board on two strings.
          Every category has the same pill count and pills have a fixed height, so the Topping board never jumps between slides. */}
      <aside className="absolute top-[82px] left-[6px] w-[200px] z-10 flex flex-col items-center">
        <WallSignHanger width={42} height={10} />
        <div className="w-full">
          <CafeBoard
            title={msg.ctaOrderTitle}
            Icon={MessageCircle}
            iconClass="text-[#9E3A5A]"
            headerFrom="#FFDCE7"
            headerTo="#F8BCD0"
          >
            <div className="space-y-1">
              {/* Category name + slide dots */}
              <div
                className="flex items-center justify-between gap-1 rounded-full border-[1.4px] border-[#3B2820] pl-1.5 pr-1 py-[1px]"
                style={{ backgroundColor: activeCategory.headerBg }}
              >
                {/* Line height above 1: a clipped (truncate) line box would cut the Vietnamese marks off capitals */}
                <span className="inline-flex items-center gap-1 min-w-0 text-[11px] font-black text-[#3B2820] leading-[1.45]">
                  <span aria-hidden="true">{activeCategory.icon}</span>
                  <span className="truncate leading-[1.45]">{slideTitle}</span>
                </span>

                <div className="flex items-center gap-[1.5px] shrink-0" aria-hidden="true">
                  {DRINK_CATEGORIES.map((cat, idx) => {
                    const isActiveDot = idx === slideIndex;
                    return (
                      <span
                        key={cat.id}
                        className={`h-[5px] rounded-full border border-[#3B2820] transition-all duration-300 ${
                          isActiveDot ? 'w-[10px] bg-[#F48BA3]' : 'w-[5px] bg-[#FFFDF9]'
                        }`}
                      />
                    );
                  })}
                </div>
              </div>

              {/* Auto-sliding 2-column drink pills */}
              <div key={activeCategory.id} className="grid grid-cols-2 gap-[4px] animate-order-slide">
                {categoryRecipes.map((recipe) => {
                  const isSpotlit = recipe.id === spotlightRecipeId;
                  return (
                    <div
                      key={recipe.id}
                      className={`flex items-center justify-start gap-1 px-1 rounded-[8px] overflow-hidden h-[36px] ${
                        isSpotlit
                          ? 'border-[1.6px] border-[#E84A6F] animate-menu-spotlight'
                          : 'border border-[#3B2820]/15'
                      }`}
                      style={{ backgroundColor: isSpotlit ? MENU_SPOTLIGHT_PILL_BG : activeCategory.pillBg }}
                    >
                      <span className="w-[22px] h-[32px] shrink-0 flex items-center justify-center">
                        <DrinkProductThumb recipeId={recipe.id} alt={recipe.menuCommand} tight />
                      </span>
                      {/* Nunito: Fredoka has no Vietnamese glyphs, so accented names would lose their marks */}
                      <span className="font-black text-[11px] tracking-tight text-[#3B2820] leading-[1.15] break-words line-clamp-2 min-w-0">
                        {recipe.menuCommand}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          </CafeBoard>
        </div>

        {/* Left-aligned under the wider Menu board so it stays clear of the tea dispensers on the shelf */}
        <div className="w-[150px] self-start">
          <BoardLinkStrings insetPx={18} lengthPx={10} />
          <CafeBoard
            title={msg.ctaToppingTitle}
            Icon={UserPlus}
            iconClass="text-[#1E6A54]"
            headerFrom="#E3F6EC"
            headerTo="#BFE8D3"
            size="sm"
          >
            <div className="space-y-1">
              {/* Thumb + name (max 2 lines) so viewers know what to type */}
              <div className="flex flex-wrap justify-center gap-x-[3px] gap-y-[3px]">
                {TOPPING_LIST.map((topping) => {
                  const toppingName = language === 'VI' ? topping.nameVi : topping.nameEn;
                  return (
                    <div key={topping.id} className="w-[40px] flex flex-col items-center gap-[2px]">
                      <div className="w-[32px] h-[32px] rounded-[9px] bg-[#FFF8FA] border-[1.4px] border-[#3B2820] shadow-[0_1.5px_0_rgba(59,40,32,0.18)] flex items-center justify-center p-[2px] overflow-hidden">
                        <ToppingProductThumb toppingId={topping.id} alt={toppingName} className="w-full h-full" />
                      </div>
                      <span className="w-full text-center font-display font-black text-[7.2px] leading-[1.05] tracking-tight text-[#3B2820] line-clamp-2 break-words">
                        {toppingName}
                      </span>
                    </div>
                  );
                })}
              </div>

              <div className="rounded-[7px] bg-[#FFF2F6] border-[1.2px] border-dashed border-[#E84A6F]/55 px-1 py-[3px] text-center">
                <p className="text-[7.8px] font-black text-[#9E3A5A] leading-tight">{msg.ctaToppingUnlockHint}</p>
              </div>
            </div>
          </CafeBoard>
        </div>
      </aside>

      {/* Right wall-mounted board: dance guide */}
      <aside className="absolute top-[82px] right-[8px] w-[184px] z-10">
        <WallSignHanger width={46} height={11} />
        <CafeBoard
          title={msg.ctaDonateTitle}
          Icon={Music}
          iconClass="text-[#8A5200]"
          headerFrom="#FFF1BF"
          headerTo="#FAD878"
          isCompactBody
        >
          {/* Same names as the Admin dance buttons; each row pictures the real gift at that coin value */}
          <div className="space-y-[3px] leading-tight">
            {DANCE_GUIDE_ROWS.map(({ labelKey, minValue, giftImage, giftNameKey, rowClass }) => (
              <div
                key={labelKey}
                className={`rounded-full border border-[#3B2820]/35 pl-[2px] pr-[3px] py-[1px] flex items-center justify-between gap-1 ${rowClass}`}
              >
                <span className="flex items-center gap-[3px] text-[11.5px] font-black tracking-tight min-w-0">
                  <img
                    src={giftImage}
                    alt={msg[giftNameKey]}
                    draggable={false}
                    className="w-[26px] h-[26px] object-contain shrink-0 drop-shadow-[0_1px_1px_rgba(59,40,32,0.3)]"
                  />
                  <span className="truncate">{msg[labelKey]}</span>
                </span>
                <span className="shrink-0 min-w-[24px] text-center rounded-full bg-gradient-to-b from-[#FFF1C2] to-[#F7C95B] border border-[#3B2820]/60 px-1 py-[3px] text-[11px] font-black text-[#3B2820] leading-none">
                  {minValue}
                </span>
              </div>
            ))}
          </div>
        </CafeBoard>
      </aside>
    </div>
  );
};
