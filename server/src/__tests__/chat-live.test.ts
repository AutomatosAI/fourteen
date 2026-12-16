// GET /v1/groups/current/chat/live through the real app, the real triggers on PGlite and the hub
// (docs/api.md): the stream opens with `changed`; a friend's check-in comes as `changed` with no id,
// name or word; a coach's turn in the group is `answering` on, then off, for every member, however
// the turn ends; the Sunday round-up is Auto answering; leaving the group or beginning delete all
// closes the person's stream; no group is 404.

import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import type { Response as Injected } from 'light-my-request';

import { json } from '../automatos/__tests__/support/fake-core.js';
import type { LiveHub } from '../live/index.js';
import { deleteAll, groupOf, leave } from './support/actions.js';
import { errorOf, harness, type Harness } from './support/harness.js';
import { consented, type Someone } from './support/people.js';
import { listenOn, type Heard } from './support/pglite-listener.js';
import { testDb, type TestDb } from './support/pglite-db.js';
import { checkIn, joinsNow, seasonGroup, setClock } from './support/season.js';
import { call, inGroup, twoGroups } from './support/several.js';

const LIVE = '/v1/groups/current/chat/live';
const POST = '/v1/groups/current/chat/messages';
const CHANGED = 'event: changed\ndata: {}\n\n';

let db: TestDb;
let heard: Heard | null = null;

beforeAll(async () => {
  db = await testDb();
});
afterEach(async () => {
  await heard?.stop();
  heard = null;
});
afterAll(() => db.close());

type Two = Readonly<{ h: Harness; hub: LiveHub; sam: Someone; bob: Someone; groupId: string }>;

async function two(start = '2027-01-12T10:00:00Z'): Promise<Two> {
  const h = await harness(db, { tuning: { writeBurst: 200 } });
  setClock(h, start);
  const { sam } = await seasonGroup(h);
  const bob = await joinsNow(h, sam, 'Bob');
  const groupId = (await groupOf(h, sam)).id;
  await h.idle();
  const hub = h.deps.live?.hub;
  if (hub === undefined) throw new Error('The harness has no live hub.');
  heard = await listenOn(db, hub.notice);
  return { h, hub, sam, bob, groupId };
}

/** Opens a stream and waits until the hub holds it; `ended` is the answer, once the stream ends. */
async function open(h: Harness, hub: LiveHub, who: Someone, url = LIVE): Promise<Readonly<{ ended: Promise<Injected> }>> {
  const before = hub.size();
  const ended = h.request({ method: 'GET', url, headers: who.headers });
  await vi.waitFor(() => expect(hub.size()).toBe(before + 1));
  return { ended };
}

/** The events of a stream's body, in order: `name data`, keep-alives left out. */
function eventsIn(payload: string): string[] {
  return payload
    .split('\n\n')
    .filter((block) => block.startsWith('event: '))
    .map((block) => block.replace('event: ', '').replace('\ndata: ', ' '));
}

/** The answering notices the server sent, as `coach on|off`. */
function answeringSent(): string[] {
  return (heard?.notices ?? []).flatMap((notice) => (notice.kind === 'answering' ? [`${notice.coach} ${notice.on ? 'on' : 'off'}`] : []));
}

/**
 * The stream's `answering` events end with the coach stopped. A turn's on and off can come in one
 * wake (the hub sends each coach's last state: hub.test.ts), so the on may not be there.
 */
function endsStopped(events: readonly string[], coach: string): void {
  const answering = events.filter((event) => event.startsWith('answering'));
  expect(answering.at(-1)).toBe(`answering {"coach":"${coach}","on":false}`);
}

/** Lets the triggers' notifications and the hub's wake run. */
const settle = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 30));

describe('the live chat stream', () => {
  it('is 404 no_group outside a group', async () => {
    const h = await harness(db);
    const someone = await consented(h, 'Sol');
    expect(errorOf(await h.request({ method: 'GET', url: LIVE, headers: someone.headers })).code).toBe('no_group');
  });

  it('opens with `changed`, and says `changed` when a friend checks in, with nothing else in it', async () => {
    const { h, hub, sam, bob, groupId } = await two();
    const stream = await open(h, hub, sam);
    expect((await checkIn(h, bob, { startedAt: '2027-01-12T07:00:00Z', minutes: 42, type: 'run', source: 'manual' })).statusCode).toBe(201);
    await settle();
    hub.stop();
    const answer = await stream.ended;
    expect(answer.statusCode).toBe(200);
    expect(answer.headers['content-type']).toMatch(/^text\/event-stream/);
    expect(answer.headers['cache-control']).toBe('no-cache');
    expect(answer.payload.startsWith(CHANGED)).toBe(true);
    expect(eventsIn(answer.payload)).toEqual(['changed {}', 'changed {}']);
    for (const word of [groupId, bob.id, sam.id, 'Bob', 'run']) expect(answer.payload).not.toContain(word);
  });

  it('is about the group named: news in the person’s other group says nothing on it; a group not theirs is 404', async () => {
    const h = await harness(db, { tuning: { writeBurst: 200 } });
    setClock(h, '2027-01-12T10:00:00Z');
    const { sam, cat, ana, lisbon, madrid } = await twoGroups(h);
    await h.idle();
    const hub = h.deps.live?.hub;
    if (hub === undefined) throw new Error('The harness has no live hub.');
    heard = await listenOn(db, hub.notice);
    expect(errorOf(await call(h, sam, 'GET', inGroup(LIVE, madrid))).code).toBe('no_group');
    const stream = await open(h, hub, ana, inGroup(LIVE, madrid));
    expect((await call(h, sam, 'POST', inGroup(POST, lisbon), { text: 'Lisbon only' })).statusCode).toBe(201);
    await settle();
    expect((await call(h, cat, 'POST', inGroup(POST, madrid), { text: 'Morning' })).statusCode).toBe(201);
    await settle();
    expect((await leave(h, sam)).statusCode).toBe(204);
    await settle();
    hub.stop();
    expect(eventsIn((await stream.ended).payload)).toEqual(['changed {}', 'changed {}']);
  });

  it('tells every member a coach is answering, then that it has ended', async () => {
    const { h, hub, sam, bob } = await two();
    const bobs = await open(h, hub, bob);
    const post = await h.request({
      method: 'POST',
      url: '/v1/groups/current/chat/messages',
      headers: sam.headers,
      payload: { text: 'Chef, dinner?', mentions: [{ type: 'coach', coach: 'chef' }] },
    });
    expect(post.statusCode).toBe(200);
    await settle();
    hub.stop();
    expect(answeringSent()).toEqual(['chef on', 'chef off']);
    const payload = (await bobs.ended).payload;
    endsStopped(eventsIn(payload), 'chef');
    expect(payload).not.toContain('dinner');
  });

  it('says the coach has ended when the turn is cut off', async () => {
    const { h, hub, sam, bob } = await two();
    await h.request({ method: 'POST', url: '/v1/groups/current/chat/messages', headers: sam.headers, payload: { text: 'room' } });
    const bobs = await open(h, hub, bob);
    h.core.answerWith((call) =>
      Promise.resolve(
        call.method === 'POST' && call.url.endsWith('/messages')
          ? new Response(`d:{"type":"room-turn","data":{"agentId":"${h.deps.coaches.auto}"}}\n0:"Hal`, {
              status: 200,
              headers: { 'content-type': 'text/plain', 'x-room-message-id': 'msg-cut' },
            })
          : json(404, {}),
      ),
    );
    await h.request({ method: 'POST', url: '/v1/groups/current/chat/messages', headers: sam.headers, payload: { text: 'Auto?', mentions: [{ type: 'coach', coach: 'auto' }] } });
    await settle();
    hub.stop();
    expect(answeringSent()).toEqual(['auto on', 'auto off']);
    endsStopped(eventsIn((await bobs.ended).payload), 'auto');
  });

  it('closes the stream of a person who leaves the group, and of one who begins delete all', async () => {
    const { h, hub, sam, bob } = await two();
    const ana = await joinsNow(h, sam, 'Ana');
    await settle();
    const bobs = await open(h, hub, bob);
    const anas = await open(h, hub, ana);
    expect((await leave(h, bob)).statusCode).toBe(204);
    expect((await bobs.ended).statusCode).toBe(200); // ended by the server: the answer is in
    expect((await deleteAll(h, ana)).statusCode).toBe(204);
    expect((await anas.ended).statusCode).toBe(200);
    expect(hub.size()).toBe(0);
  });
});

describe('the Sunday round-up', () => {
  it('shows Auto answering while it writes, and ended after', async () => {
    const { h, hub, sam, bob } = await two('2027-01-04T06:00:00Z');
    setClock(h, '2027-01-05T20:00:00Z');
    await checkIn(h, bob, { startedAt: '2027-01-05T07:00:00Z', minutes: 45, type: 'run', source: 'health' });
    await settle();
    const sams = await open(h, hub, sam);
    setClock(h, '2027-01-10T19:00:00Z');
    await h.roundUps();
    await settle();
    hub.stop();
    expect(answeringSent()).toEqual(['auto on', 'auto off']);
    endsStopped(eventsIn((await sams.ended).payload), 'auto');
  });
});
