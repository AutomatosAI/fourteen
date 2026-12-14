// What the phone remembers about Health (US-105, US-106), in the encrypted store: the ask's memory
// (src/lib/ask-policy.ts: "Not now" and when, or that the system's prompt was shown) and whether the
// person switched reading off in Settings. Workouts are read only once the prompt was shown and
// while reading is on. Pure.

import { z } from 'zod';

import { AskMemorySchema, NEVER_ASKED, offerAsk } from '../lib/ask-policy';

export const HEALTH_STORAGE_KEY = 'fourteen.health';

export const HealthMemorySchema = z.object({
  ask: AskMemorySchema,
  /** The person switched reading off in Settings. */
  off: z.boolean(),
});
export type HealthMemory = z.infer<typeof HealthMemorySchema>;

export const HEALTH_FIRST: HealthMemory = Object.freeze({ ask: NEVER_ASKED, off: false });

/** Workouts are read: the system's prompt was shown and reading is not switched off. */
export function isReading(memory: HealthMemory): boolean {
  return memory.ask.asked && !memory.off;
}

/** Whether the app offers its Health ask by itself now (after the targets step, or on Today). */
export function offerHealthAsk(memory: HealthMemory, now: number): boolean {
  return offerAsk(memory.ask, now);
}
