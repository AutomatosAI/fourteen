// The words a person types that other people see: a display name, a group's name and a forfeit
// line. Each is trimmed and put in Unicode's composed form (NFC) before it is checked, so "é" typed
// as e + accent and "é" typed as one character are the same name. Lengths count characters (code
// points), as Postgres's char_length does. None of them is ever logged.
//
// A person's display name: 1 to 40 characters of letters in any alphabet (with their combining
// marks), digits, spaces, `.`, `-` and an apostrophe, straight (') or curly (’, what a phone's
// keyboard types), with at least one letter or digit, and at most three marks in a row (enough for
// any script's stacked accents, not for text piled over its neighbours). No line break: the trim
// takes them off the ends and the rule refuses one inside. No character that shows as nothing
// (Unicode's Default_Ignorable_Code_Point: a Hangul filler, a variation selector): Automatos refuses
// a name that holds one. Narrow on purpose: it is shown to a model beside other members' words.
//
// Display names are distinct within a group, compared as Automatos compares them in a room: the
// name with a curly apostrophe read as a straight one, composed (NFC), then case folded (`nameKeyOf`).
// Automatos folds with Unicode's full case folding; this folds lower, upper, then lower again, which
// folds every pair full folding does (ß and SS, ς and σ, ſ and s) and a few more (ı and i): it may
// call two names one that Automatos would call two, never the other way, so no name it lets through
// is refused in the room.
//
// A group's name: 1 to 40 characters of any text (a comma, `!`, `&`, an emoji) but control
// characters, line or paragraph breaks and the invisible marks that reorder text (bidirectional
// overrides, as the forfeit), with at least one character that is neither white space nor an
// invisible format character (a zero-width space alone is no name).
//
// A forfeit: 1 to 120 characters of any text but control characters, line or paragraph breaks and
// the invisible marks that reorder text (bidirectional overrides). Empty or only spaces is no
// forfeit (null).

import { z } from 'zod';

export const NAME_MAX_CHARS = 40;
export const FORFEIT_MAX_CHARS = 120;

const NAME_CHARS = /^[\p{L}\p{M}\p{Nd} .'’-]+$/u;
const HAS_LETTER_OR_DIGIT = /[\p{L}\p{Nd}]/u;
const STARTS_WITH_MARK = /^\p{M}/u;
const MARKS_PILED = /\p{M}{4,}/u;
const SHOWS_AS_NOTHING = /\p{Default_Ignorable_Code_Point}/u;
const CURLY_APOSTROPHE = /’/g;
const SEEN_CHAR = /[^\p{White_Space}\p{Cf}]/u;
const FORBIDDEN_IN_TEXT = /[\p{Cc}\p{Zl}\p{Zp}‪-‮⁦-⁩]/u;

const charsIn = (value: string): number => [...value].length;
const tidy = (value: string): string => value.trim().normalize('NFC');

export function isName(value: string): boolean {
  const length = charsIn(value);
  return (
    length >= 1 &&
    length <= NAME_MAX_CHARS &&
    NAME_CHARS.test(value) &&
    HAS_LETTER_OR_DIGIT.test(value) &&
    !STARTS_WITH_MARK.test(value) &&
    !MARKS_PILED.test(value) &&
    !SHOWS_AS_NOTHING.test(value)
  );
}

export function isGroupName(value: string): boolean {
  const length = charsIn(value);
  return length >= 1 && length <= NAME_MAX_CHARS && !FORBIDDEN_IN_TEXT.test(value) && SEEN_CHAR.test(value);
}

export function isForfeit(value: string): boolean {
  return isOneLine(value, FORFEIT_MAX_CHARS);
}

/** The forfeit's one-line rule at another length: 1 to `max` characters with no control character,
 * line or paragraph break or bidirectional override. The book's texts follow it (book/content.ts). */
export function isOneLine(value: string, max: number): boolean {
  const length = charsIn(value);
  return length >= 1 && length <= max && !FORBIDDEN_IN_TEXT.test(value);
}

/** Text put on one line: every control character, line or paragraph break and bidirectional
 * override made a space, runs of white space made one, trimmed and in NFC. */
export function oneLineOf(value: string): string {
  return value.replace(new RegExp(FORBIDDEN_IN_TEXT.source, 'gu'), ' ').replace(/\s+/gu, ' ').trim().normalize('NFC');
}

/** A display name as Automatos takes it: the curly apostrophe sent as a straight one. */
export function nameForAutomatos(name: string): string {
  return name.replace(CURLY_APOSTROPHE, "'");
}

/** What two display names are compared by: equal keys are one name in a group. */
export function nameKeyOf(name: string): string {
  return nameForAutomatos(name).normalize('NFC').toLowerCase().toUpperCase().toLowerCase().normalize('NFC');
}

/** A person's display name, tidied, or refused. */
export const nameSchema = z.string().transform(tidy).refine(isName);

/** A group's name, tidied, or refused. */
export const groupNameSchema = z.string().transform(tidy).refine(isGroupName);

/** A forfeit line, tidied; empty or only spaces is null. */
export const forfeitSchema = z
  .string()
  .transform(tidy)
  .refine((value) => value === '' || isForfeit(value))
  .transform((value) => (value === '' ? null : value))
  .nullable();
