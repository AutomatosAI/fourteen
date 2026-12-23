// The book as a person sees it (docs/api.md, "The book"): their own items, and the group's, which are
// the items current members shared, less those of a person the reader blocked or who blocked the
// reader. Who added an item is named as the chat names a member. `shared` and `addedBy` are about
// the group asked for; `sharedIn` (the person's own items only) lists every group an item is in.

import type { MemberRef, Roster } from '../chat/items.js';
import type { Reader } from '../chat/timeline.js';
import type { AppDeps } from '../deps.js';
import type { Person } from '../people/store.js';
import { inGroupOrRefuse } from '../routes/chat.js';
import type { GroupAsk } from '../routes/which-group.js';
import { REPORT_WORDS_MAX } from '../safety/reports-store.js';
import { textsOf, type Content } from './content.js';
import type { RecipePicture, WorkoutPicture } from './picture-schemas.js';
import { pictureIn, type PictureFinder } from './pictures-of.js';
import type { BookItem, Writer } from './store.js';

export type BookItemView = Readonly<{
  id: string;
  content: Content;
  by: Writer | null;
  shared: boolean;
  addedBy: MemberRef | null;
  createdAt: string;
  /** Its picture (docs/api.md, "The book"), or null. */
  picture: RecipePicture | WorkoutPicture | null;
  /** The person's own items: the groups each is shared in. */
  sharedIn?: readonly string[];
}>;

export type GroupBook = Readonly<{ reader: Reader; items: readonly BookItem[] }>;

export type BookDeps = Pick<AppDeps, 'chat' | 'coaches' | 'groups' | 'now' | 'safety'>;

/** One of the person's own items: as any item, with the groups it is shared in. */
export function mineViewOf(item: BookItem, roster: Roster | null, pictures: PictureFinder): BookItemView {
  return { ...itemViewOf(item, roster, pictures), sharedIn: item.sharedIn };
}

/** An item as the app reads it; `addedBy` is named from the group's roster, when there is one. */
export function itemViewOf(item: BookItem, roster: Roster | null, pictures: PictureFinder): BookItemView {
  const shared = item.sharedMemberId !== null;
  return {
    id: item.id,
    content: item.content,
    by: item.by,
    shared,
    addedBy: shared && roster !== null ? roster.member(item.sharedMemberId) : null,
    createdAt: item.createdAt.toISOString(),
    picture: pictureIn(pictures, item.content),
  };
}

/** The book of the group the ask means as the person sees it, or null when they are in no group. */
export async function groupBookFor(deps: BookDeps, person: Person, ask: GroupAsk): Promise<GroupBook | null> {
  if ((await deps.groups.membershipOf(person.id)) === null) return null;
  const { reader } = await inGroupOrRefuse(deps, person, ask);
  const items = await deps.chat.book.inGroup(reader.groupId);
  return { reader, items: items.filter((item) => item.sharedMemberId === null || !reader.view.apart.has(item.sharedMemberId)) };
}

/** The words a report of an item keeps: every text in it, one a line. */
export function reportWordsOf(content: Content): string {
  const words = textsOf(content)
    .filter((text) => text !== '')
    .join('\n');
  return [...words].slice(0, REPORT_WORDS_MAX).join('');
}
