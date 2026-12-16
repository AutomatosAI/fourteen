// "Chef is answering…" for everyone in the group (docs/api.md, GET /v1/groups/current/chat/live,
// `answering`): the server says when a coach's turn in the group starts and when it ends, on the
// answering channel (store.ts), and every server's hub passes it to the group's open streams.
//
// It always ends, however the turn ends: its `turn-end`, an error, the time limit, or the stream
// failing (the generator's `finally`). A server that dies mid-turn says nothing more; the hubs and
// the app stop showing it after 3 minutes (hub.ts ANSWERING_MOST_MS). A failure to tell is logged
// by its kind and never fails the post or the round-up.

import type { RelayFrame } from '../automatos/index.js';
import { coachOfAgent, type Coach } from '../chat/coaches.js';
import type { AppDeps } from '../deps.js';
import { errorKindOf } from '../logger.js';

export type AnnounceDeps = Pick<AppDeps, 'live' | 'log' | 'coaches'>;

/** Tells the group's streams that a coach started (on) or stopped answering. Never throws. */
export async function tellAnswering(deps: Pick<AppDeps, 'live' | 'log'>, groupId: string, coach: Coach, on: boolean): Promise<void> {
  if (deps.live === undefined) return;
  try {
    await deps.live.store.answering(groupId, coach, on);
  } catch (error) {
    deps.log.error('live.failed', { group: groupId, coach, call: 'answering', kind: errorKindOf(error) });
  }
}

function coachIn(deps: AnnounceDeps, frame: RelayFrame): Coach | null {
  return frame.kind === 'turn' || frame.kind === 'turn-end' ? coachOfAgent(deps.coaches, frame.agentId) : null;
}

/**
 * A room post's frames, passed on as they are, telling the group when each coach's turn starts
 * (before its `turn` goes on) and ends (after its `turn-end`, so the room is marked written first).
 * A turn still open when the frames stop, for whatever reason, is told ended.
 */
export async function* announced(deps: AnnounceDeps, groupId: string, frames: AsyncIterable<RelayFrame>): AsyncGenerator<RelayFrame> {
  let open: readonly Coach[] = [];
  try {
    for await (const frame of frames) {
      const coach = coachIn(deps, frame);
      if (frame.kind === 'turn' && coach !== null) {
        open = [...open.filter((one) => one !== coach), coach];
        await tellAnswering(deps, groupId, coach, true);
      }
      yield frame;
      if (frame.kind === 'turn-end' && coach !== null) {
        open = open.filter((one) => one !== coach);
        await tellAnswering(deps, groupId, coach, false);
      }
    }
  } finally {
    for (const coach of open) await tellAnswering(deps, groupId, coach, false);
  }
}

/** A coach's whole turn that is one call (the round-up): told on before, and off after, however it ends. */
export async function whileAnswering<T>(deps: Pick<AppDeps, 'live' | 'log'>, groupId: string, coach: Coach, work: () => Promise<T>): Promise<T> {
  await tellAnswering(deps, groupId, coach, true);
  try {
    return await work();
  } finally {
    await tellAnswering(deps, groupId, coach, false);
  }
}
