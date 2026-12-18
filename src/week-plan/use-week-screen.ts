// One week of the week screen (PRD-004 US-401): what it shows (view.ts) and what its buttons do.
// With nothing planned a suggestion is asked for as it opens. "Use this plan" keeps it as it is;
// "Change it" starts from the days on screen. Keeping needs the wording that names the week ahead
// ("2027-05"): a person without it, or one the server says is without it, is shown the lines first,
// then what they asked for carries on (src/consent/MoreFirst.tsx). The suggestion keeps the mornings
// after the person's big nights clear (src/big-nights/nights.ts avoidFor: dates only), and its days are
// given the type of the programme the person follows (US-411). Taking days out never needs the wording.

import { useCallback, useEffect, useRef, useState } from 'react';

import { avoidFor, type BigNight } from '../big-nights/nights';
import { isMoreRefusal, useMoreFirst } from '../consent/MoreFirst';
import { needsMoreConsent } from '../consent/health';
import { useOneAtATime } from '../lib/one-at-a-time';
import { useMe } from '../onboarding/use-me';
import { useNextSession } from '../programmes/use-next-session';
import { useToast } from '../ui';
import { dropsOnly, fromToday, withSessions } from './plan-draft';
import { weekRefusalWords } from './refusals';
import type { PlannedDay } from './schemas';
import { WEEK_PLAN_COPY } from './strings';
import { useKeepWeek, useProposal, useWeekPlan } from './use-week-plan';
import { asksAtOnce, weekViewOf, type WeekView } from './view';

function useSaveWeek(week: string, today: string, done: () => void) {
  const toast = useToast();
  const once = useOneAtATime();
  const more = useMoreFirst();
  const keep = useKeepWeek(week);
  const consent = useMe().data?.consent;
  const agreed = consent !== undefined && !needsMoreConsent(consent);
  const run = (days: readonly PlannedDay[], drops: readonly string[] | null) =>
    once((settled) => {
      keep
        .mutateAsync({ days, drops })
        .then(() => {
          done();
          toast.show(days.length === 0 ? WEEK_PLAN_COPY.takenBack : WEEK_PLAN_COPY.kept);
        })
        .catch((error: unknown) => {
          if (isMoreRefusal(error)) more.ask(() => run(days, drops));
          else toast.show(weekRefusalWords(error));
        })
        .finally(settled);
    });
  const save = (wanted: readonly PlannedDay[], kept: readonly PlannedDay[]) => {
    const days = fromToday(wanted, today);
    const drops = agreed ? null : dropsOnly(fromToday(kept, today), days);
    if (drops === null) more.first(() => run(days, null));
    else run(days, drops);
  };
  return { save, saving: keep.isPending, more };
}

/** The nights as one value that changes when any is marked or taken back (kept in memory only). */
const eveningsKept = (nights: readonly BigNight[]) =>
  nights.map((night) => `${night.date} ${night.told}`).join();

export function useWeekScreen(week: string, today: string, nights: readonly BigNight[]) {
  const plan = useWeekPlan(week);
  const proposal = useProposal(week);
  const [changing, setChanging] = useState<readonly PlannedDay[] | null>(null);
  const { mutate, reset } = proposal;
  const done = useCallback(() => {
    setChanging(null);
    reset();
  }, [reset]);
  const saving = useSaveWeek(week, today, done);
  const followed = useNextSession()?.type ?? null;
  const seen = weekViewOf({ plan: plan.data, failed: plan.isError, changing, proposal });
  const view: WeekView =
    seen.kind === 'suggested' ? { ...seen, days: withSessions(seen.days, followed) } : seen;
  const clear = eveningsKept(nights);
  const askedWith = useRef(clear);
  const suggest = useCallback(() => {
    askedWith.current = clear;
    mutate(avoidFor(week, nights));
  }, [mutate, week, nights, clear]);
  const atOnce = asksAtOnce(view, plan);
  useEffect(() => {
    if (atOnce) suggest();
  }, [atOnce, suggest]);
  useEffect(() => {
    // a night marked or taken back while a suggestion is on screen: set out again around it
    if (view.kind === 'suggested' && askedWith.current !== clear) suggest();
  }, [view.kind, clear, suggest]);
  return {
    plan,
    view,
    suggest,
    suggestionError: proposal.error,
    /** A change starts from an answer read since the screen opened, never the phone's older copy. */
    canChange: plan.isFetchedAfterMount && !plan.isRefetchError,
    change: (from: readonly PlannedDay[]) => setChanging(fromToday(from, today)),
    setChanging,
    /** Back from changing to what was on screen before it. */
    stopChanging: () => setChanging(null),
    /** Back from a suggestion to the week kept. */
    leaveSuggestion: reset,
    save: (days: readonly PlannedDay[]) => saving.save(days, plan.data?.days ?? []),
    saving: saving.saving,
    more: saving.more,
  };
}

export type WeekScreenState = ReturnType<typeof useWeekScreen>;
