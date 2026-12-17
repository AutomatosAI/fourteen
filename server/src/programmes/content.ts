// A programme from Trainer (PRD-004 US-411; docs/api.md, "Programmes"): 4 to 6 weeks, 1 to 4 sessions
// the person rotates through, and how each one steps up. One schema for Trainer's draft and for what
// the person keeps. Each session is the book's own workout (book/content.ts), with its limits and
// its rules, so the player opens it as any workout: no calories, no body measure, no weight to lift.
//
// The server works no step out: the phone does, from its own record (US-412). `stepUp` only says how
// much a session gains a step.

import { z } from 'zod';

import { contentBytesOf, int, line, maybeLine, objectOf, r9RefusalOf, tooLongFor, workoutIn } from '../book/content.js';

export const WEEKS_MIN = 4;
export const WEEKS_MAX = 6;
export const SESSIONS_MAX = 4;
/** The most a programme may be, in bytes of the text the database keeps (programmes_content_size). */
export const PROGRAMME_MAX_BYTES = 49_152;

function programmeOf(strict: boolean) {
  const object = objectOf(strict);
  const stepUp = object({
    reps: int(0, 3),
    seconds: int(0, 30),
    extraRoundAt: z
      .array(int(2, WEEKS_MAX))
      .max(2)
      .refine((steps) => new Set(steps).size === steps.length, { message: 'must name each step once' }),
  });
  return object({
    kind: z.literal('programme'),
    title: line(60),
    weeks: int(WEEKS_MIN, WEEKS_MAX),
    sessions: z.array(workoutIn(strict)).min(1).max(SESSIONS_MAX),
    stepUp,
    note: maybeLine(200),
  }).superRefine((content, context) => {
    if (content.stepUp.extraRoundAt.some((step) => step > content.weeks)) {
      context.addIssue({ code: 'custom', message: 'must be steps from 2 to weeks', path: ['stepUp', 'extraRoundAt'] });
    }
    const refusal = r9RefusalOf([content.title, content.note ?? ''], true);
    if (refusal !== null) context.addIssue({ code: 'custom', message: refusal, path: ['title or note'] });
    if (contentBytesOf(content) > PROGRAMME_MAX_BYTES) {
      context.addIssue({ code: 'custom', message: tooLongFor(PROGRAMME_MAX_BYTES), path: [] });
    }
  });
}

/** A programme as a person sends it to be kept: strict. */
export const programmeContent = programmeOf(true);
/** Trainer's draft of one: the same rules, its extra fields dropped. */
export const programmeDraft = programmeOf(false);

export type Programme = z.output<typeof programmeDraft>;
