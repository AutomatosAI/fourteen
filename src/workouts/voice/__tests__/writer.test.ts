// Whose words the workout under way is (app standard 9.4; docs/watch-link.md, `state`): a coach's, the
// app's own, or nobody's that can be named; and a draft, known as one from the moment it begins.

import { QueryClient } from '@tanstack/react-query';
import { beforeEach, describe, expect, it } from 'vitest';

import examples from '../../../../server/contract/together.json';
import { queryKeys } from '../../../api/query-keys';
import { memoryStorage } from '../../../storage/encrypted-storage';
import { newLink } from '../../../together/link';
import { RoomSchema } from '../../../together/schemas';
import { playerReducer } from '../../player';
import { heldBookBy, heldRoomBy } from '../held-writer';
import {
  BEGUN_STORAGE_KEY,
  coachOf,
  isDraft,
  noteBegun,
  writerOf,
  type WrittenIn,
} from '../writer';
import { START as T, started } from './fixtures';

const alone: WrittenIn = { room: undefined, draft: false, bookBy: () => null };
const BOOK_ID = '4f0c6c1e-0000-4000-8000-000000000001';

describe('whose words it is', () => {
  it('is Trainer for a programme’s session, and for a draft noted as one', () => {
    const session = started({ programme: { id: 'p', session: 0, weeks: 4 } });
    expect(writerOf(session, alone)).toBe('trainer');
    expect(writerOf(started(), { ...alone, draft: true })).toBe('trainer');
  });

  it('is nobody’s for one with no id that nothing says is a draft: it may have been a room’s', () => {
    expect(writerOf(started(), alone)).toBeNull();
  });

  it('is in a library workout’s id', () => {
    const by = (itemId: string) => writerOf(started({ itemId }), alone);
    expect(by('trainer-fifteen-minute-easy-mobility')).toBe('trainer');
    expect(by('app-bodyweight-20')).toBe('app');
  });

  it('is what the book says of an item', () => {
    const player = started({ itemId: BOOK_ID });
    expect(writerOf(player, { ...alone, bookBy: () => 'chef' })).toBe('chef');
    expect(writerOf(player, { ...alone, bookBy: () => 'app' })).toBe('app');
    expect(writerOf(player, alone)).toBeNull();
  });

  it('is what the room says of its workout, and nothing of a room not yet read', () => {
    expect(writerOf(started(), { ...alone, room: 'trainer' })).toBe('trainer');
    expect(writerOf(started(), { ...alone, room: 'app' })).toBe('app');
    const unread: WrittenIn = { ...alone, room: null, bookBy: () => 'trainer' };
    expect(writerOf(started(), { ...unread, draft: true })).toBeNull();
    expect(writerOf(started({ itemId: BOOK_ID }), unread)).toBeNull();
  });

  it('has the voice name a coach alone', () => {
    expect((['trainer', 'chef', 'app', null] as const).map(coachOf)).toEqual([
      'trainer',
      'chef',
      null,
      null,
    ]);
  });
});

describe('a draft', () => {
  let store: ReturnType<typeof memoryStorage>;
  beforeEach(() => {
    store = memoryStorage();
  });

  it('is known as one from the moment it begins, after the app was closed too', () => {
    noteBegun(store, started(), false);
    expect(isDraft(store, started())).toBe(true);
    const later = playerReducer(started(), { type: 'pause', now: T + 5_000 });
    noteBegun(store, later, false);
    expect(isDraft(store, later)).toBe(true);
  });

  it('is never a room’s workout, though the room was left before the workout ended', () => {
    noteBegun(store, started(), true);
    noteBegun(store, started(), false);
    expect(isDraft(store, started())).toBe(false);
  });

  it('is not one first seen when something had been done in it: its room may be gone', () => {
    noteBegun(store, playerReducer(started(), { type: 'pause', now: T + 5_000 }), false);
    expect(isDraft(store, started())).toBe(false);
    expect(store.getItem(BEGUN_STORAGE_KEY)).toBeNull();
  });

  it('is not an item of a book, a programme’s session, or another workout', () => {
    noteBegun(store, started({ itemId: BOOK_ID }), false);
    expect(isDraft(store, started({ itemId: BOOK_ID }))).toBe(false);
    const session = { programme: { id: 'p', session: 0, weeks: 4 }, startedAt: T + 1 };
    noteBegun(store, started({ ...session, touchedAt: T + 1 }), false);
    expect(isDraft(store, started(session))).toBe(false);
    noteBegun(store, started({ startedAt: T + 2, touchedAt: T + 2 }), false);
    expect(isDraft(store, started())).toBe(false);
  });
});

describe('what this phone holds of it', () => {
  const room = RoomSchema.parse({ ...examples.rooms.going, writer: 'chef' });
  const link = {
    ...newLink({ roomId: room.id, groupId: 'g-1', replaces: null, mine: null }, T),
    startedAt: T,
  };
  const read = (together: unknown) => {
    const cache = new QueryClient();
    cache.setQueryData(queryKeys.together('g-1'), { together });
    return cache;
  };

  it('is the room’s writer, for the workout that room began and no other', () => {
    expect(heldRoomBy(read(room), link, started())).toBe('chef');
    expect(heldRoomBy(read(room), link, started({ startedAt: T + 1 }))).toBeUndefined();
    expect(heldRoomBy(read(room), null, started())).toBeUndefined();
  });

  it('is nobody yet, and not that no room began it, while the room is unread, gone or another', () => {
    expect(heldRoomBy(new QueryClient(), link, started())).toBeNull();
    expect(heldRoomBy(read(null), link, started())).toBeNull();
    expect(heldRoomBy(read({ ...room, id: 'another' }), link, started())).toBeNull();
  });

  it('is the writer in any book read, the person’s own or a group’s', () => {
    const item = (id: string, by: string) => ({ id, by });
    const cache = new QueryClient();
    cache.setQueryData(queryKeys.book('g-1'), { mine: [item('a', 'chef')], group: [] });
    cache.setQueryData(queryKeys.book('g-2'), { mine: [], group: [item('b', 'trainer')] });
    expect(['a', 'b', 'c'].map((id) => heldBookBy(cache, id))).toEqual(['chef', 'trainer', null]);
  });
});
