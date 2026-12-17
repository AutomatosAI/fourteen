// The week plan as the server answers it (docs/api.md, The week plan), for the tests: the week of
// Monday 18 January 2027, read on the Sunday before it. Nothing here is a real person.

import type { PlannedDay } from '../schemas';

export const MONDAY = '2027-01-18';
export const SUNDAY_BEFORE = '2027-01-17';

export const SAM = Object.freeze({ memberId: 'm-sam', displayName: 'Sam', you: true });
export const BOB = Object.freeze({ memberId: 'm-bob', displayName: 'Bob', you: false });
export const ANA = Object.freeze({ memberId: 'm-ana', displayName: 'Ana', you: false });

export const day = (
  date: string,
  part: PlannedDay['part'] = 'evening',
  type: PlannedDay['type'] = null,
): PlannedDay => ({ date, part, type });

/** Monday, Wednesday and Saturday: the days suggested for a target of three. */
export const THREE: readonly PlannedDay[] = Object.freeze([
  day('2027-01-18'),
  day('2027-01-20'),
  day('2027-01-23', 'morning'),
]);

export const PLAN_BODY = Object.freeze({
  week: MONDAY,
  days: [{ date: '2027-01-20', part: 'evening', type: 'run' }],
  together: [
    { date: '2027-01-19', members: [{ member: BOB, part: 'morning', type: null }] },
    {
      date: '2027-01-20',
      members: [
        { member: SAM, part: 'evening', type: 'run' },
        { member: BOB, part: 'evening', type: null },
      ],
    },
  ],
});
