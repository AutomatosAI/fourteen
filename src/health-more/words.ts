// Figures in words for More from Health (US-210): steps with thousands marked ("6,240"), hours
// asleep to one place ("7.2"), resting heart rate and a session's kilometres rounded, and the
// "Since you stopped" lines. Written by hand rather than through the phone's locale, so every phone
// reads the same. Pure.

import { weekdayName } from '../lib/calendar';
import { CHECK_IN_COPY } from '../today/strings';
import type { MoreKind } from '../health/types';
import type { Found } from './read';
import type { Reading } from './reading';
import type { SideBySide } from './since';
import { MORE_COPY, SINCE_COPY } from './strings';

const THOUSANDS = /\B(?=(\d{3})+(?!\d))/g;
const METRES_A_KM = 1000;

/** "6,240": a whole number with its thousands marked. */
export function wholeNumber(value: number): string {
  return String(Math.round(value)).replace(THOUSANDS, ',');
}

/** "7.2": one place after the point. */
export function onePlace(value: number): string {
  return (Math.round(value * 10) / 10).toFixed(1);
}

/** "5.2": metres as kilometres, to one place. */
export function kilometres(metres: number): string {
  return onePlace(metres / METRES_A_KM);
}

/** "Sleep: 7.2 hours a night, was 6.8". */
export function sleepSince(pair: SideBySide): string {
  return SINCE_COPY.sleep(onePlace(pair.now), onePlace(pair.was));
}

/** "Resting heart rate: 61, was 64". */
export function heartSince(pair: SideBySide): string {
  return SINCE_COPY.restingHeart(wholeNumber(pair.now), wholeNumber(pair.was));
}

/** The card's title: "Since you stopped" for dry days, "Since the season began" without. */
export function sinceTitle(doingDry: boolean): string {
  return doingDry ? SINCE_COPY.titleDry : SINCE_COPY.titleSeason;
}

/** The figures a found kind shows, as lines; none when it holds nothing for today. */
export function foundLines(found: Found): readonly string[] {
  switch (found.kind) {
    case 'steps':
      return [
        MORE_COPY.stepsToday(wholeNumber(found.today ?? 0)),
        MORE_COPY.stepsWeek(wholeNumber(found.week)),
      ];
    case 'distance':
      if (!found.recent) return [];
      return [
        MORE_COPY.distance(
          CHECK_IN_COPY.types[found.type],
          weekdayName(found.day),
          kilometres(found.metres),
        ),
      ];
    case 'sleep':
      return found.lastNight === null ? [] : [MORE_COPY.lastNight(onePlace(found.lastNight))];
    case 'restingHeart':
      return found.latest === null ? [] : [MORE_COPY.restingHeart(wholeNumber(found.latest))];
  }
}

export type Readings = Readonly<Partial<Record<MoreKind, Reading>>>;

/** "Sleep: 7.2 hours a night, was 6.8" and "Resting heart rate: 61, was 64", where each has both sides. */
export function sinceLines(readings: Readings): readonly string[] {
  const sleep = readings.sleep;
  const heart = readings.restingHeart;
  const lines = [
    sleep?.state === 'found' && sleep.found.kind === 'sleep' && sleep.found.since !== null
      ? sleepSince(sleep.found.since)
      : null,
    heart?.state === 'found' && heart.found.kind === 'restingHeart' && heart.found.since !== null
      ? heartSince(heart.found.since)
      : null,
  ];
  return lines.filter((line) => line !== null);
}
