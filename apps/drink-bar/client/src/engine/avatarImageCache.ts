interface CachedAvatarEntry {
  img: HTMLImageElement;
  status: 'loading' | 'ready' | 'error';
}

const AVATAR_IMAGE_CACHE = new Map<string, CachedAvatarEntry>();
const MAX_AVATAR_IMAGE_CACHE = 32;

/** Lazily loads and caches a viewer/donor avatar image for crisp 60fps canvas rendering. */
export function resolveCachedAvatarImage(avatarUrl: string | undefined): HTMLImageElement | null {
  if (!avatarUrl || typeof Image === 'undefined') return null;
  const cached = AVATAR_IMAGE_CACHE.get(avatarUrl);
  if (cached) {
    return cached.status === 'ready' && cached.img.complete && cached.img.naturalWidth > 0
      ? cached.img
      : null;
  }
  if (AVATAR_IMAGE_CACHE.size >= MAX_AVATAR_IMAGE_CACHE) {
    const oldestKey = AVATAR_IMAGE_CACHE.keys().next().value;
    if (oldestKey) AVATAR_IMAGE_CACHE.delete(oldestKey);
  }
  const img = new Image();
  const record: CachedAvatarEntry = { img, status: 'loading' };
  AVATAR_IMAGE_CACHE.set(avatarUrl, record);
  img.onload = () => {
    record.status = 'ready';
  };
  img.onerror = () => {
    record.status = 'error';
  };
  img.src = avatarUrl;
  return null;
}
