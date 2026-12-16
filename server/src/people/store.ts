// Fourteen's records of people (server/migrations). Every row read is checked with zod; every
// statement is parameterised. A person is found by their Clerk user id, or made for it, and may set
// the name their group sees (checked by text/names.ts before it gets here).
//
// Making one is safe when two requests race: the insert names the unique Clerk user id with
// ON CONFLICT DO NOTHING, so the second insert writes nothing and reads back the row the first one
// made. There is only ever one row per Clerk user. No person is made for a Clerk account whose
// data was deleted while its hash is kept (people/erased.ts): that is AccountErased.

import { z } from 'zod';

import type { ClerkUserId } from '../clerk/index.js';
import { nameKeyOf } from '../text/names.js';
import type { Db, Queryable, Row } from './db.js';
import { AccountErased, clerkHashOf } from './erased.js';
import { isPersonId, newPersonId, type PersonId } from './ids.js';

export type Person = Readonly<{ id: PersonId; displayName: string | null }>;
export type Found = Readonly<{ person: Person; created: boolean }>;

export interface Store {
  /** Resolves when the database answers a query. */
  ping(): Promise<void>;
  personForClerkUser(clerkUserId: ClerkUserId): Promise<Person | null>;
  /** The person for this Clerk user, made now if there is none (created true). */
  findOrCreatePerson(clerkUserId: ClerkUserId): Promise<Found>;
  /** Sets the name, unless another current member of any of the person's groups holds it (name_taken). */
  setDisplayName(personId: PersonId, displayName: string): Promise<'set' | 'name_taken'>;
}

const PersonRow = z.object({ id: z.string().refine(isPersonId), display_name: z.string().nullable() });

function personOfRow(row: Row): Person {
  const parsed = PersonRow.parse(row);
  return { id: parsed.id, displayName: parsed.display_name };
}

async function personForClerkUser(db: Db, clerkUserId: ClerkUserId): Promise<Person | null> {
  const result = await db.query('SELECT id, display_name FROM people WHERE clerk_user_id = $1', [clerkUserId]);
  const [row] = result.rows;
  return row === undefined ? null : personOfRow(row);
}

/** Thrown when an insert lost a race and the winner's row is not there to read: a fault, not a refusal. */
export class PersonNotFound extends Error {
  constructor() {
    super('The person made by a request at the same moment could not be read back.');
    this.name = 'PersonNotFound';
  }
}

async function findOrCreatePerson(db: Db, clerkUserId: ClerkUserId, makeId: () => PersonId): Promise<Found> {
  const existing = await personForClerkUser(db, clerkUserId);
  if (existing !== null) return { person: existing, created: false };
  const hash = clerkHashOf(clerkUserId);
  const inserted = await db.query(
    `INSERT INTO people (id, clerk_user_id)
     SELECT $1, $2 WHERE NOT EXISTS (SELECT 1 FROM erased_accounts WHERE clerk_hash = $3)
     ON CONFLICT (clerk_user_id) DO NOTHING
     RETURNING id, display_name`,
    [makeId(), clerkUserId, hash],
  );
  const [row] = inserted.rows;
  if (row !== undefined) return { person: personOfRow(row), created: true };
  const winner = await personForClerkUser(db, clerkUserId);
  if (winner !== null) return { person: winner, created: false };
  const erased = await db.query('SELECT 1 FROM erased_accounts WHERE clerk_hash = $1', [hash]);
  throw erased.rows.length > 0 ? new AccountErased() : new PersonNotFound();
}

const NamesRow = z.object({ display_name: z.string().nullable() });

/** The display names of the current members of a group but one, inside a transaction. */
export async function otherNamesIn(tx: Queryable, groupId: string, personId: PersonId): Promise<string[]> {
  const result = await tx.query(
    `SELECT p.display_name FROM members m JOIN people p ON p.id = m.person_id
      WHERE m.group_id = $1 AND m.left_at IS NULL AND m.person_id <> $2`,
    [groupId, personId],
  );
  return result.rows.flatMap((row) => {
    const name = NamesRow.parse(row).display_name;
    return name === null ? [] : [name];
  });
}

/** True when `name` is one of `names`, compared as Automatos compares display names in a room. */
export function nameHeld(names: readonly string[], name: string): boolean {
  const key = nameKeyOf(name);
  return names.some((other) => nameKeyOf(other) === key);
}

const GroupOfRow = z.object({ group_id: z.string() });

/** The person's current groups' rows locked, in group id order (the order a join takes one in). */
async function lockGroupsOf(tx: Queryable, personId: PersonId): Promise<string[]> {
  const found = await tx.query(
    `SELECT g.id AS group_id FROM members m JOIN groups g ON g.id = m.group_id
      WHERE m.person_id = $1 AND m.left_at IS NULL ORDER BY g.id FOR UPDATE OF g`,
    [personId],
  );
  return found.rows.map((row) => GroupOfRow.parse(row).group_id);
}

/**
 * In one transaction: every one of the person's current groups' rows locked in group id order (as a
 * join locks the group it joins), then the person's row (as a join does before it reads the name),
 * then the groups again (one joined while this waited is locked too), each one's other members'
 * names compared, then the name set. Two people taking one name in a group at once, or a rename and
 * a join, wait in turn, so no group ever holds one name twice.
 */
async function setDisplayName(db: Db, personId: PersonId, displayName: string): Promise<'set' | 'name_taken'> {
  return db.transaction(async (tx) => {
    await lockGroupsOf(tx, personId);
    await tx.query('SELECT 1 FROM people WHERE id = $1 FOR UPDATE', [personId]);
    const groupIds = await lockGroupsOf(tx, personId);
    const others = await Promise.all(groupIds.map((groupId) => otherNamesIn(tx, groupId, personId)));
    if (others.some((names) => nameHeld(names, displayName))) return 'name_taken';
    await tx.query('UPDATE people SET display_name = $2 WHERE id = $1', [personId, displayName]);
    return 'set';
  });
}

export type StoreOptions = Readonly<{
  /** Leave out for newPersonId; the tests pass their own. */
  makeId?: () => PersonId;
}>;

export function createStore(db: Db, options: StoreOptions = {}): Store {
  const makeId = options.makeId ?? newPersonId;
  return Object.freeze({
    ping: async (): Promise<void> => {
      await db.query('SELECT 1');
    },
    personForClerkUser: (clerkUserId: ClerkUserId) => personForClerkUser(db, clerkUserId),
    findOrCreatePerson: (clerkUserId: ClerkUserId) => findOrCreatePerson(db, clerkUserId, makeId),
    setDisplayName: (personId: PersonId, displayName: string) => setDisplayName(db, personId, displayName),
  });
}
