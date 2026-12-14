// The words to confirm leaving, by who is asking (US-119): a member's days and check-ins go and
// what they wrote stays; the owner with others is told who takes over (the group answer's
// `nextOwner`, docs/api.md); the last member is told the group and its chat go with them. And the
// words for a refusal of leaving or removing. Pure.

import { isApiError, userMessage } from '../api/errors';
import { LEAVING_COPY, LEAVING_REFUSALS } from './strings';

/** What the leave words need of the group: the caller's role, its members and the next owner. */
export type LeaveAsker = Readonly<{
  role: 'owner' | 'member';
  members: readonly Readonly<{ memberId: string; displayName: string; you: boolean }>[];
  /** For the owner, who becomes owner if they leave now; null when they are the last member. */
  nextOwner: string | null | undefined;
}>;

export type LeaveCase = 'member' | 'ownerWithOthers' | 'last';

/** Which of the three it is. An owner alone, or with no next owner named, is the last one. */
export function leaveCase(asker: LeaveAsker): LeaveCase {
  const others = asker.members.filter((member) => !member.you);
  if (others.length === 0) return 'last';
  if (asker.role !== 'owner') return 'member';
  return asker.nextOwner ? 'ownerWithOthers' : 'last';
}

/** The words to confirm leaving. */
export function leaveWords(asker: LeaveAsker): string {
  switch (leaveCase(asker)) {
    case 'member':
      return LEAVING_COPY.member;
    case 'last':
      return LEAVING_COPY.last;
    case 'ownerWithOthers': {
      const next = asker.members.find((member) => member.memberId === asker.nextOwner);
      // a next owner the members do not list (an answer read between two changes): the member who
      // joined first after the owner, as the server picks, so the words still name someone real
      const name = next?.displayName ?? asker.members.find((each) => !each.you)?.displayName ?? '';
      return LEAVING_COPY.ownerWithOthers(name);
    }
  }
}

const WORDS: Readonly<Record<string, string>> = Object.freeze({
  no_group: LEAVING_REFUSALS.noGroup,
  owner_only: LEAVING_REFUSALS.ownerOnly,
  member_not_found: LEAVING_REFUSALS.memberNotFound,
});

/** What to show for a failed leave or remove: a named code's words, else the taxonomy's. */
export function leavingRefusal(error: unknown): string {
  const code = isApiError(error) ? error.code : undefined;
  return (code !== undefined && WORDS[code]) || userMessage(error);
}
