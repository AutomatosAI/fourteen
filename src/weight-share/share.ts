// Share as percent (US-303), decided on the phone: what the weight choice shows for the group on
// screen (Off, Only me or Share as percent), whether the percent can be shared now, the one figure
// to send (only when it changed since the server last took one, never kilos), what the board would
// show in the person's first week of sharing, and how the kept shares follow the server, which is
// the truth: a group left takes its share, a new season ends it (the server drops it then too), a
// server that says it holds none (turned off on another phone) ends it here, and a share the server
// holds that this phone does not know (signed in again, or a new phone) is taken up so updates go
// on. An answer fetched before the phone last started or stopped the share says nothing, and while
// a stop is in hand the phone does not follow at all. Pure.

import { dayAndMonth } from '../lib/calendar';
import type { SharedWeight } from '../sharing/schemas';
import { PERCENT_MOST } from '../sharing/schemas';
import { percentFor, percentWords } from '../weight/percent';
import {
  shareOf,
  withoutShare,
  withShare,
  withSharesOf,
  type Share,
  type WeightState,
} from '../weight/weight';
import { WEIGHT_SHARE_COPY } from './strings';

export type Choice = 'off' | 'only_me' | 'share';

/** The group's season, as Today has it. */
export type SeasonNow = Readonly<{ state: 'before' | 'running' | 'ended'; startsOn: string }>;

/** The most the board counts in a week, and in a season (docs/api.md, Share as percent). */
export const WEEK_MOST = 1;
export const SEASON_MOST = 5;

/** What the choice shows for this group: the phone's own share, or one the server says it holds. */
export function choiceOf(
  state: WeightState,
  groupId: string | null,
  server: SharedWeight | null | undefined,
): Choice {
  const shared = groupId !== null && shareOf(state, groupId) !== null;
  if (shared || (server ?? null) !== null) return 'share';
  return state.mode === 'off' ? 'off' : 'only_me';
}

/** A percent the server takes: one decimal, from −30 to 30. */
export function sendable(percent: number | null): percent is number {
  return percent !== null && Math.abs(percent) <= PERCENT_MOST;
}

/** Why the percent cannot be shared now, or null when it can. */
export type Blocker = 'season' | 'weights' | null;

export function blockerOf(state: WeightState, season: SeasonNow | null): Blocker {
  if (season === null || season.state !== 'running') return 'season';
  return sendable(percentFor(state, season.startsOn)) ? null : 'weights';
}

/**
 * The percent to send for this group now: its share's season is running and the figure changed
 * since the server last took one. Null when there is nothing to send.
 */
export function percentToSend(
  state: WeightState,
  groupId: string,
  season: SeasonNow | null,
): number | null {
  const share = shareOf(state, groupId);
  if (share === null || season === null || season.state !== 'running') return null;
  if (share.season !== season.startsOn) return null;
  const percent = percentFor(state, season.startsOn);
  return sendable(percent) && percent !== share.sent ? percent : null;
}

/** Each group's season, as its Today has it, by the group's id (PRD-003 US-301). */
export type Seasons = Readonly<Record<string, SeasonNow>>;

/**
 * The figures to send now, one for each group the person shares in, each against that group's own
 * season (a group whose season is not known yet sends nothing). Never kilos: the percent only.
 */
export function pendingShares(
  state: WeightState,
  seasons: Seasons,
): readonly (readonly [string, number])[] {
  return Object.keys(state.shares).flatMap((groupId) => {
    const percent = percentToSend(state, groupId, seasons[groupId] ?? null);
    return percent === null ? [] : [[groupId, percent] as const];
  });
}

/**
 * A new season in a group ends the share of the season before (the server drops it then too): for
 * every group whose season is known, never one with a stop in hand.
 */
export function withSeasonsEnded(
  state: WeightState,
  seasons: Seasons,
  stopping: (groupId: string) => boolean = () => false,
): WeightState {
  const ended = Object.entries(state.shares)
    .filter(([groupId, share]) => {
      const season = seasons[groupId];
      return season !== undefined && !stopping(groupId) && share.season < season.startsOn;
    })
    .map(([groupId]) => groupId);
  return ended.reduce(withoutShare, state);
}

/** The share once the server took a percent: what it took and what it counts. */
export function taken(season: string, percent: number, counts: number): Share {
  return { season, sent: percent, counts };
}

export type FollowInput = Readonly<{
  groupIds: readonly string[];
  groupId: string | null;
  season: SeasonNow | null;
  /** The cached sharing answer's `weight`: `null` the server holds none, `undefined` not known. */
  server: SharedWeight | null | undefined;
  /** When that answer was fetched, and when the phone last started or stopped the share (ms). */
  serverAt: number;
  changedAt: number;
  /** A stop for the group is in hand. */
  stopping: boolean;
}>;

/** The server's word, if it was fetched after the phone last started or stopped the share. */
export function heardSince(input: FollowInput): SharedWeight | null | undefined {
  return input.serverAt > input.changedAt ? input.server : undefined;
}

/**
 * The kept shares as the server sees them: only the person's groups now; a share of an earlier
 * season, or one the server says it no longer holds, ended; a share the server holds and this phone
 * does not, taken up for the running season. Nothing at all while a stop is in hand.
 */
export function followServer(state: WeightState, input: FollowInput): WeightState {
  if (input.stopping) return state;
  const kept = withSharesOf(state, input.groupIds);
  const { groupId, season } = input;
  if (groupId === null || season === null) return kept;
  const server = heardSince(input);
  const share = shareOf(kept, groupId);
  if (share !== null) {
    const ended = server === null || share.season < season.startsOn;
    return ended ? withoutShare(kept, groupId) : kept;
  }
  if (server != null && season.state === 'running' && kept.mode !== 'off') {
    return withShare(kept, groupId, { season: season.startsOn, sent: null, counts: server.counts });
  }
  return kept;
}

/**
 * What the board would show in the person's first week of sharing: from 0, down by at most 1.0,
 * a rise in full (docs/api.md, Share as percent). The server works out every later week.
 */
export function firstWeekCounts(percent: number): number {
  return Math.max(percent, -WEEK_MOST);
}

/**
 * "−2.4% since 1 May. On the board: −1.6%. At most 1% a week counts." With no weight on this phone
 * (signed in again), only the board's figure; with neither, nothing.
 */
export function bothFigures(
  percent: number | null,
  counts: number | null,
  startsOn: string,
): string | null {
  const since = dayAndMonth(startsOn);
  if (percent === null) {
    return counts === null ? null : WEIGHT_SHARE_COPY.boardOnly(percentWords(counts));
  }
  return counts === null
    ? WEIGHT_SHARE_COPY.notOnBoardYet(percentWords(percent), since)
    : WEIGHT_SHARE_COPY.both(percentWords(percent), since, percentWords(counts));
}
