// User-facing copy for Me (C-15), word for word as the frame has it. "What the group sees" is
// reached from Settings (src/sharing); "What Auto knows about me" is a later story's screen.

export const ME_COPY = Object.freeze({
  /** "Tom · January, lads". */
  who: (name: string, group: string) => `${name} · ${group}`,
  monthLabel: (month: string) => `${month}: dry days and session days by date`,
  legendDry: 'Dry day',
  legendSession: 'Session',
  legendToday: 'Today',
  dayDry: 'dry',
  dayDrink: 'had a drink',
  daySession: 'session',
  dayToday: 'today',
  streak: 'Dry streak',
  dryDays: (period: string) => `Dry days ${period}`,
  sessions: (period: string) => `Sessions ${period}`,
  /** A tile whose figure the person does not share with the group, so the boards do not carry it. */
  notSharing: 'Not sharing',
  settings: 'Settings',
  settingsSummary: 'Notifications, what the group sees, sign out',
  outOfDate: 'Your month as this phone last had it. It updates when you’re back online.',
});
