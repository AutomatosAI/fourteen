// What the owner types for a goal, judged before it is sent: its title (1 to 40 characters on one
// line with something to see in it, the same as a group's name: src/lib/typed-names.ts) and the
// figure to reach, a whole number from 1 to 100,000 or left empty for none. Pure.

import { groupNameProblem } from '../lib/typed-names';
import { FIGURE_MOST } from './schemas';
import { GOAL_OWNER_COPY } from './strings';

export function titleProblem(typed: string): string | undefined {
  switch (groupNameProblem(typed)) {
    case 'empty':
      return GOAL_OWNER_COPY.titleNeeded;
    case 'long':
      return GOAL_OWNER_COPY.titleTooLong;
    case 'characters':
      return GOAL_OWNER_COPY.titleOneLine;
    case null:
      return undefined;
  }
}

export type TypedTarget = Readonly<{ ok: true; value: number | null }> | Readonly<{ ok: false }>;

const PLAIN = /^\d{1,6}$/;
/** "1,000" and "1 000": a comma that is not before three digits is a decimal, not a thousand. */
const GROUPED = /^\d{1,3}[ ,]\d{3}$/;

/** "500", "1,000" and "1 000" as a whole number; empty as none. */
export function typedTarget(typed: string): TypedTarget {
  const text = typed.trim();
  if (text === '') return { ok: true, value: null };
  if (!PLAIN.test(text) && !GROUPED.test(text)) return { ok: false };
  const value = Number(text.replace(/[ ,]/, ''));
  return value >= 1 && value <= FIGURE_MOST ? { ok: true, value } : { ok: false };
}
