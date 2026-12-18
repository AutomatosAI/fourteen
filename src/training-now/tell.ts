// Telling the group a workout has started (PRD-004 US-413; docs/api.md, Training now): one call, with
// nothing in it, and only when the person turned it on in some group where they share check-ins and
// have not stepped back. The server decides who is told, and asks the same again: what is read here
// only saves the call nobody needs. Nothing of the workout goes, and nothing waits for it: the caller
// (use-tell.ts) neither awaits it nor shows a failure. Pure over its ports.

import type { ApiClient } from '../api/client';
import type { Live } from '../session/generation';
import type { Sharing } from '../sharing/schemas';
import { trainingNowRoutes } from './routes';

export function tellTrainingNow(client: ApiClient): Promise<void> {
  return client.request(trainingNowRoutes.tell);
}

/** Whether a start is told in a group with these switches. */
export function tellsOnStart(sharing: Sharing | undefined): boolean {
  if (sharing === undefined) return false;
  return sharing.tellOnStart === true && sharing.checkIns && sharing.steppedBack !== true;
}

export type TellPorts = Readonly<{
  /** The person's groups. */
  groupIds: readonly string[];
  /** What the phone holds of a group's switches, without asking. */
  held: (groupId: string) => Sharing | undefined;
  /** The group's switches, asked of the server when what is held is old. */
  read: (groupId: string) => Promise<Sharing>;
  tell: () => Promise<void>;
  live: Live;
  /** A failure, for the log: the workout is the same either way. */
  failed: (error: unknown) => void;
}>;

async function readTells(groupId: string, ports: TellPorts): Promise<boolean> {
  try {
    return tellsOnStart(await ports.read(groupId));
  } catch (error) {
    ports.failed(error);
    return false;
  }
}

/** Whether some group is to be told: what the phone holds first, then the server's word. */
async function someGroupTells(ports: TellPorts): Promise<boolean> {
  const { groupIds, held } = ports;
  if (groupIds.some((id) => tellsOnStart(held(id)))) return true;
  const told = await Promise.all(groupIds.map((id) => readTells(id, ports)));
  return told.includes(true);
}

/** One start: at most one call. Never rejects. */
export async function tellOfStart(ports: TellPorts): Promise<void> {
  try {
    if ((await someGroupTells(ports)) && ports.live()) await ports.tell();
  } catch (error) {
    ports.failed(error);
  }
}
