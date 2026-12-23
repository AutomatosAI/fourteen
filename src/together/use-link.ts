// The room's link (link.ts) as state every screen shares, in the encrypted store.

import { keptEntry, useKept } from '../lib/use-kept';
import { KeptLinkSchema, liveLink, LINK_STORAGE_KEY, type RoomLink } from './link';

const entry = keptEntry(LINK_STORAGE_KEY, KeptLinkSchema, null);

export function readLink(): RoomLink | null {
  return liveLink(entry.get(), Date.now());
}

export function writeLink(link: RoomLink | null): void {
  entry.set(link);
}

/** Changes the link while it is still this room's; nothing otherwise. */
export function changeLink(roomId: string, change: Partial<RoomLink>): void {
  const link = readLink();
  if (link !== null && link.roomId === roomId) writeLink({ ...link, ...change });
}

export function useRoomLink(): RoomLink | null {
  return liveLink(useKept(entry), Date.now());
}
