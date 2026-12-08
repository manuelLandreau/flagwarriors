import {
  type ArmySetup,
  CHAT_MAX_LENGTH,
  type ClientToServerEvents,
  type Point,
  type ServerToClientEvents,
  type Side,
  TICK_MS,
  validateSetup,
} from '@flagwarriors/shared';
import { Match } from '@flagwarriors/shared/match';
import type { Socket } from 'socket.io';

export interface SocketData {
  room: Room | null;
  lastChatAt: number;
}

export type GameSocket = Socket<ClientToServerEvents, ServerToClientEvents, Record<string, never>, SocketData>;

type Phase = 'waiting' | 'setup' | 'battle' | 'over';

const CHAT_COOLDOWN_MS = 400;

/**
 * One match between two sockets, from the waiting room to the end of the battle.
 * The room owns the simulation loop and is the only source of truth.
 */
export class Room {
  phase: Phase = 'waiting';
  readonly players: (GameSocket | null)[] = [null, null];
  private readonly setups: (ArmySetup | null)[] = [null, null];
  private match: Match | null = null;
  private timer: NodeJS.Timeout | null = null;

  constructor(
    /** null for rooms created by the random matchmaking. */
    readonly code: string | null,
    private readonly onClosed: (room: Room) => void,
    private readonly seed: () => number = () => Date.now(),
  ) {}

  get isFull() {
    return this.players[0] !== null && this.players[1] !== null;
  }

  add(socket: GameSocket) {
    const side: Side = this.players[0] === null ? 0 : 1;
    this.players[side] = socket;
    socket.data.room = this;
    if (this.isFull) {
      this.phase = 'setup';
      this.players.forEach((player, s) => {
        player?.emit('match:found', { side: s as Side, code: this.code });
      });
    }
  }

  sideOf(socket: GameSocket): Side | null {
    const index = this.players.indexOf(socket);
    return index === -1 ? null : (index as Side);
  }

  private opponentOf(side: Side) {
    return this.players[side === 0 ? 1 : 0] ?? null;
  }

  private broadcast<E extends keyof ServerToClientEvents>(event: E, ...args: Parameters<ServerToClientEvents[E]>) {
    for (const player of this.players) player?.emit(event, ...args);
  }

  submitSetup(socket: GameSocket, raw: unknown): boolean {
    const side = this.sideOf(socket);
    if (side === null || this.phase !== 'setup' || this.setups[side]) return false;
    const setup = validateSetup(raw);
    if (!setup) return false;
    this.setups[side] = setup;
    this.opponentOf(side)?.emit('match:opponent-ready');
    if (this.setups[0] && this.setups[1]) this.startBattle(this.setups[0], this.setups[1]);
    return true;
  }

  private startBattle(red: ArmySetup, blue: ArmySetup) {
    this.phase = 'battle';
    const match = new Match([red, blue], this.seed());
    this.match = match;
    this.broadcast('match:start', match.battleStart());
    let last = performance.now();
    this.timer = setInterval(() => {
      const now = performance.now();
      // Clamp so a GC pause never teleports warriors.
      const dt = Math.min((now - last) / 1000, 0.25);
      last = now;
      const events = match.step(dt);
      this.broadcast('match:snapshot', match.snapshot(events));
      if (match.result) this.finish();
    }, TICK_MS);
  }

  order(socket: GameSocket, unitId: unknown, target: unknown) {
    const side = this.sideOf(socket);
    if (side === null || this.phase !== 'battle' || !this.match) return;
    if (typeof unitId !== 'string' || !isPoint(target)) return;
    this.match.order(side, unitId, target);
  }

  chat(socket: GameSocket, raw: unknown) {
    const side = this.sideOf(socket);
    if (side === null || typeof raw !== 'string' || this.phase === 'waiting') return;
    const text = raw.trim().slice(0, CHAT_MAX_LENGTH);
    const now = Date.now();
    if (!text || now - socket.data.lastChatAt < CHAT_COOLDOWN_MS) return;
    socket.data.lastChatAt = now;
    this.broadcast('chat:message', { from: side, text, at: now });
  }

  /** A player left (on purpose or not). */
  leave(socket: GameSocket) {
    const side = this.sideOf(socket);
    if (side === null) return;
    this.players[side] = null;
    socket.data.room = null;
    const opponent = this.opponentOf(side);
    if (opponent && this.phase !== 'over') {
      opponent.emit('match:opponent-left');
      if (this.phase === 'battle' && this.match) {
        this.match.forfeit(side);
        this.finish();
      }
    }
    if (opponent) opponent.data.room = null;
    this.close();
  }

  private finish() {
    if (!this.match?.result || this.phase === 'over') return;
    this.phase = 'over';
    this.stopTimer();
    this.broadcast('match:over', this.match.result);
  }

  private stopTimer() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  close() {
    this.stopTimer();
    this.phase = 'over';
    this.onClosed(this);
  }
}

function isPoint(value: unknown): value is Point {
  if (typeof value !== 'object' || value === null) return false;
  const { x, y } = value as Record<string, unknown>;
  return Number.isInteger(x) && Number.isInteger(y);
}
