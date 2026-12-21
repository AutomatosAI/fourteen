// The moves library's answers (schemas.ts): every move's words screened and shown as text, a move
// whose name is held back left out, and nothing of a move shown without its whole credit.

import { describe, expect, it } from 'vitest';

import { PICTURE, SA3, SA4, SOURCE, STEPS } from '../../moves/__tests__/fixtures';
import { FiltersSchema, libraryMoveOf, SearchAnswerSchema } from '../schemas';
import { libraryMove, summary } from './fixtures';

describe('a page of the search', () => {
  it('is its moves, each with its muscles, kit and whether it has a picture, and the next page’s place', () => {
    expect(SearchAnswerSchema.parse({ moves: [summary()], next: 40 })).toEqual({
      moves: [summary()],
      next: 40,
    });
  });

  it('leaves out a move it cannot read, or whose name the safety screen holds back', () => {
    const moves = [
      summary({ id: 0 }),
      summary({ name: '' }),
      summary({ id: 4, name: 'Have a beer tonight' }),
      summary({ id: 5 }),
    ];
    expect(SearchAnswerSchema.parse({ moves, next: null }).moves.map((move) => move.id)).toEqual([
      5,
    ]);
  });

  it('keeps a move whose muscles or kit cannot be read, without them', () => {
    const [move] = SearchAnswerSchema.parse({
      moves: [summary({ muscles: 'Quads', kit: ['', 'Bench', 'Bench'] })],
      next: null,
    }).moves;
    expect([move?.muscles, move?.kit]).toEqual([[], ['Bench']]);
  });

  it('has no next page when it says none, or nothing readable', () => {
    expect(SearchAnswerSchema.parse({ moves: [], next: -1 }).next).toBeNull();
    expect(SearchAnswerSchema.safeParse({ moves: 'all' }).success).toBe(false);
  });
});

describe('the filters', () => {
  it('are the muscles and kit there are, each once', () => {
    expect(FiltersSchema.parse({ muscles: ['Quads', 'Quads', 7], kit: ['Barbell'] })).toEqual({
      muscles: ['Quads'],
      kit: ['Barbell'],
    });
  });
});

describe('one move', () => {
  it('is its name, muscles and kit, and its picture and steps each with its credit', () => {
    expect(libraryMoveOf(libraryMove())).toEqual({
      id: 3,
      name: 'Goblet squat',
      muscles: ['Quads'],
      also: ['Glutes'],
      kit: ['Kettlebell'],
      help: {
        name: 'Goblet squat',
        source: SOURCE,
        picture: { ...PICTURE, credit: SA3 },
        steps: { lines: STEPS, credit: SA4 },
        library: 3,
      },
      words: SA4,
      source: SOURCE,
    });
  });

  it('may have neither picture nor steps, and still shows', () => {
    const move = libraryMoveOf(
      libraryMove({
        picture: null,
        steps: null,
        credit: { picture: null, words: SA4, source: SOURCE },
      }),
    );
    expect([move?.help.picture, move?.help.steps, move?.words]).toEqual([null, null, SA4]);
  });

  it('shows no picture whose credit is not whole', () => {
    const move = libraryMoveOf(
      libraryMove({ credit: { picture: { ...SA3, licenceUrl: '' }, words: SA4, source: SOURCE } }),
    );
    expect([move?.help.picture, move?.help.steps?.lines]).toEqual([null, STEPS]);
  });

  it('drops every step when the safety screen holds one back', () => {
    expect(
      libraryMoveOf(libraryMove({ steps: [STEPS[0], 'Have a beer tonight.'] }))?.help.steps,
    ).toBeNull();
  });

  it('is not shown with no whole credit for its words, a name held back, or no number', () => {
    expect(
      libraryMoveOf(libraryMove({ credit: { picture: SA3, words: null, source: SOURCE } })),
    ).toBeNull();
    expect(libraryMoveOf(libraryMove({ credit: { picture: SA3, words: SA4 } }))).toBeNull();
    expect(libraryMoveOf(libraryMove({ name: 'Have a beer tonight' }))).toBeNull();
    expect(libraryMoveOf(libraryMove({ id: '3' }))).toBeNull();
    expect(libraryMoveOf('a move')).toBeNull();
  });
});
