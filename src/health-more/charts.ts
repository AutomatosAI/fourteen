// What each health kind's chart on Me draws, and says in words (US-210, shown only to the person):
// steps a day for the last 7 days with today marked; km in sessions for the last 4 weeks with this
// week marked; hours asleep a night and resting heart rate for the last 14 days, each against the
// usual range in the two weeks before the season (series.ts). Every figure is read on the phone and
// never leaves it. No verdict, no target. Pure.

import { CHART_COPY } from '../charts/strings';
import { longDate, monthName, partsOf, weekdayName } from '../lib/calendar';
import type { Found } from './read';
import type { Band, Series } from './series';
import { HEALTH_CHART_COPY as WORDS } from './strings';
import { kilometres, onePlace, wholeNumber } from './words';

const SHORT = 3;
const METRES_A_KM = 1000;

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
}>;

const lastIndex = (values: readonly unknown[]) => (values.length === 0 ? null : values.length - 1);
const dayLabel = (day: string) => String(partsOf(day).day);
const weekLabel = (day: string) => `${partsOf(day).day} ${monthName(day).slice(0, SHORT)}`;

function pointsOf(series: Series, say: (value: number) => string): readonly string[] {
  return series.days.map((day, index) => {
    const value = series.values[index] ?? null;
    return WORDS.point(longDate(day), value === null ? WORDS.noFigure : say(value));
  });
}

function bandWordsOf(band: Band | null, say: (value: number) => string): string | null {
  return band === null ? null : WORDS.bandWords(say(band.low), say(band.high));
}

function daily(
  series: Series,
  band: Band | null,
  say: (value: number) => string,
  summary: (points: readonly string[], band: string | null) => string,
  shape: KindChart['shape'],
): KindChart {
  const points = pointsOf(series, say);
  const bandWords = bandWordsOf(band, say);
  return {
    shape,
    values: series.values,
    labels: series.days.map(dayLabel),
    marked: lastIndex(series.values),
    band,
    bandWords,
    summary: summary(points, bandWords),
    points,
    hint: CHART_COPY.adjustHintDays,
  };
}

/** A found kind's chart, or null when it holds nothing to draw. */
export function chartOf(found: Found): KindChart | null {
  switch (found.kind) {
    case 'steps': {
      const points = pointsOf(found.days, (value) => WORDS.steps(wholeNumber(value)));
      return {
        shape: 'bars',
        values: found.days.values,
        labels: found.days.days.map((day) => weekdayName(day).slice(0, 1)),
        marked: lastIndex(found.days.values),
        band: null,
        bandWords: null,
        summary: WORDS.stepsSummary(points),
        points,
        hint: CHART_COPY.adjustHintDays,
      };
    }
    case 'distance': {
      const points = found.weeks.map((week) =>
        WORDS.weekOf(weekLabel(week.startsOn), kilometres(week.metres)),
      );
      return {
        shape: 'bars',
        values: found.weeks.map((week) => Math.round((week.metres / METRES_A_KM) * 10) / 10),
        labels: found.weeks.map((week) => weekLabel(week.startsOn)),
        marked: lastIndex(found.weeks),
        band: null,
        bandWords: null,
        summary: WORDS.distanceSummary(points),
        points,
        hint: CHART_COPY.adjustHint,
      };
    }
    case 'sleep':
      return daily(
        found.nights,
        found.band,
        (value) => WORDS.hours(onePlace(value)),
        WORDS.sleepSummary,
        'bars',
      );
    case 'restingHeart':
      return daily(
        found.days,
        found.band,
        (value) => WORDS.beats(wholeNumber(value)),
        WORDS.heartSummary,
        'line',
      );
  }
}
