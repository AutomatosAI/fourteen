// Physio and Sleep (PRD-003 US-304; docs/api.md, "Coaches"): the two coaches the server has only
// while their settings are set. Set, they are in `capabilities.coaches`, take private turns and
// mentions, are in the group's room, are named in pushes and can be reported. Not set, each is
// refused everywhere as an unknown name is, and the room drops its agent. A room made before the
// settings were given gains the two agents at its next sync, by the difference.

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { madeRoomFor } from '../chat/room-sync.js';
import type { AgentIds } from '../settings.js';
import { framesIn } from './support/streams.js';
import { errorOf, FIVE_AGENTS, harness, TEST_AGENTS, type Harness } from './support/harness.js';
import { block, groupOf, memberIdOf, postMessage, pushedTo, putToken, report, tokenFor } from './support/actions.js';
import { consented, type Someone } from './support/people.js';
import { testDb, type TestDb } from './support/pglite-db.js';
import { joinsNow, seasonGroup, setClock } from './support/season.js';

let db: TestDb;

beforeAll(async () => {
  db = await testDb();
});
afterAll(() => db.close());

function turn(h: Harness, who: Someone, coach: string) {
  return h.request({ method: 'POST', url: `/v1/coaches/${coach}/turns`, headers: who.headers, payload: { text: 'My back is stiff.' } });
}

const chatCalls = (h: Harness) => h.core.calls().filter((call) => call.url.endsWith('/api/chat'));

const roomAgents = (h: Harness): string[] =>
  [...h.core.world.rooms.values()].flatMap((room) => room.members.filter((member) => member.type === 'agent').map((member) => String(member.id))).sort();

async function capabilitiesOf(h: Harness, who: Someone): Promise<unknown> {
  return (await h.request({ method: 'GET', url: '/v1/me', headers: who.headers })).json<{ capabilities: unknown }>().capabilities;
}

describe('with Physio and Sleep set', () => {
  it('lists all five, and sends a private turn to the coach’s own agent', async () => {
    const h = await harness(db, { coaches: FIVE_AGENTS });
    const ana = await consented(h, 'Ana');
    expect(await capabilitiesOf(h, ana)).toEqual({ chefPhotos: false, coaches: ['auto', 'trainer', 'chef', 'physio', 'sleep'] });
    for (const coach of ['physio', 'sleep'] as const) {
      expect((await turn(h, ana, coach)).statusCode).toBe(200);
      expect((chatCalls(h).at(-1)?.body as { agentId: string }).agentId).toBe(FIVE_AGENTS[coach]);
    }
    const threads = await db.query('SELECT coach FROM coach_threads ORDER BY coach');
    expect(threads.rows).toEqual([{ coach: 'physio' }, { coach: 'sleep' }]);
  });

  it("takes a mention, names the coach in the push, and takes a report of the coach's private reply", async () => {
    const h = await harness(db, { coaches: FIVE_AGENTS, tuning: { personBurst: 100, writeBurst: 20 } });
    setClock(h, '2027-01-12T10:00:00Z');
    const { sam } = await seasonGroup(h);
    const bob = await joinsNow(h, sam, 'Bob');
    await putToken(h, bob, tokenFor('bob'));
    // Bob blocks Sam, so the one message push in 15 minutes Bob gets is the coach's
    expect((await block(h, bob, await memberIdOf(h, sam))).statusCode).toBe(204);
    const posted = await postMessage(h, sam, { text: 'Physio, my knee?', mentions: [{ type: 'coach', coach: 'physio' }] });
    expect(posted.statusCode).toBe(200);
    await h.idle();
    expect(roomAgents(h)).toEqual(Object.values(FIVE_AGENTS).map(String).sort());
    expect(pushedTo(h, tokenFor('bob'))).toEqual(['Physio posted in the group.']);
    const answer = await turn(h, sam, 'physio');
    const end = framesIn(answer.payload).at(-1);
    const replyId = (end?.kind === 'data' ? end.data.replyId : null) as string;
    expect((await report(h, sam, { coach: 'physio', replyId, reason: 'inaccurate' })).statusCode).toBe(201);
    expect((await db.query('SELECT author_coach FROM reports')).rows).toEqual([{ author_coach: 'physio' }]);
  });
});

describe('with Physio and Sleep not set', () => {
  it('lists three, and refuses each everywhere as an unknown name: a turn, a mention, a report', async () => {
    const h = await harness(db, { tuning: { personBurst: 100, writeBurst: 20 } });
    setClock(h, '2027-01-12T10:00:00Z');
    const { sam } = await seasonGroup(h);
    expect(await capabilitiesOf(h, sam)).toEqual({ chefPhotos: false, coaches: ['auto', 'trainer', 'chef'] });
    for (const coach of ['physio', 'sleep', 'nurse']) {
      expect(errorOf(await turn(h, sam, coach)).code).toBe('invalid_request');
      const mention = await postMessage(h, sam, { text: 'Anyone?', mentions: [{ type: 'coach', coach }] });
      expect(errorOf(mention).code).toBe('invalid_request');
      const reported = await report(h, sam, { coach, replyId: '00000000-0000-4000-8000-000000000001', reason: 'other' });
      expect(errorOf(reported).code).toBe('invalid_request');
    }
    expect(chatCalls(h)).toEqual([]);
    expect(h.core.world.rooms.size).toBe(0);
    expect((await db.query('SELECT 1 FROM reports')).rows).toEqual([]);
  });
});

describe("the group's room", () => {
  it('gains the two agents at its next sync once the settings are given, and drops one whose setting is taken away', async () => {
    const h = await harness(db, { tuning: { personBurst: 100, writeBurst: 20 } });
    setClock(h, '2027-01-12T10:00:00Z');
    const { sam } = await seasonGroup(h);
    expect((await postMessage(h, sam, { text: 'Morning' })).statusCode).toBe(201);
    await h.idle();
    const three = [TEST_AGENTS.auto, TEST_AGENTS.trainer, TEST_AGENTS.chef].sort();
    expect(roomAgents(h)).toEqual(three);
    const groupId = (await groupOf(h, sam)).id;
    // the server started again on the same database with other settings: the sync every room call makes
    const syncWith = async (coaches: AgentIds): Promise<void> => {
      const state = await h.deps.groups.stateOf(groupId, h.clock.now);
      await madeRoomFor({ ...h.deps, coaches }, { groupId, members: state.members, make: true });
    };
    await syncWith(FIVE_AGENTS);
    expect(roomAgents(h)).toEqual(Object.values(FIVE_AGENTS).map(String).sort());
    await syncWith({ ...FIVE_AGENTS, sleep: null });
    expect(roomAgents(h)).toEqual([...three, String(FIVE_AGENTS.physio)].sort());
    await syncWith(TEST_AGENTS);
    expect(roomAgents(h)).toEqual(three);
    expect(h.core.world.rooms.size).toBe(1);
  });
});
