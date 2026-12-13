// server/name-cases.json: the cases of a person's display name and a group's name that the server
// and the app are both held to. Each valid case is taken as `typed` and kept (stored and answered)
// as `kept`; each invalid one is refused. Checked on the rules themselves, through the two routes
// that take a name, and against the database's own guards on what is kept.

import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';

import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { z } from 'zod';

import { errorOf, harness, type Harness } from '../../__tests__/support/harness.js';
import { consented, startGroup, type Someone } from '../../__tests__/support/people.js';
import { testDb, type TestDb } from '../../__tests__/support/pglite-db.js';
import type { GroupView } from '../../groups/view.js';
import { newPersonId } from '../../people/ids.js';
import { groupNameSchema, nameSchema } from '../names.js';

const CASES_URL = new URL('../../../name-cases.json', import.meta.url);

const RuleCases = z.strictObject({
  valid: z.array(z.strictObject({ typed: z.string(), kept: z.string() })).min(1),
  invalid: z.array(z.string()).min(1),
});
const NameCases = z.strictObject({ personNames: RuleCases, groupNames: RuleCases });

const cases = NameCases.parse(JSON.parse(readFileSync(CASES_URL, 'utf8')));

/** Every case goes through one person's calls: room for all of them under the person limit. */
const ROUTE_CALLS = 1000;

let db: TestDb;

beforeAll(async () => {
  db = await testDb();
});
afterAll(() => db.close());

describe('the rules hold every case in name-cases.json', () => {
  it.each([
    ['personNames', nameSchema, cases.personNames],
    ['groupNames', groupNameSchema, cases.groupNames],
  ] as const)('%s', (_name, schema, rule) => {
    for (const { typed, kept } of rule.valid) expect(schema.safeParse(typed)).toEqual({ success: true, data: kept });
    for (const typed of rule.invalid) expect(schema.safeParse(typed).success, JSON.stringify(typed)).toBe(false);
  });

  it('covers the cases the app and the server agreed on', () => {
    expect(cases.personNames.invalid).toContain('January, lads');
    expect(cases.groupNames.valid.map((one) => one.kept)).toContain('January, lads');
  });
});

describe('the database keeps every valid name as the server keeps it', () => {
  it('in people.display_name and groups.name', async () => {
    for (const { kept } of cases.personNames.valid) {
      await db.query('INSERT INTO people (id, clerk_user_id, display_name) VALUES ($1, $2, $3)', [
        newPersonId(),
        `user_${randomUUID().slice(0, 8)}`,
        kept,
      ]);
    }
    for (const { kept } of cases.groupNames.valid) {
      await db.query('INSERT INTO groups (id, name, time_zone, created_at) VALUES ($1, $2, $3, $4)', [
        randomUUID(),
        kept,
        'Europe/Lisbon',
        new Date(),
      ]);
    }
    const count = await db.query('SELECT count(*)::int AS n FROM groups');
    expect(count.rows[0]).toEqual({ n: cases.groupNames.valid.length });
  });
});

describe('the routes that take a name answer every case', () => {
  let h: Harness;
  let sam: Someone;

  beforeAll(async () => {
    await db.reset();
    h = await harness(db, { tuning: { personBurst: ROUTE_CALLS } });
    sam = await consented(h, 'Sam');
    await startGroup(h, sam);
  });

  const putName = (displayName: string) =>
    h.request({ method: 'PUT', url: '/v1/me/name', headers: sam.headers, payload: { displayName } });
  const patchName = (name: string) =>
    h.request({ method: 'PATCH', url: '/v1/groups/current', headers: sam.headers, payload: { name } });

  it('PUT /v1/me/name', async () => {
    for (const { typed, kept } of cases.personNames.valid) expect((await putName(typed)).json()).toEqual({ displayName: kept });
    for (const typed of cases.personNames.invalid) expect(errorOf(await putName(typed)).code).toBe('invalid_request');
  });

  it('PATCH /v1/groups/current', async () => {
    for (const { typed, kept } of cases.groupNames.valid) {
      expect((await patchName(typed)).json<{ group: GroupView }>().group.name).toBe(kept);
    }
    for (const typed of cases.groupNames.invalid) expect(errorOf(await patchName(typed)).code).toBe('invalid_request');
    expect(h.logs.join('\n')).not.toContain('January, lads');
  });
});
