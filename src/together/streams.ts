// Which rooms have a live stream open now (use-room-live.ts), so what reads a room with no screen of its own
// (use-room-for-watch.ts) reads it as seldom as the screen beside it and opens no second stream.

import { useEffect } from 'react';

/** One entry for each stream: two screens may follow one room for a moment. */
let streamed: readonly string[] = [];

export const isStreamed = (roomId: string): boolean => streamed.includes(roomId);

/** A room's stream is up; the answer says that it has gone. */
export function noteStream(roomId: string): () => void {
  streamed = [...streamed, roomId];
  return () => {
    const at = streamed.indexOf(roomId);
    streamed = streamed.filter((_, each) => each !== at);
  };
}

/** `roomId` while its stream is up; null while none is. */
export function useStreamNoted(roomId: string | null): void {
  useEffect(() => (roomId === null ? undefined : noteStream(roomId)), [roomId]);
}
