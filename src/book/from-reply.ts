// "Make it a workout" and "Make it a recipe" on a coach's reply in a private thread (PRD-002
// US-204): the reply's screened words, held for the one ask screen that opens next and taken by
// it once. Held in memory only, for the session it was set in: after a leave
// (src/session/generation.ts) it is nobody's. Pure over the generation.

import { currentGeneration } from '../session/generation';
import type { ContentKind } from './content';

export type FromReply = Readonly<{ kind: ContentKind; text: string }>;

let held: Readonly<{ reply: FromReply; generation: number }> | null = null;

/** Holds a reply's words for the ask screen of its kind. */
export function holdReply(reply: FromReply): void {
  held = { reply, generation: currentGeneration() };
}

/** The reply held for this kind, once; null when none is, or it was held before a leave. */
export function takeReply(kind: ContentKind): FromReply | null {
  const taken = held;
  if (taken === null || taken.reply.kind !== kind) return null;
  held = null;
  return taken.generation === currentGeneration() ? taken.reply : null;
}
