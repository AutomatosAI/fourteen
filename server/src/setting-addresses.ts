// The address-shaped settings (the database's, Automatos's, and the Clerk authorized parties) and
// the other comma-separated list, the Android app's signing certificates.

import { z } from 'zod';

import { CERT_SHA256, MAX_AUTHORIZED_PARTIES, MAX_CERT_FINGERPRINTS } from './setting-shapes.js';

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

const BARE_SHA256 = /^[0-9A-F]{64}$/;

/** A fingerprint as CERT_SHA256 writes it: upper case, and colons put in when it came without. */
function fingerprintOf(value: string): string {
  const upper = value.trim().toUpperCase();
  return BARE_SHA256.test(upper) ? (upper.match(/../g) ?? []).join(':') : upper;
}

/** Comma-separated SHA-256 certificate fingerprints, in either case, with or without colons:
 * normalised, empty entries ignored, a repeat kept once, 1 to MAX_CERT_FINGERPRINTS. */
export const certFingerprintList = z
  .string()
  .transform((value) => [...new Set(value.split(',').map(fingerprintOf).filter((part) => part !== ''))])
  .pipe(z.array(z.string().regex(CERT_SHA256)).min(1).max(MAX_CERT_FINGERPRINTS));
