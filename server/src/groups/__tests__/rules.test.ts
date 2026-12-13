// The pure rules: the season's days and the proposed targets, the invite code's shape and maker,
// and the name and forfeit rules.

import { describe, expect, it } from 'vitest';

import { CODE_ALPHABET, CODE_PATTERN, inviteCodeOf, inviteLinkOf, newInviteCode } from '../../invites/codes.js';
import { isForfeit, isName } from '../../text/names.js';
import { canonicalTimeZone } from '../schemas.js';
import {
  dayNumberOf,
  isSeasonLength,
  proposedDryDays,
  proposedSessions,
  seasonDays,
  TARGET_MAX,
  targetsOf,
} from '../season.js';

describe('the season', () => {
  it('counts both ends, and knows a date that is not one', () => {
    expect(seasonDays('2027-01-01', '2027-01-31')).toBe(31);
    expect(seasonDays('2028-02-01', '2028-02-29')).toBe(29);
    expect(dayNumberOf('2027-02-29')).toBeNull();
    expect(dayNumberOf('2027-13-01')).toBeNull();
    expect(dayNumberOf('27-01-01')).toBeNull();
    expect(seasonDays('2027-02-30', '2027-03-01')).toBeNull();
  });

  it('is two to 92 days long', () => {
    expect(isSeasonLength('2027-01-01', '2027-01-02')).toBe(true);
    expect(isSeasonLength('2027-01-01', '2027-04-02')).toBe(true);
    expect(isSeasonLength('2027-01-01', '2027-04-03')).toBe(false);
    expect(isSeasonLength('2027-01-01', '2027-01-01')).toBe(false);
    expect(isSeasonLength('2027-01-02', '2027-01-01')).toBe(false);
  });

  it('proposes people × round(3 × days ÷ 7) sessions and people × days dry days', () => {
    expect(proposedSessions(5, 31)).toBe(65);
    expect(proposedDryDays(5, 31)).toBe(155);
    expect(proposedSessions(1, 7)).toBe(3);
    expect(proposedSessions(2, 9)).toBe(8); // 3 × 9 ÷ 7 = 3.86, rounded to 4
    expect(proposedSessions(20, 92)).toBeLessThanOrEqual(TARGET_MAX);
    expect(proposedDryDays(20, 92)).toBe(TARGET_MAX);
  });

  it("keeps the owner's number and proposes the rest", () => {
    expect(targetsOf({ sessions: 10, dryDays: null }, 3, 31)).toEqual({
      sessions: { value: 10, proposed: false },
      dryDays: { value: 93, proposed: true },
    });
  });
});

describe('the time zone', () => {
  it('takes an IANA zone in any case, as its canonical name, and nothing else', () => {
    expect(canonicalTimeZone('Europe/Lisbon')).toBe('Europe/Lisbon');
    expect(canonicalTimeZone('europe/lisbon')).toBe('Europe/Lisbon');
    expect(canonicalTimeZone('UTC')).toBe('UTC');
    expect(canonicalTimeZone('Mars/Olympus')).toBeNull();
    expect(canonicalTimeZone('+01:00')).toBeNull();
    expect(canonicalTimeZone('')).toBeNull();
  });
});

describe('invite codes', () => {
  it('are six characters from the alphabet, from a CSPRNG, different each time', () => {
    const codes = Array.from({ length: 500 }, () => newInviteCode());
    for (const code of codes) expect(code).toMatch(CODE_PATTERN);
    expect(new Set(codes).size).toBeGreaterThan(495);
    const seen = new Set(codes.join(''));
    expect([...seen].every((char) => CODE_ALPHABET.includes(char))).toBe(true);
    expect(CODE_ALPHABET).not.toMatch(/[01OIL]/);
  });

  it('are taken in any case, and nothing without their shape', () => {
    expect(inviteCodeOf('k7m2qx')).toBe('K7M2QX');
    expect(inviteCodeOf('K7M2Q0')).toBeNull();
    expect(inviteCodeOf('K7M2QXA')).toBeNull();
    expect(inviteCodeOf('ßßßßßß')).toBeNull();
    expect(inviteCodeOf('K7M2Qſ')).toBeNull();
    expect(inviteCodeOf('K7M2QX')).toBeNull();
    expect(inviteCodeOf(42)).toBeNull();
    expect(inviteLinkOf('https://fourteen.test', 'K7M2QX' as never)).toBe('https://fourteen.test/j/K7M2QX');
  });
});

describe('names and the forfeit', () => {
  it('take letters of any alphabet, digits, space and . \' ’ -, with a letter or digit, 1 to 40', () => {
    for (const good of ['Sam', 'Ünal', 'Ἀλέξανδρος', 'محمد', 'देव', "O'Neill", 'O’Neill', 'J. R.', '7', 'x'.repeat(40)]) {
      expect(isName(good)).toBe(true);
    }
    for (const bad of ['', ' ', '--', 'x'.repeat(41), 'Sam\tB', 'Sam😀', 'a​b', '́a', 'Sam!']) {
      expect(isName(bad)).toBe(false);
    }
  });

  it('take up to three marks in a row on a letter, not more', () => {
    expect(isName('Zá̂̃')).toBe(true);
    expect(isName('Zá̂̃̄')).toBe(false);
  });

  it('take a forfeit of 1 to 120 characters with no control character, break or reordering mark', () => {
    expect(isForfeit('Last place buys dinner 🍕 on 1 February, £30 max!')).toBe(true);
    expect(isForfeit('x'.repeat(120))).toBe(true);
    for (const bad of ['', 'x'.repeat(121), 'a\nb', 'a b', 'a‮b', 'a\u0007b']) expect(isForfeit(bad)).toBe(false);
  });
});
