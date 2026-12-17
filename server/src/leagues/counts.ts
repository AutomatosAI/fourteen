// "Count me in" (docs/api.md, "Leagues"): a member's own choice, kept on their membership for the team
// their group has in its league now (league_counts). Off until they choose, asked again in a new
// league, and nobody else is ever told of it.
//
// Turning it on reads the group's place under a share lock, so a group leaving its league at the same
// moment either deletes the row written here or is seen to have left. Turning it off deletes every
// one the membership has, an ended league's too, so their days leave every table at once.

import { z } from 'zod';

import { lockCurrent } from '../groups/current-member.js';
import type { Db } from '../people/db.js';
import { CURRENT_TEAM, hasEnded, leagueById, teamsOf } from './read.js';
import { LeagueRefusal } from './refusal.js';

export type CountAsk = Readonly<{ memberId: string; groupId: string; on: boolean; at: Date }>;

const PlaceRow = z.object({ team_id: z.string(), league_id: z.string() });

/** Sets it. Throws MembershipEnded when the membership has ended, and `no_league` for a group that
 * plays no league, or one that has ended (its table stands). */
export function setCount(db: Db, { memberId, groupId, on, at }: CountAsk): Promise<void> {
  return db.transaction(async (tx) => {
    await lockCurrent(tx, memberId);
    if (!on) {
      await tx.query('DELETE FROM league_counts WHERE member_id = $1', [memberId]);
      return;
    }
    const found = await tx.query(`SELECT team_id, league_id FROM league_teams WHERE group_id = $1 AND ${CURRENT_TEAM} FOR SHARE`, [groupId]);
    if (found.rows[0] === undefined) throw new LeagueRefusal('no_league');
    const place = PlaceRow.parse(found.rows[0]);
    const league = await leagueById(tx, place.league_id);
    if (league === null || hasEnded(league, await teamsOf(tx, league.id), at)) throw new LeagueRefusal('no_league');
    await tx.query('INSERT INTO league_counts (member_id, team_id) VALUES ($1, $2) ON CONFLICT DO NOTHING', [memberId, place.team_id]);
  });
}

/** Whether the member counts for their group's team now. */
export async function countsNow(db: Db, memberId: string): Promise<boolean> {
  const found = await db.query(
    `SELECT 1 FROM league_counts c JOIN league_teams t ON t.team_id = c.team_id
      WHERE c.member_id = $1 AND t.left_at IS NULL AND t.moved_on_at IS NULL`,
    [memberId],
  );
  return found.rows.length > 0;
}
