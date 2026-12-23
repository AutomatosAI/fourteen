// Which workouts may cross, and what the note says (docs/watch-link.md, `note` and `workout`).

import { describe, expect, it } from 'vitest';

import { boards } from '../../boards/__tests__/fixtures';
import { HELD_WORKOUT, RECIPE, WORKOUT } from '../../book/__tests__/fixtures';
import { BookSchema, type Book } from '../../book/schemas';
import { sessionsAhead } from '../../programmes/next-session';
import { PROGRAMME } from '../../programmes/__tests__/fixtures';
import { NO_STEPS } from '../../programmes/steps/record';
import { NO_SHELF } from '../kept';
import { answeredOf, figuresOf, withoutAnswered } from '../note';
import { bookThings, doneThing, nextThing, shelved, textOf } from '../shelf';
import { EVENING, GROUP, started, thing, today } from './kit';

let ids = 0;
const uuid = () => `shelf-id-000000-${(ids += 1)}`;
const item = (id: string, content: unknown, by: string | null = null) => ({
  id,
  content,
  by,
  shared: false,
  addedBy: null,
  createdAt: '2027-06-10T10:00:00.000Z',
});
const book = (mine: unknown[], group: unknown[] = []): Book => BookSchema.parse({ mine, group });

describe('which workouts may cross', () => {
  it('the person’s own, with whose words each is; never a recipe', () => {
    const things = bookThings(
      book([
        item('a', WORKOUT, 'trainer'),
        item('b', RECIPE),
        item('c', { ...WORKOUT, title: 'Mine' }),
      ]),
      undefined,
    );
    expect(things.map(({ itemId, writer }) => [itemId, writer])).toEqual([
      ['a', 'trainer'],
      ['c', null],
    ]);
  });

  it('never one another member shared', () => {
    expect(bookThings(book([], [item('theirs', WORKOUT)]), undefined)).toEqual([]);
  });

  it('none the safety gate holds back', () => {
    const held = thing('Legs', { workout: HELD_WORKOUT });
    expect(textOf(thing('Legs'))).not.toBeNull();
    expect(textOf(held)).toBeNull();
  });

  it('nothing beside the fields named', () => {
    const more = { ...thing('Legs'), kilos: 80, workout: { ...WORKOUT, addedBy: 'Bob' } };
    expect(textOf(more)).not.toMatch(/kilos|Bob/);
  });

  it('the last one done only when it can be said whose words it is', () => {
    const player = started(EVENING, { itemId: 'theirs' });
    const isDraft = true;
    expect(doneThing(player, { isDraft, book: book([], [item('theirs', WORKOUT)]) })).toBeNull();
    expect(doneThing(player, { isDraft })).toBeNull();
    expect(
      doneThing(player, { isDraft, book: book([item('theirs', WORKOUT)]) })?.writer,
    ).toBeNull();
  });

  it('with no id in a book, as Trainer’s only when it is a draft of theirs, and never a room’s', () => {
    const player = started(EVENING, { itemId: null });
    expect(doneThing(player, { isDraft: true })?.writer).toBe('trainer');
    expect(doneThing(player, { isDraft: false })).toBeNull();
  });
});

describe('the shelf', () => {
  const next = () => {
    const item = { id: 'p-1', content: PROGRAMME, createdAt: '2027-06-10T10:00:00.000Z' };
    const [first] = sessionsAhead(item as never, NO_STEPS, 1);
    if (first === undefined) throw new Error('no session');
    return nextThing(first);
  };

  it('has the programme’s next session first, as Trainer’s, and then the book', () => {
    const { rows } = shelved(NO_SHELF, { next: next(), book: [thing('Legs')] }, uuid);
    expect(rows.map((row) => row.as)).toEqual(['next', 'book']);
    expect(JSON.parse(rows[0]?.text ?? '')).toMatchObject({
      writer: 'trainer',
      itemId: null,
      programme: { id: 'p-1', session: 0 },
    });
  });

  it('has the last one done with no programme, under the id it had in the book', () => {
    const before = shelved(NO_SHELF, { next: null, book: [thing('Push'), thing('Legs')] }, uuid);
    const legs = before.rows[1];
    const after = shelved(
      { ...before, last: textOf(thing('Legs')) },
      { next: null, book: [thing('Push'), thing('Legs')] },
      uuid,
    );
    expect(after.rows).toEqual([{ ...legs, as: 'last' }, before.rows[0]]);
  });

  it('gives a changed workout a new id', () => {
    const before = shelved(NO_SHELF, { next: null, book: [thing('Legs')] }, uuid);
    const longer = thing('Legs', { workout: { ...WORKOUT, title: 'Legs', minutes: 45 } });
    const after = shelved(before, { next: null, book: [longer] }, uuid);
    expect(after.rows[0]?.id).not.toBe(before.rows[0]?.id);
  });
});

describe('the note’s figures', () => {
  const figures = (overrides: Parameters<typeof today>[0] = {}, read = true) =>
    figuresOf({
      today: today(overrides),
      boards: read ? boards() : undefined,
      group: GROUP,
      look: 'classic',
      readAt: EVENING,
      voice: true,
    });

  it('are the person’s own week, a count, and the table by initials', () => {
    expect(figures()).toEqual({
      day: '2027-06-17',
      look: 'classic',
      group: GROUP,
      week: { score: 10, outOf: 14 },
      sessions: { done: 3, target: 3 },
      trainedToday: 3,
      askDry: '2027-06-17',
      voice: true,
      table: [
        { place: 1, initial: 'B', score: 13, you: false, crown: true },
        { place: 2, initial: 'S', score: 12, you: false, crown: false },
        { place: 3, initial: 'T', score: 11, you: true, crown: false },
        { place: 4, initial: 'D', score: 9, you: false, crown: false },
        { place: 5, initial: 'M', score: 8, you: false, crown: false },
      ],
    });
  });

  it('have no member’s name or id, no streak and no answer', () => {
    expect(JSON.stringify(figures())).not.toMatch(
      /Bob|Sean|Declan|Mick|Tom|m-\d|streak|"dry"|forfeit/,
    );
  });

  it('ask nothing when it is answered, not being done, or the season is not running', () => {
    const day = {
      date: '2027-06-17',
      answer: 'dry',
      answeredAt: '2027-06-17T18:00:00.000Z',
    } as const;
    expect(figures({ dry: { today: day } }).askDry).toBeNull();
    expect(figures({ dry: { doing: false } }).askDry).toBeNull();
    expect(figures({ season: { state: 'ended' } }).askDry).toBeNull();
    const waiting = [
      { date: '2027-06-17', answer: 'drink', givenAt: '2027-06-17T18:00:00.000Z' },
    ] as const;
    expect(withoutAnswered(figures(), waiting).askDry).toBeNull();
    expect(withoutAnswered(figures(), []).askDry).toBe('2027-06-17');
  });

  it('have no table before the boards are read, and keep only when a day was answered', () => {
    expect(figures({}, false).table).toEqual([]);
    expect(answeredOf(today())).toEqual([
      { day: '2027-06-16', at: Date.parse('2027-06-16T21:34:00.000Z') },
    ]);
  });
});
