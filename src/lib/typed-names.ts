// The rules for what a person types that other people see, the same as the server's (docs/api.md
// PUT /v1/me/name, POST /v1/groups): a display name, a group's name and the forfeit line. Each is
// trimmed and put in Unicode's composed form (NFC) before it is judged and sent, so the app sends
// what the server keeps. Lengths count characters (code points). The two sides are held together
// by the server's own cases (server/name-cases.json, read by __tests__/typed-names.test.ts). Pure.

export const NAME_MOST = 40;
export const GROUP_NAME_MOST = 40;
export const FORFEIT_MOST = 120;

/** A display name: letters with their marks, digits, space, full stop, either apostrophe, hyphen. */
const NAME_CHARACTERS = /^[\p{L}\p{M}\p{Nd} .'’-]+$/u;
const LETTER_OR_DIGIT = /[\p{L}\p{Nd}]/u;
const STARTS_WITH_MARK = /^\p{M}/u;
/** More than three combining marks in a row: piled over the text around them. */
const MARKS_PILED = /\p{M}{4,}/u;
/**
 * A character that shows as nothing (Unicode's Default_Ignorable_Code_Point: a Hangul filler, a
 * variation selector), written out rather than as \p{Default_Ignorable_Code_Point} so the phone's
 * engine needs no binary property; __tests__/typed-names.test.ts holds the two equal.
 */
export const SHOWS_AS_NOTHING =
  /[\u00AD\u034F\u061C\u115F\u1160\u17B4\u17B5\u180B-\u180F\u200B-\u200F\u202A-\u202E\u2060-\u206F\u3164\uFE00-\uFE0F\uFEFF\uFFA0\uFFF0-\uFFF8\u{1BCA0}-\u{1BCA3}\u{1D173}-\u{1D17A}\u{E0000}-\u{E0FFF}]/u;
/** Never in a group's name or a forfeit: control characters and line or paragraph separators. */
const NOT_ON_ONE_LINE = /[\p{Cc}\p{Zl}\p{Zp}]/u;
/** The invisible marks that reorder text (bidirectional overrides and isolates). */
const REORDERS_TEXT = /[\u202A-\u202E\u2066-\u2069]/u;
/** A character a person can see: not white space, not an invisible format character. */
const SEEN = /[^\p{White_Space}\p{Cf}]/u;

/** What a person typed as it is judged and sent: trimmed, then composed (NFC). */
export function tidy(typed: string): string {
  return typed.trim().normalize('NFC');
}

const charactersIn = (text: string): number => [...text].length;

export type NameProblem = 'empty' | 'long' | 'noLetter' | 'characters' | null;

/** What is wrong with a display name as typed, if anything. */
export function nameProblem(typed: string): NameProblem {
  const name = tidy(typed);
  if (name === '') return 'empty';
  if (charactersIn(name) > NAME_MOST) return 'long';
  if (!NAME_CHARACTERS.test(name)) return 'characters';
  if (!LETTER_OR_DIGIT.test(name)) return 'noLetter';
  return STARTS_WITH_MARK.test(name) || MARKS_PILED.test(name) || SHOWS_AS_NOTHING.test(name)
    ? 'characters'
    : null;
}

export type GroupNameProblem = 'empty' | 'long' | 'characters' | null;

/**
 * A group's name: 1 to 40 characters of any text on one line ("January, lads", an emoji), with
 * none of the marks that reorder text, and at least one character a person can see.
 */
export function groupNameProblem(typed: string): GroupNameProblem {
  const name = tidy(typed);
  if (!SEEN.test(name)) return 'empty';
  if (charactersIn(name) > GROUP_NAME_MOST) return 'long';
  return NOT_ON_ONE_LINE.test(name) || REORDERS_TEXT.test(name) ? 'characters' : null;
}

export type ForfeitProblem = 'long' | 'characters' | null;

/** The forfeit: one line of up to 120 characters, or nothing. */
export function forfeitProblem(typed: string): ForfeitProblem {
  const forfeit = tidy(typed);
  if (charactersIn(forfeit) > FORFEIT_MOST) return 'long';
  return NOT_ON_ONE_LINE.test(forfeit) || REORDERS_TEXT.test(forfeit) ? 'characters' : null;
}

/**
 * One line of text as the forfeit's rule has it (PRD-002: every text of a workout or a recipe):
 * no control characters, no line or paragraph breaks and none of the marks that reorder text.
 */
export function isOneLine(text: string): boolean {
  return !NOT_ON_ONE_LINE.test(text) && !REORDERS_TEXT.test(text);
}

const SHOWS_AS_NOTHING_ALL = new RegExp(SHOWS_AS_NOTHING.source, 'gu');

/**
 * A line other people are shown (PRD-002: a move, a workout's or recipe's title, a book line in the
 * chat): one line (isOneLine), no combining marks piled over the text around them, and at least
 * one character a person can see once the ones that show as nothing are taken out.
 */
export function isShownLine(text: string): boolean {
  if (!isOneLine(text) || MARKS_PILED.test(text)) return false;
  return SEEN.test(text.replace(SHOWS_AS_NOTHING_ALL, ''));
}

/** How many characters (code points) a text holds, as the server counts them. */
export function charactersOf(text: string): number {
  return charactersIn(text);
}

/** The forfeit as sent: tidied; empty is no forfeit (null). */
export function forfeitToSend(typed: string): string | null {
  const forfeit = tidy(typed);
  return forfeit === '' ? null : forfeit;
}
