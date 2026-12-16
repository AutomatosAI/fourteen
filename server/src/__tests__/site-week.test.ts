// The website counts a week as the server does. Its try-it week (site/js/score.js) is held to the
// scoring rules (scoring/person.ts) for every week a person can have, and the made-up group's
// season (site/js/season-data.js) to its own sums and to what the page says of it.

import { readFileSync } from 'node:fs';

import { describe, expect, it } from 'vitest';
import { z } from 'zod';

import { GROUP_MAX_PEOPLE } from '../groups/season.js';
import { SITE_DIR } from '../routes/site.js';
import { DEFAULT_TARGETS, weekScoreOf, type CheckIn, type DryAnswer, type PersonRecord } from '../scoring/person.js';
import { ROUND_UP_MINUTES } from '../scoring/week-table.js';

const load = (name: string): Promise<unknown> => import(new URL(`../../site/js/${name}`, import.meta.url).href);
const anyFunction = <T>() => z.custom<T>((value) => typeof value === 'function');

type Points = Readonly<{ dry: number; trained: number; target: number; total: number }>;
const score = z
  .object({ scoreOf: anyFunction<(week: { dry: boolean[]; trained: boolean[] }) => Points>(), TARGET_SESSIONS: z.number() })
  .parse(await load('score.js'));
const season = z
  .object({
    PEOPLE: z.array(z.object({ name: z.string(), weeks: z.array(z.number()), totals: z.array(z.number()) })),
    WEEK_SIX: z.record(z.string(), z.array(z.number())),
    LAST: z.number(),
    winnersOf: anyFunction<(week: number) => string[]>(),
  })
  .parse(await load('season-data.js'));
const page = readFileSync(`${SITE_DIR}index.html`, 'utf8');

const DATES = ['2030-04-01', '2030-04-02', '2030-04-03', '2030-04-04', '2030-04-05', '2030-04-06', '2030-04-07'];
const MONDAY = '2030-04-01';
const AT = new Date('2030-04-01T08:00:00Z');
const firstDays = (count: number): boolean[] => DATES.map((_, day) => day < count);

function serverScore(dry: number, trained: number): number | undefined {
  const person: PersonRecord = {
    memberId: 'm',
    displayName: 'Tom',
    joinedAt: AT,
    targets: [],
    dry: new Map(DATES.slice(0, dry).map((date): [string, DryAnswer] => [date, { answer: 'dry', answeredAt: AT }])),
    checkIns: new Map(
      DATES.slice(0, trained).map((date): [string, CheckIn] => [date, { date, startedAt: AT, minutes: 30, type: 'run', source: 'manual' }]),
    ),
  };
  const week = { monday: MONDAY, startsOn: MONDAY, endsOn: '2030-04-07' } as Parameters<typeof weekScoreOf>[1];
  return weekScoreOf(person, week, DATES)?.score;
}

describe('the try-it week', () => {
  it('scores every mix of dry days and days trained as the server does', () => {
    expect(score.TARGET_SESSIONS).toBe(DEFAULT_TARGETS.sessionsAWeek);
    for (let dry = 0; dry <= 7; dry += 1) {
      for (let trained = 0; trained <= 7; trained += 1) {
        const site = score.scoreOf({ dry: firstDays(dry), trained: firstDays(trained) }).total;
        expect([dry, trained, site]).toEqual([dry, trained, serverScore(dry, trained)]);
      }
    }
  });
});

describe('what the page says of the rules', () => {
  it('names the hour of the round-up and the most people in a group as the server has them', () => {
    expect(ROUND_UP_MINUTES).toBe(19 * 60);
    expect(page).toContain('Sunday, 7pm.');
    expect(page).toContain(`up to ${GROUP_MAX_PEOPLE} people`);
  });
});

describe("the made-up group's season", () => {
  it('week 6 is the sum of its parts, as the table shows it', () => {
    for (const { name, weeks } of season.PEOPLE) {
      const [dry = 0, trained = 0, target = 0] = season.WEEK_SIX[name] ?? [];
      const counted = score.scoreOf({ dry: firstDays(dry), trained: firstDays(trained) });
      expect([name, counted.target, counted.total]).toEqual([name, target, weeks[season.LAST]]);
    }
  });

  it('is what the page says: Maya took the week, Tom leads by a point, Leo is last on 44', () => {
    const ranked = [...season.PEOPLE].sort((a, b) => (b.totals[season.LAST] ?? 0) - (a.totals[season.LAST] ?? 0));
    const totals = ranked.map(({ totals: run }) => run[season.LAST] ?? 0);
    expect(season.winnersOf(season.LAST)).toEqual(['Maya']);
    expect([ranked[0]?.name, (totals[0] ?? 0) - (totals[1] ?? 0)]).toEqual(['Tom', 1]);
    expect([ranked.at(-1)?.name, totals.at(-1)]).toEqual(['Leo', 44]);
    expect(page).toContain('Maya took the week. Tom leads the season by a point.');
    expect(page).toContain('Fifth of five, on 44');
  });
});
