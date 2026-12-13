// What the group screens show, worked out from the server's group (schemas.ts): how long an invite
// still works, who started the group, the members in the order the frame draws them, the owner's
// number for a target (the name and forfeit rules are src/lib/typed-names.ts) and the share text. Pure.

import type { ForfeitProblem } from '../lib/typed-names';
import { listInWords } from '../lib/words';
import { GROUP_MOST, type Group, type Invite, type Member } from './schemas';
import { INVITE_COPY, JOIN_COPY, START_COPY } from './strings';

export {
  FORFEIT_MOST,
  GROUP_NAME_MOST,
  forfeitProblem,
  forfeitToSend,
  groupNameProblem,
  type ForfeitProblem,
  type GroupNameProblem,
} from '../lib/typed-names';

const MS_PER_DAY = 24 * 60 * 60 * 1000;
/** A target the owner sets: digits only. */
const WHOLE_NUMBER = /^\d+$/;

/** Whole days the invite still works, counted up: a fresh 7-day invite reads as 7; 0 once gone. */
export function inviteDaysLeft(expiresAt: string, now: number): number {
  const left = Date.parse(expiresAt) - now;
  return Number.isNaN(left) || left <= 0 ? 0 : Math.ceil(left / MS_PER_DAY);
}

/** "Works for 7 days." and the like, for the invite as it stands. */
export function inviteLife(invite: Invite, now: number): string {
  return INVITE_COPY.life(inviteDaysLeft(invite.expiresAt, now));
}

/** The member who owns the group, if the list holds one. */
export function ownerOf(group: Group): Member | undefined {
  return group.members.find((member) => member.role === 'owner');
}

/** The members as the frame lists them (C-GS): the owner first, then by when they joined. */
export function membersInOrder(members: readonly Member[]): readonly Member[] {
  const rank = (member: Member) => (member.role === 'owner' ? 0 : 1);
  return [...members].sort(
    (a, b) => rank(a) - rank(b) || Date.parse(a.joinedAt) - Date.parse(b.joinedAt),
  );
}

/** True while the group has room for one more. */
export function hasRoom(group: Group): boolean {
  return group.members.length < GROUP_MOST;
}

/** The most a target may be (docs/api.md): 20 people × 92 days. */
export const TARGET_MOST = 1840;

/** The owner's number for a target, or null when what is typed is not a whole number 1 to 1840. */
export function targetToSend(typed: string): number | null {
  const text = typed.trim();
  if (!WHOLE_NUMBER.test(text)) return null;
  const value = Number(text);
  return value >= 1 && value <= TARGET_MOST ? value : null;
}

/**
 * Who is in a group Join shows (C-05): "Tom, Bob, Sean and Declan are in. Tom started it."; two read
 * "Tom and Bob are in."; the owner alone "Tom started it. No one else is in yet."; one other than the
 * owner "Bob is in. Tom started it."; no names given, the count.
 */
export function whoIsInLine(names: readonly string[], ownerName: string, people: number): string {
  const started = JOIN_COPY.startedIt(ownerName);
  if (names.length === 0) return `${JOIN_COPY.peopleIn(people)} ${started}`;
  if (names.length === 1) {
    return names[0] === ownerName
      ? JOIN_COPY.onlyOwner(ownerName)
      : `${JOIN_COPY.isIn(names[0] ?? '')} ${started}`;
  }
  return `${JOIN_COPY.areIn(listInWords(names))} ${started}`;
}

/** What a forfeit's problem says, or nothing when there is none. */
export function forfeitWords(problem: ForfeitProblem): string | undefined {
  if (problem === null) return undefined;
  return problem === 'long' ? START_COPY.forfeitTooLong : START_COPY.forfeitOneLine;
}

/** What the share sheet sends for an invite. */
export function inviteShareText(groupName: string, invite: Invite): string {
  return INVITE_COPY.shareText(groupName, invite.code, invite.link);
}
