// The named-state audit's lists (named-states.test.ts, rule 6.4): each named state this app can be
// in, with its words and the file that shows them; each state the rule names that this app cannot
// be in yet, with why; every screen and sheet that keeps what it read after a failed refresh and
// draws the out-of-date line, and those still owed the line, each with its reason. A screen that
// can hold older data is in one of the last two lists, never both.

import { AUTH_COPY } from '../../../auth/strings';
import { GROUP_PLACE_COPY, GROUP_STATE_COPY } from '../../../group/strings';
import { GATE_COPY } from '../../../onboarding/strings';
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
  {
    state: 'offline',
    words: GATE_COPY.offlineMessage,
    file: 'src/onboarding/OnboardingGate.tsx',
    reads: 'GATE_COPY.offlineMessage',
  },
  {
    state: 'offline',
    words: GROUP_STATE_COPY.offlineMessage,
    file: 'src/group/GroupStates.tsx',
    reads: 'GROUP_STATE_COPY.offlineMessage',
  },
  {
    state: 'out of date',
    words: GROUP_PLACE_COPY.outOfDate,
    file: 'src/group/GroupPlaceScreen.tsx',
    reads: 'GROUP_PLACE_COPY.outOfDate',
  },
]);

/** A state the rule names that this app cannot be in yet, and why. */
export type NotInThisApp = Readonly<{ state: NamedState; reason: string }>;

// Wave 1's first slice reads the person and the group, so out of date and offline are shown. A
// state moves to SHOWN with the wave whose screen can be in it.
export const NOT_IN_THIS_APP: readonly NotInThisApp[] = frozen([
  {
    state: 'waiting to send',
    reason:
      'the phone keeps no queue: consent, the name, a group, a join and an owner’s change are ' +
      'sent at once or fail where they were made, in words, with the action still there to retry',
  },
  { state: 'not downloaded', reason: 'the phone keeps no files and downloads nothing' },
]);

/** Every screen and sheet that keeps what it read after a failed refresh, and its line. */
export const OUT_OF_DATE_LINES: readonly Pick<Shown, 'file' | 'reads'>[] = frozen([
  { file: 'src/group/GroupPlaceScreen.tsx', reads: 'GROUP_PLACE_COPY.outOfDate' },
  { file: 'src/group/settings/GroupSettingsScreen.tsx', reads: 'GROUP_PLACE_COPY.outOfDate' },
]);

/** A screen or sheet that can hold older data and does not draw the line yet, and why it waits. */
export type Owed = Readonly<{ file: string; reason: string }>;

/**
 * The screens and sheets still owed the out-of-date line. None here: both group screens draw it. An
 * app lists each of its own until it draws the line, and then moves it to OUT_OF_DATE_LINES, or
 * the audit fails.
 */
export const OWED: readonly Owed[] = frozen([]);
