// A programme in words (PRD-004 US-411, US-412): how long and how many sessions, how it steps up,
// and where the person is in it. A step is said from 1, as a person counts: the first is the session
// as Trainer wrote it. Pure.

import { longDate } from '../lib/calendar';
import { localDateOf } from '../lib/local-day';
import { listInWords } from '../lib/words';
import type { Programme } from './content';
import type { ProgrammeWeek, SessionRecord } from './steps/record';
import { topStep } from './steps/step-up';
import { PROGRAMME_COPY } from './strings';

/** "4 weeks · 2 sessions". */
export function sizeWords(programme: Programme): string {
  return `${PROGRAMME_COPY.weeks(programme.weeks)} · ${PROGRAMME_COPY.sessions(programme.sessions.length)}`;
}

/** What a step up adds; null when the programme adds nothing. */
export function stepUpWords(programme: Programme): string | null {
  const { reps, seconds, extraRoundAt } = programme.stepUp;
  const gains = [
    ...(reps > 0 ? [PROGRAMME_COPY.moreReps(reps)] : []),
    ...(seconds > 0 ? [PROGRAMME_COPY.moreSeconds(seconds)] : []),
  ];
  // a round at the programme's last step number and past it is never reached (docs/api.md)
  const rounds = extraRoundAt.filter((step) => step <= topStep(programme)).sort((a, b) => a - b);
  const added = gains.length === 0 ? [] : [PROGRAMME_COPY.eachStep(listInWords(gains))];
  const extra =
    rounds.length === 0
      ? []
      : [PROGRAMME_COPY.extraRound(listInWords(rounds.map((step) => String(step + 1))))];
  const lines = [...added, ...extra];
  return lines.length === 0 ? null : lines.join(' ');
}

/** "Step 2 of 4". */
export function stepWords(programme: Programme, step: number): string {
  return PROGRAMME_COPY.step(step + 1, topStep(programme) + 1);
}

/** "Last done Monday 14 December", or that it has not been done. */
export function doneWords(record: SessionRecord): string {
  return record.doneAt === null
    ? PROGRAMME_COPY.notDone
    : PROGRAMME_COPY.lastDone(longDate(localDateOf(new Date(record.doneAt))));
}

/** "Week 2 of 4"; that its weeks are over; or that it has not begun. */
export function weekWords(programme: Programme, week: ProgrammeWeek | null): string {
  if (week === null) return PROGRAMME_COPY.notStarted;
  return week.over
    ? PROGRAMME_COPY.over(programme.weeks)
    : PROGRAMME_COPY.week(week.week, programme.weeks);
}
