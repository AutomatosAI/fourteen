// The one LISTEN connection a server process holds, outside the request pool (docs/api.md, GET
// /v1/groups/current/chat/live). It is a port: production runs it on its own pg.Client (below);
// the tests run the same hub on PGlite's own listen, with no socket.
//
// The pg one: connects, LISTENs on both channels (channel.ts), and hands every notification to the
// hub as a Notice (an unknown channel or payload is dropped). When the connection fails or ends, it
// waits (RECONNECT_FIRST_MS, doubled after each failure, RECONNECT_MOST_MS at most) and connects
// again; once back it tells the hub, which tells every open stream `changed`, since a notification
// sent while it was away is lost. stop() ends it and every wait. Nothing it logs holds the address.

import pg from 'pg';

import { errorKindOf, type Logger } from '../logger.js';
import { LIVE_CHANNELS, noticeOf, type Notice } from './channel.js';

export const RECONNECT_FIRST_MS = 1000;
export const RECONNECT_MOST_MS = 30_000;
const CONNECT_TIMEOUT_MS = 5000;

export type ListenHandlers = Readonly<{
  notice: (notice: Notice) => void;
  /** Connected again after the connection was lost. */
  back: () => void;
}>;

export type Listener = Readonly<{
  start: (handlers: ListenHandlers) => void;
  stop: () => Promise<void>;
}>;

/** What the listener needs of a pg.Client (a fake one in the tests). */
export type ListenClient = Readonly<{
  connect: () => Promise<void>;
  query: (text: string) => Promise<unknown>;
  end: () => Promise<void>;
  on: (event: 'notification' | 'error' | 'end', handler: (value: never) => void) => unknown;
}>;

export type PgListenerOptions = Readonly<{
  log: Logger;
  /** A new client for each try: production's pg.Client on DATABASE_URL. */
  newClient: () => ListenClient;
  firstWaitMs?: number;
  mostWaitMs?: number;
}>;

/** production's client: its own connection, never one of the pool's. */
export function pgClientOf(connectionString: string): () => ListenClient {
  return () => {
    const client = new pg.Client({ connectionString, connectionTimeoutMillis: CONNECT_TIMEOUT_MS });
    return client as unknown as ListenClient;
  };
}

export function waitBefore(attempt: number, first = RECONNECT_FIRST_MS, most = RECONNECT_MOST_MS): number {
  return Math.min(most, first * 2 ** Math.max(0, attempt));
}

type Notification = Readonly<{ channel: string; payload?: string }>;

export function pgListener(options: PgListenerOptions): Listener {
  let handlers: ListenHandlers | null = null;
  let client: ListenClient | null = null;
  let retry: NodeJS.Timeout | null = null;
  let attempt = 0;
  let everUp = false;
  let stopped = false;

  const lost = (from: ListenClient, error: unknown): void => {
    if (stopped || client !== from) return;
    client = null;
    options.log.warn('live.lost', { kind: errorKindOf(error) });
    from.end().catch(() => undefined); // already broken: its own end may fail too, and that changes nothing
    later();
  };

  function later(): void {
    const wait = waitBefore(attempt, options.firstWaitMs, options.mostWaitMs);
    attempt += 1;
    retry = setTimeout(() => void connect(), wait);
    retry.unref();
  }

  async function connect(): Promise<void> {
    retry = null;
    if (stopped || handlers === null) return;
    const next = options.newClient();
    const told = handlers;
    next.on('notification', (message: Notification) => {
      const notice = noticeOf(message.channel, message.payload ?? '');
      if (notice !== null) told.notice(notice);
    });
    next.on('error', (error: unknown) => lost(next, error));
    next.on('end', () => lost(next, new Error('ended')));
    client = next;
    try {
      await next.connect();
      for (const channel of LIVE_CHANNELS) await next.query(`LISTEN ${channel}`);
    } catch (error) {
      lost(next, error);
      return;
    }
    if (stopped) return;
    options.log.info('live.listening', { count: attempt });
    attempt = 0;
    if (everUp) told.back();
    everUp = true;
  }

  return Object.freeze({
    start: (given: ListenHandlers) => {
      if (handlers !== null) return;
      handlers = given;
      void connect();
    },
    stop: async () => {
      stopped = true;
      if (retry !== null) clearTimeout(retry);
      const open = client;
      client = null;
      if (open !== null) await open.end().catch((error: unknown) => options.log.warn('live.lost', { kind: errorKindOf(error) }));
    },
  });
}
