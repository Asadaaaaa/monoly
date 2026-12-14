import { describe, expect, it } from 'vitest';
import { GAME_MODES, GAME_PHASES, RENT_MODES } from '@monopoly/shared';
import { GameEngine } from '../GameEngine.js';

function createEngine(settings = {}) {
  const players = [
    { userId: 1, name: 'Alice', username: 'alice' },
    { userId: 2, name: 'Bob', username: 'bob' },
    { userId: 3, name: 'Charlie', username: 'charlie' },
  ];
  const state = GameEngine.createInitialState({ players, mode: GAME_MODES.STANDARD, settings });
  return new GameEngine(state, { rng: () => [1, 2], now: () => 1_700_000_000_000 });
}

describe('Property Declines -> Mandatory Auctions, Manual Claim Rent & Free Parking', () => {
  it('starts mandatory auction when declined, allowing decliner to bid and win', () => {
    const engine = createEngine();
    engine.rollDice(1); // lands on Whitechapel Road (tile 3, $60)
    expect(engine.state.phase).toBe(GAME_PHASES.ACTION_REQUIRED);

    engine.declineProperty(1);
    expect(engine.state.phase).toBe(GAME_PHASES.AUCTION);
    expect(engine.state.activeAuction.eligibleUserIds).toContain(1);

    engine.placeBid(2, 20);
    engine.placeBid(1, 35); // Alice (decliner) outbids Bob
    engine.passBid(2);
    engine.passBid(3);

    expect(engine.state.phase).toBe(GAME_PHASES.TURN_END);
    expect(engine.state.properties[3].ownerId).toBe(1);
    expect(engine.state.players[1].cash).toBe(1465);
  });

  it('supports Manual Claim Rent and expires unclaimed rent once the next player rolls', () => {
    const engine = createEngine({ rentMode: RENT_MODES.MANUAL });
    engine.state.properties[3].ownerId = 2; // Bob owns Whitechapel ($4)

    engine.rollDice(1); // Alice lands on 3
    expect(engine.state.players[1].cash).toBe(1500);
    expect(engine.state.pendingRent).toBeTruthy();

    // Bob claims before Bob rolls!
    engine.claimPendingRent(2);
    expect(engine.state.players[1].cash).toBe(1496);
    expect(engine.state.players[2].cash).toBe(1504);

    // Next scenario: Alice ends turn, Bob lands on Charlie's property, Charlie forgets to claim before Charlie rolls
    engine.endTurn(1);
    engine.state.properties[13].ownerId = 3; // Whitehall ($10)
    engine.state.players[2].position = 10;
    engine.rollDice(2); // Bob lands on 13
    expect(engine.state.pendingRent.creditorId).toBe(3);
    engine.endTurn(2);

    // Charlie moves to Free Parking (17 + 3 = 20) without claiming -> previous pendingRent expires!
    engine.state.players[3].position = 17;
    engine.rollDice(3);
    expect(engine.state.pendingRent).toBeNull();
    expect(engine.state.players[2].cash).toBe(1504);
    expect(engine.state.players[3].cash).toBe(1500);
  });

  it('allows skipping BUY_OR_AUCTION directly via endTurn without starting an auction', () => {
    const engine = createEngine();
    engine.rollDice(1); // lands on Whitechapel Road (tile 3, $60)
    expect(engine.state.phase).toBe(GAME_PHASES.ACTION_REQUIRED);
    expect(engine.state.pendingAction?.type).toBe('BUY_OR_AUCTION');

    engine.endTurn(1);
    expect(engine.state.pendingAction).toBeNull();
    expect(engine.state.properties[3].ownerId).toBeNull();
    expect(engine.state.currentTurnUserId).toBe(2);
    expect(engine.state.phase).toBe(GAME_PHASES.WAITING_ROLL);
  });

  it('keeps Free Parking strictly neutral (no cash bonus or penalty)', () => {
    const engine = createEngine();
    engine.state.players[1].position = 17;
    engine.rollDice(1); // +3 = 20 (Free Parking)
    expect(engine.state.players[1].position).toBe(20);
    expect(engine.state.players[1].cash).toBe(1500);
    expect(engine.state.phase).toBe(GAME_PHASES.TURN_END);
  });

  it('requires at least one opponent with cash strictly above official property price to start a bid', () => {
    const engine = createEngine();
    engine.state.players[2].cash = 60; // equal to price, not strictly above
    engine.state.players[3].cash = 50; // below price
    engine.rollDice(1); // lands on Baltic Avenue (tile 3, $60)
    expect(engine.state.phase).toBe(GAME_PHASES.ACTION_REQUIRED);

    expect(() => engine.declineProperty(1)).toThrow(/above \$60/i);

    // Give Charlie cash > $60 -> now bid/auction is allowed
    engine.state.players[3].cash = 61;
    engine.declineProperty(1);
    expect(engine.state.phase).toBe(GAME_PHASES.AUCTION);
  });
});
