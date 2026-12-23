// User-facing copy for Your health data (the screen Health Connect's "privacy policy" link opens,
// plugins/with-health-privacy.js). It says what the app does with Health Connect and no more: what
// is read and why (src/health/native.android.ts, src/health/sync.ts), that weight in kilos never
// leaves the phone and only a percent goes, if the person shares one (src/weight/, src/weight-share/),
// that steps, distance, hours asleep and resting heart rate are each asked for on their own, shown
// only to the person (src/health-more/), that nothing read from Health Connect goes to a coach
// (src/coach-week/week.ts weekOffered; server/src/scoring/health-connect.ts), and that nothing is
// written. The privacy policy carries the rest
// (server/src/legal/words.ts, "What stays on your phone").

import { APP_NAME } from '../../brand/strings';
import { deviceWord } from '../../layout/device';

export const HEALTH_PRIVACY_COPY = Object.freeze({
  title: 'Your health data',
  lead: `How ${APP_NAME} uses what it reads from Health Connect.`,
  sections: Object.freeze([
    Object.freeze({
      heading: 'Workouts',
      lines: Object.freeze([
        `${APP_NAME} reads your finished workouts: the type, how long and when.`,
        'A workout of 20 minutes or more becomes a check-in. Only the check-in is sent to us: the type, the minutes and the day. Your group sees it, unless you turn that off in Settings.',
      ]),
    }),
    Object.freeze({
      heading: 'Weight',
      lines: Object.freeze([
        'Read only if you switch weight on in your targets.',
        `Your weight in kilos stays on this ${deviceWord()}. It is never sent to us or shown to your group.`,
        'If you choose Share as percent, only the change since the season began, as a percent, is sent to us, and your group sees it on the weight board.',
      ]),
    }),
    Object.freeze({
      heading: 'Steps, distance, sleep and resting heart rate',
      lines: Object.freeze([
        `${APP_NAME} asks for each one on its own, only when you choose to see it: your steps, how far a session went, your hours asleep and your resting heart rate.`,
        `They are shown only to you, on this ${deviceWord()}, and never sent to your group.`,
      ]),
    }),
    Object.freeze({
      heading: 'The coaches',
      lines: Object.freeze([
        `Nothing ${APP_NAME} reads from Health Connect goes to a coach. The coaches are AI, and they are not told about a workout that checked in by itself.`,
        'A check-in you type in by hand, and what you write to a coach yourself, do reach them.',
      ]),
    }),
    Object.freeze({
      heading: 'What we never do',
      lines: Object.freeze([
        `${APP_NAME} never writes to Health Connect, never sells your data and never uses it for ads.`,
      ]),
    }),
    Object.freeze({
      heading: 'Your choice',
      lines: Object.freeze([
        'You can stop it at any time in Health Connect, and check in by hand instead.',
        'Settings, Delete all my data deletes everything we keep about you.',
      ]),
    }),
  ]),
  policy: 'Read the privacy policy',
  done: 'Done',
});
