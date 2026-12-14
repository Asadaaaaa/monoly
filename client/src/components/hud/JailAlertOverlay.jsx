import { Lock } from 'lucide-react';
import { useGameStore } from '../../store/useGameStore.js';

export function JailAlertOverlay() {
  const { jailAlertBanner } = useGameStore();
  if (!jailAlertBanner) return null;

  return (
    <div className="pointer-events-none absolute inset-0 z-40 flex items-center justify-center p-4">
      <div className="cr-panel-lg animate-card-reveal w-full max-w-xs border-[#FF7070] p-5 text-center shadow-2xl">
        <div className="mx-auto mb-2.5 flex h-12 w-12 items-center justify-center rounded-2xl border-2 border-[#2E0707] bg-gradient-to-b from-[#FF7070] to-[#C41919] text-white shadow-[0_4px_0_#7D0F0F]">
          <Lock className="h-6 w-6" />
        </div>
        <div className="font-game cr-stroke text-2xl text-[#FF7070] uppercase">
          Sent To Jail!
        </div>
        <div className="mt-1 text-xs font-black text-white uppercase">
          {jailAlertBanner.playerName}
        </div>
        <div className="mt-2 rounded-xl border border-[#2E0707] bg-[#4A0D0D] px-3 py-1.5 text-xs font-extrabold text-[#FFE259]">
          {jailAlertBanner.label}
        </div>
      </div>
    </div>
  );
}
