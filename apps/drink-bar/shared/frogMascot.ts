import { DRINK_BAR_STORAGE_KEYS, FROG_MASCOT } from './config';

/**
 * IDLE: bar is quiet · SHAKING: a drink is being made · FRANTIC: turbo mode or a brewing mishap ·
 * CHEER: a viewer just sent a gift (lets go of the shakers, waves both arms, hops, heart / star eyes).
 */
export type FrogMascotMode = 'IDLE' | 'SHAKING' | 'FRANTIC' | 'CHEER';

/** Modes the Admin can preview with the test button. */
export type FrogMascotTestMode = Exclude<FrogMascotMode, 'IDLE'>;

export const FROG_MASCOT_TEST_MODES: readonly FrogMascotTestMode[] = ['SHAKING', 'FRANTIC', 'CHEER'];

export function isFrogMascotTestMode(value: unknown): value is FrogMascotTestMode {
  return typeof value === 'string' && (FROG_MASCOT_TEST_MODES as readonly string[]).includes(value);
}

export function loadFrogMascotEnabled(): boolean {
  try {
    const raw = window.localStorage.getItem(DRINK_BAR_STORAGE_KEYS.FROG_MASCOT);
    return raw === null ? FROG_MASCOT.DEFAULT_ENABLED : raw === 'true';
  } catch {
    return FROG_MASCOT.DEFAULT_ENABLED;
  }
}

export function storeFrogMascotEnabled(enabled: boolean): void {
  try {
    window.localStorage.setItem(DRINK_BAR_STORAGE_KEYS.FROG_MASCOT, String(enabled));
  } catch {
    // Private window / blocked storage: the setting just lasts for this session
  }
}
