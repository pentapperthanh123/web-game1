import { BARISTA_TTS_CLIENT } from '../baristaVoice';
import type { TtsEngineSettings } from './types';

export function createDefaultTtsSettings(): TtsEngineSettings {
  return {
    primaryProviderId: BARISTA_TTS_CLIENT.DEFAULT_PRIMARY,
    fallbackProviderId: BARISTA_TTS_CLIENT.DEFAULT_FALLBACK,
    providerConfigs: {},
  };
}

/** Validate untrusted settings (localStorage / sync message): unknown shapes fall back to the defaults. */
export function normalizeTtsSettings(raw: unknown): TtsEngineSettings {
  const defaults = createDefaultTtsSettings();
  if (!raw || typeof raw !== 'object') return defaults;
  const value = raw as Partial<TtsEngineSettings>;
  const configs: Record<string, Record<string, string>> = {};
  if (value.providerConfigs && typeof value.providerConfigs === 'object') {
    for (const [providerId, config] of Object.entries(value.providerConfigs)) {
      if (!config || typeof config !== 'object') continue;
      const clean: Record<string, string> = {};
      for (const [key, field] of Object.entries(config)) {
        if (typeof field === 'string') clean[key] = field;
      }
      configs[providerId] = clean;
    }
  }
  return {
    primaryProviderId:
      typeof value.primaryProviderId === 'string' && value.primaryProviderId
        ? value.primaryProviderId
        : defaults.primaryProviderId,
    fallbackProviderId:
      typeof value.fallbackProviderId === 'string' && value.fallbackProviderId
        ? value.fallbackProviderId
        : defaults.fallbackProviderId,
    providerConfigs: configs,
  };
}

export function loadStoredTtsSettings(): TtsEngineSettings {
  try {
    const raw = window.localStorage.getItem(BARISTA_TTS_CLIENT.STORAGE_KEY);
    return normalizeTtsSettings(raw ? JSON.parse(raw) : null);
  } catch {
    return createDefaultTtsSettings();
  }
}

export function storeTtsSettings(settings: TtsEngineSettings): void {
  try {
    window.localStorage.setItem(BARISTA_TTS_CLIENT.STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Private mode / blocked storage: settings stay in memory for this session
  }
}
