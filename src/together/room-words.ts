// What the room's page says of where things stand, and who wrote its workout. Pure.

import { BOOK_COPY } from '../book/strings';
import { COACH_NAME } from '../coaches/strings';
import type { Begin, Phase } from './room-view';
import type { Room } from './schemas';
import { ROOM_COPY } from './strings';

function waitingWords(room: Room): string {
  if (room.by === null) return ROOM_COPY.waitingForSomeone;
  return room.by.you ? ROOM_COPY.waitingYou : ROOM_COPY.waitingFor(room.by.displayName);
}

/** Where things stand, by the part of the room; anything else has started. */
const PHASE_WORDS: Readonly<Partial<Record<Phase, string>>> = Object.freeze({
  too_late: ROOM_COPY.tooLate,
  countdown: ROOM_COPY.countingDown,
  ended_mine: ROOM_COPY.finishedIt,
  over: ROOM_COPY.over,
});

export function statusWords(room: Room, phase: Phase, begin: Begin['kind']): string {
  if (phase === 'going' && begin === 'put_away') return ROOM_COPY.putAway;
  if (phase === 'going' && begin === 'finished') return ROOM_COPY.finishedIt;
  const waiting = phase === 'waiting' || (phase === 'joinable' && room.state === 'waiting');
  return waiting ? waitingWords(room) : (PHASE_WORDS[phase] ?? ROOM_COPY.begun);
}

/** A coach's words carry the AI caption; the app's own say so; a person's say nothing. */
export function writerWords({ writer }: Room): string | null {
  if (writer === 'trainer' || writer === 'chef') return BOOK_COPY.writtenByAi(COACH_NAME[writer]);
  return writer === 'app' ? BOOK_COPY.fromApp : null;
}
