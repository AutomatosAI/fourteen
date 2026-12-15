// A delete request by email (docs/release/delete-requests.md): the person handling it sets the same
// mark the app's delete all sets, with the runbook's own SQL, and the server's job finishes the
// deletion through the same steps as DELETE /v1/me. The SQL is read from the runbook, so the page
// and what it does cannot drift apart. `now()` is the test clock's time here, `USER_ID` a parameter.

import { readFileSync } from 'node:fs';
import path from 'node:path';

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { errorOf, harness } from './support/harness.js';
import type { Someone } from './support/people.js';
import { testDb, type TestDb } from './support/pglite-db.js';
import { joinsNow, seasonGroup, setClock } from './support/season.js';

const RUNBOOK = path.resolve(__dirname, '../../../docs/release/delete-requests.md');
const FINISH_AFTER_MS = 10 * 60_000;

let db: TestDb;
beforeAll(async () => {
  db = await testDb();
});
afterAll(() => db.close());

/** The runbook's SQL blocks, in order. */
function runbookSql(): string[] {
  const text = readFileSync(RUNBOOK, 'utf8');
  return [...text.matchAll(/```sql\n([\s\S]*?)```/g)].map((match) => (match[1] ?? '').trim());
}

/** A runbook statement as a parameterised query: USER_ID is $1, now() is $2. */
function asQuery(sql: string): string {
  return sql.replace(/'USER_ID'/g, '$1').replace(/now\(\)/g, '$2').replace(/;$/, '');
}

async function rowOf(who: Someone): Promise<readonly unknown[]> {
  return (await db.query('SELECT id FROM people WHERE id = $1', [who.id])).rows;
}

describe('docs/release/delete-requests.md: deleting an account by hand', () => {
  const [look, mark] = runbookSql();

  it('holds one look and one mark, and touches only the erase mark', () => {
    expect(runbookSql()).toHaveLength(2);
    expect(look).toMatch(/^SELECT .* FROM people WHERE clerk_user_id = 'USER_ID';$/);
    expect(mark).toBe(
      "UPDATE people SET erasing_at = now() WHERE clerk_user_id = 'USER_ID' AND erasing_at IS NULL;",
    );
  });

  it('the mark freezes the account, and the job deletes it ten minutes later as delete all does', async () => {
    const h = await harness(db);
    setClock(h, '2027-01-04T06:00:00Z');
    const { sam } = await seasonGroup(h);
    const ana = await joinsNow(h, sam, 'Ana');

    const found = await db.query(asQuery(look ?? ''), [ana.clerkUserId]);
    expect(found.rows).toEqual([expect.objectContaining({ id: ana.id, erasing_at: null })]);

    // psql prints UPDATE 1, then UPDATE 0 for a second run; here the rows it changed say the same
    const counted = `${asQuery(mark ?? '')} RETURNING id`;
    expect((await db.query(counted, [ana.clerkUserId, h.clock.now])).rows).toHaveLength(1);
    expect((await db.query(counted, [ana.clerkUserId, h.clock.now])).rows).toHaveLength(0);

    const me = await h.request({ method: 'GET', url: '/v1/me', headers: ana.headers });
    expect(errorOf(me).code).toBe('erase_in_progress');

    await h.jobs();
    expect(await rowOf(ana)).toHaveLength(1);

    setClock(h, new Date(h.clock.now.getTime() + FINISH_AFTER_MS + 1000).toISOString());
    await h.jobs();
    expect(await rowOf(ana)).toEqual([]);
    expect(h.core.world.erased).toEqual([ana.id]);
    expect(h.clerkUsers.deleted).toEqual([ana.clerkUserId]);
    expect(await rowOf(sam)).toHaveLength(1);
  });
});
