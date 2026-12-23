// A group's list worked out (docs/api.md, "A group's dinners"): the lines the dinners' own shopping
// list gives, what a replace keeps of the ones before, and the list and each line as one reader sees
// them. Pure.

import type { Roster } from '../chat/items.js';
import { AISLES, type Dinners } from './content.js';
import type { SharedDinners, SharedLine } from './group-store.js';
import type { GroupDinnersView, ListItem } from './shared-schemas.js';

/** The memberIds in a block with the reader, either way. */
export type Apart = ReadonlySet<string>;

export type OwnLine = Readonly<{ aisle: (typeof AISLES)[number]; item: string; amount: string | null }>;

/** The dinners' own lines of the list, in the order they were written. */
export function ownLinesOf(content: Dinners): OwnLine[] {
  return content.shopping.flatMap(({ aisle, items }) => items.map(({ item, amount }) => ({ aisle, item, amount })));
}

export type Replacement = Readonly<{
  /** Lines of before that stay, with their id and tick, at their new place. */
  moved: readonly Readonly<{ id: string; place: number }>[];
  fresh: readonly Readonly<{ place: number; line: OwnLine }>[];
  /** Lines of before that the new dinners no longer have. */
  gone: readonly string[];
}>;

const keyOf = (line: OwnLine): string => JSON.stringify([line.aisle, line.item, line.amount]);

/** What a replace does to the dinners' own lines: one of before stays for one of the new with the same
 * aisle, item and amount. What people added is not touched. */
export function replacementOf(before: readonly SharedLine[], next: readonly OwnLine[]): Replacement {
  const own = before.filter((line) => line.addedBy === null);
  const start: Replacement = { moved: [], fresh: [], gone: [] };
  const planned = next.reduce((plan, line, place) => {
    const taken = new Set(plan.moved.map((one) => one.id));
    const same = own.find((one) => !taken.has(one.id) && keyOf(one) === keyOf(line));
    return same === undefined
      ? { ...plan, fresh: [...plan.fresh, { place, line }] }
      : { ...plan, moved: [...plan.moved, { id: same.id, place }] };
  }, start);
  const staying = new Set(planned.moved.map((one) => one.id));
  return { ...planned, gone: own.filter((line) => !staying.has(line.id)).map((line) => line.id) };
}

/** A line as the reader sees it; a tick by someone gone, or apart from the reader, has no name. */
export function listItemOf(line: SharedLine, roster: Roster, apart: Apart): ListItem {
  const ticker = line.tickedBy === null || apart.has(line.tickedBy) ? null : roster.member(line.tickedBy);
  return {
    id: line.id,
    aisle: line.aisle,
    item: line.item,
    amount: line.amount,
    ticked: line.ticked && line.tickAt !== null ? { member: ticker, at: line.tickAt.toISOString() } : null,
    changedAt: line.tickAt?.toISOString() ?? null,
    addedBy: line.addedBy === null ? null : roster.member(line.addedBy),
  };
}

/** Whether the reader has this line: not one added by someone apart from them. */
export const readsLine = (line: SharedLine, apart: Apart): boolean => line.addedBy === null || !apart.has(line.addedBy);

const orderOf = (a: SharedLine, b: SharedLine): number =>
  AISLES.indexOf(a.aisle) - AISLES.indexOf(b.aisle) ||
  Number(a.addedBy !== null) - Number(b.addedBy !== null) ||
  a.place - b.place;

/** The list the reader reads: by aisle, the dinners' own first, then what was added, earliest first. */
export const linesRead = (lines: readonly SharedLine[], apart: Apart): SharedLine[] =>
  lines.filter((line) => readsLine(line, apart)).sort(orderOf);

export function groupDinnersViewOf(shared: SharedDinners, roster: Roster, apart: Apart): GroupDinnersView {
  return {
    id: shared.id,
    week: shared.week,
    by: roster.member(shared.sharerId),
    writer: shared.by,
    content: shared.content,
    list: linesRead(shared.lines, apart).map((line) => listItemOf(line, roster, apart)),
  };
}

/** The texts a report of the dinners keeps, for this reader. The reports store cuts them at its own length,
 * which a full week is over: so what people added comes first, then each night's title and note, then the
 * dinners' own list, and the steps and ingredients last. */
export function reportTextsOf(shared: SharedDinners, apart: Apart): string {
  const lines = linesRead(shared.lines, apart);
  const wordsOf = (some: readonly SharedLine[]): string[] => some.flatMap((line) => [line.item, line.amount ?? '']);
  const added = wordsOf(lines.filter((line) => line.addedBy !== null));
  const own = wordsOf(lines.filter((line) => line.addedBy === null));
  const heads = shared.content.nights.flatMap(({ recipe }) => [recipe.title, recipe.note ?? '']);
  const recipes = shared.content.nights.flatMap(({ recipe }) => [
    ...recipe.steps,
    ...recipe.ingredients.flatMap((one) => [one.item, one.amount ?? '']),
  ]);
  return [...added, ...heads, ...own, ...recipes].filter((text) => text !== '').join('\n');
}
