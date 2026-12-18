// The three spans Me's charts switch between: today, this week, this month. Pure.

import { PERIOD_COPY } from './strings';

export const PERIODS = ['today', 'week', 'month'] as const;
export type Period = (typeof PERIODS)[number];

/** What a chart opens on. */
export const FIRST_PERIOD: Period = 'week';

export const PERIOD_OPTIONS = Object.freeze(
  PERIODS.map((value) => Object.freeze({ value, label: PERIOD_COPY[value] })),
);
