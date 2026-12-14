import { AlertTriangle, Lock, Receipt, RotateCcw, Shield, Undo2 } from 'lucide-react';
import {
  GAME_PHASES,
  MISC_CARD_TYPES,
  SOCKET_EVENTS,
  getTileById,
} from '@monopoly/shared';
import { useGameStore } from '../../store/useGameStore.js';

export function MiscReactionModal({ currentUserId }) {
  const { gameState, tokenAnimating, drawnCard, actionPending, sendAction } = useGameStore();

  if (!gameState || gameState.paused?.isPaused || tokenAnimating || drawnCard) {
    return null;
  }

  const isMyTurn = gameState.currentTurnUserId === currentUserId;
  const pending = gameState.pendingAction;
  if (
    !isMyTurn ||
    gameState.phase !== GAME_PHASES.ACTION_REQUIRED ||
    pending?.type !== 'MISC_REACTION'
  ) {
    return null;
  }

  const myPlayer = gameState.players?.[currentUserId];
  const myPos = myPlayer?.position ?? 0;
  const tile = pending.tileId != null ? getTileById(pending.tileId) : null;
  const owner = pending.ownerId != null ? gameState.players?.[pending.ownerId] : null;
  const isJail = pending.kind === 'GO_TO_JAIL';

  const headerTitle =
    pending.kind === 'RENT'
      ? `Rent Due: $${(pending.amount || 0).toLocaleString()}`
      : pending.kind === 'TAX'
        ? `Tax Due: $${(pending.amount || 0).toLocaleString()}`
        : pending.kind === 'REPAIRS'
          ? `Repairs Due: $${(pending.amount || 0).toLocaleString()}`
          : 'Go To Jail!';

  return (
    <div className="absolute inset-0 z-30 flex items-center justify-center bg-[#050D21]/60 p-4 pb-20">
      <div className="cr-panel-lg animate-card-reveal w-full max-w-sm space-y-3 p-4 shadow-2xl">
        <div className="flex items-center gap-2.5 border-b-2 border-[#07132B] pb-2.5">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border-2 border-[#2E0707] bg-gradient-to-b from-[#FF7070] to-[#C41919] text-white">
            {isJail ? <Lock className="h-5 w-5" /> : <AlertTriangle className="h-5 w-5" />}
          </div>
          <div className="min-w-0">
            <div className="text-[10px] font-black tracking-wider text-[#FFE259] uppercase">
              Counter-Play Available
            </div>
            <h3 className="font-game cr-stroke-sm truncate text-lg text-white uppercase">
              {headerTitle}
            </h3>
          </div>
        </div>

        <div className="cr-well space-y-1 p-3 text-xs font-extrabold text-[#DBEAFE]">
          {tile && (
            <div>
              Tile: <span className="text-white">{tile.name}</span>
            </div>
          )}
          {owner && (
            <div>
              Owner: <span className="text-[#FFE259]">{owner.name}</span>
            </div>
          )}
          <div className="text-[11px] text-[#93C5FD]">
            {pending.reason} — use a Misc card below or accept the outcome.
          </div>
        </div>

        <div className="space-y-2">
          {pending.canRentShield && (
            <button
              type="button"
              disabled={actionPending}
              onClick={() =>
                sendAction(SOCKET_EVENTS.MISC_USE_CARD, {
                  cardType: MISC_CARD_TYPES.RENT_SHIELD,
                })
              }
              className="cr-btn-green flex w-full items-center justify-center gap-2 py-2.5 text-xs"
            >
              <Shield className="h-4 w-4" />
              <span>Use Rent Shield ($0 Rent)</span>
            </button>
          )}

          {pending.canTaxExemption && (
            <button
              type="button"
              disabled={actionPending}
              onClick={() =>
                sendAction(SOCKET_EVENTS.MISC_USE_CARD, {
                  cardType: MISC_CARD_TYPES.TAX_EXEMPTION,
                })
              }
              className="cr-btn-green flex w-full items-center justify-center gap-2 py-2.5 text-xs"
            >
              <Receipt className="h-4 w-4" />
              <span>Use Tax Exemption ($0 Fee)</span>
            </button>
          )}

          {pending.canDiceReroll && (
            <button
              type="button"
              disabled={actionPending}
              onClick={() =>
                sendAction(SOCKET_EVENTS.MISC_USE_CARD, {
                  cardType: MISC_CARD_TYPES.DICE_REROLL,
                })
              }
              className="cr-btn-blue flex w-full items-center justify-center gap-2 py-2.5 text-xs"
            >
              <RotateCcw className="h-4 w-4" />
              <span>Use Dice Reroll</span>
            </button>
          )}

          {pending.canReverseStep && (
            <div className="cr-well space-y-1.5 p-2.5">
              <div className="flex items-center gap-1.5 text-[10px] font-black text-[#FFE259] uppercase">
                <Undo2 className="h-3.5 w-3.5" />
                <span>Use Reverse Step (Go Back)</span>
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                {[1, 2, 3].map((s) => {
                  const dest = getTileById(((myPos - s) % 40 + 40) % 40);
                  return (
                    <button
                      key={s}
                      type="button"
                      disabled={actionPending}
                      onClick={() =>
                        sendAction(SOCKET_EVENTS.MISC_USE_CARD, {
                          cardType: MISC_CARD_TYPES.REVERSE_STEP,
                          steps: s,
                        })
                      }
                      className="cr-btn-blue flex flex-col items-center px-1.5 py-2 text-center"
                    >
                      <span className="font-game text-xs text-[#FFE259]">-{s}</span>
                      <span className="line-clamp-1 w-full text-[8px] font-black text-white">
                        {dest?.name}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <button
            type="button"
            disabled={actionPending}
            onClick={() => sendAction(SOCKET_EVENTS.MISC_DECLINE_REACTION)}
            className="cr-btn-red w-full py-2.5 text-xs"
          >
            {isJail
              ? 'Accept & Go To Jail'
              : `Accept & Pay $${(pending.amount || 0).toLocaleString()}`}
          </button>
        </div>
      </div>
    </div>
  );
}
