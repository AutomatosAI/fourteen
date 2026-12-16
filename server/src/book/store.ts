// The book in the database (migrations/1797292800001_fourteen-book.sql): a person's own workouts and
// recipes, and the ones they shared into their groups (book_shares, one row an item and group:
// migrations/1797465600000_fourteen-several-groups.sql). Every row read is checked with zod (the
// content by the book's own schema: a row it cannot read is left out); every statement is
// parameterised.
//
// Sharing and taking out write the item's `book` line in that group (one line an item and group) in
// one transaction, in the order leaving takes its locks (the group's lines, then the member's row),
// so an item is shared only by a current member. A line taken back loses its title (a person's words do not stay in it) and its cheers.
// At most BOOK_MAX items a person: the count is read under a lock on the person's row.

import { randomUUID } from 'node:crypto';

import { z } from 'zod';

import { lockLines, NEXT_SEQ } from '../chat/events-store.js';
import { lockCurrent } from '../groups/current-member.js';
import type { Db, Queryable } from '../people/db.js';
import { isPersonId, type PersonId } from '../people/ids.js';
import { draftContent, type Content } from './content.js';

export const BOOK_MAX = 100;
export const WRITERS = ['trainer', 'chef', 'app'] as const;
export type Writer = (typeof WRITERS)[number];

export type BookItem = Readonly<{
  id: string;
  personId: PersonId;
  content: Content;
  by: Writer | null;
  createdAt: Date;
  /** The membership that shared it into the group asked for, or null. */
  sharedMemberId: string | null;
  /** The groups it is shared in now, by current memberships of its person (read for `mine` only). */
  sharedIn: readonly string[];
}>;

export type Shared = 'shared' | 'already' | 'not_found';

export interface BookStore {
  /** The person's items, newest first; `sharedMemberId` is about `groupId` (null: none asked). */
  mine(personId: PersonId, groupId: string | null): Promise<BookItem[]>;
  /** The items current members of the group shared, the latest shared first. */
  inGroup(groupId: string): Promise<BookItem[]>;
  itemOf(id: string): Promise<BookItem | null>;
  /** Keeps an item for the person: it, or null when they hold BOOK_MAX already. */
  add(personId: PersonId, content: Content, by: Writer | null, at: Date): Promise<BookItem | null>;
  /** Deletes the person's item and takes back any line it has, shared or being shared. */
  remove(personId: PersonId, id: string, at: Date): Promise<void>;
  /** Shares the person's item in the member's group. Throws MembershipEnded when the member has left. */
  share(ask: Readonly<{ id: string; personId: PersonId; groupId: string; memberId: string; at: Date }>): Promise<Shared>;
  /** Takes an item out of the group's book: whether it was in it. */
  unshare(id: string, groupId: string, at: Date): Promise<boolean>;
}

const ItemRow = z.object({
  id: z.string(),
  person_id: z.string().refine(isPersonId),
  content: z.unknown(),
  written_by: z.enum(WRITERS).nullable(),
  created_at: z.date(),
  shared_member_id: z.string().nullable(),
  shared_in: z.array(z.string()),
});
const CountRow = z.object({ count: z.number().int() });
const IdRow = z.object({ id: z.string() });

const COLUMNS = 'b.id, b.person_id, b.content, b.written_by, b.created_at';
/** An item with nothing about sharing. */
const UNSHARED = `${COLUMNS}, NULL::uuid AS shared_member_id, '{}'::text[] AS shared_in`;
/** The membership that shared item `b` into group $2, while it is current. */
const SHARED_INTO = `(SELECT s.member_id FROM book_shares s JOIN members m ON m.id = s.member_id
                       WHERE s.item_id = b.id AND m.group_id = $2::uuid AND m.left_at IS NULL)`;
/** Every group item `b` is shared in, by current memberships. */
const SHARED_IN = `coalesce((SELECT array_agg(m.group_id::text ORDER BY m.joined_at, m.id) FROM book_shares s
                     JOIN members m ON m.id = s.member_id WHERE s.item_id = b.id AND m.left_at IS NULL), '{}'::text[])`;

function itemOfRow(row: unknown): BookItem | null {
  const parsed = ItemRow.parse(row);
  const content = draftContent.safeParse(parsed.content);
  if (!content.success) return null;
  return {
    id: parsed.id,
    personId: parsed.person_id,
    content: content.data,
    by: parsed.written_by,
    createdAt: parsed.created_at,
    sharedMemberId: parsed.shared_member_id,
    sharedIn: parsed.shared_in,
  };
}

const itemsOf = (rows: readonly unknown[]): BookItem[] =>
  rows.flatMap((row) => {
    const item = itemOfRow(row);
    return item === null ? [] : [item];
  });

async function add(db: Db, personId: PersonId, content: Content, by: Writer | null, at: Date): Promise<BookItem | null> {
  return db.transaction(async (tx) => {
    await tx.query('SELECT 1 FROM people WHERE id = $1 FOR UPDATE', [personId]);
    const counted = await tx.query('SELECT count(*)::int AS count FROM book_items WHERE person_id = $1', [personId]);
    if (CountRow.parse(counted.rows[0]).count >= BOOK_MAX) return null;
    const id = randomUUID();
    await tx.query(
      'INSERT INTO book_items (id, person_id, kind, content, written_by, created_at) VALUES ($1, $2, $3, $4, $5, $6)',
      [id, personId, content.kind, JSON.stringify(content), by, at],
    );
    return { id, personId, content, by, createdAt: at, sharedMemberId: null, sharedIn: [] };
  });
}

/** Takes the item's line back in one group (or in every group: null), where it shows: no title, no
 * cheers. */
export async function takeBookLineBack(tx: Queryable, id: string, at: Date, groupId: string | null = null): Promise<void> {
  const taken = await tx.query(
    `UPDATE chat_events SET removed_at = $2, seq = ${NEXT_SEQ}, data = jsonb_set(data, '{title}', '""')
      WHERE type = 'book' AND data ->> 'itemId' = $1 AND removed_at IS NULL AND ($3::uuid IS NULL OR group_id = $3::uuid)
      RETURNING id`,
    [id, at, groupId],
  );
  const ids = taken.rows.map((row) => IdRow.parse(row).id);
  if (ids.length > 0) await tx.query('DELETE FROM cheers WHERE event_id = ANY($1::uuid[])', [ids]);
}

const GroupRow = z.object({ group_id: z.string() });

/** Every group the item's lines are in or could be written in now: the ones it is shared in, the ones
 * its lines show in, and the person's own (a share there may be under way). */
async function lineGroupsOf(tx: Queryable, personId: PersonId, id: string): Promise<string[]> {
  const found = await tx.query(
    `SELECT m.group_id FROM book_shares s JOIN book_items b ON b.id = s.item_id JOIN members m ON m.id = s.member_id
      WHERE b.id = $1 AND b.person_id = $2
     UNION SELECT e.group_id FROM chat_events e WHERE e.type = 'book' AND e.data ->> 'itemId' = $1::text
       AND EXISTS (SELECT 1 FROM book_items b WHERE b.id = $1 AND b.person_id = $2)
     UNION SELECT group_id FROM members WHERE person_id = $2 AND left_at IS NULL`,
    [id, personId],
  );
  return [...new Set(found.rows.map((row) => GroupRow.parse(row).group_id))].sort();
}

/** Deletes the item, then takes its line back whatever the item said about sharing: a share that
 * ended just before the delete has written a line the item's row did not show at the first read.
 * The groups' lines are locked first, in order, as a share takes them before the item's row; a line
 * found in a group not locked yet (the person moved group meanwhile) has its group locked then. */
async function remove(db: Db, personId: PersonId, id: string, at: Date): Promise<void> {
  await db.transaction(async (tx) => {
    const locked = await lineGroupsOf(tx, personId, id);
    for (const groupId of locked) await lockLines(tx, groupId);
    const deleted = await tx.query('DELETE FROM book_items WHERE id = $1 AND person_id = $2 RETURNING id', [id, personId]);
    if (deleted.rows.length === 0) return;
    const lines = await tx.query(`SELECT group_id FROM chat_events WHERE type = 'book' AND data ->> 'itemId' = $1::text`, [id]);
    const later = lines.rows.map((row) => GroupRow.parse(row).group_id).filter((groupId) => !locked.includes(groupId));
    for (const groupId of [...new Set(later)].sort()) await lockLines(tx, groupId);
    await takeBookLineBack(tx, id, at);
  });
}

async function writeLine(tx: Queryable, item: BookItem, groupId: string, memberId: string, at: Date): Promise<void> {
  const data = JSON.stringify({ kind: item.content.kind, title: item.content.title, itemId: item.id });
  const moved = await tx.query(
    `UPDATE chat_events SET member_id = $3, data = $4, removed_at = NULL, seq = ${NEXT_SEQ}, created_at = $5
      WHERE type = 'book' AND data ->> 'itemId' = $1 AND group_id = $2 RETURNING id`,
    [item.id, groupId, memberId, data, at],
  );
  if (moved.rows.length > 0) return;
  await tx.query(`INSERT INTO chat_events (id, group_id, member_id, type, data, created_at) VALUES ($1, $2, $3, 'book', $4, $5)`, [
    randomUUID(),
    groupId,
    memberId,
    data,
    at,
  ]);
}

async function share(db: Db, ask: Parameters<BookStore['share']>[0]): Promise<Shared> {
  return db.transaction(async (tx) => {
    await lockLines(tx, ask.groupId);
    await lockCurrent(tx, ask.memberId);
    const found = await tx.query(`SELECT ${UNSHARED} FROM book_items b WHERE b.id = $1 AND b.person_id = $2 FOR UPDATE`, [
      ask.id,
      ask.personId,
    ]);
    const item = found.rows[0] === undefined ? null : itemOfRow(found.rows[0]);
    if (item === null) return 'not_found';
    const added = await tx.query(
      'INSERT INTO book_shares (item_id, member_id, shared_at) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING RETURNING item_id',
      [ask.id, ask.memberId, ask.at],
    );
    if (added.rows.length === 0) return 'already';
    await writeLine(tx, item, ask.groupId, ask.memberId, ask.at);
    return 'shared';
  });
}

async function unshare(db: Db, id: string, groupId: string, at: Date): Promise<boolean> {
  return db.transaction(async (tx) => {
    await lockLines(tx, groupId);
    const cleared = await tx.query(
      `DELETE FROM book_shares s USING members m WHERE s.item_id = $1 AND m.id = s.member_id AND m.group_id = $2
       RETURNING s.item_id`,
      [id, groupId],
    );
    if (cleared.rows.length === 0) return false;
    await takeBookLineBack(tx, id, at, groupId);
    return true;
  });
}

export function createBookStore(db: Db): BookStore {
  return Object.freeze({
    mine: async (personId: PersonId, groupId: string | null): Promise<BookItem[]> => {
      const result = await db.query(
        `SELECT ${COLUMNS}, ${SHARED_INTO} AS shared_member_id, ${SHARED_IN} AS shared_in
           FROM book_items b WHERE b.person_id = $1 ORDER BY b.created_at DESC, b.id`,
        [personId, groupId],
      );
      return itemsOf(result.rows);
    },
    inGroup: async (groupId: string): Promise<BookItem[]> => {
      const result = await db.query(
        `SELECT ${COLUMNS}, s.member_id AS shared_member_id, '{}'::text[] AS shared_in
           FROM book_shares s JOIN members m ON m.id = s.member_id JOIN book_items b ON b.id = s.item_id
          WHERE m.group_id = $1 AND m.left_at IS NULL ORDER BY s.shared_at DESC, b.id`,
        [groupId],
      );
      return itemsOf(result.rows);
    },
    itemOf: async (id: string): Promise<BookItem | null> => {
      const result = await db.query(`SELECT ${UNSHARED} FROM book_items b WHERE b.id = $1`, [id]);
      return result.rows[0] === undefined ? null : itemOfRow(result.rows[0]);
    },
    add: (personId: PersonId, content: Content, by: Writer | null, at: Date) => add(db, personId, content, by, at),
    remove: (personId: PersonId, id: string, at: Date) => remove(db, personId, id, at),
    share: (ask: Parameters<BookStore['share']>[0]) => share(db, ask),
    unshare: (id: string, groupId: string, at: Date) => unshare(db, id, groupId, at),
  });
}
