import { SOCKET_EVENTS, calculateMortgageInterest, getTileById } from '@monopoly/shared';
import { useGameStore } from '../../store/useGameStore.js';

export function MortgageTransferModal({ currentUserId }) {
  const { gameState, sendAction } = useGameStore();
  const pending = (gameState?.pendingMortgageTransfers || []).find(
    (item) => item.recipientId === currentUserId
  );
  if (!pending) return null;

  const tile = getTileById(pending.tileId);
  const interest = calculateMortgageInterest(pending.mortgageValue);
  const myCash = gameState.players?.[currentUserId]?.cash || 0;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#050D21]/80 p-4">
      <div className="cr-panel-lg w-full max-w-xs p-5">
        <div className="font-game cr-stroke-sm border-b-[3px] border-[#07132B] pb-2 text-base text-[#FFE259] uppercase">
          Mortgaged Property Received
        </div>
        <p className="mt-3 text-xs font-extrabold leading-relaxed text-[#DBEAFE]">
          You received <span className="text-white">{tile?.name}</span> while mortgaged. The mandatory 10% transfer fee (<span className="text-[#FFE259]">${interest}</span>) has been paid to the Bank.
        </p>
        <p className="mt-2 text-[11px] font-bold text-[#93C5FD]">
          Pay off the principal (${pending.mortgageValue}) now with no extra fee, or keep it mortgaged (another 10% interest applies when unmortgaging later).
        </p>

        <div className="mt-4 space-y-2.5">
          <button
            type="button"
            disabled={myCash < pending.mortgageValue}
            onClick={() =>
              sendAction(SOCKET_EVENTS.MORTGAGE_TRANSFER_DECISION, {
                tileId: pending.tileId,
                unmortgageNow: true,
              })
            }
            className="cr-btn-green w-full py-2.5 text-xs"
          >
            Unmortgage Now (${pending.mortgageValue})
          </button>
          <button
            type="button"
            onClick={() =>
              sendAction(SOCKET_EVENTS.MORTGAGE_TRANSFER_DECISION, {
                tileId: pending.tileId,
                unmortgageNow: false,
              })
            }
            className="cr-btn-blue w-full py-2.5 text-xs"
          >
            Keep Mortgaged
          </button>
        </div>
      </div>
    </div>
  );
}
