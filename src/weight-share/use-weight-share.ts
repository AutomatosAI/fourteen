// Share as percent wired to the app (sync.ts, share.ts): the group on screen (the person's group,
// its season from Today, and what the server says the person shares there), the kept shares kept
// in step with the server, the update sent when a newer weight is read or typed while the season
// runs (one request at a time for a group, lanes.ts; tried again quietly a few times, further
// apart), and the choice's actions with what each says. Every answer the server gives is written
// into the cached switches in the same step as the phone's share, and sharing reads on their way
// are cancelled first, so the choice and the labels never show a share that has gone and an older
// answer never undoes a newer change. Tests never import this file: they test sync.ts, lanes.ts
// and share.ts.

import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { MutableRefObject } from 'react';

import { userMessage } from '../api/errors';
import { queryKeys } from '../api/query-keys';
import { useApiClient } from '../app-state/session';
import { healthOffered, needsHealthConsent } from '../consent/health';
import { useKept } from '../lib/use-kept';
import type { Me } from '../onboarding/me';
import { useMe } from '../onboarding/use-me';
import { liveNow } from '../session/generation';
import type { Sharing } from '../sharing/schemas';
import { useSharing } from '../sharing/use-sharing';
import { useToday } from '../today/use-today';
import { useToast } from '../ui';
import { setWeightMode, weightEntry } from '../weight/use-weight';
import { deleteWeightShare, putWeightShare } from './api';
import { createLanes } from './lanes';
import { choiceOf, followServer, percentToSend, type Choice, type SeasonNow } from './share';
import { WEIGHT_SHARE_COPY } from './strings';
import { startSharing, stopSharing, updateShare, type SharePorts } from './sync';

/** How long after a failed update it is tried again; then not until the next change or visit. */
const RETRY_AFTER_MS = Object.freeze([15_000, 60_000, 300_000]);

/** The app's one set of lanes: every screen's requests for a group wait their turn here. */
const appLanes = createLanes();

export type WeightGroup = Readonly<{
  groupId: string | null;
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

function groupIdsOf(me: Me | undefined): readonly string[] | null {
  if (me === undefined) return null;
  const listed = (me as Readonly<{ groups?: readonly Readonly<{ id: string }>[] }>).groups;
  if (listed !== undefined) return listed.map((group) => group.id);
  return me.group === null ? [] : [me.group.id];
}

/** The group on screen, as far as weight needs it. */
export function useWeightGroup(): WeightGroup {
  const sharing = useSharing();
  return weightGroupOf(useMe().data, useToday().data?.season, {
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
  season: SeasonNow | undefined,
  heard: Readonly<{ server: Sharing['weight']; serverAt: number }>,
): WeightGroup {
  return {
    groupId: me?.group?.id ?? null,
    groupIds: groupIdsOf(me),
    season: season === undefined ? null : { state: season.state, startsOn: season.startsOn },
    ...heard,
    name: me?.displayName ?? null,
    ...consentOf(me),
  };
}

function useSharePorts(onScreen: string | null): SharePorts {
  const client = useApiClient();
  const queryClient = useQueryClient();
  return {
    entry: weightEntry,
    put: (percent, groupId, how) => putWeightShare(client, percent, groupId, how),
    stop: (groupId) => deleteWeightShare(client, groupId),
    reads: {
      hold: () => queryClient.cancelQueries({ queryKey: queryKeys.sharing() }),
      note: (groupId, counts) => {
        if (groupId !== onScreen) return;
        queryClient.setQueryData<Sharing>(queryKeys.sharing(), (before) =>
          before === undefined
            ? before
            : { ...before, weight: counts === null ? null : { counts } },
        );
        void queryClient.invalidateQueries({ queryKey: queryKeys.boards() });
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

/** The person's groups, the same array until the ids change. */
function useStableIds(groupIds: readonly string[] | null): readonly string[] | null {
  const key = groupIds === null ? null : groupIds.join('\n');
  return useMemo(() => (key === null ? null : key.split('\n').filter(Boolean)), [key]);
}

/** Keeps the shares in step with the server: never while a stop is in hand, never on an old answer. */
function useFollowServer(group: WeightGroup): void {
  const { groupId, server, serverAt } = group;
  const groupIds = useStableIds(group.groupIds);
  const season = useStableSeason(group.season);
  useEffect(() => {
    if (groupIds === null) return;
    const kept = weightEntry.get();
    const next = followServer(kept, {
      groupIds,
      groupId,
      season,
      server,
      serverAt,
      changedAt: groupId === null ? 0 : appLanes.changedAt(groupId),
      stopping: groupId !== null && appLanes.stopping(groupId),
    });
    if (next !== kept) weightEntry.set(next);
  }, [groupIds, groupId, season, server, serverAt]);
}

/** Keeps the shares in step with the server, and sends an update when the figure changed. */
export function useWeightShareSync(group: WeightGroup): void {
  useFollowServer(group);
  const state = useKept(weightEntry);
  const season = useStableSeason(group.season);
  const latest = useLatest({ ports: useSharePorts(group.groupId), season });
  const [tick, setTick] = useState(0);
  const tries = useRef(0);
  const { groupId } = group;
  const pending = groupId === null ? null : percentToSend(state, groupId, season);
  useEffect(() => {
    if (pending === null || groupId === null) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    void updateShare(latest.current.ports, groupId, latest.current.season).then((outcome) => {
      const wait = RETRY_AFTER_MS[tries.current];
      if (outcome !== 'retry' || wait === undefined) return;
      tries.current += 1;
      timer = setTimeout(() => setTick((count) => count + 1), wait);
    });
    return () => clearTimeout(timer);
  }, [pending, groupId, tick, latest]);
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
  const ports = useSharePorts(group.groupId);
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
