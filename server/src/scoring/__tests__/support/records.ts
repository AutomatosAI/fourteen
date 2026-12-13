// Records for the scoring's tests, made by hand: January 2027 in Lisbon (UTC+0 all January), a
// person's dry answers and check-ins by date, and an instant on the group's clocks.

import type { GroupInput, SeasonInput } from '../../group.js';
import type { Answer, CheckIn, PersonRecord, TargetsFrom } from '../../person.js';

export const LISBON = 'Europe/Lisbon';

export const JANUARY: SeasonInput = Object.freeze({
  startsOn: '2027-01-01',
  endsOn: '2027-01-31',
  forfeit: 'Last place cooks dinner on 1 February.',
  sessionsTarget: null,
  dryDaysTarget: null,
});

/** An instant in Lisbon in January (UTC+0): `at('2027-01-17', '21:30')`. */
export function at(date: string, time = '10:00'): Date {
  return new Date(`${date}T${time}:00.000Z`);
}

export function dryOf(answers: Readonly<Record<string, Answer>>): PersonRecord['dry'] {
  return new Map(Object.entries(answers).map(([date, answer]) => [date, { answer, answeredAt: at(date, '21:30') }]));
}

export function sessionsOf(dates: readonly string[], source: CheckIn['source'] = 'health'): PersonRecord['checkIns'] {
  return new Map(
    dates.map((date) => [date, { date, startedAt: at(date, '07:00'), minutes: 40, type: 'run' as const, source }]),
  );
}

/** Every date from the 1st to the `last` of January 2027. */
export function january(first: number, last: number): string[] {
  return Array.from({ length: last - first + 1 }, (_, index) => `2027-01-${String(first + index).padStart(2, '0')}`);
}

export type PersonParts = Readonly<{
  memberId: string;
  displayName?: string;
  joinedOn?: string;
  targets?: readonly TargetsFrom[];
  dry?: Readonly<Record<string, Answer>>;
  sessions?: readonly string[];
}>;

export function personOf(parts: PersonParts): PersonRecord {
  return {
    memberId: parts.memberId,
    displayName: parts.displayName ?? parts.memberId,
    joinedAt: at(parts.joinedOn ?? '2026-12-20', '09:00'),
    targets: parts.targets ?? [],
    dry: dryOf(parts.dry ?? {}),
    checkIns: sessionsOf(parts.sessions ?? []),
  };
}

export function groupOf(now: Date, people: readonly PersonParts[], season: SeasonInput = JANUARY): GroupInput {
  return { season, zone: LISBON, now, people: people.map(personOf) };
}

/** Every day of the dates answered dry. */
export function allDry(dates: readonly string[]): Record<string, Answer> {
  return Object.fromEntries(dates.map((date) => [date, 'dry' as const]));
}
