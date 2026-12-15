// The timeline's messages a picture went with (a post to the coaches, photos/room-picture.ts): each
// shows the photo the server keeps for it, found by the room message's id. Core keeps no bytes and
// shows the message's part only as "picture"; until the photo is found (or once it is deleted) the
// item says photoGone. The messages a reader may not see are already cut (chat/visible.ts).

import type { Item } from '../chat/items.js';
import type { Timeline } from '../chat/timeline.js';
import type { AppDeps } from '../deps.js';
import { refOf } from './rows.js';

export async function withPhotos(
  deps: Pick<AppDeps, 'photos'>,
  groupId: string,
  timeline: Timeline,
): Promise<Timeline> {
  const ids = timeline.items.flatMap((item) =>
    item.kind === 'message' && item.photoGone ? [item.id] : [],
  );
  if (ids.length === 0) return timeline;
  const found = await deps.photos.store.byMessage(groupId, ids);
  const items = timeline.items.map((item): Item => {
    const photo = item.kind === 'message' ? found.get(item.id) : undefined;
    return item.kind === 'message' && photo !== undefined
      ? { ...item, photo: refOf(photo), photoGone: false }
      : item;
  });
  return { ...timeline, items };
}
