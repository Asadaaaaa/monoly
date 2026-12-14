import { X } from 'lucide-react';
import {
  BOARD_TILES,
  COLOUR_GROUPS,
  GAME_PHASES,
  MISC_CARD_DEFS,
  MISC_CARD_TYPES,
  SOCKET_EVENTS,
  TILE_TYPES,
  calculateRent,
  canBuyBuilding,
  canTradeProperty,
  getHousesPerHotel,
  getTileById,
} from '@monopoly/shared';
import { useGameStore } from '../../store/useGameStore.js';

export function MiscCardActionModal({ card, currentUserId, onClose }) {
  const { gameState, actionPending, sendAction } = useGameStore();
  if (!card || !gameState) return null;

  const def = MISC_CARD_DEFS[card.type];
  if (!def) return null;

  const myPlayer = gameState.players?.[currentUserId];
  const myCash = myPlayer?.cash || 0;
  const myPos = myPlayer?.position ?? 0;
  const housesPerHotel = getHousesPerHotel(gameState.mode);
  const inBuyOffer =
    gameState.phase === GAME_PHASES.ACTION_REQUIRED &&
    gameState.pendingAction?.type === 'BUY_OR_AUCTION';
  const canForceAuction = gameState.phase === GAME_PHASES.TURN_END;

  const execute = async (payload = {}) => {
    try {
      await sendAction(SOCKET_EVENTS.MISC_USE_CARD, {
        cardId: card.id,
        ...payload,
      });
      onClose?.();
    } catch {
      // toast handled by store
    }
  };

  let targets = [];
  let emptyText = 'No valid targets available right now.';

  if (card.type === MISC_CARD_TYPES.TELEPORT_PASS) {
    targets = BOARD_TILES.filter((t) => t.id !== myPos && t.id !== 30).map((t) => {
      const prop = gameState.properties?.[t.id];
      const owner = prop?.ownerId ? gameState.players?.[prop.ownerId] : null;
      const rent = prop?.ownerId && prop.ownerId !== currentUserId ? calculateRent(gameState, t.id, 7) : 0;
      return {
        tile: t,
        subtitle:
          t.id === 0
            ? `Collect ${myPlayer?.activeEffects?.doubleGo ? '$400 (2× GO)' : '$200'}`
            : owner
              ? `Owner: ${owner.userId === currentUserId ? 'YOU' : owner.name}${rent > 0 ? ` • Rent $${rent}` : prop?.isMortgaged ? ' • Mortgaged' : ''}`
              : t.price
                ? `Bank • Price $${t.price}`
                : t.taxAmount
                  ? `Pay Tax $${t.taxAmount}`
                  : t.type.replace('_', ' '),
        disabled: false,
      };
    });
  } else if (card.type === MISC_CARD_TYPES.FREE_HOUSE) {
    targets = BOARD_TILES.filter((t) => t.type === TILE_TYPES.SITE)
      .map((t) => {
        const check = canBuyBuilding(gameState, currentUserId, t.id, { ignoreCash: true });
        if (!check.ok) return null;
        const prop = gameState.properties?.[t.id];
        return {
          tile: t,
          subtitle: check.isHotelUpgrade
            ? `Upgrade to Hotel (${housesPerHotel} Houses -> Hotel) • Save $${t.houseCost}`
            : `Build House #${(prop?.houses || 0) + 1} • Save $${t.houseCost}`,
          disabled: false,
        };
      })
      .filter(Boolean);
    emptyText = 'No eligible complete colour-set site without mortgaged properties.';
  } else if (card.type === MISC_CARD_TYPES.INTEREST_FREE_UNMORTGAGE) {
    targets = BOARD_TILES.filter((t) => {
      const prop = gameState.properties?.[t.id];
      return prop?.ownerId === currentUserId && prop.isMortgaged;
    }).map((t) => ({
      tile: t,
      subtitle: `Pay $${t.mortgageValue} principal (save $${Math.ceil((t.mortgageValue || 0) * 0.1)} interest)`,
      disabled: myCash < (t.mortgageValue || 0),
    }));
    emptyText = 'You have no mortgaged properties right now.';
  } else if (card.type === MISC_CARD_TYPES.RENT_SURGE) {
    targets = BOARD_TILES.filter((t) => {
      const prop = gameState.properties?.[t.id];
      return (
        prop?.ownerId === currentUserId &&
        !prop.isMortgaged &&
        prop.frozenByUserId == null &&
        prop.rentSurgeOwnerId !== currentUserId
      );
    }).map((t) => {
      const baseRent = calculateRent(gameState, t.id, 7);
      return {
        tile: t,
        subtitle:
          t.type === TILE_TYPES.UTILITY
            ? 'Rent doubled to 8× / 20× Dice for 1 round'
            : `Rent $${baseRent} -> $${baseRent * 2} for 1 round`,
        disabled: false,
      };
    });
    emptyText = 'No unmortgaged unfrozen owned properties available.';
  } else if (card.type === MISC_CARD_TYPES.PROPERTY_FREEZE) {
    targets = BOARD_TILES.filter((t) => {
      const prop = gameState.properties?.[t.id];
      const owner = prop?.ownerId ? gameState.players?.[prop.ownerId] : null;
      return (
        prop?.ownerId != null &&
        prop.ownerId !== currentUserId &&
        owner &&
        !owner.bankrupt &&
        !prop.isMortgaged &&
        prop.frozenByUserId == null
      );
    }).map((t) => {
      const prop = gameState.properties[t.id];
      const owner = gameState.players[prop.ownerId];
      const curRent = calculateRent(gameState, t.id, 7);
      return {
        tile: t,
        subtitle: `${owner.name} • Freeze $${curRent} rent & building for 1 round`,
        disabled: false,
      };
    });
    emptyText = 'No active rival properties available to freeze.';
  } else if (card.type === MISC_CARD_TYPES.HOSTILE_OFFER && canForceAuction) {
    targets = BOARD_TILES.filter((t) => {
      const prop = gameState.properties?.[t.id];
      const owner = prop?.ownerId ? gameState.players?.[prop.ownerId] : null;
      return (
        prop?.ownerId != null &&
        prop.ownerId !== currentUserId &&
        owner &&
        !owner.bankrupt &&
        !prop.isMortgaged &&
        canTradeProperty(gameState, prop.ownerId, t.id)
      );
    }).map((t) => {
      const prop = gameState.properties[t.id];
      const owner = gameState.players[prop.ownerId];
      return {
        tile: t,
        subtitle: `${owner.name} • Force mandatory auction (Price $${t.price})`,
        disabled: false,
      };
    });
    emptyText = 'No unimproved unmortgaged rival properties available to auction.';
  }

  const offerTile = inBuyOffer ? getTileById(gameState.pendingAction.tileId) : null;
  const discountedPrice = offerTile ? Math.floor((offerTile.price || 0) * 0.75) : 0;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#050D21]/80 p-4"
      onClick={onClose}
    >
      <div
        className="cr-panel-lg flex max-h-[82dvh] w-full max-w-md flex-col overflow-hidden p-4 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex shrink-0 items-center justify-between border-b-2 border-[#07132B] pb-2.5">
          <div>
            <div className="text-[10px] font-black text-[#FFE259] uppercase">Use Misc Card</div>
            <h3 className="font-game cr-stroke-sm text-lg text-white uppercase">{def.name}</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="cr-btn-red cr-btn-round flex h-8 w-8 items-center justify-center"
            aria-label="Close"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="mt-2 shrink-0 text-[11px] font-bold text-[#DBEAFE]">{def.description}</p>

        <div className="mt-3 flex-1 space-y-2 overflow-y-auto pr-1">
          {card.type === MISC_CARD_TYPES.REVERSE_STEP ? (
            <div className="space-y-2">
              {[1, 2, 3].map((s) => {
                const dest = getTileById(((myPos - s) % 40 + 40) % 40);
                return (
                  <button
                    key={s}
                    type="button"
                    disabled={actionPending}
                    onClick={() => execute({ steps: s })}
                    className="cr-well flex w-full items-center justify-between p-3 text-left transition hover:border-[#FFE259]"
                  >
                    <div>
                      <div className="font-game text-sm text-[#FFE259]">Move Back {s} Space{s > 1 ? 's' : ''}</div>
                      <div className="text-xs font-extrabold text-white">
                        Tile #{dest.id}: {dest.name}
                      </div>
                    </div>
                    <span className="cr-btn-green px-3 py-1 text-[10px]">Go</span>
                  </button>
                );
              })}
            </div>
          ) : card.type === MISC_CARD_TYPES.HOSTILE_OFFER && inBuyOffer && offerTile ? (
            <div className="space-y-2">
              <button
                type="button"
                disabled={actionPending || myCash < discountedPrice}
                onClick={() => execute({ mode: 'DISCOUNT_BUY' })}
                className="cr-btn-gold w-full py-3 text-xs"
              >
                Buy {offerTile.name} for 25% Off (${discountedPrice})
              </button>
              <div className="text-center text-[11px] font-bold text-[#93C5FD]">
                Complete or skip this property purchase to force a rival deed into auction instead.
              </div>
            </div>
          ) : targets.length === 0 ? (
            <div className="cr-well p-4 text-center text-xs font-extrabold text-[#93C5FD]">
              {emptyText}
            </div>
          ) : (
            targets.map(({ tile, subtitle, disabled }) => {
              const dotHex =
                (tile.colourGroup && COLOUR_GROUPS[tile.colourGroup]?.hex) ||
                (tile.type === TILE_TYPES.STATION
                  ? '#1E3A8A'
                  : tile.type === TILE_TYPES.UTILITY
                    ? '#0F766E'
                    : '#38568C');
              return (
                <button
                  key={tile.id}
                  type="button"
                  disabled={actionPending || disabled}
                  onClick={() => execute({ targetTileId: tile.id })}
                  className="cr-well flex w-full items-center justify-between gap-2 px-3 py-2.5 text-left transition hover:border-[#FFE259] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span
                      className="h-3.5 w-3.5 shrink-0 rounded-full border border-[#07132B]"
                      style={{ backgroundColor: dotHex }}
                    />
                    <div className="min-w-0">
                      <div className="truncate text-xs font-black text-white uppercase">
                        #{tile.id} {tile.name}
                      </div>
                      <div className="truncate text-[10px] font-bold text-[#93C5FD]">
                        {subtitle}
                      </div>
                    </div>
                  </div>
                  <span className="cr-btn-green shrink-0 px-2.5 py-1 text-[10px]">Select</span>
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
