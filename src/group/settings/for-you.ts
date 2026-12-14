// What Group settings' "For you" needs from the server's group (C-GS; docs/api.md, Leaving a group):
// the words for who is leaving (the caller's role, the members and `nextOwner`, which only the
// owner is given) and, for the owner, the people they can remove (every current member but
// themselves, in the order the members card draws them). Pure.

import type { LeaveAsker } from '../../leaving/words';
import { membersInOrder } from '../group-view';
import type { Group, Member } from '../schemas';

/** The leave words' asker for this group: `nextOwner` null when the server named none. */
export function leaveAskerOf(group: Group): LeaveAsker {
  return {
    role: group.role,
    members: group.members,
    nextOwner: group.role === 'owner' ? (group.nextOwner ?? null) : null,
  };
}

/** Whom the caller may remove: the owner, anyone but themselves; a member, nobody. */
export function removableOf(group: Group): readonly Member[] {
  if (group.role !== 'owner') return [];
  return membersInOrder(group.members).filter((member) => !member.you);
}

/** The member a removal names, while they are still listed; null once they are gone. */
export function memberNamed(group: Group, memberId: string | null): Member | null {
  if (memberId === null) return null;
  return group.members.find((member) => member.memberId === memberId && !member.you) ?? null;
}
