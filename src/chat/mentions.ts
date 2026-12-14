// Mentions in the message box (C-10 Group mention; docs/api.md: mentions are data, never read from
// the text). Typing `@` opens "Mention someone": the three coaches first, then the members. A pick
// writes "@Name " in the text and keeps the mention as data; a mention whose "@Name" is no longer
// in the text is dropped from the data. What is sent: each coach at most once, each member at most
// once. Pure.

import { COACHES, type Coach } from '../coaches/coaches';
import { COACH_NAME } from '../coaches/strings';
import type { Mention } from './schemas';

export type MentionOption = Readonly<{ label: string; target: Mention }>;

/** A mention held with the text it wrote. */
export type Held = MentionOption;

const MARK = '@';

/** The coaches, then the other members, as "Mention someone" lists them. */
export function mentionOptions(
  members: readonly Readonly<{ memberId: string; displayName: string; you: boolean }>[],
): readonly MentionOption[] {
  const coaches = COACHES.map((coach: Coach) => ({
    label: COACH_NAME[coach],
    target: { type: 'coach', coach } as const,
  }));
  const people = members
    .filter((member) => !member.you)
    .map((member) => ({
      label: member.displayName,
      target: { type: 'member', memberId: member.memberId } as const,
    }));
  return [...coaches, ...people];
}

/**
 * The `@` being typed just before the cursor and what follows it so far ("@Ch" → "Ch"), or null
 * when the cursor is not in one. The `@` must start the text or follow a space.
 */
export function mentionQuery(text: string, cursor: number): string | null {
  const before = text.slice(0, cursor);
  const at = before.lastIndexOf(MARK);
  if (at < 0) return null;
  if (at > 0 && !/\s/.test(before[at - 1] ?? '')) return null;
  const typed = before.slice(at + 1);
  return /\s/.test(typed) ? null : typed;
}

/** The options a query names: those whose name starts with it, any case. */
export function optionsFor(
  options: readonly MentionOption[],
  query: string,
): readonly MentionOption[] {
  const wanted = query.toLocaleLowerCase();
  return options.filter((option) => option.label.toLocaleLowerCase().startsWith(wanted));
}

export type Picked = Readonly<{ text: string; cursor: number; held: readonly Held[] }>;

/** The text with "@Name " in place of the `@` query before the cursor, and the mention held. */
export function pick(text: string, cursor: number, option: MentionOption, held: readonly Held[]) {
  const before = text.slice(0, cursor);
  const at = before.lastIndexOf(MARK);
  const start = at < 0 ? cursor : at;
  const written = `${MARK}${option.label} `;
  const next = text.slice(0, start) + written + text.slice(cursor);
  return { text: next, cursor: start + written.length, held: [...held, option] } as Picked;
}

const sameTarget = (a: Mention, b: Mention) =>
  a.type === 'coach'
    ? b.type === 'coach' && a.coach === b.coach
    : b.type === 'member' && a.memberId === b.memberId;

/** The held mentions whose "@Name" is still in the text, each once. */
export function liveMentions(text: string, held: readonly Held[]): readonly Held[] {
  return held.filter(
    (option, index) =>
      text.includes(`${MARK}${option.label}`) &&
      held.findIndex((other) => sameTarget(other.target, option.target)) === index,
  );
}

/** The mentions a post sends. */
export function mentionsOf(text: string, held: readonly Held[]): readonly Mention[] {
  return liveMentions(text, held).map((option) => option.target);
}

/** Whether a post names a coach: its answer is then a stream. */
export function namesCoach(mentions: readonly Mention[]): boolean {
  return mentions.some((mention) => mention.type === 'coach');
}
