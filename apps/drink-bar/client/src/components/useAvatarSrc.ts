import { useEffect, useState } from 'react';
import { getAvatarSrcSync, resolveAvatarSrc } from '../services/virtualAvatar';

/**
 * Image source for a guest avatar: real photo URLs pass through, virtual guest codes are drawn locally.
 * Returns undefined until a virtual avatar is ready (the portrait shows its placeholder meanwhile).
 */
export function useAvatarSrc(avatarUrl: string | undefined): string | undefined {
  const [resolved, setResolved] = useState<{ url: string; src: string | undefined } | null>(null);
  const syncSrc = getAvatarSrcSync(avatarUrl);

  useEffect(() => {
    if (!avatarUrl || syncSrc) return;
    let cancelled = false;
    void resolveAvatarSrc(avatarUrl).then((src) => {
      if (!cancelled) setResolved({ url: avatarUrl, src });
    });
    return () => {
      cancelled = true;
    };
  }, [avatarUrl, syncSrc]);

  if (syncSrc) return syncSrc;
  return resolved && resolved.url === avatarUrl ? resolved.src : undefined;
}
