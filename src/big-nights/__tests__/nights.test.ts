// Big nights on the phone, pure (nights.ts, on-the-day.ts, words.ts; PRD-004 US-403): one a date,
// bound to whose they are; which evenings a suggested week keeps clear; what Today's answer changes;
// the day and the morning after, the same for a told night and a private one; and leaving a group.

import { describe, expect, it } from 'vitest';

import { TodaySchema } from '../../today/schemas';
import { today as todayOf, todayBody } from '../../today/__tests__/fixtures';
import {
  afterToday,
  avoidFor,
  datesAhead,
  nightsOf,
  NightsSchema,
  withNight,
  withoutGroup,
  type BigNight,
} from '../nights';
import { onTheDay } from '../on-the-day';
import { BIG_NIGHT_COPY } from '../strings';
import { nightPill, startNight, toldWords } from '../words';

const TODAY = '2027-01-17';
const MONDAY = '2027-01-18';
const night = (date: string, over: Partial<BigNight> = {}): BigNight => ({
  date,
  kind: 'night_out',
  told: 'you',
  groupId: null,
  at: 1_000,
  ...over,
});
const told = (date: string, over: Partial<BigNight> = {}) =>
  night(date, { told: 'group', groupId: 'g-1', ...over });
const at = (hour: number) => new Date(2027, 0, 17, hour, 30).getTime();

describe('the nights kept', () => {
  it('are one a date, soonest first, the ones long gone dropped', () => {
    const kept = withNight(
      [night('2027-01-14'), night('2027-01-16'), night('2027-01-23')],
      night(TODAY),
      TODAY,
    );
    expect(kept.map((each) => each.date)).toEqual(['2027-01-16', TODAY, '2027-01-23']);
    const changed = withNight(kept, night(TODAY, { kind: 'match' }), TODAY);
    expect(changed).toHaveLength(3);
    expect(changed[1]?.kind).toBe('match');
  });

  it('are nobody else’s who signs in on this phone', () => {
    const kept = { owner: 'person-1', nights: [night(TODAY)] };
    expect(nightsOf(kept, 'person-1')).toHaveLength(1);
    expect(nightsOf(kept, 'person-2')).toEqual([]);
    expect(nightsOf(kept, null)).toEqual([]);
    expect(nightsOf(null, 'person-1')).toEqual([]);
  });

  it('are read with zod: a broken entry reads as none', () => {
    expect(NightsSchema.safeParse({ owner: 'p', nights: [{ date: 'soon' }] }).success).toBe(false);
    expect(NightsSchema.parse(null)).toBeNull();
  });

  it('told to a group go with that group; the private ones and the others’ stay', () => {
    const kept = [night('2027-01-18'), told('2027-01-19'), told('2027-01-20', { groupId: 'g-2' })];
    expect(withoutGroup(kept, 'g-1').map((each) => each.date)).toEqual([
      '2027-01-18',
      '2027-01-20',
    ]);
  });

  it('can be marked from today to 13 days ahead', () => {
    const dates = datesAhead(TODAY);
    expect(dates).toHaveLength(14);
    expect([dates[0], dates[13]]).toEqual([TODAY, '2027-01-30']);
  });
});

describe('the evenings a suggested week keeps clear', () => {
  it('are the private nights of the week and the Sunday before it, as dates alone', () => {
    const nights = [
      night('2027-01-16'),
      night('2027-01-17'),
      night('2027-01-22'),
      night('2027-01-24'),
      night('2027-01-25'),
    ];
    expect(avoidFor(MONDAY, nights)).toEqual(['2027-01-17', '2027-01-22', '2027-01-24']);
  });

  it('leaves the told ones to the server, which has them', () => {
    expect(avoidFor(MONDAY, [told('2027-01-22')])).toEqual([]);
  });
});

describe('what Today’s answer changes', () => {
  const answer = (kind: 'wedding' | 'night_out' | null) => ({
    date: TODAY,
    bigNight: kind === null ? null : { kind },
  });

  it('writes down a night told on another phone, so the morning after can ask', () => {
    expect(afterToday([], answer('wedding'), 5_000)).toEqual([
      { date: TODAY, kind: 'wedding', told: 'group', groupId: null, at: 5_000 },
    ]);
  });

  it('drops a told night taken back elsewhere, and never a private one', () => {
    expect(afterToday([told(TODAY)], answer(null), 5_000)).toEqual([]);
    const mine = [night(TODAY)];
    expect(afterToday(mine, answer(null), 5_000)).toBe(mine);
  });

  it('lets no answer older than the change undo it', () => {
    const just = [told(TODAY, { at: 9_000 })];
    expect(afterToday(just, answer(null), 5_000)).toBe(just);
    const kept = [night(TODAY, { at: 9_000 })];
    expect(afterToday(kept, answer('wedding'), 5_000)).toBe(kept);
  });

  it('changes nothing when it says the same', () => {
    const same = [told(TODAY)];
    expect(afterToday(same, answer('night_out'), 5_000)).toBe(same);
  });

  it('reads Today’s night, none from an older server, and a new kind as something else', () => {
    const { bigNight: _, ...older } = todayBody();
    expect(TodaySchema.parse(older).bigNight).toBeNull();
    const read = (bigNight: unknown) => TodaySchema.parse({ ...todayBody(), bigNight }).bigNight;
    expect(read({ kind: 'wedding' })).toEqual({ kind: 'wedding' });
    expect(read({ kind: 'rave' })).toEqual({ kind: 'other' });
  });
});

describe('the day, and the morning after', () => {
  const shown = (nights: readonly BigNight[], hour: number, over = {}, sameDay = true) =>
    onTheDay({ nights, today: todayOf(over), nowMs: at(hour), sameDay });

  it('is the same for a night told to the group and one kept to yourself', () => {
    expect(shown([night(TODAY)], 12).tonight?.kind).toBe('night_out');
    expect(shown([], 12, { bigNight: { kind: 'night_out' } }).tonight?.kind).toBe('night_out');
    expect(shown([night('2027-01-16')], 9).asking?.date).toBe('2027-01-16');
    expect(shown([told('2027-01-16')], 9).asking?.date).toBe('2027-01-16');
  });

  it('runs into the small hours: nothing is asked before the morning', () => {
    const last = [night('2027-01-16')];
    expect(shown(last, 2)).toEqual({ tonight: last[0], asking: null });
    expect(shown(last, 5)).toEqual({ tonight: null, asking: last[0] });
  });

  it('can be both: last night asked about, tonight ahead', () => {
    const both = shown([night('2027-01-16'), night(TODAY)], 12);
    expect([both.asking?.date, both.tonight?.date]).toEqual(['2027-01-16', TODAY]);
  });

  it('is nothing two days on, on an older read, or for a person not doing dry days', () => {
    const none = { tonight: null, asking: null };
    expect(shown([night('2027-01-15')], 12)).toEqual(none);
    expect(shown([night(TODAY)], 12, {}, false)).toEqual(none);
    expect(shown([night(TODAY)], 12, { dry: { doing: false } })).toEqual(none);
  });
});

describe('the words', () => {
  it('on the day are the PRD’s own', () => {
    expect(`${BIG_NIGHT_COPY.tonightTitle} ${BIG_NIGHT_COPY.tonightBody}`).toBe(
      'Big night tonight. Have a plan for what you’ll order instead.',
    );
    expect(BIG_NIGHT_COPY.askChef).toBe('Ask Chef for a good alcohol-free drink');
  });

  it('say who knows: only you, the group by its name, or a group told elsewhere', () => {
    const groups = [{ id: 'g-1', name: 'Sunday League' }];
    expect(toldWords(night(TODAY), groups, true)).toBe('Only you. It stays on this phone.');
    expect(toldWords(told(TODAY), groups, true)).toBe('You told Sunday League.');
    expect(toldWords(told(TODAY, { groupId: null }), groups, true)).toBe('You told your group.');
  });

  it('never say “Only you” before the server has said which nights were told', () => {
    expect(toldWords(night(TODAY), [], false)).toBe('Marked on this phone.');
  });

  it('name a night to pick, and start from the week’s Saturday while it is ahead', () => {
    expect(nightPill(TODAY, TODAY)).toBe('Tonight');
    expect(nightPill('2027-01-18', TODAY)).toBe('Tomorrow');
    expect(nightPill('2027-01-23', TODAY)).toBe('Sat 23 Jan');
    expect(startNight(MONDAY, TODAY)).toBe('2027-01-23');
    expect(startNight('2027-01-11', TODAY)).toBe(TODAY);
  });
});
