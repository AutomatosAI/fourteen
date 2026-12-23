// User-facing copy for the daily dry question as a notification (US-108) and its place in Settings
// (C-18 "Dry today? question · 21:30"), and the app's one ask for notifications (US-116). The
// notification says nothing private: no streak, no count.

import { deviceWord } from '../layout/device';

export const REMINDER_COPY = Object.freeze({
  /** The notification itself. */
  title: 'Dry today?',
  body: 'Answer before midnight to count today.',
  /** Android's name for the notification channel, shown in the phone's settings. */
  channel: 'Dry today? question',
  /** Settings. */
  section: 'Notifications',
  row: 'Dry today? question',
  off: 'Off',
  rowLabel: (time: string) => `Dry today? question, ${time}`,
  rowOffLabel: 'Dry today? question, off',
  /**
   * Today: the app's one ask for notifications, before the system's prompt (US-108, US-116): the
   * evening reminder and the group's pushes for a person doing the dry days, the pushes alone for
   * anyone else.
   */
  askTitle: 'Ask me each evening?',
  askBody: (time: string) =>
    `A reminder at ${time} to answer Dry today?, and a notification when your group posts or checks in. Your ${deviceWord()} asks next whether Fourteen may send them.`,
  askGroupTitle: 'Hear from your group?',
  askGroupBody: `A notification when your group posts or checks in. Your ${deviceWord()} asks next whether Fourteen may send them.`,
  turnOn: 'Turn on',
  notNow: 'Not now',
  /** The sheet that changes it. */
  sheetTitle: 'Dry today? question',
  switchTitle: 'Ask me each evening',
  switchDetail: `A notification on this ${deviceWord()}. Nothing is sent to anyone.`,
  at: (time: string) => `At ${time}`,
  earlier: 'Earlier',
  later: 'Later',
  timeLabel: (time: string) => `Reminder time ${time}`,
  blocked: `Notifications are off for Fourteen in your ${deviceWord()}’s settings.`,
  openSettings: 'Open settings',
  allow: 'Allow notifications',
  notDoingDry:
    'The Dry today? question is only for people doing the dry days. Switch them on in Your targets.',
  /** Settings, for a phone never asked: the one ask, for the reminder and the group's pushes. */
  allowAll: 'Allow notifications',
  allowAllDetail: 'For the Dry today? question and news from your group.',
  done: 'Done',
});

/** The reminder on a day the person plans to train (PRD-004 US-405): it names nobody. */
export const TRAINING_REMINDER_COPY = Object.freeze({
  words: Object.freeze({
    morning: 'Training this morning.',
    midday: 'Training at midday.',
    evening: 'Training this evening.',
  }),
  /** Android's name for the notification channel. */
  channel: 'Training today',
  switchTitle: 'Remind me on the day',
  switchDetail: `A notification on this ${deviceWord()}. Nothing is sent to anyone.`,
});
