import type { IceLevel, Language } from './types';

/**
 * Quick random order: a chat that is ONLY one of these words orders a drink the bar picks ("Quán chọn giúp").
 * Compared on whole words, never as a substring: "em ơi", "cho em hỏi", "me too" are ignored.
 * "mê" is here because Vietnamese Telex turns a typed "mee" into "mê".
 */
export const QUICK_RANDOM_ORDER_KEYWORDS: readonly string[] = ['me', 'mê', 'tui', 'em', 'random'];

/** Whole-message phrases (accents stripped) that also mean "anything, the bar decides". */
export const QUICK_RANDOM_ORDER_PHRASES: readonly string[] = [
  'gi cung duoc',
  'mon gi cung duoc',
  'ly nao cung duoc',
  'nuoc gi cung duoc',
  'chon giup',
  'chon dum',
  'chon ho',
  'quan chon',
  'tuy quan',
  '1 ly',
  'mot ly',
];

/**
 * Words people wrap a keyword in ("cho me 1 ly nha", "me ạ", "tui nhé") that do not change its meaning.
 * Never add "ơi" or "hỏi": "em ơi" / "cho em hỏi" call or ask the barista, they are not orders.
 */
const QUICK_ORDER_FILLER_WORDS: ReadonlySet<string> = new Set([
  'cho', 'xin', 'nha', 'nhá', 'nhé', 'nhe', 'ne', 'nè', 'ạ', 'a', 'ah', 'à', 'đi', 'di', 'với', 'voi', 'luôn',
  'luon', 'liền', 'lien', 'pls', 'plz', 'please',
]);

/** Cup words around a keyword ("cho me 1 ly"); on their own ("1 ly") they are a phrase instead. */
const QUICK_ORDER_CUP_WORDS: ReadonlySet<string> = new Set(['1', 'ly', 'cốc', 'coc', 'một', 'mot']);

const QUICK_ORDER_SEPARATORS = /[^\p{L}\p{N}]+/gu;
const REPEATED_LETTER = /(\p{L})\1+/gu;
const DIACRITIC_MARKS = /[\u0300-\u036f]/g;

const foldAccents = (text: string): string =>
  text.replace(/đ/g, 'd').normalize('NFD').replace(DIACRITIC_MARKS, '');

/** Lower-cased words without emoji/punctuation/filler, repeats squashed ("meee 🥰 nha" → ["me"]). */
function toQuickOrderWords(text: string): string[] {
  return text
    .normalize('NFC')
    .toLowerCase()
    .replace(QUICK_ORDER_SEPARATORS, ' ')
    .split(' ')
    .map((word) => word.replace(REPEATED_LETTER, '$1'))
    .filter((word) => word.length > 0 && !QUICK_ORDER_FILLER_WORDS.has(word));
}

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

/** "me", "Meee", "mê", "cho me 1 ly nha", "gì cũng được 🥰"... → the bar picks the drink. */
export function isQuickRandomOrderMessage(text: string): boolean {
  const words = toQuickOrderWords(text);
  const keywordWords = words.filter((word) => !QUICK_ORDER_CUP_WORDS.has(word));
  if (keywordWords.length === 1 && QUICK_RANDOM_ORDER_KEYWORDS.includes(keywordWords[0])) return true;
  return words.length > 0 && QUICK_RANDOM_ORDER_PHRASES.includes(foldAccents(words.join(' ')));
}

export function formatHousePickLine(template: string, user: string, drink: string): string {
  return template.replace('{user}', user).replace('{drink}', drink);
}
