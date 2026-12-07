import React from 'react';
import type { LucideIcon } from 'lucide-react';
import type { ThemeBoardCapVariant } from '@shared/themes';

const BOARD_OUTLINE = '#3B2820';
const EYELET_CLASS = 'w-[7px] h-[7px] rounded-full bg-[#F7C95B] border-[1.6px] border-[#3B2820] shrink-0';

/** Nail + V-string that hangs a board from the wall. */
export const WallSignHanger: React.FC<{ width?: number; height?: number }> = ({
  width = 42,
  height = 10,
}) => (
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

/** Two short strings with eyelets that hang a lower board from the bottom edge of the board above it. */
export const BoardLinkStrings: React.FC<{ insetPx: number; lengthPx: number }> = ({
  insetPx,
  lengthPx,
}) => (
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
    <path d="M16 4.8 L184 4.8" stroke="#E9F3FC" strokeWidth="2.2" strokeLinecap="round" />
  </svg>
);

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

type CafeBoardProps = {
  title: string;
  Icon: LucideIcon;
  iconClass?: string;
  iconColor?: string;
  headerFrom: string;
  headerTo: string;
  bodyFrom: string;
  bodyTo: string;
  dashedBorderColor: string;
  boardCap?: ThemeBoardCapVariant;
  size?: 'sm' | 'md';
  isCompactBody?: boolean;
  isHighlighted?: boolean;
  children: React.ReactNode;
};

/** Shared café wall-board look: cream body, colored header strip, stitched inner border, cartoon outline. */
export const CafeBoard: React.FC<CafeBoardProps> = ({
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
            isSmall ? 'gap-1 px-1 py-[3.5px]' : 'gap-1.5 px-2 py-[4.5px]'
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
              isSmall ? 'text-[9.5px] tracking-tight' : 'text-[11.5px] tracking-wide'
            }`}
          >
            {title}
          </span>
          <span className="pointer-events-none absolute left-1.5 right-1.5 bottom-[2px] border-b-[1.2px] border-dashed border-white/80" />
        </div>
        <div className={`relative ${isCompactBody ? 'p-[4px]' : 'p-[5px]'}`}>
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
