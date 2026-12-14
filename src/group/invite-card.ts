// The invite card's words (C-19, PRD 6.11): the group's name, the inviter's own numbers the group
// already sees (their dry days this season when they are doing them, and their sessions), their
// initial and name, and the code. A number not known yet is left out, never guessed; with none,
// the line is "Join me." alone. Nothing private (no streak, no weight) is ever on it. Pure.

import { APP_NAME } from '../brand/strings';
import { initialOf } from '../lib/words';
import { INVITE_CARD_COPY } from './strings';

export type InviteCardInput = Readonly<{
  groupName: string;
  name: string;
  code: string;
  /** The inviter's dry days this season; null when not doing them or not known. */
  dryDays: number | null;
  /** The inviter's sessions this season; null when not known. */
  sessions: number | null;
}>;

export type InviteCardWords = Readonly<{
  mark: string;
  tag: string;
  group: string;
  line: string;
  initial: string;
  name: string;
  code: string;
  label: string;
}>;

/** "15 days dry, 9 sessions in. Join me.", or as much of it as is known. */
export function inviteCardLine(dryDays: number | null, sessions: number | null): string {
  const parts = [
    dryDays === null ? null : INVITE_CARD_COPY.dryDays(dryDays),
    sessions === null ? null : INVITE_CARD_COPY.sessions(sessions),
  ].filter((part): part is string => part !== null);
  return parts.length === 0
    ? INVITE_CARD_COPY.joinMe
    : `${parts.join(', ')}. ${INVITE_CARD_COPY.joinMe}`;
}

export function inviteCardWords(input: InviteCardInput): InviteCardWords {
  const line = inviteCardLine(input.dryDays, input.sessions);
  return {
    mark: APP_NAME,
    tag: INVITE_CARD_COPY.tag,
    group: input.groupName,
    line,
    initial: initialOf(input.name),
    name: input.name,
    code: input.code,
    label: INVITE_CARD_COPY.label(input.groupName, line, input.name, input.code),
  };
}
