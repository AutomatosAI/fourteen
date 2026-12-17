// The league's fact for the Sunday round-up (PRD-004 US-406): where the group stands, in words. Pure. It
// holds no figure, no date and no person; another group's name goes in as quoted data, as every
// name Auto is given does (chat/words.ts nameAsData).
//
// Nothing is said before the league starts, once it has ended, with one team in it, or while
// nobody has scored.

import { nameAsData } from '../chat/words.js';
import type { LeagueTable } from './score.js';

export const LEAGUE_WORDS = {
  leads: 'The group leads the league.',
  shares: 'The group shares the lead of the league.',
  behind: (team: string): string => `The group is behind the group ${team} in the league.`,
} as const;

/** Where the team stands in the table, in words; null when there is nothing to say. */
export function standingWords(table: LeagueTable, teamId: string): string | null {
  const own = table.teams.find((team) => team.teamId === teamId);
  if (own === undefined || table.state !== 'running' || table.teams.length < 2) return null;
  if (table.teams.every((team) => team.total === 0)) return null;
  const ahead = table.teams.filter((team) => team.rank < own.rank).at(-1);
  if (ahead !== undefined) return LEAGUE_WORDS.behind(nameAsData(ahead.name));
  return table.teams.some((team) => team.rank === own.rank && team.teamId !== teamId) ? LEAGUE_WORDS.shares : LEAGUE_WORDS.leads;
}
