// The "Count me in" card's one ask (PRD-004 US-408: each member sees it once). Either answer is
// remembered on the phone, in the encrypted store, by the team the group is in that league: a team's
// id is made afresh each time a group starts or joins one, so a new league asks again, and so does
// coming back to the same one. One answer a group, for a group has one league at a time; it goes when
// the person leaves the group (src/leaving) and with everything else on leaving the app
// (src/session/leave.ts) and delete all. The switch stays in the League view and in What the group
// sees whatever was answered here. Pure.

import { z } from 'zod';

import { GROUPS_MOST } from '../group/on-screen';
import type { Sharing } from '../sharing/schemas';
import type { League } from './schemas';
import { ownTeam } from './view';

export const LEAGUE_ASK_STORAGE_KEY = 'fourteen.league-ask';

export const LeagueAskedSchema = z
  .array(z.object({ groupId: z.string().min(1), teamId: z.string().min(1) }))
  .max(GROUPS_MOST);
export type LeagueAsked = z.infer<typeof LeagueAskedSchema>;

export const LEAGUE_ASKED_FIRST: LeagueAsked = [];

/** The answer kept for a group's team, in place of any for an earlier league of the group. */
export function askedWith(asked: LeagueAsked, groupId: string, teamId: string): LeagueAsked {
  const others = asked.filter((each) => each.groupId !== groupId);
  return [...others, { groupId, teamId }].slice(-GROUPS_MOST);
}

/** The group's answer forgotten (the person left it). */
export function askedWithout(asked: LeagueAsked, groupId: string): LeagueAsked {
  return asked.filter((each) => each.groupId !== groupId);
}

export type CountAsk = Readonly<{
  groupId: string;
  league: League | null | undefined;
  sharing: Sharing | undefined;
  asked: LeagueAsked;
}>;

/** Whether the card shows: in a league that has not ended, not counted, and not answered here yet. */
export function showsCountAsk({ groupId, league, sharing, asked }: CountAsk): boolean {
  if (league == null || league.state === 'ended' || sharing?.league !== false) return false;
  const teamId = ownTeam(league)?.teamId;
  if (teamId === undefined) return false;
  return !asked.some((each) => each.groupId === groupId && each.teamId === teamId);
}

/**
 * Whether the switch shows: there is a league to count in, or the person still counts in one that has
 * ended (turning it off takes them out of that table too). Nothing from a server before leagues.
 */
export function showsCountSwitch(
  league: League | null | undefined,
  sharing: Sharing | undefined,
): boolean {
  if (sharing?.league === undefined) return false;
  return sharing.league || (league != null && league.state !== 'ended');
}

/** Why the person's score is not in the average though they are counted; null when it is. */
export type CountNote = 'steppedBack' | 'notSharing' | null;

export function countNote(sharing: Sharing): CountNote {
  if (sharing.league !== true) return null;
  if (sharing.steppedBack === true) return 'steppedBack';
  return sharing.checkIns && sharing.dryDays ? null : 'notSharing';
}
