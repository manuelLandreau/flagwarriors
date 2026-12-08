import { describe, expect, it } from 'vitest';
import { TICK_MS, WARRIOR } from './constants.ts';
import { toBoard } from './geometry.ts';
import { Match } from './match.ts';
import type { MatchEvent } from './protocol.ts';
import { emptySetup } from './setup.ts';
import { validLayout } from './test-fixtures.ts';

const dt = TICK_MS / 1000;

function run(match: Match, seconds: number): MatchEvent[] {
  const events: MatchEvent[] = [];
  for (let t = 0; t < seconds / dt && !match.result; t++) events.push(...match.step(dt));
  return events;
}

describe('Match', () => {
  it('mirrors side 1 so both players play from the bottom', () => {
    const match = new Match([validLayout(), validLayout()], 1);
    const blue = match.units.find((u) => u.id === '1-w0');
    expect(blue).toMatchObject(toBoard({ x: 3, y: 15 }, 1));
    expect(match.flags[1]).toMatchObject({ x: 7, y: 0 });
    expect(match.structures.filter((s) => s.kind === 'wall')).toHaveLength(28);
  });

  it('walks around walls and refuses blocked targets', () => {
    const match = new Match([validLayout(), validLayout()], 1);
    // The wall line on row 18 only has a gap at column 14.
    expect(match.order(0, '0-w0', { x: 3, y: 20 })).toBe(true);
    expect(match.order(0, '0-w0', { x: 0, y: 18 })).toBe(false);
    expect(match.order(1, '0-w0', { x: 3, y: 20 })).toBe(false);
    expect(match.order(0, '0-w0', { x: 3, y: 20 })).toBe(true);
    const events = run(match, 20);
    const unit = match.units.find((u) => u.id === '0-w0');
    expect(unit).toMatchObject({ x: 3, y: 20, action: 'idle' });
    expect(events.filter((e) => e.type === 'death')).toHaveLength(0);
  });

  it('lets a warrior steal the enemy flag and score with it', () => {
    const empty = { ...emptySetup(), warriors: [{ x: 7, y: 20 }] };
    const match = new Match([empty, { ...emptySetup(), warriors: [{ x: 0, y: 23 }] }], 1);
    expect(match.order(0, '0-w0', { x: 7, y: 0 })).toBe(true);
    const events = run(match, 15);
    expect(events).toContainEqual({ type: 'flag', side: 1, action: 'taken', unitId: '0-w0' });
    expect(match.flags[1]?.carrier).toBe('0-w0');

    match.order(0, '0-w0', { x: 7, y: 24 });
    run(match, 15);
    expect(match.result).toEqual({ winner: 0, reason: 'flag' });
  });

  it('resolves melee fights until one army is wiped out', () => {
    const red = { ...emptySetup(), warriors: [{ x: 7, y: 13 }] };
    const blue = { ...emptySetup(), warriors: [{ x: 7, y: 23 }] }; // board (7,1)
    const match = new Match([red, blue], 42);
    match.order(0, '0-w0', { x: 7, y: 2 });
    const events = run(match, 300);
    expect(events.some((e) => e.type === 'strike')).toBe(true);
    expect(match.result?.reason).toBe('annihilation');
    const dead = match.units.find((u) => !u.alive);
    expect(dead?.hp).toBe(0);
    expect(events.filter((e) => e.type === 'hit' && e.source === 'sword').length).toBeGreaterThan(
      WARRIOR.hp / WARRIOR.damage.max,
    );
  });

  it('towers shoot arrows at warriors in range', () => {
    const red = { ...emptySetup(), towers: [{ x: 7, y: 13 }], warriors: [{ x: 0, y: 23 }] };
    const blue = { ...emptySetup(), warriors: [{ x: 7, y: 13 }] }; // board (7,11): 2 tiles from the tower
    const match = new Match([red, blue], 7);
    const events = run(match, 3.5);
    const arrows = events.filter((e) => e.type === 'arrow');
    expect(arrows).toHaveLength(2);
    expect(events.filter((e) => e.type === 'hit' && e.source === 'arrow').length).toBeGreaterThanOrEqual(1);
  });

  it('drops the flag when its carrier dies and lets the owner bring it home', () => {
    const red = { ...emptySetup(), warriors: [{ x: 7, y: 23 }] };
    const blue = { ...emptySetup(), warriors: [{ x: 0, y: 23 }] };
    const match = new Match([red, blue], 3);
    const flag = match.flags[0];
    const thief = match.units.find((u) => u.side === 1);
    if (!flag || !thief) throw new Error('fixture');
    thief.x = 7;
    thief.y = 22;
    flag.carrier = thief.id;
    thief.carrying = true;
    thief.hp = 1;
    const events = run(match, 5);
    expect(events).toContainEqual({ type: 'flag', side: 0, action: 'dropped', unitId: thief.id });
    expect(match.result).toEqual({ winner: 0, reason: 'annihilation' });
  });

  it('can be forfeited', () => {
    const match = new Match([validLayout(), validLayout()], 1);
    match.forfeit(1);
    expect(match.result).toEqual({ winner: 0, reason: 'forfeit' });
    expect(match.step(dt)).toEqual([]);
  });
});
