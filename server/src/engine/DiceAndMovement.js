import {
  CARD_EFFECTS,
  GAME_PHASES,
  GO_SALARY,
  MAX_JAIL_TURNS,
  MISC_CARD_DEFS,
  MISC_CARD_TYPES,
  RENT_MODES,
  SOCKET_EVENTS,
  STATION_IDS,
  TILE_TYPES,
  UTILITY_IDS,
  calculateRent,
  getDeckCardById,
  getPlayerJailFine,
  getTileById,
} from '@monopoly/shared';
import { MiscCardManager } from './MiscCardManager.js';

function findNearestTileClockwise(fromPos, candidateIds) {
  let best = candidateIds[0];
  let bestDist = 41;
  for (const id of candidateIds) {
    const dist = (id - fromPos + 40) % 40 || 40;
    if (dist < bestDist) {
      bestDist = dist;
      best = id;
    }
  }
  return { tileId: best, passedGo: fromPos + bestDist >= 40 };
}

export class DiceAndMovement {
  static awardGoSalary(engine, userId, contextLabel = 'passing GO') {
    const player = engine.state.players[userId];
    const hasDoubleGo = Boolean(player?.activeEffects?.doubleGo);
    const amount = hasDoubleGo ? GO_SALARY * 2 : GO_SALARY;
    player.cash += amount;
    if (hasDoubleGo) {
      player.activeEffects.doubleGo = false;
      const def = MISC_CARD_DEFS[MISC_CARD_TYPES.DOUBLE_GO];
      engine.logActivity(
        `${player.name} activated ${def.name} (${contextLabel}) and received $${amount}!`
      );
      engine.emit(SOCKET_EVENTS.MISC_CARD_USED, {
        userId,
        playerName: player.name,
        cardType: MISC_CARD_TYPES.DOUBLE_GO,
        cardName: def.name,
        bonusAmount: amount,
        autoTriggered: true,
      });
    } else {
      engine.logActivity(`${player.name} melewati GO dan menerima $${amount}.`);
    }
    return { amount, doubled: hasDoubleGo };
  }

  static rollDice(engine, userId, { isReroll = false } = {}) {
    engine.assertNotPaused();
    engine.assertCurrentTurn(userId, GAME_PHASES.WAITING_ROLL);

    // Manual Claim Rent expires as soon as the next player rolls the dice
    if (engine.state.pendingRent && !engine.state.pendingRent.claimed) {
      engine.logActivity('Tagihan sewa sebelumnya hangus karena giliran baru sudah melempar dadu.');
      engine.state.pendingRent = null;
    }

    const player = engine.state.players[userId];
    const godPlan = engine.consumeGodPlan?.(userId) || null;
    let d1;
    let d2;
    if (godPlan) {
      [d1, d2] = engine.pickDiceForSteps(godPlan.steps, {
        avoidDoubles: !player.inJail && engine.state.doublesCount >= 2,
        preferDoubles: Boolean(player.inJail),
        forceDouble: godPlan.forceDouble ?? null,
      });
      if (godPlan.cardDeck && godPlan.cardId != null) {
        engine.pendingForcedCard = {
          userId: Number(userId),
          deck: godPlan.cardDeck,
          cardId: godPlan.cardId,
        };
      }
    } else {
      [d1, d2] = engine.rollTwoDice();
    }
    const total = d1 + d2;
    const isDouble = d1 === d2;

    if (player.inJail) {
      return this.handleJailRoll(engine, userId, d1, d2);
    }

    if (isDouble) {
      engine.state.doublesCount += 1;
    } else {
      engine.state.doublesCount = 0;
    }

    engine.emit(SOCKET_EVENTS.TURN_DICE_ROLLED, {
      userId,
      dice: [d1, d2],
      total,
      isDouble,
      doublesCount: engine.state.doublesCount,
      isReroll: Boolean(isReroll),
    });

    // Official rule: 3 consecutive doubles sends directly to Jail without moving or collecting GO
    if (engine.state.doublesCount >= 3) {
      engine.logActivity(`${player.name} melempar angka kembar 3x berturut-turut dan langsung masuk Penjara!`);
      this.sendToJail(engine, userId, 'TRIPLE_DOUBLES');
      engine.advanceToNextPlayer();
      return engine.result();
    }

    const oldPos = player.position;
    const rawNewPos = oldPos + total;
    const passedGo = rawNewPos >= 40;
    const newPos = rawNewPos % 40;
    let goSalaryPaid = 0;
    let doubleGoConsumed = false;

    if (passedGo) {
      const goRes = this.awardGoSalary(engine, userId, 'passing GO');
      goSalaryPaid = goRes.amount;
      doubleGoConsumed = goRes.doubled;
    }

    player.position = newPos;
    engine.state.lastRollContext = {
      userId,
      fromPos: oldPos,
      toPos: newPos,
      dice: [d1, d2],
      total,
      isDouble,
      passedGo,
      goSalaryPaid,
      doubleGoConsumed,
      rerolled: Boolean(isReroll),
      reversed: false,
    };

    engine.emit(SOCKET_EVENTS.PLAYER_MOVED, {
      userId,
      from: oldPos,
      to: newPos,
      passedGo,
      goSalary: goSalaryPaid,
      reason: 'DICE',
    });

    this.resolveLanding(engine, userId, newPos, { diceTotal: total });
    if ([GAME_PHASES.ACTION_REQUIRED, GAME_PHASES.TURN_END].includes(engine.state.phase)) {
      const animGraceMs = 3500 + total * 260;
      engine.refreshTurnDeadline(animGraceMs);
    }
    return engine.result();
  }

  static jailPayFine(engine, userId) {
    engine.assertNotPaused();
    engine.assertCurrentTurn(userId, GAME_PHASES.WAITING_ROLL);

    const player = engine.state.players[userId];
    if (!player.inJail) {
      throw new Error('Pemain tidak sedang berada di Penjara.');
    }
    const fine = getPlayerJailFine(player);
    if (player.cash < fine) {
      throw new Error(`Uang tunai tidak cukup untuk membayar denda $${fine}.`);
    }

    player.cash -= fine;
    player.inJail = false;
    player.jailTurns = 0;
    engine.logActivity(`${player.name} membayar denda $${fine} untuk keluar dari Penjara.`);
    engine.emit(SOCKET_EVENTS.PLAYER_RELEASED_FROM_JAIL, { userId, method: 'PAY_FINE', fine });
    return engine.result();
  }

  static jailUseCard(engine, userId) {
    engine.assertNotPaused();
    engine.assertCurrentTurn(userId, GAME_PHASES.WAITING_ROLL);

    const player = engine.state.players[userId];
    if (!player.inJail) {
      throw new Error('Pemain tidak sedang berada di Penjara.');
    }
    if (!player.getOutOfJailCardEntries?.length) {
      throw new Error('Anda tidak memiliki kartu Bebas Penjara.');
    }

    const cardEntry = player.getOutOfJailCardEntries.shift();
    player.getOutOfJailCards = player.getOutOfJailCardEntries.length;
    engine.state.decks[cardEntry.deck].push(cardEntry.cardId);

    player.inJail = false;
    player.jailTurns = 0;
    engine.logActivity(`${player.name} menggunakan kartu Get Out of Jail Free dan bebas dari Penjara.`);
    engine.emit(SOCKET_EVENTS.PLAYER_RELEASED_FROM_JAIL, { userId, method: 'USE_CARD' });
    return engine.result();
  }

  static handleJailRoll(engine, userId, d1, d2) {
    const player = engine.state.players[userId];
    const total = d1 + d2;
    const isDouble = d1 === d2;

    engine.emit(SOCKET_EVENTS.TURN_DICE_ROLLED, {
      userId,
      dice: [d1, d2],
      total,
      isDouble,
      inJailAttempt: true,
    });

    if (isDouble) {
      player.inJail = false;
      player.jailTurns = 0;
      engine.state.doublesCount = 0;
      engine.state.escapedJailThisTurn = true;
      engine.state.matchStats[userId].escapedJailByDouble = true;

      engine.logActivity(`${player.name} melempar angka kembar [${d1}, ${d2}] dan keluar dari Penjara!`);
      engine.emit(SOCKET_EVENTS.PLAYER_RELEASED_FROM_JAIL, { userId, method: 'DOUBLE' });

      const oldPos = player.position;
      const newPos = (oldPos + total) % 40;
      player.position = newPos;
      engine.emit(SOCKET_EVENTS.PLAYER_MOVED, { userId, from: oldPos, to: newPos, passedGo: false, reason: 'JAIL_DOUBLE' });

      this.resolveLanding(engine, userId, newPos, { diceTotal: total });
      return engine.result();
    }

    player.jailTurns += 1;

    if (player.jailTurns < MAX_JAIL_TURNS) {
      engine.logActivity(`${player.name} gagal melempar angka kembar di Penjara (${player.jailTurns}/${MAX_JAIL_TURNS}).`);
      engine.advanceToNextPlayer();
      return engine.result();
    }

    // 3rd failed roll: MUST pay bail fine and move using this roll
    const fine = getPlayerJailFine(player);
    if (player.cash >= fine) {
      player.cash -= fine;
      player.inJail = false;
      player.jailTurns = 0;
      engine.logActivity(`${player.name} gagal 3x di Penjara, membayar denda wajib $${fine}, dan bergerak ${total} langkah.`);
      engine.emit(SOCKET_EVENTS.PLAYER_RELEASED_FROM_JAIL, { userId, method: 'FORCED_FINE', fine });

      const oldPos = player.position;
      const newPos = (oldPos + total) % 40;
      player.position = newPos;
      engine.emit(SOCKET_EVENTS.PLAYER_MOVED, { userId, from: oldPos, to: newPos, passedGo: false, reason: 'JAIL_FORCED_MOVE' });
      this.resolveLanding(engine, userId, newPos, { diceTotal: total });
      return engine.result();
    }

    // Cannot afford bail fine after 3rd failed roll -> enter DEBT_RESOLUTION, then move on settlement
    engine.state.pendingJailMove = { userId, diceTotal: total };
    engine.enterDebtResolution({
      debtorId: userId,
      creditorId: 'BANK',
      amount: fine,
      reason: 'Denda wajib keluar Penjara setelah 3 giliran',
      returnPhase: GAME_PHASES.TURN_END,
      afterPaid: { type: 'JAIL_MOVE', userId, diceTotal: total },
    });
    return engine.result();
  }

  static sendToJail(engine, userId, reason = 'GO_TO_JAIL_TILE') {
    const player = engine.state.players[userId];
    const oldPos = player.position;
    player.position = 10;
    player.inJail = true;
    player.jailTurns = 0;
    player.jailCount = (player.jailCount || 0) + 1;
    engine.state.doublesCount = 0;
    engine.state.escapedJailThisTurn = false;
    engine.state.lastRollContext = null;

    engine.emit(SOCKET_EVENTS.PLAYER_MOVED, {
      userId,
      from: oldPos,
      to: 10,
      passedGo: false,
      reason: 'GO_TO_JAIL',
    });
    engine.emit(SOCKET_EVENTS.PLAYER_JAILED, {
      userId,
      reason,
      fromTileId: oldPos,
      jailCount: player.jailCount,
      jailFine: getPlayerJailFine(player),
    });
  }

  static resolveLanding(engine, userId, tileId, { diceTotal = 0, cardOverrides = {} } = {}) {
    const player = engine.state.players[userId];
    const tile = getTileById(tileId);

    switch (tile.type) {
      case TILE_TYPES.GO:
      case TILE_TYPES.JAIL: {
        engine.state.phase = GAME_PHASES.TURN_END;
        break;
      }

      case TILE_TYPES.FREE_PARKING: {
        if (engine.state.settings?.tacticalMiscCards !== false) {
          MiscCardManager.awardRandomMiscCard(engine, userId, 'FREE_PARKING');
          engine.state.lastRollContext = null;
        }
        engine.state.phase = GAME_PHASES.TURN_END;
        break;
      }

      case TILE_TYPES.GO_TO_JAIL: {
        if (MiscCardManager.tryInterceptGoToJail(engine, userId, tileId)) {
          break;
        }
        engine.logActivity(`${player.name} mendarat di Go To Jail dan masuk Penjara tanpa menerima $200.`);
        this.sendToJail(engine, userId, 'GO_TO_JAIL_TILE');
        engine.advanceToNextPlayer();
        break;
      }

      case TILE_TYPES.TAX: {
        const taxReason = `${tile.name} ($${tile.taxAmount})`;
        if (
          MiscCardManager.tryInterceptTaxOrRepairs(engine, userId, {
            kind: 'TAX',
            tileId: tile.id,
            amount: tile.taxAmount,
            reason: taxReason,
          })
        ) {
          break;
        }
        engine.chargePlayer({
          debtorId: userId,
          creditorId: 'BANK',
          amount: tile.taxAmount,
          reason: taxReason,
          returnPhase: GAME_PHASES.TURN_END,
        });
        break;
      }

      case TILE_TYPES.CHANCE:
      case TILE_TYPES.COMMUNITY_CHEST: {
        const deckKey = tile.type === TILE_TYPES.CHANCE ? 'chance' : 'communityChest';
        this.drawAndResolveCard(engine, userId, deckKey, diceTotal);
        break;
      }

      case TILE_TYPES.SITE:
      case TILE_TYPES.STATION:
      case TILE_TYPES.UTILITY: {
        const prop = engine.state.properties[tile.id];
        if (!prop || prop.ownerId == null) {
          engine.state.phase = GAME_PHASES.ACTION_REQUIRED;
          engine.state.pendingAction = {
            type: 'BUY_OR_AUCTION',
            tileId: tile.id,
            price: tile.price,
          };
          break;
        }

        if (prop.ownerId === userId || prop.isMortgaged) {
          engine.state.phase = GAME_PHASES.TURN_END;
          break;
        }

        if (prop.frozenByUserId != null) {
          engine.logActivity(
            `${tile.name} is frozen this round — ${player.name} pays $0 rent!`
          );
          engine.state.phase = GAME_PHASES.TURN_END;
          break;
        }

        const owner = engine.state.players[prop.ownerId];
        if (!owner || owner.bankrupt) {
          engine.state.phase = GAME_PHASES.TURN_END;
          break;
        }

        let effectiveDice = diceTotal;
        if (tile.type === TILE_TYPES.UTILITY && cardOverrides.rollFreshDiceForUtility) {
          const [u1, u2] = engine.rollTwoDice();
          effectiveDice = u1 + u2;
          engine.emit(SOCKET_EVENTS.TURN_DICE_ROLLED, {
            userId,
            dice: [u1, u2],
            total: effectiveDice,
            isDouble: u1 === u2,
            utilityRoll: true,
          });
        }

        const rentAmount = calculateRent(engine.state, tile.id, effectiveDice, cardOverrides);

        if (engine.state.settings.rentMode === RENT_MODES.MANUAL && rentAmount > 0) {
          if (player.activeEffects?.rentShield) {
            player.activeEffects.rentShield = false;
            const def = MISC_CARD_DEFS[MISC_CARD_TYPES.RENT_SHIELD];
            engine.logActivity(
              `${player.name}'s armed ${def.name} blocked $${rentAmount} rent on ${tile.name}!`
            );
            engine.emit(SOCKET_EVENTS.MISC_CARD_USED, {
              userId,
              playerName: player.name,
              cardType: MISC_CARD_TYPES.RENT_SHIELD,
              cardName: def.name,
              tileId: tile.id,
              savedAmount: rentAmount,
              autoTriggered: true,
            });
            engine.state.phase = GAME_PHASES.TURN_END;
            break;
          }
          engine.state.pendingRent = {
            debtorId: userId,
            creditorId: prop.ownerId,
            tileId: tile.id,
            amount: rentAmount,
            claimed: false,
          };
          engine.logActivity(
            `${player.name} mendarat di ${tile.name} milik ${owner.name}. Sewa $${rentAmount} menunggu penagihan.`
          );
          engine.emit(SOCKET_EVENTS.RENT_PENDING, engine.state.pendingRent);
          engine.state.phase = GAME_PHASES.TURN_END;
          break;
        }

        if (rentAmount > 0) {
          if (
            MiscCardManager.tryInterceptRent(engine, userId, {
              tileId: tile.id,
              ownerId: prop.ownerId,
              amount: rentAmount,
              diceTotal: effectiveDice,
              reason: `Sewa ${tile.name}`,
            })
          ) {
            break;
          }
          engine.chargePlayer({
            debtorId: userId,
            creditorId: prop.ownerId,
            amount: rentAmount,
            reason: `Sewa ${tile.name}`,
            tileId: tile.id,
            returnPhase: GAME_PHASES.TURN_END,
          });
          if (engine.state.phase !== GAME_PHASES.DEBT_RESOLUTION) {
            engine.emit(SOCKET_EVENTS.RENT_PAID, {
              debtorId: userId,
              creditorId: prop.ownerId,
              tileId: tile.id,
              amount: rentAmount,
            });
          }
        } else {
          engine.state.phase = GAME_PHASES.TURN_END;
        }
        break;
      }

      default:
        engine.state.phase = GAME_PHASES.TURN_END;
    }
  }

  static drawAndResolveCard(engine, userId, deckKey, diceTotal) {
    engine.state.lastRollContext = null;
    const deck = engine.state.decks[deckKey];
    if (!deck.length) {
      engine.state.phase = GAME_PHASES.TURN_END;
      return;
    }

    const forcedCardId = engine.consumeForcedCard?.(userId, deckKey);
    let cardId;
    if (forcedCardId != null) {
      const idx = deck.indexOf(forcedCardId);
      if (idx !== -1) {
        [cardId] = deck.splice(idx, 1);
      } else {
        cardId = forcedCardId;
      }
    } else {
      cardId = deck.shift();
    }

    const card = getDeckCardById(deckKey, cardId);

    if (card.effect !== CARD_EFFECTS.GET_OUT_OF_JAIL_FREE && !deck.includes(cardId)) {
      deck.push(cardId);
    }

    const player = engine.state.players[userId];
    engine.logActivity(`${player.name} menarik kartu ${deckKey === 'chance' ? 'Chance' : 'Community Chest'}: "${card.text}"`);
    engine.emit(SOCKET_EVENTS.CARD_DRAWN, { userId, deck: deckKey, card });

    switch (card.effect) {
      case CARD_EFFECTS.GAIN_MISC_CARD: {
        MiscCardManager.awardSpecificMiscCard(engine, userId, card.miscCardType, deckKey);
        engine.state.phase = GAME_PHASES.TURN_END;
        break;
      }

      case CARD_EFFECTS.GET_OUT_OF_JAIL_FREE: {
        player.getOutOfJailCardEntries.push({ deck: deckKey, cardId });
        player.getOutOfJailCards = player.getOutOfJailCardEntries.length;
        engine.state.phase = GAME_PHASES.TURN_END;
        break;
      }

      case CARD_EFFECTS.GO_TO_JAIL: {
        this.sendToJail(engine, userId, 'CARD');
        engine.advanceToNextPlayer();
        break;
      }

      case CARD_EFFECTS.MOVE_TO: {
        const oldPos = player.position;
        const target = card.targetTileId;
        let passedGo = false;
        let goSalary = 0;

        if (!card.backwards && card.passGo !== false && target <= oldPos) {
          // Moving clockwise and wrapping around (or landing directly on GO from another tile)
          passedGo = true;
          const goRes = this.awardGoSalary(engine, userId, 'card movement');
          goSalary = goRes.amount;
        }

        player.position = target;
        engine.emit(SOCKET_EVENTS.PLAYER_MOVED, {
          userId,
          from: oldPos,
          to: target,
          passedGo,
          goSalary,
          backwards: Boolean(card.backwards),
          reason: 'CARD',
        });
        this.resolveLanding(engine, userId, target, { diceTotal });
        break;
      }

      case CARD_EFFECTS.MOVE_TO_NEAREST: {
        const candidates = card.targetType === 'STATION' ? STATION_IDS : UTILITY_IDS;
        const oldPos = player.position;
        const nearest = findNearestTileClockwise(oldPos, candidates);
        let goSalary = 0;
        if (nearest.passedGo) {
          const goRes = this.awardGoSalary(engine, userId, 'card movement');
          goSalary = goRes.amount;
        }
        player.position = nearest.tileId;
        engine.emit(SOCKET_EVENTS.PLAYER_MOVED, {
          userId,
          from: oldPos,
          to: nearest.tileId,
          passedGo: nearest.passedGo,
          goSalary,
          reason: 'CARD',
        });
        this.resolveLanding(engine, userId, nearest.tileId, {
          diceTotal,
          cardOverrides: {
            stationMultiplier: card.rentMultiplier || 1,
            utilityMultiplier: card.utilityMultiplier || null,
            rollFreshDiceForUtility: Boolean(card.utilityMultiplier),
          },
        });
        break;
      }

      case CARD_EFFECTS.MOVE_RELATIVE: {
        const oldPos = player.position;
        const target = ((oldPos + card.delta) % 40 + 40) % 40;
        player.position = target;
        engine.emit(SOCKET_EVENTS.PLAYER_MOVED, {
          userId,
          from: oldPos,
          to: target,
          passedGo: false,
          backwards: (card.delta || 0) < 0,
          reason: 'CARD_RELATIVE',
        });
        this.resolveLanding(engine, userId, target, { diceTotal });
        break;
      }

      case CARD_EFFECTS.COLLECT: {
        player.cash += card.amount;
        engine.state.phase = GAME_PHASES.TURN_END;
        break;
      }

      case CARD_EFFECTS.PAY: {
        engine.chargePlayer({
          debtorId: userId,
          creditorId: 'BANK',
          amount: card.amount,
          reason: card.text,
          returnPhase: GAME_PHASES.TURN_END,
        });
        break;
      }

      case CARD_EFFECTS.COLLECT_FROM_EACH: {
        const opponents = engine.getActivePlayers().filter((p) => p.userId !== userId);
        const queuedDebts = [];
        for (const opp of opponents) {
          if (opp.cash >= card.amount) {
            opp.cash -= card.amount;
            player.cash += card.amount;
          } else {
            queuedDebts.push({
              debtorId: opp.userId,
              creditorId: userId,
              amount: card.amount,
              reason: card.text,
              returnPhase: GAME_PHASES.TURN_END,
            });
          }
        }
        if (queuedDebts.length > 0) {
          const first = queuedDebts.shift();
          engine.state.pendingDebtQueue.push(...queuedDebts);
          engine.enterDebtResolution(first);
        } else {
          engine.state.phase = GAME_PHASES.TURN_END;
        }
        break;
      }

      case CARD_EFFECTS.PAY_EACH: {
        const opponents = engine.getActivePlayers().filter((p) => p.userId !== userId);
        const total = opponents.length * card.amount;
        if (player.cash >= total) {
          for (const opp of opponents) {
            player.cash -= card.amount;
            opp.cash += card.amount;
          }
          engine.state.phase = GAME_PHASES.TURN_END;
        } else {
          const queuedDebts = opponents.map((opp) => ({
            debtorId: userId,
            creditorId: opp.userId,
            amount: card.amount,
            reason: card.text,
            returnPhase: GAME_PHASES.TURN_END,
          }));
          if (queuedDebts.length > 0) {
            const first = queuedDebts.shift();
            engine.state.pendingDebtQueue.push(...queuedDebts);
            engine.enterDebtResolution(first);
          } else {
            engine.state.phase = GAME_PHASES.TURN_END;
          }
        }
        break;
      }

      case CARD_EFFECTS.REPAIRS: {
        let totalCost = 0;
        for (const prop of Object.values(engine.state.properties)) {
          if (prop.ownerId !== userId) continue;
          if (prop.hasHotel) {
            totalCost += card.perHotel;
          } else if ((prop.houses || 0) > 0) {
            totalCost += prop.houses * card.perHouse;
          }
        }
        if (totalCost > 0) {
          const repairReason = `${card.text} (Total $${totalCost})`;
          if (
            MiscCardManager.tryInterceptTaxOrRepairs(engine, userId, {
              kind: 'REPAIRS',
              amount: totalCost,
              reason: repairReason,
            })
          ) {
            break;
          }
          engine.chargePlayer({
            debtorId: userId,
            creditorId: 'BANK',
            amount: totalCost,
            reason: repairReason,
            returnPhase: GAME_PHASES.TURN_END,
          });
        } else {
          engine.state.phase = GAME_PHASES.TURN_END;
        }
        break;
      }

      default:
        engine.state.phase = GAME_PHASES.TURN_END;
    }
  }
}
