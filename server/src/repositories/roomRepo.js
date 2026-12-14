import { getDb } from '../config/db.js';

function mapRoomRow(row) {
  if (!row) return null;
  return {
    id: row.id,
    code: row.code,
    hostUserId: row.host_user_id,
    status: row.status,
    mode: row.mode,
    settings: JSON.parse(row.settings || '{}'),
    gameState: row.game_state ? JSON.parse(row.game_state) : null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export const roomRepo = {
  createRoom({ code, hostUserId, mode, settings }) {
    const db = getDb();
    const info = db
      .prepare(`
        INSERT INTO rooms (code, host_user_id, status, mode, settings)
        VALUES (?, ?, 'WAITING', ?, ?)
      `)
      .run(code, hostUserId, mode, JSON.stringify(settings));
    return this.findById(Number(info.lastInsertRowid));
  },

  findByCode(code) {
    const row = getDb().prepare('SELECT * FROM rooms WHERE code = ?').get(code.toUpperCase());
    return mapRoomRow(row);
  },

  findById(roomId) {
    const row = getDb().prepare('SELECT * FROM rooms WHERE id = ?').get(roomId);
    return mapRoomRow(row);
  },

  updateSettings(roomId, mode, settings) {
    getDb()
      .prepare(`
        UPDATE rooms
        SET mode = ?, settings = ?, updated_at = datetime('now')
        WHERE id = ?
      `)
      .run(mode, JSON.stringify(settings), roomId);
    return this.findById(roomId);
  },

  addOrGetPlayer(roomId, userId, tokenCode) {
    const db = getDb();
    const existing = db
      .prepare('SELECT * FROM room_players WHERE room_id = ? AND user_id = ?')
      .get(roomId, userId);
    if (existing) {
      db.prepare('UPDATE room_players SET is_connected = 1 WHERE room_id = ? AND user_id = ?').run(
        roomId,
        userId
      );
      return existing;
    }

    // Ensure token uniqueness in room
    const usedTokens = new Set(
      db.prepare('SELECT token_code FROM room_players WHERE room_id = ?').all(roomId).map((r) => r.token_code)
    );
    const fallbackTokens = ['top_hat', 'car', 'battleship', 'scottish_terrier', 'boot', 'thimble'];
    let assignedToken = tokenCode;
    if (!assignedToken || usedTokens.has(assignedToken)) {
      assignedToken = fallbackTokens.find((t) => !usedTokens.has(t)) || 'top_hat';
    }

    db.prepare(`
      INSERT INTO room_players (room_id, user_id, token_code, is_ready, is_connected)
      VALUES (?, ?, ?, 0, 1)
    `).run(roomId, userId, assignedToken);

    return db
      .prepare('SELECT * FROM room_players WHERE room_id = ? AND user_id = ?')
      .get(roomId, userId);
  },

  getRoomPlayers(roomId) {
    const rows = getDb()
      .prepare(`
        SELECT
          rp.room_id, rp.user_id, rp.token_code, rp.turn_order,
          rp.is_ready, rp.is_connected, rp.is_bankrupt,
          u.name, u.username,
          av.asset_url AS avatar_url, av.name AS avatar_name
        FROM room_players rp
        JOIN users u ON u.id = rp.user_id
        LEFT JOIN cosmetics av ON av.id = u.equipped_avatar_id
        WHERE rp.room_id = ?
        ORDER BY COALESCE(rp.turn_order, 999) ASC, rp.user_id ASC
      `)
      .all(roomId);

    return rows.map((r) => ({
      roomId: r.room_id,
      userId: r.user_id,
      name: r.name,
      username: r.username,
      isBot: Boolean(r.username?.startsWith('bot_')),
      avatarUrl: r.avatar_url || '/avatars/classic_banker.svg',
      tokenCode: r.token_code,
      turnOrder: r.turn_order,
      isReady: Boolean(r.is_ready),
      isConnected: Boolean(r.is_connected),
      isBankrupt: Boolean(r.is_bankrupt),
    }));
  },

  updatePlayerToken(roomId, userId, tokenCode) {
    getDb()
      .prepare('UPDATE room_players SET token_code = ? WHERE room_id = ? AND user_id = ?')
      .run(tokenCode, roomId, userId);
  },

  setPlayerReady(roomId, userId, isReady) {
    getDb()
      .prepare('UPDATE room_players SET is_ready = ? WHERE room_id = ? AND user_id = ?')
      .run(isReady ? 1 : 0, roomId, userId);
  },

  setPlayerConnected(roomId, userId, isConnected) {
    getDb()
      .prepare('UPDATE room_players SET is_connected = ? WHERE room_id = ? AND user_id = ?')
      .run(isConnected ? 1 : 0, roomId, userId);
  },

  setPlayerTurnOrder(roomId, userId, turnOrder) {
    getDb()
      .prepare('UPDATE room_players SET turn_order = ? WHERE room_id = ? AND user_id = ?')
      .run(turnOrder, roomId, userId);
  },

  setPlayerBankrupt(roomId, userId, isBankrupt) {
    getDb()
      .prepare('UPDATE room_players SET is_bankrupt = ? WHERE room_id = ? AND user_id = ?')
      .run(isBankrupt ? 1 : 0, roomId, userId);
  },

  saveGameState(roomId, gameState, status) {
    getDb()
      .prepare(`
        UPDATE rooms
        SET game_state = ?, status = COALESCE(?, status), updated_at = datetime('now')
        WHERE id = ?
      `)
      .run(gameState ? JSON.stringify(gameState) : null, status || null, roomId);
  },

  removePlayer(roomId, userId) {
    getDb()
      .prepare('DELETE FROM room_players WHERE room_id = ? AND user_id = ?')
      .run(roomId, userId);
  },

  transferHost(roomId, newHostUserId) {
    getDb()
      .prepare("UPDATE rooms SET host_user_id = ?, updated_at = datetime('now') WHERE id = ?")
      .run(newHostUserId, roomId);
    return this.findById(roomId);
  },

  deleteRoom(roomId) {
    getDb().prepare('DELETE FROM rooms WHERE id = ?').run(roomId);
  },

  leaveAllWaitingRoomsForUser(userId) {
    const db = getDb();
    const rooms = db
      .prepare(`
        SELECT r.id, r.code, r.host_user_id
        FROM rooms r
        JOIN room_players rp ON rp.room_id = r.id
        WHERE rp.user_id = ? AND r.status = 'WAITING'
      `)
      .all(userId);

    const deletedCodes = [];
    const updatedRooms = [];

    for (const r of rooms) {
      db.prepare('DELETE FROM room_players WHERE room_id = ? AND user_id = ?').run(r.id, userId);
      const remaining = this.getRoomPlayers(r.id);
      if (remaining.length === 0) {
        db.prepare('DELETE FROM rooms WHERE id = ?').run(r.id);
        deletedCodes.push(r.code);
      } else {
        if (r.host_user_id === userId) {
          this.transferHost(r.id, remaining[0].userId);
        }
        updatedRooms.push({ code: r.code, room: this.findById(r.id) });
      }
    }

    return { deletedCodes, updatedRooms };
  },

  cleanupStaleWaitingRooms(maxIdleMinutes = 10) {
    const db = getDb();
    const rows = db
      .prepare(`
        SELECT r.id, r.code
        FROM rooms r
        WHERE r.status = 'WAITING'
          AND (
            (SELECT COUNT(*) FROM room_players rp WHERE rp.room_id = r.id) = 0
            OR r.updated_at <= datetime('now', '-' || ? || ' minutes')
            OR (
              NOT EXISTS (SELECT 1 FROM room_players rp WHERE rp.room_id = r.id AND rp.is_connected = 1)
              AND r.updated_at <= datetime('now', '-2 minutes')
            )
          )
      `)
      .all(maxIdleMinutes);

    const deletedCodes = rows.map((r) => r.code);
    for (const r of rows) {
      db.prepare('DELETE FROM rooms WHERE id = ?').run(r.id);
    }
    return deletedCodes;
  },

  listActiveRoomsForUser(userId) {
    const rows = getDb()
      .prepare(`
        SELECT
          r.id, r.code, r.host_user_id, r.status, r.mode, r.settings, r.game_state, r.updated_at,
          (SELECT COUNT(*) FROM room_players rp2 WHERE rp2.room_id = r.id) AS player_count,
          host.name AS host_name
        FROM rooms r
        JOIN room_players rp ON rp.room_id = r.id
        JOIN users host ON host.id = r.host_user_id
        WHERE rp.user_id = ?
          AND rp.is_bankrupt = 0
          AND r.status IN ('PLAYING', 'PAUSED')
        ORDER BY r.updated_at DESC
      `)
      .all(userId);

    return rows.map((row) => {
      const state = row.game_state ? JSON.parse(row.game_state) : null;
      const playerList = Object.values(state?.players || {}).map((p) => ({
        userId: p.userId,
        name: p.name,
        colourHex: p.colourHex,
        cash: p.cash,
        bankrupt: Boolean(p.bankrupt),
        isBot: Boolean(p.isBot),
      }));
      return {
        id: row.id,
        code: row.code,
        hostUserId: row.host_user_id,
        hostName: row.host_name,
        status: row.status,
        mode: row.mode,
        settings: JSON.parse(row.settings || '{}'),
        playerCount: row.player_count,
        players: playerList,
        turnNumber: state?.turnNumber || 1,
        currentTurnUserId: state?.currentTurnUserId || null,
        isPaused: Boolean(state?.paused?.isPaused || row.status === 'PAUSED'),
        pausedAt: state?.paused?.pausedAt || null,
        updatedAt: row.updated_at,
      };
    });
  },

  getActiveGameForUser(userId, excludeCode = null) {
    const cleanExclude = excludeCode ? String(excludeCode).trim().toUpperCase() : null;
    const row = getDb()
      .prepare(`
        SELECT r.id, r.code, r.status
        FROM rooms r
        JOIN room_players rp ON rp.room_id = r.id
        WHERE rp.user_id = ?
          AND rp.is_bankrupt = 0
          AND r.status = 'PLAYING'
          AND (? IS NULL OR r.code != ?)
        ORDER BY r.updated_at DESC
        LIMIT 1
      `)
      .get(userId, cleanExclude, cleanExclude);
    return row ? { id: row.id, code: row.code, status: row.status } : null;
  },
};
