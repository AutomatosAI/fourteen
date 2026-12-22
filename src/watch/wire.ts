// The wire to the Apple Watch (PRD-009 US-909; docs/watch-link.md), as WatchConnectivity has it: a
// context, a message with a reply, a file, and what arrives. It carries dictionaries and knows nothing
// of what they say: port.ts turns them into typed messages, and is the only file that reads one. The
// iPhone's is native.ts, the one file that imports the library. Android's (native.android.ts), and an
// iPhone's or an iPad's with no WatchConnectivity, is NO_WIRE, which does nothing. The tests' is
// __tests__/fake-wire.ts.

import type { Pack } from './messages';

/** What came of a file handed over: it arrived, or it did not. */
export type FileEnd = Readonly<{ uri: string; arrived: boolean }>;

export type Changed = 'watch' | 'near';

export type WireHeard = Readonly<{
  context: (payload: unknown) => void;
  /** `reply` is null when the watch asked for none. */
  message: (payload: unknown, reply: ((payload: Pack) => void) | null) => void;
  /** Facts, one or many at a time, perhaps out of order and perhaps twice. */
  facts: (payloads: readonly unknown[]) => void;
  file: (end: FileEnd) => void;
  /** watch: another watch, or its app put on or taken off. near: it can answer now, or cannot. */
  changed: (what: Changed) => void;
}>;

export type Wire = Readonly<{
  /** False where nothing can ever cross. */
  works: () => boolean;
  /** A watch is paired and has Fourteen on it. */
  ready: () => Promise<boolean>;
  /** The watch app can answer a message now. */
  near: () => Promise<boolean>;
  putContext: (payload: Pack) => Promise<void>;
  /** The last context the watch sent, one that came while the app was closed included. */
  contextHeard: () => Promise<unknown>;
  /** A message; answers its reply, or fails. */
  send: (payload: Pack) => Promise<unknown>;
  sendFile: (uri: string) => Promise<void>;
  /** The files handed over in this launch that have not ended. */
  filesGoing: () => Promise<readonly string[]>;
  listen: (heard: WireHeard) => void;
}>;

const refuse = () => Promise.reject(new Error('no watch'));

export const NO_WIRE: Wire = Object.freeze({
  works: () => false,
  ready: () => Promise.resolve(false),
  near: () => Promise.resolve(false),
  putContext: refuse,
  contextHeard: () => Promise.resolve(null),
  send: refuse,
  sendFile: refuse,
  filesGoing: () => Promise.resolve([]),
  listen: () => undefined,
});
