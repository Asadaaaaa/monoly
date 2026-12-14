import crypto from 'node:crypto';
import {
  DEFAULT_COSMETICS,
  MAX_PLAYERS,
  MIN_PLAYERS,
  ROOM_STATUS,
  SOCKET_EVENTS,
} from '@monopoly/shared';
import { roomRepo } from '../repositories/roomRepo.js';
import { userRepo } from '../repositories/userRepo.js';
import { sanitizeSettings } from '../controllers/roomController.js';
import { GameEngine } from '../engine/GameEngine.js';
import { roomManager } from './roomManager.js';

function replyError(ack, socket, message) {
  if (typeof ack === 'function') {
    ack({ ok: false, error: message });
  }
  socket.emit(SOCKET_EVENTS.ERROR, { message });
}

function replyOk(ack, data = {}) {
  if (typeof ack === 'function') {
    ack({ ok: true, ...data });
  }
}

function shufflePlayers(list) {
  const copy = [...list];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = crypto.randomInt(0, i + 1);
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function registerLobbyHandlers(io, socket) {
  socket.on(SOCKET_EVENTS.ROOM_JOIN, ({ roomCode } = {}, ack) => {
    try {
      const code = String(roomCode || '').trim().toUpperCase();
      const entry = roomManager.getOrLoad(code);
      if (!entry) {
        return replyError(ack, socket, 'Room tidak ditemukan.');
      }

      const existingPlayers = roomRepo.getRoomPlayers(entry.room.id);
      const isParticipant = existingPlayers.some((p) => p.userId === socket.user.id);

      if (!isParticipant) {
        const active = roomRepo.getActiveGameForUser(socket.user.id, code);
        if (active) {
          return replyError(
            ack,
            socket,
            `You already have an active game (${active.code}). Please resume or finish it first.`
          );
        }
        if (entry.room.status !== ROOM_STATUS.WAITING) {
          return replyError(ack, socket, 'Permainan sudah dimulai atau selesai.');
        }
        if (existingPlayers.length >= MAX_PLAYERS) {
          return replyError(ack, socket, `Room sudah penuh (maksimal ${MAX_PLAYERS} pemain).`);
        }
        const profile = userRepo.getUserProfile(socket.user.id);
        roomRepo.addOrGetPlayer(
          entry.room.id,
          socket.user.id,
          profile?.token?.code || 'top_hat'
        );
      } else {
        roomRepo.setPlayerConnected(entry.room.id, socket.user.id, true);
      }

      socket.join(code);
      socket.data.roomCode = code;

      const payload = roomManager.buildRoomStatePayload(entry.room);
      io.to(code).emit(SOCKET_EVENTS.ROOM_STATE_UPDATED, payload);

      if (entry.engine) {
        socket.emit(SOCKET_EVENTS.GAME_STATE_SYNC, {
          ...payload,
          gameState: entry.engine.state,
        });
        roomManager.syncTimers(code, io);
      }

      return replyOk(ack, payload);
    } catch (err) {
      return replyError(ack, socket, err.message);
    }
  });

  socket.on(SOCKET_EVENTS.ROOM_RECONNECT, ({ roomCode } = {}, ack) => {
    try {
      const code = String(roomCode || socket.data.roomCode || '').trim().toUpperCase();
      const entry = roomManager.getOrLoad(code);
      if (!entry) {
        return replyError(ack, socket, 'Room tidak ditemukan.');
      }

      const players = roomRepo.getRoomPlayers(entry.room.id);
      const isParticipant = players.some((p) => p.userId === socket.user.id);
      if (!isParticipant) {
        return replyError(ack, socket, 'Anda bukan peserta room ini.');
      }

      roomRepo.setPlayerConnected(entry.room.id, socket.user.id, true);
      socket.join(code);
      socket.data.roomCode = code;

      const payload = roomManager.buildRoomStatePayload(entry.room);
      io.to(code).emit(SOCKET_EVENTS.ROOM_STATE_UPDATED, payload);

      if (entry.engine) {
        socket.emit(SOCKET_EVENTS.GAME_STATE_SYNC, {
          ...payload,
          gameState: entry.engine.state,
        });
        roomManager.syncTimers(code, io);
      }

      return replyOk(ack, { ...payload, gameState: entry.engine?.state || null });
    } catch (err) {
      return replyError(ack, socket, err.message);
    }
  });

  socket.on(SOCKET_EVENTS.ROOM_SELECT_TOKEN, ({ roomCode, tokenCode } = {}, ack) => {
    try {
      const code = String(roomCode || socket.data.roomCode || '').trim().toUpperCase();
      const entry = roomManager.getOrLoad(code);
      if (!entry || entry.room.status !== ROOM_STATUS.WAITING) {
        return replyError(ack, socket, 'Hanya dapat memilih token saat berada di lobby.');
      }

      const tokenDef = DEFAULT_COSMETICS.find((c) => c.type === 'TOKEN_3D' && c.code === tokenCode);
      if (!tokenDef) {
        return replyError(ack, socket, 'Token 3D tidak valid.');
      }

      const players = roomRepo.getRoomPlayers(entry.room.id);
      const takenByOther = players.some(
        (p) => p.userId !== socket.user.id && p.tokenCode === tokenCode
      );
      if (takenByOther) {
        return replyError(ack, socket, 'Token ini sudah dipilih pemain lain di room.');
      }

      roomRepo.updatePlayerToken(entry.room.id, socket.user.id, tokenCode);
      const payload = roomManager.buildRoomStatePayload(entry.room);
      io.to(code).emit(SOCKET_EVENTS.ROOM_STATE_UPDATED, payload);
      return replyOk(ack, payload);
    } catch (err) {
      return replyError(ack, socket, err.message);
    }
  });

  socket.on(SOCKET_EVENTS.ROOM_UPDATE_SETTINGS, ({ roomCode, settings } = {}, ack) => {
    try {
      const code = String(roomCode || socket.data.roomCode || '').trim().toUpperCase();
      const entry = roomManager.getOrLoad(code);
      if (!entry || entry.room.status !== ROOM_STATUS.WAITING) {
        return replyError(ack, socket, 'Pengaturan hanya dapat diubah sebelum game dimulai.');
      }
      if (entry.room.hostUserId !== socket.user.id) {
        return replyError(ack, socket, 'Hanya Host yang dapat mengubah pengaturan room.');
      }

      const clean = sanitizeSettings(settings, entry.room.mode);
      entry.room = roomRepo.updateSettings(entry.room.id, clean.mode, clean);
      const payload = roomManager.buildRoomStatePayload(entry.room);
      io.to(code).emit(SOCKET_EVENTS.ROOM_STATE_UPDATED, payload);
      return replyOk(ack, payload);
    } catch (err) {
      return replyError(ack, socket, err.message);
    }
  });

  socket.on(SOCKET_EVENTS.ROOM_READY, ({ roomCode, isReady } = {}, ack) => {
    try {
      const code = String(roomCode || socket.data.roomCode || '').trim().toUpperCase();
      const entry = roomManager.getOrLoad(code);
      if (!entry || entry.room.status !== ROOM_STATUS.WAITING) {
        return replyError(ack, socket, 'Room tidak dalam status menunggu.');
      }

      roomRepo.setPlayerReady(entry.room.id, socket.user.id, Boolean(isReady));
      const payload = roomManager.buildRoomStatePayload(entry.room);
      io.to(code).emit(SOCKET_EVENTS.ROOM_STATE_UPDATED, payload);
      return replyOk(ack, payload);
    } catch (err) {
      return replyError(ack, socket, err.message);
    }
  });

  socket.on(SOCKET_EVENTS.ROOM_START, ({ roomCode } = {}, ack) => {
    try {
      const code = String(roomCode || socket.data.roomCode || '').trim().toUpperCase();
      const entry = roomManager.getOrLoad(code);
      if (!entry || entry.room.status !== ROOM_STATUS.WAITING) {
        return replyError(ack, socket, 'Room tidak siap untuk dimulai.');
      }
      if (entry.room.hostUserId !== socket.user.id) {
        return replyError(ack, socket, 'Hanya Host yang dapat memulai permainan.');
      }

      const players = roomRepo.getRoomPlayers(entry.room.id);
      if (players.length < MIN_PLAYERS) {
        return replyError(ack, socket, `Minimal ${MIN_PLAYERS} pemain untuk memulai permainan.`);
      }
      const unready = players.some(
        (p) => p.userId !== entry.room.hostUserId && !p.isReady
      );
      if (unready) {
        return replyError(ack, socket, 'Semua pemain selain Host harus menekan Siap terlebih dahulu.');
      }

      const orderedPlayers = shufflePlayers(players);
      orderedPlayers.forEach((p, idx) => {
        roomRepo.setPlayerTurnOrder(entry.room.id, p.userId, idx);
      });

      const initialState = GameEngine.createInitialState({
        players: orderedPlayers,
        mode: entry.room.mode,
        settings: entry.room.settings,
      });

      entry.engine = new GameEngine(initialState);
      entry.room.status = ROOM_STATUS.PLAYING;
      entry.room.gameState = initialState;

      roomRepo.saveGameState(entry.room.id, initialState, ROOM_STATUS.PLAYING);
      const updatedPayload = roomManager.buildRoomStatePayload(entry.room);

      io.to(code).emit(SOCKET_EVENTS.GAME_STARTED, {
        ...updatedPayload,
        gameState: initialState,
      });
      io.to(code).emit(SOCKET_EVENTS.GAME_STATE_SYNC, {
        ...updatedPayload,
        gameState: initialState,
      });
      roomManager.syncTimers(code, io);

      return replyOk(ack, { ...updatedPayload, gameState: initialState });
    } catch (err) {
      return replyError(ack, socket, err.message);
    }
  });

  socket.on(SOCKET_EVENTS.ROOM_LEAVE, ({ roomCode } = {}, ack) => {
    try {
      const code = String(roomCode || socket.data.roomCode || '').trim().toUpperCase();
      const entry = roomManager.getOrLoad(code);
      if (!entry) {
        return replyOk(ack, { left: true });
      }

      socket.leave(code);
      if (socket.data.roomCode === code) {
        socket.data.roomCode = null;
      }

      if (entry.room.status !== ROOM_STATUS.WAITING) {
        roomRepo.setPlayerConnected(entry.room.id, socket.user.id, false);
        const payload = roomManager.buildRoomStatePayload(entry.room);
        io.to(code).emit(SOCKET_EVENTS.ROOM_STATE_UPDATED, payload);
        return replyOk(ack, { left: true });
      }

      roomRepo.removePlayer(entry.room.id, socket.user.id);
      const remaining = roomRepo.getRoomPlayers(entry.room.id);

      if (remaining.length === 0) {
        roomManager.evictRoom(code);
        roomRepo.deleteRoom(entry.room.id);
        return replyOk(ack, { left: true, deleted: true });
      }

      if (entry.room.hostUserId === socket.user.id) {
        entry.room = roomRepo.transferHost(entry.room.id, remaining[0].userId);
      }

      const payload = roomManager.buildRoomStatePayload(entry.room);
      io.to(code).emit(SOCKET_EVENTS.ROOM_STATE_UPDATED, payload);
      return replyOk(ack, { left: true, ...payload });
    } catch (err) {
      return replyError(ack, socket, err.message);
    }
  });

  socket.on(SOCKET_EVENTS.ROOM_KICK, ({ roomCode, targetUserId } = {}, ack) => {
    try {
      const code = String(roomCode || socket.data.roomCode || '').trim().toUpperCase();
      const targetId = Number(targetUserId);
      const entry = roomManager.getOrLoad(code);
      if (!entry || entry.room.status !== ROOM_STATUS.WAITING) {
        return replyError(ack, socket, 'Pemain hanya dapat dikeluarkan saat di lobby.');
      }
      if (entry.room.hostUserId !== socket.user.id) {
        return replyError(ack, socket, 'Hanya Host yang dapat mengeluarkan pemain.');
      }
      if (targetId === socket.user.id) {
        return replyError(ack, socket, 'Host tidak dapat mengeluarkan dirinya sendiri.');
      }

      roomRepo.removePlayer(entry.room.id, targetId);

      const socketsInRoom = io.sockets.adapter.rooms.get(code);
      if (socketsInRoom) {
        for (const sid of socketsInRoom) {
          const peer = io.sockets.sockets.get(sid);
          if (peer && peer.user?.id === targetId) {
            peer.emit(SOCKET_EVENTS.ROOM_KICKED, {
              roomCode: code,
              message: 'Anda dikeluarkan dari lobby oleh Host.',
            });
            peer.leave(code);
            if (peer.data.roomCode === code) {
              peer.data.roomCode = null;
            }
          }
        }
      }

      const payload = roomManager.buildRoomStatePayload(entry.room);
      io.to(code).emit(SOCKET_EVENTS.ROOM_STATE_UPDATED, payload);
      return replyOk(ack, payload);
    } catch (err) {
      return replyError(ack, socket, err.message);
    }
  });

  socket.on('disconnect', () => {
    const code = socket.data.roomCode;
    if (!code) return;
    const entry = roomManager.get(code);
    if (!entry) return;

    const socketsInRoom = io.sockets.adapter.rooms.get(code);
    let stillOnline = false;
    if (socketsInRoom) {
      for (const sid of socketsInRoom) {
        const peer = io.sockets.sockets.get(sid);
        if (peer && peer.user?.id === socket.user.id) {
          stillOnline = true;
          break;
        }
      }
    }

    if (!stillOnline) {
      roomRepo.setPlayerConnected(entry.room.id, socket.user.id, false);
      if (entry.engine?.state?.paused?.isPaused) {
        if (Array.isArray(entry.engine.state.paused.readyUserIds)) {
          entry.engine.state.paused.readyUserIds = entry.engine.state.paused.readyUserIds.filter(
            (id) => id !== socket.user.id
          );
        }
        roomManager.persistAndBroadcast(code, io, []);
      } else {
        const payload = roomManager.buildRoomStatePayload(entry.room);
        io.to(code).emit(SOCKET_EVENTS.ROOM_STATE_UPDATED, payload);
      }
    }
  });
}
