import { describe, expect, it } from 'vitest';
import { GAME_MODES, GAME_PHASES } from '@monopoly/shared';
import { GameEngine } from '../GameEngine.js';

function createTestEngine(rolls, opts = {}) {
  let i = 0;
  const rng = () => rolls[i++] || [1, 2];
  const players = [
    { userId: 1, name: 'Alice', username: 'alice' },
    { userId: 2, name: 'Bob', username: 'bob' },
  ];
  const state = GameEngine.createInitialState({ players, mode: GAME_MODES.STANDARD, ...opts });
  return new GameEngine(state, { rng, now: () => 1_700_000_000_000 });
}

describe('Dice, GO Salary, and Jail Official Rules', () => {
  it('grants extra turn on double, and sends straight to Jail without $200 on 3rd consecutive double', () => {
    const engine = createTestEngine([
      [2, 2], // move to 4 (Income Tax $200)
      [1, 1], // move to 6 (Angel Islington)
      [3, 3], // 3rd double -> cancelled, goes to Jail without $200!
    ]);

    engine.rollDice(1);
    expect(engine.state.players[1].position).toBe(4);
    expect(engine.state.players[1].cash).toBe(1300); // paid $200 Income Tax
    engine.endTurn(1);
    expect(engine.state.currentTurnUserId).toBe(1); // extra turn

    engine.rollDice(1);
    expect(engine.state.players[1].position).toBe(6);
    engine.buyProperty(1);
    engine.endTurn(1);
    expect(engine.state.currentTurnUserId).toBe(1);

    const jailRollRes = engine.rollDice(1);
    const jailedEv = jailRollRes.events.find((e) => e.event === 'player:jailed');
    expect(jailedEv?.payload?.reason).toBe('TRIPLE_DOUBLES');
    expect(engine.state.players[1].inJail).toBe(true);
    expect(engine.state.players[1].position).toBe(10);
    expect(engine.state.players[1].cash).toBe(1200); // NO $200 GO salary
    expect(engine.state.currentTurnUserId).toBe(2); // turn ended immediately
  });

  it('can collect $200 GO salary twice in a single turn (pass GO then Advance to GO card)', () => {
    const engine = createTestEngine([[3, 4]]);
    // Put Chance #0 ("Advance to GO") at top of deck
    engine.state.decks.chance = [0, 1, 2];
    engine.state.players[1].position = 35; // Liverpool St Station -> +7 wraps to 2? Wait: 36 is Chance! So 29 + 7 = 36 (Chance)!
    engine.state.players[1].position = 34; // +2 would be 36, let's set roll [1,1] or position 35 + [1,2]? No, let's put player at 33 and roll [1,2]=3 -> 36? Wait: passing GO is 36 -> wait 38 + 4 = 2 (Community Chest #0 = Advance to GO!).
    engine.state.decks.communityChest = [0, 1, 2];
    engine.state.players[1].position = 37; // Park Lane, roll 5 -> lands on 2 (Community Chest), passing GO once!
    engine.rng = () => [2, 3];

    engine.rollDice(1);
    expect(engine.state.players[1].position).toBe(0); // moved to GO by card
    expect(engine.state.players[1].cash).toBe(1500 + 200 + 200); // $1900!
  });

  it('does NOT grant $200 when moving backwards (Go back 3 spaces or Old Kent Road)', () => {
    const engine = createTestEngine([[1, 2]]);
    engine.state.players[1].position = 39; // Mayfair -> +3 = 2 (Community Chest)
    // Wait: moving from 39 to 2 passes GO, let's test Community Chest #1 ("Go back to Old Kent Road") from tile 2!
    engine.state.players[1].position = 0;
    engine.state.decks.communityChest = [1, 4, 5]; // #1 = Go back to Old Kent Road
    engine.rng = () => [1, 1]; // lands on tile 2

    engine.rollDice(1);
    expect(engine.state.players[1].position).toBe(1); // Old Kent Road
    expect(engine.state.players[1].cash).toBe(1500); // NO $200 GO salary!
  });

  it('supports exiting Jail via Fine ($50), Card (returned to deck), or Double (no extra roll), plus 3rd fail forced $50', () => {
    const engine = createTestEngine([
      [2, 2], // roll double out of jail -> lands on 14
      [1, 2], // fail 1
      [1, 3], // fail 2
      [2, 3], // fail 3 -> forced $50 + move 5 -> lands on 15
    ]);

    // 1) Exit via double -> NO extra turn
    engine.state.players[1].inJail = true;
    engine.state.players[1].position = 10;
    engine.rollDice(1);
    expect(engine.state.players[1].inJail).toBe(false);
    expect(engine.state.players[1].position).toBe(14);
    expect(engine.state.matchStats[1].escapedJailByDouble).toBe(true);
    engine.buyProperty(1);
    engine.endTurn(1);
    expect(engine.state.currentTurnUserId).toBe(2); // did NOT get extra turn

    // 2) Bob fails 2 turns, pays $50 or fails 3rd turn
    engine.state.players[2].inJail = true;
    engine.state.players[2].position = 10;
    engine.rollDice(2); // fail 1 -> advances turn to 1
    expect(engine.state.players[2].inJail).toBe(true);
    expect(engine.state.players[2].jailTurns).toBe(1);

    // Switch back to Bob for fail 2
    engine.state.currentTurnUserId = 2;
    engine.state.phase = GAME_PHASES.WAITING_ROLL;
    engine.rollDice(2); // fail 2
    expect(engine.state.players[2].jailTurns).toBe(2);

    // Switch back to Bob for fail 3 -> forced $50 fine & move 5 to tile 15
    engine.state.currentTurnUserId = 2;
    engine.state.phase = GAME_PHASES.WAITING_ROLL;
    engine.rollDice(2);
    expect(engine.state.players[2].inJail).toBe(false);
    expect(engine.state.players[2].cash).toBe(1450);
    expect(engine.state.players[2].position).toBe(15);

    // 3) Test Get Out of Jail Free card returned to bottom of deck
    engine.state.players[1].inJail = true;
    engine.state.players[1].position = 10;
    engine.state.players[1].getOutOfJailCardEntries = [{ deck: 'chance', cardId: 9 }];
    engine.state.players[1].getOutOfJailCards = 1;
    engine.state.decks.chance = [0, 1];
    engine.state.currentTurnUserId = 1;
    engine.state.phase = GAME_PHASES.WAITING_ROLL;

    engine.jailUseCard(1);
    expect(engine.state.players[1].inJail).toBe(false);
    expect(engine.state.players[1].getOutOfJailCards).toBe(0);
    expect(engine.state.decks.chance.at(-1)).toBe(9);
  });

  it('allows a jailed player to collect rent on unmortgaged properties', () => {
    const engine = createTestEngine([[1, 2]]);
    engine.state.players[2].inJail = true;
    engine.state.players[2].position = 10;
    engine.state.properties[3].ownerId = 2; // Whitechapel Road ($4 rent)

    engine.rollDice(1); // Alice moves 0 -> 3
    expect(engine.state.players[1].cash).toBe(1496);
    expect(engine.state.players[2].cash).toBe(1504);
  });

  it('increases bail fine by +15% on each subsequent jail entry ($50 -> $58 -> $67)', () => {
    const engine = createTestEngine([
      [1, 3], // move onto tile 30 Go To Jail from 26 -> jail #1
      [1, 3], // move onto tile 30 again -> jail #2
      [1, 3], // move onto tile 30 again -> jail #3
    ]);

    // Jail #1 -> $50 bail
    engine.state.players[1].position = 26;
    engine.rollDice(1);
    expect(engine.state.players[1].inJail).toBe(true);
    expect(engine.state.players[1].jailCount).toBe(1);
    engine.state.currentTurnUserId = 1;
    engine.state.phase = GAME_PHASES.WAITING_ROLL;
    engine.jailPayFine(1);
    expect(engine.state.players[1].cash).toBe(1450);

    // Jail #2 -> $58 bail (+15%)
    engine.state.players[1].position = 26;
    engine.rollDice(1);
    expect(engine.state.players[1].inJail).toBe(true);
    expect(engine.state.players[1].jailCount).toBe(2);
    engine.state.currentTurnUserId = 1;
    engine.state.phase = GAME_PHASES.WAITING_ROLL;
    engine.jailPayFine(1);
    expect(engine.state.players[1].cash).toBe(1450 - 58);

    // Jail #3 -> $67 bail (+15%)
    engine.state.players[1].position = 26;
    engine.rollDice(1);
    expect(engine.state.players[1].inJail).toBe(true);
    expect(engine.state.players[1].jailCount).toBe(3);
    engine.state.currentTurnUserId = 1;
    engine.state.phase = GAME_PHASES.WAITING_ROLL;
    engine.jailPayFine(1);
    expect(engine.state.players[1].cash).toBe(1450 - 58 - 67);
  });
});
