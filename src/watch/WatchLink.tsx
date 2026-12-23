// The link to the Apple Watch in the signed-in gate (src/app-state/AppGate.tsx), beside the push
// registration: it draws nothing. What a watch is to have is made only while there is one
// (use-watch-link.ts).

import {
  useWatch,
  useWatchNote,
  useWatchPerson,
  useWatchPint,
  useWatchPlayer,
  useWatchShelf,
} from './use-watch-link';

function ForTheWatch() {
  useWatchNote();
  useWatchShelf();
  return null;
}

export function WatchLink({ sessionId }: Readonly<{ sessionId: string }>) {
  useWatchPerson(sessionId);
  useWatchPlayer();
  useWatchPint();
  return useWatch().ready ? <ForTheWatch /> : null;
}
