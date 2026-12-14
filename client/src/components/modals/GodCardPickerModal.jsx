import { useEffect, useState } from 'react';
import { Dices, X } from 'lucide-react';
import { getDeckCards, getTileById } from '@monopoly/shared';
import { useGameStore } from '../../store/useGameStore.js';

export function GodCardPickerModal() {
  const { godCardModal, closeGodCardModal, setGodPlan, gameState } = useGameStore();
  const [forceDouble, setForceDouble] = useState(null);

  useEffect(() => {
    setForceDouble(null);
  }, [godCardModal?.tileId, godCardModal?.targetUserId]);

  if (!godCardModal) return null;

  const { targetUserId, steps, tileId, deck } = godCardModal;
  const hasDeck = deck === 'chance' || deck === 'communityChest';
  const isChance = deck === 'chance';
  const cards = hasDeck
    ? getDeckCards(deck, gameState?.settings?.tacticalMiscCards !== false)
    : [];
  const targetPlayer = gameState?.players?.[targetUserId];
  const tile = getTileById(tileId);
  const canDouble = steps % 2 === 0;
  const canNonDouble = steps !== 2 && steps !== 12;
  const half = steps / 2;

  const handleApply = (cardId = null, overrideDouble = forceDouble) => {
    setGodPlan(targetUserId, {
      steps,
      tileId,
      cardDeck: hasDeck ? deck : null,
      cardId: hasDeck ? cardId : null,
      forceDouble: canDouble ? overrideDouble : null,
    });
    closeGodCardModal();
  };

  if (!hasDeck && canDouble) {
    return (
      <div
        className="fixed inset-0 z-50 flex items-center justify-center bg-[#050D21]/82 p-4"
        onClick={closeGodCardModal}
      >
        <div
          className="cr-panel-lg relative w-full max-w-xs space-y-3.5 p-5 text-center"
          onClick={(e) => e.stopPropagation()}
        >
          <button
            type="button"
            onClick={closeGodCardModal}
            className="cr-btn-red cr-btn-round absolute top-3 right-3 flex h-8 w-8 items-center justify-center"
            aria-label="Close"
          >
            <X className="h-4 w-4" />
          </button>

          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl border-[3px] border-[#261200] bg-gradient-to-b from-[#FFE259] to-[#F48C06] text-[#261200]">
            <Dices className="h-6 w-6" />
          </div>

          <div>
            <h3 className="font-game cr-stroke-sm text-lg text-[#FFE259] uppercase">
              Dice Combination
            </h3>
            <p className="mt-0.5 text-xs font-extrabold text-[#DBEAFE]">
              {targetPlayer?.name || 'Player'} • {tile?.name || `Tile ${tileId}`} ({steps} steps)
            </p>
          </div>

          <div className="space-y-2 pt-1">
            <button
              type="button"
              onClick={() => handleApply(null, true)}
              className="cr-btn-green w-full py-2.5 text-xs"
            >
              Double ({half} + {half})
            </button>
            <button
              type="button"
              disabled={!canNonDouble}
              onClick={() => handleApply(null, false)}
              className="cr-btn-blue w-full py-2.5 text-xs"
            >
              {canNonDouble ? 'No Double' : `No Double Unavailable (${steps})`}
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#050D21]/82 p-4"
      onClick={closeGodCardModal}
    >
      <div
        className="cr-panel-lg relative flex max-h-[84vh] w-full max-w-md flex-col p-4"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={closeGodCardModal}
          className="cr-btn-red cr-btn-round absolute top-3 right-3 flex h-8 w-8 items-center justify-center"
          aria-label="Close"
        >
          <X className="h-4 w-4" />
        </button>

        <div className="pr-9">
          <h3 className="font-game cr-stroke-sm text-lg text-[#FFE259] uppercase">
            {isChance ? 'Select Chance Card' : 'Select Community Chest'}
          </h3>
          {targetPlayer && (
            <p className="mt-0.5 text-[11px] font-extrabold text-[#93C5FD]">
              Target: {targetPlayer.name} ({steps} steps)
            </p>
          )}
        </div>

        {canDouble && (
          <div className="mt-2.5 grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setForceDouble((prev) => (prev === true ? null : true))}
              className={`rounded-xl border-2 py-1.5 text-[11px] font-black uppercase transition ${
                forceDouble === true
                  ? 'border-[#86EFAC] bg-[#16A34A] text-white'
                  : 'border-[#2E5AA8] bg-[#0B1E44] text-[#DBEAFE]'
              }`}
            >
              Double ({half}+{half})
            </button>
            <button
              type="button"
              disabled={!canNonDouble}
              onClick={() => setForceDouble((prev) => (prev === false ? null : false))}
              className={`rounded-xl border-2 py-1.5 text-[11px] font-black uppercase transition ${
                !canNonDouble
                  ? 'cursor-not-allowed border-[#1E293B] bg-[#0B1730] text-[#64748B]'
                  : forceDouble === false
                    ? 'border-[#93C5FD] bg-[#2563EB] text-white'
                    : 'border-[#2E5AA8] bg-[#0B1E44] text-[#DBEAFE]'
              }`}
            >
              {canNonDouble ? 'No Double' : 'No Double N/A'}
            </button>
          </div>
        )}

        <div className="mt-3 flex-1 space-y-2 overflow-y-auto pr-1">
          {cards.map((card) => (
            <button
              key={card.id}
              type="button"
              onClick={() => handleApply(card.id)}
              className="w-full rounded-xl border-2 border-[#2E5AA8] bg-[#0B1E44]/95 px-3 py-2.5 text-left text-xs font-bold text-white transition hover:border-[#4ADE80] hover:bg-[#132C5C]"
            >
              {card.text}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={() => handleApply(null)}
          className="cr-btn-blue mt-3 w-full py-2 text-xs"
        >
          Random Card
        </button>
      </div>
    </div>
  );
}
