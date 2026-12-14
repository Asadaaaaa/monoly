export const CURRENCY = '$';
export const STARTING_CASH = 1500;
export const GO_SALARY = 200;
export const TOTAL_HOUSES = 32;
export const TOTAL_HOTELS = 12;
export const JAIL_FINE = 50;
export const MAX_JAIL_TURNS = 3;
export const MORTGAGE_INTEREST_RATE = 0.10;
export const MAX_PLAYERS = 6;
export const MIN_PLAYERS = 2;
export const TIME_EXTEND_SECONDS = 30;
export const TIME_EXTEND_BASE_COST = 20;
export const TIME_EXTEND_MAX_PER_TURN = 3;
export const MISC_HAND_LIMIT = 3;
export const MISC_FULL_HAND_CASH_BONUS = 50;

export const GAME_MODES = {
  STANDARD: 'STANDARD',
  SHORT: 'SHORT',
  TIME_LIMIT: 'TIME_LIMIT',
};

export const ROOM_STATUS = {
  WAITING: 'WAITING',
  PLAYING: 'PLAYING',
  PAUSED: 'PAUSED',
  FINISHED: 'FINISHED',
};

export const GAME_PHASES = {
  WAITING_ROLL: 'WAITING_ROLL',
  MOVING: 'MOVING',
  ACTION_REQUIRED: 'ACTION_REQUIRED',
  AUCTION: 'AUCTION',
  DEBT_RESOLUTION: 'DEBT_RESOLUTION',
  TURN_END: 'TURN_END',
  GAME_OVER: 'GAME_OVER',
};

export const RENT_MODES = {
  AUTO: 'AUTO',
  MANUAL: 'MANUAL',
};

export const DEFAULT_ROOM_SETTINGS = {
  mode: GAME_MODES.STANDARD,
  turnTimerSeconds: 90,
  rentMode: RENT_MODES.AUTO,
  timeLimitMinutes: 30,
  isPublic: false,
  tacticalMiscCards: true,
};

export const COLOUR_GROUPS = {
  brown: { label: 'Brown', hex: '#8B4513', textHex: '#FFFFFF' },
  light_blue: { label: 'Light Blue', hex: '#38BDF8', textHex: '#090D16' },
  pink: { label: 'Pink', hex: '#EC4899', textHex: '#FFFFFF' },
  orange: { label: 'Orange', hex: '#F97316', textHex: '#FFFFFF' },
  red: { label: 'Red', hex: '#EF4444', textHex: '#FFFFFF' },
  yellow: { label: 'Yellow', hex: '#EAB308', textHex: '#090D16' },
  green: { label: 'Green', hex: '#16A34A', textHex: '#FFFFFF' },
  dark_blue: { label: 'Dark Blue', hex: '#1D4ED8', textHex: '#FFFFFF' },
};

export const PLAYER_COLOURS = [
  '#2563EB', // Royal Blue
  '#EA580C', // Orange
  '#16A34A', // Green
  '#DB2777', // Rose
  '#CA8A04', // Gold
  '#7C3AED', // Violet
];

export const ACHIEVEMENTS = {
  FIRST_VICTORY: {
    code: 'FIRST_VICTORY',
    name: 'Taipan Pemula',
    description: 'Menangkan 1 pertandingan Monoly.',
    unlocksCode: 'tycoon',
  },
  LUCKY_ESCAPE: {
    code: 'LUCKY_ESCAPE',
    name: 'Lucky Escape',
    description: 'Keluar dari Penjara menggunakan lemparan angka kembar (Double).',
    unlocksCode: 'astronaut',
  },
  RUTHLESS: {
    code: 'RUTHLESS',
    name: 'Ruthless',
    description: 'Buat minimal 1 lawan bangkrut dalam pertandingan.',
    unlocksCode: 'neon_wolf',
  },
  REAL_ESTATE_MOGUL: {
    code: 'REAL_ESTATE_MOGUL',
    name: 'Real Estate Mogul',
    description: 'Bangun minimal 3 Hotel dalam satu pertandingan.',
    unlocksCode: 'emerald_baron',
  },
  AUCTION_SHARK: {
    code: 'AUCTION_SHARK',
    name: 'Auction Shark',
    description: 'Menangkan minimal 2 lelang dalam satu pertandingan.',
    unlocksCode: 'gold_crown',
  },
};

export const DEFAULT_COSMETICS = [
  // 2D Avatars (all free & unlocked)
  {
    type: 'AVATAR_2D',
    code: 'classic_banker',
    name: 'Classic Banker',
    price_coins: 0,
    unlock_rule: null,
    asset_url: '/avatars/classic_banker.svg',
  },
  {
    type: 'AVATAR_2D',
    code: 'tycoon',
    name: 'Tycoon',
    price_coins: 0,
    unlock_rule: null,
    asset_url: '/avatars/tycoon.svg',
  },
  {
    type: 'AVATAR_2D',
    code: 'cyber_banker',
    name: 'Cyber Banker',
    price_coins: 0,
    unlock_rule: null,
    asset_url: '/avatars/cyber_banker.svg',
  },
  {
    type: 'AVATAR_2D',
    code: 'astronaut',
    name: 'Astronaut',
    price_coins: 0,
    unlock_rule: null,
    asset_url: '/avatars/astronaut.svg',
  },
  {
    type: 'AVATAR_2D',
    code: 'neon_wolf',
    name: 'Wolf Baron',
    price_coins: 0,
    unlock_rule: null,
    asset_url: '/avatars/neon_wolf.svg',
  },
  {
    type: 'AVATAR_2D',
    code: 'emerald_baron',
    name: 'Grand Baron',
    price_coins: 0,
    unlock_rule: null,
    asset_url: '/avatars/emerald_baron.svg',
  },
  // 3D Tokens (all 9 unlocked & free)
  {
    type: 'TOKEN_3D',
    code: 'top_hat',
    name: 'Top Hat',
    price_coins: 0,
    unlock_rule: null,
    asset_url: '/models/top_hat.glb',
  },
  {
    type: 'TOKEN_3D',
    code: 'car',
    name: 'Racing Car',
    price_coins: 0,
    unlock_rule: null,
    asset_url: '/models/car.glb',
  },
  {
    type: 'TOKEN_3D',
    code: 'battleship',
    name: 'Battleship',
    price_coins: 0,
    unlock_rule: null,
    asset_url: '/models/battleship.glb',
  },
  {
    type: 'TOKEN_3D',
    code: 'scottish_terrier',
    name: 'Scottish Terrier',
    price_coins: 0,
    unlock_rule: null,
    asset_url: '/models/scottish_terrier.glb',
  },
  {
    type: 'TOKEN_3D',
    code: 'boot',
    name: 'Old Boot',
    price_coins: 0,
    unlock_rule: null,
    asset_url: '/models/boot.glb',
  },
  {
    type: 'TOKEN_3D',
    code: 'thimble',
    name: 'Thimble',
    price_coins: 0,
    unlock_rule: null,
    asset_url: '/models/thimble.glb',
  },
  {
    type: 'TOKEN_3D',
    code: 'gold_crown',
    name: 'Crown',
    price_coins: 0,
    unlock_rule: null,
    asset_url: '/models/gold_crown.glb',
  },
  {
    type: 'TOKEN_3D',
    code: 'neon_rocket',
    name: 'Rocket',
    price_coins: 0,
    unlock_rule: null,
    asset_url: '/models/neon_rocket.glb',
  },
  {
    type: 'TOKEN_3D',
    code: 'crystal_gem',
    name: 'Diamond',
    price_coins: 0,
    unlock_rule: null,
    asset_url: '/models/crystal_gem.glb',
  },
];
