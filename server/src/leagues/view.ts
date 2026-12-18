// A league as a member of one of its teams sees it (docs/api.md, GET /v1/leagues/current). The same
// answer for a member of any team, but for `you`, `runs` (the owner of the group that runs it) and, for
// that owner, the code while it still works.
//
// Another group is its name, its weeks, its total, its rank and its crowns under the team's own id,
// and nothing else: no group's id, no member, no number of people who count, no reason why a week
// has no score.

import { keeperOf, zonesOf, type Held } from './read.js';
import { shownOf, weekFinal, type LeagueState, type LeagueTable } from './score.js';

export type LeagueView = Readonly<{
  id: string;
  name: string;
  weeks: number;
  firstWeek: string;
  state: LeagueState;
  /** Whether the viewer owns the group that runs the league: they alone may take a team out. */
  runs: boolean;
  code: string | null;
  teams: readonly Readonly<{
    teamId: string;
    name: string;
    you: boolean;
    total: number;
    rank: number;
    crowns: number;
    weeks: readonly Readonly<{ week: string; score: number | null }>[];
  }>[];
  crowns: readonly Readonly<{ week: string; teams: readonly string[] }>[];
}>;

/** The viewer: whether they own their group, and when they look. */
export type LeagueViewer = Readonly<{ owner: boolean; now: Date }>;

/** Whether the viewer owns the group that runs the league. */
const runsIt = ({ teams, teamId }: Held, { owner }: LeagueViewer): boolean => owner && keeperOf(teams)?.teamId === teamId;

/** The code, for the owner of the group that runs the league, while another team could join by it. */
function codeFor(held: Held, viewer: LeagueViewer): string | null {
  const { league, teams } = held;
  const { now } = viewer;
  const works = now < league.codeExpiresAt && !weekFinal(league.firstMonday, zonesOf(teams), now);
  return works && runsIt(held, viewer) ? league.code : null;
}

export function leagueViewOf(held: Held, table: LeagueTable, viewer: LeagueViewer): LeagueView {
  const { league, teamId } = held;
  return {
    id: league.id,
    name: league.name,
    weeks: league.weeks,
    firstWeek: league.firstMonday,
    state: table.state,
    runs: runsIt(held, viewer),
    code: codeFor(held, viewer),
    teams: table.teams.map((team) => ({
      teamId: team.teamId,
      name: team.name,
      you: team.teamId === teamId,
      total: shownOf(team.total),
      rank: team.rank,
      crowns: team.crowns,
      weeks: team.weeks.map(({ week, score }) => ({ week, score: score === null ? null : shownOf(score) })),
    })),
    crowns: table.crowns,
  };
}
