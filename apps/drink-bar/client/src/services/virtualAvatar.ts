import { VIRTUAL_GUEST_AVATAR } from '@shared/config';
import { parseVirtualAvatarUrl } from '@shared/virtualGuests';

type StyleModule = Parameters<typeof import('@dicebear/core').createAvatar>[0];
type AvatarLibrary = {
  createAvatar: typeof import('@dicebear/core').createAvatar;
  styles: Record<string, StyleModule>;
};

const rendered = new Map<string, string>();
let libraryPromise: Promise<AvatarLibrary> | null = null;

/** The avatar library is a separate chunk, loaded the first time a virtual guest shows up. */
function loadLibrary(): Promise<AvatarLibrary> {
  libraryPromise ??= Promise.all([import('@dicebear/core'), import('./virtualAvatarStyles')]).then(
    ([core, styles]) => ({ createAvatar: core.createAvatar, styles: styles.VIRTUAL_AVATAR_STYLES })
  );
  return libraryPromise;
}

function remember(url: string, dataUri: string): void {
  rendered.set(url, dataUri);
  if (rendered.size > VIRTUAL_GUEST_AVATAR.CACHE_MAX) {
    const oldest = rendered.keys().next().value;
    if (oldest !== undefined) rendered.delete(oldest);
  }
}

/** Already-drawn image for an avatar URL: the data URI for a virtual avatar, the URL itself for a real photo. */
export function getAvatarSrcSync(url: string | undefined): string | undefined {
  if (!url) return undefined;
  if (!parseVirtualAvatarUrl(url)) return url;
  return rendered.get(url);
}

/** Draw a virtual avatar locally (no network). Resolves undefined when the code is invalid. */
export async function resolveAvatarSrc(url: string | undefined): Promise<string | undefined> {
  const ready = getAvatarSrcSync(url);
  if (ready || !url) return ready;
  const spec = parseVirtualAvatarUrl(url);
  if (!spec) return undefined;
  try {
    const library = await loadLibrary();
    const style = library.styles[spec.style];
    if (!style) return undefined;
    const dataUri = library
      .createAvatar(style, {
        seed: spec.seed,
        backgroundColor: spec.backgroundColor,
        ...(spec.gradient ? { backgroundType: ['gradientLinear' as const] } : {}),
      })
      .toDataUri();
    remember(url, dataUri);
    return dataUri;
  } catch {
    return undefined;
  }
}
