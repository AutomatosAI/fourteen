// Share as percent wired to the app (sync.ts, share.ts): the group on screen (the person's group,
// its season from Today, and what the server says the person shares there), the kept shares kept
// in step with the server, the update sent when a newer weight is read or typed while the season
// runs (one at a time for a group, tried again quietly a few times, further apart), and the
// choice's actions with what each says. Every answer the server gives is written into the cached
// switches, so the choice and the labels never show a share that has gone. Tests never import this
// file: they test sync.ts and share.ts.

import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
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
import { choiceOf, followServer, percentToSend, type Choice, type SeasonNow } from './share';
import { WEIGHT_SHARE_COPY } from './strings';
import { startSharing, stopSharing, updateShare, type SharePorts } from './sync';

/** How long after a failed update it is tried again; then not until the next change or visit. */
const RETRY_AFTER_MS = Object.freeze([15_000, 60_000, 300_000]);

/** Groups with an update in flight: two screens never send the same figure twice. */
const sending = new Set<string>();

export type WeightGroup = Readonly<{
  groupId: string | null;
  /** The person's groups now; null until the person is read. */
  groupIds: readonly string[] | null;
  season: SeasonNow | null;
  server: Sharing['weight'];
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
  return weightGroupOf(useMe().data, useToday().data?.season, useSharing().data?.weight);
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
  server: Sharing['weight'],
): WeightGroup {
  return {
    groupId: me?.group?.id ?? null,
    groupIds: groupIdsOf(me),
    season: season === undefined ? null : { state: season.state, startsOn: season.startsOn },
    server,
    name: me?.displayName ?? null,
    ...consentOf(me),
  };
}

function useSharePorts(): SharePorts {
  const client = useApiClient();
  return {
    entry: weightEntry,
    put: (percent, groupId) => putWeightShare(client, percent, groupId),
    stop: (groupId) => deleteWeightShare(client, groupId),
    live: liveNow(),
  };
}

/** Writes what the server now holds into the cached switches, and reads the boards again. */
function useNoteShared(): (counts: number | null) => void {
  const queryClient = useQueryClient();
  return (counts) => {
    queryClient.setQueryData<Sharing>(queryKeys.sharing(), (before) =>
      before === undefined ? before : { ...before, weight: counts === null ? null : { counts } },
    );
    void queryClient.invalidateQueries({ queryKey: queryKeys.boards() });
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

/** Keeps the shares in step with the server, and sends an update when the figure changed. */
export function useWeightShareSync(group: WeightGroup): void {
  const state = useKept(weightEntry);
  const latest = useLatest({
    ports: useSharePorts(),
    noteShared: useNoteShared(),
    season: group.season,
  });
  const [tick, setTick] = useState(0);
  const tries = useRef(0);
  const { groupId, groupIds, season, server } = group;
  useEffect(() => {
    if (groupIds === null) return;
    const kept = weightEntry.get();
    const next = followServer(kept, { groupIds, groupId, season, server });
    if (next !== kept) weightEntry.set(next);
  }, [groupIds, groupId, season, server]);
  const pending = groupId === null ? null : percentToSend(state, groupId, season);
  useEffect(() => {
    if (pending === null || groupId === null || sending.has(groupId)) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const { ports, noteShared } = latest.current;
    sending.add(groupId);
    void updateShare(ports, groupId, latest.current.season)
      .then((outcome) => {
        if (outcome === 'sent') noteShared(weightEntry.get().shares[groupId]?.counts ?? null);
        const wait = RETRY_AFTER_MS[tries.current];
        if (outcome !== 'retry' || wait === undefined) return;
        tries.current += 1;
        timer = setTimeout(() => setTick((count) => count + 1), wait);
      })
      .finally(() => sending.delete(groupId));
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
  const ports = useSharePorts();
  const toast = useToast();
  const noteShared = useNoteShared();
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const choice = choiceOf(state, group.groupId, group.server);
  const stop = async (groupIds: readonly string[], then: 'only_me' | 'off') => {
    setBusy(true);
    const outcome = await stopSharing(ports, groupIds, then);
    setBusy(false);
    if (outcome.kind === 'failed') return toast.show(WEIGHT_SHARE_COPY.couldNotStop);
    noteShared(null);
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
      noteShared(outcome.counts);
      toast.show(WEIGHT_SHARE_COPY.started);
      return 'on';
    }
    if (outcome.kind === 'notInSeason') toast.show(WEIGHT_SHARE_COPY.notInSeason);
    if (outcome.kind === 'failed') toast.show(userMessage(outcome.error));
    return 'no';
  };
  return { choice, choose, asking, closeAsk: () => setAsking(false), turnOn, busy };
}
