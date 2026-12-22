// The workout a room is opened with, read by the server itself (docs/api.md, POST /v1/together): one of
// the library's, one in the caller's own book or in the room's group's as they see it (book/view.ts:
// nothing of a person either of the two blocked), or a session of a programme of their own. Anything else,
// a recipe among them, is null, and the caller is told only that there is no such workout.

import type { Content } from '../book/content.js';
import type { Writer } from '../book/store.js';
import { groupBookFor, type BookDeps } from '../book/view.js';
import type { Person } from '../people/store.js';
import type { WorkoutSource } from './schemas.js';
import type { RoomWorkout } from './store.js';

const ofPerson = (content: Content, writer: Writer | null): RoomWorkout | null =>
  content.kind === 'workout' ? { content, writer, checkIn: null } : null;

async function fromBook(deps: BookDeps, person: Person, groupId: string, id: string): Promise<RoomWorkout | null> {
  const own = await deps.chat.book.itemOf(id);
  if (own?.personId === person.id) return ofPerson(own.content, own.by);
  const book = await groupBookFor(deps, person, { groupId, write: false });
  const shared = book?.items.find((item) => item.id === id);
  return shared === undefined ? null : ofPerson(shared.content, shared.by);
}

async function fromLibrary(deps: BookDeps, id: string): Promise<RoomWorkout | null> {
  const item = await deps.chat.bookLibrary.one(id);
  return item?.kind === 'workout' ? { content: item.content, writer: item.by, checkIn: item.checkIn } : null;
}

async function fromProgramme(deps: BookDeps, person: Person, id: string, session: number): Promise<RoomWorkout | null> {
  const programme = (await deps.chat.programmes.mine(person.id)).find((one) => one.id === id);
  const content = programme?.content.sessions[session];
  return programme === undefined || content === undefined ? null : ofPerson(content, programme.by);
}

/** The workout the source names, for the person opening a room in the group; null when there is none for them. */
export async function workoutFor(deps: BookDeps, person: Person, groupId: string, source: WorkoutSource): Promise<RoomWorkout | null> {
  switch (source.type) {
    case 'library':
      return fromLibrary(deps, source.id);
    case 'book':
      return fromBook(deps, person, groupId, source.id.toLowerCase());
    case 'programme':
      return fromProgramme(deps, person, source.id.toLowerCase(), source.session);
  }
}
