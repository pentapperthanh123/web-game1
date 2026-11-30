import React, { useEffect, useState } from 'react';
import { Crown, Heart, MessageCircle, Music, Sparkles, Star, UserPlus, type LucideIcon } from 'lucide-react';
import { GAMEPLAY_LIMITS, GIFT_TIER_THRESHOLDS } from '@shared/config';
import { DrinkProductThumb } from '@shared/DrinkProductThumb';
import { getMessages } from '@shared/i18n';
import { DRINK_CATEGORIES, getRecipesByCategory } from '@shared/recipes';
import { ToppingProductThumb } from '@shared/ToppingProductThumb';
import { TOPPING_LIST } from '@shared/toppings';
import { useDrinkBarStore } from '../store/drinkBarStore';

interface DanceGuideRow {
  labelKey: 'btnDanceSmall' | 'btnDanceMedium' | 'btnDanceLarge' | 'btnDanceSuper';
  /** Gift value that unlocks this dance — shown as a bare number, without any gift wording or icon. */
  minValue: number;
  Icon: LucideIcon;
  rowClass: string;
  iconClass: string;
}

const DANCE_GUIDE_ROWS: readonly DanceGuideRow[] = [
  { labelKey: 'btnDanceSmall', minValue: GIFT_TIER_THRESHOLDS.SMALL_MIN, Icon: Heart, rowClass: 'bg-[#FFF2F6] text-[#9E3A5A]', iconClass: 'text-[#E84A6F] fill-[#F4A6BE]' },
  { labelKey: 'btnDanceMedium', minValue: GIFT_TIER_THRESHOLDS.MEDIUM_MIN, Icon: Sparkles, rowClass: 'bg-[#E8F6FA] text-[#1E6A7E]', iconClass: 'text-[#2E7E94]' },
  { labelKey: 'btnDanceLarge', minValue: GIFT_TIER_THRESHOLDS.LARGE_MIN, Icon: Crown, rowClass: 'bg-[#FFF4C8] text-[#8A5200]', iconClass: 'text-[#C47C0E]' },
  { labelKey: 'btnDanceSuper', minValue: GIFT_TIER_THRESHOLDS.SUPER_MIN, Icon: Star, rowClass: 'bg-[#F9ECFF] text-[#802078]', iconClass: 'text-[#C72BB8] fill-[#FAD02C]' },
];

const WallSignHanger: React.FC = () => (
  <svg
    width="46"
    height="11"
    viewBox="0 0 46 11"
    fill="none"
    aria-hidden="true"
    className="mx-auto -mb-[2px] block overflow-visible"
  >
    <path
      d="M10 10 L23 2.5 L36 10"
      stroke="#3B2820"
      strokeWidth="2.2"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <circle cx="23" cy="3" r="3" fill="#F7C95B" stroke="#3B2820" strokeWidth="2" />
  </svg>
);

export const LeftCtaGuidePanel: React.FC = () => {
  const language = useDrinkBarStore((s) => s.config.language);
  const [slideIndex, setSlideIndex] = useState<number>(0);
  const msg = getMessages(language);

  useEffect(() => {
    const timerId = window.setInterval(() => {
      setSlideIndex((prev) => (prev + 1) % DRINK_CATEGORIES.length);
    }, GAMEPLAY_LIMITS.CTA_SLIDE_INTERVAL_MS);

    return () => {
      window.clearInterval(timerId);
    };
  }, []);

  const activeCategory = DRINK_CATEGORIES[slideIndex] ?? DRINK_CATEGORIES[0];
  const categoryRecipes = getRecipesByCategory(activeCategory.id);
  const slideTitle = language === 'EN' ? activeCategory.slideTitleEn : activeCategory.slideTitleVi;

  return (
    <div aria-label="Order menu and dance guide" className="pointer-events-none">
      {/* Left Wall-Mounted Board: Auto-sliding 4-category menu (6.5s interval, exact fixed footprint) */}
      <aside className="absolute top-[92px] left-[8px] w-[184px] z-10">
        <WallSignHanger />
        <div className="rounded-[15px] border-[2.5px] border-[#3B2820] bg-[#FFFDF9]/98 shadow-[0_3.5px_0_#3B2820] overflow-hidden">
          <div className="px-2 py-[6px] bg-[#F8C8DC] border-b-[2px] border-[#3B2820] flex items-center justify-center gap-1.5">
            <span className="w-5 h-5 rounded-full bg-[#FFFDF9] border-[1.8px] border-[#3B2820] flex items-center justify-center shrink-0">
              <MessageCircle className="w-3 h-3 text-[#9E3A5A]" strokeWidth={2.8} />
            </span>
            <span className="font-display font-black text-[13px] tracking-wide text-[#3B2820] leading-none">
              {msg.ctaOrderTitle}
            </span>
          </div>

          <div className="p-1.5 space-y-1.5">
            {/* Category Header + 4 Slide Dots + Page Indicator */}
            <div
              className="flex items-center justify-between gap-1 rounded-[8px] border-[1.6px] border-[#3B2820]/70 px-1.5 py-[3px]"
              style={{ backgroundColor: activeCategory.headerBg }}
            >
              <span className="inline-flex items-center gap-1 text-[10px] font-black text-[#3B2820] leading-none truncate">
                <span aria-hidden="true">{activeCategory.icon}</span>
                <span className="truncate">{slideTitle}</span>
              </span>

              <div className="flex items-center gap-1 shrink-0">
                <span className="text-[8.5px] font-black text-[#5C4033] leading-none">
                  {slideIndex + 1}/{DRINK_CATEGORIES.length}
                </span>
                <div className="flex items-center gap-[2.5px]" aria-hidden="true">
                  {DRINK_CATEGORIES.map((cat, idx) => {
                    const isActiveDot = idx === slideIndex;
                    return (
                      <span
                        key={cat.id}
                        className={`h-[5px] rounded-full border border-[#3B2820] transition-all duration-300 ${
                          isActiveDot ? 'w-[10px] bg-[#3B2820]' : 'w-[5px] bg-[#FFFDF9]'
                        }`}
                      />
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Auto-sliding 2-Column Drink Pills (Border & bulky padding removed; text wraps cleanly without ellipsis truncation) */}
            <div key={activeCategory.id} className="grid grid-cols-2 gap-1 animate-order-slide">
              {categoryRecipes.map((recipe) => (
                <div
                  key={recipe.id}
                  className="flex items-center justify-start gap-1 px-1 py-0.5 rounded-[7px] overflow-hidden min-h-[30px]"
                  style={{ backgroundColor: activeCategory.pillBg }}
                >
                  <span className="w-[19px] h-[27px] shrink-0 flex items-center justify-center">
                    <DrinkProductThumb recipeId={recipe.id} alt={recipe.menuCommand} tight />
                  </span>
                  <span className="font-display font-black text-[9px] tracking-tight text-[#3B2820] leading-[1.1] break-words line-clamp-2 min-w-0">
                    {recipe.menuCommand}
                  </span>
                </div>
              ))}
            </div>

            <div className="rounded-[8px] bg-[#F9EFE2] border-[1.6px] border-[#3B2820]/45 px-1.5 py-1 text-center">
              <p className="text-[10px] font-black text-[#5C4033] leading-tight">
                {msg.ctaOrderCustomizeHint}
              </p>
            </div>
          </div>
        </div>
      </aside>

      {/* Left Wall-Mounted Board (Lower): Compact Topping Menu (w-[134px], pulled away from shelf/urn with clear breathing space) */}
      <aside className="absolute top-[278px] left-[6px] w-[134px] z-10">
        <WallSignHanger />
        <div className="rounded-[12px] border-[2.2px] border-[#3B2820] bg-[#FFFDF9]/98 shadow-[0_3px_0_#3B2820] overflow-hidden">
          <div className="px-1.5 py-[3px] bg-[#FCE397] border-b-[1.8px] border-[#3B2820] flex items-center justify-center gap-1">
            <span className="w-3.5 h-3.5 rounded-full bg-[#FFFDF9] border-[1.4px] border-[#3B2820] flex items-center justify-center shrink-0">
              <UserPlus className="w-2 h-2 text-[#8A5200]" strokeWidth={2.6} />
            </span>
            <span className="font-display font-black text-[9px] tracking-tight text-[#3B2820] leading-none whitespace-nowrap">
              {msg.ctaToppingTitle}
            </span>
          </div>

          <div className="p-1 space-y-1">
            <div className="grid grid-cols-4 gap-[2.5px]">
              {TOPPING_LIST.map((topping) => (
                <div
                  key={topping.id}
                  title={language === 'VI' ? topping.nameVi : topping.nameEn}
                  className="w-[28px] h-[28px] rounded-[7px] bg-[#FFF8FA] border-[1.4px] border-[#3B2820] shadow-[0_1px_0_rgba(59,40,32,0.14)] flex items-center justify-center p-0.5 overflow-hidden"
                >
                  <ToppingProductThumb
                    toppingId={topping.id}
                    alt={language === 'VI' ? topping.nameVi : topping.nameEn}
                    className="w-[22px] h-[22px]"
                  />
                </div>
              ))}
            </div>

            <div className="rounded-[5px] bg-[#FFF2F6] border-[1.2px] border-[#E84A6F]/45 px-1 py-0.5 text-center">
              <p className="text-[7.8px] font-black text-[#9E3A5A] leading-tight">
                {msg.ctaToppingUnlockHint}
              </p>
            </div>
          </div>
        </div>
      </aside>

      {/* Right Wall-Mounted Board: Balanced symmetrical width matching left board */}
      <aside className="absolute top-[92px] right-[8px] w-[184px] z-10">
        <WallSignHanger />
        <div className="rounded-[15px] border-[2.5px] border-[#3B2820] bg-[#FFFDF9]/98 shadow-[0_3.5px_0_#3B2820] overflow-hidden">
          <div className="px-2 py-[6px] bg-[#FCE397] border-b-[2px] border-[#3B2820] flex items-center justify-center gap-1.5">
            <span className="w-5 h-5 rounded-full bg-[#FFFDF9] border-[1.8px] border-[#3B2820] flex items-center justify-center shrink-0">
              <Music className="w-3 h-3 text-[#8A5200]" strokeWidth={2.8} />
            </span>
            <span className="font-display font-black text-[12px] tracking-wide text-[#3B2820] leading-none">
              {msg.ctaDonateTitle}
            </span>
          </div>

          {/* Same names as the Admin dance buttons; no gift tiers listed (TikTok restricts gift-solicitation overlays) */}
          <div className="p-1.5 space-y-1 leading-tight">
            {DANCE_GUIDE_ROWS.map(({ labelKey, minValue, Icon, rowClass, iconClass }) => (
              <div
                key={labelKey}
                className={`rounded-[8px] border-[1.8px] border-[#3B2820] pl-1.5 pr-1 py-[6px] shadow-[0_1.5px_0_rgba(59,40,32,0.14)] flex items-center justify-between gap-1 ${rowClass}`}
              >
                <span className="flex items-center gap-1 text-[10px] font-black tracking-tight min-w-0">
                  <Icon className={`w-3 h-3 shrink-0 ${iconClass}`} strokeWidth={2.6} />
                  <span className="truncate">{msg[labelKey]}</span>
                </span>
                <span className="shrink-0 min-w-[20px] text-center rounded-full bg-[#FFFDF9] border-[1.5px] border-[#3B2820] px-1 py-[1px] text-[9px] font-black text-[#3B2820] leading-none">
                  {minValue}
                </span>
              </div>
            ))}
          </div>
        </div>
      </aside>
    </div>
  );
};
