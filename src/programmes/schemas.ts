// The programmes' answers (docs/api.md, Programmes), read with zod. One this version cannot read, or
// with any words in it the safety gate holds back (its sessions' included), is left out of the list,
// never the whole answer: the words are screened as they are parsed, so no unscreened text is held
// past this file, in memory or in the persisted cache. A draft that does not fit the shape, or is
// held back, is never shown, half or whole.

import { z } from 'zod';

import { screenedLine } from '../book/screen-content';
import { ProgrammeSchema, programmeTexts, type Programme } from './content';

/** The most a person keeps (409 programmes_full past it). */
export const PROGRAMMES_MOST = 5;
/** Read no further than this: the server sends at most PROGRAMMES_MOST. */
const LIST_MOST = 50;

const RawItemSchema = z.object({
  id: z.string().min(1).max(200),
  content: ProgrammeSchema,
  by: z.literal('trainer').nullable().catch(null),
  createdAt: z.string().datetime({ offset: true }),
});
export type ProgrammeItem = z.infer<typeof RawItemSchema>;

/** True when every text of the programme may be shown. */
export function programmePasses(programme: Programme): boolean {
  return programmeTexts(programme).every((text) => screenedLine(text) !== null);
}

/** One programme, or null for one this version cannot read or whose words are held back. */
export function programmeItemOf(value: unknown): ProgrammeItem | null {
  const read = RawItemSchema.safeParse(value);
  return read.success && programmePasses(read.data.content) ? read.data : null;
}

export const ProgrammesSchema = z
  .object({ programmes: z.array(z.unknown()).max(LIST_MOST) })
  .transform(({ programmes }) =>
    programmes.map(programmeItemOf).filter((item): item is ProgrammeItem => item !== null),
  );

/** `{ programme }`: the one kept; one that cannot be read is an invalid answer. */
export const KeptAnswerSchema = z
  .object({ programme: z.unknown() })
  .transform((answer, context) => {
    const item = programmeItemOf(answer.programme);
    if (item !== null) return item;
    context.addIssue({ code: z.ZodIssueCode.custom, message: 'a programme the app can read' });
    return z.NEVER;
  });

export const DraftAnswerSchema = z.object({
  draft: ProgrammeSchema,
  /** Trainer's answer as Automatos saved it, for a report; null when there is none. */
  replyId: z.string().min(1).max(200).nullable().catch(null),
});

/** Trainer's draft, screened: whole, or nothing. */
export type ProgrammeDraft = Readonly<{ programme: Programme; replyId: string | null }>;

export type DraftRead =
  | Readonly<{ kind: 'draft'; draft: ProgrammeDraft }>
  | Readonly<{ kind: 'held' }>
  | Readonly<{ kind: 'unreadable' }>;

/** The server's answer to an ask, read whole and screened before any of it is shown. */
export function draftReadOf(value: unknown): DraftRead {
  const read = DraftAnswerSchema.safeParse(value);
  if (!read.success) return { kind: 'unreadable' };
  const { draft: programme, replyId } = read.data;
  return programmePasses(programme)
    ? { kind: 'draft', draft: { programme, replyId } }
    : { kind: 'held' };
}
