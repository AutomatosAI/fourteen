// What the phone remembers about US-210's asks, in the encrypted store: which kinds the person has
// said yes to in the app's own words (each asked for on its own, when first wanted), so the
// system's prompt is not shown again and the figures are read; and the first day of the latest
// season that has begun, so "Since you stopped" still has it while the group waits for its next
// season (Today then names the one to come). No figure is kept: each is read from
// the store when a card opens and held on screen only. Leaving the session clears the entry with
// the rest of the store (src/session/leave.ts). Pure.

import { z } from 'zod';

import type { MoreKind } from '../health/types';

export const HEALTH_MORE_STORAGE_KEY = 'fourteen.health-more';

/** The four kinds, in the order Me shows them. */
export const MORE_KINDS = Object.freeze([
  'steps',
  'distance',
  'sleep',
  'restingHeart',
] as const satisfies readonly MoreKind[]);

export const MoreMemorySchema = z.object({
  /** The kinds whose system prompt was shown after the person said yes here. */
  asked: z.array(z.enum(MORE_KINDS)),
  /** The first day of the latest season seen running or ended; an older entry has none. */
  begun: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .nullable()
    .optional(),
});
export type MoreMemory = z.infer<typeof MoreMemorySchema>;

export const MORE_FIRST: MoreMemory = Object.freeze({ asked: [], begun: null });

export function hasAsked(memory: MoreMemory, kind: MoreKind): boolean {
  return memory.asked.includes(kind);
}

/** The prompt for this kind was shown: remembered once. */
export function withAsked(memory: MoreMemory, kind: MoreKind): MoreMemory {
  if (hasAsked(memory, kind)) return memory;
  return Object.freeze({ ...memory, asked: [...memory.asked, kind] });
}

/** The season Today names, as far as this needs it. */
export type SeasonSeen = Readonly<{ state: 'before' | 'running' | 'ended'; startsOn: string }>;

/**
 * The first day "Since you stopped" counts from: the current season's once it has begun, else the
 * latest one seen begun (the season before, while the next is still to come), else none.
 */
export function begunStartOf(season: SeasonSeen | null, memory: MoreMemory): string | null {
  if (season !== null && season.state !== 'before') return season.startsOn;
  return memory.begun ?? null;
}

/** Remembers the current season's first day once it has begun; the same memory when nothing moved. */
export function withBegun(memory: MoreMemory, season: SeasonSeen | null): MoreMemory {
  if (season === null || season.state === 'before' || memory.begun === season.startsOn)
    return memory;
  return Object.freeze({ ...memory, begun: season.startsOn });
}
