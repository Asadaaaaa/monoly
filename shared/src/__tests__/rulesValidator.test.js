import { describe, expect, it } from 'vitest';
import {
  BOARD_TILES,
  CHANCE_CARDS,
  COMMUNITY_CHEST_CARDS,
  GAME_MODES,
  MISC_CARD_DEFS,
  MISC_CARD_TYPES,
  TACTICAL_CHANCE_CARDS,
  TACTICAL_CHEST_CARDS,
  TACTICAL_MISC_CARD_TYPES,
  TITLE_DEED_IDS,
  calculateJailFine,
  calculateMaxLiquidity,
  calculateNetWorth,
  calculateRent,
  calculateTimeExtendCost,
  canBuyBuilding,
  canSellBuilding,
  getDeckCardById,
  getHousesPerHotel,
  getPlayerJailFine,
  getPlayerTimeExtendCost,
} from '../index.js';

function makeBaseState(mode = GAME_MODES.STANDARD) {
  const properties = {};
  for (const id of TITLE_DEED_IDS) {
    properties[id] = { ownerId: null, houses: 0, hasHotel: false, isMortgaged: false };
  }
  return {
    mode,
    bank: { housesLeft: 32, hotelsLeft: 12 },
    players: {
      1: { userId: 1, cash: 1500, bankrupt: false },
      2: { userId: 2, cash: 1500, bankrupt: false },
    },
    properties,
  };
}

describe('@monopoly/shared static data & rulesValidator', () => {
  it('contains 40 authentic UK board tiles, 28 deeds, and 16+16 cards', () => {
    expect(BOARD_TILES).toHaveLength(40);
    expect(BOARD_TILES[0].name).toBe('GO');
    expect(BOARD_TILES[39].name).toBe('Boardwalk');
    expect(TITLE_DEED_IDS).toHaveLength(28);
    expect(CHANCE_CARDS).toHaveLength(16);
    expect(COMMUNITY_CHEST_CARDS).toHaveLength(16);
  });

  it('requires 3 houses per hotel in SHORT mode and 4 houses in STANDARD and TIME_LIMIT', () => {
    expect(getHousesPerHotel(GAME_MODES.SHORT)).toBe(3);
    expect(getHousesPerHotel(GAME_MODES.STANDARD)).toBe(4);
    expect(getHousesPerHotel(GAME_MODES.TIME_LIMIT)).toBe(4);
  });

  it('computes 2x monopoly rent on unimproved sites unless any site in group is mortgaged, and preserves 2x when sibling has houses', () => {
    const state = makeBaseState();
    state.properties[1].ownerId = 1; // Old Kent Road (base $2)
    expect(calculateRent(state, 1)).toBe(2);

    state.properties[3].ownerId = 1; // Whitechapel Road (completes Brown group)
    expect(calculateRent(state, 1)).toBe(4);

    // Sibling gets 1 house -> Old Kent Road (still unimproved) STILL gets 2x ($4)
    state.properties[3].houses = 1;
    expect(calculateRent(state, 1)).toBe(4);
    expect(calculateRent(state, 3)).toBe(20);

    // If sibling is mortgaged -> Old Kent Road drops back to 1x ($2)
    state.properties[3].houses = 0;
    state.properties[3].isMortgaged = true;
    expect(calculateRent(state, 1)).toBe(2);
    expect(calculateRent(state, 3)).toBe(0);
  });

  it('computes Station and Utility rents accurately', () => {
    const state = makeBaseState();
    state.properties[5].ownerId = 1;
    expect(calculateRent(state, 5)).toBe(25);
    state.properties[15].ownerId = 1;
    state.properties[25].ownerId = 1;
    expect(calculateRent(state, 5)).toBe(100);
    expect(calculateRent(state, 5, 0, { stationMultiplier: 2 })).toBe(200);

    state.properties[12].ownerId = 2; // Electric Company
    expect(calculateRent(state, 12, 7)).toBe(28);
    state.properties[28].ownerId = 2; // Water Works
    expect(calculateRent(state, 12, 7)).toBe(70);
  });

  it('allows direct multi-house building on a single property and enforces Bank house requirements for hotel breakdown', () => {
    const state = makeBaseState(GAME_MODES.STANDARD);
    state.properties[1].ownerId = 1;
    state.properties[3].ownerId = 1;

    expect(canBuyBuilding(state, 1, 1).ok).toBe(true);
    state.properties[1].houses = 1;
    // Can build 2nd, 3rd, 4th house directly on tile 1 even if tile 3 has 0 houses
    expect(canBuyBuilding(state, 1, 1).ok).toBe(true);

    state.properties[1].houses = 4;
    // In STANDARD, 4 houses allows Hotel upgrade
    expect(canBuyBuilding(state, 1, 1).isHotelUpgrade).toBe(true);

    // Hotel breakdown blocked if Bank has < 4 houses
    state.properties[1].houses = 0;
    state.properties[1].hasHotel = true;
    state.bank.housesLeft = 3;
    expect(canSellBuilding(state, 1, 1).ok).toBe(false);
    expect(canSellBuilding(state, 1, 1, { liquidateAll: true }).ok).toBe(true);
  });

  it('computes max liquidity and Short/TimeLimit net worth accurately', () => {
    const state = makeBaseState(GAME_MODES.SHORT);
    state.players[1].cash = 500;
    state.properties[1] = { ownerId: 1, houses: 0, hasHotel: true, isMortgaged: false }; // price 60, house 50, mort 30, hotel=4*50=200
    state.properties[3] = { ownerId: 1, houses: 0, hasHotel: false, isMortgaged: true }; // price 60, mortgaged

    // Liquidity = 500 + (4*50 / 2) + 30 = 630
    expect(calculateMaxLiquidity(state, 1)).toBe(630);
    // NetWorth = 500 + 60 + 200 + 30 = 790
    expect(calculateNetWorth(state, 1)).toBe(790);
  });

  it('compounds jail bail by +15% on each subsequent jail entry', () => {
    expect(calculateJailFine(1)).toBe(50);
    expect(calculateJailFine(2)).toBe(58);
    expect(calculateJailFine(3)).toBe(67);
    expect(calculateJailFine(4)).toBe(77);

    expect(getPlayerJailFine({ inJail: false, jailCount: 0 })).toBe(50);
    expect(getPlayerJailFine({ inJail: true, jailCount: 1 })).toBe(50);
    expect(getPlayerJailFine({ inJail: false, jailCount: 1 })).toBe(58);
    expect(getPlayerJailFine({ inJail: true, jailCount: 2 })).toBe(58);
    expect(getPlayerJailFine({ inJail: true, jailCount: 3 })).toBe(67);
  });

  it('compounds thinking time extension cost globally by +25% and exposes tactical Misc deck definitions', () => {
    expect(calculateTimeExtendCost(1)).toBe(20);
    expect(calculateTimeExtendCost(2)).toBe(25);
    expect(calculateTimeExtendCost(3)).toBe(31);
    expect(calculateTimeExtendCost(4)).toBe(39);
    expect(calculateTimeExtendCost(5)).toBe(49);

    expect(getPlayerTimeExtendCost({ timeExtendCount: 0 })).toBe(20);
    expect(getPlayerTimeExtendCost({ timeExtendCount: 2 })).toBe(31);

    expect(TACTICAL_MISC_CARD_TYPES).toHaveLength(11);
    expect(TACTICAL_MISC_CARD_TYPES).not.toContain('EXTRA_TIME');
    expect(TACTICAL_CHANCE_CARDS).toHaveLength(6);
    expect(TACTICAL_CHEST_CARDS).toHaveLength(5);
    expect(MISC_CARD_DEFS[MISC_CARD_TYPES.RENT_SHIELD].name).toBe('Rent Shield');
    expect(getDeckCardById('chance', 16).miscCardType).toBe(MISC_CARD_TYPES.DICE_REROLL);
    expect(getDeckCardById('communityChest', 19).miscCardType).toBe(MISC_CARD_TYPES.DOUBLE_GO);
  });

  it('applies Rent Surge 2x, Property Freeze ($0 rent & build block), and Free House cash bypass', () => {
    const state = makeBaseState(GAME_MODES.STANDARD);
    state.players[1].cash = 0;
    state.properties[1] = {
      ownerId: 1,
      houses: 0,
      hasHotel: false,
      isMortgaged: false,
      rentSurgeOwnerId: 1,
      frozenByUserId: null,
    };
    state.properties[3] = {
      ownerId: 1,
      houses: 0,
      hasHotel: false,
      isMortgaged: false,
      rentSurgeOwnerId: null,
      frozenByUserId: null,
    };

    // Normal colour set = $4 -> 2x surge = $8
    expect(calculateRent(state, 1)).toBe(8);
    expect(canBuyBuilding(state, 1, 1).ok).toBe(false);
    expect(canBuyBuilding(state, 1, 1, { ignoreCash: true }).ok).toBe(true);

    // Frozen -> $0 rent & cannot build even with Free House
    state.properties[1].frozenByUserId = 2;
    expect(calculateRent(state, 1)).toBe(0);
    expect(canBuyBuilding(state, 1, 1, { ignoreCash: true }).ok).toBe(false);
  });
});
