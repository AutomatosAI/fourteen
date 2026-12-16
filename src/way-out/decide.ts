// When the way-out card shows under Auto's reply in the private thread (PRD-003 US-306), and which:
// a pure decision from what the person just wrote, the pint presses of the last seven days
// (GET /v1/today `pint.lastSevenDays`), the offer (GET /v1/me `offer`, as this phone opens it),
// what was drawn before (memory.ts) and whether a safety card shows.
// - "Step back" (wants-out list): only for someone in a group; works with no offer.
// - The offer (a slip told, or three presses in seven days): only with an offer this phone can open,
//   at most once in 30 days, never within 90 days of "Not now".
// - Never with a safety card: the safety card wins. Only under Auto's latest finished reply, and a
//   new card only under a reply that has just come (FRESH_MS): opening an old thread draws none.
// - A card drawn stays under its reply until a button closes it. Nothing here is sent or logged.
// Pure.

import { toldASlip, wantsOut } from './phrases';
import type { OfferLink } from './offer';

export const DAY_MS = 24 * 60 * 60 * 1000;
/** The offer shows at most once in this many days. */
export const OFFER_EVERY_DAYS = 30;
/** "Not now" on the offer rests it for this many days. */
export const OFFER_REST_DAYS = 90;
/** Presses of the pint button in seven days that bring the offer. */
export const PRESSES_FOR_OFFER = 3;
/** A new card is drawn only under a reply this recent. */
export const FRESH_MS = 60 * 60 * 1000;

export type CardKind = 'stepBack' | 'offer';

export type WayOutCard =
  Readonly<{ kind: 'stepBack' }> | Readonly<{ kind: 'offer'; name: string; address: string }>;

/** What the phone keeps about the card (memory.ts): never sent, cleared by leaving. */
export type CardMemory = Readonly<{
  /** When the offer was last drawn; null before. */
  offerShownAt: string | null;
  /** Until when "Not now" rests the offer; null when it does not. */
  offerRestsUntil: string | null;
  /** The card drawn now: under which reply (its time), which, and whether a button closed it. */
  drawn: Readonly<{ under: string; kind: CardKind; closed: boolean }> | null;
}>;

export const NO_MEMORY: CardMemory = Object.freeze({
  offerShownAt: null,
  offerRestsUntil: null,
  drawn: null,
});

/** Auto's latest finished reply: when it came, and what the person wrote to it (null: the pint). */
export type LatestReply = Readonly<{ at: string; written: string | null }>;

export type WayOutInput = Readonly<{
  reply: LatestReply | null;
  /** The person's presses in the last seven days; null when not read (an older server). */
  presses: number | null;
  offer: OfferLink | null;
  inGroup: boolean;
  /** A safety card shows in the thread. */
  safety: boolean;
  memory: CardMemory;
  now: Date;
}>;

const since = (at: string | null, now: Date) =>
  at === null ? Number.POSITIVE_INFINITY : now.getTime() - Date.parse(at);

/** The offer may be drawn now: not within 30 days of the last, nor while "Not now" rests it. */
export function offerMayShow(memory: CardMemory, now: Date): boolean {
  const rested =
    memory.offerRestsUntil === null || now.getTime() >= Date.parse(memory.offerRestsUntil);
  return rested && since(memory.offerShownAt, now) >= OFFER_EVERY_DAYS * DAY_MS;
}

function cardOf(kind: CardKind, input: WayOutInput): WayOutCard | null {
  if (kind === 'stepBack') return input.inGroup ? { kind: 'stepBack' } : null;
  return input.offer === null ? null : { kind: 'offer', ...input.offer };
}

function newCard(input: WayOutInput, reply: LatestReply): WayOutCard | null {
  if (since(reply.at, input.now) > FRESH_MS) return null;
  const written = reply.written ?? '';
  if (input.inGroup && wantsOut(written)) return { kind: 'stepBack' };
  const asked = toldASlip(written) || (input.presses ?? 0) >= PRESSES_FOR_OFFER;
  return asked && offerMayShow(input.memory, input.now) ? cardOf('offer', input) : null;
}

/** The card under Auto's latest reply, or none. */
export function wayOutCard(input: WayOutInput): WayOutCard | null {
  const { reply, memory } = input;
  if (input.safety || reply === null) return null;
  if (memory.drawn?.under === reply.at) {
    return memory.drawn.closed ? null : cardOf(memory.drawn.kind, input);
  }
  return newCard(input, reply);
}

/** The memory once a card is drawn under a reply: the offer's 30 days start now. */
export function drawnMemory(
  memory: CardMemory,
  card: WayOutCard,
  under: string,
  now: Date,
): CardMemory {
  if (memory.drawn?.under === under) return memory;
  const shown = card.kind === 'offer' ? now.toISOString() : memory.offerShownAt;
  return { ...memory, offerShownAt: shown, drawn: { under, kind: card.kind, closed: false } };
}

/** The memory once a button closes the card; "Not now" on the offer rests it for 90 days. */
export function closedMemory(memory: CardMemory, notNow: boolean, now: Date): CardMemory {
  if (memory.drawn === null) return memory;
  const rests =
    notNow && memory.drawn.kind === 'offer'
      ? new Date(now.getTime() + OFFER_REST_DAYS * DAY_MS).toISOString()
      : memory.offerRestsUntil;
  return { ...memory, offerRestsUntil: rests, drawn: { ...memory.drawn, closed: true } };
}
