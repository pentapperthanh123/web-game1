/**
 * Compatibility entry point: the barista voice now lives in shared/tts (modular engines + fallback chain).
 * Existing call sites keep importing `sharedTtsPlayer` / `selectPreferredSpeechVoice` from here.
 */
export { baristaTtsPlayer as sharedTtsPlayer, type TtsSpeakRequest } from './tts/baristaTtsPlayer';
export { selectPreferredSpeechVoice } from './tts/providers/webSpeech.provider';
