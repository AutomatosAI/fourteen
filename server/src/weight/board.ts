// The weight board in GET /v1/boards (docs/api.md, "Share as percent"). Pure.
//
// It lists the current members who share a percent in the current season, the lowest figure that
// counts first (the biggest drop), ranked as any board: equal figures share a rank and the next
// skips (1, 1, 3), a rank in name order. Everyone else is simply not there, and a member who has
// stepped back is not there either (groups/sharing.ts). Null when nobody is on it. It never scores:
// no crown, no most improved, no push, no line, nothing sent to Automatos.

import { weightShownOf, type SharingOfMember } from '../groups/sharing.js';
import { rankedOf } from '../scoring/ranks.js';
import { percentOf } from './counts.js';
import type { Shared } from './store.js';

export type BoardMember = SharingOfMember & Readonly<{ memberId: string; displayName: string }>;

export type WeightRow = Readonly<{ memberId: string; displayName: string; counts: number; rank: number }>;
export type WeightBoard = Readonly<{ people: readonly WeightRow[] }> | null;

export function weightBoardOf(shared: readonly Shared[], members: readonly BoardMember[]): WeightBoard {
  const byId = new Map(members.filter(weightShownOf).map((member) => [member.memberId, member]));
  const entries = shared.flatMap((share) => {
    const member = byId.get(share.memberId);
    // the lowest figure first: ranked by its drop, highest first
    return member === undefined ? [] : [{ memberId: share.memberId, displayName: member.displayName, value: -share.counts }];
  });
  if (entries.length === 0) return null;
  const names = new Map(entries.map((entry) => [entry.memberId, entry.displayName]));
  return {
    people: rankedOf(entries).map((row) => ({
      memberId: row.memberId,
      displayName: names.get(row.memberId) ?? '',
      counts: percentOf(-row.value),
      rank: row.rank,
    })),
  };
}
