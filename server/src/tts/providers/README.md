# TTS providers (Drink Bar barista voice)

Every voice engine is one adapter. Playback, lip-sync, subtitles, caching and the
circuit breaker live outside the adapters, so adding a vendor never touches them.

## Built in

| id | file | word boundaries |
|---|---|---|
| `edge-hoaimy` | `edgeHoaiMy.provider.ts` | yes |
| `google` | `googleTts.provider.ts` | no (the overlay spreads the words evenly over the clip) |
| `custom-endpoint` | `customHttpMcp.provider.ts` | if the endpoint returns them |
| `web-speech` | `apps/drink-bar/shared/tts/providers/webSpeech.provider.ts` (runs in the browser) | estimated |

## Add a provider (ElevenLabs, Vbee, FPT.AI, Azure, an MCP bridge...)

1. Copy `customHttpMcp.provider.ts` to `myVendor.provider.ts` and implement
   `IServerTtsProvider` (see `../types.ts`):
   - `meta.id`: unique id. `meta.label`: name shown in the Admin dropdown.
   - `meta.configFields`: the inputs the Admin shows for this engine (`apiKey`, `voiceId`...).
     Use `type: 'password'` for secrets.
   - `synthesize({ text, emotion, language, config })`: return `{ audio, mimeType, boundaries }`.
     `boundaries` can be `[]`.
   - Throw `TtsProviderError(message, status)`. A 403 / 429 status opens this provider's
     breaker for 10 minutes; the overlay then moves to the next engine in its chain.
2. Register it in `../ttsRegistry.ts` (`createDefaultTtsRegistry`).

The Admin panel lists it automatically (`GET /api/tts/providers`). Its static lines are
cached under `server/cache/tts-static/{id}/` as soon as someone presses
"⚡ Nạp cache âm tĩnh" with it selected.

## MCP TTS bridge

Point the `custom-endpoint` provider at a small HTTP bridge in front of the MCP server.
The bridge receives `POST { text, emotion, language, voiceId }` and answers either
raw audio or JSON `{ audioBase64, mimeType, boundaries }`.
