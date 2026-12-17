// The steps and distance boards (docs/api.md, Steps and distance shared), drawn as the weight board
// is: only while someone shares that kind with the group, only those people, in the server's order
// and ranks, each with the week's total in words ("41,300", "12.4 km"). Everyone else is simply not
// there: no "Not sharing" rows, no crown, no most improved. The app orders nothing and counts
// nothing (R6). Pure.

import { kilometres, wholeNumber } from '../health-more/words';
import type { BoardRow } from './board-view';
import type { ActivityKind, Boards } from './schemas';
import { BOARDS_COPY } from './strings';

/** A total in words: steps with their thousands marked, metres as kilometres. */
export function totalWords(kind: ActivityKind, total: number): string {
  return kind === 'steps' ? wholeNumber(total) : BOARDS_COPY.km(kilometres(total));
}

/** The board's rows; none while nobody shares it. A row naming no listed person is left out. */
export function activityRowsOf(boards: Boards, kind: ActivityKind): readonly BoardRow[] {
  const people = new Map(boards.people.map((person) => [person.memberId, person]));
  return (boards[kind]?.people ?? []).flatMap((entry) => {
    const person = people.get(entry.memberId);
    if (person === undefined) return [];
    return [
      {
        memberId: entry.memberId,
        name: entry.displayName ?? person.displayName,
        you: person.you,
        rank: entry.rank,
        value: entry.total,
        crown: null,
        crowns: null,
        improved: null,
        shown: totalWords(kind, entry.total),
      },
    ];
  });
}
