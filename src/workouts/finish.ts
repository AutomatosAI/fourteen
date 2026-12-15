// The workout's finish (PRD-002 US-204): it offers the check-in through the existing call and its
// rules (docs/api.md POST /v1/check-ins): the type, and the minutes it really took (pauses left
// out). Under 20 minutes it says it does not count for the week, and why, and sends nothing (the
// server refuses one). A day that takes no check-in now (before the season, or closed), or that
// has a session already, says so instead of offering (one a day; a Health check-in for the same
// day later takes the place of this one, on the server). The day is the phone's date of the
// start, as Today's checkInDays name them; the server works out the day itself. Pure.

import type { ManualCheckIn } from '../today/api';
import { MINUTES_FEWEST, MINUTES_MOST } from '../today/check-in';
import type { CheckInType, Today } from '../today/schemas';
import { localDateOf } from '../lib/local-day';
import { minutesTaken, type Player } from './player';

export type FinishOffer =
  | Readonly<{ kind: 'short'; minutes: number }>
  | Readonly<{ kind: 'notADay'; minutes: number }>
  | Readonly<{ kind: 'already'; minutes: number }>
  | Readonly<{ kind: 'offer'; minutes: number; startedAt: string }>;

export function finishOffer(player: Player, today: Today | undefined): FinishOffer {
  const minutes = Math.min(MINUTES_MOST, minutesTaken(player));
  if (minutes < MINUTES_FEWEST) return { kind: 'short', minutes };
  const startedAt = new Date(player.startedAt).toISOString();
  if (today === undefined) return { kind: 'offer', minutes, startedAt };
  const day = localDateOf(new Date(player.startedAt));
  if (!today.checkInDays.includes(day)) return { kind: 'notADay', minutes };
  const had = today.week?.days.some((each) => each.date === day && each.session) ?? false;
  return had ? { kind: 'already', minutes } : { kind: 'offer', minutes, startedAt };
}

/** What the finish sends: the start, the minutes taken and the type the person picked. */
export function finishSession(
  offer: Extract<FinishOffer, { kind: 'offer' }>,
  type: CheckInType,
): ManualCheckIn {
  return { startedAt: offer.startedAt, minutes: offer.minutes, type };
}
