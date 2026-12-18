// The league as the server answers it (docs/api.md, GET /v1/leagues/current), parsed with zod at the
// boundary. Every score, total, rank and crown is the server's: the app orders nothing and counts
// nothing. A team has an id of its own, never a group's. A `null` score is kept as null: nothing
// says why a week has none, and the app never guesses.

import { z } from 'zod';

import { isInviteCode } from '../group/invite-code';

/** A league holds up to 8 teams, over 4, 6 or 8 weeks. */
export const TEAMS_MOST = 8;
export const LEAGUE_WEEKS = [4, 6, 8] as const;
export type LeagueWeeks = (typeof LEAGUE_WEEKS)[number];
/** A team's week is on a scale of 14. */
export const WEEK_MOST = 14;
/** The weeks an answer may list: the longest league's, and room for none other. */
const WEEKS_MOST = Math.max(...LEAGUE_WEEKS);
/** A name as other people's names are read (src/group/member-ref.ts). */
const NAME_MOST = 200;
const ID_MOST = 200;

export const LEAGUE_STARTS = ['this_week', 'next_week'] as const;
export type LeagueStart = (typeof LEAGUE_STARTS)[number];

const Monday = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const TeamId = z.string().min(1).max(ID_MOST);
const Name = z.string().min(1).max(NAME_MOST);

export const TeamSchema = z.object({
  teamId: TeamId,
  name: Name,
  you: z.boolean(),
  total: z.number().nonnegative(),
  rank: z.number().int().positive(),
  crowns: z.number().int().nonnegative(),
  weeks: z
    .array(z.object({ week: Monday, score: z.number().min(0).max(WEEK_MOST).nullable() }))
    .max(WEEKS_MOST),
});
export type Team = z.infer<typeof TeamSchema>;

export const LeagueSchema = z.object({
  id: z.string().min(1).max(ID_MOST),
  name: Name,
  weeks: z.number().int().positive().max(WEEKS_MOST),
  firstWeek: Monday,
  state: z.enum(['before', 'running', 'ended']),
  /** Whether the person owns the group that runs it: they alone may take a team out. */
  runs: z.boolean().catch(false),
  /** For the owner of the group that runs it, while another team can still join; null otherwise. */
  code: z.string().refine(isInviteCode, 'a league code').nullable().catch(null),
  teams: z.array(TeamSchema).max(TEAMS_MOST),
  crowns: z
    .array(z.object({ week: Monday, teams: z.array(TeamId).max(TEAMS_MOST) }))
    .max(WEEKS_MOST),
});
export type League = z.infer<typeof LeagueSchema>;

/** `{ league }`: null for a group in none. */
export const LeagueAnswerSchema = z.object({ league: LeagueSchema.nullable() });
/** What starting and joining answer: always a league. */
export const LeagueMadeSchema = z.object({ league: LeagueSchema });
