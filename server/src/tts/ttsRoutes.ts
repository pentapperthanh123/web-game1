import type { Express } from 'express';
import { TTS_MODULE } from './ttsConfig.js';
import { isStaticPhrase, type TtsOrchestrator } from './ttsOrchestrator.js';
import type { TtsRegistry } from './ttsRegistry.js';
import {
  TtsNotCachedError,
  TtsProviderError,
  TtsUnavailableError,
  type TtsEmotion,
  type TtsSynthesizeRequest,
  type TtsSynthesizeResponse,
} from './types.js';

const HTTP = { BAD_REQUEST: 400, NOT_FOUND: 404, BAD_GATEWAY: 502, UNAVAILABLE: 503, ACCEPTED: 202 } as const;
const EMOTIONS: readonly TtsEmotion[] = ['normal', 'mishap', 'idle'];

function readConfig(raw: unknown): Record<string, string> {
  if (!raw || typeof raw !== 'object') return {};
  const config: Record<string, string> = {};
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    if (typeof value === 'string' && value.trim()) config[key] = value.trim();
  }
  return config;
}

/**
 * GET  /api/tts/providers  -> server engines + default chain
 * POST /api/tts/synthesize -> TtsSynthesizeResponse (503 = breaker open: the overlay moves to its next engine)
 * GET  /api/tts/status     -> per-provider cache / breaker state (Admin badge)
 * POST /api/tts/prewarm    -> start rendering the static lines for one provider
 */
export function registerModularTtsRoutes(app: Express, registry: TtsRegistry, orchestrator: TtsOrchestrator): void {
  app.get(TTS_MODULE.ROUTES.PROVIDERS, (_req, res) => {
    res.set('Cache-Control', 'no-store');
    res.json({
      providers: registry.list(),
      defaults: { primary: TTS_MODULE.DEFAULT_PRIMARY, fallback: TTS_MODULE.DEFAULT_FALLBACK },
    });
  });

  app.post(TTS_MODULE.ROUTES.SYNTHESIZE, async (req, res) => {
    const body = (req.body ?? {}) as Partial<TtsSynthesizeRequest>;
    const text = typeof body.text === 'string' ? body.text.trim() : '';
    if (!text || text.length > TTS_MODULE.MAX_TEXT_CHARS || typeof body.providerId !== 'string') {
      res.status(HTTP.BAD_REQUEST).json({ error: `providerId and text (1..${TTS_MODULE.MAX_TEXT_CHARS} chars) required` });
      return;
    }
    const emotion: TtsEmotion = EMOTIONS.includes(body.emotion as TtsEmotion) ? (body.emotion as TtsEmotion) : 'normal';
    res.set('Cache-Control', 'no-store');
    try {
      const { clip, cached } = await orchestrator.synthesize({
        providerId: body.providerId,
        text,
        emotion,
        language: body.language === 'EN' ? 'EN' : 'VI',
        config: readConfig(body.config),
        cacheOnly: body.cacheOnly === true,
        background: body.background === true,
      });
      const response: TtsSynthesizeResponse = {
        audioBase64: clip.audio.toString('base64'),
        mimeType: clip.mimeType,
        boundaries: clip.boundaries,
        cached,
      };
      res.json(response);
    } catch (err) {
      if (err instanceof TtsNotCachedError) {
        res.status(HTTP.NOT_FOUND).json({ error: 'not-cached' });
        return;
      }
      if (err instanceof TtsUnavailableError) {
        res.set('Retry-After', String(Math.max(1, Math.ceil(err.retryAfterMs / 1000))));
        res.status(HTTP.UNAVAILABLE).json({ error: 'unavailable', reason: err.message });
        return;
      }
      if (err instanceof TtsProviderError && err.status === HTTP.NOT_FOUND) {
        res.status(HTTP.NOT_FOUND).json({ error: err.message });
        return;
      }
      res.status(HTTP.BAD_GATEWAY).json({ error: 'synthesis failed' });
    }
  });

  app.get(TTS_MODULE.ROUTES.STATUS, (_req, res) => {
    res.set('Cache-Control', 'no-store');
    res.json(orchestrator.getStatus());
  });

  // The overlay registers its menu pieces (composed lines); bounded and validated, no audio is returned
  app.post(TTS_MODULE.ROUTES.REGISTER_STATIC, (req, res) => {
    const raw = (req.body ?? {}) as { phrases?: unknown };
    const phrases = Array.isArray(raw.phrases)
      ? raw.phrases.slice(0, TTS_MODULE.MAX_REGISTERED_PHRASES).filter(isStaticPhrase)
      : [];
    const added = orchestrator.registerStaticPhrases(phrases.map((p) => ({ ...p, text: p.text.trim() })));
    res.json({ added, received: phrases.length });
  });

  app.post(TTS_MODULE.ROUTES.PREWARM, (req, res) => {
    const body = (req.body ?? {}) as { providerId?: unknown; config?: unknown };
    const providerId = typeof body.providerId === 'string' ? body.providerId : '';
    const provider = registry.get(providerId);
    if (!provider) {
      res.status(HTTP.NOT_FOUND).json({ error: `unknown provider ${providerId}` });
      return;
    }
    void orchestrator.prewarmStaticCache(providerId, readConfig(body.config));
    res.status(HTTP.ACCEPTED).json({ started: true, providerId });
  });
}
