import { describe, expect, it } from 'vitest';
import { GAME_MODES, GAME_PHASES, getHousesPerHotel } from '@monopoly/shared';
import { GameEngine } from '../GameEngine.js';

describe('Debt Settlement, Bankruptcy & Short/TimeLimit Game Modes', () => {
  it('allows one-sided player cash transfers, and allows rent settlement via Cash + Empty Property', () => {
    const players = [
      { userId: 1, name: 'Alice', username: 'alice' },
      { userId: 2, name: 'Bob', username: 'bob' },
    ];
    const state = GameEngine.createInitialState({ players, mode: GAME_MODES.STANDARD });
    const engine = new GameEngine(state, { rng: () => [2, 2] });

    // One-way cash transfer allowed after rolling
    engine.state.phase = GAME_PHASES.TURN_END;
    engine.createTradeOffer(1, { toUserId: 2, offerCash: 200 });
    engine.respondTradeOffer(2, { accept: true });
    expect(engine.state.players[1].cash).toBe(1300);
    expect(engine.state.players[2].cash).toBe(1700);
    engine.state.players[1].cash = 1500;
    engine.state.players[2].cash = 1500;
    engine.state.phase = GAME_PHASES.WAITING_ROLL;

    // Alice owns Old Kent Road (empty) and has only $100 cash, owes Bob $2000 Mayfair hotel rent
    engine.state.players[1].cash = 100;
    engine.state.properties[1].ownerId = 1;
    engine.state.properties[39] = { ownerId: 2, houses: 0, hasHotel: true, isMortgaged: false };
    engine.state.properties[37] = { ownerId: 2, houses: 0, hasHotel: true, isMortgaged: false };
    engine.state.players[1].position = 35;

    engine.rollDice(1); // moves 35 + 4 = 39 (Mayfair, $2000 rent)
    expect(engine.state.phase).toBe(GAME_PHASES.DEBT_RESOLUTION);

    // Liquidity check blocks premature bankruptcy? Here max liquidity = 100 + 30 = 130 < 2000,
    // AND Alice can offer $100 + Old Kent Road to settle with Bob
    engine.createDebtSettlementOffer(1, { cashAmount: 100, propertyIds: [1] });
    engine.respondDebtSettlement(2, { accept: true });

    expect(engine.state.phase).toBe(GAME_PHASES.TURN_END);
    expect(engine.state.players[1].cash).toBe(0);
    expect(engine.state.properties[1].ownerId).toBe(2);
    expect(engine.state.players[2].cash).toBe(1600);
  });

  it('handles Bankruptcy to Bank (seized auction queue) vs Bankruptcy to Creditor', () => {
    const players = [
      { userId: 1, name: 'Alice', username: 'alice' },
      { userId: 2, name: 'Bob', username: 'bob' },
      { userId: 3, name: 'Charlie', username: 'charlie' },
    ];
    const state = GameEngine.createInitialState({ players, mode: GAME_MODES.STANDARD });
    const engine = new GameEngine(state, { rng: () => [1, 1] });

    // Alice owes Bank $200 with $10 cash and owns Old Kent Road (mort 30 -> liquidity 40 < 200)
    engine.state.players[1].cash = 10;
    engine.state.properties[1] = { ownerId: 1, houses: 0, hasHotel: false, isMortgaged: false };
    engine.state.players[1].getOutOfJailCardEntries = [{ deck: 'chance', cardId: 9 }];
    engine.state.players[1].getOutOfJailCards = 1;
    engine.enterDebtResolution({ debtorId: 1, creditorId: 'BANK', amount: 200, reason: 'Income Tax' });

    engine.declareBankruptcy(1);
    expect(engine.state.players[1].bankrupt).toBe(true);
    expect(engine.state.decks.chance.at(-1)).toBe(9);
    // Bank immediately auctions seized deed #1
    expect(engine.state.phase).toBe(GAME_PHASES.AUCTION);
    expect(engine.state.activeAuction.tileId).toBe(1);
    engine.placeBid(2, 50);
    engine.passBid(3);
    expect(engine.state.properties[1].ownerId).toBe(2);
  });

  it('runs SHORT mode: 2 paid initial deeds, 3-house Hotel, ends immediately on 2nd bankruptcy after creditor transfer', () => {
    const players = [
      { userId: 1, name: 'Alice', username: 'alice' },
      { userId: 2, name: 'Bob', username: 'bob' },
      { userId: 3, name: 'Charlie', username: 'charlie' },
    ];
    const state = GameEngine.createInitialState({ players, mode: GAME_MODES.SHORT });
    const engine = new GameEngine(state);

    expect(getHousesPerHotel(state.mode)).toBe(3);
    for (const uid of [1, 2, 3]) {
      const owned = Object.values(state.properties).filter((p) => p.ownerId === uid);
      expect(owned).toHaveLength(2);
      expect(state.players[uid].cash).toBeLessThan(1500);
    }

    // 1st bankrupt (Alice -> Bank)
    engine.state.players[1].cash = 0;
    for (const p of Object.values(engine.state.properties)) {
      if (p.ownerId === 1) p.ownerId = null;
    }
    engine.enterDebtResolution({ debtorId: 1, creditorId: 'BANK', amount: 200, reason: 'Tax' });
    engine.declareBankruptcy(1);
    expect(engine.state.phase).not.toBe(GAME_PHASES.GAME_OVER);

    // 2nd bankrupt (Bob -> Charlie) -> Charlie receives Bob's assets FIRST, then game ends immediately!
    engine.state.players[2].cash = 20;
    for (const p of Object.values(engine.state.properties)) {
      if (p.ownerId === 2) p.ownerId = null;
    }
    engine.state.properties[39] = { ownerId: 2, houses: 0, hasHotel: false, isMortgaged: false };
    engine.enterDebtResolution({ debtorId: 2, creditorId: 3, amount: 500, reason: 'Rent' });
    engine.declareBankruptcy(2);

    expect(engine.state.phase).toBe(GAME_PHASES.GAME_OVER);
    expect(engine.state.properties[39].ownerId).toBe(3); // Charlie received Mayfair first!
    expect(engine.state.endReason).toBe('SHORT_SECOND_BANKRUPT');
    expect(engine.state.rankings[0].userId).toBe(3);
  });

  it('runs TIME_LIMIT mode: 2 paid initial deeds, 4-house Hotel, and finishes on expiry ranked by net worth', () => {
    const players = [
      { userId: 1, name: 'Alice', username: 'alice' },
      { userId: 2, name: 'Bob', username: 'bob' },
    ];
    const state = GameEngine.createInitialState({
      players,
      mode: GAME_MODES.TIME_LIMIT,
      settings: { timeLimitMinutes: 15 },
      now: 1_000_000,
    });
    const engine = new GameEngine(state);

    expect(getHousesPerHotel(state.mode)).toBe(4);
    expect(state.gameDeadline).toBe(1_000_000 + 15 * 60 * 1000);
    for (const uid of [1, 2]) {
      const owned = Object.values(state.properties).filter((p) => p.ownerId === uid);
      expect(owned).toHaveLength(2);
    }

    engine.state.players[2].cash += 3000;
    engine.handleTimeLimitExpired();
    expect(engine.state.phase).toBe(GAME_PHASES.GAME_OVER);
    expect(engine.state.winnerId).toBe(2);
  });

  it('liquidates batch buildings and mortgages during debt resolution and settles debt automatically', () => {
    const players = [
      { userId: 1, name: 'Alice', username: 'alice' },
      { userId: 2, name: 'Bob', username: 'bob' },
    ];
    const state = GameEngine.createInitialState({ players, mode: GAME_MODES.STANDARD });
    const engine = new GameEngine(state);

    // Mediterranean (houseCost 50, mort 30) with 2 houses -> sell refund 50 + mort 30 = 80
    // Baltic (houseCost 50, mort 30) with 0 houses -> mort 30
    engine.state.players[1].cash = 100;
    engine.state.properties[1] = { ownerId: 1, houses: 2, hasHotel: false, isMortgaged: false };
    engine.state.properties[3] = { ownerId: 1, houses: 0, hasHotel: false, isMortgaged: false };

    engine.enterDebtResolution({ debtorId: 1, creditorId: 'BANK', amount: 200, reason: 'Income Tax' });
    engine.liquidateDebtAssets(1, { sellBuildingTileIds: [1], mortgageTileIds: [1, 3] });

    // 100 + 50 (2 houses) + 30 + 30 = 210 -> auto-pays 200 -> 10 cash left
    expect(engine.state.phase).toBe(GAME_PHASES.TURN_END);
    expect(engine.state.players[1].cash).toBe(10);
    expect(engine.state.properties[1].houses).toBe(0);
    expect(engine.state.properties[1].isMortgaged).toBe(true);
    expect(engine.state.properties[3].isMortgaged).toBe(true);
  });

  it('allows Make Offering with built properties, mortgaged properties, and Misc cards, and sets negative cash on forced bankruptcy', () => {
    const players = [
      { userId: 1, name: 'Alice', username: 'alice' },
      { userId: 2, name: 'Bob', username: 'bob' },
      { userId: 3, name: 'Charlie', username: 'charlie' },
    ];
    const state = GameEngine.createInitialState({ players, mode: GAME_MODES.STANDARD });
    const engine = new GameEngine(state);

    engine.state.players[1].cash = 50;
    engine.state.players[1].getOutOfJailCardEntries = [{ deck: 'chance', cardId: 9 }];
    engine.state.players[1].getOutOfJailCards = 1;
    engine.state.properties[6] = { ownerId: 1, houses: 2, hasHotel: false, isMortgaged: false };
    engine.state.properties[8] = { ownerId: 1, houses: 0, hasHotel: false, isMortgaged: true };

    engine.enterDebtResolution({ debtorId: 1, creditorId: 2, amount: 800, reason: 'Rent' });
    engine.createDebtSettlementOffer(1, {
      cashAmount: 50,
      propertyIds: [6, 8],
      jailCardCount: 1,
    });
    engine.respondDebtSettlement(2, { accept: true });

    expect(engine.state.properties[6].ownerId).toBe(2);
    expect(engine.state.properties[6].houses).toBe(2);
    expect(engine.state.properties[8].ownerId).toBe(2);
    expect(engine.state.properties[8].isMortgaged).toBe(true);
    expect(engine.state.players[2].getOutOfJailCards).toBe(1);
    expect(engine.state.players[1].getOutOfJailCards).toBe(0);

    // Voluntary bankruptcy on Charlie sets negative cash
    engine.state.players[3].cash = 40;
    engine.enterDebtResolution({ debtorId: 3, creditorId: 2, amount: 250, reason: 'Rent' });
    engine.declareBankruptcy(3, { force: true });
    expect(engine.state.players[3].bankrupt).toBe(true);
    expect(engine.state.players[3].cash).toBe(-210);
  });
});
