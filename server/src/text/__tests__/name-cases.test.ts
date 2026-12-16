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
import { groupNameSchema, nameKeyOf, nameSchema } from '../names.js';
import { inviteCodeIn, joined } from '../../__tests__/support/people.js';

const CASES_URL = new URL('../../../name-cases.json', import.meta.url);

const RuleCases = z.strictObject({
  valid: z.array(z.strictObject({ typed: z.string(), kept: z.string() })).min(1),
  invalid: z.array(z.string()).min(1),
});
const Pairs = z.array(z.tuple([z.string(), z.string()])).min(1);
const NameCases = z.strictObject({
  personNames: RuleCases,
  groupNames: RuleCases,
  /** Two names a group holds as one (one member's name refuses the other's), as Automatos compares. */
  oneNameInAGroup: Pairs,
  /** Two names a group holds as two. */
  twoNamesInAGroup: Pairs,
  /** Names no one may take as a new name, as a coach's (Auto, Trainer, Chef, Physio, Sleep) compared
   * as names in a group are; and names near them that are free. */
  coachNames: z.strictObject({ taken: z.array(z.string()).min(1), free: z.array(z.string()).min(1) }),
});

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

  it('holds the names a group holds as one, and as two, and every one of them is a good name', () => {
    for (const [a, b] of cases.oneNameInAGroup) expect(nameKeyOf(nameSchema.parse(a)), `${a} ${b}`).toBe(nameKeyOf(nameSchema.parse(b)));
    for (const [a, b] of cases.twoNamesInAGroup) expect(nameKeyOf(nameSchema.parse(a)), `${a} ${b}`).not.toBe(nameKeyOf(nameSchema.parse(b)));
  });

  it('refuses every name that holds a character that shows as nothing', () => {
    for (const typed of ['Sa\u3164m', '\u3164', 'Sam\ufe0f', 'Sa\u034fm']) expect(nameSchema.safeParse(typed).success).toBe(false);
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

describe('a group holds each name once (name_taken), compared as Automatos compares', () => {
  it.each(cases.oneNameInAGroup)('refuses %s joining a group that holds %s, and the rename to it', async (taken, joining) => {
    const h = await harness(db);
    const owner = await consented(h, taken);
    const group = await startGroup(h, owner);
    const joiner = await consented(h, joining);
    const join = await h.request({ method: 'POST', url: `/v1/invites/${inviteCodeIn(group)}/join`, headers: joiner.headers });
    expect(errorOf(join).code).toBe('name_taken');
    expect(join.statusCode).toBe(409);
    const other = await consented(h, 'Zed');
    await joined(h, other, inviteCodeIn(group));
    const rename = await h.request({ method: 'PUT', url: '/v1/me/name', headers: other.headers, payload: { displayName: joining } });
    expect(errorOf(rename).code).toBe('name_taken');
    const own = await h.request({ method: 'PUT', url: '/v1/me/name', headers: owner.headers, payload: { displayName: joining } });
    expect(own.statusCode).toBe(200);
  });

  it.each(cases.twoNamesInAGroup)('lets %s join a group that holds %s', async (held, joining) => {
    const h = await harness(db);
    const group = await startGroup(h, await consented(h, held));
    await joined(h, await consented(h, joining), inviteCodeIn(group));
  });

  it('frees a name once its holder renames, and outside a group any name is free', async () => {
    const h = await harness(db);
    const sam = await consented(h, 'Sam');
    const group = await startGroup(h, sam);
    const second = await consented(h, 'SAM');
    expect((await h.request({ method: 'PUT', url: '/v1/me/name', headers: sam.headers, payload: { displayName: 'Samuel' } })).statusCode).toBe(200);
    await joined(h, second, inviteCodeIn(group));
  });
});

describe("no new name may be a coach's (name_taken), whether the server has that coach or not", () => {
  it('refuses every taken case on PUT /v1/me/name, and takes every free one', async () => {
    const h = await harness(db, { tuning: { personBurst: ROUTE_CALLS } });
    const sam = await consented(h, 'Sam');
    const putName = (displayName: string) => h.request({ method: 'PUT', url: '/v1/me/name', headers: sam.headers, payload: { displayName } });
    for (const typed of cases.coachNames.taken) {
      const answer = await putName(typed);
      expect(answer.statusCode, typed).toBe(409);
      expect(errorOf(answer).code).toBe('name_taken');
    }
    for (const typed of cases.coachNames.free) expect((await putName(typed)).statusCode, typed).toBe(200);
    const kept = await db.query('SELECT display_name FROM people WHERE id = $1', [sam.id]);
    expect(kept.rows).toEqual([{ display_name: cases.coachNames.free.at(-1) }]);
  });

  it('keeps a name held before the rule, and lets its holder send it again in another case', async () => {
    const h = await harness(db);
    const sam = await consented(h, 'Sam');
    await db.query("UPDATE people SET display_name = 'Physio' WHERE id = $1", [sam.id]);
    const again = await h.request({ method: 'PUT', url: '/v1/me/name', headers: sam.headers, payload: { displayName: 'PHYSIO' } });
    expect(again.json()).toEqual({ displayName: 'PHYSIO' });
    const other = await h.request({ method: 'PUT', url: '/v1/me/name', headers: sam.headers, payload: { displayName: 'Sleep' } });
    expect(errorOf(other).code).toBe('name_taken');
  });
});
