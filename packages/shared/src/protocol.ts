import type { Point, Side } from './geometry.ts';
import type { ArmySetup } from './setup.ts';

export type Facing = 'n' | 's' | 'e' | 'w';
export type UnitAction = 'idle' | 'walk';

export interface UnitState {
  id: string;
  side: Side;
  x: number;
  y: number;
  hp: number;
  alive: boolean;
  facing: Facing;
  action: UnitAction;
  carrying: boolean;
}

export interface StructureState {
  id: string;
  side: Side;
  kind: 'tower' | 'wall';
  x: number;
  y: number;
}

export interface FlagState {
  /** Owner of the flag. */
  side: Side;
  x: number;
  y: number;
  home: Point;
  carrier: string | null;
}

export type MatchEvent =
  | { type: 'strike'; attackerId: string; targetId: string }
  | { type: 'arrow'; towerId: string; targetId: string; duration: number }
  | { type: 'hit'; targetId: string; damage: number; source: 'sword' | 'arrow' }
  | { type: 'death'; unitId: string }
  | { type: 'flag'; side: Side; action: 'taken' | 'dropped' | 'returned'; unitId: string | null };

export type WinReason = 'flag' | 'annihilation' | 'forfeit';

export interface MatchResult {
  /** null on a draw (both armies wiped out on the same tick). */
  winner: Side | null;
  reason: WinReason;
}

export interface Snapshot {
  tick: number;
  units: UnitState[];
  flags: FlagState[];
  events: MatchEvent[];
}

export interface BattleStart {
  structures: StructureState[];
  snapshot: Snapshot;
}

export type RoomError = 'not_found' | 'full' | 'invalid_code' | 'already_in_match';

export type Ack<T> = (response: { ok: true; data: T } | { ok: false; error: RoomError }) => void;

/** Board coordinates everywhere: side 0 is at the bottom, see geometry.toBoard. */
export interface ServerToClientEvents {
  'match:found': (payload: { side: Side; code: string | null }) => void;
  'match:opponent-ready': () => void;
  'match:start': (payload: BattleStart) => void;
  'match:snapshot': (snapshot: Snapshot) => void;
  'match:over': (result: MatchResult) => void;
  'match:opponent-left': () => void;
  'chat:message': (payload: { from: Side; text: string; at: number }) => void;
}

export interface ClientToServerEvents {
  'queue:join': () => void;
  'room:create': (ack: Ack<{ code: string }>) => void;
  'room:join': (code: string, ack: Ack<{ code: string }>) => void;
  'match:leave': () => void;
  /** Layout in the local frame: the server rotates it for side 1. */
  'setup:submit': (setup: ArmySetup, ack: (ok: boolean) => void) => void;
  'unit:move': (payload: { unitId: string; target: Point }) => void;
  'chat:send': (text: string) => void;
}
