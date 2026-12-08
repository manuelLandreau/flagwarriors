import type { AddressInfo } from 'node:net';
import type { ArmySetup, ClientToServerEvents, MatchResult, ServerToClientEvents, Side } from '@flagwarriors/shared';
import { io as connect, type Socket } from 'socket.io-client';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from './app.ts';

type Client = Socket<ServerToClientEvents, ClientToServerEvents>;

const layout = (): ArmySetup => ({
  warriors: [3, 5, 7, 9, 11].map((x) => ({ x, y: 15 })),
  towers: [
    { x: 4, y: 21 },
    { x: 10, y: 21 },
  ],
  walls: Array.from({ length: 14 }, (_, i) => ({ x: i, y: 18 })),
});

const once = <E extends keyof ServerToClientEvents>(socket: Client, event: E) =>
  new Promise<Parameters<ServerToClientEvents[E]>[0]>((resolve) => {
    socket.once(event as never, ((payload: never) => resolve(payload)) as never);
  });

describe('server', () => {
  let server: ReturnType<typeof createApp>;
  let url: string;
  const clients: Client[] = [];

  const client = async () => {
    const socket: Client = connect(url, { transports: ['websocket'], forceNew: true });
    clients.push(socket);
    await new Promise<void>((resolve) => socket.once('connect', () => resolve()));
    return socket;
  };

  beforeEach(async () => {
    server = createApp({ seed: () => 1 });
    await new Promise<void>((resolve) => server.httpServer.listen(0, resolve));
    url = `http://localhost:${(server.httpServer.address() as AddressInfo).port}`;
  });

  afterEach(async () => {
    for (const c of clients.splice(0)) c.disconnect();
    server.io.close();
    await new Promise((resolve) => server.httpServer.close(resolve));
  });

  it('answers the health check', async () => {
    const res = await fetch(`${url}/health`);
    expect(await res.json()).toMatchObject({ status: 'ok' });
  });

  it('pairs two random players, starts the battle and streams snapshots', async () => {
    const [a, b] = [await client(), await client()];
    const foundA = once(a, 'match:found');
    const foundB = once(b, 'match:found');
    a.emit('queue:join');
    b.emit('queue:join');
    expect(await foundA).toEqual({ side: 0, code: null });
    expect(await foundB).toEqual({ side: 1, code: null });

    const opponentReady = once(b, 'match:opponent-ready');
    expect(await a.emitWithAck('setup:submit', layout())).toBe(true);
    await opponentReady;
    expect(await a.emitWithAck('setup:submit', layout())).toBe(false);

    const start = once(a, 'match:start');
    expect(await b.emitWithAck('setup:submit', layout())).toBe(true);
    const battle = await start;
    expect(battle.structures).toHaveLength(32);
    expect(battle.snapshot.units).toHaveLength(10);

    a.emit('unit:move', { unitId: '0-w0', target: { x: 3, y: 14 } });
    let snapshot = await once(a, 'match:snapshot');
    for (let i = 0; i < 10 && snapshot.units[0]?.y !== 14; i++) snapshot = await once(a, 'match:snapshot');
    expect(snapshot.units[0]).toMatchObject({ id: '0-w0', y: 14 });
  });

  it('rejects illegal layouts', async () => {
    const [a, b] = [await client(), await client()];
    const found = once(b, 'match:found');
    a.emit('queue:join');
    b.emit('queue:join');
    await found;
    const cheating = layout();
    cheating.warriors[0] = { x: 7, y: 2 };
    expect(await a.emitWithAck('setup:submit', cheating)).toBe(false);
  });

  it('runs private rooms with a code', async () => {
    const [a, b, c] = [await client(), await client(), await client()];
    const created = await a.emitWithAck('room:create');
    if (!created.ok) throw new Error('room not created');
    const { code } = created.data;
    expect(code).toMatch(/^[A-Z2-9]{4}$/);

    expect(await c.emitWithAck('room:join', 'ZZZ')).toEqual({ ok: false, error: 'invalid_code' });
    const found = once(a, 'match:found');
    expect(await b.emitWithAck('room:join', code.toLowerCase())).toEqual({ ok: true, data: { code } });
    expect(await found).toEqual({ side: 0, code });
    expect(await c.emitWithAck('room:join', code)).toEqual({ ok: false, error: 'full' });
  });

  it('relays chat and tells the remaining player when the opponent leaves mid-battle', async () => {
    const [a, b] = [await client(), await client()];
    const found = once(b, 'match:found');
    a.emit('queue:join');
    b.emit('queue:join');
    await found;

    const message = once(b, 'chat:message');
    a.emit('chat:send', `  ${'hi'.repeat(100)}  `);
    const received = await message;
    expect(received.from).toBe<Side>(0);
    expect(received.text).toHaveLength(140);

    const start = once(a, 'match:start');
    await a.emitWithAck('setup:submit', layout());
    await b.emitWithAck('setup:submit', layout());
    await start;

    const left = once(a, 'match:opponent-left');
    const over = once(a, 'match:over');
    b.disconnect();
    await left;
    expect(await over).toEqual<MatchResult>({ winner: 0, reason: 'forfeit' });
    expect(server.lobby.stats).toEqual({ privateRooms: 0, waiting: false });
  });

  it('frees the waiting slot when a lonely player leaves', async () => {
    const [a, b, c] = [await client(), await client(), await client()];
    a.emit('queue:join');
    await new Promise((r) => setTimeout(r, 20));
    a.disconnect();
    await new Promise((r) => setTimeout(r, 20));
    const found = once(c, 'match:found');
    b.emit('queue:join');
    c.emit('queue:join');
    expect(await found).toEqual({ side: 1, code: null });
  });
});
