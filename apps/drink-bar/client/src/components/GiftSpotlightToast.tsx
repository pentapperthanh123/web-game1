import React, { useEffect, useState } from 'react';
import { Crown, Gift, Sparkles } from 'lucide-react';
import { GIFT_REWARD_LADDER, GIFT_SHOW_EFFECT_RULES } from '@shared/config';
import { getMessages } from '@shared/i18n';
import type { GiftSpectacleKind } from '@shared/types';
import { useDrinkBarStore } from '../store/drinkBarStore';
import { DonorAvatarBadge } from './DonorAvatarBadge';

const SPOTLIGHT_RANKS = {
  BIG_GIFT_MIN: 3,
  OWNER_CROWN_MIN: 5,
  MAX: GIFT_REWARD_LADDER.length,
  TOAST_EXPIRE_BUFFER_MS: 20,
} as const;

const SPOTLIGHT_POSITION_CLASS = {
  CENTER_BELOW_SHELF: 'top-[288px] left-1/2 -translate-x-1/2',
  UNDER_SPECTACLE_BANNER: 'top-[316px] left-[406px] -translate-x-1/2 max-w-[198px]',
} as const;

const SPOTLIGHT_THEME_BY_RANK: Readonly<Record<number, string>> = {
  1: 'bg-[#FFF5F8] text-[#7A2840]',
  2: 'bg-[#FFF1DF] text-[#7A4210]',
  3: 'bg-[#FFF4C8] text-[#734200]',
  4: 'bg-[#FFE0EE] text-[#8E1B4A]',
  5: 'bg-[#F5E1FF] text-[#5B1878]',
  6: 'bg-[#2B2260] text-[#FFE799]',
  7: 'bg-[#FFD24A] text-[#4A2200]',
};

function resolveSpectacleTitle(
  kind: GiftSpectacleKind | undefined,
  msg: ReturnType<typeof getMessages>
): string | null {
  if (!kind) return null;
  switch (kind) {
    case 'GOLDEN_HOUR':
      return msg.spectacleGoldenHour;
    case 'SHOP_PARTY':
      return msg.spectacleShopParty;
    case 'HONORARY_OWNER':
      return msg.spectacleHonoraryOwner;
    case 'STAR_NIGHT':
      return msg.spectacleStarNight;
    case 'LEGEND':
      return msg.spectacleLegend;
  }
}

function formatSpotlightSubline(
  giftName: string,
  showLabel: string | null,
  isBannerVisible: boolean
): string | null {
  if (isBannerVisible) {
    return giftName || null;
  }
  if (giftName && showLabel) return `${giftName} · ${showLabel}!`;
  if (showLabel) return `${showLabel}!`;
  if (giftName) return giftName;
  return null;
}

const SpotlightTierIcon: React.FC<{ rank: number }> = ({ rank }) => {
  if (rank >= SPOTLIGHT_RANKS.OWNER_CROWN_MIN) {
    return <Crown className="w-3 h-3 text-[#C47C0E] shrink-0" strokeWidth={2.8} />;
  }
  if (rank >= SPOTLIGHT_RANKS.BIG_GIFT_MIN) {
    return <Sparkles className="w-3 h-3 shrink-0" strokeWidth={2.6} />;
  }
  return <Gift className="w-3 h-3 shrink-0" strokeWidth={2.6} />;
};

/** Donor spotlight toast below the upper shelf showing avatar, gift and coins smoothly across combos. */
export const GiftSpotlightToast: React.FC = () => {
  const language = useDrinkBarStore((s) => s.config.language);
  const lastGiftEvent = useDrinkBarStore((s) => s.lastGiftEvent ?? null);
  const giftSpectacle = useDrinkBarStore((s) => s.giftSpectacle ?? null);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  useEffect(() => {
    const current = Date.now();
    if (!lastGiftEvent) return undefined;
    const remainingMs = lastGiftEvent.at + GIFT_SHOW_EFFECT_RULES.SPOTLIGHT_DURATION_MS - current;
    if (remainingMs <= 0) return undefined;
    setNowMs(current);
    const timer = window.setTimeout(
      () => setNowMs(Date.now()),
      remainingMs + SPOTLIGHT_RANKS.TOAST_EXPIRE_BUFFER_MS
    );
    return () => window.clearTimeout(timer);
  }, [lastGiftEvent?.id, lastGiftEvent?.at]);

  if (!lastGiftEvent) return null;
  if (nowMs >= lastGiftEvent.at + GIFT_SHOW_EFFECT_RULES.SPOTLIGHT_DURATION_MS) return null;

  const isSpectacleRunning = Boolean(giftSpectacle && nowMs < giftSpectacle.until);
  const msg = getMessages(language);
  const rank = Math.min(SPOTLIGHT_RANKS.MAX, Math.max(1, lastGiftEvent.rewardRank));
  const toneClass = SPOTLIGHT_THEME_BY_RANK[rank] ?? SPOTLIGHT_THEME_BY_RANK[1];
  const isBigGift = rank >= SPOTLIGHT_RANKS.BIG_GIFT_MIN;
  const showLabel = resolveSpectacleTitle(lastGiftEvent.spectacleKind, msg);
  const subline = formatSpotlightSubline(lastGiftEvent.giftName.trim(), showLabel, isSpectacleRunning);
  const positionClass = isSpectacleRunning
    ? SPOTLIGHT_POSITION_CLASS.UNDER_SPECTACLE_BANNER
    : SPOTLIGHT_POSITION_CLASS.CENTER_BELOW_SHELF;

  return (
    <div className={`absolute z-30 pointer-events-none ${positionClass}`}>
      <div
        key={lastGiftEvent.id}
        className={`animate-gift-spotlight inline-flex items-center gap-1.5 rounded-full border-[2px] border-[#3B2820] pl-1 pr-2.5 py-[2.5px] shadow-[0_2px_0_rgba(59,40,32,0.28)] whitespace-nowrap max-w-full overflow-hidden ${toneClass}`}
      >
        <DonorAvatarBadge
          nickname={lastGiftEvent.nickname}
          avatarUrl={lastGiftEvent.avatarUrl}
          sizePx={22}
          hasCrown={rank >= SPOTLIGHT_RANKS.OWNER_CROWN_MIN}
          borderColor={isBigGift ? '#D99526' : '#3B2820'}
        />
        <SpotlightTierIcon rank={rank} />
        <span className="font-black text-[11px] min-w-0 max-w-[78px] truncate">{lastGiftEvent.nickname}</span>
        <span className="rounded-full bg-[#FFFDF9]/85 border border-[#3B2820]/35 px-1.5 py-[1px] text-[9.5px] font-black text-[#3B2820] shrink-0">
          +{lastGiftEvent.coins} {msg.giftCoinsUnit}
        </span>
        {subline && !isSpectacleRunning && (
          <span className="text-[9.5px] font-extrabold opacity-85 min-w-0 max-w-[96px] truncate">
            · {subline}
          </span>
        )}
      </div>
    </div>
  );
};
