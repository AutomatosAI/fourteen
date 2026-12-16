// The note the app leaves the home-screen widgets (PRD-003 US-308): one typed shape, the whole of
// what a widget may know. A home screen is seen by whoever is beside the person, so it holds the
// group's name, the person's own week score and sessions, how many have trained today, the
// group's two bars and who holds the crown; the day it is for, when the app read it, and the look.
// Never a dry answer, a slip, a streak, a message, a weight, the pint button's history, or
// anything about another member beyond the count who trained and the crown holder's name (the
// boards' own, which already leave out a member who does not share). The widget makes no call of
// its own and holds no sign-in. __tests__/note.test.ts lists every field and fails on a new one.
// The iPhone widget reads the same JSON (targets/widget/Note.swift), so its fields stay plain.

import { z } from 'zod';

import { LOOK_IDS } from '../styles/tokens/looks';

/** Bumped when a field changes meaning: a widget reading another version shows "Open Fourteen". */
export const WIDGET_NOTE_VERSION = 1;
/** At most this many crown holders are named (a shared crown). */
export const CROWN_NAMES_MOST = 3;
/** Names are cut to this many characters: a widget has room for little. */
export const WIDGET_NAME_MOST = 40;

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const CountSchema = z.number().int().nonnegative();
const NameSchema = z.string().min(1).max(WIDGET_NAME_MOST);
const BarSchema = z.object({ done: CountSchema, target: CountSchema }).strict();

export const WidgetNoteSchema = z
  .object({
    v: z.literal(WIDGET_NOTE_VERSION),
    /** The phone's own date when the app read Today: on a later day the widget says "Open Fourteen"
     * (the phone's, not the group's: a group on another clock is not stale early, nor fresh late). */
    day: z.string().regex(DAY),
    /** When the app read Today ("as of 18:04"). */
    asOf: z.string().datetime({ offset: true }),
    /** The look the person picked; light or dark follows the phone. */
    look: z.enum(LOOK_IDS),
    /** The group's name (with several groups, the one last on screen). */
    group: NameSchema,
    /** The person's own week score; null before the season or with no days in it. */
    week: z.object({ score: CountSchema, outOf: CountSchema }).strict().nullable(),
    /** The person's own sessions against their target this week; null with no week. */
    sessions: BarSchema.nullable(),
    /** How many in the group have trained today (members who share check-ins, the person too). */
    trainedToday: CountSchema,
    /** The group's two bars: sessions and dry days against the season's targets. */
    groupBars: z.object({ sessions: BarSchema, dryDays: BarSchema }).strict(),
    /**
     * Who holds the crown this week, as the boards name them; empty when nobody does yet, null when
     * the phone has not read the boards (the widget then says nothing about the crown).
     */
    crown: z
      .array(z.object({ name: NameSchema, you: z.boolean() }).strict())
      .max(CROWN_NAMES_MOST)
      .nullable(),
  })
  .strict();

export type WidgetNote = z.infer<typeof WidgetNoteSchema>;

/** A stored note, read loosely: anything that is not a whole note of this version is none. */
export function parseNote(raw: unknown): WidgetNote | null {
  if (typeof raw !== 'string') return null;
  try {
    const parsed = WidgetNoteSchema.safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data : null;
  } catch {
    // not JSON: no note, and the widget says "Open Fourteen"
    return null;
  }
}
