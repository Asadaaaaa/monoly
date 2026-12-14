import { useEffect, useState } from 'react';
import { Pause, Play, Clock, WifiOff, Crosshair, X } from 'lucide-react';
import { useAuthStore } from '../../store/useAuthStore.js';
import { useGameStore } from '../../store/useGameStore.js';
import { sortLeaderboardPlayers } from '../modals/PlayerDetailModal.jsx';

export function TopPlayersBar({ currentUserId, onOpenPauseMenu, onSelectPlayer }) {
  const {
    room,
    gameState,
    players,
    cashNotifEvents,
    socketConnected,
    tokenAnimating,
    animPhase,
    shufflingTurnOrder,
    drawnCard,
    actionPending,
    godModeEnabled,
    godPlans,
    setGodTargetUserId,
    clearGodPlan,
  } = useGameStore();
  const username = useAuthStore((s) => s.user?.username);
  const isGodUser = String(username || '').trim().toLowerCase() === 'asada';
  const [now, setNow] = useState(() => Date.now());
  const [menuTarget, setMenuTarget] = useState(null);

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  const orderedPlayers = gameState ? sortLeaderboardPlayers(gameState, players) : [];

  const isPaused = Boolean(gameState?.paused?.isPaused);
  const showTurnCountdown =
    !tokenAnimating &&
    animPhase === 'IDLE' &&
    !shufflingTurnOrder &&
    !drawnCard &&
    !actionPending &&
    gameState?.phase !== 'AUCTION' &&
    gameState?.phase !== 'MOVING' &&
    gameState?.phase !== 'GAME_OVER';
  const turnTimerSec = (gameState?.settings?.turnTimerSeconds || 90) * 1000;
  const turnRemainingMs = isPaused
    ? gameState?.paused?.remainingTurnMs || 0
    : Math.max(0, (gameState?.turnDeadline || now) - now);
  const turnPct = Math.min(100, Math.max(0, (turnRemainingMs / turnTimerSec) * 100));

  const gameRemainingMs = isPaused
    ? gameState?.paused?.remainingGameMs
    : gameState?.gameDeadline
      ? Math.max(0, gameState.gameDeadline - now)
      : null;

  const formatClock = (ms) => {
    if (ms == null) return '';
    const sec = Math.ceil(ms / 1000);
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${m}:${String(s).padStart(2, '0')}`;
  };

  // Latest active cash delta per player
  const latestDeltaByUser = new Map();
  for (const ev of cashNotifEvents || []) {
    if (ev.kind === 'DELTA') {
      latestDeltaByUser.set(ev.userId, ev);
    }
  }

  return (
    <header className="pointer-events-none absolute inset-x-0 top-0 z-20 flex items-start justify-between gap-2 px-2.5 pt-2.5">
      <div className="no-scrollbar pointer-events-auto flex flex-1 items-start gap-2 overflow-x-auto pr-1 pb-9">
        {orderedPlayers.map((p, idx) => {
          const rank = idx + 1;
          const isTurn = p.userId === gameState?.currentTurnUserId && !p.bankrupt;
          const isMe = p.userId === currentUserId;
          const deltaEv = latestDeltaByUser.get(p.userId);
          const isGain = deltaEv && deltaEv.delta > 0;
          const isLoss = deltaEv && deltaEv.delta < 0;

          const canSetMove =
            isGodUser && godModeEnabled && !p.bankrupt && p.userId !== currentUserId;
          const hasPlan = isGodUser && godModeEnabled && Boolean(godPlans?.[p.userId]);

          const isInDebt =
            gameState?.phase === 'DEBT_RESOLUTION' &&
            gameState?.pendingDebt?.debtorId === p.userId &&
            !p.bankrupt;
          const netDebtCash = isInDebt
            ? (p.cash || 0) - (gameState.pendingDebt.amount || 0)
            : p.cash || 0;

          return (
            <div
              key={p.userId}
              onClick={() => onSelectPlayer?.(p.userId)}
              className={`relative flex shrink-0 cursor-pointer items-center gap-2 rounded-2xl border-[2.5px] px-2.5 py-1.5 shadow-lg transition hover:brightness-110 ${
                isTurn
                  ? 'border-[#FFC82C] bg-gradient-to-b from-[#FFE259] to-[#F59E0B] text-[#1C1200] shadow-[0_3px_0_#9E4B00]'
                  : 'border-[#2E5AA8] bg-[#102754]/92 text-white shadow-[0_3px_0_#07132B]'
              } ${p.bankrupt ? 'opacity-40 line-through' : ''} ${
                isGain ? 'ring-2 ring-[#7DF249]' : isLoss ? 'ring-2 ring-[#FF5252]' : ''
              }`}
            >
              {canSetMove && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    const rect = e.currentTarget.getBoundingClientRect();
                    setMenuTarget((prev) =>
                      prev?.userId === p.userId
                        ? null
                        : {
                            userId: p.userId,
                            name: p.name,
                            left: Math.min(window.innerWidth - 175, Math.max(8, rect.left)),
                            top: rect.bottom + 6,
                          }
                    );
                  }}
                  title="Set Next Move"
                  className={`absolute -top-1.5 -right-1.5 z-10 flex h-5 w-5 items-center justify-center rounded-full border border-[#07132B] shadow ${
                    hasPlan ? 'bg-[#4ADE80] text-[#052E16]' : 'bg-[#0D2047] text-[#93C5FD]'
                  }`}
                >
                  <Crosshair className="h-3 w-3" />
                </button>
              )}
              <div className="relative">
                <div
                  className="h-7 w-7 rounded-full border-2 border-[#07132B] shadow-inner"
                  style={{ backgroundColor: p.colourHex || '#2785FF' }}
                  aria-label={p.name}
                />
                <span
                  className={`font-game absolute -top-1 -left-1 flex h-4 min-w-[16px] items-center justify-center rounded-full border border-[#07132B] px-1 text-[8px] ${
                    rank === 1
                      ? 'bg-[#FFE259] text-[#261200]'
                      : rank === 2
                        ? 'bg-[#E2E8F0] text-[#0F172A]'
                        : rank === 3
                          ? 'bg-[#F59E0B] text-[#261200]'
                          : 'bg-[#17356E] text-[#93C5FD]'
                  }`}
                >
                  #{rank}
                </span>
                <span
                  className={`absolute -right-0.5 -bottom-0.5 h-2.5 w-2.5 rounded-full border border-[#07132B] ${
                    p.isConnected ? 'bg-[#7DF249]' : 'bg-neutral-400'
                  }`}
                />
              </div>
              <div className="leading-tight">
                <div className="flex items-center gap-1 text-[11px] font-black uppercase">
                  <span className="max-w-[64px] truncate md:max-w-[100px]">{p.name}</span>
                  {p.isBot && (
                    <span className="rounded bg-[#7421CC] px-1 text-[8px] font-black text-white">
                      BOT
                    </span>
                  )}
                  {isMe && <span className="text-[9px] opacity-75">(YOU)</span>}
                  {p.inJail && (
                    <span className="rounded bg-[#EA3333] px-1 text-[8px] font-black text-white">
                      JAIL
                    </span>
                  )}
                  {p.activeEffects?.rentShield && (
                    <span className="rounded bg-[#059669] px-1 text-[8px] font-black text-white">
                      SHIELD
                    </span>
                  )}
                  {p.activeEffects?.taxExemption && (
                    <span className="rounded bg-[#0284C7] px-1 text-[8px] font-black text-white">
                      TAX 0
                    </span>
                  )}
                  {p.activeEffects?.doubleGo && (
                    <span className="rounded bg-[#D97706] px-1 text-[8px] font-black text-white">
                      2× GO
                    </span>
                  )}
                </div>
                <div
                  className={`font-game text-xs tracking-tight ${
                    isInDebt && netDebtCash < 0
                      ? 'text-[#FF7070]'
                      : isTurn
                        ? 'text-[#261200]'
                        : 'text-[#FFE259]'
                  }`}
                >
                  {p.bankrupt
                    ? p.cash < 0
                      ? `-$${Math.abs(p.cash).toLocaleString()} • BANKRUPT`
                      : 'BANKRUPT'
                    : netDebtCash < 0
                      ? `-$${Math.abs(netDebtCash).toLocaleString()}`
                      : `$${netDebtCash.toLocaleString()}`}
                </div>
                {isTurn && showTurnCountdown && (
                  <div className="mt-1 h-1.5 w-16 overflow-hidden rounded-full border border-[#4A1F00]/40 bg-[#4A1F00]/25">
                    <div
                      className="h-full bg-[#102754] transition-all"
                      style={{ width: `${turnPct}%` }}
                    />
                  </div>
                )}
              </div>

              {deltaEv && (
                <div
                  key={deltaEv.id}
                  className={`font-game cr-stroke-sm pointer-events-none absolute top-full left-1/2 mt-1 whitespace-nowrap text-sm ${
                    isGain
                      ? 'animate-cash-gain text-[#7DF249]'
                      : 'animate-cash-loss text-[#FF7070]'
                  }`}
                >
                  {isGain ? `+$${deltaEv.delta.toLocaleString()}` : `-$${Math.abs(deltaEv.delta).toLocaleString()}`}
                </div>
              )}
            </div>
          );
        })}
      </div>

      <div className="pointer-events-auto flex shrink-0 items-center gap-1.5">
        {!socketConnected && (
          <div className="flex h-9 items-center gap-1 rounded-xl border-2 border-[#FF7070] bg-[#4A0D0D]/90 px-2 text-[10px] font-black text-white">
            <WifiOff className="h-3.5 w-3.5" />
          </div>
        )}
        {gameRemainingMs != null && (
          <div className="cr-well hidden items-center gap-1 bg-[#0D2047]/90 px-2.5 py-1 text-[11px] font-black text-[#FFE259] sm:flex">
            <Clock className="h-3.5 w-3.5" />
            <span>{formatClock(gameRemainingMs)}</span>
          </div>
        )}
        <button
          type="button"
          onClick={onOpenPauseMenu}
          title={isPaused ? 'Paused • Open Menu' : 'Game Menu & Pause'}
          className={`relative flex h-10 w-10 items-center justify-center rounded-xl ${
            isPaused ? 'cr-btn-gold' : 'cr-btn-blue'
          }`}
        >
          {isPaused ? <Play className="h-4 w-4" /> : <Pause className="h-4 w-4" />}
          {gameState?.pauseRequest && room?.hostUserId === currentUserId && !isPaused && (
            <span className="absolute -top-1 -right-1 h-3 w-3 animate-ping rounded-full bg-[#FFE259]" />
          )}
        </button>
      </div>
      {isGodUser && godModeEnabled && menuTarget && (
        <>
          <div className="pointer-events-auto fixed inset-0 z-30" onClick={() => setMenuTarget(null)} />
          <div
            style={{ left: menuTarget.left, top: menuTarget.top }}
            className="cr-panel pointer-events-auto fixed z-40 w-44 space-y-1.5 p-2 shadow-2xl"
          >
            <div className="truncate px-1 text-[10px] font-black text-[#93C5FD] uppercase">
              {menuTarget.name}
            </div>
            <button
              type="button"
              onClick={() => {
                setGodTargetUserId(menuTarget.userId);
                setMenuTarget(null);
              }}
              className="cr-btn-green flex w-full items-center justify-center gap-1.5 py-1.5 text-[11px]"
            >
              <Crosshair className="h-3.5 w-3.5" />
              <span>Set Next Move</span>
            </button>
            {godPlans?.[menuTarget.userId] && (
              <button
                type="button"
                onClick={() => {
                  clearGodPlan(menuTarget.userId);
                  setMenuTarget(null);
                }}
                className="cr-btn-red flex w-full items-center justify-center gap-1.5 py-1.5 text-[11px]"
              >
                <X className="h-3.5 w-3.5" />
                <span>Clear Move</span>
              </button>
            )}
          </div>
        </>
      )}
    </header>
  );
}
