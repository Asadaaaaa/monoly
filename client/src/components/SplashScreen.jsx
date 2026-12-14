import { Crown, Dices } from 'lucide-react';
import { APP_VERSION } from '../utils/versionCheck.js';

export function SplashScreen({ fading = false }) {
  return (
    <div
      className={`game-surface fixed inset-0 z-[80] flex flex-col items-center justify-between px-6 py-10 transition-opacity duration-300 ${
        fading ? 'pointer-events-none opacity-0' : 'opacity-100'
      }`}
    >
      <div />

      <div className="relative flex flex-col items-center text-center">
        <div className="cr-arena-glow pointer-events-none absolute -inset-16" />

        <div className="animate-card-reveal relative mb-5 flex h-24 w-24 items-center justify-center rounded-3xl border-[4px] border-[#261200] bg-gradient-to-b from-[#FFE259] to-[#F48C06] text-[#261200] shadow-[0_8px_0_#9E4B00,0_16px_32px_rgba(0,0,0,0.5)]">
          <Dices className="h-12 w-12" />
          <Crown className="absolute -top-6 h-10 w-10 text-[#FFE259] drop-shadow-[0_3px_0_#261200]" />
        </div>

        <h1 className="font-game cr-stroke-gold text-4xl tracking-wide text-[#FFE259] uppercase">
          MONOLY
        </h1>
        <p className="mt-1.5 text-xs font-black tracking-[0.18em] text-[#93C5FD]">
          a 3D Monopoly Game
        </p>

        {/* Clash Royale Style Loading Bar */}
        <div className="mt-8 w-56">
          <div className="h-4 w-full overflow-hidden rounded-full border-[3px] border-[#07132B] bg-[#0B1B3B] p-0.5 shadow-inner">
            <div className="animate-splash-progress h-full rounded-full bg-gradient-to-r from-[#FFB703] via-[#FFE259] to-[#7DF249]" />
          </div>
          <div className="mt-2 text-[11px] font-black tracking-widest text-[#BAE6FD] uppercase">
            Loading Arena...
          </div>
        </div>
      </div>

      <div className="text-[11px] font-black tracking-widest text-[#7CA8E8] uppercase">
        v{APP_VERSION}
      </div>
    </div>
  );
}
