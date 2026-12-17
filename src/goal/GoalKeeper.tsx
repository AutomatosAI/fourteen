// Keeps the figure in each group's goal in step with the money kept (PRD-004 US-410), mounted once
// in the tabs layout and drawing nothing. The figure changes with a dry day and with the usual week;
// each change is sent once, quietly, and one that could not go (no signal) is tried again a few
// times, further apart, then when the app comes back to the front or the group's Today is read again.
// Nothing is asked of the server unless it has goals, the person agreed to the wording that names
// them and this phone holds a usual week; and only a group where the switch is on is read further.
// A Today kept from an earlier launch is never used: an older figure must not go over a newer one.

import { useQuery } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';

import { queryKeys } from '../api/query-keys';
import { moreOffered, needsMoreConsent } from '../consent/health';
import type { UsualWeek } from '../drinks/drinks';
import { useDrinks } from '../drinks/use-drinks';
import { currentGroup } from '../group/api';
import { useGroupClient, useMyGroups } from '../group/use-on-screen';
import { useMe } from '../onboarding/use-me';
import { readSharing } from '../sharing/api';
import { readToday } from '../today/api';
import { blockerOf, figureOf } from './figure';
import { updateAdded } from './sync';
import { inTurn, useGoalPorts } from './use-goal-share';

const RETRY_AFTER_MS = Object.freeze([15_000, 60_000, 300_000]);
/** When this launch began: Today's answer is used only when it was read since. */
const OPENED_AT = Date.now();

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

/** The figure for this group now: null while it is not on, not known afresh, or cannot be added. */
function useFigure(groupId: string, usual: UsualWeek) {
  const { client } = useGroupClient(groupId);
  const sharing = useQuery({
    queryKey: queryKeys.sharing(groupId),
    queryFn: () => readSharing(client),
  }).data;
  const on = sharing?.goal === true;
  const today = useQuery({
    queryKey: queryKeys.today(groupId),
    queryFn: () => readToday(client),
    enabled: on,
  });
  const group = useQuery({
    queryKey: queryKeys.group(groupId),
    queryFn: () => currentGroup(client),
    enabled: on,
  }).data;
  const dry = today.dataUpdatedAt >= OPENED_AT ? today.data?.dry : undefined;
  const goal = group?.goal ?? null;
  const known = on && dry !== undefined && goal !== null && blockerOf(usual, dry, goal) === null;
  return { figure: known ? figureOf(usual, dry) : null, readAt: today.dataUpdatedAt };
}

function KeepInStep({ groupId, usual }: { readonly groupId: string; readonly usual: UsualWeek }) {
  const { figure, readAt } = useFigure(groupId, usual);
  const { ports } = useGoalPorts(groupId);
  const newest = useRef(figure);
  newest.current = figure;
  const foreground = useForegroundTick();
  const [retry, setRetry] = useState(0);
  const tries = useRef(0);
  const amount = figure?.amount ?? null;
  const currency = figure?.currency ?? null;
  useEffect(() => {
    if (amount === null || currency === null) return undefined;
    let stopped = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    void inTurn(groupId, () => updateAdded(ports(), () => newest.current)).then((outcome) => {
      if (outcome !== 'retry') {
        tries.current = 0;
        return;
      }
      const wait = RETRY_AFTER_MS[tries.current];
      if (stopped || wait === undefined) return;
      tries.current += 1;
      timer = setTimeout(() => setRetry((count) => count + 1), wait);
    });
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [groupId, ports, amount, currency, readAt, foreground, retry]);
  return null;
}

export function GoalKeeper() {
  const consent = useMe().data?.consent;
  const { groups } = useMyGroups();
  const usual = useDrinks();
  if (consent === undefined || !moreOffered(consent) || needsMoreConsent(consent)) return null;
  if (usual === null) return null;
  return groups.map((group) => <KeepInStep key={group.id} groupId={group.id} usual={usual} />);
}
