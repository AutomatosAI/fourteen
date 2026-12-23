// Ticks on a group's list waiting to be sent (PRD-009 US-904; docs/api.md, "A group's dinners"). A
// tick is kept on the phone, in the encrypted store, with the group, the week, the thing and the
// moment it was made; one a thing, the later one. It is sent at once, and with no signal when the
// phone can next reach the server, also after the app was closed. The server keeps the latest `at`.
// Only what the server will never take is dropped. Sending is single-flight and reads the box again
// after each send, so a tick made meanwhile goes in the same run. Leaving the session empties the
// store (src/session/leave.ts), leaving a group drops its ticks, and work that resolves after the
// person left writes nothing. The ticks on a person's own list are not these (src/dinners), and are
// never sent. Pure over its box.

import { z } from 'zod';

import { isApiError, isEraseInProgress } from '../api/errors';
import type { MemberRef } from '../group/member-ref';
import { currentGeneration, type Live } from '../session/generation';
import { liftsAt } from '../together/limit';
import type { ListItem } from './schemas';

export const TICKS_OUTBOX_KEY = 'fourteen.group-dinners.ticks-waiting';

/** Room for every line of two weeks in five groups. */
const WAITING_MOST = 1000;

const WaitingTickSchema = z.object({
  owner: z.string().min(1),
  groupId: z.string().min(1),
  week: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  itemId: z.string().min(1),
  ticked: z.boolean(),
  at: z.string().datetime({ offset: true }),
});
export type WaitingTick = z.infer<typeof WaitingTickSchema>;

export const WaitingTicksSchema = z.array(WaitingTickSchema).max(WAITING_MOST);

/** Where the waiting ticks are (use-ticks.ts: the encrypted store). */
export type TickBox = Readonly<{
  get: () => readonly WaitingTick[];
  set: (next: readonly WaitingTick[]) => void;
}>;

const sameLine = (a: WaitingTick, b: WaitingTick) =>
  a.owner === b.owner && a.groupId === b.groupId && a.week === b.week && a.itemId === b.itemId;

const after = (one: string, other: string) => Date.parse(one) > Date.parse(other);

/** When the server last had a line changed; a server that names no untick says only of its tick. */
const changedOf = (item: ListItem): string | null => item.changedAt ?? item.ticked?.at ?? null;

/** The list with this tick; a later one already waiting for the thing stands. */
export function withTick(list: readonly WaitingTick[], entry: WaitingTick): readonly WaitingTick[] {
  if (list.some((each) => sameLine(each, entry) && after(each.at, entry.at))) return list;
  return [...list.filter((each) => !sameLine(each, entry)), entry].slice(-WAITING_MOST);
}

/** The list without the one sent: a newer tick of the same thing stays. */
function without(list: readonly WaitingTick[], sent: WaitingTick): readonly WaitingTick[] {
  return list.filter((each) => !(sameLine(each, sent) && each.at === sent.at));
}

export function withoutGroup(
  list: readonly WaitingTick[],
  groupId: string,
): readonly WaitingTick[] {
  return list.filter((each) => each.groupId !== groupId);
}

/** The person's waiting ticks for one group's week, by the thing's id. */
export function waitingFor(
  list: readonly WaitingTick[],
  owner: string | null,
  groupId: string,
  week: string,
): ReadonlyMap<string, WaitingTick> {
  return new Map(
    list
      .filter((each) => each.owner === owner && each.groupId === groupId && each.week === week)
      .map((each) => [each.itemId, each]),
  );
}

function withWaiting(item: ListItem, entry: WaitingTick, you: MemberRef | null): ListItem {
  const changed = changedOf(item);
  if (changed !== null && !after(entry.at, changed)) return item;
  if (!entry.ticked) return { ...item, ticked: null };
  // ticked already: the first person's name stays, as the server keeps it
  return { ...item, ticked: item.ticked ?? { member: you, at: entry.at } };
}

/** The server's list as it will stand once what waits has gone. */
export function overlaid(
  items: readonly ListItem[],
  waiting: ReadonlyMap<string, WaitingTick>,
  you: MemberRef | null,
): readonly ListItem[] {
  return items.map((item) => {
    const entry = waiting.get(item.id);
    return entry === undefined ? item : withWaiting(item, entry, you);
  });
}

/**
 * The moment of a tick: the phone's clock, but never at or before the change it answers, which the
 * person had on screen (a phone whose clock is slow would otherwise lose).
 */
export function stampAt(nowMs: number, shownAt: string | null): string {
  const floor = shownAt === null ? 0 : Date.parse(shownAt) + 1;
  return new Date(Math.max(nowMs, floor)).toISOString();
}

const latestOf = (...moments: readonly (string | null | undefined)[]) =>
  moments.reduce<string | null>(
    (latest, each) => (each && (latest === null || after(each, latest)) ? each : latest),
    null,
  );

/** What a tap on a line, as it is shown, says. `lastAt`: when this phone last tapped it. */
export function tickFor(
  item: ListItem,
  lastAt: string | null,
  nowMs: number,
): Pick<WaitingTick, 'ticked' | 'at'> {
  const at = stampAt(nowMs, latestOf(changedOf(item), lastAt));
  return { ticked: item.ticked === null, at };
}

export type Line = Pick<WaitingTick, 'owner' | 'groupId' | 'week'>;

/**
 * Keeps a tap in the box. For as long as the app is open it remembers when each line was last
 * tapped: a server before `changedAt` says nothing of when a line was unticked, so the tap after an
 * untick must not be older than it.
 */
export function createTapper(box: TickBox) {
  let last: ReadonlyMap<string, string> = new Map();
  return (on: Line, item: ListItem, nowMs: number): void => {
    const name = `${on.owner} ${item.id}`;
    const waiting = waitingFor(box.get(), on.owner, on.groupId, on.week).get(item.id);
    const tap = tickFor(item, latestOf(last.get(name), waiting?.at), nowMs);
    last = new Map([...last, [name, tap.at]]);
    box.set(withTick(box.get(), { ...on, itemId: item.id, ...tap }));
  };
}

type Verdict = 'taken' | 'gone' | 'consent' | 'kept';

function verdictOf(error: unknown): Verdict {
  if (!isApiError(error)) return 'kept';
  // the server took it and answered something this version cannot show
  if (error.kind === 'invalid_response') return 'taken';
  if (error.code === 'shared_consent_required' || error.code === 'consent_required') {
    return 'consent';
  }
  if (isEraseInProgress(error)) return 'kept';
  return [400, 403, 404, 409].includes(error.status ?? 0) ? 'gone' : 'kept';
}

export type TickPorts = Readonly<{
  box: TickBox;
  owner: string;
  send: (entry: WaitingTick) => Promise<ListItem>;
  /** The server answered the line as it now stands. */
  sent: (entry: WaitingTick, item: ListItem) => void | Promise<void>;
  /** The line or the dinners are not there for this person now: read them again. */
  gone: (entry: WaitingTick) => void | Promise<void>;
  live: Live;
}>;

/** `done`: nothing left to try; `kept`: the server was not reached; `consent`: the wording first. */
export type Run = Readonly<{ ended: 'done' | 'kept' | 'consent' }>;

/** Sends one; null to go on, else how the run ended. */
async function sendOne(ports: TickPorts, entry: WaitingTick): Promise<Run['ended'] | null> {
  const { box, live } = ports;
  try {
    const item = await ports.send(entry);
    if (!live()) return 'done';
    // the list takes the answer before the tick leaves the box, so it never blinks off between
    await ports.sent(entry, item);
    if (!live()) return 'done';
    box.set(without(box.get(), entry));
  } catch (error) {
    if (!live()) return 'done';
    const verdict = verdictOf(error);
    if (verdict === 'kept' || verdict === 'consent') return verdict;
    box.set(without(box.get(), entry));
    await ports.gone(entry);
  }
  return null;
}

async function sendAll(ports: TickPorts): Promise<Run> {
  const tried = new Set<string>();
  const nameOf = (each: WaitingTick) => `${each.groupId} ${each.week} ${each.itemId} ${each.at}`;
  while (ports.live()) {
    const next = ports.box
      .get()
      .find((each) => each.owner === ports.owner && !tried.has(nameOf(each)));
    if (next === undefined) break;
    tried.add(nameOf(next));
    const ended = await sendOne(ports, next);
    if (ended !== null) return { ended };
  }
  return { ended: 'done' };
}

/** The ports, telling when the server's limit lets the next one through. */
function telling(ports: TickPorts, limited: (until: number) => void): TickPorts {
  const send = (entry: WaitingTick) =>
    ports.send(entry).catch((error: unknown) => {
      const until = liftsAt(error, Date.now());
      if (until !== null) limited(until);
      throw error;
    });
  return { ...ports, send };
}

/**
 * A send asked for while one runs joins it, within a session. After a 429 nothing goes until the
 * limit lifts: the list is read every few seconds, and each read asks for a send.
 */
export function createTickSender() {
  let held: Readonly<{ generation: number; until: number }> | null = null;
  let running: Readonly<{ generation: number; run: Promise<Run> }> | null = null;
  return (ports: TickPorts): Promise<Run> => {
    const generation = currentGeneration();
    if (running !== null && running.generation === generation) return running.run;
    if (held?.generation === generation && Date.now() < held.until) {
      return Promise.resolve({ ended: 'kept' });
    }
    const limited = (until: number) => (held = { generation, until });
    const run = sendAll(telling(ports, limited)).finally(() => {
      if (running?.run === run) running = null;
    });
    running = { generation, run };
    return run;
  };
}
