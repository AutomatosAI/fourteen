// The workout's finish (PRD-002 US-204): it offers the check-in through the existing call and its
// rules (docs/api.md POST /v1/check-ins): the type, and the minutes it really took (pauses left
// out). Under 20 minutes it says it does not count for the week, and why, and sends nothing (the
// server refuses one). Otherwise it offers the check-in, read from the finished workout alone, so
// the offer cannot change under the person while it is sent or after: the server decides the day
// (the phone and the group may be in different zones), says when the day takes none (the refusal's
// words, src/today/refusals.ts), and answers with the check-in already there when the day has one
// (said as "already", wasAdded). Pure.

import type { ManualCheckIn } from '../today/api';
import { MINUTES_FEWEST, MINUTES_MOST, wasAdded } from '../today/check-in';
import type { CheckIn, CheckInType } from '../today/schemas';
import { CHECK_IN_COPY } from '../today/strings';
import { minutesTaken, type Player } from './player';
import { FINISH_COPY } from './strings';

export type FinishOffer =
  | Readonly<{ kind: 'short'; minutes: number }>
  | Readonly<{ kind: 'offer'; minutes: number; startedAt: string }>;

export function finishOffer(player: Player): FinishOffer {
  const minutes = Math.min(MINUTES_MOST, minutesTaken(player));
  if (minutes < MINUTES_FEWEST) return { kind: 'short', minutes };
  return { kind: 'offer', minutes, startedAt: new Date(player.startedAt).toISOString() };
}

/** What the finish sends: the start, the minutes taken and the type the person picked. */
export function finishSession(
  offer: Extract<FinishOffer, { kind: 'offer' }>,
  type: CheckInType,
): ManualCheckIn {
  return { startedAt: offer.startedAt, minutes: offer.minutes, type };
}

export type FinishPorts = Readonly<{
  send: (session: ManualCheckIn) => Promise<CheckIn>;
  /** False once the person it was sent for has left the phone (src/session/generation.ts). */
  live: () => boolean;
  say: (words: string) => void;
  /** Leaves the finish, when it is still on screen. */
  leave: () => void;
  putAway: () => void;
}>;

export type FinishSent = Readonly<{ ok: true }> | Readonly<{ ok: false; error: unknown }>;

/**
 * Sends the check-in. Once the server keeps it (or answers with the one already there) the person
 * is told, the finish is left and the workout is put away, whether or not the finish is still on
 * screen: nothing here hangs on a component. A refusal keeps the workout, to try again. When the
 * person has signed out meanwhile, the answer changes nothing on the phone: it is not theirs now.
 */
export async function sendFinish(session: ManualCheckIn, ports: FinishPorts): Promise<FinishSent> {
  let kept: CheckIn;
  try {
    kept = await ports.send(session);
  } catch (error) {
    return { ok: false, error };
  }
  if (!ports.live()) return { ok: true };
  ports.say(wasAdded(session, kept) ? FINISH_COPY.checkedIn : CHECK_IN_COPY.already);
  ports.leave();
  ports.putAway();
  return { ok: true };
}
