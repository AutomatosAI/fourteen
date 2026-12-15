// User-facing copy for Your health data (the screen Health Connect's "privacy policy" link opens,
// plugins/with-health-privacy.js). It says what the app does with Health Connect and no more: what
// is read and why (src/health/native.android.ts, src/health/sync.ts), that weight never leaves the
// phone (src/weight/), and that nothing is written. The privacy policy carries the rest
// (server/src/legal/words.ts, "What stays on your phone").

import { APP_NAME } from '../../brand/strings';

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
        'It stays on this phone. It is never sent to us or shown to your group.',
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
