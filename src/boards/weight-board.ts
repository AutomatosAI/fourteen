// The boards to choose from, and the weight board (US-303), as the other boards are drawn: only while someone shares a percent
// (`weight` not null), only those people, in the server's order and ranks, each with the figure
// that counts ("−1.6%"). Everyone else is simply not there: no "Not sharing" rows, no crown, no
// most improved. The app orders nothing and counts nothing (R6). Pure.

import { activityRowsOf } from './activity-board';
import { MEASURE_WORDS, rowsOf, type BoardRow } from './board-view';
import type { ActivityKind, Boards, Measure, Period, Shown } from './schemas';
import { BOARDS_COPY } from './strings';
import { percentWords } from '../weight/percent';

const ACTIVITY_KINDS: readonly ActivityKind[] = Object.freeze(['steps', 'distance']);

/** The boards with no week or season of their own: they list only those who share, never score. */
export function isShareBoard(shown: Shown): shown is 'weight' | ActivityKind {
  return shown === 'weight' || shown === 'steps' || shown === 'distance';
}

/** The boards to choose from: the three, then Weight, Steps and Distance while someone shares each. */
export function shownChoices(boards: Boards): readonly Readonly<{ value: Shown; label: string }>[] {
  const three = (['score', 'sessions', 'dryDays'] as const).map((value: Measure) => ({
    value,
    label: MEASURE_WORDS[value],
  }));
  const weight =
    boards.weight == null ? [] : [{ value: 'weight' as const, label: BOARDS_COPY.weight }];
  const activity = ACTIVITY_KINDS.filter((kind) => boards[kind] != null).map((kind) => ({
    value: kind,
    label: kind === 'steps' ? BOARDS_COPY.steps : BOARDS_COPY.distance,
  }));
  return [...three, ...weight, ...activity];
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

/** The board chosen; Weight, Steps or Distance falls back to Score once nobody shares it. */
export function shownOf(boards: Boards, shown: Shown): Shown {
  if (shown === 'weight') return boards.weight == null ? 'score' : shown;
  if (shown === 'steps' || shown === 'distance') return boards[shown] == null ? 'score' : shown;
  return shown;
}

/** The rows of the board chosen. */
export function shownRows(boards: Boards, period: Period, shown: Shown): readonly BoardRow[] {
  if (shown === 'weight') return weightRowsOf(boards);
  if (shown === 'steps' || shown === 'distance') return activityRowsOf(boards, shown);
  return rowsOf(boards, period, shown);
}
