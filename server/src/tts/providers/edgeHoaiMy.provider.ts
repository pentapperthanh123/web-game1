import { MsEdgeTTS, OUTPUT_FORMAT } from 'msedge-tts';
import { EDGE_HOAIMY, TTS_MODULE } from '../ttsConfig.js';
import {
  TtsProviderError,
  type IServerTtsProvider,
  type TtsAudioResult,
  type TtsProviderMeta,
  type TtsSynthesisInput,
  type WordBoundary,
} from '../types.js';

export function escapeXml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/'/g, '&apos;')
    .replace(/"/g, '&quot;');
}

function parseWordBoundaries(chunks: readonly string[]): WordBoundary[] {
  const words: WordBoundary[] = [];
  for (const chunk of chunks) {
    let parsed: unknown;
    try {
      parsed = JSON.parse(chunk);
    } catch {
      continue;
    }
    const items = (parsed as { Metadata?: unknown[] }).Metadata;
    if (!Array.isArray(items)) continue;
    for (const item of items) {
      const entry = item as { Type?: string; Data?: { Offset?: number; Duration?: number; text?: { Text?: string } } };
      const word = entry.Data?.text?.Text ?? '';
      if (entry.Type !== 'WordBoundary' || !word) continue;
      words.push({
        word,
        offsetMs: Math.round((entry.Data?.Offset ?? 0) / EDGE_HOAIMY.TICKS_PER_MS),
        durationMs: Math.round((entry.Data?.Duration ?? 0) / EDGE_HOAIMY.TICKS_PER_MS),
      });
    }
  }
  return words.sort((a, b) => a.offsetMs - b.offsetMs);
}

/** 403 / 429 surface as text in msedge-tts errors: map them to a status so the breaker can react. */
function toProviderError(err: unknown): TtsProviderError {
  const message = err instanceof Error ? err.message : String(err);
  const match = /\b(403|429)\b/.exec(message);
  return new TtsProviderError(message, match ? Number(match[1]) : undefined);
}

export class EdgeHoaiMyProvider implements IServerTtsProvider {
  readonly meta: TtsProviderMeta = {
    id: EDGE_HOAIMY.ID,
    label: EDGE_HOAIMY.LABEL,
    runtime: 'server',
    supportsWordBoundary: true,
    configFields: [
      { key: 'voice', label: 'Giọng Edge (tùy chọn)', type: 'text', placeholder: EDGE_HOAIMY.VOICES.VI },
    ],
  };

  async synthesize(input: TtsSynthesisInput): Promise<TtsAudioResult> {
    const voice = input.config.voice?.trim() || EDGE_HOAIMY.VOICES[input.language];
    const prosody = EDGE_HOAIMY.EMOTION_PROSODY[input.emotion];
    // A fresh WebSocket per line (much faster on the free endpoint than reusing one)
    const tts = new MsEdgeTTS({
      connectionTimeoutMs: EDGE_HOAIMY.CONNECT_TIMEOUT_MS,
      synthesisTimeoutMs: EDGE_HOAIMY.SYNTH_TIMEOUT_MS,
    });
    try {
      await tts.setMetadata(voice, OUTPUT_FORMAT.AUDIO_24KHZ_48KBITRATE_MONO_MP3, { wordBoundaryEnabled: true });
      // Viewer names reach the SSML: escape every XML special character first
      const { audioStream, metadataStream } = tts.toStream(escapeXml(input.text), {
        rate: prosody.rate,
        pitch: prosody.pitch,
      });
      const metaChunks: string[] = [];
      metadataStream?.on('data', (chunk: Buffer | string) => metaChunks.push(chunk.toString()));
      metadataStream?.on('error', () => {
        // The audio stream reports the same failure
      });
      const audioChunks: Buffer[] = [];
      await new Promise<void>((resolve, reject) => {
        audioStream.on('data', (chunk: Buffer) => audioChunks.push(chunk));
        audioStream.on('end', () => resolve());
        audioStream.on('error', reject);
      });
      const audio = Buffer.concat(audioChunks);
      if (audio.length < TTS_MODULE.MIN_AUDIO_BYTES) {
        throw new TtsProviderError(`clip too short (${audio.length} bytes)`);
      }
      return { audio, mimeType: 'audio/mpeg', boundaries: parseWordBoundaries(metaChunks) };
    } catch (err) {
      throw err instanceof TtsProviderError ? err : toProviderError(err);
    } finally {
      tts.close();
    }
  }
}
