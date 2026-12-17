// Steps and distance shared, wired to the app (sync.ts, week-total.ts): the group on screen (its
// season week from the boards, and what the server says the person shares there), the week's total
// read from the store and sent for each kind that is on when a screen that shows it opens and each
// time the app comes back to the front (tried again quietly a few times, further apart), and the
// switches' actions. Every answer is written into that group's cached sharing answer, and its
// boards are read again. Tests never import this file: they test sync.ts and week-total.ts.

import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';

import { userMessage } from '../api/errors';
import { queryKeys } from '../api/query-keys';
import type { ActivityKind, Boards } from '../boards/schemas';
import { useBoards } from '../boards/use-boards';
import { activityOffered, needsActivityConsent } from '../consent/health';
import { healthPort } from '../health/native';
import { useGroupClient, useMyGroups } from '../group/use-on-screen';
import { localDateOf } from '../lib/local-day';
import type { Me } from '../onboarding/me';
import { useMe } from '../onboarding/use-me';
import { liveNow } from '../session/generation';
import type { Sharing } from '../sharing/schemas';
import { useSharing } from '../sharing/use-sharing';
import { useToast } from '../ui';
import { ACTIVITY_KINDS, deleteActivityShare, putActivityShare } from './api';
import { ACTIVITY_KIND_COPY, ACTIVITY_SHARE_COPY } from './strings';
import { startShare, stopShare, updateShare, type ActivityPorts, type StartOutcome } from './sync';
import { weekTotal, type SeasonWeek } from './week-total';

const RETRY_AFTER_MS = Object.freeze([15_000, 60_000, 300_000]);

export type ActivityGroup = Readonly<{
  groupId: string;
  /** Its name, said only when the person is in several groups. */
  groupName: string | null;
  /** The week a total is sent for: the board's week, while the season has one and has not ended. */
  week: SeasonWeek | null;
  /** What the server holds: null from a server that offers no share. */
  on: Readonly<Record<ActivityKind, boolean>> | null;
  offered: boolean;
  needsConsent: boolean;
  agreed: string | null;
}>;

function onOf(sharing: Sharing | undefined): ActivityGroup['on'] {
  if (sharing?.steps === undefined || sharing.distance === undefined) return null;
  return { steps: sharing.steps, distance: sharing.distance };
}

/** The board's week, while the season has one and has not ended. */
function weekOf(boards: Boards | undefined): SeasonWeek | null {
  const week = boards?.end === null ? boards.week : null;
  return week == null ? null : { startsOn: week.startsOn, endsOn: week.endsOn };
}

function consentOf(me: Me | undefined, on: ActivityGroup['on']) {
  if (me === undefined) return { offered: false, needsConsent: true, agreed: null };
  return {
    offered: on !== null && activityOffered(me.consent),
    needsConsent: needsActivityConsent(me.consent),
    agreed: me.consent.version,
  };
}

export function useActivityGroup(): ActivityGroup {
  const { groupId } = useGroupClient();
  const { onScreen, several } = useMyGroups();
  const on = onOf(useSharing().data);
  return {
    groupId,
    groupName: several ? (onScreen?.name ?? null) : null,
    week: weekOf(useBoards().data),
    on,
    ...consentOf(useMe().data, on),
  };
}

function useActivityPorts(): ActivityPorts {
  const { client, groupId } = useGroupClient();
  const queryClient = useQueryClient();
  const live = liveNow();
  return {
    total: (kind, week) =>
      weekTotal(kind, week, {
        port: healthPort,
        today: localDateOf(new Date()),
        nowMs: Date.now(),
        live,
      }),
    put: (kind, total, start) => putActivityShare(client, kind, total, { start }),
    stop: (kind) => deleteActivityShare(client, kind),
    note: (kind, on) => {
      queryClient.setQueryData<Sharing>(queryKeys.sharing(groupId), (before) =>
        before === undefined ? before : { ...before, [kind]: on },
      );
      void queryClient.invalidateQueries({ queryKey: queryKeys.boards(groupId) });
    },
    live,
  };
}

/** A tick that moves each time the app comes back to the front. */
function useForegroundTick(): number {
  const [tick, setTick] = useState(0);
  useEffect(() => {
    const listening = AppState.addEventListener('change', (state) => {
      if (state === 'active') setTick((count) => count + 1);
    });
    return () => listening.remove();
  }, []);
  return tick;
}

/** The totals this phone last sent, by group, kind and week, so the same figure is not sent twice. */
const lastSent = new Map<string, number>();
const sentKey = (groupId: string, kind: ActivityKind, startsOn: string) =>
  `${groupId}|${kind}|${startsOn}`;

/** Sends the week's total for each kind that is on, for the group on screen. */
export function useActivityShareSync(group: ActivityGroup): void {
  const ports = useRef(useActivityPorts());
  ports.current = useActivityPorts();
  const foreground = useForegroundTick();
  const [retry, setRetry] = useState(0);
  const tries = useRef(0);
  const kinds = ACTIVITY_KINDS.filter((kind) => group.on?.[kind] === true).join(',');
  const week = group.week === null ? '' : `${group.week.startsOn},${group.week.endsOn}`;
  useEffect(() => {
    if (kinds === '' || week === '') return;
    const [startsOn = '', endsOn = ''] = week.split(',');
    let timer: ReturnType<typeof setTimeout> | undefined;
    const sends = (kinds.split(',') as ActivityKind[]).map(async (kind) => {
      const key = sentKey(group.groupId, kind, startsOn);
      const done = await updateShare(
        ports.current,
        kind,
        { startsOn, endsOn },
        lastSent.get(key) ?? null,
      );
      if (done.sent !== null) lastSent.set(key, done.sent);
      return done.outcome;
    });
    void Promise.all(sends).then((outcomes) => {
      if (!outcomes.includes('retry')) {
        tries.current = 0;
        return;
      }
      const wait = RETRY_AFTER_MS[tries.current];
      if (wait === undefined) return;
      tries.current += 1;
      timer = setTimeout(() => setRetry((count) => count + 1), wait);
    });
    return () => clearTimeout(timer);
  }, [group.groupId, kinds, week, foreground, retry]);
}

export type ActivityActions = Readonly<{
  /** The kind whose sheet is open, or null. */
  asking: ActivityKind | null;
  ask: (kind: ActivityKind) => void;
  closeAsk: () => void;
  turnOn: (kind: ActivityKind) => Promise<StartOutcome['kind'] | 'no'>;
  turnOff: (kind: ActivityKind) => void;
  busy: boolean;
}>;

export function useActivityActions(group: ActivityGroup): ActivityActions {
  const ports = useActivityPorts();
  const toast = useToast();
  const [asking, setAsking] = useState<ActivityKind | null>(null);
  const [busy, setBusy] = useState(false);
  const turnOn = async (kind: ActivityKind) => {
    if (group.week === null) return 'no' as const;
    setBusy(true);
    const outcome = await startShare(ports, kind, group.week);
    setBusy(false);
    if (outcome.kind === 'on') {
      // the start sent this figure: the sync that follows the switch turning on need not send it again
      lastSent.set(sentKey(group.groupId, kind, group.week.startsOn), outcome.total);
      toast.show(ACTIVITY_KIND_COPY[kind].started);
    }
    if (outcome.kind === 'failed') toast.show(userMessage(outcome.error));
    return outcome.kind;
  };
  const turnOff = (kind: ActivityKind) => {
    if (busy) return;
    setBusy(true);
    void stopShare(ports, kind).then((outcome) => {
      setBusy(false);
      toast.show(
        outcome === 'stopped' ? ACTIVITY_KIND_COPY[kind].stopped : ACTIVITY_SHARE_COPY.couldNotStop,
      );
    });
  };
  return { asking, ask: setAsking, closeAsk: () => setAsking(null), turnOn, turnOff, busy };
}

/** The week's total as the sheet shows it before anything is sent: read once the sheet opens. */
export function usePreviewTotal(kind: ActivityKind | null, week: SeasonWeek | null) {
  const [read, setRead] = useState<
    Readonly<{ state: 'reading' } | { state: 'read'; total: number | null }>
  >({
    state: 'reading',
  });
  const startsOn = week?.startsOn ?? null;
  const endsOn = week?.endsOn ?? null;
  useEffect(() => {
    if (kind === null || startsOn === null || endsOn === null) return;
    let mounted = true;
    setRead({ state: 'reading' });
    const live = liveNow();
    const ctx = { port: healthPort, today: localDateOf(new Date()), nowMs: Date.now(), live };
    void weekTotal(kind, { startsOn, endsOn }, ctx).then((found) => {
      if (mounted && live()) setRead({ state: 'read', total: found?.total ?? null });
    });
    return () => {
      mounted = false;
    };
  }, [kind, startsOn, endsOn]);
  return read;
}
