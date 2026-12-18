// The week plan on the phone, pure (week.ts, plan-draft.ts, view.ts, words.ts; PRD-004 US-401):
// which week Today offers, each change before it is kept, what the screen shows and when it asks,
// and the strip's and the card's words.

import { describe, expect, it } from 'vitest';

import { today as todayOf } from '../../today/__tests__/fixtures';
import { weekPath } from '../paths';
import {
  dropsOnly,
  freeDays,
  fromToday,
  withMove,
  withNewDay,
  withoutDay,
  withPart,
  withSessions,
  withType,
} from '../plan-draft';
import { WeekPlanSchema } from '../schemas';
import { WEEK_PLAN_COPY } from '../strings';
import { asksAtOnce, stripOf, weekViewOf, type Proposal } from '../view';
import { daysAhead, offeredWeek, todayFor, trainedDates, weekOnScreen } from '../week';
import { cardLine, sessionWords, stripDays } from '../words';
import { day, MONDAY, PLAN_BODY, SUNDAY_BEFORE, THREE } from './fixtures';

const THIS_MONDAY = '2027-01-11';
/** A moment on the phone's own clock. */
const at = (date: string, hour: number, minute = 0) => {
  const [year = 0, month = 1, dayOfMonth = 1] = date.split('-').map(Number);
  return new Date(year, month - 1, dayOfMonth, hour, minute).getTime();
};

describe('which week Today offers', () => {
  it('is the next one from Sunday at 08:00, and the rest of this one before it', () => {
    expect(offeredWeek(SUNDAY_BEFORE, at(SUNDAY_BEFORE, 7, 59))).toBe(THIS_MONDAY);
    expect(offeredWeek(SUNDAY_BEFORE, at(SUNDAY_BEFORE, 8))).toBe(MONDAY);
    expect(offeredWeek('2027-01-16', at('2027-01-16', 23))).toBe(THIS_MONDAY);
    expect(offeredWeek(MONDAY, at(MONDAY, 9))).toBe(MONDAY);
  });

  it('reads the day from the group’s clock while that is fresh, else the phone’s', () => {
    expect(todayFor('2027-01-18', at('2027-01-17', 23))).toBe('2027-01-18');
    expect(todayFor(null, at('2027-01-17', 23))).toBe('2027-01-17');
  });

  it('opens on the week named while it is this one or the next, else the one offered', () => {
    const now = at('2027-01-13', 9);
    expect(weekOnScreen(MONDAY, '2027-01-13', now)).toBe(MONDAY);
    expect(weekOnScreen(THIS_MONDAY, '2027-01-13', now)).toBe(THIS_MONDAY);
    expect(weekOnScreen('2027-03-01', '2027-01-13', now)).toBe(THIS_MONDAY);
    expect(weekOnScreen(null, SUNDAY_BEFORE, at(SUNDAY_BEFORE, 10))).toBe(MONDAY);
  });

  it('sets days only from today on', () => {
    expect(daysAhead(THIS_MONDAY, '2027-01-16')).toEqual(['2027-01-16', '2027-01-17']);
    expect(daysAhead(MONDAY, SUNDAY_BEFORE)).toHaveLength(7);
  });

  it('takes the days trained on from Today’s week, and none with no read or no week', () => {
    expect(trainedDates(todayOf())).toEqual(['2027-01-11', '2027-01-13', '2027-01-16']);
    expect(trainedDates(null)).toEqual([]);
    expect(trainedDates(todayOf({ week: null }))).toEqual([]);
  });

  it('links to the week by its Monday', () => {
    expect(weekPath(MONDAY)).toBe('/today/week?week=2027-01-18');
  });
});

describe('changing the week before it is kept', () => {
  it('adds a day in date order, in the evening with nothing said, up to all seven', () => {
    const added = withNewDay(THREE, '2027-01-19');
    expect(added.map((each) => each.date)).toEqual([
      '2027-01-18',
      '2027-01-19',
      '2027-01-20',
      '2027-01-23',
    ]);
    expect(added[1]).toEqual(day('2027-01-19'));
    const all = daysAhead(MONDAY, MONDAY).reduce(withNewDay, THREE);
    expect(all).toHaveLength(7);
    expect(freeDays(all, daysAhead(MONDAY, MONDAY))).toEqual([]);
  });

  it('leaves a day already in as it is when tapped again', () => {
    expect(withNewDay(THREE, '2027-01-23')).toEqual(THREE);
  });

  it('moves a session with its part and type, never onto a day that is taken', () => {
    const typed = withType(THREE, '2027-01-23', 'run');
    const moved = withMove(typed, '2027-01-23', '2027-01-22');
    expect(moved[2]).toEqual(day('2027-01-22', 'morning', 'run'));
    expect(withMove(THREE, '2027-01-23', '2027-01-18')).toEqual(THREE);
    expect(withMove(THREE, '2027-01-21', '2027-01-22')).toEqual(THREE);
  });

  it('takes a day out, and sets a part or a type on one day alone', () => {
    expect(withoutDay(THREE, '2027-01-20')).toHaveLength(2);
    expect(withPart(THREE, '2027-01-20', 'midday')[1]?.part).toBe('midday');
    expect(withPart(THREE, '2027-01-20', 'midday')[0]).toEqual(THREE[0]);
    expect(withType(withType(THREE, '2027-01-18', 'yoga'), '2027-01-18', null)).toEqual(THREE);
  });

  it('gives a suggested day with no type the programme’s, and leaves a type that is there', () => {
    const run = withType(THREE, '2027-01-23', 'run');
    const typed = withSessions(run, 'strength');
    expect(typed.find((one) => one.date === '2027-01-23')?.type).toBe('run');
    expect(typed.filter((one) => one.type === 'strength')).toHaveLength(THREE.length - 1);
    expect(withSessions(THREE, null)).toBe(THREE);
  });

  it('changes no list in place', () => {
    const before = JSON.stringify(THREE);
    withPart(withNewDay(THREE, '2027-01-19'), '2027-01-19', 'morning');
    expect(JSON.stringify(THREE)).toBe(before);
  });

  it('never sends a day that has gone by while the screen was open', () => {
    expect(fromToday(THREE, '2027-01-20').map((each) => each.date)).toEqual([
      '2027-01-20',
      '2027-01-23',
    ]);
  });

  it('tells a week with days only taken out, which needs no newer wording, from any other', () => {
    expect(dropsOnly(THREE, withoutDay(THREE, '2027-01-20'))).toEqual(['2027-01-20']);
    expect(dropsOnly(THREE, [])).toEqual(THREE.map((each) => each.date));
    expect(dropsOnly(THREE, THREE)).toBeNull();
    expect(dropsOnly(THREE, withPart(THREE, '2027-01-20', 'midday'))).toBeNull();
    expect(dropsOnly(THREE, withMove(THREE, '2027-01-20', '2027-01-21'))).toBeNull();
    expect(dropsOnly([], THREE)).toBeNull();
  });
});

const PLAN = WeekPlanSchema.parse(PLAN_BODY);
const NONE_ASKED: Proposal = { data: undefined, isPending: false, isError: false };
const view = (over: Partial<Parameters<typeof weekViewOf>[0]> = {}) =>
  weekViewOf({ plan: PLAN, failed: false, changing: null, proposal: NONE_ASKED, ...over });
const EMPTY = { ...PLAN, days: [] };

describe('what the screen shows', () => {
  it('loads, then fails, then shows what is kept even after a failed refresh', () => {
    expect(view({ plan: undefined }).kind).toBe('loading');
    expect(view({ plan: undefined, failed: true }).kind).toBe('failed');
    expect(view({ failed: true })).toEqual({ kind: 'kept', days: PLAN.days });
    expect(view({ plan: EMPTY }).kind).toBe('none');
  });

  it('shows a suggestion on its way, here and failed, and the change over all of them', () => {
    expect(view({ proposal: { ...NONE_ASKED, isPending: true } }).kind).toBe('suggesting');
    expect(view({ proposal: { ...NONE_ASKED, isError: true } }).kind).toBe('notSuggested');
    const here = { ...NONE_ASKED, data: { week: MONDAY, days: THREE } };
    expect(view({ proposal: here })).toEqual({ kind: 'suggested', days: THREE });
    expect(view({ proposal: here, changing: [] })).toEqual({ kind: 'changing', days: [] });
  });

  it('asks for a suggestion by itself only when a fresh answer says nothing is planned', () => {
    const fresh = { isFetchedAfterMount: true, isRefetchError: false };
    expect(asksAtOnce(view({ plan: EMPTY }), fresh)).toBe(true);
    expect(asksAtOnce(view(), fresh)).toBe(false);
    expect(asksAtOnce(view({ plan: EMPTY }), { ...fresh, isFetchedAfterMount: false })).toBe(false);
    expect(asksAtOnce(view({ plan: EMPTY }), { ...fresh, isRefetchError: true })).toBe(false);
    const failed = view({ plan: EMPTY, proposal: { ...NONE_ASKED, isError: true } });
    expect(asksAtOnce(failed, fresh)).toBe(false);
  });

  it('marks the days on screen, and the ones kept while a suggestion is made', () => {
    expect(stripOf(view({ changing: THREE }), PLAN)).toEqual(THREE);
    expect(stripOf(view({ proposal: { ...NONE_ASKED, isPending: true } }), PLAN)).toEqual(
      PLAN.days,
    );
    expect(stripOf({ kind: 'loading' }, undefined)).toEqual([]);
  });
});

describe('the words', () => {
  it('says a session as its part, and what when it was said', () => {
    expect(sessionWords('evening', null)).toBe('Evening');
    expect(sessionWords('morning', 'run')).toBe('Morning, Run');
  });

  it('names the days on Today’s card, and what planning does with none', () => {
    expect(cardLine(THREE, 'next')).toBe('You’re in on Monday, Wednesday and Saturday.');
    expect(cardLine([], 'next')).toBe(WEEK_PLAN_COPY.cardNext);
    expect(cardLine([], 'this')).toBe(WEEK_PLAN_COPY.cardThis);
  });

  it('marks the strip: trained, gone by, planned and free, each in words too', () => {
    const days = stripDays({
      week: THIS_MONDAY,
      today: '2027-01-14',
      days: [day('2027-01-15', 'evening', 'run')],
      trained: ['2027-01-11', '2027-01-13'],
    });
    expect(days.map((each) => each.state)).toEqual([
      'done',
      'off',
      'done',
      'none',
      'planned',
      'none',
      'none',
    ]);
    expect(days[0]?.says).toBe('Monday 11: trained');
    expect(days[1]?.says).toBe('Tuesday 12: gone by');
    expect(days[3]?.says).toBe('Thursday 14, today: nothing planned');
    expect(days[4]?.says).toBe('Friday 15: Evening, Run');
    expect(days.every((each) => each.onPress === undefined)).toBe(true);
  });

  it('makes only the days still to come buttons, and says which is picked', () => {
    const pressed: string[] = [];
    const days = stripDays({
      week: THIS_MONDAY,
      today: '2027-01-14',
      days: [],
      trained: [],
      selected: '2027-01-15',
      onPress: (date) => pressed.push(date),
    });
    expect(days.filter((each) => each.onPress !== undefined).map((each) => each.date)).toEqual([
      '2027-01-14',
      '2027-01-15',
      '2027-01-16',
      '2027-01-17',
    ]);
    days[4]?.onPress?.();
    expect(pressed).toEqual(['2027-01-15']);
    expect(days[4]?.selected).toBe(true);
  });
});
