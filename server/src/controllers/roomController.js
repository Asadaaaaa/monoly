import crypto from 'node:crypto';
import { DEFAULT_ROOM_SETTINGS, GAME_MODES, RENT_MODES } from '@monopoly/shared';
import { roomRepo } from '../repositories/roomRepo.js';
import { userRepo } from '../repositories/userRepo.js';
import { roomManager } from '../sockets/roomManager.js';

export function generateRoomCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 6; i += 1) {
    code += chars[crypto.randomInt(0, chars.length)];
  }
  return code;
}

export function sanitizeSettings(raw = {}, fallbackMode) {
  const mode = Object.values(GAME_MODES).includes(raw.mode || fallbackMode)
    ? (raw.mode || fallbackMode)
    : DEFAULT_ROOM_SETTINGS.mode;
  const turnTimerSeconds = [30, 45, 60, 90, 120].includes(Number(raw.turnTimerSeconds))
    ? Number(raw.turnTimerSeconds)
    : DEFAULT_ROOM_SETTINGS.turnTimerSeconds;
  const rentMode = Object.values(RENT_MODES).includes(raw.rentMode)
    ? raw.rentMode
    : DEFAULT_ROOM_SETTINGS.rentMode;
  const timeLimitMinutes = [15, 30, 45, 60].includes(Number(raw.timeLimitMinutes))
    ? Number(raw.timeLimitMinutes)
    : DEFAULT_ROOM_SETTINGS.timeLimitMinutes;
  const tacticalMiscCards =
    raw.tacticalMiscCards === undefined
      ? DEFAULT_ROOM_SETTINGS.tacticalMiscCards
      : Boolean(raw.tacticalMiscCards);

  // Created rooms are always private (invite code only)
  return { mode, turnTimerSeconds, rentMode, timeLimitMinutes, isPublic: false, tacticalMiscCards };
}

export const roomController = {
  create(req, res) {
    const active = roomRepo.getActiveGameForUser(req.user.id);
    if (active) {
      return res.status(409).json({
        error: `You already have an active game (${active.code}). Please resume, finish, or delete it first.`,
        activeRoomCode: active.code,
      });
    }

    // Clean up stale lobbies and close any previous WAITING lobby hosted/joined by this user
    const staleCodes = roomRepo.cleanupStaleWaitingRooms(10);
    for (const c of staleCodes) roomManager.evictRoom(c);

    const left = roomRepo.leaveAllWaitingRoomsForUser(req.user.id);
    for (const c of left.deletedCodes) roomManager.evictRoom(c);

    const settings = sanitizeSettings(req.body?.settings || req.body, req.body?.mode);
    let code = generateRoomCode();
    while (roomRepo.findByCode(code)) {
      code = generateRoomCode();
    }

    const room = roomRepo.createRoom({
      code,
      hostUserId: req.user.id,
      mode: settings.mode,
      settings,
    });

    const profile = userRepo.getUserProfile(req.user.id);
    roomRepo.addOrGetPlayer(room.id, req.user.id, profile?.token?.code || 'top_hat');

    const players = roomRepo.getRoomPlayers(room.id);
    return res.status(201).json({ room, players });
  },

  listMyActive(req, res) {
    const rooms = roomRepo.listActiveRoomsForUser(req.user.id);
    return res.json({ rooms });
  },

  getByCode(req, res) {
    const code = String(req.params.code || '').trim().toUpperCase();
    const room = roomRepo.findByCode(code);
    if (!room) {
      return res.status(404).json({ error: 'Room tidak ditemukan.' });
    }
    const players = roomRepo.getRoomPlayers(room.id);
    return res.json({ room, players });
  },

  deleteMyRoom(req, res) {
    const code = String(req.params.code || '').trim().toUpperCase();
    const room = roomRepo.findByCode(code);
    if (!room) {
      return res.status(404).json({ error: 'Room not found.' });
    }
    const players = roomRepo.getRoomPlayers(room.id);
    const isMember = room.hostUserId === req.user.id || players.some((p) => p.userId === req.user.id);
    if (!isMember) {
      return res.status(403).json({ error: 'You are not a participant of this duel.' });
    }
    roomManager.evictRoom(code);
    roomRepo.deleteRoom(room.id);
    return res.json({ ok: true, code });
  },
};
