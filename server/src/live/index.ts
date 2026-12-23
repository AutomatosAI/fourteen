// The live streams (PRD-003 US-307 and PRD-009 US-903; docs/api.md, GET /v1/groups/current/chat/live and
// GET /v1/together/{id}/live): this process's streams of the chat (hub.ts) and of the rooms people train
// in (rooms-hub.ts), the one LISTEN connection that feeds both (listener.ts), and the statements the
// chat's read and send (store.ts). main.ts makes one of each; the tests make the hubs over PGlite.

import type { LiveHub } from './hub.js';
import type { ListenHandlers } from './listener.js';
import type { RoomsHub } from './rooms-hub.js';
import type { LiveStore } from './store.js';

export type Live = Readonly<{ hub: LiveHub; store: LiveStore; rooms: RoomsHub }>;

/** What the listener hands to whom: the chat's hub hears what it always did, and the rooms' hears its own
 * channel and that something changed in a group, since a membership's end is told there. */
export function handlersOf({ hub, rooms }: Pick<Live, 'hub' | 'rooms'>): Required<ListenHandlers> {
  return {
    notice: (notice) => {
      hub.notice(notice);
      if (notice.kind === 'changed') rooms.group(notice.groupId);
    },
    room: rooms.room,
    back: () => {
      hub.back();
      rooms.back();
    },
  };
}

export { createHub, type HubTuning, type LiveHub, type Sink } from './hub.js';
export { createRoomsHub, type RoomAudience, type RoomReader, type RoomsHub } from './rooms-hub.js';
export { createLiveStore, type LiveStore } from './store.js';
export { pgClientOf, pgListener, type Listener, type ListenHandlers } from './listener.js';
