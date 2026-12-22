// A check-in row as the days' store and the writes to every group read and write it
// (migrations/1797206400002_fourteen-days.sql): one a membership a day, inserted when the day has
// none, replaced only by a `health` check-in over a `manual` one, else left as it is. The write
// locks the member's row and writes only while the membership has not ended
// (groups/current-member.ts). A check-in read from Health Connect keeps its `origin`, and the typed
// one it took the place of, if it did (migrations/1798070400000_fourteen-check-in-origin.sql): both
// are for what a coach may be given (scoring/health-connect.ts), and neither is answered to an app.

import { z } from 'zod';

import { CURRENT_MEMBER } from '../groups/current-member.js';
import { CHECK_IN_ORIGIN, CHECK_IN_SOURCES, CHECK_IN_TYPES, type CheckIn } from '../scoring/index.js';

export type CheckInOutcome = 'created' | 'replaced' | 'kept';

/** The typed session as the column holds it: its instant as epoch milliseconds. */
const TypedColumn = z.object({ startedAt: z.number(), minutes: z.number().int(), type: z.enum(CHECK_IN_TYPES) });

export const CheckInRow = z.object({
  member_id: z.string(),
  day: z.string(),
  started_at: z.date(),
  minutes: z.number().int(),
  type: z.enum(CHECK_IN_TYPES),
  source: z.enum(CHECK_IN_SOURCES),
  origin: z.literal(CHECK_IN_ORIGIN).nullable(),
  typed: TypedColumn.nullable(),
});
export const UpsertedRow = CheckInRow.extend({ inserted: z.boolean() });

export const CHECK_IN_COLUMNS = 'member_id, day::text AS day, started_at, minutes, type, source, origin, typed';

export const UPSERT_CHECK_IN = `${CURRENT_MEMBER}
  INSERT INTO check_ins AS c (member_id, day, started_at, minutes, type, source, origin, recorded_at)
  SELECT current.id, $2::date, $3::timestamptz, $4::int, $5::text, $6::text, $7::text, $8::timestamptz FROM current
  ON CONFLICT (member_id, day) DO UPDATE
     SET started_at = EXCLUDED.started_at, minutes = EXCLUDED.minutes, type = EXCLUDED.type,
         source = EXCLUDED.source, origin = EXCLUDED.origin, recorded_at = EXCLUDED.recorded_at,
         typed = CASE WHEN EXCLUDED.origin = '${CHECK_IN_ORIGIN}'
                      THEN jsonb_build_object('startedAt', round(extract(epoch FROM c.started_at) * 1000), 'minutes', c.minutes, 'type', c.type)
                 END
   WHERE c.source = 'manual' AND EXCLUDED.source = 'health'
  RETURNING ${CHECK_IN_COLUMNS}, (xmax = 0) AS inserted`;

/** The values UPSERT_CHECK_IN takes, in order. */
export function checkInParams(memberId: string, checkIn: CheckIn, at: Date): unknown[] {
  return [memberId, checkIn.date, checkIn.startedAt, checkIn.minutes, checkIn.type, checkIn.source, checkIn.origin ?? null, at];
}

export function checkInOf(row: z.infer<typeof CheckInRow>): CheckIn {
  return {
    date: row.day,
    startedAt: row.started_at,
    minutes: row.minutes,
    type: row.type,
    source: row.source,
    ...(row.origin === null ? {} : { origin: row.origin }),
    ...(row.typed === null ? {} : { typed: { ...row.typed, startedAt: new Date(row.typed.startedAt) } }),
  };
}
