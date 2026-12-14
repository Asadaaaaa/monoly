import { useState } from 'react';
import { Dices, HandCoins, KeyRound, SkipForward, AlertTriangle, Flag } from 'lucide-react';
import { GAME_PHASES, SOCKET_EVENTS, getTileById } from '@monopoly/shared';
import { useGameStore } from '../../store/useGameStore.js';
import { AnalogRollControl } from './AnalogRollControl.jsx';
import { ExtendTimeButton } from './ExtendTimeButton.jsx';

export function ActionControls({ currentUserId, onOpenJail, onOpenDebt }) {
  const {
    gameState,
    actionPending,
    tokenAnimating,
    animPhase,
    inspectedTileId,
    turnActivityStatus,
    sendAction,
  } = useGameStore();
  const [confirmBankrupt, setConfirmBankrupt] = useState(false);
  if (!gameState || inspectedTileId != null) return null;

  const isPaused = Boolean(gameState.paused?.isPaused);
  const isMyTurn = gameState.currentTurnUserId === currentUserId;
  const currentPlayer = gameState.players?.[gameState.currentTurnUserId];
  const myPlayer = gameState.players?.[currentUserId];
  const phase = gameState.phase;
  if (!isPaused && !tokenAnimating && phase === GAME_PHASES.AUCTION) {
    return null;
  }
  const pendingRent = gameState.pendingRent;
  const canClaimRent = pendingRent && !pendingRent.claimed && pendingRent.creditorId === currentUserId;
  const hasExtraRoll = gameState.doublesCount > 0 && !myPlayer?.inJail && !gameState.escapedJailThisTurn;
  const isMyDebt = phase === GAME_PHASES.DEBT_RESOLUTION && gameState.pendingDebt?.debtorId === currentUserId;
  const canRollDice =
    !isPaused &&
    !tokenAnimating &&
    isMyTurn &&
    phase === GAME_PHASES.WAITING_ROLL &&
    !myPlayer?.inJail;

  // Property purchase / reaction modal renders above stage — keep circular +Time button anchored at bottom
  if (
    !isPaused &&
    !tokenAnimating &&
    isMyTurn &&
    phase === GAME_PHASES.ACTION_REQUIRED &&
    ['BUY_OR_AUCTION', 'MISC_REACTION'].includes(gameState.pendingAction?.type)
  ) {
    return (
      <div className="pointer-events-none absolute inset-x-0 bottom-3.5 z-40 flex justify-center px-4">
        <ExtendTimeButton currentUserId={currentUserId} />
      </div>
    );
  }

  const animLabel =
    animPhase === 'DICE_ROLLING' || animPhase === 'DICE_RESULT'
      ? `${currentPlayer?.name || 'Player'} rolling dice...`
      : animPhase === 'CARD_FLIP' || animPhase === 'CARD_MODAL'
        ? 'Drawing card...'
        : animPhase === 'JAIL_ALERT'
          ? 'Going to Jail...'
          : animPhase === 'BUILDING'
            ? 'Updating building...'
            : animPhase === 'CAMERA_RESET' || animPhase === 'CASH_ANIMATION'
              ? 'Settling payment...'
              : `${currentPlayer?.name || 'Player'} moving...`;

  const currentActivity =
    turnActivityStatus?.userId === currentPlayer?.userId ? turnActivityStatus?.status : null;
  const activePlayerName = currentPlayer?.name || 'Player';
  const liveTurnStatusText =
    currentActivity === 'MANAGING_PROPERTY'
      ? `${activePlayerName} managing property...`
      : currentActivity === 'TRADING'
        ? `${activePlayerName} setting up a trade...`
        : `${activePlayerName} thinking...`;

  const waitingLabel =
    phase === GAME_PHASES.AUCTION
      ? 'Auction in progress...'
      : phase === GAME_PHASES.DEBT_RESOLUTION
        ? `${gameState.players?.[gameState.pendingDebt?.debtorId]?.name || 'Player'} resolving debt...`
        : liveTurnStatusText;

  const desktopStatusLabel = isPaused
    ? 'Game Paused'
    : tokenAnimating
      ? animLabel
      : isMyDebt
        ? 'Debt Resolution Required'
        : isMyTurn
          ? currentActivity === 'MANAGING_PROPERTY'
            ? 'Managing Property...'
            : currentActivity === 'TRADING'
              ? 'Setting Up Trade...'
              : hasExtraRoll && phase === GAME_PHASES.TURN_END
                ? 'Doubles Bonus! Roll Again'
                : 'Your Turn'
          : waitingLabel;

  return (
    <>
      {/* Mobile HUD Controls (< md) */}
      <div className="pointer-events-none absolute inset-x-0 bottom-5 z-20 flex flex-col items-center gap-2.5 px-4 md:hidden">
        {isPaused ? (
          <div className="cr-panel pointer-events-auto flex items-center gap-2 rounded-full px-4 py-2 shadow-2xl">
            <span className="font-game cr-stroke-sm text-xs text-[#FFE259] uppercase">
              Game Paused
            </span>
          </div>
        ) : tokenAnimating ? (
          <div className="cr-panel pointer-events-auto flex items-center gap-2 rounded-full px-4 py-2 text-xs font-black text-[#FFE259] uppercase shadow-xl">
            <Dices className="h-4 w-4 animate-spin" />
            <span>{animLabel}</span>
          </div>
        ) : (
          <>
            {canClaimRent && (
              <button
                type="button"
                disabled={actionPending}
                onClick={() => sendAction(SOCKET_EVENTS.RENT_CLAIM)}
                className="cr-btn-green cr-btn-round pointer-events-auto flex items-center justify-center gap-2 px-5 py-2.5 text-xs shadow-xl"
              >
                <HandCoins className="h-4 w-4" />
                <span>Claim Rent ${pendingRent.amount} ({getTileById(pendingRent.tileId)?.name})</span>
              </button>
            )}

            {isMyDebt ? (
              <div className="pointer-events-auto flex flex-wrap items-center justify-center gap-2">
                <button
                  type="button"
                  onClick={onOpenDebt}
                  className="cr-btn-gold cr-btn-round flex items-center justify-center gap-2 px-5 py-3 text-sm shadow-2xl"
                >
                  <AlertTriangle className="h-4 w-4" />
                  <span>Resolve Debt ${gameState.pendingDebt.amount}</span>
                </button>
                <ExtendTimeButton currentUserId={currentUserId} compact />
                <button
                  type="button"
                  disabled={actionPending}
                  onClick={() => setConfirmBankrupt(true)}
                  className="cr-btn-red cr-btn-round flex items-center justify-center gap-1.5 px-4 py-3 text-xs shadow-2xl"
                >
                  <Flag className="h-4 w-4" />
                  <span>Bankrupt / Surrender</span>
                </button>
              </div>
            ) : isMyTurn && phase === GAME_PHASES.WAITING_ROLL ? (
              myPlayer?.inJail ? (
                <div className="pointer-events-auto flex items-center justify-center gap-3">
                  <button
                    type="button"
                    onClick={onOpenJail}
                    className="cr-btn-purple cr-btn-round flex items-center justify-center gap-2 px-6 py-3.5 text-sm shadow-2xl"
                  >
                    <KeyRound className="h-5 w-5" />
                    <span>Jail Options ({(myPlayer.jailTurns || 0) + 1}/3)</span>
                  </button>
                  <ExtendTimeButton currentUserId={currentUserId} />
                </div>
              ) : (
                <div className="pointer-events-auto flex items-center justify-center gap-3">
                  <AnalogRollControl
                    disabled={actionPending}
                    onRoll={() => sendAction(SOCKET_EVENTS.TURN_ROLL_DICE)}
                  />
                  <ExtendTimeButton currentUserId={currentUserId} />
                </div>
              )
            ) : isMyTurn && phase === GAME_PHASES.TURN_END ? (
              <div className="pointer-events-auto flex items-center justify-center gap-3">
                <button
                  type="button"
                  disabled={actionPending}
                  onClick={() => sendAction(SOCKET_EVENTS.TURN_END)}
                  className="cr-btn-gold cr-btn-round flex items-center justify-center gap-2 px-8 py-3.5 text-lg shadow-2xl"
                >
                  <SkipForward className="h-5 w-5" />
                  <span>{hasExtraRoll ? 'Roll Again!' : 'End Turn'}</span>
                </button>
                <ExtendTimeButton currentUserId={currentUserId} />
              </div>
            ) : (
              <div className="cr-panel pointer-events-auto flex items-center gap-2.5 rounded-full px-4 py-2 text-xs font-extrabold text-[#DBEAFE] shadow-xl">
                <span className="uppercase">{waitingLabel}</span>
                <span className="font-game rounded-full border-2 border-[#261200] bg-gradient-to-b from-[#FFE259] to-[#F48C06] px-2.5 py-0.5 text-[10px] text-[#261200]">
                  TILE {currentPlayer?.position ?? 0}
                </span>
              </div>
            )}
          </>
        )}
      </div>

      {/* Tablet & Desktop Compact Command Dock (>= md) */}
      <div className="pointer-events-none absolute inset-x-0 bottom-4 z-20 hidden flex-col items-center gap-2.5 px-4 md:flex">
        {canRollDice && (
          <div className="pointer-events-auto">
            <AnalogRollControl
              compact
              disabled={actionPending}
              onRoll={() => sendAction(SOCKET_EVENTS.TURN_ROLL_DICE)}
            />
          </div>
        )}

        <div className="flex items-center justify-center gap-2.5">
          <div className="cr-ribbon pointer-events-auto flex items-center gap-3 rounded-2xl px-4 py-2 shadow-[0_10px_28px_rgba(0,0,0,0.55)]">
          {/* Status Cluster */}
          <div className="flex items-center gap-2 pr-1">
            {tokenAnimating ? (
              <Dices className="h-4 w-4 shrink-0 animate-spin text-[#FFE259]" />
            ) : (
              <span
                className="h-3.5 w-3.5 shrink-0 rounded-full border border-[#07132B]"
                style={{ backgroundColor: currentPlayer?.colourHex || '#2785FF' }}
              />
            )}
            <span className="max-w-[220px] truncate text-xs font-black tracking-wide text-white uppercase">
              {desktopStatusLabel}
            </span>
            <span className="font-game shrink-0 rounded-full border-2 border-[#261200] bg-gradient-to-b from-[#FFE259] to-[#F48C06] px-2.5 py-0.5 text-[10px] text-[#261200]">
              TILE {currentPlayer?.position ?? 0}
            </span>
          </div>

          {/* Action Cluster */}
          {!isPaused &&
            !tokenAnimating &&
            (canClaimRent ||
              isMyDebt ||
              (isMyTurn && myPlayer?.inJail && phase === GAME_PHASES.WAITING_ROLL) ||
              (isMyTurn && phase === GAME_PHASES.TURN_END)) && (
              <div className="flex items-center gap-2 border-l-2 border-[#07132B]/70 pl-3">
                {canClaimRent && (
                  <button
                    type="button"
                    disabled={actionPending}
                    onClick={() => sendAction(SOCKET_EVENTS.RENT_CLAIM)}
                    className="cr-btn-green flex items-center gap-1.5 px-3.5 py-2 text-xs"
                  >
                    <HandCoins className="h-4 w-4" />
                    <span>Claim ${pendingRent.amount}</span>
                  </button>
                )}

                {isMyDebt ? (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={onOpenDebt}
                      className="cr-btn-gold flex items-center gap-1.5 px-4 py-2 text-xs"
                    >
                      <AlertTriangle className="h-4 w-4" />
                      <span>Resolve Debt ${gameState.pendingDebt.amount}</span>
                    </button>
                    <button
                      type="button"
                      disabled={actionPending}
                      onClick={() => setConfirmBankrupt(true)}
                      className="cr-btn-red flex items-center gap-1.5 px-3.5 py-2 text-xs"
                    >
                      <Flag className="h-4 w-4" />
                      <span>Bankrupt / Surrender</span>
                    </button>
                  </div>
                ) : isMyTurn && phase === GAME_PHASES.WAITING_ROLL && myPlayer?.inJail ? (
                  <button
                    type="button"
                    onClick={onOpenJail}
                    className="cr-btn-purple flex items-center gap-1.5 px-4 py-2 text-xs"
                  >
                    <KeyRound className="h-4 w-4" />
                    <span>Jail Options ({(myPlayer.jailTurns || 0) + 1}/3)</span>
                  </button>
                ) : isMyTurn && phase === GAME_PHASES.TURN_END ? (
                  <button
                    type="button"
                    disabled={actionPending}
                    onClick={() => sendAction(SOCKET_EVENTS.TURN_END)}
                    className="cr-btn-gold flex items-center gap-1.5 px-5 py-2 text-xs"
                  >
                    <SkipForward className="h-4 w-4" />
                    <span>{hasExtraRoll ? 'Roll Again!' : 'End Turn'}</span>
                  </button>
                ) : null}
              </div>
            )}
          </div>
          <ExtendTimeButton currentUserId={currentUserId} compact />
        </div>
      </div>

      {confirmBankrupt && isMyDebt && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#050D21]/82 p-4"
          onClick={() => setConfirmBankrupt(false)}
        >
          <div
            className="cr-panel-lg w-full max-w-sm space-y-4 p-5 text-center"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl border-[3px] border-[#2E0707] bg-gradient-to-b from-[#FF7070] to-[#C41919] text-white">
              <Flag className="h-6 w-6" />
            </div>
            <h3 className="font-game cr-stroke-sm text-xl text-[#FF7070] uppercase">
              Declare Bankruptcy?
            </h3>
            <p className="text-xs font-extrabold leading-relaxed text-[#DBEAFE]">
              You will declare <span className="text-[#FF7070]">BANKRUPT</span>, settle with minus
              balance, and lose all your properties.
            </p>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setConfirmBankrupt(false)}
                className="cr-btn-blue py-2.5 text-xs"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={actionPending}
                onClick={async () => {
                  setConfirmBankrupt(false);
                  await sendAction(SOCKET_EVENTS.PLAYER_DECLARE_BANKRUPTCY, { force: true });
                }}
                className="cr-btn-red py-2.5 text-xs"
              >
                Confirm Bankrupt
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
