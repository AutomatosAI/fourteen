// User-facing copy for Me (C-15), word for word as the frame has it. Weight is part 2's (the phone's
// own store): not drawn. "What the group sees" and "What Auto knows about me" are later stories'
// screens: not drawn until they exist.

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
  settings: 'Settings',
  settingsSummary: 'Sign out, about',
  outOfDate: 'Your month as this phone last had it. It updates when you’re back online.',
});
