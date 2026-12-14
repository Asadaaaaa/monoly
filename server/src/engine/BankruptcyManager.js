import {
  GAME_MODES,
  GAME_PHASES,
  SOCKET_EVENTS,
  calculateMaxLiquidity,
  calculateNetWorth,
  getHousesPerHotel,
} from '@monopoly/shared';
import { AuctionManager } from './AuctionManager.js';
import { PropertyManager } from './PropertyManager.js';

function clearPlayerEffectsOnProperties(engine, userId) {
  for (const prop of Object.values(engine.state.properties || {})) {
    if (prop.rentSurgeOwnerId === userId) prop.rentSurgeOwnerId = null;
    if (prop.frozenByUserId === userId) prop.frozenByUserId = null;
  }
}

export class BankruptcyManager {
  static declareBankruptcy(engine, userId, { force = false } = {}) {
    engine.assertNotPaused();
    const debt = engine.state.pendingDebt;
    if (!debt || engine.state.phase !== GAME_PHASES.DEBT_RESOLUTION || debt.debtorId !== userId) {
      throw new Error('Anda hanya dapat menyatakan bangkrut saat gagal melunasi utang.');
    }

    if (!force) {
      const liquidity = calculateMaxLiquidity(engine.state, userId);
      if (liquidity >= debt.amount) {
        throw new Error(
          `Likuiditas maksimal Anda ($${liquidity}) masih cukup untuk melunasi utang $${debt.amount}. Jual bangunan atau gadaikan properti terlebih dahulu.`
        );
      }
    }

    const debtor = engine.state.players[userId];
    const creditorId = debt.creditorId;

    debtor.bankrupt = true;
    engine.state.bankruptCount += 1;
    engine.state.bankruptcyOrder.push(userId);
    engine.state.pendingDebt = null;
    engine.state.pendingJailMove = null;
    engine.state.doublesCount = 0;

    // Clear any pending rent involving the bankrupt player
    if (
      engine.state.pendingRent &&
      (engine.state.pendingRent.debtorId === userId || engine.state.pendingRent.creditorId === userId)
    ) {
      engine.state.pendingRent = null;
    }

    if (creditorId === 'BANK') {
      const seizedTileIds = [];
      for (const [idStr, prop] of Object.entries(engine.state.properties)) {
        if (prop.ownerId !== userId) continue;
        const tileId = Number(idStr);
        if (prop.hasHotel) {
          engine.state.bank.hotelsLeft += 1;
        } else if ((prop.houses || 0) > 0) {
          engine.state.bank.housesLeft += prop.houses;
        }
        prop.ownerId = null;
        prop.houses = 0;
        prop.hasHotel = false;
        prop.isMortgaged = false;
        prop.rentSurgeOwnerId = null;
        prop.frozenByUserId = null;
        seizedTileIds.push(tileId);
      }

      // Return GOOJF cards to bottom of original decks & clear tactical Misc state
      for (const entry of debtor.getOutOfJailCardEntries) {
        engine.state.decks[entry.deck].push(entry.cardId);
      }
      debtor.getOutOfJailCardEntries = [];
      debtor.getOutOfJailCards = 0;
      debtor.miscCards = [];
      debtor.activeEffects = { rentShield: false, taxExemption: false, doubleGo: false };
      clearPlayerEffectsOnProperties(engine, userId);
      debtor.cash = (debtor.cash || 0) - (debt.amount || 0);

      engine.logActivity(`${debtor.name} dinyatakan bangkrut kepada Bank!`);
      engine.emit(SOCKET_EVENTS.PLAYER_BANKRUPT, { userId, creditorId: 'BANK', seizedTileIds });

      if (this.checkEndConditions(engine)) {
        return engine.result();
      }

      // Seized deeds must be auctioned off one by one by the Bank
      if (seizedTileIds.length > 0) {
        const firstTile = seizedTileIds.shift();
        const returnToTurnChange = engine.state.currentTurnUserId === userId;
        AuctionManager.startPropertyAuction(engine, firstTile, {
          returnPhase: GAME_PHASES.TURN_END,
          queuedTileIds: seizedTileIds,
        });
        // If current turn player went bankrupt, mark flag so after auctions turn advances
        if (returnToTurnChange) {
          engine.state.advanceTurnAfterAuction = true;
        }
        return engine.result();
      }
    } else {
      const creditor = engine.state.players[creditorId];
      engine.state.matchStats[creditorId].bankruptciesCaused += 1;

      const housesPerHotel = getHousesPerHotel(engine.state.mode);
      let buildingProceeds = 0;
      const mortgagedTransfers = [];
      for (const [idStr, prop] of Object.entries(engine.state.properties)) {
        if (prop.ownerId !== userId) continue;
        const tileId = Number(idStr);
        const houseCost = engine.getHouseCost(tileId);
        if (prop.hasHotel) {
          buildingProceeds += Math.floor(((housesPerHotel + 1) * houseCost) / 2);
          engine.state.bank.hotelsLeft += 1;
        } else if ((prop.houses || 0) > 0) {
          buildingProceeds += Math.floor((prop.houses * houseCost) / 2);
          engine.state.bank.housesLeft += prop.houses;
        }
        prop.houses = 0;
        prop.hasHotel = false;
        prop.ownerId = creditorId;
        prop.rentSurgeOwnerId = null;
        if (prop.isMortgaged) {
          mortgagedTransfers.push(tileId);
        }
      }

      const totalCashTransferred = Math.max(0, debtor.cash || 0) + buildingProceeds;
      creditor.cash += totalCashTransferred;
      debtor.cash = (debtor.cash || 0) - (debt.amount || 0);

      // Transfer GOOJF & tactical Misc cards to creditor
      for (const entry of debtor.getOutOfJailCardEntries) {
        creditor.getOutOfJailCardEntries.push(entry);
      }
      creditor.getOutOfJailCards = creditor.getOutOfJailCardEntries.length;
      debtor.getOutOfJailCardEntries = [];
      debtor.getOutOfJailCards = 0;

      if (!Array.isArray(creditor.miscCards)) creditor.miscCards = [];
      for (const mc of debtor.miscCards || []) {
        creditor.miscCards.push(mc);
      }
      debtor.miscCards = [];
      debtor.activeEffects = { rentShield: false, taxExemption: false, doubleGo: false };
      clearPlayerEffectsOnProperties(engine, userId);

      engine.logActivity(
        `${debtor.name} bangkrut kepada ${creditor.name}! Aset, kas ($${totalCashTransferred}), dan properti diserahkan ke kreditur.`
      );
      engine.emit(SOCKET_EVENTS.PLAYER_BANKRUPT, {
        userId,
        creditorId,
        cashTransferred: totalCashTransferred,
      });

      // Official Short Game rule: ends immediately on 2nd bankruptcy AFTER assets transferred to creditor
      if (this.checkEndConditions(engine)) {
        return engine.result();
      }

      for (const tileId of mortgagedTransfers) {
        PropertyManager.handleMortgagedPropertyTransfer(engine, creditorId, tileId);
      }
    }

    // Drain any remaining multi-player debts or advance turn if current player went bankrupt
    if (engine.state.phase !== GAME_PHASES.DEBT_RESOLUTION) {
      if (engine.state.pendingDebtQueue.length > 0) {
        const nextDebt = engine.state.pendingDebtQueue.shift();
        engine.enterDebtResolution(nextDebt);
      } else if (engine.state.currentTurnUserId === userId) {
        engine.advanceToNextPlayer();
      } else {
        engine.state.phase = GAME_PHASES.TURN_END;
      }
    }

    return engine.result();
  }

  static forceBankruptAndClearProperties(engine, userId, reason = 'SURRENDER') {
    const player = engine.state.players[userId];
    if (!player || player.bankrupt) {
      return engine.result();
    }

    player.bankrupt = true;
    engine.state.bankruptCount += 1;
    engine.state.bankruptcyOrder.push(userId);

    // Return all owned properties cleanly to the Bank without starting an auction
    const clearedTileIds = [];
    for (const [idStr, prop] of Object.entries(engine.state.properties)) {
      if (prop.ownerId !== userId) continue;
      const tileId = Number(idStr);
      if (prop.hasHotel) {
        engine.state.bank.hotelsLeft += 1;
      } else if ((prop.houses || 0) > 0) {
        engine.state.bank.housesLeft += prop.houses;
      }
      prop.ownerId = null;
      prop.houses = 0;
      prop.hasHotel = false;
      prop.isMortgaged = false;
      prop.rentSurgeOwnerId = null;
      prop.frozenByUserId = null;
      clearedTileIds.push(tileId);
    }

    // Return Get Out of Jail Free cards to decks & clear Misc state
    for (const entry of player.getOutOfJailCardEntries || []) {
      engine.state.decks[entry.deck]?.push(entry.cardId);
    }
    player.getOutOfJailCardEntries = [];
    player.getOutOfJailCards = 0;
    player.miscCards = [];
    player.activeEffects = { rentShield: false, taxExemption: false, doubleGo: false };
    clearPlayerEffectsOnProperties(engine, userId);
    player.cash = 0;

    // Clean up any pending debts, rents, trades, auctions, or pause state involving this player
    if (
      engine.state.pendingDebt &&
      (engine.state.pendingDebt.debtorId === userId || engine.state.pendingDebt.creditorId === userId)
    ) {
      engine.state.pendingDebt = null;
      if (engine.state.phase === GAME_PHASES.DEBT_RESOLUTION) {
        engine.state.phase = GAME_PHASES.TURN_END;
      }
    }
    engine.state.pendingDebtQueue = (engine.state.pendingDebtQueue || []).filter(
      (d) => d.debtorId !== userId && d.creditorId !== userId
    );
    if (
      engine.state.pendingRent &&
      (engine.state.pendingRent.debtorId === userId || engine.state.pendingRent.creditorId === userId)
    ) {
      engine.state.pendingRent = null;
    }
    if (
      engine.state.activeTrade &&
      (engine.state.activeTrade.fromUserId === userId || engine.state.activeTrade.toUserId === userId)
    ) {
      engine.state.activeTrade = null;
    }
    engine.state.pendingMortgageTransfers = (engine.state.pendingMortgageTransfers || []).filter(
      (t) => t.recipientId !== userId
    );
    if (engine.state.activeAuction) {
      if (Array.isArray(engine.state.activeAuction.participants)) {
        engine.state.activeAuction.participants = engine.state.activeAuction.participants.filter(
          (id) => id !== userId
        );
      }
      if (
        Array.isArray(engine.state.activeAuction.passedUserIds) &&
        !engine.state.activeAuction.passedUserIds.includes(userId)
      ) {
        engine.state.activeAuction.passedUserIds.push(userId);
      }
      if (engine.state.activeAuction.highestBidderId === userId) {
        engine.state.activeAuction.highestBidderId = null;
        engine.state.activeAuction.currentBid = 0;
      }
    }
    if (engine.state.paused?.readyUserIds) {
      engine.state.paused.readyUserIds = engine.state.paused.readyUserIds.filter((id) => id !== userId);
    }
    if (engine.state.pauseRequest?.userId === userId) {
      engine.state.pauseRequest = null;
    }

    const msg =
      reason === 'UNREADY_ON_RESUME'
        ? `${player.name} was not ready on resume — declared BANKRUPT and all properties removed.`
        : `${player.name} left and surrendered (declared BANKRUPT) — all properties removed.`;
    engine.logActivity(msg);
    engine.emit(SOCKET_EVENTS.PLAYER_BANKRUPT, {
      userId,
      creditorId: 'BANK',
      reason,
      clearedTileIds,
    });

    if (this.checkEndConditions(engine)) {
      return engine.result();
    }

    if (!engine.state.paused?.isPaused && engine.state.currentTurnUserId === userId) {
      engine.state.pendingAction = null;
      engine.state.pendingJailMove = null;
      engine.state.doublesCount = 0;
      engine.advanceToNextPlayer();
    }

    return engine.result();
  }

  static checkEndConditions(engine) {
    const activePlayers = engine.getActivePlayers();
    const isStandardOver = activePlayers.length <= 1;
    const isShortOver = engine.state.mode === GAME_MODES.SHORT && engine.state.bankruptCount >= 2;

    if (!isStandardOver && !isShortOver) {
      return false;
    }

    this.finishGame(engine, isShortOver ? 'SHORT_SECOND_BANKRUPT' : 'LAST_SURVIVOR');
    return true;
  }

  static finishGame(engine, endReason = 'LAST_SURVIVOR') {
    engine.state.phase = GAME_PHASES.GAME_OVER;
    engine.state.activeAuction = null;
    engine.state.activeTrade = null;
    engine.state.pendingAction = null;
    engine.state.pendingDebt = null;
    engine.state.pendingDebtQueue = [];
    engine.state.turnDeadline = null;
    engine.state.gameDeadline = null;
    engine.state.paused.isPaused = false;

    const activePlayers = engine.getActivePlayers();
    const bankruptOrder = [...engine.state.bankruptcyOrder].reverse();

    let rankedActive = [];
    if (engine.state.mode === GAME_MODES.STANDARD && activePlayers.length === 1) {
      rankedActive = activePlayers.map((p) => ({
        userId: p.userId,
        netWorth: calculateNetWorth(engine.state, p.userId),
      }));
    } else {
      rankedActive = activePlayers
        .map((p) => ({
          userId: p.userId,
          netWorth: calculateNetWorth(engine.state, p.userId),
        }))
        .sort((a, b) => b.netWorth - a.netWorth);
    }

    const rankedBankrupt = bankruptOrder.map((uid) => ({
      userId: uid,
      netWorth: 0,
    }));

    const rankings = [...rankedActive, ...rankedBankrupt].map((entry, idx) => ({
      userId: entry.userId,
      name: engine.state.players[entry.userId]?.name || 'Player',
      rank: idx + 1,
      netWorth: entry.netWorth,
      bankrupt: Boolean(engine.state.players[entry.userId]?.bankrupt),
    }));

    engine.state.rankings = rankings;
    engine.state.winnerId = rankings[0]?.userId || null;
    engine.state.endReason = endReason;

    engine.logActivity(`Permainan berakhir (${endReason})! Pemenang: ${rankings[0]?.name || '-'}.`);
    engine.emit(SOCKET_EVENTS.GAME_OVER, {
      winnerId: engine.state.winnerId,
      endReason,
      rankings,
    });
  }
}
