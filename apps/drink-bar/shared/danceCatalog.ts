import { GAMEPLAY_LIMITS } from './config';
import type { DanceStyle, GiftTier } from './types';

/**
 * The barista's dance repertoire. Every dance is tied to one cheap real TikTok gift (1, 5 or 10 coins) so
 * viewers know exactly which gift starts which dance; an unknown gift picks a dance from its price group.
 */
export interface DanceCatalogEntry {
  style: DanceStyle;
  /** TikTok gift name(s) that start this dance (compared lowercase, without accents or "(...)" notes). */
  giftNames: readonly string[];
  /** Price group of that gift; unknown gifts fall back to a dance of the same group. */
  giftCoins: 1 | 5 | 10;
  /** Shown on the stage board / Admin and picked for gifts. Inactive dances are parked (code kept) for later. */
  isActive: boolean;
  /** Tier used when the Admin starts this dance by hand (gift dances use the gift's own coin tier). */
  manualTier: GiftTier;
  /** Tempo shared by the music track and the choreography. */
  bpm: number;
  /**
   * Beats in one full routine; the dance lasts exactly this long so it always ends on its last move
   * (the newer dances: 8 moves x 2 beats; the original four: whole choreography cycles).
   */
  routineBeats: number;
  /** Arch light / particle accent colors on stage. */
  accentColors: readonly string[];
  /**
   * Optional replacement music: drop an mp3 you have the rights to at this path (admin/public/audio/dance-<style>.mp3)
   * and it plays instead of the built-in synth track. Missing file = synth track.
   */
  musicFile: string;
}

export const DANCE_CATALOG: readonly DanceCatalogEntry[] = [
  { style: 'heart_sway', isActive: true, giftNames: ['rose', 'hoa hong'], giftCoins: 1, manualTier: 'SMALL', bpm: 126, routineBeats: 16, accentColors: ['#F0788C', '#FF5E7E', '#FF8FA3'], musicFile: '/audio/dance-heart_sway.mp3' },
  { style: 'hay_hay', isActive: true, giftNames: ['tiktok'], giftCoins: 1, manualTier: 'SMALL', bpm: 128, routineBeats: 16, accentColors: ['#FF5C8A', '#5CE1E6', '#FFD166'], musicFile: '/audio/dance-hay_hay.mp3' },
  { style: 'lang_la', isActive: true, giftNames: ['gg'], giftCoins: 1, manualTier: 'SMALL', bpm: 120, routineBeats: 20, accentColors: ['#7BD389', '#A8E06C', '#FFE27A'], musicFile: '/audio/dance-lang_la.mp3' },
  { style: 'meo_meo', isActive: false, giftNames: ['ice cream cone', 'kem oc que'], giftCoins: 1, manualTier: 'SMALL', bpm: 116, routineBeats: 16, accentColors: ['#FFB3C7', '#FFE0EC', '#C9A7F5'], musicFile: '/audio/dance-meo_meo.mp3' },
  { style: 'rua_tay', isActive: false, giftNames: ['thumbs up', 'like'], giftCoins: 1, manualTier: 'SMALL', bpm: 124, routineBeats: 16, accentColors: ['#8FD3FF', '#C6F1FF', '#FFFFFF'], musicFile: '/audio/dance-rua_tay.mp3' },
  { style: 'groove_wave', isActive: false, giftNames: ['finger heart', 'ban tim'], giftCoins: 5, manualTier: 'MEDIUM', bpm: 114, routineBeats: 16, accentColors: ['#7FC8D9', '#A8E6CF', '#F4A6BE'], musicFile: '/audio/dance-groove_wave.mp3' },
  { style: 'chat_thit', isActive: false, giftNames: ['okay', 'ok'], giftCoins: 5, manualTier: 'MEDIUM', bpm: 132, routineBeats: 16, accentColors: ['#FF8A5B', '#FFD166', '#F4A6BE'], musicFile: '/audio/dance-chat_thit.mp3' },
  { style: 'tinh_tang', isActive: false, giftNames: ['peach', 'qua dao'], giftCoins: 5, manualTier: 'MEDIUM', bpm: 110, routineBeats: 16, accentColors: ['#FFA3B5', '#FFCBA4', '#FF6F91'], musicFile: '/audio/dance-tinh_tang.mp3' },
  { style: 'party_hype', isActive: false, giftNames: ['rosa'], giftCoins: 10, manualTier: 'LARGE', bpm: 138, routineBeats: 24, accentColors: ['#F7C95B', '#7FC8D9', '#F0788C'], musicFile: '/audio/dance-party_hype.mp3' },
  { style: 'super_spin', isActive: true, giftNames: ['drip brewing', 'ca phe phin'], giftCoins: 10, manualTier: 'SUPER', bpm: 150, routineBeats: 24, accentColors: ['#FFD166', '#FF7EB6', '#70D6FF'], musicFile: '/audio/dance-super_spin.mp3' },
];

export const DANCE_CATALOG_MAP: Readonly<Record<DanceStyle, DanceCatalogEntry>> = Object.fromEntries(
  DANCE_CATALOG.map((entry) => [entry.style, entry])
) as Record<DanceStyle, DanceCatalogEntry>;

/** Length of one full routine of a dance (ms), capped for safety. */
export function getDanceRoutineMs(style: DanceStyle): number {
  const entry = DANCE_CATALOG_MAP[style];
  return Math.min(GAMEPLAY_LIMITS.DANCE_MAX_DURATION_MS, Math.round((entry.routineBeats * 60000) / entry.bpm));
}

/** Dances currently on the board (Bắn Tim, Hây Hây, Làng Lá, Vũ Đạo Idol), in board order. */
export const ACTIVE_DANCE_CATALOG: readonly DanceCatalogEntry[] = DANCE_CATALOG.filter((entry) => entry.isActive);

function normalizeGiftName(name: string): string {
  return name
    .replace(/\(.*?\)/g, ' ')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

/** Small stable hash: the same gift event picks the same fallback dance on every stage instance. */
function hashSeed(seed: string): number {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i += 1) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function resolvePriceGroup(coins: number): 1 | 5 | 10 {
  if (coins >= 10) return 10;
  if (coins >= 5) return 5;
  return 1;
}

/** Active dances for a gift price: same price group first, else the nearest cheaper group, else any. */
function resolveFallbackCandidates(coins: number): readonly DanceCatalogEntry[] {
  const group = resolvePriceGroup(coins);
  const sameGroup = ACTIVE_DANCE_CATALOG.filter((entry) => entry.giftCoins === group);
  if (sameGroup.length > 0) return sameGroup;
  const cheaper = ACTIVE_DANCE_CATALOG.filter((entry) => entry.giftCoins < group);
  if (cheaper.length > 0) {
    const nearest = Math.max(...cheaper.map((entry) => entry.giftCoins));
    return cheaper.filter((entry) => entry.giftCoins === nearest);
  }
  return ACTIVE_DANCE_CATALOG;
}

/**
 * Dance for a gift: its own dance when the gift is on the board, otherwise an active dance of the same
 * price group (or the nearest cheaper one), picked deterministically from `seed` (gift event id / donor id).
 */
export function resolveDanceStyleForGift(giftName: string | undefined, coins: number, seed: string): DanceStyle {
  if (giftName) {
    const normalized = normalizeGiftName(giftName);
    const match = ACTIVE_DANCE_CATALOG.find((entry) => entry.giftNames.includes(normalized));
    if (match) return match.style;
  }
  const candidates = resolveFallbackCandidates(coins);
  return candidates[hashSeed(seed) % candidates.length].style;
}
