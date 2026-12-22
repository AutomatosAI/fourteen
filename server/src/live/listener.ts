// The one LISTEN connection a server process holds, outside the request pool (docs/api.md, GET
// /v1/groups/current/chat/live). It is a port: production runs it on its own pg.Client (below);
// the tests run the same hub on PGlite's own listen, with no socket.
//
// The pg one: connects, LISTENs on both channels (channel.ts), and hands every notification to the
// hub as a Notice (an unknown channel or payload is dropped); on the rooms' channel too when it is given
// somewhere to hand a room's id. When the connection fails or ends, it waits (RECONNECT_FIRST_MS, doubled after each failure, RECONNECT_MOST_MS at most) and connects
// again; once back it tells the hub, which tells every open stream `changed`, since a notification
// sent while it was away is lost. A connection can also die with no word (a proxy dropping an idle
// one), so it is asked SELECT 1 every PING_MS, and no answer in QUERY_TIMEOUT_MS is a lost
// connection too. stop() ends it and every wait. Nothing it logs holds the address.

import pg from 'pg';

import { errorKindOf, type Logger } from '../logger.js';
import { LIVE_CHANNELS, noticeOf, roomIdOf, ROOMS_CHANNEL, type Notice } from './channel.js';

export const RECONNECT_FIRST_MS = 1000;
export const RECONNECT_MOST_MS = 30_000;
export const PING_MS = 30_000;
const CONNECT_TIMEOUT_MS = 5000;
const QUERY_TIMEOUT_MS = 5000;

export type ListenHandlers = Readonly<{
  notice: (notice: Notice) => void;
  /** A room to train in changed: its id. With this left out, the rooms' channel is not listened to. */
  room?: (roomId: string) => void;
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
    const client = new pg.Client({
      connectionString,
      connectionTimeoutMillis: CONNECT_TIMEOUT_MS,
      query_timeout: QUERY_TIMEOUT_MS,
      keepAlive: true,
    });
    return client as unknown as ListenClient;
  };
}

export function waitBefore(attempt: number, first = RECONNECT_FIRST_MS, most = RECONNECT_MOST_MS): number {
  return Math.min(most, first * 2 ** Math.max(0, attempt));
}

type Notification = Readonly<{ channel: string; payload?: string }>;

/** One listener's own state, changed only by the functions below. */
type ListenerState = {
  readonly options: PgListenerOptions;
  handlers: ListenHandlers | null;
  client: ListenClient | null;
  retry: NodeJS.Timeout | null;
  ping: NodeJS.Timeout | null;
  attempt: number;
  everUp: boolean;
  stopped: boolean;
};

function stopPing(state: ListenerState): void {
  if (state.ping !== null) clearInterval(state.ping);
  state.ping = null;
}

/** Asks the open connection whether it is alive, every PING_MS, until it is lost or stopped. */
function startPing(state: ListenerState, client: ListenClient): void {
  stopPing(state);
  state.ping = setInterval(() => {
    client.query('SELECT 1').catch((error: unknown) => lost(state, client, error));
  }, PING_MS);
  state.ping.unref();
}

function lost(state: ListenerState, from: ListenClient, error: unknown): void {
  if (state.stopped || state.client !== from) return;
  stopPing(state);
  state.client = null;
  state.options.log.warn('live.lost', { kind: errorKindOf(error) });
  from.end().catch(() => undefined); // already broken: its own end may fail too, and that changes nothing
  later(state);
}

function later(state: ListenerState): void {
  const wait = waitBefore(state.attempt, state.options.firstWaitMs, state.options.mostWaitMs);
  state.attempt += 1;
  state.retry = setTimeout(() => void connect(state), wait);
  state.retry.unref();
}

/** A new client, its notifications handed on and its failures taken as the connection lost. */
function clientFor(state: ListenerState, told: ListenHandlers): ListenClient {
  const next = state.options.newClient();
  next.on('notification', (message: Notification) => {
    if (message.channel === ROOMS_CHANNEL) {
      const roomId = roomIdOf(message.payload ?? '');
      if (roomId !== null) told.room?.(roomId);
      return;
    }
    const notice = noticeOf(message.channel, message.payload ?? '');
    if (notice !== null) told.notice(notice);
  });
  next.on('error', (error: unknown) => lost(state, next, error));
  next.on('end', () => lost(state, next, new Error('ended')));
  return next;
}

async function connect(state: ListenerState): Promise<void> {
  state.retry = null;
  if (state.stopped || state.handlers === null) return;
  const told = state.handlers;
  const next = clientFor(state, told);
  state.client = next;
  try {
    await next.connect();
    for (const channel of told.room === undefined ? LIVE_CHANNELS : [...LIVE_CHANNELS, ROOMS_CHANNEL]) await next.query(`LISTEN ${channel}`);
  } catch (error) {
    lost(state, next, error);
    return;
  }
  if (state.stopped) return;
  state.options.log.info('live.listening', { count: state.attempt });
  state.attempt = 0;
  startPing(state, next);
  if (state.everUp) told.back();
  state.everUp = true;
}

async function stop(state: ListenerState): Promise<void> {
  state.stopped = true;
  if (state.retry !== null) clearTimeout(state.retry);
  stopPing(state);
  const open = state.client;
  state.client = null;
  if (open !== null) {
    await open.end().catch((error: unknown) => state.options.log.warn('live.lost', { kind: errorKindOf(error) }));
  }
}

export function pgListener(options: PgListenerOptions): Listener {
  const state: ListenerState = {
    options,
    handlers: null,
    client: null,
    retry: null,
    ping: null,
    attempt: 0,
    everUp: false,
    stopped: false,
  };
  return Object.freeze({
    start: (given: ListenHandlers) => {
      if (state.handlers !== null) return;
      state.handlers = given;
      void connect(state);
    },
    stop: () => stop(state),
  });
}
