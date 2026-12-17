// Blocks, by person (docs/api.md, "Block"), and which member wrote each message the server posted
// into a group's room (room_posts: the message's id and the member, never words), so a quote of a
// blocked person's message can be hidden. Every row read is checked with zod; every statement is
// parameterised.

import { z } from 'zod';

import type { Db } from '../people/db.js';
import type { PersonId } from '../people/ids.js';

export type Blocked = Readonly<{ memberId: string; displayName: string }>;

/** What a blocker must not see in a group: the blocked people's memberships (every one they had in
 * it) and the messages those memberships posted. */
export type BlockedView = Readonly<{ members: ReadonlySet<string>; posts: ReadonlySet<string> }>;

export const NOTHING_BLOCKED: BlockedView = Object.freeze({ members: new Set<string>(), posts: new Set<string>() });

export interface BlockStore {
  block(blocker: PersonId, blocked: PersonId, at: Date): Promise<void>;
  unblock(blocker: PersonId, blocked: PersonId): Promise<void>;
  /** The current members of the group the person blocked, in the group's order. */
  blockedIn(blocker: PersonId, groupId: string): Promise<Blocked[]>;
  /** The people the person blocked who are current members of any of these groups (the blocker's,
   * joined first first): each once, named by their membership in the first of them they share. */
  blockedAmong(blocker: PersonId, groupIds: readonly string[]): Promise<Blocked[]>;
  viewOf(blocker: PersonId, groupId: string): Promise<BlockedView>;
  /** Every membership in the group of a person the person blocked or who blocked them: what
   * PRD-002 adds (plans, cheers, the book, the challenge) shows nothing of either to the other. */
  apartIn(personId: PersonId, groupId: string): Promise<ReadonlySet<string>>;
  /** Every current member of the group in a block, either way, with another current member of it: who
   * words to the whole room leave out of what one of the two may not see (chat/ahead-facts.ts). */
  blockedPairsIn(groupId: string): Promise<ReadonlySet<string>>;
  /** A message the server posted into the group's room for a member. */
  recordPost(messageId: string, groupId: string, memberId: string, at: Date): Promise<void>;
}

const BlockedRow = z.object({ member_id: z.string(), display_name: z.string().nullable() });
const IdRow = z.object({ id: z.string() });

async function viewOf(db: Db, blocker: PersonId, groupId: string): Promise<BlockedView> {
  const members = await db.query(
    `SELECT m.id FROM members m JOIN blocks b ON b.blocked_id = m.person_id
      WHERE b.blocker_id = $1 AND m.group_id = $2`,
    [blocker, groupId],
  );
  const ids = members.rows.map((row) => IdRow.parse(row).id);
  if (ids.length === 0) return NOTHING_BLOCKED;
  const posts = await db.query('SELECT message_id AS id FROM room_posts WHERE member_id = ANY($1::uuid[])', [ids]);
  return { members: new Set(ids), posts: new Set(posts.rows.map((row) => IdRow.parse(row).id)) };
}

async function apartIn(db: Db, personId: PersonId, groupId: string): Promise<ReadonlySet<string>> {
  const result = await db.query(
    `SELECT m.id FROM members m
      WHERE m.group_id = $2
        AND EXISTS (SELECT 1 FROM blocks b
                     WHERE (b.blocker_id = $1 AND b.blocked_id = m.person_id) OR (b.blocked_id = $1 AND b.blocker_id = m.person_id))`,
    [personId, groupId],
  );
  return new Set(result.rows.map((row) => IdRow.parse(row).id));
}

async function blockedPairsIn(db: Db, groupId: string): Promise<ReadonlySet<string>> {
  const result = await db.query(
    `SELECT DISTINCT one.id
       FROM blocks b
       JOIN members blocker ON blocker.person_id = b.blocker_id AND blocker.group_id = $1 AND blocker.left_at IS NULL
       JOIN members blocked ON blocked.person_id = b.blocked_id AND blocked.group_id = $1 AND blocked.left_at IS NULL
      CROSS JOIN LATERAL (VALUES (blocker.id), (blocked.id)) AS one (id)`,
    [groupId],
  );
  return new Set(result.rows.map((row) => IdRow.parse(row).id));
}

const AmongRow = BlockedRow.extend({ place: z.number().int(), joined_at: z.date() });

async function blockedAmong(db: Db, blocker: PersonId, groupIds: readonly string[]): Promise<Blocked[]> {
  const result = await db.query(
    `SELECT * FROM (
       SELECT DISTINCT ON (m.person_id) m.id AS member_id, p.display_name,
              array_position($2::uuid[], m.group_id)::int AS place, m.joined_at
         FROM blocks b JOIN members m ON m.person_id = b.blocked_id JOIN people p ON p.id = m.person_id
        WHERE b.blocker_id = $1 AND m.group_id = ANY($2::uuid[]) AND m.left_at IS NULL
        ORDER BY m.person_id, array_position($2::uuid[], m.group_id), m.joined_at, m.id) firsts
      ORDER BY place, joined_at, member_id`,
    [blocker, [...groupIds]],
  );
  return result.rows.map((row) => {
    const parsed = AmongRow.parse(row);
    return { memberId: parsed.member_id, displayName: parsed.display_name ?? '' };
  });
}

export function createBlockStore(db: Db): BlockStore {
  return Object.freeze({
    block: async (blocker: PersonId, blocked: PersonId, at: Date): Promise<void> => {
      await db.query('INSERT INTO blocks (blocker_id, blocked_id, blocked_at) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING', [
        blocker,
        blocked,
        at,
      ]);
    },
    unblock: async (blocker: PersonId, blocked: PersonId): Promise<void> => {
      await db.query('DELETE FROM blocks WHERE blocker_id = $1 AND blocked_id = $2', [blocker, blocked]);
    },
    blockedIn: async (blocker: PersonId, groupId: string): Promise<Blocked[]> => {
      const result = await db.query(
        `SELECT m.id AS member_id, p.display_name
           FROM blocks b JOIN members m ON m.person_id = b.blocked_id JOIN people p ON p.id = m.person_id
          WHERE b.blocker_id = $1 AND m.group_id = $2 AND m.left_at IS NULL
          ORDER BY m.joined_at, m.id`,
        [blocker, groupId],
      );
      return result.rows.map((row) => {
        const parsed = BlockedRow.parse(row);
        return { memberId: parsed.member_id, displayName: parsed.display_name ?? '' };
      });
    },
    blockedAmong: (blocker: PersonId, groupIds: readonly string[]) => blockedAmong(db, blocker, groupIds),
    viewOf: (blocker: PersonId, groupId: string) => viewOf(db, blocker, groupId),
    apartIn: (personId: PersonId, groupId: string) => apartIn(db, personId, groupId),
    blockedPairsIn: (groupId: string) => blockedPairsIn(db, groupId),
    recordPost: async (messageId: string, groupId: string, memberId: string, at: Date): Promise<void> => {
      await db.query(
        'INSERT INTO room_posts (message_id, group_id, member_id, posted_at) VALUES ($1, $2, $3, $4) ON CONFLICT DO NOTHING',
        [messageId, groupId, memberId, at],
      );
    },
  });
}
