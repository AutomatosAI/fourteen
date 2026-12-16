// The weight board (US-303), as the other boards are drawn: only while someone shares a percent
// (`weight` not null), only those people, in the server's order and ranks, each with the figure
// that counts ("−1.6%"). Everyone else is simply not there: no "Not sharing" rows, no crown, no
// most improved. The app orders nothing and counts nothing (R6). Pure.

import { MEASURE_WORDS, rowsOf, type BoardRow } from './board-view';
import type { Boards, Measure, Period, Shown } from './schemas';
import { BOARDS_COPY } from './strings';
import { percentWords } from '../weight/percent';

/** The boards to choose from: the three, and Weight while someone shares. */
export function shownChoices(boards: Boards): readonly Readonly<{ value: Shown; label: string }>[] {
  const three = (['score', 'sessions', 'dryDays'] as const).map((value: Measure) => ({
    value,
    label: MEASURE_WORDS[value],
  }));
  return boards.weight == null ? three : [...three, { value: 'weight', label: BOARDS_COPY.weight }];
}

/** The weight board's rows; none while nobody shares. A row naming no listed person is left out. */
export function weightRowsOf(boards: Boards): readonly BoardRow[] {
  const people = new Map(boards.people.map((person) => [person.memberId, person]));
  return (boards.weight?.people ?? []).flatMap((entry) => {
    const person = people.get(entry.memberId);
    if (person === undefined) return [];
    return [
      {
        memberId: entry.memberId,
        name: entry.displayName ?? person.displayName,
        you: person.you,
        rank: entry.rank,
        value: entry.counts,
        crown: null,
        crowns: null,
        improved: null,
        shown: percentWords(entry.counts),
      },
    ];
  });
}

/** The board chosen; Weight falls back to Score once nobody shares. */
export function shownOf(boards: Boards, shown: Shown): Shown {
  return shown === 'weight' && boards.weight == null ? 'score' : shown;
}

/** The rows of the board chosen. */
export function shownRows(boards: Boards, period: Period, shown: Shown): readonly BoardRow[] {
  return shown === 'weight' ? weightRowsOf(boards) : rowsOf(boards, period, shown);
}
