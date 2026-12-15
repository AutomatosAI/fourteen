// A line's cheer as the chat draws it (PRD-002 US-207): only on a line about a friend (a check-in,
// a challenge done, a plan, a book entry; never the person's own, never a group-done line), with
// how many and who. The phone's own tap shows at once (`wanted`) until the next poll brings the
// server's answer, which then agrees. Pure.

import { listInWords } from '../lib/words';
import type { ChatEvent } from '../chat/schemas';
import { CHEERED_TYPES, type Cheers } from './schemas';
import { CHEER_COPY } from './strings';

export type CheerView = Readonly<{
  eventId: string;
  count: number;
  you: boolean;
  /** "Cheered by Ana and you"; null while nobody has. */
  by: string | null;
}>;

const NONE: Cheers = Object.freeze({ count: 0, you: false, by: [] });

function friendOf(event: ChatEvent): boolean {
  if (!(CHEERED_TYPES as readonly string[]).includes(event.type)) return false;
  const member = (event.data as { member?: { you: boolean } | null }).member;
  return member !== null && member !== undefined && !member.you;
}

function byWords(cheers: Cheers, you: boolean): string | null {
  const others = cheers.by.filter((member) => !member.you).map((member) => member.displayName);
  const names = you ? [...others, CHEER_COPY.you] : others;
  return names.length === 0 ? null : CHEER_COPY.by(listInWords(names));
}

/** The cheer a line offers; null for one that takes none. `wanted` is the phone's own tap. */
export function cheerOf(event: ChatEvent, wanted: boolean | undefined): CheerView | null {
  if (!friendOf(event)) return null;
  const cheers = event.cheers ?? NONE;
  const you = wanted ?? cheers.you;
  const shift = you === cheers.you ? 0 : you ? 1 : -1;
  return {
    eventId: event.id,
    count: Math.max(0, cheers.count + shift),
    you,
    by: byWords(cheers, you),
  };
}
