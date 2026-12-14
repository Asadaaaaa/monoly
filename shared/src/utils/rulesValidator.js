import {
  BOARD_TILES,
  STATION_IDS,
  TILE_TYPES,
  UTILITY_IDS,
  getGroupTileIds,
  getTileById,
} from '../constants/boardData.js';
import {
  GAME_MODES,
  JAIL_FINE,
  MORTGAGE_INTEREST_RATE,
  TIME_EXTEND_BASE_COST,
} from '../constants/gameConfig.js';

export function calculateTimeExtendCost(useNumber = 1) {
  const n = Math.max(1, Math.floor(Number(useNumber) || 1));
  let cost = TIME_EXTEND_BASE_COST;
  for (let i = 1; i < n; i += 1) {
    cost = Math.round((cost * 125) / 100);
  }
  return cost;
}

export function getPlayerTimeExtendCost(player) {
  const count = Math.max(0, Number(player?.timeExtendCount) || 0);
  return calculateTimeExtendCost(count + 1);
}

export function getTotalMiscCardCount(player) {
  return (player?.getOutOfJailCards || 0) + (player?.miscCards?.length || 0);
}

export function calculateJailFine(jailEntryNumber = 1) {
  const n = Math.max(1, Math.floor(Number(jailEntryNumber) || 1));
  let fine = JAIL_FINE;
  for (let i = 1; i < n; i += 1) {
    fine = Math.round((fine * 115) / 100);
  }
  return fine;
}

export function getPlayerJailFine(player) {
  if (!player) return JAIL_FINE;
  const count = Math.max(0, Number(player.jailCount) || 0);
  const entryNum = player.inJail ? Math.max(1, count) : count + 1;
  return calculateJailFine(entryNum);
}

export function getHousesPerHotel(mode) {
  return mode === GAME_MODES.SHORT ? 3 : 4;
}

export function getEffectiveLevel(propState, mode) {
  if (!propState) return 0;
  const housesPerHotel = getHousesPerHotel(mode);
  return propState.hasHotel ? housesPerHotel + 1 : (propState.houses || 0);
}

export function hasFullColourGroup(properties, ownerId, colourGroup) {
  const groupIds = getGroupTileIds(colourGroup);
  if (!groupIds.length || ownerId == null) return false;
  return groupIds.every((id) => properties?.[id]?.ownerId === ownerId);
}

export function hasMortgagedInGroup(properties, colourGroup) {
  const groupIds = getGroupTileIds(colourGroup);
  return groupIds.some((id) => Boolean(properties?.[id]?.isMortgaged));
}

export function hasBuildingsInGroup(properties, colourGroup) {
  const groupIds = getGroupTileIds(colourGroup);
  return groupIds.some((id) => {
    const p = properties?.[id];
    return Boolean(p && ((p.houses || 0) > 0 || p.hasHotel));
  });
}

export function canBuyBuilding(gameState, userId, tileId, { ignoreCash = false } = {}) {
  const tile = getTileById(tileId);
  if (!tile || tile.type !== TILE_TYPES.SITE) {
    return { ok: false, reason: 'Hanya properti tipe Site yang dapat dibangun.' };
  }
  const prop = gameState.properties?.[tileId];
  const player = gameState.players?.[userId];
  if (!player || player.bankrupt) {
    return { ok: false, reason: 'Pemain tidak aktif.' };
  }
  if (!prop || prop.ownerId !== userId) {
    return { ok: false, reason: 'Anda bukan pemilik properti ini.' };
  }
  if (prop.frozenByUserId != null) {
    return { ok: false, reason: 'This property is frozen and cannot be upgraded right now.' };
  }
  if (!hasFullColourGroup(gameState.properties, userId, tile.colourGroup)) {
    return { ok: false, reason: 'Anda harus memiliki seluruh grup warna terlebih dahulu.' };
  }
  if (hasMortgagedInGroup(gameState.properties, tile.colourGroup)) {
    return { ok: false, reason: 'Tidak bisa membangun selama ada properti tergadai di grup warna ini.' };
  }
  if (prop.hasHotel) {
    return { ok: false, reason: 'Properti ini sudah memiliki Hotel.' };
  }

  const mode = gameState.mode || GAME_MODES.STANDARD;
  const housesPerHotel = getHousesPerHotel(mode);
  const isHotelUpgrade = (prop.houses || 0) >= housesPerHotel;
  const cost = tile.houseCost;

  if (!ignoreCash && player.cash < cost) {
    return { ok: false, reason: 'Uang tunai tidak mencukupi.' };
  }
  if (isHotelUpgrade) {
    if ((gameState.bank?.hotelsLeft ?? 0) < 1) {
      return { ok: false, reason: 'Stok Hotel di Bank habis (maksimal 12).' };
    }
  } else if ((gameState.bank?.housesLeft ?? 0) < 1) {
    return { ok: false, reason: 'Stok Rumah di Bank habis (maksimal 32).' };
  }

  return { ok: true, isHotelUpgrade, cost, housesPerHotel };
}

export function canSellBuilding(gameState, userId, tileId, { liquidateAll = false } = {}) {
  const tile = getTileById(tileId);
  if (!tile || tile.type !== TILE_TYPES.SITE) {
    return { ok: false, reason: 'Hanya properti tipe Site yang memiliki bangunan.' };
  }
  const prop = gameState.properties?.[tileId];
  const player = gameState.players?.[userId];
  if (!player || player.bankrupt) {
    return { ok: false, reason: 'Pemain tidak aktif.' };
  }
  if (!prop || prop.ownerId !== userId) {
    return { ok: false, reason: 'Anda bukan pemilik properti ini.' };
  }
  if (!prop.hasHotel && (prop.houses || 0) <= 0) {
    return { ok: false, reason: 'Tidak ada bangunan di properti ini.' };
  }

  const mode = gameState.mode || GAME_MODES.STANDARD;
  const housesPerHotel = getHousesPerHotel(mode);

  if (liquidateAll) {
    const groupIds = getGroupTileIds(tile.colourGroup);
    let totalBuildings = 0;
    for (const id of groupIds) {
      const p = gameState.properties[id];
      if (!p) continue;
      totalBuildings += p.hasHotel ? housesPerHotel + 1 : (p.houses || 0);
    }
    const refund = Math.floor((totalBuildings * tile.houseCost) / 2);
    return { ok: true, liquidateAll: true, totalBuildings, refund, housesPerHotel };
  }

  const isHotelDowngrade = Boolean(prop.hasHotel);
  if (isHotelDowngrade && (gameState.bank?.housesLeft ?? 0) < housesPerHotel) {
    return {
      ok: false,
      reason: `Stok Rumah di Bank tidak cukup (${gameState.bank?.housesLeft ?? 0}/${housesPerHotel}) untuk memecah Hotel. Gunakan likuidasi penuh grup jika ingin menjual ke 0.`,
    };
  }

  const refund = Math.floor(tile.houseCost / 2);
  return { ok: true, isHotelDowngrade, refund, housesPerHotel };
}

export function calculateMortgageInterest(mortgageValue) {
  return Math.ceil(mortgageValue * MORTGAGE_INTEREST_RATE);
}

export function calculateUnmortgageCost(mortgageValue, includeInterest = true) {
  return mortgageValue + (includeInterest ? calculateMortgageInterest(mortgageValue) : 0);
}

export function calculateRent(gameState, tileId, diceTotal = 0, overrides = {}) {
  const tile = getTileById(tileId);
  const prop = gameState.properties?.[tileId];
  if (!tile || !prop || prop.ownerId == null || prop.isMortgaged || prop.frozenByUserId != null) {
    return 0;
  }
  const owner = gameState.players?.[prop.ownerId];
  if (!owner || owner.bankrupt) {
    return 0;
  }

  let baseRent = 0;

  if (tile.type === TILE_TYPES.SITE) {
    if (prop.hasHotel) {
      baseRent = tile.rent[5];
    } else if ((prop.houses || 0) > 0) {
      baseRent = tile.rent[prop.houses];
    } else {
      // Unimproved site: 2x if owner owns full group AND no site in group is mortgaged
      const ownsGroup = hasFullColourGroup(gameState.properties, prop.ownerId, tile.colourGroup);
      const anyMortgaged = hasMortgagedInGroup(gameState.properties, tile.colourGroup);
      baseRent = ownsGroup && !anyMortgaged ? tile.rent[0] * 2 : tile.rent[0];
    }
  } else if (tile.type === TILE_TYPES.STATION) {
    const ownedCount = STATION_IDS.filter(
      (id) => gameState.properties?.[id]?.ownerId === prop.ownerId
    ).length;
    const rawRent = tile.rent[Math.max(0, ownedCount - 1)] || 25;
    baseRent = rawRent * (overrides.stationMultiplier || 1);
  } else if (tile.type === TILE_TYPES.UTILITY) {
    if (overrides.utilityMultiplier) {
      baseRent = overrides.utilityMultiplier * diceTotal;
    } else {
      const ownedCount = UTILITY_IDS.filter(
        (id) => gameState.properties?.[id]?.ownerId === prop.ownerId
      ).length;
      const multiplier = ownedCount >= 2 ? 10 : 4;
      baseRent = multiplier * diceTotal;
    }
  }

  if (baseRent > 0 && prop.rentSurgeOwnerId != null && prop.rentSurgeOwnerId === prop.ownerId) {
    return baseRent * 2;
  }

  return baseRent;
}

export function canTradeProperty(gameState, userId, tileId) {
  const tile = getTileById(tileId);
  const prop = gameState.properties?.[tileId];
  if (!tile || !prop || prop.ownerId !== userId) {
    return false;
  }
  if (tile.type === TILE_TYPES.SITE && hasBuildingsInGroup(gameState.properties, tile.colourGroup)) {
    return false;
  }
  return true;
}

export function canStartPropertyAuction(gameState, buyerUserId, officialPrice) {
  const threshold = Number(officialPrice || 0);
  return Object.values(gameState?.players || {}).some(
    (p) => !p.bankrupt && p.userId !== buyerUserId && (p.cash || 0) > threshold
  );
}

export function calculateMaxLiquidity(gameState, userId) {
  const player = gameState.players?.[userId];
  if (!player || player.bankrupt) return 0;

  const mode = gameState.mode || GAME_MODES.STANDARD;
  const housesPerHotel = getHousesPerHotel(mode);
  let total = player.cash || 0;

  for (const tile of BOARD_TILES) {
    const prop = gameState.properties?.[tile.id];
    if (!prop || prop.ownerId !== userId) continue;
    if (tile.type === TILE_TYPES.SITE) {
      const buildingUnits = prop.hasHotel ? housesPerHotel + 1 : (prop.houses || 0);
      total += Math.floor((buildingUnits * tile.houseCost) / 2);
    }
    if (!prop.isMortgaged && tile.mortgageValue) {
      total += tile.mortgageValue;
    }
  }

  return total;
}

export function calculateNetWorth(gameState, userId) {
  const player = gameState.players?.[userId];
  if (!player) return 0;

  const mode = gameState.mode || GAME_MODES.STANDARD;
  const housesPerHotel = getHousesPerHotel(mode);
  let netWorth = player.cash || 0;

  for (const tile of BOARD_TILES) {
    const prop = gameState.properties?.[tile.id];
    if (!prop || prop.ownerId !== userId) continue;

    if (prop.isMortgaged) {
      netWorth += Math.floor((tile.price || 0) * 0.5);
    } else {
      netWorth += tile.price || 0;
    }

    if (tile.type === TILE_TYPES.SITE) {
      const buildingUnits = prop.hasHotel ? housesPerHotel + 1 : (prop.houses || 0);
      netWorth += buildingUnits * tile.houseCost;
    }
  }

  return netWorth;
}
