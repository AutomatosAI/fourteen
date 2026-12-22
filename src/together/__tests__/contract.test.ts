// Training together against the contract (docs/api.md, "Train together"): the examples the server's
// own test reads (server/contract/together.json) are read by the app's schemas, the app's counts are
// the server's, and a workout the safety gate holds back leaves no word of itself.

import { describe, expect, it } from 'vitest';

import examples from '../../../server/contract/together.json';
import { itemOf } from '../../chat/schemas';
import { eventWords } from '../../chat/words';
import { PushDataSchema } from '../../push/schemas';
import { reportBody } from '../../reports/api';
import { moveCount } from '../../workouts/steps';
import { CHECK_IN_TYPES } from '../../today/schemas';
import {
  RoomAnswerSchema,
  RoomNowSchema,
  RoomSchema,
  TogetherTodaySchema,
  type Progress,
  type WorkoutSource,
} from '../schemas';

const HELD = 'Have a beer tonight.';
const { rooms } = examples;

const event = (data: unknown) => ({
  kind: 'event',
  id: 'e-1',
  type: 'together',
  data,
  createdAt: '2027-02-01T18:30:00.000Z',
});

describe('a room', () => {
  it.each(Object.entries(rooms))('%s is read whole, and named by nothing lost', (_name, room) => {
    const read = RoomSchema.parse(room);
    expect(read).toEqual(room);
    expect(RoomAnswerSchema.parse({ together: room }).together.id).toBe(room.id);
  });

  it('counts its moves as the player does', () => {
    for (const room of Object.values(rooms)) {
      const read = RoomSchema.parse(room);
      if (read.content === null) throw new Error('held back');
      for (const person of read.people) expect(person.steps).toBe(moveCount(read.content));
    }
  });

  it('is none when the group has none', () => {
    expect(RoomNowSchema.parse({ together: null })).toEqual({ together: null });
  });

  it('keeps no word of a workout the gate holds back, and the people stay', () => {
    const held = { ...rooms.waiting, content: { ...rooms.waiting.content, title: HELD } };
    const read = RoomSchema.parse(held);
    expect(read.content).toBeNull();
    expect(read.people).toHaveLength(rooms.waiting.people.length);
    expect(JSON.stringify(read)).not.toContain('beer');
  });

  it('reads a writer and a check-in it does not know as none, and takes every kind it does', () => {
    const read = RoomSchema.parse({ ...rooms.waiting, writer: 'sleep', checkIn: 'chess' });
    expect(read).toMatchObject({ writer: null, checkIn: null });
    for (const checkIn of CHECK_IN_TYPES) {
      expect(RoomSchema.parse({ ...rooms.waiting, checkIn }).checkIn).toBe(checkIn);
    }
  });
});

describe('what the app sends', () => {
  it('has a source of each kind, and progress of each state, that the server takes', () => {
    const sources: readonly WorkoutSource[] = [
      { type: 'library', id: 'trainer-full-body-twenty' },
      { type: 'book', id: '5b0f2c1e-0000-4000-8000-000000000020' },
      { type: 'programme', id: '5b0f2c1e-0000-4000-8000-000000000021', session: 0 },
    ];
    for (const source of sources) expect(examples.source.good).toContainEqual(source);
    const progress: readonly Progress[] = [
      { state: 'going', step: 1 },
      { state: 'paused', step: 6 },
      { state: 'done', step: 12 },
      { state: 'stopped', step: 0 },
    ];
    expect(examples.progress.good).toEqual(progress);
  });

  it('reports a room by its id', () => {
    expect(
      reportBody({ target: { kind: 'together', roomId: 'r-1' }, reason: 'inaccurate', note: '' }),
    ).toEqual({ target: { type: 'together', id: 'r-1' }, reason: 'inaccurate' });
  });
});

describe('where a room shows elsewhere', () => {
  it('Today names it by its title, or by none when that is held back', () => {
    for (const today of examples.today) {
      if (today !== null) expect(TogetherTodaySchema.parse(today)).toEqual(today);
    }
    const shown = examples.today.find((each) => each !== null);
    expect(TogetherTodaySchema.parse({ ...shown, title: HELD }).title).toBeNull();
  });

  it('the chat’s line names who finished, in order, and the workout', () => {
    const line = itemOf(event(examples.line));
    if (line?.kind !== 'event') throw new Error('not read');
    const people = examples.line.people.map((person) => person.displayName);
    const words = eventWords(line) ?? '';
    expect(words).toContain(' trained together: ');
    expect(words.endsWith(`${examples.line.title}.`)).toBe(true);
    const at = people.map((name) => words.indexOf(name));
    expect(at).toEqual([...at].sort((one, two) => one - two));
    const held = itemOf(event({ ...examples.line, title: HELD }));
    if (held?.kind !== 'event') throw new Error('not read');
    expect(eventWords(held)).toMatch(/ trained together\.$/);
  });

  it('a line naming one person is no line', () => {
    expect(
      itemOf(event({ ...examples.line, people: examples.line.people.slice(0, 1) })),
    ).toBeNull();
  });

  it('its push says the group and nowhere else', () => {
    expect(PushDataSchema.parse({ kind: 'together', groupId: 'g-1' }).kind).toBe('together');
  });
});
