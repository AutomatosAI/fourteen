// Today's every-day parts (PRD-002 US-206, US-207): the challenge, the challenges done and the
// plans read as nothing when absent or broken, so an older server never breaks Today; the
// challenge's words; which day "Training …?" asks about; who is in and "Me too"; a plan in words.

import { describe, expect, it } from 'vitest';

import { doneByWords, progressWords } from '../../challenge/words';
import { checkedInToday, offersMeToo, planDay, plansOf } from '../../plans/ask';
import { everyDayCardsOf } from '../every-day-cards';
import { planLine, planWords } from '../../plans/words';
import { TodaySchema, type Challenge, type Plans } from '../schemas';
import { today, todayBody } from './fixtures';

const ANA = { memberId: 'm-ana', displayName: 'Ana', you: false };
const TOM = { memberId: 'm-tom', displayName: 'Tom', you: false };
const ME = { memberId: 'm-me', displayName: 'Sam', you: true };

const CHALLENGE = {
  kind: 'early_bird',
  endsOn: '2027-01-17',
  you: { done: 1, target: 2, met: false },
  doneBy: [ANA, ME, TOM],
  group: null,
  canSwap: false,
};

describe('Today’s every-day fields', () => {
  it('reads none of them from a server that sends none', () => {
    const read = today();
    expect(read.challenge).toBeNull();
    expect(read.challengesDone).toBeNull();
    expect(read.plans).toEqual({ today: [], tomorrow: [] });
  });

  it('reads them, dropping a broken plan and an unknown challenge rather than Today', () => {
    const read = TodaySchema.parse({
      ...todayBody(),
      challenge: CHALLENGE,
      challengesDone: 3,
      plans: {
        today: [{ member: ANA, part: 'evening', type: 'run' }, { member: ANA }],
        tomorrow: [],
      },
      extra: true,
    });
    expect(read.challenge?.kind).toBe('early_bird');
    expect(read.challengesDone).toBe(3);
    expect(read.plans.today).toEqual([{ member: ANA, part: 'evening', type: 'run' }]);
    const odd = TodaySchema.parse({
      ...todayBody(),
      challenge: { ...CHALLENGE, kind: 'moon_walk' },
      challengesDone: -1,
      plans: 'broken',
    });
    expect(odd.challenge).toBeNull();
    expect(odd.challengesDone).toBeNull();
    expect(odd.plans.tomorrow).toEqual([]);
  });

  it('reads a plan’s unknown type as "not saying"', () => {
    const read = TodaySchema.parse({
      ...todayBody(),
      plans: { today: [], tomorrow: [{ member: TOM, part: 'morning', type: 'curling' }] },
    });
    expect(read.plans.tomorrow[0]?.type).toBeNull();
  });
});

describe('the challenge’s words', () => {
  const challenge = TodaySchema.parse({ ...todayBody(), challenge: CHALLENGE }).challenge!;

  it('says who has done it, the person as "you", and their progress', () => {
    expect(doneByWords(challenge)).toBe('Done by Ana, Tom and you');
    expect(doneByWords({ ...challenge, doneBy: [] })).toBeNull();
    expect(progressWords(challenge)).toBe('You: 1 of 2');
    expect(progressWords({ ...challenge, you: { done: 2, target: 2, met: true } })).toBe(
      'You’ve done it.',
    );
  });

  it('says the group’s progress for a group challenge', () => {
    const group: Challenge = {
      ...challenge,
      kind: 'everyone_trains',
      you: null,
      group: { done: 3, target: 5, met: false },
    };
    expect(progressWords(group)).toBe('The group: 3 of 5');
    expect(progressWords({ ...group, group: null })).toBeNull();
  });
});

describe('who’s training', () => {
  const morning = new Date(2027, 0, 17, 9, 0).getTime();
  const afternoon = new Date(2027, 0, 17, 12, 0).getTime();

  it('asks about today in the morning until checked in, and about tomorrow from noon', () => {
    expect(planDay('2027-01-17', morning, false)).toEqual({ day: 'today', date: '2027-01-17' });
    expect(planDay('2027-01-17', morning, true)).toBeNull();
    expect(planDay('2027-01-17', afternoon, false)).toEqual({
      day: 'tomorrow',
      date: '2027-01-18',
    });
    expect(planDay('2027-01-17', afternoon, true)).toEqual({ day: 'tomorrow', date: '2027-01-18' });
  });

  it('knows a session today from the week, and none before the season', () => {
    expect(checkedInToday(today())).toBe(false);
    const week = today().week!;
    const trained = { ...week, days: week.days.map((day) => ({ ...day, session: true })) };
    expect(checkedInToday(today({ week: trained }))).toBe(true);
    expect(checkedInToday(today({ week: null }))).toBe(false);
  });

  it('splits the person’s own plan from the group’s, and offers "Me too" unless the same', () => {
    const plans: Plans = {
      today: [],
      tomorrow: [
        { member: ANA, part: 'evening', type: 'run' },
        { member: ME, part: 'morning', type: null },
      ],
    };
    const { mine, others } = plansOf(plans, 'tomorrow');
    expect(mine?.member.you).toBe(true);
    expect(others.map((plan) => plan.member.displayName)).toEqual(['Ana']);
    expect(offersMeToo(mine, others[0]!)).toBe(true);
    expect(offersMeToo({ ...mine!, part: 'evening', type: 'run' }, others[0]!)).toBe(false);
    expect(offersMeToo(null, others[0]!)).toBe(true);
  });

  it('says a plan against today’s date', () => {
    expect(planWords('2027-01-18', 'morning', 'run', '2027-01-17')).toBe('a run tomorrow morning');
    expect(planWords('2027-01-17', 'evening', null, '2027-01-17')).toBe('this evening');
    expect(planWords('2027-01-18', 'midday', null, '2027-01-17')).toBe('tomorrow at midday');
    const plan = { date: '2027-01-18', part: 'evening', type: 'strength' } as const;
    expect(planLine('Bob', plan, '2027-01-17')).toBe(
      'Bob is in for a gym session tomorrow evening.',
    );
    expect(planLine('Bob', { ...plan, type: null }, '2027-01-17')).toBe(
      'Bob is training tomorrow evening.',
    );
    expect(planLine('Bob', plan, '2027-01-18')).toBe('Bob is in for a gym session this evening.');
  });
});

describe('the dated cards on a Today read on an earlier day (review: the dry card’s guard)', () => {
  const challenge = TodaySchema.parse({ ...todayBody(), challenge: CHALLENGE }).challenge!;
  const read = { ...today(), challenge };
  const morning = new Date(2027, 0, 17, 9, 0).getTime();
  const lastNight = new Date(2027, 0, 16, 22, 0).getTime();

  it('draws the challenge and "Training today?" on a read from today', () => {
    const shown = everyDayCardsOf({ today: read, nowMs: morning, readAtMs: morning - 60_000 });
    expect(shown.challenge?.kind).toBe('early_bird');
    expect(shown.day).toEqual({ day: 'today', date: '2027-01-17' });
  });

  it('draws neither while the read is from yesterday', () => {
    const shown = everyDayCardsOf({ today: read, nowMs: morning, readAtMs: lastNight });
    expect(shown.challenge).toBeNull();
    expect(shown.day).toBeNull();
    expect(shown.somethingToDo).toBe(false);
  });

  it('keeps "Something to do" outside a season, which names no day', () => {
    const before = today({ season: { state: 'before' } });
    const shown = everyDayCardsOf({ today: before, nowMs: morning, readAtMs: lastNight });
    expect(shown.somethingToDo).toBe(true);
  });
});
