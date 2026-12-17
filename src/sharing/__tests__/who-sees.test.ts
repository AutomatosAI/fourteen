// Who sees each figure about the person (US-117): every row of the contract's table (docs/api.md,
// What the group sees, "Who sees each figure about the caller"), walked against every setting of
// the two switches that decide it, and the label while the switches are not read yet.

import { readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

import type { Seen } from '../../today/WhoSees';
import type { Sharing } from '../schemas';
import { FIGURES, whoSees, type Figure } from '../who-sees';

type Switches = Pick<Sharing, 'checkIns' | 'dryDays'>;
const sharing = (checkIns: boolean, dryDays: boolean): Sharing => ({
  checkIns,
  dryDays,
  tellOnCheckIn: true,
});
const SETTINGS: readonly Switches[] = [
  { checkIns: true, dryDays: true },
  { checkIns: true, dryDays: false },
  { checkIns: false, dryDays: true },
  { checkIns: false, dryDays: false },
];

const always = (seen: Seen) => () => seen;
const whileCheckIns = (s: Switches) => (s.checkIns ? 'group' : 'you');
const whileDryDays = (s: Switches) => (s.dryDays ? 'group' : 'you');
const whileBoth = (s: Switches) => (s.checkIns && s.dryDays ? 'group' : 'you');

/** The table, row by row, as docs/api.md has it: each figure and who sees it. */
const TABLE: readonly Readonly<{
  row: string;
  figures: readonly Figure[];
  seen: (s: Switches) => string;
  /** Who can see it at most, when that is not decided by the two switches alone. */
  most?: 'group';
}>[] = [
  {
    row: 'GET /v1/today dry.today, dry.yesterday, dry.streak, week.days[].dry: Only you',
    figures: ['today.dry.answers', 'today.dry.streak', 'today.week.days.dry'],
    seen: always('you'),
  },
  {
    row: 'GET /v1/today dry.seasonDays: the group while dryDays is on',
    figures: ['today.dry.seasonDays'],
    seen: whileDryDays,
  },
  {
    row: 'GET /v1/today week.score, week.outOf: the group while both are on',
    figures: ['today.week.score', 'today.week.outOf'],
    seen: whileBoth,
  },
  {
    row: 'GET /v1/today week.sessions.done, week.days[].session: the group while checkIns is on',
    figures: ['today.week.sessions.done', 'today.week.days.session'],
    seen: whileCheckIns,
  },
  {
    row: 'GET /v1/today week.sessions.target: Only you',
    figures: ['today.week.sessions.target'],
    seen: always('you'),
  },
  {
    row: 'GET /v1/today week.sessions.met: the group while both are on',
    figures: ['today.week.sessions.met'],
    seen: whileBoth,
  },
  {
    row: 'GET /v1/today your entry in group.trainedToday: the group while checkIns is on',
    figures: ['today.group.trainedToday.you'],
    seen: whileCheckIns,
  },
  {
    row: 'GET /v1/today group.* totals, forfeit: everyone',
    figures: ['today.group.totals', 'today.group.forfeit'],
    seen: always('group'),
  },
  { row: 'GET /v1/today pint: Only you', figures: ['today.pint'], seen: always('you') },
  {
    row: 'GET /v1/today challenge.you, challengesDone: Only you',
    figures: ['today.challenge.you', 'today.challengesDone'],
    seen: always('you'),
  },
  {
    row: 'GET /v1/today your entry in plans: the group while checkIns is on',
    figures: ['today.plans.you'],
    seen: whileCheckIns,
  },
  {
    row: 'GET /v1/book mine: Only you, until an item is shared',
    figures: ['book.mine'],
    seen: always('you'),
  },
  {
    row: 'GET /v1/me/days session: the group while checkIns is on',
    figures: ['days.session'],
    seen: whileCheckIns,
  },
  { row: 'GET /v1/me/days dry: Only you', figures: ['days.dry'], seen: always('you') },
  {
    row: 'GET /v1/me targets.sessionsAWeek: Only you',
    figures: ['me.targets.sessionsAWeek'],
    seen: always('you'),
  },
  {
    row: 'GET /v1/me targets.dry: the group while dryDays is on',
    figures: ['me.targets.dry'],
    seen: whileDryDays,
  },
  { row: 'GET /v1/boards everything: the group', figures: ['boards'], seen: always('group') },
  {
    row: 'GET /v1/boards weight: the group while the person shares a percent (checked below)',
    figures: ['boards.weight'],
    seen: always('you'),
    most: 'group',
  },
  {
    row: 'GET /v1/week-plan days, your row in together: the group while checkIns is on',
    figures: ['weekPlan.days'],
    seen: whileCheckIns,
  },
  {
    row: 'POST /v1/week-plan/proposal days: Only you',
    figures: ['weekPlan.proposal'],
    seen: always('you'),
  },
  {
    row: 'GET /v1/leagues/current the teams’ figures: every group in the league',
    figures: ['league.teams'],
    seen: always('league'),
  },
  {
    row: 'GET /v1/groups/current goal.total, goal.adding: the group, in the total',
    figures: ['group.goal'],
    seen: always('total'),
  },
];

describe('who sees each figure about the person', () => {
  it.each(TABLE)('$row', ({ figures, seen }) => {
    for (const figure of figures) {
      for (const switches of SETTINGS) {
        expect(whoSees(figure, sharing(switches.checkIns, switches.dryDays))).toBe(seen(switches));
      }
    }
  });

  it('has a case for every figure, and every figure is in the table', () => {
    const inTable = TABLE.flatMap((row) => row.figures);
    expect([...inTable].sort()).toEqual([...FIGURES].sort());
    expect(new Set(inTable).size).toBe(inTable.length);
  });

  it('never claims a figure is private before the switches are read', () => {
    for (const figure of FIGURES) {
      const fixed = TABLE.find((row) => row.figures.includes(figure));
      const yours = fixed?.seen({ checkIns: false, dryDays: false }) === 'you';
      const ever = fixed?.most ?? fixed?.seen({ checkIns: true, dryDays: true });
      // what is never one person's own figure is named for what it is, switches read or not
      const named = ever === 'league' || ever === 'total' ? ever : 'group';
      expect(whoSees(figure, undefined)).toBe(yours && ever === 'you' ? 'you' : named);
    }
  });

  it('is the table docs/api.md holds: every route it names is here', () => {
    const api = readFileSync(path.resolve(__dirname, '../../../docs/api.md'), 'utf8');
    const table = api.slice(api.indexOf('**Who sees each figure about the caller.**'));
    const rows = table.split('\n').filter((line) => line.startsWith('| `GET'));
    // PRD-004's week added two: the week plan, and today's told big night
    expect(rows.length).toBe(24);
    expect(rows.some((line) => line.includes('/v1/week-plan'))).toBe(true);
    expect(rows.some((line) => line.includes('`bigNight`'))).toBe(true);
    expect(rows.some((line) => line.includes('`weight`'))).toBe(true);
    expect(rows.some((line) => line.includes('`steps`, `distance`'))).toBe(true);
    expect(rows.some((line) => line.includes('`history`'))).toBe(true);
    expect(rows.some((line) => line.includes('/v1/leagues/current'))).toBe(true);
    expect(rows.some((line) => line.includes('`goal.total`, `goal.adding`'))).toBe(true);
    for (const route of ['/v1/today', '/v1/me/days', '/v1/me`', '/v1/boards', '/v1/book']) {
      expect(rows.some((line) => line.includes(route))).toBe(true);
    }
  });
});

describe('while the person shares a percent or has stepped back (US-302, US-303)', () => {
  it('labels the weight board the group’s only while a percent is shared and they have not stepped back', () => {
    const on = { ...sharing(true, true), weight: { counts: -1.6 } };
    expect(whoSees('boards.weight', on)).toBe('group');
    expect(whoSees('boards.weight', { ...on, weight: null })).toBe('you');
    expect(whoSees('boards.weight', { ...on, steppedBack: true })).toBe('you');
    expect(whoSees('boards.weight', undefined)).toBe('group');
  });

  it('labels every figure as with both switches off while stepped back, whatever the switches', () => {
    for (const figure of FIGURES.filter((each) => each !== 'boards.weight')) {
      const fixed = TABLE.find((row) => row.figures.includes(figure));
      for (const switches of SETTINGS) {
        const back = { ...sharing(switches.checkIns, switches.dryDays), steppedBack: true };
        expect(whoSees(figure, back)).toBe(fixed?.seen({ checkIns: false, dryDays: false }));
      }
    }
  });
});
