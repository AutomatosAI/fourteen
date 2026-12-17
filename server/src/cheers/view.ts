// Cheers as a reader sees them on the timeline (docs/api.md, "Cheers"): a line about a friend (a
// check-in, a challenge done, a plan, a book line, a week planned, a big night) carries `cheers: { count, you, by }`. A cheer by
// a person the reader blocked, or who blocked the reader, is not shown or counted to them. The
// cheers are read for the page's lines after what the reader may see is decided (chat/visible.ts).

import type { AppDeps } from '../deps.js';
import type { Item, MemberRef, Roster } from '../chat/items.js';
import type { View } from '../chat/visible.js';
import type { PersonId } from '../people/ids.js';

/** The line types a cheer can be on, when the line names a member. */
export const CHEERED_TYPES: ReadonlySet<string> = new Set(['check_in', 'challenge_done', 'plan', 'book', 'week_planned', 'big_night']);

export type Cheers = Readonly<{ count: number; you: boolean; by: readonly MemberRef[] }>;

export type CheerReader = Readonly<{ personId: PersonId; roster: Roster; view: View }>;

/** Whether a line of this type, naming this member (or none), takes cheers. */
export const takesCheers = (type: string, memberId: string | null): boolean => CHEERED_TYPES.has(type) && memberId !== null;

const namesMember = (item: Item): boolean => {
  if (item.kind !== 'event') return false;
  const member = item.data.member;
  return takesCheers(item.type, typeof member === 'object' && member !== null ? 'member' : null);
};

/** What the reader sees of the cheers of a line, from who cheered it. */
export function cheersFor(reader: CheerReader, cheerers: readonly string[]): Cheers {
  const me = reader.roster.memberOfPerson(reader.personId)?.memberId ?? null;
  const shown = cheerers.filter((memberId) => !reader.view.apart.has(memberId));
  return { count: shown.length, you: me !== null && shown.includes(me), by: shown.map((memberId) => reader.roster.member(memberId)) };
}

/** The items with their cheers. */
export async function withCheers(deps: Pick<AppDeps, 'chat'>, reader: CheerReader, items: readonly Item[]): Promise<Item[]> {
  const ids = items.filter(namesMember).map((item) => item.id);
  if (ids.length === 0) return [...items];
  const cheers = await deps.chat.cheers.cheersOn(ids);
  return items.map((item) => {
    const cheerers = item.kind === 'event' ? cheers.get(item.id) : undefined;
    return item.kind === 'event' && cheerers !== undefined ? { ...item, data: { ...item.data, cheers: cheersFor(reader, cheerers) } } : item;
  });
}
