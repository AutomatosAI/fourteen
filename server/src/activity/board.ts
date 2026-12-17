// The steps and distance boards in GET /v1/boards (docs/api.md, "Steps and distance shared"). Pure.
//
// Each lists the current members who share that kind with the group, by their total for the board's
// week, highest first, ranked as any board: equal totals share a rank and the next skips (1, 1, 3),
// a rank in name order. A member who shares it and has sent nothing this week is there with 0.
// Everyone else is simply not there, and a member who has stepped back is not there either
// (groups/sharing.ts). Null when nobody is on it. It never scores: no crown, no most improved, no
// push, no line, nothing sent to Automatos or to a coach.

import { weightShownOf } from '../groups/sharing.js';
import { rankedOf } from '../scoring/ranks.js';
import type { BoardMember } from '../weight/board.js';
import type { SharedTotal } from './store.js';

export type ActivityRow = Readonly<{ memberId: string; displayName: string; total: number; rank: number }>;
export type ActivityBoard = Readonly<{ week: string; people: readonly ActivityRow[] }> | null;

export function activityBoardOf(week: string, shared: readonly SharedTotal[], members: readonly BoardMember[]): ActivityBoard {
  const byId = new Map(members.filter(weightShownOf).map((member) => [member.memberId, member]));
  const entries = shared.flatMap((share) => {
    const member = byId.get(share.memberId);
    return member === undefined ? [] : [{ memberId: share.memberId, displayName: member.displayName, value: share.total }];
  });
  if (entries.length === 0) return null;
  const names = new Map(entries.map((entry) => [entry.memberId, entry.displayName]));
  return {
    week,
    people: rankedOf(entries).map((row) => ({
      memberId: row.memberId,
      displayName: names.get(row.memberId) ?? '',
      total: row.value,
      rank: row.rank,
    })),
  };
}
