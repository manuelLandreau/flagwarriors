import { COLS, ROWS } from './constants.ts';

export type Side = 0 | 1;

export interface Point {
  x: number;
  y: number;
}

export const otherSide = (side: Side): Side => (side === 0 ? 1 : 0);

/**
 * The server works in a single "board" frame where side 0 sits at the bottom.
 * Each client always sees its own camp at the bottom, so side 1 sees the board
 * rotated by 180°. The transform is its own inverse.
 */
export function toBoard<T extends Point>(p: T, side: Side): T {
  if (side === 0) return p;
  return { ...p, x: COLS - 1 - p.x, y: ROWS - 1 - p.y };
}

export const fromBoard = toBoard;

export const distance = (a: Point, b: Point): number => Math.hypot(a.x - b.x, a.y - b.y);

export const tileKey = (p: Point): string => `${p.x},${p.y}`;

export const inBounds = (p: Point): boolean =>
  Number.isInteger(p.x) && Number.isInteger(p.y) && p.x >= 0 && p.x < COLS && p.y >= 0 && p.y < ROWS;
