export const CARD_EFFECTS = {
  MOVE_TO: 'MOVE_TO',
  MOVE_TO_NEAREST: 'MOVE_TO_NEAREST',
  MOVE_RELATIVE: 'MOVE_RELATIVE',
  GO_TO_JAIL: 'GO_TO_JAIL',
  GET_OUT_OF_JAIL_FREE: 'GET_OUT_OF_JAIL_FREE',
  COLLECT: 'COLLECT',
  PAY: 'PAY',
  COLLECT_FROM_EACH: 'COLLECT_FROM_EACH',
  PAY_EACH: 'PAY_EACH',
  REPAIRS: 'REPAIRS',
  GAIN_MISC_CARD: 'GAIN_MISC_CARD',
};

export const MISC_CARD_CATEGORIES = {
  DEFENSIVE: 'DEFENSIVE',
  TACTICAL: 'TACTICAL',
  ECONOMIC: 'ECONOMIC',
  AGGRESSIVE: 'AGGRESSIVE',
};

export const MISC_CARD_TYPES = {
  GET_OUT_OF_JAIL_FREE: 'GET_OUT_OF_JAIL_FREE',
  RENT_SHIELD: 'RENT_SHIELD',
  TAX_EXEMPTION: 'TAX_EXEMPTION',
  DICE_REROLL: 'DICE_REROLL',
  TELEPORT_PASS: 'TELEPORT_PASS',
  REVERSE_STEP: 'REVERSE_STEP',
  FREE_HOUSE: 'FREE_HOUSE',
  DOUBLE_GO: 'DOUBLE_GO',
  INTEREST_FREE_UNMORTGAGE: 'INTEREST_FREE_UNMORTGAGE',
  RENT_SURGE: 'RENT_SURGE',
  PROPERTY_FREEZE: 'PROPERTY_FREEZE',
  HOSTILE_OFFER: 'HOSTILE_OFFER',
};

export const TACTICAL_MISC_CARD_TYPES = [
  MISC_CARD_TYPES.RENT_SHIELD,
  MISC_CARD_TYPES.TAX_EXEMPTION,
  MISC_CARD_TYPES.DICE_REROLL,
  MISC_CARD_TYPES.TELEPORT_PASS,
  MISC_CARD_TYPES.REVERSE_STEP,
  MISC_CARD_TYPES.FREE_HOUSE,
  MISC_CARD_TYPES.DOUBLE_GO,
  MISC_CARD_TYPES.INTEREST_FREE_UNMORTGAGE,
  MISC_CARD_TYPES.RENT_SURGE,
  MISC_CARD_TYPES.PROPERTY_FREEZE,
  MISC_CARD_TYPES.HOSTILE_OFFER,
];

export const MISC_CARD_DEFS = {
  [MISC_CARD_TYPES.GET_OUT_OF_JAIL_FREE]: {
    type: MISC_CARD_TYPES.GET_OUT_OF_JAIL_FREE,
    name: 'Get Out of Jail Free',
    shortName: 'Jail Free',
    category: MISC_CARD_CATEGORIES.DEFENSIVE,
    description: 'Leave Jail immediately without paying the bail fine, or trade it.',
    shortDesc: 'Leave Jail free or trade',
    iconKey: 'KeyRound',
    tradeValue: 50,
    needsTarget: null,
  },
  [MISC_CARD_TYPES.RENT_SHIELD]: {
    type: MISC_CARD_TYPES.RENT_SHIELD,
    name: 'Rent Shield',
    shortName: 'Rent Shield',
    category: MISC_CARD_CATEGORIES.DEFENSIVE,
    description: 'Block 1 opponent rent payment ($0). Pre-arm or use on landing.',
    shortDesc: 'Block 1 rent ($0)',
    iconKey: 'Shield',
    tradeValue: 120,
    needsTarget: null,
  },
  [MISC_CARD_TYPES.TAX_EXEMPTION]: {
    type: MISC_CARD_TYPES.TAX_EXEMPTION,
    name: 'Tax Exemption',
    shortName: 'Tax Exempt',
    category: MISC_CARD_CATEGORIES.DEFENSIVE,
    description: 'Cancel 1 Tax or Street Repairs fee ($0). Pre-arm or use on landing.',
    shortDesc: 'Cancel 1 tax/repairs',
    iconKey: 'Receipt',
    tradeValue: 90,
    needsTarget: null,
  },
  [MISC_CARD_TYPES.DICE_REROLL]: {
    type: MISC_CARD_TYPES.DICE_REROLL,
    name: 'Dice Reroll',
    shortName: 'Reroll',
    category: MISC_CARD_CATEGORIES.TACTICAL,
    description: 'Re-roll your dice once right after rolling to escape danger.',
    shortDesc: 'Reroll dice after move',
    iconKey: 'RotateCcw',
    tradeValue: 85,
    needsTarget: null,
  },
  [MISC_CARD_TYPES.TELEPORT_PASS]: {
    type: MISC_CARD_TYPES.TELEPORT_PASS,
    name: 'Teleport Pass',
    shortName: 'Teleport',
    category: MISC_CARD_CATEGORIES.TACTICAL,
    description: 'Jump directly to any tile on the board (collect GO if landing on GO).',
    shortDesc: 'Jump to any board tile',
    iconKey: 'Compass',
    tradeValue: 110,
    needsTarget: 'BOARD_TILE',
  },
  [MISC_CARD_TYPES.REVERSE_STEP]: {
    type: MISC_CARD_TYPES.REVERSE_STEP,
    name: 'Reverse Step',
    shortName: 'Reverse',
    category: MISC_CARD_CATEGORIES.TACTICAL,
    description: 'Move backwards 1-3 spaces right after rolling.',
    shortDesc: 'Move back 1-3 spaces',
    iconKey: 'Undo2',
    tradeValue: 80,
    needsTarget: 'REVERSE_STEPS',
  },
  [MISC_CARD_TYPES.FREE_HOUSE]: {
    type: MISC_CARD_TYPES.FREE_HOUSE,
    name: 'Free House',
    shortName: 'Free House',
    category: MISC_CARD_CATEGORIES.ECONOMIC,
    description: 'Build 1 House or Hotel for $0 on a complete colour set.',
    shortDesc: 'Build 1 house/hotel $0',
    iconKey: 'Home',
    tradeValue: 130,
    needsTarget: 'OWN_BUILD_SITE',
  },
  [MISC_CARD_TYPES.DOUBLE_GO]: {
    type: MISC_CARD_TYPES.DOUBLE_GO,
    name: 'Double GO',
    shortName: '2× GO',
    category: MISC_CARD_CATEGORIES.ECONOMIC,
    description: 'Collect $400 instead of $200 next time you pass or land on GO.',
    shortDesc: 'Next GO salary is $400',
    iconKey: 'Banknote',
    tradeValue: 100,
    needsTarget: null,
  },
  [MISC_CARD_TYPES.INTEREST_FREE_UNMORTGAGE]: {
    type: MISC_CARD_TYPES.INTEREST_FREE_UNMORTGAGE,
    name: '0% Unmortgage',
    shortName: '0% Unmtg',
    category: MISC_CARD_CATEGORIES.ECONOMIC,
    description: 'Redeem 1 mortgaged property without paying the 10% bank interest.',
    shortDesc: 'Unmortgage without 10%',
    iconKey: 'Percent',
    tradeValue: 65,
    needsTarget: 'OWN_MORTGAGED_PROP',
  },
  [MISC_CARD_TYPES.RENT_SURGE]: {
    type: MISC_CARD_TYPES.RENT_SURGE,
    name: 'Rent Surge 2×',
    shortName: 'Surge 2×',
    category: MISC_CARD_CATEGORIES.AGGRESSIVE,
    description: 'Double rent on 1 of your properties for 1 full round.',
    shortDesc: '2× rent on 1 property',
    iconKey: 'Flame',
    tradeValue: 110,
    needsTarget: 'OWN_UNMORTGAGED_PROP',
  },
  [MISC_CARD_TYPES.PROPERTY_FREEZE]: {
    type: MISC_CARD_TYPES.PROPERTY_FREEZE,
    name: 'Property Freeze',
    shortName: 'Freeze',
    category: MISC_CARD_CATEGORIES.AGGRESSIVE,
    description: 'Lock 1 rival property for 1 full round ($0 rent & no building).',
    shortDesc: 'Lock rival deed 1 round',
    iconKey: 'Snowflake',
    tradeValue: 105,
    needsTarget: 'OPPONENT_UNMORTGAGED_PROP',
  },
  [MISC_CARD_TYPES.HOSTILE_OFFER]: {
    type: MISC_CARD_TYPES.HOSTILE_OFFER,
    name: 'Hostile Offer',
    shortName: 'Hostile',
    category: MISC_CARD_CATEGORIES.AGGRESSIVE,
    description: 'Force 1 unimproved rival property into auction, or buy from Bank at 25% off.',
    shortDesc: 'Force auction / 25% off',
    iconKey: 'Gavel',
    tradeValue: 125,
    needsTarget: 'HOSTILE_TARGET',
  },
};

export const CHANCE_CARDS = [
  { id: 0, deck: 'chance', text: 'Advance to GO (Collect $200).', effect: CARD_EFFECTS.MOVE_TO, targetTileId: 0, passGo: true },
  { id: 1, deck: 'chance', text: 'Advance to Illinois Avenue. If you pass GO, collect $200.', effect: CARD_EFFECTS.MOVE_TO, targetTileId: 24, passGo: true },
  { id: 2, deck: 'chance', text: 'Advance to St. Charles Place. If you pass GO, collect $200.', effect: CARD_EFFECTS.MOVE_TO, targetTileId: 11, passGo: true },
  { id: 3, deck: 'chance', text: 'Advance to Boardwalk.', effect: CARD_EFFECTS.MOVE_TO, targetTileId: 39, passGo: true },
  { id: 4, deck: 'chance', text: 'Take a trip to Pennsylvania Railroad. If you pass GO, collect $200.', effect: CARD_EFFECTS.MOVE_TO, targetTileId: 15, passGo: true },
  { id: 5, deck: 'chance', text: 'Advance to the nearest Railroad. If unowned you may buy it; if owned, pay owner twice the rental.', effect: CARD_EFFECTS.MOVE_TO_NEAREST, targetType: 'STATION', rentMultiplier: 2 },
  { id: 6, deck: 'chance', text: 'Advance to the nearest Railroad. If unowned you may buy it; if owned, pay owner twice the rental.', effect: CARD_EFFECTS.MOVE_TO_NEAREST, targetType: 'STATION', rentMultiplier: 2 },
  { id: 7, deck: 'chance', text: 'Advance to the nearest Utility. If unowned you may buy it; if owned, throw dice and pay owner 10 times the amount thrown.', effect: CARD_EFFECTS.MOVE_TO_NEAREST, targetType: 'UTILITY', utilityMultiplier: 10 },
  { id: 8, deck: 'chance', text: 'Bank pays you dividend of $50.', effect: CARD_EFFECTS.COLLECT, amount: 50 },
  { id: 9, deck: 'chance', text: 'Get Out of Jail Free. This card may be kept until needed or sold.', effect: CARD_EFFECTS.GET_OUT_OF_JAIL_FREE },
  { id: 10, deck: 'chance', text: 'Go back 3 spaces.', effect: CARD_EFFECTS.MOVE_RELATIVE, delta: -3 },
  { id: 11, deck: 'chance', text: 'Go directly to Jail. Do not pass GO, do not collect $200.', effect: CARD_EFFECTS.GO_TO_JAIL },
  { id: 12, deck: 'chance', text: 'Make general repairs on all your property: For each house pay $25, for each hotel pay $100.', effect: CARD_EFFECTS.REPAIRS, perHouse: 25, perHotel: 100 },
  { id: 13, deck: 'chance', text: 'Speeding fine $15.', effect: CARD_EFFECTS.PAY, amount: 15 },
  { id: 14, deck: 'chance', text: 'You have been elected Chairman of the Board. Pay each player $50.', effect: CARD_EFFECTS.PAY_EACH, amount: 50 },
  { id: 15, deck: 'chance', text: 'Your building loan matures. Collect $150.', effect: CARD_EFFECTS.COLLECT, amount: 150 },
];

export const COMMUNITY_CHEST_CARDS = [
  { id: 0, deck: 'communityChest', text: 'Advance to GO (Collect $200).', effect: CARD_EFFECTS.MOVE_TO, targetTileId: 0, passGo: true },
  { id: 1, deck: 'communityChest', text: 'Go back to Mediterranean Avenue.', effect: CARD_EFFECTS.MOVE_TO, targetTileId: 1, passGo: false, backwards: true },
  { id: 2, deck: 'communityChest', text: 'Go directly to Jail. Do not pass GO, do not collect $200.', effect: CARD_EFFECTS.GO_TO_JAIL },
  { id: 3, deck: 'communityChest', text: 'Get Out of Jail Free. This card may be kept until needed or sold.', effect: CARD_EFFECTS.GET_OUT_OF_JAIL_FREE },
  { id: 4, deck: 'communityChest', text: 'Bank error in your favor. Collect $200.', effect: CARD_EFFECTS.COLLECT, amount: 200 },
  { id: 5, deck: 'communityChest', text: "Doctor's fee. Pay $50.", effect: CARD_EFFECTS.PAY, amount: 50 },
  { id: 6, deck: 'communityChest', text: 'From sale of stock you get $50.', effect: CARD_EFFECTS.COLLECT, amount: 50 },
  { id: 7, deck: 'communityChest', text: 'Holiday fund matures. Receive $100.', effect: CARD_EFFECTS.COLLECT, amount: 100 },
  { id: 8, deck: 'communityChest', text: 'Income tax refund. Collect $20.', effect: CARD_EFFECTS.COLLECT, amount: 20 },
  { id: 9, deck: 'communityChest', text: 'It is your birthday. Collect $10 from every player.', effect: CARD_EFFECTS.COLLECT_FROM_EACH, amount: 10 },
  { id: 10, deck: 'communityChest', text: 'Life insurance matures. Collect $100.', effect: CARD_EFFECTS.COLLECT, amount: 100 },
  { id: 11, deck: 'communityChest', text: 'Pay hospital fees of $100.', effect: CARD_EFFECTS.PAY, amount: 100 },
  { id: 12, deck: 'communityChest', text: 'Pay school fees of $50.', effect: CARD_EFFECTS.PAY, amount: 50 },
  { id: 13, deck: 'communityChest', text: 'Receive $25 consultancy fee.', effect: CARD_EFFECTS.COLLECT, amount: 25 },
  { id: 14, deck: 'communityChest', text: 'You are assessed for street repairs: $40 per house, $115 per hotel.', effect: CARD_EFFECTS.REPAIRS, perHouse: 40, perHotel: 115 },
  { id: 15, deck: 'communityChest', text: 'You have won second prize in a beauty contest. Collect $10.', effect: CARD_EFFECTS.COLLECT, amount: 10 },
];

export const TACTICAL_CHANCE_CARDS = [
  { id: 16, deck: 'chance', text: 'Keep Dice Reroll card: Re-roll your dice once right after rolling.', effect: CARD_EFFECTS.GAIN_MISC_CARD, miscCardType: MISC_CARD_TYPES.DICE_REROLL },
  { id: 17, deck: 'chance', text: 'Keep Teleport Pass card: Jump directly to any tile on the board.', effect: CARD_EFFECTS.GAIN_MISC_CARD, miscCardType: MISC_CARD_TYPES.TELEPORT_PASS },
  { id: 18, deck: 'chance', text: 'Keep Reverse Step card: Move backwards 1-3 spaces after rolling.', effect: CARD_EFFECTS.GAIN_MISC_CARD, miscCardType: MISC_CARD_TYPES.REVERSE_STEP },
  { id: 19, deck: 'chance', text: 'Keep Rent Surge 2× card: Double rent on 1 property for 1 full round.', effect: CARD_EFFECTS.GAIN_MISC_CARD, miscCardType: MISC_CARD_TYPES.RENT_SURGE },
  { id: 20, deck: 'chance', text: 'Keep Property Freeze card: Freeze 1 rival property for 1 full round ($0 rent).', effect: CARD_EFFECTS.GAIN_MISC_CARD, miscCardType: MISC_CARD_TYPES.PROPERTY_FREEZE },
  { id: 21, deck: 'chance', text: 'Keep Hostile Offer card: Force 1 empty rival property into auction or buy Bank deed 25% off.', effect: CARD_EFFECTS.GAIN_MISC_CARD, miscCardType: MISC_CARD_TYPES.HOSTILE_OFFER },
];

export const TACTICAL_CHEST_CARDS = [
  { id: 16, deck: 'communityChest', text: 'Keep Rent Shield card: Block 1 opponent rent payment ($0).', effect: CARD_EFFECTS.GAIN_MISC_CARD, miscCardType: MISC_CARD_TYPES.RENT_SHIELD },
  { id: 17, deck: 'communityChest', text: 'Keep Tax Exemption card: Cancel 1 Tax or Street Repairs fee ($0).', effect: CARD_EFFECTS.GAIN_MISC_CARD, miscCardType: MISC_CARD_TYPES.TAX_EXEMPTION },
  { id: 18, deck: 'communityChest', text: 'Keep Free House card: Build 1 House or Hotel for $0.', effect: CARD_EFFECTS.GAIN_MISC_CARD, miscCardType: MISC_CARD_TYPES.FREE_HOUSE },
  { id: 19, deck: 'communityChest', text: 'Keep Double GO card: Collect $400 next time you pass or land on GO.', effect: CARD_EFFECTS.GAIN_MISC_CARD, miscCardType: MISC_CARD_TYPES.DOUBLE_GO },
  { id: 20, deck: 'communityChest', text: 'Keep 0% Unmortgage card: Redeem 1 mortgaged property with no 10% interest.', effect: CARD_EFFECTS.GAIN_MISC_CARD, miscCardType: MISC_CARD_TYPES.INTEREST_FREE_UNMORTGAGE },
];

export function getDeckCards(deckKey, tacticalEnabled = true) {
  if (deckKey === 'chance') {
    return tacticalEnabled ? [...CHANCE_CARDS, ...TACTICAL_CHANCE_CARDS] : [...CHANCE_CARDS];
  }
  return tacticalEnabled ? [...COMMUNITY_CHEST_CARDS, ...TACTICAL_CHEST_CARDS] : [...COMMUNITY_CHEST_CARDS];
}

export function getDeckCardById(deckKey, cardId) {
  const cards = getDeckCards(deckKey, true);
  return cards.find((c) => c.id === cardId) || cards[0];
}
