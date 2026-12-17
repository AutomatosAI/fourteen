// Steps and distance shared with the group, on the phone: the one request carries the week and its
// total alone, for the kind named (and `start` only on the person's own tap); the week's total is
// read from the store over the season week's days to today, never a single day or session; turning
// a kind on, off and keeping it up to date, with what each refusal does; the sharing PUT never
// carries the two switches.

import { describe, expect, it, vi } from 'vitest';

import { createApiClient } from '../../api/client';
import { ApiError } from '../../api/errors';
import { fakeTransport, jsonReply, reply, SERVER } from '../../api/__tests__/fake-transport';
import { fakePort, workout } from '../../health/__tests__/fake-port';
import { ALWAYS_LIVE } from '../../session/generation';
import { SharingSchema, sharingBody } from '../../sharing/schemas';
import { deleteActivityShare, putActivityShare } from '../api';
import { startShare, stopShare, updateShare, type ActivityPorts } from '../sync';
import { daysSoFar, weekTotal, type TotalContext } from '../week-total';

const WEEK = Object.freeze({ startsOn: '2027-01-18', endsOn: '2027-01-24' });
const TODAY = '2027-01-20';
const refusal = (status: number, code: string) =>
  new ApiError(status === 403 ? 'forbidden' : 'conflict', { status, code });

const ctx = (port: TotalContext['port'], live = true): TotalContext => ({
  port,
  today: TODAY,
  nowMs: new Date(2027, 0, 20, 21).getTime(),
  live: () => live,
});

describe('the one request', () => {
  it('carries the week and its total alone, `start` only when asked, for the kind named', async () => {
    const transport = fakeTransport((request) =>
      request.method === 'PUT'
        ? jsonReply(200, { kind: 'steps', week: WEEK.startsOn, total: 41300 })
        : reply(204),
    );
    const client = createApiClient({ server: SERVER, getToken: async () => 't', transport });
    const total = { week: WEEK.startsOn, total: 41300 };
    expect(await putActivityShare(client, 'steps', total)).toEqual({ kind: 'steps', ...total });
    await putActivityShare(client, 'steps', total, { start: true });
    await deleteActivityShare(client, 'distance');
    const [update, start, stop] = transport.calls;
    expect(new URL(String(update?.url)).pathname).toBe('/v1/me/activity-share/steps');
    expect(JSON.parse(String(update?.body))).toEqual(total);
    expect(JSON.parse(String(start?.body))).toEqual({ ...total, start: true });
    expect(stop?.method).toBe('DELETE');
    expect(new URL(String(stop?.url)).pathname).toBe('/v1/me/activity-share/distance');
    expect(stop?.body).toBeUndefined();
  });

  it('refuses an answer out of range', async () => {
    const transport = fakeTransport(() =>
      jsonReply(200, { kind: 'steps', week: WEEK.startsOn, total: -4 }),
    );
    const client = createApiClient({ server: SERVER, getToken: async () => 't', transport });
    await expect(
      putActivityShare(client, 'steps', { week: WEEK.startsOn, total: 1 }),
    ).rejects.toBeDefined();
  });

  it('the sharing PUT never carries the two switches the server answers', () => {
    const sharing = SharingSchema.parse({
      checkIns: true,
      dryDays: true,
      tellOnCheckIn: true,
      steps: true,
      distance: false,
    });
    expect(sharing).toMatchObject({ steps: true, distance: false });
    expect(sharingBody(sharing)).toEqual({ checkIns: true, dryDays: true, tellOnCheckIn: true });
    expect(
      SharingSchema.parse({ checkIns: true, dryDays: true, tellOnCheckIn: true }).steps,
    ).toBeUndefined();
  });
});

describe('the week’s total, read from the store', () => {
  it('covers the season week’s days to today, and none before it begins', () => {
    expect(daysSoFar(WEEK, TODAY)).toEqual(['2027-01-18', '2027-01-19', '2027-01-20']);
    expect(daysSoFar(WEEK, '2027-01-30')).toHaveLength(7);
    expect(daysSoFar(WEEK, '2027-01-17')).toEqual([]);
  });

  it('steps: the sum of the week’s days so far', async () => {
    const steps = [
      { day: '2027-01-17', value: 9999 },
      { day: '2027-01-18', value: 5000 },
      { day: '2027-01-20', value: 1200 },
    ];
    expect(await weekTotal('steps', WEEK, ctx(fakePort({ steps })))).toEqual({
      week: WEEK.startsOn,
      total: 6200,
    });
  });

  it('distance: the metres of the week’s sessions that have one, whole', async () => {
    const port = fakePort({
      workouts: [
        workout('before', { day: 17, hour: 8 }, 30, 'run'),
        workout('a', { day: 18, hour: 8 }, 30, 'run'),
        workout('b', { day: 19, hour: 8 }, 30, 'walk'),
        workout('c', { day: 20, hour: 8 }, 30),
      ],
      distances: { before: 9000, a: 5230.4, b: 2100 },
    });
    expect(await weekTotal('distance', WEEK, ctx(port))).toEqual({
      week: WEEK.startsOn,
      total: 7330,
    });
  });

  it('nothing when the store does not allow it, holds none, fails, or the person left', async () => {
    const steps = [{ day: TODAY, value: 10 }];
    const refused = fakePort({ steps });
    refused.allowed.delete('steps');
    expect(await weekTotal('steps', WEEK, ctx(refused))).toBeNull();
    expect(await weekTotal('steps', WEEK, ctx(fakePort()))).toBeNull();
    expect(await weekTotal('distance', WEEK, ctx(fakePort()))).toBeNull();
    expect(await weekTotal('steps', WEEK, ctx(fakePort({ steps }), false))).toBeNull();
    const failing = {
      ...fakePort(),
      stepsByDay: async () => Promise.reject(new TypeError('gone')),
    };
    expect(await weekTotal('steps', WEEK, ctx(failing))).toBeNull();
  });
});

function ports(put: () => Promise<unknown>, total: number | null = 41300) {
  const noted: [string, boolean][] = [];
  const sent: [string, unknown, boolean][] = [];
  const shared: ActivityPorts = {
    total: async () => (total === null ? null : { week: WEEK.startsOn, total }),
    put: async (kind, body, start) => {
      sent.push([kind, body, start]);
      return (await put()) as never;
    },
    stop: vi.fn(async () => undefined),
    note: (kind, on) => noted.push([kind, on]),
    live: ALWAYS_LIVE,
  };
  return { shared, noted, sent };
}

const answered = async () => ({ kind: 'steps', week: WEEK.startsOn, total: 41300 });

describe('turning a kind on and off', () => {
  it('on: the week’s total with start, then the switch shows on', async () => {
    const { shared, noted, sent } = ports(answered);
    expect(await startShare(shared, 'steps', WEEK)).toEqual({ kind: 'on', total: 41300 });
    expect(sent).toEqual([['steps', { week: WEEK.startsOn, total: 41300 }, true]]);
    expect(noted).toEqual([['steps', true]]);
  });

  it('sends nothing without a figure, and says what the server refused', async () => {
    const none = ports(answered, null);
    expect(await startShare(none.shared, 'steps', WEEK)).toEqual({ kind: 'noFigure' });
    expect(none.sent).toEqual([]);
    const consent = ports(async () => Promise.reject(refusal(403, 'activity_consent_required')));
    expect(await startShare(consent.shared, 'distance', WEEK)).toEqual({ kind: 'consent' });
    expect(consent.noted).toEqual([]);
    const closed = ports(async () => Promise.reject(refusal(409, 'week_closed')));
    expect(await startShare(closed.shared, 'steps', WEEK)).toEqual({ kind: 'closed' });
  });

  it('off: the DELETE first, and the switch stays on when it fails', async () => {
    const { shared, noted } = ports(answered);
    expect(await stopShare(shared, 'distance')).toBe('stopped');
    expect(noted).toEqual([['distance', false]]);
    const failing = ports(answered);
    const broken = {
      ...failing.shared,
      stop: async () => Promise.reject(new TypeError('offline')),
    };
    expect(await stopShare(broken, 'distance')).toBe('failed');
    expect(failing.noted).toEqual([]);
  });
});

describe('keeping a kind up to date', () => {
  it('sends a changed total without start, and never the same one twice', async () => {
    const { shared, sent } = ports(answered);
    expect(await updateShare(shared, 'steps', WEEK, null)).toEqual({
      outcome: 'sent',
      sent: 41300,
    });
    expect(sent).toEqual([['steps', { week: WEEK.startsOn, total: 41300 }, false]]);
    expect(await updateShare(shared, 'steps', WEEK, 41300)).toEqual({
      outcome: 'none',
      sent: 41300,
    });
    expect(sent).toHaveLength(1);
  });

  it('turns the switch off on not_sharing, lets a closed week be, and tries anything else again', async () => {
    const gone = ports(async () => Promise.reject(refusal(409, 'not_sharing')));
    expect((await updateShare(gone.shared, 'steps', WEEK, null)).outcome).toBe('settled');
    expect(gone.noted).toEqual([['steps', false]]);
    const closed = ports(async () => Promise.reject(refusal(409, 'week_closed')));
    expect((await updateShare(closed.shared, 'steps', WEEK, null)).outcome).toBe('settled');
    expect(closed.noted).toEqual([]);
    const offline = ports(async () => Promise.reject(new TypeError('offline')));
    expect(await updateShare(offline.shared, 'steps', WEEK, 12)).toEqual({
      outcome: 'retry',
      sent: 12,
    });
  });
});
