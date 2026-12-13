// A fake of Fourteen's server for the onboarding and group tests: answers by "METHOD path" over the
// client's fake transport, and records every request, so a test can say exactly which calls were
// made. Nothing touches the network.

import { createApiClient, type ApiClient } from '../../api/client';
import { fakeTransport, jsonReply, reply, SERVER } from '../../api/__tests__/fake-transport';
import type { TransportRequest } from '../../api/transport-types';

export type Answer = Readonly<{ status: number; body?: unknown }>;

export type FakeServer = Readonly<{
  client: ApiClient;
  /** "METHOD /path" of every request, in order. */
  calls: () => string[];
  /** The JSON body each request sent, in order (undefined for none). */
  bodies: () => unknown[];
}>;

function callOf(request: TransportRequest): string {
  return `${request.method} ${new URL(request.url).pathname}`;
}

/** Answers each "METHOD /path" from the table; anything else is a 404 the test will see. */
export function fakeServer(answers: Readonly<Record<string, Answer>>): FakeServer {
  const transport = fakeTransport((request) => {
    const answer = answers[callOf(request)];
    if (!answer) return reply(404, JSON.stringify({ error: { code: 'not_found' } }));
    return answer.body === undefined ? reply(answer.status) : jsonReply(answer.status, answer.body);
  });
  const client = createApiClient({ server: SERVER, getToken: async () => 'token', transport });
  return Object.freeze({
    client,
    calls: () => transport.calls.map(callOf),
    bodies: () =>
      transport.calls.map((request) =>
        typeof request.body === 'string' ? (JSON.parse(request.body) as unknown) : undefined,
      ),
  });
}

/** A refusal in the server's envelope. */
export function refused(status: number, code: string): Answer {
  return { status, body: { error: { code, message: 'for the log', requestId: 'r-1' } } };
}

export const ME_NEW = Object.freeze({
  id: 'fourteen:abc',
  displayName: null,
  consent: { agreed: false, version: null, current: '2027-01' },
  group: null,
  targets: null,
});

export const ME_READY = Object.freeze({
  id: 'fourteen:abc',
  displayName: 'Sam',
  consent: { agreed: true, version: '2027-01', current: '2027-01' },
  group: { id: 'g-1', name: 'Sunday League', role: 'owner' },
  targets: { sessionsAWeek: 3, dry: true },
});
