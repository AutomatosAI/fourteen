// Marking a big night and taking it back (PRD-004 US-403), over the phone's store and the server.
// "Just me" writes it down on the phone and sends nothing; only when a group was told of that same
// night is the telling taken back first, so nobody is left with a line about it. "Tell the group"
// is written down as told before the server is asked, and what was there before comes back only when
// the server refuses it: after a lost answer (no signal, a timeout, a server error) the line may be
// in the chat, so the night stays told and can be taken back. Taking back a told night asks the
// server first; one kept to yourself goes from the phone alone. Pure over its ports: use-nights.ts wires
// them, and __tests__/big-nights-privacy.test.ts holds what is sent.

import type { ApiClient } from '../api/client';
import { isApiError } from '../api/errors';
import { takeBackBigNight, tellBigNight } from './api';
import type { BigNightKind } from './kinds';
import { nightOn, withNight, withoutNight, type BigNight } from './nights';

export type NightPorts = Readonly<{
  client: ApiClient;
  read: () => readonly BigNight[];
  write: (nights: readonly BigNight[]) => void;
  today: string;
  now: () => number;
}>;

export type MarkedNight = Readonly<{ date: string; kind: BigNightKind }>;

/** Takes the telling back, when a group was told; answers whether the server was asked. */
async function untell(ports: NightPorts, date: string): Promise<boolean> {
  if (nightOn(ports.read(), date)?.told !== 'group') return false;
  await takeBackBigNight(ports.client, date);
  return true;
}

/** Answers whether the server was asked anything: only to take back what a group was told. */
export async function keepToMyself(
  ports: NightPorts,
  { date, kind }: MarkedNight,
): Promise<boolean> {
  const sent = await untell(ports, date);
  const night: BigNight = { date, kind, told: 'you', groupId: null, at: ports.now() };
  ports.write(withNight(ports.read(), night, ports.today));
  return sent;
}

const REFUSED_FROM = 400;
const REFUSED_BELOW = 500;
/** The server gave up waiting: nothing is known of what it did. */
const TIMED_OUT = 408;

/** The server answered no, so nothing was told; any other failure leaves that unknown. */
function isRefusal(error: unknown): boolean {
  const status = isApiError(error) ? (error.status ?? 0) : 0;
  return status >= REFUSED_FROM && status < REFUSED_BELOW && status !== TIMED_OUT;
}

/** What the phone had on that date before a telling the server refused. */
function putBack(ports: NightPorts, date: string, before: BigNight | null): void {
  const nights = ports.read();
  ports.write(
    before === null ? withoutNight(nights, date) : withNight(nights, before, ports.today),
  );
}

/** Tells the group the client is aimed at. */
export async function tellGroup(
  ports: NightPorts,
  { date, kind }: MarkedNight,
  groupId: string,
): Promise<void> {
  const before = nightOn(ports.read(), date);
  const writeTold = () => {
    const night: BigNight = { date, kind, told: 'group', groupId, at: ports.now() };
    ports.write(withNight(ports.read(), night, ports.today));
  };
  writeTold();
  try {
    await tellBigNight(ports.client, date, kind);
  } catch (error) {
    if (isRefusal(error)) putBack(ports, date, before);
    else writeTold(); // again: a read of the told ones may have ended meanwhile, without it
    throw error;
  }
  writeTold();
}

export async function takeBack(ports: NightPorts, date: string): Promise<boolean> {
  const sent = await untell(ports, date);
  ports.write(withoutNight(ports.read(), date));
  return sent;
}
