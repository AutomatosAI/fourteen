// Days on the phone's own clock: the midnight that starts the local day holding a moment, the
// local midnight of a server date (YYYY-MM-DD) built from its parts, and a moment's local date.
// Every one is built from year, month and day, never by adding 24 hours (a 23- or 25-hour day
// around a clock change would land an hour off) and never by parsing a date string (how an engine
// reads "YYYY-MM-DDT00:00:00" is not something the app leans on). Pure.

import { partsOf } from './calendar';

const PAD = 2;

/** Midnight at the start of the phone's local day that holds this moment, in epoch ms. */
export function startOfLocalDay(ms: number): number {
  const moment = new Date(ms);
  return new Date(moment.getFullYear(), moment.getMonth(), moment.getDate()).getTime();
}

/** The phone's local midnight that starts this date, in epoch ms. */
export function localMidnightOf(date: string): number {
  const { year, month, day } = partsOf(date);
  return new Date(year, month - 1, day).getTime();
}

/** The phone's local midnight that ends this date (the start of the next), in epoch ms. */
export function localMidnightAfter(date: string): number {
  const { year, month, day } = partsOf(date);
  return new Date(year, month - 1, day + 1).getTime();
}

/** The phone's local date of a moment, YYYY-MM-DD. */
export function localDateOf(moment: Date): string {
  const pad = (value: number) => String(value).padStart(PAD, '0');
  return `${moment.getFullYear()}-${pad(moment.getMonth() + 1)}-${pad(moment.getDate())}`;
}
