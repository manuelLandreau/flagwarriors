/** Board size, in tiles. One tile is TILE_SIZE pixels on screen. */
export const COLS = 15;
export const ROWS = 25;
export const TILE_SIZE = 32;

/**
 * Each player builds in their own half. Coordinates here are given from the
 * point of view of the player at the bottom of the board ("local" frame).
 * Row 12 stays neutral so both camps are always connected.
 */
export const BUILD_ZONE = { minRow: 13, maxRow: 23 } as const;
export const NEUTRAL_ROW = 12;
export const FLAG_HOME = { x: 7, y: 24 } as const;

export const ARMY = {
  warriors: 5,
  towers: 2,
  walls: 14,
} as const;

export const WARRIOR = {
  hp: 150,
  /** Tiles per second. */
  speed: 2,
  /** Melee reach, in tiles (covers diagonal neighbours). */
  reach: 1.5,
  /** Seconds between two sword strikes. */
  cooldown: 1,
  damage: { min: 2, max: 6 },
} as const;

export const TOWER = {
  /** ~150px in the original game. */
  range: 4.7,
  /** Seconds between two volleys. */
  cooldown: 3,
  /** Tiles per second. */
  arrowSpeed: 9.4,
  damage: { min: 8, max: 15 },
} as const;

export const FLAG = {
  /** Distance (tiles) under which a warrior grabs, returns or scores a flag. */
  reach: 0.8,
} as const;

/** Server simulation step. */
export const TICK_MS = 100;

export const CHAT_MAX_LENGTH = 140;
export const ROOM_CODE_LENGTH = 4;
