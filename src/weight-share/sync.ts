// Share as percent (US-303) over its ports: turning it on (the one PUT, then the share is kept),
// stopping it (the DELETE first, for each group it is shared with; only once the server has taken
// it does the phone forget, so a failure is said and nothing changes), and bringing it up to date
// when a newer weight is read or typed while the season runs (only when the figure changed; a
// failure is tried again later, quietly). Work that ends after the person left
// (src/session/generation.ts) keeps nothing. Nothing is logged but a failure's class: no figure.
// Pure over its ports; use-weight-share.ts wires the app's.

import { isApiError } from '../api/errors';
import { logger } from '../lib/logger';
import type { Live } from '../session/generation';
import { percentFor } from '../weight/percent';
import { shareOf, withMode, withoutShare, withShare, type WeightState } from '../weight/weight';
import type { Shared } from './api';
import { blockerOf, percentToSend, taken, type Blocker, type SeasonNow } from './share';

export type SharePorts = Readonly<{
  entry: Readonly<{ get: () => WeightState; set: (next: WeightState) => void }>;
  put: (percent: number, groupId: string) => Promise<Shared>;
  stop: (groupId: string) => Promise<void>;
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

/** Turns sharing on for the group: the percent goes in the one PUT, then the share is kept. */
export async function startSharing(
  ports: SharePorts,
  groupId: string,
  season: SeasonNow | null,
): Promise<StartOutcome> {
  const blocker = blockerOf(ports.entry.get(), season);
  if (blocker !== null || season === null) return { kind: 'blocked', blocker: blocker ?? 'season' };
  const percent = percentFor(ports.entry.get(), season.startsOn) ?? 0;
  try {
    const shared = await ports.put(percent, groupId);
    if (ports.live()) {
      const share = taken(season.startsOn, shared.percent, shared.counts);
      ports.entry.set(withShare(ports.entry.get(), groupId, share));
    }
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
      await ports.stop(groupId);
    } catch (error) {
      logger.warn('[weight-share] sharing did not stop', classOf(error));
      return { kind: 'failed', error };
    }
    if (ports.live()) ports.entry.set(withoutShare(ports.entry.get(), groupId));
  }
  if (ports.live()) ports.entry.set(withMode(ports.entry.get(), then));
  return { kind: 'stopped' };
}

/** How an update ended: nothing to send, sent, tried and to be tried again, or not to be tried. */
export type UpdateOutcome = 'none' | 'sent' | 'retry' | 'settled';

/** Codes after which trying again would be refused again: the share ends on the phone. */
const ENDS_SHARE: ReadonlySet<string> = new Set(['no_group', 'health_consent_required']);

/** Brings the group's share up to date when the figure changed; quietly, retried by the caller. */
export async function updateShare(
  ports: SharePorts,
  groupId: string,
  season: SeasonNow | null,
): Promise<UpdateOutcome> {
  const percent = percentToSend(ports.entry.get(), groupId, season);
  if (percent === null || season === null) return 'none';
  try {
    const shared = await ports.put(percent, groupId);
    if (ports.live() && shareOf(ports.entry.get(), groupId) !== null) {
      const share = taken(season.startsOn, shared.percent, shared.counts);
      ports.entry.set(withShare(ports.entry.get(), groupId, share));
    }
    return 'sent';
  } catch (error) {
    return afterRefusal(ports, groupId, error);
  }
}

/** A refused update: a share the server will not take again ends; anything else is tried again. */
function afterRefusal(ports: SharePorts, groupId: string, error: unknown): UpdateOutcome {
  const code = codeOf(error) ?? '';
  if (ENDS_SHARE.has(code) && ports.live()) {
    ports.entry.set(withoutShare(ports.entry.get(), groupId));
  }
  if (ENDS_SHARE.has(code) || code === 'not_in_season') return 'settled';
  logger.warn('[weight-share] the shared figure was not brought up to date', classOf(error));
  return 'retry';
}
