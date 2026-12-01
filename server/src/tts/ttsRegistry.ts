import { CustomHttpMcpProvider } from './providers/customHttpMcp.provider.js';
import { EdgeHoaiMyProvider } from './providers/edgeHoaiMy.provider.js';
import { GoogleTtsProvider } from './providers/googleTts.provider.js';
import type { IServerTtsProvider, TtsProviderMeta } from './types.js';

/** The engines the server can call. The overlay lists them via GET /api/tts/providers. */
export class TtsRegistry {
  private readonly providers = new Map<string, IServerTtsProvider>();

  register(provider: IServerTtsProvider): this {
    if (this.providers.has(provider.meta.id)) {
      throw new Error(`TTS provider "${provider.meta.id}" is already registered`);
    }
    this.providers.set(provider.meta.id, provider);
    return this;
  }

  get(id: string): IServerTtsProvider | undefined {
    return this.providers.get(id);
  }

  list(): TtsProviderMeta[] {
    return Array.from(this.providers.values(), (provider) => provider.meta);
  }
}

/** Built-in engines. Add a vendor adapter here (see providers/README.md). */
export function createDefaultTtsRegistry(): TtsRegistry {
  return new TtsRegistry()
    .register(new EdgeHoaiMyProvider())
    .register(new GoogleTtsProvider())
    .register(new CustomHttpMcpProvider());
}
