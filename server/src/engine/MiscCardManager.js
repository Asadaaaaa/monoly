import crypto from 'node:crypto';
import {
  GAME_PHASES,
  MISC_CARD_DEFS,
  MISC_CARD_TYPES,
  MISC_FULL_HAND_CASH_BONUS,
  MISC_HAND_LIMIT,
  SOCKET_EVENTS,
  TACTICAL_MISC_CARD_TYPES,
  canBuyBuilding,
  canTradeProperty,
  getTileById,
  getTotalMiscCardCount,
} from '@monopoly/shared';
import { DiceAndMovement } from './DiceAndMovement.js';
import { AuctionManager } from './AuctionManager.js';

function ensurePlayerMiscState(player) {
  if (!player) return;
  if (!Array.isArray(player.miscCards)) {
    player.miscCards = [];
  }
  if (!player.activeEffects) {
    player.activeEffects = { rentShield: false, taxExemption: false, doubleGo: false };
  }
}

function createMiscCardInstance(engine, type) {
  const rand = crypto.randomBytes(3).toString('hex');
  return {
    id: `mc_${engine.now()}_${rand}`,
    type,
    obtainedAt: engine.now(),
  };
}

export class MiscCardManager {
  static hasCardType(player, cardType) {
    return Boolean(player?.miscCards?.some((c) => c.type === cardType));
  }

  static canRerollNow(engine, userId) {
    const player = engine.state.players?.[userId];
    const ctx = engine.state.lastRollContext;
    return Boolean(
      this.hasCardType(player, MISC_CARD_TYPES.DICE_REROLL) &&
        ctx &&
        ctx.userId === userId &&
        !ctx.rerolled
    );
  }

  static canReverseNow(engine, userId) {
    const player = engine.state.players?.[userId];
    const ctx = engine.state.lastRollContext;
    return Boolean(
      this.hasCardType(player, MISC_CARD_TYPES.REVERSE_STEP) &&
        ctx &&
        ctx.userId === userId &&
        !ctx.reversed
    );
  }

  static awardSpecificMiscCard(engine, userId, cardType, source = 'CHANCE') {
    const player = engine.state.players?.[userId];
    if (!player || player.bankrupt) return null;
    ensurePlayerMiscState(player);

    const cardDef = MISC_CARD_DEFS[cardType];
    if (!cardDef) return null;

    if (getTotalMiscCardCount(player) >= MISC_HAND_LIMIT) {
      if (source === 'FREE_PARKING') {
        engine.logActivity(
          `${player.name} landed on Free Parking (${cardDef.name}), but Misc hand is full (${MISC_HAND_LIMIT}/${MISC_HAND_LIMIT}).`
        );
        return null;
      }
      player.cash += MISC_FULL_HAND_CASH_BONUS;
      engine.logActivity(
        `${player.name}'s Misc hand is full (${MISC_HAND_LIMIT}/${MISC_HAND_LIMIT}) — received $${MISC_FULL_HAND_CASH_BONUS} instead of ${cardDef.name}.`
      );
      return null;
    }

    const card = createMiscCardInstance(engine, cardType);
    player.miscCards.push(card);
    engine.logActivity(
      `${player.name} obtained Misc card: ${cardDef.name} (${source === 'FREE_PARKING' ? 'Free Parking' : source === 'chance' ? 'Chance' : 'Community Chest'}).`
    );
    engine.emit(SOCKET_EVENTS.MISC_CARD_OBTAINED, {
      userId,
      playerName: player.name,
      card,
      cardDef,
      source,
    });
    return card;
  }

  static awardRandomMiscCard(engine, userId, source = 'FREE_PARKING') {
    const idx = crypto.randomInt(0, TACTICAL_MISC_CARD_TYPES.length);
    const cardType = TACTICAL_MISC_CARD_TYPES[idx];
    return this.awardSpecificMiscCard(engine, userId, cardType, source);
  }

  static tryInterceptRent(engine, userId, { tileId, ownerId, amount, diceTotal, reason }) {
    const player = engine.state.players?.[userId];
    if (!player || player.bankrupt) return false;
    ensurePlayerMiscState(player);

    if (player.activeEffects.rentShield) {
      player.activeEffects.rentShield = false;
      const def = MISC_CARD_DEFS[MISC_CARD_TYPES.RENT_SHIELD];
      const tile = getTileById(tileId);
      engine.logActivity(
        `${player.name}'s armed ${def.name} blocked $${amount} rent on ${tile?.name || 'property'}!`
      );
      engine.emit(SOCKET_EVENTS.MISC_CARD_USED, {
        userId,
        playerName: player.name,
        cardType: MISC_CARD_TYPES.RENT_SHIELD,
        cardName: def.name,
        tileId,
        savedAmount: amount,
        autoTriggered: true,
      });
      engine.state.phase = GAME_PHASES.TURN_END;
      return true;
    }

    const canRentShield = this.hasCardType(player, MISC_CARD_TYPES.RENT_SHIELD);
    const canDiceReroll = this.canRerollNow(engine, userId);
    const canReverseStep = this.canReverseNow(engine, userId);

    if (canRentShield || canDiceReroll || canReverseStep) {
      engine.state.phase = GAME_PHASES.ACTION_REQUIRED;
      engine.state.pendingAction = {
        type: 'MISC_REACTION',
        kind: 'RENT',
        tileId,
        ownerId,
        amount,
        diceTotal,
        reason,
        canRentShield,
        canTaxExemption: false,
        canDiceReroll,
        canReverseStep,
      };
      engine.refreshTurnDeadline();
      return true;
    }

    return false;
  }

  static tryInterceptTaxOrRepairs(engine, userId, { kind, tileId = null, amount, reason }) {
    const player = engine.state.players?.[userId];
    if (!player || player.bankrupt) return false;
    ensurePlayerMiscState(player);

    if (player.activeEffects.taxExemption) {
      player.activeEffects.taxExemption = false;
      const def = MISC_CARD_DEFS[MISC_CARD_TYPES.TAX_EXEMPTION];
      engine.logActivity(
        `${player.name}'s armed ${def.name} cancelled $${amount} (${reason})!`
      );
      engine.emit(SOCKET_EVENTS.MISC_CARD_USED, {
        userId,
        playerName: player.name,
        cardType: MISC_CARD_TYPES.TAX_EXEMPTION,
        cardName: def.name,
        tileId,
        savedAmount: amount,
        autoTriggered: true,
      });
      engine.state.phase = GAME_PHASES.TURN_END;
      return true;
    }

    const canTaxExemption = this.hasCardType(player, MISC_CARD_TYPES.TAX_EXEMPTION);
    const canDiceReroll = kind === 'TAX' ? this.canRerollNow(engine, userId) : false;
    const canReverseStep = kind === 'TAX' ? this.canReverseNow(engine, userId) : false;

    if (canTaxExemption || canDiceReroll || canReverseStep) {
      engine.state.phase = GAME_PHASES.ACTION_REQUIRED;
      engine.state.pendingAction = {
        type: 'MISC_REACTION',
        kind,
        tileId,
        amount,
        reason,
        canRentShield: false,
        canTaxExemption,
        canDiceReroll,
        canReverseStep,
      };
      engine.refreshTurnDeadline();
      return true;
    }

    return false;
  }

  static tryInterceptGoToJail(engine, userId, tileId = 30) {
    const player = engine.state.players?.[userId];
    if (!player || player.bankrupt) return false;
    ensurePlayerMiscState(player);

    const canDiceReroll = this.canRerollNow(engine, userId);
    const canReverseStep = this.canReverseNow(engine, userId);

    if (canDiceReroll || canReverseStep) {
      engine.state.phase = GAME_PHASES.ACTION_REQUIRED;
      engine.state.pendingAction = {
        type: 'MISC_REACTION',
        kind: 'GO_TO_JAIL',
        tileId,
        amount: 0,
        reason: 'Landed on Go To Jail',
        canRentShield: false,
        canTaxExemption: false,
        canDiceReroll,
        canReverseStep,
      };
      engine.refreshTurnDeadline();
      return true;
    }

    return false;
  }

  static declineReaction(engine, userId) {
    engine.assertNotPaused();
    engine.assertCurrentTurn(userId, GAME_PHASES.ACTION_REQUIRED);

    const pending = engine.state.pendingAction;
    if (!pending || pending.type !== 'MISC_REACTION') {
      throw new Error('No pending Misc card reaction to decline.');
    }

    engine.state.pendingAction = null;
    engine.state.lastRollContext = null;

    if (pending.kind === 'RENT') {
      engine.chargePlayer({
        debtorId: userId,
        creditorId: pending.ownerId,
        amount: pending.amount,
        reason: pending.reason,
        tileId: pending.tileId,
        returnPhase: GAME_PHASES.TURN_END,
      });
      if (engine.state.phase !== GAME_PHASES.DEBT_RESOLUTION) {
        engine.emit(SOCKET_EVENTS.RENT_PAID, {
          debtorId: userId,
          creditorId: pending.ownerId,
          tileId: pending.tileId,
          amount: pending.amount,
        });
      }
      return engine.result();
    }

    if (pending.kind === 'TAX' || pending.kind === 'REPAIRS') {
      engine.chargePlayer({
        debtorId: userId,
        creditorId: 'BANK',
        amount: pending.amount,
        reason: pending.reason,
        returnPhase: GAME_PHASES.TURN_END,
      });
      return engine.result();
    }

    if (pending.kind === 'GO_TO_JAIL') {
      const player = engine.state.players[userId];
      engine.logActivity(`${player.name} mendarat di Go To Jail dan masuk Penjara tanpa menerima $200.`);
      DiceAndMovement.sendToJail(engine, userId, 'GO_TO_JAIL_TILE');
      engine.advanceToNextPlayer();
      return engine.result();
    }

    engine.state.phase = GAME_PHASES.TURN_END;
    return engine.result();
  }

  static useMiscCard(engine, userId, { cardId = null, cardType = null, targetTileId = null, steps = null, mode = null } = {}) {
    engine.assertNotPaused();
    if (engine.state.phase === GAME_PHASES.GAME_OVER) {
      throw new Error('Game has already ended.');
    }
    if (engine.state.currentTurnUserId !== userId) {
      throw new Error('You can only use Misc cards on your own turn.');
    }
    if (
      [GAME_PHASES.MOVING, GAME_PHASES.AUCTION, GAME_PHASES.DEBT_RESOLUTION].includes(
        engine.state.phase
      )
    ) {
      throw new Error(`Cannot use Misc cards during phase ${engine.state.phase}.`);
    }

    const player = engine.state.players[userId];
    if (!player || player.bankrupt) {
      throw new Error('Player is not active.');
    }
    ensurePlayerMiscState(player);

    if (cardType === MISC_CARD_TYPES.GET_OUT_OF_JAIL_FREE) {
      return engine.jailUseCard(userId);
    }

    let cardIdx = -1;
    if (cardId != null) {
      cardIdx = player.miscCards.findIndex((c) => c.id === cardId);
    } else if (cardType != null) {
      cardIdx = player.miscCards.findIndex((c) => c.type === cardType);
    }
    if (cardIdx === -1) {
      throw new Error('Misc card not found in your hand.');
    }

    const card = player.miscCards[cardIdx];
    const def = MISC_CARD_DEFS[card.type];
    const consumeCard = () => {
      const idx = player.miscCards.findIndex((c) => c.id === card.id);
      if (idx !== -1) player.miscCards.splice(idx, 1);
    };

    const pending = engine.state.pendingAction;
    const inMiscReaction =
      engine.state.phase === GAME_PHASES.ACTION_REQUIRED && pending?.type === 'MISC_REACTION';
    const inBuyOffer =
      engine.state.phase === GAME_PHASES.ACTION_REQUIRED && pending?.type === 'BUY_OR_AUCTION';

    switch (card.type) {
      case MISC_CARD_TYPES.RENT_SHIELD: {
        if (inMiscReaction && pending.kind === 'RENT') {
          consumeCard();
          const tile = getTileById(pending.tileId);
          engine.state.pendingAction = null;
          engine.state.lastRollContext = null;
          engine.state.phase = GAME_PHASES.TURN_END;
          engine.refreshTurnDeadline();
          engine.logActivity(
            `${player.name} used ${def.name} to block $${pending.amount} rent on ${tile?.name || 'property'}!`
          );
          engine.emit(SOCKET_EVENTS.MISC_CARD_USED, {
            userId,
            playerName: player.name,
            cardId: card.id,
            cardType: card.type,
            cardName: def.name,
            tileId: pending.tileId,
            savedAmount: pending.amount,
          });
          return engine.result();
        }
        if (inMiscReaction) {
          throw new Error('Rent Shield can only react to Rent, or be armed outside another hazard.');
        }
        if (player.activeEffects.rentShield) {
          throw new Error('Rent Shield is already armed.');
        }
        consumeCard();
        player.activeEffects.rentShield = true;
        engine.logActivity(`${player.name} armed ${def.name} for the next rent landing.`);
        engine.emit(SOCKET_EVENTS.MISC_CARD_USED, {
          userId,
          playerName: player.name,
          cardId: card.id,
          cardType: card.type,
          cardName: def.name,
          armed: true,
        });
        return engine.result();
      }

      case MISC_CARD_TYPES.TAX_EXEMPTION: {
        if (inMiscReaction && (pending.kind === 'TAX' || pending.kind === 'REPAIRS')) {
          consumeCard();
          engine.state.pendingAction = null;
          engine.state.lastRollContext = null;
          engine.state.phase = GAME_PHASES.TURN_END;
          engine.refreshTurnDeadline();
          engine.logActivity(
            `${player.name} used ${def.name} to cancel $${pending.amount} (${pending.reason})!`
          );
          engine.emit(SOCKET_EVENTS.MISC_CARD_USED, {
            userId,
            playerName: player.name,
            cardId: card.id,
            cardType: card.type,
            cardName: def.name,
            tileId: pending.tileId,
            savedAmount: pending.amount,
          });
          return engine.result();
        }
        if (inMiscReaction) {
          throw new Error('Tax Exemption can only react to Tax or Repairs.');
        }
        if (player.activeEffects.taxExemption) {
          throw new Error('Tax Exemption is already armed.');
        }
        consumeCard();
        player.activeEffects.taxExemption = true;
        engine.logActivity(`${player.name} armed ${def.name} for the next tax or repairs fee.`);
        engine.emit(SOCKET_EVENTS.MISC_CARD_USED, {
          userId,
          playerName: player.name,
          cardId: card.id,
          cardType: card.type,
          cardName: def.name,
          armed: true,
        });
        return engine.result();
      }

      case MISC_CARD_TYPES.DICE_REROLL: {
        const ctx = engine.state.lastRollContext;
        if (
          !ctx ||
          ctx.userId !== userId ||
          ctx.rerolled ||
          ![GAME_PHASES.ACTION_REQUIRED, GAME_PHASES.TURN_END].includes(engine.state.phase)
        ) {
          throw new Error('Dice Reroll can only be used once right after rolling dice.');
        }

        consumeCard();
        player.position = ctx.fromPos;
        if (ctx.goSalaryPaid > 0) {
          player.cash -= ctx.goSalaryPaid;
          if (ctx.doubleGoConsumed) {
            player.activeEffects.doubleGo = true;
          }
        }
        if (ctx.isDouble) {
          engine.state.doublesCount = Math.max(0, (engine.state.doublesCount || 1) - 1);
        }
        engine.state.pendingAction = null;
        if (engine.state.pendingRent && engine.state.pendingRent.debtorId === userId) {
          engine.state.pendingRent = null;
        }
        engine.state.lastRollContext = null;
        engine.state.phase = GAME_PHASES.WAITING_ROLL;

        engine.logActivity(`${player.name} used ${def.name} to re-roll from tile ${ctx.fromPos}!`);
        engine.emit(SOCKET_EVENTS.MISC_CARD_USED, {
          userId,
          playerName: player.name,
          cardId: card.id,
          cardType: card.type,
          cardName: def.name,
        });

        return DiceAndMovement.rollDice(engine, userId, { isReroll: true });
      }

      case MISC_CARD_TYPES.REVERSE_STEP: {
        const revSteps = Number(steps);
        if (![1, 2, 3].includes(revSteps)) {
          throw new Error('Reverse Step requires choosing 1, 2, or 3 spaces backwards.');
        }
        const ctx = engine.state.lastRollContext;
        if (
          !ctx ||
          ctx.userId !== userId ||
          ctx.reversed ||
          ![GAME_PHASES.ACTION_REQUIRED, GAME_PHASES.TURN_END].includes(engine.state.phase)
        ) {
          throw new Error('Reverse Step can only be used right after rolling dice.');
        }

        consumeCard();
        engine.state.pendingAction = null;
        if (engine.state.pendingRent && engine.state.pendingRent.debtorId === userId) {
          engine.state.pendingRent = null;
        }
        ctx.reversed = true;

        const oldPos = player.position;
        const newPos = ((oldPos - revSteps) % 40 + 40) % 40;
        player.position = newPos;
        const targetTile = getTileById(newPos);

        engine.logActivity(
          `${player.name} used ${def.name} (${revSteps} step${revSteps > 1 ? 's' : ''} back) to ${targetTile?.name || `tile ${newPos}`}!`
        );
        engine.emit(SOCKET_EVENTS.MISC_CARD_USED, {
          userId,
          playerName: player.name,
          cardId: card.id,
          cardType: card.type,
          cardName: def.name,
          tileId: newPos,
          steps: revSteps,
        });
        engine.emit(SOCKET_EVENTS.PLAYER_MOVED, {
          userId,
          from: oldPos,
          to: newPos,
          passedGo: false,
          backwards: true,
          reason: 'CARD_RELATIVE',
        });

        DiceAndMovement.resolveLanding(engine, userId, newPos, {
          diceTotal: ctx.total,
          fromReverseStep: true,
        });
        if ([GAME_PHASES.ACTION_REQUIRED, GAME_PHASES.TURN_END].includes(engine.state.phase)) {
          engine.refreshTurnDeadline();
        }
        return engine.result();
      }

      case MISC_CARD_TYPES.TELEPORT_PASS: {
        if (player.inJail) {
          throw new Error('Cannot use Teleport Pass while in Jail.');
        }
        if (![GAME_PHASES.WAITING_ROLL, GAME_PHASES.TURN_END].includes(engine.state.phase)) {
          throw new Error('Teleport Pass can only be used before rolling or at Turn End.');
        }
        const destId = Number(targetTileId);
        if (!Number.isInteger(destId) || destId < 0 || destId > 39) {
          throw new Error('Select a valid board tile (0-39) to teleport to.');
        }
        if (destId === player.position) {
          throw new Error('Select a different tile than your current position.');
        }
        if (destId === 30) {
          throw new Error('Cannot teleport directly onto Go To Jail.');
        }

        consumeCard();
        engine.state.lastRollContext = null;
        if (
          engine.state.phase === GAME_PHASES.WAITING_ROLL &&
          engine.state.pendingRent &&
          !engine.state.pendingRent.claimed
        ) {
          engine.state.pendingRent = null;
        }

        const oldPos = player.position;
        let passedGo = false;
        let goSalary = 0;
        if (destId === 0) {
          const goRes = DiceAndMovement.awardGoSalary(engine, userId, 'teleporting to GO');
          passedGo = true;
          goSalary = goRes.amount;
        }

        player.position = destId;
        const tile = getTileById(destId);
        engine.logActivity(
          `${player.name} used ${def.name} to jump to ${tile?.name || `tile ${destId}`}!`
        );
        engine.emit(SOCKET_EVENTS.MISC_CARD_USED, {
          userId,
          playerName: player.name,
          cardId: card.id,
          cardType: card.type,
          cardName: def.name,
          tileId: destId,
        });
        engine.emit(SOCKET_EVENTS.PLAYER_MOVED, {
          userId,
          from: oldPos,
          to: destId,
          passedGo,
          goSalary,
          reason: 'TELEPORT',
        });

        DiceAndMovement.resolveLanding(engine, userId, destId, {
          diceTotal: 7,
          cardOverrides: { rollFreshDiceForUtility: true },
        });
        if ([GAME_PHASES.ACTION_REQUIRED, GAME_PHASES.TURN_END].includes(engine.state.phase)) {
          engine.refreshTurnDeadline();
        }
        return engine.result();
      }

      case MISC_CARD_TYPES.FREE_HOUSE: {
        if (engine.state.phase === GAME_PHASES.WAITING_ROLL) {
          throw new Error('Roll dice first before building on properties.');
        }
        if (inMiscReaction) {
          throw new Error('Resolve the current card reaction first.');
        }
        const tid = Number(targetTileId);
        const check = canBuyBuilding(engine.state, userId, tid, { ignoreCash: true });
        if (!check.ok) {
          throw new Error(check.reason);
        }

        consumeCard();
        engine.state.lastRollContext = null;
        const prop = engine.state.properties[tid];
        const tile = getTileById(tid);

        if (check.isHotelUpgrade) {
          prop.houses = 0;
          prop.hasHotel = true;
          engine.state.bank.housesLeft += check.housesPerHotel;
          engine.state.bank.hotelsLeft -= 1;
          engine.state.matchStats[userId].hotelsBuilt += 1;
          engine.logActivity(
            `${player.name} used ${def.name} to build a FREE Hotel on ${tile.name}!`
          );
        } else {
          prop.houses = (prop.houses || 0) + 1;
          engine.state.bank.housesLeft -= 1;
          engine.logActivity(
            `${player.name} used ${def.name} to build a FREE House (#${prop.houses}) on ${tile.name}!`
          );
        }

        engine.emit(SOCKET_EVENTS.BUILDING_UPDATED, {
          userId,
          tileId: tid,
          houses: prop.houses,
          hasHotel: prop.hasHotel,
          bank: { ...engine.state.bank },
        });
        engine.emit(SOCKET_EVENTS.MISC_CARD_USED, {
          userId,
          playerName: player.name,
          cardId: card.id,
          cardType: card.type,
          cardName: def.name,
          tileId: tid,
        });
        return engine.result();
      }

      case MISC_CARD_TYPES.DOUBLE_GO: {
        if (inMiscReaction) {
          throw new Error('Resolve the current card reaction first.');
        }
        if (player.activeEffects.doubleGo) {
          throw new Error('Double GO is already armed.');
        }
        consumeCard();
        player.activeEffects.doubleGo = true;
        engine.logActivity(
          `${player.name} activated ${def.name} — next GO salary will be $400!`
        );
        engine.emit(SOCKET_EVENTS.MISC_CARD_USED, {
          userId,
          playerName: player.name,
          cardId: card.id,
          cardType: card.type,
          cardName: def.name,
          armed: true,
        });
        return engine.result();
      }

      case MISC_CARD_TYPES.INTEREST_FREE_UNMORTGAGE: {
        if (engine.state.phase === GAME_PHASES.WAITING_ROLL) {
          throw new Error('Roll dice first before managing properties.');
        }
        if (inMiscReaction) {
          throw new Error('Resolve the current card reaction first.');
        }
        const tid = Number(targetTileId);
        const tile = getTileById(tid);
        const prop = engine.state.properties?.[tid];
        if (!tile || !prop || prop.ownerId !== userId) {
          throw new Error('You do not own this property.');
        }
        if (!prop.isMortgaged) {
          throw new Error(`${tile.name} is not mortgaged.`);
        }
        const principal = tile.mortgageValue || 0;
        if (player.cash < principal) {
          throw new Error(`Not enough cash ($${principal} principal needed to unmortgage).`);
        }

        consumeCard();
        engine.state.lastRollContext = null;
        player.cash -= principal;
        prop.isMortgaged = false;

        engine.logActivity(
          `${player.name} used ${def.name} to unmortgage ${tile.name} for $${principal} (0% interest)!`
        );
        engine.emit(SOCKET_EVENTS.PROPERTY_MORTGAGED, {
          userId,
          tileId: tid,
          isMortgaged: false,
          amount: principal,
        });
        engine.emit(SOCKET_EVENTS.MISC_CARD_USED, {
          userId,
          playerName: player.name,
          cardId: card.id,
          cardType: card.type,
          cardName: def.name,
          tileId: tid,
        });
        return engine.result();
      }

      case MISC_CARD_TYPES.RENT_SURGE: {
        if (inMiscReaction) {
          throw new Error('Resolve the current card reaction first.');
        }
        const tid = Number(targetTileId);
        const tile = getTileById(tid);
        const prop = engine.state.properties?.[tid];
        if (!tile || !prop || prop.ownerId !== userId) {
          throw new Error('Select a property you own for Rent Surge.');
        }
        if (prop.isMortgaged) {
          throw new Error('Cannot surge a mortgaged property.');
        }
        if (prop.frozenByUserId != null) {
          throw new Error('Cannot surge a frozen property.');
        }
        if (prop.rentSurgeOwnerId === userId) {
          throw new Error(`${tile.name} already has Rent Surge 2× active.`);
        }

        consumeCard();
        prop.rentSurgeOwnerId = userId;
        engine.logActivity(
          `${player.name} placed ${def.name} on ${tile.name} — rent doubled for 1 round!`
        );
        engine.emit(SOCKET_EVENTS.MISC_CARD_USED, {
          userId,
          playerName: player.name,
          cardId: card.id,
          cardType: card.type,
          cardName: def.name,
          tileId: tid,
        });
        return engine.result();
      }

      case MISC_CARD_TYPES.PROPERTY_FREEZE: {
        if (inMiscReaction) {
          throw new Error('Resolve the current card reaction first.');
        }
        const tid = Number(targetTileId);
        const tile = getTileById(tid);
        const prop = engine.state.properties?.[tid];
        if (!tile || !prop || prop.ownerId == null || prop.ownerId === userId) {
          throw new Error('Select a rival-owned property to freeze.');
        }
        const owner = engine.state.players?.[prop.ownerId];
        if (!owner || owner.bankrupt) {
          throw new Error('Target property owner is not active.');
        }
        if (prop.isMortgaged) {
          throw new Error('Property is already mortgaged ($0 rent).');
        }
        if (prop.frozenByUserId != null) {
          throw new Error(`${tile.name} is already frozen.`);
        }

        consumeCard();
        prop.frozenByUserId = userId;
        prop.rentSurgeOwnerId = null;
        engine.logActivity(
          `${player.name} froze ${owner.name}'s ${tile.name} with ${def.name} for 1 round ($0 rent)!`
        );
        engine.emit(SOCKET_EVENTS.MISC_CARD_USED, {
          userId,
          playerName: player.name,
          cardId: card.id,
          cardType: card.type,
          cardName: def.name,
          tileId: tid,
        });
        return engine.result();
      }

      case MISC_CARD_TYPES.HOSTILE_OFFER: {
        if (inMiscReaction) {
          throw new Error('Resolve the current card reaction first.');
        }

        const useDiscountBuy =
          mode === 'DISCOUNT_BUY' || (inBuyOffer && targetTileId == null);

        if (useDiscountBuy) {
          if (!inBuyOffer) {
            throw new Error('Discount buy can only be used when offered an unowned property.');
          }
          const offerTileId = pending.tileId;
          if (targetTileId != null && Number(targetTileId) !== offerTileId) {
            throw new Error('Target tile does not match the current property offer.');
          }
          const tile = getTileById(offerTileId);
          const discountedPrice = Math.floor((tile.price || 0) * 0.75);
          if (player.cash < discountedPrice) {
            throw new Error(`Not enough cash ($${discountedPrice} required for 25% off).`);
          }

          consumeCard();
          player.cash -= discountedPrice;
          engine.state.properties[tile.id] = {
            ownerId: userId,
            houses: 0,
            hasHotel: false,
            isMortgaged: false,
            rentSurgeOwnerId: null,
            frozenByUserId: null,
          };
          engine.state.pendingAction = null;
          engine.state.lastRollContext = null;
          engine.state.phase = GAME_PHASES.TURN_END;
          engine.refreshTurnDeadline();

          engine.logActivity(
            `${player.name} used ${def.name} (25% off) to buy ${tile.name} for $${discountedPrice}!`
          );
          engine.emit(SOCKET_EVENTS.PROPERTY_BOUGHT, {
            userId,
            tileId: tile.id,
            price: discountedPrice,
            viaDiscount: true,
          });
          engine.emit(SOCKET_EVENTS.MISC_CARD_USED, {
            userId,
            playerName: player.name,
            cardId: card.id,
            cardType: card.type,
            cardName: def.name,
            tileId: tile.id,
          });
          return engine.result();
        }

        // Forced Auction on rival unimproved property
        if (engine.state.phase !== GAME_PHASES.TURN_END) {
          throw new Error('Roll dice first before forcing an opponent property into auction.');
        }
        const tid = Number(targetTileId);
        const tile = getTileById(tid);
        const prop = engine.state.properties?.[tid];
        if (!tile || !prop || prop.ownerId == null || prop.ownerId === userId) {
          throw new Error('Select a rival-owned property for Hostile Offer.');
        }
        const owner = engine.state.players?.[prop.ownerId];
        if (!owner || owner.bankrupt) {
          throw new Error('Target property owner is not active.');
        }
        if (prop.isMortgaged) {
          throw new Error('Cannot force auction on a mortgaged property.');
        }
        if (!canTradeProperty(engine.state, prop.ownerId, tid)) {
          throw new Error('Hostile Offer can only target properties whose colour group has no buildings.');
        }

        consumeCard();
        engine.state.lastRollContext = null;
        prop.rentSurgeOwnerId = null;
        prop.frozenByUserId = null;

        engine.logActivity(
          `${player.name} used ${def.name} to force ${owner.name}'s ${tile.name} into mandatory Auction!`
        );
        engine.emit(SOCKET_EVENTS.MISC_CARD_USED, {
          userId,
          playerName: player.name,
          cardId: card.id,
          cardType: card.type,
          cardName: def.name,
          tileId: tid,
        });

        AuctionManager.startPropertyAuction(engine, tid, {
          returnPhase: GAME_PHASES.TURN_END,
          queuedTileIds: [],
          previousOwnerId: prop.ownerId,
        });
        return engine.result();
      }

      default:
        throw new Error(`Unsupported Misc card type: ${card.type}`);
    }
  }
}
