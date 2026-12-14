import { Coins } from 'lucide-react';
import { useGameStore } from '../../store/useGameStore.js';

export function MoneyTransferOverlay() {
  const { cashNotifEvents } = useGameStore();
  const transfers = (cashNotifEvents || []).filter(
    (e) => e.kind === 'TRANSFER' || e.kind === 'BANK_PAY' || e.kind === 'BANK_GAIN'
  );

  if (transfers.length === 0) return null;

  return (
    <div className="pointer-events-none absolute top-[116px] left-2.5 z-30 flex flex-col items-start gap-1.5 md:top-[124px] md:left-3">
      {transfers.map((ev) => (
        <div
          key={ev.id}
          className="cr-panel animate-transfer-banner flex max-w-[260px] items-center gap-1.5 px-2.5 py-1 shadow-xl"
        >
          {/* Payer Badge */}
          <div className="flex items-center gap-1">
            <span
              className="h-2 w-2 shrink-0 rounded-full border border-[#07132B]"
              style={{ backgroundColor: ev.fromColor || '#1E4484' }}
            />
            <span className="max-w-[56px] truncate text-[10px] font-black text-white uppercase">
              {ev.fromName}
            </span>
          </div>

          {/* Flying Gold Coins + Amount */}
          <div className="flex items-center gap-1 rounded-lg border border-[#261200] bg-[#0B1B3B] px-1.5 py-0.5">
            <div className="relative flex w-5 items-center justify-center overflow-hidden">
              <Coins
                className="animate-coin-fly h-3 w-3 text-[#FFE259]"
                style={{ animationDelay: '0ms' }}
              />
              <Coins
                className="animate-coin-fly absolute h-2.5 w-2.5 text-[#FFB703]"
                style={{ animationDelay: '220ms' }}
              />
            </div>
            <span className="font-game cr-stroke-gold text-xs text-[#FFE259]">
              ${ev.amount.toLocaleString()}
            </span>
          </div>

          {/* Receiver Badge */}
          <div className="flex items-center gap-1">
            <span
              className="h-2 w-2 shrink-0 rounded-full border border-[#07132B]"
              style={{ backgroundColor: ev.toColor || '#1E4484' }}
            />
            <span className="max-w-[56px] truncate text-[10px] font-black text-[#7DF249] uppercase">
              {ev.toName}
            </span>
          </div>
        </div>
      ))}
    </div>
  );
}
