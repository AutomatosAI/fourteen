// The named-state audit's lists (named-states.test.ts, rule 6.4): each named state this app can be
// in, with its words and the file that shows them; each state the rule names that this app cannot
// be in yet, with why; every screen and sheet that keeps what it read after a failed refresh and
// draws the out-of-date line, and those still owed the line, each with its reason. A screen that
// can hold older data is in one of the last two lists, never both.

import { AUTH_COPY } from '../../../auth/strings';
import { frozen } from './types';

/** The five states rule 6.4 names: each is shown, or listed as not in this app with its reason. */
export type NamedState =
  'out of date' | 'offline' | 'not set up' | 'waiting to send' | 'not downloaded';

export type Shown = Readonly<{
  state: NamedState;
  /** The words, from the feature's strings.ts. */
  words: string;
  /** The file that shows them, and what it reads them by. */
  file: string;
  reads: string;
}>;

export const SHOWN: readonly Shown[] = frozen([
  {
    state: 'not set up',
    words: AUTH_COPY.notConfiguredMessage,
    file: 'src/auth/AuthRoot.tsx',
    reads: 'AUTH_COPY.notConfiguredMessage',
  },
]);

/** A state the rule names that this app cannot be in yet, and why. */
export type NotInThisApp = Readonly<{ state: NamedState; reason: string }>;

// Wave 0 is a shell: five places that each say "Nothing here yet." and read nothing from the
// server. A state moves to SHOWN with the wave whose screen can be in it.
const NO_DATA_YET = 'no screen reads data from the server yet: every place is empty (Wave 0)';
export const NOT_IN_THIS_APP: readonly NotInThisApp[] = frozen([
  { state: 'out of date', reason: NO_DATA_YET },
  { state: 'offline', reason: NO_DATA_YET },
  { state: 'waiting to send', reason: 'nothing is sent from the phone yet: no screen takes input' },
  { state: 'not downloaded', reason: 'the phone keeps no files and downloads nothing' },
]);

/** Every screen and sheet that keeps what it read after a failed refresh, and its line. None yet. */
export const OUT_OF_DATE_LINES: readonly Pick<Shown, 'file' | 'reads'>[] = frozen([]);

/** A screen or sheet that can hold older data and does not draw the line yet, and why it waits. */
export type Owed = Readonly<{ file: string; reason: string }>;

/**
 * The screens and sheets still owed the out-of-date line. None here: no screen holds data yet. An
 * app lists each of its own until it draws the line, and then moves it to OUT_OF_DATE_LINES, or
 * the audit fails.
 */
export const OWED: readonly Owed[] = frozen([]);
