import { useEffect, useMemo, useRef, useState } from 'react';
import {
  BOARD_TILES,
  GAME_PHASES,
  MISC_CARD_DEFS,
  MISC_CARD_TYPES,
  MISC_HAND_LIMIT,
  SOCKET_EVENTS,
  TILE_TYPES,
  canTradeProperty,
  getHousesPerHotel,
  getTileById,
  getTotalMiscCardCount,
} from '@monopoly/shared';
import {
  Building2,
  ArrowLeftRight,
  Landmark,
  Check,
  X,
  ChevronDown,
} from 'lucide-react';
import { useGameStore } from '../../store/useGameStore.js';
import {
  MiscDeedCard,
  PropertyDeedCard,
  SegmentedSwitch,
} from '../cards/PropertyDeedCard.jsx';

function PlayerSelectDropdown({ value, options, onChange }) {
  const [open, setOpen] = useState(false);
  const boxRef = useRef(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e) => {
      if (boxRef.current && !boxRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('touchstart', onPointerDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('touchstart', onPointerDown);
    };
  }, [open]);

  const current = options.find((opt) => String(opt.value) === String(value)) || options[0];

  return (
    <div ref={boxRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="cr-input flex w-full items-center justify-between gap-2 px-3 py-2 text-xs font-extrabold"
      >
        <span className="flex min-w-0 items-center gap-2">
          {current?.color && (
            <span
              className="h-3 w-3 shrink-0 rounded-full border border-[#07132B]"
              style={{ backgroundColor: current.color }}
            />
          )}
          <span className="truncate text-white">{current?.label || 'Select Player'}</span>
        </span>
        <span className="flex shrink-0 items-center gap-1.5">
          {current?.sublabel && (
            <span className="text-[11px] font-black text-[#FFE259]">{current.sublabel}</span>
          )}
          <ChevronDown
            className={`h-4 w-4 text-[#93C5FD] transition-transform ${open ? 'rotate-180' : ''}`}
          />
        </span>
      </button>

      {open && (
        <div className="cr-panel absolute inset-x-0 z-30 mt-1.5 max-h-56 space-y-1 overflow-y-auto p-1.5 shadow-2xl">
          {options.map((opt) => {
            const active = String(opt.value) === String(value);
            return (
              <button
                key={opt.value}
                type="button"
                onClick={() => {
                  onChange(String(opt.value));
                  setOpen(false);
                }}
                className={`flex w-full items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-left text-xs font-extrabold transition ${
                  active
                    ? 'bg-[#2B72D6] text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.3)]'
                    : 'text-[#DBEAFE] hover:bg-[#17346B]'
                }`}
              >
                <span className="flex min-w-0 items-center gap-2">
                  {opt.color && (
                    <span
                      className="h-3 w-3 shrink-0 rounded-full border border-[#07132B]"
                      style={{ backgroundColor: opt.color }}
                    />
                  )}
                  <span className="truncate">{opt.label}</span>
                </span>
                <span className="flex shrink-0 items-center gap-1.5">
                  {opt.sublabel && (
                    <span className="text-[11px] font-black text-[#FFE259]">{opt.sublabel}</span>
                  )}
                  {active && <Check className="h-3.5 w-3.5 text-[#FFE259]" />}
                </span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

function getMiscUseAvailability(gameState, player, cardType) {
  if (!gameState || !player || gameState.paused?.isPaused) {
    return { canUse: false, label: 'Paused' };
  }
  if (gameState.currentTurnUserId !== player.userId) {
    return { canUse: false, label: 'Your Turn' };
  }
  const phase = gameState.phase;
  if (
    [
      GAME_PHASES.MOVING,
      GAME_PHASES.AUCTION,
      GAME_PHASES.DEBT_RESOLUTION,
      GAME_PHASES.GAME_OVER,
    ].includes(phase)
  ) {
    return { canUse: false, label: 'Locked' };
  }
  const pending = gameState.pendingAction;
  const inReaction = phase === GAME_PHASES.ACTION_REQUIRED && pending?.type === 'MISC_REACTION';
  const inBuyOffer = phase === GAME_PHASES.ACTION_REQUIRED && pending?.type === 'BUY_OR_AUCTION';
  const ctx = gameState.lastRollContext;

  switch (cardType) {
    case MISC_CARD_TYPES.GET_OUT_OF_JAIL_FREE:
      return {
        canUse: Boolean(player.inJail && phase === GAME_PHASES.WAITING_ROLL),
        label: player.inJail ? 'Use Now' : 'In Jail Only',
      };
    case MISC_CARD_TYPES.RENT_SHIELD:
      if (player.activeEffects?.rentShield) return { canUse: false, label: 'Armed' };
      return {
        canUse: (inReaction && pending.kind === 'RENT') || !inReaction,
        label: inReaction ? 'Block Rent' : 'Arm Shield',
      };
    case MISC_CARD_TYPES.TAX_EXEMPTION:
      if (player.activeEffects?.taxExemption) return { canUse: false, label: 'Armed' };
      return {
        canUse:
          (inReaction && (pending.kind === 'TAX' || pending.kind === 'REPAIRS')) || !inReaction,
        label: inReaction ? 'Skip Fee' : 'Arm Exempt',
      };
    case MISC_CARD_TYPES.DICE_REROLL:
      return {
        canUse: Boolean(
          ctx?.userId === player.userId &&
            !ctx.rerolled &&
            [GAME_PHASES.ACTION_REQUIRED, GAME_PHASES.TURN_END].includes(phase)
        ),
        label: 'Reroll',
      };
    case MISC_CARD_TYPES.REVERSE_STEP:
      return {
        canUse: Boolean(
          ctx?.userId === player.userId &&
            !ctx.reversed &&
            [GAME_PHASES.ACTION_REQUIRED, GAME_PHASES.TURN_END].includes(phase)
        ),
        label: 'Reverse',
      };
    case MISC_CARD_TYPES.TELEPORT_PASS:
      return {
        canUse:
          !player.inJail && [GAME_PHASES.WAITING_ROLL, GAME_PHASES.TURN_END].includes(phase),
        label: 'Teleport',
      };
    case MISC_CARD_TYPES.FREE_HOUSE:
      return {
        canUse: phase !== GAME_PHASES.WAITING_ROLL && !inReaction,
        label: phase === GAME_PHASES.WAITING_ROLL ? 'Roll First' : 'Build Free',
      };
    case MISC_CARD_TYPES.DOUBLE_GO:
      if (player.activeEffects?.doubleGo) return { canUse: false, label: 'Armed' };
      return { canUse: !inReaction, label: 'Arm 2× GO' };
    case MISC_CARD_TYPES.INTEREST_FREE_UNMORTGAGE:
      return {
        canUse: phase !== GAME_PHASES.WAITING_ROLL && !inReaction,
        label: phase === GAME_PHASES.WAITING_ROLL ? 'Roll First' : 'Unmortgage',
      };
    case MISC_CARD_TYPES.RENT_SURGE:
      return { canUse: !inReaction, label: 'Surge 2×' };
    case MISC_CARD_TYPES.PROPERTY_FREEZE:
      return { canUse: !inReaction, label: 'Freeze' };
    case MISC_CARD_TYPES.HOSTILE_OFFER:
      return {
        canUse: !inReaction && (phase === GAME_PHASES.TURN_END || inBuyOffer),
        label: inBuyOffer ? '25% Off' : 'Force Bid',
      };
    default:
      return { canUse: false, label: 'Use' };
  }
}

export function BottomSheetDrawer({
  currentUserId,
  activeTab,
  setActiveTab,
  expanded,
  setExpanded,
  onUseMiscCard,
}) {
  const { gameState, tokenAnimating, setInspectedTileId, sendAction } = useGameStore();

  const [propertyFilter, setPropertyFilter] = useState('ME');
  const [deedSubTab, setDeedSubTab] = useState('property');
  const [tradeSubTab, setTradeSubTab] = useState('create');
  const [tradeTargetId, setTradeTargetId] = useState('');
  const [offerCash, setOfferCash] = useState(0);
  const [requestCash, setRequestCash] = useState(0);
  const [offerProps, setOfferProps] = useState([]);
  const [requestProps, setRequestProps] = useState([]);
  const [offerJail, setOfferJail] = useState(0);
  const [requestJail, setRequestJail] = useState(0);
  const [offerMiscIds, setOfferMiscIds] = useState([]);
  const [requestMiscIds, setRequestMiscIds] = useState([]);

  const orderedPlayers = useMemo(() => {
    if (!gameState) return [];
    return (gameState.turnOrder || [])
      .map((uid) => gameState.players?.[uid])
      .filter((p) => p && !p.bankrupt);
  }, [gameState]);

  const allOwnedProperties = useMemo(() => {
    if (!gameState) return [];
    return BOARD_TILES.filter((t) => gameState.properties?.[t.id]?.ownerId != null).map((t) => ({
      tile: t,
      state: gameState.properties[t.id],
      owner: gameState.players?.[gameState.properties[t.id].ownerId],
    }));
  }, [gameState]);

  const myProperties = useMemo(
    () => allOwnedProperties.filter((p) => p.state.ownerId === currentUserId),
    [allOwnedProperties, currentUserId]
  );

  const filteredProperties = useMemo(() => {
    if (propertyFilter === 'ALL') return allOwnedProperties;
    if (propertyFilter === 'ME') return myProperties;
    const targetId = Number(propertyFilter);
    return allOwnedProperties.filter((p) => p.state.ownerId === targetId);
  }, [allOwnedProperties, myProperties, propertyFilter]);

  const propertyItems = useMemo(
    () =>
      filteredProperties.filter(
        (p) =>
          p.tile.type === TILE_TYPES.SITE ||
          p.tile.type === TILE_TYPES.STATION ||
          p.tile.type === TILE_TYPES.UTILITY
      ),
    [filteredProperties]
  );

  const miscItems = useMemo(() => [], []);

  const miscHolders = useMemo(() => {
    return orderedPlayers.filter((p) => {
      if (getTotalMiscCardCount(p) <= 0) return false;
      if (propertyFilter === 'ALL') return true;
      if (propertyFilter === 'ME') return p.userId === currentUserId;
      return p.userId === Number(propertyFilter);
    });
  }, [orderedPlayers, propertyFilter, currentUserId]);

  const totalMiscCardsFiltered = useMemo(
    () => miscHolders.reduce((sum, p) => sum + getTotalMiscCardCount(p), 0),
    [miscHolders]
  );

  const opponents = useMemo(() => {
    if (!gameState) return [];
    return Object.values(gameState.players || {}).filter(
      (p) => p.userId !== currentUserId && !p.bankrupt
    );
  }, [gameState, currentUserId]);

  const selectedOpponentId = tradeTargetId ? Number(tradeTargetId) : opponents[0]?.userId;
  const opponentTradableProps = useMemo(() => {
    if (!gameState || !selectedOpponentId) return [];
    return BOARD_TILES.filter((t) =>
      canTradeProperty(gameState, selectedOpponentId, t.id)
    );
  }, [gameState, selectedOpponentId]);

  const myTradableProps = useMemo(() => {
    if (!gameState) return [];
    return BOARD_TILES.filter((t) =>
      canTradeProperty(gameState, currentUserId, t.id)
    );
  }, [gameState, currentUserId]);

  if (!gameState) return null;

  const toggleArr = (arr, setArr, val) => {
    setArr(arr.includes(val) ? arr.filter((x) => x !== val) : [...arr, val]);
  };

  const handleSendTrade = async (e) => {
    e.preventDefault();
    if (!selectedOpponentId) return;
    try {
      const res = await sendAction(SOCKET_EVENTS.TRADE_OFFER, {
        toUserId: selectedOpponentId,
        offerCash: Number(offerCash) || 0,
        requestCash: Number(requestCash) || 0,
        offerProperties: offerProps,
        requestProperties: requestProps,
        offerJailCards: Number(offerJail) || 0,
        requestJailCards: Number(requestJail) || 0,
        offerMiscCardIds: offerMiscIds,
        requestMiscCardIds: requestMiscIds,
      });
      if (!res) return;
      setOfferCash(0);
      setRequestCash(0);
      setOfferProps([]);
      setRequestProps([]);
      setOfferJail(0);
      setRequestJail(0);
      setOfferMiscIds([]);
      setRequestMiscIds([]);
      setTradeSubTab('incoming');
    } catch {
      // toast already shown by sendAction
    }
  };

  const activeTrade = gameState.activeTrade;
  const myPlayer = gameState.players?.[currentUserId];
  const myMiscCards = myPlayer?.miscCards || [];
  const oppPlayer = gameState.players?.[selectedOpponentId];
  const oppMiscCards = oppPlayer?.miscCards || [];
  const isMyTurn = gameState.currentTurnUserId === currentUserId;
  const canActAfterRoll = isMyTurn && gameState.phase !== GAME_PHASES.WAITING_ROLL;
  const incomingCount =
    activeTrade &&
    (activeTrade.toUserId === currentUserId || activeTrade.fromUserId === currentUserId)
      ? 1
      : 0;
  const housesPerHotel = getHousesPerHotel(gameState.mode);
  const myTotalMisc = getTotalMiscCardCount(myPlayer);

  const dockItems = [
    {
      id: 'properties',
      label: 'Deeds',
      badge: myProperties.length + myTotalMisc > 0 ? myProperties.length + myTotalMisc : null,
      Icon: Building2,
    },
    { id: 'trade', label: 'Trade', badge: activeTrade ? '!' : null, Icon: ArrowLeftRight },
    { id: 'bank', label: 'Bank', badge: null, Icon: Landmark },
  ];

  const renderTabHeader = (onClose, CloseIcon = X, closeTitle = 'Close') => (
    <div className="flex items-center justify-between gap-2 border-b-[3px] border-[#07132B] px-3 py-3">
      <div className="grid flex-1 grid-cols-3 gap-2">
        {[
          { id: 'properties', label: `Deeds (${myProperties.length})`, Icon: Building2 },
          { id: 'trade', label: activeTrade ? 'Trade (!)' : 'Trade', Icon: ArrowLeftRight },
          { id: 'bank', label: 'Bank', Icon: Landmark },
        ].map(({ id, label, Icon }) => (
          <button
            key={id}
            type="button"
            onClick={() => setActiveTab(id)}
            className={`flex items-center justify-center gap-1 py-2 text-[11px] ${
              activeTab === id ? 'cr-btn-gold' : 'cr-btn-blue'
            }`}
          >
            <Icon className="h-3.5 w-3.5" />
            <span>{label}</span>
          </button>
        ))}
      </div>
      {onClose && (
        <button
          type="button"
          onClick={onClose}
          className="cr-btn-red cr-btn-round flex h-9 w-9 shrink-0 items-center justify-center"
          title={closeTitle}
        >
          <CloseIcon className="h-4 w-4" />
        </button>
      )}
    </div>
  );

  const renderFloatingDock = (wrapperClass, btnSizeClass, onSelectTab, checkActive = true) => (
    <div className={wrapperClass}>
      {dockItems.map(({ id, label, badge, Icon }) => {
        const isActive = checkActive && activeTab === id;
        return (
          <div key={id} className="pointer-events-auto relative">
            <button
              type="button"
              onClick={() => onSelectTab(id, isActive)}
              className={`flex flex-col items-center justify-center gap-0.5 shadow-xl ${btnSizeClass} ${
                isActive ? 'cr-btn-gold cr-btn-round' : 'cr-btn-blue cr-btn-round'
              }`}
              title={label}
            >
              <Icon className="h-5 w-5" />
              <span className="text-[8px] leading-none tracking-tight">{label}</span>
            </button>
            {badge != null && (
              <span className="font-game pointer-events-none absolute -top-1.5 -right-1.5 z-10 flex h-5 min-w-[20px] items-center justify-center rounded-full border-2 border-[#07132B] bg-[#FFE259] px-1 text-[10px] text-[#261200] shadow-md">
                {badge}
              </span>
            )}
          </div>
        );
      })}
    </div>
  );

  const panelContent = (
    <div className="flex-1 overflow-y-auto px-3.5 py-3 pb-6">
          {activeTab === 'properties' && (
            <div className="space-y-3">
              {/* Custom User Dropdown Filter for Deeds */}
              <PlayerSelectDropdown
                value={propertyFilter}
                onChange={setPropertyFilter}
                options={[
                  {
                    value: 'ME',
                    label: 'You',
                    color: gameState.players?.[currentUserId]?.colourHex || '#2785FF',
                    sublabel: `${myProperties.length} Deeds`,
                  },
                  {
                    value: 'ALL',
                    label: 'All Players',
                    color: '#FFE259',
                    sublabel: `${allOwnedProperties.length} Deeds`,
                  },
                  ...orderedPlayers
                    .filter((p) => p.userId !== currentUserId)
                    .map((p) => {
                      const count = allOwnedProperties.filter(
                        (x) => x.state.ownerId === p.userId
                      ).length;
                      return {
                        value: String(p.userId),
                        label: p.name,
                        color: p.colourHex || '#FFFFFF',
                        sublabel: `${count} Deeds`,
                      };
                    }),
                ]}
              />

              {/* Deeds Switch: Property vs Misc */}
              <SegmentedSwitch
                value={deedSubTab}
                onChange={setDeedSubTab}
                options={[
                  { value: 'property', label: `Property (${propertyItems.length})` },
                  {
                    value: 'misc',
                    label:
                      propertyFilter === 'ME'
                        ? `Misc (${totalMiscCardsFiltered}/${MISC_HAND_LIMIT})`
                        : `Misc (${totalMiscCardsFiltered})`,
                  },
                ]}
              />

              {deedSubTab === 'property' ? (
                propertyItems.length === 0 ? (
                  <div className="cr-panel p-4 text-center text-xs font-extrabold text-[#93C5FD]">
                    No properties owned in this view yet.
                  </div>
                ) : (
                  <div className="grid grid-cols-3 gap-2">
                    {propertyItems.map(({ tile, state, owner }) => (
                      <PropertyDeedCard
                        key={tile.id}
                        tile={tile}
                        propState={state}
                        owner={owner}
                        isMine={state.ownerId === currentUserId}
                        isMyTurn={canActAfterRoll}
                        onInspect={() => {
                          setInspectedTileId(tile.id);
                          setExpanded(false);
                        }}
                        currentUserId={currentUserId}
                      />
                    ))}
                  </div>
                )
              ) : (
                <div className="space-y-2.5">
                  {propertyFilter === 'ME' &&
                    (myPlayer?.activeEffects?.rentShield ||
                      myPlayer?.activeEffects?.taxExemption ||
                      myPlayer?.activeEffects?.doubleGo) && (
                      <div className="cr-well flex flex-wrap items-center gap-1.5 px-2.5 py-2 text-[10px] font-black uppercase">
                        <span className="text-[#93C5FD]">Armed:</span>
                        {myPlayer.activeEffects.rentShield && (
                          <span className="rounded bg-[#059669] px-1.5 py-0.5 text-white">
                            Rent Shield
                          </span>
                        )}
                        {myPlayer.activeEffects.taxExemption && (
                          <span className="rounded bg-[#059669] px-1.5 py-0.5 text-white">
                            Tax Exempt
                          </span>
                        )}
                        {myPlayer.activeEffects.doubleGo && (
                          <span className="rounded bg-[#D97706] px-1.5 py-0.5 text-white">
                            2× GO Salary
                          </span>
                        )}
                      </div>
                    )}

                  {miscItems.length === 0 && miscHolders.length === 0 ? (
                    <div className="cr-panel p-4 text-center text-xs font-extrabold text-[#93C5FD]">
                      No Misc cards yet. Draw Chance, Community Chest, or land on Free Parking!
                    </div>
                  ) : (
                    <>
                      {miscItems.length > 0 && (
                        <div className="grid grid-cols-3 gap-2">
                          {miscItems.map(({ tile, state, owner }) => (
                            <PropertyDeedCard
                              key={tile.id}
                              tile={tile}
                              propState={state}
                              owner={owner}
                              isMine={state.ownerId === currentUserId}
                              currentUserId={currentUserId}
                            />
                          ))}
                        </div>
                      )}

                      {miscHolders.length > 0 && (
                        <div className="grid grid-cols-3 gap-2">
                          {miscHolders.flatMap((p) => {
                            const isOwner = p.userId === currentUserId;
                            const jailNodes = Array.from({ length: p.getOutOfJailCards || 0 }).map(
                              (_, idx) => {
                                const avail = isOwner
                                  ? getMiscUseAvailability(
                                      gameState,
                                      p,
                                      MISC_CARD_TYPES.GET_OUT_OF_JAIL_FREE
                                    )
                                  : null;
                                return (
                                  <MiscDeedCard
                                    key={`jail_card_${p.userId}_${idx}`}
                                    cardType={MISC_CARD_TYPES.GET_OUT_OF_JAIL_FREE}
                                    ownerLabel={isOwner ? 'YOU' : p.name}
                                    onUse={
                                      isOwner
                                        ? () => {
                                            sendAction(SOCKET_EVENTS.JAIL_USE_CARD);
                                            setExpanded(false);
                                          }
                                        : null
                                    }
                                    useDisabled={tokenAnimating || !avail?.canUse}
                                    useLabel={avail?.label}
                                  />
                                );
                              }
                            );

                            const tacticalNodes = (p.miscCards || []).map((mc) => {
                              const avail = isOwner
                                ? getMiscUseAvailability(gameState, p, mc.type)
                                : null;
                              const def = MISC_CARD_DEFS[mc.type];
                              return (
                                <MiscDeedCard
                                  key={mc.id}
                                  cardType={mc.type}
                                  ownerLabel={isOwner ? 'YOU' : p.name}
                                  onUse={
                                    isOwner
                                      ? () => {
                                          if (def?.needsTarget) {
                                            setExpanded(false);
                                            onUseMiscCard?.(mc);
                                          } else {
                                            sendAction(SOCKET_EVENTS.MISC_USE_CARD, {
                                              cardId: mc.id,
                                            });
                                            setExpanded(false);
                                          }
                                        }
                                      : null
                                  }
                                  useDisabled={tokenAnimating || !avail?.canUse}
                                  useLabel={avail?.label}
                                />
                              );
                            });

                            return [...jailNodes, ...tacticalNodes];
                          })}
                        </div>
                      )}
                    </>
                  )}
                </div>
              )}
            </div>
          )}

          {activeTab === 'trade' && (
            <div className="space-y-3">
              {/* Trade Switch: Create vs Incoming */}
              <SegmentedSwitch
                value={tradeSubTab}
                onChange={setTradeSubTab}
                options={[
                  { value: 'create', label: 'Create' },
                  { value: 'incoming', label: `Incoming${incomingCount ? ` (${incomingCount})` : ''}` },
                ]}
              />

              {tradeSubTab === 'incoming' ? (
                activeTrade ? (
                  <div className="cr-panel p-3.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="rounded-md bg-[#0D2047] px-2 py-0.5 text-[9px] font-black text-[#FFE259] uppercase">
                        {activeTrade.toUserId === currentUserId
                          ? 'Incoming Trade Offer'
                          : activeTrade.fromUserId === currentUserId
                            ? 'Your Pending Offer'
                            : 'Active Table Trade'}
                      </span>
                    </div>
                    <div className="font-game cr-stroke-sm mt-1.5 text-sm text-[#FFE259] uppercase">
                      {gameState.players?.[activeTrade.fromUserId]?.name} →{' '}
                      {gameState.players?.[activeTrade.toUserId]?.name}
                    </div>
                    <div className="mt-2 space-y-2.5 text-[11px]">
                      <div className="cr-well space-y-2 p-2.5">
                        <div className="flex items-center justify-between">
                          <span className="font-black text-[#93C5FD] uppercase">Offering:</span>
                          <span className="font-game text-sm text-[#FFE259]">
                            Cash ${activeTrade.offerCash}
                          </span>
                        </div>
                        {activeTrade.offerProperties.length === 0 &&
                        (activeTrade.offerJailCards || 0) === 0 &&
                        (activeTrade.offerMiscCards?.length || 0) === 0 ? (
                          <div className="text-[#93C5FD]">No Cards Offered</div>
                        ) : (
                          <div className="grid grid-cols-3 gap-2">
                            {activeTrade.offerProperties.map((id) => {
                              const t = getTileById(id);
                              return (
                                <PropertyDeedCard
                                  key={id}
                                  tile={t}
                                  propState={gameState.properties?.[id]}
                                  isMine={false}
                                  currentUserId={currentUserId}
                                />
                              );
                            })}
                            {Array.from({ length: activeTrade.offerJailCards || 0 }).map((_, idx) => (
                              <MiscDeedCard key={`in_offer_jail_${idx}`} />
                            ))}
                            {(activeTrade.offerMiscCards || []).map((mc) => (
                              <MiscDeedCard key={mc.id} cardType={mc.type} />
                            ))}
                          </div>
                        )}
                      </div>

                      <div className="cr-well space-y-2 p-2.5">
                        <div className="flex items-center justify-between">
                          <span className="font-black text-[#93C5FD] uppercase">Requesting:</span>
                          <span className="font-game text-sm text-[#FFE259]">
                            Cash ${activeTrade.requestCash}
                          </span>
                        </div>
                        {activeTrade.requestProperties.length === 0 &&
                        (activeTrade.requestJailCards || 0) === 0 &&
                        (activeTrade.requestMiscCards?.length || 0) === 0 ? (
                          <div className="text-[#93C5FD]">No Cards Requested</div>
                        ) : (
                          <div className="grid grid-cols-3 gap-2">
                            {activeTrade.requestProperties.map((id) => {
                              const t = getTileById(id);
                              return (
                                <PropertyDeedCard
                                  key={id}
                                  tile={t}
                                  propState={gameState.properties?.[id]}
                                  isMine={false}
                                  currentUserId={currentUserId}
                                />
                              );
                            })}
                            {Array.from({ length: activeTrade.requestJailCards || 0 }).map((_, idx) => (
                              <MiscDeedCard key={`in_req_jail_${idx}`} />
                            ))}
                            {(activeTrade.requestMiscCards || []).map((mc) => (
                              <MiscDeedCard key={mc.id} cardType={mc.type} />
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                    {activeTrade.toUserId === currentUserId ? (
                      <div className="mt-3 flex gap-2">
                        <button
                          type="button"
                          disabled={tokenAnimating}
                          onClick={() => sendAction(SOCKET_EVENTS.TRADE_RESPOND, { accept: true })}
                          className="cr-btn-green flex-1 py-2.5 text-xs"
                        >
                          Accept Trade
                        </button>
                        <button
                          type="button"
                          disabled={tokenAnimating}
                          onClick={() => sendAction(SOCKET_EVENTS.TRADE_RESPOND, { accept: false })}
                          className="cr-btn-red flex-1 py-2.5 text-xs"
                        >
                          Decline
                        </button>
                      </div>
                    ) : activeTrade.fromUserId === currentUserId ? (
                      <button
                        type="button"
                        disabled={tokenAnimating}
                        onClick={() => sendAction(SOCKET_EVENTS.TRADE_RESPOND, { accept: false })}
                        className="cr-btn-red mt-2 w-full py-2.5 text-xs"
                      >
                        Cancel Offer
                      </button>
                    ) : null}
                  </div>
                ) : (
                  <div className="cr-panel p-4 text-center text-xs font-extrabold text-[#93C5FD]">
                    No incoming or pending trade offers.
                  </div>
                )
              ) : (
                <form onSubmit={handleSendTrade} className="cr-panel space-y-3 p-3.5">
                  {(!canActAfterRoll || activeTrade) && (
                    <div className="cr-well border-[#FFC82C]/50 px-3 py-2 text-center text-[11px] font-black text-[#FFE259]">
                      {activeTrade
                        ? 'A trade offer is already pending — check Incoming Trades first.'
                        : isMyTurn
                          ? 'Roll dice first before creating a trade.'
                          : 'Create Trade is only available on your turn.'}
                    </div>
                  )}
                  <div>
                    <label className="mb-1 block text-[11px] font-black text-[#93C5FD] uppercase">
                      Trade With
                    </label>
                    <PlayerSelectDropdown
                      value={selectedOpponentId || ''}
                      onChange={(val) => {
                        setTradeTargetId(val);
                        setRequestProps([]);
                        setRequestJail(0);
                        setRequestMiscIds([]);
                      }}
                      options={opponents.map((opp) => ({
                        value: opp.userId,
                        label: opp.name,
                        color: opp.colourHex || '#FFFFFF',
                        sublabel: `$${opp.cash}`,
                      }))}
                    />
                  </div>

                  <div className="space-y-3">
                    <div className="cr-well space-y-2 p-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-game text-xs text-[#7DF249] uppercase">You Give</span>
                        <input
                          type="number"
                          min={0}
                          value={offerCash}
                          onChange={(e) => setOfferCash(e.target.value)}
                          placeholder="Cash $"
                          className="cr-input w-28 px-2 py-1 text-xs font-extrabold"
                        />
                      </div>
                      {myTradableProps.length === 0 &&
                      (myPlayer?.getOutOfJailCards || 0) === 0 &&
                      myMiscCards.length === 0 ? (
                        <div className="text-[11px] font-bold text-[#93C5FD]">No tradable cards</div>
                      ) : (
                        <div className="grid max-h-72 grid-cols-3 gap-2 overflow-y-auto p-1">
                          {myTradableProps.map((t) => (
                            <PropertyDeedCard
                              key={t.id}
                              tile={t}
                              propState={gameState.properties?.[t.id]}
                              isMine={false}
                              selectable
                              selected={offerProps.includes(t.id)}
                              onSelect={() => toggleArr(offerProps, setOfferProps, t.id)}
                              currentUserId={currentUserId}
                            />
                          ))}
                          {Array.from({ length: myPlayer?.getOutOfJailCards || 0 }).map((_, idx) => {
                            const selected = idx < (Number(offerJail) || 0);
                            return (
                              <MiscDeedCard
                                key={`offer_misc_${idx}`}
                                selectable
                                selected={selected}
                                onSelect={() => setOfferJail(selected ? idx : idx + 1)}
                              />
                            );
                          })}
                          {myMiscCards.map((mc) => (
                            <MiscDeedCard
                              key={mc.id}
                              cardType={mc.type}
                              selectable
                              selected={offerMiscIds.includes(mc.id)}
                              onSelect={() => toggleArr(offerMiscIds, setOfferMiscIds, mc.id)}
                            />
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="cr-well space-y-2 p-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-game text-xs text-[#FFE259] uppercase">You Request</span>
                        <input
                          type="number"
                          min={0}
                          value={requestCash}
                          onChange={(e) => setRequestCash(e.target.value)}
                          placeholder="Cash $"
                          className="cr-input w-28 px-2 py-1 text-xs font-extrabold"
                        />
                      </div>
                      {opponentTradableProps.length === 0 &&
                      (oppPlayer?.getOutOfJailCards || 0) === 0 &&
                      oppMiscCards.length === 0 ? (
                        <div className="text-[11px] font-bold text-[#93C5FD]">Opponent has no tradable cards</div>
                      ) : (
                        <div className="grid max-h-72 grid-cols-3 gap-2 overflow-y-auto p-1">
                          {opponentTradableProps.map((t) => (
                            <PropertyDeedCard
                              key={t.id}
                              tile={t}
                              propState={gameState.properties?.[t.id]}
                              isMine={false}
                              selectable
                              selected={requestProps.includes(t.id)}
                              onSelect={() => toggleArr(requestProps, setRequestProps, t.id)}
                              currentUserId={currentUserId}
                            />
                          ))}
                          {Array.from({ length: oppPlayer?.getOutOfJailCards || 0 }).map((_, idx) => {
                            const selected = idx < (Number(requestJail) || 0);
                            return (
                              <MiscDeedCard
                                key={`req_misc_${idx}`}
                                selectable
                                selected={selected}
                                onSelect={() => setRequestJail(selected ? idx : idx + 1)}
                              />
                            );
                          })}
                          {oppMiscCards.map((mc) => (
                            <MiscDeedCard
                              key={mc.id}
                              cardType={mc.type}
                              selectable
                              selected={requestMiscIds.includes(mc.id)}
                              onSelect={() => toggleArr(requestMiscIds, setRequestMiscIds, mc.id)}
                            />
                          ))}
                        </div>
                      )}
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={tokenAnimating || !canActAfterRoll || Boolean(activeTrade)}
                    className="cr-btn-gold w-full py-2.5 text-sm"
                  >
                    Send Trade Offer
                  </button>
                </form>
              )}
            </div>
          )}

          {activeTab === 'bank' && (
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-2.5">
                <div className="cr-panel p-3">
                  <div className="text-[10px] font-black text-[#93C5FD] uppercase">Bank Houses Left</div>
                  <div className="font-game cr-stroke-sm mt-1 text-2xl text-[#7DF249]">
                    {gameState.bank?.housesLeft ?? 32}{' '}
                    <span className="text-xs text-[#93C5FD]">/ 32</span>
                  </div>
                </div>
                <div className="cr-panel p-3">
                  <div className="text-[10px] font-black text-[#93C5FD] uppercase">Bank Hotels Left</div>
                  <div className="font-game cr-stroke-sm mt-1 text-2xl text-[#FF7070]">
                    {gameState.bank?.hotelsLeft ?? 12}{' '}
                    <span className="text-xs text-[#93C5FD]">/ 12</span>
                  </div>
                </div>
              </div>

              <div className="cr-panel p-3 text-xs">
                <div className="font-game cr-stroke-sm text-sm text-[#FFE259] uppercase">
                  Active Room Rules
                </div>
                <div className="mt-2 flex flex-wrap gap-1.5 text-[11px] font-black">
                  <span className="cr-well px-2.5 py-1">Mode: {gameState.mode}</span>
                  <span className="cr-well px-2.5 py-1">Hotel: {housesPerHotel} Houses</span>
                  <span className="cr-well px-2.5 py-1">Rent: {gameState.settings?.rentMode}</span>
                  <span className="cr-well px-2.5 py-1">
                    Misc Cards: {gameState.settings?.tacticalMiscCards !== false ? 'ON' : 'OFF'}
                  </span>
                </div>
              </div>

              <div className="cr-panel p-3">
                <div className="font-game cr-stroke-sm mb-2 text-sm text-white uppercase">
                  Recent Activity Log
                </div>
                <div className="space-y-1.5 text-[11px] font-bold text-[#DBEAFE]">
                  {(gameState.activityLog || []).slice(0, 15).map((item, idx) => (
                    <div key={`${item.ts}_${idx}`} className="border-b border-[#07132B] pb-1 last:border-0">
                      {item.message}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
    </div>
  );

  const handleDockToggle = (id, isActive) => {
    if (isActive) {
      setExpanded(false);
    } else {
      setActiveTab(id);
      setExpanded(true);
    }
  };

  return (
    <>
      {/* Mobile Floating Dock (< md) */}
      {renderFloatingDock(
        'pointer-events-none fixed top-1/2 right-2.5 z-20 flex -translate-y-1/2 flex-col gap-2.5 md:hidden',
        'h-14 w-14',
        handleDockToggle,
        expanded
      )}

      {/* Mobile Bottom Sheet Modal (< md) */}
      {expanded && (
        <div
          className="fixed inset-0 z-40 flex items-end justify-center bg-[#050D21]/75 md:hidden"
          onClick={() => setExpanded(false)}
        >
          <div
            className="flex h-[78dvh] w-full max-w-md flex-col rounded-t-3xl border-t-[3px] border-[#07132B] bg-gradient-to-b from-[#173773] to-[#0E234A] shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            {renderTabHeader(() => setExpanded(false), X, 'Close')}
            {panelContent}
          </div>
        </div>
      )}

      {/* Tablet & Desktop Unclosable Right Sidebar (>= md) */}
      <aside className="hidden h-full w-[350px] shrink-0 flex-col border-l-[3px] border-[#07132B] bg-gradient-to-b from-[#173773] to-[#0E234A] shadow-2xl md:flex lg:w-[410px] xl:w-[450px]">
        {renderTabHeader(null)}
        {panelContent}
      </aside>
    </>
  );
}
