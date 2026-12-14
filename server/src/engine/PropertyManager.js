import {
  GAME_MODES,
  GAME_PHASES,
  MISC_CARD_DEFS,
  MISC_CARD_TYPES,
  SOCKET_EVENTS,
  TILE_TYPES,
  calculateMortgageInterest,
  calculateUnmortgageCost,
  canBuyBuilding,
  canSellBuilding,
  canStartPropertyAuction,
  getGroupTileIds,
  getHousesPerHotel,
  getTileById,
  hasBuildingsInGroup,
} from '@monopoly/shared';
import { AuctionManager } from './AuctionManager.js';

function isTurnOrDebtOwner(engine, userId) {
  return (
    engine.state.currentTurnUserId === userId ||
    (engine.state.phase === GAME_PHASES.DEBT_RESOLUTION &&
      engine.state.pendingDebt?.debtorId === userId)
  );
}

export class PropertyManager {
  static buyProperty(engine, userId) {
    engine.assertNotPaused();
    engine.assertCurrentTurn(userId, GAME_PHASES.ACTION_REQUIRED);

    const pending = engine.state.pendingAction;
    if (!pending || pending.type !== 'BUY_OR_AUCTION') {
      throw new Error('Tidak ada properti yang menunggu pembelian.');
    }

    const tile = getTileById(pending.tileId);
    const player = engine.state.players[userId];
    if (player.cash < tile.price) {
      throw new Error('Uang tunai tidak mencukupi untuk membeli properti ini.');
    }

    player.cash -= tile.price;
    engine.state.properties[tile.id] = {
      ownerId: userId,
      houses: 0,
      hasHotel: false,
      isMortgaged: false,
      rentSurgeOwnerId: null,
      frozenByUserId: null,
    };
    engine.state.pendingAction = null;
    engine.state.lastRollContext = null;
    engine.state.phase = GAME_PHASES.TURN_END;
    engine.refreshTurnDeadline();

    engine.logActivity(`${player.name} membeli ${tile.name} seharga $${tile.price}.`);
    engine.emit(SOCKET_EVENTS.PROPERTY_BOUGHT, {
      userId,
      tileId: tile.id,
      price: tile.price,
    });
    return engine.result();
  }

  static declineProperty(engine, userId) {
    engine.assertNotPaused();
    engine.assertCurrentTurn(userId, GAME_PHASES.ACTION_REQUIRED);

    const pending = engine.state.pendingAction;
    if (!pending || pending.type !== 'BUY_OR_AUCTION') {
      throw new Error('Tidak ada properti yang dapat ditolak.');
    }

    const tile = getTileById(pending.tileId);
    if (!canStartPropertyAuction(engine.state, userId, tile.price)) {
      throw new Error(`Cannot start bid: at least 1 opponent must have cash above $${tile.price}.`);
    }

    const player = engine.state.players[userId];
    engine.state.pendingAction = null;
    engine.state.lastRollContext = null;
    engine.logActivity(`${player.name} menolak membeli ${tile.name}. Bank langsung memulai lelang wajib!`);

    AuctionManager.startPropertyAuction(engine, tile.id, {
      returnPhase: GAME_PHASES.TURN_END,
      queuedTileIds: [],
    });
    return engine.result();
  }

  static claimPendingRent(engine, creditorId) {
    engine.assertNotPaused();
    const pendingRent = engine.state.pendingRent;
    if (!pendingRent || pendingRent.claimed) {
      throw new Error('Tidak ada tagihan sewa yang dapat diklaim.');
    }
    if (pendingRent.creditorId !== creditorId) {
      throw new Error('Hanya pemilik properti yang berhak menagih sewa ini.');
    }

    pendingRent.claimed = true;
    const tile = getTileById(pendingRent.tileId);
    const previousPhase = engine.state.phase;
    const debtor = engine.state.players?.[pendingRent.debtorId];

    if (debtor?.activeEffects?.rentShield) {
      debtor.activeEffects.rentShield = false;
      const def = MISC_CARD_DEFS[MISC_CARD_TYPES.RENT_SHIELD];
      engine.logActivity(
        `${debtor.name}'s armed ${def.name} blocked $${pendingRent.amount} claimed rent on ${tile.name}!`
      );
      engine.emit(SOCKET_EVENTS.MISC_CARD_USED, {
        userId: debtor.userId,
        playerName: debtor.name,
        cardType: MISC_CARD_TYPES.RENT_SHIELD,
        cardName: def.name,
        tileId: tile.id,
        savedAmount: pendingRent.amount,
        autoTriggered: true,
      });
      return engine.result();
    }

    engine.chargePlayer({
      debtorId: pendingRent.debtorId,
      creditorId: pendingRent.creditorId,
      amount: pendingRent.amount,
      reason: `Klaim Sewa ${tile.name}`,
      tileId: tile.id,
      returnPhase: previousPhase === GAME_PHASES.MOVING ? GAME_PHASES.TURN_END : previousPhase,
    });

    if (engine.state.phase !== GAME_PHASES.DEBT_RESOLUTION) {
      engine.emit(SOCKET_EVENTS.RENT_PAID, {
        debtorId: pendingRent.debtorId,
        creditorId: pendingRent.creditorId,
        tileId: pendingRent.tileId,
        amount: pendingRent.amount,
      });
    }
    return engine.result();
  }

  static buyBuilding(engine, userId, tileId) {
    engine.assertNotPaused();
    if (engine.state.currentTurnUserId !== userId) {
      throw new Error('You can only build houses or hotels during your own turn.');
    }
    if (engine.state.phase === GAME_PHASES.WAITING_ROLL) {
      throw new Error('Roll dice first before managing properties.');
    }
    if ([GAME_PHASES.MOVING, GAME_PHASES.AUCTION, GAME_PHASES.GAME_OVER].includes(engine.state.phase)) {
      throw new Error('Tidak dapat membangun bangunan saat fase bergerak atau lelang berlangsung.');
    }

    const check = canBuyBuilding(engine.state, userId, tileId);
    if (!check.ok) {
      throw new Error(check.reason);
    }

    const player = engine.state.players[userId];
    const prop = engine.state.properties[tileId];
    const tile = getTileById(tileId);
    engine.state.lastRollContext = null;

    player.cash -= check.cost;
    if (check.isHotelUpgrade) {
      prop.houses = 0;
      prop.hasHotel = true;
      engine.state.bank.housesLeft += check.housesPerHotel;
      engine.state.bank.hotelsLeft -= 1;
      engine.state.matchStats[userId].hotelsBuilt += 1;
      engine.logActivity(`${player.name} membangun Hotel di ${tile.name} ($${check.cost}).`);
    } else {
      prop.houses = (prop.houses || 0) + 1;
      engine.state.bank.housesLeft -= 1;
      engine.logActivity(`${player.name} membangun Rumah #${prop.houses} di ${tile.name} ($${check.cost}).`);
    }

    engine.emit(SOCKET_EVENTS.BUILDING_UPDATED, {
      userId,
      tileId,
      houses: prop.houses,
      hasHotel: prop.hasHotel,
      bank: { ...engine.state.bank },
    });
    return engine.result();
  }

  static startBuildingShortageAuction(engine, userId, { buildingType, tileId }) {
    engine.assertNotPaused();
    if (engine.state.currentTurnUserId !== userId) {
      throw new Error('You can only build houses or hotels during your own turn.');
    }
    if ([GAME_PHASES.MOVING, GAME_PHASES.AUCTION, GAME_PHASES.GAME_OVER].includes(engine.state.phase)) {
      throw new Error('Tidak dapat memulai lelang bangunan saat fase ini.');
    }
    if (!['HOUSE', 'HOTEL'].includes(buildingType)) {
      throw new Error('Tipe bangunan lelang harus HOUSE atau HOTEL.');
    }

    const stockLeft = buildingType === 'HOUSE' ? engine.state.bank.housesLeft : engine.state.bank.hotelsLeft;
    if (stockLeft <= 0) {
      throw new Error(`Stok ${buildingType} di Bank sudah habis.`);
    }

    const check = canBuyBuilding(engine.state, userId, tileId);
    if (!check.ok) {
      throw new Error(check.reason);
    }
    if ((buildingType === 'HOTEL' && !check.isHotelUpgrade) || (buildingType === 'HOUSE' && check.isHotelUpgrade)) {
      throw new Error('Petak yang dipilih tidak sesuai dengan tipe bangunan yang dilelang.');
    }

    // Verify at least 2 players are eligible to build this building type
    const eligibleBidders = engine
      .getActivePlayers()
      .filter((p) => {
        if (p.userId === userId) return true;
        return Object.keys(engine.state.properties).some((id) => {
          const res = canBuyBuilding(engine.state, p.userId, Number(id));
          return res.ok && (buildingType === 'HOTEL' ? res.isHotelUpgrade : !res.isHotelUpgrade);
        });
      })
      .map((p) => p.userId);

    if (eligibleBidders.length < 2) {
      throw new Error('Lelang kelangkaan bangunan hanya diperlukan jika minimal 2 pemain bersaing.');
    }

    AuctionManager.startBuildingAuction(engine, {
      buildingType,
      initialTargetTiles: { [userId]: tileId },
      eligibleUserIds: eligibleBidders,
      returnPhase: engine.state.phase,
    });
    return engine.result();
  }

  static sellBuilding(engine, userId, tileId, { liquidateAll = false } = {}) {
    engine.assertNotPaused();
    if (!isTurnOrDebtOwner(engine, userId)) {
      throw new Error('You can only sell houses or hotels during your own turn.');
    }
    if (engine.state.phase === GAME_PHASES.WAITING_ROLL) {
      throw new Error('Roll dice first before managing properties.');
    }
    if ([GAME_PHASES.MOVING, GAME_PHASES.AUCTION, GAME_PHASES.GAME_OVER].includes(engine.state.phase)) {
      throw new Error('Tidak dapat menjual bangunan saat fase bergerak atau lelang berlangsung.');
    }

    const check = canSellBuilding(engine.state, userId, tileId, { liquidateAll });
    if (!check.ok) {
      throw new Error(check.reason);
    }

    const player = engine.state.players[userId];
    const tile = getTileById(tileId);
    engine.state.lastRollContext = null;

    if (check.liquidateAll) {
      const groupIds = getGroupTileIds(tile.colourGroup);
      for (const id of groupIds) {
        const p = engine.state.properties[id];
        if (!p) continue;
        if (p.hasHotel) {
          engine.state.bank.hotelsLeft += 1;
        } else if ((p.houses || 0) > 0) {
          engine.state.bank.housesLeft += p.houses;
        }
        p.houses = 0;
        p.hasHotel = false;
        engine.emit(SOCKET_EVENTS.BUILDING_UPDATED, {
          userId,
          tileId: id,
          houses: 0,
          hasHotel: false,
          bank: { ...engine.state.bank },
        });
      }
      player.cash += check.refund;
      engine.logActivity(`${player.name} melikuidasi seluruh bangunan grup ${tile.colourGroup} senilai $${check.refund}.`);
    } else {
      const prop = engine.state.properties[tileId];
      if (check.isHotelDowngrade) {
        prop.hasHotel = false;
        prop.houses = check.housesPerHotel;
        engine.state.bank.hotelsLeft += 1;
        engine.state.bank.housesLeft -= check.housesPerHotel;
      } else {
        prop.houses = Math.max(0, (prop.houses || 0) - 1);
        engine.state.bank.housesLeft += 1;
      }
      player.cash += check.refund;
      engine.logActivity(`${player.name} menjual 1 bangunan di ${tile.name} dan menerima $${check.refund}.`);
      engine.emit(SOCKET_EVENTS.BUILDING_UPDATED, {
        userId,
        tileId,
        houses: prop.houses,
        hasHotel: prop.hasHotel,
        bank: { ...engine.state.bank },
      });
    }

    engine.tryAutoSettlePendingDebt(userId);
    return engine.result();
  }

  static mortgageProperty(engine, userId, tileId) {
    engine.assertNotPaused();
    if (!isTurnOrDebtOwner(engine, userId)) {
      throw new Error('You can only mortgage properties during your own turn.');
    }
    if (engine.state.phase === GAME_PHASES.WAITING_ROLL) {
      throw new Error('Roll dice first before managing properties.');
    }
    if ([GAME_PHASES.MOVING, GAME_PHASES.AUCTION, GAME_PHASES.GAME_OVER].includes(engine.state.phase)) {
      throw new Error('Tidak dapat menggadaikan properti saat fase ini.');
    }

    const tile = getTileById(tileId);
    const prop = engine.state.properties[tileId];
    const player = engine.state.players[userId];

    if (!tile || !prop || prop.ownerId !== userId) {
      throw new Error('Anda bukan pemilik properti ini.');
    }
    if (prop.isMortgaged) {
      throw new Error('Properti ini sudah dalam status gadai.');
    }
    if (tile.type === TILE_TYPES.SITE && hasBuildingsInGroup(engine.state.properties, tile.colourGroup)) {
      throw new Error('Jual seluruh bangunan di grup warna ini terlebih dahulu sebelum menggadaikan.');
    }

    prop.isMortgaged = true;
    prop.rentSurgeOwnerId = null;
    engine.state.lastRollContext = null;
    player.cash += tile.mortgageValue;
    engine.logActivity(`${player.name} menggadaikan ${tile.name} dan menerima $${tile.mortgageValue}.`);
    engine.emit(SOCKET_EVENTS.PROPERTY_MORTGAGED, {
      userId,
      tileId,
      isMortgaged: true,
      amount: tile.mortgageValue,
    });

    engine.tryAutoSettlePendingDebt(userId);
    return engine.result();
  }

  static unmortgageProperty(engine, userId, tileId) {
    engine.assertNotPaused();
    if (engine.state.currentTurnUserId !== userId) {
      throw new Error('You can only unmortgage properties during your own turn.');
    }
    if (engine.state.phase === GAME_PHASES.WAITING_ROLL) {
      throw new Error('Roll dice first before managing properties.');
    }
    if ([GAME_PHASES.MOVING, GAME_PHASES.AUCTION, GAME_PHASES.GAME_OVER].includes(engine.state.phase)) {
      throw new Error('Tidak dapat menebus gadai saat fase ini.');
    }

    const tile = getTileById(tileId);
    const prop = engine.state.properties[tileId];
    const player = engine.state.players[userId];

    if (!tile || !prop || prop.ownerId !== userId) {
      throw new Error('Anda bukan pemilik properti ini.');
    }
    if (!prop.isMortgaged) {
      throw new Error('Properti ini tidak sedang digadaikan.');
    }

    const totalCost = calculateUnmortgageCost(tile.mortgageValue, true);
    if (player.cash < totalCost) {
      throw new Error(`Uang tidak cukup. Biaya tebus gadai + bunga 10% adalah $${totalCost}.`);
    }

    player.cash -= totalCost;
    prop.isMortgaged = false;
    engine.state.lastRollContext = null;
    engine.logActivity(`${player.name} menebus gadai ${tile.name} seharga $${totalCost} (pokok + bunga 10%).`);
    engine.emit(SOCKET_EVENTS.PROPERTY_MORTGAGED, {
      userId,
      tileId,
      isMortgaged: false,
      amount: totalCost,
    });
    return engine.result();
  }

  static handleMortgagedPropertyTransfer(engine, recipientId, tileId) {
    const tile = getTileById(tileId);
    const recipient = engine.state.players[recipientId];
    const interest = calculateMortgageInterest(tile.mortgageValue);

    engine.state.pendingMortgageTransfers.push({
      tileId,
      recipientId,
      mortgageValue: tile.mortgageValue,
      interestPaid: interest,
    });

    if (recipient.cash >= interest) {
      recipient.cash -= interest;
      engine.logActivity(
        `${recipient.name} menerima properti tergadai ${tile.name} dan langsung membayar bunga 10% ($${interest}) ke Bank.`
      );
    } else {
      // Recipient lacks cash to pay immediate 10% transfer fee -> Debt Resolution to Bank
      engine.enterDebtResolution({
        debtorId: recipientId,
        creditorId: 'BANK',
        amount: interest,
        reason: `Bunga 10% penerimaan properti tergadai (${tile.name})`,
        tileId,
        returnPhase: engine.state.phase === GAME_PHASES.DEBT_RESOLUTION ? GAME_PHASES.TURN_END : engine.state.phase,
      });
    }
  }

  static resolveMortgageTransferDecision(engine, userId, tileId, { unmortgageNow }) {
    engine.assertNotPaused();
    const idx = engine.state.pendingMortgageTransfers.findIndex(
      (item) => item.tileId === tileId && item.recipientId === userId
    );
    if (idx === -1) {
      throw new Error('Tidak ada keputusan transfer gadai untuk properti ini.');
    }

    const item = engine.state.pendingMortgageTransfers[idx];
    const tile = getTileById(tileId);
    const prop = engine.state.properties[tileId];
    const player = engine.state.players[userId];

    if (unmortgageNow) {
      if (player.cash < item.mortgageValue) {
        throw new Error(`Uang tunai tidak cukup ($${item.mortgageValue}) untuk melunasi pokok gadai sekarang.`);
      }
      player.cash -= item.mortgageValue;
      prop.isMortgaged = false;
      engine.logActivity(
        `${player.name} langsung melunasi pokok gadai ${tile.name} ($${item.mortgageValue}) tanpa bunga tambahan.`
      );
      engine.emit(SOCKET_EVENTS.PROPERTY_MORTGAGED, {
        userId,
        tileId,
        isMortgaged: false,
        amount: item.mortgageValue,
      });
    } else {
      engine.logActivity(
        `${player.name} membiarkan ${tile.name} tetap tergadai (bunga 10% tambahan berlaku saat menebus nanti).`
      );
    }

    engine.state.pendingMortgageTransfers.splice(idx, 1);
    return engine.result();
  }

  static liquidateDebtAssets(
    engine,
    userId,
    { sellBuildingTileIds = [], mortgageTileIds = [] } = {}
  ) {
    engine.assertNotPaused();
    const debt = engine.state.pendingDebt;
    if (
      engine.state.phase !== GAME_PHASES.DEBT_RESOLUTION ||
      !debt ||
      debt.debtorId !== userId
    ) {
      throw new Error('Tidak sedang berada dalam fase penyelesaian utang.');
    }

    const sellIds = [...new Set((sellBuildingTileIds || []).map(Number).filter(Number.isInteger))];
    const mortgageIds = [...new Set((mortgageTileIds || []).map(Number).filter(Number.isInteger))];
    if (sellIds.length === 0 && mortgageIds.length === 0) {
      throw new Error('Pilih minimal satu bangunan atau properti untuk dilikuidasi.');
    }

    const player = engine.state.players[userId];
    const housesPerHotel = getHousesPerHotel(engine.state.mode);

    // Pass 1: Sell all buildings on selected tiles first
    for (const tileId of sellIds) {
      const tile = getTileById(tileId);
      const prop = engine.state.properties[tileId];
      if (!tile || !prop || prop.ownerId !== userId) {
        throw new Error('Properti tidak ditemukan atau bukan milik Anda.');
      }
      if (!prop.hasHotel && (prop.houses || 0) <= 0) {
        continue;
      }

      const buildingCount = prop.hasHotel ? housesPerHotel + 1 : prop.houses || 0;
      const refund = Math.floor((buildingCount * (tile.houseCost || 0)) / 2);

      if (prop.hasHotel) {
        engine.state.bank.hotelsLeft += 1;
      } else {
        engine.state.bank.housesLeft += prop.houses || 0;
      }
      prop.houses = 0;
      prop.hasHotel = false;
      player.cash += refund;

      engine.logActivity(`${player.name} menjual bangunan di ${tile.name} dan menerima $${refund}.`);
      engine.emit(SOCKET_EVENTS.BUILDING_UPDATED, {
        userId,
        tileId,
        houses: 0,
        hasHotel: false,
        bank: { ...engine.state.bank },
      });
    }

    // Pass 2: Mortgage selected properties (after buildings in group have been liquidated)
    for (const tileId of mortgageIds) {
      const tile = getTileById(tileId);
      const prop = engine.state.properties[tileId];
      if (!tile || !prop || prop.ownerId !== userId) {
        throw new Error('Properti tidak ditemukan atau bukan milik Anda.');
      }
      if (prop.isMortgaged) {
        throw new Error(`${tile.name} sudah dalam status gadai.`);
      }
      if (
        tile.type === TILE_TYPES.SITE &&
        hasBuildingsInGroup(engine.state.properties, tile.colourGroup)
      ) {
        throw new Error('Jual seluruh bangunan di grup warna ini terlebih dahulu sebelum menggadaikan.');
      }

      prop.isMortgaged = true;
      player.cash += tile.mortgageValue;
      engine.logActivity(`${player.name} menggadaikan ${tile.name} dan menerima $${tile.mortgageValue}.`);
      engine.emit(SOCKET_EVENTS.PROPERTY_MORTGAGED, {
        userId,
        tileId,
        isMortgaged: true,
        amount: tile.mortgageValue,
      });
    }

    engine.tryAutoSettlePendingDebt(userId);
    return engine.result();
  }
}
