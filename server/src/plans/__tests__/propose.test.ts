// The week's sessions, suggested (docs/api.md, "The week plan"): a pure rule. The week of Monday 18
// January 2027, asked for on the Sunday evening before unless a test says otherwise.

import { describe, expect, it } from 'vitest';

import type { PlanData } from '../../chat/event-data.js';
import { addDays, datesFrom } from '../../scoring/calendar.js';
import { partOf, proposalOf, USUAL_DAYS, type ProposalAsk, type Session } from '../propose.js';

const WEEK = '2027-01-18';
const [MON, TUE, WED, THU, FRI, SAT, SUN] = datesFrom(WEEK, addDays(WEEK, 6)) as [string, string, string, string, string, string, string];
const SUNDAY_BEFORE = addDays(WEEK, -1);
const at = (hour: number, minute = 0): number => hour * 60 + minute;

const ask = (over: Partial<ProposalAsk> = {}): ProposalAsk => ({
  week: WEEK,
  local: { date: SUNDAY_BEFORE, minutes: at(20) },
  sessionsAWeek: 3,
  sessions: [],
  planned: [],
  others: [],
  nights: [],
  ...over,
});

/** The weekdays of these dates in each of the four weeks before, each session starting then. */
const everyWeek = (dates: readonly string[], minutes: number): Session[] =>
  dates.flatMap((date) => [1, 2, 3, 4].map((weeks) => ({ date: addDays(date, -7 * weeks), minutes })));

const datesOf = (days: readonly PlanData[]): string[] => days.map((day) => day.date);
const partsOf = (days: readonly PlanData[]): string[] => days.map((day) => day.part);
const runningIn = (dates: readonly string[]): number => dates.filter((date) => dates.includes(addDays(date, 1))).length;

describe('which days', () => {
  it('works with nothing to go by: spread out from Monday, in the evening, with no kind of session', () => {
    expect(proposalOf(ask())).toEqual([MON, WED, FRI].map((date) => ({ date, part: 'evening', type: null })));
    expect(datesOf(proposalOf(ask({ sessionsAWeek: 4 })))).toEqual([MON, WED, FRI, SUN]);
    expect(proposalOf(ask({ sessionsAWeek: 0 }))).toEqual([]);
    expect(proposalOf(ask({ sessionsAWeek: 7 }))).toHaveLength(7);
  });

  it('takes the weekdays they trained on, at the time of day they did', () => {
    const sessions = [...everyWeek([TUE, THU], at(7)), ...everyWeek([SAT], at(12, 30))];
    expect(proposalOf(ask({ sessions }))).toEqual([
      { date: TUE, part: 'morning', type: null },
      { date: THU, part: 'morning', type: null },
      { date: SAT, part: 'midday', type: null },
    ]);
  });

  it('counts the last four weeks only', () => {
    const on = (daysBack: number) => [{ date: addDays(SUNDAY_BEFORE, -daysBack), minutes: at(7) }];
    // 27 days back is a Monday, 28 a Sunday: only the first is in the four weeks.
    expect(proposalOf(ask({ sessionsAWeek: 1, sessions: on(USUAL_DAYS - 1) }))).toEqual([{ date: MON, part: 'morning', type: null }]);
    expect(proposalOf(ask({ sessionsAWeek: 1, sessions: on(USUAL_DAYS) }))).toEqual([{ date: MON, part: 'evening', type: null }]);
  });

  it('puts no two days running while there is room, whatever they usually do', () => {
    const sessions = everyWeek([MON, TUE, WED], at(18));
    expect(datesOf(proposalOf(ask({ sessions })))).toEqual([MON, WED, FRI]);
  });

  it('runs as few together as a full week allows', () => {
    const five = datesOf(proposalOf(ask({ sessionsAWeek: 5 })));
    expect(five).toHaveLength(5);
    expect(runningIn(five)).toBe(2);
  });

  it('picks the day most of the others are in when nothing else decides, and their time of day', () => {
    const others = [
      { date: TUE, part: 'evening' },
      { date: THU, part: 'morning' },
      { date: THU, part: 'morning' },
      { date: THU, part: 'evening' },
    ] as const;
    expect(proposalOf(ask({ sessionsAWeek: 1, others }))).toEqual([{ date: THU, part: 'morning', type: null }]);
    const usual = everyWeek([SAT], at(18));
    expect(datesOf(proposalOf(ask({ sessionsAWeek: 1, others, sessions: usual })))).toEqual([SAT]);
  });
});

describe('a week under way', () => {
  const THIS = '2027-01-11';
  const day = (offset: number): string => addDays(THIS, offset);

  it('asks for what is left of the target, never on a day trained or gone, nor next to one', () => {
    const sessions = [0, 1].map((offset) => ({ date: day(offset), minutes: at(18) }));
    const local = { date: day(1), minutes: at(20) };
    const days = datesOf(proposalOf(ask({ week: THIS, local, sessionsAWeek: 4, sessions })));
    expect(days).toEqual([day(3), day(5)]);
  });

  it('is empty when the target is met, and when Sunday is over', () => {
    const sessions = [0, 2, 4].map((offset) => ({ date: day(offset), minutes: at(18) }));
    expect(proposalOf(ask({ week: THIS, local: { date: day(5), minutes: at(9) }, sessions }))).toEqual([]);
    expect(proposalOf(ask({ week: THIS, local: { date: day(6), minutes: at(21) } }))).toEqual([]);
  });

  it('late on a Sunday offers what is left of it: this evening, once', () => {
    const local = { date: day(6), minutes: at(20, 59) };
    expect(proposalOf(ask({ week: THIS, local }))).toEqual([{ date: day(6), part: 'evening', type: null }]);
  });

  it('puts today later in the day when their usual time has gone', () => {
    const sessions = everyWeek([THIS], at(7));
    const local = { date: THIS, minutes: at(11) };
    expect(proposalOf(ask({ week: THIS, local, sessionsAWeek: 1, sessions }))).toEqual([{ date: THIS, part: 'midday', type: null }]);
  });

  it('keeps the plans standing as they are and counts them', () => {
    const planned: PlanData[] = [{ date: day(2), part: 'midday', type: 'swim' }];
    const local = { date: day(1), minutes: at(9) };
    const days = proposalOf(ask({ week: THIS, local, sessionsAWeek: 2, planned }));
    expect(days).toEqual([planned[0], { date: day(4), part: 'evening', type: null }]);
    expect(proposalOf(ask({ week: THIS, local, sessionsAWeek: 1, planned }))).toEqual(planned);
  });
});

describe('the nights to keep clear', () => {
  it('puts nothing on the morning after, nor on the evening itself', () => {
    const sessions = [...everyWeek([SAT], at(8)), ...everyWeek([FRI], at(18))];
    const days = proposalOf(ask({ sessionsAWeek: 7, sessions, nights: [FRI] }));
    expect(days.find((day) => day.date === SAT)?.part).toBe('midday');
    expect(days.find((day) => day.date === FRI)?.part).toBe('midday');
  });

  it('reads the Sunday night before as the night before Monday', () => {
    const sessions = everyWeek([MON], at(7));
    expect(proposalOf(ask({ sessionsAWeek: 1, sessions, nights: [SUNDAY_BEFORE] }))).toEqual([{ date: MON, part: 'midday', type: null }]);
  });

  it('holds for every target and every set of nights, and still finds the sessions asked for', () => {
    const week = datesFrom(WEEK, SUN);
    const sessions = everyWeek(week, at(7));
    for (let mask = 0; mask < 2 ** week.length; mask += 1) {
      const nights = week.filter((_, index) => (mask >> index) % 2 === 1);
      for (const sessionsAWeek of [1, 3, 5]) {
        const days = proposalOf(ask({ sessionsAWeek, sessions, nights }));
        expect(days).toHaveLength(sessionsAWeek);
        expect(days.filter((day) => day.part === 'morning' && nights.includes(addDays(day.date, -1)))).toEqual([]);
        expect(days.filter((day) => day.part === 'evening' && nights.includes(day.date))).toEqual([]);
      }
    }
  });
});

describe('the part of the day', () => {
  it('is the one a session starts in', () => {
    expect([0, at(10, 59), at(11), at(15, 59), at(16), at(23, 59)].map(partOf)).toEqual(['morning', 'morning', 'midday', 'midday', 'evening', 'evening']);
    expect(partsOf(proposalOf(ask({ sessions: everyWeek([WED], at(6)), sessionsAWeek: 2 })))).toEqual(['morning', 'morning']);
  });
});
