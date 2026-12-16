// The pure pieces of groups: the invite code, the season and its proposed targets, the phone's time
// zone, and the invite's life in words.

import { describe, expect, it } from 'vitest';

import { codeProblem, isInviteCode, normaliseCode } from '../invite-code';
import { proposedTargets, seasonDays, seasonLabel } from '../season';
import { INVITE_COPY } from '../strings';
import { FALLBACK_ZONE, phoneTimeZone } from '../time-zone';

describe('the invite code', () => {
  it('is six characters of the alphabet, typed in any case', () => {
    expect(normaliseCode(' k7m-2qx ')).toBe('K7M2QX');
    expect(isInviteCode('K7M2QX')).toBe(true);
    expect(isInviteCode('k7m2qx')).toBe(false);
    expect(codeProblem('k7m2qx')).toBeNull();
  });

  it.each([
    ['K7M', 'short'],
    ['', 'short'],
    ['K7M2Q0', 'characters'],
    ['OIL123', 'characters'],
    ['K7M2Q!', 'characters'],
  ])('%j is %s', (typed, problem) => {
    expect(codeProblem(typed)).toBe(problem);
  });
});

const JANUARY = { startsOn: '2027-01-01', endsOn: '2027-01-31' };

describe('the season', () => {
  it('January is 31 days, 1 to 31 January', () => {
    expect(seasonDays(JANUARY)).toBe(31);
    expect(seasonLabel(JANUARY)).toBe('1 to 31 January');
  });

  it('reads across months and years', () => {
    expect(seasonLabel({ startsOn: '2027-02-15', endsOn: '2027-03-14' })).toBe(
      '15 February to 14 March',
    );
    expect(seasonLabel({ startsOn: '2026-12-20', endsOn: '2027-01-10' })).toBe(
      '20 December 2026 to 10 January 2027',
    );
  });

  it('reads one day as that day', () => {
    const oneDay = { startsOn: '2026-12-20', endsOn: '2026-12-20' };
    expect(seasonDays(oneDay)).toBe(1);
    expect(seasonLabel(oneDay)).toBe('20 December');
  });

  it('proposes the numbers the server does: 13 and 31 for one, 65 and 155 for five, never none', () => {
    expect(proposedTargets(2, 1)).toEqual({ sessions: 2, dryDays: 2 });
    expect(proposedTargets(1, 31)).toEqual({ sessions: 13, dryDays: 31 });
    expect(proposedTargets(5, 31)).toEqual({ sessions: 65, dryDays: 155 });
  });
});

describe("the phone's time zone", () => {
  it('sends the zone the phone names', () => {
    expect(phoneTimeZone(() => 'Europe/Lisbon')).toBe('Europe/Lisbon');
    expect(phoneTimeZone(() => 'America/Argentina/Buenos_Aires')).toBe(
      'America/Argentina/Buenos_Aires',
    );
  });

  it('falls back to UTC when the phone names none, or nothing that is a zone', () => {
    expect(phoneTimeZone(() => undefined)).toBe(FALLBACK_ZONE);
    expect(phoneTimeZone(() => 'not a zone')).toBe(FALLBACK_ZONE);
    expect(
      phoneTimeZone(() => {
        throw new Error('no Intl');
      }),
    ).toBe(FALLBACK_ZONE);
  });

  it('reads this engine’s own zone without throwing', () => {
    expect(phoneTimeZone()).toMatch(/\S/);
  });
});

describe("the invite's life", () => {
  it('says the frame’s words for a new invite, and how long is left otherwise', () => {
    expect(INVITE_COPY.life(7)).toBe('Works for 7 days.');
    expect(INVITE_COPY.life(3)).toBe('Works for 3 more days.');
    expect(INVITE_COPY.life(1)).toBe('Works for 1 more day.');
    expect(INVITE_COPY.life(0)).toBe('Works for less than a day more.');
  });
});
