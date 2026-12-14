// What Auto knows: the person's memories in Automatos, listed newest first, forgotten one by one,
// and all forgotten: finishing with the same call after a partial failure, one at a time.

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { json, type Responder } from '../automatos/__tests__/support/fake-core.js';
import { worldResponder } from '../automatos/__tests__/support/fake-world.js';
import { errorOf, harness, type Harness } from './support/harness.js';
import { consented, type Someone } from './support/people.js';
import { testDb, type TestDb } from './support/pglite-db.js';

let db: TestDb;

beforeAll(async () => {
  db = await testDb();
});
afterAll(() => db.close());

function remember(h: Harness, who: Someone, count: number): void {
  h.core.world.memories.set(
    who.id,
    Array.from({ length: count }, (_, index) => ({
      id: `mem-${index}`,
      content: `MARK-MEMORY ${index}`,
      created_at: `2026-12-0${index + 1}T10:00:00`,
    })),
  );
}

describe('GET /v1/memories', () => {
  it('lists the memories newest first, times in UTC, and logs none of their words', async () => {
    const h = await harness(db);
    const sam = await consented(h, 'Sam');
    remember(h, sam, 3);
    const answer = await h.request({ method: 'GET', url: '/v1/memories', headers: sam.headers });
    expect(answer.json()).toEqual({
      memories: [
        { id: 'mem-2', text: 'MARK-MEMORY 2', createdAt: '2026-12-03T10:00:00.000Z' },
        { id: 'mem-1', text: 'MARK-MEMORY 1', createdAt: '2026-12-02T10:00:00.000Z' },
        { id: 'mem-0', text: 'MARK-MEMORY 0', createdAt: '2026-12-01T10:00:00.000Z' },
      ],
    });
    expect(h.logs.join('\n')).not.toContain('MARK');
  });

  it('answers 502 automatos_unavailable when Automatos is down', async () => {
    const h = await harness(db);
    const sam = await consented(h, 'Sam');
    h.core.answerWith(() => Promise.resolve(json(503, {})));
    expect(errorOf(await h.request({ method: 'GET', url: '/v1/memories', headers: sam.headers })).code).toBe('automatos_unavailable');
  });
});

describe('DELETE /v1/memories/{id}', () => {
  it('forgets one, 204 also when it was already gone, and refuses an id of the wrong shape', async () => {
    const h = await harness(db);
    const sam = await consented(h, 'Sam');
    remember(h, sam, 2);
    const forget = (id: string) => h.request({ method: 'DELETE', url: `/v1/memories/${id}`, headers: sam.headers });
    expect((await forget('mem-0')).statusCode).toBe(204);
    expect((await forget('mem-0')).statusCode).toBe(204);
    expect(h.core.world.memories.get(sam.id)?.map((memory) => memory.id)).toEqual(['mem-1']);
    expect(errorOf(await forget('mem_0')).code).toBe('invalid_request');
    expect(errorOf(await forget('x'.repeat(65))).code).toBe('invalid_request');
  });
});

describe('DELETE /v1/memories', () => {
  it('forgets every memory, one by one', async () => {
    const h = await harness(db);
    const sam = await consented(h, 'Sam');
    remember(h, sam, 4);
    expect((await h.request({ method: 'DELETE', url: '/v1/memories', headers: sam.headers })).statusCode).toBe(204);
    expect(h.core.world.memories.get(sam.id)).toEqual([]);
  });

  it('keeps what was forgotten when a later one fails, and the same call finishes the rest', async () => {
    const h = await harness(db);
    const sam = await consented(h, 'Sam');
    remember(h, sam, 3);
    const core = worldResponder(h.core.world);
    let deletes = 0;
    const failsSecond: Responder = (call, signal) => {
      if (call.method === 'DELETE') deletes += 1;
      return call.method === 'DELETE' && deletes === 2 ? Promise.resolve(json(500, {})) : core(call, signal);
    };
    h.core.answerWith(failsSecond);
    const first = await h.request({ method: 'DELETE', url: '/v1/memories', headers: sam.headers });
    expect(first.statusCode).toBe(502);
    expect(errorOf(first).code).toBe('automatos_unavailable');
    expect(h.core.world.memories.get(sam.id)).toHaveLength(2);
    h.core.answerAsCore();
    expect((await h.request({ method: 'DELETE', url: '/v1/memories', headers: sam.headers })).statusCode).toBe(204);
    expect(h.core.world.memories.get(sam.id)).toEqual([]);
  });

  it('runs one at a time for a person: 409 forget_in_progress', async () => {
    const h = await harness(db);
    const sam = await consented(h, 'Sam');
    await h.deps.chat.coaches.takeLease(sam.id as never, 'forget', h.clock.now, 60_000);
    expect(errorOf(await h.request({ method: 'DELETE', url: '/v1/memories', headers: sam.headers })).code).toBe('forget_in_progress');
  });

  it('gives up with 502 when memories keep coming back', async () => {
    const h = await harness(db);
    const sam = await consented(h, 'Sam');
    h.core.answerWith((call) =>
      Promise.resolve(
        call.method === 'GET'
          ? json(200, { memories: [{ id: 'mem-again', content: 'MARK', created_at: '2026-12-01T10:00:00Z' }] })
          : new Response(null, { status: 204 }),
      ),
    );
    expect(errorOf(await h.request({ method: 'DELETE', url: '/v1/memories', headers: sam.headers })).code).toBe('automatos_unavailable');
  });
});
