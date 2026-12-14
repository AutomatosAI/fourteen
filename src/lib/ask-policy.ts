// The ask policy (app standard rule 7.3, the template's src/push/prompt/policy.ts): a permission
// is asked for in the app's own words first, and the system's prompt comes only after the person
// says yes there. "Not now" holds the ask back for a week (a decline dated ahead of the clock holds
// it back too), and after a second "Not now" the app never offers it by itself again: only the
// place in Settings does. Once the system's prompt has been shown, the app's own ask is not offered
// again either (the system decides from then on). One memory per ask, kept on the phone
// (askMemoryOf reads it from the store's JSON). Pure.

import { z } from 'zod';

const DAY_MS = 24 * 60 * 60 * 1000;
/** How long a "Not now" holds the ask back. */
export const ASK_COOLDOWN_MS = 7 * DAY_MS;
/** After this many "Not now"s, only Settings offers the ask. */
export const ASK_MOST_DECLINES = 2;

export const AskMemorySchema = z.object({
  declines: z.number().int().nonnegative(),
  /** Epoch milliseconds of the last "Not now", or null. */
  lastDeclinedAt: z.number().int().nonnegative().nullable(),
  /** The person said yes in the app's own words, and the system's prompt was shown. */
  asked: z.boolean(),
});
export type AskMemory = z.infer<typeof AskMemorySchema>;

export const NEVER_ASKED: AskMemory = Object.freeze({
  declines: 0,
  lastDeclinedAt: null,
  asked: false,
});

function coolingDown(lastDeclinedAt: number | null, now: number): boolean {
  return lastDeclinedAt !== null && now - lastDeclinedAt < ASK_COOLDOWN_MS;
}

/** Whether the app offers its own ask by itself now (a place in Settings always may). */
export function offerAsk(memory: AskMemory, now: number): boolean {
  if (memory.asked) return false;
  if (memory.declines >= ASK_MOST_DECLINES) return false;
  return !coolingDown(memory.lastDeclinedAt, now);
}

/** "Not now": one more decline, dated now. */
export function withDecline(memory: AskMemory, now: number): AskMemory {
  return Object.freeze({ ...memory, declines: memory.declines + 1, lastDeclinedAt: now });
}

/** The person said yes and the system's prompt was shown. */
export function withAsked(memory: AskMemory): AskMemory {
  return Object.freeze({ ...memory, asked: true });
}
