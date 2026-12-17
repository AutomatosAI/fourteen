// The charts over the boards (race.ts): the race's lines from the server's history by week score or
// by season total, a missing week as no figure, crowns only on lines drawn, the words VoiceOver and
// TalkBack read, the week's split in the server's order, and no chart from an older server.

import { describe, expect, it } from 'vitest';

import { activityRowsOf, totalWords } from '../activity-board';
import { raceOf, racePicked, raceSummary, splitLabel, splitOf } from '../race';
import { isShareBoard, shownChoices, shownOf, shownRows } from '../weight-board';
import { boards } from './fixtures';

const point = (week: number, score: number, total: number) => ({
  week,
  score,
  outOf: 14,
  total,
  points: { dryDays: Math.min(score, 7), checkIns: Math.max(score - 7, 0), target: 0 },
  sessions: 3,
  sessionsTarget: 3,
  dryDays: 6,
  doingDry: true,
});

const HISTORY = {
  weeks: [
    { number: 1, startsOn: '2027-01-01', endsOn: '2027-01-03', final: true },
    { number: 2, startsOn: '2027-01-04', endsOn: '2027-01-10', final: true },
    { number: 3, startsOn: '2027-01-11', endsOn: '2027-01-17', final: false },
  ],
  people: [
    { memberId: 'm-1', you: true, weeks: [point(1, 3, 3), point(2, 13, 16), point(3, 11, 27)] },
    { memberId: 'm-2', you: false, weeks: [point(2, 13, 13), point(3, 13, 26)] },
  ],
  bests: { weekScore: 13, sessionsInAWeek: 4, dryStreak: 9 },
};

describe('the season race', () => {
  const withHistory = boards({ history: HISTORY });

  it('draws a line a person by week score, a week before they joined as no figure', () => {
    const race = raceOf(withHistory, 'week');
    expect(race?.weeks).toEqual([1, 2, 3]);
    expect(race?.lines.map((line) => [line.name, line.values])).toEqual([
      ['You', [3, 13, 11]],
      ['Bob', [null, 13, 13]],
    ]);
  });

  it('draws the season total through each week, as the server sends it', () => {
    expect(raceOf(withHistory, 'total')?.lines[0]?.values).toEqual([3, 16, 27]);
  });

  it('puts a crown only on the lines drawn, shared crowns on each holder', () => {
    expect(raceOf(withHistory, 'week')?.crowns).toEqual([
      { index: 0, keys: ['m-2'] },
      { index: 1, keys: ['m-2', 'm-1'] },
    ]);
  });

  it('says the race and a week in words', () => {
    const race = raceOf(withHistory, 'week');
    if (race === null) throw new Error('no race');
    expect(raceSummary(race, 'week')).toBe(
      'The season race by week score: 3 weeks. You: 3, 13, 11. Bob: no figure, 13, 13',
    );
    expect(racePicked(race, 1)).toBe('Week 2: You 13, Bob 13. Crown: You and Bob.');
    expect(racePicked(race, 2)).toBe('Week 3: You 11, Bob 13.');
  });

  it('draws nothing from an older server, or before the first week', () => {
    expect(raceOf(boards(), 'week')).toBeNull();
    expect(raceOf(boards({ history: { ...HISTORY, weeks: [], people: [] } }), 'week')).toBeNull();
  });
});

describe('this week, split', () => {
  it('gives each person’s parts in the server’s week order, with words', () => {
    const rows = splitOf(boards({ history: HISTORY }));
    expect(rows.map((row) => row.name)).toEqual(['Bob', 'You']);
    expect(splitLabel(rows[1] ?? rows[0]!)).toBe(
      'You: 11 of 14. Dry days 7, check-ins 4, target 0.',
    );
  });

  it('is empty with no history', () => {
    expect(splitOf(boards())).toEqual([]);
  });
});

describe('the steps and distance boards', () => {
  const steps = {
    week: '2027-01-11',
    people: [
      { memberId: 'm-2', total: 52_000, rank: 1 },
      { memberId: 'm-1', total: 41_300, rank: 2 },
    ],
  };
  const distance = { week: '2027-01-11', people: [{ memberId: 'm-3', total: 12_400, rank: 1 }] };

  it('joins the choices only while someone shares, and lists only them', () => {
    const shared = boards({ steps, distance });
    expect(shownChoices(shared).map((choice) => choice.value)).toEqual([
      'score',
      'sessions',
      'dryDays',
      'steps',
      'distance',
    ]);
    expect(
      activityRowsOf(shared, 'steps').map((row) => [row.name, row.shown, row.rank, row.crown]),
    ).toEqual([
      ['Bob', '52,000', 1, null],
      ['Tom', '41,300', 2, null],
    ]);
    expect(shownRows(shared, 'week', 'distance').map((row) => row.shown)).toEqual(['12.4 km']);
    expect(isShareBoard('steps')).toBe(true);
    expect(isShareBoard('score')).toBe(false);
  });

  it('falls back to Score once nobody shares, and reads an older server as none', () => {
    expect(shownOf(boards(), 'steps')).toBe('score');
    expect(shownChoices(boards()).map((choice) => choice.value)).toEqual([
      'score',
      'sessions',
      'dryDays',
    ]);
    expect(totalWords('distance', 940)).toBe('0.9 km');
  });
});
