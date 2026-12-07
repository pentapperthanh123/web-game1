import React, { useState } from 'react';
import { Crown, User } from 'lucide-react';
import { useAvatarSrc } from './useAvatarSrc';

type DonorAvatarBadgeProps = {
  nickname: string;
  avatarUrl?: string;
  sizePx?: number;
  hasCrown?: boolean;
  borderColor?: string;
  bgColor?: string;
};

/** Circular avatar badge with optional royal crown overlay and safe fallback when no photo URL exists. */
export const DonorAvatarBadge: React.FC<DonorAvatarBadgeProps> = ({
  nickname,
  avatarUrl,
  sizePx = 28,
  hasCrown = false,
  borderColor = '#3B2820',
  bgColor = '#FFF1C2',
}) => {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const src = useAvatarSrc(avatarUrl);
  const showPhoto = Boolean(src && failedUrl !== avatarUrl);
  const initial = nickname.trim().charAt(0).toUpperCase();

  return (
    <span
      className="relative inline-flex shrink-0 items-center justify-center rounded-full"
      style={{ width: sizePx, height: sizePx }}
    >
      <span
        className="w-full h-full rounded-full overflow-hidden flex items-center justify-center border-[2px] shadow-[0_1.5px_0_rgba(59,40,32,0.28)]"
        style={{ borderColor, backgroundColor: bgColor }}
      >
        {showPhoto ? (
          <img
            src={src}
            alt={nickname}
            referrerPolicy="no-referrer"
            draggable={false}
            onError={() => setFailedUrl(avatarUrl ?? null)}
            className="w-full h-full object-cover rounded-full block"
          />
        ) : initial ? (
          <span className="font-black text-[11px] text-[#3B2820] leading-none">{initial}</span>
        ) : (
          <User className="w-3.5 h-3.5 text-[#3B2820]" strokeWidth={2.5} />
        )}
      </span>
      {hasCrown && (
        <span
          aria-hidden="true"
          className="absolute -top-[6px] -right-[4px] w-[14px] h-[14px] rounded-full bg-[#FFD24A] border-[1.6px] border-[#3B2820] flex items-center justify-center shadow-[0_1px_0_#3B2820]"
        >
          <Crown className="w-[8px] h-[8px] text-[#3B2820]" strokeWidth={2.8} />
        </span>
      )}
    </span>
  );
};
