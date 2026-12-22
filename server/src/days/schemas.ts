// The bodies, path dates and query of the season's-days routes, checked with zod. Every object is
// strict: a field the contract does not name is refused (400 invalid_request), so a weight, a
// place, a route or a heart rate is never taken in, under any name the contract does not give.

import { z } from 'zod';

import { dayNumberOf, SEASON_MAX_DAYS } from '../groups/season.js';
import { CHECK_IN_ORIGIN, CHECK_IN_SOURCES, CHECK_IN_TYPES } from '../scoring/index.js';

export const SESSIONS_A_WEEK_MAX = 7;
export const CHECK_IN_MINUTES_MIN = 20;
export const CHECK_IN_MINUTES_MAX = 600;

/** A real calendar date, `YYYY-MM-DD`. */
export const dateSchema = z.string().refine((value) => dayNumberOf(value) !== null);

export const targetsBody = z.strictObject({
  sessionsAWeek: z.number().int().min(1).max(SESSIONS_A_WEEK_MAX),
  dry: z.boolean(),
});

export const dryDayBody = z.strictObject({ answer: z.enum(['dry', 'drink']) });

/** `origin`: sent by an Android phone with a check-in it read from Health Connect, and with no other. */
export const checkInBody = z
  .strictObject({
    startedAt: z.iso.datetime({ offset: true }),
    minutes: z.number().int().min(CHECK_IN_MINUTES_MIN).max(CHECK_IN_MINUTES_MAX),
    type: z.enum(CHECK_IN_TYPES),
    source: z.enum(CHECK_IN_SOURCES),
    origin: z.literal(CHECK_IN_ORIGIN).optional(),
  })
  .refine((body) => body.origin === undefined || body.source === 'health');

/** `from` to `to`, both ends, at most a season's length. */
export const daysQuery = z
  .strictObject({ from: dateSchema, to: dateSchema })
  .refine(({ from, to }) => {
    const first = dayNumberOf(from) ?? 0;
    const last = dayNumberOf(to) ?? 0;
    return last >= first && last - first < SEASON_MAX_DAYS;
  });
