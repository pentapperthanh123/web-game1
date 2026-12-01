import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Gauge, Mic, Volume2, Zap } from 'lucide-react';
import { BARISTA_TTS_CLIENT } from '@shared/baristaVoice';
import { WebSpeechProvider } from '@shared/tts/providers/webSpeech.provider';
import { loadStoredTtsSettings, storeTtsSettings } from '@shared/tts/ttsSettings';
import type { TtsEngineSettings, TtsProviderMeta, TtsSynthesizeRequest } from '@shared/tts/types';
import { sharedTtsPlayer } from '@shared/ttsPlayer';
import type { Language } from '@shared/types';
import { drinkBarAdminBridge, triggerSpeakCustomText } from '../services/adminBridge';

interface TtsVoicePanelProps {
  language: Language;
  ttsEnabled: boolean;
}

interface ProviderStatus {
  id: string;
  label: string;
  breakerOpenUntil: number | null;
  breakerReason: string | null;
  staticTotal: number;
  staticReady: number;
  staticFromDisk: number;
  prewarm: 'idle' | 'running' | 'done' | 'skipped';
  diskLoadMs: number | null;
}

interface TtsStatusResponse {
  providers: ProviderStatus[];
  dynamicCached: number;
  lastServed: { providerId: string; at: number; cached: boolean } | null;
}

const WEB_SPEECH_META = new WebSpeechProvider().meta;

const SELECT_CLASS =
  'w-full rounded-lg border-[1.6px] border-[#3B2820]/30 bg-[#FFFDF9] px-2 py-1 text-[11px] font-bold text-[#3B2820]';
const BUTTON_CLASS =
  'inline-flex items-center gap-1 rounded-full border-[1.6px] border-[#3B2820] px-2.5 py-1 text-[10.5px] font-black text-[#3B2820] shadow-[0_1.5px_0_#3B2820] disabled:opacity-50 cursor-pointer';

/** Push the engine chain to the overlay (OBS has its own localStorage) and use it for relayed lines here too. */
function applySettings(settings: TtsEngineSettings): void {
  storeTtsSettings(settings);
  sharedTtsPlayer.setSettings(settings);
  drinkBarAdminBridge.emitAdminAction('SET_TTS_SETTINGS', { ttsSettings: settings });
}

/** "🎙️ CẤU HÌNH GIỌNG ĐỌC (TTS)": engine chain, per-engine config, test line, static cache and live status. */
export const TtsVoicePanel: React.FC<TtsVoicePanelProps> = ({ language, ttsEnabled }) => {
  const [providers, setProviders] = useState<TtsProviderMeta[]>([WEB_SPEECH_META]);
  const [serverReachable, setServerReachable] = useState<boolean | null>(null);
  const [settings, setSettings] = useState<TtsEngineSettings>(loadStoredTtsSettings);
  const [status, setStatus] = useState<TtsStatusResponse | null>(null);
  const [probeText, setProbeText] = useState<string>('');
  const [prewarmNote, setPrewarmNote] = useState<string>('');

  // Engine list from the server registry (+ the browser voice that runs locally)
  useEffect(() => {
    let cancelled = false;
    fetch(BARISTA_TTS_CLIENT.ROUTES.PROVIDERS)
      .then((res) => (res.ok ? (res.json() as Promise<{ providers: TtsProviderMeta[] }>) : Promise.reject()))
      .then((body) => {
        if (cancelled) return;
        setProviders([...body.providers, WEB_SPEECH_META]);
        setServerReachable(true);
      })
      .catch(() => {
        if (!cancelled) setServerReachable(false);
      });
    // The overlay may have older settings: send this Admin's choice once on open
    applySettings(settings);
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Live status (breakers, static cache counts, last engine that served a line)
  useEffect(() => {
    let cancelled = false;
    const poll = () => {
      fetch(BARISTA_TTS_CLIENT.ROUTES.STATUS)
        .then((res) => (res.ok ? (res.json() as Promise<TtsStatusResponse>) : Promise.reject()))
        .then((body) => {
          if (!cancelled) {
            setStatus(body);
            setServerReachable(true);
          }
        })
        .catch(() => {
          if (!cancelled) setServerReachable(false);
        });
    };
    poll();
    const timer = window.setInterval(poll, BARISTA_TTS_CLIENT.STATUS_POLL_MS);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, []);

  const update = useCallback((next: TtsEngineSettings) => {
    setSettings(next);
    applySettings(next);
  }, []);

  const metaById = useMemo(() => new Map(providers.map((meta) => [meta.id, meta])), [providers]);
  const primaryMeta = metaById.get(settings.primaryProviderId);
  const fallbackMeta = metaById.get(settings.fallbackProviderId);
  const primaryStatus = status?.providers.find((p) => p.id === settings.primaryProviderId) ?? null;
  const now = Date.now();
  const primaryTripped = Boolean(primaryStatus?.breakerOpenUntil && primaryStatus.breakerOpenUntil > now);

  const setConfigValue = (providerId: string, key: string, value: string) => {
    update({
      ...settings,
      providerConfigs: {
        ...settings.providerConfigs,
        [providerId]: { ...(settings.providerConfigs[providerId] ?? {}), [key]: value },
      },
    });
  };

  // "🔊 Nghe thử": the overlay speaks a sample (voice + lip-sync on stage); here we time the main engine
  const handleTest = async () => {
    const sample = BARISTA_TTS_CLIENT.SAMPLE_TEXT[language];
    triggerSpeakCustomText(sample, true);
    if (!primaryMeta || primaryMeta.runtime !== 'server') {
      setProbeText(`${primaryMeta?.label ?? settings.primaryProviderId}: chạy trên trình duyệt (0ms)`);
      return;
    }
    const body: TtsSynthesizeRequest = {
      providerId: primaryMeta.id,
      text: sample,
      emotion: 'normal',
      language,
      config: settings.providerConfigs[primaryMeta.id] ?? {},
    };
    const started = performance.now();
    try {
      const res = await fetch(BARISTA_TTS_CLIENT.ROUTES.SYNTHESIZE, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const ms = Math.round(performance.now() - started);
      if (res.status === 503) setProbeText(`⚠️ ${primaryMeta.label} đang tạm ngắt mạch (${ms}ms)`);
      else if (!res.ok) setProbeText(`⚠️ ${primaryMeta.label} lỗi ${res.status} sau ${ms}ms`);
      else {
        const json = (await res.json()) as { cached?: boolean };
        setProbeText(`⏱ ${primaryMeta.label}: ${ms}ms${json.cached ? ' (cache)' : ''}`);
      }
    } catch {
      setProbeText('⚠️ Không gọi được server TTS');
    }
  };

  const handlePrewarm = async () => {
    if (!primaryMeta || primaryMeta.runtime !== 'server') {
      setPrewarmNote('Engine trình duyệt không cần cache');
      return;
    }
    try {
      const res = await fetch(BARISTA_TTS_CLIENT.ROUTES.PREWARM, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          providerId: primaryMeta.id,
          config: settings.providerConfigs[primaryMeta.id] ?? {},
        }),
      });
      setPrewarmNote(res.ok ? `Đang nạp cache tĩnh cho ${primaryMeta.label}...` : `Không nạp được (${res.status})`);
    } catch {
      setPrewarmNote('Không gọi được server TTS');
    }
  };

  const renderConfigFields = (meta: TtsProviderMeta | undefined) => {
    if (!meta?.configFields?.length) return null;
    return (
      <div className="grid grid-cols-1 gap-1 rounded-lg bg-[#FFF7F9] p-1.5">
        {meta.configFields.map((field) => (
          <label key={`${meta.id}:${field.key}`} className="flex flex-col gap-0.5 text-[10px] font-bold text-[#7A5F52]">
            {meta.label} · {field.label}
            <input
              type={field.type}
              value={settings.providerConfigs[meta.id]?.[field.key] ?? ''}
              placeholder={field.placeholder}
              onChange={(event) => setConfigValue(meta.id, field.key, event.target.value)}
              className={SELECT_CLASS}
              autoComplete="off"
            />
          </label>
        ))}
      </div>
    );
  };

  let badge: { text: string; tone: string };
  if (serverReachable === false) {
    badge = { text: '⚠️ Không kết nối server TTS · đang dùng Web Speech', tone: 'bg-[#FDE2E8] text-[#881337]' };
  } else if (primaryTripped) {
    const minutes = Math.max(1, Math.round(((primaryStatus?.breakerOpenUntil ?? now) - now) / 60_000));
    badge = {
      text: `⚠️ ${primaryMeta?.label ?? ''} tạm ngắt mạch ~${minutes} phút · Fallback: ${fallbackMeta?.label ?? settings.fallbackProviderId}`,
      tone: 'bg-[#FFF1C2] text-[#8A5200]',
    };
  } else {
    badge = { text: `🎙️ ${primaryMeta?.label ?? settings.primaryProviderId}`, tone: 'bg-[#E3F6EC] text-[#1E6A54]' };
  }
  const lastServedLabel = status?.lastServed
    ? metaById.get(status.lastServed.providerId)?.label ?? status.lastServed.providerId
    : null;

  return (
    <section className="rounded-2xl border-[2px] border-[#3B2820] bg-[#FFFDF9] p-2.5 space-y-2 shadow-[0_2px_0_#3B2820]">
      <h3 className="flex items-center gap-1.5 text-[11.5px] font-black text-[#3B2820]">
        <Mic className="w-3.5 h-3.5" strokeWidth={2.6} />
        🎙️ CẤU HÌNH GIỌNG ĐỌC (TTS)
        {!ttsEnabled && <span className="text-[9.5px] font-bold text-[#B0475F]">(TTS đang tắt)</span>}
      </h3>

      <div className={`rounded-lg px-2 py-1 text-[10.5px] font-black ${badge.tone}`}>{badge.text}</div>
      {primaryStatus && primaryMeta?.runtime === 'server' && (
        <p className="text-[10px] font-bold text-[#7A5F52]">
          Câu tĩnh: {primaryStatus.staticReady}/{primaryStatus.staticTotal} trên RAM · {primaryStatus.staticFromDisk} nạp từ
          đĩa{primaryStatus.diskLoadMs !== null ? ` (${primaryStatus.diskLoadMs}ms)` : ''}
          {primaryStatus.prewarm === 'running' ? ' · đang tạo thêm...' : ''}
          {lastServedLabel ? ` · Engine phát gần nhất: ${lastServedLabel}` : ''}
        </p>
      )}

      <div className="grid grid-cols-2 gap-1.5">
        <label className="flex flex-col gap-0.5 text-[10px] font-black text-[#7A5F52]">
          Engine chính
          <select
            className={SELECT_CLASS}
            value={settings.primaryProviderId}
            onChange={(event) => update({ ...settings, primaryProviderId: event.target.value })}
          >
            {providers.map((meta) => (
              <option key={meta.id} value={meta.id}>
                {meta.label}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-0.5 text-[10px] font-black text-[#7A5F52]">
          Engine dự phòng
          <select
            className={SELECT_CLASS}
            value={settings.fallbackProviderId}
            onChange={(event) => update({ ...settings, fallbackProviderId: event.target.value })}
          >
            {providers.map((meta) => (
              <option key={meta.id} value={meta.id}>
                {meta.label}
              </option>
            ))}
          </select>
        </label>
      </div>

      {renderConfigFields(primaryMeta)}
      {fallbackMeta?.id !== primaryMeta?.id && renderConfigFields(fallbackMeta)}

      <p className="text-[9.5px] font-bold text-[#8C6D60]">
        Chuỗi dự phòng: {primaryMeta?.label ?? settings.primaryProviderId} → {fallbackMeta?.label ?? settings.fallbackProviderId} →{' '}
        {WEB_SPEECH_META.label}
      </p>

      <div className="flex flex-wrap items-center gap-1.5">
        <button type="button" className={`${BUTTON_CLASS} bg-[#FFE4EC]`} onClick={() => void handleTest()}>
          <Volume2 className="w-3 h-3" strokeWidth={2.6} />
          🔊 Nghe thử
        </button>
        <button type="button" className={`${BUTTON_CLASS} bg-[#FFF1C2]`} onClick={() => void handlePrewarm()}>
          <Zap className="w-3 h-3" strokeWidth={2.6} />
          ⚡ Nạp cache âm tĩnh
        </button>
      </div>
      {probeText && (
        <p className="flex items-center gap-1 text-[10px] font-bold text-[#3B2820]">
          <Gauge className="w-3 h-3" strokeWidth={2.6} />
          {probeText}
        </p>
      )}
      {prewarmNote && <p className="text-[10px] font-bold text-[#7A5F52]">{prewarmNote}</p>}
    </section>
  );
};
