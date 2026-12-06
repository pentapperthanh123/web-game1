import React, { useEffect, useState } from 'react';
import { Crown, Gem, PartyPopper, Sparkles, Star, type LucideIcon } from 'lucide-react';
import { resolveSpectacleHitMs } from '@shared/giftStingers';
import { getMessages } from '@shared/i18n';
import type { GiftSpectacleKind } from '@shared/types';
import { useDrinkBarStore } from '../store/drinkBarStore';

/** Countdown refresh while a big-gift show runs. */
const COUNTDOWN_TICK_MS = 500;

type SpectacleTitleKey =
  | 'spectacleGoldenHour'
  | 'spectacleShopParty'
  | 'spectacleHonoraryOwner'
  | 'spectacleStarNight'
  | 'spectacleLegend';

const SPECTACLE_LOOK: Record<GiftSpectacleKind, { Icon: LucideIcon; pillClass: string; titleKey: SpectacleTitleKey }> = {
  GOLDEN_HOUR: { Icon: Sparkles, pillClass: 'bg-[#FFE799] text-[#7A4A00]', titleKey: 'spectacleGoldenHour' },
  SHOP_PARTY: { Icon: PartyPopper, pillClass: 'bg-[#FFD1E1] text-[#9E1F55]', titleKey: 'spectacleShopParty' },
  HONORARY_OWNER: { Icon: Crown, pillClass: 'bg-[#F3D5FF] text-[#6B1F8A]', titleKey: 'spectacleHonoraryOwner' },
  STAR_NIGHT: { Icon: Star, pillClass: 'bg-[#2B2260] text-[#FFE799]', titleKey: 'spectacleStarNight' },
  LEGEND: { Icon: Gem, pillClass: 'bg-[#FFD24A] text-[#5A2D00]', titleKey: 'spectacleLegend' },
};

/** Ribbon under the header while a big-gift show runs: "GIỜ VÀNG · Lan · 45s". Pops on the sting's hit. */
export const GiftSpectacleBanner: React.FC = () => {
  const language = useDrinkBarStore((s) => s.config.language);
  const spectacle = useDrinkBarStore((s) => s.giftSpectacle ?? null);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  useEffect(() => {
    setNowMs(Date.now());
    if (!spectacle || spectacle.until <= Date.now()) return undefined;
    const timer = window.setInterval(() => {
      const tickNow = Date.now();
      setNowMs(tickNow);
      if (tickNow >= spectacle.until) window.clearInterval(timer);
    }, COUNTDOWN_TICK_MS);
    // Exact re-render at the sting's hit (the countdown tick alone could pop up to half a second late)
    const hitDelayMs = spectacle.startedAt + resolveSpectacleHitMs(spectacle.kind) - Date.now();
    const hitTimer = hitDelayMs > 0 ? window.setTimeout(() => setNowMs(Date.now()), hitDelayMs) : undefined;
    return () => {
      window.clearInterval(timer);
      if (hitTimer !== undefined) window.clearTimeout(hitTimer);
    };
  }, [spectacle]);

  if (!spectacle || nowMs >= spectacle.until) return null;
  if (nowMs < spectacle.startedAt + resolveSpectacleHitMs(spectacle.kind)) return null;
  const msg = getMessages(language);
  const look = SPECTACLE_LOOK[spectacle.kind];
  const Icon = look.Icon;
  const secondsLeft = Math.max(0, Math.ceil((spectacle.until - nowMs) / 1000));

  return (
    <div className="absolute top-[48px] left-1/2 -translate-x-1/2 z-30 pointer-events-none">
      <div
        key={spectacle.startedAt}
        className={`animate-spectacle-pop inline-flex items-center gap-1.5 rounded-full border-[2px] border-[#3B2820] px-3 py-[5px] shadow-[0_2px_0_rgba(59,40,32,0.25)] whitespace-nowrap ${look.pillClass}`}
      >
        <Icon className="w-4 h-4 shrink-0" strokeWidth={2.6} />
        {/* Nunito (not Fredoka) so the Vietnamese marks render */}
        <span className="font-black text-[13px] tracking-wide leading-[1.3]">{msg[look.titleKey]}</span>
        <span className="text-[12px] font-black opacity-60">·</span>
        <span className="font-black text-[12.5px] leading-[1.3] max-w-[150px] truncate">{spectacle.nickname}</span>
        <span className="rounded-full bg-[#FFFDF9]/80 border border-[#3B2820]/30 px-1.5 text-[11px] font-black leading-[1.4]">
          {secondsLeft}s
        </span>
      </div>
    </div>
  );
};
