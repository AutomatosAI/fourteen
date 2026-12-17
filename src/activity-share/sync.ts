// Steps and distance shared with the group, over its ports: turning a kind on (the person's own tap,
// the one PUT with `start`, the week's total read just then), turning it off (the DELETE; only once
// the server has taken it does the cached answer change; a failure is said and the switch stays
// on), and bringing each kind that is on up to date (never with `start`: a share that has gone is
// `409 not_sharing`, which turns the switch off here too, quietly; a closed week, or a wording not
// agreed, is let be; anything else is tried again later). Work that ends after the person left
// keeps nothing. Nothing is logged but a failure's class: no figure. Pure over its ports;
// use-activity-share.ts wires the app's.

import { isApiError } from '../api/errors';
import type { ActivityKind } from '../boards/schemas';
import { logger } from '../lib/logger';
import type { Live } from '../session/generation';
import type { SharedTotal, WeekTotal } from './api';
import type { SeasonWeek } from './week-total';

export type ActivityPorts = Readonly<{
  total: (kind: ActivityKind, week: SeasonWeek) => Promise<WeekTotal | null>;
  put: (kind: ActivityKind, total: WeekTotal, start: boolean) => Promise<SharedTotal>;
  stop: (kind: ActivityKind) => Promise<void>;
  /** The cached sharing answer: the switch as the server now holds it; the boards read again. */
  note: (kind: ActivityKind, on: boolean) => void;
  live: Live;
}>;

export type StartOutcome =
  | Readonly<{ kind: 'on'; total: number }>
  | Readonly<{ kind: 'noFigure' }>
  | Readonly<{ kind: 'consent' }>
  | Readonly<{ kind: 'closed' }>
  | Readonly<{ kind: 'failed'; error: unknown }>;

const classOf = (error: unknown) => (error instanceof Error ? error.name : typeof error);
const codeOf = (error: unknown) => (isApiError(error) ? error.code : undefined);

/** Turns sharing a kind on for the group, on the person's own tap: the week's total and `start`. */
export async function startShare(
  ports: ActivityPorts,
  kind: ActivityKind,
  week: SeasonWeek,
): Promise<StartOutcome> {
  const total = await ports.total(kind, week);
  if (total === null) return { kind: 'noFigure' };
  try {
    const shared = await ports.put(kind, total, true);
    if (ports.live()) ports.note(kind, true);
    return { kind: 'on', total: shared.total };
  } catch (error) {
    const code = codeOf(error);
    if (code === 'activity_consent_required') return { kind: 'consent' };
    if (code === 'week_closed') return { kind: 'closed' };
    logger.warn('[activity-share] sharing did not start', classOf(error));
    return { kind: 'failed', error };
  }
}

/** Stops sharing a kind: the DELETE first, then the switch shows off. */
export async function stopShare(
  ports: ActivityPorts,
  kind: ActivityKind,
): Promise<'stopped' | 'failed'> {
  try {
    await ports.stop(kind);
    if (ports.live()) ports.note(kind, false);
    return 'stopped';
  } catch (error) {
    logger.warn('[activity-share] sharing did not stop', classOf(error));
    return 'failed';
  }
}

/** How an update ended: nothing to send, sent, to be tried again, or not to be tried again. */
export type UpdateOutcome = 'none' | 'sent' | 'retry' | 'settled';

const LET_BE: ReadonlySet<string> = new Set([
  'week_closed',
  'activity_consent_required',
  'no_group',
]);

/**
 * Brings a kind that is on up to date with the week's total, never with `start`; `last` is the total
 * this phone last sent for the kind and week, so the same figure is never sent twice.
 */
export async function updateShare(
  ports: ActivityPorts,
  kind: ActivityKind,
  week: SeasonWeek,
  last: number | null,
): Promise<Readonly<{ outcome: UpdateOutcome; sent: number | null }>> {
  const total = await ports.total(kind, week);
  if (total === null || total.total === last) return { outcome: 'none', sent: last };
  try {
    const shared = await ports.put(kind, total, false);
    return { outcome: 'sent', sent: shared.total };
  } catch (error) {
    const code = codeOf(error) ?? '';
    if (code === 'not_sharing' && ports.live()) ports.note(kind, false);
    if (code === 'not_sharing' || LET_BE.has(code)) return { outcome: 'settled', sent: last };
    logger.warn('[activity-share] the week’s total was not brought up to date', classOf(error));
    return { outcome: 'retry', sent: last };
  }
}
