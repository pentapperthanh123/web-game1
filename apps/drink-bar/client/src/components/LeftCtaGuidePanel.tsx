import React, { useEffect, useState } from 'react';
import { MessageCircle, Music, UserPlus, type LucideIcon } from 'lucide-react';
import { MENU_TAB_CYCLE_MS } from '@shared/config';
import { DrinkProductThumb } from '@shared/DrinkProductThumb';
import { getDanceDisplayName, getMessages } from '@shared/i18n';
import { DRINK_CATEGORIES, getRecipesByCategory } from '@shared/recipes';
import { getDrinkBarTheme, type ThemeBoardCapVariant } from '@shared/themes';
import { ToppingProductThumb } from '@shared/ToppingProductThumb';
import { TOPPING_LIST } from '@shared/toppings';
import type { DanceStyle } from '@shared/types';
import { useDrinkBarStore } from '../store/drinkBarStore';
// Real TikTok gift icons (1 / 5 / 10 coins), bundled so the stage never depends on TikTok's CDN
import GIFT_IMAGE_ROSE from '@shared/assets/gifts/rose.webp';
import GIFT_IMAGE_TIKTOK from '@shared/assets/gifts/tiktok.webp';
import GIFT_IMAGE_GG from '@shared/assets/gifts/gg.webp';
import GIFT_IMAGE_ICE_CREAM_CONE from '@shared/assets/gifts/ice-cream-cone.webp';
import GIFT_IMAGE_FINGER_HEART from '@shared/assets/gifts/finger-heart.webp';
import GIFT_IMAGE_DRIP_BREWING from '@shared/assets/gifts/drip-brewing.webp';

interface DanceGuideRow {
  style: DanceStyle;
  /** The real TikTok gift that starts this dance (see DANCE_CATALOG in shared/danceCatalog.ts). */
  giftImage: string;
  rowClass: string;
}

/** The active dances (same order as ACTIVE_DANCE_CATALOG). */
const DANCE_GUIDE_ROWS: readonly DanceGuideRow[] = [
  { style: 'heart_sway', giftImage: GIFT_IMAGE_ROSE, rowClass: 'bg-[#FFF2F6] text-[#9E3A5A]' },
  { style: 'hay_hay', giftImage: GIFT_IMAGE_TIKTOK, rowClass: 'bg-[#EAF7FB] text-[#1E6A7E]' },
  { style: 'lang_la', giftImage: GIFT_IMAGE_GG, rowClass: 'bg-[#EDF8E6] text-[#3F6B22]' },
  { style: 'apt', giftImage: GIFT_IMAGE_ICE_CREAM_CONE, rowClass: 'bg-[#FFEAF2] text-[#B02A62]' },
  { style: 'cuoi_ngua', giftImage: GIFT_IMAGE_FINGER_HEART, rowClass: 'bg-[#FFF3DF] text-[#8A4B0F]' },
  { style: 'super_spin', giftImage: GIFT_IMAGE_DRIP_BREWING, rowClass: 'bg-[#F9ECFF] text-[#802078]' },
];

const BOARD_OUTLINE = '#3B2820';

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

/** Soft scalloped chibi snow cap perched along a wall board's top edge (zero layout shift). */
const BoardSnowCap: React.FC = () => (
  <svg
    viewBox="0 0 200 18"
    preserveAspectRatio="none"
    fill="none"
    aria-hidden="true"
    className="pointer-events-none absolute -top-[7px] left-[3px] right-[3px] w-[calc(100%-6px)] h-[14px] z-20 overflow-visible"
  >
    <path
      d="M4 9 C4 2.5, 16 1, 30 1.5 L170 1.5 C184 1, 196 2.5, 196 9 C196 13, 187 14, 182 11 C177 15.5, 164 15.5, 158 10.5 C151 15, 136 14.5, 129 9.8 C122 14, 108 14.5, 100 10 C92 14.5, 78 14, 71 9.8 C64 14.5, 49 15, 42 10.5 C36 15.5, 23 15.5, 18 11 C13 14, 4 13, 4 9 Z"
      fill="#FFFFFF"
      stroke={BOARD_OUTLINE}
      strokeWidth="2.3"
      strokeLinejoin="round"
    />
    <path
      d="M16 4.8 L184 4.8"
      stroke="#E9F3FC"
      strokeWidth="2.2"
      strokeLinecap="round"
    />
  </svg>
);

/** Delicate peach-blossom & gold-petal garland along a wall board's top edge. */
const BoardTetBlossomCap: React.FC = () => (
  <svg
    viewBox="0 0 200 18"
    preserveAspectRatio="none"
    fill="none"
    aria-hidden="true"
    className="pointer-events-none absolute -top-[7px] left-[3px] right-[3px] w-[calc(100%-6px)] h-[14px] z-20 overflow-visible"
  >
    <path d="M12 10 Q100 3 188 10" stroke="#7A4E38" strokeWidth="2.4" strokeLinecap="round" />
    <circle cx="28" cy="7" r="4.5" fill="#FF9EB5" stroke={BOARD_OUTLINE} strokeWidth="1.8" />
    <circle cx="28" cy="7" r="1.7" fill="#F6C85F" />
    <circle cx="100" cy="4.5" r="5" fill="#FFE89E" stroke={BOARD_OUTLINE} strokeWidth="1.8" />
    <circle cx="100" cy="4.5" r="1.9" fill="#DF5550" />
    <circle cx="172" cy="7" r="4.5" fill="#FF9EB5" stroke={BOARD_OUTLINE} strokeWidth="1.8" />
    <circle cx="172" cy="7" r="1.7" fill="#F6C85F" />
  </svg>
);

const BOARD_CAP_COMPONENTS: Partial<Record<ThemeBoardCapVariant, React.FC>> = {
  snow: BoardSnowCap,
  tet_blossom: BoardTetBlossomCap,
};

interface CafeBoardProps {
  title: string;
  Icon: LucideIcon;
  iconClass?: string;
  iconColor?: string;
  /** Top and bottom colors of the header strip gradient. */
  headerFrom: string;
  headerTo: string;
  bodyFrom: string;
  bodyTo: string;
  dashedBorderColor: string;
  boardCap?: ThemeBoardCapVariant;
  size?: 'sm' | 'md';
  /** Tight body: thinner padding and no stitched inner border (for boards whose rows carry their own outline). */
  isCompactBody?: boolean;
  /** Temporary golden border flash when a viewer unlocks full toppings. */
  isHighlighted?: boolean;
  children: React.ReactNode;
}

/** Shared café wall-board look: cream body, colored header strip, stitched inner border, cartoon outline. */
const CafeBoard: React.FC<CafeBoardProps> = ({
  title,
  Icon,
  iconClass = '',
  iconColor,
  headerFrom,
  headerTo,
  bodyFrom,
  bodyTo,
  dashedBorderColor,
  boardCap = 'none',
  size = 'md',
  isCompactBody = false,
  isHighlighted = false,
  children,
}) => {
  const isSmall = size === 'sm';
  const BoardCapOverlay = BOARD_CAP_COMPONENTS[boardCap];
  const frameHighlightClass = isHighlighted
    ? 'ring-[3px] ring-[#F7C95B] shadow-[0_0_16px_rgba(247,201,91,0.95),0_3px_0_#3B2820]'
    : 'shadow-[0_3px_0_#3B2820,0_8px_14px_rgba(181,115,120,0.22)]';
  return (
    <div className="relative z-10">
      {BoardCapOverlay && <BoardCapOverlay />}
      <div
        className={`relative rounded-[14px] border-[2.2px] border-[#3B2820] overflow-hidden transition-shadow duration-300 ${frameHighlightClass}`}
        style={{ backgroundImage: `linear-gradient(180deg, ${bodyFrom}, ${bodyTo})` }}
      >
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
            <Icon
              className={`${isSmall ? 'w-2 h-2' : 'w-3 h-3'} ${iconClass}`}
              style={iconColor ? { color: iconColor } : undefined}
              strokeWidth={2.8}
            />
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
            <span
              className="pointer-events-none absolute inset-[2.5px] rounded-[10px] border-[1.2px] border-dashed"
              style={{ borderColor: dashedBorderColor }}
            />
          )}
          <div className="relative">{children}</div>
        </div>
      </div>
    </div>
  );
};

export const LeftCtaGuidePanel: React.FC = () => {
  const language = useDrinkBarStore((s) => s.config.language);
  const themeId = useDrinkBarStore((s) => s.config.themeId);
  const activeMenuCategory = useDrinkBarStore((s) => s.activeMenuCategory);
  const menuTabHoldUntil = useDrinkBarStore((s) => s.menuTabHoldUntil);
  const toppingBoardFlashUntil = useDrinkBarStore((s) => s.toppingBoardFlashUntil);
  const advanceMenuCategory = useDrinkBarStore((s) => s.advanceMenuCategory);
  const [isToppingFlashing, setIsToppingFlashing] = useState(false);
  const msg = getMessages(language);
  const theme = getDrinkBarTheme(themeId);
  const boardCap = theme.slots.boardCap;

  useEffect(() => {
    const remainingFlashMs = toppingBoardFlashUntil - Date.now();
    if (remainingFlashMs <= 0) {
      setIsToppingFlashing(false);
      return undefined;
    }
    setIsToppingFlashing(true);
    const timerId = window.setTimeout(() => {
      setIsToppingFlashing(false);
    }, remainingFlashMs);
    return () => window.clearTimeout(timerId);
  }, [toppingBoardFlashUntil]);

  // Auto-flip through the tabs while keeping any controller-selected category visible for the hold window
  useEffect(() => {
    const remainingHoldMs = menuTabHoldUntil - Date.now();
    const delayMs =
      remainingHoldMs > MENU_TAB_CYCLE_MS ? remainingHoldMs : MENU_TAB_CYCLE_MS;
    const timerId = window.setTimeout(() => {
      advanceMenuCategory();
    }, delayMs);
    return () => window.clearTimeout(timerId);
  }, [activeMenuCategory, menuTabHoldUntil, advanceMenuCategory]);

  const foundIndex = DRINK_CATEGORIES.findIndex((cat) => cat.id === activeMenuCategory);
  const slideIndex = foundIndex >= 0 ? foundIndex : 0;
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
            iconColor={theme.palette.menuIconColor}
            headerFrom={theme.palette.menuHeaderFrom}
            headerTo={theme.palette.menuHeaderTo}
            bodyFrom={theme.palette.boardBodyFrom}
            bodyTo={theme.palette.boardBodyTo}
            dashedBorderColor={theme.palette.boardDashedBorder}
            boardCap={boardCap}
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
                  const displayLabel =
                    language === 'EN' ? recipe.shortNameEn : recipe.menuCommand;
                  const labelSizeClass =
                    displayLabel.length > 13 ? 'text-[9.5px]' : 'text-[10.8px]';
                  return (
                    <div
                      key={recipe.id}
                      className="flex items-center justify-start gap-1 px-1 rounded-[8px] overflow-hidden h-[36px] border border-[#3B2820]/15"
                      style={{ backgroundColor: activeCategory.pillBg }}
                    >
                      <span className="w-[22px] h-[32px] shrink-0 flex items-center justify-center">
                        <DrinkProductThumb recipeId={recipe.id} alt={displayLabel} tight />
                      </span>
                      {/* Nunito: Fredoka has no Vietnamese glyphs, so accented names would lose their marks */}
                      <span
                        className={`font-black ${labelSizeClass} tracking-tight text-[#3B2820] leading-[1.15] break-words line-clamp-2 min-w-0`}
                      >
                        {displayLabel}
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
            headerFrom={theme.palette.toppingHeaderFrom}
            headerTo={theme.palette.toppingHeaderTo}
            bodyFrom={theme.palette.boardBodyFrom}
            bodyTo={theme.palette.boardBodyTo}
            dashedBorderColor={theme.palette.boardDashedBorder}
            size="sm"
            isHighlighted={isToppingFlashing}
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

              <div
                className="rounded-[7px] border-[1.2px] border-dashed px-1.5 py-[2.5px] text-center transition-colors duration-300"
                style={{
                  backgroundColor: theme.palette.headerBadgeBg,
                  borderColor: theme.palette.boardDashedBorder,
                }}
              >
                <p
                  className="text-[7.5px] font-black leading-[1.15]"
                  style={{ color: theme.palette.headerBadgeText }}
                >
                  {msg.ctaToppingUnlockHint}
                </p>
                <p
                  className="text-[6.7px] font-bold leading-[1.1] opacity-85 mt-[1px]"
                  style={{ color: theme.palette.headerBadgeText }}
                >
                  {msg.ctaToppingUnlockSubHint}
                </p>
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
          headerFrom={theme.palette.danceHeaderFrom}
          headerTo={theme.palette.danceHeaderTo}
          bodyFrom={theme.palette.boardBodyFrom}
          bodyTo={theme.palette.boardBodyTo}
          dashedBorderColor={theme.palette.boardDashedBorder}
          boardCap={boardCap}
          isCompactBody
        >
          {/* Each row: the real gift that starts the dance + the dance name (same names as the Admin buttons) */}
          <div className="space-y-[3px] leading-tight">
            {DANCE_GUIDE_ROWS.map(({ style, giftImage, rowClass }) => {
              const danceName = getDanceDisplayName(style, language);
              return (
                <div
                  key={style}
                  className={`rounded-full border border-[#3B2820]/35 pl-[2px] pr-2 py-[1px] flex items-center gap-1 ${rowClass}`}
                >
                  <img
                    src={giftImage}
                    alt={danceName}
                    draggable={false}
                    className="w-[26px] h-[26px] object-contain shrink-0 drop-shadow-[0_1px_1px_rgba(59,40,32,0.3)]"
                  />
                  <span className="truncate text-[11.5px] font-black tracking-tight leading-[1.3]">{danceName}</span>
                </div>
              );
            })}
          </div>
        </CafeBoard>
      </aside>
    </div>
  );
};
