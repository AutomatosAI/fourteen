// User-facing copy for the home-screen widgets (US-308), in plain UK English. Both phones use it:
// Android's widgets are drawn from JavaScript (android-widgets.tsx), and the iPhone's Swift reads
// it from targets/widget/Generated.swift, which scripts/generate-widget-theme.ts writes from this
// file (a test fails when it is stale). {0} and {1} are filled in on each side by fill().

import { APP_NAME } from '../brand/strings';

export const WIDGET_COPY = Object.freeze({
  weekName: 'Your week',
  weekDescription: 'Your week’s score, your sessions and how many have trained today.',
  pintName: 'Pint button',
  pintDescription: 'One tap opens the pint sheet. Nothing is sent until you choose there.',
  pintLabel: 'Thinking about a drink?',
  /** On a later day than the note's, after sign-out, and with no note yet. */
  openApp: `Open ${APP_NAME}`,
  score: '{0} of {1}',
  scoreLabel: 'This week',
  noWeek: 'No week running',
  sessions: '{0} of {1} sessions',
  trained: '{0} trained today',
  asOf: 'as of {0}',
  crown: 'Crown: {0}',
  crownYou: 'you',
  crownJoin: ' and ',
  noCrown: 'No crown yet',
  /** The iPhone's widget gallery shows a made-up week under this name, never a real one. */
  previewGroup: 'Your group',
  groupSessions: 'Group sessions',
  groupDryDays: 'Group dry days',
  bar: '{0} of {1}',
  /** VoiceOver and TalkBack: the week widget read as one line. */
  weekA11y: '{0}. This week {1}. {2}. {3}. {4}.',
  noWeekA11y: '{0}. No week running. {1}. {2}.',
  openA11y: `Open ${APP_NAME} to see your week.`,
  pintA11y: `Thinking about a drink? Opens the pint sheet in ${APP_NAME}. Nothing is sent.`,
});

/** "{0} of {1}" filled in order; a missing value leaves its place empty. */
export function fill(template: string, ...values: readonly (string | number)[]): string {
  return template.replace(/\{(\d)\}/g, (_, index: string) => String(values[Number(index)] ?? ''));
}
