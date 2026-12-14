// User-facing copy for the first run (one strings module per feature), word for word as the
// frames have it (C-01 Welcome, C-02 Who it's for). The alcohol line is PRD-001 6.14's, held word
// for word by a test (US-121). The group rules (PRD-001 6.13: three lines) are drawn by no frame;
// these are this build's, in the frames' voice, for the owner to confirm.

import { APP_NAME } from '../brand/strings';

export const WELCOME_COPY = Object.freeze({
  name: APP_NAME,
  tagline:
    'Get fit with your mates. Dry days and sessions, scored every week. Top of the table takes the crown.',
  getStarted: 'Get started',
  /** "By continuing you agree to the", Terms, "and the", Privacy policy, "." */
  agreeBefore: 'By continuing you agree to the',
  terms: 'Terms',
  and: 'and the',
  privacy: 'Privacy policy',
  end: '.',
});

/** PRD-001 6.14, word for word. */
export const ALCOHOL_LINE =
  'This is for cutting out social drinking. If you drink heavily most days, talk to a doctor before you stop: stopping suddenly can be dangerous.';

export const WHO_COPY = Object.freeze({
  title: 'Who it’s for',
  friends:
    'For friends who already share a group chat and want to get fit together. Private groups, by invite only.',
  adults: 'For adults, 18 and over.',
  alcohol: ALCOHOL_LINE,
  rulesTitle: 'The group rules',
  continue: 'Continue',
});

/** PRD-001 6.13: the group rules in three lines. */
export const GROUP_RULES: readonly string[] = Object.freeze([
  'Keep it kind: banter is about effort, never about bodies, weight or a slip.',
  'What’s said in the group stays in the group.',
  'Be honest: a slip costs that day, not the season.',
]);
