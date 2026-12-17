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
  settingsSummary: 'Appearance, notifications, privacy, sign out',
  outOfDate: 'Your month as this phone last had it. It updates when you’re back online.',
});

/** Me's progress (Your weeks and your bests): the person's own, from the server's history. */
export const PROGRESS_COPY = Object.freeze({
  weeksTitle: 'Your weeks',
  /** "Your week scores: week 1, 9; week 2, 14; week 3, no score yet." */
  weeksSummary: (points: readonly string[]) => `Your week scores out of 14: ${points.join('; ')}.`,
  weekPoint: (week: number, score: number | null) =>
    `week ${week}, ${score === null ? 'no score' : String(score)}`,
  weekPicked: (week: number, score: number | null, now: boolean) =>
    `Week ${week}${now ? ' (this week, so far)' : ''}: ${score === null ? 'no score' : `${score} of 14`}`,
  weeksEmpty: 'Your week scores draw here once the season’s first week begins.',
  weeksHint: 'Tap or drag along the chart to see a week. This week is in bold.',
  bestsTitle: 'Your bests',
  bestWeek: 'Best week score',
  longestStreak: 'Longest dry streak',
  mostSessions: 'Most sessions in a week',
  crownsWon: 'Crowns won',
  /** A best with nothing to show yet. */
  none: '–',
  days: (count: number) => `${count} ${count === 1 ? 'day' : 'days'}`,
});
