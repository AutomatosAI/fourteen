// Share as percent (US-303) over its ports, one request at a time for each group (lanes.ts):
// turning it on (the person's own tap: the one PUT with `start`, then the share is kept and the
// cached sharing answer says so in the same step), stopping it (updates on their way aborted, the
// DELETE, and only once the server has taken it does the phone forget, the cached answer with it;
// a failure is said and the share stays on), and bringing it up to date when a newer weight is read
// or typed while the season runs (never with `start`: a share that has gone is `409 not_sharing`,
// which ends it here too, quietly; any other failure is tried again later). Work that ends after
// the person left (src/session/generation.ts) keeps nothing. Nothing is logged but a failure's
// class: no figure. Pure over its ports; use-weight-share.ts wires the app's.

import { isApiError } from '../api/errors';
import { logger } from '../lib/logger';
import type { Live } from '../session/generation';
import { percentFor } from '../weight/percent';
import {
  shareOf,
  withMode,
  withoutShare,
  withShare,
  type Share,
  type WeightState,
} from '../weight/weight';
import type { Shared } from './api';
import type { ShareLanes } from './lanes';
import { blockerOf, percentToSend, taken, type Blocker, type SeasonNow } from './share';

export type PutHow = Readonly<{ start: boolean; signal?: AbortSignal }>;

export type SharePorts = Readonly<{
  entry: Readonly<{ get: () => WeightState; set: (next: WeightState) => void }>;
  put: (percent: number, groupId: string, how: PutHow) => Promise<Shared>;
  stop: (groupId: string) => Promise<void>;
  /** The cached sharing answer: reads on their way cancelled, and what the server now holds. */
  reads: Readonly<{
    hold: () => Promise<void>;
    note: (groupId: string, counts: number | null) => void;
  }>;
  lanes: ShareLanes;
  live: Live;
}>;

export type StartOutcome =
  | Readonly<{ kind: 'on'; counts: number }>
  | Readonly<{ kind: 'blocked'; blocker: Exclude<Blocker, null> }>
  | Readonly<{ kind: 'consent' }>
  | Readonly<{ kind: 'notInSeason' }>
  | Readonly<{ kind: 'failed'; error: unknown }>;

const classOf = (error: unknown) => (error instanceof Error ? error.name : typeof error);
const codeOf = (error: unknown) => (isApiError(error) ? error.code : undefined);

/** The phone's share and the cached answer, in one step, once the server has taken a start or stop. */
function settle(ports: SharePorts, groupId: string, share: Share | null): void {
  if (!ports.live()) return;
  ports.lanes.noteChanged(groupId);
  const state = ports.entry.get();
  ports.entry.set(share === null ? withoutShare(state, groupId) : withShare(state, groupId, share));
  ports.reads.note(groupId, share === null ? null : share.counts);
}

/** Turns sharing on for the group, on the person's own tap: the percent and `start` in the one PUT. */
export async function startSharing(
  ports: SharePorts,
  groupId: string,
  season: SeasonNow | null,
): Promise<StartOutcome> {
  const blocker = blockerOf(ports.entry.get(), season);
  if (blocker !== null || season === null) return { kind: 'blocked', blocker: blocker ?? 'season' };
  const percent = percentFor(ports.entry.get(), season.startsOn) ?? 0;
  try {
    await ports.reads.hold();
    const shared = await ports.lanes.queue(groupId, () =>
      ports.put(percent, groupId, { start: true }),
    );
    await ports.reads.hold();
    settle(ports, groupId, taken(season.startsOn, shared.percent, shared.counts));
    return { kind: 'on', counts: shared.counts };
  } catch (error) {
    const code = codeOf(error);
    if (code === 'health_consent_required') return { kind: 'consent' };
    if (code === 'not_in_season') return { kind: 'notInSeason' };
    logger.warn('[weight-share] sharing did not start', classOf(error));
    return { kind: 'failed', error };
  }
}

export type StopOutcome =
  Readonly<{ kind: 'stopped' }> | Readonly<{ kind: 'failed'; error: unknown }>;

/** Stops one group's share: updates on their way aborted, then the DELETE, then the phone forgets. */
async function stopOne(ports: SharePorts, groupId: string): Promise<void> {
  ports.lanes.beginStop(groupId);
  try {
    await ports.reads.hold();
    await ports.lanes.queue(groupId, () => ports.stop(groupId));
    await ports.reads.hold();
    settle(ports, groupId, null);
  } finally {
    ports.lanes.endStop(groupId);
  }
}

/**
 * Stops sharing with each group named, the DELETE first; then "Off" forgets every value, "Only me"
 * keeps them. A group whose DELETE fails stops the rest: its share and the choice stay as they were.
 */
export async function stopSharing(
  ports: SharePorts,
  groupIds: readonly string[],
  then: 'only_me' | 'off',
): Promise<StopOutcome> {
  for (const groupId of groupIds) {
    try {
      await stopOne(ports, groupId);
    } catch (error) {
      logger.warn('[weight-share] sharing did not stop', classOf(error));
      return { kind: 'failed', error };
    }
  }
  if (ports.live()) ports.entry.set(withMode(ports.entry.get(), then));
  return { kind: 'stopped' };
}

/** How an update ended: nothing to send, sent, tried and to be tried again, or not to be tried. */
export type UpdateOutcome = 'none' | 'sent' | 'retry' | 'settled';

/** Codes after which trying again would be refused again: the share ends on the phone. */
const ENDS_SHARE: ReadonlySet<string> = new Set([
  'no_group',
  'health_consent_required',
  'not_sharing',
]);

/**
 * Brings the group's share up to date when the figure changed; quietly, retried by the caller.
 * Never while a stop for the group is in hand, and never with `start`.
 */
export async function updateShare(
  ports: SharePorts,
  groupId: string,
  season: SeasonNow | null,
): Promise<UpdateOutcome> {
  if (ports.lanes.stopping(groupId)) return 'none';
  const controller = new AbortController();
  const untrack = ports.lanes.track(groupId, controller);
  try {
    return await ports.lanes.queue(groupId, () =>
      sendUpdate(ports, groupId, season, controller.signal),
    );
  } finally {
    untrack();
  }
}

/** The update itself, once the requests before it have ended: the figure worked out then. */
async function sendUpdate(
  ports: SharePorts,
  groupId: string,
  season: SeasonNow | null,
  signal: AbortSignal,
): Promise<UpdateOutcome> {
  const percent = signal.aborted ? null : percentToSend(ports.entry.get(), groupId, season);
  if (percent === null || season === null) return 'none';
  try {
    const shared = await ports.put(percent, groupId, { start: false, signal });
    if (signal.aborted || !ports.live() || shareOf(ports.entry.get(), groupId) === null) {
      return 'none';
    }
    const share = taken(season.startsOn, shared.percent, shared.counts);
    ports.entry.set(withShare(ports.entry.get(), groupId, share));
    ports.reads.note(groupId, shared.counts);
    return 'sent';
  } catch (error) {
    return signal.aborted ? 'none' : afterRefusal(ports, groupId, error);
  }
}

/** A refused update: a share the server will not take again ends; anything else is tried again. */
function afterRefusal(ports: SharePorts, groupId: string, error: unknown): UpdateOutcome {
  const code = codeOf(error) ?? '';
  if (ENDS_SHARE.has(code) && ports.live()) {
    ports.entry.set(withoutShare(ports.entry.get(), groupId));
    if (code === 'not_sharing') ports.reads.note(groupId, null);
  }
  if (ENDS_SHARE.has(code) || code === 'not_in_season') return 'settled';
  logger.warn('[weight-share] the shared figure was not brought up to date', classOf(error));
  return 'retry';
}
