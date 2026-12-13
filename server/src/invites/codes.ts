// Invite codes: six characters from an alphabet with nothing that reads as something else (no 0,
// O, 1, I or L), picked one by one with node:crypto's randomInt (a CSPRNG, without modulo bias):
// 31^6, about 887 million codes. A code is never reused (it is the invites table's key), and is
// accepted typed in any case.

import { randomInt } from 'node:crypto';

export const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const CODE_LENGTH = 6;
export const CODE_PATTERN = new RegExp(`^[${CODE_ALPHABET}]{${CODE_LENGTH}}$`);
/** An invite stops working this long after it is made. */
export const INVITE_LIFETIME_MS = 7 * 24 * 60 * 60 * 1000;

/** Letters and digits as typed, ASCII only: upper-casing a look-alike ('ſ') must not make a code. */
const TYPED_SHAPE = new RegExp(`^[A-Za-z0-9]{${CODE_LENGTH}}$`);

export type InviteCode = string & { readonly __brand: 'InviteCode' };

export function newInviteCode(): InviteCode {
  return Array.from({ length: CODE_LENGTH }, () => CODE_ALPHABET.charAt(randomInt(CODE_ALPHABET.length))).join(
    '',
  ) as InviteCode;
}

/** The code as stored (upper case) when it has a code's shape; null otherwise. */
export function inviteCodeOf(value: unknown): InviteCode | null {
  if (typeof value !== 'string' || !TYPED_SHAPE.test(value)) return null;
  const upper = value.toUpperCase();
  return CODE_PATTERN.test(upper) ? (upper as InviteCode) : null;
}

/** The link that carries a code: `<base>/j/<code>`. */
export function inviteLinkOf(base: string, code: InviteCode): string {
  return `${base}/j/${code}`;
}
