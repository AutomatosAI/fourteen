// When the picture of the week is offered (offer.ts): on Today from 19:00 on the week's last day, on
// Me any day, never with no week and never from an earlier day's Today.

import { describe, expect, it } from 'vitest';

import { today } from '../../today/__tests__/fixtures';
import { wrappedOffer } from '../offer';

const at = (day: number, hour: number, minute = 0) =>
  new Date(2027, 0, day, hour, minute).getTime();
const SUNDAY = today();
const THURSDAY = today({ date: '2027-01-14' });

describe('when it is offered', () => {
  it('Today: from the round-up on Sunday, and not a minute before', () => {
    expect(wrappedOffer(SUNDAY, at(17, 18, 59), at(17, 18))).toEqual({
      finished: false,
      onToday: false,
    });
    expect(wrappedOffer(SUNDAY, at(17, 19), at(17, 18))).toEqual({ finished: true, onToday: true });
    expect(wrappedOffer(SUNDAY, at(17, 23, 59), at(17, 23))?.onToday).toBe(true);
  });

  it('Me: any other day, as the week so far', () => {
    expect(wrappedOffer(THURSDAY, at(14, 21), at(14, 20))).toEqual({
      finished: false,
      onToday: false,
    });
  });

  it('after the season’s last week: still on Me as wrapped, no longer on Today', () => {
    const after = today({ date: '2027-01-19', season: { state: 'ended' } });
    expect(wrappedOffer(after, at(19, 20), at(19, 20))).toEqual({ finished: true, onToday: false });
  });

  it('nothing with no week, or from a Today read on an earlier day', () => {
    expect(wrappedOffer(today({ week: null }), at(17, 20), at(17, 20))).toBeNull();
    expect(wrappedOffer(SUNDAY, at(18, 8), at(17, 20))).toBeNull();
  });
});
