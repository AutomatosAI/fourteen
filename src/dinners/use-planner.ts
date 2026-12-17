// Chef writing the dinners wired to the app (planner.ts): one planner for the session, made again
// after a leave, whose ask goes on when the person leaves the screen; the drafts not decided on and
// the shopping list's ticks in the phone's own store (drafts.ts, ticks.ts), each shared by every
// screen that reads it. Nothing here goes through TanStack Query, and no tick reaches a request.
// Tests never import this file (it opens the native store).

import { useCallback, useMemo, useSyncExternalStore } from 'react';

import { useApiClient } from '../app-state/session';
import { useAuthSession } from '../auth/AuthRoot';
import { keptEntry, useKept } from '../lib/use-kept';
import { useMe } from '../onboarding/use-me';
import { currentGeneration, liveNow } from '../session/generation';
import { requestDinnersDraft } from './api';
import type { DinnerChoices } from './ask';
import {
  draftFor,
  DRAFTS_STORAGE_KEY,
  DraftsSchema,
  withDraft,
  withoutDraft,
  type Drafted,
} from './drafts';
import { createPlanner, type Planner, type PlannerState } from './planner';
import { cleared, ticksFor, TICKS_STORAGE_KEY, TicksSchema, toggled } from './ticks';
import { dinnersToday, weeksFrom } from './week';

const draftsEntry = keptEntry(DRAFTS_STORAGE_KEY, DraftsSchema, null);
const ticksEntry = keptEntry(TICKS_STORAGE_KEY, TicksSchema, null);

let made: Readonly<{ generation: number; planner: Planner }> | null = null;

/** This session's planner; a leave (a new generation) starts a fresh one. */
function sessionPlanner(): Planner {
  const generation = currentGeneration();
  if (made === null || made.generation !== generation) {
    made = { generation, planner: createPlanner() };
  }
  return made.planner;
}

/** Today on the clock the dinners' weeks are read on (week.ts). */
export function useDinnersToday(): string {
  const inGroup = useMe().data?.group != null;
  return dinnersToday(new Date(), inGroup);
}

export type PlannerHook = Readonly<{
  state: PlannerState;
  ask: (week: string, choices: DinnerChoices) => void;
  dealtWith: () => void;
}>;

export function usePlanner(): PlannerHook {
  const client = useApiClient();
  const owner = useAuthSession().ownerId;
  const today = useDinnersToday();
  const planner = sessionPlanner();
  const state = useSyncExternalStore(planner.subscribe, planner.state, planner.state);
  const ask = useCallback(
    (week: string, choices: DinnerChoices) => {
      if (owner === null) return;
      void planner.ask({
        week,
        choices,
        send: (wanted) => requestDinnersDraft(client, wanted),
        keep: (draft: Drafted) =>
          draftsEntry.set(withDraft(draftsEntry.get(), owner, draft, today)),
        live: liveNow(),
      });
    },
    [planner, client, owner, today],
  );
  return { state, ask, dealtWith: planner.dealtWith };
}

/** The week's draft the person has not decided on, and putting it away once they have. */
export function useUndecided(
  week: string,
): Readonly<{ draft: Drafted | null; decided: () => void }> {
  const owner = useAuthSession().ownerId;
  const draft = draftFor(useKept(draftsEntry), owner, week);
  const decided = useCallback(() => {
    if (owner !== null) draftsEntry.set(withoutDraft(draftsEntry.get(), owner, week));
  }, [owner, week]);
  return { draft, decided };
}

/** The weeks, of this one and the next, with a draft that waits to be read. */
export function useUndecidedWeeks(): readonly string[] {
  const owner = useAuthSession().ownerId;
  const drafts = useKept(draftsEntry);
  const { current, next } = weeksFrom(useDinnersToday());
  return [current, next].filter((week) => draftFor(drafts, owner, week) !== null);
}

export type TicksHook = Readonly<{
  ticked: ReadonlySet<string>;
  /** Ticks or unticks one; `list` is every key on the list now. */
  toggle: (key: string, list: readonly string[]) => void;
  clear: () => void;
}>;

export function useTicks(week: string): TicksHook {
  const owner = useAuthSession().ownerId;
  const today = useDinnersToday();
  const kept = useKept(ticksEntry);
  const ticked = useMemo(() => ticksFor(kept, owner, week), [kept, owner, week]);
  const toggle = useCallback(
    (key: string, list: readonly string[]) => {
      if (owner === null) return;
      ticksEntry.set(toggled(ticksEntry.get(), { owner, week, today, key, list }));
    },
    [owner, week, today],
  );
  const clear = useCallback(() => {
    if (owner !== null) ticksEntry.set(cleared(ticksEntry.get(), { owner, week, today }));
  }, [owner, week, today]);
  return { ticked, toggle, clear };
}
