// "Count me in" over its ports (PRD-004 US-408): turning it on for the group (the wording "2027-05"
// first: a 403 more_consent_required says the step must show) and off. The switch changes only once
// the server has taken it; a failure is said and it stays as it was. Work that ends after the person
// left keeps nothing. Nothing is logged but a failure's class. Pure; use-count.ts wires the app's.

import { isApiError } from '../api/errors';
import { logger } from '../lib/logger';
import type { Live } from '../session/generation';

export type CountPorts = Readonly<{
  put: (on: boolean) => Promise<void>;
  /** The cached sharing answer, as the server now holds it; the league is read again. */
  note: (on: boolean) => void;
  live: Live;
}>;

export type CountOutcome =
  | Readonly<{ kind: 'done' }>
  | Readonly<{ kind: 'consent' }>
  | Readonly<{ kind: 'failed'; error: unknown }>;

export async function setCounted(ports: CountPorts, on: boolean): Promise<CountOutcome> {
  try {
    await ports.put(on);
    if (ports.live()) ports.note(on);
    return { kind: 'done' };
  } catch (error) {
    if (isApiError(error) && error.code === 'more_consent_required') return { kind: 'consent' };
    logger.warn(
      '[league] the choice was not kept',
      error instanceof Error ? error.name : typeof error,
    );
    return { kind: 'failed', error };
  }
}
