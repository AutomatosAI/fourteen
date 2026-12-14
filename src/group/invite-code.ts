// The invite code (docs/api.md, Invites): six characters from an alphabet with no 0, O, 1, I or L,
// accepted typed in any case. Pure: the join screen, the outside-links table and the invite's
// share text read it.

export const INVITE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const INVITE_CODE_LENGTH = 6;

const CODE_SHAPE = new RegExp(`^[${INVITE_ALPHABET}]{${INVITE_CODE_LENGTH}}$`);
/** What a person may type around a code: spaces and dashes, never part of it. */
const SPACING = /[\s-]/g;

/** The code as typed, in capitals, without the spaces or dashes a person may put in it. */
export function normaliseCode(typed: string): string {
  return typed.replace(SPACING, '').toUpperCase();
}

/** True for a code the server could have made: six characters of the alphabet, in capitals. */
export function isInviteCode(value: string): boolean {
  return CODE_SHAPE.test(value);
}

export type CodeProblem = 'short' | 'characters' | null;

/** What is wrong with a typed code, if anything: too short, or a character no code has. */
export function codeProblem(typed: string): CodeProblem {
  const code = normaliseCode(typed);
  if ([...code].some((character) => !INVITE_ALPHABET.includes(character))) return 'characters';
  return code.length < INVITE_CODE_LENGTH ? 'short' : null;
}
