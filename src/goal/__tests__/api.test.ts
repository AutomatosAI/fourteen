// The goal's calls (docs/api.md, The group's goal): each body as the contract writes it, the group's
// answer with a goal, without one, and from a server before goals, and what the owner types.

import { describe, expect, it } from 'vitest';

import { ApiError } from '../../api/errors';
import { GroupSchema } from '../../group/schemas';
import { groupBody } from '../../group/__tests__/fixtures';
import { fakeServer } from '../../onboarding/__tests__/fake-server';
import { deleteGoalShare, putGoalShare, removeGoal, saveGoal } from '../api';
import { goalRefusal } from '../refusals';
import { GOAL_REFUSALS } from '../strings';
import { titleProblem, typedTarget } from '../typed';
import { GOAL } from './fixtures';

describe('what the goal’s calls send', () => {
  it('the owner’s: every field, the title tidied, null for no figure to reach', async () => {
    const server = fakeServer({
      'PUT /v1/groups/current/goal': { status: 200, body: { goal: GOAL } },
      'DELETE /v1/groups/current/goal': { status: 204 },
    });
    expect(
      await saveGoal(server.client, { title: ' Porto trip ', currency: '€', target: null }),
    ).toEqual(GOAL);
    await removeGoal(server.client);
    expect(server.bodies()).toEqual([
      { title: 'Porto trip', currency: '€', target: null },
      undefined,
    ]);
  });

  it('the person’s: one figure and its sign, `start` only when asked', async () => {
    const server = fakeServer({
      'PUT /v1/me/goal-share': { status: 200, body: { amount: 54 } },
      'DELETE /v1/me/goal-share': { status: 204 },
    });
    await putGoalShare(server.client, { amount: 54, currency: '€' });
    await putGoalShare(server.client, { amount: 54, currency: '€' }, { start: true });
    await deleteGoalShare(server.client);
    expect(server.bodies()).toEqual([
      { amount: 54, currency: '€' },
      { amount: 54, currency: '€', start: true },
      undefined,
    ]);
  });
});

describe('the group’s answer', () => {
  it('holds its goal, or that it has none', () => {
    expect(GroupSchema.parse({ ...groupBody(), goal: GOAL }).goal).toEqual(GOAL);
    expect(GroupSchema.parse({ ...groupBody(), goal: null }).goal).toBeNull();
  });

  it('from a server before goals, or with one this version cannot read, says nothing of it', () => {
    expect(GroupSchema.parse(groupBody()).goal).toBeUndefined();
    const odd = { ...GOAL, currency: '¥' };
    expect(GroupSchema.parse({ ...groupBody(), goal: odd }).goal).toBeUndefined();
  });
});

describe('what the owner types', () => {
  it('the title: one line of up to 40 characters', () => {
    expect(titleProblem('Porto trip')).toBeUndefined();
    expect(titleProblem('  ')).toBeDefined();
    expect(titleProblem('x'.repeat(41))).toBeDefined();
    expect(titleProblem('two\nlines')).toBeDefined();
    expect(titleProblem('​⁠')).toBeDefined();
  });

  it('the figure: a whole number from 1 to 100,000, or none', () => {
    expect(typedTarget('500')).toEqual({ ok: true, value: 500 });
    expect(typedTarget('1,000')).toEqual({ ok: true, value: 1000 });
    expect(typedTarget('')).toEqual({ ok: true, value: null });
    for (const typed of ['0', '100001', '5.50', '5,50', '-3', 'lots']) {
      expect(typedTarget(typed), typed).toEqual({ ok: false });
    }
  });

  it('has words for the goal’s own refusals', () => {
    const refusal = (status: number, code: string) =>
      goalRefusal(new ApiError('conflict', { status, code }));
    expect(refusal(403, 'owner_only')).toBe(GOAL_REFUSALS.ownerOnly);
    expect(refusal(409, 'no_goal')).toBe(GOAL_REFUSALS.noGoal);
  });
});
