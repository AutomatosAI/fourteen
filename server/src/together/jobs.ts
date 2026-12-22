// The rooms' two jobs (jobs.ts runs them each minute). A room the clock has ended is over whenever it is
// read (room.ts `endedOf`); the first job puts that in its row, once, with the chat's line when two or more
// finished, and tells its open streams, which say `changed` a last time and close. The second deletes a
// room a day after it was over, and everyone's progress in it with it. Both are safe on two servers at once
// (store.ts: a room is ended under its lock, by whoever comes first).

import type { AppDeps } from '../deps.js';

export async function endRooms(deps: Pick<AppDeps, 'chat'>, now: Date): Promise<void> {
  await deps.chat.together.endDue(now);
}

export async function forgetRooms(deps: Pick<AppDeps, 'chat'>, now: Date): Promise<void> {
  await deps.chat.together.forget(now);
}
