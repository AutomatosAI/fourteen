// What is ticked on the week's shopping list (PRD-004 US-404): one entry in the encrypted store on
// this phone, holding whose it is, and for each week the items ticked by their keys
// (shopping.ts). It is never sent: no request, query key, cache entry or log line carries it
// (__tests__/ticks-privacy.test.ts), and leaving empties the store (src/session/leave.ts). A list
// that changes loses the ticks of the items no longer on it; a week gone by is dropped. Pure.

import { z } from 'zod';

import { addDays } from '../lib/calendar';
import { SHOPPING_MOST } from './content';
import { isMonday } from './week';

export const TICKS_STORAGE_KEY = 'fourteen.dinners.ticks';

/** A week's ticks stay this long after its Monday: the week itself, and the one after. */
const KEPT_DAYS = 14;

export const TicksSchema = z
  .object({
    owner: z.string().min(1),
    weeks: z.record(z.string(), z.array(z.string()).max(SHOPPING_MOST)),
  })
  .nullable();
export type Ticks = z.infer<typeof TicksSchema>;

const NONE: ReadonlySet<string> = new Set();

/** The keys ticked for the week; none for someone else's entry. */
export function ticksFor(ticks: Ticks, owner: string | null, week: string): ReadonlySet<string> {
  if (ticks === null || owner === null || ticks.owner !== owner) return NONE;
  const kept = Object.hasOwn(ticks.weeks, week) ? ticks.weeks[week] : undefined;
  return kept === undefined ? NONE : new Set(kept);
}

type Change = Readonly<{ owner: string; week: string; today: string }>;

/** The week's ticks set to these; the weeks gone by go. */
function withWeek(ticks: Ticks, change: Change, keys: readonly string[]): Ticks {
  const weeks = ticks?.owner === change.owner ? ticks.weeks : {};
  const kept = Object.entries(weeks).filter(
    ([week]) => week !== change.week && isMonday(week) && addDays(week, KEPT_DAYS) > change.today,
  );
  const now = keys.length === 0 ? [] : [[change.week, [...keys]] as [string, string[]]];
  return { owner: change.owner, weeks: Object.fromEntries([...kept, ...now]) };
}

/** One item ticked or unticked; `list` is every key on the list now. */
export function toggled(
  ticks: Ticks,
  change: Change & Readonly<{ key: string; list: readonly string[] }>,
): Ticks {
  const was = ticksFor(ticks, change.owner, change.week);
  const wanted = (key: string) => (key === change.key ? !was.has(key) : was.has(key));
  return withWeek(ticks, change, change.list.filter(wanted));
}

/** The week's list starts again with nothing ticked. */
export function cleared(ticks: Ticks, change: Change): Ticks {
  return withWeek(ticks, change, []);
}
