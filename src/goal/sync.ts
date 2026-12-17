// Adding the money kept to the group's goal, over its ports (PRD-004 US-410): turning it on (the
// person's own tap, the one PUT with `start`), turning it off (the DELETE; only once the server has
// taken it does the switch show off), and bringing the figure up to date when it changes, quietly
// and never with `start`. An update refused because nothing is on, or the goal has gone, turns the
// switch off here too; another money sign has the goal read again; a wording not agreed, or a group
// left, is let be; anything else (no signal) is tried again later. Work that ends after the person
// left keeps nothing. Nothing is logged but a failure's class: no figure. Pure over its ports;
// use-goal-share.ts and GoalKeeper.tsx wire the app's.

import { isApiError } from '../api/errors';
import { logger } from '../lib/logger';
import type { Live } from '../session/generation';
import type { Figure } from './api';
import { sameFigure } from './sent';

export type GoalPorts = Readonly<{
  put: (figure: Figure, start: boolean) => Promise<void>;
  stop: () => Promise<void>;
  /** The cached switch as the server now holds it. */
  note: (on: boolean) => void;
  /** The goal's total read again: the figure in it has changed, or the goal has. */
  readAgain: () => void;
  /** The figure this phone last sent for the group (sent.ts). */
  last: () => Figure | null;
  keep: (figure: Figure) => void;
  forget: () => void;
  live: Live;
}>;

export type StartOutcome =
  | Readonly<{ kind: 'on' }>
  | Readonly<{ kind: 'consent' }>
  | Readonly<{ kind: 'currency' }>
  | Readonly<{ kind: 'failed'; error: unknown }>;

const classOf = (error: unknown) => (error instanceof Error ? error.name : typeof error);
const codeOf = (error: unknown) => (isApiError(error) ? error.code : undefined);

export async function startAdding(ports: GoalPorts, figure: Figure): Promise<StartOutcome> {
  try {
    await ports.put(figure, true);
    if (ports.live()) {
      ports.keep(figure);
      ports.note(true);
      ports.readAgain();
    }
    return { kind: 'on' };
  } catch (error) {
    const code = codeOf(error);
    if (code === 'more_consent_required') return { kind: 'consent' };
    if ((code === 'currency_differs' || code === 'no_goal') && ports.live()) ports.readAgain();
    if (code === 'currency_differs') return { kind: 'currency' };
    logger.warn('[goal] adding did not start', classOf(error));
    return { kind: 'failed', error };
  }
}

export async function stopAdding(ports: GoalPorts): Promise<'stopped' | 'failed'> {
  try {
    await ports.stop();
    if (ports.live()) {
      ports.forget();
      ports.note(false);
      ports.readAgain();
    }
    return 'stopped';
  } catch (error) {
    logger.warn('[goal] adding did not stop', classOf(error));
    return 'failed';
  }
}

/** How an update ended: nothing to send, sent, to be tried again, or not to be tried again. */
export type UpdateOutcome = 'none' | 'sent' | 'retry' | 'settled';

/** Nothing is on any more: the switch here follows. */
const GONE: ReadonlySet<string> = new Set(['not_sharing', 'no_goal']);
const LET_BE: ReadonlySet<string> = new Set(['more_consent_required', 'no_group']);
const ANOTHER_SIGN = 'currency_differs';

/** What a refused update does here, and whether it is tried again. */
function afterRefusal(ports: GoalPorts, error: unknown): UpdateOutcome {
  const code = codeOf(error) ?? '';
  const gone = GONE.has(code);
  if (ports.live() && gone) {
    ports.forget();
    ports.note(false);
  }
  if (ports.live() && (gone || code === ANOTHER_SIGN)) ports.readAgain();
  if (gone || code === ANOTHER_SIGN || LET_BE.has(code)) return 'settled';
  logger.warn('[goal] the total was not brought up to date', classOf(error));
  return 'retry';
}

/** Brings the figure up to date; the figure is read when its turn comes, so it is the newest. */
export async function updateAdded(
  ports: GoalPorts,
  now: () => Figure | null,
): Promise<UpdateOutcome> {
  const figure = now();
  if (!ports.live() || figure === null || sameFigure(figure, ports.last())) return 'none';
  try {
    await ports.put(figure, false);
  } catch (error) {
    return afterRefusal(ports, error);
  }
  if (ports.live()) {
    ports.keep(figure);
    ports.readAgain();
  }
  return 'sent';
}
