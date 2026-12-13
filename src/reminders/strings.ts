// User-facing copy for the daily dry question as a notification (US-108) and its place in Settings
// (C-18 "Dry today? question · 21:30"). The notification says nothing private: no streak, no count.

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
  /** Today: the app's own ask before the system's prompt. */
  askTitle: 'Ask me each evening?',
  askBody: (time: string) =>
    `A reminder at ${time} to answer Dry today?. Your phone asks next whether Fourteen may send it.`,
  turnOn: 'Turn on',
  notNow: 'Not now',
  /** The sheet that changes it. */
  sheetTitle: 'Dry today? question',
  switchTitle: 'Ask me each evening',
  switchDetail: 'A notification on this phone. Nothing is sent to anyone.',
  at: (time: string) => `At ${time}`,
  earlier: 'Earlier',
  later: 'Later',
  timeLabel: (time: string) => `Reminder time ${time}`,
  blocked: 'Notifications are off for Fourteen in your phone’s settings.',
  openSettings: 'Open settings',
  allow: 'Allow notifications',
  notDoingDry: 'Only for people doing the dry days. Switch them on in Your targets.',
  done: 'Done',
});
