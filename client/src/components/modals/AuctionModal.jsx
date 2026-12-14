import { useEffect, useState } from 'react';
import { Gavel } from 'lucide-react';
import { GAME_PHASES, SOCKET_EVENTS, canBuyBuilding, getTileById } from '@monopoly/shared';
import { useGameStore } from '../../store/useGameStore.js';
import { PropertyDeedCard } from '../cards/PropertyDeedCard.jsx';

export function AuctionModal({ currentUserId }) {
  const { gameState, sendAction } = useGameStore();
  const [customBid, setCustomBid] = useState('');
  const [selectedTileId, setSelectedTileId] = useState('');
  const [now, setNow] = useState(() => Date.now());

  const isAuctionActive =
    gameState?.phase === GAME_PHASES.AUCTION && Boolean(gameState?.activeAuction);

  useEffect(() => {
    if (!isAuctionActive) return;
    setNow(Date.now());
    const id = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(id);
  }, [isAuctionActive]);

  if (!isAuctionActive) return null;

  const auction = gameState.activeAuction;
  const isPaused = Boolean(gameState.paused?.isPaused);
  const myPlayer = gameState.players?.[currentUserId];
  const hasPassed = auction.passedUserIds.includes(currentUserId);
  const isEligible = auction.eligibleUserIds.includes(currentUserId);
  const highestBidder = auction.highestBidderId
    ? gameState.players?.[auction.highestBidderId]
    : null;

  const remainingSec = isPaused
    ? Math.ceil((gameState.paused?.remainingAuctionMs || 0) / 1000)
    : Math.max(0, Math.ceil(((auction.deadline || now) - now) / 1000));

  const eligibleBuildingTiles =
    auction.type === 'BUILDING'
      ? Object.keys(gameState.properties || {})
          .map(Number)
          .filter((id) => {
            const check = canBuyBuilding(
              {
                ...gameState,
                players: { ...gameState.players, [currentUserId]: { ...myPlayer, cash: 999999 } },
              },
              currentUserId,
              id
            );
            return (
              check.ok &&
              (auction.buildingType === 'HOTEL' ? check.isHotelUpgrade : !check.isHotelUpgrade)
            );
          })
      : [];

  const chosenTileId = selectedTileId ? Number(selectedTileId) : eligibleBuildingTiles[0];
  const auctionTile = getTileById(auction.type === 'BUILDING' ? chosenTileId : auction.tileId);
  const title =
    auction.type === 'BUILDING'
      ? `Bank Stock Auction: 1 ${auction.buildingType}`
      : `Property Auction: ${auctionTile?.name || 'Property'}`;

  const bidEvent =
    auction.type === 'BUILDING' ? SOCKET_EVENTS.BUILDING_AUCTION_BID : SOCKET_EVENTS.AUCTION_BID;
  const passEvent =
    auction.type === 'BUILDING' ? SOCKET_EVENTS.BUILDING_AUCTION_PASS : SOCKET_EVENTS.AUCTION_PASS;

  const placeIncrement = (inc) => {
    sendAction(bidEvent, {
      amount: auction.currentBid + inc,
      tileId: chosenTileId,
    });
  };

  return (
    <div className="pointer-events-none absolute inset-0 z-30 flex flex-col justify-end p-2.5 sm:p-3">
      <div className="cr-panel-lg pointer-events-auto mx-auto w-full max-w-xl p-3 shadow-2xl">
        {/* Compact Auction Header */}
        <div className="flex items-center justify-between border-b-2 border-[#07132B] pb-2">
          <div className="flex min-w-0 items-center gap-2 text-[#FFE259]">
            <Gavel className="h-4 w-4 shrink-0" />
            <div className="min-w-0">
              <h3 className="font-game cr-stroke-sm truncate text-xs text-white uppercase sm:text-sm">
                {title}
              </h3>
              {auction.previousOwnerId != null && (
                <div className="truncate text-[9px] font-black text-[#FB7185] uppercase">
                  Hostile Forced Auction • Proceeds →{' '}
                  {gameState.players?.[auction.previousOwnerId]?.name || 'Owner'}
                </div>
              )}
            </div>
          </div>
          <span className="font-game shrink-0 rounded-xl border-2 border-[#261200] bg-gradient-to-b from-[#FFE259] to-[#F48C06] px-2.5 py-0.5 text-xs text-[#261200]">
            {isPaused ? 'PAUSED' : `${remainingSec}s`}
          </span>
        </div>

        {/* Side-by-Side Property Card (Left) & Bid Controls (Right) */}
        <div className="mt-2.5 grid grid-cols-[126px_1fr] items-stretch gap-2.5 sm:grid-cols-[152px_1fr] sm:gap-3">
          {auctionTile ? (
            <div className="max-h-[215px] overflow-y-auto pr-0.5">
              <PropertyDeedCard
                tile={auctionTile}
                propState={gameState.properties?.[auctionTile.id]}
                currentUserId={currentUserId}
              />
            </div>
          ) : (
            <div className="cr-well flex items-center justify-center p-2 text-center text-[10px] font-black text-[#93C5FD]">
              Select Target
            </div>
          )}

          <div className="flex min-w-0 flex-col justify-between space-y-2">
            <div className="cr-well p-2.5 text-center">
              <div className="text-[9px] font-black tracking-widest text-[#93C5FD] uppercase">
                Current Highest Bid
              </div>
              <div className="font-game cr-stroke-gold text-2xl text-[#FFE259] sm:text-3xl">
                ${auction.currentBid}
              </div>
              <div className="text-[11px] font-extrabold text-[#DBEAFE] uppercase">
                {highestBidder ? `By ${highestBidder.name}` : 'No bids yet'}
              </div>
            </div>

            {auction.type === 'BUILDING' && eligibleBuildingTiles.length > 0 && (
              <div>
                <select
                  value={chosenTileId || ''}
                  onChange={(e) => setSelectedTileId(e.target.value)}
                  className="cr-input w-full px-2.5 py-1.5 text-xs font-extrabold"
                >
                  {eligibleBuildingTiles.map((id) => (
                    <option key={id} value={id}>
                      {getTileById(id)?.name}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {isEligible && !hasPassed && !isPaused ? (
              <div className="space-y-1.5">
                <div className="grid grid-cols-3 gap-1.5">
                  {[10, 50, 100].map((inc) => (
                    <button
                      key={inc}
                      type="button"
                      disabled={(myPlayer?.cash || 0) < auction.currentBid + inc}
                      onClick={() => placeIncrement(inc)}
                      className="cr-btn-green py-2 text-xs"
                    >
                      +${inc}
                    </button>
                  ))}
                </div>

                <div className="flex gap-1.5">
                  <input
                    type="number"
                    min={auction.currentBid + 1}
                    value={customBid}
                    onChange={(e) => setCustomBid(e.target.value)}
                    placeholder="Custom..."
                    className="cr-input min-w-0 flex-1 px-2.5 py-1.5 text-xs font-extrabold placeholder:text-[#5B7CB3]"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      sendAction(bidEvent, { amount: Number(customBid), tileId: chosenTileId });
                      setCustomBid('');
                    }}
                    className="cr-btn-gold shrink-0 px-3.5 py-1.5 text-xs"
                  >
                    Bid
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => sendAction(passEvent)}
                  className="cr-btn-red w-full py-2 text-xs"
                >
                  Pass Auction
                </button>
              </div>
            ) : (
              <div className="cr-well p-2.5 text-center text-[11px] font-extrabold text-[#93C5FD] uppercase">
                {hasPassed ? 'You passed on this auction.' : 'Waiting for other bidders...'}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
