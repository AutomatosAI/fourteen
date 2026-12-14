// One read of a room's newest messages, shared by every member's poll (docs/api.md, "The members of a
// group share one read"). A read is kept for the room's changed counter it was made at: polls that
// find the counter where it was use it, so twenty members polling a quiet room read Automatos once
// after each post. While the room is being watched (a coach still answering), a read is reused for
// WATCH_REUSE_MS only. A read that failed is not kept. In memory, per server, at most MAX_GROUPS.

import type { CorePage } from '../automatos/index.js';

export const WATCH_REUSE_MS = 2000;
const MAX_GROUPS = 10_000;

type Held = Readonly<{ seq: number; at: number; page: Promise<CorePage> }>;

export type SharedRead = Readonly<{ groupId: string; seq: number; watching: boolean; at: number }>;

export type SharedReads = Readonly<{
  newest: (ask: SharedRead, read: () => Promise<CorePage>) => Promise<CorePage>;
}>;

export function sharedReads(): SharedReads {
  const held = new Map<string, Held>(); // owned here; oldest first
  const keep = (groupId: string, entry: Held): void => {
    held.delete(groupId);
    const [oldest] = held.keys();
    if (held.size >= MAX_GROUPS && oldest !== undefined) held.delete(oldest);
    held.set(groupId, entry);
  };
  return Object.freeze({
    newest: (ask: SharedRead, read: () => Promise<CorePage>): Promise<CorePage> => {
      const entry = held.get(ask.groupId);
      const fresh = entry !== undefined && entry.seq === ask.seq && (!ask.watching || ask.at - entry.at < WATCH_REUSE_MS);
      if (fresh) return entry.page;
      const page = read();
      keep(ask.groupId, { seq: ask.seq, at: ask.at, page });
      void page.catch(() => {
        if (held.get(ask.groupId)?.page === page) held.delete(ask.groupId);
      });
      return page;
    },
  });
}
