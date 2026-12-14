import { useEffect, useState } from 'react';
import { GAME_PHASES, TIME_EXTEND_SECONDS } from '@monopoly/shared';
import { useGameStore } from '../../store/useGameStore.js';

export function TurnTimerFloating({ currentUserId }) {
  const {
    gameState,
    animPhase,
    tokenAnimating,
    shufflingTurnOrder,
    drawnCard,
    actionPending,
  } = useGameStore();
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  if (!gameState || gameState.winnerId) return null;
  if (
    gameState.phase === GAME_PHASES.AUCTION ||
    gameState.phase === GAME_PHASES.MOVING ||
    gameState.phase === GAME_PHASES.GAME_OVER
  ) {
    return null;
  }

  // Show to the active turn user (or debtor resolving debt) only when idle (never during dice roll / walk / card animation)
  const isMyDebt =
    gameState.phase === GAME_PHASES.DEBT_RESOLUTION &&
    gameState.pendingDebt?.debtorId === currentUserId;
  const isMyTurn = gameState.currentTurnUserId === currentUserId || isMyDebt;
  const isIdle =
    animPhase === 'IDLE' &&
    !tokenAnimating &&
    !shufflingTurnOrder &&
    !drawnCard &&
    !actionPending;

  if (!isMyTurn || !isIdle) return null;

  const isPaused = Boolean(gameState?.paused?.isPaused);
  const totalSec = gameState?.settings?.turnTimerSeconds || 90;
  const maxDisplaySec =
    totalSec + (gameState?.turnTimeExtensionsUsed || 0) * TIME_EXTEND_SECONDS;
  const totalMs = totalSec * 1000;
  const rawRemainingMs = isPaused
    ? gameState?.paused?.remainingTurnMs || 0
    : Math.max(0, (gameState?.turnDeadline || now) - now);
  const remainingMs = Math.min(rawRemainingMs, maxDisplaySec * 1000);
  const remainingSec = Math.ceil(remainingMs / 1000);
  const pct = Math.min(1, Math.max(0, remainingMs / totalMs));

  const radius = 23;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - pct);

  const isUrgent = !isPaused && remainingSec <= 10;
  const isWarn = !isPaused && !isUrgent && pct <= 0.3;
  const ringColor = isPaused
    ? '#94A3B8'
    : isUrgent
      ? '#FF4D4D'
      : isWarn
        ? '#FFC82C'
        : '#38BDF8';

  const timerOwnerId = isMyDebt ? gameState?.pendingDebt?.debtorId : gameState?.currentTurnUserId;
  const currentPlayer = gameState?.players?.[timerOwnerId];

  return (
    <div className="pointer-events-none absolute top-20 right-2.5 z-20 flex flex-col items-center gap-1 md:right-4">
      <div
        className={`relative flex h-14 w-14 items-center justify-center rounded-full border-[3px] border-[#07132B] bg-[#0B1E44]/92 shadow-[0_4px_14px_rgba(0,0,0,0.55)] md:h-12 md:w-12 ${
          isUrgent ? 'animate-pulse ring-2 ring-[#FF4D4D]/70' : ''
        }`}
      >
        <svg className="absolute inset-0 h-full w-full -rotate-90" viewBox="0 0 56 56">
          <circle
            cx="28"
            cy="28"
            r={radius}
            fill="none"
            stroke="#17346B"
            strokeWidth="4.5"
          />
          <circle
            cx="28"
            cy="28"
            r={radius}
            fill="none"
            stroke={ringColor}
            strokeWidth="4.5"
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={dashOffset}
            className="transition-[stroke-dashoffset] duration-200"
          />
        </svg>

        <div className="relative z-10 flex flex-col items-center leading-none">
          <span
            className={`font-game cr-stroke-sm text-base md:text-sm ${
              isUrgent ? 'text-[#FF8A8A]' : 'text-white'
            }`}
          >
            {remainingSec}
          </span>
          <span className="text-[8px] font-black tracking-wider text-[#93C5FD] uppercase">
            {isPaused ? 'PAUSE' : 'SEC'}
          </span>
        </div>

        {currentPlayer?.colourHex && (
          <span
            className="absolute -top-1 -right-1 h-3.5 w-3.5 rounded-full border-2 border-[#07132B] shadow"
            style={{ backgroundColor: currentPlayer.colourHex }}
            title={currentPlayer.name}
          />
        )}
      </div>

      <span className="rounded-md border border-[#07132B] bg-[#0B1E44]/85 px-1.5 py-0.5 text-[8px] font-black tracking-wider text-[#CBE1FF] uppercase shadow">
        Thinking
      </span>
    </div>
  );
}
