// What delete all keeps while it runs, and its last step (docs/api.md, "Delete all my data"). Every
// row read is checked with zod; every statement is parameterised.
//
// The marks are on the person's row: erasing_at (begun: every route but DELETE /v1/me refuses them;
// set by DELETE /v1/me, or by the erase command for a request by email, src/erase-cli.ts),
// automatos_erased_at and clerk_deleted_at (those steps done), and erase_claimed_at (a run holding
// the erase, so two never run it at once; a claim older than ERASE_CLAIM_MS is taken over).
//
// The last step, after every membership has ended as leaving ends it (each group gets a new owner,
// or goes), in one transaction that refuses to run while any membership is still current:
// - every event line of any membership the person had becomes a tombstone: a removed `left` line
//   with no member, no day and no data, under a new seq, so a poll lists it in `gone`;
// - their memberId is taken out of every crown, round-up and `together` line (a crown left with no
//   holder, a room's line left with fewer than two, and one whose workout was theirs are taken back), and their person id out of what the server last put in each room;
// - a SHA-256 of their Clerk user id is kept for ERASED_KEPT_MS (people/erased.ts), so a token made
//   before the delete is refused and makes no new person;
// - the person's row goes, and with it everything that hangs off it (ON DELETE CASCADE): consent,
//   coach threads, leases and turns, memberships and what hangs off them, push tokens, the push log
//   and tickets, blocks both ways and bans, their book (book_items), the receipts of their drafts
//   (draft_receipts), the dinners and programmes they kept (dinner_weeks, programmes) and their cheers (and that a cheer of theirs was pushed). A report keeps
//   its words; its reporter and author go (ON DELETE SET NULL).

import { z } from 'zod';

import { lockLines, NEXT_SEQ } from '../chat/events-store.js';
import { eventDataOf } from '../chat/event-data.js';
import { peopleKept, type TogetherData } from '../chat/shared-data.js';
import type { ClerkUserId } from '../clerk/index.js';
import type { Db, Queryable } from './db.js';
import { clerkHashOf, ERASED_KEPT_MS } from './erased.js';
import { isPersonId, type PersonId } from './ids.js';

/** A run holding an erase is given up as dead after this long. */
export const ERASE_CLAIM_MS = 5 * 60_000;

export type EraseState = Readonly<{
  personId: PersonId;
  clerkUserId: ClerkUserId;
  automatosErased: boolean;
  clerkDeleted: boolean;
}>;

/** Where a Clerk user stands: their data deleted (a token of theirs is refused), being deleted, or neither. */
export type Standing = 'erased' | 'erasing' | 'none';

/** A Clerk user's account as the erase command sees it (src/erase-cli.ts): never a name or email. */
export type Account =
  | Readonly<{ kind: 'none' }>
  | Readonly<{ kind: 'erased'; refusedUntil: Date }>
  | Readonly<{ kind: 'kept'; personId: PersonId }>
  | Readonly<{ kind: 'erasing'; personId: PersonId; since: Date; automatosErased: boolean; clerkDeleted: boolean }>;

export interface EraseStore {
  /** Where the Clerk user stands at `at`: one query. */
  standingOf(clerkUserId: ClerkUserId, at: Date): Promise<Standing>;
  /** Where the Clerk user's account stands at `at`, for the erase command. */
  accountOf(clerkUserId: ClerkUserId, at: Date): Promise<Account>;
  /**
   * The mark DELETE /v1/me sets (erasing_at), set for the person with this Clerk user id, without
   * claiming the run: the job finishes it (people/erase.ts). The person's id when it was set now;
   * null when there is no such person or the mark was already set.
   */
  markByClerk(clerkUserId: ClerkUserId, at: Date): Promise<PersonId | null>;
  /** Keeps the hash of a Clerk account deleted with no person here (DELETE /v1/me's Clerk-only case). */
  markErased(clerkUserId: ClerkUserId, at: Date): Promise<void>;
  /** Deletes the hashes kept past their time: the count. */
  forgetErased(at: Date): Promise<number>;
  /** Marks the erase begun (once) and claims it for this run: its state, or null while another run holds it. */
  begin(personId: PersonId, at: Date): Promise<EraseState | null>;
  /** Claims an erase already begun, for the job: its state, or null. */
  claim(personId: PersonId, at: Date): Promise<EraseState | null>;
  release(personId: PersonId): Promise<void>;
  automatosDone(personId: PersonId, at: Date): Promise<void>;
  clerkDone(personId: PersonId, at: Date): Promise<void>;
  /** People whose erase the server finishes itself: the Clerk step done, or begun `staleMs` ago. */
  unfinished(at: Date, staleMs: number): Promise<PersonId[]>;
  /** When the last of the person's leases and request marks held at `at` (a turn, a forget-all, a
   * consent call, a group post) runs out, or null when none is held. */
  leaseHeldUntil(personId: PersonId, at: Date): Promise<Date | null>;
  /** Every one of the person's current memberships, in group id order. */
  currentMembersOf(personId: PersonId): Promise<string[]>;
  /** The last step: the tombstones, the scrubs and the person's row. Throws MembershipsRemain, and
   * changes nothing, while any membership of the person's has not ended. */
  removePerson(personId: PersonId, at: Date): Promise<void>;
}

const StateRow = z.object({
  id: z.string().refine(isPersonId),
  clerk_user_id: z.string(),
  automatos_erased_at: z.date().nullable(),
  clerk_deleted_at: z.date().nullable(),
});
const MemberRow = z.object({ id: z.string(), group_id: z.string() });
const LineRow = z.object({ id: z.string(), type: z.string(), data: z.unknown() });
const PersonRow = z.object({ id: z.string().refine(isPersonId) });
const StandingRow = z.object({ erased: z.boolean(), erasing: z.boolean() });
const ClerkRow = z.object({ clerk_user_id: z.string() });
const AccountRow = z.object({
  id: z.string().refine(isPersonId),
  erasing_at: z.date().nullable(),
  automatos_erased_at: z.date().nullable(),
  clerk_deleted_at: z.date().nullable(),
});
const KeptRow = z.object({ kept_until: z.date() });
const HeldRow = z.object({ until: z.date().nullable() });

const KEEP_HASH = `INSERT INTO erased_accounts (clerk_hash, kept_until) VALUES ($1, $2)
  ON CONFLICT (clerk_hash) DO UPDATE SET kept_until = greatest(erased_accounts.kept_until, EXCLUDED.kept_until)`;

const keptUntil = (at: Date): Date => new Date(at.getTime() + ERASED_KEPT_MS);

const STATE = 'RETURNING id, clerk_user_id, automatos_erased_at, clerk_deleted_at';

function stateOf(rows: readonly unknown[]): EraseState | null {
  const [row] = rows;
  if (row === undefined) return null;
  const parsed = StateRow.parse(row);
  return {
    personId: parsed.id,
    clerkUserId: parsed.clerk_user_id as ClerkUserId,
    automatosErased: parsed.automatos_erased_at !== null,
    clerkDeleted: parsed.clerk_deleted_at !== null,
  };
}

async function tombstones(tx: Queryable, memberIds: readonly string[], at: Date): Promise<void> {
  // Cheers on their lines go with the lines; their own cheers go with their memberships (CASCADE).
  await tx.query('DELETE FROM cheers WHERE event_id IN (SELECT id FROM chat_events WHERE member_id = ANY($1::uuid[]))', [[...memberIds]]);
  await tx.query('DELETE FROM cheers_pushed WHERE event_id IN (SELECT id FROM chat_events WHERE member_id = ANY($1::uuid[]))', [
    [...memberIds],
  ]);
  await tx.query(
    `UPDATE chat_events SET type = 'left', member_id = NULL, day = NULL, data = '{}', removed_at = coalesce(removed_at, $2),
            seq = ${NEXT_SEQ}
      WHERE member_id = ANY($1::uuid[])`,
    [[...memberIds], at],
  );
}

type Scrub = Readonly<{ kind: 'keep' }> | Readonly<{ kind: 'change' | 'take_back'; data: unknown }>;

/** In the place of a title taken back with its line: a poll lists only a line it can read in `gone`. */
const NO_TITLE = '-';

/** A `together` line without them: taken back, title and all, when the workout was theirs, and once fewer
 * than two are left to name. */
function scrubOfTogether(data: TogetherData, gone: ReadonlySet<string>): Scrub {
  if (data.wordsBy !== undefined && gone.has(data.wordsBy)) return { kind: 'take_back', data: { title: NO_TITLE, people: [] } };
  const kept = peopleKept(data, (id) => !gone.has(id));
  if (kept === null) return { kind: 'take_back', data: { ...data, people: [] } };
  return kept === data ? { kind: 'keep' } : { kind: 'change', data: kept };
}

/** What becomes of a crown, a round-up or a `together` line once the memberIds are taken out of it. */
function scrubOf(type: string, data: unknown, gone: ReadonlySet<string>): Scrub {
  const line = eventDataOf(type, data);
  if (line?.type === 'crown') {
    const holders = line.data.holders.filter((id) => !gone.has(id));
    if (holders.length === line.data.holders.length) return { kind: 'keep' };
    return { kind: holders.length === 0 ? 'take_back' : 'change', data: { ...line.data, holders } };
  }
  if (line?.type === 'round_up') {
    const people = line.data.people.filter((row) => !gone.has(row.memberId));
    return people.length === line.data.people.length ? { kind: 'keep' } : { kind: 'change', data: { ...line.data, people } };
  }
  if (line?.type === 'together') return scrubOfTogether(line.data, gone);
  return { kind: 'keep' };
}

async function scrubWeekLines(tx: Queryable, groupIds: readonly string[], memberIds: readonly string[], at: Date): Promise<void> {
  const found = await tx.query(
    `SELECT id, type, data FROM chat_events
      WHERE group_id = ANY($1::uuid[]) AND type IN ('crown', 'round_up', 'together') AND removed_at IS NULL`,
    [[...groupIds]],
  );
  const gone = new Set(memberIds);
  for (const row of found.rows.map((one) => LineRow.parse(one))) {
    const scrub = scrubOf(row.type, row.data, gone);
    if (scrub.kind === 'keep') continue;
    await tx.query(
      `UPDATE chat_events SET data = $2, removed_at = CASE WHEN $3::boolean THEN $4::timestamptz ELSE removed_at END, seq = ${NEXT_SEQ}
        WHERE id = $1`,
      [row.id, JSON.stringify(scrub.data), scrub.kind === 'take_back', at],
    );
  }
}

/** The last step found a membership still current (a join that raced the erase): every group must
 * have its new owner, or have gone, before the person's row goes. The run stops; the next carries on. */
export class MembershipsRemain extends Error {
  constructor() {
    super('A membership of the person has not ended.');
    this.name = 'MembershipsRemain';
  }
}

async function removePerson(db: Db, personId: PersonId, at: Date): Promise<void> {
  await db.transaction(async (tx) => {
    // The person's row first: a join takes it (members_person_cap) before it writes its line, so
    // one that raced the erase has either committed (and is seen below) or waits and then finds
    // no person. Then the groups' lines, in group id order.
    await tx.query('SELECT 1 FROM people WHERE id = $1 FOR UPDATE', [personId]);
    const current = await tx.query('SELECT 1 FROM members WHERE person_id = $1 AND left_at IS NULL LIMIT 1', [personId]);
    if (current.rows.length > 0) throw new MembershipsRemain();
    const members = (await tx.query('SELECT id, group_id FROM members WHERE person_id = $1', [personId])).rows.map((row) =>
      MemberRow.parse(row),
    );
    const memberIds = members.map((member) => member.id);
    const groupIds = [...new Set(members.map((member) => member.group_id))].sort();
    for (const groupId of groupIds) await lockLines(tx, groupId);
    if (memberIds.length > 0) {
      await tombstones(tx, memberIds, at);
      await scrubWeekLines(tx, groupIds, memberIds, at);
    }
    await tx.query(
      `UPDATE group_rooms SET synced = jsonb_set(synced, '{members}', (synced -> 'members') - $1::text)
        WHERE synced -> 'members' ? $1::text`,
      [personId],
    );
    const clerk = ClerkRow.parse((await tx.query('SELECT clerk_user_id FROM people WHERE id = $1', [personId])).rows[0]);
    await tx.query(KEEP_HASH, [clerkHashOf(clerk.clerk_user_id as ClerkUserId), keptUntil(at)]);
    await tx.query('DELETE FROM people WHERE id = $1', [personId]);
  });
}

async function standingOf(db: Db, clerkUserId: ClerkUserId, at: Date): Promise<Standing> {
  const result = await db.query(
    `SELECT EXISTS (SELECT 1 FROM erased_accounts WHERE clerk_hash = $2 AND kept_until > $3) AS erased,
            EXISTS (SELECT 1 FROM people WHERE clerk_user_id = $1 AND erasing_at IS NOT NULL) AS erasing`,
    [clerkUserId, clerkHashOf(clerkUserId), at],
  );
  const row = StandingRow.parse(result.rows[0]);
  if (row.erased) return 'erased';
  return row.erasing ? 'erasing' : 'none';
}

async function accountOf(db: Db, clerkUserId: ClerkUserId, at: Date): Promise<Account> {
  const found = await db.query('SELECT id, erasing_at, automatos_erased_at, clerk_deleted_at FROM people WHERE clerk_user_id = $1', [
    clerkUserId,
  ]);
  const [row] = found.rows;
  if (row !== undefined) {
    const person = AccountRow.parse(row);
    if (person.erasing_at === null) return { kind: 'kept', personId: person.id };
    const done = { automatosErased: person.automatos_erased_at !== null, clerkDeleted: person.clerk_deleted_at !== null };
    return { kind: 'erasing', personId: person.id, since: person.erasing_at, ...done };
  }
  const kept = await db.query('SELECT kept_until FROM erased_accounts WHERE clerk_hash = $1 AND kept_until > $2', [clerkHashOf(clerkUserId), at]);
  const [hash] = kept.rows;
  return hash === undefined ? { kind: 'none' } : { kind: 'erased', refusedUntil: KeptRow.parse(hash).kept_until };
}

async function leaseHeldUntil(db: Db, personId: PersonId, at: Date): Promise<Date | null> {
  const result = await db.query(
    `SELECT max(expires_at) AS until FROM (
       SELECT expires_at FROM turn_leases WHERE person_id = $1 AND expires_at > $2
       UNION ALL
       SELECT expires_at FROM request_marks WHERE person_id = $1 AND expires_at > $2) AS held`,
    [personId, at],
  );
  return HeldRow.parse(result.rows[0]).until;
}

/** The ids of the person's current memberships, in group id order: empty when they are in no group. */
async function currentMembersOf(db: Db, personId: PersonId): Promise<string[]> {
  const result = await db.query('SELECT id FROM members WHERE person_id = $1 AND left_at IS NULL ORDER BY group_id', [personId]);
  return result.rows.map((row) => z.object({ id: z.string() }).parse(row).id);
}

/** Sets the delete-all mark on the person with this Clerk user id, when none is set: their id, else null. */
async function markByClerk(db: Db, clerkUserId: ClerkUserId, at: Date): Promise<PersonId | null> {
  const result = await db.query(
    'UPDATE people SET erasing_at = $2 WHERE clerk_user_id = $1 AND erasing_at IS NULL RETURNING id',
    [clerkUserId, at],
  );
  const [row] = result.rows;
  return row === undefined ? null : PersonRow.parse(row).id;
}

export function createEraseStore(db: Db): EraseStore {
  const run = async (text: string, params: readonly unknown[]): Promise<void> => {
    await db.query(text, params);
  };
  const stale = (at: Date): Date => new Date(at.getTime() - ERASE_CLAIM_MS);
  return Object.freeze({
    standingOf: (clerkUserId: ClerkUserId, at: Date) => standingOf(db, clerkUserId, at),
    accountOf: (clerkUserId: ClerkUserId, at: Date) => accountOf(db, clerkUserId, at),
    markByClerk: (clerkUserId: ClerkUserId, at: Date) => markByClerk(db, clerkUserId, at),
    markErased: (clerkUserId: ClerkUserId, at: Date) => run(KEEP_HASH, [clerkHashOf(clerkUserId), keptUntil(at)]),
    forgetErased: async (at: Date): Promise<number> => {
      const result = await db.query('DELETE FROM erased_accounts WHERE kept_until <= $1 RETURNING 1', [at]);
      return result.rows.length;
    },
    begin: async (personId: PersonId, at: Date): Promise<EraseState | null> => {
      const result = await db.query(
        `UPDATE people SET erasing_at = coalesce(erasing_at, $2), erase_claimed_at = $2
          WHERE id = $1 AND (erase_claimed_at IS NULL OR erase_claimed_at < $3) ${STATE}`,
        [personId, at, stale(at)],
      );
      return stateOf(result.rows);
    },
    claim: async (personId: PersonId, at: Date): Promise<EraseState | null> => {
      const result = await db.query(
        `UPDATE people SET erase_claimed_at = $2
          WHERE id = $1 AND erasing_at IS NOT NULL AND (erase_claimed_at IS NULL OR erase_claimed_at < $3) ${STATE}`,
        [personId, at, stale(at)],
      );
      return stateOf(result.rows);
    },
    release: (personId: PersonId) => run('UPDATE people SET erase_claimed_at = NULL WHERE id = $1', [personId]),
    automatosDone: (personId: PersonId, at: Date) => run('UPDATE people SET automatos_erased_at = $2 WHERE id = $1', [personId, at]),
    clerkDone: (personId: PersonId, at: Date) => run('UPDATE people SET clerk_deleted_at = $2 WHERE id = $1', [personId, at]),
    unfinished: async (at: Date, staleMs: number): Promise<PersonId[]> => {
      const result = await db.query(
        `SELECT id FROM people
          WHERE erasing_at IS NOT NULL AND (clerk_deleted_at IS NOT NULL OR erasing_at < $1)
            AND (erase_claimed_at IS NULL OR erase_claimed_at < $2)
          ORDER BY erasing_at LIMIT 100`,
        [new Date(at.getTime() - staleMs), stale(at)],
      );
      return result.rows.map((row) => PersonRow.parse(row).id);
    },
    leaseHeldUntil: (personId: PersonId, at: Date) => leaseHeldUntil(db, personId, at),
    currentMembersOf: (personId: PersonId) => currentMembersOf(db, personId),
    removePerson: (personId: PersonId, at: Date) => removePerson(db, personId, at),
  });
}
