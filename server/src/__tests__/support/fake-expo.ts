// Expo's push service faked for the tests: no network. It keeps every message sent, answers each
// with a ticket (or "not registered" for a token a test names), and answers receipts as a test sets
// them. A test can make the next calls fail.

import { PushError, type Expo, type ExpoMessage, type Receipt, type Ticket } from '../../push/expo.js';

export type FakeExpo = Expo & {
  sent: ExpoMessage[];
  /** Tokens Expo says are not registered, at send. */
  goneAtSend: Set<string>;
  /** Receipts by ticket id; a ticket not here is not ready. */
  receiptsHeld: Map<string, Receipt>;
  /** The ticket ids asked for. */
  asked: string[][];
  failing: boolean;
};

export function fakeExpo(): FakeExpo {
  let tickets = 0;
  const fake: FakeExpo = {
    sent: [],
    goneAtSend: new Set(),
    receiptsHeld: new Map(),
    asked: [],
    failing: false,
    send: (messages) => {
      if (fake.failing) return Promise.reject(new PushError('network', null));
      fake.sent.push(...messages);
      return Promise.resolve(
        messages.map((message): Ticket => {
          if (fake.goneAtSend.has(message.to)) return { kind: 'gone', token: message.to };
          tickets += 1;
          return { kind: 'ok', token: message.to, id: `ticket-${tickets}` };
        }),
      );
    },
    receipts: (ids) => {
      if (fake.failing) return Promise.reject(new PushError('refused', 500));
      fake.asked.push([...ids]);
      return Promise.resolve(new Map(ids.flatMap((id) => (fake.receiptsHeld.has(id) ? [[id, fake.receiptsHeld.get(id) ?? 'ok'] as const] : []))));
    },
  };
  return fake;
}
