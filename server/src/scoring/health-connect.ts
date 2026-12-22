// The group's records without what was read from Health Connect: what a coach's facts are worked out
// from (docs/api.md, "What a mentioned coach is given"). Pure. A check-in read from Health Connect is
// taken out; one that took a typed check-in's place gives the typed one back, since a check-in typed
// by hand is the coaches' to know. Everything else is as it was: what the group sees is never cut.
//
// With nothing to take out, the very same list or input comes back, so a caller can tell at no cost
// (`===`) that there is nothing to leave out, and gives the facts as they are.

import type { CheckIn, PersonRecord } from './person.js';

/** The check-in as a coach may know it: itself, the typed one it replaced, or none. */
export function checkInForCoach(checkIn: CheckIn): CheckIn | null {
  if (checkIn.origin !== 'health_connect') return checkIn;
  return checkIn.typed === undefined ? null : { date: checkIn.date, ...checkIn.typed, source: 'manual' };
}

function personWithout(person: PersonRecord): PersonRecord {
  const all = [...person.checkIns];
  if (!all.some(([, checkIn]) => checkIn.origin === 'health_connect')) return person;
  const kept = all.flatMap(([day, checkIn]) => {
    const given = checkInForCoach(checkIn);
    return given === null ? [] : [[day, given] as const];
  });
  return { ...person, checkIns: new Map(kept) };
}

/** The people's records without what Health Connect gave. */
export function peopleForCoach(people: readonly PersonRecord[]): readonly PersonRecord[] {
  const cut = people.map(personWithout);
  return cut.every((person, index) => person === people[index]) ? people : cut;
}

/** A group's (or a team's) input without what Health Connect gave. */
export function inputForCoach<T extends Readonly<{ people: readonly PersonRecord[] }>>(input: T): T {
  const people = peopleForCoach(input.people);
  return people === input.people ? input : { ...input, people };
}
