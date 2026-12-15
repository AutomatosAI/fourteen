// Photos in the group chat as rows (US-209): a photo line (a member's photo, with their words
// under it) and a check-in that carries a photo (its line, then the photo). Both name the member
// (a report and a block name them, the delete is the owner's) and the item (a report names it).
// A message's picture rides on the message's row (withPicture). Pure.

import type { CheerView } from '../cheers/view';
import type { PhotoRef } from '../photos/schemas';
import type { ChatItem } from './schemas';

type EventItem = Extract<ChatItem, { kind: 'event' }>;
type MessageItem = Extract<ChatItem, { kind: 'message' }>;

export type PhotoRow = Readonly<{
  kind: 'photo';
  key: string;
  /** The timeline item's id (a report names it). */
  itemId: string;
  /** 'post': a photo line; 'checkIn': a check-in's line with its photo. */
  shape: 'post' | 'checkIn';
  memberId: string;
  name: string;
  you: boolean;
  photo: PhotoRef;
  /** A photo line's words, or the check-in's line; null for a photo line with no words. */
  text: string | null;
  time: string;
  /** The cheers of a friend's check-in (US-207); null for a photo line and the person's own. */
  cheer: CheerView | null;
}>;

/** A line's words, its time and the cheer it offers. */
export type LineOf = Readonly<{ text: string | null; time: string; cheer: CheerView | null }>;

/** The row for a photo line or a check-in with a photo; null for any other item. */
export function photoRow(item: EventItem, line: LineOf): PhotoRow | null {
  if (item.type === 'photo') {
    const { member, photo, caption } = item.data;
    return {
      kind: 'photo',
      key: item.id,
      itemId: item.id,
      shape: 'post',
      memberId: member.memberId,
      name: member.displayName,
      you: member.you,
      photo,
      text: caption ?? null,
      time: line.time,
      cheer: null,
    };
  }
  if (item.type !== 'check_in' || item.data.photo === null || item.data.photo === undefined) {
    return null;
  }
  const { member, photo } = item.data;
  return {
    kind: 'photo',
    key: item.id,
    itemId: item.id,
    shape: 'checkIn',
    memberId: member.memberId,
    name: member.displayName,
    you: member.you,
    photo,
    ...line,
  };
}

/** A message's picture for its row: only what it has (no key at all for a message without). */
export function withPicture(item: MessageItem): Readonly<{ photo?: PhotoRef; photoGone?: true }> {
  if (item.photo !== null && item.photo !== undefined) return { photo: item.photo };
  return item.photoGone === true ? { photoGone: true } : {};
}
