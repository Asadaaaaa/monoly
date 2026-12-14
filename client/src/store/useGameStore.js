import { create } from 'zustand';
import { SOCKET_EVENTS } from '@monopoly/shared';
import { apiRequest } from '../api/httpClient.js';
import { connectSocket, emitWithAck, setActiveSocketRoom } from '../socket/socketClient.js';
import { soundManager } from '../utils/soundManager.js';
import { hapticCashBurst, hapticCashLand } from '../utils/haptics.js';
import { resetDiceAnalogState } from '../utils/diceAnalogState.js';
import { forceReloadLatestVersion } from '../utils/versionCheck.js';
import { useAuthStore } from './useAuthStore.js';

const BATTERY_SAVER_KEY = 'monopoly3d_battery_saver';

let boundSocket = null;
let activeSeqRunId = 0;
let moveLegSeqCounter = 1;
let pendingMoveResolver = null;
let pendingCardResolver = null;
let pendingCameraResetResolver = null;
const activeWaitTimers = new Set();
const cashPruneTimers = new Set();

const POST_ACTION_ZOOM_EVENTS = new Set([
  SOCKET_EVENTS.PROPERTY_BUY,
  SOCKET_EVENTS.PROPERTY_DECLINE,
  SOCKET_EVENTS.TURN_END,
  SOCKET_EVENTS.PROPERTY_MORTGAGE,
  SOCKET_EVENTS.PROPERTY_UNMORTGAGE,
]);

const NON_BLOCKED_EVENTS = new Set([
  SOCKET_EVENTS.GAME_PAUSE,
  SOCKET_EVENTS.GAME_RESUME,
  SOCKET_EVENTS.CHAT_SEND,
  SOCKET_EVENTS.ROOM_LEAVE,
  SOCKET_EVENTS.ROOM_KICK,
]);

const INITIAL_MATCHMAKING = {
  queued: false,
  mode: 'STANDARD',
  queueSize: 0,
  countdownSec: null,
};

let turnBuffer = {
  diceRoll: null,
  moves: [],
  card: null,
  jailed: null,
};

function resetTurnBuffer() {
  turnBuffer = {
    diceRoll: null,
    moves: [],
    card: null,
    jailed: null,
  };
}

let latestServerGameState = null;
let syncQueue = [];
let isDrainingQueue = false;

function getJailReasonLabel(reason) {
  if (reason === 'TRIPLE_DOUBLES') return 'Rolled 3× Consecutive Doubles!';
  if (reason === 'CARD') return 'Go Directly to Jail Card!';
  return 'Landed on Go To Jail!';
}

function cloneStateWithPlayerCash(nextState, cashSourcePlayers) {
  if (!nextState?.players || !cashSourcePlayers) return nextState;
  const players = {};
  for (const [uid, p] of Object.entries(nextState.players)) {
    const prevCash = cashSourcePlayers[uid]?.cash;
    players[uid] = typeof prevCash === 'number' ? { ...p, cash: prevCash } : p;
  }
  return { ...nextState, players };
}

function clearSequenceTimers() {
  activeSeqRunId += 1;
  syncQueue = [];
  isDrainingQueue = false;
  for (const t of activeWaitTimers) clearTimeout(t);
  activeWaitTimers.clear();
  for (const t of cashPruneTimers) clearTimeout(t);
  cashPruneTimers.clear();
  if (pendingMoveResolver) {
    const resolve = pendingMoveResolver;
    pendingMoveResolver = null;
    resolve();
  }
  if (pendingCardResolver) {
    const resolve = pendingCardResolver;
    pendingCardResolver = null;
    resolve();
  }
  if (pendingCameraResetResolver) {
    const resolve = pendingCameraResetResolver;
    pendingCameraResetResolver = null;
    resolve();
  }
}

function waitMs(ms, runId) {
  if (runId !== activeSeqRunId) return Promise.resolve(false);
  return new Promise((resolve) => {
    const timer = setTimeout(() => {
      activeWaitTimers.delete(timer);
      resolve(runId === activeSeqRunId);
    }, ms);
    activeWaitTimers.add(timer);
  });
}

function buildCashEvents(prevPlayers, nextPlayers, moves = []) {
  if (!prevPlayers || !nextPlayers) return [];
  const passGoSalaries = new Map();
  for (const m of moves || []) {
    if (m?.passedGo && m?.userId != null) {
      const uid = Number(m.userId);
      const amt = Number(m.goSalary) > 0 ? Number(m.goSalary) : 200;
      if (!passGoSalaries.has(uid)) passGoSalaries.set(uid, []);
      passGoSalaries.get(uid).push(amt);
    }
  }

  const baseId = `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const steps = [];
  let seqIdx = 0;

  // 1. Emit Pass GO (+$200 or +$400 with Double GO) events first so they never cancel out with Tax/Rent
  for (const [uid, salaries] of passGoSalaries.entries()) {
    const p = nextPlayers[uid] || prevPlayers[uid];
    if (!p) continue;
    for (const amt of salaries) {
      steps.push([
        {
          id: `${baseId}_d_go_${seqIdx}`,
          kind: 'DELTA',
          userId: uid,
          delta: amt,
        },
        {
          id: `${baseId}_bg_go_${seqIdx++}`,
          kind: 'BANK_GAIN',
          fromId: 'BANK',
          fromName: 'Bank',
          fromColor: '#1E4484',
          toId: uid,
          toName: p.name || 'Player',
          toColor: p.colourHex || '#2785FF',
          amount: amt,
        },
      ]);
    }
  }

  // 2. Remaining net cash changes after accounting for Pass GO
  const deltas = [];
  for (const [idStr, nextP] of Object.entries(nextPlayers)) {
    const prevP = prevPlayers[idStr];
    if (!prevP || typeof nextP?.cash !== 'number' || typeof prevP?.cash !== 'number') continue;
    const uid = Number(idStr);
    const passGoBonus = (passGoSalaries.get(uid) || []).reduce((sum, v) => sum + v, 0);
    const diff = nextP.cash - prevP.cash - passGoBonus;
    if (diff !== 0) {
      deltas.push({
        userId: uid,
        name: nextP.name || prevP.name || 'Player',
        colourHex: nextP.colourHex || '#2785FF',
        delta: diff,
      });
    }
  }

  const losers = deltas
    .filter((d) => d.delta < 0)
    .map((d) => ({ ...d, rem: Math.abs(d.delta) }))
    .sort((a, b) => b.rem - a.rem);
  const gainers = deltas
    .filter((d) => d.delta > 0)
    .map((d) => ({ ...d, rem: d.delta }))
    .sort((a, b) => b.rem - a.rem);

  for (const loser of losers) {
    for (const gainer of gainers) {
      if (loser.rem <= 0 || gainer.rem <= 0) continue;
      const amt = Math.min(loser.rem, gainer.rem);
      loser.rem -= amt;
      gainer.rem -= amt;
      steps.push([
        { id: `${baseId}_d_l_${seqIdx}`, kind: 'DELTA', userId: loser.userId, delta: -amt },
        { id: `${baseId}_d_g_${seqIdx}`, kind: 'DELTA', userId: gainer.userId, delta: amt },
        {
          id: `${baseId}_t_${seqIdx++}`,
          kind: 'TRANSFER',
          fromId: loser.userId,
          fromName: loser.name,
          fromColor: loser.colourHex,
          toId: gainer.userId,
          toName: gainer.name,
          toColor: gainer.colourHex,
          amount: amt,
        },
      ]);
    }
    if (loser.rem > 0) {
      steps.push([
        { id: `${baseId}_d_bp_${seqIdx}`, kind: 'DELTA', userId: loser.userId, delta: -loser.rem },
        {
          id: `${baseId}_bp_${seqIdx++}`,
          kind: 'BANK_PAY',
          fromId: loser.userId,
          fromName: loser.name,
          fromColor: loser.colourHex,
          toId: 'BANK',
          toName: 'Bank',
          toColor: '#1E4484',
          amount: loser.rem,
        },
      ]);
    }
  }

  for (const gainer of gainers) {
    if (gainer.rem > 0) {
      steps.push([
        { id: `${baseId}_d_bg_${seqIdx}`, kind: 'DELTA', userId: gainer.userId, delta: gainer.rem },
        {
          id: `${baseId}_bg_${seqIdx++}`,
          kind: 'BANK_GAIN',
          fromId: 'BANK',
          fromName: 'Bank',
          fromColor: '#1E4484',
          toId: gainer.userId,
          toName: gainer.name,
          toColor: gainer.colourHex,
          amount: gainer.rem,
        },
      ]);
    }
  }

  return steps;
}

export const useGameStore = create((set, get) => {
  function waitForMoveLeg(moveCmd, runId) {
    if (runId !== activeSeqRunId) return Promise.resolve(false);
    const seq = moveLegSeqCounter++;
    const cmd = { ...moveCmd, seq };
    const isBackwards = Boolean(cmd.backwards) || cmd.reason === 'CARD_RELATIVE';
    const dist =
      cmd.reason === 'GO_TO_JAIL' || cmd.reason === 'TELEPORT'
        ? 2
        : isBackwards
          ? (cmd.from - cmd.to + 40) % 40
          : (cmd.to - cmd.from + 40) % 40;
    const estSteps = Math.max(1, dist);
    const safetyMs = Math.max(3000, estSteps * 350 + 2500);

    return new Promise((resolve) => {
      let settled = false;
      const done = (ok = true) => {
        if (settled) return;
        settled = true;
        clearTimeout(safetyTimer);
        activeWaitTimers.delete(safetyTimer);
        if (pendingMoveResolver === done) {
          pendingMoveResolver = null;
        }
        resolve(ok && runId === activeSeqRunId);
      };
      pendingMoveResolver = done;
      const safetyTimer = setTimeout(() => done(true), safetyMs);
      activeWaitTimers.add(safetyTimer);

      set({
        activeMoveCommand: cmd,
      });
    });
  }

  function waitForCameraReset(runId) {
    if (runId !== activeSeqRunId) return Promise.resolve(false);
    return new Promise((resolve) => {
      let settled = false;
      const done = (ok = true) => {
        if (settled) return;
        settled = true;
        clearTimeout(safetyTimer);
        activeWaitTimers.delete(safetyTimer);
        if (pendingCameraResetResolver === done) {
          pendingCameraResetResolver = null;
        }
        resolve(ok && runId === activeSeqRunId);
      };
      pendingCameraResetResolver = done;
      const safetyTimer = setTimeout(() => done(true), 950);
      activeWaitTimers.add(safetyTimer);

      set({
        animPhase: 'CAMERA_RESET',
        cameraFocus: null,
        activeFocusUserId: null,
      });
    });
  }

  function waitForCardDismiss(card, isBotCard, runId) {
    if (runId !== activeSeqRunId) return Promise.resolve(false);
    return new Promise((resolve) => {
      let settled = false;
      const done = (ok = true) => {
        if (settled) return;
        settled = true;
        if (autoTimer) {
          clearTimeout(autoTimer);
          activeWaitTimers.delete(autoTimer);
        }
        if (pendingCardResolver === done) {
          pendingCardResolver = null;
        }
        set({ drawnCard: null, cardDrawTrigger: null, cardRevealReady: false });
        resolve(ok && runId === activeSeqRunId);
      };
      pendingCardResolver = done;

      let autoTimer = null;
      if (isBotCard) {
        autoTimer = setTimeout(() => done(true), 2300);
        activeWaitTimers.add(autoTimer);
      }
    });
  }

  async function runTurnChoreography({ diceRoll, moves, card, jailed, cashEvents, gameState }, runId) {
    const isAlive = () => runId === activeSeqRunId;

    set({
      tokenAnimating: true,
      animPhase: diceRoll ? 'DICE_ROLLING' : 'CAMERA_TO_TOKEN',
      inspectedTileId: null,
      diceResultBanner: null,
      jailAlertBanner: null,
      activeMoveCommand: null,
      activeFocusUserId: null,
    });

    // 1. Dice Throw Animation + Camera Focus
    if (diceRoll) {
      soundManager.play('dice');
      const now = Date.now();
      set({
        lastDiceRoll: { ...diceRoll, seq: now },
        animPhase: 'DICE_ROLLING',
        cameraFocus: { mode: 'DICE', until: now + 1350, seq: now },
      });
      if (!(await waitMs(1350, runId)) || !isAlive()) return;

      // 2. Display Total Dice Overlay in Center + Pause
      const roller = gameState?.players?.[diceRoll.userId];
      set({
        animPhase: 'DICE_RESULT',
        diceResultBanner: {
          dice: diceRoll.dice,
          total: diceRoll.total,
          isDouble: Boolean(diceRoll.isDouble),
          doublesCount: diceRoll.doublesCount || 0,
          playerName: roller?.name || 'Player',
        },
      });
      if (!(await waitMs(750, runId)) || !isAlive()) return;
      set({ diceResultBanner: null });

      // 3. Zoom Out & Pause before moving camera to player token
      if (moves.length > 0 || jailed) {
        const zNow = Date.now();
        set({
          animPhase: 'ZOOM_OUT_PRE_WALK',
          cameraFocus: { mode: 'ZOOM_OUT', until: zNow + 550, seq: zNow },
        });
        if (!(await waitMs(550, runId)) || !isAlive()) return;
      }
    }

    // Separate Leg 1 (dice roll walk) vs Secondary Moves (Card teleport / Go To Jail)
    const primaryIdx = moves.findIndex(
      (m) => m.reason === 'DICE' || m.reason === 'JAIL_DOUBLE' || m.reason === 'JAIL_FORCED_MOVE'
    );
    const leg1 = primaryIdx >= 0 ? moves[primaryIdx] : null;
    const secondaryMoves = moves.filter((_, idx) => idx !== primaryIdx);

    // 4. Camera moves to Token -> Pause -> Token walks step-by-step -> Post-walk Pause
    if (leg1) {
      set({
        animPhase: 'CAMERA_TO_TOKEN',
        activeFocusUserId: leg1.userId,
        cameraFocus: null,
      });
      if (!(await waitMs(650, runId)) || !isAlive()) return;

      set({ animPhase: 'TOKEN_WALKING' });
      if (!(await waitForMoveLeg({ ...leg1, inJailAfter: false }, runId)) || !isAlive()) return;

      set({ animPhase: 'POST_WALK_PAUSE', activeMoveCommand: null });
      if (!(await waitMs(550, runId)) || !isAlive()) return;
    }

    // 5. Card Draw Animation from 3D Board -> Card Modal + Wait for dismiss
    if (card) {
      soundManager.play('card');
      const cNow = Date.now();
      set({
        animPhase: 'CARD_FLIP',
        drawnCard: card,
        cardDrawTrigger: { deck: card.deck, seq: cNow },
        cardRevealReady: false,
        cameraFocus: { mode: 'CARD', until: cNow + 950, seq: cNow },
      });
      if (!(await waitMs(900, runId)) || !isAlive()) return;

      const isBotCard = Boolean(gameState?.players?.[card.userId]?.isBot);
      set({ animPhase: 'CARD_MODAL', cardRevealReady: true });
      if (!(await waitForCardDismiss(card, isBotCard, runId)) || !isAlive()) return;
      if (!(await waitMs(350, runId)) || !isAlive()) return;
    }

    // 6. Explicit Jail Alert Banner explaining WHY player is going to Jail
    if (jailed) {
      soundManager.play('jail');
      const jailedPlayer = gameState?.players?.[jailed.userId];
      set({
        animPhase: 'JAIL_ALERT',
        jailAlertBanner: {
          userId: jailed.userId,
          playerName: jailedPlayer?.name || 'Player',
          reason: jailed.reason,
          label: getJailReasonLabel(jailed.reason),
        },
      });
      if (!(await waitMs(1150, runId)) || !isAlive()) return;
      set({ jailAlertBanner: null });
    }

    // 7. Secondary Moves (from Card teleport or Sent to Jail)
    for (const leg of secondaryMoves) {
      set({
        animPhase: 'CAMERA_TO_TOKEN',
        activeFocusUserId: leg.userId,
        cameraFocus: null,
      });
      if (!(await waitMs(450, runId)) || !isAlive()) return;

      set({ animPhase: 'TOKEN_WALKING' });
      if (
        !(await waitForMoveLeg({ ...leg, inJailAfter: leg.reason === 'GO_TO_JAIL' }, runId)) ||
        !isAlive()
      ) {
        return;
      }

      set({ animPhase: 'POST_WALK_PAUSE', activeMoveCommand: null });
      if (!(await waitMs(500, runId)) || !isAlive()) return;
    }

    // 8. Return camera to board overview first, then show 2D cash notification briefly,
    //    then play 3D money animation while notification remains visible, and update displayed cash on landing
    if (cashEvents.length > 0) {
      if (!(await waitForCameraReset(runId)) || !isAlive()) return;
      set({ animPhase: 'CASH_ANIMATION' });
      for (const stepEvents of cashEvents) {
        if (!isAlive()) return;
        const batch = Array.isArray(stepEvents) ? stepEvents : [stepEvents];
        const hasVisual = hasVisualCashEvent(batch);
        get().emitCashNotifEvents(batch, 3200);
        if (!(await waitMs(380, runId)) || !isAlive()) return;
        get().emitCashEvents(batch, 2600);
        if (!(await waitMs(1250, runId)) || !isAlive()) return;
        if (hasVisual) playCashLandingFeedback(batch);
        applyCashDeltasToDisplay(batch);
        if (!(await waitMs(950, runId)) || !isAlive()) return;
      }
    }

    // 9. Sync final server gameState & ready for player decision / action
    set({
      gameState,
      animPhase: 'IDLE',
      tokenAnimating: false,
      activeMoveCommand: null,
      activeFocusUserId: null,
    });
  }

  function hasVisualCashEvent(batch) {
    return (batch || []).some(
      (e) => e.kind === 'TRANSFER' || e.kind === 'BANK_PAY' || e.kind === 'BANK_GAIN'
    );
  }

  function playCashLandingFeedback(batch) {
    if (!batch || batch.length === 0) return;
    const hasGain = batch.some(
      (e) => e.kind === 'BANK_GAIN' || e.kind === 'TRANSFER' || (e.kind === 'DELTA' && e.delta > 0)
    );
    const hasLoss = batch.some(
      (e) => e.kind === 'BANK_PAY' || (e.kind === 'DELTA' && e.delta < 0)
    );
    if (hasLoss && !hasGain) {
      soundManager.play('coinLoss');
    } else {
      soundManager.play('coinGain');
    }
    hapticCashLand();
  }

  function applyCashDeltasToDisplay(batch) {
    const deltas = (batch || []).filter((e) => e.kind === 'DELTA' && typeof e.delta === 'number');
    if (deltas.length === 0) return;
    set((s) => {
      if (!s.gameState?.players) return s;
      const nextPlayers = { ...s.gameState.players };
      for (const d of deltas) {
        const cur = nextPlayers[d.userId];
        if (cur && typeof cur.cash === 'number') {
          nextPlayers[d.userId] = { ...cur, cash: cur.cash + d.delta };
        }
      }
      return { gameState: { ...s.gameState, players: nextPlayers } };
    });
  }

  async function playCashSteps(cashSteps, runId, { fast = false } = {}) {
    if (!cashSteps || cashSteps.length === 0) return true;
    if (!(await waitForCameraReset(runId)) || runId !== activeSeqRunId) return false;
    set({ animPhase: 'CASH_ANIMATION' });
    const notifDuration = fast ? 2200 : 3200;
    const preBurstMs = fast ? 220 : 380;
    const cashDuration = fast ? 1600 : 2600;
    const landMs = fast ? 680 : 1250;
    const settleMs = fast ? 480 : 950;
    for (const stepEvents of cashSteps) {
      if (runId !== activeSeqRunId) return false;
      const batch = Array.isArray(stepEvents) ? stepEvents : [stepEvents];
      const hasVisual = hasVisualCashEvent(batch);
      get().emitCashNotifEvents(batch, notifDuration);
      if (!(await waitMs(preBurstMs, runId))) return false;
      get().emitCashEvents(batch, cashDuration);
      if (!(await waitMs(landMs, runId))) return false;
      if (hasVisual) playCashLandingFeedback(batch);
      applyCashDeltasToDisplay(batch);
      if (!(await waitMs(settleMs, runId))) return false;
    }
    return runId === activeSeqRunId;
  }

  function applyBuildingStateToDisplay(finalGameState) {
    set((s) => {
      if (!s.gameState) return s;
      return {
        gameState: {
          ...s.gameState,
          properties: finalGameState.properties,
          bank: finalGameState.bank,
        },
      };
    });
  }

  async function runBuildingSequence({ builtTileId, soldTileId, cashSteps, finalGameState }, runId) {
    set({ tokenAnimating: true });

    if (builtTileId != null) {
      // Build flow: 1. Fast 3D cash flies from token -> property tile, 2. Zoom to tile & pop house/hotel
      if (cashSteps.length > 0) {
        if (!(await playCashSteps(cashSteps, runId, { fast: true }))) return;
      }

      const bNow = Date.now();
      set({
        animPhase: 'BUILDING',
        cameraFocus: { mode: 'BUILD', tileId: builtTileId, until: bNow + 2400, seq: bNow },
      });
      if (!(await waitMs(480, runId)) || runId !== activeSeqRunId) return;

      soundManager.play('build');
      applyBuildingStateToDisplay(finalGameState);
      if (!(await waitMs(950, runId)) || runId !== activeSeqRunId) return;
    } else if (soldTileId != null) {
      // Sell flow: 1. Zoom to tile & demolish house/hotel, 2. Camera overview -> 3D cash flies from tile -> token
      const alreadyInspecting = get().inspectedTileId === soldTileId;
      const sNow = Date.now();
      set({
        animPhase: 'BUILDING',
        cameraFocus: { mode: 'BUILD', tileId: soldTileId, until: sNow + 2000, seq: sNow },
      });
      if (!(await waitMs(alreadyInspecting ? 140 : 450, runId)) || runId !== activeSeqRunId) return;

      soundManager.play('build');
      applyBuildingStateToDisplay(finalGameState);
      if (!(await waitMs(750, runId)) || runId !== activeSeqRunId) return;

      if (cashSteps.length > 0) {
        if (!(await playCashSteps(cashSteps, runId))) return;
      }
    }

    if (runId === activeSeqRunId) {
      set({
        gameState: finalGameState,
        animPhase: 'IDLE',
        tokenAnimating: false,
        cameraFocus: null,
      });
    }
  }

  async function runCashOnlySequence(cashSteps, finalGameState, runId) {
    if (cashSteps.length > 0) {
      set({ tokenAnimating: true });
      if (!(await playCashSteps(cashSteps, runId))) return;
    }
    if (runId === activeSeqRunId) {
      set({ gameState: finalGameState, animPhase: 'IDLE', tokenAnimating: false });
    }
  }

  async function drainSyncQueue() {
    if (isDrainingQueue) return;
    isDrainingQueue = true;
    const runId = activeSeqRunId;

    try {
      while (syncQueue.length > 0 && runId === activeSeqRunId) {
        const item = syncQueue.shift();
        const hasChoreography = Boolean(
          item.snapshot.diceRoll ||
            item.snapshot.moves.length > 0 ||
            item.snapshot.card ||
            item.snapshot.jailed
        );
        const hasCash = item.cashEvents.length > 0;
        const hasBuildingChange = !hasChoreography && (item.builtTileId != null || item.soldTileId != null);
        const currentDisplayedPlayers = get().gameState?.players || item.prevPlayersSnapshot;
        const currentDisplayedProperties = get().gameState?.properties || item.prevPropertiesSnapshot;

        let initialDisplayedState =
          hasChoreography || hasCash || hasBuildingChange
            ? cloneStateWithPlayerCash(item.gameState, currentDisplayedPlayers)
            : item.gameState;

        if (hasBuildingChange && currentDisplayedProperties) {
          initialDisplayedState = {
            ...initialDisplayedState,
            properties: currentDisplayedProperties,
          };
        }

        set({
          room: item.room,
          players: item.players,
          gameState: initialDisplayedState,
        });

        if (hasChoreography) {
          await runTurnChoreography(
            {
              ...item.snapshot,
              cashEvents: item.cashEvents,
              gameState: item.gameState,
            },
            runId
          );
        } else if (hasBuildingChange) {
          await runBuildingSequence(
            {
              builtTileId: item.builtTileId,
              soldTileId: item.soldTileId,
              cashSteps: item.cashEvents,
              finalGameState: item.gameState,
            },
            runId
          );
        } else if (hasCash) {
          await runCashOnlySequence(item.cashEvents, item.gameState, runId);
        }

        if (runId !== activeSeqRunId) break;

        set({
          room: item.room,
          players: item.players,
          gameState: item.gameState,
        });
      }
    } finally {
      if (runId === activeSeqRunId) {
        isDrainingQueue = false;
        set((s) => ({
          gameState: latestServerGameState || s.gameState,
          animPhase: 'IDLE',
          tokenAnimating: false,
          activeMoveCommand: null,
          activeFocusUserId: null,
          diceResultBanner: null,
          jailAlertBanner: null,
        }));
      }
    }
  }

  return {
    room: null,
    players: [],
    gameState: null,
    lastDiceRoll: null,
    drawnCard: null,
    cardDrawTrigger: null,
    cardRevealReady: false,
    shufflingTurnOrder: false,
    tokenAnimating: false,
    animPhase: 'IDLE',
    diceResultBanner: null,
    jailAlertBanner: null,
    activeMoveCommand: null,
    activeFocusUserId: null,
    cashEvents: [],
    cashNotifEvents: [],
    inspectedTileId: null,
    gameOverSummary: null,
    chatMessages: [],
    toast: null,
    autoFollow: true,
    socketConnected: false,
    actionPending: false,
    matchmaking: { ...INITIAL_MATCHMAKING },
    cameraSignal: { type: null, seq: 0 },
    cameraFocus: null,
    turnActivityStatus: null,
    batterySaver:
      typeof localStorage !== 'undefined' && localStorage.getItem(BATTERY_SAVER_KEY) === '1',
    godModeEnabled: false,

    setBatterySaver(enabled) {
      const next = Boolean(enabled);
      try {
        localStorage.setItem(BATTERY_SAVER_KEY, next ? '1' : '0');
      } catch {
        // ignore storage restrictions
      }
      set({ batterySaver: next });
    },
    godTargetUserId: null,
    godPlans: {},
    godCardModal: null,

    setGodModeEnabled(enabled) {
      const next = Boolean(enabled);
      set((s) => ({
        godModeEnabled: next,
        godTargetUserId: next ? s.godTargetUserId : null,
        godCardModal: next ? s.godCardModal : null,
      }));
    },

    setGodTargetUserId(userId) {
      set({ godTargetUserId: userId ?? null, inspectedTileId: null });
    },

    openGodCardModal(data) {
      set({ godCardModal: data || null });
    },

    closeGodCardModal() {
      set({ godCardModal: null });
    },

    async setGodPlan(targetUserId, plan) {
      const uid = Number(targetUserId);
      const code = get().room?.code;
      const forceDouble =
        plan.forceDouble === true ? true : plan.forceDouble === false ? false : null;
      set((s) => ({
        godPlans: {
          ...s.godPlans,
          [uid]: {
            steps: Number(plan.steps),
            tileId: Number(plan.tileId),
            cardDeck: plan.cardDeck || null,
            cardId: plan.cardId != null ? Number(plan.cardId) : null,
            forceDouble,
          },
        },
      }));
      if (code) {
        emitWithAck(SOCKET_EVENTS.GOD_SET_PLAN, {
          roomCode: code,
          targetUserId: uid,
          steps: Number(plan.steps),
          tileId: Number(plan.tileId),
          cardDeck: plan.cardDeck || null,
          cardId: plan.cardId != null ? Number(plan.cardId) : null,
          forceDouble,
        }).catch(() => {});
      }
    },

    async clearGodPlan(targetUserId) {
      const uid = Number(targetUserId);
      const code = get().room?.code;
      set((s) => {
        const nextPlans = { ...s.godPlans };
        delete nextPlans[uid];
        return { godPlans: nextPlans };
      });
      if (code) {
        emitWithAck(SOCKET_EVENTS.GOD_CLEAR_PLAN, {
          roomCode: code,
          targetUserId: uid,
        }).catch(() => {});
      }
    },

    showToast(message, tone = 'info') {
      set({ toast: { message, tone, id: Date.now() } });
      setTimeout(() => {
        const current = get().toast;
        if (current && Date.now() - current.id >= 3400) {
          set({ toast: null });
        }
      }, 3500);
    },

    setInspectedTileId(tileId) {
      set({ inspectedTileId: tileId });
    },

    resolveMoveLeg(seq) {
      const active = get().activeMoveCommand;
      if (active && active.seq === seq && pendingMoveResolver) {
        pendingMoveResolver(true);
      }
    },

    resolveCameraReset() {
      if (pendingCameraResetResolver) {
        pendingCameraResetResolver(true);
      }
    },

    clearDrawnCard() {
      if (pendingCardResolver) {
        pendingCardResolver(true);
      } else {
        set({ drawnCard: null, cardDrawTrigger: null, cardRevealReady: false });
      }
    },

    clearTurnShuffle() {
      set({ shufflingTurnOrder: false });
    },

    emitCashEvents(newEvents, durationMs = 2400) {
      if (!newEvents || newEvents.length === 0) return;

      const visualEvents = newEvents.filter(
        (e) => e.kind === 'TRANSFER' || e.kind === 'BANK_PAY' || e.kind === 'BANK_GAIN'
      );
      if (visualEvents.length > 0) {
        const maxAmount = Math.max(...visualEvents.map((e) => Number(e.amount) || 0));
        const minScale = Math.min(...visualEvents.map((e) => Number(e.durationScale) || 1));
        soundManager.playCashFlutter(maxAmount, minScale);
        hapticCashBurst(maxAmount);
      } else {
        playCashLandingFeedback(newEvents);
      }

      const ids = new Set(newEvents.map((e) => e.id));
      set((s) => ({
        cashEvents: [...s.cashEvents, ...newEvents],
      }));

      const timer = setTimeout(() => {
        cashPruneTimers.delete(timer);
        set((s) => ({
          cashEvents: s.cashEvents.filter((ev) => !ids.has(ev.id)),
        }));
      }, durationMs);
      cashPruneTimers.add(timer);
    },

    emitCashNotifEvents(newEvents, durationMs = 1900) {
      if (!newEvents || newEvents.length === 0) return;
      const hasGain = newEvents.some(
        (e) => e.kind === 'BANK_GAIN' || e.kind === 'TRANSFER' || (e.kind === 'DELTA' && e.delta > 0)
      );
      const hasLoss = newEvents.some(
        (e) => e.kind === 'BANK_PAY' || (e.kind === 'DELTA' && e.delta < 0)
      );
      soundManager.playCashNotif(hasLoss && !hasGain);

      const ids = new Set(newEvents.map((e) => e.id));
      set((s) => ({
        cashNotifEvents: [...s.cashNotifEvents, ...newEvents],
      }));

      const timer = setTimeout(() => {
        cashPruneTimers.delete(timer);
        set((s) => ({
          cashNotifEvents: s.cashNotifEvents.filter((ev) => !ids.has(ev.id)),
        }));
      }, durationMs);
      cashPruneTimers.add(timer);
    },

    setAutoFollow(val) {
      set({ autoFollow: Boolean(val) });
    },

    triggerCamera(type) {
      set((s) => ({
        cameraSignal: { type, seq: s.cameraSignal.seq + 1 },
      }));
    },

    bindSocketListeners() {
      const sock = connectSocket();
      if (!sock || boundSocket === sock) return;
      boundSocket = sock;
      set({ socketConnected: sock.connected });

      sock.on('connect', () => set({ socketConnected: true }));
      sock.on('APP_VERSION', (remote) => {
        forceReloadLatestVersion(remote, (info) =>
          get().showToast(`Updating to v${info.version}...`, 'info')
        );
      });
      sock.on('disconnect', () =>
        set({ socketConnected: false, matchmaking: { ...INITIAL_MATCHMAKING } })
      );

      sock.on(SOCKET_EVENTS.MATCHMAKING_STATUS, (payload) => {
        set({
          matchmaking: {
            queued: Boolean(payload?.queued),
            mode: payload?.mode || 'STANDARD',
            queueSize: payload?.queueSize || 0,
            countdownSec: payload?.countdownSec ?? null,
          },
        });
      });

      sock.on(SOCKET_EVENTS.MATCHMAKING_FOUND, ({ room, players, gameState }) => {
        clearSequenceTimers();
        resetTurnBuffer();
        resetDiceAnalogState();
        latestServerGameState = gameState || null;
        soundManager.play('buy');
        setActiveSocketRoom(room.code);
        set({
          matchmaking: { ...INITIAL_MATCHMAKING },
          room,
          players,
          gameState,
          chatMessages: [],
          gameOverSummary: null,
          drawnCard: null,
          cardDrawTrigger: null,
          cardRevealReady: false,
          shufflingTurnOrder: Boolean(gameState?.turnOrder?.length),
          tokenAnimating: false,
          animPhase: 'IDLE',
          diceResultBanner: null,
          jailAlertBanner: null,
          activeMoveCommand: null,
          activeFocusUserId: null,
          cashEvents: [],
          cashNotifEvents: [],
          godModeEnabled: false,
          godTargetUserId: null,
          godPlans: {},
          godCardModal: null,
        });
      });

      sock.on(SOCKET_EVENTS.ROOM_STATE_UPDATED, ({ room, players }) => {
        set({ room, players });
      });

      sock.on(SOCKET_EVENTS.ROOM_KICKED, ({ message }) => {
        get().leaveLocalRoom();
        get().showToast(message || 'You were removed from the lobby by the Host.', 'error');
      });

      sock.on(SOCKET_EVENTS.GAME_STARTED, ({ room, players, gameState }) => {
        clearSequenceTimers();
        resetTurnBuffer();
        resetDiceAnalogState();
        latestServerGameState = gameState || null;
        soundManager.play('buy');
        set({
          matchmaking: { ...INITIAL_MATCHMAKING },
          room,
          players,
          gameState,
          gameOverSummary: null,
          drawnCard: null,
          cardDrawTrigger: null,
          cardRevealReady: false,
          shufflingTurnOrder: Boolean(gameState?.turnOrder?.length),
          tokenAnimating: false,
          animPhase: 'IDLE',
          diceResultBanner: null,
          jailAlertBanner: null,
          activeMoveCommand: null,
          activeFocusUserId: null,
          cashEvents: [],
          cashNotifEvents: [],
          godModeEnabled: false,
          godTargetUserId: null,
          godPlans: {},
          godCardModal: null,
        });
      });

      // Buffer sequence events emitted right before GAME_STATE_SYNC
      sock.on(SOCKET_EVENTS.TURN_DICE_ROLLED, (payload) => {
        turnBuffer.diceRoll = payload;
        set({ turnActivityStatus: null });
        if (payload?.userId != null) {
          const uid = Number(payload.userId);
          set((s) => {
            if (!s.godPlans[uid] && s.godTargetUserId !== uid) return s;
            const nextPlans = { ...s.godPlans };
            delete nextPlans[uid];
            return {
              godPlans: nextPlans,
              godTargetUserId: s.godTargetUserId === uid ? null : s.godTargetUserId,
            };
          });
        }
      });
      sock.on(SOCKET_EVENTS.PLAYER_MOVED, (payload) => {
        turnBuffer.moves.push(payload);
      });
      sock.on(SOCKET_EVENTS.CARD_DRAWN, (payload) => {
        turnBuffer.card = { ...payload, seq: Date.now() };
      });
      sock.on(SOCKET_EVENTS.PLAYER_JAILED, (payload) => {
        turnBuffer.jailed = payload;
      });

      sock.on(SOCKET_EVENTS.GAME_STATE_SYNC, ({ room, players, gameState }) => {
        const snapshot = {
          diceRoll: turnBuffer.diceRoll,
          moves: [...turnBuffer.moves],
          card: turnBuffer.card,
          jailed: turnBuffer.jailed,
        };
        resetTurnBuffer();

        const prevState = latestServerGameState || get().gameState;
        latestServerGameState = gameState;
        const prevProps = prevState?.properties || {};
        const nextProps = gameState?.properties || {};
        let builtTileId = null;
        let soldTileId = null;

        for (const [idStr, nextP] of Object.entries(nextProps)) {
          const prevP = prevProps[idStr];
          if (!prevP) continue;
          const prevLvl = prevP.hasHotel ? 5 : (prevP.houses || 0);
          const nextLvl = nextP.hasHotel ? 5 : (nextP.houses || 0);
          if (nextLvl > prevLvl) {
            builtTileId = Number(idStr);
            break;
          }
          if (nextLvl < prevLvl && soldTileId == null) {
            soldTileId = Number(idStr);
          }
        }

        const isImmediateBypass =
          !prevState ||
          get().room?.code !== room?.code ||
          Boolean(gameState?.paused?.isPaused) ||
          Boolean(prevState?.paused?.isPaused && !gameState?.paused?.isPaused) ||
          gameState?.phase === 'GAME_OVER';

        if (isImmediateBypass) {
          clearSequenceTimers();
          set({
            room,
            players,
            gameState,
            tokenAnimating: false,
            animPhase: 'IDLE',
            activeMoveCommand: null,
            activeFocusUserId: null,
            diceResultBanner: null,
            jailAlertBanner: null,
            drawnCard: null,
            cardDrawTrigger: null,
            cardRevealReady: false,
          });
          return;
        }

        const newCashEvents =
          prevState && prevState.players && get().room?.code === room?.code
            ? buildCashEvents(prevState.players, gameState?.players, snapshot.moves)
            : [];

        if (builtTileId != null) {
          for (const step of newCashEvents) {
            for (const ev of Array.isArray(step) ? step : [step]) {
              if (ev.kind === 'BANK_PAY') {
                ev.toTileId = builtTileId;
                ev.durationScale = 0.55;
              }
            }
          }
        } else if (soldTileId != null) {
          for (const step of newCashEvents) {
            for (const ev of Array.isArray(step) ? step : [step]) {
              if (ev.kind === 'BANK_GAIN') {
                ev.fromTileId = soldTileId;
              }
            }
          }
        }

        syncQueue.push({
          room,
          players,
          gameState,
          prevPlayersSnapshot: prevState?.players,
          prevPropertiesSnapshot: prevState?.properties,
          snapshot,
          cashEvents: newCashEvents,
          builtTileId,
          soldTileId,
        });
        drainSyncQueue();
      });

      sock.on(SOCKET_EVENTS.PROPERTY_BOUGHT, () => soundManager.play('buy'));
      sock.on(SOCKET_EVENTS.AUCTION_UPDATED, () => soundManager.play('bid'));
      sock.on(SOCKET_EVENTS.PLAYER_RELEASED_FROM_JAIL, () => soundManager.play('jailLeave'));
      sock.on(SOCKET_EVENTS.TURN_TIME_EXTENDED, (payload) => {
        soundManager.play('coinGain');
        if (!payload) return;
        const msg =
          payload.perPlayer > 0
            ? `${payload.playerName} bought +${payload.addedSeconds}s — other players received +$${payload.perPlayer} each!`
            : `${payload.playerName} bought +${payload.addedSeconds}s!`;
        get().showToast(msg, 'info');
      });
      sock.on(SOCKET_EVENTS.MISC_CARD_OBTAINED, (payload) => {
        soundManager.play('card');
        if (payload?.source === 'FREE_PARKING' && payload.cardDef?.name) {
          get().showToast(
            `${payload.playerName} landed on Free Parking & got ${payload.cardDef.name}!`,
            'info'
          );
        }
      });
      sock.on(SOCKET_EVENTS.MISC_CARD_USED, (payload) => {
        if (!payload) return;
        soundManager.play(payload.cardType === 'FREE_HOUSE' ? 'build' : 'card');
        get().showToast(
          payload.autoTriggered
            ? `${payload.playerName}'s ${payload.cardName} activated!`
            : `${payload.playerName} used ${payload.cardName}!`,
          'info'
        );
      });
      sock.on(SOCKET_EVENTS.GAME_PAUSED, () => {
        soundManager.play('pause');
        get().showToast('Game paused. Progress saved.', 'info');
      });
      sock.on(SOCKET_EVENTS.GAME_PAUSE_REQUESTED, (payload) => {
        soundManager.play('pause');
        if (payload?.playerName) {
          get().showToast(`${payload.playerName} requested to pause the game.`, 'info');
        }
      });
      sock.on(SOCKET_EVENTS.GAME_RESUMED, () => {
        soundManager.play('buy');
        get().showToast('Game resumed!', 'info');
      });

      sock.on(SOCKET_EVENTS.GAME_OVER, (payload) => {
        soundManager.play('win');
        set({ gameOverSummary: payload });
      });

      sock.on(SOCKET_EVENTS.CHAT_MESSAGE, (msg) => {
        set((s) => ({
          chatMessages: [...s.chatMessages.slice(-49), msg],
        }));
      });

      sock.on(SOCKET_EVENTS.TRADE_RECEIVED, (payload) => {
        const myId = useAuthStore.getState().user?.id;
        if (!payload || myId == null) return;
        if (payload.type === 'DEBT_SETTLEMENT') {
          if (payload.creditorId === myId) {
            const fromName = get().gameState?.players?.[payload.debtorId]?.name || 'A player';
            soundManager.play('bid');
            get().showToast(`Incoming debt offer from ${fromName}!`, 'info');
          }
          return;
        }
        if (payload.toUserId === myId) {
          const fromName = get().gameState?.players?.[payload.fromUserId]?.name || 'A player';
          soundManager.play('bid');
          get().showToast(`Incoming trade offer from ${fromName}!`, 'info');
        }
      });

      sock.on(SOCKET_EVENTS.PLAYER_ACTIVITY_STATUS, (payload) => {
        if (!payload?.userId) return;
        set({
          turnActivityStatus: {
            userId: Number(payload.userId),
            status: payload.status || 'THINKING',
          },
        });
      });

      sock.on(SOCKET_EVENTS.ERROR, ({ message }) => {
        if (message) {
          get().showToast(message, 'error');
        }
      });
    },

    async joinMatchmaking(mode = 'STANDARD') {
      get().bindSocketListeners();
      const res = await emitWithAck(SOCKET_EVENTS.MATCHMAKING_JOIN, { mode });
      set({
        matchmaking: {
          queued: Boolean(res?.queued),
          mode: res?.mode || mode,
          queueSize: res?.queueSize || 1,
          countdownSec: res?.countdownSec ?? null,
        },
      });
      return res;
    },

    async cancelMatchmaking() {
      try {
        await emitWithAck(SOCKET_EVENTS.MATCHMAKING_CANCEL);
      } finally {
        set({ matchmaking: { ...INITIAL_MATCHMAKING } });
      }
    },

    async createRoom(settings) {
      if (get().matchmaking.queued) {
        await get().cancelMatchmaking();
      }
      const data = await apiRequest('/api/rooms', {
        method: 'POST',
        body: JSON.stringify({ ...settings, isPublic: false }),
      });
      get().bindSocketListeners();
      setActiveSocketRoom(data.room.code);
      set({
        room: data.room,
        players: data.players,
        gameState: data.room.gameState || null,
        chatMessages: [],
        gameOverSummary: null,
      });
      await emitWithAck(SOCKET_EVENTS.ROOM_JOIN, { roomCode: data.room.code });
      return data.room;
    },

    async joinRoom(code) {
      if (get().matchmaking.queued) {
        await get().cancelMatchmaking();
      }
      const clean = String(code || '').trim().toUpperCase();
      get().bindSocketListeners();
      await apiRequest(`/api/rooms/${clean}`);
      setActiveSocketRoom(clean);
      const res = await emitWithAck(SOCKET_EVENTS.ROOM_JOIN, { roomCode: clean });
      set({
        room: res.room,
        players: res.players,
        gameState: res.room?.gameState || get().gameState,
        chatMessages: [],
        gameOverSummary: null,
      });
      return res.room;
    },

    async resumeRoom(code) {
      if (get().matchmaking.queued) {
        await get().cancelMatchmaking();
      }
      const clean = String(code || '').trim().toUpperCase();
      get().bindSocketListeners();
      setActiveSocketRoom(clean);
      const res = await emitWithAck(SOCKET_EVENTS.ROOM_RECONNECT, { roomCode: clean });
      clearSequenceTimers();
      resetTurnBuffer();
      resetDiceAnalogState();
      const resumedState = res.gameState || res.room?.gameState || null;
      latestServerGameState = resumedState;
      set({
        room: res.room,
        players: res.players,
        gameState: resumedState,
        tokenAnimating: false,
        animPhase: 'IDLE',
        activeMoveCommand: null,
        activeFocusUserId: null,
        gameOverSummary: null,
      });
      return res;
    },

    async leaveWaitingLobby() {
      const code = get().room?.code;
      if (code) {
        try {
          await emitWithAck(SOCKET_EVENTS.ROOM_LEAVE, { roomCode: code });
        } catch {
          // ignore if socket disconnected
        }
      }
      get().leaveLocalRoom();
    },

    async surrenderAndLeave() {
      const code = get().room?.code;
      if (code) {
        try {
          await emitWithAck(SOCKET_EVENTS.GAME_SURRENDER, { roomCode: code });
        } catch {
          // ignore if socket disconnected
        }
      }
      get().leaveLocalRoom();
    },

    async kickPlayer(targetUserId) {
      return get().sendAction(SOCKET_EVENTS.ROOM_KICK, { targetUserId });
    },

    leaveLocalRoom() {
      clearSequenceTimers();
      resetTurnBuffer();
      resetDiceAnalogState();
      latestServerGameState = null;
      setActiveSocketRoom(null);
      set({
        room: null,
        players: [],
        gameState: null,
        lastDiceRoll: null,
        drawnCard: null,
        cardDrawTrigger: null,
        cardRevealReady: false,
        tokenAnimating: false,
        animPhase: 'IDLE',
        diceResultBanner: null,
        jailAlertBanner: null,
        activeMoveCommand: null,
        activeFocusUserId: null,
        cashEvents: [],
        cashNotifEvents: [],
        inspectedTileId: null,
        gameOverSummary: null,
        chatMessages: [],
        actionPending: false,
        godModeEnabled: false,
        godTargetUserId: null,
        godPlans: {},
        godCardModal: null,
        turnActivityStatus: null,
      });
    },

    emitActivityStatus(status) {
      const code = get().room?.code;
      if (!code) return;
      const sock = connectSocket();
      sock.emit(SOCKET_EVENTS.PLAYER_ACTIVITY_STATUS, {
        roomCode: code,
        status,
      });
    },

    async sendAction(event, payload = {}) {
      if (get().actionPending) return null;
      if (get().tokenAnimating && !NON_BLOCKED_EVENTS.has(event)) {
        return null;
      }
      const code = get().room?.code;
      set({ actionPending: true });
      try {
        const res = await emitWithAck(event, { roomCode: code, ...payload });
        if (POST_ACTION_ZOOM_EVENTS.has(event) && !get().tokenAnimating) {
          const zNow = Date.now();
          set({
            cameraFocus: { mode: 'ZOOM_OUT', until: zNow + 700, seq: zNow },
          });
        }
        return res;
      } catch (err) {
        get().showToast(err.message, 'error');
        throw err;
      } finally {
        set({ actionPending: false });
      }
    },
  };
});
