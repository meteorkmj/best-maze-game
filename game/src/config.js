// Lantern Atlas — level table and shared layout constants.
// Five hand-tuned expeditions: each maze grows, the oil budget tightens
// relative to its size, and more shades patrol the corridors.

export const VIEW = { width: 1280, height: 800 };
export const BOARD = { x: 34, y: 112, width: 862, height: 618 };
export const PANEL = { x: 918, y: 112, width: 328, height: 618 };
export const HEADER = { x: 34, y: 24, width: 1212, height: 72 };

export const LEVELS = [
  {
    name: 'Ember Hedge', cols: 17, rows: 12, shards: 3, flasks: 2, shades: 1,
    oil: 105, loops: 5, shadeSpeed: 1.55,
    sky: '#0b2233', floor: '#17404a', floorAlt: '#1b4850', wall: '#2e7d6b',
    wallTop: '#57b894', fog: '#0d2b3a', accent: '#ffb454',
  },
  {
    name: 'Salt Library', cols: 19, rows: 13, shards: 3, flasks: 2, shades: 2,
    oil: 115, loops: 7, shadeSpeed: 1.75,
    sky: '#14213d', floor: '#24365e', floorAlt: '#293f6b', wall: '#4a6fa5',
    wallTop: '#7fa6d9', fog: '#16263f', accent: '#ffd166',
  },
  {
    name: 'Violet Undercroft', cols: 21, rows: 14, shards: 4, flasks: 3, shades: 2,
    oil: 130, loops: 9, shadeSpeed: 1.95,
    sky: '#211631', floor: '#38254f', floorAlt: '#402b59', wall: '#6d4c9f',
    wallTop: '#a37fd6', fog: '#251a38', accent: '#ffb454',
  },
  {
    name: 'Rust Observatory', cols: 23, rows: 15, shards: 4, flasks: 3, shades: 3,
    oil: 145, loops: 11, shadeSpeed: 2.1,
    sky: '#2b1a14', floor: '#4a2c20', floorAlt: '#543325', wall: '#96543a',
    wallTop: '#d08a5f', fog: '#301e17', accent: '#ffd166',
  },
  {
    name: 'The Cartographer’s Vault', cols: 25, rows: 16, shards: 5, flasks: 4, shades: 3,
    oil: 165, loops: 14, shadeSpeed: 2.3,
    sky: '#0a1f24', floor: '#14383d', floorAlt: '#184148', wall: '#2a7f7f',
    wallTop: '#5fc2b8', fog: '#0e2a30', accent: '#ffb454',
  },
];

export const PLAYER_SPEED = 6.4; // cells per second
export const REVEAL_RADIUS = 2.35;
export const FLARE_COST = 8;
export const COMPASS_COST = 5;
export const SHADE_PENALTY = 12;
export const SCORE = { shard: 250, flask: 40, exploreCell: 2, levelBase: 600, oilSecond: 4 };
