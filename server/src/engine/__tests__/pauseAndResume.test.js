import { describe, expect, it } from 'vitest';
import { GAME_MODES, GAME_PHASES } from '@monopoly/shared';
import { GameEngine } from '../GameEngine.js';

describe('Pause & Resume Anytime', () => {
  it('freezes all active deadlines on pause, blocks gameplay actions, and restores remaining time on resume', () => {
    let fakeNow = 1_000_000;
    const players = [
      { userId: 1, name: 'Alice', username: 'alice' },
      { userId: 2, name: 'Bob', username: 'bob' },
    ];
    const state = GameEngine.createInitialState({
      players,
      mode: GAME_MODES.TIME_LIMIT,
      settings: { turnTimerSeconds: 60, timeLimitMinutes: 30 },
      now: fakeNow,
    });
    const engine = new GameEngine(state, {
      rng: () => [1, 2],
      now: () => fakeNow,
    });

    // Advance 10 seconds before pausing
    fakeNow += 10_000;
    engine.pauseGame(2);

    expect(engine.state.paused.isPaused).toBe(true);
    expect(engine.state.paused.pausedByUserId).toBe(2);
    expect(engine.state.turnDeadline).toBeNull();
    expect(engine.state.gameDeadline).toBeNull();
    expect(engine.state.paused.remainingTurnMs).toBe(50_000);
    expect(engine.state.paused.remainingGameMs).toBe(30 * 60 * 1000 - 10_000);

    // Gameplay mutations must be blocked while paused
    expect(() => engine.rollDice(1)).toThrow(/dijeda/i);
    // Timeout handlers are no-ops while paused
    engine.handleTurnTimeout();
    expect(engine.state.phase).toBe(GAME_PHASES.WAITING_ROLL);

    // Non-pauser non-host (if there were a 3rd player) cannot resume; host (userId 1) or pauser (userId 2) CAN resume
    fakeNow += 3_600_000; // 1 hour later!
    engine.resumeGame(1, 1);

    expect(engine.state.paused.isPaused).toBe(false);
    expect(engine.state.turnDeadline).toBe(fakeNow + 50_000);
    expect(engine.state.gameDeadline).toBe(fakeNow + (30 * 60 * 1000 - 10_000));

    // Gameplay resumes seamlessly
    engine.rollDice(1);
    expect(engine.state.players[1].position).toBe(3);
  });

  it('enforces Host-only pause, pause request, ready-to-resume check, force-resume bankruptcy, and surrender', () => {
    let fakeNow = 2_000_000;
    const players = [
      { userId: 1, name: 'Host', username: 'host' },
      { userId: 2, name: 'Bob', username: 'bob' },
      { userId: 3, name: 'Cara', username: 'cara' },
    ];
    const state = GameEngine.createInitialState({
      players,
      mode: GAME_MODES.STANDARD,
      settings: { turnTimerSeconds: 90 },
      now: fakeNow,
    });
    const engine = new GameEngine(state, { rng: () => [1, 2], now: () => fakeNow });

    // Non-host cannot pause directly; can request pause
    expect(() => engine.pauseGame(2, 1)).toThrow(/host/i);
    engine.requestPause(2, 1);
    expect(engine.state.pauseRequest?.userId).toBe(2);
    engine.dismissPauseRequest(1, 1);
    expect(engine.state.pauseRequest).toBeNull();

    // Give Bob & Cara properties to verify clearing on bankrupt/surrender
    engine.state.properties[1] = { ownerId: 2, houses: 2, hasHotel: false, isMortgaged: false };
    engine.state.bank.housesLeft -= 2;
    engine.state.properties[3] = { ownerId: 3, houses: 0, hasHotel: true, isMortgaged: false };
    engine.state.bank.hotelsLeft -= 1;

    // Host pauses game
    engine.pauseGame(1, 1);
    expect(engine.state.paused.isPaused).toBe(true);
    expect(engine.state.paused.readyUserIds).toEqual([1]);

    // Cara marks ready; Bob stays unready/offline
    engine.setPauseReady(3, true);
    const connected = new Set([1, 3]);
    expect(() => engine.resumeGame(1, 1, { force: false, connectedUserIds: connected })).toThrow(
      /Bob/
    );

    // Force-resume bankrupts Bob and removes all of Bob's properties + returns houses
    engine.resumeGame(1, 1, { force: true, connectedUserIds: connected });
    expect(engine.state.paused.isPaused).toBe(false);
    expect(engine.state.players[2].bankrupt).toBe(true);
    expect(engine.state.properties[1].ownerId).toBeNull();
    expect(engine.state.properties[1].houses).toBe(0);
    expect(engine.state.bank.housesLeft).toBe(32);

    // Cara surrenders -> bankrupt + properties cleared + Host remains last survivor -> GAME_OVER
    engine.surrenderPlayer(3);
    expect(engine.state.players[3].bankrupt).toBe(true);
    expect(engine.state.properties[3].ownerId).toBeNull();
    expect(engine.state.bank.hotelsLeft).toBe(12);
    expect(engine.state.phase).toBe(GAME_PHASES.GAME_OVER);
    expect(engine.state.winnerId).toBe(1);
  });
});
