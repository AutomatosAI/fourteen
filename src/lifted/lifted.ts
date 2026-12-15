// What you lifted (PRD-002 US-204): the kilos used on a move of a workout's main part, kept in the
// encrypted store on this phone only and shown next time ("Last time: 20 kg"). No request, query
// key, cache entry or log line ever carries them (__tests__/lifted-privacy.test.ts and
// src/api/__tests__/request-bodies.test.ts prove it). Kept by the move's name, as a person would
// say it again, so "Goblet squat" in any workout finds the same; a value typed again in the same
// workout replaces this time's and keeps last time's. A move's slot is "move:" and that name, and
// every read is of an own property, so a move called "constructor" or "__proto__" is kept like any
// other and never reads or breaks the object's own machinery. Leaving empties the store
// (src/session/leave.ts). Pure.

import { z } from 'zod';

export const LIFTED_STORAGE_KEY = 'fourteen.lifted';

/** The kilos a value may be: a slip ("2000") is refused, not kept. */
export const KG_FEWEST = 0.5;
export const KG_MOST = 500;
/** The most moves kept: the oldest go first. */
export const MOVES_MOST = 200;

const KgSchema = z.number().min(KG_FEWEST).max(KG_MOST);
const Moment = z.number().int().nonnegative();
const UsedSchema = z.object({ kg: KgSchema, at: Moment });
export type Used = z.infer<typeof UsedSchema>;

const EntrySchema = UsedSchema.extend({ before: UsedSchema.nullable() });

export const LiftedSchema = z.object({ moves: z.record(z.string().min(1), EntrySchema) });
export type Lifted = z.infer<typeof LiftedSchema>;

export const NOTHING_LIFTED: Lifted = Object.freeze({ moves: {} });

/** The name a move is kept by: trimmed, one space, lower case. */
export function moveKey(name: string): string {
  return name.trim().replace(/\s+/g, ' ').toLocaleLowerCase();
}

const SLOT = 'move:';

/** The move's slot in the kept object: never a name the object itself answers to. */
function slotOf(name: string): string {
  return SLOT + moveKey(name);
}

type Entry = Lifted['moves'][string];

/** The kept entry for a move, read as an own property only. */
function entryOf(lifted: Lifted, name: string): Entry | undefined {
  const slot = slotOf(name);
  return Object.hasOwn(lifted.moves, slot) ? lifted.moves[slot] : undefined;
}

/** What was used last time, for a workout started at `startedAt`; null when nothing is kept. */
export function lastTime(lifted: Lifted, name: string, startedAt: number): Used | null {
  const entry = entryOf(lifted, name);
  if (entry === undefined) return null;
  return entry.at < startedAt ? { kg: entry.kg, at: entry.at } : entry.before;
}

/** What was typed this time, in the workout started at `startedAt`; null when nothing yet. */
export function thisTime(lifted: Lifted, name: string, startedAt: number): number | null {
  const entry = entryOf(lifted, name);
  return entry !== undefined && entry.at >= startedAt ? entry.kg : null;
}

/** The kilos used on a move now; the oldest moves go past MOVES_MOST. */
export function withLifted(
  lifted: Lifted,
  name: string,
  kg: number,
  input: Readonly<{ now: number; startedAt: number }>,
): Lifted {
  const key = slotOf(name);
  const was = entryOf(lifted, name);
  const before = was === undefined ? null : was.at >= input.startedAt ? was.before : was;
  const others = Object.entries(lifted.moves).filter(([each]) => each !== key);
  const kept = others.sort(([, a], [, b]) => b.at - a.at).slice(0, MOVES_MOST - 1);
  const entry = {
    kg,
    at: input.now,
    before: before === null ? null : { kg: before.kg, at: before.at },
  };
  return { moves: Object.fromEntries([[key, entry], ...kept]) };
}

/** Kilos as typed ("20", "22.5", "22,5"); null for anything that is not a value in range. */
export function typedKilos(typed: string): number | null {
  const text = typed.trim().replace(',', '.');
  if (!/^\d{1,3}(\.\d{1,2})?$/.test(text)) return null;
  const kg = Number(text);
  return kg >= KG_FEWEST && kg <= KG_MOST ? kg : null;
}

/** "20 kg", "22.5 kg". */
export function kilosWords(kg: number): string {
  return `${String(Math.round(kg * 100) / 100)} kg`;
}

/** A kilos field as it is typed: the value to keep now, and whether to say it is not one. */
export type KilosTyping = Readonly<{ keep: number | null; wrong: boolean }>;

/**
 * What the field does with what is typed: a valid value is kept at once, so Done tapped straight
 * after typing loses nothing; a value that is not one is said only once the field is left
 * (`left`), never while the person is still typing it; an empty field is neither.
 */
export function kilosTyping(typed: string, left: boolean): KilosTyping {
  if (typed.trim() === '') return { keep: null, wrong: false };
  const kg = typedKilos(typed);
  return { keep: kg, wrong: left && kg === null };
}
