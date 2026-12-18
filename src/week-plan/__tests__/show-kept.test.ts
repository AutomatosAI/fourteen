// The week kept, shown before the next read (show-kept.ts, PRD-004 US-401): only over an answer the
// phone holds, and never by a change whose session is over.

import { readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

import { createQueryClient } from '../../api/query-client';
import { queryKeys } from '../../api/query-keys';
import { ALWAYS_LIVE, advanceGeneration, liveInSession } from '../../session/generation';
import type { PlannedDay, WeekPlan } from '../schemas';
import { showKept } from '../show-kept';

const KEY = queryKeys.weekPlan('2027-01-18', 'g-1');
const DAY = { date: '2027-01-19', part: 'evening', type: null } as unknown as PlannedDay;
const PLAN = { week: '2027-01-18', days: [], together: [] } as unknown as WeekPlan;

describe('the week kept', () => {
  it('shows over the answer the phone holds, and makes none where there is none', () => {
    const client = createQueryClient();
    showKept(client, KEY, [DAY], ALWAYS_LIVE);
    expect(client.getQueryData(KEY)).toBeUndefined();
    client.setQueryData(KEY, PLAN);
    showKept(client, KEY, [DAY], ALWAYS_LIVE);
    expect(client.getQueryData(KEY)).toEqual({ ...PLAN, days: [DAY] });
  });

  it('writes nothing once the person has left, whoever’s week is there now', () => {
    const client = createQueryClient();
    const session = { id: 'session-1' };
    const ended = liveInSession(() => session.id);
    const cleared = liveInSession(() => 'session-1');
    session.id = 'session-2';
    client.setQueryData(KEY, PLAN);
    showKept(client, KEY, [DAY], ended);
    advanceGeneration();
    showKept(client, KEY, [DAY], cleared);
    expect(client.getQueryData(KEY)).toEqual(PLAN);
  });

  it('is how both changes write, and nothing else writes the cache', () => {
    const hooks = readFileSync(path.resolve(__dirname, '../use-week-plan.ts'), 'utf8');
    expect(hooks).not.toContain('setQueryData');
    expect(hooks.match(/\.\.\.round,/g)).toHaveLength(2);
    expect(hooks).toContain('liveInSession(currentSession)');
  });
});
