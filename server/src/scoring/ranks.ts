// Ranks, the crown, most improved and last place. Pure.
//
// A board is in order of value, highest first. Equal values share a rank and the next rank skips
// (1, 1, 3). Within a rank the order is by display name (case and accents aside, then the
// memberId, so two people of one name keep one order).
//
// The crown of a final week goes to its highest score; a tie shares it; a week in which everybody
// scored 0 gives none. Most improved is the biggest rise on the week before; a tie names each; no
// rise, no name. Last place is the lowest season score; a tie names each.

export type Entry = Readonly<{ memberId: string; displayName: string; value: number }>;
export type Ranked = Readonly<{ memberId: string; value: number; rank: number }>;
export type Crown = Readonly<{ week: number; holders: readonly string[]; score: number }>;

const collator = new Intl.Collator('en', { sensitivity: 'base' });

export function byName(a: Entry, b: Entry): number {
  const named = collator.compare(a.displayName, b.displayName);
  if (named !== 0) return named;
  if (a.memberId === b.memberId) return 0;
  return a.memberId < b.memberId ? -1 : 1;
}

/** A board: highest first, ranks shared on a tie (1, 1, 3), a rank in name order. */
export function rankedOf(entries: readonly Entry[]): Ranked[] {
  const ordered = [...entries].sort((a, b) => b.value - a.value || byName(a, b));
  return ordered.map((entry) => ({
    memberId: entry.memberId,
    value: entry.value,
    rank: 1 + entries.filter((other) => other.value > entry.value).length,
  }));
}

/** The entries with the highest value, in name order. */
function topOf(entries: readonly Entry[]): Entry[] {
  const top = Math.max(...entries.map((entry) => entry.value));
  return entries.filter((entry) => entry.value === top).sort(byName);
}

/** The crown of one final week, or null when nobody scored. */
export function crownOf(week: number, scores: readonly Entry[]): Crown | null {
  if (scores.length === 0) return null;
  const holders = topOf(scores);
  const score = holders[0]?.value ?? 0;
  return score > 0 ? { week, holders: holders.map((entry) => entry.memberId), score } : null;
}

/** Who rose most on the week before, by how much: empty when nobody rose. */
export function mostImprovedOf(
  current: readonly Entry[],
  previous: ReadonlyMap<string, number>,
): ReadonlyMap<string, number> {
  const rises = current.flatMap((entry) => {
    const before = previous.get(entry.memberId);
    return before === undefined ? [] : [{ ...entry, value: entry.value - before }];
  });
  if (rises.length === 0) return new Map();
  const best = topOf(rises);
  return (best[0]?.value ?? 0) > 0 ? new Map(best.map((entry) => [entry.memberId, entry.value])) : new Map();
}

/** The lowest value's holders, in name order. */
export function lastPlaceOf(entries: readonly Entry[]): string[] {
  if (entries.length === 0) return [];
  const bottom = Math.min(...entries.map((entry) => entry.value));
  return entries
    .filter((entry) => entry.value === bottom)
    .sort(byName)
    .map((entry) => entry.memberId);
}
