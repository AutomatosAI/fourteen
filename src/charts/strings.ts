// User-facing words shared by every chart (Boards and Me): what a chart says when it has nothing to
// draw, and what VoiceOver and TalkBack hear on an adjustable chart. Each screen's own words (the
// race, the week's split, steps, sleep) are in its feature's strings.ts.

export const CHART_COPY = Object.freeze({
  /** Said when a chart is moved through point by point. */
  adjustHint: 'Swipe up or down to move week by week.',
  adjustHintDays: 'Swipe up or down to move day by day.',
  /** The x labels: "W1"; a day's initial is the calendar's. */
  weekShort: (week: number) => `W${week}`,
});

/** The switch over Me's charts (periods.ts). */
export const PERIOD_COPY = Object.freeze({
  today: 'Today',
  week: 'This week',
  month: 'This month',
});

/** The day strip (day-strip.ts): what is said after the day's name when it is today. */
export const DAY_STRIP_COPY = Object.freeze({ today: ', today' });
