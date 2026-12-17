// Asking Chef for the week's dinners (PRD-004 US-404): what is sent, screened first; one ask at a
// time, going on whatever screen is open; the draft handed over to be kept; and why there is none.

import { describe, expect, it, vi } from 'vitest';

import { startDeadline, callFailure } from '../../api/deadline';
import { ApiError } from '../../api/errors';
import { THREAD_COPY } from '../../coaches/strings';
import { prepareDinnersAsk } from '../ask';
import { createPlanner, type PlannerAsk } from '../planner';
import { changeRefusalWords, draftRefusal } from '../refusals';
import type { DinnersRead } from '../schemas';
import { PLAN_COPY } from '../strings';
import { CHOICES, DINNERS, MONDAY } from './fixtures';

const DRAFT: DinnersRead = { kind: 'draft', content: DINNERS, replyId: 'r-1' };
const refused = (status: number, code: string) => new ApiError('server', { status, code });

function input(overrides: Partial<PlannerAsk> = {}) {
  return {
    week: MONDAY,
    choices: CHOICES,
    send: vi.fn(async () => DRAFT),
    keep: vi.fn(),
    live: () => true,
    ...overrides,
  };
}

async function outcomeAfter(send: PlannerAsk['send']) {
  const planner = createPlanner();
  await planner.ask(input({ send }));
  return planner.state().ended?.outcome;
}

describe('what is sent', () => {
  it('is the choices, the two lines tidied, an empty one as null', () => {
    expect(prepareDinnersAsk(MONDAY, { ...CHOICES, have: '  Rice ' })).toEqual({
      ok: true,
      ask: {
        week: MONDAY,
        nights: 3,
        serves: 2,
        minutes: 45,
        have: 'Rice',
        avoid: null,
        leftovers: true,
      },
    });
  });

  it('is nothing at all when a line trips the safety gate, is too long or is two lines', async () => {
    const asked = async (change: Partial<typeof CHOICES>) => {
      const planner = createPlanner();
      const one = input({ choices: { ...CHOICES, ...change } });
      await planner.ask(one);
      expect(one.send).not.toHaveBeenCalled();
      return planner.state().ended;
    };
    const safety = await asked({ avoid: 'My hands are shaking' });
    expect(safety?.outcome).toEqual({ kind: 'safety', topic: 'withdrawal' });
    expect(safety?.choices.avoid).toBe('My hands are shaking');
    expect((await asked({ have: 'x'.repeat(301) }))?.outcome).toEqual({
      kind: 'line',
      problem: 'long',
    });
    expect((await asked({ have: 'Eggs\nham' }))?.outcome).toEqual({
      kind: 'line',
      problem: 'characters',
    });
  });
});

describe('one ask', () => {
  it('hands its draft over with what was asked, then is done', async () => {
    const planner = createPlanner();
    const one = input();
    await planner.ask(one);
    expect(one.keep).toHaveBeenCalledWith({
      week: MONDAY,
      choices: CHOICES,
      content: DINNERS,
      replyId: 'r-1',
    });
    expect(planner.state()).toEqual({ asking: null, ended: null });
  });

  it('runs alone, and every screen sees it', async () => {
    const planner = createPlanner();
    let answer: (read: DinnersRead) => void = () => undefined;
    const slow = input({ send: () => new Promise((resolve) => (answer = resolve)) });
    const seen = vi.fn();
    planner.subscribe(seen);
    const running = planner.ask(slow);
    expect(planner.state().asking?.week).toBe(MONDAY);
    const second = input();
    await planner.ask(second);
    expect(second.send).not.toHaveBeenCalled();
    answer(DRAFT);
    await running;
    expect(slow.keep).toHaveBeenCalledOnce();
    expect(seen).toHaveBeenCalledTimes(2);
  });

  it('keeps nothing once the person has left', async () => {
    const planner = createPlanner();
    const gone = input({ live: () => false });
    await planner.ask(gone);
    expect(gone.keep).not.toHaveBeenCalled();
  });
});

describe('why there is no draft', () => {
  const failed = (words: string, tryAgain = true) => ({ kind: 'failed', words, tryAgain });

  it('says held back apart from could not', async () => {
    expect(await outcomeAfter(async () => ({ kind: 'held' }))).toEqual(failed(PLAN_COPY.held));
    expect(await outcomeAfter(async () => ({ kind: 'unreadable' }))).toEqual(
      failed(PLAN_COPY.couldNot),
    );
    expect(await outcomeAfter(() => Promise.reject(refused(502, 'draft_failed')))).toEqual(
      failed(PLAN_COPY.couldNot),
    );
  });

  it('asks for the wording when the server does', async () => {
    const refusal = new ApiError('forbidden', { status: 403, code: 'more_consent_required' });
    expect(await outcomeAfter(() => Promise.reject(refusal))).toEqual({ kind: 'consent' });
  });

  it('has its own words for too slow, apart from no connection', () => {
    vi.useFakeTimers();
    const deadline = startDeadline(5);
    vi.advanceTimersByTime(6);
    const slow = callFailure(new Error('aborted'), deadline, undefined, 5);
    vi.useRealTimers();
    expect(draftRefusal(slow)).toEqual({ words: PLAN_COPY.tooSlow, tryAgain: true });
    expect(draftRefusal(new ApiError('network')).words).not.toBe(PLAN_COPY.tooSlow);
  });

  it('says a week that is not open, and that Chef is still answering', () => {
    expect(draftRefusal(refused(400, 'invalid_request'))).toEqual({
      words: PLAN_COPY.weekGone,
      tryAgain: false,
    });
    expect(draftRefusal(refused(409, 'turn_in_progress')).words).toBe(
      THREAD_COPY.stillAnswering('Chef'),
    );
    expect(changeRefusalWords(refused(400, 'invalid_request'))).toBe(PLAN_COPY.weekGone);
  });

  it('is put away once dealt with', async () => {
    const planner = createPlanner();
    await planner.ask(input({ send: async () => ({ kind: 'held' }) }));
    planner.dealtWith();
    expect(planner.state().ended).toBeNull();
  });
});
