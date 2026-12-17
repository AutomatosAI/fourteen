// Marking a big night and taking it back (PRD-004 US-403), over the phone's store and the server.
// "Just me" writes it down on the phone and sends nothing; only when a group was told of that same
// night is the telling taken back first, so nobody is left with a line about it. "Tell the group"
// tells the server first, and is written down once it was taken. Taking back a told night does the
// same; one kept to yourself goes from the phone alone. Pure over its ports: use-nights.ts wires
// them, and __tests__/big-nights-privacy.test.ts holds what is sent.

import type { ApiClient } from '../api/client';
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

/** Tells the group the client is aimed at. */
export async function tellGroup(
  ports: NightPorts,
  { date, kind }: MarkedNight,
  groupId: string,
): Promise<void> {
  await tellBigNight(ports.client, date, kind);
  const night: BigNight = { date, kind, told: 'group', groupId, at: ports.now() };
  ports.write(withNight(ports.read(), night, ports.today));
}

export async function takeBack(ports: NightPorts, date: string): Promise<boolean> {
  const sent = await untell(ports, date);
  ports.write(withoutNight(ports.read(), date));
  return sent;
}
