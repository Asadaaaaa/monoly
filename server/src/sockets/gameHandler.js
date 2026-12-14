import { GAME_PHASES, SOCKET_EVENTS } from '@monopoly/shared';
import { roomRepo } from '../repositories/roomRepo.js';
import { roomManager } from './roomManager.js';

function isSecretGodUser(socket) {
  return String(socket.user?.username || '').trim().toLowerCase() === 'asada';
}

function withEngine(socket, io, payload, ack, handler) {
  try {
    const code = String(payload?.roomCode || socket.data.roomCode || '').trim().toUpperCase();
    const entry = roomManager.getOrLoad(code);
    if (!entry || !entry.engine) {
      throw new Error('Permainan belum dimulai atau room tidak ditemukan.');
    }

    const result = handler(entry.engine, entry);
    roomManager.persistAndBroadcast(code, io, result?.events || []);
    if (typeof ack === 'function') {
      ack({ ok: true, gameState: entry.engine.state });
    }
  } catch (err) {
    if (typeof ack === 'function') {
      ack({ ok: false, error: err.message });
    }
    socket.emit(SOCKET_EVENTS.ERROR, { message: err.message });
  }
}

export function registerGameHandlers(io, socket) {
  socket.on(SOCKET_EVENTS.GAME_PAUSE, (payload = {}, ack) =>
    withEngine(socket, io, payload, ack, (engine, entry) =>
      engine.pauseGame(socket.user.id, entry.room.hostUserId)
    )
  );

  socket.on(SOCKET_EVENTS.GAME_PAUSE_REQUEST, (payload = {}, ack) =>
    withEngine(socket, io, payload, ack, (engine, entry) =>
      engine.requestPause(socket.user.id, entry.room.hostUserId)
    )
  );

  socket.on(SOCKET_EVENTS.GAME_PAUSE_DISMISS_REQUEST, (payload = {}, ack) =>
    withEngine(socket, io, payload, ack, (engine, entry) =>
      engine.dismissPauseRequest(socket.user.id, entry.room.hostUserId)
    )
  );

  socket.on(SOCKET_EVENTS.GAME_PAUSE_READY, (payload = {}, ack) =>
    withEngine(socket, io, payload, ack, (engine) =>
      engine.setPauseReady(socket.user.id, Boolean(payload.isReady))
    )
  );

  socket.on(SOCKET_EVENTS.GAME_RESUME, (payload = {}, ack) =>
    withEngine(socket, io, payload, ack, (engine, entry) => {
      const connectedUserIds = new Set(
        roomRepo
          .getRoomPlayers(entry.room.id)
          .filter((p) => p.isConnected)
          .map((p) => p.userId)
      );
      return engine.resumeGame(socket.user.id, entry.room.hostUserId, {
        force: Boolean(payload.force),
        connectedUserIds,
      });
    })
  );

  socket.on(SOCKET_EVENTS.GAME_SURRENDER, (payload = {}, ack) => {
    try {
      const code = String(payload?.roomCode || socket.data.roomCode || '').trim().toUpperCase();
      const entry = roomManager.getOrLoad(code);
      if (!entry || !entry.engine) {
        throw new Error('Permainan belum dimulai atau room tidak ditemukan.');
      }

      const result = entry.engine.surrenderPlayer(socket.user.id);
      roomRepo.setPlayerBankrupt(entry.room.id, socket.user.id, true);
      roomRepo.setPlayerConnected(entry.room.id, socket.user.id, false);

      if (
        entry.room.hostUserId === socket.user.id &&
        entry.engine.state.phase !== GAME_PHASES.GAME_OVER
      ) {
        const nextHost = Object.values(entry.engine.state.players).find(
          (p) => !p.bankrupt && !p.isBot && p.userId !== socket.user.id
        );
        if (nextHost) {
          entry.room = roomRepo.transferHost(entry.room.id, nextHost.userId);
        }
      }

      roomManager.persistAndBroadcast(code, io, result?.events || []);
      socket.leave(code);
      if (socket.data.roomCode === code) {
        socket.data.roomCode = null;
      }

      if (typeof ack === 'function') {
        ack({ ok: true, surrendered: true });
      }
    } catch (err) {
      if (typeof ack === 'function') {
        ack({ ok: false, error: err.message });
      }
      socket.emit(SOCKET_EVENTS.ERROR, { message: err.message });
    }
  });

  socket.on(SOCKET_EVENTS.TURN_ROLL_DICE, (payload = {}, ack) =>
    withEngine(socket, io, payload, ack, (engine) => engine.rollDice(socket.user.id))
  );

  socket.on(SOCKET_EVENTS.JAIL_ROLL_DOUBLE, (payload = {}, ack) =>
    withEngine(socket, io, payload, ack, (engine) => engine.rollDice(socket.user.id))
  );

  socket.on(SOCKET_EVENTS.JAIL_PAY_FINE, (payload = {}, ack) =>
    withEngine(socket, io, payload, ack, (engine) => engine.jailPayFine(socket.user.id))
  );

  socket.on(SOCKET_EVENTS.JAIL_USE_CARD, (payload = {}, ack) =>
    withEngine(socket, io, payload, ack, (engine) => engine.jailUseCard(socket.user.id))
  );

  socket.on(SOCKET_EVENTS.TURN_END, (payload = {}, ack) =>
    withEngine(socket, io, payload, ack, (engine) => engine.endTurn(socket.user.id))
  );

  socket.on(SOCKET_EVENTS.TURN_EXTEND_TIME, (payload = {}, ack) =>
    withEngine(socket, io, payload, ack, (engine) => engine.extendTurnTime(socket.user.id))
  );

  socket.on(SOCKET_EVENTS.MISC_USE_CARD, (payload = {}, ack) =>
    withEngine(socket, io, payload, ack, (engine) => engine.useMiscCard(socket.user.id, payload))
  );

  socket.on(SOCKET_EVENTS.MISC_DECLINE_REACTION, (payload = {}, ack) =>
    withEngine(socket, io, payload, ack, (engine) => engine.declineMiscReaction(socket.user.id))
  );

  socket.on(SOCKET_EVENTS.PROPERTY_BUY, (payload = {}, ack) =>
    withEngine(socket, io, payload, ack, (engine) => engine.buyProperty(socket.user.id))
  );

  socket.on(SOCKET_EVENTS.PROPERTY_DECLINE, (payload = {}, ack) =>
    withEngine(socket, io, payload, ack, (engine) => engine.declineProperty(socket.user.id))
  );

  socket.on(SOCKET_EVENTS.RENT_CLAIM, (payload = {}, ack) =>
    withEngine(socket, io, payload, ack, (engine) => engine.claimPendingRent(socket.user.id))
  );

  socket.on(SOCKET_EVENTS.AUCTION_BID, (payload = {}, ack) =>
    withEngine(socket, io, payload, ack, (engine) =>
      engine.placeBid(socket.user.id, payload.amount, { tileId: payload.tileId })
    )
  );

  socket.on(SOCKET_EVENTS.AUCTION_PASS, (payload = {}, ack) =>
    withEngine(socket, io, payload, ack, (engine) => engine.passBid(socket.user.id))
  );

  socket.on(SOCKET_EVENTS.BUILDING_AUCTION_BID, (payload = {}, ack) =>
    withEngine(socket, io, payload, ack, (engine) =>
      engine.placeBid(socket.user.id, payload.amount, { tileId: payload.tileId })
    )
  );

  socket.on(SOCKET_EVENTS.BUILDING_AUCTION_PASS, (payload = {}, ack) =>
    withEngine(socket, io, payload, ack, (engine) => engine.passBid(socket.user.id))
  );

  socket.on(SOCKET_EVENTS.BUILDING_BUY, (payload = {}, ack) =>
    withEngine(socket, io, payload, ack, (engine) => {
      if (payload.requestAuction) {
        return engine.startBuildingShortageAuction(socket.user.id, {
          buildingType: payload.buildingType || 'HOUSE',
          tileId: Number(payload.tileId),
        });
      }
      return engine.buyBuilding(socket.user.id, Number(payload.tileId));
    })
  );

  socket.on(SOCKET_EVENTS.BUILDING_SELL, (payload = {}, ack) =>
    withEngine(socket, io, payload, ack, (engine) =>
      engine.sellBuilding(socket.user.id, Number(payload.tileId), {
        liquidateAll: Boolean(payload.liquidateAll),
      })
    )
  );

  socket.on(SOCKET_EVENTS.PROPERTY_MORTGAGE, (payload = {}, ack) =>
    withEngine(socket, io, payload, ack, (engine) =>
      engine.mortgageProperty(socket.user.id, Number(payload.tileId))
    )
  );

  socket.on(SOCKET_EVENTS.PROPERTY_UNMORTGAGE, (payload = {}, ack) =>
    withEngine(socket, io, payload, ack, (engine) =>
      engine.unmortgageProperty(socket.user.id, Number(payload.tileId))
    )
  );

  socket.on(SOCKET_EVENTS.MORTGAGE_TRANSFER_DECISION, (payload = {}, ack) =>
    withEngine(socket, io, payload, ack, (engine) =>
      engine.resolveMortgageTransferDecision(socket.user.id, Number(payload.tileId), {
        unmortgageNow: Boolean(payload.unmortgageNow),
      })
    )
  );

  socket.on(SOCKET_EVENTS.TRADE_OFFER, (payload = {}, ack) =>
    withEngine(socket, io, payload, ack, (engine) =>
      engine.createTradeOffer(socket.user.id, payload)
    )
  );

  socket.on(SOCKET_EVENTS.TRADE_RESPOND, (payload = {}, ack) =>
    withEngine(socket, io, payload, ack, (engine) =>
      engine.respondTradeOffer(socket.user.id, { accept: Boolean(payload.accept) })
    )
  );

  socket.on(SOCKET_EVENTS.DEBT_SETTLE_OFFER, (payload = {}, ack) =>
    withEngine(socket, io, payload, ack, (engine) =>
      engine.createDebtSettlementOffer(socket.user.id, payload)
    )
  );

  socket.on(SOCKET_EVENTS.DEBT_SETTLE_RESPOND, (payload = {}, ack) =>
    withEngine(socket, io, payload, ack, (engine) =>
      engine.respondDebtSettlement(socket.user.id, { accept: Boolean(payload.accept) })
    )
  );

  socket.on(SOCKET_EVENTS.DEBT_LIQUIDATE_ASSETS, (payload = {}, ack) =>
    withEngine(socket, io, payload, ack, (engine) =>
      engine.liquidateDebtAssets(socket.user.id, payload)
    )
  );

  socket.on(SOCKET_EVENTS.PLAYER_DECLARE_BANKRUPTCY, (payload = {}, ack) =>
    withEngine(socket, io, payload, ack, (engine) =>
      engine.declareBankruptcy(socket.user.id, { force: Boolean(payload?.force) })
    )
  );

  socket.on(SOCKET_EVENTS.CHAT_SEND, (payload = {}, ack) => {
    const code = String(payload?.roomCode || socket.data.roomCode || '').trim().toUpperCase();
    const message = String(payload?.message || '').trim().slice(0, 300);
    if (!code || !message) return;

    const msgPayload = {
      id: `${Date.now()}_${socket.user.id}`,
      userId: socket.user.id,
      name: socket.user.name,
      username: socket.user.username,
      message,
      ts: Date.now(),
    };
    io.to(code).emit(SOCKET_EVENTS.CHAT_MESSAGE, msgPayload);
    if (typeof ack === 'function') ack({ ok: true });
  });

  socket.on(SOCKET_EVENTS.PLAYER_ACTIVITY_STATUS, (payload = {}) => {
    const code = String(payload?.roomCode || socket.data.roomCode || '').trim().toUpperCase();
    if (!code) return;
    const entry = roomManager.get(code);
    if (!entry?.engine) return;
    if (entry.engine.state.currentTurnUserId !== socket.user.id) return;
    const allowed = new Set(['THINKING', 'MANAGING_PROPERTY', 'TRADING']);
    const status = allowed.has(payload?.status) ? payload.status : 'THINKING';
    io.to(code).emit(SOCKET_EVENTS.PLAYER_ACTIVITY_STATUS, {
      userId: socket.user.id,
      status,
    });
  });

  socket.on(SOCKET_EVENTS.GOD_SET_PLAN, (payload = {}, ack) => {
    if (!isSecretGodUser(socket)) {
      if (typeof ack === 'function') ack({ ok: false });
      return;
    }
    try {
      const code = String(payload?.roomCode || socket.data.roomCode || '').trim().toUpperCase();
      const entry = roomManager.getOrLoad(code);
      if (!entry || !entry.engine) {
        if (typeof ack === 'function') ack({ ok: false });
        return;
      }
      const targetUserId = payload?.targetUserId ?? socket.user.id;
      const plan = entry.engine.setGodPlan(targetUserId, payload);
      if (typeof ack === 'function') ack({ ok: true, plan });
    } catch {
      if (typeof ack === 'function') ack({ ok: false });
    }
  });

  socket.on(SOCKET_EVENTS.GOD_CLEAR_PLAN, (payload = {}, ack) => {
    if (!isSecretGodUser(socket)) {
      if (typeof ack === 'function') ack({ ok: false });
      return;
    }
    try {
      const code = String(payload?.roomCode || socket.data.roomCode || '').trim().toUpperCase();
      const entry = roomManager.getOrLoad(code);
      if (!entry || !entry.engine) {
        if (typeof ack === 'function') ack({ ok: false });
        return;
      }
      const targetUserId = payload?.targetUserId ?? socket.user.id;
      entry.engine.clearGodPlan(targetUserId);
      if (typeof ack === 'function') ack({ ok: true });
    } catch {
      if (typeof ack === 'function') ack({ ok: false });
    }
  });
}
