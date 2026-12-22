// A coach and your week (docs/api.md): a private turn with the last seven days. The server gives the
// coach's agent one sentence of fixed words as the turn's app context, for that reply only; a turn
// with no week carries none; Chef never takes one; the wording that names health figures is needed.
// No figure is ever in a log line or an answer's error, when Automatos answers or when it fails.

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { json } from '../automatos/__tests__/support/fake-core.js';
import { weekSentenceOf } from '../chat/week.js';
import { errorOf, FIVE_AGENTS, harness, type Harness } from './support/harness.js';
import { consented, signedUp, type Someone } from './support/people.js';
import { testDb, type TestDb } from './support/pglite-db.js';

let db: TestDb;

beforeAll(async () => {
  db = await testDb();
});
afterAll(() => db.close());

/** Figures no other part of a test writes, so a log line or an answer holding one is found. */
const WEEK = Object.freeze({ sessions: { count: 37, minutes: 4321 }, sleepMinutes: 457, restingHeartRate: 173, steps: 98765 });
const FIGURES = ['37', '4321', '457', '173', '98765', '7 hours and 37 minutes'];

function turn(h: Harness, who: Someone, coach: string, payload: object) {
  return h.request({ method: 'POST', url: `/v1/coaches/${coach}/turns`, headers: who.headers, payload });
}

const lastChatBody = (h: Harness): Record<string, unknown> | undefined =>
  h.core
    .calls()
    .filter((call) => call.url.endsWith('/api/chat'))
    .at(-1)?.body as Record<string, unknown> | undefined;

/** A person's id is random and can hold "37" by chance, so ids are taken out first. */
function expectNoFigure(h: Harness, answers: readonly string[]): void {
  const said = [...h.logs, ...answers].map((text) => text.replace(/fourteen:[\w-]+/g, ''));
  for (const text of said) for (const figure of FIGURES) expect(text).not.toContain(figure);
}

describe('a private turn with the week', () => {
  it("gives the coach's agent the one sentence as the turn's app context, to Auto, Trainer, Physio and Sleep", async () => {
    const h = await harness(db, { coaches: FIVE_AGENTS, tuning: { writeBurst: 20 } });
    const ana = await consented(h, 'Ana');
    const answers: string[] = [];
    for (const coach of ['auto', 'trainer', 'physio', 'sleep'] as const) {
      const answer = await turn(h, ana, coach, { text: 'Legs are heavy today.', week: WEEK });
      expect(answer.statusCode).toBe(200);
      answers.push(answer.payload);
      expect(lastChatBody(h)).toEqual({
        message: { role: 'user', content: 'Legs are heavy today.' },
        agentId: FIVE_AGENTS[coach],
        endUserId: ana.id,
        appContext: weekSentenceOf(WEEK),
      });
    }
    expectNoFigure(h, answers);
    for (const table of ['coach_threads', 'coach_turns']) {
      const rows = await db.query(`SELECT row_to_json(t)::text AS row FROM ${table} t`);
      for (const figure of FIGURES) expect(JSON.stringify(rows.rows)).not.toContain(figure);
    }
  });

  it('carries no app context without a week', async () => {
    const h = await harness(db);
    const ana = await consented(h, 'Ana');
    expect((await turn(h, ana, 'trainer', { text: 'Hi' })).statusCode).toBe(200);
    expect(lastChatBody(h)).not.toHaveProperty('appContext');
  });

  it("refuses a week for Chef, a wrong week, and one without the wording that names it, never naming a figure", async () => {
    const h = await harness(db, { tuning: { writeBurst: 20 } });
    const ana = await consented(h, 'Ana');
    const refused = [
      await turn(h, ana, 'chef', { text: 'Dinner?', week: WEEK }),
      await turn(h, ana, 'trainer', { text: 'Hi', week: { ...WEEK, steps: 100_001 } }),
      await turn(h, ana, 'trainer', { text: 'Hi', week: { ...WEEK, weight: 80 } }),
      await turn(h, ana, 'trainer', { text: 'Hi', week: { sessions: null, sleepMinutes: null, restingHeartRate: null, steps: null } }),
    ];
    for (const answer of refused) expect(errorOf(answer).code).toBe('invalid_request');
    const older = await signedUp(h);
    await h.request({ method: 'POST', url: '/v1/consent', headers: older.headers, payload: { version: '2027-02' } });
    const noConsent = await turn(h, older, 'trainer', { text: 'Hi', week: WEEK });
    expect(noConsent.statusCode).toBe(403);
    expect(errorOf(noConsent).code).toBe('health_consent_required');
    expect((await turn(h, older, 'trainer', { text: 'Hi' })).statusCode).toBe(200);
    expect(h.core.calls().filter((call) => call.url.endsWith('/api/chat'))).toHaveLength(1);
    expectNoFigure(h, [...refused, noConsent].map((answer) => answer.payload));
  });

  it('refuses a week from an Android phone, whose figures are Health Connect’s, and sends nothing', async () => {
    const h = await harness(db, { coaches: FIVE_AGENTS, tuning: { writeBurst: 20 } });
    const ana = await consented(h, 'Ana');
    const fromAndroid = (payload: object) =>
      h.request({ method: 'POST', url: '/v1/coaches/trainer/turns', headers: { ...ana.headers, 'user-agent': 'okhttp/4.9.2' }, payload });
    const refused = await fromAndroid({ text: 'Legs are heavy today.', week: WEEK });
    expect([refused.statusCode, errorOf(refused).code]).toEqual([403, 'week_not_taken']);
    expect(h.core.calls().filter((call) => call.url.endsWith('/api/chat'))).toEqual([]);
    expectNoFigure(h, [refused.payload]);
    expect((await fromAndroid({ text: 'Legs are heavy today.' })).statusCode).toBe(200);
    expect(lastChatBody(h)).not.toHaveProperty('appContext');
  });

  it('logs no figure when Automatos fails the turn', async () => {
    const h = await harness(db);
    const ana = await consented(h, 'Ana');
    h.core.answerWith(() => Promise.resolve(json(500, { detail: 'MARK-CORE' })));
    const answer = await turn(h, ana, 'trainer', { text: 'Hi', week: WEEK });
    expect(answer.statusCode).toBeGreaterThanOrEqual(200);
    expect(h.logs.length).toBeGreaterThan(0);
    expectNoFigure(h, [answer.payload]);
  });
});
