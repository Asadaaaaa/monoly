import crypto from 'node:crypto';
import {
  DEFAULT_ROOM_SETTINGS,
  GAME_MODES,
  GAME_PHASES,
  PLAYER_COLOURS,
  SOCKET_EVENTS,
  STARTING_CASH,
  TIME_EXTEND_MAX_PER_TURN,
  TIME_EXTEND_SECONDS,
  TITLE_DEED_IDS,
  TOTAL_HOTELS,
  TOTAL_HOUSES,
  canStartPropertyAuction,
  getDeckCards,
  getPlayerTimeExtendCost,
  getTileById,
} from '@monopoly/shared';
import { DiceAndMovement } from './DiceAndMovement.js';
import { PropertyManager } from './PropertyManager.js';
import { AuctionManager } from './AuctionManager.js';
import { TradeManager } from './TradeManager.js';
import { BankruptcyManager } from './BankruptcyManager.js';
import { MiscCardManager } from './MiscCardManager.js';

function shuffleArray(arr, shuffleFn) {
  const copy = [...arr];
  if (typeof shuffleFn === 'function') {
    return shuffleFn(copy);
  }
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = crypto.randomInt(0, i + 1);
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export class GameEngine {
  constructor(state, options = {}) {
    this.state = state;
    this.rng = options.rng || (() => [crypto.randomInt(1, 7), crypto.randomInt(1, 7)]);
    this.now = options.now || (() => Date.now());
    this.events = [];
    this.godPlans = {};
    this.pendingForcedCard = null;
  }

  setGodPlan(targetUserId, plan = {}) {
    const uid = Number(targetUserId);
    const player = this.state.players?.[uid];
    if (!player || player.bankrupt) return null;

    const steps = Number(plan.steps);
    if (!Number.isInteger(steps) || steps < 2 || steps > 12) {
      throw new Error('Invalid step count.');
    }

    const cardDeck =
      plan.cardDeck === 'chance' || plan.cardDeck === 'communityChest' ? plan.cardDeck : null;
    const cardId =
      cardDeck && plan.cardId != null && Number.isInteger(Number(plan.cardId))
        ? Number(plan.cardId)
        : null;
    const forceDouble =
      plan.forceDouble === true ? true : plan.forceDouble === false ? false : null;

    this.godPlans[uid] = {
      steps,
      tileId: plan.tileId != null ? Number(plan.tileId) : (player.position + steps) % 40,
      cardDeck,
      cardId,
      forceDouble,
    };
    return this.godPlans[uid];
  }

  clearGodPlan(targetUserId) {
    const uid = Number(targetUserId);
    delete this.godPlans[uid];
  }

  consumeGodPlan(userId) {
    const uid = Number(userId);
    const plan = this.godPlans?.[uid] || null;
    if (plan) {
      delete this.godPlans[uid];
    }
    return plan;
  }

  consumeForcedCard(userId, deckKey) {
    const uid = Number(userId);
    const forced = this.pendingForcedCard;
    if (forced && forced.userId === uid && forced.deck === deckKey) {
      this.pendingForcedCard = null;
      return forced.cardId;
    }
    return null;
  }

  pickDiceForSteps(steps, { avoidDoubles = false, preferDoubles = false, forceDouble = null } = {}) {
    const total = Math.min(12, Math.max(2, Number(steps) || 2));
    const pairs = [];
    for (let d1 = 1; d1 <= 6; d1 += 1) {
      const d2 = total - d1;
      if (d2 >= 1 && d2 <= 6) {
        pairs.push([d1, d2]);
      }
    }
    if (forceDouble === true) {
      const doubles = pairs.filter(([a, b]) => a === b);
      if (doubles.length > 0) return doubles[0];
    }
    if (forceDouble === false) {
      const nonDoubles = pairs.filter(([a, b]) => a !== b);
      if (nonDoubles.length > 0) {
        return nonDoubles[crypto.randomInt(0, nonDoubles.length)];
      }
    }
    if (preferDoubles) {
      const doubles = pairs.filter(([a, b]) => a === b);
      if (doubles.length > 0) return doubles[0];
    }
    if (avoidDoubles) {
      const nonDoubles = pairs.filter(([a, b]) => a !== b);
      if (nonDoubles.length > 0) {
        return nonDoubles[crypto.randomInt(0, nonDoubles.length)];
      }
    }
    return pairs[crypto.randomInt(0, pairs.length)];
  }

  static createInitialState({ players, mode = GAME_MODES.STANDARD, settings = {}, now = Date.now(), shuffleFn } = {}) {
    const mergedSettings = {
      ...DEFAULT_ROOM_SETTINGS,
      ...settings,
      mode,
    };

    const properties = {};
    for (const tileId of TITLE_DEED_IDS) {
      properties[tileId] = {
        ownerId: null,
        houses: 0,
        hasHotel: false,
        isMortgaged: false,
        rentSurgeOwnerId: null,
        frozenByUserId: null,
      };
    }

    const playerMap = {};
    const matchStats = {};
    const turnOrder = [];

    players.forEach((p, idx) => {
      const uid = Number(p.userId);
      turnOrder.push(uid);
      playerMap[uid] = {
        userId: uid,
        name: p.name,
        username: p.username,
        isBot: Boolean(p.isBot || p.username?.startsWith('bot_')),
        avatarUrl: p.avatarUrl || '/avatars/classic_banker.svg',
        tokenCode: p.tokenCode || 'top_hat',
        colourHex: PLAYER_COLOURS[idx % PLAYER_COLOURS.length],
        cash: STARTING_CASH,
        position: 0,
        inJail: false,
        jailTurns: 0,
        jailCount: 0,
        getOutOfJailCards: 0,
        getOutOfJailCardEntries: [],
        miscCards: [],
        activeEffects: {
          rentShield: false,
          taxExemption: false,
          doubleGo: false,
        },
        timeExtendCount: 0,
        bankrupt: false,
      };
      matchStats[uid] = {
        escapedJailByDouble: false,
        bankruptciesCaused: 0,
        hotelsBuilt: 0,
        auctionsWon: 0,
      };
    });

    const activityLog = [];

    // Short Game and Time Limit Game deal 2 random Title Deeds to each player at start (player pays Bank printed price)
    if (mode === GAME_MODES.SHORT || mode === GAME_MODES.TIME_LIMIT) {
      const shuffledDeeds = shuffleArray(TITLE_DEED_IDS, shuffleFn);
      for (const uid of turnOrder) {
        const dealt = shuffledDeeds.splice(0, 2);
        for (const tileId of dealt) {
          const tile = getTileById(tileId);
          playerMap[uid].cash -= tile.price;
          properties[tileId].ownerId = uid;
        }
        const names = dealt.map((id) => getTileById(id).name).join(' & ');
        activityLog.push({
          ts: now,
          message: `${playerMap[uid].name} menerima 2 properti awal: ${names}.`,
        });
      }
    }

    const turnTimerMs = (mergedSettings.turnTimerSeconds || 90) * 1000;
    const gameDeadline =
      mode === GAME_MODES.TIME_LIMIT
        ? now + (mergedSettings.timeLimitMinutes || 30) * 60 * 1000
        : null;

    const tacticalEnabled = mergedSettings.tacticalMiscCards !== false;
    const chanceIds = getDeckCards('chance', tacticalEnabled).map((c) => c.id);
    const chestIds = getDeckCards('communityChest', tacticalEnabled).map((c) => c.id);

    return {
      phase: GAME_PHASES.WAITING_ROLL,
      mode,
      settings: mergedSettings,
      turnOrder,
      currentTurnUserId: turnOrder[0],
      doublesCount: 0,
      escapedJailThisTurn: false,
      turnTimeExtensionsUsed: 0,
      lastRollContext: null,
      turnDeadline: now + turnTimerMs,
      gameDeadline,
      paused: {
        isPaused: false,
        pausedByUserId: null,
        pausedAt: null,
        remainingTurnMs: null,
        remainingAuctionMs: null,
        remainingGameMs: null,
        readyUserIds: [],
      },
      pauseRequest: null,
      bank: {
        housesLeft: TOTAL_HOUSES,
        hotelsLeft: TOTAL_HOTELS,
      },
      players: playerMap,
      properties,
      decks: {
        chance: shuffleArray(chanceIds, shuffleFn),
        communityChest: shuffleArray(chestIds, shuffleFn),
      },
      activeAuction: null,
      activeTrade: null,
      pendingRent: null,
      pendingAction: null,
      pendingDebt: null,
      pendingDebtQueue: [],
      pendingMortgageTransfers: [],
      pendingJailMove: null,
      advanceTurnAfterAuction: false,
      bankruptCount: 0,
      bankruptcyOrder: [],
      matchStats,
      activityLog,
      winnerId: null,
      rankings: null,
      endReason: null,
    };
  }

  rollTwoDice() {
    const [d1, d2] = this.rng();
    return [d1, d2];
  }

  emit(event, payload) {
    this.events.push({ event, payload });
  }

  result() {
    const out = this.events;
    this.events = [];
    return { state: this.state, events: out };
  }

  logActivity(message) {
    this.state.activityLog.unshift({ ts: this.now(), message });
    if (this.state.activityLog.length > 60) {
      this.state.activityLog.length = 60;
    }
  }

  getActivePlayers() {
    return this.state.turnOrder
      .map((uid) => this.state.players[uid])
      .filter((p) => p && !p.bankrupt);
  }

  getHouseCost(tileId) {
    return getTileById(tileId)?.houseCost || 0;
  }

  assertNotPaused() {
    if (this.state.paused?.isPaused) {
      throw new Error('Permainan sedang dijeda (Paused). Lanjutkan game terlebih dahulu.');
    }
  }

  assertCurrentTurn(userId, expectedPhase) {
    if (this.state.phase === GAME_PHASES.GAME_OVER) {
      throw new Error('Permainan sudah berakhir.');
    }
    if (this.state.currentTurnUserId !== userId) {
      throw new Error('Bukan giliran Anda saat ini.');
    }
    if (expectedPhase && this.state.phase !== expectedPhase) {
      throw new Error(`Aksi tidak valid pada fase ${this.state.phase}.`);
    }
  }

  refreshTurnDeadline(extraMs = 0) {
    if (this.state.paused?.isPaused || this.state.phase === GAME_PHASES.GAME_OVER) {
      this.state.turnDeadline = null;
      return;
    }
    const timerSec = this.state.settings?.turnTimerSeconds || 90;
    const grace = Math.max(0, Math.floor(Number(extraMs) || 0));
    this.state.turnDeadline = this.now() + timerSec * 1000 + grace;
  }

  chargePlayer({ debtorId, creditorId, amount, reason, tileId = null, returnPhase = GAME_PHASES.TURN_END }) {
    const debtor = this.state.players[debtorId];
    if (debtor.cash >= amount) {
      debtor.cash -= amount;
      if (creditorId !== 'BANK') {
        this.state.players[creditorId].cash += amount;
      }
      this.logActivity(`${debtor.name} membayar $${amount} (${reason}).`);
      this.state.phase = returnPhase;
      return true;
    }

    this.enterDebtResolution({
      debtorId,
      creditorId,
      amount,
      reason,
      tileId,
      returnPhase,
    });
    return false;
  }

  enterDebtResolution({ debtorId, creditorId, amount, reason, tileId = null, returnPhase = GAME_PHASES.TURN_END, afterPaid = null }) {
    const debtor = this.state.players[debtorId];
    this.state.phase = GAME_PHASES.DEBT_RESOLUTION;
    this.state.turnTimeExtensionsUsed = 0;
    this.state.lastRollContext = null;
    this.state.pendingDebt = {
      debtorId,
      creditorId,
      amount,
      reason,
      tileId,
      returnPhase,
      afterPaid,
      settlementOffer: null,
    };
    this.logActivity(
      `${debtor.name} kekurangan dana untuk membayar $${amount} (${reason}). Harus menjual bangunan, menggadaikan properti, atau menyatakan bangkrut.`
    );
    this.refreshTurnDeadline();
  }

  tryAutoSettlePendingDebt(userId) {
    const debt = this.state.pendingDebt;
    if (this.state.phase !== GAME_PHASES.DEBT_RESOLUTION || !debt || debt.debtorId !== userId) {
      return false;
    }
    const debtor = this.state.players[userId];
    if (debtor.cash < debt.amount) {
      return false;
    }

    debtor.cash -= debt.amount;
    if (debt.creditorId !== 'BANK') {
      this.state.players[debt.creditorId].cash += debt.amount;
      if (debt.tileId != null) {
        this.emit(SOCKET_EVENTS.RENT_PAID, {
          debtorId: userId,
          creditorId: debt.creditorId,
          tileId: debt.tileId,
          amount: debt.amount,
        });
      }
    }
    this.logActivity(`${debtor.name} melunasi utang $${debt.amount} (${debt.reason}).`);
    this.completePendingDebt();
    return true;
  }

  completePendingDebt() {
    const debt = this.state.pendingDebt;
    this.state.pendingDebt = null;

    if (debt?.afterPaid?.type === 'JAIL_MOVE') {
      const player = this.state.players[debt.afterPaid.userId];
      player.inJail = false;
      player.jailTurns = 0;
      this.state.pendingJailMove = null;
      this.emit(SOCKET_EVENTS.PLAYER_RELEASED_FROM_JAIL, {
        userId: player.userId,
        method: 'FORCED_FINE',
      });
      const oldPos = player.position;
      const newPos = (oldPos + debt.afterPaid.diceTotal) % 40;
      player.position = newPos;
      this.emit(SOCKET_EVENTS.PLAYER_MOVED, {
        userId: player.userId,
        from: oldPos,
        to: newPos,
        passedGo: false,
        reason: 'JAIL_FORCED_MOVE',
      });
      DiceAndMovement.resolveLanding(this, player.userId, newPos, {
        diceTotal: debt.afterPaid.diceTotal,
      });
      return;
    }

    if (this.state.pendingDebtQueue.length > 0) {
      const next = this.state.pendingDebtQueue.shift();
      this.enterDebtResolution(next);
      return;
    }

    this.state.phase = debt?.returnPhase || GAME_PHASES.TURN_END;
  }

  advanceToNextPlayer() {
    const active = this.getActivePlayers();
    if (active.length <= 1) {
      BankruptcyManager.checkEndConditions(this);
      return;
    }

    const order = this.state.turnOrder;
    const currentIdx = order.indexOf(this.state.currentTurnUserId);
    let nextUserId = this.state.currentTurnUserId;

    for (let step = 1; step <= order.length; step += 1) {
      const candidateId = order[(currentIdx + step) % order.length];
      if (!this.state.players[candidateId]?.bankrupt) {
        nextUserId = candidateId;
        break;
      }
    }

    for (const prop of Object.values(this.state.properties || {})) {
      if (prop.rentSurgeOwnerId === nextUserId) {
        prop.rentSurgeOwnerId = null;
      }
      if (prop.frozenByUserId === nextUserId) {
        prop.frozenByUserId = null;
      }
    }

    this.state.currentTurnUserId = nextUserId;
    this.state.doublesCount = 0;
    this.state.escapedJailThisTurn = false;
    this.state.turnTimeExtensionsUsed = 0;
    this.state.lastRollContext = null;
    this.state.phase = GAME_PHASES.WAITING_ROLL;
    this.refreshTurnDeadline();

    this.emit(SOCKET_EVENTS.TURN_CHANGED, {
      currentTurnUserId: nextUserId,
      turnDeadline: this.state.turnDeadline,
    });
  }

  // --- Gameplay API delegated cleanly to managers ---

  rollDice(userId) {
    return DiceAndMovement.rollDice(this, userId);
  }

  jailPayFine(userId) {
    return DiceAndMovement.jailPayFine(this, userId);
  }

  jailUseCard(userId) {
    return DiceAndMovement.jailUseCard(this, userId);
  }

  buyProperty(userId) {
    return PropertyManager.buyProperty(this, userId);
  }

  declineProperty(userId) {
    return PropertyManager.declineProperty(this, userId);
  }

  claimPendingRent(creditorId) {
    return PropertyManager.claimPendingRent(this, creditorId);
  }

  buyBuilding(userId, tileId) {
    return PropertyManager.buyBuilding(this, userId, tileId);
  }

  startBuildingShortageAuction(userId, payload) {
    return PropertyManager.startBuildingShortageAuction(this, userId, payload);
  }

  sellBuilding(userId, tileId, opts) {
    return PropertyManager.sellBuilding(this, userId, tileId, opts);
  }

  mortgageProperty(userId, tileId) {
    return PropertyManager.mortgageProperty(this, userId, tileId);
  }

  unmortgageProperty(userId, tileId) {
    return PropertyManager.unmortgageProperty(this, userId, tileId);
  }

  resolveMortgageTransferDecision(userId, tileId, opts) {
    return PropertyManager.resolveMortgageTransferDecision(this, userId, tileId, opts);
  }

  placeBid(userId, amount, opts) {
    const res = AuctionManager.placeBid(this, userId, amount, opts);
    if (this.state.advanceTurnAfterAuction && this.state.phase !== GAME_PHASES.AUCTION) {
      this.state.advanceTurnAfterAuction = false;
      this.advanceToNextPlayer();
      return { state: this.state, events: [...res.events, ...this.events] };
    }
    return res;
  }

  passBid(userId) {
    const res = AuctionManager.passBid(this, userId);
    if (this.state.advanceTurnAfterAuction && this.state.phase !== GAME_PHASES.AUCTION) {
      this.state.advanceTurnAfterAuction = false;
      this.advanceToNextPlayer();
      return { state: this.state, events: [...res.events, ...this.events] };
    }
    return res;
  }

  finalizeAuctionByTimeout() {
    const res = AuctionManager.finalizeAuction(this);
    if (this.state.advanceTurnAfterAuction && this.state.phase !== GAME_PHASES.AUCTION) {
      this.state.advanceTurnAfterAuction = false;
      this.advanceToNextPlayer();
      return { state: this.state, events: [...res.events, ...this.events] };
    }
    return res;
  }

  createTradeOffer(userId, payload) {
    return TradeManager.createTradeOffer(this, userId, payload);
  }

  respondTradeOffer(userId, payload) {
    return TradeManager.respondTradeOffer(this, userId, payload);
  }

  createDebtSettlementOffer(debtorId, payload) {
    return TradeManager.createDebtSettlementOffer(this, debtorId, payload);
  }

  respondDebtSettlement(creditorId, payload) {
    return TradeManager.respondDebtSettlement(this, creditorId, payload);
  }

  liquidateDebtAssets(userId, payload) {
    return PropertyManager.liquidateDebtAssets(this, userId, payload);
  }

  declareBankruptcy(userId, opts) {
    return BankruptcyManager.declareBankruptcy(this, userId, opts);
  }

  useMiscCard(userId, payload) {
    return MiscCardManager.useMiscCard(this, userId, payload);
  }

  declineMiscReaction(userId) {
    return MiscCardManager.declineReaction(this, userId);
  }

  extendTurnTime(userId) {
    this.assertNotPaused();
    if (this.state.phase === GAME_PHASES.GAME_OVER) {
      throw new Error('Permainan sudah berakhir.');
    }
    if ([GAME_PHASES.AUCTION, GAME_PHASES.MOVING].includes(this.state.phase)) {
      throw new Error('Cannot extend thinking time during auction or movement.');
    }
    if (this.state.turnDeadline == null) {
      throw new Error('No active thinking timer to extend.');
    }

    if (this.state.phase === GAME_PHASES.DEBT_RESOLUTION) {
      if (this.state.pendingDebt?.debtorId !== userId) {
        throw new Error('Only the player resolving debt can extend thinking time.');
      }
    } else if (this.state.currentTurnUserId !== userId) {
      throw new Error('Bukan giliran Anda saat ini.');
    }

    if ((this.state.turnTimeExtensionsUsed || 0) >= TIME_EXTEND_MAX_PER_TURN) {
      throw new Error(`Maximum ${TIME_EXTEND_MAX_PER_TURN} time extensions per turn reached.`);
    }

    const player = this.state.players[userId];
    if (!player || player.bankrupt) {
      throw new Error('Pemain tidak aktif.');
    }

    const cost = getPlayerTimeExtendCost(player);
    if ((player.cash || 0) < cost) {
      throw new Error(`Not enough cash ($${cost} required) to buy +${TIME_EXTEND_SECONDS}s.`);
    }

    player.cash -= cost;
    const otherActive = this.getActivePlayers().filter((p) => p.userId !== userId);
    const perPlayer = otherActive.length > 0 ? Math.floor(cost / otherActive.length) : 0;
    for (const opp of otherActive) {
      opp.cash += perPlayer;
    }

    player.timeExtendCount = (player.timeExtendCount || 0) + 1;
    this.state.turnTimeExtensionsUsed = (this.state.turnTimeExtensionsUsed || 0) + 1;
    this.state.turnDeadline = Math.max(this.now(), this.state.turnDeadline) + TIME_EXTEND_SECONDS * 1000;

    this.logActivity(
      perPlayer > 0
        ? `${player.name} paid $${cost} for +${TIME_EXTEND_SECONDS}s thinking time (other active players received +$${perPlayer} each).`
        : `${player.name} paid $${cost} for +${TIME_EXTEND_SECONDS}s thinking time.`
    );
    this.emit(SOCKET_EVENTS.TURN_TIME_EXTENDED, {
      userId,
      playerName: player.name,
      addedSeconds: TIME_EXTEND_SECONDS,
      cost,
      perPlayer,
      recipientCount: otherActive.length,
      nextCost: getPlayerTimeExtendCost(player),
      turnDeadline: this.state.turnDeadline,
      turnTimeExtensionsUsed: this.state.turnTimeExtensionsUsed,
    });
    return this.result();
  }

  endTurn(userId) {
    this.assertNotPaused();
    if (
      this.state.phase === GAME_PHASES.ACTION_REQUIRED &&
      this.state.pendingAction?.type === 'BUY_OR_AUCTION'
    ) {
      this.assertCurrentTurn(userId, GAME_PHASES.ACTION_REQUIRED);
      const tile = getTileById(this.state.pendingAction.tileId);
      const actingPlayer = this.state.players[userId];
      this.state.pendingAction = null;
      this.state.phase = GAME_PHASES.TURN_END;
      this.logActivity(`${actingPlayer?.name || 'Player'} skipped buying ${tile?.name || 'property'}.`);
    } else {
      this.assertCurrentTurn(userId, GAME_PHASES.TURN_END);
    }

    const unresolvedTransfers = this.state.pendingMortgageTransfers.filter(
      (item) => item.recipientId === userId
    );
    if (unresolvedTransfers.length > 0) {
      throw new Error('Selesaikan pilihan pelunasan properti tergadai yang baru diterima terlebih dahulu.');
    }

    const player = this.state.players[userId];
    if (
      this.state.doublesCount > 0 &&
      !player.inJail &&
      !player.bankrupt &&
      !this.state.escapedJailThisTurn
    ) {
      this.state.phase = GAME_PHASES.WAITING_ROLL;
      this.state.turnTimeExtensionsUsed = 0;
      this.state.lastRollContext = null;
      this.refreshTurnDeadline();
      this.logActivity(`${player.name} mendapat giliran lempar dadu ekstra karena angka kembar!`);
      this.emit(SOCKET_EVENTS.TURN_CHANGED, {
        currentTurnUserId: userId,
        turnDeadline: this.state.turnDeadline,
        extraRoll: true,
      });
      return this.result();
    }

    this.advanceToNextPlayer();
    return this.result();
  }

  // --- Pause & Resume Anytime ---

  pauseGame(userId, hostUserId = null) {
    if (this.state.phase === GAME_PHASES.GAME_OVER) {
      throw new Error('Permainan yang sudah selesai tidak dapat dijeda.');
    }
    if (this.state.paused?.isPaused) {
      throw new Error('Permainan sudah dalam status dijeda.');
    }
    if (hostUserId != null && userId !== hostUserId) {
      throw new Error('Only the Host can pause the game. Use Request Pause instead.');
    }
    const player = this.state.players[userId];
    if (!player) {
      throw new Error('Hanya pemain di dalam permainan ini yang dapat menjeda.');
    }

    const now = this.now();
    const remainingTurnMs = this.state.turnDeadline ? Math.max(1000, this.state.turnDeadline - now) : null;
    const remainingAuctionMs = this.state.activeAuction?.deadline
      ? Math.max(1000, this.state.activeAuction.deadline - now)
      : null;
    const remainingGameMs = this.state.gameDeadline ? Math.max(1000, this.state.gameDeadline - now) : null;

    this.state.paused = {
      isPaused: true,
      pausedByUserId: userId,
      pausedAt: now,
      remainingTurnMs,
      remainingAuctionMs,
      remainingGameMs,
      readyUserIds: [userId],
    };
    this.state.pauseRequest = null;
    this.state.turnDeadline = null;
    if (this.state.activeAuction) {
      this.state.activeAuction.deadline = null;
    }
    this.state.gameDeadline = null;

    this.logActivity(`${player.name} menjeda permainan (Paused). Semua timer dihentikan sementara.`);
    this.emit(SOCKET_EVENTS.GAME_PAUSED, { ...this.state.paused, pausedByName: player.name });
    return this.result();
  }

  requestPause(userId, hostUserId = null) {
    if (this.state.phase === GAME_PHASES.GAME_OVER) {
      throw new Error('Cannot request pause after the match has finished.');
    }
    if (this.state.paused?.isPaused) {
      throw new Error('Game is already paused.');
    }
    const player = this.state.players[userId];
    if (!player || player.bankrupt) {
      throw new Error('Only active players can request a pause.');
    }
    if (hostUserId != null && userId === hostUserId) {
      throw new Error('Host can pause the game directly.');
    }

    this.state.pauseRequest = {
      userId,
      playerName: player.name,
      requestedAt: this.now(),
    };
    this.logActivity(`${player.name} requested to pause the game.`);
    this.emit(SOCKET_EVENTS.GAME_PAUSE_REQUESTED, { ...this.state.pauseRequest });
    return this.result();
  }

  dismissPauseRequest(userId, hostUserId = null) {
    if (hostUserId != null && userId !== hostUserId) {
      throw new Error('Only the Host can dismiss a pause request.');
    }
    this.state.pauseRequest = null;
    return this.result();
  }

  setPauseReady(userId, isReady) {
    if (!this.state.paused?.isPaused) {
      throw new Error('Game is not currently paused.');
    }
    const player = this.state.players[userId];
    if (!player || player.bankrupt) {
      throw new Error('Only active players can mark ready.');
    }
    const current = new Set(this.state.paused.readyUserIds || []);
    if (isReady) {
      current.add(userId);
    } else {
      current.delete(userId);
    }
    this.state.paused.readyUserIds = [...current];
    return this.result();
  }

  resumeGame(userId, hostUserId, { force = false, connectedUserIds = null } = {}) {
    if (!this.state.paused?.isPaused) {
      throw new Error('Permainan tidak sedang dalam status dijeda.');
    }
    if (hostUserId != null && userId !== hostUserId) {
      throw new Error('Only the Host can resume the game.');
    }

    if (connectedUserIds != null) {
      const readySet = new Set(this.state.paused.readyUserIds || []);
      const otherHumans = Object.values(this.state.players).filter(
        (p) => !p.bankrupt && !p.isBot && p.userId !== hostUserId
      );
      const unready = otherHumans.filter(
        (p) => !connectedUserIds.has(p.userId) || !readySet.has(p.userId)
      );
      if (unready.length > 0 && !force) {
        throw new Error(
          `Some players are not online and ready yet: ${unready.map((p) => p.name).join(', ')}`
        );
      }
      if (unready.length > 0 && force) {
        for (const p of unready) {
          BankruptcyManager.forceBankruptAndClearProperties(this, p.userId, 'UNREADY_ON_RESUME');
          if (this.state.phase === GAME_PHASES.GAME_OVER) {
            return this.result();
          }
        }
      }
    }

    const now = this.now();
    const { remainingTurnMs, remainingAuctionMs, remainingGameMs } = this.state.paused;

    if (remainingTurnMs != null) {
      this.state.turnDeadline = now + remainingTurnMs;
    } else {
      this.refreshTurnDeadline();
    }
    if (this.state.activeAuction && remainingAuctionMs != null) {
      this.state.activeAuction.deadline = now + remainingAuctionMs;
    }
    if (remainingGameMs != null) {
      this.state.gameDeadline = now + remainingGameMs;
    }

    const resumer = this.state.players[userId];
    this.state.paused = {
      isPaused: false,
      pausedByUserId: null,
      pausedAt: null,
      remainingTurnMs: null,
      remainingAuctionMs: null,
      remainingGameMs: null,
      readyUserIds: [],
    };
    this.state.pauseRequest = null;

    if (this.state.players[this.state.currentTurnUserId]?.bankrupt) {
      this.state.pendingAction = null;
      this.state.pendingJailMove = null;
      this.state.doublesCount = 0;
      this.advanceToNextPlayer();
    }

    this.logActivity(`${resumer?.name || 'Host'} melanjutkan permainan!`);
    this.emit(SOCKET_EVENTS.GAME_RESUMED, { resumedByUserId: userId });
    return this.result();
  }

  surrenderPlayer(userId) {
    if (this.state.phase === GAME_PHASES.GAME_OVER) {
      throw new Error('Cannot surrender after the game has ended.');
    }
    return BankruptcyManager.forceBankruptAndClearProperties(this, userId, 'SURRENDER');
  }

  // --- Timers & Timeouts ---

  handleTurnTimeout() {
    if (this.state.paused?.isPaused || this.state.phase === GAME_PHASES.GAME_OVER) {
      return this.result();
    }
    const uid = this.state.currentTurnUserId;
    if (this.state.phase === GAME_PHASES.WAITING_ROLL) {
      return this.rollDice(uid);
    }
    if (this.state.phase === GAME_PHASES.ACTION_REQUIRED) {
      const pending = this.state.pendingAction;
      if (pending?.type === 'MISC_REACTION') {
        return this.declineMiscReaction(uid);
      }
      if (
        pending?.type === 'BUY_OR_AUCTION' &&
        canStartPropertyAuction(this.state, uid, pending.price)
      ) {
        return this.declineProperty(uid);
      }
      return this.endTurn(uid);
    }
    if (this.state.phase === GAME_PHASES.TURN_END) {
      // Auto-decline any lingering transfer decisions as keep mortgaged so turn doesn't stall
      const pending = this.state.pendingMortgageTransfers.filter((t) => t.recipientId === uid);
      for (const item of pending) {
        this.resolveMortgageTransferDecision(uid, item.tileId, { unmortgageNow: false });
      }
      return this.endTurn(uid);
    }
    if (this.state.phase === GAME_PHASES.DEBT_RESOLUTION && this.state.pendingDebt) {
      return this.declareBankruptcy(this.state.pendingDebt.debtorId, { force: true });
    }
    return this.result();
  }

  handleTimeLimitExpired() {
    if (this.state.paused?.isPaused || this.state.phase === GAME_PHASES.GAME_OVER) {
      return this.result();
    }
    BankruptcyManager.finishGame(this, 'TIME_LIMIT_EXPIRED');
    return this.result();
  }
}
