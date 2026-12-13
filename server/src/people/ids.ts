// The id the server makes for a person: `fourteen:` and 18 random bytes as base64url (24
// characters). It is the only id Automatos will know them by, never their Clerk user id, which
// stays here. It carries no name, email, device id or time, and 144 random bits are never made
// twice. Every character is one Automatos accepts (letters, digits, `. _ : @ -`), and 33 is well
// under its limit of 128.

import { randomBytes } from 'node:crypto';

export type PersonId = string & { readonly __brand: 'PersonId' };

export const PERSON_PREFIX = 'fourteen:';
const PERSON_ID_BYTES = 18;
export const PERSON_ID_PATTERN = /^fourteen:[A-Za-z0-9_-]{24}$/;

export function newPersonId(): PersonId {
  return `${PERSON_PREFIX}${randomBytes(PERSON_ID_BYTES).toString('base64url')}` as PersonId;
}

export function isPersonId(value: unknown): value is PersonId {
  return typeof value === 'string' && PERSON_ID_PATTERN.test(value);
}
