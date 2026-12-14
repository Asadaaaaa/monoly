import { describe, expect, it } from 'vitest';
import { GAME_MODES, GAME_PHASES } from '@monopoly/shared';
import { GameEngine } from '../GameEngine.js';

function createEngine() {
  const players = [
    { userId: 1, name: 'Alice', username: 'alice' },
    { userId: 2, name: 'Bob', username: 'bob' },
  ];
  const state = GameEngine.createInitialState({ players, mode: GAME_MODES.STANDARD });
  return new GameEngine(state, { rng: () => [1, 2], now: () => 1_700_000_000_000 });
}

describe('Buildings, Bank Stock Scarcity & Mortgaged Property Transfer Rules', () => {
  it('enforces Bank stock caps, hotel breakdown house requirement, and building shortage auctions', () => {
    const engine = createEngine();
    engine.state.phase = GAME_PHASES.TURN_END;
    engine.state.properties[1].ownerId = 1;
    engine.state.properties[3].ownerId = 1;
    engine.state.properties[6].ownerId = 2;
    engine.state.properties[8].ownerId = 2;
    engine.state.properties[9].ownerId = 2;

    // Give Alice 4 houses each and upgrade to Hotels
    engine.state.properties[1].houses = 4;
    engine.state.properties[3].houses = 4;
    engine.state.bank.housesLeft = 3; // < 4 houses left in Bank

    engine.buyBuilding(1, 1); // upgrades to Hotel, returning 4 houses -> housesLeft = 7
    expect(engine.state.properties[1].hasHotel).toBe(true);
    expect(engine.state.bank.housesLeft).toBe(7);
    expect(engine.state.bank.hotelsLeft).toBe(11);

    // Now reduce Bank housesLeft to 2 and test hotel downgrade blocked
    engine.state.bank.housesLeft = 2;
    expect(() => engine.sellBuilding(1, 1)).toThrow(/Stok Rumah/);
    // Full group liquidation still works
    engine.sellBuilding(1, 1, { liquidateAll: true });
    expect(engine.state.properties[1].hasHotel).toBe(false);
    expect(engine.state.properties[3].houses).toBe(0);

    // Building shortage auction when >=2 players compete for remaining scarce house
    engine.state.bank.housesLeft = 1;
    const res = engine.startBuildingShortageAuction(1, { buildingType: 'HOUSE', tileId: 1 });
    expect(res.events.some((e) => e.event === 'building:auction_started')).toBe(true);
    expect(engine.state.phase).toBe(GAME_PHASES.AUCTION);

    engine.placeBid(2, 65, { tileId: 6 });
    engine.passBid(1);
    expect(engine.state.properties[6].houses).toBe(1);
    expect(engine.state.players[2].cash).toBe(1435);
    expect(engine.state.bank.housesLeft).toBe(0);
  });

  it('charges immediate 10% on mortgaged property transfer and another 10% if kept mortgaged for later redemption', () => {
    const engine = createEngine();
    // Old Kent Road mortgage value = $30 -> 10% = $3
    // Whitechapel Road mortgage value = $30 -> 10% = $3
    engine.state.properties[1] = { ownerId: 1, houses: 0, hasHotel: false, isMortgaged: true };
    engine.state.properties[3] = { ownerId: 1, houses: 0, hasHotel: false, isMortgaged: true };
    engine.state.properties[5] = { ownerId: 2, houses: 0, hasHotel: false, isMortgaged: false };

    // Bob's turn (after rolling): Bob trades Railroad for Alice's two mortgaged Brown deeds
    engine.state.currentTurnUserId = 2;
    engine.state.phase = GAME_PHASES.TURN_END;
    engine.createTradeOffer(2, {
      toUserId: 1,
      offerProperties: [5],
      requestProperties: [1, 3],
    });
    engine.respondTradeOffer(1, { accept: true });

    // Bob must immediately pay 10% ($3 + $3 = $6) upon receiving the two mortgaged deeds
    expect(engine.state.players[2].cash).toBe(1500 - 6);
    expect(engine.state.pendingMortgageTransfers).toHaveLength(2);

    // Decision 1: Unmortgage Mediterranean Ave NOW -> pays ONLY principal $30 (no extra 10%)
    engine.resolveMortgageTransferDecision(2, 1, { unmortgageNow: true });
    expect(engine.state.properties[1].isMortgaged).toBe(false);
    expect(engine.state.players[2].cash).toBe(1494 - 30);

    // Decision 2: Leave Baltic Ave mortgaged -> later unmortgage MUST pay principal + 10% ($33)
    engine.resolveMortgageTransferDecision(2, 3, { unmortgageNow: false });
    expect(engine.state.properties[3].isMortgaged).toBe(true);
    engine.unmortgageProperty(2, 3);
    expect(engine.state.properties[3].isMortgaged).toBe(false);
    expect(engine.state.players[2].cash).toBe(1464 - 33);
  });

  it('blocks non-turn player from building, selling, mortgaging, unmortgaging, and creating trades while allowing debt liquidation and trade response', () => {
    const engine = createEngine();
    // Alice (userId 1) is currentTurnUserId
    engine.state.properties[6] = { ownerId: 2, houses: 1, hasHotel: false, isMortgaged: false };
    engine.state.properties[8] = { ownerId: 2, houses: 1, hasHotel: false, isMortgaged: false };
    engine.state.properties[9] = { ownerId: 2, houses: 1, hasHotel: false, isMortgaged: false };
    engine.state.properties[5] = { ownerId: 2, houses: 0, hasHotel: false, isMortgaged: false };
    engine.state.properties[11] = { ownerId: 2, houses: 0, hasHotel: false, isMortgaged: true };
    engine.state.properties[1] = { ownerId: 1, houses: 0, hasHotel: false, isMortgaged: false };

    // Bob (userId 2, off-turn) cannot build, sell, mortgage, unmortgage, or create trade
    expect(() => engine.buyBuilding(2, 6)).toThrow(/own turn/i);
    expect(() => engine.sellBuilding(2, 6)).toThrow(/own turn/i);
    expect(() => engine.mortgageProperty(2, 5)).toThrow(/own turn/i);
    expect(() => engine.unmortgageProperty(2, 11)).toThrow(/own turn/i);
    expect(() =>
      engine.createTradeOffer(2, { toUserId: 1, offerProperties: [5], requestProperties: [1] })
    ).toThrow(/own turn/i);

    // Alice (on-turn) must roll first before building or creating trade
    expect(() => engine.buyBuilding(1, 1)).toThrow(/Roll dice first/i);
    expect(() =>
      engine.createTradeOffer(1, { toUserId: 2, offerProperties: [1], requestProperties: [5] })
    ).toThrow(/Roll dice first/i);

    // After rolling (TURN_END): Alice creates trade -> Bob (off-turn recipient) CAN respond
    engine.state.phase = GAME_PHASES.TURN_END;
    engine.createTradeOffer(1, { toUserId: 2, offerProperties: [1], requestProperties: [5] });
    const res = engine.respondTradeOffer(2, { accept: false });
    expect(res.events.some((e) => e.event === 'trade:resolved')).toBe(true);

    // If Bob is in DEBT_RESOLUTION (with $0 cash owing $150), Bob CAN sell buildings & mortgage to pay debt
    engine.state.players[2].cash = 0;
    engine.enterDebtResolution({
      debtorId: 2,
      creditorId: 1,
      amount: 150,
      reason: 'Card Debt',
    });
    engine.sellBuilding(2, 6);
    expect(engine.state.properties[6].houses).toBe(0);
    engine.mortgageProperty(2, 5);
    expect(engine.state.properties[5].isMortgaged).toBe(true);
  });
});
