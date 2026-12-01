import { DEMO_BOT_NAMES, VIRTUAL_GUEST_RULES } from './config';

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
