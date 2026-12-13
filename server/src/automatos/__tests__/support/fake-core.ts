// Automatos core faked behind `fetch`, for the tests: no network. By default it answers as core does
// (fake-world.ts: consent, memories, a private turn, the product rooms), with state a test can read
// and change in `world`. A test can make the next answers anything else, or make fetch fail.

import type { FetchLike } from '../../client.js';
import type { RecordedCall, Responder } from './fake-http.js';
import { newWorld, worldResponder, type World } from './fake-world.js';

export { json, type RecordedCall, type Responder } from './fake-http.js';

export type FakeCore = Readonly<{
  fetch: FetchLike;
  calls: () => readonly RecordedCall[];
  /** Answers every call from now on with `responder`. */
  answerWith: (responder: Responder) => void;
  /** Goes back to core's own answer. */
  answerAsCore: () => void;
  /** What the fake core holds. */
  world: World;
}>;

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
  const world = newWorld();
  const core = worldResponder(world);
  let responder: Responder = core;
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
      responder = core;
    },
    world,
  };
}
