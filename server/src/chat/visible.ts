// What one member may see of the group's timeline (docs/api.md, "What the group sees" and "Block").
// The reads stay shared (one read of the room for the whole group, one table of lines); this is the
// filter after them, per reader:
//
// - another member's check-in lines, while that member does not share check-ins;
// - in a crown or round-up line, only the members on the score board now (sharing both): a crown
//   left with no holder is not shown, as the boards work the crown out live;
// - every message and event line of a person the reader blocked (any membership they had in the
//   group), and the quote of one of their messages, shown as hidden (`replyHidden`).
//
// - PRD-002's lines (a book line, a plan, a challenge done) of a person the reader blocked or who
//   blocked the reader; a plan or a challenge done of another member who does not share check-ins.
// - PRD-009's: a `dinners_shared` line as a book line is; in a `together` line, only the people the
//   reader may see (no block between the two, and not one who keeps check-ins private), and no line
//   with fewer than two left, nor one whose workout is someone's a block keeps from the reader.
//
// Whether a group's news mark counts a line is the same reading in SQL (groups/several.ts): change both.
//
// The reader's own lines are always theirs to see. A coach's message is never hidden: a coach's
// reply to a blocked person is the coach's.

import type { AppDeps } from '../deps.js';
import { onScoreBoardOf, sharingOf } from '../groups/sharing.js';
import type { GroupState } from '../groups/store.js';
import type { PersonId } from '../people/ids.js';
import { NOTHING_BLOCKED } from '../safety/blocks-store.js';
import type { EventLine } from './events-store.js';
import type { MessageItem } from './items.js';
import { peopleKept } from './shared-data.js';

export type View = Readonly<{
  /** Every membership in the group of a person the reader blocked. */
  blockedMembers: ReadonlySet<string>;
  /** The messages those memberships posted. */
  blockedPosts: ReadonlySet<string>;
  /** Other current members who do not share check-ins. */
  privateCheckIns: ReadonlySet<string>;
  /** Current members, the reader included, who are off the score board (not sharing both). */
  offBoard: ReadonlySet<string>;
  /** Every membership in the group of a person the reader blocked or who blocked the reader. */
  apart: ReadonlySet<string>;
}>;

/** PRD-002's, PRD-004's and PRD-009's lines about a member: none shows between two people when one blocked the other. */
export const EVERY_DAY_LINES: ReadonlySet<string> = new Set(['book', 'plan', 'challenge_done', 'week_planned', 'big_night', 'dinners_shared']);
/** Lines about a member's training: none shows to others while the member does not share check-ins
 * (the database's chat_line_shown names the same four: migrations' fourteen-week-ahead-lines). */
const TRAINING_LINES: ReadonlySet<string> = new Set(['check_in', 'plan', 'challenge_done', 'week_planned']);

export const SEES_ALL: View = Object.freeze({
  blockedMembers: NOTHING_BLOCKED.members,
  blockedPosts: NOTHING_BLOCKED.posts,
  privateCheckIns: new Set<string>(),
  offBoard: new Set<string>(),
  apart: new Set<string>(),
});

/** What the person may see in the group now. */
export async function viewFor(deps: Pick<AppDeps, 'safety'>, state: GroupState, personId: PersonId): Promise<View> {
  const blocked = await deps.safety.blocks.viewOf(personId, state.id);
  const apart = await deps.safety.blocks.apartIn(personId, state.id);
  const privateCheckIns = state.members
    .filter((member) => member.personId !== personId && !sharingOf(member).checkIns)
    .map((member) => member.memberId);
  const offBoard = state.members.filter((member) => !onScoreBoardOf(member)).map((member) => member.memberId);
  return {
    blockedMembers: blocked.members,
    blockedPosts: blocked.posts,
    privateCheckIns: new Set(privateCheckIns),
    offBoard: new Set(offBoard),
    apart,
  };
}

/** A crown or round-up line cut to the members on the score board now; a crown with none left is
 * not shown. Any other line is passed on as it is. */
function boardLineSeenAs(view: View, line: EventLine): EventLine | null {
  if (line.type === 'crown') {
    const holders = line.data.holders.filter((holder) => !view.offBoard.has(holder));
    if (holders.length === 0) return null;
    return holders.length === line.data.holders.length ? line : { ...line, data: { ...line.data, holders } };
  }
  if (line.type === 'round_up') {
    const people = line.data.people.filter((row) => !view.offBoard.has(row.memberId));
    return people.length === line.data.people.length ? line : { ...line, data: { ...line.data, people } };
  }
  return line;
}

/** A `together` line cut to the people the reader may see trained; null with fewer than two of them, or when its title is the words of someone apart from the reader. */
function togetherSeenAs(view: View, line: Extract<EventLine, Readonly<{ type: 'together' }>>): EventLine | null {
  if (line.data.wordsBy !== undefined && view.apart.has(line.data.wordsBy)) return null;
  const data = peopleKept(line.data, (id) => !view.apart.has(id) && !view.privateCheckIns.has(id));
  if (data === null) return null;
  return data === line.data ? line : { ...line, data };
}

/** The line as the reader sees it, or null when they may not see it. */
export function seenAs(view: View, line: EventLine): EventLine | null {
  if (line.type === 'crown' || line.type === 'round_up') return boardLineSeenAs(view, line);
  if (line.type === 'together') return togetherSeenAs(view, line);
  if (line.memberId === null) return line;
  if (view.blockedMembers.has(line.memberId)) return null;
  if (EVERY_DAY_LINES.has(line.type) && view.apart.has(line.memberId)) return null;
  return TRAINING_LINES.has(line.type) && view.privateCheckIns.has(line.memberId) ? null : line;
}

/** True when the reader may not see the line. */
export function hidesLine(view: View, line: EventLine): boolean {
  return seenAs(view, line) === null;
}

/** True when the reader may not see the message: it is by someone they blocked. */
export function hidesMessage(view: View, item: MessageItem): boolean {
  return item.author?.type === 'member' && view.blockedMembers.has(item.author.memberId);
}

/** The message as the reader sees it: the quote hidden when it is of a blocked person's message. */
export function quotedFor(view: View, item: MessageItem): MessageItem {
  const replyHidden = item.replyTo !== null && view.blockedPosts.has(item.replyTo);
  return replyHidden === item.replyHidden ? item : { ...item, replyHidden };
}
