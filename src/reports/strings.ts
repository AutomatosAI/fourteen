// User-facing copy for reporting (US-120): the five reasons in the words a person would pick from,
// the note, and what each answer says. Nobody in the group is told.

import type { ReportReason } from './schemas';

export const REPORT_COPY = Object.freeze({
  title: 'Report this',
  reasonsLabel: 'What’s wrong with it?',
  noteLabel: 'Anything to add? (optional)',
  /** "12 of 500". */
  noteCount: (used: number, most: number) => `${used} of ${most}`,
  send: 'Send',
  sending: 'Sending…',
  goesTo: 'Reports go to us, not to the group.',
  thanks: 'Thanks. We’ll look at it.',
  limited: 'You’ve sent a lot of reports in the last hour. Try again later.',
  close: 'Close',
  cancel: 'Cancel',
});

/** Each reason as a person would pick it. */
export const REASON_WORDS: Readonly<Record<ReportReason, string>> = Object.freeze({
  harmful: 'It could hurt someone',
  offensive: 'It’s offensive or abusive',
  inaccurate: 'It’s wrong or misleading',
  privacy: 'It shares something private',
  other: 'Something else',
});

/** The words for a refused report, by the server's code. */
export const REPORT_REFUSALS = Object.freeze({
  itemNotFound: 'That isn’t there any more.',
  noGroup: 'You’re not in a group any more.',
});
