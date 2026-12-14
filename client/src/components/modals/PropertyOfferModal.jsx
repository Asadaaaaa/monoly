import { Gavel, SkipForward, TrainFront, Zap, Droplets } from 'lucide-react';
import {
  COLOUR_GROUPS,
  GAME_PHASES,
  MISC_CARD_TYPES,
  SOCKET_EVENTS,
  TILE_TYPES,
  canStartPropertyAuction,
  getHousesPerHotel,
  getTileById,
} from '@monopoly/shared';
import { useGameStore } from '../../store/useGameStore.js';

export function PropertyOfferModal({ currentUserId }) {
  const { gameState, tokenAnimating, drawnCard, actionPending, sendAction } = useGameStore();

  if (!gameState || gameState.paused?.isPaused || tokenAnimating || drawnCard) {
    return null;
  }

  const isMyTurn = gameState.currentTurnUserId === currentUserId;
  const isBuyOrAuction =
    gameState.phase === GAME_PHASES.ACTION_REQUIRED &&
    gameState.pendingAction?.type === 'BUY_OR_AUCTION';

  if (!isMyTurn || !isBuyOrAuction) return null;

  const tile = getTileById(gameState.pendingAction.tileId);
  if (!tile) return null;

  const myPlayer = gameState.players?.[currentUserId];
  const myCash = myPlayer?.cash || 0;
  const canAfford = myCash >= (tile.price || 0);
  const hostileCard = (myPlayer?.miscCards || []).find(
    (c) => c.type === MISC_CARD_TYPES.HOSTILE_OFFER
  );
  const discountedPrice = Math.floor((tile.price || 0) * 0.75);
  const canAffordDiscount = myCash >= discountedPrice;
  const canStartBid = canStartPropertyAuction(gameState, currentUserId, tile.price || 0);
  const hasExtraRoll = gameState.doublesCount > 0 && !myPlayer?.inJail && !gameState.escapedJailThisTurn;
  const grp = tile.colourGroup ? COLOUR_GROUPS[tile.colourGroup] : null;
  const headerHex =
    grp?.hex ||
    (tile.type === TILE_TYPES.STATION
      ? '#1E3A8A'
      : tile.type === TILE_TYPES.UTILITY
        ? '#0F766E'
        : '#38568C');
  const housesPerHotel = getHousesPerHotel(gameState.mode);

  return (
    <div className="absolute inset-0 z-30 flex items-center justify-center bg-[#050D21]/55 p-4 pb-20">
      <div className="cr-parchment animate-card-reveal w-full max-w-xs overflow-hidden shadow-2xl">
        {/* Authentic Title Deed Header */}
        <div
          className="border-b-[3px] border-[#0D1E40] px-4 py-3 text-center"
          style={{ backgroundColor: headerHex }}
        >
          <div className="text-[10px] font-black tracking-widest text-white/90 uppercase">
            Available {tile.type === TILE_TYPES.SITE ? tile.colourGroup : tile.type}
          </div>
          <h3 className="font-game cr-stroke-sm mt-0.5 text-xl text-white uppercase">
            {tile.name}
          </h3>
        </div>

        {/* Full Title Deed Card Body */}
        <div className="space-y-2.5 p-4 text-xs text-[#132342]">
          <div className="flex items-center justify-between border-b-2 border-[#D6CBAE] pb-2 font-black">
            <span>Purchase Price</span>
            <span className="font-game text-lg text-[#0F2A5C]">${tile.price}</span>
          </div>

          {tile.type === TILE_TYPES.SITE && (
            <div className="space-y-1 font-bold">
              <div className="flex justify-between">
                <span>No House</span>
                <span className="font-black">${tile.rent[0]}</span>
              </div>
              <div className="flex justify-between">
                <span>Color Set</span>
                <span className="font-black">${tile.rent[0] * 2}</span>
              </div>
              <div className="flex justify-between">
                <span>1 House</span>
                <span className="font-black">${tile.rent[1]}</span>
              </div>
              <div className="flex justify-between">
                <span>2 Houses</span>
                <span className="font-black">${tile.rent[2]}</span>
              </div>
              <div className="flex justify-between">
                <span>3 Houses</span>
                <span className="font-black">${tile.rent[3]}</span>
              </div>
              <div className="flex justify-between">
                <span>4 Houses</span>
                <span className="font-black">${tile.rent[4]}</span>
              </div>
              <div className="flex justify-between border-t border-[#D6CBAE] pt-1 font-black text-[#B45309]">
                <span>Hotel ({housesPerHotel} Houses)</span>
                <span>${tile.rent[5]}</span>
              </div>
              <div className="flex justify-between pt-0.5 text-[11px] font-extrabold text-[#475569]">
                <span>House Cost / Mortgage</span>
                <span>${tile.houseCost} / ${tile.mortgageValue}</span>
              </div>
            </div>
          )}

          {tile.type === TILE_TYPES.STATION && (
            <div className="space-y-1.5 font-bold">
              <div className="flex justify-center">
                <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-[#1E3A8A] text-[#FFE259]">
                  <TrainFront className="h-5 w-5" />
                </span>
              </div>
              {[1, 2, 3, 4].map((c) => (
                <div key={c} className="flex justify-between">
                  <span>{c} Station{c > 1 ? 's' : ''} Owned</span>
                  <span className="font-black">${tile.rent[c - 1]}</span>
                </div>
              ))}
            </div>
          )}

          {tile.type === TILE_TYPES.UTILITY && (
            <div className="space-y-1.5 font-bold">
              <div className="flex justify-center">
                <span
                  className={`inline-flex h-8 w-8 items-center justify-center rounded-xl text-white ${
                    tile.id === 12 ? 'bg-[#CA8A04]' : 'bg-[#0284C7]'
                  }`}
                >
                  {tile.id === 12 ? <Zap className="h-5 w-5" /> : <Droplets className="h-5 w-5" />}
                </span>
              </div>
              <div className="flex justify-between">
                <span>1 Utility Owned</span>
                <span className="font-black">4× Dice Roll</span>
              </div>
              <div className="flex justify-between">
                <span>2 Utilities Owned</span>
                <span className="font-black">10× Dice Roll</span>
              </div>
            </div>
          )}

          <div className="rounded-xl border border-[#D6CBAE] bg-[#E8DEC3] px-3 py-1.5 text-center text-[11px] font-black text-[#334155] uppercase">
            Your Cash: ${myCash.toLocaleString()}
          </div>

          {/* Buy / Bid / Skip Buttons */}
          <div className="space-y-2 pt-1">
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={actionPending || !canAfford}
                onClick={() => sendAction(SOCKET_EVENTS.PROPERTY_BUY)}
                className="cr-btn-green py-3 text-sm md:py-2.5"
              >
                Buy ${tile.price}
              </button>
              <button
                type="button"
                disabled={actionPending || !canStartBid}
                onClick={() => sendAction(SOCKET_EVENTS.PROPERTY_DECLINE)}
                title={
                  canStartBid
                    ? 'Start auction bid'
                    : `Requires at least 1 opponent with cash above $${tile.price}`
                }
                className="cr-btn-purple flex items-center justify-center gap-1.5 py-3 text-sm md:py-2.5"
              >
                <Gavel className="h-4 w-4" />
                <span>Bid</span>
              </button>
            </div>
            {hostileCard && (
              <button
                type="button"
                disabled={actionPending || !canAffordDiscount}
                onClick={() =>
                  sendAction(SOCKET_EVENTS.MISC_USE_CARD, {
                    cardId: hostileCard.id,
                    mode: 'DISCOUNT_BUY',
                  })
                }
                className="cr-btn-blue flex w-full items-center justify-center gap-1.5 py-2.5 text-xs"
              >
                <Gavel className="h-4 w-4" />
                <span>Hostile Offer 25% Off (${discountedPrice})</span>
              </button>
            )}
            {!canStartBid && (
              <p className="text-center text-[10px] font-extrabold text-[#B45309]">
                Bid disabled: no opponent holds more than ${tile.price}.
              </p>
            )}
            <button
              type="button"
              disabled={actionPending}
              onClick={() => sendAction(SOCKET_EVENTS.TURN_END)}
              className="cr-btn-gold flex w-full items-center justify-center gap-1.5 py-2.5 text-sm md:py-2"
            >
              <SkipForward className="h-4 w-4" />
              <span>{hasExtraRoll ? 'Skip & Roll Again' : 'Skip (End Turn)'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
