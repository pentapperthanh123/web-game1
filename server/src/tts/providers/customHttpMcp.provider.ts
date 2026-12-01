import { CUSTOM_ENDPOINT_TTS, TTS_MODULE } from '../ttsConfig.js';
import {
  TtsProviderError,
  type IServerTtsProvider,
  type TtsAudioResult,
  type TtsProviderMeta,
  type TtsSynthesisInput,
  type WordBoundary,
} from '../types.js';

/**
 * Template provider for any HTTP TTS service or an MCP TTS bridge.
 * POST {endpointUrl} with JSON { text, emotion, language, voiceId } (+ "Authorization: Bearer {apiKey}").
 * Accepts either raw audio (Content-Type audio/*) or JSON { audioBase64, mimeType?, boundaries? }.
 * Copy this file to add ElevenLabs / Vbee / FPT.AI with their own request shape.
 */
export class CustomHttpMcpProvider implements IServerTtsProvider {
  readonly meta: TtsProviderMeta = {
    id: CUSTOM_ENDPOINT_TTS.ID,
    label: CUSTOM_ENDPOINT_TTS.LABEL,
    runtime: 'server',
    supportsWordBoundary: true,
    configFields: [
      { key: 'endpointUrl', label: 'Endpoint URL', type: 'text', placeholder: 'http://localhost:9000/tts' },
      { key: 'apiKey', label: 'API key', type: 'password' },
      { key: 'voiceId', label: 'Voice ID', type: 'text' },
    ],
  };

  async synthesize(input: TtsSynthesisInput): Promise<TtsAudioResult> {
    const endpoint = parseEndpoint(input.config.endpointUrl);
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    const apiKey = input.config.apiKey?.trim();
    if (apiKey) headers.Authorization = `Bearer ${apiKey}`;

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), CUSTOM_ENDPOINT_TTS.TIMEOUT_MS);
    try {
      const response = await fetch(endpoint, {
        method: 'POST',
        signal: controller.signal,
        headers,
        body: JSON.stringify({
          text: input.text,
          emotion: input.emotion,
          language: input.language,
          voiceId: input.config.voiceId ?? '',
        }),
      });
      if (!response.ok) {
        throw new TtsProviderError(`endpoint returned ${response.status}`, response.status);
      }
      const contentType = response.headers.get('content-type') ?? '';
      if (contentType.startsWith('audio/') || contentType.includes('octet-stream')) {
        const audio = Buffer.from(await response.arrayBuffer());
        return validated({ audio, mimeType: contentType.split(';')[0] || 'audio/mpeg', boundaries: [] });
      }
      const body = (await response.json()) as { audioBase64?: string; mimeType?: string; boundaries?: WordBoundary[] };
      if (!body.audioBase64) throw new TtsProviderError('endpoint answered without audioBase64');
      return validated({
        audio: Buffer.from(body.audioBase64, 'base64'),
        mimeType: body.mimeType || 'audio/mpeg',
        boundaries: Array.isArray(body.boundaries) ? body.boundaries : [],
      });
    } catch (err) {
      if (err instanceof TtsProviderError) throw err;
      throw new TtsProviderError(err instanceof Error ? err.message : String(err));
    } finally {
      clearTimeout(timer);
    }
  }
}

function parseEndpoint(raw: string | undefined): URL {
  let url: URL;
  try {
    url = new URL(raw?.trim() ?? '');
  } catch {
    throw new TtsProviderError('endpointUrl is missing or not a URL');
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new TtsProviderError('endpointUrl must be http(s)');
  }
  return url;
}

function validated(result: TtsAudioResult): TtsAudioResult {
  if (result.audio.length < TTS_MODULE.MIN_AUDIO_BYTES) {
    throw new TtsProviderError(`clip too short (${result.audio.length} bytes)`);
  }
  return result;
}
