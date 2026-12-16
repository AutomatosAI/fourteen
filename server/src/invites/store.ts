// Invites and joining (server/migrations, tables invites and members).
//
// One open invite a group: making one first takes the group's row lock, cancels any invite of the
// group not yet cancelled (an expired one too), then inserts the new code, so the table never holds
// two for a group (invites_one_open holds it too). A new code that is already taken (by any invite,
// ever) is picked again.
//
// A code that never existed, has expired, was cancelled or was replaced reads the same way: one
// query by the code and the time, which finds no row. The preview and the join both go through it.
//
// A join is one transaction: the invite's group is found and its row locked (FOR UPDATE), the person
// refused when they are in that group now (already_in_group), its current members counted, and the
// person inserted only when there are fewer than 20. Two joins for
// the last place wait for each other on the lock, so the second sees 20 and is refused. Then the
// joiner's display name is compared with the current members' (people/store.ts `nameHeld`): one
// already held is refused, name_taken, and two joins with one name wait on the same lock. The
// database's own members_cap trigger and members_one_current_membership index refuse the same
// cases should anything get past this code, and members_person_cap a sixth group for the person,
// however many joins race (groups/refusal.ts). The person's targets are carried into the new
// membership (groups/carried-targets.ts), and the group's `joined` event line is written in the same
// transaction. Nothing here asks Automatos: the room catches up at its next call.

import { randomUUID } from 'node:crypto';

import { z } from 'zod';

import { joinedLine } from '../chat/events-store.js';
import { carryTargetsIn } from '../groups/carried-targets.js';
import { nextOf, seasonsOf } from '../groups/current-season.js';
import { MEMBER_ORDER } from '../groups/order.js';
import { GroupRefusal, refusalOf } from '../groups/refusal.js';
import { GROUP_MAX_PEOPLE } from '../groups/season.js';
import type { Db, Queryable } from '../people/db.js';
import type { PersonId } from '../people/ids.js';
import { localDateOf } from '../scoring/calendar.js';
import { nameHeld, otherNamesIn } from '../people/store.js';
import { INVITE_LIFETIME_MS, newInviteCode, type InviteCode } from './codes.js';

export type OpenInvite = Readonly<{ code: InviteCode; expiresAt: Date }>;

/** What "Join" shows: names only, never a memberId or a product id. */
export type InvitePreview = Readonly<{
  groupName: string;
  ownerName: string;
  memberNames: readonly string[];
  people: number;
  forfeit: string | null;
  /** The season to come while the current one runs (a warm-up's January): its dates and forfeit. */
  nextSeason: Readonly<{ startsOn: string; endsOn: string; forfeit: string | null }> | null;
}>;

/** How many times a new code is picked when the one picked is taken. */
const CODE_ATTEMPTS = 5;

export class NoFreeCode extends Error {
  constructor() {
    super('No free invite code was found.');
    this.name = 'NoFreeCode';
  }
}

const InviteRow = z.object({ code: z.string(), expires_at: z.date() });
const PreviewRow = z.object({
  group_id: z.string(),
  time_zone: z.string(),
  group_name: z.string(),
  owner_name: z.string(),
  member_names: z.array(z.string()),
});
const GroupIdRow = z.object({ id: z.string(), time_zone: z.string() });
const CountRow = z.object({ people: z.number().int() });
const NameRow = z.object({ display_name: z.string().nullable() });

const VALID_INVITE = 'i.code = $1 AND i.cancelled_at IS NULL AND i.expires_at > $2';
/** A person the owner removed: every code of that group answers them as a code that does not exist. */
const NOT_BANNED = 'NOT EXISTS (SELECT 1 FROM group_bans gb WHERE gb.group_id = i.group_id AND gb.person_id = $3)';
/** Never before the invite was made: a request's clock read before it waited on the group's lock
 * (or another replica's clock) can be a moment behind the invite it stops. */
const CANCEL_OPEN =
  'UPDATE invites SET cancelled_at = GREATEST($2::timestamptz, created_at) WHERE group_id = $1 AND cancelled_at IS NULL';

async function insertCode(q: Queryable, groupId: string, code: InviteCode, at: Date): Promise<OpenInvite | null> {
  const expiresAt = new Date(at.getTime() + INVITE_LIFETIME_MS);
  const result = await q.query(
    `INSERT INTO invites (code, group_id, created_at, expires_at) VALUES ($1, $2, $3, $4)
     ON CONFLICT (code) DO NOTHING
     RETURNING code, expires_at`,
    [code, groupId, at, expiresAt],
  );
  const [row] = result.rows;
  if (row === undefined) return null;
  const parsed = InviteRow.parse(row);
  return { code: parsed.code as InviteCode, expiresAt: parsed.expires_at };
}

/** Inside a transaction: stops the group's open invite and makes a new one. */
export async function replaceInvite(
  q: Queryable,
  groupId: string,
  at: Date,
  makeCode: () => InviteCode = newInviteCode,
): Promise<OpenInvite> {
  await q.query('SELECT 1 FROM groups WHERE id = $1 FOR UPDATE', [groupId]);
  await q.query(CANCEL_OPEN, [groupId, at]);
  for (let attempt = 0; attempt < CODE_ATTEMPTS; attempt += 1) {
    const made = await insertCode(q, groupId, makeCode(), at);
    if (made !== null) return made;
  }
  throw new NoFreeCode();
}

export interface InviteStore {
  /** Stops the group's open invite, if any, and makes a new one. */
  replace(groupId: string, at: Date): Promise<OpenInvite>;
  /** Stops the group's open invite, if any. */
  cancel(groupId: string, at: Date): Promise<void>;
  /** What "Join" shows, or null for a code that does not work at `at` (or for this person). */
  preview(code: InviteCode, personId: PersonId, at: Date): Promise<InvitePreview | null>;
  /** Adds the person to the code's group; the group's id. Throws a GroupRefusal. */
  join(code: InviteCode, personId: PersonId, at: Date): Promise<string>;
}

async function preview(db: Db, code: InviteCode, personId: PersonId, at: Date): Promise<InvitePreview | null> {
  const result = await db.query(
    `SELECT g.id AS group_id, g.time_zone, g.name AS group_name,
            (SELECT p.display_name FROM members m JOIN people p ON p.id = m.person_id
              WHERE m.group_id = g.id AND m.role = 'owner' AND m.left_at IS NULL) AS owner_name,
            (SELECT coalesce(json_agg(p.display_name ORDER BY ${MEMBER_ORDER}), '[]'::json)
               FROM members m JOIN people p ON p.id = m.person_id
              WHERE m.group_id = g.id AND m.left_at IS NULL) AS member_names
       FROM invites i JOIN groups g ON g.id = i.group_id
      WHERE ${VALID_INVITE} AND ${NOT_BANNED}`,
    [code, at, personId],
  );
  const [row] = result.rows;
  if (row === undefined) return null;
  const parsed = PreviewRow.parse(row);
  // The forfeit is the current season's on the group's clock (groups/current-season.ts); the next
  // season's is shown too while one is to come.
  const seasons = await seasonsOf(db, parsed.group_id, localDateOf(at, parsed.time_zone));
  const next = nextOf(seasons);
  return {
    groupName: parsed.group_name,
    ownerName: parsed.owner_name,
    memberNames: parsed.member_names,
    people: parsed.member_names.length,
    forfeit: seasons.current.forfeit,
    nextSeason: next === null ? null : { startsOn: next.startsOn, endsOn: next.endsOn, forfeit: next.forfeit },
  };
}

async function joinIn(tx: Queryable, code: InviteCode, personId: PersonId, at: Date): Promise<string> {
  const found = await tx.query(
    `SELECT g.id, g.time_zone FROM invites i JOIN groups g ON g.id = i.group_id WHERE ${VALID_INVITE} AND ${NOT_BANNED} FOR UPDATE OF g`,
    [code, at, personId],
  );
  const [row] = found.rows;
  if (row === undefined) throw new GroupRefusal('invite_not_found');
  const { id: groupId, time_zone: zone } = GroupIdRow.parse(row);
  const already = await tx.query('SELECT 1 FROM members WHERE group_id = $1 AND person_id = $2 AND left_at IS NULL', [groupId, personId]);
  if (already.rows.length > 0) throw new GroupRefusal('already_in_group');
  const counted = await tx.query(
    'SELECT count(*)::int AS people FROM members WHERE group_id = $1 AND left_at IS NULL',
    [groupId],
  );
  if (CountRow.parse(counted.rows[0]).people >= GROUP_MAX_PEOPLE) throw new GroupRefusal('group_full');
  // The person's row locked before the name is read, as a rename locks it: a rename and a join that
  // race wait in turn (people/store.ts setDisplayName).
  const name = NameRow.parse((await tx.query('SELECT display_name FROM people WHERE id = $1 FOR UPDATE', [personId])).rows[0]);
  if (name.display_name !== null && nameHeld(await otherNamesIn(tx, groupId, personId), name.display_name)) {
    throw new GroupRefusal('name_taken');
  }
  const memberId = randomUUID();
  await tx.query(
    `INSERT INTO members (id, group_id, person_id, role, joined_at) VALUES ($1, $2, $3, 'member', $4)`,
    [memberId, groupId, personId, at],
  );
  await carryTargetsIn(tx, { memberId, personId, zone, at });
  await joinedLine(tx, groupId, memberId, at);
  return groupId;
}

export function createInviteStore(db: Db): InviteStore {
  return Object.freeze({
    replace: (groupId: string, at: Date) => db.transaction((tx) => replaceInvite(tx, groupId, at)),
    cancel: async (groupId: string, at: Date): Promise<void> => {
      await db.query(CANCEL_OPEN, [
        groupId,
        at,
      ]);
    },
    preview: (code: InviteCode, personId: PersonId, at: Date) => preview(db, code, personId, at),
    join: async (code: InviteCode, personId: PersonId, at: Date): Promise<string> => {
      try {
        return await db.transaction((tx) => joinIn(tx, code, personId, at));
      } catch (error) {
        throw refusalOf(error);
      }
    },
  });
}
