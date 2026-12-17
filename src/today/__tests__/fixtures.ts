// Today and the boards as the server answers them (docs/api.md GET /v1/today, GET /v1/boards), for
// the tests. Sunday 17 January 2027, week 3, the group of five the frames draw (C-08, C-12).

import { TodaySchema, type Today } from '../schemas';

type Overrides = Readonly<{
  dry?: Partial<Today['dry']>;
  season?: Partial<Today['season']>;
  week?: Today['week'];
  group?: Partial<Today['group']>;
  date?: string;
  checkInDays?: readonly string[];
  checkInPhoto?: Today['checkInPhoto'];
  pint?: Today['pint'];
  bigNight?: Today['bigNight'];
}>;

const trained = (memberId: string, displayName: string, done: boolean, you = false) => ({
  memberId,
  displayName,
  you,
  trained: done,
});

export function todayBody(overrides: Overrides = {}) {
  return {
    date: overrides.date ?? '2027-01-17',
    season: { state: 'running', startsOn: '2027-01-01', endsOn: '2027-01-31', ...overrides.season },
    checkInDays: overrides.checkInDays ?? ['2027-01-17'],
    checkInPhoto: overrides.checkInPhoto ?? null,
    dry: {
      doing: true,
      today: { date: '2027-01-17', answer: null, answeredAt: null },
      yesterday: {
        date: '2027-01-16',
        answer: 'dry',
        answeredAt: '2027-01-16T21:34:00.000Z',
        open: false,
      },
      streak: { days: 2, state: 'running' },
      seasonDays: 12,
      ...overrides.dry,
    },
    week:
      overrides.week === undefined
        ? {
            number: 3,
            startsOn: '2027-01-11',
            endsOn: '2027-01-17',
            score: 10,
            outOf: 14,
            sessions: { done: 3, target: 3, met: true },
            days: [
              { date: '2027-01-11', dry: 'dry', session: true },
              { date: '2027-01-12', dry: 'dry', session: false },
              { date: '2027-01-13', dry: 'dry', session: true },
              { date: '2027-01-14', dry: 'drink', session: false },
              { date: '2027-01-15', dry: 'dry', session: false },
              { date: '2027-01-16', dry: 'dry', session: true },
              { date: '2027-01-17', dry: 'open', session: false },
            ],
          }
        : overrides.week,
    group: {
      people: 5,
      sessions: { done: 41, target: 65 },
      dryDays: { done: 77, target: 155 },
      forfeit: 'Last place cooks dinner on 1 February.',
      trainedToday: [
        trained('m-2', 'Bob', true),
        trained('m-3', 'Sean', true),
        trained('m-1', 'Tom', false, true),
        trained('m-4', 'Declan', false),
        trained('m-5', 'Mick', true),
      ],
      ...overrides.group,
    },
    pint: overrides.pint ?? { followUp: null },
    bigNight: overrides.bigNight ?? null,
  };
}

export function today(overrides: Overrides = {}): Today {
  return TodaySchema.parse(todayBody(overrides));
}
