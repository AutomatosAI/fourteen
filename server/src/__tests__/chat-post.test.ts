// POST /v1/groups/current/chat/messages: the room made on the first post and kept up to date, a post
// with no coach (201), a post with a coach (the stream), what a mentioned coach is given (FR-12,
// FR-13: no private memory, no unshared number, no digit), the room put right after a refused
// call, and a join while Automatos is down.

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { json } from '../automatos/__tests__/support/fake-core.js';
import type { WorldRoom } from '../automatos/__tests__/support/fake-world.js';
import { ROOM_TITLE } from '../chat/words.js';
import { errorOf, harness, TEST_AGENTS, type Harness } from './support/harness.js';
import { consented, type Someone } from './support/people.js';
import { testDb, type TestDb } from './support/pglite-db.js';
import { checkIn, joinsNow, seasonGroup, setClock, setTargets } from './support/season.js';
import { dataTypes, errorsIn, framesIn, textOf } from './support/streams.js';

let db: TestDb;

beforeAll(async () => {
  db = await testDb();
});
afterAll(() => db.close());

type Item = { kind: string; id: string; author: unknown; text: string | null; mentions: unknown[] };

function post(h: Harness, who: Someone, payload: object) {
  return h.request({ method: 'POST', url: '/v1/groups/current/chat/messages', headers: who.headers, payload });
}

function onlyRoom(h: Harness): WorldRoom {
  const rooms = [...h.core.world.rooms.values()];
  expect(rooms).toHaveLength(1);
  return rooms[0] as WorldRoom;
}

const roomPosts = (h: Harness) =>
  h.core.calls().filter((call) => call.method === 'POST' && /\/api\/product-rooms\/[^/]+\/messages$/.test(call.url));

async function group(h: Harness): Promise<{ sam: Someone; bob: Someone }> {
  setClock(h, '2027-01-12T10:00:00Z');
  const { sam } = await seasonGroup(h);
  const bob = await joinsNow(h, sam, 'Bob');
  return { sam, bob };
}

describe('a post with no coach', () => {
  it('makes the room on the first post, with every member and the three coaches, and answers 201', async () => {
    const h = await harness(db);
    const { sam, bob } = await group(h);
    expect(h.core.world.rooms.size).toBe(0);
    const answer = await post(h, sam, { text: "  Who's in for Saturday?  " });
    expect(answer.statusCode).toBe(201);
    const { item } = answer.json<{ item: Item }>();
    expect(item).toMatchObject({ kind: 'message', text: "Who's in for Saturday?", removed: false, failed: false, mentions: [] });
    expect(item.author).toMatchObject({ type: 'member', displayName: 'Sam', you: true });
    const room = onlyRoom(h);
    expect(room.title).toBe(ROOM_TITLE);
    expect(room.members).toEqual([
      { type: 'end_user', id: sam.id, name: 'Sam' },
      { type: 'end_user', id: bob.id, name: 'Bob' },
      { type: 'agent', id: TEST_AGENTS.auto, name: null },
      { type: 'agent', id: TEST_AGENTS.trainer, name: null },
      { type: 'agent', id: TEST_AGENTS.chef, name: null },
    ]);
    expect(JSON.stringify(answer.json())).not.toContain(sam.id);
  });

  it('sends a member mention by person id and a reply, and refuses a mention of anyone outside the group', async () => {
    const h = await harness(db);
    const { sam, bob } = await group(h);
    const first = (await post(h, sam, { text: 'Bob?' })).json<{ item: Item }>().item;
    const bobId = (await h.request({ method: 'GET', url: '/v1/groups/current', headers: sam.headers })).json<{
      group: { members: { memberId: string; displayName: string }[] };
    }>().group.members[1]?.memberId;
    const reply = await post(h, bob, { text: 'In.', mentions: [{ type: 'member', memberId: bobId }], replyTo: first.id });
    expect(reply.statusCode).toBe(201);
    expect(roomPosts(h).at(-1)?.body).toMatchObject({ endUserId: bob.id, mentions: [{ type: 'end_user', id: bob.id }], replyTo: first.id });
    expect(reply.json<{ item: Item }>().item.mentions).toEqual([{ type: 'member', memberId: bobId }]);
    for (const payload of [
      { text: 'x', mentions: [{ type: 'member', memberId: '00000000-0000-4000-8000-000000000000' }] },
      { text: 'x', mentions: [{ type: 'coach', coach: 'physio' }] },
      { text: 'x', mentions: [{ type: 'coach', coach: 'auto' }, { type: 'coach', coach: 'auto' }] },
      { text: '' },
      { text: 'x', replyTo: 'not an id' },
      { text: 'x', weight: 80 },
    ]) {
      expect(errorOf(await post(h, sam, payload)).code).toBe('invalid_request');
    }
  });

  it('answers 404 no_group to a person in none', async () => {
    const h = await harness(db);
    const ana = await consented(h, 'Ana');
    expect(errorOf(await post(h, ana, { text: 'Hello' })).code).toBe('no_group');
  });

  it('holds back more than 20 posts a minute from one person: 429 limit_reached', async () => {
    const h = await harness(db, { tuning: { postBurst: 2, postRefillMs: 60_000 } });
    const { sam } = await group(h);
    expect((await post(h, sam, { text: 'one' })).statusCode).toBe(201);
    expect((await post(h, sam, { text: 'two' })).statusCode).toBe(201);
    expect(errorOf(await post(h, sam, { text: 'three' })).code).toBe('limit_reached');
  });

  it('answers 502 before anything is saved when Automatos is down, and logs no word of the post', async () => {
    const h = await harness(db);
    const { sam } = await group(h);
    h.core.answerWith(() => Promise.resolve(json(503, {})));
    const answer = await post(h, sam, { text: 'MARK-TEXT hello' });
    expect(answer.statusCode).toBe(502);
    expect(errorOf(answer).code).toBe('automatos_unavailable');
    expect(h.logs.join('\n')).not.toContain('MARK-TEXT');
  });
});

describe('a post that mentions a coach', () => {
  it('streams the saved message, the coach turn and end, and drops every frame the contract does not list', async () => {
    const h = await harness(db);
    const { sam } = await group(h);
    const answer = await post(h, sam, { text: 'Trainer, MARK-TEXT what now?', mentions: [{ type: 'coach', coach: 'trainer' }] });
    expect(answer.statusCode).toBe(200);
    const frames = framesIn(answer.payload);
    expect(dataTypes(frames)).toEqual(['saved', 'turn', 'withdraw', 'turn-end', 'end']);
    expect(textOf(frames)).toBe('Saturday is a long, easy run.');
    const saved = frames[0];
    expect(saved).toMatchObject({ kind: 'data', type: 'saved', data: { item: { kind: 'message', text: 'Trainer, MARK-TEXT what now?' } } });
    expect(frames.find((frame) => frame.kind === 'data' && frame.type === 'turn')).toMatchObject({ data: { coach: 'trainer' } });
    expect(frames.find((frame) => frame.kind === 'data' && frame.type === 'withdraw')).toMatchObject({ data: { coach: 'trainer', text: 'Looking.' } });
    for (const word of ['thinking', 'workspace_search', 'promptTokens', 'internal', TEST_AGENTS.trainer, 'agentName']) {
      expect(answer.payload).not.toContain(word);
    }
    expect(h.logs.join('\n')).not.toContain('MARK-TEXT');
    expect(h.logs.join('\n')).not.toContain('Saturday is');
  });

  it("gives the coach the group's facts in words: no private memory, no unshared number, no digit", async () => {
    const h = await harness(db);
    const { sam, bob } = await group(h);
    await setTargets(h, sam, { sessionsAWeek: 5, dry: true });
    h.core.world.memories.set(sam.id, [{ id: 'm-1', content: 'MARK-PRIVATE knee surgery', created_at: '2027-01-01T10:00:00Z' }]);
    await checkIn(h, bob, { startedAt: '2027-01-12T07:00:00Z', minutes: 47, type: 'swim', source: 'manual' });
    const samIn = await checkIn(h, sam, { startedAt: '2027-01-12T06:00:00Z', minutes: 33, type: 'run', source: 'health' });
    expect(samIn.statusCode).toBeLessThan(300);
    await post(h, sam, { text: 'Auto, how are we doing?', mentions: [{ type: 'coach', coach: 'auto' }] });
    const body = roomPosts(h).at(-1)?.body as { appContext: string; mentions: unknown };
    expect(body.mentions).toEqual([{ type: 'agent', id: TEST_AGENTS.auto }]);
    const context = body.appContext;
    expect(context).toContain('"Bob" checked in: a swim (self-reported).');
    expect(context).toContain('"Sam" checked in: a run.');
    expect(context).toContain('Banter level: banter.');
    expect(context).toContain('"Bob" and "Sam" share the lead.');
    expect(context).not.toContain('MARK-PRIVATE');
    expect(context.replaceAll('Sam', '').replaceAll('Bob', '')).not.toMatch(/\d/);
  });

  it('counts the turn and holds one turn at a time, as a private turn does', async () => {
    const h = await harness(db, { tuning: { turnsPerDay: 1 } });
    const { sam } = await group(h);
    const mention = { text: 'Chef?', mentions: [{ type: 'coach', coach: 'chef' }] };
    expect((await post(h, sam, mention)).statusCode).toBe(200);
    expect(errorOf(await post(h, sam, mention)).code).toBe('limit_reached');
    expect((await post(h, sam, { text: 'no coach' })).statusCode).toBe(201);
  });

  it('keeps the message once saved: a failure after it is an e: line, then end', async () => {
    const h = await harness(db);
    const { sam } = await group(h);
    await post(h, sam, { text: 'make the room' });
    const roomId = onlyRoom(h).id;
    h.core.answerWith((call) =>
      Promise.resolve(
        call.method === 'POST' && call.url.endsWith('/messages')
          ? new Response('d:{"type":"room-turn","data":{"agentId":null}}\n0:"Hal', {
              status: 200,
              headers: { 'content-type': 'text/plain', 'x-room-message-id': 'msg-kept' },
            })
          : json(404, {}),
      ),
    );
    const answer = await post(h, sam, { text: 'Auto?', mentions: [{ type: 'coach', coach: 'auto' }] });
    const frames = framesIn(answer.payload);
    expect(frames[0]).toMatchObject({ type: 'saved', data: { item: { id: 'msg-kept' } } });
    expect(frames.at(-1)).toEqual({ kind: 'data', type: 'end', data: { itemId: 'msg-kept' } });
    expect(errorsIn(frames)).toEqual([]);
    expect(roomId).toBeTruthy();
  });
});

describe('the room kept up to date', () => {
  it('renames, adds and removes members before the next call, without waiting on joins or renames', async () => {
    const h = await harness(db);
    const { sam, bob } = await group(h);
    await post(h, sam, { text: 'first' });
    await h.request({ method: 'PUT', url: '/v1/me/name', headers: bob.headers, payload: { displayName: 'Bobby O’Neill' } });
    const ana = await joinsNow(h, sam, 'Ana');
    await post(h, sam, { text: 'second' });
    expect(onlyRoom(h).members.filter((member) => member.type === 'end_user')).toEqual([
      { type: 'end_user', id: sam.id, name: 'Sam' },
      { type: 'end_user', id: bob.id, name: "Bobby O'Neill" },
      { type: 'end_user', id: ana.id, name: 'Ana' },
    ]);
  });

  it('puts the room right after a refused call: a member missing in Automatos, then a room deleted there', async () => {
    const h = await harness(db);
    const { sam, bob } = await group(h);
    await post(h, sam, { text: 'first' });
    const room = onlyRoom(h);
    room.members = room.members.filter((member) => member.id !== bob.id);
    expect((await post(h, bob, { text: 'still here' })).statusCode).toBe(201);
    expect(room.members.some((member) => member.id === bob.id)).toBe(true);
    h.core.world.rooms.clear();
    expect((await post(h, sam, { text: 'after the delete' })).statusCode).toBe(201);
    expect(onlyRoom(h).id).not.toBe(room.id);
  });

  it('swaps two names Automatos would refuse one at a time', async () => {
    const h = await harness(db);
    const { sam, bob } = await group(h);
    await post(h, sam, { text: 'first' });
    const rename = (who: Someone, displayName: string) =>
      h.request({ method: 'PUT', url: '/v1/me/name', headers: who.headers, payload: { displayName } });
    await rename(sam, 'Temp');
    await rename(bob, 'Sam');
    await rename(sam, 'Bob');
    expect((await post(h, sam, { text: 'swapped' })).statusCode).toBe(201);
    const names = Object.fromEntries(onlyRoom(h).members.map((member) => [member.id, member.name]));
    expect([names[sam.id], names[bob.id]]).toEqual(['Bob', 'Sam']);
  });

  it('lets a person join while Automatos is down; the room catches up at its next call', async () => {
    const h = await harness(db);
    const { sam } = await group(h);
    await post(h, sam, { text: 'first' });
    const invite = await h.request({ method: 'POST', url: '/v1/groups/current/invite', headers: sam.headers });
    const ana = await consented(h, 'Ana');
    h.core.answerWith(() => Promise.resolve(json(503, {})));
    const join = await h.request({ method: 'POST', url: `/v1/invites/${invite.json<{ code: string }>().code}/join`, headers: ana.headers });
    expect(join.statusCode).toBe(200);
    h.core.answerAsCore();
    expect((await post(h, ana, { text: 'Hi all' })).statusCode).toBe(201);
    expect(onlyRoom(h).members.some((member) => member.id === ana.id && member.name === 'Ana')).toBe(true);
  });
});
