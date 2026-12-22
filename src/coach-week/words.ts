// The week in words, by name (US-305): what the screen lists before the switch is on, and while it
// is. A figure the phone does not read says so. Figures are written as the cards on Me write them
// (src/health-more/words.ts). And who gets it, by name, where the person says yes: one who agreed
// on Android agreed to other words on the coaches (src/consent/wording.ts forStore), and reads this
// before the switch when they move to an iPhone. Pure.

import { AI_COMPANIES } from '../consent/strings';
import { onModelsFrom } from '../consent/wording';
import { onePlace, wholeNumber } from '../health-more/words';
import { COACH_WEEK_COPY } from './strings';
import type { CoachWeek } from './week';

const NOTHING: CoachWeek = Object.freeze({
  sessions: null,
  sleepMinutes: null,
  restingHeartRate: null,
  steps: null,
});

/** "The coaches are AI, run by Automatos AI on models from A and B." */
export const runByLine = (companies: readonly string[] = AI_COMPANIES): string =>
  `${COACH_WEEK_COPY.runBy}${onModelsFrom(companies)}.`;

/** One line for each of the four, in the order the contract has them. */
export function weekLines(week: CoachWeek | null): readonly string[] {
  const { sessions, sleepMinutes, restingHeartRate, steps } = week ?? NOTHING;
  const names = COACH_WEEK_COPY.names;
  return [
    sessions === null
      ? COACH_WEEK_COPY.notRead(names.sessions)
      : COACH_WEEK_COPY.sessions(sessions.count, wholeNumber(sessions.minutes)),
    sleepMinutes === null
      ? COACH_WEEK_COPY.notRead(names.sleep)
      : COACH_WEEK_COPY.sleep(onePlace(sleepMinutes / 60)),
    restingHeartRate === null
      ? COACH_WEEK_COPY.notRead(names.restingHeart)
      : COACH_WEEK_COPY.restingHeart(wholeNumber(restingHeartRate)),
    steps === null
      ? COACH_WEEK_COPY.notRead(names.steps)
      : COACH_WEEK_COPY.steps(wholeNumber(steps)),
  ];
}
