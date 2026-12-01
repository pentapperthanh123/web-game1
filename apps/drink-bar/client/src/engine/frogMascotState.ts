import { FROG_MASCOT } from '@shared/config';
import { loadFrogMascotEnabled, type FrogMascotMode, type FrogMascotTestMode } from '@shared/frogMascot';

/** Overlay-side mascot state: on/off (from the Admin, kept in localStorage) and a short Admin test override. */
const frogState: { enabled: boolean; testMode: FrogMascotTestMode | null; testUntil: number } = {
  enabled: loadFrogMascotEnabled(),
  testMode: null,
  testUntil: 0,
};

export function isFrogMascotEnabled(): boolean {
  return frogState.enabled;
}

export function setFrogMascotEnabled(enabled: boolean): void {
  frogState.enabled = enabled;
}

export function startFrogMascotTest(mode: FrogMascotTestMode, nowEpoch: number = Date.now()): void {
  frogState.testMode = mode;
  frogState.testUntil = nowEpoch + FROG_MASCOT.TEST_DURATION_MS;
}

/** The Admin test running right now (null when none, or when the mascot is hidden). */
export function getActiveFrogMascotTest(nowEpoch: number): FrogMascotTestMode | null {
  if (!frogState.enabled || !frogState.testMode || nowEpoch >= frogState.testUntil) return null;
  return frogState.testMode;
}

/** Admin test first; otherwise the frog shakes only while the shaker machine shakes (frantic on turbo / mishap). */
export function resolveFrogMascotMode(
  testMode: FrogMascotTestMode | null,
  isShakerShaking: boolean,
  isFrantic: boolean
): FrogMascotMode {
  if (testMode) return testMode;
  if (!isShakerShaking) return 'IDLE';
  return isFrantic ? 'FRANTIC' : 'SHAKING';
}
