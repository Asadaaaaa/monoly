import { useEffect, useState } from 'react';
import { useGameStore } from '../../store/useGameStore.js';

export function TurnShuffleOverlay() {
  const { gameState, shufflingTurnOrder, clearTurnShuffle } = useGameStore();
  const [displayOrder, setDisplayOrder] = useState([]);
  const [locked, setLocked] = useState(false);

  const turnOrder = gameState?.turnOrder || [];
  const players = gameState?.players || {};

  useEffect(() => {
    if (!shufflingTurnOrder || turnOrder.length === 0) return;
    setLocked(false);
    setDisplayOrder([...turnOrder]);

    const shuffleInterval = setInterval(() => {
      setDisplayOrder((prev) => {
        const copy = [...(prev.length ? prev : turnOrder)];
        for (let i = copy.length - 1; i > 0; i -= 1) {
          const j = Math.floor(Math.random() * (i + 1));
          [copy[i], copy[j]] = [copy[j], copy[i]];
        }
        return copy;
      });
    }, 110);

    const lockTimer = setTimeout(() => {
      clearInterval(shuffleInterval);
      setDisplayOrder([...turnOrder]);
      setLocked(true);
    }, 1700);

    const doneTimer = setTimeout(() => {
      clearTurnShuffle();
    }, 3400);

    return () => {
      clearInterval(shuffleInterval);
      clearTimeout(lockTimer);
      clearTimeout(doneTimer);
    };
  }, [shufflingTurnOrder, turnOrder.join(','), clearTurnShuffle]);

  if (!shufflingTurnOrder || turnOrder.length === 0) return null;

  const firstUid = turnOrder[0];
  const firstPlayer = players[firstUid];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#050D21]/82 p-4 backdrop-blur-xs">
      <div className="cr-panel-lg w-full max-w-xs space-y-3.5 p-4 text-center shadow-[0_20px_50px_rgba(0,0,0,0.7)]">
        <div className="flex items-center justify-center">
          <h3 className="font-game cr-stroke-sm text-lg text-[#FFE259] uppercase">
            {locked ? 'Turn Order Set!' : 'Shuffling Turn Order'}
          </h3>
        </div>

        <div className="space-y-2">
          {displayOrder.map((uid, idx) => {
            const p = players[uid];
            if (!p) return null;
            const isFirst = locked && idx === 0;
            return (
              <div
                key={uid}
                className={`flex items-center justify-between rounded-xl border-2 px-3 py-2 transition-all duration-150 ${
                  isFirst
                    ? 'scale-[1.03] border-[#FFC82C] bg-gradient-to-r from-[#FFE259]/25 to-[#F59E0B]/25 shadow-[0_0_16px_rgba(255,226,89,0.35)]'
                    : 'border-[#2E5AA8] bg-[#0B1E44]/90'
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <span
                    className={`font-game flex h-6 w-6 items-center justify-center rounded-lg text-xs ${
                      isFirst
                        ? 'bg-[#FFE259] text-[#1C1200]'
                        : 'bg-[#1D3E7A] text-[#93C5FD]'
                    }`}
                  >
                    #{idx + 1}
                  </span>
                  <span
                    className="h-4 w-4 shrink-0 rounded-full border-2 border-[#07132B]"
                    style={{ backgroundColor: p.colourHex || '#2785FF' }}
                  />
                  <span className="font-bold text-sm text-white">{p.name}</span>
                </div>
                {isFirst && (
                  <span className="font-game rounded-md bg-[#42C41F] px-2 py-0.5 text-[10px] text-white uppercase">
                    First!
                  </span>
                )}
              </div>
            );
          })}
        </div>

        {locked && firstPlayer && (
          <div className="text-xs font-extrabold text-[#86EFAC]">
            {firstPlayer.name} rolls first!
          </div>
        )}
      </div>
    </div>
  );
}
