// The coaches the app shows (roster.ts, PRD-003 US-304): the server's, in its order, only names this
// build knows, each once; the first three from a server before the field; and the Coaches place's
// line counts them.

import { describe, expect, it } from 'vitest';

import { COACHES, FIRST_COACHES } from '../coaches';
import { hasCoach, rosterOf, RosterSchema } from '../roster';
import { COACH_LINE, COACH_NAME, COACHES_COPY } from '../strings';

describe('the roster', () => {
  it('keeps the server’s order and only names this build knows, each once', () => {
    expect(rosterOf(['auto', 'sleep', 'x', 'trainer', 'sleep', 'chef'])).toEqual([
      'auto',
      'sleep',
      'trainer',
      'chef',
    ]);
  });

  it('is the first three when the field is absent, broken or names none it knows', () => {
    expect(RosterSchema.parse(undefined)).toEqual(FIRST_COACHES);
    expect(RosterSchema.parse('all')).toEqual(FIRST_COACHES);
    expect(RosterSchema.parse(['nurse'])).toEqual(FIRST_COACHES);
  });

  it('says whether the server has a coach', () => {
    expect(hasCoach(FIRST_COACHES, 'physio')).toBe(false);
    expect(hasCoach(COACHES, 'physio')).toBe(true);
  });
});

describe('the five coaches’ words', () => {
  it('names each, with its one line', () => {
    expect(COACHES.map((coach) => COACH_NAME[coach])).toEqual([
      'Auto',
      'Trainer',
      'Chef',
      'Physio',
      'Sleep',
    ]);
    COACHES.forEach((coach) => expect(COACH_LINE[coach].length).toBeGreaterThan(0));
  });

  it('says Physio and Sleep are not medical', () => {
    expect(COACH_LINE.physio).toMatch(/Not medical\./);
    expect(COACH_LINE.sleep).toMatch(/Not medical\./);
  });

  it('counts the coaches on the Coaches place', () => {
    expect(COACHES_COPY.lead(3)).toBe(
      'Three AI coaches, one to one. Nothing you say here shows in Group.',
    );
    expect(COACHES_COPY.lead(5)).toMatch(/^Five AI coaches, one to one\./);
  });
});
