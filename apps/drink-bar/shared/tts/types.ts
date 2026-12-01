import type { Language } from '../types';

/**
 * Modular TTS contract on the overlay side (mirrors server/src/tts/types.ts).
 * Server engines are reached through POST /api/tts/synthesize; client engines (web-speech) run in the browser.
 */
export type TtsEmotion = 'normal' | 'mishap' | 'idle';

export interface WordBoundary {
  word: string;
  offsetMs: number;
  durationMs: number;
}

export interface TtsSynthesizeRequest {
  providerId: string;
  text: string;
  emotion: TtsEmotion;
  language?: Language;
  config?: Record<string, string>;
  /** Answer only from the server cache (composed pieces), never call the provider. */
  cacheOnly?: boolean;
  /** Look-ahead request: the server may retry the provider longer. */
  background?: boolean;
}

export interface TtsSynthesizeResponse {
  audioBase64?: string;
  mimeType?: string;
  boundaries?: WordBoundary[];
  cached?: boolean;
}

export interface TtsConfigField {
  key: string;
  label: string;
  type: 'text' | 'password';
  placeholder?: string;
}

export interface TtsProviderMeta {
  id: string;
  label: string;
  runtime: 'server' | 'client';
  supportsWordBoundary: boolean;
  configFields?: TtsConfigField[];
}

/** The engine chain the Admin picked, plus each engine's config values (kept in localStorage). */
export interface TtsEngineSettings {
  primaryProviderId: string;
  fallbackProviderId: string;
  providerConfigs: Record<string, Record<string, string>>;
}

/** A browser-side engine: speaks directly, no audio clip. */
export interface ClientTtsSpeakOptions {
  text: string;
  language: Language;
  rate: number;
  pitch: number;
  volume: number;
  onStart: () => void;
  /** Spoken word index changes (when the browser reports boundaries). */
  onWord: (charIndex: number) => void;
  onEnd: () => void;
  /** Blocked by autoplay / busy audio (the caller may relay to the Admin page). */
  onBlocked: () => void;
}

export interface IClientTtsProvider {
  readonly meta: TtsProviderMeta;
  isAvailable(language: Language): boolean;
  speak(options: ClientTtsSpeakOptions): void;
  cancel(): void;
}
