// What the iPhone keeps for the link (PRD-009 US-909; docs/watch-link.md), in the encrypted store
// alone, so that iOS closing the app loses nothing the watch was told it has. Four entries, each read
// through its schema, and every one of them the person's: leaving empties the store of them all
// (src/session/leave.ts), and on-leave.ts puts back the first when the session ended by itself.
// No Ask is here, in any form (__tests__/asks.test.ts). Pure over the store's port.

import { z } from 'zod';

import { dropKept, readKept, writeKept, type KeptSchema, type KeptStore } from '../lib/kept';
import { PlayerSchema } from '../workouts/player';
import { HANDLED_MOST, NoteSchema, RefSchema, StateSchema, WORKOUTS_MOST } from './messages-bodies';
import { FACTS_MOST } from './messages-rules';
import { MomentSchema } from './messages-workout';

export const LINK_STORAGE_KEY = 'fourteen.watch-link';
export const NOTE_STORAGE_KEY = 'fourteen.watch-note';
export const SHELF_STORAGE_KEY = 'fourteen.watch-shelf';
export const RUNS_STORAGE_KEY = 'fourteen.watch-runs';

/**
 * Whose watch it is: the mark; a one-way print of the person's id made with it, so the same person
 * coming back is known and nobody is named; the facts handled, newest last; and whether their session
 * has ended by itself, in which case nothing is handled for them until they are back.
 */
export const LinkSchema = z.object({
  mark: RefSchema,
  print: z.string().min(1).max(200),
  handled: z.array(RefSchema).max(HANDLED_MOST),
  ended: z.boolean(),
});
export type LinkEntry = z.infer<typeof LinkSchema>;

/** The note's figures as Today was last read; the workouts and the facts handled are added as it goes. */
export const FiguresSchema = NoteSchema.omit({ workouts: true, handled: true });
export type Figures = z.infer<typeof FiguresSchema>;

/** When the server last had each day's dry answer: only when, never which. */
const AnsweredSchema = z.object({ day: z.string(), at: MomentSchema });
export type Answered = z.infer<typeof AnsweredSchema>;

export const NoteEntrySchema = z.object({
  figures: FiguresSchema,
  answered: z.array(AnsweredSchema).max(2),
});
export type NoteEntry = z.infer<typeof NoteEntrySchema>;

/** One workout the watch is to have: its message's id, what it holds, and when it was last sent. */
export const RowSchema = z.object({
  id: RefSchema,
  as: z.enum(['next', 'last', 'book']),
  /** The message's body as text: the same words are the same workout, and keep their id. */
  text: z.string(),
  sentAt: MomentSchema.nullable(),
});
export type Row = z.infer<typeof RowSchema>;

/** The workout last done, with whose words it is: kept to offer it again. */
export const ShelfEntrySchema = z.object({
  rows: z.array(RowSchema).max(WORKOUTS_MOST),
  last: z.string().nullable(),
});
export type ShelfEntry = z.infer<typeof ShelfEntrySchema>;

export const FinishSchema = z.object({ saved: z.boolean(), player: PlayerSchema });
export type Finish = z.infer<typeof FinishSchema>;

const NowSchema = z.object({ owner: z.enum(['phone', 'watch']), state: StateSchema });

/**
 * The workout under way and which device has it; how far each run got, so one the iPhone carried on
 * is not taken back; the watch's finished workouts that wait for the iPhone's own to be put away; and
 * the one that is on screen now.
 */
export const RunsSchema = z.object({
  now: NowSchema.nullable(),
  past: z
    .array(z.object({ run: RefSchema, turn: z.number().int(), taken: z.boolean() }))
    .max(FACTS_MOST),
  waiting: z.array(FinishSchema).max(FACTS_MOST),
  shown: z.object({ startedAt: MomentSchema, saved: z.boolean() }).nullable(),
  /** When the last workout begun here that was a draft of Trainer's began, noted as it began. */
  draftAt: MomentSchema.nullable(),
});
export type Runs = z.infer<typeof RunsSchema>;

export const NO_RUNS: Runs = Object.freeze({
  now: null,
  past: [],
  waiting: [],
  shown: null,
  draftAt: null,
});
export const NO_SHELF: ShelfEntry = Object.freeze({ rows: [], last: null });

export type Entry<T> = Readonly<{
  get: () => T;
  /** False when the store did not take it, so nothing is ever called kept that is not. */
  set: (value: T) => boolean;
}>;

function entry<T>(store: () => KeptStore, key: string, schema: KeptSchema<T>, none: T): Entry<T> {
  return Object.freeze({
    get: () => readKept(store(), key, schema, none),
    set: (value: T) => (value === null ? dropKept(store(), key) : writeKept(store(), key, value)),
  });
}

export type LinkKept = Readonly<{
  link: Entry<LinkEntry | null>;
  note: Entry<NoteEntry | null>;
  shelf: Entry<ShelfEntry>;
  runs: Entry<Runs>;
}>;

/** The entries over a store that is opened only when one of them is first asked for. */
export function linkKept(store: () => KeptStore): LinkKept {
  return Object.freeze({
    link: entry<LinkEntry | null>(store, LINK_STORAGE_KEY, LinkSchema.nullable(), null),
    note: entry<NoteEntry | null>(store, NOTE_STORAGE_KEY, NoteEntrySchema.nullable(), null),
    shelf: entry(store, SHELF_STORAGE_KEY, ShelfEntrySchema, NO_SHELF),
    runs: entry(store, RUNS_STORAGE_KEY, RunsSchema, NO_RUNS),
  });
}

/** Everything but whose it is: for another person, and for nobody. */
export function forgetWork(kept: LinkKept): void {
  kept.note.set(null);
  kept.shelf.set(NO_SHELF);
  kept.runs.set(NO_RUNS);
}
