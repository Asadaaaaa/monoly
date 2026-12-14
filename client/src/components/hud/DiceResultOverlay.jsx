import { Dices } from 'lucide-react';
import { useGameStore } from '../../store/useGameStore.js';

function DieFace({ value }) {
  const pips = {
    1: [[16, 16]],
    2: [[9, 9], [23, 23]],
    3: [[9, 9], [16, 16], [23, 23]],
    4: [[9, 9], [23, 9], [9, 23], [23, 23]],
    5: [[9, 9], [23, 9], [16, 16], [9, 23], [23, 23]],
    6: [[9, 8], [23, 8], [9, 16], [23, 16], [9, 24], [23, 24]],
  };
  return (
    <svg viewBox="0 0 32 32" className="h-10 w-10 rounded-lg border-2 border-[#07132B] bg-[#FFFDF7] shadow-md">
      {(pips[value] || []).map(([cx, cy], idx) => (
        <circle key={idx} cx={cx} cy={cy} r="2.7" fill="#09152E" />
      ))}
    </svg>
  );
}

export function DiceResultOverlay() {
  const { diceResultBanner } = useGameStore();
  if (!diceResultBanner) return null;

  const [d1, d2] = diceResultBanner.dice || [1, 1];
  const isTriple = diceResultBanner.doublesCount >= 3;

  return (
    <div className="pointer-events-none absolute inset-0 z-30 flex items-center justify-center p-4">
      <div className="cr-panel-lg animate-card-reveal min-w-[210px] px-6 py-4 text-center shadow-2xl">
        <div className="flex items-center justify-center gap-1.5 text-[11px] font-black tracking-wider text-[#93C5FD] uppercase">
          <Dices className="h-3.5 w-3.5 text-[#FFE259]" />
          <span>{diceResultBanner.playerName} Rolled</span>
        </div>

        <div className="mt-2.5 flex items-center justify-center gap-3">
          <DieFace value={d1} />
          <span className="font-game cr-stroke-sm text-2xl text-white">+</span>
          <DieFace value={d2} />
        </div>

        <div className="font-game cr-stroke-gold mt-2 text-5xl leading-none text-[#FFE259]">
          {diceResultBanner.total}
        </div>

        {isTriple ? (
          <div className="mt-2 inline-block rounded-lg border-2 border-[#2E0707] bg-[#EA3333] px-2.5 py-0.5 text-[10px] font-black text-white uppercase">
            3× Doubles • Jail!
          </div>
        ) : diceResultBanner.isDouble ? (
          <div className="mt-2 inline-block rounded-lg border-2 border-[#261200] bg-gradient-to-b from-[#FFE259] to-[#F48C06] px-2.5 py-0.5 text-[10px] font-black text-[#261200] uppercase">
            Doubles!
          </div>
        ) : null}
      </div>
    </div>
  );
}
