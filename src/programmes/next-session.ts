// The programme's sessions as another screen offers them (PRD-004 US-411): the one that comes next,
// and the ones after it in turn, each as the player opens it, at the step the person is at. For
// Workouts, the programme's page and the week screen. Pure: use-next-session.ts reads the phone and
// the server.

import type { Workout } from '../book/content';
import type { CheckInType } from '../today/schemas';
import type { StartInput } from '../workouts/player';
import type { ProgrammeItem } from './schemas';
import { nextIndex, recordOf, stepOf, type Steps } from './steps/record';
import { sessionAt } from './steps/step-up';

/** One of a programme's sessions, ready to start. */
export type NextSession = Readonly<{
  programmeId: string;
  programmeTitle: string;
  /** Which of its sessions, from 0, and how many it has. */
  session: number;
  sessions: number;
  /** The programme's weeks. */
  weeks: number;
  /** The session at the person's step: its own title, minutes and kit. */
  workout: Workout;
  /** The check-in its finish offers first: what a week's day can be given as its type. */
  type: CheckInType;
}>;

/** One session at its step; null when the programme has no such session. */
export function sessionOf(item: ProgrammeItem, steps: Steps, session: number): NextSession | null {
  const { content } = item;
  const record = recordOf(steps, item.id);
  const workout = sessionAt(content, session, stepOf(record, content, session));
  if (workout === null) return null;
  return {
    programmeId: item.id,
    programmeTitle: content.title,
    session,
    sessions: content.sessions.length,
    weeks: content.weeks,
    workout,
    type: record?.type ?? 'strength',
  };
}

/** The next `count` sessions in turn, the first the one to do now. */
export function sessionsAhead(
  item: ProgrammeItem,
  steps: Steps,
  count: number,
): readonly NextSession[] {
  const total = item.content.sessions.length;
  const first = nextIndex(recordOf(steps, item.id), total);
  return Array.from({ length: count }, (_, at) => (first + at) % total).flatMap((session) => {
    const ahead = sessionOf(item, steps, session);
    return ahead === null ? [] : [ahead];
  });
}

/** What Start hands the player (src/workouts/StartWorkout.tsx `input`). */
export function startInputOf(next: NextSession): Omit<StartInput, 'now'> {
  const { programmeId: id, session, weeks, workout, type } = next;
  return { itemId: null, type, workout, programme: { id, session, weeks } };
}
