// Training together for the tests (docs/api.md, "Train together"): a group whose members have agreed to the
// wording that names it, each with a push token, the calls of every route, the clock moved on, a room's
// stream read, and a second server over the same database.

import inject, { type InjectOptions, type Response as Injected } from 'light-my-request';
import { expect, vi } from 'vitest';

import { createApp } from '../../app.js';
import { SHARED_CONSENT_VERSION } from '../../consent/store.js';
import type { AppDeps } from '../../deps.js';
import { createRoomsHub, handlersOf, type RoomsHub } from '../../live/index.js';
import { ROOMS_CHANNEL, roomIdOf } from '../../live/channel.js';
import { createRoomAudience } from '../../together/live-view.js';
import { togetherAnswer, togetherNowAnswer, togetherToday, type TogetherToday, type TogetherView } from '../../together/schemas.js';
import { memberIdOf, putToken, tokenFor } from './actions.js';
import type { Harness, HarnessOptions } from './harness.js';
import type { Someone } from './people.js';
import { listenOn } from './pglite-listener.js';
import type { TestDb } from './pglite-db.js';
import { joinsNow, seasonGroup, setClock } from './season.js';

export const ROOMY: HarnessOptions = { tuning: { writeBurst: 500, personBurst: 1000 } };
export const SECOND = 1000;
export const MINUTE = 60 * SECOND;
export const HOUR = 60 * MINUTE;
export const NOON = '2027-01-12T12:00:00Z';

/** A workout of the library, as the migration that wrote it has it, and its title. */
export const LEGS = Object.freeze({ type: 'library', id: 'trainer-twenty-minute-legs-no-kit' });

export const later = (h: Harness, ms: number): void => setClock(h, new Date(h.clock.now.getTime() + ms).toISOString());

export type Mate = Someone & Readonly<{ name: string; memberId: string; push: string }>;

export async function agreedToShared(h: Harness, who: Someone): Promise<void> {
  const answer = await h.request({ method: 'POST', url: '/v1/consent', headers: who.headers, payload: { version: SHARED_CONSENT_VERSION } });
  expect(answer.statusCode).toBe(200);
}

async function mateOf(h: Harness, who: Someone, name: string): Promise<Mate> {
  await agreedToShared(h, who);
  const push = tokenFor(name.toLowerCase());
  expect((await putToken(h, who, push)).statusCode).toBe(204);
  return { ...who, name, push, memberId: await memberIdOf(h, who) };
}

/** Sam's group at `at`, and `names` joined to it a second apart, all agreed to 2027-06. */
export async function mates<const N extends readonly string[]>(h: Harness, names: N, at = NOON): Promise<Readonly<{ sam: Mate; rest: { [K in keyof N]: Mate } }>> {
  setClock(h, at);
  const { sam } = await seasonGroup(h);
  const owner = await mateOf(h, sam, 'Sam');
  const rest: Mate[] = [];
  for (const name of names) {
    later(h, SECOND);
    rest.push(await mateOf(h, await joinsNow(h, sam, name), name));
  }
  await h.idle();
  return { sam: owner, rest: rest as { [K in keyof N]: Mate } };
}

type Ask = (options: InjectOptions) => Promise<Injected>;

/** The routes, called on one server (the harness's own, or a second one over the same database). */
export function roomCalls(request: Ask) {
  const post = (who: Someone, url: string, payload?: object) =>
    request({ method: 'POST', url, headers: who.headers, ...(payload === undefined ? {} : { payload }) });
  return {
    open: (who: Someone, workout: object = LEGS, query = '') => post(who, `/v1/together${query}`, { workout }),
    now: (who: Someone, query = '') => request({ method: 'GET', url: `/v1/together/current${query}`, headers: who.headers }),
    join: (who: Someone, id: string) => post(who, `/v1/together/${id}/join`),
    start: (who: Someone, id: string) => post(who, `/v1/together/${id}/start`),
    says: (who: Someone, id: string, state: string, step: number) => post(who, `/v1/together/${id}/progress`, { state, step }),
    leaves: (who: Someone, id: string) => post(who, `/v1/together/${id}/leave`),
    live: (who: Someone, id: string) => request({ method: 'GET', url: `/v1/together/${id}/live`, headers: who.headers }),
  };
}

export type RoomCalls = ReturnType<typeof roomCalls>;

/** An answer's room, held to the contract's own schema. */
export function roomIn(answer: Injected, status: number): TogetherView {
  expect(answer.statusCode, answer.payload).toBe(status);
  return togetherAnswer.parse(answer.json()).together;
}

/** The group's room for the person, or null, held to the contract's own schema. */
export async function roomFor(calls: RoomCalls, who: Someone, query = ''): Promise<TogetherView | null> {
  const answer = await calls.now(who, query);
  expect(answer.statusCode, answer.payload).toBe(200);
  return togetherNowAnswer.parse(answer.json()).together;
}

export async function todayFor(h: Harness, who: Someone, query = ''): Promise<TogetherToday | null> {
  const answer = await h.request({ method: 'GET', url: `/v1/today${query}`, headers: who.headers });
  expect(answer.statusCode, answer.payload).toBe(200);
  return togetherToday.nullable().parse(answer.json<{ together: unknown }>().together);
}

/** Who is in a room as its reader sees it, as `Name state step`. */
export const peopleIn = (room: TogetherView | null): string[] => (room?.people ?? []).map((one) => `${one.member.displayName} ${one.state} ${one.step}`);

/** A 204, or the test fails with what came. */
export function took(answer: Injected): void {
  expect([answer.statusCode, answer.payload]).toEqual([204, '']);
}

/** Opened by the first, joined by the rest, and begun: the clock is at `startsAt`. */
export async function begun(h: Harness, calls: RoomCalls, opener: Someone, ...others: readonly Someone[]): Promise<string> {
  const { id } = roomIn(await calls.open(opener), 201);
  for (const who of others) roomIn(await calls.join(who, id), 200);
  took(await calls.start(opener, id));
  await h.idle();
  later(h, 5 * SECOND);
  return id;
}

/** The hubs of a server fed by the database's own notifications, the rooms' channel among them. */
export async function listensToRooms(db: TestDb, deps: AppDeps): Promise<() => Promise<void>> {
  if (deps.live === undefined) throw new Error('The harness has no live hubs.');
  const handlers = handlersOf(deps.live);
  const chat = await listenOn(db, handlers.notice);
  const stop = await db.pglite.listen(ROOMS_CHANNEL, (payload) => {
    const id = roomIdOf(payload);
    if (id !== null) handlers.room(id);
  });
  return async () => {
    await chat.stop();
    await stop();
  };
}

/** A second server over the same database: its own app, its own limits and its own streams. */
export function secondServer(h: Harness): Readonly<{ calls: RoomCalls; rooms: RoomsHub; deps: AppDeps }> {
  if (h.deps.live === undefined) throw new Error('The harness has no live hubs.');
  const audience = createRoomAudience({ rooms: h.deps.chat.together, blocks: h.deps.safety.blocks, now: h.deps.now });
  const rooms = createRoomsHub({ audience, log: h.deps.log, tuning: { coalesceMs: 1 } });
  const deps: AppDeps = { ...h.deps, live: { ...h.deps.live, rooms } };
  const app = createApp(deps);
  return { calls: roomCalls((options) => inject(app, options)), rooms, deps };
}

/** Lets the notifications and the hub's wake run. */
export const settle = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 40));

/** Opens the room's stream and waits until the hub holds it; `ended` is the answer, once it ends. */
export async function watches(calls: RoomCalls, rooms: RoomsHub, who: Someone, id: string): Promise<Readonly<{ ended: Promise<Injected> }>> {
  const before = rooms.size();
  const ended = calls.live(who, id);
  await vi.waitFor(() => expect(rooms.size()).toBe(before + 1));
  await settle();
  return { ended };
}

/** How many times a stream said `changed`; anything else in it but a keep-alive fails the test. */
export function timesChanged(answer: Injected): number {
  const blocks = answer.payload.split('\n\n').filter((block) => block !== '' && block !== ': keep');
  expect(new Set(blocks)).toEqual(new Set(['event: changed\ndata: {}']));
  return blocks.length;
}
