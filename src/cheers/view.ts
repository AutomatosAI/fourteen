// A line's cheer as the chat draws it (PRD-002 US-207): only on a line about a friend (a check-in,
// a challenge done, a plan, a book entry; never the person's own, never a group-done line), with
// how many and who, and only when the line carries its `cheers` (a server that sends none draws no
// cheer). The phone's own tap shows at once (`wanted`) until a read brings the server's answer;
// once that answer agrees, the tap is let go (settledTaps). Pure.

import { listInWords } from '../lib/words';
import type { ChatEvent, ChatItem } from '../chat/schemas';
import { CHEERED_TYPES, type Cheers } from './schemas';
import { CHEER_COPY } from './strings';

export type CheerView = Readonly<{
  eventId: string;
  count: number;
  you: boolean;
  /** "Cheered by Ana and you"; null while nobody has. */
  by: string | null;
}>;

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

/**
 * The cheer a line offers; null for one that takes none or carries no `cheers`. `wanted` is the
 * phone's own tap.
 */
export function cheerOf(event: ChatEvent, wanted: boolean | undefined): CheerView | null {
  if (!friendOf(event)) return null;
  const cheers = event.cheers;
  if (cheers === null || cheers === undefined) return null;
  const you = wanted ?? cheers.you;
  const shift = you === cheers.you ? 0 : you ? 1 : -1;
  return {
    eventId: event.id,
    count: Math.max(0, cheers.count + shift),
    you,
    by: byWords(cheers, you),
  };
}

/**
 * The phone's taps still to show: a tap the server's answer now agrees with (the line read again
 * carries the same `you`) is let go, so it never stands over a later change made elsewhere. The
 * same map when nothing changes.
 */
export function settledTaps(
  wanted: ReadonlyMap<string, boolean>,
  items: readonly ChatItem[],
): ReadonlyMap<string, boolean> {
  if (wanted.size === 0) return wanted;
  const agreed = new Set(
    items.flatMap((item) =>
      item.kind === 'event' && wanted.get(item.id) === item.cheers?.you ? [item.id] : [],
    ),
  );
  if (agreed.size === 0) return wanted;
  return new Map([...wanted].filter(([eventId]) => !agreed.has(eventId)));
}
