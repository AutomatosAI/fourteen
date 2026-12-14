// Where a tap on a push goes (docs/api.md, Push): the server writes every push's words and the app
// adds nothing; the app only reads its `data` ({ kind, groupId, id? }, parsed with zod; anything
// else is ignored) against the person's current group. A push for that group opens the group chat
// at its item, or at the newest page when it names none; a push for a group the person is no
// longer in (they left, were removed, or are in none) goes nowhere. Pure: usePushTaps (use-push.ts)
// listens, and PushTaps.tsx opens the chat with the answer.

import { PushDataSchema, type PushData } from './schemas';

export type TapTarget =
  | Readonly<{ kind: 'chat_item'; itemId: string }>
  | Readonly<{ kind: 'chat_newest' }>
  | Readonly<{ kind: 'nowhere' }>;

const NOWHERE: TapTarget = Object.freeze({ kind: 'nowhere' });
const NEWEST: TapTarget = Object.freeze({ kind: 'chat_newest' });

/** A push's data as the contract has it; null for anything else. */
export function pushDataOf(data: unknown): PushData | null {
  const read = PushDataSchema.safeParse(data);
  return read.success ? read.data : null;
}

/** Where a tap goes, for the person's current group's id (null when they are in none). */
export function tapTarget(data: unknown, currentGroupId: string | null): TapTarget {
  const push = pushDataOf(data);
  if (push === null || currentGroupId === null || push.groupId !== currentGroupId) return NOWHERE;
  return push.id === undefined ? NEWEST : Object.freeze({ kind: 'chat_item', itemId: push.id });
}
