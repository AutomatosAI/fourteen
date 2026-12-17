// The group's week on the phone (together.ts; PRD-004 US-402): the mark from two people up, who is in
// by the part of the day, "Me too" only on a day the person is not in, and what it keeps.

import { describe, expect, it } from 'vitest';

import type { TogetherDay, TogetherMember } from '../schemas';
import { TOGETHER_COPY } from '../strings';
import { isTogether, meTooDay, offersMeToo, partsIn, togetherStrip } from '../together';
import { ANA, BOB, day, MONDAY, SAM } from './fixtures';

const within = (
  member: TogetherMember['member'],
  part: TogetherMember['part'],
  type: TogetherMember['type'] = null,
): TogetherMember => ({ member, part, type });
const on = (date: string, ...members: TogetherMember[]): TogetherDay => ({ date, members });

describe('a day of the group’s week', () => {
  it('is marked from two people up', () => {
    expect(isTogether(on('2027-01-19', within(BOB, 'evening')))).toBe(false);
    expect(isTogether(on('2027-01-19', within(BOB, 'evening'), within(ANA, 'morning')))).toBe(true);
  });

  it('gathers who is in by the part of the day, morning first, the person as “You”', () => {
    const busy = on(
      '2027-01-19',
      within(BOB, 'evening', 'run'),
      within(SAM, 'evening', 'run'),
      within(ANA, 'morning'),
    );
    expect(partsIn(busy)).toEqual([
      { part: 'morning', type: null, names: ['Ana'] },
      { part: 'evening', type: 'run', names: ['Bob', TOGETHER_COPY.you] },
    ]);
  });

  it('says what they do only when they all said the same', () => {
    const mixed = on('2027-01-19', within(BOB, 'evening', 'run'), within(ANA, 'evening', 'swim'));
    expect(partsIn(mixed)[0]?.type).toBeNull();
    const half = on('2027-01-19', within(BOB, 'evening'), within(ANA, 'evening', 'swim'));
    expect(partsIn(half)[0]?.type).toBeNull();
  });
});

describe('“Me too”', () => {
  const bob = on('2027-01-19', within(BOB, 'morning', 'run'));

  it('is for a day the person is not in', () => {
    expect(offersMeToo(bob, [])).toBe(true);
    expect(offersMeToo(bob, [day('2027-01-20')])).toBe(true);
    expect(offersMeToo(on('2027-01-19', within(BOB, 'morning'), within(SAM, 'evening')), [])).toBe(
      false,
    );
  });

  it('goes as soon as the day is kept, before the group’s week is read again', () => {
    expect(offersMeToo(bob, [day('2027-01-19', 'morning', 'run')])).toBe(false);
  });

  it('keeps their part of the day, and their type', () => {
    expect(meTooDay('2027-01-19', partsIn(bob)[0]!)).toEqual(day('2027-01-19', 'morning', 'run'));
  });
});

describe('the strip', () => {
  const strip = togetherStrip(MONDAY, '2027-01-19', [
    on('2027-01-19', within(BOB, 'evening')),
    on('2027-01-20', within(BOB, 'evening'), within(SAM, 'evening')),
  ]);

  it('is blank for a day gone by, small for nobody, a ring for one and marked for more', () => {
    expect(strip.slice(0, 4).map((each) => each.state)).toEqual([
      'off',
      'planned',
      'several',
      'none',
    ]);
  });

  it('says who is in, and that two are in together', () => {
    expect(strip[1]?.says).toBe('Tuesday 19, today: Bob');
    expect(strip[2]?.says).toBe('Wednesday 20: Bob and You, in together');
    expect(strip[3]?.says).toBe('Thursday 21: nobody yet');
  });
});

describe('the words', () => {
  it('never say that anybody is missing, private or stepped back', () => {
    const all = JSON.stringify(TOGETHER_COPY);
    expect(all).not.toMatch(/private|hidden|missing|stepped|blocked|not shar/i);
  });
});
