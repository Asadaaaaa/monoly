import {
  GAME_PHASES,
  SOCKET_EVENTS,
  canBuyBuilding,
  getHousesPerHotel,
  getTileById,
} from '@monopoly/shared';

const AUCTION_INITIAL_MS = 15000;
const AUCTION_BID_RESET_MS = 10000;

export class AuctionManager {
  static startPropertyAuction(engine, tileId, { returnPhase = GAME_PHASES.TURN_END, queuedTileIds = [], previousOwnerId = null } = {}) {
    const tile = getTileById(tileId);
    const eligibleUserIds = engine.getActivePlayers().map((p) => p.userId);
    const now = engine.now();

    engine.state.phase = GAME_PHASES.AUCTION;
    engine.state.activeAuction = {
      type: 'PROPERTY',
      tileId,
      previousOwnerId,
      currentBid: 0,
      highestBidderId: null,
      passedUserIds: [],
      eligibleUserIds,
      deadline: now + AUCTION_INITIAL_MS,
      returnPhase,
      queuedTileIds: [...queuedTileIds],
    };

    engine.logActivity(
      previousOwnerId != null
        ? `Hostile Offer forced auction started for ${tile.name}!`
        : `Lelang Bank dimulai untuk ${tile.name}!`
    );
    engine.emit(SOCKET_EVENTS.AUCTION_STARTED, { ...engine.state.activeAuction });
    return engine.state.activeAuction;
  }

  static startBuildingAuction(
    engine,
    { buildingType, initialTargetTiles = {}, eligibleUserIds, returnPhase = GAME_PHASES.TURN_END }
  ) {
    const now = engine.now();
    engine.state.phase = GAME_PHASES.AUCTION;
    engine.state.activeAuction = {
      type: 'BUILDING',
      buildingType,
      targetTilesByUser: { ...initialTargetTiles },
      currentBid: 0,
      highestBidderId: null,
      passedUserIds: [],
      eligibleUserIds: [...eligibleUserIds],
      deadline: now + AUCTION_INITIAL_MS,
      returnPhase,
      queuedTileIds: [],
    };

    engine.logActivity(`Lelang kelangkaan stok Bank dimulai untuk 1 ${buildingType}!`);
    engine.emit(SOCKET_EVENTS.BUILDING_AUCTION_STARTED, { ...engine.state.activeAuction });
    return engine.state.activeAuction;
  }

  static placeBid(engine, userId, amount, { tileId } = {}) {
    engine.assertNotPaused();
    if (engine.state.phase !== GAME_PHASES.AUCTION || !engine.state.activeAuction) {
      throw new Error('Tidak ada lelang yang sedang berlangsung.');
    }

    const auction = engine.state.activeAuction;
    if (!auction.eligibleUserIds.includes(userId)) {
      throw new Error('Anda tidak terdaftar sebagai peserta lelang ini.');
    }
    if (auction.passedUserIds.includes(userId)) {
      throw new Error('Anda sudah mundur dari lelang ini.');
    }

    const numericAmount = Math.floor(Number(amount));
    if (!Number.isFinite(numericAmount) || numericAmount <= auction.currentBid) {
      throw new Error(`Tawaran harus lebih tinggi dari $${auction.currentBid}.`);
    }

    const player = engine.state.players[userId];
    if (!player || player.bankrupt || player.cash < numericAmount) {
      throw new Error('Uang tunai Anda tidak mencukupi untuk tawaran tersebut.');
    }

    if (auction.type === 'BUILDING') {
      const chosenTileId = tileId ?? auction.targetTilesByUser[userId] ?? this.findEligibleTileForUser(engine, userId, auction.buildingType);
      if (chosenTileId == null) {
        throw new Error('Anda tidak memiliki petak yang memenuhi syarat untuk bangunan ini.');
      }
      const check = canBuyBuilding({ ...engine.state, players: { ...engine.state.players, [userId]: { ...player, cash: 999999 } } }, userId, chosenTileId);
      if (!check.ok || (auction.buildingType === 'HOTEL' ? !check.isHotelUpgrade : check.isHotelUpgrade)) {
        throw new Error(check.reason || 'Petak tidak memenuhi syarat untuk tipe bangunan ini.');
      }
      auction.targetTilesByUser[userId] = chosenTileId;
    }

    auction.currentBid = numericAmount;
    auction.highestBidderId = userId;
    auction.deadline = engine.now() + AUCTION_BID_RESET_MS;

    engine.logActivity(`${player.name} menawar $${numericAmount}.`);
    engine.emit(SOCKET_EVENTS.AUCTION_UPDATED, { ...auction });

    const remainingBidders = auction.eligibleUserIds.filter((id) => !auction.passedUserIds.includes(id));
    if (remainingBidders.length === 1 && remainingBidders[0] === userId) {
      this.finalizeAuction(engine);
    }

    return engine.result();
  }

  static passBid(engine, userId) {
    engine.assertNotPaused();
    if (engine.state.phase !== GAME_PHASES.AUCTION || !engine.state.activeAuction) {
      throw new Error('Tidak ada lelang yang sedang berlangsung.');
    }

    const auction = engine.state.activeAuction;
    if (!auction.eligibleUserIds.includes(userId)) {
      throw new Error('Anda bukan peserta lelang ini.');
    }
    if (!auction.passedUserIds.includes(userId)) {
      auction.passedUserIds.push(userId);
    }

    const player = engine.state.players[userId];
    engine.logActivity(`${player.name} mundur dari lelang.`);
    engine.emit(SOCKET_EVENTS.AUCTION_UPDATED, { ...auction });

    const remaining = auction.eligibleUserIds.filter((id) => !auction.passedUserIds.includes(id));
    if (remaining.length === 0 || (remaining.length === 1 && auction.highestBidderId === remaining[0])) {
      this.finalizeAuction(engine);
    }

    return engine.result();
  }

  static findEligibleTileForUser(engine, userId, buildingType) {
    for (const idStr of Object.keys(engine.state.properties)) {
      const id = Number(idStr);
      const player = engine.state.players[userId];
      const check = canBuyBuilding(
        { ...engine.state, players: { ...engine.state.players, [userId]: { ...player, cash: 999999 } } },
        userId,
        id
      );
      if (check.ok && (buildingType === 'HOTEL' ? check.isHotelUpgrade : !check.isHotelUpgrade)) {
        return id;
      }
    }
    return null;
  }

  static finalizeAuction(engine) {
    const auction = engine.state.activeAuction;
    if (!auction) return engine.result();

    const winnerId = auction.highestBidderId;
    const winningBid = auction.currentBid;

    if (auction.type === 'PROPERTY') {
      const tile = getTileById(auction.tileId);
      if (auction.previousOwnerId != null) {
        const prevOwner = engine.state.players[auction.previousOwnerId];
        if (winnerId != null && winningBid > 0) {
          const winner = engine.state.players[winnerId];
          winner.cash -= winningBid;
          engine.state.matchStats[winnerId].auctionsWon += 1;
          if (winnerId !== auction.previousOwnerId) {
            if (prevOwner && !prevOwner.bankrupt) {
              prevOwner.cash += winningBid;
            }
            engine.state.properties[tile.id] = {
              ownerId: winnerId,
              houses: 0,
              hasHotel: false,
              isMortgaged: false,
              rentSurgeOwnerId: null,
              frozenByUserId: null,
            };
            engine.logActivity(
              `${winner.name} won hostile auction for ${tile.name} at $${winningBid} (paid to ${prevOwner?.name || 'owner'})!`
            );
            engine.emit(SOCKET_EVENTS.PROPERTY_BOUGHT, {
              userId: winnerId,
              tileId: tile.id,
              price: winningBid,
              viaAuction: true,
              viaHostileAuction: true,
            });
          } else {
            engine.logActivity(
              `${winner.name} defended ${tile.name} at hostile auction for $${winningBid}!`
            );
          }
        } else {
          engine.logActivity(
            `Hostile auction for ${tile.name} ended with no bids — ${prevOwner?.name || 'owner'} keeps it.`
          );
        }
      } else if (winnerId != null && winningBid > 0) {
        const winner = engine.state.players[winnerId];
        winner.cash -= winningBid;
        engine.state.properties[tile.id] = {
          ownerId: winnerId,
          houses: 0,
          hasHotel: false,
          isMortgaged: false,
          rentSurgeOwnerId: null,
          frozenByUserId: null,
        };
        engine.state.matchStats[winnerId].auctionsWon += 1;
        engine.logActivity(`${winner.name} memenangkan lelang ${tile.name} seharga $${winningBid}!`);
        engine.emit(SOCKET_EVENTS.PROPERTY_BOUGHT, {
          userId: winnerId,
          tileId: tile.id,
          price: winningBid,
          viaAuction: true,
        });
      } else {
        engine.logActivity(`Lelang ${tile.name} selesai tanpa penawar; properti tetap milik Bank.`);
      }

      engine.emit(SOCKET_EVENTS.AUCTION_ENDED, {
        type: 'PROPERTY',
        tileId: tile.id,
        winnerId,
        winningBid,
      });

      // If Bank seized queue has more properties (bankruptcy to Bank), start next auction immediately
      if (auction.queuedTileIds && auction.queuedTileIds.length > 0) {
        const nextTileId = auction.queuedTileIds.shift();
        this.startPropertyAuction(engine, nextTileId, {
          returnPhase: auction.returnPhase,
          queuedTileIds: auction.queuedTileIds,
        });
        return engine.result();
      }
    } else if (auction.type === 'BUILDING') {
      if (winnerId != null && winningBid > 0) {
        const winner = engine.state.players[winnerId];
        const targetTileId = auction.targetTilesByUser[winnerId];
        const prop = engine.state.properties[targetTileId];
        const housesPerHotel = getHousesPerHotel(engine.state.mode);
        winner.cash -= winningBid;

        if (auction.buildingType === 'HOTEL') {
          prop.houses = 0;
          prop.hasHotel = true;
          engine.state.bank.housesLeft += housesPerHotel;
          engine.state.bank.hotelsLeft -= 1;
          engine.state.matchStats[winnerId].hotelsBuilt += 1;
        } else {
          prop.houses = (prop.houses || 0) + 1;
          engine.state.bank.housesLeft -= 1;
        }
        engine.state.matchStats[winnerId].auctionsWon += 1;

        engine.emit(SOCKET_EVENTS.BUILDING_UPDATED, {
          userId: winnerId,
          tileId: targetTileId,
          houses: prop.houses,
          hasHotel: prop.hasHotel,
          bank: { ...engine.state.bank },
        });
      }

      engine.emit(SOCKET_EVENTS.AUCTION_ENDED, {
        type: 'BUILDING',
        buildingType: auction.buildingType,
        winnerId,
        winningBid,
      });
    }

    const returnPhase = auction.returnPhase || GAME_PHASES.TURN_END;
    engine.state.activeAuction = null;
    engine.state.phase = returnPhase;
    if (returnPhase === GAME_PHASES.TURN_END) {
      engine.refreshTurnDeadline();
    }
    return engine.result();
  }
}
