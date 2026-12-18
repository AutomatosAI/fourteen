// What the person asks Trainer for (PRD-004 US-411; docs/api.md POST /v1/programmes/drafts): how many
// weeks, sessions a week (their target to begin with), and what a workout's ask has: how long, the
// kit, the focus and a line of their own. The line is tidied and passed by the safety gate by the
// workout's own ask (src/book/ask.ts prepareWorkoutAsk): a hit sends nothing. Pure.

import { FIRST_WORKOUT, prepareWorkoutAsk, type Prepared, type WorkoutChoices } from '../book/ask';
import type { ProgrammeAsk } from './api';

export const WEEKS = [4, 5, 6] as const;
export const SESSIONS_A_WEEK = [1, 2, 3, 4, 5] as const;
type SessionsAWeek = (typeof SESSIONS_A_WEEK)[number];

export type ProgrammeChoices = WorkoutChoices &
  Readonly<{
    weeks: (typeof WEEKS)[number];
    /** Null until picked: the person's target, or the default, stands (sessionsPicked). */
    sessionsAWeek: SessionsAWeek | null;
  }>;

export const FIRST_PROGRAMME: ProgrammeChoices = Object.freeze({
  ...FIRST_WORKOUT,
  weeks: 4,
  sessionsAWeek: null,
});

const DEFAULT_SESSIONS: SessionsAWeek = 3;

/** The sessions a week asked for: the one picked, else the target held to what can be asked. */
export function sessionsPicked(
  choices: Pick<ProgrammeChoices, 'sessionsAWeek'>,
  target: number | null,
): SessionsAWeek {
  if (choices.sessionsAWeek !== null) return choices.sessionsAWeek;
  if (target === null) return DEFAULT_SESSIONS;
  return [...SESSIONS_A_WEEK].reverse().find((each) => each <= target) ?? 1;
}

export function prepareProgrammeAsk(
  choices: ProgrammeChoices,
  target: number | null,
): Prepared<ProgrammeAsk> {
  const workout = prepareWorkoutAsk(choices);
  if (!workout.ok) return workout;
  if ('text' in workout.ask) return { ok: false, problem: { kind: 'characters' } };
  return {
    ok: true,
    ask: { ...workout.ask, weeks: choices.weeks, sessionsAWeek: sessionsPicked(choices, target) },
  };
}
