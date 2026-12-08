import {
  type ArmySetup,
  type BattleStart,
  checkPlacement,
  emptySetup,
  fromBoard,
  isComplete,
  type MatchEvent,
  type MatchResult,
  type PlacementError,
  type PlacementKind,
  type Point,
  type RoomError,
  remaining,
  type Side,
  type Snapshot,
  toBoard,
  WARRIOR,
} from '@flagwarriors/shared';
import type { StringKey } from '../i18n/strings';
import type { GameSocket } from '../net/socket';
import { Emitter } from './emitter';

export type Phase = 'connecting' | 'searching' | 'waiting_friend' | 'setup' | 'battle' | 'over';
export type Mode = { kind: 'random' } | { kind: 'private'; code: string | null };

export interface ChatLine {
  mine: boolean;
  text: string;
  at: number;
}

export interface Notice {
  key: StringKey;
  at: number;
}

export interface GameState {
  phase: Phase;
  side: Side | null;
  code: string | null;
  setup: ArmySetup;
  tool: PlacementKind;
  submitted: boolean;
  opponentReady: boolean;
  selected: string | null;
  /** Alive warriors per camp, as hearts. */
  lives: { mine: number; theirs: number };
  result: MatchResult | null;
  opponentLeft: boolean;
  connectionLost: boolean;
  error: RoomError | 'setup_rejected' | null;
  notice: Notice | null;
  chat: ChatLine[];
  unread: number;
}

type HistoryEntry = { kind: PlacementKind; p: Point };

interface ControllerEvents extends Record<string, unknown[]> {
  change: [GameState];
  'battle:start': [BattleStart];
  snapshot: [Snapshot];
  rejected: [Point, PlacementError];
  moved: [Point];
}

const KINDS: readonly PlacementKind[] = ['warrior', 'tower', 'wall'];
const LIST: Record<PlacementKind, keyof ArmySetup> = { warrior: 'warriors', tower: 'towers', wall: 'walls' };

/**
 * Client side of one match: talks to the server and keeps the state React and
 * Phaser render. Everything it exposes is in the local frame (own camp at the bottom).
 */
export class GameController extends Emitter<ControllerEvents> {
  state: GameState = {
    phase: 'connecting',
    side: null,
    code: null,
    setup: emptySetup(),
    tool: 'warrior',
    submitted: false,
    opponentReady: false,
    selected: null,
    lives: { mine: 0, theirs: 0 },
    result: null,
    opponentLeft: false,
    connectionLost: false,
    error: null,
    notice: null,
    chat: [],
    unread: 0,
  };

  battle: BattleStart | null = null;
  lastSnapshot: Snapshot | null = null;
  chatOpen = false;
  private history: HistoryEntry[] = [];
  private readonly offs: (() => void)[] = [];

  constructor(
    private readonly socket: GameSocket,
    private readonly mode: Mode,
    private readonly onRoomCode?: (code: string) => void,
  ) {
    super();
  }

  private set(patch: Partial<GameState>) {
    this.state = { ...this.state, ...patch };
    this.emit('change', this.state);
  }

  readonly subscribe = (listener: () => void) => this.on('change', listener);
  readonly getState = () => this.state;

  start() {
    const { socket } = this;
    // socket.io's typed `on` does not play well with generic helpers, hence the casts.
    const listen = (event: string, handler: (...args: never[]) => void) => {
      socket.on(event as never, handler as never);
      this.offs.push(() => socket.off(event as never, handler as never));
    };

    listen('match:found', ({ side, code }: { side: Side; code: string | null }) => {
      this.set({ phase: 'setup', side, code });
    });
    listen('match:opponent-ready', () => this.set({ opponentReady: true, notice: this.notice('opponentReady') }));
    listen('match:start', (battle: BattleStart) => {
      this.battle = battle;
      this.lastSnapshot = battle.snapshot;
      this.set({ phase: 'battle', lives: this.countLives(battle.snapshot) });
      this.emit('battle:start', battle);
    });
    listen('match:snapshot', (snapshot: Snapshot) => this.receive(snapshot));
    listen('match:over', (result: MatchResult) => this.set({ phase: 'over', result, selected: null }));
    listen('match:opponent-left', () => this.set({ opponentLeft: true }));
    listen('chat:message', ({ from, text, at }: { from: Side; text: string; at: number }) => {
      const mine = from === this.state.side;
      this.set({
        chat: [...this.state.chat.slice(-49), { mine, text, at }],
        unread: this.chatOpen || mine ? 0 : this.state.unread + 1,
      });
    });
    listen('disconnect', () => {
      if (this.state.phase !== 'over') this.set({ connectionLost: true });
    });

    const join = () => {
      if (this.mode.kind === 'random') {
        socket.emit('queue:join');
        this.set({ phase: 'searching' });
      } else if (this.mode.code === null) {
        socket.emit('room:create', (res) => {
          if (!res.ok) return this.set({ error: res.error });
          this.set({ phase: 'waiting_friend', code: res.data.code });
          this.onRoomCode?.(res.data.code);
        });
      } else {
        socket.emit('room:join', this.mode.code, (res) => {
          if (!res.ok) return this.set({ error: res.error });
          if (this.state.phase === 'connecting') this.set({ phase: 'waiting_friend', code: res.data.code });
        });
      }
    };
    if (socket.connected) join();
    else listen('connect', () => this.state.phase === 'connecting' && join());
  }

  dispose() {
    this.socket.emit('match:leave');
    for (const off of this.offs.splice(0)) off();
    this.clear();
  }

  private notice(key: StringKey): Notice {
    return { key, at: Date.now() };
  }

  private countLives(snapshot: Snapshot) {
    const alive = (mine: boolean) =>
      snapshot.units.filter((u) => u.alive && (u.side === this.state.side) === mine).length;
    return { mine: alive(true), theirs: alive(false) };
  }

  private receive(snapshot: Snapshot) {
    this.lastSnapshot = snapshot;
    const patch: Partial<GameState> = {};
    const lives = this.countLives(snapshot);
    if (lives.mine !== this.state.lives.mine || lives.theirs !== this.state.lives.theirs) patch.lives = lives;
    const flagNotice = snapshot.events.map((e) => this.flagNotice(e)).find(Boolean);
    if (flagNotice) patch.notice = this.notice(flagNotice);
    const selected = snapshot.units.find((u) => u.id === this.state.selected);
    if (this.state.selected && !selected?.alive) patch.selected = null;
    if (Object.keys(patch).length > 0) this.set(patch);
    this.emit('snapshot', snapshot);
  }

  private flagNotice(event: MatchEvent): StringKey | null {
    if (event.type !== 'flag') return null;
    const ours = event.side === this.state.side;
    if (event.action === 'taken') return ours ? 'flagLost' : 'flagTaken';
    return event.action === 'dropped' ? 'flagDropped' : 'flagReturned';
  }

  // --- Setup ---------------------------------------------------------------

  selectTool(tool: PlacementKind) {
    this.set({ tool });
  }

  canEditSetup() {
    return this.state.phase === 'setup' && !this.state.submitted;
  }

  check(p: Point, kind = this.state.tool): PlacementError | null {
    return checkPlacement(this.state.setup, kind, p);
  }

  place(p: Point, kind = this.state.tool): boolean {
    if (!this.canEditSetup()) return false;
    const error = this.check(p, kind);
    if (error) {
      this.set({ notice: this.notice(`error_${error}`) });
      this.emit('rejected', p, error);
      return false;
    }
    const key = LIST[kind];
    const setup = { ...this.state.setup, [key]: [...this.state.setup[key], p] };
    this.history.push({ kind, p });
    // Jump to the next tool once a stock is empty: fewer taps on mobile.
    let tool = kind;
    if (remaining(setup, tool) === 0) tool = KINDS.find((k) => remaining(setup, k) > 0) ?? tool;
    this.set({ setup, tool });
    return true;
  }

  undo() {
    if (!this.canEditSetup()) return;
    const last = this.history.pop();
    if (!last) return;
    const key = LIST[last.kind];
    this.set({ setup: { ...this.state.setup, [key]: this.state.setup[key].slice(0, -1) }, tool: last.kind });
  }

  get canUndo() {
    return this.history.length > 0;
  }

  get isSetupComplete() {
    return isComplete(this.state.setup);
  }

  submit() {
    if (!this.canEditSetup() || !this.isSetupComplete) return;
    this.set({ submitted: true });
    this.socket.emit('setup:submit', this.state.setup, (ok) => {
      if (!ok) this.set({ submitted: false, error: 'setup_rejected' });
    });
  }

  // --- Battle ----------------------------------------------------------------

  /** Converts a board position (server) to the local frame. */
  local<T extends Point>(p: T): T {
    return fromBoard(p, this.state.side ?? 0);
  }

  isMine(unitId: string) {
    return unitId.startsWith(`${this.state.side}-`);
  }

  select(unitId: string | null) {
    if (this.state.phase !== 'battle') return;
    if (unitId && !this.isMine(unitId)) return;
    this.set({ selected: unitId });
  }

  moveSelectedTo(p: Point) {
    const { selected, phase, side } = this.state;
    if (phase !== 'battle' || !selected || side === null) return;
    this.socket.emit('unit:move', { unitId: selected, target: toBoard(p, side) });
    this.emit('moved', p);
  }

  // --- Chat ------------------------------------------------------------------

  sendChat(text: string) {
    const trimmed = text.trim();
    if (trimmed) this.socket.emit('chat:send', trimmed);
  }

  setChatOpen(open: boolean) {
    this.chatOpen = open;
    if (open && this.state.unread > 0) this.set({ unread: 0 });
  }

  dismissError() {
    this.set({ error: null });
  }
}

export const MAX_HP = WARRIOR.hp;
