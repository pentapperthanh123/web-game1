import { DEMO_BOT_NAMES, VIRTUAL_GUEST_AVATAR, VIRTUAL_GUEST_RULES } from './config';

const recentNames: string[] = [];

/** Pick a virtual guest nickname (no number suffix), skipping the most recent picks so names rarely repeat. */
export function pickVirtualGuestName(random: () => number = Math.random): string {
  const memory = Math.min(VIRTUAL_GUEST_RULES.RECENT_NAME_MEMORY, Math.max(0, DEMO_BOT_NAMES.length - 1));
  const fresh = DEMO_BOT_NAMES.filter((name) => !recentNames.includes(name));
  const pool = fresh.length > 0 ? fresh : DEMO_BOT_NAMES;
  const name = pool[Math.floor(random() * pool.length)] ?? DEMO_BOT_NAMES[0];
  recentNames.push(name);
  while (recentNames.length > memory) recentNames.shift();
  return name;
}

/** ASCII slug of a nickname for user ids ("Quốc Bảo" -> "quoc_bao"). */
export function slugifyGuestName(name: string): string {
  return name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_|_$/g, '');
}

/** Unique per page load and per guest, so two guests with the same name are still two viewers. */
export function buildVirtualGuestId(prefix: string, name: string, seq: number): string {
  return `${prefix}${slugifyGuestName(name)}_${Date.now().toString(36)}_${seq}`;
}

/** FNV-1a 32-bit hash: stable per nickname, spread well enough to pick style / colors from separate bits. */
function hashSeed(seed: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < seed.length; i += 1) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash >>> 0;
}

/** What the overlay needs to draw one virtual guest avatar (encoded in the `virtual-avatar:` code). */
export interface VirtualAvatarSpec {
  style: string;
  seed: string;
  backgroundColor: string[];
  gradient: boolean;
}

/**
 * Avatar code for a virtual guest: a different DiceBear style, background and gradient per nickname, and some guests
 * without a photo at all. Returns undefined for "no photo" (the overlay then draws its placeholder portrait).
 */
export function buildVirtualGuestAvatarUrl(seed: string): string | undefined {
  const hash = hashSeed(seed);
  const rules = VIRTUAL_GUEST_AVATAR;
  if ((hash % 1000) / 1000 < rules.NO_PHOTO_CHANCE) return undefined;
  const style = rules.STYLES[(hash >>> 8) % rules.STYLES.length];
  const background = rules.BACKGROUNDS[(hash >>> 14) % rules.BACKGROUNDS.length];
  const useGradient = ((hash >>> 20) % 100) / 100 < rules.GRADIENT_CHANCE;
  const params = new URLSearchParams({
    seed,
    bg: useGradient ? background.join(',') : background[(hash >>> 27) & 1],
  });
  if (useGradient) params.set('gradient', '1');
  return `${rules.SCHEME}${style}?${params.toString()}`;
}

/** Decode a `virtual-avatar:` code; null for anything else (real TikTok photo URLs). */
export function parseVirtualAvatarUrl(url: string | undefined): VirtualAvatarSpec | null {
  if (!url || !url.startsWith(VIRTUAL_GUEST_AVATAR.SCHEME)) return null;
  const body = url.slice(VIRTUAL_GUEST_AVATAR.SCHEME.length);
  const queryAt = body.indexOf('?');
  const style = queryAt >= 0 ? body.slice(0, queryAt) : body;
  const params = new URLSearchParams(queryAt >= 0 ? body.slice(queryAt + 1) : '');
  const seed = params.get('seed');
  if (!style || !seed) return null;
  return {
    style,
    seed,
    backgroundColor: (params.get('bg') ?? '').split(',').filter((hex) => /^[0-9a-fA-F]{6}$/.test(hex)),
    gradient: params.get('gradient') === '1',
  };
}
