import { LIKE_MILESTONES } from './config';
import type { Language } from './types';

/**
 * Counter bulletin ("📢 BẢNG TIN") and lobby sub-lines: a rotating line in the stream language plus a fixed
 * line in the other language, so international viewers can read how to order.
 * Keep these free of platform call-to-action words (no follow / share / donate wording).
 */
export const COUNTER_BULLETIN_TIMING = {
  /** Each ticker line stays this long. */
  ROTATE_MS: 5000,
  /** Cross-fade into the next line. */
  FADE_MS: 350,
} as const;

/** Like count that turns on the faster brewing (the SPEED_BOOST like milestone). */
const SPEED_BOOST_LIKES = LIKE_MILESTONES.find((milestone) => milestone.kind === 'SPEED_BOOST')?.threshold ?? 100;

export const COUNTER_BULLETIN_LABEL: Readonly<Record<Language, string>> = {
  VI: '📢 BẢNG TIN',
  EN: '📢 NEWS',
};

/** Line 1: rotates every ROTATE_MS. */
export const COUNTER_BULLETIN_TICKER: Readonly<Record<Language, readonly string[]>> = {
  VI: [
    'Gõ kèm topping, ít đá, không đá để pha đúng gu của bạn!',
    'Món mới: Trà ổi hồng • Soda bạc hà • Sinh tố dừa • Ép thơm',
    `Thả tim đạt mốc ${SPEED_BOOST_LIKES} để quán bật chế độ pha siêu tốc!`,
  ],
  EN: [
    'Add toppings, less ice or no ice to get your drink just right!',
    'New: Pink Guava Tea • Mint Soda • Coconut Smoothie • Pineapple Juice',
    `Reach ${SPEED_BOOST_LIKES} hearts to switch the bar to turbo brewing!`,
  ],
};

/** Line 2: fixed, in the other language. */
export const COUNTER_BULLETIN_SUBLINE: Readonly<Record<Language, string>> = {
  VI: 'Type a drink in chat to order! (e.g. Matcha, Peach Tea, Boba)',
  EN: 'Gõ tên món vào chat để gọi nước! (vd: matcha, trà đào, trà sữa)',
};

/** Line 2 while orders are paused. */
export const COUNTER_BULLETIN_PAUSED_SUBLINE: Readonly<Record<Language, string>> = {
  VI: 'Orders are closed for now, finishing the last cups!',
  EN: 'Quán tạm ngưng nhận đơn, đang làm nốt ly cuối!',
};

/** Lobby card ("SẢNH CHỜ ĐANG MỞ"): small line under the hint, in the other language. */
export const LOBBY_IDLE_SUBLINE: Readonly<Record<Language, string>> = {
  VI: 'Type any drink name in chat to join the queue!',
  EN: 'Gõ tên món vào chat để xếp hàng nha!',
};
