// Mentions in the message box (C-10 Group mention; docs/api.md: mentions are data, never read from
// the text). Typing `@` opens "Mention someone": the coaches the server has first (PRD-003
// US-304, roster.ts), then the members. A pick
// writes "@Name " in the text and keeps the mention as data; a mention whose "@Name" is no longer
// in the text is dropped from the data. What is sent: each coach at most once, each member at most
// once. Pure.

import { FIRST_COACHES, type Coach } from '../coaches/coaches';
import { COACH_NAME } from '../coaches/strings';
import type { Mention } from './schemas';

export type MentionOption = Readonly<{ label: string; target: Mention }>;

/** A mention held with the text it wrote. */
export type Held = MentionOption;

const MARK = '@';

/** The coaches the server has, then the other members, as "Mention someone" lists them. */
export function mentionOptions(
  members: readonly Readonly<{ memberId: string; displayName: string; you: boolean }>[],
  roster: readonly Coach[] = FIRST_COACHES,
): readonly MentionOption[] {
  const coaches = roster.map((coach: Coach) => ({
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

/** A character that would carry a name on: "@Sam" in "@Samantha" or "@Sam'x" is not "@Sam". */
const NAME_GOES_ON = /^[\p{L}\p{N}'’]$/u;
const APOSTROPHE = /^['’]$/;

/** The name ends at `at`: the end of the text, a character no name holds, or a possessive ("'s"). */
function nameEndsAt(text: string, at: number): boolean {
  const next = text.charAt(at);
  if (next === '' || !NAME_GOES_ON.test(next)) return true;
  if (!APOSTROPHE.test(next) || text.charAt(at + 1).toLowerCase() !== 's') return false;
  const after = text.charAt(at + 2);
  return after === '' || !NAME_GOES_ON.test(after);
}

/** "@Label" stands in the text with the name ending there ("@Bob", "@Bob," and "@Bob's" do). */
export function writes(text: string, label: string): boolean {
  const written = `${MARK}${label}`;
  for (let at = text.indexOf(written); at !== -1; at = text.indexOf(written, at + 1)) {
    if (nameEndsAt(text, at + written.length)) return true;
  }
  return false;
}

/** The held mentions whose "@Name" is still in the text as a whole name, each once. */
export function liveMentions(text: string, held: readonly Held[]): readonly Held[] {
  return held.filter(
    (option, index) =>
      writes(text, option.label) &&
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
