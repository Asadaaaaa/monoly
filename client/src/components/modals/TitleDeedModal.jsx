import { useEffect, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Flame,
  Gavel,
  Home,
  Info,
  Minus,
  Percent,
  Plus,
  Snowflake,
  X,
} from 'lucide-react';
import {
  COLOUR_GROUPS,
  GAME_PHASES,
  MISC_CARD_TYPES,
  SOCKET_EVENTS,
  TILE_TYPES,
  calculateUnmortgageCost,
  canBuyBuilding,
  canSellBuilding,
  canStartPropertyAuction,
  getHousesPerHotel,
  getTileById,
  hasBuildingsInGroup,
} from '@monopoly/shared';
import { useGameStore } from '../../store/useGameStore.js';

export function TitleDeedModal({ currentUserId }) {
  const { gameState, inspectedTileId, setInspectedTileId, sendAction, tokenAnimating } =
    useGameStore();
  const [showRentInfo, setShowRentInfo] = useState(false);

  useEffect(() => {
    setShowRentInfo(false);
  }, [inspectedTileId]);

  if (inspectedTileId == null || !gameState) return null;

  const tile = getTileById(inspectedTileId);
  const prop = gameState?.properties?.[tile.id];
  const ownerId = prop?.ownerId ?? null;
  const owner = ownerId ? gameState?.players?.[ownerId] : null;
  const grp = tile.colourGroup ? COLOUR_GROUPS[tile.colourGroup] : null;
  const housesPerHotel = getHousesPerHotel(gameState?.mode);

  const isMine = ownerId === currentUserId;
  const isMyTurn = gameState?.currentTurnUserId === currentUserId;
  const isMyDebt =
    gameState?.phase === GAME_PHASES.DEBT_RESOLUTION &&
    gameState?.pendingDebt?.debtorId === currentUserId;
  const waitingForRoll = isMyTurn && gameState?.phase === GAME_PHASES.WAITING_ROLL;
  const canManage = isMine && ((isMyTurn && !waitingForRoll) || isMyDebt);

  const switchableTileIds =
    ownerId != null
      ? Object.entries(gameState?.properties || {})
          .filter(([, p]) => p?.ownerId === ownerId)
          .map(([id]) => Number(id))
          .sort((a, b) => a - b)
      : [];
  const currentIdx = switchableTileIds.indexOf(tile.id);

  // Looking inward at the board, increasing tileId moves clockwise = LEFT on screen
  const goLeft = () => {
    if (switchableTileIds.length <= 1 || currentIdx < 0) return;
    const nextIdx = (currentIdx + 1) % switchableTileIds.length;
    setInspectedTileId(switchableTileIds[nextIdx]);
  };

  // Decreasing tileId moves counter-clockwise = RIGHT on screen
  const goRight = () => {
    if (switchableTileIds.length <= 1 || currentIdx < 0) return;
    const prevIdx = (currentIdx - 1 + switchableTileIds.length) % switchableTileIds.length;
    setInspectedTileId(switchableTileIds[prevIdx]);
  };

  const buyCheck = isMine ? canBuyBuilding(gameState, currentUserId, tile.id) : null;
  const freeBuildCheck = isMine
    ? canBuyBuilding(gameState, currentUserId, tile.id, { ignoreCash: true })
    : null;
  const sellCheck = isMine ? canSellBuilding(gameState, currentUserId, tile.id) : null;
  const liqCheck = isMine
    ? canSellBuilding(gameState, currentUserId, tile.id, { liquidateAll: true })
    : null;
  const unmortgageCost = tile.mortgageValue
    ? calculateUnmortgageCost(tile.mortgageValue, true)
    : 0;
  const myPlayer = gameState?.players?.[currentUserId];
  const myCash = myPlayer?.cash || 0;
  const myMisc = myPlayer?.miscCards || [];
  const freeHouseCard = myMisc.find((c) => c.type === MISC_CARD_TYPES.FREE_HOUSE);
  const interestFreeCard = myMisc.find(
    (c) => c.type === MISC_CARD_TYPES.INTEREST_FREE_UNMORTGAGE
  );
  const inMiscReaction =
    gameState?.phase === GAME_PHASES.ACTION_REQUIRED &&
    gameState?.pendingAction?.type === 'MISC_REACTION';
  const groupHasBuildings =
    tile.type === TILE_TYPES.SITE && hasBuildingsInGroup(gameState?.properties, tile.colourGroup);

  const isBuyTarget =
    isMyTurn &&
    gameState?.phase === GAME_PHASES.ACTION_REQUIRED &&
    gameState?.pendingAction?.tileId === tile.id;
  const canStartBid = canStartPropertyAuction(gameState, currentUserId, tile.price || 0);

  const buildingStatus = prop?.hasHotel
    ? 'Hotel'
    : (prop?.houses || 0) > 0
      ? `${prop.houses} House${prop.houses > 1 ? 's' : ''}`
      : 'Unimproved';

  const badgeColor =
    grp?.hex ||
    (tile.type === TILE_TYPES.STATION
      ? '#1E3A8A'
      : tile.type === TILE_TYPES.UTILITY
        ? '#0F766E'
        : '#38568C');

  return (
    <div className="pointer-events-none absolute inset-0 z-30 flex flex-col justify-end">
      <div className="flex justify-center px-3 pb-4">
        <div className="cr-panel pointer-events-auto w-full max-w-md space-y-2.5 p-3 shadow-2xl">
          {/* Unified Property Switcher Header inside the Single Bottom Card */}
          <div className="cr-well flex items-center justify-between gap-2 px-2 py-1.5">
            <div className="flex min-w-0 flex-1 items-center gap-2">
              {switchableTileIds.length > 1 && (
                <button
                  type="button"
                  onClick={goLeft}
                  className="cr-btn-blue flex h-8 w-8 shrink-0 items-center justify-center rounded-xl"
                  aria-label="Previous property (Left)"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
              )}

              <span
                className="h-4 w-4 shrink-0 rounded-full border-2 border-[#07132B]"
                style={{ backgroundColor: badgeColor }}
              />

              <div className="min-w-0 flex-1">
                <div className="font-game cr-stroke-sm truncate text-sm leading-tight text-white uppercase">
                  {tile.name}
                </div>
                <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-black text-[#93C5FD] uppercase">
                  {switchableTileIds.length > 0 && currentIdx >= 0 && (
                    <span>
                      {currentIdx + 1}/{switchableTileIds.length}
                    </span>
                  )}
                  {owner ? (
                    <span className="text-[#FFE259]">• {isMine ? 'YOU' : owner.name}</span>
                  ) : tile.price ? (
                    <span>• Bank</span>
                  ) : null}
                  {prop?.isMortgaged && (
                    <span className="rounded bg-[#EA3333] px-1 text-[8px] text-white">
                      MORTGAGED
                    </span>
                  )}
                  {prop?.frozenByUserId != null && (
                    <span className="inline-flex items-center gap-0.5 rounded bg-[#0284C7] px-1 text-[8px] text-white">
                      <Snowflake className="h-2.5 w-2.5" /> FROZEN
                    </span>
                  )}
                  {prop?.rentSurgeOwnerId != null && prop.rentSurgeOwnerId === prop.ownerId && (
                    <span className="inline-flex items-center gap-0.5 rounded bg-[#EA580C] px-1 text-[8px] text-white">
                      <Flame className="h-2.5 w-2.5" /> 2× SURGE
                    </span>
                  )}
                </div>
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-1.5">
              {switchableTileIds.length > 1 && (
                <button
                  type="button"
                  onClick={goRight}
                  className="cr-btn-blue flex h-8 w-8 items-center justify-center rounded-xl"
                  aria-label="Next property (Right)"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              )}
              <button
                type="button"
                onClick={() => setInspectedTileId(null)}
                className="cr-btn-red cr-btn-round flex h-8 w-8 items-center justify-center"
                aria-label="Close Lock View"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Compact Property Summary + Rent Toggle */}
          <div className="flex items-center justify-between gap-2 text-xs">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-extrabold text-[#DBEAFE]">
              {tile.price ? (
                <>
                  <span>
                    Price: <strong className="text-[#FFE259]">${tile.price}</strong>
                  </span>
                  {tile.type === TILE_TYPES.SITE && (
                    <span>
                      Status: <strong className="text-white">{buildingStatus}</strong>
                    </span>
                  )}
                  <span>
                    Mortgage: <strong className="text-white">${tile.mortgageValue}</strong>
                  </span>
                </>
              ) : (
                <span>
                  {tile.subtitle ||
                    (tile.taxAmount ? `Pay $${tile.taxAmount} tax to Bank` : 'Special Space')}
                </span>
              )}
            </div>

            {tile.price && (
              <button
                type="button"
                onClick={() => setShowRentInfo((v) => !v)}
                className="cr-btn-blue flex shrink-0 items-center gap-1 px-2.5 py-1 text-[10px]"
              >
                <Info className="h-3 w-3" />
                <span>{showRentInfo ? 'Hide' : 'Rent'}</span>
              </button>
            )}
          </div>

          {/* Expandable Full Rent Table */}
          {showRentInfo && tile.price && (
            <div className="cr-parchment space-y-1 p-2.5 text-[11px] font-bold text-[#132342]">
              {tile.type === TILE_TYPES.SITE && (
                <>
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
                </>
              )}
              {tile.type === TILE_TYPES.STATION &&
                [1, 2, 3, 4].map((c) => (
                  <div key={c} className="flex justify-between">
                    <span>
                      {c} Station{c > 1 ? 's' : ''}
                    </span>
                    <span className="font-black">${tile.rent[c - 1]}</span>
                  </div>
                ))}
              {tile.type === TILE_TYPES.UTILITY && (
                <>
                  <div className="flex justify-between">
                    <span>1 Utility Owned</span>
                    <span className="font-black">4× Dice Roll</span>
                  </div>
                  <div className="flex justify-between">
                    <span>2 Utilities Owned</span>
                    <span className="font-black">10× Dice Roll</span>
                  </div>
                </>
              )}
              <div className="flex justify-between border-t border-[#D6CBAE] pt-1 text-[10px] font-extrabold text-[#475569]">
                <span>Mortgage / Unmortgage (+10%)</span>
                <span>
                  ${tile.mortgageValue} / ${unmortgageCost}
                </span>
              </div>
            </div>
          )}

          {/* Owned Property Management Controls (Turn-Locked) */}
          {isMine && canManage && (
            <div className="space-y-2">
              {tile.type === TILE_TYPES.SITE && buyCheck && sellCheck && (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={tokenAnimating || !isMyTurn || !buyCheck.ok}
                    onClick={() => sendAction(SOCKET_EVENTS.BUILDING_BUY, { tileId: tile.id })}
                    title={!isMyTurn ? 'Only on your turn' : buyCheck.ok ? 'Build' : buyCheck.reason}
                    className="cr-btn-green flex flex-1 items-center justify-center gap-1 py-2 text-xs"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>
                      {buyCheck.isHotelUpgrade ? 'Hotel' : 'House'} (${tile.houseCost})
                    </span>
                  </button>

                  <button
                    type="button"
                    disabled={tokenAnimating || !sellCheck.ok}
                    onClick={() => sendAction(SOCKET_EVENTS.BUILDING_SELL, { tileId: tile.id })}
                    title={sellCheck.ok ? 'Sell 1 Building' : sellCheck.reason}
                    className="cr-btn-red flex flex-1 items-center justify-center gap-1 py-2 text-xs"
                  >
                    <Minus className="h-3.5 w-3.5" />
                    <span>Sell (+${Math.floor(tile.houseCost / 2)})</span>
                  </button>

                  {isMyTurn &&
                    buyCheck.ok &&
                    ((buyCheck.isHotelUpgrade && gameState.bank.hotelsLeft <= 2) ||
                      (!buyCheck.isHotelUpgrade && gameState.bank.housesLeft <= 4)) && (
                      <button
                        type="button"
                        disabled={tokenAnimating}
                        onClick={() =>
                          sendAction(SOCKET_EVENTS.BUILDING_BUY, {
                            tileId: tile.id,
                            requestAuction: true,
                            buildingType: buyCheck.isHotelUpgrade ? 'HOTEL' : 'HOUSE',
                          })
                        }
                        title="Auction Scarce Bank Building"
                        className="cr-btn-purple flex h-9 w-9 shrink-0 items-center justify-center rounded-xl"
                      >
                        <Gavel className="h-4 w-4" />
                      </button>
                    )}
                </div>
              )}

              {isMyDebt && sellCheck && !sellCheck.ok && liqCheck?.ok && (
                <button
                  type="button"
                  disabled={tokenAnimating}
                  onClick={() =>
                    sendAction(SOCKET_EVENTS.BUILDING_SELL, {
                      tileId: tile.id,
                      liquidateAll: true,
                    })
                  }
                  className="cr-btn-red w-full py-2 text-xs"
                >
                  Liquidate All Group Buildings
                </button>
              )}

              {!prop?.isMortgaged ? (
                <button
                  type="button"
                  disabled={tokenAnimating || groupHasBuildings}
                  onClick={() => sendAction(SOCKET_EVENTS.PROPERTY_MORTGAGE, { tileId: tile.id })}
                  title={
                    groupHasBuildings
                      ? 'Sell all buildings in this colour group before mortgaging'
                      : 'Mortgage property'
                  }
                  className="cr-btn-blue w-full py-2 text-xs"
                >
                  Mortgage +${tile.mortgageValue}
                </button>
              ) : (
                <div className="space-y-1.5">
                  <button
                    type="button"
                    disabled={tokenAnimating || !isMyTurn || myCash < unmortgageCost}
                    onClick={() => sendAction(SOCKET_EVENTS.PROPERTY_UNMORTGAGE, { tileId: tile.id })}
                    title={!isMyTurn ? 'Only on your turn' : 'Unmortgage property (+10%)'}
                    className="cr-btn-green w-full py-2 text-xs"
                  >
                    Unmortgage -${unmortgageCost}
                  </button>
                  {isMyTurn && !waitingForRoll && !inMiscReaction && interestFreeCard && (
                    <button
                      type="button"
                      disabled={tokenAnimating || myCash < (tile.mortgageValue || 0)}
                      onClick={() =>
                        sendAction(SOCKET_EVENTS.MISC_USE_CARD, {
                          cardId: interestFreeCard.id,
                          targetTileId: tile.id,
                        })
                      }
                      className="cr-btn-gold flex w-full items-center justify-center gap-1 py-2 text-xs"
                    >
                      <Percent className="h-3.5 w-3.5" />
                      <span>Use 0% Unmortgage (-${tile.mortgageValue})</span>
                    </button>
                  )}
                </div>
              )}

              {tile.type === TILE_TYPES.SITE &&
                isMyTurn &&
                !waitingForRoll &&
                !inMiscReaction &&
                freeHouseCard &&
                freeBuildCheck?.ok && (
                  <button
                    type="button"
                    disabled={tokenAnimating}
                    onClick={() =>
                      sendAction(SOCKET_EVENTS.MISC_USE_CARD, {
                        cardId: freeHouseCard.id,
                        targetTileId: tile.id,
                      })
                    }
                    className="cr-btn-gold flex w-full items-center justify-center gap-1 py-2 text-xs"
                  >
                    <Home className="h-3.5 w-3.5" />
                    <span>
                      Use Free House Card ({freeBuildCheck.isHotelUpgrade ? 'Hotel' : 'House'} $0)
                    </span>
                  </button>
                )}
            </div>
          )}

          {isMine && !canManage && (
            <div className="cr-well py-2 text-center text-[11px] font-black text-[#FFE259] uppercase">
              {waitingForRoll
                ? 'Roll dice first before managing properties.'
                : 'View Only — Manage houses & mortgage on your turn.'}
            </div>
          )}

          {isBuyTarget && (
            <div className="flex gap-2">
              <button
                type="button"
                disabled={tokenAnimating}
                onClick={async () => {
                  await sendAction(SOCKET_EVENTS.PROPERTY_BUY);
                  setInspectedTileId(null);
                }}
                className="cr-btn-green flex-1 py-2 text-xs"
              >
                Buy ${tile.price}
              </button>
              <button
                type="button"
                disabled={tokenAnimating || !canStartBid}
                onClick={async () => {
                  await sendAction(SOCKET_EVENTS.PROPERTY_DECLINE);
                  setInspectedTileId(null);
                }}
                title={
                  canStartBid
                    ? 'Start auction bid'
                    : `Requires at least 1 opponent with cash above $${tile.price}`
                }
                className="cr-btn-purple flex-1 py-2 text-xs"
              >
                Bid
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
