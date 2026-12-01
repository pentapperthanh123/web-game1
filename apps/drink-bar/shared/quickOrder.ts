import type { IceLevel, Language } from './types';

/**
 * Quick random order: a chat that is ONLY one of these words orders a drink the bar picks ("Quán chọn giúp").
 * Exact match on the whole message (after trim / lower-case / trailing punctuation), never a substring:
 * "em ơi", "cho em hỏi", "me too" are ignored.
 */
export const QUICK_RANDOM_ORDER_KEYWORDS: readonly string[] = ['me', 'tui', 'em', 'random'];

export const QUICK_RANDOM_ORDER_RULES = {
  /** Default ice levels the bar picks from. */
  ICE_LEVELS: ['NORMAL', 'LESS'] as readonly IceLevel[],
  /** Chance the bar adds one random topping as a treat. */
  TOPPING_TREAT_CHANCE: 0.3,
} as const;

/** Badge on the guest card, queue chip and served cup. */
export const HOUSE_PICK_BADGE: Readonly<Record<Language, string>> = {
  VI: '🎲 Quán chọn giúp',
  EN: "🎲 Barista's pick",
};

/** Speech bubble when the order is taken ({user}, {drink}). */
export const HOUSE_PICK_BUBBLE: Readonly<Record<Language, string>> = {
  VI: '🎲 Quán chọn giúp {user}: {drink}!',
  EN: "🎲 Barista's pick for {user}: {drink}!",
};

/** Spoken line: confirms the pick and gently teaches ordering by name ({user}, {drink}). */
export const HOUSE_PICK_TTS: Readonly<Record<Language, string>> = {
  VI: 'Quán chọn ngẫu nhiên cho {user} một ly {drink} nha, lần sau thích vị gì cứ gõ thẳng tên món trên menu nhé!',
  EN: 'The barista picked a {drink} for {user}! Next time, just type any drink name from the menu!',
};

export function isQuickRandomOrderMessage(text: string): boolean {
  const normalized = text.trim().toLowerCase().replace(/[.!?~]+$/g, '').trim();
  return QUICK_RANDOM_ORDER_KEYWORDS.includes(normalized);
}

export function formatHousePickLine(template: string, user: string, drink: string): string {
  return template.replace('{user}', user).replace('{drink}', drink);
}
