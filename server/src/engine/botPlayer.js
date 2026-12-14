import {
  GAME_PHASES,
  MISC_CARD_DEFS,
  MISC_CARD_TYPES,
  calculateMaxLiquidity,
  canBuyBuilding,
  canSellBuilding,
  canStartPropertyAuction,
  getHousesPerHotel,
  getPlayerJailFine,
  getTileById,
} from '@monopoly/shared';

export function isBotPlayer(player) {
  return Boolean(player?.isBot || player?.username?.startsWith('bot_'));
}

function getActiveBotIds(state) {
  return Object.values(state.players || {})
    .filter((p) => !p.bankrupt && isBotPlayer(p))
    .map((p) => p.userId);
}

export function needsBotAction(state) {
  if (!state || state.paused?.isPaused || state.phase === GAME_PHASES.GAME_OVER) {
    return false;
  }

  const botIds = new Set(getActiveBotIds(state));
  if (botIds.size === 0) return false;

  if ((state.pendingMortgageTransfers || []).some((m) => botIds.has(m.recipientId))) {
    return true;
  }

  if (state.pendingRent && !state.pendingRent.claimed && botIds.has(state.pendingRent.creditorId)) {
    return true;
  }

  if (state.activeTrade && botIds.has(state.activeTrade.toUserId)) {
    return true;
  }

  if (state.phase === GAME_PHASES.DEBT_RESOLUTION && state.pendingDebt) {
    const { debtorId, creditorId, settlementOffer } = state.pendingDebt;
    if (botIds.has(creditorId) && settlementOffer) return true;
    if (botIds.has(debtorId)) return true;
  }

  if (state.phase === GAME_PHASES.AUCTION && state.activeAuction) {
    const a = state.activeAuction;
    const eligibleBot = a.eligibleUserIds.find(
      (uid) => botIds.has(uid) && !a.passedUserIds.includes(uid) && a.highestBidderId !== uid
    );
    if (eligibleBot) return true;
  }

  if (botIds.has(state.currentTurnUserId)) {
    if (
      state.phase === GAME_PHASES.WAITING_ROLL ||
      state.phase === GAME_PHASES.ACTION_REQUIRED ||
      state.phase === GAME_PHASES.TURN_END
    ) {
      return true;
    }
  }

  return false;
}

export function stepBotAction(engine) {
  const state = engine?.state;
  if (!state || state.paused?.isPaused || state.phase === GAME_PHASES.GAME_OVER) {
    return null;
  }

  const botIds = new Set(getActiveBotIds(state));
  if (botIds.size === 0) return null;

  // 1. Resolve mortgaged property transfer decision
  const pendingTransfer = (state.pendingMortgageTransfers || []).find((m) =>
    botIds.has(m.recipientId)
  );
  if (pendingTransfer) {
    const bot = state.players[pendingTransfer.recipientId];
    const unmortgageNow = (bot?.cash || 0) >= pendingTransfer.mortgageValue + 200;
    return engine.resolveMortgageTransferDecision(pendingTransfer.recipientId, pendingTransfer.tileId, {
      unmortgageNow,
    });
  }

  // 2. Manual rent claim
  if (state.pendingRent && !state.pendingRent.claimed && botIds.has(state.pendingRent.creditorId)) {
    return engine.claimPendingRent(state.pendingRent.creditorId);
  }

  // 3. Respond to active trade offer
  if (state.activeTrade && botIds.has(state.activeTrade.toUserId)) {
    const trade = state.activeTrade;
    const offerMiscVal = (trade.offerMiscCards || []).reduce(
      (sum, c) => sum + (MISC_CARD_DEFS[c.type]?.tradeValue || 80),
      0
    );
    const reqMiscVal = (trade.requestMiscCards || []).reduce(
      (sum, c) => sum + (MISC_CARD_DEFS[c.type]?.tradeValue || 80),
      0
    );
    const offerValue =
      (trade.offerCash || 0) +
      (trade.offerProperties?.length || 0) * 110 +
      (trade.offerJailCards || 0) * 50 +
      offerMiscVal;
    const requestValue =
      (trade.requestCash || 0) +
      (trade.requestProperties?.length || 0) * 110 +
      (trade.requestJailCards || 0) * 50 +
      reqMiscVal;
    const accept = offerValue > 0 && offerValue >= requestValue * 0.9;
    return engine.respondTradeOffer(trade.toUserId, { accept });
  }

  // 4. Debt resolution
  if (state.phase === GAME_PHASES.DEBT_RESOLUTION && state.pendingDebt) {
    const debt = state.pendingDebt;
    if (botIds.has(debt.creditorId) && debt.settlementOffer) {
      const housesPerHotel = getHousesPerHotel(state.mode);
      let propVal = 0;
      for (const tid of debt.settlementOffer.propertyIds || []) {
        const t = getTileById(tid);
        const p = state.properties?.[tid];
        if (!t) continue;
        propVal += p?.isMortgaged ? Math.floor((t.price || 100) * 0.45) : (t.price || 100);
        if (p?.hasHotel) {
          propVal += Math.floor(((housesPerHotel + 1) * (t.houseCost || 50)) / 2);
        } else if ((p?.houses || 0) > 0) {
          propVal += Math.floor((p.houses * (t.houseCost || 50)) / 2);
        }
      }
      const offerMiscVal = (debt.settlementOffer.miscCards || []).reduce(
        (sum, c) => sum + (MISC_CARD_DEFS[c.type]?.tradeValue || 80),
        0
      );
      const offerVal =
        (debt.settlementOffer.cashAmount || 0) +
        propVal +
        (debt.settlementOffer.jailCardCount || 0) * 50 +
        offerMiscVal;
      return engine.respondDebtSettlement(debt.creditorId, {
        accept: offerVal >= debt.amount * 0.7,
      });
    }

    if (botIds.has(debt.debtorId)) {
      const botId = debt.debtorId;
      // Mortgage unimproved owned properties first
      for (const [idStr, prop] of Object.entries(state.properties || {})) {
        if (prop.ownerId === botId && !prop.isMortgaged && !prop.hasHotel && (prop.houses || 0) === 0) {
          try {
            return engine.mortgageProperty(botId, Number(idStr));
          } catch {
            // Try next property
          }
        }
      }
      // Sell buildings if needed
      for (const [idStr, prop] of Object.entries(state.properties || {})) {
        if (prop.ownerId === botId && (prop.hasHotel || (prop.houses || 0) > 0)) {
          const tileId = Number(idStr);
          if (canSellBuilding(state, botId, tileId).ok) {
            return engine.sellBuilding(botId, tileId);
          }
        }
      }
      // Otherwise declare bankruptcy unconditionally so bot never stalls in DEBT_RESOLUTION
      if (calculateMaxLiquidity(state, botId) < debt.amount) {
        return engine.declareBankruptcy(botId);
      }
      return engine.declareBankruptcy(botId, { force: true });
    }
  }

  // 5. Auction bidding
  if (state.phase === GAME_PHASES.AUCTION && state.activeAuction) {
    const auction = state.activeAuction;
    const botId = auction.eligibleUserIds.find(
      (uid) => botIds.has(uid) && !auction.passedUserIds.includes(uid) && auction.highestBidderId !== uid
    );
    if (botId) {
      const bot = state.players[botId];
      let targetTileId = auction.tileId;
      if (auction.type === 'BUILDING') {
        const eligibleTiles = Object.keys(state.properties || {})
          .map(Number)
          .filter((id) => {
            const check = canBuyBuilding(
              { ...state, players: { ...state.players, [botId]: { ...bot, cash: 999999 } } },
              botId,
              id
            );
            return check.ok && (auction.buildingType === 'HOTEL' ? check.isHotelUpgrade : !check.isHotelUpgrade);
          });
        targetTileId = eligibleTiles[0];
      }

      const tile = targetTileId != null ? getTileById(targetTileId) : null;
      const maxWilling = Math.min(
        Math.max(0, (bot?.cash || 0) - 40),
        tile?.price ? Math.round(tile.price * 1.15) : 180
      );
      const nextBid = auction.currentBid + 10;

      if (nextBid <= maxWilling && (auction.type !== 'BUILDING' || targetTileId != null)) {
        return engine.placeBid(botId, nextBid, { tileId: targetTileId });
      }
      return engine.passBid(botId);
    }
  }

  // 6. Bot's own turn actions
  const botId = state.currentTurnUserId;
  if (!botIds.has(botId)) return null;
  const bot = state.players[botId];
  if (!bot || bot.bankrupt) return null;

  if (state.phase === GAME_PHASES.WAITING_ROLL) {
    if (bot.inJail) {
      if ((bot.getOutOfJailCards || 0) > 0) {
        return engine.jailUseCard(botId);
      }
      const fine = getPlayerJailFine(bot);
      if (bot.cash >= fine + 150 && (bot.jailTurns || 0) >= 1) {
        return engine.jailPayFine(botId);
      }
    }
    return engine.rollDice(botId);
  }

  if (state.phase === GAME_PHASES.ACTION_REQUIRED) {
    if (state.pendingAction?.type === 'MISC_REACTION') {
      const p = state.pendingAction;
      if (p.canRentShield && ((p.amount || 0) >= 100 || bot.cash < p.amount)) {
        return engine.useMiscCard(botId, { cardType: MISC_CARD_TYPES.RENT_SHIELD });
      }
      if (p.canTaxExemption && ((p.amount || 0) >= 100 || bot.cash < p.amount)) {
        return engine.useMiscCard(botId, { cardType: MISC_CARD_TYPES.TAX_EXEMPTION });
      }
      return engine.declineMiscReaction(botId);
    }
    if (state.pendingAction?.type === 'BUY_OR_AUCTION') {
      const price = state.pendingAction.price || 0;
      const ownedCount = Object.values(state.properties || {}).filter((p) => p.ownerId === botId).length;
      if (bot.cash >= price + 120 || (ownedCount < 3 && bot.cash >= price)) {
        return engine.buyProperty(botId);
      }
      if (canStartPropertyAuction(state, botId, price)) {
        return engine.declineProperty(botId);
      }
    }
    return engine.endTurn(botId);
  }

  if (state.phase === GAME_PHASES.TURN_END) {
    const doubleGoCard = (bot.miscCards || []).find((c) => c.type === MISC_CARD_TYPES.DOUBLE_GO);
    if (doubleGoCard && !bot.activeEffects?.doubleGo) {
      return engine.useMiscCard(botId, { cardId: doubleGoCard.id });
    }
    if (bot.cash >= 350) {
      for (const [idStr, prop] of Object.entries(state.properties || {})) {
        if (prop.ownerId === botId) {
          const tileId = Number(idStr);
          if (canBuyBuilding(state, botId, tileId).ok) {
            return engine.buyBuilding(botId, tileId);
          }
        }
      }
    }
    return engine.endTurn(botId);
  }

  return null;
}
