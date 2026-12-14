import { KeyRound, X } from 'lucide-react';
import { SOCKET_EVENTS, getPlayerJailFine } from '@monopoly/shared';
import { useGameStore } from '../../store/useGameStore.js';

export function JailModal({ open, onClose, currentUserId }) {
  const { gameState, sendAction } = useGameStore();
  if (!open || !gameState) return null;

  const player = gameState.players?.[currentUserId];
  if (!player?.inJail) return null;

  const fine = getPlayerJailFine(player);
  const jailEntryNum = Math.max(1, player.jailCount || 1);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#050D21]/80 p-4">
      <div className="cr-panel-lg w-full max-w-xs p-5">
        <div className="flex items-center justify-between border-b-[3px] border-[#07132B] pb-3">
          <div className="flex items-center gap-2 text-[#FFE259]">
            <KeyRound className="h-5 w-5" />
            <h3 className="font-game cr-stroke-sm text-base text-white uppercase">In Jail</h3>
          </div>
          <button type="button" onClick={onClose} className="cr-btn-red rounded-xl p-1">
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="mt-3 text-xs font-extrabold text-[#DBEAFE]">
          Jail #{jailEntryNum} • Bail: ${fine} • Attempt {(player.jailTurns || 0) + 1} of 3. You can still collect rent while in Jail.
        </p>

        <div className="mt-4 space-y-2.5">
          <button
            type="button"
            onClick={async () => {
              await sendAction(SOCKET_EVENTS.JAIL_ROLL_DOUBLE);
              onClose();
            }}
            className="cr-btn-gold w-full py-3 text-xs"
          >
            Roll for Doubles
          </button>

          <button
            type="button"
            disabled={player.cash < fine}
            onClick={async () => {
              await sendAction(SOCKET_EVENTS.JAIL_PAY_FINE);
              onClose();
            }}
            className="cr-btn-blue w-full py-3 text-xs"
          >
            Pay ${fine} Fine
          </button>

          <button
            type="button"
            disabled={(player.getOutOfJailCards || 0) <= 0}
            onClick={async () => {
              await sendAction(SOCKET_EVENTS.JAIL_USE_CARD);
              onClose();
            }}
            className="cr-btn-green w-full py-3 text-xs"
          >
            Use Get Out of Jail Free ({player.getOutOfJailCards || 0})
          </button>
        </div>
      </div>
    </div>
  );
}
