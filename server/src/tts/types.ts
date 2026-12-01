/**
 * Modular TTS contract shared by every engine (server-side here; the overlay mirrors it in shared/tts/types.ts).
 * Adding a voice = one adapter implementing IServerTtsProvider + registry.register(); playback, cache and animation
 * code never change.
 */
export type TtsEmotion = 'normal' | 'mishap' | 'idle';

export type TtsLanguage = 'VI' | 'EN';

export interface WordBoundary {
  word: string;
  offsetMs: number;
  durationMs: number;
}

export interface TtsSynthesizeRequest {
  providerId: string;
  text: string;
  emotion: TtsEmotion;
  /** Stream language (picks the voice); defaults to VI. */
  language?: TtsLanguage;
  /** Values for the provider's configFields (endpointUrl, apiKey, voiceId...). */
  config?: Record<string, string>;
  /** Answer only from the cache (static / recent lines), never call the provider: used for composed lines. */
  cacheOnly?: boolean;
  /** Look-ahead request (prefetch, upcoming "ready" line): the server may retry the provider longer. */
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

export interface TtsSynthesisInput {
  text: string;
  emotion: TtsEmotion;
  language: TtsLanguage;
  config: Record<string, string>;
}

export interface TtsAudioResult {
  audio: Buffer;
  mimeType: string;
  boundaries: WordBoundary[];
}

export interface IServerTtsProvider {
  readonly meta: TtsProviderMeta;
  synthesize(input: TtsSynthesisInput): Promise<TtsAudioResult>;
}

/** A provider failure; `status` 403 / 429 means the vendor is pushing back (opens that provider's breaker). */
export class TtsProviderError extends Error {
  constructor(
    message: string,
    public readonly status?: number
  ) {
    super(message);
  }
}

/** cacheOnly request for a line that is not cached (no provider call was made). */
export class TtsNotCachedError extends Error {}

/** The provider is switched off or its breaker is open: answer 503 so the overlay moves to the next engine. */
export class TtsUnavailableError extends Error {
  constructor(
    message: string,
    public readonly retryAfterMs: number
  ) {
    super(message);
  }
}
