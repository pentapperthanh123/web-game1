import React, { useEffect, useState } from 'react';
import { loadFrogMascotEnabled, storeFrogMascotEnabled } from '@shared/frogMascot';
import { getMessages } from '@shared/i18n';
import type { Language } from '@shared/types';
import { triggerFrogMascotEnabled, triggerFrogMascotTest } from '../services/adminBridge';

interface FrogMascotControlsProps {
  language: Language;
}

/** "🐸 Sunflower frog" on/off (kept in localStorage, pushed to the overlay) + shake / frenzy test buttons. */
export const FrogMascotControls: React.FC<FrogMascotControlsProps> = ({ language }) => {
  const msg = getMessages(language);
  const [enabled, setEnabled] = useState<boolean>(loadFrogMascotEnabled);

  // The overlay (OBS) has its own storage: send this Admin's choice once on open
  useEffect(() => {
    triggerFrogMascotEnabled(enabled);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const toggle = () => {
    const next = !enabled;
    setEnabled(next);
    storeFrogMascotEnabled(next);
    triggerFrogMascotEnabled(next);
  };

  return (
    <div className="col-span-2 space-y-1.5 rounded-[12px] border-2 border-[#3B2820]/15 bg-[#F3FAEC] p-2">
      <p className="text-[10.5px] font-black uppercase tracking-wide text-[#4F7A2E]">{msg.frogMascotSectionTitle}</p>
      <button
        type="button"
        onClick={toggle}
        aria-pressed={enabled}
        className={`bar-btn w-full px-2.5 py-1 text-[11px] font-black text-[#3B2820] inline-flex items-center justify-between gap-2 cursor-pointer ${
          enabled ? 'bg-[#CDEBB5] hover:bg-[#BFE3A3]' : 'bg-[#FFFDF9] hover:bg-[#F4EFE6]'
        }`}
      >
        <span className="text-left">{msg.frogMascotToggle}</span>
        <span
          className={`shrink-0 rounded-full border-[1.6px] border-[#3B2820] px-2 py-0.5 text-[10px] ${
            enabled ? 'bg-[#7DBE5E] text-white' : 'bg-[#E8E1D8] text-[#7A5F52]'
          }`}
        >
          {enabled ? msg.frogMascotOn : msg.frogMascotOff}
        </span>
      </button>
      <div className="grid grid-cols-3 gap-1">
        <button
          type="button"
          disabled={!enabled}
          onClick={() => triggerFrogMascotTest('SHAKING')}
          className="bar-btn bg-[#E3F2D6] hover:bg-[#D3EBC0] px-1.5 py-1 text-[10.5px] font-black text-[#3F6B22] cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed truncate"
        >
          {msg.btnTestFrogShake}
        </button>
        <button
          type="button"
          disabled={!enabled}
          onClick={() => triggerFrogMascotTest('FRANTIC')}
          className="bar-btn bg-[#FFF1C2] hover:bg-[#FFE79C] px-1.5 py-1 text-[10.5px] font-black text-[#8A5A12] cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed truncate"
        >
          {msg.btnTestFrogFrantic}
        </button>
        <button
          type="button"
          disabled={!enabled}
          onClick={() => triggerFrogMascotTest('CHEER')}
          className="bar-btn bg-[#FFE3EC] hover:bg-[#FFD0DF] px-1.5 py-1 text-[10.5px] font-black text-[#9E3A5A] cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed truncate"
        >
          {msg.btnTestFrogCheer}
        </button>
      </div>
    </div>
  );
};
