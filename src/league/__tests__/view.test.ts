// The league as the League view draws it: where it stands, the rows in the server's order with the
// group's own said in words, "No score yet" and never why, the crown beside who took it, ties,
// names cut nowhere in what is read out, and a team taken out before the league is read again.

import { describe, expect, it } from 'vitest';

import type { League } from '../schemas';
import { LEAGUE_COPY } from '../strings';
import {
  barMost,
  chartPicked,
  chartSummary,
  crownsAt,
  scoreText,
  stateLine,
  tableRows,
  weekNumber,
  weekScores,
  weekToShow,
  weeksOf,
  weekTitle,
  winnerLine,
  withoutTeam,
} from '../view';
import { FIRST_WEEK, LEAGUE, OURS, SECOND_WEEK, THEIRS } from './fixtures';

const BEFORE: League = {
  ...LEAGUE,
  state: 'before',
  crowns: [],
  teams: [
    { ...OURS, total: 0, crowns: 0, weeks: [] },
    { ...THEIRS, total: 0, rank: 1, weeks: [] },
  ],
};
const ENDED: League = { ...LEAGUE, state: 'ended', code: null };

describe('where the league stands', () => {
  it('before, running and ended, each in words', () => {
    expect(stateLine(BEFORE)).toMatch(/^Starts on .*4 January/);
    expect(stateLine(LEAGUE)).toBe('Week 2 of 4');
    expect(stateLine(ENDED)).toBe('Finished · 4 weeks');
  });

  it('says who won only once it has ended, a tie sharing it, and nobody when nobody scored', () => {
    expect(winnerLine(LEAGUE)).toBeNull();
    expect(winnerLine(ENDED)).toBe('Lisbon Runners won it, on 19.8.');
    const tie = { ...ENDED, teams: [OURS, { ...THEIRS, total: 19.8, rank: 1 }] };
    expect(winnerLine(tie)).toBe('Lisbon Runners and The Other Floor shared it, on 19.8 each.');
    const none = { ...ENDED, teams: [{ ...OURS, total: 0 }] };
    expect(winnerLine(none)).toBeNull();
  });

  it('names a week by its Monday and its number', () => {
    expect(weekNumber(LEAGUE, SECOND_WEEK)).toBe(2);
    expect(weekTitle(LEAGUE, SECOND_WEEK)).toBe('Week 2 · from 11 January');
    expect(weeksOf(LEAGUE)).toEqual([FIRST_WEEK, SECOND_WEEK]);
  });
});

describe('the table', () => {
  it('keeps the server’s order and ranks, and says which is your group in words', () => {
    const [ours, theirs] = tableRows(LEAGUE);
    expect(ours?.label).toBe('Rank 1, Lisbon Runners, your group, 1 crown, 19.8 in total');
    expect(theirs?.label).toBe('Rank 2, The Other Floor, 8 in total');
    expect([ours?.you, theirs?.you]).toEqual([true, false]);
  });

  it('has no rank and no figure before the first week', () => {
    const rows = tableRows(BEFORE);
    expect(rows.map((row) => row.rank)).toEqual([null, null]);
    expect(rows.map((row) => row.label)).toEqual(['Lisbon Runners, your group', 'The Other Floor']);
  });

  it('fills the leader’s bar, and never divides by nothing', () => {
    expect(barMost(LEAGUE)).toBe(19.8);
    expect(barMost(BEFORE)).toBe(1);
  });

  it('shows a score to one decimal, and only when it has one', () => {
    expect(scoreText(8)).toBe('8');
    expect(scoreText(10.5)).toBe('10.5');
    expect(scoreText(19.800000000000001)).toBe('19.8');
  });
});

describe('a week', () => {
  it('says "No score yet" for a null score, and never why, who or how many', () => {
    const [, theirs] = weekScores(LEAGUE, SECOND_WEEK);
    expect(theirs?.shown).toBe(LEAGUE_COPY.noScore);
    expect(theirs?.label).toBe('The Other Floor, No score yet');
    expect(LEAGUE_COPY.noScore).not.toMatch(/count|people|fewer|member|\d/i);
  });

  it('says who took the crown, by the team’s own id', () => {
    const [ours, theirs] = weekScores(LEAGUE, FIRST_WEEK);
    expect(ours?.label).toBe('Lisbon Runners, 10.5, took the crown');
    expect(theirs?.crown).toBe(false);
    expect(crownsAt(LEAGUE)).toEqual([{ index: 0, keys: ['t-ours'] }]);
  });

  it('opens on the latest week with a score, and on the latest one while none has', () => {
    const third = { week: '2027-01-18', score: null };
    const begun = LEAGUE.teams.map((team) => ({ ...team, weeks: [...team.weeks, third] }));
    expect(weekToShow({ ...LEAGUE, teams: begun })).toBe(SECOND_WEEK);
    expect(
      weekToShow({ ...LEAGUE, teams: LEAGUE.teams.map((team) => ({ ...team, weeks: [third] })) }),
    ).toBe('2027-01-18');
  });

  it('reads the chart out whole, and one week of it', () => {
    expect(chartSummary(LEAGUE)).toBe(
      'Week by week, out of 14: 2 weeks. Lisbon Runners: 10.5, 9.3. The Other Floor: 8, No score yet',
    );
    expect(chartPicked(LEAGUE, SECOND_WEEK)).toBe(
      'Week 2: Lisbon Runners 9.3, The Other Floor No score yet',
    );
  });
});

describe('a team taken out, until the league is read again', () => {
  it('goes from the table and the crowns, and the old code with it', () => {
    const left = withoutTeam(
      { ...LEAGUE, crowns: [{ week: FIRST_WEEK, teams: ['t-ours', 't-theirs'] }] },
      't-theirs',
    );
    expect(left.teams).toEqual([OURS]);
    expect(left.crowns).toEqual([{ week: FIRST_WEEK, teams: ['t-ours'] }]);
    expect(left.code).toBeNull();
    expect(LEAGUE.code).toBe('K7M2QX');
  });
});
