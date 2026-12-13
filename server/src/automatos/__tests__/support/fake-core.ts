// Automatos core faked behind `fetch`, for the tests: no network. By default it answers the consent
// route as core does (orchestrator/api/end_user_memory.py `record_consent`): PUT
// /api/memory/end-users/{id} with a server key → 200 {end_user_id, retention_days,
// consent_recorded_at}. A test can make the next answers anything else, or make fetch fail.

import type { FetchLike } from '../../client.js';

export type RecordedCall = Readonly<{
  url: string;
  method: string;
  headers: Readonly<Record<string, string>>;
  body: unknown;
  redirect: RequestInit['redirect'];
}>;

/** What the fake does with a call: a Response, or a thrown error (as fetch rejects). */
export type Responder = (call: RecordedCall, signal: AbortSignal | undefined) => Promise<Response>;

export type FakeCore = Readonly<{
  fetch: FetchLike;
  calls: () => readonly RecordedCall[];
  /** Answers every call from now on with `responder`. */
  answerWith: (responder: Responder) => void;
  /** Goes back to core's own answer. */
  answerAsCore: () => void;
}>;

const END_USER_PATH = /\/api\/memory\/end-users\/([^/]+)$/;

export const json = (status: number, body: unknown): Response =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

/** Core's own answer to a consent call. */
export const asCore: Responder = (call) => {
  const id = END_USER_PATH.exec(new URL(call.url).pathname)?.[1];
  if (call.method !== 'PUT' || id === undefined) return Promise.resolve(json(404, { detail: 'Not Found' }));
  const { retention_days } = call.body as { retention_days?: number };
  return Promise.resolve(
    json(200, {
      end_user_id: decodeURIComponent(id),
      retention_days: retention_days ?? null,
      consent_recorded_at: '2026-12-13T10:00:00+00:00',
    }),
  );
};

/** Never answers; rejects when the call's signal aborts (the client's time limit). */
export const hangs: Responder = (_call, signal) =>
  new Promise((_resolve, reject) => {
    signal?.addEventListener('abort', () => reject(signal.reason as Error), { once: true });
  });

function headersOf(init: RequestInit): Record<string, string> {
  return Object.fromEntries(new Headers(init.headers).entries());
}

export function fakeCore(): FakeCore {
  const calls: RecordedCall[] = [];
  let responder: Responder = asCore;
  const fetch: FetchLike = (url, init) => {
    const call: RecordedCall = {
      url,
      method: init.method ?? 'GET',
      headers: headersOf(init),
      body: typeof init.body === 'string' ? (JSON.parse(init.body) as unknown) : undefined,
      redirect: init.redirect,
    };
    calls.push(call);
    return responder(call, init.signal ?? undefined);
  };
  return {
    fetch,
    calls: () => [...calls],
    answerWith: (next) => {
      responder = next;
    },
    answerAsCore: () => {
      responder = asCore;
    },
  };
}
