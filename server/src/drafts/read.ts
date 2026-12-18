// A coach's answer read as a draft. The answer is untrusted: the JSON is taken out of it (a code fence
// or words around it are common), parsed, and checked with the book's schema (book/content.ts), which
// puts every text on one line and refuses calories, body measures and weights to lift. What was
// wrong is said in the schema's own words, never the answer's, so the ask again repeats none of it.
// An answer over ANSWER_MAX_BYTES is not parsed at all: a draft is a few kilobytes, and the longest the
// server keeps (a week's dinners, a programme) is under 48 of them.
//
// Dinners and programmes have schemas of their own, made of the book's (dinners/content.ts,
// programmes/content.ts), and are held to what was asked for too: the nights, no leftovers when none
// were wanted, the weeks. A recipe asked for from a photo may be answered with "no food" instead.

import { z } from 'zod';

import { draftContent, type Content } from '../book/content.js';
import { dinnersDraft, type Dinners } from '../dinners/content.js';
import { programmeDraft, type Programme } from '../programmes/content.js';
import { NO_FOOD_KIND, type DraftAsk, type DraftKind } from './asks.js';

/** What a coach's draft can be. */
export type DraftContent = Content | Dinners | Programme;

export type DraftRead = Readonly<{ ok: true; content: DraftContent }> | Readonly<{ ok: false; problems: readonly string[] }>;

const FENCE = /```(?:json)?\s*([\s\S]*?)```/iu;
const PROBLEMS_MAX = 8;
const PROBLEM_MAX_CHARS = 160;
/** The most of an answer that is read (routes/drafts.ts stops reading the stream past it). */
export const ANSWER_MAX_BYTES = 64 * 1024;

export const isOverLong = (answer: string): boolean => Buffer.byteLength(answer, 'utf8') > ANSWER_MAX_BYTES;

function parsed(text: string): unknown {
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return undefined;
  }
}

/** The JSON in an answer: a fenced block's, else from the first `{` to the last `}`, else none. */
export function jsonIn(answer: string): unknown {
  const fenced = FENCE.exec(answer)?.[1];
  if (fenced !== undefined) {
    const value = parsed(fenced.trim());
    if (value !== undefined) return value;
  }
  const from = answer.indexOf('{');
  const to = answer.lastIndexOf('}');
  return from === -1 || to <= from ? undefined : parsed(answer.slice(from, to + 1));
}

function problemsOf(error: z.ZodError): string[] {
  return error.issues.slice(0, PROBLEMS_MAX).map((issue) => {
    const where = issue.path.length === 0 ? 'the answer' : issue.path.map(String).join('.');
    return `${where}: ${issue.message}`.slice(0, PROBLEM_MAX_CHARS);
  });
}

const SCHEMA: Readonly<Record<DraftKind, z.ZodType<DraftContent>>> = {
  workout: draftContent,
  recipe: draftContent,
  dinners: dinnersDraft,
  programme: programmeDraft,
};

/** The answer as a draft of `kind`, or what was wrong with it. */
export function readDraft(kind: DraftKind, answer: string): DraftRead {
  if (isOverLong(answer)) return { ok: false, problems: [`it was longer than ${ANSWER_MAX_BYTES} bytes`] };
  const value = jsonIn(answer);
  if (value === undefined) return { ok: false, problems: ['it was not one JSON object'] };
  const checked = SCHEMA[kind].safeParse(value);
  if (!checked.success) return { ok: false, problems: problemsOf(checked.error) };
  if (checked.data.kind !== kind) return { ok: false, problems: [`kind: must be "${kind}"`] };
  return { ok: true, content: checked.data };
}

/** What the draft holds that was not asked for, in fixed words; none when it fits the ask. */
function misfitsOf(draft: DraftAsk, content: DraftContent): string[] {
  if (draft.kind === 'programme' && content.kind === 'programme') {
    return content.weeks === draft.ask.weeks ? [] : [`weeks: must be ${draft.ask.weeks}`];
  }
  if (draft.kind !== 'dinners' || content.kind !== 'dinners') return [];
  const asked = content.nights.map((night) => night.day).join() === draft.days.join();
  const leftovers = !draft.ask.leftovers && content.nights.some((night) => night.leftoversFrom !== null);
  return [
    ...(asked ? [] : [`nights: must be one each for ${draft.days.join(', ')} and no other`]),
    ...(leftovers ? ['leftoversFrom: must be null every night'] : []),
  ];
}

/** The answer as the draft asked for, or what was wrong with it. */
export function readAnswer(draft: DraftAsk, answer: string): DraftRead {
  const read = readDraft(draft.kind, answer);
  if (!read.ok) return read;
  const misfits = misfitsOf(draft, read.content);
  return misfits.length === 0 ? read : { ok: false, problems: misfits };
}

const NoFood = z.object({ kind: z.literal(NO_FOOD_KIND) });

/** Whether the answer to a photo says it shows no food. */
export const saysNoFood = (answer: string): boolean => !isOverLong(answer) && NoFood.safeParse(jsonIn(answer)).success;
