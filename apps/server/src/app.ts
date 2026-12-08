import { existsSync } from 'node:fs';
import { createServer } from 'node:http';
import { resolve } from 'node:path';
import type { ClientToServerEvents, ServerToClientEvents } from '@flagwarriors/shared';
import express from 'express';
import { Server } from 'socket.io';
import { Lobby } from './lobby.ts';
import type { SocketData } from './room.ts';

export interface AppOptions {
  /** Built client to serve, if any (single deploy: one origin, no CORS). */
  clientDir?: string | undefined;
  /** Allowed origins when the client is hosted elsewhere (comma separated). */
  corsOrigin?: string | undefined;
  seed?: () => number;
}

export function createApp({ clientDir, corsOrigin, seed }: AppOptions = {}) {
  const app = express();
  app.disable('x-powered-by');
  const httpServer = createServer(app);
  const io = new Server<ClientToServerEvents, ServerToClientEvents, Record<string, never>, SocketData>(httpServer, {
    cors: corsOrigin ? { origin: corsOrigin.split(',').map((o) => o.trim()) } : undefined,
    serveClient: false,
  });
  const lobby = new Lobby(io, seed);

  app.get('/health', (_req, res) => {
    res.json({ status: 'ok', players: io.engine.clientsCount, ...lobby.stats });
  });

  if (clientDir && existsSync(clientDir)) {
    const root = resolve(clientDir);
    app.use(express.static(root, { index: false, maxAge: '1h' }));
    // Client side routing: every other GET serves the SPA shell.
    app.get('/{*path}', (_req, res) => res.sendFile(resolve(root, 'index.html')));
  }

  return { app, httpServer, io, lobby };
}
