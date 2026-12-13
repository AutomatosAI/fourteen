// The small HTTP parts on their own: address buckets, the body refusals, the bearer header, the
// limits' table sizes, and the logger's run-time guard.

import { describe, expect, it } from 'vitest';

import { createLogger, errorKindOf, safeFields } from '../../logger.js';
import type { PersonId } from '../../people/ids.js';
import { MESSAGES } from '../../strings.js';
import { bucketOf } from '../addresses.js';
import { bearerTokenOf, clerkUserOf } from '../auth.js';
import { bodyRefusal } from '../errors.js';

describe('bucketOf', () => {
  it('counts IPv4 as itself, mapped IPv6 as its IPv4, and IPv6 by its /64', () => {
    expect(bucketOf('203.0.113.7')).toBe('203.0.113.7');
    expect(bucketOf('::ffff:203.0.113.7')).toBe('203.0.113.7');
    expect(bucketOf('::ffff:cb00:7107')).toBe('203.0.113.7');
    expect(bucketOf('2001:db8:1:2:3:4:5:6')).toBe('2001:db8:1:2::/64');
    expect(bucketOf('2001:db8:1:2::9')).toBe('2001:db8:1:2::/64');
    expect(bucketOf('fe80::1%eth0')).toBe('fe80:0:0:0::/64');
    expect(bucketOf('not an address')).toBe('unknown');
  });
});

describe('bodyRefusal', () => {
  it("names body-parser's refusals by type, and leaves anything else alone", () => {
    expect(bodyRefusal({ type: 'entity.parse.failed', status: 400 })?.failure.message).toBe(MESSAGES.notJson);
    expect(bodyRefusal({ type: 'entity.too.large', statusCode: 413 })?.failure.message).toBe(MESSAGES.tooLarge);
    expect(bodyRefusal({ type: 'charset.unsupported', status: 415 })?.failure.message).toBe(MESSAGES.badBody);
    expect(bodyRefusal({ type: 'entity.parse.failed', status: 500 })).toBeNull();
    expect(bodyRefusal(new Error('x'))).toBeNull();
    expect(bodyRefusal(null)).toBeNull();
  });
});

describe('bearerTokenOf', () => {
  it('takes a JWT-shaped bearer only', () => {
    expect(bearerTokenOf('Bearer a.b.c')).toBe('a.b.c');
    expect(bearerTokenOf('bearer   a.b.c')).toBe('a.b.c');
    expect(bearerTokenOf(undefined)).toBeNull();
    expect(bearerTokenOf('Bearer a.b')).toBeNull();
    expect(bearerTokenOf('Bearer a.b.c d')).toBeNull();
  });

  it('finds no Clerk user on a route that skipped the sign-in check (a bug, thrown)', () => {
    expect(() => clerkUserOf({ locals: {} } as never)).toThrow();
  });
});

describe('the logger', () => {
  it('writes short ids, numbers and booleans, and turns anything else into ?', () => {
    expect(
      safeFields({
        route: '/v1/me',
        kind: 'two words',
        call: 'x'.repeat(129),
        status: 200,
        ms: Number.NaN,
        person: 'fourteen:abc' as PersonId,
        requestId: undefined,
      }),
    ).toEqual({ route: '/v1/me', kind: '?', call: '?', status: 200, ms: null, person: 'fourteen:abc' });
    expect(safeFields({ kind: { nested: true } as unknown as string })).toEqual({ kind: null });
  });

  it('writes one JSON line per event, at its level', () => {
    const lines: string[] = [];
    const log = createLogger((line) => lines.push(line), () => new Date('2026-12-13T00:00:00.000Z'));
    log.info('server.started', { count: 8080 });
    log.warn('limit.reached');
    log.error('server.fault', { kind: 'TypeError' });
    expect(lines.map((line) => JSON.parse(line) as unknown)).toEqual([
      { at: '2026-12-13T00:00:00.000Z', level: 'info', event: 'server.started', count: 8080 },
      { at: '2026-12-13T00:00:00.000Z', level: 'warn', event: 'limit.reached' },
      { at: '2026-12-13T00:00:00.000Z', level: 'error', event: 'server.fault', kind: 'TypeError' },
    ]);
  });

  it("names an error by its class, never its message", () => {
    expect(errorKindOf(new TypeError('MARK'))).toBe('TypeError');
    expect(errorKindOf(Object.assign(new Error('MARK'), { name: 'has spaces' }))).toBe('Error');
    expect(errorKindOf('MARK')).toBe('string');
  });
});
