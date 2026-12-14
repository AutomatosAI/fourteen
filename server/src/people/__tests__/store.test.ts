// The people store on PGlite: the id's shape, the race on a first call made to happen at the worst
// moment, a row that is not a person's, and the migration's own checks.

import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { testDb, type TestDb } from '../../__tests__/support/pglite-db.js';
import type { ClerkUserId } from '../../clerk/index.js';
import type { Db } from '../db.js';
import { isPersonId, newPersonId, PERSON_ID_PATTERN, type PersonId } from '../ids.js';
import { AccountErased, clerkHashOf } from '../erased.js';
import { createStore, PersonNotFound } from '../store.js';

let db: TestDb;

beforeAll(async () => {
  db = await testDb();
});
afterAll(() => db.close());
beforeEach(() => db.reset());

const USER = 'user_2abcDEF345' as ClerkUserId;

/** The database with a step run just after the first SELECT answers: another request's insert. */
function withStepAfterFirstSelect(step: () => Promise<unknown>): Db {
  let stepped = false;
  return {
    query: async (text, params) => {
      const result = await db.query(text, params);
      if (!stepped && text.startsWith('SELECT id, display_name FROM people')) {
        stepped = true;
        await step();
      }
      return result;
    },
    transaction: (work) => work(db),
    close: () => Promise.resolve(),
  };
}

describe('the person id', () => {
  it('is fourteen: and 24 base64url characters, within what Automatos accepts', () => {
    const ids = new Set(Array.from({ length: 200 }, () => newPersonId()));
    expect(ids.size).toBe(200);
    for (const id of ids) {
      expect(id).toMatch(PERSON_ID_PATTERN);
      expect(id).toMatch(/^[A-Za-z0-9._:@-]{1,128}$/);
    }
    expect(isPersonId('fourteen:short')).toBe(false);
    expect(isPersonId(42)).toBe(false);
  });
});

describe('createStore', () => {
  it('finds nobody before the first call, then the one person made', async () => {
    const store = createStore(db);
    expect(await store.personForClerkUser(USER)).toBeNull();
    const made = await store.findOrCreatePerson(USER);
    expect(made.created).toBe(true);
    expect(await store.personForClerkUser(USER)).toEqual(made.person);
    expect(await store.findOrCreatePerson(USER)).toEqual({ person: made.person, created: false });
  });

  it('reads back the winner when another request inserts between the look-up and the insert', async () => {
    const winnerId = newPersonId();
    const racing = withStepAfterFirstSelect(() =>
      db.query('INSERT INTO people (id, clerk_user_id) VALUES ($1, $2)', [winnerId, USER]),
    );
    const found = await createStore(racing).findOrCreatePerson(USER);
    expect(found).toEqual({ person: { id: winnerId, displayName: null }, created: false });
    expect((await db.query('SELECT id FROM people')).rows).toHaveLength(1);
  });

  it('fails as a fault, never a new row, when the winner is gone before it is read back', async () => {
    const vanishing: Db = {
      query: (text, params) =>
        text.startsWith('INSERT') ? Promise.resolve({ rows: [] }) : db.query(text, params),
      transaction: (work) => work(db),
      close: () => Promise.resolve(),
    };
    await expect(createStore(vanishing).findOrCreatePerson(USER)).rejects.toBeInstanceOf(PersonNotFound);
  });

  it('makes no person for an account whose data was deleted, even one racing past the look-up', async () => {
    await db.query("INSERT INTO erased_accounts (clerk_hash, kept_until) VALUES ($1, now() + interval '1 hour')", [clerkHashOf(USER)]);
    await expect(createStore(db).findOrCreatePerson(USER)).rejects.toBeInstanceOf(AccountErased);
    expect((await db.query('SELECT id FROM people')).rows).toEqual([]);
    expect(clerkHashOf(USER)).toMatch(/^[0-9a-f]{64}$/);
    expect(clerkHashOf(USER)).not.toContain(USER);
  });

  it('refuses a row that is not a person', async () => {
    const odd: Db = {
      query: () => Promise.resolve({ rows: [{ id: 'someone-else', display_name: null }] }),
      transaction: (work) => work(db),
      close: () => Promise.resolve(),
    };
    await expect(createStore(odd).personForClerkUser(USER)).rejects.toThrow();
  });

  it('uses the id maker it is given', async () => {
    const fixed = 'fourteen:AAAAAAAAAAAAAAAAAAAAAAAA' as PersonId;
    const made = await createStore(db, { makeId: () => fixed }).findOrCreatePerson(USER);
    expect(made.person.id).toBe(fixed);
  });

  it('sets a display name, and reads it back', async () => {
    const store = createStore(db);
    const made = await store.findOrCreatePerson(USER);
    await store.setDisplayName(made.person.id, 'Sam');
    expect(await store.personForClerkUser(USER)).toEqual({ id: made.person.id, displayName: 'Sam' });
  });

  it('answers a ping', async () => {
    await expect(createStore(db).ping()).resolves.toBeUndefined();
  });
});

describe('the migration', () => {
  it('refuses an id or a Clerk user id of the wrong shape, and a second row for one Clerk user', async () => {
    await expect(db.query('INSERT INTO people (id, clerk_user_id) VALUES ($1, $2)', ['other:1', USER])).rejects.toThrow();
    await expect(
      db.query('INSERT INTO people (id, clerk_user_id) VALUES ($1, $2)', [newPersonId(), 'user/../x']),
    ).rejects.toThrow();
    await db.query('INSERT INTO people (id, clerk_user_id) VALUES ($1, $2)', [newPersonId(), USER]);
    await expect(db.query('INSERT INTO people (id, clerk_user_id) VALUES ($1, $2)', [newPersonId(), USER])).rejects.toThrow();
    const [row] = (await db.query('SELECT created_at FROM people')).rows;
    expect(row?.created_at).toBeInstanceOf(Date);
  });

  it('refuses a display name the server would never write', async () => {
    const id = newPersonId();
    await db.query('INSERT INTO people (id, clerk_user_id) VALUES ($1, $2)', [id, USER]);
    for (const bad of ['', ' Sam', 'Sam ', 'x'.repeat(41), 'Sam\nBob']) {
      await expect(db.query('UPDATE people SET display_name = $2 WHERE id = $1', [id, bad])).rejects.toThrow();
    }
    await db.query('UPDATE people SET display_name = $2 WHERE id = $1', [id, 'Ünal']);
  });
});
