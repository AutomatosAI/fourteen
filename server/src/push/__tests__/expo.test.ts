// The Expo client against a fake fetch: the two routes, chunks of 100 and 1000, the bearer only when
// an access token is set, no redirect followed, tickets and receipts read (DeviceNotRegistered is
// `gone`), and every failure one kind with no address, token or body in its message. Also the quiet
// hours window, across midnight included, and the reports webhook.

import { describe, expect, it } from 'vitest';

import { createWebhook, WebhookError } from '../../safety/webhook.js';
import {
  createExpo,
  PUSH_CHANNEL_ID,
  PUSH_PRIORITY,
  PushError,
  RECEIPTS_CHUNK,
  SEND_CHUNK,
  type ExpoMessage,
  type PushFetch,
} from '../expo.js';
import { inQuietHours } from '../rules.js';

type Call = Readonly<{ url: string; init: RequestInit; body: unknown }>;

const ACCESS = ['expo', 'access', 'MARK'].join('-');
const URL_BASE = 'https://push.example.test/--/api/v2/push/';

function fetchAnswering(answer: (call: Call) => Response | Promise<Response>): { fetch: PushFetch; calls: Call[] } {
  const calls: Call[] = [];
  return {
    calls,
    fetch: (url, init) => {
      const call = { url, init, body: JSON.parse(typeof init.body === 'string' ? init.body : 'null') as unknown };
      calls.push(call);
      return Promise.resolve(answer(call));
    },
  };
}

const ok = (value: unknown): Response => new Response(JSON.stringify(value), { status: 200 });
const message = (n: number): ExpoMessage => ({
  to: `ExponentPushToken[t${n}]`,
  title: 'G',
  body: 'B',
  data: { kind: 'message', groupId: 'g' },
  channelId: PUSH_CHANNEL_ID,
  priority: PUSH_PRIORITY,
});

describe('createExpo', () => {
  it('sends in chunks of 100 with the bearer, follows no redirect, and reads each ticket in order', async () => {
    const fake = fetchAnswering((call) => {
      const sent = call.body as ExpoMessage[];
      return ok({
        data: sent.map((one, index) =>
          index === 0 && one.to.endsWith('[t0]')
            ? { status: 'error', details: { error: 'DeviceNotRegistered' } }
            : index === 1
              ? { status: 'error', details: { error: 'MessageRateExceeded' } }
              : { status: 'ok', id: `id-${one.to.slice(18, -1)}` },
        ),
      });
    });
    const expo = createExpo({ url: URL_BASE, accessToken: ACCESS, fetch: fake.fetch });
    const tickets = await expo.send(Array.from({ length: SEND_CHUNK + 1 }, (_, n) => message(n)));
    expect(fake.calls.map((call) => [call.url, (call.body as unknown[]).length])).toEqual([
      ['https://push.example.test/--/api/v2/push/send', SEND_CHUNK],
      ['https://push.example.test/--/api/v2/push/send', 1],
    ]);
    expect(new Headers(fake.calls[0]?.init.headers).get('authorization')).toBe(`Bearer ${ACCESS}`);
    expect(fake.calls[0]?.init.redirect).toBe('error');
    expect((fake.calls[0]?.body as ExpoMessage[])[0]).toMatchObject({ channelId: 'group', priority: 'high' });
    expect(tickets.slice(0, 3)).toEqual([
      { kind: 'gone', token: 'ExponentPushToken[t0]' },
      { kind: 'error', token: 'ExponentPushToken[t1]' },
      { kind: 'ok', token: 'ExponentPushToken[t2]', id: 'id-t2' },
    ]);
    expect(tickets).toHaveLength(SEND_CHUNK + 1);
  });

  it('reads receipts in chunks of 1000 with no bearer when no token is set', async () => {
    const fake = fetchAnswering((call) => {
      const { ids } = call.body as { ids: string[] };
      return ok({ data: { [ids[0] ?? '']: { status: 'error', details: { error: 'DeviceNotRegistered' } }, [ids[1] ?? '']: { status: 'ok' } } });
    });
    const expo = createExpo({ url: URL_BASE, accessToken: null, fetch: fake.fetch });
    const found = await expo.receipts(Array.from({ length: RECEIPTS_CHUNK + 2 }, (_, n) => `r${n}`));
    expect(fake.calls.map((call) => (call.body as { ids: string[] }).ids.length)).toEqual([RECEIPTS_CHUNK, 2]);
    expect(new Headers(fake.calls[0]?.init.headers).has('authorization')).toBe(false);
    expect([...found]).toEqual([
      ['r0', 'gone'],
      ['r1', 'ok'],
      ['r1000', 'gone'],
      ['r1001', 'ok'],
    ]);
  });

  it('fails with one kind and nothing else: refused, unreadable, network and timeout', async () => {
    const failing = async (answer: () => Response | Promise<Response>, timeoutMs?: number): Promise<PushError> => {
      const expo = createExpo({ url: URL_BASE, accessToken: ACCESS, fetch: () => Promise.resolve(answer()), ...(timeoutMs === undefined ? {} : { timeoutMs }) });
      const error = await expo.send([message(1)]).catch((caught: unknown) => caught);
      expect(error).toBeInstanceOf(PushError);
      expect(String((error as Error).message)).not.toMatch(/MARK|ExponentPushToken|push\.example/);
      return error as PushError;
    };
    expect(await failing(() => new Response('MARK', { status: 429 }))).toMatchObject({ kind: 'refused', status: 429 });
    expect(await failing(() => new Response('not json', { status: 200 }))).toMatchObject({ kind: 'unreadable' });
    expect(await failing(() => ok({ data: [] }))).toMatchObject({ kind: 'unreadable' });
    expect(await failing(() => ok({ data: [{ status: 'ok', id: 'bad id!' }] }))).toMatchObject({ kind: 'unreadable' });
    expect(await failing(() => Promise.reject(new Error('MARK')))).toMatchObject({ kind: 'network', status: null });
    const expo = createExpo({
      url: URL_BASE,
      accessToken: null,
      timeoutMs: 5,
      fetch: (_url, init) => new Promise((_resolve, reject) => init.signal?.addEventListener('abort', () => reject(new Error('aborted')))),
    });
    await expect(expo.send([message(1)])).rejects.toMatchObject({ kind: 'timeout' });
  });
});

describe('inQuietHours', () => {
  it('takes from up to (not including) to, across midnight too, and nothing for no window', () => {
    const across = { from: 22 * 60, to: 7 * 60 };
    expect([21 * 60 + 59, 22 * 60, 0, 6 * 60 + 59, 7 * 60].map((minutes) => inQuietHours(across, minutes))).toEqual([false, true, true, true, false]);
    const day = { from: 13 * 60, to: 14 * 60 };
    expect([12 * 60 + 59, 13 * 60, 14 * 60].map((minutes) => inQuietHours(day, minutes))).toEqual([false, true, false]);
    expect(inQuietHours(null, 0)).toBe(false);
  });
});

describe('createWebhook', () => {
  const notice = { reportId: 'r-1', kind: 'message', reason: 'other', time: '2027-01-12T10:00:00.000Z' } as const;
  const HOOK = 'https://hooks.example.test/reports?key=MARK';

  it('posts the notice alone, and follows no redirect', async () => {
    const fake = fetchAnswering(() => new Response(null, { status: 204 }));
    await createWebhook(HOOK, fake.fetch).post(notice);
    expect(fake.calls.map((call) => [call.url, call.body, call.init.redirect])).toEqual([[HOOK, notice, 'error']]);
  });

  it('fails with its kind, never the address', async () => {
    const refused = await createWebhook(HOOK, () => Promise.resolve(new Response('', { status: 500 }))).post(notice).catch((error: unknown) => error);
    expect(refused).toBeInstanceOf(WebhookError);
    expect(refused).toMatchObject({ kind: 'refused', status: 500 });
    expect((refused as Error).message).not.toContain('MARK');
    const down = await createWebhook(HOOK, () => Promise.reject(new Error(HOOK))).post(notice).catch((error: unknown) => error);
    expect(down).toMatchObject({ kind: 'network', status: null });
    const slow = createWebhook(
      HOOK,
      (_url, init) => new Promise((_resolve, reject) => init.signal?.addEventListener('abort', () => reject(new Error('aborted')))),
      5,
    );
    await expect(slow.post(notice)).rejects.toMatchObject({ kind: 'timeout' });
  });
});
