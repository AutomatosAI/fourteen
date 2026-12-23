// The workout a room is opened with, read by the server itself (docs/api.md, POST /v1/together): one of
// the library's, one in the caller's own book or in the room's group's as they see it (book/view.ts:
// nothing of a person either of the two blocked), or a session of a programme of their own. Anything else,
// a recipe among them, is null, and the caller is told only that there is no such workout.

import type { Content } from '../book/content.js';
import type { Writer } from '../book/store.js';
import { groupBookFor, type BookDeps } from '../book/view.js';
import type { Person } from '../people/store.js';
import type { WorkoutSource } from './schemas.js';
import type { RoomWorkout, WordsBy } from './store.js';

/** Who opens the room, and in which group. */
export type Opener = Readonly<{ person: Person; groupId: string; memberId: string }>;

const ofPerson = (content: Content, writer: Writer | null, wordsBy: WordsBy): RoomWorkout | null =>
  content.kind === 'workout' ? { content, writer, checkIn: null, wordsBy } : null;

const openersOwn = ({ person, memberId }: Opener): WordsBy => ({ personId: person.id, memberId });

async function fromBook(deps: BookDeps, opener: Opener, id: string): Promise<RoomWorkout | null> {
  const { person, groupId } = opener;
  const own = await deps.chat.book.itemOf(id);
  if (own?.personId === person.id) return ofPerson(own.content, own.by, openersOwn(opener));
  const book = await groupBookFor(deps, person, { groupId, write: false });
  const shared = book?.items.find((item) => item.id === id);
  if (shared === undefined || shared.sharedMemberId === null) return null;
  return ofPerson(shared.content, shared.by, { personId: shared.personId, memberId: shared.sharedMemberId });
}

async function fromLibrary(deps: BookDeps, id: string): Promise<RoomWorkout | null> {
  const item = await deps.chat.bookLibrary.one(id);
  return item?.kind === 'workout' ? { content: item.content, writer: item.by, checkIn: item.checkIn, wordsBy: null } : null;
}

async function fromProgramme(deps: BookDeps, opener: Opener, id: string, session: number): Promise<RoomWorkout | null> {
  const programme = (await deps.chat.programmes.mine(opener.person.id)).find((one) => one.id === id);
  const content = programme?.content.sessions[session];
  return programme === undefined || content === undefined ? null : ofPerson(content, programme.by, openersOwn(opener));
}

/** The workout the source names, for the person opening a room in the group; null when there is none for them. */
export async function workoutFor(deps: BookDeps, opener: Opener, source: WorkoutSource): Promise<RoomWorkout | null> {
  switch (source.type) {
    case 'library':
      return fromLibrary(deps, source.id);
    case 'book':
      return fromBook(deps, opener, source.id.toLowerCase());
    case 'programme':
      return fromProgramme(deps, opener, source.id.toLowerCase(), source.session);
  }
}
