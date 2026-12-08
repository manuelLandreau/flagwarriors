import type { ClientToServerEvents, ServerToClientEvents } from '@flagwarriors/shared';
import { io, type Socket } from 'socket.io-client';

export type GameSocket = Socket<ServerToClientEvents, ClientToServerEvents>;

/**
 * Same origin by default (the server serves the client in production and Vite
 * proxies /socket.io in development). Set VITE_SERVER_URL to host them apart.
 */
const url = import.meta.env.VITE_SERVER_URL || undefined;

let socket: GameSocket | null = null;

export function getSocket(): GameSocket {
  const options = { autoConnect: false, transports: ['websocket', 'polling'] };
  socket ??= url ? io(url, options) : io(options);
  if (!socket.connected) socket.connect();
  return socket;
}
