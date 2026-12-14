import { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, X } from 'lucide-react';
import {
  BOARD_TILES,
  GAME_PHASES,
  SOCKET_EVENTS,
  TILE_TYPES,
  getGroupTileIds,
  getHousesPerHotel,
  getTileById,
} from '@monopoly/shared';
import { useGameStore } from '../../store/useGameStore.js';
import {
  MiscDeedCard,
  PropertyDeedCard,
  SegmentedSwitch,
} from '../cards/PropertyDeedCard.jsx';
import { ExtendTimeButton } from '../hud/ExtendTimeButton.jsx';

export function DebtModal({ open, onClose, currentUserId }) {
  const { gameState, actionPending, sendAction } = useGameStore();
  const [activeTab, setActiveTab] = useState('sell');
  const [sellIds, setSellIds] = useState([]);
  const [mortgageIds, setMortgageIds] = useState([]);
  const [cashOffer, setCashOffer] = useState(0);
  const [offerPropIds, setOfferPropIds] = useState([]);
  const [offerJailCount, setOfferJailCount] = useState(0);
  const [offerMiscIds, setOfferMiscIds] = useState([]);

  const debt = gameState?.pendingDebt;
  const isBankDebt = debt?.creditorId === 'BANK';

  useEffect(() => {
    setActiveTab('sell');
    setSellIds([]);
    setMortgageIds([]);
    setCashOffer(0);
    setOfferPropIds([]);
    setOfferJailCount(0);
    setOfferMiscIds([]);
  }, [open, debt?.amount, debt?.creditorId]);

  const myOwnedTiles = useMemo(() => {
    if (!gameState || !debt) return [];
    return BOARD_TILES.filter((t) => gameState.properties?.[t.id]?.ownerId === debt.debtorId);
  }, [gameState, debt]);

  if (!gameState || gameState.phase !== GAME_PHASES.DEBT_RESOLUTION || !debt) {
    return null;
  }

  const isDebtor = debt.debtorId === currentUserId;
  const isCreditor = debt.creditorId === currentUserId;
  const settlementOffer = debt.settlementOffer;

  const shouldShow = (open && isDebtor) || (isCreditor && settlementOffer);
  if (!shouldShow) return null;

  const debtor = gameState.players?.[debt.debtorId];
  const creditorName = isBankDebt ? 'Bank' : gameState.players?.[debt.creditorId]?.name;
  const housesPerHotel = getHousesPerHotel(gameState.mode);
  const currentCash = Math.max(0, debtor?.cash || 0);
  const debtorJailCards = debtor?.getOutOfJailCards || 0;
  const debtorMiscCards = debtor?.miscCards || [];

  const sellSet = new Set(sellIds);
  const mortgageSet = new Set(mortgageIds);

  // Sort properties with unmortgaged first and mortgaged at the bottom for Sell/Mortgage tab
  const sortedForLiquidation = [...myOwnedTiles].sort((a, b) => {
    const aMort = Boolean(gameState.properties?.[a.id]?.isMortgaged);
    const bMort = Boolean(gameState.properties?.[b.id]?.isMortgaged);
    if (aMort !== bMort) return aMort ? 1 : -1;
    return a.id - b.id;
  });

  // Live check for whether a colour group's buildings will all be cleared by sellSet
  const groupHasUnsoldBuildings = (colourGroup) => {
    if (!colourGroup) return false;
    const ids = getGroupTileIds(colourGroup);
    return ids.some((id) => {
      const p = gameState.properties?.[id];
      const hasBld = Boolean(p && (p.hasHotel || (p.houses || 0) > 0));
      return hasBld && !sellSet.has(id);
    });
  };

  let selectedProceeds = 0;
  for (const tid of sellIds) {
    const t = getTileById(tid);
    const p = gameState.properties?.[tid];
    if (!t || !p) continue;
    const units = p.hasHotel ? housesPerHotel + 1 : p.houses || 0;
    selectedProceeds += Math.floor((units * (t.houseCost || 0)) / 2);
  }
  for (const tid of mortgageIds) {
    const t = getTileById(tid);
    const p = gameState.properties?.[tid];
    if (!t || !p || p.isMortgaged) continue;
    selectedProceeds += t.mortgageValue || 0;
  }

  const totalAfterLiquidation = currentCash + selectedProceeds;
  const isDebtCovered = totalAfterLiquidation >= debt.amount;
  const shortfall = Math.max(0, debt.amount - totalAfterLiquidation);
  const surplus = Math.max(0, totalAfterLiquidation - debt.amount);

  const toggleLiquidationCard = (tile) => {
    const prop = gameState.properties?.[tile.id];
    if (!prop || prop.isMortgaged) return;
    const hasBuildings = prop.hasHotel || (prop.houses || 0) > 0;

    if (hasBuildings) {
      if (sellSet.has(tile.id)) {
        setSellIds((prev) => prev.filter((id) => id !== tile.id));
        setMortgageIds((prev) => prev.filter((id) => id !== tile.id));
      } else {
        setSellIds((prev) => [...prev, tile.id]);
      }
      return;
    }

    if (tile.type === TILE_TYPES.SITE && groupHasUnsoldBuildings(tile.colourGroup)) {
      return;
    }
    setMortgageIds((prev) =>
      prev.includes(tile.id) ? prev.filter((id) => id !== tile.id) : [...prev, tile.id]
    );
  };

  const toggleAlsoMortgage = (tile) => {
    if (!sellSet.has(tile.id)) return;
    if (mortgageSet.has(tile.id)) {
      setMortgageIds((prev) => prev.filter((id) => id !== tile.id));
    } else if (tile.type !== TILE_TYPES.SITE || !groupHasUnsoldBuildings(tile.colourGroup)) {
      setMortgageIds((prev) => [...prev, tile.id]);
    }
  };

  const handleCancel = () => {
    setSellIds([]);
    setMortgageIds([]);
    setCashOffer(0);
    setOfferPropIds([]);
    setOfferJailCount(0);
    setOfferMiscIds([]);
    onClose?.();
  };

  const handleConfirmSellMortgage = async () => {
    if (sellIds.length === 0 && mortgageIds.length === 0) return;
    try {
      const res = await sendAction(SOCKET_EVENTS.DEBT_LIQUIDATE_ASSETS, {
        sellBuildingTileIds: sellIds,
        mortgageTileIds: mortgageIds,
      });
      if (!res) return;
      setSellIds([]);
      setMortgageIds([]);
      if (res.gameState?.phase !== GAME_PHASES.DEBT_RESOLUTION) {
        onClose?.();
      }
    } catch {
      // toast handled by store
    }
  };

  const handleConfirmOffer = async () => {
    const cleanCash = Math.min(currentCash, Math.max(0, Math.floor(Number(cashOffer) || 0)));
    if (
      cleanCash === 0 &&
      offerPropIds.length === 0 &&
      offerJailCount === 0 &&
      offerMiscIds.length === 0
    ) {
      return;
    }
    try {
      const res = await sendAction(SOCKET_EVENTS.DEBT_SETTLE_OFFER, {
        cashAmount: cleanCash,
        propertyIds: offerPropIds,
        jailCardCount: offerJailCount,
        miscCardIds: offerMiscIds,
      });
      if (!res) return;
      onClose?.();
    } catch {
      // toast handled by store
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#050D21]/82 p-3 sm:p-4">
      <div className="cr-panel-lg flex max-h-[90dvh] w-full max-w-2xl flex-col overflow-hidden">
        {/* Sticky Header */}
        <div className="flex shrink-0 items-center justify-between border-b-[3px] border-[#07132B] px-4 py-3">
          <div className="flex items-center gap-2 text-[#FF7070]">
            <AlertTriangle className="h-5 w-5" />
            <div>
              <h3 className="font-game cr-stroke-sm text-base text-white uppercase">
                Debt Resolution
              </h3>
              <p className="text-[11px] font-extrabold text-[#DBEAFE]">
                Owed ${debt.amount.toLocaleString()} → {creditorName} ({debt.reason})
              </p>
            </div>
          </div>
          {isDebtor && (
            <button
              type="button"
              onClick={handleCancel}
              className="cr-btn-red cr-btn-round flex h-8 w-8 items-center justify-center"
              aria-label="Close Debt Resolution"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        {/* Creditor Incoming Settlement Review */}
        {isCreditor && settlementOffer && (
          <div className="flex flex-1 flex-col overflow-y-auto p-4 text-xs">
            <p className="font-extrabold text-[#DBEAFE]">
              {debtor?.name} offered to settle ${debt.amount.toLocaleString()} debt with:
            </p>
            <div className="cr-well mt-2.5 flex items-center justify-between px-3 py-2 font-bold text-[#DBEAFE]">
              <span>Cash Offered</span>
              <span className="font-game text-base text-[#FFE259]">
                ${(settlementOffer.cashAmount || 0).toLocaleString()}
              </span>
            </div>

            {(settlementOffer.propertyIds?.length > 0 ||
              (settlementOffer.jailCardCount || 0) > 0 ||
              (settlementOffer.miscCards?.length || 0) > 0) && (
              <div className="mt-3 grid grid-cols-3 gap-2">
                {(settlementOffer.propertyIds || []).map((id) => {
                  const t = getTileById(id);
                  if (!t) return null;
                  return (
                    <PropertyDeedCard
                      key={id}
                      tile={t}
                      propState={gameState.properties?.[id]}
                      currentUserId={currentUserId}
                    />
                  );
                })}
                {Array.from({ length: settlementOffer.jailCardCount || 0 }).map((_, idx) => (
                  <MiscDeedCard key={`cred_misc_${idx}`} />
                ))}
                {(settlementOffer.miscCards || []).map((mc) => (
                  <MiscDeedCard key={mc.id} cardType={mc.type} />
                ))}
              </div>
            )}

            <div className="mt-4 flex gap-2.5 pt-2">
              <button
                type="button"
                disabled={actionPending}
                onClick={() => sendAction(SOCKET_EVENTS.DEBT_SETTLE_RESPOND, { accept: false })}
                className="cr-btn-red flex-1 py-2.5 text-xs"
              >
                Decline
              </button>
              <button
                type="button"
                disabled={actionPending}
                onClick={() => sendAction(SOCKET_EVENTS.DEBT_SETTLE_RESPOND, { accept: true })}
                className="cr-btn-green flex-1 py-2.5 text-xs"
              >
                Accept Settlement
              </button>
            </div>
          </div>
        )}

        {/* Debtor Resolution Flow */}
        {isDebtor && (
          <>
            <div className="flex-1 space-y-3 overflow-y-auto p-4 text-xs">
              {!isBankDebt && (
                <SegmentedSwitch
                  value={activeTab}
                  onChange={setActiveTab}
                  options={[
                    { value: 'sell', label: 'Sell / Mortgage Properties' },
                    { value: 'offer', label: 'Make Offering' },
                  ]}
                />
              )}

              {activeTab === 'sell' || isBankDebt ? (
                <>
                  {/* Coverage Status Banner */}
                  <div
                    className={`flex items-center justify-between gap-2 rounded-2xl border-2 px-3.5 py-2.5 ${
                      isDebtCovered
                        ? 'border-[#86EFAC] bg-[#14532D]/85 text-[#DCFCE7]'
                        : 'border-[#FCA5A5] bg-[#450A0A]/85 text-[#FEE2E2]'
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      {isDebtCovered ? (
                        <CheckCircle2 className="h-5 w-5 shrink-0 text-[#4ADE80]" />
                      ) : (
                        <AlertTriangle className="h-5 w-5 shrink-0 text-[#FF7070]" />
                      )}
                      <div>
                        <div className="font-game text-xs uppercase">
                          {isDebtCovered
                            ? `Debt Covered! (+$${surplus.toLocaleString()} left over)`
                            : `Not Enough Yet — Still need $${shortfall.toLocaleString()}`}
                        </div>
                        <div className="text-[10px] font-extrabold opacity-90">
                          Cash ${currentCash.toLocaleString()} + Selected $
                          {selectedProceeds.toLocaleString()} = $
                          {totalAfterLiquidation.toLocaleString()} / $
                          {debt.amount.toLocaleString()} owed
                        </div>
                      </div>
                    </div>
                  </div>

                  {sortedForLiquidation.length === 0 ? (
                    <div className="cr-panel p-5 text-center text-xs font-extrabold text-[#93C5FD]">
                      You own no properties to sell or mortgage. Declare Bankrupt / Surrender from
                      the action bar if you cannot cover the debt.
                    </div>
                  ) : (
                    <div className="grid grid-cols-3 gap-2">
                      {sortedForLiquidation.map((tile) => {
                        const prop = gameState.properties?.[tile.id];
                        const isMortgaged = Boolean(prop?.isMortgaged);
                        const hasBuildings = Boolean(prop?.hasHotel || (prop?.houses || 0) > 0);
                        const units = prop?.hasHotel ? housesPerHotel + 1 : prop?.houses || 0;
                        const buildingRefund = Math.floor((units * (tile.houseCost || 0)) / 2);

                        const blockedByGroup =
                          !hasBuildings &&
                          !isMortgaged &&
                          tile.type === TILE_TYPES.SITE &&
                          groupHasUnsoldBuildings(tile.colourGroup);

                        const isSelected = sellSet.has(tile.id) || mortgageSet.has(tile.id);

                        let footerSlot = null;
                        if (isMortgaged) {
                          footerSlot = (
                            <div className="text-center text-[8px] font-black text-[#475569] uppercase">
                              Already Mortgaged
                            </div>
                          );
                        } else if (hasBuildings) {
                          const canAlsoMtg =
                            sellSet.has(tile.id) &&
                            (tile.type !== TILE_TYPES.SITE ||
                              !groupHasUnsoldBuildings(tile.colourGroup));
                          footerSlot = (
                            <div className="space-y-1">
                              <div className="text-center text-[8px] font-black text-[#0F2A5C] uppercase">
                                {sellSet.has(tile.id)
                                  ? `Sell +$${buildingRefund}`
                                  : `Tap: Sell +$${buildingRefund}`}
                              </div>
                              {sellSet.has(tile.id) && (
                                <button
                                  type="button"
                                  disabled={!canAlsoMtg && !mortgageSet.has(tile.id)}
                                  onClick={() => toggleAlsoMortgage(tile)}
                                  className={`w-full rounded px-1 py-0.5 text-[8px] font-black uppercase ${
                                    mortgageSet.has(tile.id)
                                      ? 'bg-[#DC2626] text-white'
                                      : canAlsoMtg
                                        ? 'bg-[#1E3A8A] text-white'
                                        : 'cursor-not-allowed bg-[#CBD5E1] text-[#64748B]'
                                  }`}
                                >
                                  {mortgageSet.has(tile.id)
                                    ? `+Mtg $${tile.mortgageValue} ✓`
                                    : canAlsoMtg
                                      ? `+Mtg $${tile.mortgageValue}`
                                      : 'Sell group first'}
                                </button>
                              )}
                            </div>
                          );
                        } else if (blockedByGroup) {
                          footerSlot = (
                            <div className="text-center text-[8px] font-black text-[#B45309] uppercase">
                              Sell Group Buildings First
                            </div>
                          );
                        } else {
                          footerSlot = (
                            <div className="text-center text-[8px] font-black text-[#0F2A5C] uppercase">
                              {mortgageSet.has(tile.id)
                                ? `Mortgage +$${tile.mortgageValue} ✓`
                                : `Tap: Mortgage +$${tile.mortgageValue}`}
                            </div>
                          );
                        }

                        return (
                          <PropertyDeedCard
                            key={tile.id}
                            tile={tile}
                            propState={prop}
                            currentUserId={currentUserId}
                            selectable={!isMortgaged && !blockedByGroup}
                            selected={isSelected}
                            disabled={isMortgaged || blockedByGroup}
                            dimmed={isMortgaged}
                            onSelect={() => toggleLiquidationCard(tile)}
                            footerSlot={footerSlot}
                          />
                        );
                      })}
                    </div>
                  )}
                </>
              ) : (
                <>
                  {debt.settlementOffer && (
                    <div className="cr-well border-[#FFC82C] px-3 py-2 text-center text-[11px] font-black text-[#FFE259]">
                      Waiting for {creditorName} to respond to your previous offer...
                    </div>
                  )}

                  {/* Cash + Offering Summary */}
                  <div className="cr-well flex flex-wrap items-center justify-between gap-2 p-3">
                    <div>
                      <div className="font-game text-xs text-[#FFE259] uppercase">
                        Offer Cash + Assets to {creditorName}
                      </div>
                      <div className="text-[10px] font-bold text-[#93C5FD]">
                        Available Cash: ${currentCash.toLocaleString()} • Selected:{' '}
                        {offerPropIds.length} Property, {offerJailCount + offerMiscIds.length} Misc
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <input
                        type="number"
                        min={0}
                        max={currentCash}
                        value={cashOffer}
                        onChange={(e) => setCashOffer(e.target.value)}
                        placeholder="Cash $"
                        className="cr-input w-28 px-2.5 py-1.5 text-xs font-extrabold"
                      />
                      <button
                        type="button"
                        onClick={() => setCashOffer(currentCash)}
                        className="cr-btn-blue px-2.5 py-1.5 text-[10px]"
                      >
                        Max
                      </button>
                    </div>
                  </div>

                  {myOwnedTiles.length === 0 &&
                  debtorJailCards === 0 &&
                  debtorMiscCards.length === 0 ? (
                    <div className="cr-panel p-5 text-center text-xs font-extrabold text-[#93C5FD]">
                      You have no properties or Misc cards to offer. You can still offer cash.
                    </div>
                  ) : (
                    <div className="grid grid-cols-3 gap-2">
                      {myOwnedTiles.map((tile) => {
                        const prop = gameState.properties?.[tile.id];
                        const isSelected = offerPropIds.includes(tile.id);
                        return (
                          <PropertyDeedCard
                            key={tile.id}
                            tile={tile}
                            propState={prop}
                            currentUserId={currentUserId}
                            selectable
                            selected={isSelected}
                            onSelect={() =>
                              setOfferPropIds((prev) =>
                                prev.includes(tile.id)
                                  ? prev.filter((id) => id !== tile.id)
                                  : [...prev, tile.id]
                              )
                            }
                          />
                        );
                      })}
                      {Array.from({ length: debtorJailCards }).map((_, idx) => {
                        const selected = idx < offerJailCount;
                        return (
                          <MiscDeedCard
                            key={`offer_debt_misc_${idx}`}
                            selectable
                            selected={selected}
                            onSelect={() => setOfferJailCount(selected ? idx : idx + 1)}
                          />
                        );
                      })}
                      {debtorMiscCards.map((mc) => {
                        const selected = offerMiscIds.includes(mc.id);
                        return (
                          <MiscDeedCard
                            key={mc.id}
                            cardType={mc.type}
                            selectable
                            selected={selected}
                            onSelect={() =>
                              setOfferMiscIds((prev) =>
                                prev.includes(mc.id)
                                  ? prev.filter((id) => id !== mc.id)
                                  : [...prev, mc.id]
                              )
                            }
                          />
                        );
                      })}
                    </div>
                  )}
                </>
              )}
            </div>

            {/* Sticky Bottom Cancel, Circular +Time & Confirm Buttons */}
            <div className="flex shrink-0 items-center gap-2 border-t-[3px] border-[#07132B] bg-[#0B1E44] px-4 py-3">
              <button
                type="button"
                disabled={actionPending}
                onClick={handleCancel}
                className="cr-btn-red flex-1 py-2.5 text-xs"
              >
                Cancel
              </button>
              <ExtendTimeButton currentUserId={currentUserId} compact />
              {activeTab === 'sell' || isBankDebt ? (
                <button
                  type="button"
                  disabled={actionPending || (sellIds.length === 0 && mortgageIds.length === 0)}
                  onClick={handleConfirmSellMortgage}
                  className="cr-btn-green flex-1 py-2.5 text-xs"
                >
                  Confirm (+${selectedProceeds.toLocaleString()})
                </button>
              ) : (
                <button
                  type="button"
                  disabled={
                    actionPending ||
                    ((Math.min(currentCash, Math.max(0, Math.floor(Number(cashOffer) || 0))) === 0) &&
                      offerPropIds.length === 0 &&
                      offerJailCount === 0 &&
                      offerMiscIds.length === 0)
                  }
                  onClick={handleConfirmOffer}
                  className="cr-btn-green flex-1 py-2.5 text-xs"
                >
                  Confirm Offer
                </button>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
