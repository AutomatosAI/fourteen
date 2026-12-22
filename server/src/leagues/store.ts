// The leagues as the routes and the jobs use them (docs/api.md, "Leagues"): the reads of read.ts, the
// changes of changes.ts, "Count me in" (counts.ts) and the crowns' claims (crowns.ts), on one database.

import { z } from 'zod';

import type { DayStore } from '../days/store.js';
import type { InviteCode } from '../invites/codes.js';
import type { Db } from '../people/db.js';
import { createLeague, deleteUnplayed, joinLeague, leaveLeague, removeTeam } from './changes.js';
import { countsNow, setCount, type CountAsk } from './counts.js';
import { giveCrown, leaguesDue, weeksGiven, type CrownAsk, type Crowned } from './crowns.js';
import type { Asker } from './locks.js';
import { heldBy, leagueById, tablesOf, teamsOf, zonesOf, type Held, type League, type Tables, type Team } from './read.js';
import type { NewLeague } from './schemas.js';
import { mondaysOf, weekFinal, type LeagueTable } from './score.js';

export interface LeagueStore {
  /** The group's league, or null. */
  heldBy(groupId: string): Promise<Held | null>;
  byId(leagueId: string): Promise<Readonly<{ league: League; teams: readonly Team[] }> | null>;
  /** Its table at `now`, worked out from the days. */
  tableOf(league: League, teams: readonly Team[], now: Date): Promise<LeagueTable>;
  /** Its table, and the one a coach may be told of: without what was read from Health Connect. */
  tablesOf(league: League, teams: readonly Team[], now: Date): Promise<Tables>;
  /** The changes (changes.ts). Each throws a LeagueRefusal. */
  create(asker: Asker, league: NewLeague): Promise<void>;
  join(asker: Asker, code: InviteCode | null): Promise<void>;
  leave(asker: Asker): Promise<void>;
  removeTeam(asker: Asker, teamId: string): Promise<void>;
  /** "Count me in" (counts.ts). */
  setCount(ask: CountAsk): Promise<void>;
  countsNow(memberId: string): Promise<boolean>;
  /** A team of the group's own league by its id there: its group's name now; null for any other. */
  teamNameFor(groupId: string, teamId: string): Promise<string | null>;
  /** The crowns (crowns.ts). */
  leaguesDue(at: Date): Promise<string[]>;
  weeksToGive(league: League, teams: readonly Team[], now: Date): Promise<string[]>;
  giveCrown(ask: CrownAsk): Promise<readonly Crowned[] | null>;
  deleteUnplayed(): Promise<number>;
}

const NameRow = z.object({ name: z.string() });

async function teamNameFor(db: Db, groupId: string, teamId: string): Promise<string | null> {
  const found = await db.query(
    `SELECT g.name FROM league_teams mine
       JOIN league_teams t ON t.league_id = mine.league_id AND t.left_at IS NULL
       JOIN groups g ON g.id = t.group_id
      WHERE mine.group_id = $1 AND mine.left_at IS NULL AND mine.moved_on_at IS NULL AND t.team_id = $2`,
    [groupId, teamId],
  );
  return found.rows[0] === undefined ? null : NameRow.parse(found.rows[0]).name;
}

/** The league weeks that are final with no crown given yet, in order. */
async function weeksToGive(db: Db, league: League, teams: readonly Team[], now: Date): Promise<string[]> {
  const final = mondaysOf(league).filter((monday) => weekFinal(monday, zonesOf(teams), now));
  if (final.length === 0) return [];
  const given = await weeksGiven(db, league.id);
  return final.filter((monday) => !given.has(monday));
}

export function createLeagueStore(db: Db, days: DayStore): LeagueStore {
  return Object.freeze({
    heldBy: (groupId: string) => heldBy(db, groupId),
    byId: async (leagueId: string) => {
      const league = await leagueById(db, leagueId);
      return league === null ? null : { league, teams: await teamsOf(db, leagueId) };
    },
    tableOf: async (league: League, teams: readonly Team[], now: Date) => (await tablesOf(db, days, league, teams, now)).table,
    tablesOf: (league: League, teams: readonly Team[], now: Date) => tablesOf(db, days, league, teams, now),
    create: (asker: Asker, league: NewLeague) => createLeague(db, asker, league),
    join: (asker: Asker, code: InviteCode | null) => joinLeague(db, asker, code),
    leave: (asker: Asker) => leaveLeague(db, asker),
    removeTeam: (asker: Asker, teamId: string) => removeTeam(db, asker, teamId),
    setCount: (ask: CountAsk) => setCount(db, ask),
    countsNow: (memberId: string) => countsNow(db, memberId),
    teamNameFor: (groupId: string, teamId: string) => teamNameFor(db, groupId, teamId),
    leaguesDue: (at: Date) => leaguesDue(db, at),
    weeksToGive: (league: League, teams: readonly Team[], now: Date) => weeksToGive(db, league, teams, now),
    giveCrown: (ask: CrownAsk) => giveCrown(db, ask),
    deleteUnplayed: () => deleteUnplayed(db),
  });
}
