import { describe, expect, it } from 'vitest';
import {
  GAME_MODES,
  GAME_PHASES,
  MISC_CARD_TYPES,
  MISC_FULL_HAND_CASH_BONUS,
  MISC_HAND_LIMIT,
  SOCKET_EVENTS,
} from '@monopoly/shared';
import { GameEngine } from '../GameEngine.js';
import { stepBotAction } from '../botPlayer.js';

function createEngine(rolls = [[1, 2]], opts = {}) {
  let i = 0;
  const rng = () => rolls[i++] || [1, 2];
  const players = opts.players || [
    { userId: 1, name: 'Alice', username: 'alice' },
    { userId: 2, name: 'Bob', username: 'bob' },
    { userId: 3, name: 'Charlie', username: 'charlie' },
  ];
  let nowVal = opts.now ?? 1_700_000_000_000;
  const state = GameEngine.createInitialState({
    players,
    mode: opts.mode || GAME_MODES.STANDARD,
    settings: opts.settings || {},
    now: nowVal,
  });
  const engine = new GameEngine(state, { rng, now: () => nowVal });
  return { engine, setNow: (v) => { nowVal = v; } };
}

function giveMiscCard(engine, userId, type, idSuffix = Math.random().toString(36).slice(2, 6)) {
  const card = { id: `test_${type}_${idSuffix}`, type, obtainedAt: 1_700_000_000_000 };
  engine.state.players[userId].miscCards.push(card);
  return card;
}

describe('Paid Thinking Time Extension & Expanded Tactical Misc Cards', () => {
  it('extends thinking time +30s with global +25% cost split evenly among active opponents, 3x/turn cap & debt support', () => {
    const { engine } = createEngine();
    const initialDeadline = engine.state.turnDeadline;

    // 1st click: $20 -> 2 opponents receive +$10 each
    const r1 = engine.extendTurnTime(1);
    const ev1 = r1.events.find((e) => e.event === SOCKET_EVENTS.TURN_TIME_EXTENDED);
    expect(ev1?.payload?.cost).toBe(20);
    expect(ev1?.payload?.perPlayer).toBe(10);
    expect(engine.state.players[1].cash).toBe(1480);
    expect(engine.state.players[2].cash).toBe(1510);
    expect(engine.state.players[3].cash).toBe(1510);
    expect(engine.state.turnDeadline).toBe(initialDeadline + 30_000);

    // 2nd click: $25 -> 2 opponents receive +$12 each ($1 remainder to Bank)
    engine.extendTurnTime(1);
    expect(engine.state.players[1].cash).toBe(1455);
    expect(engine.state.players[2].cash).toBe(1522);
    expect(engine.state.players[3].cash).toBe(1522);

    // 3rd click: $31 -> 2 opponents receive +$15 each
    engine.extendTurnTime(1);
    expect(engine.state.players[1].cash).toBe(1424);
    expect(engine.state.players[2].cash).toBe(1537);
    expect(engine.state.turnTimeExtensionsUsed).toBe(3);

    // 4th click in SAME turn blocked by 3x/turn cap
    expect(() => engine.extendTurnTime(1)).toThrow(/Maximum 3/i);

    // Next turn resets per-turn cap, keeps global player escalation -> $39!
    engine.state.phase = GAME_PHASES.TURN_END;
    engine.endTurn(1);
    engine.state.phase = GAME_PHASES.TURN_END;
    engine.endTurn(2);
    engine.state.phase = GAME_PHASES.TURN_END;
    engine.endTurn(3);
    expect(engine.state.currentTurnUserId).toBe(1);
    engine.extendTurnTime(1);
    expect(engine.state.players[1].cash).toBe(1424 - 39);

    // Allowed during DEBT_RESOLUTION for debtor (and insufficient cash blocked)
    engine.enterDebtResolution({
      debtorId: 2,
      creditorId: 'BANK',
      amount: 2000,
      reason: 'Heavy debt',
    });
    engine.state.players[2].cash = 50;
    engine.extendTurnTime(2); // costs $20 (Bob's first use) -> split between Alice & Charlie (+$10 each)
    expect(engine.state.players[2].cash).toBe(30);
    expect(() => engine.extendTurnTime(1)).toThrow(/resolving debt/i);

    engine.state.players[2].cash = 5;
    expect(() => engine.extendTurnTime(2)).toThrow(/Not enough cash/i);

    // Blocked when paused or during auction
    engine.pauseGame(1);
    expect(() => engine.extendTurnTime(2)).toThrow(/dijeda/i);
    engine.resumeGame(1, 1);
    engine.state.phase = GAME_PHASES.AUCTION;
    expect(() => engine.extendTurnTime(2)).toThrow(/auction/i);
  });

  it('grants tactical Misc cards on Free Parking & Chance/Chest with 3-card hand limit and respects tacticalMiscCards=false', () => {
    const { engine } = createEngine([[1, 2], [1, 2]]);
    // Alice lands on Free Parking (17 -> 20)
    engine.state.players[1].position = 17;
    const res = engine.rollDice(1);
    expect(engine.state.players[1].position).toBe(20);
    expect(engine.state.players[1].cash).toBe(1500);
    expect(engine.state.players[1].miscCards).toHaveLength(1);
    expect(res.events.some((e) => e.event === SOCKET_EVENTS.MISC_CARD_OBTAINED)).toBe(true);

    // Hand limit = 3 across GOOJF + tactical Misc cards
    giveMiscCard(engine, 1, MISC_CARD_TYPES.RENT_SHIELD, 'a');
    giveMiscCard(engine, 1, MISC_CARD_TYPES.DOUBLE_GO, 'b');
    expect(engine.state.players[1].miscCards).toHaveLength(MISC_HAND_LIMIT);

    // Landing on Chance tactical card when full -> +$50 consolation bonus
    engine.state.decks.chance = [16, 0, 1];
    engine.state.players[1].position = 4;
    engine.state.phase = GAME_PHASES.WAITING_ROLL;
    engine.rollDice(1); // 4 + 3 = 7 (Chance)
    expect(engine.state.players[1].miscCards).toHaveLength(MISC_HAND_LIMIT);
    expect(engine.state.players[1].cash).toBe(1500 + MISC_FULL_HAND_CASH_BONUS);

    // Disabled room setting: Free Parking stays strictly classic
    const { engine: classicEngine } = createEngine([[1, 2]], {
      settings: { tacticalMiscCards: false },
    });
    expect(classicEngine.state.decks.chance).toHaveLength(16);
    classicEngine.state.players[1].position = 17;
    classicEngine.rollDice(1);
    expect(classicEngine.state.players[1].miscCards).toHaveLength(0);
    expect(classicEngine.state.players[1].cash).toBe(1500);
  });

  it('supports Rent Shield (reactive & pre-armed) and Tax Exemption (Tax & Repairs)', () => {
    const { engine } = createEngine([[1, 2], [2, 2], [1, 1], [1, 2]]);
    engine.state.properties[3] = { ownerId: 2, houses: 0, hasHotel: false, isMortgaged: false };

    // 1. Reactive Rent Shield when landing on Baltic ($4)
    const shield1 = giveMiscCard(engine, 1, MISC_CARD_TYPES.RENT_SHIELD, 's1');
    engine.rollDice(1); // 0 + 3 = 3
    expect(engine.state.phase).toBe(GAME_PHASES.ACTION_REQUIRED);
    expect(engine.state.pendingAction?.type).toBe('MISC_REACTION');
    expect(engine.state.pendingAction?.canRentShield).toBe(true);

    engine.useMiscCard(1, { cardId: shield1.id });
    expect(engine.state.phase).toBe(GAME_PHASES.TURN_END);
    expect(engine.state.players[1].cash).toBe(1500);
    expect(engine.state.players[2].cash).toBe(1500);

    // 2. Pre-armed Rent Shield automatically blocks next landing rent
    const shield2 = giveMiscCard(engine, 1, MISC_CARD_TYPES.RENT_SHIELD, 's2');
    engine.useMiscCard(1, { cardId: shield2.id });
    expect(engine.state.players[1].activeEffects.rentShield).toBe(true);
    engine.endTurn(1);
    engine.state.phase = GAME_PHASES.TURN_END;
    engine.endTurn(2);
    engine.state.phase = GAME_PHASES.TURN_END;
    engine.endTurn(3);

    engine.state.properties[9] = { ownerId: 2, houses: 0, hasHotel: false, isMortgaged: false };
    engine.state.players[1].position = 5;
    engine.rollDice(1); // 5 + [2,2]=4 -> 9 (Connecticut Ave)
    expect(engine.state.players[1].activeEffects.rentShield).toBe(false);
    expect(engine.state.players[1].cash).toBe(1500);
    expect(engine.state.phase).toBe(GAME_PHASES.TURN_END);

    // 3. Reactive Tax Exemption on Income Tax ($200)
    const tax1 = giveMiscCard(engine, 1, MISC_CARD_TYPES.TAX_EXEMPTION, 't1');
    engine.endTurn(1); // extra turn from [2,2]!
    engine.state.players[1].position = 2;
    engine.rollDice(1); // 2 + [1,1]=2 -> 4 (Income Tax)
    expect(engine.state.pendingAction?.type).toBe('MISC_REACTION');
    expect(engine.state.pendingAction?.canTaxExemption).toBe(true);
    engine.useMiscCard(1, { cardId: tax1.id });
    expect(engine.state.players[1].cash).toBe(1500);

    // 4. Reactive Tax Exemption on Chance Street Repairs
    const tax2 = giveMiscCard(engine, 1, MISC_CARD_TYPES.TAX_EXEMPTION, 't2');
    engine.state.properties[1] = { ownerId: 1, houses: 3, hasHotel: false, isMortgaged: false };
    engine.endTurn(1); // another extra turn from [1,1]!
    engine.state.decks.chance = [12, 0]; // #12 General Repairs $25/house
    engine.state.players[1].position = 4;
    engine.rollDice(1); // 4 + [1,2]=3 -> 7 (Chance)
    expect(engine.state.pendingAction?.type).toBe('MISC_REACTION');
    expect(engine.state.pendingAction?.kind).toBe('REPAIRS');
    engine.useMiscCard(1, { cardId: tax2.id });
    expect(engine.state.players[1].cash).toBe(1500);
  });

  it('supports Dice Reroll (rolling back position & GO salary), Reverse Step & Teleport Pass (with GO)', () => {
    // 1. Dice Reroll rolls back pos 38->2 (Income/pass GO) to 38 and deducts $400 Double GO restoring buffer
    const { engine } = createEngine([
      [2, 2], // 38 -> 2 (+GO double $400)
      [1, 4], // reroll: 38 -> 3 (+GO double $400 -> lands Baltic unowned)
    ]);
    const dbl = giveMiscCard(engine, 1, MISC_CARD_TYPES.DOUBLE_GO, 'dg');
    const reroll1 = giveMiscCard(engine, 1, MISC_CARD_TYPES.DICE_REROLL, 'dr1');
    const reroll2 = giveMiscCard(engine, 1, MISC_CARD_TYPES.DICE_REROLL, 'dr2');
    engine.useMiscCard(1, { cardId: dbl.id });

    engine.state.players[1].position = 38;
    engine.rollDice(1); // lands on 2 (Chest), wait deck might draw anything so force Community Chest #15 (+$10? wait drawAndResolveCard clears lastRollContext!). Instead land on owned property at tile 2? Let's test from pos 37 + [2,2]=4 -> tile 1 (owned by Bob)!
    const { engine: e2 } = createEngine([
      [2, 2], // 37 -> 1 (Bob owns tile 1!)
      [1, 4], // reroll: 37 -> 2? Or [1,2] -> 0 GO!
    ]);
    const dbl2 = giveMiscCard(e2, 1, MISC_CARD_TYPES.DOUBLE_GO, 'dg2');
    const rA = giveMiscCard(e2, 1, MISC_CARD_TYPES.DICE_REROLL, 'rA');
    const rB = giveMiscCard(e2, 1, MISC_CARD_TYPES.DICE_REROLL, 'rB');
    e2.state.properties[1] = { ownerId: 2, houses: 0, hasHotel: false, isMortgaged: false };
    e2.state.players[1].position = 37;
    e2.useMiscCard(1, { cardId: dbl2.id });

    e2.rollDice(1); // 37 + 4 = 1 (passes GO +$400, DoubleGO consumed, triggers RENT MISC_REACTION!)
    expect(e2.state.players[1].cash).toBe(1900);
    expect(e2.state.players[1].activeEffects.doubleGo).toBe(false);
    expect(e2.state.pendingAction?.canDiceReroll).toBe(true);

    // Execute Dice Reroll -> rolls back to 37, cash back to 1500, DoubleGO restored, rerolls [1,4] -> pos 2... wait set 2nd roll to [1,2]=3 -> pos 0!
    e2.rng = () => [1, 2];
    e2.useMiscCard(1, { cardId: rA.id });
    expect(e2.state.players[1].position).toBe(0);
    expect(e2.state.players[1].cash).toBe(1900); // Double GO consumed on the reroll!
    // Cannot double-reroll in same turn
    expect(() => e2.useMiscCard(1, { cardId: rB.id })).toThrow(/after rolling/i);

    // 2. Reverse Step off Go To Jail (tile 30 -> -1 -> tile 29!)
    const { engine: e3 } = createEngine([[2, 2]]);
    const rev = giveMiscCard(e3, 1, MISC_CARD_TYPES.REVERSE_STEP, 'rev');
    e3.state.players[1].position = 26;
    e3.rollDice(1); // lands on 30 (Go To Jail) -> intercepted!
    expect(e3.state.players[1].inJail).toBe(false);
    expect(e3.state.pendingAction?.type).toBe('MISC_REACTION');
    expect(e3.state.pendingAction?.kind).toBe('GO_TO_JAIL');
    e3.useMiscCard(1, { cardId: rev.id, steps: 1 });
    expect(e3.state.players[1].inJail).toBe(false);
    expect(e3.state.players[1].position).toBe(29);
    expect(e3.state.phase).toBe(GAME_PHASES.ACTION_REQUIRED); // Marvin Gardens BUY_OR_AUCTION

    // 3. Teleport Pass to GO (#0) collects GO salary and blocks tile 30
    const { engine: e4 } = createEngine([[1, 2]]);
    const tp = giveMiscCard(e4, 1, MISC_CARD_TYPES.TELEPORT_PASS, 'tp');
    e4.state.players[1].position = 15;
    expect(() => e4.useMiscCard(1, { cardId: tp.id, targetTileId: 30 })).toThrow(/Go To Jail/i);
    e4.useMiscCard(1, { cardId: tp.id, targetTileId: 0 });
    expect(e4.state.players[1].position).toBe(0);
    expect(e4.state.players[1].cash).toBe(1700);
    expect(e4.state.phase).toBe(GAME_PHASES.TURN_END);
  });

  it('supports Free House ($0), 0% Unmortgage, Rent Surge 2x (1-round), Property Freeze (1-round) & Hostile Offer (25% off + Forced Auction)', () => {
    const { engine } = createEngine([[1, 2], [1, 2], [1, 2], [1, 1]]);
    engine.state.properties[1] = { ownerId: 1, houses: 0, hasHotel: false, isMortgaged: true };
    engine.state.properties[3] = { ownerId: 1, houses: 0, hasHotel: false, isMortgaged: false };
    engine.state.properties[6] = { ownerId: 2, houses: 0, hasHotel: false, isMortgaged: false };

    // Roll-first check for Free House & 0% Unmortgage
    const fh = giveMiscCard(engine, 1, MISC_CARD_TYPES.FREE_HOUSE, 'fh');
    const um = giveMiscCard(engine, 1, MISC_CARD_TYPES.INTEREST_FREE_UNMORTGAGE, 'um');
    expect(() => engine.useMiscCard(1, { cardId: fh.id, targetTileId: 3 })).toThrow(/Roll dice first/i);
    expect(() => engine.useMiscCard(1, { cardId: um.id, targetTileId: 1 })).toThrow(/Roll dice first/i);

    engine.rollDice(1); // moves 0 -> 3 (own Baltic) -> TURN_END
    // 0% Unmortgage pays $30 principal instead of $33
    engine.useMiscCard(1, { cardId: um.id, targetTileId: 1 });
    expect(engine.state.properties[1].isMortgaged).toBe(false);
    expect(engine.state.players[1].cash).toBe(1470);

    // Free House builds at $0 cash even when broke
    engine.state.players[1].cash = 0;
    engine.useMiscCard(1, { cardId: fh.id, targetTileId: 3 });
    expect(engine.state.properties[3].houses).toBe(1);
    expect(engine.state.players[1].cash).toBe(0);

    // Rent Surge 2x on Baltic ($20 -> $40) + Property Freeze on Bob's Oriental ($6 -> $0)
    const surge = giveMiscCard(engine, 1, MISC_CARD_TYPES.RENT_SURGE, 'rs');
    const freeze = giveMiscCard(engine, 1, MISC_CARD_TYPES.PROPERTY_FREEZE, 'pf');
    engine.useMiscCard(1, { cardId: surge.id, targetTileId: 3 });
    engine.useMiscCard(1, { cardId: freeze.id, targetTileId: 6 });

    // Bob rolls 0 -> 3 (Baltic 1 house = $20 * 2 Surge = $40!)
    engine.endTurn(1);
    engine.state.players[1].cash = 1000;
    engine.rollDice(2);
    expect(engine.state.players[2].cash).toBe(1460);
    expect(engine.state.players[1].cash).toBe(1040);

    // Charlie rolls 3 -> 6 (Oriental is frozen -> $0 rent!)
    engine.endTurn(2);
    engine.state.players[3].position = 3;
    engine.rollDice(3);
    expect(engine.state.players[3].cash).toBe(1500);
    expect(engine.state.phase).toBe(GAME_PHASES.TURN_END);

    // Advance back to Alice's next turn -> 1-round Surge & Freeze expire automatically!
    engine.endTurn(3);
    expect(engine.state.currentTurnUserId).toBe(1);
    expect(engine.state.properties[3].rentSurgeOwnerId).toBeNull();
    expect(engine.state.properties[6].frozenByUserId).toBeNull();

    // Hostile Offer Mode 1: 25% discount buy when landing on unowned property
    const ho1 = giveMiscCard(engine, 1, MISC_CARD_TYPES.HOSTILE_OFFER, 'ho1');
    engine.state.players[1].position = 9;
    engine.rng = () => [1, 1]; // +2 -> 11 St. Charles ($140, 25% off = $105)
    engine.rollDice(1);
    expect(engine.state.phase).toBe(GAME_PHASES.ACTION_REQUIRED);
    engine.useMiscCard(1, { cardId: ho1.id, mode: 'DISCOUNT_BUY' });
    expect(engine.state.properties[11].ownerId).toBe(1);
    expect(engine.state.players[1].cash).toBe(1040 - 105);

    // Hostile Offer Mode 2: Force unimproved rival property (#6) into auction, proceeds go to Bob!
    const ho2 = giveMiscCard(engine, 1, MISC_CARD_TYPES.HOSTILE_OFFER, 'ho2');
    engine.state.players[1].cash = 500;
    engine.state.players[2].cash = 500;
    engine.useMiscCard(1, { cardId: ho2.id, targetTileId: 6 });
    expect(engine.state.phase).toBe(GAME_PHASES.AUCTION);
    expect(engine.state.activeAuction?.previousOwnerId).toBe(2);

    engine.placeBid(1, 120);
    engine.passBid(2);
    engine.passBid(3);
    expect(engine.state.phase).toBe(GAME_PHASES.TURN_END);
    expect(engine.state.properties[6].ownerId).toBe(1);
    expect(engine.state.players[1].cash).toBe(380);
    expect(engine.state.players[2].cash).toBe(620); // Bob received auction proceeds!
  });

  it('allows trading, debt settlement, bankruptcy transfer/cleanup & Bot MISC_REACTION', () => {
    const { engine } = createEngine();
    const rs = giveMiscCard(engine, 1, MISC_CARD_TYPES.RENT_SHIELD, 'tr_rs');
    const tp = giveMiscCard(engine, 2, MISC_CARD_TYPES.TELEPORT_PASS, 'tr_tp');

    // Trade tactical Misc cards
    engine.state.phase = GAME_PHASES.TURN_END;
    engine.createTradeOffer(1, {
      toUserId: 2,
      offerMiscCardIds: [rs.id],
      requestMiscCardIds: [tp.id],
      offerCash: 10,
    });
    engine.respondTradeOffer(2, { accept: true });
    expect(engine.state.players[1].miscCards.map((c) => c.id)).toContain(tp.id);
    expect(engine.state.players[2].miscCards.map((c) => c.id)).toContain(rs.id);

    // Debt Settlement with tactical Misc card
    engine.enterDebtResolution({
      debtorId: 1,
      creditorId: 3,
      amount: 400,
      reason: 'Rent',
    });
    engine.createDebtSettlementOffer(1, {
      cashAmount: 50,
      miscCardIds: [tp.id],
    });
    engine.respondDebtSettlement(3, { accept: true });
    expect(engine.state.players[3].miscCards.map((c) => c.id)).toContain(tp.id);
    expect(engine.state.players[1].miscCards).toHaveLength(0);

    // Bankruptcy to Creditor transfers Misc cards & clears active property Surge/Freeze by debtor
    const dg = giveMiscCard(engine, 1, MISC_CARD_TYPES.DOUBLE_GO, 'bk_dg');
    engine.state.properties[1] = {
      ownerId: 1,
      houses: 0,
      hasHotel: false,
      isMortgaged: false,
      rentSurgeOwnerId: 1,
      frozenByUserId: null,
    };
    engine.state.properties[5] = {
      ownerId: 2,
      houses: 0,
      hasHotel: false,
      isMortgaged: false,
      rentSurgeOwnerId: null,
      frozenByUserId: 1,
    };
    engine.enterDebtResolution({
      debtorId: 1,
      creditorId: 2,
      amount: 3000,
      reason: 'Massive Rent',
    });
    engine.declareBankruptcy(1, { force: true });
    expect(engine.state.players[2].miscCards.map((c) => c.id)).toContain(dg.id);
    expect(engine.state.properties[1].rentSurgeOwnerId).toBeNull();
    expect(engine.state.properties[5].frozenByUserId).toBeNull();

    // Bot MISC_REACTION handling
    const { engine: botEngine } = createEngine([[1, 2]], {
      players: [
        { userId: 1, name: 'Bot', username: 'bot_1', isBot: true },
        { userId: 2, name: 'Human', username: 'human' },
      ],
    });
    botEngine.state.properties[3] = {
      ownerId: 2,
      houses: 3,
      hasHotel: false,
      isMortgaged: false,
    }; // Rent $180
    giveMiscCard(botEngine, 1, MISC_CARD_TYPES.RENT_SHIELD, 'bot_rs');
    stepBotAction(botEngine); // Bot rolls [1,2] -> lands on tile 3 -> triggers MISC_REACTION
    expect(botEngine.state.phase).toBe(GAME_PHASES.ACTION_REQUIRED);
    expect(botEngine.state.pendingAction?.type).toBe('MISC_REACTION');

    stepBotAction(botEngine); // Bot uses Rent Shield for $180 >= $100!
    expect(botEngine.state.phase).toBe(GAME_PHASES.TURN_END);
    expect(botEngine.state.players[1].cash).toBe(1500);
    expect(botEngine.state.players[1].miscCards).toHaveLength(0);
  });
});
