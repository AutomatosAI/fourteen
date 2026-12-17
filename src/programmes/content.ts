// A programme from Trainer as the contract shapes it (PRD-004 US-411; docs/api.md, Programmes): 4 to
// 6 weeks, 1 to 4 sessions the person rotates through, and how much a session gains each time it
// steps up. Each session is the book's own workout (src/book/content.ts), so the player opens it as
// any other. A field the contract does not name is dropped. Pure.

import { z } from 'zod';

import { line, TITLE_MOST, textsOf, WorkoutSchema } from '../book/content';

export const WEEKS_FEWEST = 4;
export const WEEKS_MOST = 6;
export const SESSIONS_MOST = 4;

const whole = (fewest: number, most: number) => z.number().int().min(fewest).max(most);

export const StepUpSchema = z.object({
  /** What a move counted in reps gains a step. */
  reps: whole(0, 3),
  /** What a timed move gains a step. */
  seconds: whole(0, 30),
  /** The steps at which every part gains a round. */
  extraRoundAt: z
    .array(whole(2, WEEKS_MOST))
    .max(2)
    .refine((steps) => new Set(steps).size === steps.length, 'each step once'),
});
export type StepUp = z.infer<typeof StepUpSchema>;

export const ProgrammeSchema = z
  .object({
    kind: z.literal('programme'),
    title: line(1, TITLE_MOST),
    weeks: whole(WEEKS_FEWEST, WEEKS_MOST),
    sessions: z.array(WorkoutSchema).min(1).max(SESSIONS_MOST),
    stepUp: StepUpSchema,
    note: line(1, 200).nullable(),
  })
  .refine(
    (programme) => programme.stepUp.extraRoundAt.every((step) => step <= programme.weeks),
    'steps from 2 to weeks',
  );
export type Programme = z.infer<typeof ProgrammeSchema>;

/** Every text a programme holds, its sessions' included: what the safety gate reads. */
export function programmeTexts(programme: Programme): readonly string[] {
  const own = programme.note === null ? [programme.title] : [programme.title, programme.note];
  return [...own, ...programme.sessions.flatMap(textsOf)];
}
