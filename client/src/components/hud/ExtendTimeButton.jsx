import { useEffect, useState } from 'react';
import { Clock } from 'lucide-react';
import {
  GAME_PHASES,
  SOCKET_EVENTS,
  TIME_EXTEND_MAX_PER_TURN,
  TIME_EXTEND_SECONDS,
  getPlayerTimeExtendCost,
} from '@monopoly/shared';
import { useGameStore } from '../../store/useGameStore.js';

export function ExtendTimeButton({ currentUserId, compact = false }) {
  const { gameState, actionPending, tokenAnimating, sendAction } = useGameStore();
  const [now, setNow] = useState(() => Date.now());

  const phase = gameState?.phase;
  const isPaused = Boolean(gameState?.paused?.isPaused);
  const isMyDebt =
    phase === GAME_PHASES.DEBT_RESOLUTION && gameState?.pendingDebt?.debtorId === currentUserId;
  const isMyActiveTurn =
    phase !== GAME_PHASES.DEBT_RESOLUTION && gameState?.currentTurnUserId === currentUserId;
  const isEligiblePhase =
    Boolean(gameState) &&
    !gameState.winnerId &&
    !isPaused &&
    !tokenAnimating &&
    gameState.turnDeadline != null &&
    ![GAME_PHASES.AUCTION, GAME_PHASES.MOVING, GAME_PHASES.GAME_OVER].includes(phase) &&
    (isMyDebt || isMyActiveTurn);

  useEffect(() => {
    if (!isEligiblePhase) return;
    setNow(Date.now());
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [isEligiblePhase]);

  if (!isEligiblePhase) return null;

  const myPlayer = gameState.players?.[currentUserId];
  if (!myPlayer || myPlayer.bankrupt) return null;

  const cost = getPlayerTimeExtendCost(myPlayer);
  const used = gameState.turnTimeExtensionsUsed || 0;
  const maxReached = used >= TIME_EXTEND_MAX_PER_TURN;
  const cantAfford = (myPlayer.cash || 0) < cost;
  const remainingSec = Math.ceil(Math.max(0, (gameState.turnDeadline || now) - now) / 1000);
  const isUrgent = remainingSec <= 15 && !maxReached && !cantAfford;
  const disabled = actionPending || maxReached || cantAfford;

  const tooltip = maxReached
    ? `Max ${TIME_EXTEND_MAX_PER_TURN} extensions used this turn`
    : cantAfford
      ? `Need $${cost} to add +${TIME_EXTEND_SECONDS}s`
      : `Pay $${cost} (split to active opponents) for +${TIME_EXTEND_SECONDS}s (${used}/${TIME_EXTEND_MAX_PER_TURN} used)`;

  return (
    <button
      type="button"
      disabled={disabled}
      onClick={() => sendAction(SOCKET_EVENTS.TURN_EXTEND_TIME)}
      title={tooltip}
      aria-label={`Extend thinking time +${TIME_EXTEND_SECONDS}s for $${cost}`}
      className={`cr-btn-purple cr-btn-round pointer-events-auto flex shrink-0 flex-col items-center justify-center leading-none shadow-2xl ${
        compact ? 'h-12 w-12' : 'h-14 w-14'
      } ${isUrgent ? 'ring-2 ring-[#FFE259] animate-pulse' : ''}`}
    >
      <Clock className={compact ? 'h-3 w-3 text-white' : 'h-3.5 w-3.5 text-white'} />
      <span className={`font-game mt-0.5 text-white ${compact ? 'text-[9px]' : 'text-[10px]'}`}>
        +{TIME_EXTEND_SECONDS}s
      </span>
      <span className="text-[8px] font-black text-[#FFE259]">
        {maxReached ? 'MAX' : `$${cost}`}
      </span>
    </button>
  );
}
