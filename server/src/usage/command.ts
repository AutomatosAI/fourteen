// The usage command (`npm run usage`, src/usage-cli.ts; PRD-004 US-418): the weekly totals as a table,
// for whoever can open the server's shell. No route reads them.
//
//   usage                the totals, every week
//   usage --weeks 12     weeks 1 to 12 only
//
// For each cohort (the Monday of the week its groups were started): the groups and people of its first
// counted week, then a line a week with the groups and people counted in it and the share of those
// people who had each mark. Last, every cohort together by week: the drop-off. Nothing printed holds
// an id or a name. Pure over its ports.

import type { TotalsStore, UsageRow } from './totals-store.js';

export type UsageCommandDeps = Readonly<{
  totals: Pick<TotalsStore, 'read'>;
  out: (line: string) => void;
  err: (line: string) => void;
}>;

export const USAGE = 'usage: npm run usage | npm run usage -- --weeks <1 to 999>';
export const NOTHING_COUNTED = 'No week has been counted yet.';
/** What a share is a share of, said under the table. */
export const OF_WHOM =
  'A share is of the people counted that week: those in the group when it was counted who had agreed to be counted and had not turned it off. Nobody else is in any figure here.';

/** Exit codes: 0 printed, 2 not understood. */
export const EXIT = Object.freeze({ ok: 0, usage: 2 });

const WEEKS = /^[1-9]\d{0,2}$/;
const HEADINGS = Object.freeze(['week', 'groups', 'people', 'opened', 'checked in', 'dry answer', 'coach']);

/** How many weeks to print (no limit with no argument), or null when the arguments are not understood. */
export function weeksAsked(argv: readonly string[]): number | null {
  if (argv.length === 0) return Number.MAX_SAFE_INTEGER;
  const [flag, value = ''] = argv;
  return argv.length === 2 && flag === '--weeks' && WEEKS.test(value) ? Number(value) : null;
}

const counted = (count: number, one: string, many: string): string => `${count} ${count === 1 ? one : many}`;
const share = (count: number, of: number): string => `${Math.round((100 * count) / of)}%`;

const lineOf = (cells: readonly string[]): string => `  ${cells.map((cell, index) => cell.padStart(HEADINGS[index]?.length ?? 0)).join('  ')}`;

function rowLine(row: Omit<UsageRow, 'cohort'>): string {
  const shares = [row.opened, row.checkedIn, row.answeredDry, row.usedCoach].map((count) => share(count, row.members));
  return lineOf([String(row.week), String(row.groups), String(row.members), ...shares]);
}

/** A block's heading, the table's headings and a line a week; none for a block with no week. */
function block(heading: string, rows: readonly Omit<UsageRow, 'cohort'>[]): string[] {
  return rows.length === 0 ? [] : [heading, lineOf(HEADINGS), ...rows.map(rowLine), ''];
}

function cohortBlock(cohort: string, rows: readonly UsageRow[]): string[] {
  const [first] = rows;
  if (first === undefined) return [];
  const from = first.week === 1 ? '' : `, first counted in week ${first.week}`;
  return block(`Started in the week of ${cohort}: ${counted(first.groups, 'group', 'groups')}, ${counted(first.members, 'person', 'people')}${from}`, rows);
}

function together(week: number, rows: readonly UsageRow[]): Omit<UsageRow, 'cohort'> {
  const total = (of: (row: UsageRow) => number): number => rows.reduce((sum, row) => sum + of(row), 0);
  return {
    week,
    groups: total((row) => row.groups),
    members: total((row) => row.members),
    opened: total((row) => row.opened),
    checkedIn: total((row) => row.checkedIn),
    answeredDry: total((row) => row.answeredDry),
    usedCoach: total((row) => row.usedCoach),
  };
}

/** The whole report, a line an entry. */
export function reportOf(all: readonly UsageRow[], weeks: number): string[] {
  const rows = all.filter((row) => row.week <= weeks);
  if (rows.length === 0) return [NOTHING_COUNTED];
  const cohorts = [...new Set(rows.map((row) => row.cohort))].sort();
  const numbers = [...new Set(rows.map((row) => row.week))].sort((a, b) => a - b);
  const everyCohort = numbers.map((week) => together(week, rows.filter((row) => row.week === week)));
  return [
    ...cohorts.flatMap((cohort) => cohortBlock(cohort, rows.filter((row) => row.cohort === cohort))),
    ...block('Every group together, by week since it was started', everyCohort),
    OF_WHOM,
  ];
}

/** Runs the command and answers its exit code. */
export async function runUsageCommand(argv: readonly string[], deps: UsageCommandDeps): Promise<number> {
  const weeks = weeksAsked(argv);
  if (weeks === null) {
    deps.err(USAGE);
    return EXIT.usage;
  }
  for (const line of reportOf(await deps.totals.read(), weeks)) deps.out(line);
  return EXIT.ok;
}
