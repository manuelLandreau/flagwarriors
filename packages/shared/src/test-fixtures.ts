import type { ArmySetup } from './setup.ts';

/** A legal layout: a wall line on row 18 with a gap, two towers, five warriors. */
export function validLayout(): ArmySetup {
  return {
    warriors: [3, 5, 7, 9, 11].map((x) => ({ x, y: 15 })),
    towers: [
      { x: 4, y: 21 },
      { x: 10, y: 21 },
    ],
    walls: Array.from({ length: 14 }, (_, i) => ({ x: i, y: 18 })),
  };
}
