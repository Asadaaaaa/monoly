import { GAME_PHASES, ROOM_STATUS, SOCKET_EVENTS } from '@monopoly/shared';
import { roomRepo } from '../repositories/roomRepo.js';
import { matchRepo } from '../repositories/matchRepo.js';
import { GameEngine } from '../engine/GameEngine.js';
import { needsBotAction, stepBotAction } from '../engine/botPlayer.js';

const activeRooms = new Map();
let botStepDelayOverrideMs = null;

function computeBotDelayMs(events = []) {
  if (botStepDelayOverrideMs != null) {
    return botStepDelayOverrideMs;
  }
  const diceEvent = events.find((e) => e.event === SOCKET_EVENTS.TURN_DICE_ROLLED);
  const cardEvent = events.find((e) => e.event === SOCKET_EVENTS.CARD_DRAWN);
  const jailEvent = events.find((e) => e.event === SOCKET_EVENTS.PLAYER_JAILED);
  const buildingEvent = events.find((e) => e.event === SOCKET_EVENTS.BUILDING_UPDATED);
  const boughtEvent = events.find((e) => e.event === SOCKET_EVENTS.PROPERTY_BOUGHT);
  const rentEvent = events.find((e) => e.event === SOCKET_EVENTS.RENT_PAID);
  const moveEvents = events.filter((e) => e.event === SOCKET_EVENTS.PLAYER_MOVED);

  if (diceEvent) {
    const dice = diceEvent.payload?.dice || [3, 3];
    const steps = (dice[0] || 0) + (dice[1] || 0);
    return (
      4600 +
      steps * 380 +
      (cardEvent ? 3800 : 0) +
      (jailEvent ? 2600 : 0) +
      (moveEvents.length > 1 ? 1500 : 0) +
      (rentEvent ? 1700 : 0)
    );
  }
  if (cardEvent) return 2600;
  if (buildingEvent || boughtEvent) return 1900;
  return 1200;
}

function sanitizeRoom(room) {
  return {
    id: room.id,
    code: room.code,
    hostUserId: room.hostUserId,
    status: room.status,
    mode: room.mode,
    settings: room.settings,
    createdAt: room.createdAt,
    updatedAt: room.updatedAt,
  };
}

export const roomManager = {
  get(code) {
    return activeRooms.get(String(code || '').toUpperCase()) || null;
  },

  set(code, entry) {
    activeRooms.set(String(code).toUpperCase(), entry);
    return entry;
  },

  getOrLoad(code) {
    const normalized = String(code || '').toUpperCase();
    if (activeRooms.has(normalized)) {
      return activeRooms.get(normalized);
    }
    const room = roomRepo.findByCode(normalized);
    if (!room) return null;

    const engine = room.gameState ? new GameEngine(room.gameState) : null;
    const entry = {
      room,
      engine,
      timers: { turnTimer: null, auctionTimer: null, gameTimer: null, botTimer: null },
    };
    activeRooms.set(normalized, entry);
    return entry;
  },

  setBotStepDelayMs(ms) {
    botStepDelayOverrideMs = ms == null ? null : Math.max(20, Number(ms) || 40);
  },

  clearTimers(entry) {
    if (!entry?.timers) return;
    if (entry.timers.turnTimer) clearTimeout(entry.timers.turnTimer);
    if (entry.timers.auctionTimer) clearTimeout(entry.timers.auctionTimer);
    if (entry.timers.gameTimer) clearTimeout(entry.timers.gameTimer);
    if (entry.timers.botTimer) clearTimeout(entry.timers.botTimer);
    entry.timers.turnTimer = null;
    entry.timers.auctionTimer = null;
    entry.timers.gameTimer = null;
    entry.timers.botTimer = null;
  },

  evictRoom(code) {
    const normalized = String(code || '').toUpperCase();
    const entry = activeRooms.get(normalized);
    if (entry) {
      this.clearTimers(entry);
      activeRooms.delete(normalized);
    }
  },

  clearAll() {
    for (const entry of activeRooms.values()) {
      this.clearTimers(entry);
    }
    activeRooms.clear();
  },

  syncTimers(code, io, events = []) {
    const entry = this.get(code);
    if (!entry) return;
    this.clearTimers(entry);

    const engine = entry.engine;
    if (!engine || engine.state.paused?.isPaused || engine.state.phase === GAME_PHASES.GAME_OVER) {
      return;
    }

    const now = Date.now();
    const { turnDeadline, activeAuction, gameDeadline } = engine.state;

    if (turnDeadline && engine.state.phase !== GAME_PHASES.AUCTION) {
      const delay = Math.max(100, turnDeadline - now);
      entry.timers.turnTimer = setTimeout(() => {
        try {
          const current = this.get(code);
          if (!current?.engine) return;
          const res = current.engine.handleTurnTimeout();
          this.persistAndBroadcast(code, io, res.events);
        } catch (err) {
          console.error('[turnTimer]', err.message);
        }
      }, delay);
    }

    if (activeAuction?.deadline && engine.state.phase === GAME_PHASES.AUCTION) {
      const delay = Math.max(100, activeAuction.deadline - now);
      entry.timers.auctionTimer = setTimeout(() => {
        try {
          const current = this.get(code);
          if (!current?.engine) return;
          const res = current.engine.finalizeAuctionByTimeout();
          this.persistAndBroadcast(code, io, res.events);
        } catch (err) {
          console.error('[auctionTimer]', err.message);
        }
      }, delay);
    }

    if (gameDeadline) {
      const delay = Math.max(100, gameDeadline - now);
      entry.timers.gameTimer = setTimeout(() => {
        try {
          const current = this.get(code);
          if (!current?.engine) return;
          const res = current.engine.handleTimeLimitExpired();
          this.persistAndBroadcast(code, io, res.events);
        } catch (err) {
          console.error('[gameTimer]', err.message);
        }
      }, delay);
    }

    if (needsBotAction(engine.state)) {
      const delayMs = computeBotDelayMs(events);
      entry.timers.botTimer = setTimeout(() => {
        try {
          const current = this.get(code);
          if (!current?.engine) return;
          const res = stepBotAction(current.engine);
          if (res) {
            this.persistAndBroadcast(code, io, res.events);
          }
        } catch (err) {
          console.error('[botTimer]', err.message);
        }
      }, delayMs);
    }
  },

  persistAndBroadcast(code, io, events = []) {
    const normalized = String(code).toUpperCase();
    const entry = this.get(normalized);
    if (!entry || !entry.engine) return;

    const state = entry.engine.state;
    let nextStatus = ROOM_STATUS.PLAYING;
    if (state.phase === GAME_PHASES.GAME_OVER) {
      nextStatus = ROOM_STATUS.FINISHED;
    } else if (state.paused?.isPaused) {
      nextStatus = ROOM_STATUS.PAUSED;
    }

    entry.room.status = nextStatus;
    entry.room.gameState = state;
    roomRepo.saveGameState(entry.room.id, state, nextStatus);

    for (const player of Object.values(state.players)) {
      if (player.bankrupt) {
        roomRepo.setPlayerBankrupt(entry.room.id, player.userId, true);
      }
    }

    for (const item of events) {
      if (item.event === SOCKET_EVENTS.GAME_OVER) {
        if (state.rankings?.length) {
          matchRepo.recordMatchResults(
            entry.room.id,
            state.rankings.map((r) => ({
              userId: r.userId,
              finalRank: r.rank,
              netWorth: r.netWorth,
              coinsEarned: 0,
              xpEarned: 0,
            }))
          );
        }
        io.to(normalized).emit(item.event, {
          ...item.payload,
        });
      } else {
        io.to(normalized).emit(item.event, item.payload);
      }
    }

    const players = roomRepo.getRoomPlayers(entry.room.id);
    io.to(normalized).emit(SOCKET_EVENTS.GAME_STATE_SYNC, {
      room: sanitizeRoom(entry.room),
      players,
      gameState: state,
    });

    this.syncTimers(normalized, io, events);
  },

  buildRoomStatePayload(room) {
    return {
      room: sanitizeRoom(room),
      players: roomRepo.getRoomPlayers(room.id),
    };
  },
};
