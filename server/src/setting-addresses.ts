// The address-shaped settings: the database's, Automatos's, and the Clerk authorized parties.

import { z } from 'zod';

import { MAX_AUTHORIZED_PARTIES } from './setting-shapes.js';

const ORIGIN_PROTOCOLS: readonly string[] = ['https:', 'http:'];

function urlOf(value: string): URL | null {
  try {
    return new URL(value);
  } catch {
    return null; // not an address
  }
}

function addressWith(protocols: readonly string[]) {
  return z.string().refine((value) => {
    const url = urlOf(value);
    return url !== null && protocols.includes(url.protocol) && url.hostname !== '';
  });
}

export const postgresAddress = addressWith(['postgres:', 'postgresql:']);

/** An https address with no sign-in, query or fragment. */
export const httpsAddress = addressWith(['https:']).refine((value) => {
  const url = urlOf(value);
  return url !== null && !url.username && !url.password && !url.search && !url.hash;
});

/** An https address with no sign-in or fragment; a query is allowed (a webhook's address may carry
 * its own secret in one). */
export const httpsSecretAddress = addressWith(['https:']).refine((value) => {
  const url = urlOf(value);
  return url !== null && !url.username && !url.password && !url.hash;
});

/** An origin exactly as a browser sends it: http(s), a host, maybe a port, and nothing more. */
const origin = z.string().refine((value) => {
  const url = urlOf(value);
  return url !== null && ORIGIN_PROTOCOLS.includes(url.protocol) && url.origin === value;
});

/** Comma-separated origins: spaces around each and empty entries ignored. */
export const originList = z
  .string()
  .transform((value) =>
    value
      .split(',')
      .map((part) => part.trim())
      .filter((part) => part !== ''),
  )
  .pipe(z.array(origin).min(1).max(MAX_AUTHORIZED_PARTIES));
