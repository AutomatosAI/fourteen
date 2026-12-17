// The figure this phone last sent for each group, so the same one is not sent twice. In memory
// only, for the session it was sent in: a new session, a launch or leaving the group starts from
// nothing, and then one figure is sent again, which changes nothing on the server. Pure.

import type { Figure } from './api';

type Sent = Readonly<{ session: number; figure: Figure }>;

export type SentMemory = Readonly<{
  last: (groupId: string) => Figure | null;
  keep: (groupId: string, figure: Figure) => void;
  forget: (groupId: string) => void;
}>;

export function createSentMemory(session: () => number): SentMemory {
  let kept: ReadonlyMap<string, Sent> = new Map();
  return Object.freeze({
    last: (groupId: string) => {
      const sent = kept.get(groupId);
      return sent?.session === session() ? sent.figure : null;
    },
    keep: (groupId: string, figure: Figure) => {
      kept = new Map([...kept, [groupId, { session: session(), figure }]]);
    },
    forget: (groupId: string) => {
      kept = new Map([...kept].filter(([id]) => id !== groupId));
    },
  });
}

export function sameFigure(one: Figure | null, other: Figure | null): boolean {
  return one?.amount === other?.amount && one?.currency === other?.currency;
}
