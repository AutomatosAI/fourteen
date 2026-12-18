// The dinners' calls over a fake server (docs/api.md, Chef's dinners): the week in the path, none
// kept read as none, and what a keep sends.

import { describe, expect, it } from 'vitest';

import { createApiClient } from '../../api/client';
import { fakeTransport, jsonReply, SERVER } from '../../api/__tests__/fake-transport';
import { keepDinners, readDinners, requestDinnersDraft } from '../api';
import { prepareDinnersAsk } from '../ask';
import { CHOICES, DINNERS, MONDAY } from './fixtures';

function serverAnswering(status: number, body: unknown) {
  const transport = fakeTransport(() => jsonReply(status, body));
  const client = createApiClient({ server: SERVER, getToken: async () => 'token', transport });
  return { client, transport };
}

describe('the dinners’ calls', () => {
  it('reads a week, and none kept as none', async () => {
    const some = serverAnswering(200, { content: DINNERS, by: 'chef' });
    expect(await readDinners(some.client, MONDAY)).toEqual({
      kind: 'kept',
      content: DINNERS,
      by: 'chef',
    });
    expect(some.transport.calls[0]?.url).toMatch(/\/v1\/dinners\/2027-01-18$/);
    const none = serverAnswering(404, { error: { code: 'not_found' } });
    expect(await readDinners(none.client, MONDAY)).toEqual({ kind: 'none' });
  });

  it('still fails on any other refusal', async () => {
    const down = serverAnswering(503, { error: { code: 'automatos_busy' } });
    await expect(readDinners(down.client, MONDAY)).rejects.toMatchObject({
      code: 'automatos_busy',
    });
  });

  it('keeps the dinners as drafted, named Chef’s, and nothing beside them', async () => {
    const { client, transport } = serverAnswering(200, { content: DINNERS, by: 'chef' });
    await keepDinners(client, MONDAY, DINNERS);
    expect(JSON.parse(String(transport.calls[0]?.body))).toEqual({ content: DINNERS, by: 'chef' });
  });

  it('reads a draft whole', async () => {
    const { client } = serverAnswering(200, { draft: DINNERS, replyId: 'r-1' });
    const prepared = prepareDinnersAsk(MONDAY, CHOICES);
    if (!prepared.ok) throw new Error('the choices are sent');
    expect(await requestDinnersDraft(client, prepared.ask)).toEqual({
      kind: 'draft',
      content: DINNERS,
      replyId: 'r-1',
    });
  });
});
