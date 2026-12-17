// The draft the person has not decided on, kept on the phone (drafts.ts): it outlives the screen
// and the app, one a week, whose it is, and goes when it is decided on or its week has gone; and
// what the screen shows for a week (view.ts).

import { describe, expect, it } from 'vitest';

import { readKept, writeKept } from '../../lib/kept';
import { memoryStorage } from '../../storage/encrypted-storage';
import { draftFor, DRAFTS_STORAGE_KEY, DraftsSchema, withDraft, withoutDraft } from '../drafts';
import type { Drafted, Drafts } from '../drafts';
import type { KeptDinners } from '../schemas';
import { openingWeek, weekViewOf, type ViewInput } from '../view';
import { CHOICES, DINNERS, MONDAY, NEXT_MONDAY } from './fixtures';

const SAM = 'user_sam';
const draft = (week: string): Drafted => ({
  week,
  content: DINNERS,
  replyId: 'r-1',
  choices: CHOICES,
});
const IDLE = { asking: null, ended: null };
const KEPT: KeptDinners = { kind: 'kept', content: DINNERS, by: 'chef' };

describe('the draft kept on the phone', () => {
  it('is read back whole in a new launch, for its own person only', () => {
    const store = memoryStorage();
    writeKept(store, DRAFTS_STORAGE_KEY, withDraft(null, SAM, draft(MONDAY), MONDAY));
    const read = readKept<Drafts>(store, DRAFTS_STORAGE_KEY, DraftsSchema, null);
    expect(draftFor(read, SAM, MONDAY)).toEqual(draft(MONDAY));
    expect(draftFor(read, 'user_bob', MONDAY)).toBeNull();
    expect(draftFor(read, null, MONDAY)).toBeNull();
    expect(draftFor(read, SAM, NEXT_MONDAY)).toBeNull();
  });

  it('is one a week, a new one in its place; another person’s never stays', () => {
    const two = withDraft(
      withDraft(null, SAM, draft(MONDAY), MONDAY),
      SAM,
      draft(NEXT_MONDAY),
      MONDAY,
    );
    expect(two?.drafts).toHaveLength(2);
    const again = withDraft(two, SAM, { ...draft(MONDAY), replyId: 'r-2' }, MONDAY);
    expect(again?.drafts).toHaveLength(2);
    expect(draftFor(again, SAM, MONDAY)?.replyId).toBe('r-2');
    expect(withDraft(two, 'user_bob', draft(MONDAY), MONDAY)?.drafts).toHaveLength(1);
  });

  it('goes when it is decided on, and when its week has gone', () => {
    const one = withDraft(null, SAM, draft(MONDAY), MONDAY);
    expect(withoutDraft(one, SAM, MONDAY)?.drafts).toEqual([]);
    expect(withDraft(one, SAM, draft(NEXT_MONDAY), NEXT_MONDAY)?.drafts).toHaveLength(1);
  });

  it('is screened again as it is read: a word held back drops it', () => {
    const [first, ...rest] = DINNERS.nights;
    const held = {
      ...DINNERS,
      nights: [{ ...first!, recipe: { ...first!.recipe, title: 'Have a beer tonight.' } }, ...rest],
    };
    const read = DraftsSchema.parse({ owner: SAM, drafts: [{ ...draft(MONDAY), content: held }] });
    expect(read?.drafts).toEqual([]);
  });
});

describe('what the screen shows for a week', () => {
  const view = (change: Partial<ViewInput> = {}) =>
    weekViewOf({
      week: MONDAY,
      planner: IDLE,
      draft: null,
      planning: false,
      kept: { data: KEPT, failed: false },
      ...change,
    }).kind;
  const ended = (
    outcome: NonNullable<ViewInput['planner']['ended']>['outcome'],
    week = MONDAY,
  ) => ({
    planner: { asking: null, ended: { week, choices: CHOICES, outcome } },
  });

  it('the dinners kept; the form with none; waiting or the error only when it decides', () => {
    expect(view()).toBe('kept');
    expect(view({ kept: { data: { kind: 'none' }, failed: false } })).toBe('form');
    expect(view({ kept: { data: { kind: 'held' }, failed: false } })).toBe('form');
    expect(view({ kept: { data: undefined, failed: false } })).toBe('loading');
    expect(view({ kept: { data: undefined, failed: true } })).toBe('failed');
    expect(view({ draft: draft(MONDAY), kept: { data: undefined, failed: true } })).toBe('draft');
  });

  it('a draft before the dinners kept, and the form when it is asked for', () => {
    expect(view({ draft: draft(MONDAY) })).toBe('draft');
    expect(view({ draft: draft(MONDAY), planning: true })).toBe('form');
  });

  it('Chef writing, for that week only', () => {
    const asking = { planner: { asking: { week: MONDAY, choices: CHOICES }, ended: null } };
    expect(view({ ...asking, draft: draft(MONDAY) })).toBe('writing');
    expect(view({ ...asking, week: NEXT_MONDAY })).toBe('kept');
  });

  it('the form again when what was typed stopped the ask, with any draft left as it was', () => {
    const safety = ended({ kind: 'safety', topic: 'crisis' });
    expect(view({ ...safety, draft: draft(MONDAY) })).toBe('form');
    const failed = ended({ kind: 'failed', words: 'No.', tryAgain: true });
    expect(view({ ...failed, draft: draft(MONDAY) })).toBe('draft');
    expect(view(ended({ kind: 'safety', topic: 'crisis' }, NEXT_MONDAY))).toBe('kept');
  });
});

describe('the week the screen opens on', () => {
  const base = { current: MONDAY, next: NEXT_MONDAY, left: 3, planner: IDLE, drafted: [] };

  it('is this week’s, or the next one’s on a Sunday with nothing kept', () => {
    expect(openingWeek({ ...base, kept: undefined })).toBe(MONDAY);
    expect(openingWeek({ ...base, left: 1, kept: undefined })).toBeNull();
    expect(openingWeek({ ...base, left: 1, kept: { kind: 'none' } })).toBe(NEXT_MONDAY);
    expect(openingWeek({ ...base, left: 1, kept: KEPT })).toBe(MONDAY);
  });

  it('is the one with a draft to read, or being written', () => {
    expect(openingWeek({ ...base, kept: KEPT, drafted: [NEXT_MONDAY] })).toBe(NEXT_MONDAY);
    const planner = { asking: { week: NEXT_MONDAY, choices: CHOICES }, ended: null };
    expect(openingWeek({ ...base, kept: KEPT, planner })).toBe(NEXT_MONDAY);
  });
});
