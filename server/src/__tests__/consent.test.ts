// POST /v1/consent: the server's record first, then Automatos's; 409 for a stale wording; 502
// automatos_unavailable with the server's record kept, finished by the same call; safe to send
// twice; and nothing of the key or of what Automatos answered reaches the app or the logs.

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { hangs, json } from '../automatos/__tests__/support/fake-core.js';
import { CURRENT_CONSENT_VERSION } from '../consent/store.js';
import { MESSAGES } from '../strings.js';
import { AUTOMATOS_URL, errorOf, harness, RETENTION_DAYS, TEST_SERVER_KEY, type Harness } from './support/harness.js';
import { signedUp, type Someone } from './support/people.js';
import { testDb, type TestDb } from './support/pglite-db.js';

let db: TestDb;

beforeAll(async () => {
  db = await testDb();
});
afterAll(() => db.close());

const agree = (h: Harness, someone: Someone, payload: unknown = { version: CURRENT_CONSENT_VERSION }) =>
  h.request({ method: 'POST', url: '/v1/consent', headers: someone.headers, payload: payload as object });

const consentRows = async (personId: string) =>
  (await db.query('SELECT version, agreed_at, automatos_recorded_at FROM consents WHERE person_id = $1', [personId]))
    .rows;

const meConsent = async (h: Harness, someone: Someone) =>
  (await h.request({ method: 'GET', url: '/v1/me', headers: someone.headers })).json<{ consent: unknown }>().consent;

describe('POST /v1/consent', () => {
  it('records the consent here, then in Automatos with the retention, and answers agreed', async () => {
    const h = await harness(db);
    const sam = await signedUp(h);
    const answer = await agree(h, sam);
    expect(answer.statusCode).toBe(200);
    expect(answer.json()).toEqual({ agreed: true, version: CURRENT_CONSENT_VERSION });
    expect(h.core.calls()).toHaveLength(1);
    expect(h.core.calls()[0]).toMatchObject({
      url: `${AUTOMATOS_URL}/api/memory/end-users/${encodeURIComponent(sam.id)}`,
      method: 'PUT',
      body: { consent: true, retention_days: RETENTION_DAYS },
    });
    const [row] = await consentRows(sam.id);
    expect(row).toMatchObject({ version: CURRENT_CONSENT_VERSION });
    expect(row?.automatos_recorded_at).toBeInstanceOf(Date);
    expect(await meConsent(h, sam)).toEqual({ agreed: true, version: CURRENT_CONSENT_VERSION, current: CURRENT_CONSENT_VERSION, photos: true, health: true, activity: false, more: false, shared: false });
    expect(h.logs.some((line) => line.includes('"event":"consent.recorded"'))).toBe(true);
  });

  it('makes the person when this is their first call', async () => {
    const h = await harness(db);
    const { token } = h.clerk.signUp();
    const answer = await h.request({
      method: 'POST',
      url: '/v1/consent',
      headers: { authorization: `Bearer ${token}` },
      payload: { version: CURRENT_CONSENT_VERSION },
    });
    expect(answer.statusCode).toBe(200);
    expect(h.logs.some((line) => line.includes('"event":"person.created"'))).toBe(true);
  });

  it('is safe to send twice: one record, the first time kept, Automatos asked once', async () => {
    const h = await harness(db);
    const sam = await signedUp(h);
    await agree(h, sam);
    const firstAgreed = (await consentRows(sam.id))[0]?.agreed_at as Date;
    h.clock.now = new Date(h.clock.now.getTime() + 60_000);
    const again = await agree(h, sam);
    expect(again.json()).toEqual({ agreed: true, version: CURRENT_CONSENT_VERSION });
    const rows = await consentRows(sam.id);
    expect(rows).toHaveLength(1);
    expect(rows[0]?.agreed_at).toEqual(firstAgreed);
    expect(h.core.calls()).toHaveLength(1);
  });

  it('answers a stale wording 409 consent_version_stale, recording nothing', async () => {
    const h = await harness(db);
    const sam = await signedUp(h);
    const answer = await agree(h, sam, { version: '2026-06' });
    expect(answer.statusCode).toBe(409);
    expect(errorOf(answer)).toMatchObject({ code: 'consent_version_stale', message: MESSAGES.consentStale });
    expect(await consentRows(sam.id)).toEqual([]);
    expect(h.core.calls()).toHaveLength(0);
  });

  it.each([[{}], [{ version: 2027 }], [{ version: CURRENT_CONSENT_VERSION, extra: true }], ['not an object']])(
    'answers a body of %j 400 invalid_request',
    async (payload) => {
      const h = await harness(db);
      const sam = await signedUp(h);
      expect(errorOf(await agree(h, sam, payload)).code).toBe('invalid_request');
    },
  );

  it.each([
    ['a refusal', () => Promise.resolve(json(409, { detail: `MARK-UPSTREAM being erased ${TEST_SERVER_KEY}` }))],
    ['an outage', () => Promise.resolve(json(503, { detail: 'MARK-UPSTREAM' }))],
    ['no answer in time', hangs],
    ['no connection', () => Promise.reject(new TypeError('MARK-UPSTREAM fetch failed'))],
  ])('answers %s from Automatos 502 automatos_unavailable, keeping the server record', async (_what, responder) => {
    const h = await harness(db);
    const sam = await signedUp(h);
    h.core.answerWith(responder);
    const answer = await agree(h, sam);
    expect(answer.statusCode).toBe(502);
    expect(errorOf(answer)).toMatchObject({ code: 'automatos_unavailable', message: MESSAGES.automatosUnavailable });
    expect(answer.payload).not.toContain('MARK-UPSTREAM');
    const [row] = await consentRows(sam.id);
    expect(row).toMatchObject({ version: CURRENT_CONSENT_VERSION, automatos_recorded_at: null });
    expect(await meConsent(h, sam)).toEqual({ agreed: false, version: CURRENT_CONSENT_VERSION, current: CURRENT_CONSENT_VERSION, photos: false, health: false, activity: false, more: false, shared: false });
    const written = h.logs.join('\n');
    expect(written).not.toContain('MARK-UPSTREAM');
    expect(written).not.toContain(TEST_SERVER_KEY);
    const failed = h.logs.map((line) => JSON.parse(line) as Record<string, unknown>).find((line) => line.event === 'automatos.failed');
    expect(failed).toMatchObject({ level: 'warn', call: 'consent', person: sam.id });
    expect(['refused', 'timeout', 'network']).toContain(failed?.kind);
  });

  it('finishes with the same call once Automatos answers again', async () => {
    const h = await harness(db);
    const sam = await signedUp(h);
    h.core.answerWith(() => Promise.resolve(json(503, {})));
    expect((await agree(h, sam)).statusCode).toBe(502);
    h.core.answerAsCore();
    expect((await agree(h, sam)).statusCode).toBe(200);
    expect((await consentRows(sam.id))[0]?.automatos_recorded_at).toBeInstanceOf(Date);
    expect(await meConsent(h, sam)).toMatchObject({ agreed: true });
  });

  it('never sends the key anywhere but the Authorization header', async () => {
    const h = await harness(db);
    const sam = await signedUp(h);
    await agree(h, sam);
    const [call] = h.core.calls();
    expect(call?.url).not.toContain(TEST_SERVER_KEY);
    expect(JSON.stringify(call?.body)).not.toContain(TEST_SERVER_KEY);
    expect(call?.headers.authorization).toBe(`Bearer ${TEST_SERVER_KEY}`);
  });
});
