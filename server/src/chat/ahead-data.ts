// What PRD-004's event lines hold (chat_events.data), as event-data.ts holds the others:
//
//   week_planned  { week }: a member has planned the week of that Monday (never how many days)
//   big_night     { date, kind }: a member told this group about a hard night
//   league        { league, team }: a team joined the group's league, both by name
//   league_crown  { week, teams: [name] }: the league week's winners, by name, a tie sharing it
//   goal_set      { title }: the owner named the group's goal (never an amount)
//   goal_reached  { title }: the group's total reached it (never an amount)
//
// Only the first two name a member. A team is another group: its name is all a line may hold of it,
// never its id or anyone in it.

import { z } from 'zod';

export const AHEAD_TYPES = ['week_planned', 'big_night', 'league', 'league_crown', 'goal_set', 'goal_reached'] as const;
export type AheadType = (typeof AHEAD_TYPES)[number];

export const BIG_NIGHT_KINDS = ['night_out', 'work_do', 'wedding', 'stag_or_hen', 'match', 'birthday', 'other'] as const;
export type BigNightKind = (typeof BIG_NIGHT_KINDS)[number];

const DATE = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
/** A group's name, a league's name and a goal's title, as their own routes bound them. */
const NAME = z.string().min(1).max(100);
const TEAMS_MOST = 8;
/** Present on a line that rests on what was read from Health Connect (event-data.ts). */
export const HEALTH_CONNECT = z.literal(true).optional();

export const WeekPlannedData = z.strictObject({ week: DATE });
export const BigNightData = z.strictObject({ date: DATE, kind: z.enum(BIG_NIGHT_KINDS) });
export const LeagueData = z.strictObject({ league: NAME, team: NAME });
export const LeagueCrownData = z.strictObject({ week: DATE, teams: z.array(NAME).min(1).max(TEAMS_MOST), healthConnect: HEALTH_CONNECT });
export type LeagueCrownData = z.infer<typeof LeagueCrownData>;
export const GoalData = z.strictObject({ title: NAME });

export type AheadData =
  | Readonly<{ type: 'week_planned'; data: z.infer<typeof WeekPlannedData> }>
  | Readonly<{ type: 'big_night'; data: z.infer<typeof BigNightData> }>
  | Readonly<{ type: 'league'; data: z.infer<typeof LeagueData> }>
  | Readonly<{ type: 'league_crown'; data: z.infer<typeof LeagueCrownData> }>
  | Readonly<{ type: 'goal_set'; data: z.infer<typeof GoalData> }>
  | Readonly<{ type: 'goal_reached'; data: z.infer<typeof GoalData> }>;

export const AHEAD_SCHEMAS: Readonly<Record<AheadType, z.ZodType>> = {
  week_planned: WeekPlannedData,
  big_night: BigNightData,
  league: LeagueData,
  league_crown: LeagueCrownData,
  goal_set: GoalData,
  goal_reached: GoalData,
};

/** Whether a line is one of PRD-004's. */
export function isAheadLine<T extends Readonly<{ type: string }>>(line: T): line is Extract<T, Readonly<{ type: AheadType }>> {
  return (AHEAD_TYPES as readonly string[]).includes(line.type);
}
