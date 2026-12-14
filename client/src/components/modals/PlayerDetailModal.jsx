import { useMemo } from 'react';
import {
  Building2,
  Crosshair,
  KeyRound,
  Lock,
  TrendingDown,
  TrendingUp,
  Trophy,
  Wallet,
  X,
} from 'lucide-react';
import {
  BOARD_TILES,
  GAME_PHASES,
  STARTING_CASH,
  calculateNetWorth,
  getPlayerJailFine,
  getTotalMiscCardCount,
} from '@monopoly/shared';
import { useAuthStore } from '../../store/useAuthStore.js';
import { useGameStore } from '../../store/useGameStore.js';
import { MiscDeedCard, PropertyDeedCard } from '../cards/PropertyDeedCard.jsx';

export function sortLeaderboardPlayers(gameState, roomPlayers = []) {
  const order = gameState?.turnOrder || [];
  const entries = order
    .map((uid, idx) => {
      const gp = gameState?.players?.[uid];
      if (!gp) return null;
      const rp = roomPlayers.find((p) => p.userId === uid);
      const netWorth = gp.bankrupt ? Math.min(0, gp.cash || 0) : calculateNetWorth(gameState, uid);
      return {
        ...gp,
        isConnected: rp?.isConnected ?? true,
        netWorth,
        turnIdx: idx,
      };
    })
    .filter(Boolean);

  entries.sort((a, b) => {
    if (Boolean(a.bankrupt) !== Boolean(b.bankrupt)) {
      return a.bankrupt ? 1 : -1;
    }
    if (b.netWorth !== a.netWorth) {
      return b.netWorth - a.netWorth;
    }
    if ((b.cash || 0) !== (a.cash || 0)) {
      return (b.cash || 0) - (a.cash || 0);
    }
    return a.turnIdx - b.turnIdx;
  });

  return entries;
}

function formatMoney(val) {
  const num = Number(val) || 0;
  if (num < 0) return `-$${Math.abs(num).toLocaleString()}`;
  return `$${num.toLocaleString()}`;
}

export function PlayerDetailModal({ playerId, currentUserId, onClose, onInspectTile }) {
  const {
    gameState,
    players,
    godModeEnabled,
    godPlans,
    setGodTargetUserId,
    clearGodPlan,
  } = useGameStore();
  const username = useAuthStore((s) => s.user?.username);
  const isGodUser = String(username || '').trim().toLowerCase() === 'asada';

  const leaderboard = useMemo(
    () => (gameState ? sortLeaderboardPlayers(gameState, players) : []),
    [gameState, players]
  );

  if (playerId == null || !gameState || !gameState.players?.[playerId]) return null;

  const rankIdx = leaderboard.findIndex((p) => p.userId === playerId);
  const player = rankIdx >= 0 ? leaderboard[rankIdx] : gameState.players[playerId];
  const rank = rankIdx >= 0 ? rankIdx + 1 : 1;

  const netWorth =
    player.netWorth ??
    (player.bankrupt ? Math.min(0, player.cash || 0) : calculateNetWorth(gameState, player.userId));
  const profit = netWorth - STARTING_CASH;
  const isInDebt =
    gameState.phase === GAME_PHASES.DEBT_RESOLUTION &&
    gameState.pendingDebt?.debtorId === player.userId &&
    !player.bankrupt;
  const displayCash = isInDebt
    ? (player.cash || 0) - (gameState.pendingDebt.amount || 0)
    : player.cash || 0;

  const totalJails = Number(player.jailCount) || 0;
  const bailPrice = getPlayerJailFine(player);
  const bailLabel = player.inJail ? 'Current Bail' : 'Next Bail';

  const ownedTiles = BOARD_TILES.filter(
    (t) => gameState.properties?.[t.id]?.ownerId === player.userId
  );
  const jailCardsCount = player.getOutOfJailCards || 0;
  const tacticalMiscCards = player.miscCards || [];
  const totalMiscCount = getTotalMiscCardCount(player);
  const isMe = player.userId === currentUserId;
  const canSetMove = isGodUser && godModeEnabled && !player.bankrupt && !isMe;
  const hasGodPlan = canSetMove && Boolean(godPlans?.[player.userId]);

  const rankBadgeClass =
    rank === 1
      ? 'border-[#78350F] bg-[#FFE259] text-[#261200]'
      : rank === 2
        ? 'border-[#334155] bg-[#E2E8F0] text-[#0F172A]'
        : rank === 3
          ? 'border-[#451A03] bg-[#F59E0B] text-[#261200]'
          : 'border-[#1E3A8A] bg-[#17356E] text-[#93C5FD]';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#050D21]/82 p-3 sm:p-4"
      onClick={onClose}
    >
      <div
        className="cr-panel-lg flex max-h-[88dvh] w-full max-w-xl flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Sticky Header */}
        <div className="flex shrink-0 items-center justify-between border-b-[3px] border-[#07132B] px-4 py-3">
          <div className="flex min-w-0 items-center gap-2.5">
            <span
              className={`font-game flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border-2 text-xs ${rankBadgeClass}`}
            >
              #{rank}
            </span>
            <div
              className="h-8 w-8 shrink-0 rounded-full border-2 border-[#07132B] shadow-inner"
              style={{ backgroundColor: player.colourHex || '#2785FF' }}
            />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                <h3 className="font-game cr-stroke-sm truncate text-base text-white uppercase">
                  {player.name}
                </h3>
                {isMe && (
                  <span className="rounded bg-[#2563EB] px-1.5 py-0.5 text-[9px] font-black text-white uppercase">
                    YOU
                  </span>
                )}
                {player.isBot && (
                  <span className="rounded bg-[#7421CC] px-1.5 py-0.5 text-[9px] font-black text-white uppercase">
                    BOT
                  </span>
                )}
                {player.inJail && (
                  <span className="rounded bg-[#EA3333] px-1.5 py-0.5 text-[9px] font-black text-white uppercase">
                    IN JAIL
                  </span>
                )}
                {player.bankrupt && (
                  <span className="rounded bg-[#991B1B] px-1.5 py-0.5 text-[9px] font-black text-white uppercase">
                    BANKRUPT
                  </span>
                )}
              </div>
              <div className="text-[10px] font-extrabold text-[#93C5FD]">
                Leaderboard Rank #{rank}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="cr-btn-red cr-btn-round flex h-8 w-8 shrink-0 items-center justify-center"
            aria-label="Close Player Detail"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 space-y-3.5 overflow-y-auto p-4 text-xs">
          {/* Stats Grid */}
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            <div className="cr-well p-2.5">
              <div className="flex items-center gap-1 text-[10px] font-black text-[#93C5FD] uppercase">
                <Trophy className="h-3.5 w-3.5 text-[#FFE259]" />
                <span>Total Wealth</span>
              </div>
              <div className="font-game mt-1 text-lg text-[#FFE259]">{formatMoney(netWorth)}</div>
            </div>

            <div className="cr-well p-2.5">
              <div className="flex items-center gap-1 text-[10px] font-black text-[#93C5FD] uppercase">
                <Wallet className="h-3.5 w-3.5 text-[#7DF249]" />
                <span>Cash</span>
              </div>
              <div
                className={`font-game mt-1 text-lg ${
                  displayCash < 0 ? 'text-[#FF7070]' : 'text-white'
                }`}
              >
                {formatMoney(displayCash)}
              </div>
            </div>

            <div className="cr-well p-2.5">
              <div className="flex items-center gap-1 text-[10px] font-black text-[#93C5FD] uppercase">
                {profit >= 0 ? (
                  <TrendingUp className="h-3.5 w-3.5 text-[#4ADE80]" />
                ) : (
                  <TrendingDown className="h-3.5 w-3.5 text-[#FF7070]" />
                )}
                <span>Profit</span>
              </div>
              <div
                className={`font-game mt-1 text-lg ${
                  profit >= 0 ? 'text-[#4ADE80]' : 'text-[#FF7070]'
                }`}
              >
                {profit >= 0 ? `+${formatMoney(profit)}` : formatMoney(profit)}
              </div>
            </div>

            <div className="cr-well p-2.5">
              <div className="flex items-center gap-1 text-[10px] font-black text-[#93C5FD] uppercase">
                <Lock className="h-3.5 w-3.5 text-[#FB923C]" />
                <span>Total Jail</span>
              </div>
              <div className="font-game mt-1 text-lg text-white">{totalJails}×</div>
            </div>

            <div className="cr-well p-2.5">
              <div className="flex items-center gap-1 text-[10px] font-black text-[#93C5FD] uppercase">
                <KeyRound className="h-3.5 w-3.5 text-[#FFE259]" />
                <span>{bailLabel}</span>
              </div>
              <div className="font-game mt-1 text-lg text-[#FFE259]">${bailPrice}</div>
            </div>

            <div className="cr-well p-2.5">
              <div className="flex items-center gap-1 text-[10px] font-black text-[#93C5FD] uppercase">
                <Building2 className="h-3.5 w-3.5 text-[#60A5FA]" />
                <span>Deeds / Misc</span>
              </div>
              <div className="font-game mt-1 text-lg text-white">
                {ownedTiles.length} / {totalMiscCount}
              </div>
            </div>
          </div>

          {(player.activeEffects?.rentShield ||
            player.activeEffects?.taxExemption ||
            player.activeEffects?.doubleGo) && (
            <div className="cr-well flex flex-wrap items-center gap-1.5 px-3 py-2 text-[10px] font-black uppercase">
              <span className="text-[#93C5FD]">Armed Effects:</span>
              {player.activeEffects.rentShield && (
                <span className="rounded bg-[#059669] px-1.5 py-0.5 text-white">Rent Shield</span>
              )}
              {player.activeEffects.taxExemption && (
                <span className="rounded bg-[#059669] px-1.5 py-0.5 text-white">Tax Exempt</span>
              )}
              {player.activeEffects.doubleGo && (
                <span className="rounded bg-[#D97706] px-1.5 py-0.5 text-white">2× GO Salary</span>
              )}
            </div>
          )}

          {canSetMove && (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setGodTargetUserId(player.userId);
                  onClose?.();
                }}
                className="cr-btn-green flex flex-1 items-center justify-center gap-1.5 py-2 text-xs"
              >
                <Crosshair className="h-4 w-4" />
                <span>Set Next Move</span>
              </button>
              {hasGodPlan && (
                <button
                  type="button"
                  onClick={() => clearGodPlan(player.userId)}
                  className="cr-btn-red px-3 py-2 text-xs"
                >
                  Clear Move
                </button>
              )}
            </div>
          )}

          {/* Owned Deeds & Misc Cards */}
          <div>
            <div className="mb-2 flex items-center justify-between">
              <h4 className="font-game cr-stroke-sm text-sm text-[#FFE259] uppercase">
                Owned Deeds ({ownedTiles.length + totalMiscCount})
              </h4>
            </div>

            {ownedTiles.length === 0 && totalMiscCount === 0 ? (
              <div className="cr-well p-4 text-center text-xs font-extrabold text-[#93C5FD]">
                No properties or Misc cards owned yet.
              </div>
            ) : (
              <div className="grid grid-cols-3 gap-2">
                {ownedTiles.map((tile) => (
                  <PropertyDeedCard
                    key={tile.id}
                    tile={tile}
                    propState={gameState.properties?.[tile.id]}
                    isMine={isMe}
                    currentUserId={currentUserId}
                    onInspect={() => {
                      onInspectTile?.(tile.id);
                      onClose?.();
                    }}
                  />
                ))}
                {Array.from({ length: jailCardsCount }).map((_, idx) => (
                  <MiscDeedCard
                    key={`pd_misc_${idx}`}
                    ownerLabel={isMe ? 'YOU' : player.name}
                  />
                ))}
                {tacticalMiscCards.map((mc) => (
                  <MiscDeedCard
                    key={mc.id}
                    cardType={mc.type}
                    ownerLabel={isMe ? 'YOU' : player.name}
                  />
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
