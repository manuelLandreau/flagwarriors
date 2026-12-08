import arrow from '../../assets/sprites/arrow.png';
import background from '../../assets/sprites/bg.png';
import explosion from '../../assets/sprites/explode.png';
import flags from '../../assets/sprites/flags.png';
import paper from '../../assets/sprites/paper.png';
import skeleton from '../../assets/sprites/skeleton.png';
import tower from '../../assets/sprites/tower.png';
import wall from '../../assets/sprites/wall.png';
import warriorBlue from '../../assets/sprites/warrior-blue.png';
import warriorRed from '../../assets/sprites/warrior-red.png';

export const IMAGES = { arrow, background, paper, tower, wall } as const;

export const SHEETS = {
  'warrior-red': { url: warriorRed, frameWidth: 32, frameHeight: 32 },
  'warrior-blue': { url: warriorBlue, frameWidth: 32, frameHeight: 32 },
  flags: { url: flags, frameWidth: 16, frameHeight: 16 },
  skeleton: { url: skeleton, frameWidth: 32, frameHeight: 32 },
  explosion: { url: explosion, frameWidth: 128, frameHeight: 128 },
} as const;

export const SOUNDS = ['ambiance', 'start', 'canon', 'explosion', 'sword1', 'sword2', 'pare'] as const;
export type SoundKey = (typeof SOUNDS)[number];

/** Rows of the warrior sheets (5 frames each). */
export const WARRIOR_ROWS = {
  walk: { s: 0, n: 1, w: 2, e: 3 },
  attack: { s: 4, n: 5, w: 6, e: 7 },
} as const;
