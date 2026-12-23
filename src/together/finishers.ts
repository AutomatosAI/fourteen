// Who did it, at the end (PRD-009 US-903): each who finished with their minutes, in the order they
// joined, and who is still going while the room goes on. Pure.

import { listInWords } from '../lib/words';
import { nameOf } from './room-view';
import type { Room } from './schemas';
import { MARK_COPY } from './strings';

export type Finisher = Readonly<{ key: string; name: string; minutes: string; said: string }>;

export function finishersOf(room: Room): readonly Finisher[] {
  return room.people.flatMap((person) => {
    if (person.state !== 'done' || person.minutes === null) return [];
    const name = nameOf(person);
    const said = MARK_COPY.said(name, MARK_COPY.minutesSaid(person.minutes));
    return [
      { key: person.member.memberId, name, minutes: MARK_COPY.minutes(person.minutes), said },
    ];
  });
}

/** The others still on their way, in words; null when none is, or the room is over. */
export function stillGoing(room: Room): string | null {
  if (room.state === 'over') return null;
  const names = room.people
    .filter((person) => !person.member.you)
    .filter((person) => person.state === 'going' || person.state === 'paused')
    .map(nameOf);
  return names.length === 0 ? null : listInWords(names);
}
