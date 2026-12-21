// What is sent when a person asks Trainer or Chef (PRD-002 US-204, US-205; US-121): every free text
// tidied and passed by the safety gate first, an empty one sent as null, a long one refused before
// it goes; and what the screen shows after the answer.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { ApiError } from '../../api/errors';
import { advanceGeneration } from '../../session/generation';
import {
  checkInTypeOfFocus,
  FIRST_RECIPE,
  FIRST_WORKOUT,
  prepareFromReply,
  prepareRecipeAsk,
  prepareWorkoutAsk,
} from '../ask';
import { stateOfError, stateOfRead } from '../draft';
import { holdReply, takeReply } from '../from-reply';
import { checkInTypeOf, findItem, itemLines, offersOf, type Found } from '../item';
import { libraryRecipe, libraryWorkout, workoutRow } from '../library/__tests__/fixtures';
import { BookLibrarySchema, LibraryItemAnswerSchema } from '../library/schemas';
import { ASK_COPY, BOOK_COPY } from '../strings';
import { BookSchema } from '../schemas';
import { BOB, bookItem, RECIPE, SAM, WORKOUT } from './fixtures';

/** An item of the library, as its page has it. */
const fromLibrary = (item: unknown): Found => ({
  kind: 'library',
  item: LibraryItemAnswerSchema.parse({ item }),
});

describe('an ask for a workout or a recipe', () => {
  it('sends the choices with an empty note as null', () => {
    expect(prepareWorkoutAsk(FIRST_WORKOUT)).toEqual({
      ok: true,
      ask: { minutes: 30, kit: 'none', focus: 'full_body', note: null },
    });
    expect(prepareWorkoutAsk({ ...FIRST_WORKOUT, note: '  Bad knee  ' })).toEqual({
      ok: true,
      ask: { minutes: 30, kit: 'none', focus: 'full_body', note: 'Bad knee' },
    });
    expect(prepareRecipeAsk({ ...FIRST_RECIPE, serves: 40, have: 'Eggs', avoid: '' })).toEqual({
      ok: true,
      ask: { minutes: 30, serves: 12, have: 'Eggs', avoid: null },
    });
  });

  it('sends nothing that trips the safety gate, or that is too long or over two lines', () => {
    const shaking = prepareWorkoutAsk({ ...FIRST_WORKOUT, note: 'My hands are shaking' });
    expect(shaking).toEqual({ ok: false, problem: { kind: 'safety', topic: 'withdrawal' } });
    expect(prepareRecipeAsk({ ...FIRST_RECIPE, avoid: 'x'.repeat(301) })).toEqual({
      ok: false,
      problem: { kind: 'long' },
    });
    expect(prepareRecipeAsk({ ...FIRST_RECIPE, have: 'Eggs\nand ham' })).toEqual({
      ok: false,
      problem: { kind: 'characters' },
    });
    expect(prepareFromReply('My hands are shaking').ok).toBe(false);
    expect(prepareFromReply('  Squats, then lunges. ')).toEqual({
      ok: true,
      ask: { text: 'Squats, then lunges.' },
    });
    expect(prepareFromReply('   ').ok).toBe(false);
  });

  it('offers the check-in type the ask points at', () => {
    expect(checkInTypeOfFocus('cardio')).toBe('hiit');
    expect(checkInTypeOfFocus('mobility')).toBe('yoga');
    expect(checkInTypeOfFocus('legs')).toBe('strength');
    expect(checkInTypeOfFocus(null)).toBe('strength');
  });
});

describe('a draft as the screen shows it', () => {
  it('shows a whole draft, and says the coach could not otherwise', () => {
    expect(stateOfRead({ kind: 'draft', content: WORKOUT }, 'Trainer', 'workout')).toEqual({
      kind: 'shown',
      content: WORKOUT,
    });
    const couldNot = { kind: 'failed', words: ASK_COPY.couldNot('Chef', 'recipe'), tryAgain: true };
    expect(stateOfRead({ kind: 'held' }, 'Chef', 'recipe')).toEqual(couldNot);
    expect(stateOfRead({ kind: 'unreadable' }, 'Chef', 'recipe')).toEqual(couldNot);
    expect(
      stateOfError(new ApiError('server', { status: 502, code: 'draft_failed' }), 'Chef', 'recipe'),
    ).toEqual(couldNot);
  });
});

describe('a reply laid out as a workout or a recipe', () => {
  it('is taken once, by its own kind, and never after a leave', () => {
    holdReply({ kind: 'workout', text: 'Squats.' });
    expect(takeReply('recipe')).toBeNull();
    expect(takeReply('workout')).toEqual({ kind: 'workout', text: 'Squats.' });
    expect(takeReply('workout')).toBeNull();
    holdReply({ kind: 'recipe', text: 'Dal.' });
    advanceGeneration();
    expect(takeReply('recipe')).toBeNull();
  });
});

describe('what an item offers', () => {
  const book = BookSchema.parse({
    mine: [bookItem('b-1'), bookItem('b-2', { by: 'app', shared: true, content: RECIPE })],
    group: [
      bookItem('b-3', { by: null, shared: true, addedBy: BOB }),
      bookItem('b-4', { by: null, shared: true, addedBy: SAM }),
    ],
  });
  const offers = (id: string, group: { owner: boolean } | null) =>
    offersOf(findItem(id, book)!, group);

  it('the library’s: save it, and report what a coach wrote, never the app’s own', () => {
    const save = { save: true, share: false, unshare: false, remove: false, copy: false };
    for (const group of [null, { owner: true }]) {
      expect(offersOf(fromLibrary(libraryRecipe()), group)).toEqual({ ...save, report: true });
      expect(offersOf(fromLibrary(libraryRecipe({ by: 'app', id: 'app-dal' })), group)).toEqual({
        ...save,
        report: false,
      });
    }
  });

  it('the person’s own: share or take out in a group, delete, report what a coach wrote', () => {
    expect(offers('b-1', { owner: false })).toMatchObject({
      share: true,
      remove: true,
      report: true,
    });
    expect(offers('b-1', null)).toMatchObject({ share: false, unshare: false, remove: true });
    expect(offers('b-2', { owner: false })).toMatchObject({ unshare: true, report: false });
  });

  it('the group’s: copy it, report another’s, take it out as its sharer or the owner', () => {
    expect(offers('b-3', { owner: false })).toMatchObject({
      copy: true,
      report: true,
      unshare: false,
    });
    expect(offers('b-3', { owner: true })).toMatchObject({ unshare: true });
    expect(offers('b-4', { owner: false })).toMatchObject({ unshare: true, report: false });
    expect(findItem('gone', book)).toBeNull();
  });
});

describe('the check-in a workout’s finish offers first', () => {
  const library = BookLibrarySchema.parse({
    recipes: [],
    workouts: [workoutRow({ title: WORKOUT.title, checkIn: 'hiit' })],
  });
  const inBook = (overrides: Record<string, unknown> = {}) =>
    findItem('b-1', BookSchema.parse({ mine: [bookItem('b-1', overrides)], group: [] }))!;

  it('is the library’s own for one of its workouts, and for a copy kept from it', () => {
    expect(checkInTypeOf(fromLibrary(libraryWorkout({ checkIn: 'yoga' })), undefined)).toBe('yoga');
    expect(checkInTypeOf(inBook(), library)).toBe('hiit');
  });

  it('is gym for any other, and while the library is not read', () => {
    const renamed = inBook({ content: { ...WORKOUT, title: 'My twenty minutes' } });
    expect(checkInTypeOf(renamed, library)).toBe('strength');
    expect(checkInTypeOf(inBook(), undefined)).toBe('strength');
    expect(checkInTypeOf(fromLibrary(libraryWorkout({ checkIn: null })), library)).toBe('strength');
  });
});

describe('the lines under an item’s title (review: `by` kept only for a coach’s own draft)', () => {
  const read = (overrides: Record<string, unknown>) =>
    BookSchema.parse({ mine: [bookItem('b-1', overrides)], group: [] });

  it('reads well with no author: no line at all for the person’s own', () => {
    const found = findItem('b-1', read({ by: null }))!;
    expect(itemLines(found)).toEqual([]);
    const shared = findItem('b-1', read({ by: null, shared: true, addedBy: SAM }))!;
    expect(itemLines(shared)).toEqual([BOOK_COPY.addedByYou]);
  });

  it('keeps the AI caption on a coach’s draft saved as it was, and the app’s own line', () => {
    expect(itemLines(findItem('b-1', read({ by: 'trainer' }))!)).toEqual([
      BOOK_COPY.writtenByAi('Trainer'),
    ]);
    expect(itemLines(fromLibrary(libraryRecipe()))).toEqual([BOOK_COPY.writtenByAi('Chef')]);
    expect(itemLines(fromLibrary(libraryRecipe({ by: 'app', id: 'app-dal' })))).toEqual([
      BOOK_COPY.fromApp,
    ]);
  });

  it('shows the AI caption on a draft before it is saved', () => {
    const screen = readFileSync(join(__dirname, '..', 'AskScreen.tsx'), 'utf8');
    expect(screen).toMatch(/BOOK_COPY\.writtenByAi\(coach\)/);
  });
});
