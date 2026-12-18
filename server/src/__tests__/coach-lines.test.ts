// What a coach asked in the group is given of the everyday lines (docs/api.md, "What a mentioned coach
// is given"): the plans, the planned weeks and the nights told, but never those of two people of whom
// one blocked the other, since the whole room reads the answer.

import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { block, memberIdOf } from './support/actions.js';
import { keptWeek, on, ROOMY, tellNight, three } from './support/ahead.js';
import { harness, type Harness } from './support/harness.js';
import type { Someone } from './support/people.js';
import { testDb, type TestDb } from './support/pglite-db.js';
import { call } from './support/several.js';

let db: TestDb;

beforeAll(async () => {
  db = await testDb();
});
afterAll(() => db.close());
beforeEach(() => db.reset());

// Monday 18 January 2027: a plan for tomorrow, a day that waits, and a night on Saturday.
const [WEEK, TUE, FRI, SAT] = ['2027-01-18', '2027-01-19', '2027-01-22', '2027-01-23'] as const;

async function contextAskedBy(h: Harness, who: Someone): Promise<string> {
  const payload = { text: 'Auto, who is in?', mentions: [{ type: 'coach', coach: 'auto' }] };
  expect((await call(h, who, 'POST', '/v1/groups/current/chat/messages', payload)).statusCode).toBe(200);
  await h.idle();
  const asked = h.core.calls().filter((one) => (one.body as { appContext?: string } | null)?.appContext !== undefined);
  return (asked.at(-1)?.body as { appContext: string }).appContext;
}

async function planned(h: Harness, people: readonly Someone[]): Promise<void> {
  for (const who of people) {
    await keptWeek(h, who, WEEK, [on(TUE), on(FRI)]);
    expect((await tellNight(h, who, SAT, 'wedding')).statusCode).toBe(204);
  }
}

describe('what a coach asked in the group is given of the everyday lines', () => {
  it('has everybody’s when nobody blocked anybody', async () => {
    const h = await harness(db, ROOMY);
    const { sam, bob, ana } = await three(h, '2027-01-18T10:00:00Z');
    await planned(h, [bob, ana]);
    const context = await contextAskedBy(h, sam);
    expect(context).toContain('"Bob" is in for a session.');
    for (const name of ['"Bob"', '"Ana"']) {
      expect(context).toContain(`${name} has planned their week`);
      expect(context).toContain(`${name} has a wedding on Saturday`);
    }
  });

  it('has none of two people of whom one blocked the other, whoever asks, and still has the rest', async () => {
    const h = await harness(db, ROOMY);
    const { sam, bob, ana } = await three(h, '2027-01-18T10:00:00Z');
    await planned(h, [sam, bob, ana]);
    expect((await block(h, ana, await memberIdOf(h, bob))).statusCode).toBe(204);
    for (const who of [sam, bob, ana]) {
      const context = await contextAskedBy(h, who);
      expect(context).toContain('"Sam" has planned their week');
      expect(context).not.toMatch(/"(Bob|Ana)" (has planned|has a wedding|is in for)/);
    }
  });
});
