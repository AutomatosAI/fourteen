// The live chat's two statements: who in a group may be told anything now (the hub's one read per
// group per wake), and the server's own notification that a coach is answering (announce.ts).
// Parameterised; every row read is checked with zod.

import { z } from 'zod';

import type { Coach } from '../chat/coaches.js';
import type { Queryable } from '../people/db.js';
import { ANSWERING_CHANNEL, answeringPayload } from './channel.js';

export type LiveStore = Readonly<{
  /** The group's current members whose delete-all has not begun: their person ids. */
  audienceOf: (groupId: string) => Promise<ReadonlySet<string>>;
  /** Tells every server's listener that a coach's turn in the group started or ended. */
  answering: (groupId: string, coach: Coach, on: boolean) => Promise<void>;
}>;

const PersonRow = z.object({ person_id: z.string() });

export function createLiveStore(db: Queryable): LiveStore {
  return Object.freeze({
    audienceOf: async (groupId: string): Promise<ReadonlySet<string>> => {
      const result = await db.query(
        `SELECT m.person_id FROM members m JOIN people p ON p.id = m.person_id
          WHERE m.group_id = $1 AND m.left_at IS NULL AND p.erasing_at IS NULL`,
        [groupId],
      );
      return new Set(result.rows.map((row) => PersonRow.parse(row).person_id));
    },
    answering: async (groupId: string, coach: Coach, on: boolean): Promise<void> => {
      await db.query('SELECT pg_notify($1, $2)', [ANSWERING_CHANNEL, answeringPayload(groupId, coach, on)]);
    },
  });
}
