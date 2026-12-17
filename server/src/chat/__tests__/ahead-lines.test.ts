// PRD-004's event lines: what each may hold, who a coach may be told about, and the words.

import { describe, expect, it } from 'vitest';

import { linesForAutomatos, type Audience } from '../audience.js';
import { eventDataOf } from '../event-data.js';
import type { EventLine } from '../events-store.js';
import { eventWords } from '../facts.js';
import { seenAs, SEES_ALL } from '../visible.js';
import { dayNameOf } from '../words.js';

const line = (type: string, data: unknown, memberId: string | null): EventLine =>
  ({ id: type, memberId, createdAt: new Date('2026-12-17T10:00:00Z'), ...eventDataOf(type, data) }) as unknown as EventLine;

const planned = line('week_planned', { week: '2026-12-21' }, 'sam');
const night = line('big_night', { date: '2026-12-19', kind: 'wedding' }, 'sam');
const joined = line('league', { league: 'Office Cup', team: 'Lisbon Runners' }, null);
const crown = line('league_crown', { week: '2026-12-14', teams: ['Lisbon Runners', 'Sunday League'] }, null);
const goal = line('goal_set', { title: 'Porto trip' }, null);
const reached = line('goal_reached', { title: 'Porto trip' }, null);

const audience = (over: Partial<Audience> = {}): Audience => ({
  agreed: new Set(['sam']),
  checkIns: new Set(['sam']),
  scored: new Set(['sam']),
  ...over,
});

describe('what a line may hold', () => {
  it('takes each shape and nothing beside it: no count of days, no amount, no team id', () => {
    expect(eventDataOf('week_planned', { week: '2026-12-21', days: 3 })).toBeNull();
    expect(eventDataOf('big_night', { date: '2026-12-19', kind: 'typed words' })).toBeNull();
    expect(eventDataOf('league', { league: 'Office Cup', team: 'Lisbon Runners', teamId: 'x' })).toBeNull();
    expect(eventDataOf('league_crown', { week: '2026-12-14', teams: [] })).toBeNull();
    expect(eventDataOf('goal_reached', { title: 'Porto trip', total: 230 })).toBeNull();
    for (const one of [planned, night, joined, crown, goal, reached]) expect(one.data).toBeDefined();
  });
});

describe('who it reaches', () => {
  it('a week planned is hidden with check-ins kept private; a big night told is not', () => {
    const view = { ...SEES_ALL, privateCheckIns: new Set(['sam']) };
    expect(seenAs(view, planned)).toBeNull();
    expect(seenAs(view, night)).toBe(night);
    expect(seenAs({ ...SEES_ALL, apart: new Set(['sam']) }, night)).toBeNull();
  });

  it('a coach is given no goal, and no week plan of a person who keeps check-ins private', () => {
    const all = [planned, night, joined, crown, goal, reached];
    expect(linesForAutomatos(all, audience(), new Set())).toEqual([planned, night, joined, crown]);
    expect(linesForAutomatos(all, audience({ checkIns: new Set() }), new Set())).toEqual([night, joined, crown]);
  });
});

describe('the words a coach reads', () => {
  it('names the day, never a date or a number, and every name as data', () => {
    const words = [planned, night, joined, crown].map((one) => eventWords(one, () => 'Sam'));
    expect(words).toEqual([
      '"Sam" has planned their week.',
      '"Sam" has a wedding on Saturday.',
      'The group "Lisbon Runners" joined the league "Office Cup".',
      'The groups "Lisbon Runners" and "Sunday League" shared the league crown.',
    ]);
    for (const text of words) expect(text).not.toMatch(/\d/);
    expect(dayNameOf('2026-12-21')).toBe('Monday');
  });
});
