// What each person holding a room's stream sees of it now (live/rooms-hub.ts's one read): the same rule
// and the same view as every route's, so the stream speaks when, and only when, a read would answer
// differently. Someone who is no longer a current member of the room's group, whose delete all has begun,
// or who may not see the room is not in the answer, and their stream is closed.

import type { RoomAudience, RoomReader } from '../live/rooms-hub.js';
import type { PersonId } from '../people/ids.js';
import type { BlockStore } from '../safety/blocks-store.js';
import { endedOf, personIn, printOf, seesRoom } from './room.js';
import type { TogetherStore } from './store.js';

export type RoomAudienceOptions = Readonly<{
  rooms: Pick<TogetherStore, 'roomOf' | 'membersAmong'>;
  blocks: Pick<BlockStore, 'apartIn'>;
  now: () => Date;
}>;

const NOBODY: ReadonlyMap<string, RoomReader> = new Map();

export function createRoomAudience({ rooms, blocks, now }: RoomAudienceOptions): RoomAudience {
  return Object.freeze({
    readersOf: async (roomId: string, personIds: readonly string[]): Promise<ReadonlyMap<string, RoomReader>> => {
      const room = await rooms.roomOf(roomId);
      if (room === null) return NOBODY;
      const at = now();
      const readers = new Map<string, RoomReader>();
      for (const { personId, memberId } of await rooms.membersAmong(room.groupId, personIds)) {
        const viewer = { memberId, apart: await blocks.apartIn(personId as PersonId, room.groupId) };
        if (!seesRoom(room, viewer)) continue;
        readers.set(personId, { inIt: personIn(room, memberId) !== null, over: endedOf(room, at) !== null, print: printOf(room, viewer, at) });
      }
      return readers;
    },
  });
}
