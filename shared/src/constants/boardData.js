export const TILE_TYPES = {
  GO: 'GO',
  SITE: 'SITE',
  COMMUNITY_CHEST: 'COMMUNITY_CHEST',
  TAX: 'TAX',
  STATION: 'STATION',
  CHANCE: 'CHANCE',
  JAIL: 'JAIL',
  UTILITY: 'UTILITY',
  FREE_PARKING: 'FREE_PARKING',
  GO_TO_JAIL: 'GO_TO_JAIL',
};

export const BOARD_TILES = [
  { id: 0, name: 'GO', type: TILE_TYPES.GO, subtitle: 'Collect $200' },
  {
    id: 1,
    name: 'Mediterranean Avenue',
    type: TILE_TYPES.SITE,
    colourGroup: 'brown',
    price: 60,
    rent: [2, 10, 30, 90, 160, 250],
    houseCost: 50,
    mortgageValue: 30,
  },
  { id: 2, name: 'Community Chest', type: TILE_TYPES.COMMUNITY_CHEST },
  {
    id: 3,
    name: 'Baltic Avenue',
    type: TILE_TYPES.SITE,
    colourGroup: 'brown',
    price: 60,
    rent: [4, 20, 60, 180, 320, 450],
    houseCost: 50,
    mortgageValue: 30,
  },
  { id: 4, name: 'Income Tax', type: TILE_TYPES.TAX, taxAmount: 200 },
  {
    id: 5,
    name: 'Reading Railroad',
    type: TILE_TYPES.STATION,
    price: 200,
    rent: [25, 50, 100, 200],
    mortgageValue: 100,
  },
  {
    id: 6,
    name: 'Oriental Avenue',
    type: TILE_TYPES.SITE,
    colourGroup: 'light_blue',
    price: 100,
    rent: [6, 30, 90, 270, 400, 550],
    houseCost: 50,
    mortgageValue: 50,
  },
  { id: 7, name: 'Chance', type: TILE_TYPES.CHANCE },
  {
    id: 8,
    name: 'Vermont Avenue',
    type: TILE_TYPES.SITE,
    colourGroup: 'light_blue',
    price: 100,
    rent: [6, 30, 90, 270, 400, 550],
    houseCost: 50,
    mortgageValue: 50,
  },
  {
    id: 9,
    name: 'Connecticut Avenue',
    type: TILE_TYPES.SITE,
    colourGroup: 'light_blue',
    price: 120,
    rent: [8, 40, 100, 300, 450, 600],
    houseCost: 50,
    mortgageValue: 60,
  },
  { id: 10, name: 'Jail / Just Visiting', type: TILE_TYPES.JAIL },
  {
    id: 11,
    name: 'St. Charles Place',
    type: TILE_TYPES.SITE,
    colourGroup: 'pink',
    price: 140,
    rent: [10, 50, 150, 450, 625, 750],
    houseCost: 100,
    mortgageValue: 70,
  },
  {
    id: 12,
    name: 'Electric Company',
    type: TILE_TYPES.UTILITY,
    price: 150,
    mortgageValue: 75,
  },
  {
    id: 13,
    name: 'States Avenue',
    type: TILE_TYPES.SITE,
    colourGroup: 'pink',
    price: 140,
    rent: [10, 50, 150, 450, 625, 750],
    houseCost: 100,
    mortgageValue: 70,
  },
  {
    id: 14,
    name: 'Virginia Avenue',
    type: TILE_TYPES.SITE,
    colourGroup: 'pink',
    price: 160,
    rent: [12, 60, 180, 500, 700, 900],
    houseCost: 100,
    mortgageValue: 80,
  },
  {
    id: 15,
    name: 'Pennsylvania Railroad',
    type: TILE_TYPES.STATION,
    price: 200,
    rent: [25, 50, 100, 200],
    mortgageValue: 100,
  },
  {
    id: 16,
    name: 'St. James Place',
    type: TILE_TYPES.SITE,
    colourGroup: 'orange',
    price: 180,
    rent: [14, 70, 200, 550, 750, 950],
    houseCost: 100,
    mortgageValue: 90,
  },
  { id: 17, name: 'Community Chest', type: TILE_TYPES.COMMUNITY_CHEST },
  {
    id: 18,
    name: 'Tennessee Avenue',
    type: TILE_TYPES.SITE,
    colourGroup: 'orange',
    price: 180,
    rent: [14, 70, 200, 550, 750, 950],
    houseCost: 100,
    mortgageValue: 90,
  },
  {
    id: 19,
    name: 'New York Avenue',
    type: TILE_TYPES.SITE,
    colourGroup: 'orange',
    price: 200,
    rent: [16, 80, 220, 600, 800, 1000],
    houseCost: 100,
    mortgageValue: 100,
  },
  { id: 20, name: 'Free Parking', type: TILE_TYPES.FREE_PARKING },
  {
    id: 21,
    name: 'Kentucky Avenue',
    type: TILE_TYPES.SITE,
    colourGroup: 'red',
    price: 220,
    rent: [18, 90, 250, 700, 875, 1050],
    houseCost: 150,
    mortgageValue: 110,
  },
  { id: 22, name: 'Chance', type: TILE_TYPES.CHANCE },
  {
    id: 23,
    name: 'Indiana Avenue',
    type: TILE_TYPES.SITE,
    colourGroup: 'red',
    price: 220,
    rent: [18, 90, 250, 700, 875, 1050],
    houseCost: 150,
    mortgageValue: 110,
  },
  {
    id: 24,
    name: 'Illinois Avenue',
    type: TILE_TYPES.SITE,
    colourGroup: 'red',
    price: 240,
    rent: [20, 100, 300, 750, 925, 1100],
    houseCost: 150,
    mortgageValue: 120,
  },
  {
    id: 25,
    name: 'B. & O. Railroad',
    type: TILE_TYPES.STATION,
    price: 200,
    rent: [25, 50, 100, 200],
    mortgageValue: 100,
  },
  {
    id: 26,
    name: 'Atlantic Avenue',
    type: TILE_TYPES.SITE,
    colourGroup: 'yellow',
    price: 260,
    rent: [22, 110, 330, 800, 975, 1150],
    houseCost: 150,
    mortgageValue: 130,
  },
  {
    id: 27,
    name: 'Ventnor Avenue',
    type: TILE_TYPES.SITE,
    colourGroup: 'yellow',
    price: 260,
    rent: [22, 110, 330, 800, 975, 1150],
    houseCost: 150,
    mortgageValue: 130,
  },
  {
    id: 28,
    name: 'Water Works',
    type: TILE_TYPES.UTILITY,
    price: 150,
    mortgageValue: 75,
  },
  {
    id: 29,
    name: 'Marvin Gardens',
    type: TILE_TYPES.SITE,
    colourGroup: 'yellow',
    price: 280,
    rent: [24, 120, 360, 850, 1025, 1200],
    houseCost: 150,
    mortgageValue: 140,
  },
  { id: 30, name: 'Go To Jail', type: TILE_TYPES.GO_TO_JAIL },
  {
    id: 31,
    name: 'Pacific Avenue',
    type: TILE_TYPES.SITE,
    colourGroup: 'green',
    price: 300,
    rent: [26, 130, 390, 900, 1100, 1275],
    houseCost: 200,
    mortgageValue: 150,
  },
  {
    id: 32,
    name: 'North Carolina Avenue',
    type: TILE_TYPES.SITE,
    colourGroup: 'green',
    price: 300,
    rent: [26, 130, 390, 900, 1100, 1275],
    houseCost: 200,
    mortgageValue: 150,
  },
  { id: 33, name: 'Community Chest', type: TILE_TYPES.COMMUNITY_CHEST },
  {
    id: 34,
    name: 'Pennsylvania Avenue',
    type: TILE_TYPES.SITE,
    colourGroup: 'green',
    price: 320,
    rent: [28, 150, 450, 1000, 1200, 1400],
    houseCost: 200,
    mortgageValue: 160,
  },
  {
    id: 35,
    name: 'Short Line',
    type: TILE_TYPES.STATION,
    price: 200,
    rent: [25, 50, 100, 200],
    mortgageValue: 100,
  },
  { id: 36, name: 'Chance', type: TILE_TYPES.CHANCE },
  {
    id: 37,
    name: 'Park Place',
    type: TILE_TYPES.SITE,
    colourGroup: 'dark_blue',
    price: 350,
    rent: [35, 175, 500, 1100, 1300, 1500],
    houseCost: 200,
    mortgageValue: 175,
  },
  { id: 38, name: 'Luxury Tax', type: TILE_TYPES.TAX, taxAmount: 100 },
  {
    id: 39,
    name: 'Boardwalk',
    type: TILE_TYPES.SITE,
    colourGroup: 'dark_blue',
    price: 400,
    rent: [50, 200, 600, 1400, 1700, 2000],
    houseCost: 200,
    mortgageValue: 200,
  },
];

export const OWNABLE_TYPES = new Set([
  TILE_TYPES.SITE,
  TILE_TYPES.STATION,
  TILE_TYPES.UTILITY,
]);

export const TITLE_DEED_IDS = BOARD_TILES
  .filter((t) => OWNABLE_TYPES.has(t.type))
  .map((t) => t.id);

export const STATION_IDS = BOARD_TILES
  .filter((t) => t.type === TILE_TYPES.STATION)
  .map((t) => t.id);

export const UTILITY_IDS = BOARD_TILES
  .filter((t) => t.type === TILE_TYPES.UTILITY)
  .map((t) => t.id);

const GROUP_MAP = new Map();
for (const tile of BOARD_TILES) {
  if (tile.colourGroup) {
    if (!GROUP_MAP.has(tile.colourGroup)) GROUP_MAP.set(tile.colourGroup, []);
    GROUP_MAP.get(tile.colourGroup).push(tile.id);
  }
}

export function getTileById(id) {
  return BOARD_TILES[((id % 40) + 40) % 40];
}

export function getGroupTileIds(colourGroup) {
  return GROUP_MAP.get(colourGroup) || [];
}

export function isOwnableTile(tile) {
  return Boolean(tile && OWNABLE_TYPES.has(tile.type));
}

// 12x12 world board coordinate mapping (corner size = 1.6, 9 edge slots = 8.8 => edge width = 8.8/9)
export const BOARD_SIZE = 12;
export const CORNER_SIZE = 1.6;
export const EDGE_WIDTH = (BOARD_SIZE - CORNER_SIZE * 2) / 9;

export function getTileWorldRect(tileId) {
  const half = BOARD_SIZE / 2;
  const cHalf = CORNER_SIZE / 2;
  const edgeSpan = BOARD_SIZE - CORNER_SIZE * 2;
  const id = ((tileId % 40) + 40) % 40;

  if (id === 0) {
    return { x: half - cHalf, z: half - cHalf, width: CORNER_SIZE, depth: CORNER_SIZE, side: 0, rotY: 0 };
  }
  if (id === 10) {
    return { x: -half + cHalf, z: half - cHalf, width: CORNER_SIZE, depth: CORNER_SIZE, side: 1, rotY: -Math.PI / 2 };
  }
  if (id === 20) {
    return { x: -half + cHalf, z: -half + cHalf, width: CORNER_SIZE, depth: CORNER_SIZE, side: 2, rotY: Math.PI };
  }
  if (id === 30) {
    return { x: half - cHalf, z: -half + cHalf, width: CORNER_SIZE, depth: CORNER_SIZE, side: 3, rotY: Math.PI / 2 };
  }

  if (id > 0 && id < 10) {
    const idx = id - 1;
    const x = half - CORNER_SIZE - EDGE_WIDTH * (idx + 0.5);
    const z = half - cHalf;
    return { x, z, width: EDGE_WIDTH, depth: CORNER_SIZE, side: 0, rotY: 0 };
  }
  if (id > 10 && id < 20) {
    const idx = id - 11;
    const x = -half + cHalf;
    const z = half - CORNER_SIZE - EDGE_WIDTH * (idx + 0.5);
    return { x, z, width: EDGE_WIDTH, depth: CORNER_SIZE, side: 1, rotY: -Math.PI / 2 };
  }
  if (id > 20 && id < 30) {
    const idx = id - 21;
    const x = -half + CORNER_SIZE + EDGE_WIDTH * (idx + 0.5);
    const z = -half + cHalf;
    return { x, z, width: EDGE_WIDTH, depth: CORNER_SIZE, side: 2, rotY: Math.PI };
  }
  // 31..39
  const idx = id - 31;
  const x = half - cHalf;
  const z = -half + CORNER_SIZE + EDGE_WIDTH * (idx + 0.5);
  return { x, z, width: EDGE_WIDTH, depth: CORNER_SIZE, side: 3, rotY: Math.PI / 2 };
}
