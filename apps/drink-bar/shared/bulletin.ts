import { LIKE_MILESTONES } from './config';
import { getSuggestedRecipeIdsForCategory, RECIPE_MAP } from './recipes';
import { TOPPING_MAP } from './toppings';
import type { DrinkCategoryId, Language, RecipeId, ToppingId } from './types';

/**
 * Counter bulletin ("📢 BẢNG TIN") priority queue & rotating bilingual slides.
 * Keep every visible phrase free of restricted CTA words (no Follow / Theo dõi / Share / Chia sẻ / Donate / Tặng quà / Subscribe).
 */
export const COUNTER_BULLETIN_TIMING = {
  /** Each default rotating slide remains visible for this duration when no high-priority alert is active. */
  ROTATE_MS: 7000,
  /** High-priority alerts (topping unlock or new order) stay visible for 4.5s before returning to the loop. */
  HIGH_PRIORITY_TTL_MS: 4500,
  /** Smooth opacity + vertical slide duration between bulletin messages. */
  TRANSITION_MS: 220,
  /** Subtle vertical travel distance (px) during slide transition inside the clipped plaque text box. */
  SLIDE_OFFSET_PX: 6,
  /** Cap queued high-priority items so burst orders never stall the bulletin minutes behind live chat. */
  MAX_PRIORITY_QUEUE: 5,
} as const;

/** Like count that enables super-fast brewing (SPEED_BOOST like milestone). */
export const SPEED_BOOST_LIKES =
  LIKE_MILESTONES.find((milestone) => milestone.kind === 'SPEED_BOOST')?.threshold ?? 100;

export interface BulletinPair {
  vi: string;
  en: string;
}

export interface BulletinPriorityEntry {
  id: string;
  /** Deduplication key (e.g. `unlock_<userId>`). */
  dedupeKey?: string;
  kind: 'UNLOCK' | 'ORDER';
  pair: BulletinPair;
}

export interface ActiveBulletinState {
  id: string;
  dedupeKey?: string;
  kind: 'UNLOCK' | 'ORDER';
  pair: BulletinPair;
  expiresAt: number;
}

export const COUNTER_BULLETIN_LABEL: Readonly<Record<Language, string>> = {
  VI: '📢 BẢNG TIN',
  EN: '📢 NEWS',
};

const STATIC_DEFAULT_SLIDES: readonly BulletinPair[] = [
  {
    vi: `💖 Thả tim đạt mốc ${SPEED_BOOST_LIKES} để bật pha siêu tốc!`,
    en: `Tap screen to ${SPEED_BOOST_LIKES} likes for super-fast mode!`,
  },
  {
    vi: '💬 Gõ tên món vào chat • Bấm (+) góc trên mở Topping',
    en: 'Type drink in chat • Tap (+) top-right for toppings',
  },
];

export const COUNTER_BULLETIN_PAUSED_PAIR: BulletinPair = {
  vi: 'Quán ngưng nhận đơn mới — làm nốt ly đang chờ rồi nghỉ live!',
  en: 'Orders are closed for now — finishing the last cups!',
};

/** Fallback subtitle on EmptyLobbyCard / shared subline helpers. */
export const COUNTER_BULLETIN_SUBLINE: Readonly<Record<Language, string>> = {
  VI: 'Type drink in chat • Tap (+) top-right for toppings',
  EN: 'Gõ tên món vào chat • Bấm (+) góc trên mở Topping',
};

export const COUNTER_BULLETIN_PAUSED_SUBLINE: Readonly<Record<Language, string>> = {
  VI: COUNTER_BULLETIN_PAUSED_PAIR.en,
  EN: COUNTER_BULLETIN_PAUSED_PAIR.vi,
};

export const LOBBY_IDLE_SUBLINE: Readonly<Record<Language, string>> = {
  VI: 'Type any drink name in chat to join the queue!',
  EN: 'Gõ tên món vào chat để xếp hàng nha!',
};

export function buildMenuCategoryBulletinPair(activeMenuCategory: DrinkCategoryId): BulletinPair {
  const suggestedIds = getSuggestedRecipeIdsForCategory(activeMenuCategory).slice(0, 2);
  const viNames = suggestedIds
    .map((id) => RECIPE_MAP[id]?.menuCommand ?? RECIPE_MAP[id]?.nameVi ?? id)
    .join(', ');
  const enNames = suggestedIds
    .map((id) => RECIPE_MAP[id]?.shortNameEn ?? RECIPE_MAP[id]?.nameEn ?? id)
    .join(', ');

  return {
    vi: `🍹 Đang pha ${viNames} — Gõ tên món để xếp hàng!`,
    en: `Serving ${enNames} — Type drink name to join!`,
  };
}

export function getDefaultBulletinSlides(activeMenuCategory: DrinkCategoryId): readonly BulletinPair[] {
  return [
    STATIC_DEFAULT_SLIDES[0],
    STATIC_DEFAULT_SLIDES[1],
    buildMenuCategoryBulletinPair(activeMenuCategory),
  ];
}

export function buildBulletinUnlockPair(nickname: string): BulletinPair {
  const cleanName = nickname.trim() || 'Bạn';
  return {
    vi: `🎉 Khách Quen ${cleanName} đã mở full Topping!`,
    en: `Regular guest ${cleanName} unlocked all toppings!`,
  };
}

export function buildBulletinOrderPair(
  nickname: string,
  recipeId: RecipeId,
  toppings: readonly ToppingId[],
  secretComboName?: string
): BulletinPair {
  const cleanName = nickname.trim() || 'Guest';
  const recipe = RECIPE_MAP[recipeId];
  const drinkVi = secretComboName?.trim() || recipe?.nameVi || recipeId;
  const drinkEn = secretComboName?.trim() || recipe?.nameEn || recipe?.shortNameEn || recipeId;
  const toppingNamesVi = toppings
    .map((id) => TOPPING_MAP[id]?.nameVi ?? id)
    .filter(Boolean)
    .join(', ');

  return {
    vi: toppingNamesVi
      ? `🧋 ${cleanName} gọi ${drinkVi} + ${toppingNamesVi}`
      : `🧋 ${cleanName} gọi ${drinkVi}`,
    en: `${cleanName} ordered ${drinkEn}`,
  };
}

/**
 * Selects primary (top) and secondary (bottom) lines from a bilingual pair.
 * Default VI streams show crisp Vietnamese on top and matching English subtitle below.
 */
export function resolveBulletinTextLines(
  pair: BulletinPair,
  language: Language
): { mainText: string; subText: string } {
  if (language === 'EN') {
    return { mainText: pair.en, subText: pair.vi };
  }
  return { mainText: pair.vi, subText: pair.en };
}

export interface BulletinQueueStepResult {
  active: ActiveBulletinState | null;
  queue: BulletinPriorityEntry[];
  changed: boolean;
}

/**
 * Advances active bulletin timer and promotes the next queued high-priority entry once expired.
 */
export function reconcileBulletinPriorityQueue(
  active: ActiveBulletinState | null,
  queue: readonly BulletinPriorityEntry[],
  now: number
): BulletinQueueStepResult {
  if (!active) {
    if (queue.length === 0) {
      return { active: null, queue: [], changed: false };
    }
    const [nextEntry, ...rest] = queue;
    return {
      active: {
        ...nextEntry,
        expiresAt: now + COUNTER_BULLETIN_TIMING.HIGH_PRIORITY_TTL_MS,
      },
      queue: rest,
      changed: true,
    };
  }
  if (now < active.expiresAt) {
    return { active, queue: queue as BulletinPriorityEntry[], changed: false };
  }
  if (queue.length > 0) {
    const [nextEntry, ...rest] = queue;
    return {
      active: {
        ...nextEntry,
        expiresAt: now + COUNTER_BULLETIN_TIMING.HIGH_PRIORITY_TTL_MS,
      },
      queue: rest,
      changed: true,
    };
  }
  return { active: null, queue: [], changed: true };
}

/**
 * Enqueues a high-priority bulletin entry (topping unlock or new order) with dedupe and FIFO cap.
 */
export function enqueueBulletinPriorityItem(
  currentActive: ActiveBulletinState | null,
  currentQueue: readonly BulletinPriorityEntry[],
  entry: BulletinPriorityEntry,
  now: number
): { active: ActiveBulletinState; queue: BulletinPriorityEntry[] } {
  const reconciled = reconcileBulletinPriorityQueue(currentActive, currentQueue, now);
  const active = reconciled.active;
  const queue = reconciled.queue;

  if (entry.dedupeKey && active && active.dedupeKey === entry.dedupeKey) {
    return {
      active: {
        ...entry,
        expiresAt: now + COUNTER_BULLETIN_TIMING.HIGH_PRIORITY_TTL_MS,
      },
      queue,
    };
  }

  if (!active) {
    return {
      active: {
        ...entry,
        expiresAt: now + COUNTER_BULLETIN_TIMING.HIGH_PRIORITY_TTL_MS,
      },
      queue,
    };
  }

  const nextQueue = entry.dedupeKey
    ? queue.filter((queued) => queued.dedupeKey !== entry.dedupeKey)
    : [...queue];
  nextQueue.push(entry);

  while (nextQueue.length > COUNTER_BULLETIN_TIMING.MAX_PRIORITY_QUEUE) {
    nextQueue.shift();
  }

  return { active, queue: nextQueue };
}
