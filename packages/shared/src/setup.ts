import { ARMY, BUILD_ZONE, COLS, FLAG_HOME, NEUTRAL_ROW, ROWS } from './constants.ts';
import { inBounds, type Point, tileKey } from './geometry.ts';

/** An army layout, always expressed in the local frame (own camp at the bottom). */
export interface ArmySetup {
  warriors: Point[];
  towers: Point[];
  walls: Point[];
}

export type PlacementKind = 'warrior' | 'tower' | 'wall';

export type PlacementError = 'out_of_zone' | 'occupied' | 'limit_reached' | 'blocks_flag';

const LIMITS: Record<PlacementKind, number> = {
  warrior: ARMY.warriors,
  tower: ARMY.towers,
  wall: ARMY.walls,
};

const listOf = (setup: ArmySetup, kind: PlacementKind): Point[] =>
  kind === 'warrior' ? setup.warriors : kind === 'tower' ? setup.towers : setup.walls;

export const emptySetup = (): ArmySetup => ({ warriors: [], towers: [], walls: [] });

export const inBuildZone = (p: Point): boolean => inBounds(p) && p.y >= BUILD_ZONE.minRow && p.y <= BUILD_ZONE.maxRow;

export const remaining = (setup: ArmySetup, kind: PlacementKind): number => LIMITS[kind] - listOf(setup, kind).length;

export const isComplete = (setup: ArmySetup): boolean =>
  (['warrior', 'tower', 'wall'] as const).every((kind) => remaining(setup, kind) === 0);

const occupiedTiles = (setup: ArmySetup): Set<string> =>
  new Set([...setup.warriors, ...setup.towers, ...setup.walls].map(tileKey));

/**
 * True when the flag can still be reached from the neutral row, walking on
 * free tiles of the local half (4-neighbourhood, which matches diagonal moves
 * without corner cutting). Prevents players from walling their flag in.
 */
export function flagIsReachable(blocked: Set<string>): boolean {
  const seen = new Set<string>([tileKey(FLAG_HOME)]);
  const queue: Point[] = [FLAG_HOME];
  while (queue.length > 0) {
    const current = queue.shift() as Point;
    if (current.y === NEUTRAL_ROW) return true;
    for (const [dx, dy] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ] as const) {
      const next = { x: current.x + dx, y: current.y + dy };
      const key = tileKey(next);
      if (next.x < 0 || next.x >= COLS || next.y < NEUTRAL_ROW || next.y >= ROWS) continue;
      if (seen.has(key) || blocked.has(key)) continue;
      seen.add(key);
      queue.push(next);
    }
  }
  return false;
}

export function checkPlacement(setup: ArmySetup, kind: PlacementKind, p: Point): PlacementError | null {
  if (!inBuildZone(p)) return 'out_of_zone';
  if (remaining(setup, kind) <= 0) return 'limit_reached';
  if (occupiedTiles(setup).has(tileKey(p))) return 'occupied';
  if (kind !== 'warrior') {
    const blocked = new Set([...setup.towers, ...setup.walls].map(tileKey));
    blocked.add(tileKey(p));
    if (!flagIsReachable(blocked)) return 'blocks_flag';
  }
  return null;
}

/** Full validation of a layout received from a client. */
export function validateSetup(input: unknown): ArmySetup | null {
  if (typeof input !== 'object' || input === null) return null;
  const raw = input as Record<string, unknown>;
  const rebuilt = emptySetup();
  for (const kind of ['tower', 'wall', 'warrior'] as const) {
    const list = raw[`${kind}s`];
    if (!Array.isArray(list) || list.length !== LIMITS[kind]) return null;
    for (const item of list) {
      if (typeof item !== 'object' || item === null) return null;
      const { x, y } = item as Record<string, unknown>;
      if (typeof x !== 'number' || typeof y !== 'number') return null;
      const p = { x, y };
      if (checkPlacement(rebuilt, kind, p) !== null) return null;
      listOf(rebuilt, kind).push(p);
    }
  }
  return rebuilt;
}
