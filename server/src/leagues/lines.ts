// The event lines a league writes in its teams' timelines, inside a change's transaction that holds
// every such group's lines (leagues/locks.ts): `league` when a team joins, `league_crown` when a week's
// crown is given. A line holds names only (chat/ahead-data.ts): never a team's id, a group's or a score.
//
// When the league's owner takes a team out, its name goes from the other teams' timelines: the line
// that told its joining is taken back, and the crowns it took name it no longer (a crown it took
// alone is taken back). A team that leaves by itself, or whose group goes, stays in them: it was
// there.

import { randomUUID } from 'node:crypto';

import { z } from 'zod';

import { NEXT_SEQ } from '../chat/events-store.js';
import type { Queryable } from '../people/db.js';
import type { League, Team } from './read.js';

const IdRow = z.object({ id: z.string() });

/** "{team} joined {league}", in each of the groups' timelines. */
export async function joinedLines(tx: Queryable, groupIds: readonly string[], data: Readonly<{ league: string; team: string }>, at: Date): Promise<void> {
  for (const groupId of groupIds) {
    await tx.query(`INSERT INTO chat_events (id, group_id, type, data, created_at) VALUES ($1, $2, 'league', $3, $4)`, [
      randomUUID(),
      groupId,
      JSON.stringify(data),
      at,
    ]);
  }
}

/** A week's crown in a group's timeline: the line's id; null when the group has one for that week already. */
export async function crownLine(tx: Queryable, groupId: string, data: Readonly<{ week: string; teams: readonly string[] }>, at: Date): Promise<string | null> {
  const written = await tx.query(
    `INSERT INTO chat_events (id, group_id, type, week_monday, data, created_at) VALUES ($1, $2, 'league_crown', $3, $4, $5)
     ON CONFLICT (group_id, week_monday) WHERE type = 'league_crown' AND removed_at IS NULL DO NOTHING
     RETURNING id`,
    [randomUUID(), groupId, data.week, JSON.stringify(data), at],
  );
  return written.rows[0] === undefined ? null : IdRow.parse(written.rows[0]).id;
}

/** A team taken out: its name leaves the timelines of the teams still in. */
export async function forgetTeam(tx: Queryable, league: League, gone: Team, left: readonly Team[], at: Date): Promise<void> {
  const groupIds = left.map((team) => team.groupId);
  await tx.query(
    `UPDATE chat_events SET removed_at = $2, seq = ${NEXT_SEQ}
      WHERE group_id = ANY($1::uuid[]) AND type = 'league' AND removed_at IS NULL
        AND created_at = $3 AND data->>'league' = $4 AND data->>'team' = $5`,
    [groupIds, at, gone.joinedAt, league.name, gone.joinedAs],
  );
  // Another team of the same name keeps the crowns they can no longer be told apart on.
  if (left.some((team) => team.name === gone.name)) return;
  const crowns = `group_id = ANY($1::uuid[]) AND type = 'league_crown' AND removed_at IS NULL
        AND week_monday >= $2::date AND data->'teams' ? $3`;
  const params = [groupIds, league.firstMonday, gone.name];
  await tx.query(
    `UPDATE chat_events SET removed_at = $4, seq = ${NEXT_SEQ} WHERE ${crowns} AND data->'teams' = jsonb_build_array($3::text)`,
    [...params, at],
  );
  await tx.query(
    `UPDATE chat_events SET data = jsonb_set(data, '{teams}', (data->'teams') - $3::text), seq = ${NEXT_SEQ} WHERE ${crowns}`,
    params,
  );
}
