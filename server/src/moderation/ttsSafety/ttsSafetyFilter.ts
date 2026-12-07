/**
 * TTS safety filter for TikTok LIVE: decides which viewer names and chat lines may be read aloud.
 *
 * - sanitizeDisplayName(): a name that is offensive, points off-platform, hides a phone number
 *   or is unreadable becomes a friendly fallback ("bạn yêu"); a clean name is trimmed for speech.
 * - validateTtsText(): a chat line with any of the above is not spoken at all.
 *
 * Isomorphic (no Node/DOM imports): used by the server and, through the `@tts-safety` alias,
 * by the drink-bar apps. Word lists live in ttsSafetyTerms.ts.
 */

import {
  SHORT_TERM_MAX_CHARS,
  SPOKEN_DIGIT_WORDS,
  TTS_TERM_GROUPS,
  TTS_VIOLATION,
  type TtsViolation,
} from './ttsSafetyTerms.js';

export { TTS_VIOLATION, type TtsViolation } from './ttsSafetyTerms.js';

export const TTS_SAFETY_LIMITS = {
  NAME_FALLBACK: 'bạn yêu',
  NAME_MAX_WORDS: 4,
  NAME_MAX_CHARS: 24,
  /** A single unbroken chunk longer than this is a handle/spam, not a name TTS can read. */
  NAME_MAX_UNSPACED_CHARS: 25,
  /** At least this share of a name's visible characters must be letters (not emoji/symbols). */
  NAME_MIN_LETTER_RATIO: 0.5,
  CHAT_MAX_CHARS: 60,
  /** 7+ digits (separators allowed) or spoken digit words in a row read as a phone number. */
  PHONE_MIN_DIGITS: 7,
} as const;

const DIACRITIC_MARKS = /[̀-ͯ]/g;
const VIETNAMESE_D = /đ/g;
const LEETSPEAK_CHARACTER = /[013457@$]/g;
const LEETSPEAK_MAP: Readonly<Record<string, string>> = {
  '0': 'o',
  '1': 'i',
  '3': 'e',
  '4': 'a',
  '5': 's',
  '7': 't',
  '@': 'a',
  $: 's',
};
const NON_LETTER_OR_DIGIT = /[^\p{L}\p{N}]+/gu;
const NON_ASCII_ALPHANUMERIC = /[^a-z0-9]+/g;
const REPEATED_CHARACTER = /(.)\1+/gu;
const WHITESPACE_RUN = /\s+/g;
const TOKEN_SEPARATOR = ' ';

const CONTACT_PATTERNS: readonly RegExp[] = [
  /(https?:\/\/|www\.)\S+/i,
  /\b[a-z0-9-]{2,}\.(com|net|org|vn|io|me|xyz|link|shop|top|info|biz|cc|vip|live|online|site|app)\b/i,
  new RegExp(`\\d(?:[\\s.\\-_]*\\d){${TTS_SAFETY_LIMITS.PHONE_MIN_DIGITS - 1},}`),
  /@[a-z0-9_.]{2,}/i,
];
const AUTO_USER_NAME = /^user\s*\d+$/i;
const NAME_SEPARATORS = /[_.\-]+/g;
const NON_NAME_CHARACTER = /[^\p{L}\p{M}\p{N}\s]/gu;
const NON_SPEAKABLE_TEXT_CHARACTER = /[^\p{L}\p{M}\p{N}\s.,!?:'"-]/gu;
const LETTER = /[\p{L}\p{M}]/u;
const VISIBLE_CHARACTER = /\S/u;

/** The forms a text is compared in: tokens match whole words, compact text matches substrings. */
export interface NormalizedText {
  /** Accents stripped, leetspeak folded ("Đ.M" → "dm", "sh0pee" → "shope"). */
  foldedTokens: string[];
  foldedCompact: string;
  /** Accents kept, so "chó" and "cho" stay different words. */
  exactTokens: string[];
  exactCompact: string;
}

const countCharacters = (text: string): number => Array.from(text).length;

const squashRepeats = (text: string): string => text.replace(REPEATED_CHARACTER, '$1');

/** Letters typed apart ("d . m", "z_a_l_o") also count as one word: ["d","m"] → extra "dm". */
const withSingleCharacterRuns = (tokens: readonly string[]): string[] => {
  const runs: string[] = [];
  let currentRun = '';
  const closeRun = (): void => {
    if (countCharacters(currentRun) > 1) runs.push(squashRepeats(currentRun));
    currentRun = '';
  };
  for (const token of tokens) {
    if (countCharacters(token) === 1) {
      currentRun += token;
      continue;
    }
    closeRun();
  }
  closeRun();
  return tokens.concat(runs);
};

const toTokens = (separatedText: string): string[] =>
  separatedText
    .split(TOKEN_SEPARATOR)
    .filter((token) => token.length > 0)
    .map(squashRepeats);

const foldText = (text: string): string =>
  text
    .toLowerCase()
    .replace(VIETNAMESE_D, 'd')
    .normalize('NFD')
    .replace(DIACRITIC_MARKS, '')
    .replace(LEETSPEAK_CHARACTER, (character) => LEETSPEAK_MAP[character] ?? character)
    .replace(NON_ASCII_ALPHANUMERIC, TOKEN_SEPARATOR);

const exactText = (text: string): string =>
  text.toLowerCase().normalize('NFC').replace(NON_LETTER_OR_DIGIT, TOKEN_SEPARATOR);

/**
 * Normalise text so evasions compare equal to the plain word: lower case, accents removed,
 * leetspeak folded (0→o, 1→i, 3→e, 4→a, 5→s, 7→t, @→a, $→s), separators dropped
 * ("d.m", "c_a_c" → "dm", "cac") and repeats squashed ("duuuu" → "du").
 */
export const normalizeForCheck = (text: string): NormalizedText => {
  const foldedBase = toTokens(foldText(text));
  const exactBase = toTokens(exactText(text));
  return {
    foldedTokens: withSingleCharacterRuns(foldedBase),
    foldedCompact: squashRepeats(foldedBase.join('')),
    exactTokens: withSingleCharacterRuns(exactBase),
    exactCompact: squashRepeats(exactBase.join('')),
  };
};

interface CompiledTerms {
  tokens: Set<string>;
  substrings: string[];
}

interface CompiledGroup {
  violation: TtsViolation;
  folded: CompiledTerms;
  exact: CompiledTerms;
}

const emptyTerms = (): CompiledTerms => ({ tokens: new Set<string>(), substrings: [] });

const addTerm = (terms: CompiledTerms, termTokens: readonly string[], isAnywhere: boolean): void => {
  if (termTokens.length === 0) return;
  const isWholeWordTerm =
    !isAnywhere && termTokens.length === 1 && countCharacters(termTokens[0]) <= SHORT_TERM_MAX_CHARS;
  if (isWholeWordTerm) {
    terms.tokens.add(termTokens[0]);
    return;
  }
  terms.substrings.push(squashRepeats(termTokens.join('')));
};

/** Terms go through the same normalisation as the text, so "shopee" and "shoppe" both become "shope". */
const compileGroups = (): CompiledGroup[] =>
  TTS_TERM_GROUPS.map((group) => {
    const folded = emptyTerms();
    const exact = emptyTerms();
    for (const term of group.folded) addTerm(folded, toTokens(foldText(term)), false);
    for (const term of group.anywhere ?? []) addTerm(folded, toTokens(foldText(term)), true);
    for (const term of group.exact) addTerm(exact, toTokens(exactText(term)), false);
    return { violation: group.violation, folded, exact };
  });

const COMPILED_GROUPS: readonly CompiledGroup[] = compileGroups();
const SPOKEN_DIGIT_SET = new Set(SPOKEN_DIGIT_WORDS);

const matchesTerms = (terms: CompiledTerms, tokens: readonly string[], compact: string): boolean =>
  tokens.some((token) => terms.tokens.has(token)) || terms.substrings.some((substring) => compact.includes(substring));

const hasSpokenPhoneNumber = (foldedTokens: readonly string[]): boolean => {
  let run = 0;
  for (const token of foldedTokens) {
    run = SPOKEN_DIGIT_SET.has(token) ? run + 1 : 0;
    if (run >= TTS_SAFETY_LIMITS.PHONE_MIN_DIGITS) return true;
  }
  return false;
};

/** The first policy problem in a text (word lists, links, phone numbers), or null when it is safe. */
export const findTtsViolation = (text: string): TtsViolation | null => {
  if (!text.trim()) return null;
  if (CONTACT_PATTERNS.some((pattern) => pattern.test(text))) return TTS_VIOLATION.CONTACT;
  const normalized = normalizeForCheck(text);
  if (hasSpokenPhoneNumber(normalized.foldedTokens)) return TTS_VIOLATION.CONTACT;
  for (const group of COMPILED_GROUPS) {
    if (matchesTerms(group.folded, normalized.foldedTokens, normalized.foldedCompact)) return group.violation;
    if (matchesTerms(group.exact, normalized.exactTokens, normalized.exactCompact)) return group.violation;
  }
  return null;
};

const isUnreadableName = (name: string): boolean => {
  if (AUTO_USER_NAME.test(name)) return true;
  const chunks = name.split(WHITESPACE_RUN);
  if (chunks.some((chunk) => countCharacters(chunk) > TTS_SAFETY_LIMITS.NAME_MAX_UNSPACED_CHARS)) return true;
  const visible = Array.from(name).filter((character) => VISIBLE_CHARACTER.test(character));
  const letters = visible.filter((character) => LETTER.test(character)).length;
  return letters === 0 || letters / visible.length < TTS_SAFETY_LIMITS.NAME_MIN_LETTER_RATIO;
};

/** Why a name must not be read aloud, or null when it is fine. */
export const findNameViolation = (rawName: string): TtsViolation | null => {
  const name = rawName.normalize('NFC').trim();
  if (!name) return TTS_VIOLATION.EMPTY;
  return findTtsViolation(name) ?? (isUnreadableName(name) ? TTS_VIOLATION.UNREADABLE : null);
};

const truncateAtWord = (text: string, maxChars: number): string => {
  const characters = Array.from(text);
  if (characters.length <= maxChars) return text;
  const cut = characters.slice(0, maxChars).join('');
  const lastSpace = cut.lastIndexOf(TOKEN_SEPARATOR);
  return (lastSpace > 0 ? cut.slice(0, lastSpace) : cut).trim();
};

const cleanNameForSpeech = (name: string): string => {
  const words = name
    .normalize('NFC')
    .replace(NAME_SEPARATORS, TOKEN_SEPARATOR)
    .replace(NON_NAME_CHARACTER, '')
    .replace(WHITESPACE_RUN, TOKEN_SEPARATOR)
    .trim()
    .split(TOKEN_SEPARATOR)
    .slice(0, TTS_SAFETY_LIMITS.NAME_MAX_WORDS)
    .join(TOKEN_SEPARATOR);
  return truncateAtWord(words, TTS_SAFETY_LIMITS.NAME_MAX_CHARS);
};

/**
 * Name safe to read aloud: the fallback when the name breaks policy or cannot be read,
 * otherwise the name without emoji/symbols, at most NAME_MAX_WORDS words.
 */
export const sanitizeDisplayName = (rawName: string, fallback: string = TTS_SAFETY_LIMITS.NAME_FALLBACK): string => {
  if (typeof rawName !== 'string' || findNameViolation(rawName) !== null) return fallback;
  return cleanNameForSpeech(rawName) || fallback;
};

export interface TtsTextVerdict {
  allowed: boolean;
  cleanedText: string;
  reason?: TtsViolation;
}

export interface TtsTextOptions {
  /** Spoken length cap; chat uses CHAT_MAX_CHARS, the bar's own composed lines allow more. */
  maxChars?: number;
}

/** Gate for text read aloud: blocked lines are not spoken at all; allowed ones are cleaned and capped. */
export const validateTtsText = (text: string, options: TtsTextOptions = {}): TtsTextVerdict => {
  const raw = typeof text === 'string' ? text.normalize('NFC') : '';
  const violation = findTtsViolation(raw);
  if (violation !== null) return { allowed: false, cleanedText: '', reason: violation };
  const cleaned = raw.replace(NON_SPEAKABLE_TEXT_CHARACTER, TOKEN_SEPARATOR).replace(WHITESPACE_RUN, TOKEN_SEPARATOR).trim();
  if (!cleaned) return { allowed: false, cleanedText: '', reason: TTS_VIOLATION.EMPTY };
  return { allowed: true, cleanedText: truncateAtWord(cleaned, options.maxChars ?? TTS_SAFETY_LIMITS.CHAT_MAX_CHARS) };
};
