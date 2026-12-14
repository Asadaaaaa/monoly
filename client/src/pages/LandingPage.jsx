import { Crown, Dices, PauseCircle, Swords, Users } from 'lucide-react';
import { BoardScene } from '../components/three/BoardScene.jsx';

const HERO_PREVIEW_STATE = {
  currentTurnUserId: 1,
  players: {
    1: { userId: 1, position: 3, inJail: false, tokenCode: 'top_hat', colourHex: '#2563EB' },
    2: { userId: 2, position: 15, inJail: false, tokenCode: 'car', colourHex: '#EA580C' },
    3: { userId: 3, position: 24, inJail: false, tokenCode: 'gold_crown', colourHex: '#16A34A' },
    4: { userId: 4, position: 37, inJail: false, tokenCode: 'battleship', colourHex: '#A855F7' },
  },
  properties: {
    1: { ownerId: 1, houses: 2, hasHotel: false, isMortgaged: false },
    3: { ownerId: 1, houses: 2, hasHotel: false, isMortgaged: false },
    24: { ownerId: 3, houses: 3, hasHotel: false, isMortgaged: false },
    39: { ownerId: 3, houses: 0, hasHotel: true, isMortgaged: false },
  },
};

const HERO_DICE = { dice: [4, 6], seq: 1 };
const HERO_CAMERA_SIGNAL = { type: null, seq: 0 };
const noopInspect = () => {};

export function LandingPage({ onPlayNow, onLogIn, isLoggedIn = false, onEnterGame }) {
  return (
    <div className="game-surface h-[100dvh] w-full overflow-hidden">
      <div className="mx-auto flex h-full w-full max-w-6xl flex-col justify-between px-3 py-2.5 sm:px-5 sm:py-3 lg:px-8 lg:py-4">
        {/* Top Emblem Header */}
        <div className="cr-ribbon flex shrink-0 items-center justify-between rounded-2xl px-3 py-2 md:px-5 md:py-2.5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl border-[2.5px] border-[#261200] bg-gradient-to-b from-[#FFE259] to-[#F48C06] text-[#261200] shadow-[0_3px_0_#9E4B00]">
              <Crown className="h-5 w-5" />
            </div>
            <div>
              <div className="font-game cr-stroke-gold text-xl leading-none text-[#FFE259] uppercase">
                Monoly
              </div>
              <div className="mt-0.5 text-[10px] font-black tracking-widest text-[#93C5FD]">
                a 3D Monopoly Game
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={isLoggedIn ? onEnterGame : onLogIn}
            className="cr-btn-blue px-4 py-2 text-xs"
          >
            {isLoggedIn ? 'Open Game' : 'Log In'}
          </button>
        </div>

        <div className="my-auto grid min-h-0 flex-1 grid-cols-1 items-center gap-2 py-1.5 md:grid-cols-12 md:gap-6 md:py-2">
          {/* Left Column on Tablet/Desktop: Floating 3D Arena Board */}
          <div className="relative order-1 h-[clamp(145px,24dvh,210px)] w-full md:order-1 md:col-span-6 md:h-[min(48dvh,320px)] lg:col-span-7 lg:h-[min(56dvh,380px)]">
            <div className="cr-arena-glow pointer-events-none absolute inset-0" />
            <BoardScene
              showcase
              gameState={HERO_PREVIEW_STATE}
              lastDiceRoll={HERO_DICE}
              inspectedTileId={null}
              onInspectTile={noopInspect}
              cameraSignal={HERO_CAMERA_SIGNAL}
              autoFollow={false}
            />
          </div>

          {/* Right Column on Tablet/Desktop: Hero + Shields + Play & Login CTAs */}
          <div className="order-2 space-y-2 md:order-2 md:col-span-6 md:space-y-3 lg:col-span-5">
            {/* Arcade Headline Banner */}
            <div className="cr-panel p-3 text-center md:p-4 md:text-left">
              <h1 className="font-game cr-stroke text-xl leading-tight text-white uppercase sm:text-2xl lg:text-3xl">
                Build Empires. Rule the Game
              </h1>
              <p className="mt-1 text-[11px] font-extrabold leading-snug text-[#DBEAFE] md:text-xs lg:text-sm">
                Play classic Monopoly in real-time 3D with 2–6 players. Outbid rivals in auctions, trade deeds, and pause anytime.
              </p>
            </div>

            {/* Feature Shields */}
            <div className="grid grid-cols-3 gap-2">
              <div className="cr-panel p-2 text-center">
                <div className="mx-auto mb-1 flex h-7 w-7 items-center justify-center rounded-xl border-2 border-[#07132B] bg-gradient-to-b from-[#5CB8FF] to-[#135ED1] text-white shadow-[0_2px_0_#07132B] md:h-8 md:w-8">
                  <Dices className="h-4 w-4" />
                </div>
                <div className="font-game cr-stroke-sm text-[11px] text-white uppercase md:text-xs">3D Arena</div>
                <div className="mt-0.5 text-[9px] font-bold text-[#93C5FD] md:text-[10px]">Rotate &amp; inspect</div>
              </div>
              <div className="cr-panel p-2 text-center">
                <div className="mx-auto mb-1 flex h-7 w-7 items-center justify-center rounded-xl border-2 border-[#261200] bg-gradient-to-b from-[#FFE259] to-[#F48C06] text-[#261200] shadow-[0_2px_0_#9E4B00] md:h-8 md:w-8">
                  <Swords className="h-4 w-4" />
                </div>
                <div className="font-game cr-stroke-sm text-[11px] text-[#FFE259] uppercase md:text-xs">Fast Duels</div>
                <div className="mt-0.5 text-[9px] font-bold text-[#93C5FD] md:text-[10px]">Queue or private</div>
              </div>
              <div className="cr-panel p-2 text-center">
                <div className="mx-auto mb-1 flex h-7 w-7 items-center justify-center rounded-xl border-2 border-[#0B2605] bg-gradient-to-b from-[#7DF249] to-[#299E10] text-white shadow-[0_2px_0_#0B2605] md:h-8 md:w-8">
                  <PauseCircle className="h-4 w-4" />
                </div>
                <div className="font-game cr-stroke-sm text-[11px] text-[#86EFAC] uppercase md:text-xs">Save Game</div>
                <div className="mt-0.5 text-[9px] font-bold text-[#93C5FD] md:text-[10px]">Pause anytime</div>
              </div>
            </div>

            {/* Primary Action Footer */}
            <div className="space-y-2">
              <button
                type="button"
                onClick={isLoggedIn ? onEnterGame : onPlayNow}
                className="cr-btn-gold flex w-full items-center justify-center gap-2 py-2.5 text-base md:py-3.5 md:text-lg"
              >
                <Users className="h-5 w-5" />
                <span>{isLoggedIn ? 'Enter Arena (/game)' : 'Play Now!'}</span>
              </button>
              {!isLoggedIn && (
                <button
                  type="button"
                  onClick={onLogIn}
                  className="cr-btn-blue w-full py-2 text-xs md:py-2.5 md:text-sm"
                >
                  Already Have an Account? Log In
                </button>
              )}
            </div>
          </div>
        </div>

        <footer className="flex shrink-0 items-center justify-center gap-1.5 pt-1 text-[10px] font-extrabold text-[#93C5FD] md:text-[11px]">
          <span>Crafted with ❤️ by</span>
          <a
            href="https://instagram.com/mikailasada"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 rounded-full border border-[#FFE259]/45 bg-[#0D2047]/90 px-2.5 py-0.5 text-[10px] font-black text-[#FFE259] shadow-sm transition hover:border-[#FFE259] hover:bg-[#17356E] hover:text-white md:text-[11px]"
          >
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="h-3.5 w-3.5 shrink-0"
              aria-hidden="true"
            >
              <rect width="20" height="20" x="2" y="2" rx="5" ry="5" />
              <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" />
              <line x1="17.5" x2="17.51" y1="6.5" y2="6.5" />
            </svg>
            <span>Mikail Asada</span>
          </a>
        </footer>
      </div>
    </div>
  );
}
