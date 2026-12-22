// "Let coaches see my week" wired to the phone (US-305): the switch in the encrypted store, the
// kinds the phone reads now (src/health, src/health-more: nothing new is asked of Health), the week
// read for a screen and for a turn (never holding a message up: read-week.ts withinLimit), and what
// a 403 health_consent_required does: the switch goes off and the thread shows the consent step.
// Nothing here is sent or logged but a failure's class: the turn carries the week
// (src/coaches/use-thread.ts). Tests never import this file: they test week.ts and read-week.ts.

import { useEffect, useState, useSyncExternalStore } from 'react';

import { isApiError } from '../api/errors';
import { isReading } from '../health/memory';
import { healthPort } from '../health/native';
import { healthMemory } from '../health/use-health';
import { hasAsked } from '../health-more/memory';
import { moreMemory } from '../health-more/use-health-more';
import { localDateOf } from '../lib/local-day';
import { memoryStore } from '../lib/memory-store';
import { keptEntry, useKept } from '../lib/use-kept';
import { liveNow } from '../session/generation';
import { COACH_WEEK_STORAGE_KEY, CoachWeekSwitchSchema, WEEK_OFF } from './memory';
import { readWeek, WEEK_READ_LIMIT_MS, withinLimit, type WeekKinds } from './read-week';
import { takesWeek, weekOffered, type CoachWeek } from './week';

export const coachWeekEntry = keptEntry(COACH_WEEK_STORAGE_KEY, CoachWeekSwitchSchema, WEEK_OFF);

export function useCoachWeekOn(): boolean {
  return useKept(coachWeekEntry).on;
}

export function setCoachWeek(on: boolean): void {
  coachWeekEntry.set({ on });
}

/** The kinds the phone reads now, as the app remembers them. */
function kindsNow(): WeekKinds {
  const more = moreMemory.get();
  return {
    workouts: isReading(healthMemory.get()),
    sleep: hasAsked(more, 'sleep'),
    restingHeart: hasAsked(more, 'restingHeart'),
    steps: hasAsked(more, 'steps'),
  };
}

/** The week as it would be sent now; null when the phone reads none of it. */
export function readWeekNow(): Promise<CoachWeek | null> {
  return readWeek({
    port: healthPort,
    kinds: kindsNow(),
    today: localDateOf(new Date()),
    nowMs: Date.now(),
    live: liveNow(),
  });
}

/**
 * The week a private turn with this coach carries: none while off, for Chef, or after the limit, and
 * none on a phone that reads Health Connect, whatever the switch says.
 */
export async function weekForTurn(coach: string): Promise<CoachWeek | undefined> {
  if (!weekOffered(healthPort.source)) return undefined;
  if (!takesWeek(coach) || !coachWeekEntry.get().on) return undefined;
  const week = await withinLimit(readWeekNow(), WEEK_READ_LIMIT_MS, null);
  return week ?? undefined;
}

/** Bumped each time the server asks for the health wording: the thread shows the consent step. */
const consentAsked = memoryStore(0);

/** A refused turn: a 403 health_consent_required turns the switch off and asks for the wording. */
export function weekRefused(error: unknown): void {
  if (!isApiError(error) || error.code !== 'health_consent_required') return;
  setCoachWeek(false);
  consentAsked.update((count) => count + 1);
}

/** How many times the server asked for the wording this launch: a change opens the step. */
export function useConsentAsked(): number {
  return useSyncExternalStore(consentAsked.subscribe, consentAsked.get, consentAsked.get);
}

/** The week read for a screen while it is open: undefined while it is read. */
export function useWeekFigures(open: boolean): CoachWeek | null | undefined {
  const [week, setWeek] = useState<CoachWeek | null | undefined>(undefined);
  useEffect(() => {
    if (!open) return;
    let mounted = true;
    setWeek(undefined);
    void readWeekNow().then((read) => {
      if (mounted) setWeek(read);
    });
    return () => {
      mounted = false;
    };
  }, [open]);
  return week;
}
