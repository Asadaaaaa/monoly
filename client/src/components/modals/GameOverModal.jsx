import { Trophy, Crown } from 'lucide-react';
import { useGameStore } from '../../store/useGameStore.js';

export function GameOverModal({ onReturnHome }) {
  const { gameOverSummary, gameState } = useGameStore();
  if (!gameOverSummary && gameState?.phase !== 'GAME_OVER') return null;

  const rankings = gameOverSummary?.rankings || gameState?.rankings || [];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#050D21]/85 p-4">
      <div className="cr-panel-lg w-full max-w-sm p-6">
        <div className="text-center">
          <div className="relative mx-auto mb-3 flex h-16 w-16 items-center justify-center rounded-2xl border-[3px] border-[#261200] bg-gradient-to-b from-[#FFE259] to-[#F48C06] text-[#261200] shadow-[0_5px_0_#9E4B00]">
            <Trophy className="h-9 w-9" />
            <Crown className="absolute -top-4 h-7 w-7 text-[#FFE259] drop-shadow-[0_2px_0_#261200]" />
          </div>
          <h2 className="font-game cr-stroke-gold text-3xl text-[#FFE259] uppercase">
            Victory!
          </h2>
          <p className="mt-1 text-xs font-black text-[#DBEAFE] uppercase">
            Winner: {rankings[0]?.name || '-'} (${(rankings[0]?.netWorth || 0).toLocaleString()})
          </p>
        </div>

        <div className="mt-4 space-y-2">
          {rankings.map((r) => (
            <div
              key={r.userId}
              className={`font-game flex items-center justify-between rounded-2xl border-[3px] px-3.5 py-2.5 text-sm uppercase ${
                r.rank === 1
                  ? 'border-[#261200] bg-gradient-to-b from-[#FFE259] to-[#F48C06] text-[#261200] shadow-[0_3px_0_#9E4B00]'
                  : 'border-[#07132B] bg-[#0D2047] text-white'
              }`}
            >
              <span>#{r.rank} {r.name}</span>
              <span>${r.netWorth.toLocaleString()}</span>
            </div>
          ))}
        </div>

        <button
          type="button"
          onClick={onReturnHome}
          className="cr-btn-gold mt-5 w-full py-3.5 text-base"
        >
          Back to Arena
        </button>
      </div>
    </div>
  );
}
