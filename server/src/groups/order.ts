// The one order a group's current members are listed in, by the group answer (groups/store.ts) and
// the join preview's names (invites/store.ts): by when they joined, so the owner, who made the
// group, comes first; the owner first again on a tie, then the membership's id. Takes `m` as the
// members table's alias.

export const MEMBER_ORDER = "m.joined_at, (m.role = 'owner') DESC, m.id";
