// The coaches this server has (docs/api.md GET /v1/me `capabilities.coaches`, PRD-003 US-304): in
// the server's order, only names this build knows, each once. A server before the field, or an
// answer that cannot be read, has the first three. A coach the server does not have is nowhere in
// the app: not on Coaches, not in "Mention someone", not as a thread. Pure.

import { z } from 'zod';

import { coachOf, FIRST_COACHES, type Coach } from './coaches';

/** The most names the field is read for: a broken answer cannot grow without end. */
const NAMES_MOST = 20;
const NAME_MOST = 40;

/** The roster from the field as sent: known names, in order, each once; never empty. */
export function rosterOf(names: readonly string[]): readonly Coach[] {
  const known = names.map(coachOf).filter((coach): coach is Coach => coach !== null);
  const once = known.filter((coach, index) => known.indexOf(coach) === index);
  return Object.freeze(once.length === 0 ? [...FIRST_COACHES] : once);
}

/** `capabilities.coaches`: absent or broken reads as the first three. */
export const RosterSchema = z
  .array(z.string().max(NAME_MOST))
  .max(NAMES_MOST)
  .transform(rosterOf)
  .optional()
  .catch(undefined)
  .transform((roster) => roster ?? FIRST_COACHES);

/** Whether the server has the coach (a thread to a coach it has not is Lost's). */
export function hasCoach(roster: readonly Coach[], coach: Coach): boolean {
  return roster.includes(coach);
}
