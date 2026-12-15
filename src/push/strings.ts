// User-facing copy for push in Settings' Notifications (US-116, C-18). The server writes every
// push's own words; the app adds none, so nothing here is a push's text.

export const PUSH_COPY = Object.freeze({
  /** Android's name for the group's notification channel, shown in the phone's settings. */
  channel: 'Your group',
  friendsCheckIns: 'Friends’ check-ins',
  friendsCheckInsDetail: 'A notification when someone in your group checks in.',
  quietHours: 'Quiet hours',
  groupClock: 'On the group’s clock',
  quietOff: 'Off',
  /** "22:00 to 07:00". */
  quietWindow: (from: string, to: string) => `${from} to ${to}`,
  quietRowLabel: (window: string) => `Quiet hours, ${window}`,
  quietSwitch: 'Quiet hours',
  quietSwitchDetail: 'Nothing from your group in these hours. It’s all in the app when you look.',
  from: 'From',
  to: 'To',
  /** "From 22:00". */
  at: (end: string, time: string) => `${end} ${time}`,
  earlier: (end: string) => `${end} earlier`,
  later: (end: string) => `${end} later`,
  done: 'Done',
});
