import { describe, expect, it } from 'vitest';
import { ARMY, FLAG_HOME } from './constants.ts';
import { checkPlacement, emptySetup, flagIsReachable, isComplete, validateSetup } from './setup.ts';
import { validLayout } from './test-fixtures.ts';

describe('checkPlacement', () => {
  it('only accepts tiles of the own build zone', () => {
    const setup = emptySetup();
    expect(checkPlacement(setup, 'warrior', { x: 3, y: 13 })).toBeNull();
    expect(checkPlacement(setup, 'warrior', { x: 3, y: 12 })).toBe('out_of_zone');
    expect(checkPlacement(setup, 'warrior', { x: 3, y: 24 })).toBe('out_of_zone');
    expect(checkPlacement(setup, 'warrior', { x: 15, y: 20 })).toBe('out_of_zone');
    expect(checkPlacement(setup, 'warrior', { x: 1.5, y: 20 })).toBe('out_of_zone');
  });

  it('refuses stacked items and enforces army limits', () => {
    const setup = emptySetup();
    setup.towers.push({ x: 5, y: 20 });
    expect(checkPlacement(setup, 'wall', { x: 5, y: 20 })).toBe('occupied');
    setup.towers.push({ x: 6, y: 20 });
    expect(checkPlacement(setup, 'tower', { x: 9, y: 20 })).toBe('limit_reached');
  });

  it('never lets a player wall their own flag in', () => {
    // Sealing row 23 takes 15 blocks: 13 walls, 1 tower, then the last wall must be refused.
    const setup = emptySetup();
    for (let x = 0; x < 13; x++) setup.walls.push({ x, y: 23 });
    expect(checkPlacement(setup, 'tower', { x: 13, y: 23 })).toBeNull();
    setup.towers.push({ x: 13, y: 23 });
    expect(checkPlacement(setup, 'wall', { x: 14, y: 23 })).toBe('blocks_flag');
    expect(checkPlacement(setup, 'warrior', { x: 14, y: 23 })).toBeNull();
  });
});

describe('flagIsReachable', () => {
  it('detects a sealed camp', () => {
    const blocked = new Set(Array.from({ length: 15 }, (_, x) => `${x},20`));
    expect(flagIsReachable(blocked)).toBe(false);
    blocked.delete('0,20');
    expect(flagIsReachable(blocked)).toBe(true);
  });

  it('starts from the flag home', () => {
    expect(FLAG_HOME).toEqual({ x: 7, y: 24 });
    expect(flagIsReachable(new Set())).toBe(true);
  });
});

describe('validateSetup', () => {
  it('accepts a complete legal layout', () => {
    const layout = validLayout();
    expect(isComplete(layout)).toBe(true);
    expect(validateSetup(layout)).toEqual(layout);
  });

  it('rejects incomplete, malformed or illegal layouts', () => {
    const layout = validLayout();
    expect(validateSetup(null)).toBeNull();
    expect(validateSetup({ ...layout, warriors: layout.warriors.slice(1) })).toBeNull();
    expect(validateSetup({ ...layout, towers: [{ x: 1, y: 2 }, layout.towers[1]] })).toBeNull();
    expect(validateSetup({ ...layout, walls: [...layout.walls.slice(1), layout.towers[0]] })).toBeNull();
    expect(validateSetup({ ...layout, walls: 'nope' })).toBeNull();
    expect(layout.walls).toHaveLength(ARMY.walls);
  });
});
