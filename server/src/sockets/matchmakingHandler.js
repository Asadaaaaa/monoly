import crypto from 'node:crypto';
import {
  DEFAULT_COSMETICS,
  DEFAULT_ROOM_SETTINGS,
  GAME_MODES,
  MAX_PLAYERS,
  MIN_PLAYERS,
  ROOM_STATUS,
  SOCKET_EVENTS,
} from '@monopoly/shared';
import { roomRepo } from '../repositories/roomRepo.js';
import { userRepo } from '../repositories/userRepo.js';
import { generateRoomCode } from '../controllers/roomController.js';
import { GameEngine } from '../engine/GameEngine.js';
import { roomManager } from './roomManager.js';

const queues = new Map();
let countdownMs = 5000;
let botFallbackMs = 4500;

function getOrCreateQueue(mode) {
  if (!queues.has(mode)) {
    queues.set(mode, {
      entries: new Map(),
      timer: null,
      botTimer: null,
      tickInterval: null,
      launchAt: null,
    });
  }
  return queues.get(mode);
}

function clearQueueTimers(queue) {
  if (queue.timer) clearTimeout(queue.timer);
  if (queue.botTimer) clearTimeout(queue.botTimer);
  if (queue.tickInterval) clearInterval(queue.tickInterval);
  queue.timer = null;
  queue.botTimer = null;
  queue.tickInterval = null;
  queue.launchAt = null;
}

function broadcastQueueStatus(io, mode) {
  const queue = queues.get(mode);
  if (!queue) return;
  const countdownSec = queue.launchAt
    ? Math.max(1, Math.ceil((queue.launchAt - Date.now()) / 1000))
    : null;
  const payload = {
    queued: true,
    mode,
    queueSize: queue.entries.size,
    minPlayers: MIN_PLAYERS,
    maxPlayers: MAX_PLAYERS,
    countdownSec,
  };
  for (const entry of queue.entries.values()) {
    const peer = io.sockets.sockets.get(entry.socketId);
    if (peer) {
      peer.emit(SOCKET_EVENTS.MATCHMAKING_STATUS, payload);
    }
  }
}

function shuffleList(arr) {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = crypto.randomInt(0, i + 1);
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function launchMatchedGame(io, mode, { allowBotFill = false } = {}) {
  const queue = queues.get(mode);
  if (!queue) return;
  clearQueueTimers(queue);

  // Pull up to MAX_PLAYERS connected sockets from queue
  const allEntries = [...queue.entries.values()];
  queue.entries.clear();

  const connected = [];
  const overflow = [];

  for (const entry of allEntries) {
    const peer = io.sockets.sockets.get(entry.socketId);
    if (!peer || !peer.connected) continue;
    if (connected.length < MAX_PLAYERS) {
      connected.push(entry);
    } else {
      overflow.push(entry);
    }
  }

  for (const rem of overflow) {
    queue.entries.set(rem.userId, rem);
  }

  const canFillWithBot = allowBotFill && connected.length === 1;
  if (connected.length < MIN_PLAYERS && !canFillWithBot) {
    for (const c of connected) {
      queue.entries.set(c.userId, c);
    }
    broadcastQueueStatus(io, mode);
    return;
  }

  let code = generateRoomCode();
  while (roomRepo.findByCode(code)) {
    code = generateRoomCode();
  }

  const settings = {
    ...DEFAULT_ROOM_SETTINGS,
    mode,
    isPublic: false,
    matchmade: true,
    hasBots: canFillWithBot,
  };

  const room = roomRepo.createRoom({
    code,
    hostUserId: connected[0].userId,
    mode,
    settings,
  });

  // Ensure unique 3D tokens across matched players
  const availableTokens = DEFAULT_COSMETICS.filter((c) => c.type === 'TOKEN_3D').map((c) => c.code);
  const usedTokens = new Set();

  for (const entry of connected) {
    let tokenCode = entry.tokenCode;
    if (!tokenCode || usedTokens.has(tokenCode)) {
      tokenCode = availableTokens.find((t) => !usedTokens.has(t)) || 'top_hat';
    }
    usedTokens.add(tokenCode);
    roomRepo.addOrGetPlayer(room.id, entry.userId, tokenCode);
    roomRepo.setPlayerReady(room.id, entry.userId, true);
  }

  if (canFillWithBot) {
    const botUser = userRepo.getOrCreateBotUser({ username: 'bot_duke', name: 'Duke Bot' });
    const botToken = availableTokens.find((t) => !usedTokens.has(t)) || 'car';
    usedTokens.add(botToken);
    roomRepo.addOrGetPlayer(room.id, botUser.id, botToken);
    roomRepo.setPlayerReady(room.id, botUser.id, true);
  }

  const roomPlayers = roomRepo.getRoomPlayers(room.id);
  const orderedPlayers = shuffleList(roomPlayers);
  orderedPlayers.forEach((p, idx) => {
    roomRepo.setPlayerTurnOrder(room.id, p.userId, idx);
  });

  const initialState = GameEngine.createInitialState({
    players: orderedPlayers,
    mode,
    settings,
  });

  const activeEntry = {
    room: { ...room, status: ROOM_STATUS.PLAYING, gameState: initialState },
    engine: new GameEngine(initialState),
    timers: { turnTimer: null, auctionTimer: null, gameTimer: null, botTimer: null },
  };
  roomManager.set(code, activeEntry);
  roomRepo.saveGameState(room.id, initialState, ROOM_STATUS.PLAYING);

  const roomPayload = roomManager.buildRoomStatePayload(activeEntry.room);

  for (const entry of connected) {
    const peer = io.sockets.sockets.get(entry.socketId);
    if (peer) {
      peer.join(code);
      peer.data.roomCode = code;
      peer.emit(SOCKET_EVENTS.MATCHMAKING_FOUND, {
        ...roomPayload,
        gameState: initialState,
      });
    }
  }

  io.to(code).emit(SOCKET_EVENTS.GAME_STARTED, {
    ...roomPayload,
    gameState: initialState,
  });
  io.to(code).emit(SOCKET_EVENTS.GAME_STATE_SYNC, {
    ...roomPayload,
    gameState: initialState,
  });
  roomManager.syncTimers(code, io);

  if (queue.entries.size >= MIN_PLAYERS) {
    startQueueCountdown(io, mode);
  } else if (queue.entries.size > 0) {
    broadcastQueueStatus(io, mode);
  }
}

function startQueueCountdown(io, mode) {
  const queue = queues.get(mode);
  if (!queue) return;

  if (queue.botTimer) {
    clearTimeout(queue.botTimer);
    queue.botTimer = null;
  }

  if (queue.entries.size >= MAX_PLAYERS) {
    launchMatchedGame(io, mode);
    return;
  }

  if (queue.timer) return;

  queue.launchAt = Date.now() + countdownMs;
  if (!queue.tickInterval) {
    queue.tickInterval = setInterval(() => {
      broadcastQueueStatus(io, mode);
    }, 1000);
  }
  queue.timer = setTimeout(() => {
    launchMatchedGame(io, mode);
  }, countdownMs);
}

function startBotFallbackCountdown(io, mode) {
  const queue = queues.get(mode);
  if (!queue || queue.botTimer || queue.timer) return;

  queue.launchAt = Date.now() + botFallbackMs;
  if (!queue.tickInterval) {
    queue.tickInterval = setInterval(() => {
      broadcastQueueStatus(io, mode);
    }, 1000);
  }
  queue.botTimer = setTimeout(() => {
    launchMatchedGame(io, mode, { allowBotFill: true });
  }, botFallbackMs);
}

function removeUserFromQueues(io, userId) {
  for (const [mode, queue] of queues.entries()) {
    if (queue.entries.has(userId)) {
      queue.entries.delete(userId);
      if (queue.entries.size < MIN_PLAYERS) {
        clearQueueTimers(queue);
      }
      broadcastQueueStatus(io, mode);
    }
  }
}

export const matchmakingManager = {
  setCountdownMs(ms) {
    countdownMs = Math.max(50, Number(ms) || 5000);
  },

  setBotFallbackMs(ms) {
    botFallbackMs = Math.max(50, Number(ms) || 4500);
  },

  clearAll() {
    for (const queue of queues.values()) {
      clearQueueTimers(queue);
      queue.entries.clear();
    }
    queues.clear();
  },
};

export function registerMatchmakingHandlers(io, socket) {
  socket.on(SOCKET_EVENTS.MATCHMAKING_JOIN, ({ mode } = {}, ack) => {
    try {
      const active = roomRepo.getActiveGameForUser(socket.user.id);
      if (active) {
        const msg = `You already have an active game (${active.code}). Please resume or finish it first.`;
        if (typeof ack === 'function') ack({ ok: false, error: msg });
        socket.emit(SOCKET_EVENTS.ERROR, { message: msg });
        return;
      }

      const targetMode = Object.values(GAME_MODES).includes(mode) ? mode : GAME_MODES.STANDARD;
      removeUserFromQueues(io, socket.user.id);

      const staleCodes = roomRepo.cleanupStaleWaitingRooms(10);
      for (const c of staleCodes) roomManager.evictRoom(c);

      const left = roomRepo.leaveAllWaitingRoomsForUser(socket.user.id);
      for (const c of left.deletedCodes) roomManager.evictRoom(c);
      for (const upd of left.updatedRooms) {
        if (upd.room) {
          io.to(upd.code).emit(
            SOCKET_EVENTS.ROOM_STATE_UPDATED,
            roomManager.buildRoomStatePayload(upd.room)
          );
        }
      }

      const profile = userRepo.getUserProfile(socket.user.id);
      const queue = getOrCreateQueue(targetMode);
      queue.entries.set(socket.user.id, {
        userId: socket.user.id,
        socketId: socket.id,
        name: profile?.name || socket.user.name,
        username: profile?.username || socket.user.username,
        avatarUrl: profile?.avatar?.assetUrl || '/avatars/classic_banker.svg',
        tokenCode: profile?.token?.code || 'top_hat',
      });

      if (queue.entries.size >= MIN_PLAYERS) {
        startQueueCountdown(io, targetMode);
      } else if (queue.entries.size === 1) {
        startBotFallbackCountdown(io, targetMode);
      }
      broadcastQueueStatus(io, targetMode);

      const statusPayload = {
        queued: true,
        mode: targetMode,
        queueSize: queue.entries.size,
        minPlayers: MIN_PLAYERS,
        countdownSec: queue.launchAt
          ? Math.max(1, Math.ceil((queue.launchAt - Date.now()) / 1000))
          : null,
      };
      if (typeof ack === 'function') ack({ ok: true, ...statusPayload });
    } catch (err) {
      if (typeof ack === 'function') ack({ ok: false, error: err.message });
      socket.emit(SOCKET_EVENTS.ERROR, { message: err.message });
    }
  });

  socket.on(SOCKET_EVENTS.MATCHMAKING_CANCEL, (_payload = {}, ack) => {
    removeUserFromQueues(io, socket.user.id);
    const cleared = {
      queued: false,
      mode: null,
      queueSize: 0,
      countdownSec: null,
    };
    socket.emit(SOCKET_EVENTS.MATCHMAKING_STATUS, cleared);
    if (typeof ack === 'function') ack({ ok: true, ...cleared });
  });

  socket.on('disconnect', () => {
    removeUserFromQueues(io, socket.user.id);
  });
}
