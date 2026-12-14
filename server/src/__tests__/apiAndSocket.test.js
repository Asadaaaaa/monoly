import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { io as createSocketClient } from 'socket.io-client';
import { SOCKET_EVENTS } from '@monopoly/shared';
import { createDatabase, setDb, closeDb } from '../config/db.js';
import { createServerApp } from '../app.js';
import { roomManager } from '../sockets/roomManager.js';
import { matchmakingManager } from '../sockets/matchmakingHandler.js';

let baseUrl;
let httpServer;
let ioServer;

beforeAll(async () => {
  const memDb = createDatabase(':memory:');
  setDb(memDb);

  const built = createServerApp({ corsOrigin: '*' });
  httpServer = built.httpServer;
  ioServer = built.io;

  await new Promise((resolve) => {
    httpServer.listen(0, '127.0.0.1', () => {
      const addr = httpServer.address();
      baseUrl = `http://127.0.0.1:${addr.port}`;
      resolve();
    });
  });
});

afterAll(async () => {
  matchmakingManager.clearAll();
  roomManager.clearAll();
  if (ioServer) ioServer.close();
  if (httpServer) await new Promise((r) => httpServer.close(r));
  closeDb();
});

async function api(path, token, opts = {}) {
  const res = await fetch(`${baseUrl}${path}`, {
    ...opts,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(opts.headers || {}),
    },
  });
  const body = await res.json();
  return { status: res.status, body };
}

function connectClient(token) {
  return new Promise((resolve, reject) => {
    const client = createSocketClient(baseUrl, {
      auth: { token },
      transports: ['websocket'],
      forceNew: true,
    });
    client.on('connect', () => resolve(client));
    client.on('connect_error', (err) => reject(err));
  });
}

function emitAck(client, event, payload = {}) {
  return new Promise((resolve) => {
    client.emit(event, payload, (res) => resolve(res));
  });
}

describe('REST API, Private Rooms, Stale Cleanup, Matchmaking, Leave/Kick & Pause/Reconnect', () => {
  it('enforces private rooms, auto-cleans previous WAITING room on new create, handles leave/kick, pause/reconnect, and real-time matchmaking', async () => {
    // 1. Register 3 users
    const r1 = await api('/api/auth/register', null, {
      method: 'POST',
      body: JSON.stringify({ name: 'Alice', username: 'alice_1', password: 'secret123' }),
    });
    expect(r1.status).toBe(201);
    expect(r1.body.user.avatar.code).toBe('classic_banker');
    expect(r1.body.user.token.code).toBe('top_hat');

    const r2 = await api('/api/auth/register', null, {
      method: 'POST',
      body: JSON.stringify({ name: 'Bob', username: 'bob_2', password: 'secret123' }),
    });
    expect(r2.status).toBe(201);

    const r3 = await api('/api/auth/register', null, {
      method: 'POST',
      body: JSON.stringify({ name: 'Charlie', username: 'charlie_3', password: 'secret123' }),
    });
    expect(r3.status).toBe(201);

    const token1 = r1.body.token;
    const token2 = r2.body.token;
    const token3 = r3.body.token;

    // 2. Host creates first room, then creates a second room -> first WAITING room must be auto-cleaned!
    const oldRoomRes = await api('/api/rooms', token1, {
      method: 'POST',
      body: JSON.stringify({ mode: 'STANDARD' }),
    });
    expect(oldRoomRes.status).toBe(201);
    const oldCode = oldRoomRes.body.room.code;

    const roomRes = await api('/api/rooms', token1, {
      method: 'POST',
      body: JSON.stringify({ mode: 'STANDARD', turnTimerSeconds: 60, rentMode: 'AUTO' }),
    });
    expect(roomRes.status).toBe(201);
    expect(roomRes.body.room.settings.isPublic).toBe(false);
    const roomCode = roomRes.body.room.code;

    // Old WAITING room was removed and /api/rooms/my/active excludes WAITING lobbies
    const oldCheck = await api(`/api/rooms/${oldCode}`, token1);
    expect(oldCheck.status).toBe(404);
    const activeBeforeStart = await api('/api/rooms/my/active', token1);
    expect(activeBeforeStart.body.rooms).toHaveLength(0);

    // /api/rooms/open is no longer an open-lobby endpoint (returns 404 room not found)
    const openRes = await api('/api/rooms/open', token2);
    expect(openRes.status).toBe(404);

    // 3. Connect all 3 via Socket.IO
    const s1 = await connectClient(token1);
    const s2 = await connectClient(token2);
    const s3 = await connectClient(token3);

    await emitAck(s1, SOCKET_EVENTS.ROOM_JOIN, { roomCode });
    await emitAck(s2, SOCKET_EVENTS.ROOM_JOIN, { roomCode });
    await emitAck(s3, SOCKET_EVENTS.ROOM_JOIN, { roomCode });

    // Host kicks Charlie from lobby
    const kickedPromise = new Promise((resolve) => {
      s3.once(SOCKET_EVENTS.ROOM_KICKED, (p) => resolve(p));
    });
    const kickRes = await emitAck(s1, SOCKET_EVENTS.ROOM_KICK, {
      roomCode,
      targetUserId: r3.body.user.id,
    });
    expect(kickRes.ok).toBe(true);
    const kickedPayload = await kickedPromise;
    expect(kickedPayload.roomCode).toBe(roomCode);
    expect(kickRes.players).toHaveLength(2);

    // Test leave & host transfer on a temporary room
    const tempRoom = await api('/api/rooms', token3, { method: 'POST', body: JSON.stringify({ mode: 'STANDARD' }) });
    const tempCode = tempRoom.body.room.code;
    await emitAck(s3, SOCKET_EVENTS.ROOM_JOIN, { roomCode: tempCode });
    await emitAck(s2, SOCKET_EVENTS.ROOM_JOIN, { roomCode: tempCode });
    const leaveRes = await emitAck(s3, SOCKET_EVENTS.ROOM_LEAVE, { roomCode: tempCode });
    expect(leaveRes.ok).toBe(true);
    expect(leaveRes.room.hostUserId).toBe(r2.body.user.id);
    await emitAck(s2, SOCKET_EVENTS.ROOM_LEAVE, { roomCode: tempCode });
    await emitAck(s2, SOCKET_EVENTS.ROOM_JOIN, { roomCode });

    // Token exclusivity: Bob cannot pick Alice's top_hat, CAN pick gold_crown (free!)
    const badToken = await emitAck(s2, SOCKET_EVENTS.ROOM_SELECT_TOKEN, { roomCode, tokenCode: 'top_hat' });
    expect(badToken.ok).toBe(false);

    const goodToken = await emitAck(s2, SOCKET_EVENTS.ROOM_SELECT_TOKEN, { roomCode, tokenCode: 'gold_crown' });
    expect(goodToken.ok).toBe(true);

    await emitAck(s2, SOCKET_EVENTS.ROOM_READY, { roomCode, isReady: true });
    const startRes = await emitAck(s1, SOCKET_EVENTS.ROOM_START, { roomCode });
    expect(startRes.ok).toBe(true);
    expect(startRes.gameState.phase).toBe('WAITING_ROLL');

    // Cannot create a second room or join matchmaking while PLAYING
    const dupRoomRes = await api('/api/rooms', token1, {
      method: 'POST',
      body: JSON.stringify({ mode: 'STANDARD' }),
    });
    expect(dupRoomRes.status).toBe(409);

    const dupMmRes = await emitAck(s1, SOCKET_EVENTS.MATCHMAKING_JOIN, { mode: 'STANDARD' });
    expect(dupMmRes.ok).toBe(false);

    // 4. Pause request, Host pause, allow new room while PAUSED, reconnect ready check, and resume
    const nonHostPause = await emitAck(s2, SOCKET_EVENTS.GAME_PAUSE, { roomCode });
    expect(nonHostPause.ok).toBe(false);

    const reqPause = await emitAck(s2, SOCKET_EVENTS.GAME_PAUSE_REQUEST, { roomCode });
    expect(reqPause.ok).toBe(true);
    expect(reqPause.gameState.pauseRequest.userId).toBe(r2.body.user.id);

    const pauseRes = await emitAck(s1, SOCKET_EVENTS.GAME_PAUSE, { roomCode });
    expect(pauseRes.ok).toBe(true);
    expect(pauseRes.gameState.paused.isPaused).toBe(true);

    // While match is PAUSED, user IS allowed to create a new room
    const allowedWhilePaused = await api('/api/rooms', token1, {
      method: 'POST',
      body: JSON.stringify({ mode: 'STANDARD' }),
    });
    expect(allowedWhilePaused.status).toBe(201);
    await api(`/api/rooms/${allowedWhilePaused.body.room.code}`, token1, { method: 'DELETE' });

    const activeRes = await api('/api/rooms/my/active', token2);
    expect(activeRes.status).toBe(200);
    expect(activeRes.body.rooms[0].code).toBe(roomCode);
    expect(activeRes.body.rooms[0].status).toBe('PAUSED');
    expect(activeRes.body.rooms[0].isPaused).toBe(true);

    roomManager.evictRoom(roomCode);
    expect(roomManager.get(roomCode)).toBeNull();

    const reconnRes = await emitAck(s1, SOCKET_EVENTS.ROOM_RECONNECT, { roomCode });
    expect(reconnRes.ok).toBe(true);
    expect(reconnRes.gameState.paused.isPaused).toBe(true);

    // Host cannot resume without s2 ready unless forced
    const unreadyResume = await emitAck(s1, SOCKET_EVENTS.GAME_RESUME, { roomCode });
    expect(unreadyResume.ok).toBe(false);

    await emitAck(s2, SOCKET_EVENTS.ROOM_RECONNECT, { roomCode });
    await emitAck(s2, SOCKET_EVENTS.GAME_PAUSE_READY, { roomCode, isReady: true });

    const resumeRes = await emitAck(s1, SOCKET_EVENTS.GAME_RESUME, { roomCode });
    expect(resumeRes.ok).toBe(true);
    expect(resumeRes.gameState.paused.isPaused).toBe(false);

    // 5. Force bankruptcy -> verifies GAME_OVER & match_history + free avatar equip
    const entry = roomManager.get(roomCode);
    const activeTurnUid = entry.engine.state.currentTurnUserId;
    const otherUid = activeTurnUid === r1.body.user.id ? r2.body.user.id : r1.body.user.id;
    entry.engine.state.players[activeTurnUid].cash = 0;
    entry.engine.enterDebtResolution({
      debtorId: activeTurnUid,
      creditorId: otherUid,
      amount: 100,
      reason: 'Test Rent',
    });

    const gameOverPromise = new Promise((resolve) => {
      s1.once(SOCKET_EVENTS.GAME_OVER, (payload) => resolve(payload));
    });

    const debtorSocket = activeTurnUid === r1.body.user.id ? s1 : s2;
    await emitAck(debtorSocket, SOCKET_EVENTS.PLAYER_DECLARE_BANKRUPTCY, { roomCode });

    const gameOverPayload = await gameOverPromise;
    expect(gameOverPayload.winnerId).toBe(otherUid);

    const winnerToken = otherUid === r1.body.user.id ? token1 : token2;
    const meWinner = await api('/api/me', winnerToken);
    expect(meWinner.body.user.stats.wins).toBe(1);
    expect(meWinner.body.recentMatches).toHaveLength(1);

    const cosList = await api('/api/cosmetics', winnerToken);
    const tycoon = cosList.body.cosmetics.find((c) => c.code === 'tycoon');
    const equipRes = await api('/api/cosmetics/equip', winnerToken, {
      method: 'PATCH',
      body: JSON.stringify({ cosmeticId: tycoon.id }),
    });
    expect(equipRes.status).toBe(200);
    expect(equipRes.body.user.avatar.code).toBe('tycoon');

    // 6. Test Real-Time Matchmaking (Play button): join -> cancel -> pair 2 players -> auto-start!
    matchmakingManager.setCountdownMs(120);

    const cancelQueue = await emitAck(s1, SOCKET_EVENTS.MATCHMAKING_JOIN, { mode: 'SHORT' });
    expect(cancelQueue.queued).toBe(true);
    const cancelled = await emitAck(s1, SOCKET_EVENTS.MATCHMAKING_CANCEL);
    expect(cancelled.queued).toBe(false);

    const matchFoundP1 = new Promise((resolve) => s1.once(SOCKET_EVENTS.MATCHMAKING_FOUND, resolve));
    const matchFoundP2 = new Promise((resolve) => s3.once(SOCKET_EVENTS.MATCHMAKING_FOUND, resolve));

    await emitAck(s1, SOCKET_EVENTS.MATCHMAKING_JOIN, { mode: 'SHORT' });
    await emitAck(s3, SOCKET_EVENTS.MATCHMAKING_JOIN, { mode: 'SHORT' });

    const [found1, found2] = await Promise.all([matchFoundP1, matchFoundP2]);
    expect(found1.room.code).toBe(found2.room.code);
    expect(found1.room.mode).toBe('SHORT');
    expect(found1.gameState.phase).toBe('WAITING_ROLL');
    expect(found1.players).toHaveLength(2);
    expect(new Set(found1.players.map((p) => p.tokenCode)).size).toBe(2);

    s1.disconnect();
    s2.disconnect();
    s3.disconnect();
  });

  it('matches a solo player with Duke Bot after fallback and executes bot turns automatically', async () => {
    matchmakingManager.setBotFallbackMs(120);
    roomManager.setBotStepDelayMs(40);

    const soloUser = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Solo Hero', username: 'solohero', password: 'password123' }),
    }).then((r) => r.json());

    const sock = createSocketClient(baseUrl, { auth: { token: soloUser.token } });
    await new Promise((r) => sock.on('connect', r));

    const foundPromise = new Promise((resolve) => sock.once(SOCKET_EVENTS.MATCHMAKING_FOUND, resolve));
    const joined = await emitAck(sock, SOCKET_EVENTS.MATCHMAKING_JOIN, { mode: 'STANDARD' });
    expect(joined.queued).toBe(true);

    const found = await foundPromise;
    expect(found.players).toHaveLength(2);
    const botPlayer = found.players.find((p) => p.isBot);
    expect(botPlayer).toBeDefined();
    expect(botPlayer.username).toBe('bot_duke');

    const botActedPromise = new Promise((resolve) => {
      const checkLog = (gs) => (gs?.activityLog || []).some((entry) => entry.message.includes('Duke Bot'));
      if (checkLog(found.gameState)) {
        resolve(true);
        return;
      }
      const onSync = (payload) => {
        if (checkLog(payload?.gameState)) {
          sock.off(SOCKET_EVENTS.GAME_STATE_SYNC, onSync);
          resolve(true);
        }
      };
      sock.on(SOCKET_EVENTS.GAME_STATE_SYNC, onSync);
    });

    // If human goes first, complete human turn(s) so Duke Bot gets its turn
    if (found.gameState.currentTurnUserId === soloUser.user.id) {
      let guard = 0;
      while (guard < 4) {
        guard += 1;
        const rollRes = await emitAck(sock, SOCKET_EVENTS.TURN_ROLL_DICE, { roomCode: found.room.code });
        let gs = rollRes.gameState;
        if (gs.phase === 'ACTION_REQUIRED') {
          const buyRes = await emitAck(sock, SOCKET_EVENTS.PROPERTY_BUY, { roomCode: found.room.code });
          gs = buyRes.gameState;
        }
        if (gs.phase === 'TURN_END') {
          const endRes = await emitAck(sock, SOCKET_EVENTS.TURN_END, { roomCode: found.room.code });
          gs = endRes.gameState;
        }
        if (gs.currentTurnUserId !== soloUser.user.id) break;
      }
    }

    const botActed = await botActedPromise;
    expect(botActed).toBe(true);

    sock.disconnect();
  });

  it('bankrupts unready players on force-resume and handles surrender leave with property removal', async () => {
    const p1 = await api('/api/auth/register', null, {
      method: 'POST',
      body: JSON.stringify({ name: 'Host One', username: 'host_force', password: 'password123' }),
    });
    const p2 = await api('/api/auth/register', null, {
      method: 'POST',
      body: JSON.stringify({ name: 'Player Two', username: 'p2_force', password: 'password123' }),
    });
    const p3 = await api('/api/auth/register', null, {
      method: 'POST',
      body: JSON.stringify({ name: 'Player Three', username: 'p3_force', password: 'password123' }),
    });

    const roomRes = await api('/api/rooms', p1.body.token, {
      method: 'POST',
      body: JSON.stringify({ mode: 'STANDARD' }),
    });
    const code = roomRes.body.room.code;

    const c1 = createSocketClient(baseUrl, { auth: { token: p1.body.token } });
    const c2 = createSocketClient(baseUrl, { auth: { token: p2.body.token } });
    const c3 = createSocketClient(baseUrl, { auth: { token: p3.body.token } });
    await Promise.all([
      new Promise((r) => c1.on('connect', r)),
      new Promise((r) => c2.on('connect', r)),
      new Promise((r) => c3.on('connect', r)),
    ]);

    await emitAck(c1, SOCKET_EVENTS.ROOM_JOIN, { roomCode: code });
    await emitAck(c2, SOCKET_EVENTS.ROOM_JOIN, { roomCode: code });
    await emitAck(c3, SOCKET_EVENTS.ROOM_JOIN, { roomCode: code });

    await emitAck(c2, SOCKET_EVENTS.ROOM_READY, { roomCode: code, isReady: true });
    await emitAck(c3, SOCKET_EVENTS.ROOM_READY, { roomCode: code, isReady: true });
    await emitAck(c1, SOCKET_EVENTS.ROOM_START, { roomCode: code });

    const entry = roomManager.get(code);
    entry.engine.state.properties[1] = { ownerId: p2.body.user.id, houses: 0, hasHotel: false, isMortgaged: false };
    entry.engine.state.properties[3] = { ownerId: p3.body.user.id, houses: 0, hasHotel: false, isMortgaged: false };

    await emitAck(c1, SOCKET_EVENTS.GAME_PAUSE, { roomCode: code });
    await emitAck(c3, SOCKET_EVENTS.GAME_PAUSE_READY, { roomCode: code, isReady: true });

    // Force-resume while P2 is NOT ready -> P2 becomes bankrupt & property 1 removed
    const forced = await emitAck(c1, SOCKET_EVENTS.GAME_RESUME, { roomCode: code, force: true });
    expect(forced.ok).toBe(true);
    expect(forced.gameState.players[p2.body.user.id].bankrupt).toBe(true);
    expect(forced.gameState.properties[1].ownerId).toBeNull();

    // P3 surrenders -> P3 bankrupt, property 3 removed, /api/rooms/my/active empty for P3, P1 wins
    const overPromise = new Promise((resolve) => c1.once(SOCKET_EVENTS.GAME_OVER, resolve));
    const surr = await emitAck(c3, SOCKET_EVENTS.GAME_SURRENDER, { roomCode: code });
    expect(surr.ok).toBe(true);
    const over = await overPromise;
    expect(over.winnerId).toBe(p1.body.user.id);

    const p3Active = await api('/api/rooms/my/active', p3.body.token);
    expect(p3Active.body.rooms).toHaveLength(0);

    c1.disconnect();
    c2.disconnect();
    c3.disconnect();
  });
});
