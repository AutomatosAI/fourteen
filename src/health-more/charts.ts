// What each health kind's chart on Me draws, and says in words (US-210, shown only to the person),
// for the span the switch is on (src/charts/periods.ts):
// - today: no chart, the figures alone;
// - this week: the last 7 days, steps, km in sessions and hours asleep as bars with today marked,
//   resting heart rate as a line;
// - this month: the last 30 days as a line, km in sessions as the last 4 weeks' bars.
// Sleep and resting heart rate are each against the usual range in the two weeks before the season
// (series.ts). Every figure is read on the phone and never leaves it. No verdict, no target. Pure.

import type { Period } from '../charts/periods';
import { CHART_COPY } from '../charts/strings';
import { longDate, monthName, partsOf, weekdayName } from '../lib/calendar';
import type { Distance, Found } from './read';
import { lastOf, STEP_DAYS, type Band, type Series } from './series';
import { HEALTH_CHART_COPY as WORDS } from './strings';
import { kilometres, onePlace, wholeNumber } from './words';

const SHORT = 3;
const METRES_A_KM = 1000;
/** A longer chart than this names every seventh day, counted back from today, or labels touch. */
const LABELS_MOST = 14;
const LABEL_EVERY = 7;

export type KindChart = Readonly<{
  shape: 'bars' | 'line';
  values: readonly (number | null)[];
  labels: readonly string[];
  marked: number | null;
  band: Band | null;
  bandWords: string | null;
  summary: string;
  /** Each point in words, for the picked one. */
  points: readonly string[];
  hint: string;
  /** A point is a week, not a day. */
  weekly: boolean;
}>;

const lastIndex = (values: readonly unknown[]) => (values.length === 0 ? null : values.length - 1);
const dayLabel = (day: string) => `${partsOf(day).day} ${monthName(day).slice(0, SHORT)}`;

/** A letter a day for a week; "17 Jan" every seventh day for a month. */
function labelsOf(days: readonly string[]): readonly string[] {
  if (days.length <= LABELS_MOST) return days.map((day) => weekdayName(day).slice(0, 1));
  return days.map((day, index) =>
    (days.length - 1 - index) % LABEL_EVERY === 0 ? dayLabel(day) : '',
  );
}

type Say = (value: number) => string;

function pointsOf(series: Series, say: Say): readonly string[] {
  return series.days.map((day, index) => {
    const value = series.values[index] ?? null;
    return WORDS.point(longDate(day), value === null ? WORDS.noFigure : say(value));
  });
}

type DailyInput = Readonly<{
  series: Series;
  say: Say;
  summary: (points: readonly string[], band: string | null) => string;
  shape: KindChart['shape'];
  band?: Band | null;
}>;

function daily({ series, say, summary, shape, band = null }: DailyInput): KindChart {
  const points = pointsOf(series, say);
  const bandWords = band === null ? null : WORDS.bandWords(say(band.low), say(band.high));
  return {
    shape,
    values: series.values,
    labels: labelsOf(series.days),
    marked: lastIndex(series.values),
    band,
    bandWords,
    summary: summary(points, bandWords),
    points,
    hint: CHART_COPY.adjustHintDays,
    weekly: false,
  };
}

const km = (metres: number) => Math.round((metres / METRES_A_KM) * 10) / 10;

/** Km in sessions for the last 4 weeks, this week marked. */
function distanceByWeek(found: Distance): KindChart {
  const points = found.weeks.map((week) =>
    WORDS.weekOf(dayLabel(week.startsOn), kilometres(week.metres)),
  );
  return {
    shape: 'bars',
    values: found.weeks.map((week) => km(week.metres)),
    labels: found.weeks.map((week) => dayLabel(week.startsOn)),
    marked: lastIndex(found.weeks),
    band: null,
    bandWords: null,
    summary: WORDS.distanceSummary(points),
    points,
    hint: CHART_COPY.adjustHint,
    weekly: true,
  };
}

function distanceByDay(found: Distance): KindChart {
  const { days, values } = found.days;
  const series = { days, values: values.map((value) => (value === null ? null : km(value))) };
  const say: Say = (value) => WORDS.km(onePlace(value));
  return daily({ series, say, summary: WORDS.distanceDaysSummary, shape: 'bars' });
}

/** A found kind's chart over the span, or null when it has no figure to draw there. */
export function chartOf(found: Found, period: Period): KindChart | null {
  const chart = period === 'today' ? null : drawnOver(found, period);
  return chart === null || chart.values.every((value) => value === null) ? null : chart;
}

function drawnOver(found: Found, period: Exclude<Period, 'today'>): KindChart {
  const month = period === 'month';
  const spanOf = (series: Series) => (month ? series : lastOf(series, STEP_DAYS));
  const bars = month ? 'line' : 'bars';
  switch (found.kind) {
    case 'steps': {
      const say: Say = (value) => WORDS.steps(wholeNumber(value));
      return daily({ series: spanOf(found.days), say, summary: WORDS.stepsSummary, shape: bars });
    }
    case 'distance':
      return month ? distanceByWeek(found) : distanceByDay(found);
    case 'sleep':
      return daily({
        series: spanOf(found.nights),
        say: (value) => WORDS.hours(onePlace(value)),
        summary: WORDS.sleepSummary,
        shape: bars,
        band: found.band,
      });
    case 'restingHeart':
      return daily({
        series: spanOf(found.days),
        say: (value) => WORDS.beats(wholeNumber(value)),
        summary: WORDS.heartSummary,
        shape: 'line',
        band: found.band,
      });
  }
}
