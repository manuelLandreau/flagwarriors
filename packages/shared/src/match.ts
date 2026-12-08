import { js as EasyStar } from 'easystarjs';
import { COLS, FLAG, FLAG_HOME, ROWS, TOWER, WARRIOR } from './constants.ts';
import { distance, inBounds, otherSide, type Point, type Side, toBoard } from './geometry.ts';
import type {
  BattleStart,
  Facing,
  FlagState,
  MatchEvent,
  MatchResult,
  Snapshot,
  StructureState,
  UnitState,
} from './protocol.ts';
import { createRng, type Rng } from './rng.ts';
import type { ArmySetup } from './setup.ts';

interface Unit extends UnitState {
  path: Point[];
  cooldown: number;
}

interface Tower extends StructureState {
  cooldown: number;
}

interface Arrow {
  targetId: string;
  damage: number;
  eta: number;
}

const SIDES: readonly Side[] = [0, 1];

/**
 * Authoritative simulation of one battle. Runs on the server only; clients
 * just render snapshots. Everything is in the board frame (side 0 at the bottom).
 */
export class Match {
  tick = 0;
  result: MatchResult | null = null;
  readonly units: Unit[] = [];
  readonly structures: StructureState[] = [];
  readonly flags: FlagState[];
  private readonly towers: Tower[] = [];
  private arrows: Arrow[] = [];
  private readonly rng: Rng;
  private readonly finder = new EasyStar();
  private readonly grid: number[][];

  constructor(setups: readonly [ArmySetup, ArmySetup], seed = Date.now()) {
    this.rng = createRng(seed);
    this.grid = Array.from({ length: ROWS }, () => Array<number>(COLS).fill(0));

    for (const side of SIDES) {
      const setup = setups[side];
      setup.warriors.forEach((p, i) => {
        const { x, y } = toBoard(p, side);
        this.units.push({
          id: `${side}-w${i}`,
          side,
          x,
          y,
          hp: WARRIOR.hp,
          alive: true,
          facing: side === 0 ? 'n' : 's',
          action: 'idle',
          carrying: false,
          path: [],
          cooldown: 0,
        });
      });
      setup.towers.forEach((p, i) => {
        const tower: Tower = { id: `${side}-t${i}`, side, kind: 'tower', ...toBoard(p, side), cooldown: 0 };
        this.towers.push(tower);
        this.addStructure({ id: tower.id, side, kind: 'tower', x: tower.x, y: tower.y });
      });
      setup.walls.forEach((p, i) => {
        this.addStructure({ id: `${side}-b${i}`, side, kind: 'wall', ...toBoard(p, side) });
      });
    }

    this.flags = SIDES.map((side) => {
      const home = toBoard(FLAG_HOME, side);
      return { side, x: home.x, y: home.y, home, carrier: null };
    });

    this.finder.setGrid(this.grid);
    this.finder.setAcceptableTiles([0]);
    this.finder.enableDiagonals();
    this.finder.disableCornerCutting();
    this.finder.enableSync();
  }

  private addStructure(structure: StructureState) {
    this.structures.push(structure);
    const row = this.grid[structure.y];
    if (row) row[structure.x] = 1;
  }

  private unit(id: string | null): Unit | undefined {
    return id === null ? undefined : this.units.find((u) => u.id === id);
  }

  /** Sends a warrior somewhere. Returns false when the order is rejected. */
  order(side: Side, unitId: string, target: Point): boolean {
    const unit = this.unit(unitId);
    if (!unit || unit.side !== side || !unit.alive || this.result) return false;
    if (!inBounds(target) || this.grid[target.y]?.[target.x] !== 0) return false;

    const start = { x: Math.round(unit.x), y: Math.round(unit.y) };
    let path: Point[] | null = null;
    this.finder.findPath(start.x, start.y, target.x, target.y, (found) => {
      path = found;
    });
    this.finder.calculate();
    if (path === null) return false;
    unit.path = (path as Point[]).map(({ x, y }) => ({ x, y }));
    return true;
  }

  forfeit(loser: Side) {
    if (!this.result) this.result = { winner: otherSide(loser), reason: 'forfeit' };
  }

  /** Advances the simulation by dt seconds and returns what happened. */
  step(dt: number): MatchEvent[] {
    const events: MatchEvent[] = [];
    if (this.result) return events;

    this.moveUnits(dt);
    this.fight(dt, events);
    this.shoot(dt, events);
    this.flyArrows(dt, events);
    this.handleFlags(events);
    this.checkAnnihilation();
    this.tick++;
    return events;
  }

  snapshot(events: MatchEvent[] = []): Snapshot {
    return {
      tick: this.tick,
      units: this.units.map(({ path: _path, cooldown: _cooldown, ...state }) => ({ ...state })),
      flags: this.flags.map((flag) => ({ ...flag, home: { ...flag.home } })),
      events,
    };
  }

  battleStart(): BattleStart {
    return { structures: this.structures.map((s) => ({ ...s })), snapshot: this.snapshot() };
  }

  private moveUnits(dt: number) {
    for (const unit of this.units) {
      unit.action = 'idle';
      if (!unit.alive) continue;
      let budget = WARRIOR.speed * dt;
      while (budget > 0 && unit.path.length > 0) {
        const next = unit.path[0] as Point;
        const dx = next.x - unit.x;
        const dy = next.y - unit.y;
        const dist = Math.hypot(dx, dy);
        if (dist > 0) {
          unit.facing = facingOf(dx, dy);
          unit.action = 'walk';
        }
        if (dist <= budget) {
          unit.x = next.x;
          unit.y = next.y;
          unit.path.shift();
          budget -= dist;
        } else {
          unit.x += (dx / dist) * budget;
          unit.y += (dy / dist) * budget;
          budget = 0;
        }
      }
    }
  }

  private nearestEnemy(from: Point, side: Side, maxDistance: number): Unit | undefined {
    let best: Unit | undefined;
    let bestDistance = maxDistance;
    for (const unit of this.units) {
      if (!unit.alive || unit.side === side) continue;
      const d = distance(from, unit);
      if (d <= bestDistance) {
        best = unit;
        bestDistance = d;
      }
    }
    return best;
  }

  private fight(dt: number, events: MatchEvent[]) {
    for (const unit of this.units) {
      if (!unit.alive) continue;
      unit.cooldown = Math.max(0, unit.cooldown - dt);
      if (unit.cooldown > 0) continue;
      const target = this.nearestEnemy(unit, unit.side, WARRIOR.reach);
      if (!target) continue;
      unit.cooldown = WARRIOR.cooldown;
      if (unit.action === 'idle') unit.facing = facingOf(target.x - unit.x, target.y - unit.y);
      events.push({ type: 'strike', attackerId: unit.id, targetId: target.id });
      this.damage(target, this.rng.int(WARRIOR.damage.min, WARRIOR.damage.max), 'sword', events);
    }
  }

  private shoot(dt: number, events: MatchEvent[]) {
    for (const tower of this.towers) {
      tower.cooldown = Math.max(0, tower.cooldown - dt);
      if (tower.cooldown > 0) continue;
      const targets = this.units.filter((u) => u.alive && u.side !== tower.side && distance(tower, u) <= TOWER.range);
      if (targets.length === 0) continue;
      tower.cooldown = TOWER.cooldown;
      for (const target of targets) {
        const duration = distance(tower, target) / TOWER.arrowSpeed;
        const damage = this.rng.int(TOWER.damage.min, TOWER.damage.max);
        this.arrows.push({ targetId: target.id, damage, eta: duration });
        events.push({ type: 'arrow', towerId: tower.id, targetId: target.id, duration });
      }
    }
  }

  private flyArrows(dt: number, events: MatchEvent[]) {
    const flying: Arrow[] = [];
    for (const arrow of this.arrows) {
      arrow.eta -= dt;
      if (arrow.eta > 0) {
        flying.push(arrow);
        continue;
      }
      const target = this.unit(arrow.targetId);
      if (target?.alive) this.damage(target, arrow.damage, 'arrow', events);
    }
    this.arrows = flying;
  }

  private damage(target: Unit, amount: number, source: 'sword' | 'arrow', events: MatchEvent[]) {
    target.hp = Math.max(0, target.hp - amount);
    events.push({ type: 'hit', targetId: target.id, damage: amount, source });
    if (target.hp > 0) return;
    target.alive = false;
    target.path = [];
    events.push({ type: 'death', unitId: target.id });
    if (target.carrying) {
      target.carrying = false;
      const flag = this.flags.find((f) => f.carrier === target.id);
      if (flag) {
        flag.carrier = null;
        flag.x = target.x;
        flag.y = target.y;
        events.push({ type: 'flag', side: flag.side, action: 'dropped', unitId: target.id });
      }
    }
  }

  private handleFlags(events: MatchEvent[]) {
    for (const flag of this.flags) {
      const carrier = this.unit(flag.carrier);
      if (carrier) {
        flag.x = carrier.x;
        flag.y = carrier.y;
        const ownHome = this.flags[carrier.side]?.home as Point;
        if (distance(carrier, ownHome) <= FLAG.reach) {
          this.result = { winner: carrier.side, reason: 'flag' };
        }
        continue;
      }
      const atHome = flag.x === flag.home.x && flag.y === flag.home.y;
      for (const unit of this.units) {
        if (!unit.alive || distance(unit, flag) > FLAG.reach) continue;
        if (unit.side !== flag.side && !unit.carrying) {
          flag.carrier = unit.id;
          unit.carrying = true;
          flag.x = unit.x;
          flag.y = unit.y;
          events.push({ type: 'flag', side: flag.side, action: 'taken', unitId: unit.id });
          break;
        }
        if (unit.side === flag.side && !atHome) {
          flag.x = flag.home.x;
          flag.y = flag.home.y;
          events.push({ type: 'flag', side: flag.side, action: 'returned', unitId: unit.id });
          break;
        }
      }
    }
  }

  private checkAnnihilation() {
    if (this.result) return;
    const wiped = SIDES.filter((side) => this.units.every((u) => u.side !== side || !u.alive));
    if (wiped.length === 2) this.result = { winner: null, reason: 'annihilation' };
    else if (wiped.length === 1) this.result = { winner: otherSide(wiped[0] as Side), reason: 'annihilation' };
  }
}

function facingOf(dx: number, dy: number): Facing {
  if (Math.abs(dx) > Math.abs(dy)) return dx > 0 ? 'e' : 'w';
  return dy > 0 ? 's' : 'n';
}
