// A programme as a shape: its weeks, its sessions (the book's own workouts), how it steps up, its size,
// and its words: no calories, no body measure and no weight to lift, said with the place and never the
// words sent.

import { describe, expect, it } from 'vitest';

import { WORKOUT } from '../../book/__tests__/support/fixtures.js';
import { contentBytesOf } from '../../book/content.js';
import { PROGRAMME } from '../../drafts/__tests__/support/ahead.js';
import { PROGRAMME_MAX_BYTES, programmeContent, programmeDraft } from '../content.js';

const problems = (value: unknown): string[] => {
  const parsed = programmeDraft.safeParse(value);
  return parsed.success ? [] : parsed.error.issues.map((issue) => `${issue.path.join('.')}: ${issue.message}`);
};
const stepping = (stepUp: object) => ({ ...PROGRAMME, stepUp: { ...PROGRAMME.stepUp, ...stepUp } });

describe('a programme', () => {
  it('is read as the contract shows it; a person sends no field more', () => {
    expect(programmeContent.parse(PROGRAMME)).toEqual(PROGRAMME);
    expect(programmeDraft.parse({ ...PROGRAMME, level: 'hard' })).toEqual(PROGRAMME);
    expect(programmeContent.safeParse({ ...PROGRAMME, level: 'hard' }).success).toBe(false);
  });

  it('is 4 to 6 weeks of 1 to 4 sessions', () => {
    for (const weeks of [3, 7, 4.5]) expect(problems({ ...PROGRAMME, weeks })[0]).toMatch(/^weeks: /u);
    for (const sessions of [[], Array(5).fill(WORKOUT)]) expect(problems({ ...PROGRAMME, sessions })[0]).toMatch(/^sessions: /u);
  });

  it('steps up by 0 to 3 reps, 0 to 30 seconds and up to 2 rounds, at steps from 2 to its weeks', () => {
    expect(problems(stepping({ reps: 0, seconds: 0, extraRoundAt: [] }))).toEqual([]);
    expect(problems(stepping({ extraRoundAt: [2, 4] }))).toEqual([]);
    expect(problems(stepping({ extraRoundAt: [5] }))).toEqual(['stepUp.extraRoundAt: must be steps from 2 to weeks']);
    expect(problems(stepping({ extraRoundAt: [3, 3] }))).toEqual(['stepUp.extraRoundAt: must name each step once']);
    for (const wrong of [{ reps: 4 }, { seconds: 31 }, { extraRoundAt: [1] }, { extraRoundAt: [2, 3, 4] }]) expect(problems(stepping(wrong))).toHaveLength(1);
  });

  it('names no weight to lift and no calories, in a session, the title or the note', () => {
    const heavy = { ...WORKOUT, title: 'MARK squat 50 kg' };
    expect(problems({ ...PROGRAMME, sessions: [WORKOUT, heavy] })).toEqual(['sessions.1: must not give a weight to lift']);
    expect(problems({ ...PROGRAMME, note: 'Add 2 kilos a week.' })).toEqual(['title or note: must not give a weight to lift']);
    expect(problems({ ...PROGRAMME, title: 'Burn fat fast' })).toEqual(['title or note: must not mention calories, weight loss or any body measure']);
  });

  it(`is at most ${PROGRAMME_MAX_BYTES} bytes as stored`, () => {
    const move = { name: '漢'.repeat(60), reps: 10, seconds: null, rest: 30, note: '漢'.repeat(80) };
    const parts = ['warm_up', 'main', 'cool_down'].map((part) => ({ part, rounds: 1, moves: Array(9).fill(move) }));
    const long = { ...PROGRAMME, sessions: Array(4).fill({ ...WORKOUT, parts }) };
    expect(contentBytesOf(long)).toBeGreaterThan(PROGRAMME_MAX_BYTES);
    expect(problems(long)).toEqual([`: is too long to keep: at most ${PROGRAMME_MAX_BYTES} bytes`]);
  });
});
