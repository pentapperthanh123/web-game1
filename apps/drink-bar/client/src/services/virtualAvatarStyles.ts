import {
  adventurer,
  avataaars,
  bigEars,
  bigSmile,
  croodles,
  funEmoji,
  initials,
  lorelei,
  micah,
  miniavs,
  notionists,
  openPeeps,
  personas,
  pixelArt,
  shapes,
  thumbs,
} from '@dicebear/collection';
import type { createAvatar } from '@dicebear/core';

/** Styles used for virtual guests; keys match VIRTUAL_GUEST_AVATAR.STYLES. */
export const VIRTUAL_AVATAR_STYLES: Record<string, Parameters<typeof createAvatar>[0]> = {
  adventurer,
  avataaars,
  bigEars,
  bigSmile,
  croodles,
  funEmoji,
  initials,
  lorelei,
  micah,
  miniavs,
  notionists,
  openPeeps,
  personas,
  pixelArt,
  shapes,
  thumbs,
};
