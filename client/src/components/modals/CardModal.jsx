import { useEffect, useState } from 'react';
import { HelpCircle, Landmark, X } from 'lucide-react';
import { useGameStore } from '../../store/useGameStore.js';

function ChanceIllustration() {
  return (
    <svg viewBox="0 0 120 84" className="mx-auto h-16 w-24 drop-shadow-sm">
      {/* Radial sunburst */}
      <circle cx="60" cy="42" r="34" fill="#FFEDD5" stroke="#EA580C" strokeWidth="3" />
      <circle cx="60" cy="42" r="27" fill="none" stroke="#FDBA74" strokeWidth="2" strokeDasharray="5 4" />
      {/* Bold ? emblem */}
      <text
        x="60"
        y="55"
        textAnchor="middle"
        fontFamily="Georgia, serif"
        fontWeight="900"
        fontSize="48"
        fill="#EA580C"
        stroke="#7C2D12"
        strokeWidth="2"
      >
        ?
      </text>
    </svg>
  );
}

function ChestIllustration() {
  return (
    <svg viewBox="0 0 120 84" className="mx-auto h-16 w-24 drop-shadow-sm">
      <circle cx="60" cy="42" r="34" fill="#DBEAFE" stroke="#1D4ED8" strokeWidth="3" />
      {/* Gold coins */}
      <circle cx="44" cy="28" r="7" fill="#FACC15" stroke="#1E293B" strokeWidth="2" />
      <circle cx="60" cy="24" r="7" fill="#FDE047" stroke="#1E293B" strokeWidth="2" />
      <circle cx="76" cy="28" r="7" fill="#FACC15" stroke="#1E293B" strokeWidth="2" />
      {/* Treasure chest lid & body */}
      <path d="M30 38 C30 26, 90 26, 90 38 Z" fill="#D97706" stroke="#111111" strokeWidth="2.5" />
      <rect x="30" y="38" width="60" height="28" rx="4" fill="#B45309" stroke="#111111" strokeWidth="2.5" />
      <rect x="39" y="29" width="7" height="37" fill="#FACC15" stroke="#111111" strokeWidth="2" />
      <rect x="74" y="29" width="7" height="37" fill="#FACC15" stroke="#111111" strokeWidth="2" />
      <rect x="53" y="34" width="14" height="14" rx="3" fill="#FDE047" stroke="#111111" strokeWidth="2" />
      <circle cx="60" cy="41" r="2.2" fill="#111111" />
    </svg>
  );
}

export function CardModal() {
  const { drawnCard, cardRevealReady, clearDrawnCard } = useGameStore();
  const [secondsLeft, setSecondsLeft] = useState(10);

  useEffect(() => {
    if (!drawnCard || !cardRevealReady) return;
    setSecondsLeft(10);

    const interval = setInterval(() => {
      setSecondsLeft((prev) => (prev > 1 ? prev - 1 : 0));
    }, 1000);

    const timer = setTimeout(() => {
      clearDrawnCard();
    }, 10000);

    return () => {
      clearInterval(interval);
      clearTimeout(timer);
    };
  }, [drawnCard, cardRevealReady, clearDrawnCard]);

  if (!drawnCard || !cardRevealReady) return null;

  const isChance = drawnCard.deck === 'chance';
  const player = useGameStore.getState().gameState?.players?.[drawnCard.userId];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#050D21]/80 p-4"
      onClick={clearDrawnCard}
    >
      <div
        className="animate-card-reveal cr-parchment relative w-full max-w-[310px] p-2.5 shadow-[0_18px_40px_rgba(0,0,0,0.65)]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top-Right Close Button */}
        <button
          type="button"
          onClick={clearDrawnCard}
          className="cr-btn-red absolute -top-2.5 -right-2.5 z-10 flex h-8 w-8 items-center justify-center rounded-full p-0 shadow-lg"
          aria-label="Close card"
        >
          <X className="h-4 w-4" />
        </button>
        {/* Collectible Monopoly Card Inner Frame */}
        <div
          className={`flex min-h-[290px] flex-col justify-between rounded-2xl border-[3px] p-4 text-center ${
            isChance ? 'border-[#EA580C]' : 'border-[#2563EB]'
          }`}
        >
          <div className="flex items-center justify-between">
            <span
              className={`font-game text-xs uppercase ${
                isChance ? 'text-[#EA580C]' : 'text-[#2563EB]'
              }`}
            >
              {isChance ? '?' : '$'}
            </span>
            <div
              className={`font-game cr-stroke-sm inline-flex items-center gap-1.5 rounded-xl border-2 border-[#0D1E40] px-3.5 py-1 text-xs tracking-wider text-white uppercase shadow-[0_2px_0_#0D1E40] ${
                isChance
                  ? 'bg-gradient-to-b from-[#FF9233] to-[#EA580C]'
                  : 'bg-gradient-to-b from-[#5CB8FF] to-[#135ED1]'
              }`}
            >
              {isChance ? <HelpCircle className="h-3.5 w-3.5" /> : <Landmark className="h-3.5 w-3.5" />}
              <span>{isChance ? 'Chance' : 'Community Chest'}</span>
            </div>
            <span
              className={`font-game text-xs uppercase ${
                isChance ? 'text-[#EA580C]' : 'text-[#2563EB]'
              }`}
            >
              {isChance ? '?' : '$'}
            </span>
          </div>

          <div className="my-3 space-y-2.5">
            {isChance ? <ChanceIllustration /> : <ChestIllustration />}
            {player && (
              <div className="text-[10px] font-black tracking-wider text-[#64748B] uppercase">
                Drawn by {player.name}
              </div>
            )}
            <p className="text-sm font-black leading-snug text-[#132342]">
              {drawnCard.card?.text}
            </p>
          </div>

          <button
            type="button"
            onClick={clearDrawnCard}
            className="cr-btn-gold w-full py-2.5 text-sm"
          >
            Close ({secondsLeft}s)
          </button>
        </div>
      </div>
    </div>
  );
}
