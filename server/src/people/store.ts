// Fourteen's records of people (server/migrations). Every row read is checked with zod; every
// statement is parameterised. A person is found by their Clerk user id, or made for it, and may set
// the name their group sees (checked by text/names.ts before it gets here).
//
// Making one is safe when two requests race: the insert names the unique Clerk user id with
// ON CONFLICT DO NOTHING, so the second insert writes nothing and reads back the row the first one
// made. There is only ever one row per Clerk user.

import { z } from 'zod';

import type { ClerkUserId } from '../clerk/index.js';
import type { Db, Row } from './db.js';
import { isPersonId, newPersonId, type PersonId } from './ids.js';

export type Person = Readonly<{ id: PersonId; displayName: string | null }>;
export type Found = Readonly<{ person: Person; created: boolean }>;

export interface Store {
  /** Resolves when the database answers a query. */
  ping(): Promise<void>;
  personForClerkUser(clerkUserId: ClerkUserId): Promise<Person | null>;
  /** The person for this Clerk user, made now if there is none (created true). */
  findOrCreatePerson(clerkUserId: ClerkUserId): Promise<Found>;
  setDisplayName(personId: PersonId, displayName: string): Promise<void>;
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
  const inserted = await db.query(
    `INSERT INTO people (id, clerk_user_id) VALUES ($1, $2)
     ON CONFLICT (clerk_user_id) DO NOTHING
     RETURNING id, display_name`,
    [makeId(), clerkUserId],
  );
  const [row] = inserted.rows;
  if (row !== undefined) return { person: personOfRow(row), created: true };
  const winner = await personForClerkUser(db, clerkUserId);
  if (winner === null) throw new PersonNotFound();
  return { person: winner, created: false };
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
    setDisplayName: async (personId: PersonId, displayName: string): Promise<void> => {
      await db.query('UPDATE people SET display_name = $2 WHERE id = $1', [personId, displayName]);
    },
  });
}
