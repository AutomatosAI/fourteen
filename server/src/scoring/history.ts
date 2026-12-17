// The season week by week, for the charts on Boards and Me (GET /v1/boards `history`). Pure, and
// worked out from the same scores as the boards (group.ts): nothing here scores anything again.
//
// `weeks` are the season's weeks begun so far. `people` holds, for each person whose figures the
// viewer may see, one point a week in which they have days: the week score, its three parts
// (person.ts pointsOf), the season's score through that week, their check-in days against their
// target and their dry days. Another member is there only while they are on the score board
// (sharing both check-ins and dry days, and not stepped back: the reader's records come through
// groups/sharing.ts), as on every board. The viewer is always there, sharing or not: their own
// series is shown to them alone. `bests` are the viewer's own: the best week score, the most
// check-in days in a week and the longest run of dry days so far.

import { groupSeasonOf, type GroupInput, type PersonSeason } from './group.js';
import { onScoreBoard, type WeekPoints } from './person.js';
import { longestDryStreakOf } from './streak.js';
import { isFinal } from './weeks.js';

export type WeekPoint = Readonly<{
  week: number;
  score: number;
  outOf: number;
  /** The season's score through this week. */
  total: number;
  points: WeekPoints;
  sessions: number;
  sessionsTarget: number;
  dryDays: number;
  doingDry: boolean;
}>;

export type HistoryPerson = Readonly<{ memberId: string; you: boolean; weeks: readonly WeekPoint[] }>;

export type Bests = Readonly<{ weekScore: number | null; sessionsInAWeek: number | null; dryStreak: number }>;

export type HistoryView = Readonly<{
  weeks: readonly Readonly<{ number: number; startsOn: string; endsOn: string; final: boolean }>[];
  people: readonly HistoryPerson[];
  bests: Bests | null;
}>;

function pointsOfPerson(entry: PersonSeason): WeekPoint[] {
  const ordered = [...entry.weeks.entries()].sort(([a], [b]) => a - b);
  return ordered.reduce<WeekPoint[]>((points, [week, score]) => {
    const before = points.at(-1)?.total ?? 0;
    const point: WeekPoint = {
      week,
      score: score.score,
      outOf: score.outOf,
      total: before + score.score,
      points: score.points,
      sessions: score.sessions.done,
      sessionsTarget: score.sessions.target,
      dryDays: score.dryDays,
      doingDry: score.doingDry,
    };
    return [...points, point];
  }, []);
}

const most = (values: readonly number[]): number | null => (values.length === 0 ? null : Math.max(...values));

export function historyOf(input: GroupInput, viewerMemberId: string): HistoryView {
  const group = groupSeasonOf(input);
  const seen = group.people.filter((entry) => entry.person.memberId === viewerMemberId || onScoreBoard(entry.person));
  const people = seen.map((entry) => ({
    memberId: entry.person.memberId,
    you: entry.person.memberId === viewerMemberId,
    weeks: pointsOfPerson(entry),
  }));
  const viewer = group.people.find((entry) => entry.person.memberId === viewerMemberId);
  const mine = viewer === undefined ? [] : [...viewer.weeks.values()];
  return {
    weeks: group.weeks.map((week) => ({
      number: week.number,
      startsOn: week.startsOn,
      endsOn: week.endsOn,
      final: isFinal(week, group.local),
    })),
    people,
    bests:
      viewer === undefined
        ? null
        : {
            weekScore: most(mine.map((score) => score.score)),
            sessionsInAWeek: most(mine.map((score) => score.sessions.done)),
            dryStreak: longestDryStreakOf(viewer.person, input.season, viewer.joinedOn, group.local),
          },
  };
}
