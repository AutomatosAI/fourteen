// The chat, live (US-307): the stream's events (live-events.ts), its state (live-machine.ts: open,
// lost, waiting, closed, with a wait that has a random part), its read through the client
// (live-api.ts), who is answering (answering.ts), and the poll's schedule while it is up (poll.ts).

import { describe, expect, it } from 'vitest';

import { ApiError } from '../../api/errors';
import { STARTING } from '../../coaches/reply';
import {
  ANSWERING_MOST_MS,
  answeringShown,
  answeringWords,
  askedHere,
  NOBODY_ANSWERING,
  nextExpiry,
  withAnswering,
} from '../answering';
import { LIVE_IDLE_MS, LIVE_MOST_MS, liveRetryable, readLive } from '../live-api';
import { liveChunks, liveEventOf, type LiveEvent } from '../live-events';
import {
  FIRST_WAIT_MS,
  isLiveUp,
  LIVE_CLOSED,
  liveWaitMs,
  MOST_WAIT_MS,
  nextLive,
  STEADY_MS,
  wasSteady,
  type LiveInput,
  type LiveState,
} from '../live-machine';
import { LIVE_POLL_MS, nextPollWait, POLL_MOST_MS, POLL_MS } from '../poll';
import { chatRoutes } from '../routes';

const run = (inputs: readonly LiveInput[], from: LiveState = LIVE_CLOSED): LiveState =>
  inputs.reduce(nextLive, from);

describe('the live stream’s events', () => {
  it('reads `changed` and `answering`, drops keep-alives, other events and unknown coaches', () => {
    const events: LiveEvent[] = [];
    const take = liveChunks((event) => events.push(event));
    take('event: changed\ndata: {}\n\n: keep\n\nevent: answering\ndata: {"coach":"chef","on":tr');
    take(
      'ue}\n\nevent: answering\ndata: {"coach":"someone","on":true}\n\nevent: other\ndata: {}\n\n',
    );
    take('event: answering\ndata: {"coach":"chef","on":false}\n\n');
    expect(events).toEqual([
      { kind: 'changed' },
      { kind: 'answering', coach: 'chef', on: true },
      { kind: 'answering', coach: 'chef', on: false },
    ]);
    expect(liveEventOf({ event: 'answering', data: { coach: 'chef' } })).toBeNull();
  });

  it('ends the stream on an event, whole or held, over the line cap', () => {
    const take = liveChunks(() => undefined);
    expect(() => take(`event: changed\ndata: ${'x'.repeat(1024 * 1024 + 1)}`)).toThrow(ApiError);
  });
});

describe('the live stream’s state', () => {
  it('opens while the chat is on screen, and is up once the server answers', () => {
    const opening = run([{ type: 'show' }]);
    expect(opening.status).toBe('opening');
    expect(isLiveUp(opening)).toBe(false);
    expect(isLiveUp(run([{ type: 'opened' }], opening))).toBe(true);
  });

  it('closes at once when the chat leaves the screen or the app goes to the back, whatever it was doing', () => {
    for (const inputs of [
      [],
      [{ type: 'opened' }],
      [{ type: 'failed', retry: true, steady: false }],
    ] as LiveInput[][]) {
      const state = run([{ type: 'show' }, ...inputs, { type: 'hide' }]);
      expect(state.status).toBe('closed');
    }
  });

  it('waits after an end or a failure, then opens a new stream', () => {
    const ended = run([{ type: 'show' }, { type: 'opened' }, { type: 'ended', steady: true }]);
    expect(ended).toMatchObject({ status: 'waiting', failures: 0 });
    const again = run([{ type: 'waited' }], ended);
    expect(again.status).toBe('opening');
    expect(again.opens).toBe(ended.opens + 1);
    const failed = run(
      [
        { type: 'failed', retry: true, steady: false },
        { type: 'waited' },
        { type: 'failed', retry: true, steady: false },
      ],
      again,
    );
    expect(failed).toMatchObject({ status: 'waiting', failures: 2 });
  });

  it('waits longer each time a stream ends soon after it opened (a third phone), until one stays up', () => {
    const short: LiveInput[] = [
      { type: 'opened' },
      { type: 'ended', steady: false },
      { type: 'waited' },
    ];
    const tugging = run([{ type: 'show' }, ...short, ...short, ...short]);
    expect(tugging).toMatchObject({ status: 'opening', failures: 3 });
    const stayed = run([{ type: 'opened' }, { type: 'ended', steady: true }], tugging);
    expect(stayed).toMatchObject({ status: 'waiting', failures: 0 });
    const cut = run([{ type: 'opened' }, { type: 'failed', retry: true, steady: true }], tugging);
    expect(cut).toMatchObject({ status: 'waiting', failures: 1 });
    expect(wasSteady(null, 1_000_000)).toBe(false);
    expect(wasSteady(1_000, 1_000 + STEADY_MS - 1)).toBe(false);
    expect(wasSteady(1_000, 1_000 + STEADY_MS)).toBe(true);
  });

  it('stays refused (no group, no consent, deleting) until the chat comes back on screen', () => {
    const refused = run([{ type: 'show' }, { type: 'failed', retry: false, steady: false }]);
    expect(refused.status).toBe('refused');
    expect(run([{ type: 'show' }, { type: 'waited' }], refused).status).toBe('refused');
    expect(run([{ type: 'hide' }, { type: 'show' }], refused).status).toBe('opening');
  });

  it('waits 1 to 3 s at first, doubling after each failure to 30 s, spread by its random part', () => {
    const at = (failures: number) => ({ status: 'waiting' as const, failures, opens: 1 });
    expect(liveWaitMs(at(0), 0)).toBe(FIRST_WAIT_MS / 2);
    expect(liveWaitMs(at(0), 0.999)).toBeLessThan(FIRST_WAIT_MS * 1.5);
    expect(liveWaitMs(at(1), 0.5)).toBe(FIRST_WAIT_MS);
    expect(liveWaitMs(at(2), 0.5)).toBe(FIRST_WAIT_MS * 2);
    expect(liveWaitMs(at(9), 0.5)).toBe(MOST_WAIT_MS);
    expect(new Set([0.1, 0.4, 0.7].map((random) => liveWaitMs(at(0), random))).size).toBe(3);
  });

  it('retries a cut-off stream, a 5xx and a limit, and never no group, consent or deleting', () => {
    expect(liveRetryable(new ApiError('network'))).toBe(true);
    expect(liveRetryable(new ApiError('stream'))).toBe(true);
    expect(liveRetryable(new ApiError('server', { status: 503 }))).toBe(true);
    expect(liveRetryable(new ApiError('limit', { status: 429 }))).toBe(true);
    for (const error of [
      new ApiError('not_found', { status: 404, code: 'no_group' }),
      new ApiError('forbidden', { status: 403, code: 'consent_required' }),
      new ApiError('conflict', { status: 409, code: 'erase_in_progress' }),
      new ApiError('auth', { status: 401 }),
    ]) {
      expect(liveRetryable(error)).toBe(false);
    }
  });
});

describe('reading the stream', () => {
  it('opens the live route with its limits, says it is up, and hands on each event', async () => {
    const asked: unknown[] = [];
    const events: LiveEvent[] = [];
    let opened = 0;
    const client = {
      stream: (route: unknown, options: unknown) => {
        asked.push(route, options);
        return Promise.resolve({
          status: 200,
          header: () => null,
          bytes: () => Promise.reject(new Error('not read whole')),
          chunks: async function* () {
            yield 'event: changed\ndata: {}\n\n';
            yield 'event: answering\ndata: {"coach":"auto","on":true}\n\n';
          },
        });
      },
    };
    const signal = new AbortController().signal;
    await readLive(client, {
      signal,
      onOpen: () => (opened += 1),
      onEvent: (event) => events.push(event),
    });
    expect(asked).toEqual([
      chatRoutes.live,
      { signal, idleTimeoutMs: LIVE_IDLE_MS, maxDurationMs: LIVE_MOST_MS },
    ]);
    expect(opened).toBe(1);
    expect(events).toEqual([{ kind: 'changed' }, { kind: 'answering', coach: 'auto', on: true }]);
    expect(LIVE_IDLE_MS).toBeGreaterThan(3 * 20_000);
    expect(LIVE_MOST_MS).toBeGreaterThan(15 * 60_000);
  });
});

describe('who is answering', () => {
  const now = 1_000_000;

  it('shows a coach from on until off, or for 3 minutes at most', () => {
    const on = withAnswering(NOBODY_ANSWERING, { kind: 'answering', coach: 'chef', on: true }, now);
    expect(answeringShown(on, now + 1000, new Set())).toEqual(['chef']);
    expect(answeringShown(on, now + ANSWERING_MOST_MS, new Set())).toEqual([]);
    expect(nextExpiry(on, now)).toBe(now + ANSWERING_MOST_MS);
    const off = withAnswering(on, { kind: 'answering', coach: 'chef', on: false }, now + 5);
    expect(answeringShown(off, now + 10, new Set())).toEqual([]);
    expect(withAnswering(on, { kind: 'changed' }, now)).toBe(on);
  });

  it('never shows it to the person whose own post is sending to that coach or shows its reply coming', () => {
    const state = withAnswering(
      withAnswering(NOBODY_ANSWERING, { kind: 'answering', coach: 'chef', on: true }, now),
      { kind: 'answering', coach: 'trainer', on: true },
      now + 1,
    );
    const sending = askedHere({
      pending: [
        {
          localId: 'p-1',
          text: 'Chef?',
          failed: false,
          mentions: [{ type: 'coach', coach: 'chef' }],
        },
      ],
      live: [],
    });
    expect(answeringShown(state, now + 2, sending)).toEqual(['trainer']);
    const streaming = askedHere({
      pending: [],
      live: [{ key: 'p-1:0', coach: 'trainer', reply: STARTING, itemId: null, endedAt: null }],
    });
    expect(answeringShown(state, now + 2, streaming)).toEqual(['chef']);
    const failed = askedHere({
      pending: [
        {
          localId: 'p-2',
          text: 'Chef?',
          failed: true,
          mentions: [{ type: 'coach', coach: 'chef' }],
        },
      ],
      live: [],
    });
    expect(answeringShown(state, now + 2, failed)).toEqual(['chef', 'trainer']);
  });

  it('says it in words', () => {
    expect(answeringWords([])).toBeNull();
    expect(answeringWords(['chef'])).toBe('Chef is answering…');
    expect(answeringWords(['chef', 'auto'])).toBe('Chef and Auto are answering…');
  });
});

describe('the poll while the stream is up', () => {
  it('reads once a minute, and every 5 s as before while it is not', () => {
    expect(LIVE_POLL_MS).toBe(60_000);
    expect(nextPollWait(LIVE_POLL_MS, 'ok', LIVE_POLL_MS)).toBe(LIVE_POLL_MS);
    expect(nextPollWait(LIVE_POLL_MS, 'failed', LIVE_POLL_MS)).toBe(POLL_MOST_MS);
    expect(nextPollWait(POLL_MS, 'ok')).toBe(POLL_MS);
  });
});
