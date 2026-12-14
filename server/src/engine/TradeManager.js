import {
  GAME_PHASES,
  MISC_HAND_LIMIT,
  SOCKET_EVENTS,
  canTradeProperty,
  getTileById,
  getTotalMiscCardCount,
} from '@monopoly/shared';
import { PropertyManager } from './PropertyManager.js';

export class TradeManager {
  static createTradeOffer(engine, fromUserId, payload = {}) {
    engine.assertNotPaused();
    if (engine.state.currentTurnUserId !== fromUserId) {
      throw new Error('You can only create a trade offer during your own turn.');
    }
    if (engine.state.phase === GAME_PHASES.WAITING_ROLL) {
      throw new Error('Roll dice first before creating a trade.');
    }
    if ([GAME_PHASES.MOVING, GAME_PHASES.AUCTION, GAME_PHASES.GAME_OVER].includes(engine.state.phase)) {
      throw new Error('Tidak dapat mengajukan trade saat fase bergerak atau lelang.');
    }
    if (engine.state.activeTrade) {
      throw new Error('Masih ada penawaran trade lain yang menunggu respons.');
    }

    const toUserId = Number(payload.toUserId);
    const offerCash = Math.max(0, Math.floor(Number(payload.offerCash || 0)));
    const requestCash = Math.max(0, Math.floor(Number(payload.requestCash || 0)));
    const offerProperties = Array.isArray(payload.offerProperties) ? [...new Set(payload.offerProperties.map(Number))] : [];
    const requestProperties = Array.isArray(payload.requestProperties) ? [...new Set(payload.requestProperties.map(Number))] : [];
    const offerJailCards = Math.max(0, Math.floor(Number(payload.offerJailCards || 0)));
    const requestJailCards = Math.max(0, Math.floor(Number(payload.requestJailCards || 0)));
    const offerMiscCardIds = Array.isArray(payload.offerMiscCardIds)
      ? [...new Set(payload.offerMiscCardIds.map(String))]
      : [];
    const requestMiscCardIds = Array.isArray(payload.requestMiscCardIds)
      ? [...new Set(payload.requestMiscCardIds.map(String))]
      : [];

    const fromPlayer = engine.state.players[fromUserId];
    const toPlayer = engine.state.players[toUserId];
    if (!fromPlayer || fromPlayer.bankrupt || !toPlayer || toPlayer.bankrupt || fromUserId === toUserId) {
      throw new Error('Target pemain untuk trade tidak valid.');
    }
    if (engine.state.phase === GAME_PHASES.DEBT_RESOLUTION) {
      throw new Error('Pemain dalam status penyelesaian utang harus melunasi utang atau menggunakan penyelesaian ke kreditur.');
    }

    const fromMiscHand = fromPlayer.miscCards || [];
    const toMiscHand = toPlayer.miscCards || [];
    const offerMiscCards = offerMiscCardIds.map((id) => {
      const card = fromMiscHand.find((c) => c.id === id);
      if (!card) throw new Error('Selected Misc card is not in your hand.');
      return { id: card.id, type: card.type };
    });
    const requestMiscCards = requestMiscCardIds.map((id) => {
      const card = toMiscHand.find((c) => c.id === id);
      if (!card) throw new Error('Requested Misc card is not in opponent hand.');
      return { id: card.id, type: card.type };
    });

    const fromGivesNonCash = offerProperties.length > 0 || offerJailCards > 0 || offerMiscCards.length > 0;
    const toGivesNonCash = requestProperties.length > 0 || requestJailCards > 0 || requestMiscCards.length > 0;

    if (
      offerCash === 0 &&
      requestCash === 0 &&
      !fromGivesNonCash &&
      !toGivesNonCash
    ) {
      throw new Error('Penawaran trade tidak boleh kosong.');
    }

    if (fromPlayer.cash < offerCash || toPlayer.cash < requestCash) {
      throw new Error('Saldo kas salah satu pemain tidak mencukupi.');
    }
    if (fromPlayer.getOutOfJailCardEntries.length < offerJailCards || toPlayer.getOutOfJailCardEntries.length < requestJailCards) {
      throw new Error('Jumlah kartu Bebas Penjara tidak mencukupi.');
    }

    const fromGiveTotalMisc = offerJailCards + offerMiscCards.length;
    const toGiveTotalMisc = requestJailCards + requestMiscCards.length;
    const fromAfterMisc = getTotalMiscCardCount(fromPlayer) - fromGiveTotalMisc + toGiveTotalMisc;
    const toAfterMisc = getTotalMiscCardCount(toPlayer) - toGiveTotalMisc + fromGiveTotalMisc;
    if (toGiveTotalMisc > fromGiveTotalMisc && fromAfterMisc > MISC_HAND_LIMIT) {
      throw new Error(`Your Misc hand limit is ${MISC_HAND_LIMIT} cards.`);
    }
    if (fromGiveTotalMisc > toGiveTotalMisc && toAfterMisc > MISC_HAND_LIMIT) {
      throw new Error(`${toPlayer.name}'s Misc hand limit is ${MISC_HAND_LIMIT} cards.`);
    }

    for (const tileId of offerProperties) {
      if (!canTradeProperty(engine.state, fromUserId, tileId)) {
        const tile = getTileById(tileId);
        throw new Error(`Properti ${tile?.name || tileId} tidak dapat ditukar (pastikan tidak ada bangunan di grup warnanya).`);
      }
    }
    for (const tileId of requestProperties) {
      if (!canTradeProperty(engine.state, toUserId, tileId)) {
        const tile = getTileById(tileId);
        throw new Error(`Properti ${tile?.name || tileId} milik lawan tidak dapat ditukar (masih ada bangunan di grup warna).`);
      }
    }

    engine.state.lastRollContext = null;
    engine.state.activeTrade = {
      id: `tr_${engine.now()}`,
      fromUserId,
      toUserId,
      offerCash,
      requestCash,
      offerProperties,
      requestProperties,
      offerJailCards,
      requestJailCards,
      offerMiscCards,
      requestMiscCards,
      createdAt: engine.now(),
    };

    engine.logActivity(`${fromPlayer.name} mengirim tawaran trade ke ${toPlayer.name}.`);
    engine.emit(SOCKET_EVENTS.TRADE_RECEIVED, { ...engine.state.activeTrade });
    return engine.result();
  }

  static respondTradeOffer(engine, userId, { accept }) {
    engine.assertNotPaused();
    const trade = engine.state.activeTrade;
    if (!trade) {
      throw new Error('Tidak ada tawaran trade yang aktif.');
    }
    if (trade.toUserId !== userId && !(trade.fromUserId === userId && !accept)) {
      throw new Error('Anda tidak berhak merespons tawaran trade ini.');
    }

    const fromPlayer = engine.state.players[trade.fromUserId];
    const toPlayer = engine.state.players[trade.toUserId];

    if (!accept) {
      engine.state.activeTrade = null;
      engine.logActivity(`Trade antara ${fromPlayer.name} dan ${toPlayer.name} dibatalkan/ditolak.`);
      engine.emit(SOCKET_EVENTS.TRADE_RESOLVED, { tradeId: trade.id, accepted: false });
      return engine.result();
    }

    // Re-validate before execution
    if (fromPlayer.cash < trade.offerCash || toPlayer.cash < trade.requestCash) {
      engine.state.activeTrade = null;
      throw new Error('Saldo kas sudah berubah dan tidak mencukupi.');
    }
    if (
      (fromPlayer.getOutOfJailCardEntries?.length || 0) < (trade.offerJailCards || 0) ||
      (toPlayer.getOutOfJailCardEntries?.length || 0) < (trade.requestJailCards || 0)
    ) {
      engine.state.activeTrade = null;
      throw new Error('Jumlah kartu Bebas Penjara sudah berubah dan tidak mencukupi.');
    }
    const offerMiscList = trade.offerMiscCards || [];
    const requestMiscList = trade.requestMiscCards || [];
    if (!Array.isArray(fromPlayer.miscCards)) fromPlayer.miscCards = [];
    if (!Array.isArray(toPlayer.miscCards)) toPlayer.miscCards = [];
    for (const mc of offerMiscList) {
      if (!fromPlayer.miscCards.some((c) => c.id === mc.id)) {
        engine.state.activeTrade = null;
        throw new Error('Offered Misc cards are no longer available.');
      }
    }
    for (const mc of requestMiscList) {
      if (!toPlayer.miscCards.some((c) => c.id === mc.id)) {
        engine.state.activeTrade = null;
        throw new Error('Requested Misc cards are no longer available.');
      }
    }
    const fromGiveTotalMisc = (trade.offerJailCards || 0) + offerMiscList.length;
    const toGiveTotalMisc = (trade.requestJailCards || 0) + requestMiscList.length;
    const fromAfterMisc = getTotalMiscCardCount(fromPlayer) - fromGiveTotalMisc + toGiveTotalMisc;
    const toAfterMisc = getTotalMiscCardCount(toPlayer) - toGiveTotalMisc + fromGiveTotalMisc;
    if (
      (toGiveTotalMisc > fromGiveTotalMisc && fromAfterMisc > MISC_HAND_LIMIT) ||
      (fromGiveTotalMisc > toGiveTotalMisc && toAfterMisc > MISC_HAND_LIMIT)
    ) {
      engine.state.activeTrade = null;
      throw new Error(`Misc hand limit (${MISC_HAND_LIMIT}) exceeded.`);
    }
    for (const id of trade.offerProperties) {
      if (!canTradeProperty(engine.state, trade.fromUserId, id)) {
        engine.state.activeTrade = null;
        throw new Error('Status properti yang ditawarkan sudah berubah.');
      }
    }
    for (const id of trade.requestProperties) {
      if (!canTradeProperty(engine.state, trade.toUserId, id)) {
        engine.state.activeTrade = null;
        throw new Error('Status properti yang diminta sudah berubah.');
      }
    }

    // Execute cash, jail cards & tactical Misc cards swap
    fromPlayer.cash = fromPlayer.cash - trade.offerCash + trade.requestCash;
    toPlayer.cash = toPlayer.cash - trade.requestCash + trade.offerCash;

    for (let i = 0; i < trade.offerJailCards; i += 1) {
      const card = fromPlayer.getOutOfJailCardEntries.shift();
      if (card) toPlayer.getOutOfJailCardEntries.push(card);
    }
    for (let i = 0; i < trade.requestJailCards; i += 1) {
      const card = toPlayer.getOutOfJailCardEntries.shift();
      if (card) fromPlayer.getOutOfJailCardEntries.push(card);
    }
    fromPlayer.getOutOfJailCards = fromPlayer.getOutOfJailCardEntries.length;
    toPlayer.getOutOfJailCards = toPlayer.getOutOfJailCardEntries.length;

    for (const mc of offerMiscList) {
      const idx = fromPlayer.miscCards.findIndex((c) => c.id === mc.id);
      if (idx !== -1) {
        const [moved] = fromPlayer.miscCards.splice(idx, 1);
        toPlayer.miscCards.push(moved);
      }
    }
    for (const mc of requestMiscList) {
      const idx = toPlayer.miscCards.findIndex((c) => c.id === mc.id);
      if (idx !== -1) {
        const [moved] = toPlayer.miscCards.splice(idx, 1);
        fromPlayer.miscCards.push(moved);
      }
    }

    const mortgagedTransfers = [];
    for (const tileId of trade.offerProperties) {
      engine.state.properties[tileId].ownerId = trade.toUserId;
      engine.state.properties[tileId].rentSurgeOwnerId = null;
      if (engine.state.properties[tileId].isMortgaged) {
        mortgagedTransfers.push({ recipientId: trade.toUserId, tileId });
      }
    }
    for (const tileId of trade.requestProperties) {
      engine.state.properties[tileId].ownerId = trade.fromUserId;
      engine.state.properties[tileId].rentSurgeOwnerId = null;
      if (engine.state.properties[tileId].isMortgaged) {
        mortgagedTransfers.push({ recipientId: trade.fromUserId, tileId });
      }
    }

    engine.state.activeTrade = null;
    engine.logActivity(`Trade antara ${fromPlayer.name} dan ${toPlayer.name} berhasil disetujui!`);
    engine.emit(SOCKET_EVENTS.TRADE_RESOLVED, {
      tradeId: trade.id,
      accepted: true,
      trade,
    });

    for (const transfer of mortgagedTransfers) {
      PropertyManager.handleMortgagedPropertyTransfer(engine, transfer.recipientId, transfer.tileId);
    }

    return engine.result();
  }

  static createDebtSettlementOffer(
    engine,
    debtorId,
    { cashAmount = 0, propertyIds = [], jailCardCount = 0, miscCardIds = [] } = {}
  ) {
    engine.assertNotPaused();
    if (engine.state.phase !== GAME_PHASES.DEBT_RESOLUTION || !engine.state.pendingDebt) {
      throw new Error('Tidak sedang berada dalam fase penyelesaian utang.');
    }

    const debt = engine.state.pendingDebt;
    if (debt.debtorId !== debtorId) {
      throw new Error('Hanya pihak yang berutang yang dapat mengajukan penyelesaian.');
    }
    if (debt.creditorId === 'BANK') {
      throw new Error('Utang ke Bank hanya bisa dilunasi secara tunai (jual bangunan/gadai aset) atau bangkrut.');
    }

    const cash = Math.max(0, Math.floor(Number(cashAmount) || 0));
    const uniqueProps = [...new Set((propertyIds || []).map(Number).filter(Number.isInteger))];
    const jailCards = Math.max(0, Math.floor(Number(jailCardCount) || 0));
    const uniqueMiscIds = [...new Set((miscCardIds || []).map(String))];
    const debtor = engine.state.players[debtorId];

    if (Math.max(0, debtor.cash || 0) < cash) {
      throw new Error('Kas tunai yang ditawarkan melebihi saldo Anda.');
    }
    if ((debtor.getOutOfJailCardEntries?.length || 0) < jailCards) {
      throw new Error('Jumlah kartu Bebas Penjara tidak mencukupi.');
    }
    const debtorMisc = debtor.miscCards || [];
    const selectedMiscCards = uniqueMiscIds.map((id) => {
      const card = debtorMisc.find((c) => c.id === id);
      if (!card) throw new Error('Selected Misc card is not in your hand.');
      return { id: card.id, type: card.type };
    });
    for (const tileId of uniqueProps) {
      const prop = engine.state.properties?.[tileId];
      if (!prop || prop.ownerId !== debtorId) {
        const tile = getTileById(tileId);
        throw new Error(`Properti ${tile?.name || tileId} bukan milik Anda.`);
      }
    }
    if (cash === 0 && uniqueProps.length === 0 && jailCards === 0 && selectedMiscCards.length === 0) {
      throw new Error('Tawarkan minimal uang tunai, 1 properti, atau 1 kartu Misc.');
    }

    debt.settlementOffer = {
      debtorId,
      creditorId: debt.creditorId,
      cashAmount: cash,
      propertyIds: uniqueProps,
      jailCardCount: jailCards,
      miscCards: selectedMiscCards,
    };

    const creditor = engine.state.players[debt.creditorId];
    const totalMiscOffered = jailCards + selectedMiscCards.length;
    engine.logActivity(
      `${debtor.name} menawarkan penyelesaian utang $${debt.amount} ke ${creditor.name} ($${cash} + ${uniqueProps.length} properti + ${totalMiscOffered} misc).`
    );
    engine.emit(SOCKET_EVENTS.TRADE_RECEIVED, {
      type: 'DEBT_SETTLEMENT',
      ...debt.settlementOffer,
    });
    return engine.result();
  }

  static respondDebtSettlement(engine, creditorId, { accept }) {
    engine.assertNotPaused();
    const debt = engine.state.pendingDebt;
    if (engine.state.phase !== GAME_PHASES.DEBT_RESOLUTION || !debt || !debt.settlementOffer) {
      throw new Error('Tidak ada tawaran penyelesaian utang yang aktif.');
    }
    if (debt.creditorId !== creditorId) {
      throw new Error('Hanya kreditur yang dapat merespons penyelesaian utang ini.');
    }

    const offer = debt.settlementOffer;
    const debtor = engine.state.players[debt.debtorId];
    const creditor = engine.state.players[creditorId];

    if (!accept) {
      debt.settlementOffer = null;
      engine.logActivity(`${creditor.name} menolak tawaran penyelesaian utang dari ${debtor.name}.`);
      engine.emit(SOCKET_EVENTS.TRADE_RESOLVED, { type: 'DEBT_SETTLEMENT', accepted: false });
      return engine.result();
    }

    // Execute settlement (cash, Misc GOOJF cards, and properties including buildings/mortgages)
    debtor.cash -= offer.cashAmount;
    creditor.cash += offer.cashAmount;

    const jailCount = Math.min(
      offer.jailCardCount || 0,
      debtor.getOutOfJailCardEntries?.length || 0
    );
    for (let i = 0; i < jailCount; i += 1) {
      const card = debtor.getOutOfJailCardEntries.shift();
      if (card) {
        creditor.getOutOfJailCardEntries.push(card);
      }
    }
    debtor.getOutOfJailCards = debtor.getOutOfJailCardEntries.length;
    creditor.getOutOfJailCards = creditor.getOutOfJailCardEntries.length;

    if (!Array.isArray(debtor.miscCards)) debtor.miscCards = [];
    if (!Array.isArray(creditor.miscCards)) creditor.miscCards = [];
    let miscMovedCount = 0;
    for (const mc of offer.miscCards || []) {
      const idx = debtor.miscCards.findIndex((c) => c.id === mc.id);
      if (idx !== -1) {
        const [moved] = debtor.miscCards.splice(idx, 1);
        creditor.miscCards.push(moved);
        miscMovedCount += 1;
      }
    }

    const mortgagedTransfers = [];
    for (const tileId of offer.propertyIds) {
      engine.state.properties[tileId].ownerId = creditorId;
      engine.state.properties[tileId].rentSurgeOwnerId = null;
      if (engine.state.properties[tileId].isMortgaged) {
        mortgagedTransfers.push({ recipientId: creditorId, tileId });
      }
    }

    engine.logActivity(
      `${creditor.name} menyetujui penyelesaian utang dari ${debtor.name} ($${offer.cashAmount} + ${offer.propertyIds.length} properti + ${jailCount + miscMovedCount} misc).`
    );
    engine.emit(SOCKET_EVENTS.TRADE_RESOLVED, {
      type: 'DEBT_SETTLEMENT',
      accepted: true,
      offer,
    });

    engine.completePendingDebt();

    for (const transfer of mortgagedTransfers) {
      PropertyManager.handleMortgagedPropertyTransfer(engine, transfer.recipientId, transfer.tileId);
    }

    return engine.result();
  }
}
