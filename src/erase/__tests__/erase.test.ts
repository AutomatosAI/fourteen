// Delete all my data (US-119): the reducer at every step with every answer, the store that sends
// DELETE /v1/me once at a time for the session it began in, the client watched for a 409
// erase_in_progress from any route, and the one confirm.

import { describe, expect, it } from 'vitest';

import { ApiError } from '../../api/errors';
import { fakeServer, refused, type Answer } from '../../onboarding/__tests__/fake-server';
import { deleteAll } from '../api';
import { isConfirmed } from '../confirm';
import { createEraseStore } from '../erase-store';
import {
  afterAnswer,
  erase,
  ERASE_IDLE,
  isSending,
  showsDeleting,
  type EraseEvent,
  type EraseState,
} from '../machine';
import { watchErasing } from '../watch-client';

const DELETING: EraseState = { kind: 'deleting' };
const WAITING: EraseState = { kind: 'waiting' };
const FAILED: EraseState = { kind: 'failed', failure: 'network' };
const DELETED: EraseState = { kind: 'clearing', why: 'deleted' };
const ENDED: EraseState = { kind: 'clearing', why: 'ended' };
const STATES: readonly EraseState[] = [ERASE_IDLE, DELETING, FAILED, WAITING, DELETED, ENDED];

const api = (status: number, code?: string) =>
  new ApiError(status === 401 ? 'auth' : 'server', { status, code });
const failed = (error: unknown): EraseEvent => ({
  type: 'answered',
  answer: { ok: false, error },
});
const OK: EraseEvent = { type: 'answered', answer: { ok: true } };

describe('every answer to DELETE /v1/me', () => {
  it('204: the phone clears itself, as for a deleted account', () => {
    expect(afterAnswer({ ok: true })).toEqual(DELETED);
  });

  it('401: the ordinary ended session; the phone clears', () => {
    expect(afterAnswer({ ok: false, error: new ApiError('auth', { status: 401 }) })).toEqual(ENDED);
  });

  it('502, 503, no network: Deleting your data, with Try again', () => {
    expect(afterAnswer({ ok: false, error: api(502, 'automatos_unavailable') })).toEqual({
      kind: 'failed',
      failure: 'server',
    });
    expect(afterAnswer({ ok: false, error: api(502, 'server_error') })).toEqual({
      kind: 'failed',
      failure: 'server',
    });
    expect(afterAnswer({ ok: false, error: api(503, 'automatos_busy') })).toEqual({
      kind: 'failed',
      failure: 'busy',
    });
    expect(afterAnswer({ ok: false, error: new ApiError('network') })).toEqual(FAILED);
    expect(afterAnswer({ ok: false, error: new TypeError('fetch failed') })).toEqual(FAILED);
  });

  it('a limit is busy; anything else is a failure to try again', () => {
    expect(afterAnswer({ ok: false, error: new ApiError('limit', { status: 429 }) })).toEqual({
      kind: 'failed',
      failure: 'busy',
    });
    for (const status of [400, 403, 404, 409, 500]) {
      expect(afterAnswer({ ok: false, error: api(status) })).toEqual({
        kind: 'failed',
        failure: 'server',
      });
    }
  });
});

describe('the reducer, at every step', () => {
  it('confirm starts the call from idle only', () => {
    for (const state of STATES) {
      expect(erase(state, { type: 'confirm' })).toEqual(state === ERASE_IDLE ? DELETING : state);
    }
  });

  it('Try again sends the same call from a failure, or from a delete begun elsewhere', () => {
    for (const state of STATES) {
      const again = state === FAILED || state === WAITING;
      expect(erase(state, { type: 'retry' })).toEqual(again ? DELETING : state);
    }
  });

  it('an answer counts only while the call is on its way', () => {
    for (const state of STATES) {
      for (const event of [OK, failed(new ApiError('auth', { status: 401 })), failed(api(502))]) {
        const after = erase(state, event);
        if (state === DELETING) expect(after.kind).not.toBe('deleting');
        else expect(after).toEqual(state);
      }
    }
  });

  it('a 409 erase_in_progress from any route shows the same screen, from idle', () => {
    for (const state of STATES) {
      expect(erase(state, { type: 'erasingSeen' })).toEqual(state === ERASE_IDLE ? WAITING : state);
    }
  });

  it('shows "Deleting your data" in every state but idle, and no Try again while sending', () => {
    expect(STATES.map(showsDeleting)).toEqual([false, true, true, true, true, true]);
    expect(STATES.map(isSending)).toEqual([false, true, false, false, true, true]);
  });

  it('nothing is cleared before the 204 or the 401: only they reach clearing', () => {
    const reached = new Set<string>();
    const events: readonly EraseEvent[] = [
      { type: 'confirm' },
      { type: 'retry' },
      { type: 'erasingSeen' },
      failed(api(502)),
      failed(api(503)),
      failed(new ApiError('network')),
      failed(api(409, 'erase_in_progress')),
    ];
    for (const state of STATES.filter((each) => each.kind !== 'clearing')) {
      for (const event of events) reached.add(erase(state, event).kind);
    }
    expect(reached.has('clearing')).toBe(false);
  });
});

describe('the store sends the call', () => {
  const SESSION = 'sess-1';
  function store(answers: readonly Answer[]) {
    const remaining = [...answers];
    const server = fakeServer({});
    const calls: string[] = [];
    const made = createEraseStore(async () => {
      calls.push('DELETE /v1/me');
      const next = remaining.shift();
      if (next === undefined || next.status === 204) return;
      throw new ApiError(next.status === 401 ? 'auth' : 'server', { status: next.status });
    });
    return { made, client: server.client, calls };
  }

  it('confirm, then the 204: clearing', async () => {
    const { made, client, calls } = store([{ status: 204 }]);
    await made.send(SESSION, client);
    expect(made.get(SESSION)).toEqual(DELETED);
    expect(calls).toEqual(['DELETE /v1/me']);
  });

  it('a failure, then Try again sends the same call', async () => {
    const { made, client, calls } = store([{ status: 502 }, { status: 204 }]);
    await made.send(SESSION, client);
    expect(made.get(SESSION)).toEqual({ kind: 'failed', failure: 'server' });
    await made.send(SESSION, client);
    expect(made.get(SESSION)).toEqual(DELETED);
    expect(calls).toHaveLength(2);
  });

  it('never sends twice at once', async () => {
    const { made, client, calls } = store([{ status: 204 }]);
    await Promise.all([made.send(SESSION, client), made.send(SESSION, client)]);
    expect(calls).toHaveLength(1);
  });

  it('a delete begun elsewhere, then Try again', async () => {
    const { made, client, calls } = store([{ status: 401 }]);
    made.dispatch(SESSION, { type: 'erasingSeen' });
    expect(made.get(SESSION)).toEqual(WAITING);
    await made.send(SESSION, client);
    expect(made.get(SESSION)).toEqual(ENDED);
    expect(calls).toHaveLength(1);
  });

  it('holds the state for its session only, and tells its listeners', async () => {
    const { made, client } = store([{ status: 502 }]);
    let told = 0;
    const stop = made.subscribe(() => {
      told += 1;
    });
    await made.send(SESSION, client);
    stop();
    expect(told).toBe(2);
    expect(made.get('another-session')).toEqual(ERASE_IDLE);
  });

  it('the call itself is DELETE /v1/me with no body', async () => {
    const server = fakeServer({ 'DELETE /v1/me': { status: 204 } });
    await deleteAll(server.client);
    expect(server.calls()).toEqual(['DELETE /v1/me']);
    expect(server.bodies()).toEqual([undefined]);
  });
});

describe('the client, watched for a delete begun elsewhere', () => {
  it('tells the watcher on a 409 erase_in_progress from any route, and passes the error on', async () => {
    const server = fakeServer({ 'GET /v1/today': refused(409, 'erase_in_progress') });
    let seen = 0;
    const client = watchErasing(server.client, () => {
      seen += 1;
    });
    await expect(client.request({ method: 'GET', path: '/v1/today' })).rejects.toMatchObject({
      code: 'erase_in_progress',
    });
    await expect(client.stream({ method: 'GET', path: '/v1/today' })).rejects.toBeDefined();
    await expect(client.binary({ method: 'GET', path: '/v1/today' })).rejects.toBeDefined();
    expect(seen).toBe(3);
  });

  it('says nothing of any other refusal, and passes answers through', async () => {
    const server = fakeServer({
      'GET /v1/boards': refused(409, 'day_closed'),
      'DELETE /v1/me': { status: 204 },
    });
    let seen = 0;
    const client = watchErasing(server.client, () => {
      seen += 1;
    });
    await expect(client.request({ method: 'GET', path: '/v1/boards' })).rejects.toBeDefined();
    await expect(client.request({ method: 'DELETE', path: '/v1/me' })).resolves.toBeUndefined();
    expect(seen).toBe(0);
    expect(client.server).toBe(server.client.server);
  });
});

describe('the one confirm', () => {
  it('is the word typed, in any case, spaces at either end aside', () => {
    expect(isConfirmed('delete')).toBe(true);
    expect(isConfirmed('  DELETE ')).toBe(true);
    for (const typed of ['', 'delet', 'deleted', 'del ete', 'yes']) {
      expect(isConfirmed(typed)).toBe(false);
    }
  });
});
