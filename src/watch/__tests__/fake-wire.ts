// A watch for the tests, at the other end of the wire (../wire.ts): what it was handed, and a way to
// make it say something. It keeps texts as WatchConnectivity would carry them, so a test sees what
// really crosses.

import { readMessage, unpack, type Message, type Pack } from '../messages';
import type { Wire, WireHeard } from '../wire';

export type FakeWire = ReturnType<typeof fakeWire>;

const settle = async () => {
  for (let turn = 0; turn < 40; turn += 1) await Promise.resolve();
};

export function fakeWire() {
  let heard: WireHeard | null = null;
  const state = {
    works: true,
    ready: true,
    near: true,
    /** Refuses a context, a file or a message with this error's name. */
    fails: { context: false, file: false, message: false },
    contextOnWatch: null as unknown,
    going: [] as string[],
    /** A context is handed over at once, and said to be taken only when this has settled. */
    slow: Promise.resolve(),
    /** What the watch replies; by default it hears and says nothing. */
    reply: (async () => ({ fourteen: [] })) as (payload: Pack) => Promise<unknown>,
  };
  const contexts: Pack[] = [];
  const sent: Pack[] = [];
  const files: string[] = [];
  const fail = (when: boolean) => {
    if (when) throw new Error('not now');
  };
  const wire: Wire = {
    works: () => state.works,
    ready: async () => state.ready,
    near: async () => state.near,
    putContext: async (payload) => {
      fail(state.fails.context);
      contexts.push(payload);
      await state.slow;
    },
    contextHeard: async () => state.contextOnWatch,
    send: async (payload) => {
      fail(state.fails.message);
      sent.push(payload);
      return state.reply(payload);
    },
    sendFile: async (uri) => {
      fail(state.fails.file);
      files.push(uri);
      state.going.push(uri);
    },
    filesGoing: async () => state.going,
    listen: (next) => {
      heard = next;
    },
  };
  const on = () => {
    if (heard === null) throw new Error('nobody is listening');
    return heard;
  };
  const read = (payload: Pack | undefined): readonly Message[] =>
    (payload?.fourteen ?? []).map((text) => {
      const { message } = readMessage(text, 'phone');
      if (message === undefined) throw new Error('the watch could not read what it was sent');
      return message;
    });
  return {
    wire,
    state,
    contexts,
    sent,
    files,
    settle,
    /** The last context, as the watch reads it. */
    context: () => read(contexts.at(-1)),
    messages: () => sent.flatMap(read),
    /** Everything that ever left the phone, as text. */
    everything: () => [...contexts, ...sent].map((payload) => JSON.stringify(payload)).join('\n'),
    says: {
      context: (texts: readonly string[]) => on().context({ fourteen: [...texts] }),
      facts: (...texts: readonly string[]) =>
        on().facts(texts.map((text) => ({ fourteen: [text] }))),
      /** An Ask or a state, with the library's own id beside it; answers what came back. */
      message: (payload: unknown, wantsReply = true) => {
        const replies: Message[][] = [];
        const raw: Pack[] = [];
        on().message(
          payload,
          wantsReply
            ? (reply) => {
                raw.push(reply);
                replies.push([...read(reply)]);
              }
            : null,
        );
        return { replies, raw };
      },
      file: (uri: string, arrived: boolean) => {
        state.going = state.going.filter((each) => each !== uri);
        on().file({ uri, arrived });
      },
      changed: (what: 'watch' | 'near') => on().changed(what),
    },
    unpack,
  };
}
