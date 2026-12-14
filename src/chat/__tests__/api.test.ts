// The group chat's calls (api.ts): the timeline read with its cursor, and a post's body exactly
// { text, mentions, replyTo }, answered 201 with the message or with a stream.

import { describe, expect, it } from 'vitest';

import { createApiClient } from '../../api/client';
import { ApiError } from '../../api/errors';
import { chunked, fakeTransport, jsonReply, SERVER } from '../../api/__tests__/fake-transport';
import type { TransportRequest } from '../../api/transport-types';
import { postChatMessage, readChat } from '../api';
import { message, page } from './fixtures';

function clientAnswering(answer: (request: TransportRequest) => ReturnType<typeof jsonReply>) {
  const transport = fakeTransport(answer);
  const client = createApiClient({ server: SERVER, getToken: async () => 'token', transport });
  return { client, transport };
}

describe('reading the chat', () => {
  it('reads the newest page, a page before and a poll after', async () => {
    const { client, transport } = clientAnswering(() => jsonReply(200, page([message('1', 1)])));
    await readChat(client);
    await readChat(client, { before: 'b-1' });
    await readChat(client, { after: 'a-1' });
    expect(
      transport.calls.map((call) => new URL(call.url).pathname + new URL(call.url).search),
    ).toEqual([
      '/v1/groups/current/chat',
      '/v1/groups/current/chat?before=b-1',
      '/v1/groups/current/chat?after=a-1',
    ]);
  });
});

describe('posting', () => {
  const POST = {
    text: 'Saturday?',
    mentions: [{ type: 'coach', coach: 'trainer' }] as const,
    replyTo: null,
  };

  it('sends exactly { text, mentions, replyTo }, and reads a 201 as the message', async () => {
    const { client, transport } = clientAnswering(() =>
      jsonReply(201, { item: message('m-1', 1) }),
    );
    const answer = await postChatMessage(client, { ...POST, mentions: [] });
    expect(answer).toMatchObject({ kind: 'posted', item: { id: 'm-1' } });
    expect(transport.calls[0]?.method).toBe('POST');
    expect(JSON.parse(String(transport.calls[0]?.body))).toEqual({
      text: 'Saturday?',
      mentions: [],
      replyTo: null,
    });
  });

  it('hands on the stream when a coach is named', async () => {
    const { client } = clientAnswering(() => chunked(['d:{"type":"end","data":{}}\n']));
    const answer = await postChatMessage(client, POST);
    expect(answer.kind).toBe('stream');
  });

  it('refuses a 201 it cannot read', async () => {
    const { client } = clientAnswering(() => jsonReply(201, { item: { id: 3 } }));
    await expect(postChatMessage(client, POST)).rejects.toBeInstanceOf(ApiError);
  });

  it('throws a refusal before anything was kept', async () => {
    const { client } = clientAnswering(() =>
      jsonReply(409, { error: { code: 'turn_in_progress', message: 'x', requestId: 'r' } }),
    );
    await expect(postChatMessage(client, POST)).rejects.toMatchObject({ code: 'turn_in_progress' });
  });
});
