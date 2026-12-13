// The person's targets (docs/api.md PUT /v1/me/targets; C-07 Your targets): sessions a week, 1 to
// 7, and whether they are doing the dry days at all. Until set, the server scores them as 3 a week
// and doing the dry days, so the step starts there. The call, its answer parsed by zod, and the
// stepper's rules. Weight is not here and never will be (D11): it stays on the phone (part 2).

import { z } from 'zod';

import type { ApiClient } from '../api/client';
import { isWholeMonth, monthName } from '../lib/calendar';
import { targetsRoutes } from './routes';
import { TARGETS_COPY } from './strings';

export const SESSIONS_A_WEEK_FEWEST = 1;
export const SESSIONS_A_WEEK_MOST = 7;

export const TargetsSchema = z.object({
  sessionsAWeek: z.number().int().min(SESSIONS_A_WEEK_FEWEST).max(SESSIONS_A_WEEK_MOST),
  dry: z.boolean(),
});
export type Targets = z.infer<typeof TargetsSchema>;

/** How the server scores a person who has not set theirs (docs/api.md). */
export const DEFAULT_TARGETS: Targets = Object.freeze({ sessionsAWeek: 3, dry: true });

/** Where the step starts: the person's own, or the server's default. */
export function startingTargets(kept: Targets | null | undefined): Targets {
  return kept ?? DEFAULT_TARGETS;
}

export function canFewer(targets: Targets): boolean {
  return targets.sessionsAWeek > SESSIONS_A_WEEK_FEWEST;
}

export function canMore(targets: Targets): boolean {
  return targets.sessionsAWeek < SESSIONS_A_WEEK_MOST;
}

/** One session fewer, never under 1; a new value, the old one untouched. */
export function fewer(targets: Targets): Targets {
  return canFewer(targets) ? { ...targets, sessionsAWeek: targets.sessionsAWeek - 1 } : targets;
}

/** One session more, never over 7. */
export function more(targets: Targets): Targets {
  return canMore(targets) ? { ...targets, sessionsAWeek: targets.sessionsAWeek + 1 } : targets;
}

/** The dry switch's title: "Dry January" for a season that is January, else "Dry days". */
export function dryTitle(season: Readonly<{ startsOn: string; endsOn: string }> | null): string {
  return season !== null && isWholeMonth(season)
    ? TARGETS_COPY.dryMonth(monthName(season.startsOn))
    : TARGETS_COPY.dryDays;
}

/** Saves the targets; the server answers them as kept. */
export function saveTargets(client: ApiClient, targets: Targets): Promise<Targets> {
  const body: Targets = { sessionsAWeek: targets.sessionsAWeek, dry: targets.dry };
  return client.request(targetsRoutes.save, { body, schema: TargetsSchema });
}
