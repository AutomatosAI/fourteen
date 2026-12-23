// User-facing copy for Me (C-15), word for word as the frame has it. "What the group sees" is
// reached from Settings (src/sharing); "What Auto knows about me" is a later story's screen.

import { deviceWord } from '../layout/device';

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
  outOfDate: `Your month as this ${deviceWord()} last had it. It updates when you’re back online.`,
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
  daysUnit: (count: number) => (count === 1 ? 'day' : 'days'),
  none: '–',
  days: (count: number) => `${count} ${count === 1 ? 'day' : 'days'}`,
});

/** Your training (training.ts): sessions by kind as rings, and the week score as a ring of dots. */
export const TRAINING_COPY = Object.freeze({
  title: 'Your training',
  period: 'Your training: today, this week or this month',
  all: 'All',
  /** "2 of 3" under a ring. */
  of: (done: number, target: number) => `${done} of ${target}`,
  /** "Gym: 2 of 3 sessions". */
  ringSays: (label: string, done: number, target: number) =>
    `${label}: ${done} of ${target} ${target === 1 ? 'session' : 'sessions'}`,
  todayNote: 'Your session today, with its minutes in the ring.',
  weekNote: (target: number) =>
    `Each ring is out of your target this week: ${target} ${target === 1 ? 'session' : 'sessions'}.`,
  monthNote: (total: number) =>
    total === 1
      ? 'Your one session this month.'
      : `Each ring is out of your ${total} sessions this month.`,
  noneToday: 'No session today yet.',
  noneThisMonth: 'No sessions this month yet.',
  noWeek: 'Your week shows here once the season starts.',
  strip: 'Your week by day',
  trained: 'trained',
  notYours: 'not in your season',
  sessions: 'Sessions',
  target: 'Target',
});
