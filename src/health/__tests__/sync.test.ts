// Workouts found in Health, sent once (sync.ts) over a fake store and a fake server: what is
// counted, what is remembered as sent, and when the run stops.

import { describe, expect, it } from 'vitest';

import { createApiClient } from '../../api/client';
import { fakeTransport, jsonReply, reply, SERVER } from '../../api/__tests__/fake-transport';
import { memoryStorage } from '../../storage/encrypted-storage';
import { readSent, rememberSent, SENT_MOST, syncWorkouts } from '../sync';
import { fakePort, workout } from './fake-port';

const NOW = new Date(2027, 0, 17, 20, 0).getTime();
const TODAY = workout('today', { day: 17, hour: 18, minute: 10 }, 52);
const YESTERDAY = workout('yesterday', { day: 16, hour: 7 }, 30, 'run');

type Answer = Readonly<{ status: number; body?: unknown }> | 'network';

function checkIn(at: Date, minutes: number, type: string, source = 'health') {
  const date = `2027-01-${String(at.getDate()).padStart(2, '0')}`;
  return { checkIn: { date, startedAt: at.toISOString(), minutes, type, source } };
}

const refusal = (status: number, code: string) => ({
  status,
  body: { error: { code, message: 'for the log', requestId: 'r-1' } },
});

/** A server answering each POST in turn from the list. */
function server(answers: readonly Answer[]) {
  let next = 0;
  const transport = fakeTransport(() => {
    const answer = answers[next] ?? { status: 500 };
    next += 1;
    if (answer === 'network') throw new TypeError('Network request failed');
    return answer.body === undefined ? reply(answer.status) : jsonReply(answer.status, answer.body);
  });
  const client = createApiClient({ server: SERVER, getToken: async () => 'token', transport });
  const bodies = () => transport.calls.map((call) => JSON.parse(String(call.body)) as unknown);
  return { client, bodies };
}

async function run(answers: readonly Answer[], options: { sent?: string[] } = {}) {
  const store = memoryStorage();
  if (options.sent) rememberSent(store, options.sent);
  const fake = server(answers);
  const port = fakePort({ workouts: [YESTERDAY, TODAY] });
  const result = await syncWorkouts({
    port,
    store,
    client: fake.client,
    nowMs: NOW,
    yesterdayOpen: true,
    daysWithSession: new Set(),
  });
  return { result, sent: [...readSent(store)], bodies: fake.bodies(), port };
}

describe('sending workouts found in Health', () => {
  it('reads from the start of yesterday to now, and sends with source "health"', async () => {
    const { port, bodies } = await run([
      { status: 201, body: checkIn(YESTERDAY.startedAt, 30, 'run') },
      { status: 201, body: checkIn(TODAY.startedAt, 52, 'strength') },
    ]);
    expect(port.ranges[0]?.from).toEqual(new Date(2027, 0, 16));
    expect(port.ranges[0]?.to).toEqual(new Date(NOW));
    expect(bodies).toEqual([
      { startedAt: YESTERDAY.startedAt.toISOString(), minutes: 30, type: 'run', source: 'health' },
      { startedAt: TODAY.startedAt.toISOString(), minutes: 52, type: 'strength', source: 'health' },
    ]);
  });

  it('201: counted, the last one shown, and both remembered', async () => {
    const { result, sent } = await run([
      { status: 201, body: checkIn(YESTERDAY.startedAt, 30, 'run') },
      { status: 201, body: checkIn(TODAY.startedAt, 52, 'strength') },
    ]);
    expect(result.counted?.workoutId).toBe('today');
    expect(result.sent).toBe(2);
    expect(sent).toEqual(['yesterday', 'today']);
  });

  it('200 with the day’s other check-in: not an error, not counted, remembered', async () => {
    const other = new Date(2027, 0, 17, 7, 0);
    const { result, sent } = await run([
      { status: 201, body: checkIn(YESTERDAY.startedAt, 30, 'run') },
      { status: 200, body: checkIn(other, 45, 'walk', 'manual') },
    ]);
    expect(result.counted?.workoutId).toBe('yesterday');
    expect(sent).toEqual(['yesterday', 'today']);
  });

  it('a refusal (day_closed) is remembered and never sent again; the run goes on', async () => {
    const { result, sent } = await run([
      refusal(409, 'day_closed'),
      { status: 201, body: checkIn(TODAY.startedAt, 52, 'strength') },
    ]);
    expect(result.counted?.workoutId).toBe('today');
    expect(sent).toEqual(['yesterday', 'today']);
  });

  it('session_not_finished is not remembered: it goes again later', async () => {
    const { sent } = await run([
      refusal(409, 'session_not_finished'),
      { status: 201, body: checkIn(TODAY.startedAt, 52, 'strength') },
    ]);
    expect(sent).toEqual(['today']);
  });

  it('the server not reached, failing, or a limit: nothing remembered, the run stops', async () => {
    for (const first of ['network', { status: 503 }, refusal(429, 'rate_limited')] as const) {
      const { result, sent, bodies } = await run([first]);
      expect(result).toEqual({ counted: null, sent: 0 });
      expect(sent).toEqual([]);
      expect(bodies).toHaveLength(1);
    }
  });

  it('a workout already sent is not sent again', async () => {
    const { bodies } = await run(
      [{ status: 201, body: checkIn(TODAY.startedAt, 52, 'strength') }],
      {
        sent: ['yesterday'],
      },
    );
    expect(bodies).toHaveLength(1);
  });
});

describe('what the phone remembers', () => {
  it('keeps the newest, at most SENT_MOST', () => {
    const store = memoryStorage();
    rememberSent(
      store,
      Array.from({ length: SENT_MOST }, (_, index) => `w-${index}`),
    );
    rememberSent(store, ['w-0', 'new']);
    const sent = [...readSent(store)];
    expect(sent).toHaveLength(SENT_MOST);
    expect(sent.at(-1)).toBe('new');
    expect(sent.at(-2)).toBe('w-0');
    expect(sent).not.toContain('w-1');
  });
});
