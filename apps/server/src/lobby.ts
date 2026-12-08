import { ROOM_CODE_LENGTH } from '@flagwarriors/shared';
import type { Server } from 'socket.io';
import { type GameSocket, Room } from './room.ts';

// No 0/O, 1/I/L: codes are read out loud between friends.
const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

/** Wires sockets to rooms: random matchmaking and private rooms with a short code. */
export class Lobby {
  private waiting: Room | null = null;
  private readonly privateRooms = new Map<string, Room>();

  constructor(
    io: Server,
    private readonly seed?: () => number,
  ) {
    io.on('connection', (raw) => this.connect(raw as GameSocket));
  }

  get stats() {
    return { privateRooms: this.privateRooms.size, waiting: this.waiting !== null };
  }

  private connect(socket: GameSocket) {
    socket.data.room = null;
    socket.data.lastChatAt = 0;

    socket.on('queue:join', () => {
      this.leaveCurrent(socket);
      if (!this.waiting) this.waiting = this.createRoom(null);
      const room = this.waiting;
      room.add(socket);
      if (room.isFull) this.waiting = null;
    });

    socket.on('room:create', (ack) => {
      if (typeof ack !== 'function') return;
      this.leaveCurrent(socket);
      const code = this.newCode();
      const room = this.createRoom(code);
      this.privateRooms.set(code, room);
      room.add(socket);
      ack({ ok: true, data: { code } });
    });

    socket.on('room:join', (rawCode, ack) => {
      if (typeof ack !== 'function') return;
      const code = typeof rawCode === 'string' ? rawCode.trim().toUpperCase() : '';
      if (code.length !== ROOM_CODE_LENGTH) return ack({ ok: false, error: 'invalid_code' });
      const room = this.privateRooms.get(code);
      if (!room) return ack({ ok: false, error: 'not_found' });
      if (room.sideOf(socket) !== null) return ack({ ok: true, data: { code } });
      if (room.isFull) return ack({ ok: false, error: 'full' });
      this.leaveCurrent(socket);
      ack({ ok: true, data: { code } });
      room.add(socket);
    });

    socket.on('setup:submit', (setup, ack) => {
      const ok = socket.data.room?.submitSetup(socket, setup) ?? false;
      if (typeof ack === 'function') ack(ok);
    });

    socket.on('unit:move', (payload) => {
      socket.data.room?.order(socket, payload?.unitId, payload?.target);
    });

    socket.on('chat:send', (text) => socket.data.room?.chat(socket, text));
    socket.on('match:leave', () => this.leaveCurrent(socket));
    socket.on('disconnect', () => this.leaveCurrent(socket));
  }

  private createRoom(code: string | null) {
    return new Room(code, (room) => this.forget(room), this.seed);
  }

  private leaveCurrent(socket: GameSocket) {
    socket.data.room?.leave(socket);
  }

  private forget(room: Room) {
    if (this.waiting === room) this.waiting = null;
    if (room.code && this.privateRooms.get(room.code) === room) this.privateRooms.delete(room.code);
  }

  private newCode(): string {
    for (;;) {
      let code = '';
      for (let i = 0; i < ROOM_CODE_LENGTH; i++) {
        code += CODE_ALPHABET[Math.floor(Math.random() * CODE_ALPHABET.length)];
      }
      if (!this.privateRooms.has(code)) return code;
    }
  }
}
