// Share as percent wired to the app (sync.ts, share.ts): the group on screen (src/group/
// use-on-screen.ts: its season from Today, and what the server says the person shares there), the
// kept shares kept in step with the server, the update sent when a newer weight is read or typed
// while a season runs, for every group the person shares in, each against its own season (PRD-003
// US-301; one request at a time for a group, lanes.ts; tried again quietly a few times, further
// apart), and the choice's actions with what each says. Every answer the server gives is written
// into the cached switches of that group (its own key) in the same step as the phone's share, and sharing reads on their way
// are cancelled first, so the choice and the labels never show a share that has gone and an older
// answer never undoes a newer change. Tests never import this file: they test sync.ts, lanes.ts
// and share.ts.

import { useQueries, useQueryClient } from '@tanstack/react-query';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { MutableRefObject } from 'react';

import { userMessage } from '../api/errors';
import { queryKeys } from '../api/query-keys';
import { useApiClient } from '../app-state/session';
import { healthOffered, needsHealthConsent } from '../consent/health';
import { useKept } from '../lib/use-kept';
import { groupsOf } from '../group/on-screen';
import { scopedClient } from '../group/scoped-client';
import { useMyGroups } from '../group/use-on-screen';
import type { Me } from '../onboarding/me';
import { useMe } from '../onboarding/use-me';
import { liveNow } from '../session/generation';
import type { Sharing } from '../sharing/schemas';
import { useSharing } from '../sharing/use-sharing';
import { readToday } from '../today/api';
import { SeasonStateSchema } from '../today/schemas';
import { useToday } from '../today/use-today';
import { useToast } from '../ui';
import { setWeightMode, weightEntry } from '../weight/use-weight';
import { deleteWeightShare, putWeightShare } from './api';
import { createLanes } from './lanes';
import {
  choiceOf,
  followServer,
  pendingShares,
  withSeasonsEnded,
  type Choice,
  type SeasonNow,
  type Seasons,
} from './share';
import { WEIGHT_SHARE_COPY } from './strings';
import { startSharing, stopSharing, updateShare, type SharePorts } from './sync';

/** How long after a failed update it is tried again; then not until the next change or visit. */
const RETRY_AFTER_MS = Object.freeze([15_000, 60_000, 300_000]);

/** The app's one set of lanes: every screen's requests for a group wait their turn here. */
const appLanes = createLanes();

export type WeightGroup = Readonly<{
  /** The group on screen. */
  groupId: string | null;
  /** Its name, said only when the person is in several groups; null otherwise. */
  groupName: string | null;
  /** The person's groups now; null until the person is read. */
  groupIds: readonly string[] | null;
  season: SeasonNow | null;
  server: Sharing['weight'];
  /** When the server's sharing answer was fetched (ms); 0 before. */
  serverAt: number;
  name: string | null;
  /** The server takes the percent (an older one offers no Share as percent). */
  offered: boolean;
  needsConsent: boolean;
  agreed: string | null;
}>;

/** The person's groups' ids (an older server's `group` as the list of one); null until read. */
function groupIdsOf(me: Me | undefined): readonly string[] | null {
  return me === undefined ? null : groupsOf(me).map((group) => group.id);
}

/** The group on screen, as far as weight needs it. */
export function useWeightGroup(): WeightGroup {
  const sharing = useSharing();
  const { onScreen, several } = useMyGroups();
  const here = { id: onScreen?.id ?? null, name: several ? (onScreen?.name ?? null) : null };
  return weightGroupOf(useMe().data, here, useToday().data?.season, {
    server: sharing.data?.weight,
    serverAt: sharing.dataUpdatedAt,
  });
}

/** The person's consent, as far as Share as percent needs it. */
function consentOf(me: Me | undefined) {
  if (me === undefined) return { offered: false, needsConsent: true, agreed: null };
  return {
    offered: healthOffered(me.consent),
    needsConsent: needsHealthConsent(me.consent),
    agreed: me.consent.version,
  };
}

function weightGroupOf(
  me: Me | undefined,
  here: Readonly<{ id: string | null; name: string | null }>,
  season: SeasonNow | undefined,
  heard: Readonly<{ server: Sharing['weight']; serverAt: number }>,
): WeightGroup {
  return {
    groupId: here.id,
    groupName: here.name,
    groupIds: groupIdsOf(me),
    season: season === undefined ? null : { state: season.state, startsOn: season.startsOn },
    ...heard,
    name: me?.displayName ?? null,
    ...consentOf(me),
  };
}

function useSharePorts(): SharePorts {
  const client = useApiClient();
  const queryClient = useQueryClient();
  return {
    entry: weightEntry,
    put: (percent, groupId, how) => putWeightShare(client, percent, groupId, how),
    stop: (groupId) => deleteWeightShare(client, groupId),
    reads: {
      hold: () => queryClient.cancelQueries({ queryKey: queryKeys.sharing() }),
      // the answer is that group's: written under its own key, and only its boards read again
      note: (groupId, counts) => {
        queryClient.setQueryData<Sharing>(queryKeys.sharing(groupId), (before) =>
          before === undefined
            ? before
            : { ...before, weight: counts === null ? null : { counts } },
        );
        void queryClient.invalidateQueries({ queryKey: queryKeys.boards(groupId) });
      },
    },
    lanes: appLanes,
    live: liveNow(),
  };
}

/** The latest of each render's values, for an effect that runs only when the figure changes. */
function useLatest<T>(value: T): MutableRefObject<T> {
  const held = useRef(value);
  useEffect(() => {
    held.current = value;
  });
  return held;
}

/** The season as two plain values, so an effect runs when it really changes. */
function useStableSeason(season: SeasonNow | null): SeasonNow | null {
  const state = season?.state ?? null;
  const startsOn = season?.startsOn ?? null;
  return useMemo(
    () => (state === null || startsOn === null ? null : { state, startsOn }),
    [state, startsOn],
  );
}

const NO_IDS: readonly string[] = Object.freeze([]);

/** The person's groups, the same array until the ids change. */
function useStableIds(groupIds: readonly string[] | null): readonly string[] | null {
  const key = groupIds === null ? null : groupIds.join('\n');
  return useMemo(() => (key === null ? null : key.split('\n').filter(Boolean)), [key]);
}

/**
 * Each shared group's season, from that group's Today (the same cached answer its screens read,
 * asked with its own `?group=`), the same object until one really changes. A group whose Today is
 * not read yet is left out: nothing is sent for it until it is.
 */
function useSharedSeasons(groupIds: readonly string[]): Seasons {
  const client = useApiClient();
  const send = useMyGroups().scope?.send ?? false;
  const todays = useQueries({
    queries: groupIds.map((id) => ({
      queryKey: queryKeys.today(id),
      queryFn: () => readToday(scopedClient(client, { id, send })),
    })),
  });
  const key = groupIds
    .map((id, at) => {
      const season = todays[at]?.data?.season;
      return season === undefined ? '' : `${id} ${season.state} ${season.startsOn}`;
    })
    .filter(Boolean)
    .join('\n');
  return useMemo(() => seasonsOf(key), [key]);
}

/** The seasons back from their one-line form: "id state startsOn" a line. */
function seasonsOf(key: string): Seasons {
  const rows = key === '' ? [] : key.split('\n').map((row) => row.split(' '));
  return Object.freeze(
    Object.fromEntries(
      rows.flatMap(([id = '', state, startsOn = '']) => {
        const read = SeasonStateSchema.safeParse(state);
        return read.success ? [[id, { state: read.data, startsOn }] as const] : [];
      }),
    ),
  );
}

/** Keeps the shares in step with the server: never while a stop is in hand, never on an old answer. */
function useFollowServer(group: WeightGroup, seasons: Seasons): void {
  const { groupId, server, serverAt } = group;
  const groupIds = useStableIds(group.groupIds);
  const season = useStableSeason(group.season);
  useEffect(() => {
    if (groupIds === null) return;
    const kept = weightEntry.get();
    const followed = followServer(kept, {
      groupIds,
      groupId,
      season,
      server,
      serverAt,
      changedAt: groupId === null ? 0 : appLanes.changedAt(groupId),
      stopping: groupId !== null && appLanes.stopping(groupId),
    });
    const next = withSeasonsEnded(followed, seasons, (id) => appLanes.stopping(id));
    if (next !== kept) weightEntry.set(next);
  }, [groupIds, groupId, season, server, serverAt, seasons]);
}

/**
 * Keeps the shares in step with the server, and sends an update when the figure changed: for each
 * group the person shares in, against that group's own season.
 */
export function useWeightShareSync(group: WeightGroup): void {
  const state = useKept(weightEntry);
  const sharedIds = useStableIds(Object.keys(state.shares)) ?? NO_IDS;
  const seasons = useSharedSeasons(sharedIds);
  useFollowServer(group, seasons);
  const latest = useLatest({ ports: useSharePorts(), seasons });
  const [tick, setTick] = useState(0);
  const tries = useRef(0);
  const pending = pendingShares(state, seasons)
    .map(([id, percent]) => `${id}=${percent}`)
    .join(';');
  useEffect(() => {
    if (pending === '') return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const ids = pending.split(';').map((one) => one.split('=')[0] ?? '');
    const { ports, seasons: now } = latest.current;
    void Promise.all(ids.map((id) => updateShare(ports, id, now[id] ?? null))).then((outcomes) => {
      const wait = RETRY_AFTER_MS[tries.current];
      if (!outcomes.includes('retry') || wait === undefined) return;
      tries.current += 1;
      timer = setTimeout(() => setTick((count) => count + 1), wait);
    });
    return () => clearTimeout(timer);
  }, [pending, tick, latest]);
}

export type ChoiceActions = Readonly<{
  choice: Choice;
  choose: (next: Choice) => void;
  /** The sheet before the percent is shared is open. */
  asking: boolean;
  closeAsk: () => void;
  /** Turns sharing on (after the sheet, and the consent step when needed); how it ended. */
  turnOn: () => Promise<'on' | 'consent' | 'no'>;
  busy: boolean;
}>;

/** The groups whose share stops with "Off": every one kept, and this one if the server holds one. */
function sharedGroups(group: WeightGroup): readonly string[] {
  const kept = Object.keys(weightEntry.get().shares);
  const here = group.groupId !== null && group.server != null ? [group.groupId] : [];
  return [...new Set([...kept, ...here])];
}

export function useWeightChoice(group: WeightGroup): ChoiceActions {
  const state = useKept(weightEntry);
  const ports = useSharePorts();
  const toast = useToast();
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const choice = choiceOf(state, group.groupId, group.server);
  const stop = async (groupIds: readonly string[], then: 'only_me' | 'off') => {
    setBusy(true);
    const outcome = await stopSharing(ports, groupIds, then);
    setBusy(false);
    if (outcome.kind === 'failed') return toast.show(WEIGHT_SHARE_COPY.couldNotStop);
    if (groupIds.length > 0) toast.show(WEIGHT_SHARE_COPY.stopped);
  };
  const choose = (next: Choice) => {
    if (next === choice || busy) return;
    if (next === 'share') return setAsking(true);
    if (next === 'off') return void stop(sharedGroups(group), 'off');
    if (choice === 'off') return void setWeightMode('only_me');
    if (group.groupId !== null) void stop([group.groupId], 'only_me');
  };
  const turnOn = async (): Promise<'on' | 'consent' | 'no'> => {
    if (group.groupId === null) return 'no';
    setBusy(true);
    const outcome = await startSharing(ports, group.groupId, group.season);
    setBusy(false);
    if (outcome.kind === 'consent') return 'consent';
    if (outcome.kind === 'on') {
      toast.show(WEIGHT_SHARE_COPY.started);
      return 'on';
    }
    if (outcome.kind === 'notInSeason') toast.show(WEIGHT_SHARE_COPY.notInSeason);
    if (outcome.kind === 'failed') toast.show(userMessage(outcome.error));
    return 'no';
  };
  return { choice, choose, asking, closeAsk: () => setAsking(false), turnOn, busy };
}
