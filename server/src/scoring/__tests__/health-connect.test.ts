// The records a coach's facts are worked out from: without what was read from Health Connect, with a
// typed check-in given back where a Health Connect one took its place, and the very same input when
// there is nothing to take out.

import { describe, expect, it } from 'vitest';

import { checkInForCoach, inputForCoach, peopleForCoach } from '../health-connect.js';
import type { CheckIn, PersonRecord } from '../person.js';
import { at, groupOf, personOf } from './support/records.js';

const DAY = '2027-01-12';
const read: CheckIn = { date: DAY, startedAt: at(DAY, '07:00'), minutes: 40, type: 'run', source: 'health' };
const android: CheckIn = { ...read, origin: 'health_connect' };
const typed = { startedAt: at(DAY, '06:30'), minutes: 60, type: 'swim' as const };

const withDays = (memberId: string, checkIns: readonly CheckIn[]): PersonRecord => ({
  ...personOf({ memberId }),
  checkIns: new Map(checkIns.map((checkIn) => [checkIn.date, checkIn])),
});

describe('a check-in as a coach may know it', () => {
  it('is itself from Apple Health or typed, and none from Health Connect', () => {
    expect(checkInForCoach(read)).toBe(read);
    expect(checkInForCoach({ ...read, source: 'manual' })).toEqual({ ...read, source: 'manual' });
    expect(checkInForCoach(android)).toBeNull();
  });

  it('is the typed one when a Health Connect one took its place', () => {
    expect(checkInForCoach({ ...android, typed })).toEqual({ date: DAY, ...typed, source: 'manual' });
  });
});

describe("a group's input as a coach may know it", () => {
  it('is the very same input when nothing came from Health Connect', () => {
    const input = groupOf(at(DAY), [{ memberId: 'ana', sessions: [DAY] }, { memberId: 'bob' }]);
    expect(inputForCoach(input)).toBe(input);
    expect(peopleForCoach(input.people)).toBe(input.people);
  });

  it('takes out only what Health Connect gave, and changes nothing it was given', () => {
    const [ana, bob] = [withDays('ana', [read]), withDays('bob', [android, { ...read, date: '2027-01-13' }])];
    const input = { ...groupOf(at(DAY), []), people: [ana, bob] };
    const cut = inputForCoach(input);
    expect(cut.people[0]).toBe(ana);
    expect([...(cut.people[1]?.checkIns.keys() ?? [])]).toEqual(['2027-01-13']);
    expect(cut.people[1]?.dry).toBe(bob.dry);
    expect(bob.checkIns.size).toBe(2);
  });
});
